-- ============================================================================
-- supabase-wallet-2026-12-18.sql
-- The wallet, step A: balance, ledger, charging for checks. Design:
-- docs/arch/wallet.md. No top-up and no free credit yet (steps B and C).
--
-- ORDER: apply and read back BEFORE the dashboard push that uses it. On its own
-- it changes nothing a customer sees: no wallet row exists until wallet_open()
-- is called, and only brands on plan 'wallet' or 'wallet_trial' are charged.
--
-- All amounts are integer cents. Every balance change and its ledger line are
-- written together by wallet_post(), in one transaction, under a row lock.
--
-- This project grants EXECUTE on new functions to anon and authenticated by
-- default. The REVOKE block near the end is what keeps the money functions out
-- of the browser's reach. Test: tests/db/wallet.test.js.
--
-- Rollback: db/supabase-wallet-2026-12-18-rollback.sql.
-- ============================================================================

begin;
-- Better to stop and try again than to queue every reader behind a waiting lock.
set local lock_timeout = '3s';

-- ── Tables ──────────────────────────────────────────────────────────────────

create table public.wallets (
  account_id         integer     primary key references public.accounts(id) on delete restrict,
  -- Below zero only through a refund or a dispute. A check can never do it.
  balance_cents      bigint      not null default 0,
  -- Money really paid in, minus money paid back. Above zero opens the paid features.
  paid_cents         bigint      not null default 0,
  unit_price_cents   integer     not null default 29 check (unit_price_cents > 0),
  stripe_customer_id text,
  frozen_at          timestamptz,
  -- Set when the brand joined an agency and this balance moved to its wallet.
  merged_into        integer     references public.wallets(account_id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.wallet_transactions (
  id              bigint      generated always as identity primary key,
  account_id      integer     not null references public.wallets(account_id) on delete restrict,
  kind            text        not null check (kind in
                    ('free_credit','topup','bonus','topup_refund','bonus_refund','checks','unanswered','adjustment','transfer')),
  amount_cents    bigint      not null check (amount_cents <> 0),
  balance_after   bigint      not null,
  client_id       integer,
  run_id          bigint,
  job_id          bigint,
  checks          integer,
  stripe_ref      text,
  note            text,
  created_by      uuid,
  idempotency_key text        not null unique,
  created_at      timestamptz not null default now()
);
create index wallet_transactions_account_idx on public.wallet_transactions (account_id, id desc);

create or replace function public.wallet_transactions_append_only()
returns trigger language plpgsql set search_path to '' as $$
begin
  raise exception using errcode = 'P0001', message = 'wallet_ledger_append_only',
    detail = 'A ledger line is never changed or deleted. Post a correcting line instead.';
end $$;
create trigger trg_wallet_transactions_append_only
  before update or delete or truncate on public.wallet_transactions
  for each statement execute function public.wallet_transactions_append_only();

alter table public.collection_runs
  add column if not exists unit_price_cents   integer,
  add column if not exists charged_account_id integer,
  add column if not exists request_key        uuid;
create unique index if not exists uq_collection_runs_request_key
  on public.collection_runs (request_key) where request_key is not null;
create index if not exists idx_collection_runs_charged
  on public.collection_runs (charged_account_id, created_at) where charged_account_id is not null;

alter table public.collection_jobs
  add column if not exists charged_cents integer not null default 0,
  add column if not exists settled_at    timestamptz;
create index if not exists idx_collection_jobs_unsettled
  on public.collection_jobs (id) where charged_cents > 0 and settled_at is null;

insert into public.plan_prompt_caps (plan, prompt_cap, site_allowance)
values ('wallet_trial', 10, 1), ('wallet', 200, 3)
on conflict (plan) do nothing;

-- ── Reading ─────────────────────────────────────────────────────────────────

alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;
create policy wallets_select on public.wallets for select to authenticated
  using ((select public.is_admin()) or public.is_account_member(account_id));
create policy wallet_transactions_select on public.wallet_transactions for select to authenticated
  using ((select public.is_admin()) or public.is_account_member(account_id));
revoke all on public.wallets, public.wallet_transactions from public, anon, authenticated;
grant select on public.wallets, public.wallet_transactions to authenticated;

-- ── The only writer of a balance ────────────────────────────────────────────
-- Returns the new balance, or null when this key was already posted.

create function public.wallet_post(
  p_account_id integer, p_kind text, p_amount_cents bigint, p_key text,
  p_client_id integer default null, p_run_id bigint default null, p_job_id bigint default null,
  p_checks integer default null, p_stripe_ref text default null, p_note text default null, p_actor uuid default null)
returns bigint language plpgsql security definer set search_path to '' as $$
declare
  v_balance bigint;
  v_next    integer;
begin
  -- The brand may have joined an agency since: follow the money.
  loop
    select w.balance_cents, w.merged_into into v_balance, v_next from public.wallets w where w.account_id = p_account_id for update;
    if not found then
      raise exception using errcode = 'P0001', message = 'wallet_missing', detail = 'This account has no wallet.';
    end if;
    exit when v_next is null;
    p_account_id := v_next;
  end loop;
  if exists (select 1 from public.wallet_transactions t where t.idempotency_key = p_key) then
    return null;
  end if;
  v_balance := v_balance + p_amount_cents;
  update public.wallets w
     set balance_cents = v_balance,
         paid_cents    = w.paid_cents + case when p_kind in ('topup', 'topup_refund') then p_amount_cents else 0 end,
         updated_at    = now()
   where w.account_id = p_account_id;
  insert into public.wallet_transactions
    (account_id, kind, amount_cents, balance_after, client_id, run_id, job_id, checks, stripe_ref, note, created_by, idempotency_key)
  values
    (p_account_id, p_kind, p_amount_cents, v_balance, p_client_id, p_run_id, p_job_id, p_checks, p_stripe_ref, p_note, p_actor, p_key);
  return v_balance;
end $$;

-- The account that holds this one's money now: itself, or the agency it joined.
create function public.wallet_holder(p_account_id integer)
returns integer language sql stable security definer set search_path to '' as $$
  with recursive h(id, next) as (
    select w.account_id, w.merged_into from public.wallets w where w.account_id = p_account_id
    union
    select w.account_id, w.merged_into from h join public.wallets w on w.account_id = h.next
  )
  select coalesce((select h.id from h where h.next is null), p_account_id)
$$;

-- ── Which wallet plan an account is on ──────────────────────────────────────

create function public.wallet_plan_for(p_account_id integer)
returns text language sql stable security definer set search_path to '' as $$
  select case when coalesce((select w.paid_cents from public.wallets w where w.account_id = p_account_id), 0) > 0
              then 'wallet' else 'wallet_trial' end
$$;

-- Puts the account's wallet brands on that plan. p_from_free also moves brands
-- on 'free'. Brands on any other plan keep it. Every change is recorded.
create function public.wallet_apply_plan(p_account_id integer, p_from_free boolean, p_reason text, p_actor uuid default null)
returns integer language plpgsql security definer set search_path to '' as $$
declare
  v_plan text;
  v_n    integer;
begin
  p_account_id := public.wallet_holder(p_account_id);
  v_plan := public.wallet_plan_for(p_account_id);
  with target as (
    select c.id, c.plan from public.clients c
     where c.account_id = p_account_id
       and c.category in ('active', 'free', 'test')
       and c.plan <> v_plan
       and (c.plan in ('wallet', 'wallet_trial') or (p_from_free and c.plan = 'free'))
       for update
  ), upd as (
    update public.clients c
       set plan = v_plan, plan_source = 'wallet', plan_grant_until = null, plan_grant_note = null,
           -- Nobody is charged for a run they did not ask for.
           refresh_cadence = case when t.plan = 'free' then 'manual' else c.refresh_cadence end
      from target t where c.id = t.id
    returning c.id, t.plan as from_plan
  ), ev as (
    insert into public.client_events (client_id, actor, type, from_plan, to_plan, meta)
    select u.id, p_actor, 'plan_change', u.from_plan, v_plan, jsonb_build_object('reason', p_reason, 'account_id', p_account_id)
      from upd u
    returning 1
  )
  select count(*) into v_n from ev;
  return v_n;
end $$;

-- Opens an empty wallet and moves the account's free brands to it.
create function public.wallet_open(p_account_id integer, p_actor uuid default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_moved integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('account:' || p_account_id::text, 0));
  if not exists (select 1 from public.accounts a where a.id = p_account_id) then
    raise exception using errcode = 'P0001', message = 'account_not_found', detail = 'No account exists with this id.';
  end if;
  insert into public.wallets (account_id) values (p_account_id) on conflict (account_id) do nothing;
  v_moved := public.wallet_apply_plan(p_account_id, true, 'wallet_open', p_actor);
  return jsonb_build_object('account_id', p_account_id, 'brands_moved', v_moved);
end $$;

-- A correction by an admin, never money paid in: it does not open paid features.
create function public.wallet_adjust(p_account_id integer, p_amount_cents bigint, p_note text, p_actor uuid, p_key uuid)
returns bigint language plpgsql security definer set search_path to '' as $$
begin
  if p_amount_cents is null or p_amount_cents = 0 or abs(p_amount_cents) > 100000 then
    raise exception using errcode = 'P0001', message = 'bad_amount', detail = 'Between 1 and 100000 cents, either sign.';
  end if;
  if p_key is null or p_actor is null or length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception using errcode = 'P0001', message = 'note_required', detail = 'A correction needs a person, a key and a reason.';
  end if;
  return public.wallet_post(p_account_id, 'adjustment', p_amount_cents, 'adjustment:' || p_key::text,
                            p_note => left(btrim(p_note), 300), p_actor => p_actor);
end $$;

-- ── Charging a run ──────────────────────────────────────────────────────────
-- One transaction: check, insert the run and its jobs, take the money.
-- A refusal is an answer ({ok: false, reason}), not an error, and writes nothing.

create function public.wallet_enqueue_run(
  p_client_id integer, p_trigger text, p_created_by uuid, p_request_key uuid, p_expected_cents bigint, p_jobs jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_acc     integer;
  v_wallet  public.wallets%rowtype;
  v_plan    text;
  v_run     public.collection_runs%rowtype;
  v_run_id  bigint;
  v_jobs    integer;
  v_checks  integer;
  v_cents   bigint;
  v_month   timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  v_cost    numeric;
  v_kept    bigint;
begin
  if p_request_key is null then
    raise exception using errcode = 'P0001', message = 'request_key_required', detail = 'A charged run needs a request key.';
  end if;
  v_acc := public.account_lock_brand(p_client_id);

  select * into v_run from public.collection_runs r where r.request_key = p_request_key;
  if found then
    if v_run.client_id <> p_client_id then
      return jsonb_build_object('ok', false, 'reason', 'request_key_mismatch');
    end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'run_id', v_run.id, 'total_jobs', v_run.total_jobs);
  end if;

  select c.plan into v_plan from public.clients c where c.id = p_client_id;
  if v_plan is null or v_plan not in ('wallet', 'wallet_trial') then
    return jsonb_build_object('ok', false, 'reason', 'not_wallet_plan');
  end if;
  select * into v_wallet from public.wallets w where w.account_id = v_acc for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'wallet_missing'); end if;
  if v_wallet.frozen_at is not null then return jsonb_build_object('ok', false, 'reason', 'wallet_frozen'); end if;

  -- What the caller wants asked, checked against the database.
  if jsonb_typeof(p_jobs) is distinct from 'array' or jsonb_array_length(p_jobs) = 0 then
    return jsonb_build_object('ok', false, 'reason', 'nothing_to_check');
  end if;
  select count(*), sum(jsonb_array_length(j.value -> 'engines')) into v_jobs, v_checks
    from jsonb_array_elements(p_jobs) j;
  if exists (select 1 from jsonb_array_elements(p_jobs) j
              where jsonb_array_length(j.value -> 'engines') = 0
                 or (select count(*) <> count(distinct e) from jsonb_array_elements_text(j.value -> 'engines') e))
     or (select count(*) <> count(distinct (j.value ->> 'prompt_id')) from jsonb_array_elements(p_jobs) j) then
    raise exception using errcode = 'P0001', message = 'bad_jobs', detail = 'Empty or repeated engines or prompts.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_jobs) j
              where not exists (select 1 from public.prompts p
                                 where p.id = (j.value ->> 'prompt_id')::integer
                                   and p.client_id = p_client_id and p.is_active
                                   and p.text = j.value ->> 'prompt_text')) then
    return jsonb_build_object('ok', false, 'reason', 'prompts_changed');
  end if;
  if exists (select 1 from jsonb_array_elements(p_jobs) j where length(j.value ->> 'prompt_text') > 500) then
    return jsonb_build_object('ok', false, 'reason', 'prompt_too_long');
  end if;

  v_cents := v_checks::bigint * v_wallet.unit_price_cents;
  if p_expected_cents is distinct from v_cents then
    return jsonb_build_object('ok', false, 'reason', 'price_changed', 'checks', v_checks, 'cents', v_cents, 'balance_cents', v_wallet.balance_cents);
  end if;
  if v_wallet.balance_cents < v_cents then
    return jsonb_build_object('ok', false, 'reason', 'insufficient_balance', 'checks', v_checks, 'cents', v_cents, 'balance_cents', v_wallet.balance_cents);
  end if;

  -- A refused answer is refunded, but the engine still bills us. So our cost this
  -- month may not pass EUR 3 plus 60% of what was charged and kept.
  select coalesce(sum(a.cost_eur), 0) * 100 into v_cost
    from public.collection_runs r
    join public.ai_results a on a.run_id = r.id
   where r.charged_account_id = v_acc and r.created_at >= v_month;
  select coalesce(-sum(t.amount_cents), 0) into v_kept
    from public.wallet_transactions t
   where t.account_id = v_acc and t.kind in ('checks', 'unanswered') and t.created_at >= v_month;
  if v_cost > 300 + 0.6 * greatest(v_kept, 0) then
    return jsonb_build_object('ok', false, 'reason', 'cost_ceiling');
  end if;

  insert into public.collection_runs (client_id, trigger, force, total_jobs, created_by, unit_price_cents, charged_account_id, request_key)
  values (p_client_id, p_trigger, true, v_jobs, p_created_by, v_wallet.unit_price_cents, v_acc, p_request_key)
  returning id into v_run_id;
  insert into public.collection_jobs
    (run_id, client_id, prompt_id, prompt_text, client_config, market_id, market_label, region_label, region_id, location_id, engines, charged_cents)
  select v_run_id, p_client_id, (j.value ->> 'prompt_id')::integer, j.value ->> 'prompt_text', coalesce(j.value -> 'client_config', '{}'::jsonb),
         j.value ->> 'market_id', j.value ->> 'market_label', j.value ->> 'region_label', j.value ->> 'region_id',
         (j.value ->> 'location_id')::bigint,
         array(select jsonb_array_elements_text(j.value -> 'engines')),
         jsonb_array_length(j.value -> 'engines') * v_wallet.unit_price_cents
    from jsonb_array_elements(p_jobs) with ordinality j(value, n) order by j.n;
  v_cents := public.wallet_post(v_acc, 'checks', -v_cents, 'run:' || v_run_id::text,
                                p_client_id => p_client_id, p_run_id => v_run_id, p_checks => v_checks, p_actor => p_created_by);
  return jsonb_build_object('ok', true, 'run_id', v_run_id, 'total_jobs', v_jobs, 'checks', v_checks,
                            'cents', v_checks::bigint * v_wallet.unit_price_cents, 'balance_cents', v_cents);
