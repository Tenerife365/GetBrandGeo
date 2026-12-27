-- Run BEFORE the dashboard release. Adds two empty columns and one index; changes no row.
-- src: where a free check came from, the ?src= of the homepage link, for example asr_confirm.
-- snapshot_state: the paid GEO snapshot only (netlify/functions/_snapshot.js).
begin;
alter table public.prospect_audits add column if not exists src text;
alter table public.prospect_audits add column if not exists snapshot_state text
  check (snapshot_state in ('running', 'review', 'ready', 'failed', 'cancelled'));
-- One live snapshot per order, however many times the shop calls.
create unique index if not exists uq_prospect_audits_live_snapshot
  on public.prospect_audits (requester_ip_hash)
  where created_via = 'snapshot' and snapshot_state in ('running', 'review', 'ready');
commit;
