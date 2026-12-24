-- ============================================================================
-- Agency accounts, P4: brand access comes from user_clients rows only.
-- Spec: docs/arch/agency-multi-brand.md, step 8 (P4) and sections 4.6, 9.3.
--
-- WHY. has_client_access() also said yes for the login's default brand
-- (user_profiles.client_id). A removed staff member keeps that value, so an
-- access token issued before the removal could still read and change the
-- agency's home brand through the database API until it expired. Removal
-- deletes every user_clients row, so without the default-brand half the 58
-- policies on has_client_access() refuse the login at once.
--
-- WHO IS AFFECTED. Nobody whose default brand has a user_clients row. The
-- trigger trg_user_profiles_sync_membership writes that row for every new
-- profile, repoint_default_brand() keeps it, and the first block below stops
-- the whole file if a single login lacks it. Read on 2026-12-24: 39 profiles,
-- 39 rows, 0 missing.
--
-- DATABASE ONLY. The Netlify functions keep the default brand in
-- assertClientAccess (_auth.js) and creatorStillHasAccess (mcp-server.js):
-- both refuse a banned login first, and the change there would add a database
-- read to every customer call. If the ban itself fails after a removal, the
-- functions still accept the login on its default brand until ban_removed is
-- run; agency-admin.js answers 500 with the retry, and /agencies shows it.
--
-- Re-runnable. One transaction. No table, policy, grant or row changes.
-- APPLIED 2026-12-24, 16:17 UTC, on Constantin's word.
-- ============================================================================

begin;

do $chk$
declare
  v_missing integer;
begin
  select count(*) into v_missing
    from public.user_profiles p
   where p.client_id is not null
     and p.role is distinct from 'admin'
     and not exists (select 1 from public.user_clients uc
                      where uc.user_id = p.id and uc.client_id = p.client_id)
     -- a login removed from its brand is meant to have no row
     and not exists (select 1 from auth.users u
                      where u.id = p.id and u.banned_until > now());
  if v_missing > 0 then
    raise exception 'STOP: % login(s) have a default brand without a user_clients row and would lose access. Nothing was changed.', v_missing;
  end if;
end $chk$;

create or replace function public.has_client_access(cid integer)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.user_clients uc
     where uc.user_id = auth.uid() and uc.client_id = cid
  );
$function$;

commit;

-- ============================================================================
-- READBACK (run after the commit)
-- ============================================================================
-- 1. EXPECT false, true, {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
-- select pg_get_functiondef(p.oid) ~ 'get_my_client_id' as still_default,
--        p.prosecdef as security_definer, p.proacl
--   from pg_proc p where p.oid = 'public.has_client_access(integer)'::regprocedure;
--
-- 2. EXPECT 58
-- select count(*) from pg_policies
--  where schemaname = 'public'
--    and coalesce(qual, '') || coalesce(with_check, '') ~ 'has_client_access\(';
--
-- 3. EXPECT 0. A login that can no longer open its own brand and is not banned.
-- select count(*) from public.user_profiles p
--  where p.client_id is not null and p.role is distinct from 'admin'
--    and not exists (select 1 from public.user_clients uc
--                     where uc.user_id = p.id and uc.client_id = p.client_id)
--    and not exists (select 1 from auth.users u where u.id = p.id and u.banned_until > now());

-- ============================================================================
-- ROLLBACK (the body live before this file)
-- ============================================================================
-- create or replace function public.has_client_access(cid integer)
-- returns boolean language sql stable security definer set search_path to ''
-- as $function$
--   select cid = public.get_my_client_id()
--       or exists (
--         select 1 from public.user_clients uc
--         where uc.user_id = auth.uid() and uc.client_id = cid
--       );
-- $function$;
