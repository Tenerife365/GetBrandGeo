-- ============================================================================
-- Rollback of supabase-wallet-2026-12-18.sql. Only while no wallet exists: it
-- stops otherwise, because dropping the ledger would lose money history.
-- Put the site back on a version without the wallet first. Test: tests/db/wallet_rollback.test.js.
-- ============================================================================

begin;
set local lock_timeout = '3s';

do $check$
begin
  if exists (select 1 from public.wallets) or exists (select 1 from public.clients c where c.plan in ('wallet', 'wallet_trial')) then
    raise exception 'A wallet exists: no rollback.';
  end if;
end $check$;

-- The three account functions get their old text back, before what they call goes.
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
  if (length(v_def) - length(replace(v_def, v_new, ''))) <> length(v_new) then
    raise exception 'account_attach_brand is not the patched body';
  end if;
  execute replace(v_def, v_new, v_old);

  v_def := replace(pg_get_functiondef('public.account_detach_brand(integer,integer,uuid)'::regprocedure), E'\r', '');
  v_old := E'  perform public.account_reconcile(v_new);\n';
  v_new := v_old
        || E'  -- The money stays with the agency. A wallet brand starts its own empty wallet.\n'
        || E'  if exists (select 1 from public.clients c where c.id = p_client_id and c.plan in (''wallet'', ''wallet_trial'')) then\n'
        || E'    insert into public.wallets (account_id) values (v_new);\n'
        || E'    perform public.wallet_apply_plan(v_new, false, ''detach_brand'', p_actor);\n'
        || E'  end if;\n';
  if (length(v_def) - length(replace(v_def, v_new, ''))) <> length(v_new) then
    raise exception 'account_detach_brand is not the patched body';
  end if;
  execute replace(v_def, v_new, v_old);

  v_def := replace(pg_get_functiondef('public.cleanup_empty_account()'::regprocedure), E'\r', '');
  v_old := E'    delete from public.accounts a where a.id = old.account_id;\n';
  v_new := E'    -- Money history is kept, so an account with a wallet stays.\n'
        || E'    delete from public.accounts a where a.id = old.account_id\n'
        || E'       and not exists (select 1 from public.wallets w where w.account_id = old.account_id);\n';
  if (length(v_def) - length(replace(v_def, v_new, ''))) <> length(v_new) then
    raise exception 'cleanup_empty_account is not the patched body';
  end if;
  execute replace(v_def, v_new, v_old);
end $patch$;

drop trigger trg_collection_jobs_give_back on public.collection_jobs;
drop table public.wallet_transactions, public.wallet_free_work, public.wallets;

do $drop$
declare
  f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname like 'wallet\_%'
  loop
    execute format('drop function %s', f);
  end loop;
end $drop$;

drop index public.uq_collection_runs_request_key, public.idx_collection_runs_charged, public.idx_collection_jobs_unsettled;
alter table public.collection_runs drop column unit_price_cents, drop column charged_account_id, drop column request_key;
alter table public.collection_jobs drop column charged_cents, drop column settled_at;
delete from public.plan_prompt_caps where plan in ('wallet_trial', 'wallet');

commit;

-- If the sweep was scheduled:
-- select cron.unschedule('wallet-sweep');
-- delete from ops.watch_expectations where job = 'wallet-sweep';