end $$;

-- ── Giving back what was not answered ───────────────────────────────────────
-- Safe to call any number of times, by the worker, the reaper's sweep or a person.

create function public.wallet_settle_job(p_job_id bigint)
returns integer language plpgsql security definer set search_path to '' as $$
declare
  v_job    public.collection_jobs%rowtype;
  v_unit   integer;
  v_acc    integer;
  v_missed integer;
begin
  select * into v_job from public.collection_jobs j where j.id = p_job_id for update;
  if not found or v_job.charged_cents = 0 or v_job.settled_at is not null or v_job.status not in ('done', 'failed') then
    return 0;
  end if;
  select r.unit_price_cents, r.charged_account_id into v_unit, v_acc from public.collection_runs r where r.id = v_job.run_id;
  -- An answered check is an 'ok' row. AI Overviews writes an 'ok' row with this
  -- marker when Google showed no overview, and that is not an answer.
  select count(*) into v_missed
    from unnest(v_job.engines) e
   where not exists (select 1 from public.ai_results a
                      where a.run_id = v_job.run_id and a.prompt_id = v_job.prompt_id and a.llm = e
                        and a.status = 'ok' and coalesce(a.response_text, '') not like '[no\_ai\_overview]%');
  if v_missed > 0 then
    perform public.wallet_post(v_acc, 'unanswered', v_missed::bigint * v_unit, 'unanswered:' || p_job_id::text,
                               p_client_id => v_job.client_id, p_run_id => v_job.run_id, p_job_id => p_job_id, p_checks => v_missed);
  end if;
  update public.collection_jobs j set settled_at = now() where j.id = p_job_id;
  return v_missed;
