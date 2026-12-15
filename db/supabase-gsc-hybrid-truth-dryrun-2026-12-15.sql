-- ============================================================================
-- supabase-gsc-hybrid-truth-dryrun-2026-12-15.sql
--
-- ROLLBACK-ONLY DRY RUN and VIEWER RLS PROBE for the Hybrid Truth migration.
-- NOT a migration. Prepared, not run. Constantin decides whether and when it
-- runs (build plan stage 2; first review section "not checked").
--
-- Where: Supabase dashboard, project duiyifepitvugyulobqm, SQL Editor
-- (https://supabase.com/dashboard/project/duiyifepitvugyulobqm/sql/new), run as
-- the editor's role (postgres). Paste the WHOLE file at once.
--
-- What it does, in one transaction:
--   1. Runs the migration body exactly as in
--      db/supabase-gsc-hybrid-truth-2026-12-15.sql (its own begin and commit
--      removed; everything else byte for byte, md5 of the migration file with
--      LF line endings: 338211e1f122b851af68ef4a50ff0f97).
--   2. G1 to G4: RLS, policies, grants, the column grant, both functions'
--      EXECUTE privileges, one page-window signature, the watch rows.
--   3. G5 to G8: scratch clients, logins, prompts and GSC rows at the reserved
--      domain example.invalid; every constraint (composite keys, one site per
--      client, one connection per client, site_host CHECK, page_raw byte limit,
--      date floor, the prompt_pages same-client trigger); keyset paging of the
--      page window; then, as a viewer of client A through RLS: 0 rows of client
--      B in all five tables, no oauth_secret_id, manual mapping allowed,
--      citation mapping and another client's mapping refused, no update, no
--      Vault reader, no page window, anon refused; and the delete cascade.
--   4. Ends in a DELIBERATE error from pg_temp.rb_finish. PostgreSQL then rolls
--      back everything: the tables, the functions, the watch rows and every
--      scratch row. Nothing remains.
--
-- Expected answer: an error whose message starts
--   READBACK GSC: 29 pass, 0 fail.
-- Any message that does NOT start with READBACK is an unexpected error; it has
-- also rolled back, and its text names what broke.
--
-- Regenerate this file if the migration changes (the md5 above must match).
-- ============================================================================

begin;

-- ============================================================================
-- PART 1: the migration body.
-- ============================================================================
-- ============================================================================
-- supabase-gsc-hybrid-truth-2026-12-15.sql
--
-- Hybrid Truth Engine, stage 2 (docs/arch/hybrid-truth-engine.md section 4,
-- docs/arch/hybrid-truth-build-plan.md stage 2). NOT APPLIED. Constantin
-- applies it after a bg-verify review, then it is read back, then the push.
--
-- Rulings of 2026-12-15 ("Accept all defaults") that shape this file:
--   D4 one Search Console property per client: a partial unique index on
--      gsc_connections (client_id) where status <> 'revoked'.
--   D5 per-country data after release one: gsc_page_country_daily is NOT here.
--   D7 keep snapshots forever: no purge job.
--
-- One deliberate change from spec 3.1: the Vault reader lives in schema public,
-- not ops, because PostgREST exposes only public and the background function
-- reaches it through supabase.rpc(). It is service_role only, exactly as the
-- spec requires; anon and authenticated cannot execute it.
--
-- Order rule: this migration first, read back, then the push of the functions
-- that read these tables. The cron statement at the end stays commented out
-- until the push is live.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 4.1 gsc_connections: one Search Console property per client (D4)
-- ----------------------------------------------------------------------------
create table if not exists public.gsc_connections (
  id                 bigint generated always as identity primary key,
  client_id          integer not null references public.clients(id) on delete cascade,
  property           text not null,          -- 'sc-domain:example.com' or 'https://example.com/'
  site_host          text not null           -- host the property covers, lower case, no www (review F5)
                       check (site_host ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  auth_method        text not null check (auth_method in ('service_account','oauth')),
  oauth_secret_id    uuid,                   -- vault secret id, oauth only, never readable by users
  google_account     text,                   -- the Google login that granted oauth
  status             text not null default 'pending'
                       check (status in ('pending','active','error','revoked')),
  last_error         text check (last_error is null or last_error ~ '^[a-z_]{1,40}$'),
  backfill_from      date not null default date '2026-05-18',
  synced_through     date,
  last_sync_at       timestamptz,
  created_at         timestamptz not null default now(),
  created_by         uuid,
  check (backfill_from >= date '2026-05-18'),
  check (synced_through is null or synced_through >= date '2026-05-17'),
  check (auth_method = 'oauth' or oauth_secret_id is null),
  check (length(property) between 3 and 300),
  -- Lets every data table tie connection_id to its own client_id (re-review N7).
  constraint gsc_connections_id_client unique (id, client_id)
);
create unique index if not exists gsc_connections_one_per_client
  on public.gsc_connections (client_id) where status <> 'revoked';
create index if not exists gsc_connections_due
  on public.gsc_connections (synced_through) where status = 'active';
-- One client per site. Route A uses ONE service account that can read every
-- property any client granted it, so without this a second client could be
-- connected to the first client's site and read its data. Keyed on site_host,
-- not the property string, so 'sc-domain:example.com' and
-- 'https://example.com/' are the same site (review F5). gsc-connect also
-- refuses a host that is a parent or child of a connected host, which an index
-- cannot express, and connect is admin only for Route A.
create unique index if not exists gsc_connections_one_client_per_site
  on public.gsc_connections (site_host) where status <> 'revoked';

-- ----------------------------------------------------------------------------
-- 4.2 gsc_property_daily: property totals, the KPI source.
-- Both scopes in ONE row: there is no scope column a query could forget.
-- ----------------------------------------------------------------------------
create table if not exists public.gsc_property_daily (
  connection_id       bigint not null,
  client_id           integer not null references public.clients(id) on delete cascade,
  date                date not null,
  search_type         text not null check (search_type in ('web','webMultimodal','discover')),
  overall_clicks      integer not null default 0 check (overall_clicks >= 0),
  overall_impressions bigint  not null default 0 check (overall_impressions >= 0),
  overall_position    real,
  gen_clicks          integer not null default 0 check (gen_clicks >= 0),
  gen_impressions     bigint  not null default 0 check (gen_impressions >= 0),
  fetched_at          timestamptz not null default now(),
  primary key (connection_id, date, search_type),
  foreign key (connection_id, client_id) references public.gsc_connections (id, client_id) on delete cascade,
  check (date >= date '2026-05-18')
);
create index if not exists gsc_property_daily_client_date
  on public.gsc_property_daily (client_id, date);

-- ----------------------------------------------------------------------------
-- 4.3 gsc_page_daily: page rows, the quadrant source
-- ----------------------------------------------------------------------------
create table if not exists public.gsc_page_daily (
  connection_id       bigint not null,
  client_id           integer not null references public.clients(id) on delete cascade,
  date                date not null,
  search_type         text not null check (search_type in ('web','webMultimodal','discover')),
  -- btree keys are limited in BYTES (about 2,700); a non-ASCII URL can be 3
  -- bytes a character, so the limit is octet_length (review F8, re-review N4).
  page_raw            text not null check (octet_length(page_raw) <= 2048),
  page_norm           text not null,
  overall_clicks      integer not null default 0 check (overall_clicks >= 0),
  overall_impressions bigint  not null default 0 check (overall_impressions >= 0),
  overall_position    real,
  gen_clicks          integer not null default 0 check (gen_clicks >= 0),
  gen_impressions     bigint  not null default 0 check (gen_impressions >= 0),
  primary key (connection_id, date, search_type, page_raw),
  foreign key (connection_id, client_id) references public.gsc_connections (id, client_id) on delete cascade,
  check (date >= date '2026-05-18')
);
create index if not exists gsc_page_daily_client_norm_date
  on public.gsc_page_daily (client_id, page_norm, date);
create index if not exists gsc_page_daily_client_date
  on public.gsc_page_daily (client_id, date);

-- ----------------------------------------------------------------------------
-- 4.5 prompt_pages: which prompts belong to a page
-- ----------------------------------------------------------------------------
create table if not exists public.prompt_pages (
  prompt_id   integer not null references public.prompts(id) on delete cascade,
  client_id   integer not null references public.clients(id) on delete cascade,
  page_norm   text not null check (length(page_norm) between 1 and 2048),
  source      text not null check (source in ('citation','manual','suggested')),
  created_at  timestamptz not null default now(),
  primary key (prompt_id, page_norm)
);
create index if not exists prompt_pages_client_norm
  on public.prompt_pages (client_id, page_norm);

-- A row may only point at a prompt of its own client (same rule as the
-- composite FK on prompts.location_id).
create or replace function public.prompt_pages_same_client()
returns trigger
language plpgsql
set search_path = ''
as $fn$
begin
  if not exists (
    select 1 from public.prompts p
     where p.id = new.prompt_id and p.client_id = new.client_id
  ) then
    raise exception 'prompt_pages: prompt % does not belong to client %', new.prompt_id, new.client_id
      using errcode = '23514';
  end if;
  return new;
end
$fn$;

drop trigger if exists trg_prompt_pages_same_client on public.prompt_pages;
create trigger trg_prompt_pages_same_client
  before insert or update on public.prompt_pages
  for each row execute function public.prompt_pages_same_client();

-- ----------------------------------------------------------------------------
-- 4.6 gsc_page_quadrants: nightly snapshot the UI reads.
-- suggested_prompts is also the weekly cache for "Add Suggested Prompts".
-- ----------------------------------------------------------------------------
create table if not exists public.gsc_page_quadrants (
  connection_id     bigint not null,
  client_id         integer not null references public.clients(id) on delete cascade,
  as_of             date not null,
  window_days       smallint not null default 28 check (window_days between 1 and 366),
  page_norm         text not null,
  quadrant          text check (quadrant in ('validated_winner','zero_click_trap','hidden_ai_demand','ai_visibility_gap')),
  metrics           jsonb not null,
  suggested_prompts jsonb,
  computed_at       timestamptz not null default now(),
  primary key (connection_id, as_of, page_norm),  -- per connection (review F1)
  foreign key (connection_id, client_id) references public.gsc_connections (id, client_id) on delete cascade
);
create index if not exists gsc_page_quadrants_client_asof
  on public.gsc_page_quadrants (client_id, as_of desc);
create index if not exists gsc_page_quadrants_conn_asof
  on public.gsc_page_quadrants (connection_id, as_of desc);

-- ----------------------------------------------------------------------------
-- 4.7 RLS and grants
-- ----------------------------------------------------------------------------
alter table public.gsc_connections     enable row level security;
alter table public.gsc_property_daily  enable row level security;
alter table public.gsc_page_daily      enable row level security;
alter table public.prompt_pages        enable row level security;
alter table public.gsc_page_quadrants  enable row level security;

revoke all on public.gsc_connections, public.gsc_property_daily, public.gsc_page_daily,
              public.prompt_pages, public.gsc_page_quadrants
  from public, anon, authenticated;

-- gsc_connections: every column except oauth_secret_id and created_by.
grant select (id, client_id, property, site_host, auth_method, google_account, status, last_error,
              backfill_from, synced_through, last_sync_at, created_at)
  on public.gsc_connections to authenticated;
grant select on public.gsc_property_daily, public.gsc_page_daily, public.gsc_page_quadrants
  to authenticated;
grant select, insert, delete on public.prompt_pages to authenticated;

drop policy if exists gsc_connections_select on public.gsc_connections;
create policy gsc_connections_select on public.gsc_connections for select to authenticated
  using (public.is_admin() or public.has_client_access(client_id));

drop policy if exists gsc_property_daily_select on public.gsc_property_daily;
create policy gsc_property_daily_select on public.gsc_property_daily for select to authenticated
  using (public.is_admin() or public.has_client_access(client_id));

drop policy if exists gsc_page_daily_select on public.gsc_page_daily;
create policy gsc_page_daily_select on public.gsc_page_daily for select to authenticated
  using (public.is_admin() or public.has_client_access(client_id));

drop policy if exists gsc_page_quadrants_select on public.gsc_page_quadrants;
create policy gsc_page_quadrants_select on public.gsc_page_quadrants for select to authenticated
  using (public.is_admin() or public.has_client_access(client_id));

drop policy if exists prompt_pages_select on public.prompt_pages;
create policy prompt_pages_select on public.prompt_pages for select to authenticated
  using (public.is_admin() or public.has_client_access(client_id));

-- A viewer may save a manual mapping only; citation and suggested rows are
-- written by the service role.
drop policy if exists prompt_pages_insert on public.prompt_pages;
create policy prompt_pages_insert on public.prompt_pages for insert to authenticated
  with check ((public.is_admin() or public.has_client_access(client_id)) and source = 'manual');

drop policy if exists prompt_pages_delete on public.prompt_pages;
create policy prompt_pages_delete on public.prompt_pages for delete to authenticated
  using (public.is_admin() or public.has_client_access(client_id));

-- ----------------------------------------------------------------------------
-- gsc_page_window(): page sums over a date range, for the quadrant job.
-- Sums each column over days and the three types (spec 8.2: both allowed),
-- per normalized page; variants counts the raw URLs that collapsed into it,
-- so the job can label impressions an upper bound (spec 7.1). Keeps a large
-- site's 56 day read in the database instead of paging every row out.
-- Filtered by CONNECTION, not client (review F1): after a reconnect or a
-- property switch the revoked connection's rows stay, and summing by client
-- would double or mix them. Paged by KEYSET on page_norm (p_after, the last
-- page_norm of the previous call, null for the first) because PostgREST caps
-- every response at 1,000 rows (review F3) and offset paging skips or repeats
-- a page when another run writes in between (re-review N5). service_role only.
-- ----------------------------------------------------------------------------
create or replace function public.gsc_page_window(p_connection_id bigint, p_from date, p_to date,
                                                  p_after text, p_limit integer)
returns table (page_norm text, overall_clicks bigint, overall_impressions bigint,
               gen_clicks bigint, gen_impressions bigint, variants integer)
language sql
stable
security invoker
set search_path = ''
as $fn$
  select d.page_norm,
         sum(d.overall_clicks)::bigint,
         sum(d.overall_impressions)::bigint,
         sum(d.gen_clicks)::bigint,
         sum(d.gen_impressions)::bigint,
         count(distinct d.page_raw)::integer
    from public.gsc_page_daily d
   where d.connection_id = p_connection_id
     and d.date between p_from and p_to
     and (p_after is null or d.page_norm > p_after)
   group by d.page_norm
   order by d.page_norm
   limit least(greatest(p_limit, 1), 1000)
$fn$;

revoke all on function public.gsc_page_window(bigint, date, date, text, integer) from public, anon, authenticated;
grant execute on function public.gsc_page_window(bigint, date, date, text, integer) to service_role;

-- ----------------------------------------------------------------------------
-- Vault reader for Route A (spec 3.1). Returns the JSON key stored by
-- Constantin as Vault secret 'gsc_service_account', or null when absent.
-- service_role only. Never logged by its caller.
-- ----------------------------------------------------------------------------
create or replace function public.gsc_service_account_key()
returns text
language sql
stable
security definer
set search_path = ''
as $fn$
  select ds.decrypted_secret
    from vault.decrypted_secrets ds
   where ds.name = 'gsc_service_account'
   order by ds.created_at desc
   limit 1
$fn$;

revoke all on function public.gsc_service_account_key() from public, anon, authenticated;
grant execute on function public.gsc_service_account_key() to service_role;

-- ----------------------------------------------------------------------------
-- Watchdog expectation, disabled until the cron is scheduled (stage 7).
-- ----------------------------------------------------------------------------
insert into ops.watch_expectations (job, source, max_silence, consecutive, enabled, note) values
  ('gsc-sync', 'job_runs', interval '50 hours', 1, false,
   'Hybrid Truth daily GSC sync; enable after cron.schedule(''gsc-sync'')'),
  -- The worker's own row: a 202 from the trigger does not prove the worker's
  -- key gate passed (third review T1, first review F15).
  ('gsc-sync-worker', 'job_runs', interval '50 hours', 1, false,
   'Hybrid Truth sync worker; enable together with gsc-sync')
on conflict (job) do nothing;


-- ============================================================================
-- STAGE 7 ONLY, after the push is live and on Constantin's go. Not part of the
-- migration above.
-- ----------------------------------------------------------------------------
-- select cron.schedule('gsc-sync', '55 6 * * *', $job$
--   select net.http_post(
--     url     := 'https://app.getbrandgeo.com/.netlify/functions/gsc-schedule',
--     body    := '{}'::jsonb,
--     headers := jsonb_build_object('Content-Type','application/json',
--       'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
--   ); $job$);
-- update ops.watch_expectations set enabled = true where job in ('gsc-sync', 'gsc-sync-worker');
-- ============================================================================

-- ============================================================================
-- READBACK (run after applying; read only)
-- ----------------------------------------------------------------------------
-- R1 tables and RLS:
--   select c.relname, c.relrowsecurity
--     from pg_class c join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public'
--      and c.relname in ('gsc_connections','gsc_property_daily','gsc_page_daily',
--                        'prompt_pages','gsc_page_quadrants');
--   expect 5 rows, all true.
-- R2 policies:
--   select tablename, policyname, cmd from pg_policies
--    where tablename in ('gsc_connections','gsc_property_daily','gsc_page_daily',
--                        'prompt_pages','gsc_page_quadrants') order by 1,2;
--   expect 7 rows: one select each, plus insert and delete on prompt_pages.
-- R3 no anon grant, oauth_secret_id hidden:
--   select grantee, table_name, privilege_type from information_schema.role_table_grants
--    where table_name in ('gsc_connections','gsc_property_daily','gsc_page_daily',
--                         'prompt_pages','gsc_page_quadrants') and grantee in ('anon','public');
--   expect 0 rows.
--   select column_name from information_schema.column_privileges
--    where table_name = 'gsc_connections' and grantee = 'authenticated'
--      and column_name in ('oauth_secret_id','created_by');
--   expect 0 rows.
-- R4 Vault reader is service_role only:
--   select has_function_privilege('anon','public.gsc_service_account_key()','execute'),
--          has_function_privilege('authenticated','public.gsc_service_account_key()','execute'),
--          has_function_privilege('service_role','public.gsc_service_account_key()','execute');
--   expect false, false, true. The same three checks on
--   'public.gsc_page_window(bigint, date, date, text, integer)' expect false, false, true.
-- R5 RLS probe, inside a block that always rolls back (agency R3 pattern):
--   as a viewer of client A, select count(*) from each of the five tables
--   where client_id = B; expect 0 in every one.
-- ============================================================================

-- ============================================================================
-- ROLLBACK (only before any data matters; drops every snapshot)
-- ----------------------------------------------------------------------------
-- begin;
-- delete from ops.watch_expectations where job in ('gsc-sync', 'gsc-sync-worker');
-- drop function if exists public.gsc_page_window(bigint, date, date, text, integer);
-- drop function if exists public.gsc_service_account_key();
-- drop table if exists public.gsc_page_quadrants;
-- drop table if exists public.prompt_pages;
-- drop function if exists public.prompt_pages_same_client();
-- drop table if exists public.gsc_page_daily;
-- drop table if exists public.gsc_property_daily;
-- drop table if exists public.gsc_connections;
-- commit;
-- ============================================================================

-- ============================================================================
-- PART 2: read-back and viewer RLS probe, on the tables created above.
-- Runs as the editor's role (postgres). Scratch rows only, at the reserved
-- domain example.invalid; every one is rolled back by the error at the end.
-- ============================================================================

create or replace function pg_temp.rb(p_name text, p_ok boolean, p_got text)
returns void language plpgsql as $f$
begin
  perform set_config('rb.log', coalesce(current_setting('rb.log', true), '') || chr(10)
                     || case when coalesce(p_ok, false) then 'PASS ' else 'FAIL ' end
                     || p_name || ' [got ' || coalesce(p_got, 'null') || ']', true);
end $f$;

create or replace function pg_temp.rb_finish(p_section text)
returns void language plpgsql as $f$
declare
  v      text := coalesce(current_setting('rb.log', true), '');
  n_pass integer;
  n_fail integer;
  fails  text;
begin
  select count(*) filter (where l like 'PASS %'),
         count(*) filter (where l like 'FAIL %'),
         string_agg(l, ' | ') filter (where l like 'FAIL %')
    into n_pass, n_fail, fails
    from regexp_split_to_table(v, chr(10)) as l;
  raise exception using errcode = 'P0001',
    message = format('READBACK %s: %s pass, %s fail. %s Deliberate error: every row and table is rolled back. LOG:%s',
                     p_section, n_pass, n_fail,
                     coalesce('FAILURES: ' || fails || '.', 'No failure.'), v);
end $f$;

do $$ begin perform set_config('rb.log', '', true); end $$;

-- G1 to G4: structure, as the editor's role.
do $$
declare v_n integer; v_t text;
begin
  select count(*) into v_n from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relrowsecurity
     and c.relname in ('gsc_connections','gsc_property_daily','gsc_page_daily','prompt_pages','gsc_page_quadrants');
  perform pg_temp.rb('G1 RLS on all five tables', v_n = 5, v_n::text);

  select count(*), string_agg(tablename || '.' || cmd, ',' order by tablename, cmd) into v_n, v_t from pg_policies
   where schemaname = 'public'
     and tablename in ('gsc_connections','gsc_property_daily','gsc_page_daily','prompt_pages','gsc_page_quadrants');
  perform pg_temp.rb('G2 seven policies: one SELECT each, INSERT and DELETE on prompt_pages', v_n = 7, v_t);

  select count(*) into v_n from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon','PUBLIC')
     and table_name in ('gsc_connections','gsc_property_daily','gsc_page_daily','prompt_pages','gsc_page_quadrants');
  perform pg_temp.rb('G3 anon and PUBLIC hold no table grant', v_n = 0, v_n::text);

  select string_agg(column_name, ',' order by column_name) into v_t from information_schema.column_privileges
   where table_schema = 'public' and table_name = 'gsc_connections' and grantee = 'authenticated'
     and privilege_type = 'SELECT';
  perform pg_temp.rb('G3 authenticated reads site_host, never oauth_secret_id or created_by',
    v_t like '%site_host%' and v_t not like '%oauth_secret_id%' and v_t not like '%created_by%', v_t);

  perform pg_temp.rb('G4 Vault reader: anon no, authenticated no, service_role yes',
    not has_function_privilege('anon', 'public.gsc_service_account_key()', 'execute')
    and not has_function_privilege('authenticated', 'public.gsc_service_account_key()', 'execute')
    and has_function_privilege('service_role', 'public.gsc_service_account_key()', 'execute'), null);
  perform pg_temp.rb('G4 page window: anon no, authenticated no, service_role yes',
    not has_function_privilege('anon', 'public.gsc_page_window(bigint, date, date, text, integer)', 'execute')
    and not has_function_privilege('authenticated', 'public.gsc_page_window(bigint, date, date, text, integer)', 'execute')
    and has_function_privilege('service_role', 'public.gsc_page_window(bigint, date, date, text, integer)', 'execute'), null);
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'gsc_page_window';
  perform pg_temp.rb('G4 exactly one gsc_page_window signature', v_n = 1, v_n::text);
  select count(*) into v_n from ops.watch_expectations where job in ('gsc-sync', 'gsc-sync-worker') and not enabled;
  perform pg_temp.rb('G4 watch expectations gsc-sync and gsc-sync-worker present and disabled', v_n = 2, v_n::text);
end $$;

-- G5 onward: scratch data, constraints, the viewer probe.
do $$
declare
  sfx    text := substr(md5(random()::text), 1, 8);
  v_ua   uuid := gen_random_uuid();     -- viewer of client A
  v_ub   uuid := gen_random_uuid();     -- viewer of client B
  v_a    integer; v_b integer;
  v_pa   integer; v_pb integer;
  v_ca   bigint;  v_cb bigint;
  v_n    bigint;  v_n2 bigint;
  v_state text;   v_t text;
  v_hosta text;   v_hostb text;
begin
  v_hosta := 'readback-a-' || sfx || '.example.invalid';
  v_hostb := 'readback-b-' || sfx || '.example.invalid';

  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  select t.u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
         'readback-gsc-' || sfx || '-' || t.n || '@example.invalid', now(), now()
    from unnest(array[v_ua, v_ub]) with ordinality as t(u, n);
  insert into public.clients (name, slug, plan) values ('Readback GSC A', 'readback-gsc-a-' || sfx, 'growth') returning id into v_a;
  insert into public.clients (name, slug, plan) values ('Readback GSC B', 'readback-gsc-b-' || sfx, 'growth') returning id into v_b;
  insert into public.user_profiles (id, client_id, role) values (v_ua, v_a, 'viewer'), (v_ub, v_b, 'viewer');
  perform public.ensure_primary_client_location(v_a);
  perform public.ensure_primary_client_location(v_b);
  insert into public.prompts (client_id, text, category, is_active, position) values (v_a, 'readback prompt a', 'general', true, 1) returning id into v_pa;
  insert into public.prompts (client_id, text, category, is_active, position) values (v_b, 'readback prompt b', 'general', true, 1) returning id into v_pb;

  insert into public.gsc_connections (client_id, property, site_host, auth_method, status)
  values (v_a, 'sc-domain:' || v_hosta, v_hosta, 'service_account', 'active') returning id into v_ca;
  insert into public.gsc_connections (client_id, property, site_host, auth_method, oauth_secret_id, status)
  values (v_b, 'https://' || v_hostb || '/', v_hostb, 'oauth', gen_random_uuid(), 'active') returning id into v_cb;

  insert into public.gsc_property_daily (connection_id, client_id, date, search_type, overall_clicks, overall_impressions, gen_clicks, gen_impressions)
  values (v_ca, v_a, '2026-06-01', 'web', 10, 100, 1, 10), (v_cb, v_b, '2026-06-01', 'web', 20, 200, 2, 20);
  insert into public.gsc_page_daily (connection_id, client_id, date, search_type, page_raw, page_norm, overall_clicks, overall_impressions, gen_clicks, gen_impressions)
  values (v_ca, v_a, '2026-06-01', 'web', 'https://' || v_hosta || '/x', v_hosta || '/x', 10, 100, 1, 10),
         (v_ca, v_a, '2026-06-01', 'web', 'https://' || v_hosta || '/y', v_hosta || '/y', 5, 50, 0, 0),
         (v_cb, v_b, '2026-06-01', 'web', 'https://' || v_hostb || '/x', v_hostb || '/x', 20, 200, 2, 20);
  insert into public.gsc_page_quadrants (connection_id, client_id, as_of, page_norm, quadrant, metrics)
  values (v_ca, v_a, '2026-06-01', v_hosta || '/x', 'hidden_ai_demand', '{}'::jsonb),
         (v_cb, v_b, '2026-06-01', v_hostb || '/x', 'hidden_ai_demand', '{}'::jsonb);
  insert into public.prompt_pages (prompt_id, client_id, page_norm, source)
  values (v_pa, v_a, v_hosta || '/x', 'citation'), (v_pb, v_b, v_hostb || '/x', 'citation');

  -- G5 constraints
  v_state := 'no error';
  begin
    insert into public.gsc_property_daily (connection_id, client_id, date, search_type) values (v_ca, v_b, '2026-06-02', 'web');
  exception when others then v_state := sqlstate; end;
  perform pg_temp.rb('G5 a data row cannot pair connection A with client B (23503)', v_state = '23503', v_state);

  v_state := 'no error';
  begin
    insert into public.gsc_connections (client_id, property, site_host, auth_method, status)
    values (v_b, 'https://' || v_hosta || '/', v_hosta, 'service_account', 'pending');
  exception when others then v_state := sqlstate; end;
  perform pg_temp.rb('G5 the same site cannot be live on two clients (23505)', v_state = '23505', v_state);

  v_state := 'no error';
  begin
    insert into public.gsc_connections (client_id, property, site_host, auth_method, status)
    values (v_a, 'sc-domain:other-' || v_hosta, 'other-' || v_hosta, 'service_account', 'pending');
  exception when others then v_state := sqlstate; end;
  perform pg_temp.rb('G5 one live connection per client (23505)', v_state = '23505', v_state);

  v_state := 'no error';
  begin
    insert into public.gsc_connections (client_id, property, site_host, auth_method, status)
    values (v_a, 'sc-domain:x', 'Bad_Host', 'service_account', 'revoked');
  exception when others then v_state := sqlstate; end;
  perform pg_temp.rb('G5 site_host CHECK refuses an invalid host (23514)', v_state = '23514', v_state);

  v_state := 'no error';
  begin
    insert into public.gsc_page_daily (connection_id, client_id, date, search_type, page_raw, page_norm)
    values (v_ca, v_a, '2026-06-02', 'web', 'https://' || v_hosta || '/' || repeat(chr(26085), 700), 'x');
  exception when others then v_state := sqlstate; end;
  perform pg_temp.rb('G5 page_raw over 2048 bytes is refused (23514)', v_state = '23514', v_state);

  v_state := 'no error';
  begin
    insert into public.gsc_property_daily (connection_id, client_id, date, search_type) values (v_ca, v_a, '2026-05-17', 'web');
  exception when others then v_state := sqlstate; end;
  perform pg_temp.rb('G5 a date before 2026-05-18 is refused (23514)', v_state = '23514', v_state);

  v_state := 'no error';
  begin
    insert into public.prompt_pages (prompt_id, client_id, page_norm, source) values (v_pb, v_a, v_hosta || '/x', 'manual');
  exception when others then v_state := sqlstate; end;
  perform pg_temp.rb('G5 prompt_pages refuses a prompt of another client (23514)', v_state = '23514', v_state);

  -- G6 page window, keyset paging, as service_role
  set local role service_role;
  select string_agg(page_norm, ',' order by page_norm) into v_t
    from public.gsc_page_window(v_ca, '2026-06-01', '2026-06-01', null, 1);
  select v_t || '|' || coalesce(string_agg(page_norm, ',' order by page_norm), '') into v_t
    from public.gsc_page_window(v_ca, '2026-06-01', '2026-06-01', v_hosta || '/x', 1);
  reset role;
  perform pg_temp.rb('G6 page window pages by page_norm and never crosses connections',
    v_t = v_hosta || '/x|' || v_hosta || '/y', v_t);

  -- G7 viewer of A, through RLS
  perform set_config('request.jwt.claims', json_build_object('sub', v_ua, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ua::text, true);
  set local role authenticated;
  select count(*) into v_n from public.gsc_connections where client_id = v_b;
  select v_n + count(*) into v_n from public.gsc_property_daily where client_id = v_b;
  select v_n + count(*) into v_n from public.gsc_page_daily where client_id = v_b;
  select v_n + count(*) into v_n from public.gsc_page_quadrants where client_id = v_b;
  select v_n + count(*) into v_n from public.prompt_pages where client_id = v_b;
  select count(*) into v_n2 from public.gsc_property_daily where client_id = v_a;
  reset role;
  perform pg_temp.rb('G7 viewer A reads 0 rows of client B in all five tables', v_n = 0, v_n::text);
  perform pg_temp.rb('G7 viewer A reads its own rows', v_n2 = 1, v_n2::text);

  v_state := 'no error';
  begin
    set local role authenticated;
    perform oauth_secret_id from public.gsc_connections limit 1;
  exception when others then v_state := sqlstate; end;
  reset role;
  perform pg_temp.rb('G7 viewer A cannot select oauth_secret_id (42501)', v_state = '42501', v_state);

  v_state := 'no error';
  begin
    set local role authenticated;
    perform id, site_host from public.gsc_connections limit 1;
  exception when others then v_state := sqlstate; end;
  reset role;
  perform pg_temp.rb('G7 viewer A can select its connection columns', v_state = 'no error', v_state);

  v_state := 'no error';
  begin
    set local role authenticated;
    insert into public.prompt_pages (prompt_id, client_id, page_norm, source) values (v_pa, v_a, v_hosta || '/y', 'manual');
  exception when others then v_state := sqlstate; end;
  reset role;
  perform pg_temp.rb('G7 viewer A may add a manual mapping for its own prompt', v_state = 'no error', v_state);

  v_state := 'no error';
  begin
    set local role authenticated;
    insert into public.prompt_pages (prompt_id, client_id, page_norm, source) values (v_pa, v_a, v_hosta || '/z', 'citation');
  exception when others then v_state := sqlstate; end;
  reset role;
  perform pg_temp.rb('G7 viewer A may not write a citation mapping (42501)', v_state = '42501', v_state);

  v_state := 'no error';
  begin
    set local role authenticated;
    insert into public.prompt_pages (prompt_id, client_id, page_norm, source) values (v_pb, v_b, v_hostb || '/z', 'manual');
  exception when others then v_state := sqlstate; end;
  reset role;
  -- Refused either way: the BEFORE INSERT trigger prompt_pages_same_client runs
  -- as the viewer, cannot see client B's prompt and raises 23514 before the RLS
  -- WITH CHECK (42501) is reached. The live dry run of 2026-12-15 got 23514.
  perform pg_temp.rb('G7 viewer A may not map a page for client B (23514 or 42501)', v_state in ('23514', '42501'), v_state);

  v_state := 'no error';
  begin
    set local role authenticated;
    update public.gsc_connections set status = 'revoked' where id = v_ca;
  exception when others then v_state := sqlstate; end;
  reset role;
  perform pg_temp.rb('G7 viewer A cannot update a connection (42501)', v_state = '42501', v_state);

  set local role authenticated;
  delete from public.prompt_pages where client_id = v_b;
  reset role;
  select count(*) into v_n from public.prompt_pages where client_id = v_b;
  perform pg_temp.rb('G7 viewer A deletes 0 mappings of client B', v_n = 1, v_n::text);

  v_state := 'no error';
  begin
    set local role authenticated;
    perform public.gsc_service_account_key();
  exception when others then v_state := sqlstate; end;
  reset role;
  perform pg_temp.rb('G7 viewer A cannot call the Vault reader (42501)', v_state = '42501', v_state);

  v_state := 'no error';
  begin
    set local role authenticated;
    perform * from public.gsc_page_window(v_cb, '2026-06-01', '2026-06-01', null, 10);
  exception when others then v_state := sqlstate; end;
  reset role;
  perform pg_temp.rb('G7 viewer A cannot call the page window (42501)', v_state = '42501', v_state);

  v_state := 'no error';
  begin
    set local role anon;
    perform count(*) from public.gsc_property_daily;
  exception when others then v_state := sqlstate; end;
  reset role;
  perform pg_temp.rb('G7 anon reads nothing (42501)', v_state = '42501', v_state);

  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);

  -- G8 cascades: deleting a connection removes its data rows
  delete from public.gsc_connections where id = v_ca;
  select (select count(*) from public.gsc_property_daily where connection_id = v_ca)
       + (select count(*) from public.gsc_page_daily where connection_id = v_ca)
       + (select count(*) from public.gsc_page_quadrants where connection_id = v_ca) into v_n;
  perform pg_temp.rb('G8 deleting a connection cascades to its data rows', v_n = 0, v_n::text);
end $$;

select pg_temp.rb_finish('GSC');

rollback;
