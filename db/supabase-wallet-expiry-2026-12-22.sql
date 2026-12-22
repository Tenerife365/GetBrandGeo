-- ============================================================================
-- supabase-wallet-expiry-2026-12-22.sql
-- The wallet: credit expires 12 months after it was added, oldest used first,
-- and never without an email at least 30 days before (terms.html, prepaid
-- credit). Design: docs/arch/wallet.md. Needs supabase-wallet-2026-12-18.sql
-- and supabase-wallet-topup-2026-12-18.sql first.
--
-- ORDER: apply and read back BEFORE the dashboard push that uses it. On its own
-- it changes nothing: nothing expires until wallet-expiry.js runs, and then only
-- credit whose notice is on record.
--
-- Nothing here stores what is left of a payment. It is worked out from the
-- ledger each time, so it cannot drift from the balance.
-- Test: tests/db/wallet_expiry.test.js. Rollback at the foot of the file.
-- ============================================================================

begin;
set local lock_timeout = '3s';

alter table public.wallet_transactions drop constraint wallet_transactions_kind_check;
alter table public.wallet_transactions add constraint wallet_transactions_kind_check check (kind in
  ('free_credit','topup','bonus','topup_refund','bonus_refund','checks','unanswered','adjustment','transfer','expired'));

-- One row per ledger line whose owner was told. expires_on is the date in the email.
create table public.wallet_expiry_notices (
  transaction_id bigint      primary key references public.wallet_transactions(id) on delete restrict,
  expires_on     date        not null,
  left_cents     bigint      not null check (left_cents > 0),
  sent_at        timestamptz not null default now()
);
alter table public.wallet_expiry_notices enable row level security;
revoke all on public.wallet_expiry_notices from public, anon, authenticated;

-- ── What is left of each credit, and until when ─────────────────────────────
-- The oldest credit is used first, so the balance is what is left of the newest
-- ones. A refund makes its own payment smaller, not the oldest one.
-- A credit moved in from another account counts from the day it moved.
-- expires_on is the last day it can be used. It is never earlier than that of an
-- older credit, and without a notice never less than 31 days from today.

create function public.wallet_lots(p_account_id integer)
returns table (transaction_id bigint, left_cents bigint, natural_on date, expires_on date, noticed boolean)
language sql stable security definer set search_path to '' as $$
  with credit as (
    select t.id, t.kind, t.stripe_ref, t.amount_cents, (t.created_at at time zone 'UTC')::date as added_on
      from public.wallet_transactions t
     where t.account_id = p_account_id and t.amount_cents > 0
       and t.kind in ('free_credit', 'topup', 'bonus', 'adjustment', 'transfer')
  ), sized as (
    select c.id, c.added_on,
           greatest(c.amount_cents + coalesce((
             select sum(r.amount_cents) from public.wallet_transactions r
              where r.account_id = p_account_id and r.stripe_ref = c.stripe_ref
                and ((c.kind = 'topup' and r.kind = 'topup_refund') or (c.kind = 'bonus' and r.kind = 'bonus_refund'))), 0), 0) as cents
      from credit c
  ), left_over as (
    select s.id, s.added_on,
           least(s.cents, greatest(0, w.balance_cents - coalesce(sum(s.cents) over (order by s.id desc rows between unbounded preceding and 1 preceding), 0)))::bigint as cents
      from sized s join public.wallets w on w.account_id = p_account_id
  )
  select l.id, l.cents, (l.added_on + interval '12 months')::date,
         max(coalesce(n.expires_on, greatest((l.added_on + interval '12 months')::date, (now() at time zone 'UTC')::date + 31))) over (order by l.id),
         n.transaction_id is not null
    from left_over l left join public.wallet_expiry_notices n on n.transaction_id = l.id
   where l.cents > 0
$$;

-- ── Who has to be told ──────────────────────────────────────────────────────
-- Credit in its last 45 days with no notice yet: 15 days to get the email out.
-- One row per account and date. A stopped wallet waits until it is free again.

create function public.wallet_expiry_due()
returns table (account_id integer, expires_on date, left_cents bigint, transaction_ids bigint[])
language sql stable security definer set search_path to '' as $$
  select w.account_id, l.expires_on, sum(l.left_cents)::bigint, array_agg(l.transaction_id order by l.transaction_id)
    from public.wallets w
    cross join lateral public.wallet_lots(w.account_id) l
   where w.balance_cents > 0 and w.frozen_at is null and w.merged_into is null
     and exists (select 1 from public.wallet_transactions t
                  where t.account_id = w.account_id and t.amount_cents > 0
                    and t.created_at < now() + interval '46 days' - interval '12 months')
     and not l.noticed and l.natural_on <= (now() at time zone 'UTC')::date + 45
   group by w.account_id, l.expires_on
   order by l.expires_on, w.account_id