end $$;

-- Deleting a prompt, a run or a brand deletes its jobs. What a deleted job took
-- and did not answer is given back first. The run's own row may be gone by then,
-- so the account comes from the ledger, which keeps it.
create function public.wallet_job_deleted()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_acc    integer;
  v_missed integer;
begin
  select t.account_id into v_acc from public.wallet_transactions t where t.idempotency_key = 'run:' || old.run_id::text;
  select count(*) into v_missed
    from unnest(old.engines) e
   where not exists (select 1 from public.ai_results a
                      where a.run_id = old.run_id and a.prompt_id = old.prompt_id and a.llm = e
                        and a.status = 'ok' and coalesce(a.response_text, '') not like '[no\_ai\_overview]%');
  if v_acc is not null and v_missed > 0 then
    perform public.wallet_post(v_acc, 'unanswered', v_missed::bigint * (old.charged_cents / cardinality(old.engines)), 'unanswered:' || old.id::text,
                               p_client_id => old.client_id, p_run_id => old.run_id, p_job_id => old.id, p_checks => v_missed);
  end if;
  return old;
end $$;
create trigger trg_collection_jobs_give_back
  before delete on public.collection_jobs for each row
  when (old.charged_cents > 0 and old.settled_at is null)
  execute function public.wallet_job_deleted();

