-- ============================================================================
-- supabase-client-first-run-2026-12-18.sql
-- clients.first_run_at: when first-run.js last claimed the right to write a new
-- account's first prompts and start its first collection.
--
-- ORDER: apply and read back BEFORE the dashboard push. first-run.js selects
-- the column; without it the function answers "unavailable" and the Overview
-- shows the old empty state.
--
-- Null means never claimed. The function moves it with a compare and swap, so
-- two open tabs cannot both seed an account. Additive, nullable, no default:
-- no existing row changes. clients has one SELECT policy and no write policy,
-- so only the service role writes it.
--
-- Rollback: alter table public.clients drop column if exists first_run_at;
-- ============================================================================

alter table public.clients
  add column if not exists first_run_at timestamptz;

comment on column public.clients.first_run_at is
  'Last claim by first-run.js to seed the first prompts and collection. Null = never.';

-- Read back: one row, timestamptz, YES, no default.
-- select column_name, data_type, is_nullable, column_default
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'clients' and column_name = 'first_run_at';
