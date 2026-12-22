-- ============================================================================
-- supabase-wallet-topup-2026-12-18.sql
-- The wallet, step B: top-ups, refunds and disputes from Stripe. Design:
-- docs/arch/wallet.md section 8. Needs supabase-wallet-2026-12-18.sql first.
--
-- ORDER: apply and read back BEFORE the dashboard push that uses it. On its own
-- it changes nothing: only the server calls these functions, and only for a
-- payment that wallet-checkout.js started.
--
-- Each function may be called any number of times with the same Stripe event.
-- Test: tests/db/wallet_topup.test.js. Rollback at the foot of the file.
-- ============================================================================

begin;
set local lock_timeout = '3s';

-- One row per paid top-up: what was bought, and how much of it was taken back.
create table public.wallet_topups (
  session_id           text        primary key,
  account_id           integer     not null references public.wallets(account_id) on delete restrict,
  payment_intent_id    text        not null unique,
  invoice_id           text,
  pack                 text        not null,
  paid_cents           bigint      not null check (paid_cents > 0),
  bonus_cents          bigint      not null default 0 check (bonus_cents >= 0),
  tax_cents            bigint      not null default 0 check (tax_cents >= 0),
  refunded_paid_cents  bigint      not null default 0,
  refunded_bonus_cents bigint      not null default 0,
  disputed_at          timestamptz,
  dispute_lost_at      timestamptz,
  created_by           uuid,
  created_at           timestamptz not null default now(),
  check (refunded_paid_cents between 0 and paid_cents),
  check (refunded_bonus_cents between 0 and bonus_cents)
);
create index wallet_topups_account_idx on public.wallet_topups (account_id, created_at desc);
alter table public.wallet_topups enable row level security;
revoke all on public.wallet_topups from public, anon, authenticated;

-- ── One change at a time per account ────────────────────────────────────────
-- Locks the account that holds the money now and returns it. It asks again after
-- waiting, because the account may have joined an agency meanwhile.

create function public.wallet_lock_holder(p_account_id integer)
returns integer language plpgsql security definer set search_path to '' as $$
declare
  v_holder integer;
begin
  loop
    v_holder := public.wallet_holder(p_account_id);
    perform pg_advisory_xact_lock(hashtextextended('account:' || v_holder::text, 0));
    exit when public.wallet_holder(p_account_id) = v_holder;
  end loop;
  return v_holder;
end $$;

-- ── A paid top-up ───────────────────────────────────────────────────────────
-- The payment and its bonus are two ledger lines. The first one opens the paid features.