-- Hourly: settle what the worker did not, and check that every balance equals
-- the sum of its ledger. Writes one job_runs row; ok = false needs a person.
create function public.wallet_sweep()
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_ids      bigint[];
  v_stuck    integer;
  v_wrong    integer;
  v_result   jsonb;
begin
  -- All jobs are locked before any wallet, and busy ones are left to the worker
  -- that has them, so the two can never wait for each other.
  select coalesce(array_agg(due.id), '{}') into v_ids from (
    select j.id from public.collection_jobs j
     where j.charged_cents > 0 and j.settled_at is null and j.status in ('done', 'failed')
     order by j.id limit 500 for update skip locked) due;
  perform public.wallet_settle_job(i) from unnest(v_ids) i;
  select count(*) into v_stuck from public.collection_jobs j
   where j.charged_cents > 0 and j.settled_at is null and j.created_at < now() - interval '6 hours';
  select count(*) into v_wrong from public.wallets w
   where w.balance_cents <> (select coalesce(sum(t.amount_cents), 0) from public.wallet_transactions t where t.account_id = w.account_id);
  v_result := jsonb_build_object('settled', cardinality(v_ids), 'unsettled_over_6h', v_stuck, 'balances_wrong', v_wrong);
  insert into public.job_runs (job, ok, detail) values ('wallet-sweep', v_stuck = 0 and v_wrong = 0, v_result);
  return v_result;
