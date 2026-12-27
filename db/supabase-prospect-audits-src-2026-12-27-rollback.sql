-- Only after the dashboard is back on a version without snapshot-order.js.
-- Loses the source of each check and the state of each snapshot.
begin;
drop index if exists public.uq_prospect_audits_live_snapshot;
alter table public.prospect_audits drop column if exists snapshot_state;
alter table public.prospect_audits drop column if exists src;
commit;