$$;

-- After the email went out. A second email about the same credit changes nothing.
create function public.wallet_expiry_noticed(p_transaction_ids bigint[], p_expires_on date)
returns integer language plpgsql security definer set search_path to '' as $$
declare
  v_n integer;
begin
  if p_expires_on is null or p_expires_on < (now() at time zone 'UTC')::date + 30 then
    raise exception using errcode = 'P0001', message = 'notice_too_late', detail = 'Credit expires at least 30 days after its notice.';
  end if;
  insert into public.wallet_expiry_notices (transaction_id, expires_on, left_cents)
  select l.transaction_id, p_expires_on, l.left_cents
    from (select distinct t.account_id from public.wallet_transactions t where t.id = any (p_transaction_ids)) a
    cross join lateral public.wallet_lots(a.account_id) l
   where l.transaction_id = any (p_transaction_ids)
  on conflict (transaction_id) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ── Expiring ────────────────────────────────────────────────────────────────
-- Safe to call any number of times: what expired is no longer left. Credit that
-- a check gives back after that has the old date, so the next call takes it.

create function public.wallet_expire()
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_today    date := (now() at time zone 'UTC')::date;
  v_acc      integer;
  v_cents    bigint;
  v_last     bigint;
  v_accounts integer := 0;
  v_total    bigint  := 0;
begin
  for v_acc in
    select distinct t.account_id from public.wallet_expiry_notices n
      join public.wallet_transactions t on t.id = n.transaction_id
      join public.wallets w on w.account_id = t.account_id
     where n.expires_on < v_today and w.balance_cents > 0
     order by 1
  loop
    -- The balance cannot move between the sum and the ledger line.
    perform 1 from public.wallets w where w.account_id = v_acc and w.frozen_at is null and w.merged_into is null for update;
    continue when not found;
    select sum(l.left_cents) into v_cents
      from public.wallet_lots(v_acc) l where l.noticed and l.expires_on < v_today;
    continue when v_cents is null;
    select max(t.id) into v_last from public.wallet_transactions t where t.account_id = v_acc;
    perform public.wallet_post(v_acc, 'expired', -v_cents, 'expired:' || v_acc::text || ':' || v_last::text);
    v_accounts := v_accounts + 1;
    v_total := v_total + v_cents;
  end loop;
  return jsonb_build_object('accounts', v_accounts, 'cents', v_total);
end $$;

-- ── For the Account page ────────────────────────────────────────────────────
-- The next credit to expire. Not named wallet_*: every wallet migration takes
-- those functions away from the browser again.

create function public.credit_next_expiry(p_account_id integer)
returns table (expires_on date, left_cents bigint)
language sql stable security definer set search_path to '' as $$
  select l.expires_on, sum(l.left_cents)::bigint
    from public.wallet_lots(p_account_id) l
   where (select public.is_admin()) or public.is_account_member(p_account_id)
   group by l.expires_on order by l.expires_on limit 1
$$;
revoke all on function public.credit_next_expiry(integer) from public, anon;
grant execute on function public.credit_next_expiry(integer) to authenticated, service_role;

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

-- Read back:
-- select p.proname, has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') auth
--   from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'wallet\_%' or p.proname = 'credit_next_expiry');
--   -- all false, except auth on credit_next_expiry
-- select count(*) from public.wallet_expiry_due();   -- 0
-- select public.wallet_expire();                     -- {"cents": 0, "accounts": 0}

-- After the push, in its own step, before the first top-up is 10 months old:
-- select cron.schedule('wallet-expiry', '40 5 * * *', $job$
--   select net.http_post(
--     url     := 'https://app.getbrandgeo.com/.netlify/functions/wallet-expiry',
--     body    := '{}'::jsonb, timeout_milliseconds := 30000,
--     headers := jsonb_build_object('Content-Type','application/json',
--       'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
--   ); $job$);
-- insert into ops.watch_expectations (job, source, max_silence, consecutive, enabled, note)
-- values ('wallet-expiry', 'job_runs', interval '26 hours', 1, true, 'emails owners 30 days before credit expires, then expires it');

-- Rollback, only while no ledger line has kind 'expired': select cron.unschedule('wallet-expiry'); drop the functions
-- credit_next_expiry, wallet_expire, wallet_expiry_noticed, wallet_expiry_due and wallet_lots, drop the table
-- wallet_expiry_notices, and put the kind check back without 'expired'.