end $$;

-- ── AI work that is not paid per use: ten a day of each kind ────────────────

create table public.wallet_free_work (
  client_id integer not null references public.clients(id) on delete cascade,
  kind      text    not null check (kind in ('suggestions', 'audit')),
  day       date    not null default (now() at time zone 'UTC')::date,
  n         integer not null default 1,
  primary key (client_id, kind, day)
);
alter table public.wallet_free_work enable row level security;
revoke all on public.wallet_free_work from public, anon, authenticated;

-- True when one more is allowed today, and counts it.
create function public.wallet_take_free_work(p_client_id integer, p_kind text)
returns boolean language sql security definer set search_path to '' as $$
  with t as (
    insert into public.wallet_free_work as f (client_id, kind) values (p_client_id, p_kind)
    on conflict (client_id, kind, day) do update set n = f.n + 1 where f.n < 10
    returning 1)
  select exists (select 1 from t)
$$;

-- ── Brands that move between accounts ───────────────────────────────────────

-- Called by account_attach_brand in place of deleting the old account.
-- True when that account had a wallet: the money moved and the row must stay.
create function public.wallet_merge(p_from integer, p_to integer, p_actor uuid)
returns boolean language plpgsql security definer set search_path to '' as $$
declare
  v_from public.wallets%rowtype;
