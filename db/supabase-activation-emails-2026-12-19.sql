-- supabase-activation-emails-2026-12-19.sql
-- Roadmap item 6: four activation emails, their opt-out, and "email me a new link".
--
-- STAGE 1 (this transaction): tables, two functions, two new invite link sources.
--   Sends nothing. Apply BEFORE the code is deployed: with the old source check the
--   new functions would fall back to the 24 hour Supabase invite.
-- STAGE 2 (commented, at the end): the daily cron job and its watch row. Only after
--   the code is live and ACTIVATION_EMAILS_FROM is set in Netlify.
--
-- Who writes: netlify/functions/activation-emails.js and email-unsubscribe.js, with the
-- service role. No address and no link token is stored here.

begin;
set local lock_timeout = '5s';

alter table public.client_invite_links drop constraint if exists client_invite_links_source_check;
alter table public.client_invite_links add constraint client_invite_links_source_check
  check (source in ('onboard-client', 'explee-import', 'resend-invite', 'agency-admin', 'invite-renew', 'activation-email'));

-- One row per person and kind: nobody gets the same email twice.
create table if not exists public.activation_emails (
  id         bigint generated always as identity primary key,
  user_id    uuid        not null references auth.users(id) on delete cascade,
  client_id  integer     null references public.clients(id) on delete cascade,
  kind       text        not null check (kind in ('invite_reminder', 'setup_unfinished', 'results_ready', 'inactive_week')),
  variant    text        null,
  -- claimed: about to send. failed: the mail service refused it, may be retried.
  -- unknown: no clear answer, never retried (a missing email is better than a double one).
  status     text        not null default 'claimed' check (status in ('claimed', 'sent', 'failed', 'unknown')),
  attempts   integer     not null default 1 check (attempts between 1 and 3),
  claimed_at timestamptz not null default now(),
  sent_at    timestamptz null,
  error      text        null,
  constraint activation_emails_once unique (user_id, kind)
);
create index if not exists activation_emails_client_idx on public.activation_emails (client_id);

-- People who asked for no more optional email ('person'), or whom we excluded ('admin').
create table if not exists public.email_optouts (
  user_id    uuid        primary key references auth.users(id) on delete cascade,
  reason     text        not null default 'person' check (reason in ('person', 'admin')),
  created_at timestamptz not null default now()
);