create function public.wallet_credit_topup(
  p_account_id integer, p_session_id text, p_payment_intent_id text, p_invoice_id text, p_pack text,
  p_paid_cents bigint, p_bonus_cents bigint, p_tax_cents bigint, p_actor uuid default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_holder integer := public.wallet_lock_holder(p_account_id);
  v_first  boolean;
begin
  insert into public.wallet_topups (session_id, account_id, payment_intent_id, invoice_id, pack, paid_cents, bonus_cents, tax_cents, created_by)
  values (p_session_id, p_account_id, p_payment_intent_id, p_invoice_id, p_pack, p_paid_cents, p_bonus_cents, p_tax_cents, p_actor)
  on conflict (session_id) do nothing;
  if not found then
    return jsonb_build_object('credited', false, 'account_id', v_holder);
  end if;
  select w.paid_cents <= 0 into v_first from public.wallets w where w.account_id = v_holder;
  perform public.wallet_post(v_holder, 'topup', p_paid_cents, 'topup:' || p_session_id, p_stripe_ref => p_payment_intent_id, p_actor => p_actor);
  if p_bonus_cents > 0 then
    perform public.wallet_post(v_holder, 'bonus', p_bonus_cents, 'bonus:' || p_session_id, p_stripe_ref => p_payment_intent_id, p_actor => p_actor);
  end if;
  perform public.wallet_apply_plan(v_holder, true, 'topup', p_actor);
  return jsonb_build_object('credited', true, 'first', v_first, 'account_id', v_holder);
end $$;

-- ── Money paid back ─────────────────────────────────────────────────────────
-- Stripe reports a running total per payment, so this takes back the difference
-- to what was taken back before: the paid part and the same share of the bonus.
-- The balance may go below zero when the credit was already used.

create function public.wallet_refund_topup(p_payment_intent_id text, p_refunded_cents bigint, p_charged_cents bigint)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_t     public.wallet_topups%rowtype;
  v_share numeric;
  v_paid  bigint;
  v_bonus bigint;
begin
  if p_charged_cents is null or p_charged_cents <= 0 or p_refunded_cents is null or p_refunded_cents < 0 then
    raise exception using errcode = 'P0001', message = 'bad_amount', detail = 'A refund needs the charged and the refunded amount.';
  end if;
  select * into v_t from public.wallet_topups t where t.payment_intent_id = p_payment_intent_id;
  if not found then return jsonb_build_object('found', false); end if;
  perform public.wallet_lock_holder(v_t.account_id);
  select * into v_t from public.wallet_topups t where t.payment_intent_id = p_payment_intent_id for update;
  v_share := least(p_refunded_cents::numeric / p_charged_cents, 1);
  v_paid  := round(v_t.paid_cents * v_share) - v_t.refunded_paid_cents;
  v_bonus := round(v_t.bonus_cents * v_share) - v_t.refunded_bonus_cents;
  if v_paid > 0 then
    perform public.wallet_post(v_t.account_id, 'topup_refund', -v_paid, 'topup_refund:' || v_t.session_id || ':' || (v_t.refunded_paid_cents + v_paid)::text,
                               p_stripe_ref => p_payment_intent_id);
  end if;
  if v_bonus > 0 then
    perform public.wallet_post(v_t.account_id, 'bonus_refund', -v_bonus, 'bonus_refund:' || v_t.session_id || ':' || (v_t.refunded_bonus_cents + v_bonus)::text,
                               p_stripe_ref => p_payment_intent_id);
  end if;
  if v_paid > 0 or v_bonus > 0 then
    update public.wallet_topups t
       set refunded_paid_cents = t.refunded_paid_cents + greatest(v_paid, 0), refunded_bonus_cents = t.refunded_bonus_cents + greatest(v_bonus, 0)
     where t.session_id = v_t.session_id;
    perform public.wallet_apply_plan(v_t.account_id, false, 'topup_refund');
  end if;
  return jsonb_build_object('found', true, 'account_id', public.wallet_holder(v_t.account_id), 'taken_back', greatest(v_paid, 0) + greatest(v_bonus, 0));
end $$;

-- ── A payment the customer disputes ─────────────────────────────────────────
-- 'open' stops the wallet. 'won' starts it again when no other dispute is open.
-- 'lost' takes the money back and leaves it stopped, for a person to decide.
-- A stop made here has wallets.frozen_at equal to disputed_at of the dispute that
-- holds it. Any other frozen_at was set by a person, and no dispute changes it.

create function public.wallet_dispute(p_payment_intent_id text, p_state text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_t      public.wallet_topups%rowtype;
  v_holder integer;
begin
  if p_state not in ('open', 'won', 'lost') then
    raise exception using errcode = 'P0001', message = 'bad_state', detail = 'open, won or lost.';
  end if;
  select * into v_t from public.wallet_topups t where t.payment_intent_id = p_payment_intent_id;
  if not found then return jsonb_build_object('found', false); end if;
  v_holder := public.wallet_lock_holder(v_t.account_id);
  select * into v_t from public.wallet_topups t where t.payment_intent_id = p_payment_intent_id for update;
  if p_state = 'won' then
    update public.wallet_topups t set disputed_at = null, dispute_lost_at = null where t.session_id = v_t.session_id;
    -- The next open dispute takes the stop over. Without one the wallet starts again.
    update public.wallets w
       set frozen_at = (select min(t.disputed_at) from public.wallet_topups t
                         where t.disputed_at is not null and t.dispute_lost_at is null and public.wallet_holder(t.account_id) = v_holder),
           updated_at = now()
     where w.account_id = v_holder and w.frozen_at = v_t.disputed_at;
  elsif p_state = 'open' and v_t.disputed_at is null then
    update public.wallet_topups t set disputed_at = now() where t.session_id = v_t.session_id;
    update public.wallets w set frozen_at = coalesce(w.frozen_at, now()), updated_at = now() where w.account_id = v_holder;
  elsif p_state = 'lost' and v_t.dispute_lost_at is null then
    -- It takes the stop over from any other dispute, so winning that one does not lift it.
    update public.wallets w set frozen_at = now(), updated_at = now()
     where w.account_id = v_holder
       and (w.frozen_at is null or exists (select 1 from public.wallet_topups t where t.disputed_at = w.frozen_at and public.wallet_holder(t.account_id) = v_holder));
    update public.wallet_topups t set disputed_at = now(), dispute_lost_at = now() where t.session_id = v_t.session_id;
    perform public.wallet_refund_topup(p_payment_intent_id, 1, 1);
  end if;
  return jsonb_build_object('found', true, 'account_id', v_holder);
end $$;

-- ── Where a brand goes when its plan ends ───────────────────────────────────

create function public.wallet_fallback_plan(p_client_id integer)
returns text language sql stable security definer set search_path to '' as $$
  select case when exists (select 1 from public.clients c join public.wallets w on w.account_id = c.account_id where c.id = p_client_id)
              then public.wallet_plan_for((select c.account_id from public.clients c where c.id = p_client_id))
              else 'free' end
$$;

-- ── Two functions of step A, extended ───────────────────────────────────────

-- New: an account that tops up is no longer listed under Free.
create or replace function public.wallet_apply_plan(p_account_id integer, p_from_free boolean, p_reason text, p_actor uuid default null)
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
           category = case when v_plan = 'wallet' and c.category = 'free' then 'active' else c.category end,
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

-- New: says when an engine costs us more than half of the price of a check.
create or replace function public.wallet_sweep()
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_ids      bigint[];
  v_stuck    integer;
  v_wrong    integer;
  v_costly   jsonb;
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
  select jsonb_object_agg(x.llm, x.cents) into v_costly from (
    select a.llm, round(avg(a.cost_eur) * 100, 1) as cents from public.ai_results a
     where a.checked_at >= (now() at time zone 'UTC') - interval '7 days' and a.status = 'ok' and a.cost_eur is not null
     group by a.llm having count(*) >= 20 and avg(a.cost_eur) * 100 > 14.5) x;
  v_result := jsonb_strip_nulls(jsonb_build_object('settled', cardinality(v_ids), 'unsettled_over_6h', v_stuck, 'balances_wrong', v_wrong, 'costly_engines', v_costly));
  insert into public.job_runs (job, ok, detail) values ('wallet-sweep', v_stuck = 0 and v_wrong = 0 and v_costly is null, v_result);
  return v_result;
end $$;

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

-- After the push, with the first real top-up, in its own step:
-- select cron.schedule('wallet-reconcile', '20 5 * * *', $job$
--   select net.http_post(
--     url     := 'https://app.getbrandgeo.com/.netlify/functions/wallet-reconcile',
--     body    := '{}'::jsonb,
--     headers := jsonb_build_object('Content-Type','application/json',
--       'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
--   ); $job$);
-- insert into ops.watch_expectations (job, source, max_silence, consecutive, enabled, note)
-- values ('wallet-reconcile', 'job_runs', interval '26 hours', 1, true, 'compares paid Stripe top-ups and refunds with the ledger');

-- Rollback, only while public.wallet_topups is empty: drop the functions wallet_lock_holder, wallet_credit_topup,
-- wallet_refund_topup, wallet_dispute and wallet_fallback_plan, drop the table, and run the
-- wallet_apply_plan and wallet_sweep definitions of supabase-wallet-2026-12-18.sql as "create or replace".