begin
  if not exists (select 1 from public.wallets w where w.account_id = p_from) then return false; end if;
  insert into public.wallets (account_id) values (p_to) on conflict (account_id) do nothing;
  perform 1 from public.wallets w where w.account_id in (p_from, p_to) order by w.account_id for update;
  select * into v_from from public.wallets w where w.account_id = p_from;
  if v_from.frozen_at is not null then
    raise exception using errcode = 'P0001', message = 'wallet_frozen', detail = 'A payment dispute is open on this wallet.';
  end if;
  if v_from.balance_cents <> 0 then
    perform public.wallet_post(p_from, 'transfer', -v_from.balance_cents, 'transfer:out:' || p_from || ':' || p_to, p_actor => p_actor);
    perform public.wallet_post(p_to,   'transfer',  v_from.balance_cents, 'transfer:in:'  || p_from || ':' || p_to, p_actor => p_actor);
  end if;
  update public.wallets w set paid_cents = w.paid_cents + v_from.paid_cents, updated_at = now() where w.account_id = p_to;
  update public.wallets w set paid_cents = 0, merged_into = p_to, updated_at = now() where w.account_id = p_from;
  return true;
end $$;

-- Patch the three account functions in place. Each replace must hit exactly
-- once, or the migration stops: the body in production is not the one reviewed.
do $patch$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def := replace(pg_get_functiondef('public.account_attach_brand(integer,integer,uuid[],uuid)'::regprocedure), E'\r', '');
  v_old := E'  delete from public.accounts a\n   where a.id = v_src\n     and not exists (select 1 from public.clients c where c.account_id = v_src);\n';
  v_new := E'  if v_src <> p_account_id then\n'
        || E'    if public.wallet_merge(v_src, p_account_id, p_actor) then\n'
        || E'      update public.accounts a set home_client_id = null where a.id = v_src;\n'
        || E'      perform public.wallet_apply_plan(p_account_id, false, ''attach_brand'', p_actor);\n'
        || E'    else\n'
        || E'      delete from public.accounts a\n'
        || E'       where a.id = v_src\n'
        || E'         and not exists (select 1 from public.clients c where c.account_id = v_src);\n'
        || E'    end if;\n'
        || E'  end if;\n';
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
    raise exception 'account_attach_brand does not have the expected body';
  end if;
  execute replace(v_def, v_old, v_new);

  v_def := replace(pg_get_functiondef('public.account_detach_brand(integer,integer,uuid)'::regprocedure), E'\r', '');
  v_old := E'  perform public.account_reconcile(v_new);\n';
  v_new := v_old
        || E'  -- The money stays with the agency. A wallet brand starts its own empty wallet.\n'
        || E'  if exists (select 1 from public.clients c where c.id = p_client_id and c.plan in (''wallet'', ''wallet_trial'')) then\n'
        || E'    insert into public.wallets (account_id) values (v_new);\n'
        || E'    perform public.wallet_apply_plan(v_new, false, ''detach_brand'', p_actor);\n'
        || E'  end if;\n';
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
    raise exception 'account_detach_brand does not have the expected body';
  end if;
  execute replace(v_def, v_old, v_new);

  v_def := replace(pg_get_functiondef('public.cleanup_empty_account()'::regprocedure), E'\r', '');
  v_old := E'    delete from public.accounts a where a.id = old.account_id;\n';
  v_new := E'    -- Money history is kept, so an account with a wallet stays.\n'
        || E'    delete from public.accounts a where a.id = old.account_id\n'
        || E'       and not exists (select 1 from public.wallets w where w.account_id = old.account_id);\n';
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
    raise exception 'cleanup_empty_account does not have the expected body';
  end if;
  execute replace(v_def, v_old, v_new);
end $patch$;

-- ── Who may call what: the server only ──────────────────────────────────────

do $grants$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname like 'wallet\_%'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $grants$;

commit;

-- After the push and before any wallet is opened, in its own step. It gives back
-- what a crashed worker left, and the watchdog reports it when it stops:
-- select cron.schedule('wallet-sweep', '35 * * * *', $$ select public.wallet_sweep(); $$);
-- insert into ops.watch_expectations (job, source, max_silence, consecutive, enabled, note)
-- values ('wallet-sweep', 'job_runs', interval '3 hours', 1, true, 'gives back unanswered wallet checks, compares balances with the ledger');

-- Read back:
-- select p.proname, has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') auth
--   from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'wallet\_%';   -- all false
-- select count(*) from public.wallets;                                                              -- 0

-- Rollback: db/supabase-wallet-2026-12-18-rollback.sql, only while no wallet exists.