-- sha256 of the token in each email's unsubscribe link.
create table if not exists public.email_unsubscribe_tokens (
  token_hash text        primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id    uuid        not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists email_unsubscribe_tokens_user_idx on public.email_unsubscribe_tokens (user_id);

-- When a person last had the dashboard open. Sign-in times alone say "away" about a
-- person who is looking at the screen right now.
create table if not exists public.user_last_seen (
  user_id uuid        primary key references auth.users(id) on delete cascade,
  seen_at timestamptz not null default now()
);

alter table public.user_last_seen           enable row level security;
alter table public.activation_emails        enable row level security;
alter table public.email_optouts            enable row level security;
alter table public.email_unsubscribe_tokens enable row level security;
revoke all on public.user_last_seen, public.activation_emails, public.email_optouts, public.email_unsubscribe_tokens from public, anon, authenticated, service_role;
grant select, update on public.activation_emails to service_role;
grant select, insert on public.email_optouts to service_role;
grant select on public.email_unsubscribe_tokens to service_role;

-- The dashboard calls this while it is open. It can only mark the caller, and writes at
-- most once a minute.
create or replace function public.touch_last_seen()
returns void language sql security definer set search_path to '' as $$
  insert into public.user_last_seen as s (user_id, seen_at)
  select u.id, now() from auth.users u where u.id = auth.uid()
  on conflict (user_id) do update set seen_at = excluded.seen_at
   where s.seen_at < excluded.seen_at - interval '1 minute'
$$;

-- Who is due one email now. p_from is the switch date: only things that happened on or
-- after it count, so switching on never mails the past unless the date says so.
-- "Last seen" is the latest of the last sign-in, the last session refresh and the last time
-- the dashboard was open, because a person who stays signed in does not sign in again.
create or replace function public.activation_due(p_from timestamptz, p_now timestamptz default now())
returns table (user_id uuid, client_id integer, client_name text, kind text, variant text, answers integer, named integer)
language sql stable security definer set search_path to '' as $$
  with admin_domains as (
    select distinct lower(split_part(a.email, '@', 2)) as d
      from public.user_profiles ap join auth.users a on a.id = ap.id
     where ap.role = 'admin'
       and lower(split_part(a.email, '@', 2)) not in ('gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com')
  ),
  people as (
    select u.id, u.created_at, u.invited_at,
           (u.last_sign_in_at is null and u.email_confirmed_at is null) as never_in,
           greatest(u.last_sign_in_at, (select max(s.updated_at) from auth.sessions s where s.user_id = u.id),
                    (select ls.seen_at from public.user_last_seen ls where ls.user_id = u.id)) as seen,
           up.id is not null as has_profile, up.role, up.client_id, c.name as client_name
      from auth.users u
      left join public.user_profiles up on up.id = u.id
      left join public.clients c on c.id = up.client_id
      left join public.accounts ac on ac.id = c.account_id
     where p_from is not null and p_now is not null
       and u.email like '%_@_%' and u.deleted_at is null
       and (u.banned_until is null or u.banned_until <= p_now)
       and (up.id is null or (up.role = 'viewer' and up.client_id is not null))
       and coalesce(c.category, '') not in ('research', 'archived', 'test')
       and coalesce(ac.kind, 'direct') = 'direct'
       and lower(split_part(u.email, '@', 2)) <> 'getbrandgeo.com'
       and lower(split_part(u.email, '@', 2)) not in (select d from admin_domains)
       and not exists (select 1 from public.affiliates af where af.user_id = u.id or lower(af.email) = lower(u.email))
       and not exists (select 1 from public.email_optouts o where o.user_id = u.id)
       and not exists (select 1 from public.activation_emails e
                        where e.user_id = u.id and e.status <> 'failed' and e.claimed_at > p_now - interval '3 days')
  ),
  candidates as (
    -- 1. Invited, never signed in, and the newest link has run out. Never while it still
    --    works, because a new link closes the old one. A link that reached nobody does not
    --    count, and a link we withdrew means no email.
    select p.id, p.client_id, p.client_name, 1 as rank, 'invite_reminder' as kind, null::text as variant, null::timestamptz as since
      from people p
      join lateral (select l.created_at, l.expires_at, l.accepted_at, l.revoked_reason from public.client_invite_links l
                     where l.user_id = p.id and l.revoked_reason is distinct from 'send_failed'
                     order by l.created_at desc, l.id desc limit 1) l on true
     where p.never_in and p.has_profile and l.accepted_at is null
       and l.revoked_reason is distinct from 'revoked'
       and l.expires_at <= p_now and l.created_at >= p_from
    union all
    -- 2a. Signed up on the site and never confirmed the address. Not people somebody invited.
    select p.id, null, null, 2, 'setup_unfinished', 'unconfirmed', null
      from people p
     where p.never_in and not p.has_profile
       and not exists (select 1 from public.user_clients uc where uc.user_id = p.id)
       and not exists (select 1 from public.client_invite_links l where l.user_id = p.id)
       and coalesce(p.invited_at, p.created_at) between greatest(p_from, p_now - interval '30 days') and p_now - interval '24 hours'
    union all
    -- 2b. Signed in and never added a brand.
    select p.id, null, null, 2, 'setup_unfinished', 'no_brand', null
      from people p
     where not p.never_in and not p.has_profile
       and not exists (select 1 from public.user_clients uc where uc.user_id = p.id)
       and p.seen between greatest(p_from, p_now - interval '30 days') and p_now - interval '24 hours'
    union all
    -- 2c. Has a brand, but no question is being checked and nothing was collected.
    select p.id, p.client_id, p.client_name, 2, 'setup_unfinished', 'no_questions', null
      from people p
     where not p.never_in and p.has_profile
       and p.seen between greatest(p_from, p_now - interval '30 days') and p_now - interval '24 hours'
       and not exists (select 1 from public.prompts q where q.client_id = p.client_id and q.is_active)
       and not exists (select 1 from public.ai_results r where r.client_id = p.client_id and r.status = 'ok')
    union all
    -- 3. The first answers arrived after the person was last here.
    select p.id, p.client_id, p.client_name, 3, 'results_ready', null, f.first_ok
      from people p
      join lateral (select min(r.checked_at) at time zone 'utc' as first_ok from public.ai_results r
                     where r.client_id = p.client_id and r.status = 'ok') f on true
     where not p.never_in and p.has_profile and f.first_ok > p.seen + interval '4 minutes'
       and f.first_ok between greatest(p_from, p_now - interval '14 days') and p_now - interval '1 hour'
    union all
    -- 4. Away for a week, with new answers since.
    select p.id, p.client_id, p.client_name, 4, 'inactive_week', null, p.seen
      from people p
     where not p.never_in and p.has_profile
       and p.seen >= p_from and p.seen <= p_now - interval '7 days'
       and exists (select 1 from public.ai_results r where r.client_id = p.client_id and r.status = 'ok'
                      and r.checked_at > p.seen at time zone 'utc')
  ),
  pick as (
    select distinct on (c.id) c.*
      from candidates c
     where not exists (select 1 from public.activation_emails e
                        where e.user_id = c.id and e.kind = c.kind
                          and not (e.status = 'failed' and e.attempts < 3 and e.claimed_at <= p_now - interval '20 hours'))
     order by c.id, c.rank
  )
  select k.id, k.client_id, k.client_name, k.kind, k.variant, coalesce(n.answers, 0)::integer, coalesce(n.named, 0)::integer
    from pick k
    left join lateral (select count(*) as answers, count(*) filter (where r.brand_mentioned) as named
                         from public.ai_results r
                        where k.since is not null and r.client_id = k.client_id and r.status = 'ok'
                          and r.checked_at >= k.since at time zone 'utc'
                          and r.checked_at <= p_now at time zone 'utc') n on true
   order by k.rank, k.id
$$;

-- Take one email before it is sent. Null: already taken, opted out, or not retryable.
create or replace function public.activation_claim(p_user uuid, p_kind text, p_client integer, p_variant text, p_hash text)
returns bigint language plpgsql security definer set search_path to '' as $$
declare v_id bigint;
begin
  if exists (select 1 from public.email_optouts o where o.user_id = p_user) then return null; end if;
  insert into public.activation_emails as e (user_id, client_id, kind, variant)
  values (p_user, p_client, p_kind, p_variant)
  on conflict on constraint activation_emails_once do update
     set status = 'claimed', attempts = e.attempts + 1, claimed_at = now(), error = null,
         client_id = excluded.client_id, variant = excluded.variant
   where e.status = 'failed' and e.attempts < 3 and e.claimed_at <= now() - interval '20 hours'
  returning e.id into v_id;
  if v_id is null then return null; end if;
  insert into public.email_unsubscribe_tokens (token_hash, user_id) values (p_hash, p_user);
  return v_id;
end $$;

revoke all on function public.activation_due(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.activation_claim(uuid, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.activation_due(timestamptz, timestamptz) to service_role;
grant execute on function public.activation_claim(uuid, text, integer, text, text) to service_role;
revoke all on function public.touch_last_seen() from public, anon, authenticated, service_role;
grant execute on function public.touch_last_seen() to authenticated;

commit;

-- READ BACK (expect 4 tables with RLS on, 3 functions, 6 sources, 0 rows)
-- select relname, relrowsecurity from pg_class where relname in ('user_last_seen','activation_emails','email_optouts','email_unsubscribe_tokens');
-- select proname, proacl from pg_proc where proname in ('activation_due','activation_claim','touch_last_seen');
-- select pg_get_constraintdef(oid) from pg_constraint where conname = 'client_invite_links_source_check';
-- select kind, variant, count(*) from public.activation_due('2026-12-20') group by 1, 2;

-- STAGE 2, after the deploy and ACTIVATION_EMAILS_FROM. Daily, 08:10 UTC.
-- select cron.schedule('activation-emails', '10 8 * * *', $job$
--   select net.http_post(url := 'https://app.getbrandgeo.com/.netlify/functions/activation-emails', body := '{}'::jsonb, timeout_milliseconds := 30000,
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')));
-- $job$);
-- insert into ops.watch_expectations (job, source, max_silence, consecutive, enabled, note)
-- values ('activation-emails', 'job_runs', interval '50 hours', 1, true, 'Daily activation emails, 08:10 UTC')
-- on conflict (job) do nothing;

-- ROLLBACK (the link rows of the two new sources are renamed, not deleted)
-- select cron.unschedule('activation-emails'); delete from ops.watch_expectations where job = 'activation-emails';
-- begin;
-- drop function if exists public.activation_claim(uuid, text, integer, text, text);
-- drop function if exists public.activation_due(timestamptz, timestamptz);
-- drop function if exists public.touch_last_seen();
-- drop table if exists public.user_last_seen, public.email_unsubscribe_tokens, public.activation_emails;  -- keep email_optouts: it holds people's choices
-- update public.client_invite_links set source = 'resend-invite' where source in ('invite-renew', 'activation-email');
-- alter table public.client_invite_links drop constraint client_invite_links_source_check;
-- alter table public.client_invite_links add constraint client_invite_links_source_check
--   check (source in ('onboard-client', 'explee-import', 'resend-invite', 'agency-admin'));
-- commit;
