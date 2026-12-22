-- ============================================================================
-- supabase-client-run-claim-2026-12-18.sql
-- clients.manual_run_claimed_at: while enqueue-collection.js decides whether a
-- customer may start a run, it holds this claim, so requests sent at the same
-- moment are decided one after the other. Cleared when it is done; a claim left
-- by a crash ends by itself after a minute.
--
-- ORDER: apply and read back BEFORE the dashboard push. Without the column the
-- function answers 503 and no customer can start a run.
--
-- Additive, nullable, no default: no existing row changes. clients has no write
-- policy, so only the service role writes it.
--
-- Rollback (after the site is back on the older version):
--   alter table public.clients drop column if exists manual_run_claimed_at;
-- ============================================================================

set lock_timeout = '3s';
alter table public.clients
  add column if not exists manual_run_claimed_at timestamptz;

comment on column public.clients.manual_run_claimed_at is
  'Held by enqueue-collection.js while it starts a customer''s run. Null = free.';

-- Read back: one row, timestamptz, YES, no default.
-- select column_name, data_type, is_nullable, column_default
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'clients' and column_name = 'manual_run_claimed_at';
