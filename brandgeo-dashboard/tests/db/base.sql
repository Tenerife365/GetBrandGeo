-- The tables the wallet touches, as production had them before the agency
-- migration (which the test applies on top, then the wallet migration).
create table public.clients (
  id serial primary key, name text not null, plan text default 'free', plan_source text, plan_grant_until date, plan_grant_note text,
  category text not null default 'active' check (category in ('active','free','test','research','archived')),
  refresh_cadence text default 'manual', last_refresh_at timestamptz, brand_website text, engines_enabled jsonb, brand_aliases text[], known_competitors text[],
  default_market_id text default 'WW', default_region_id text default 'ALL', stripe_customer_id text, stripe_subscription_id text,
  created_at timestamp default now());
create table public.user_profiles (id uuid primary key, client_id integer references public.clients(id), role text, created_at timestamp default now());
create table public.user_clients (user_id uuid not null, client_id integer not null references public.clients(id) on delete cascade,
  role text, created_at timestamptz default now(), primary key (user_id, client_id));
create table public.prompts (id serial primary key, client_id integer references public.clients(id) on delete cascade, text text not null, is_active boolean default true, position integer, location_id bigint);
create table public.client_locations (id bigserial primary key, client_id integer not null, market_id text, region_id text, is_primary boolean, archived_at timestamptz);
create table public.collection_runs (id bigserial primary key, client_id integer not null references public.clients(id) on delete cascade,
  trigger text not null default 'manual', force boolean not null default false, total_jobs integer not null default 0, created_by uuid, created_at timestamptz not null default now());
create table public.collection_jobs (id bigserial primary key, run_id bigint not null references public.collection_runs(id) on delete cascade,
  client_id integer not null references public.clients(id) on delete cascade, prompt_id integer not null references public.prompts(id) on delete cascade,
  prompt_text text not null, client_config jsonb not null, market_id text, market_label text, region_label text, engines text[] not null,
  status text not null default 'pending', attempts integer not null default 0, scheduled_for timestamptz not null default now(),
  claimed_at timestamptz, finished_at timestamptz, error text, created_at timestamptz not null default now(), location_id bigint, region_id text);
create table public.ai_results (id serial primary key, prompt_id integer references public.prompts(id) on delete cascade, llm text not null,
  checked_at timestamp default now(), client_id integer references public.clients(id), status text not null default 'ok', error_code text,
  response_text text, cost_eur numeric, run_id bigint, model text, brand_mentioned boolean, location_id bigint, asked_market_id text, asked_region_id text);
create unique index uq_ai_results_run_prompt_llm on public.ai_results (run_id, prompt_id, llm);
create table public.client_events (id bigserial primary key, client_id integer not null, actor uuid, type text not null, from_plan text, to_plan text,
  meta jsonb not null default '{}', created_at timestamptz not null default now());
create table public.job_runs (id bigserial primary key, job text not null, ran_at timestamptz not null default now(), ok boolean not null, detail jsonb);
create table public.plan_prompt_caps (plan text primary key, prompt_cap integer check (prompt_cap >= 0), updated_at timestamptz default now(), site_allowance integer check (site_allowance >= 0));
create function public.is_admin() returns boolean language sql stable security definer set search_path to '' as
  $$ select coalesce((select role = 'admin' from public.user_profiles where id = auth.uid()), false) $$;
create function public.get_my_client_id() returns integer language sql stable security definer set search_path to '' as
  $$ select client_id from public.user_profiles where id = auth.uid() $$;
create function public.has_client_access(cid integer) returns boolean language sql stable security definer set search_path to '' as
  $$ select cid = public.get_my_client_id() or exists (select 1 from public.user_clients uc where uc.user_id = auth.uid() and uc.client_id = cid) $$;
create function public.sum_cost_eur(p_since timestamptz, p_client_id integer default null) returns numeric language sql stable set search_path to 'public' as
  $$ select coalesce(sum(cost_eur), 0) from public.ai_results where checked_at >= p_since and (p_client_id is null or client_id = p_client_id) $$;
create function public.claim_collection_jobs(batch_size integer) returns setof public.collection_jobs language sql security definer set search_path to '' as $$
  update public.collection_jobs j set status = 'running', claimed_at = now(), attempts = attempts + 1
   where j.id in (select id from public.collection_jobs where status = 'pending' and scheduled_for <= now() order by scheduled_for limit batch_size for update skip locked)
  returning j.* $$;
create table public.recommendation_runs (id bigserial primary key, client_id integer not null, generated_at timestamptz not null default now());
create table public.seo_pages (id bigserial primary key, client_id integer not null, url text, audit jsonb);
