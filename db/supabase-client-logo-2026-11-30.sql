-- ============================================================================
-- supabase-client-logo-2026-11-30.sql
-- A stored logo per client, and a public bucket for uploaded logos.
-- Record: docs/qa/client-logo-detection-2026-11-30.md
--
-- ORDER: apply and read back BEFORE the dashboard push. clientContext selects
-- logo_url, logo_source and logo_checked_at; without the columns that select
-- fails and every login falls back to its degraded client row.
--
-- Columns (all nullable, no default, so no existing row changes):
--   logo_url         https URL the dashboard shows. Null = use the browser
--                    fallback (Google favicon, DuckDuckGo, initials).
--   logo_source      'auto' (found by client-logo.js detect), 'manual' (a link
--                    someone pasted), 'upload' (a file in the client-logos
--                    bucket). Re-detect without force never replaces manual
--                    or upload.
--   logo_checked_at  last detect or change. Null = never checked, which is
--                    what the Account page and the admin batch look for.
--
-- Writes go only through netlify/functions/client-logo.js with the service
-- key. clients has one SELECT policy and no write policy; this file adds none.
-- The bucket has no storage.objects policy either, so only the service role
-- writes to it; public = true makes the object URLs readable without a token.
--
-- Rollback (footer).
-- ============================================================================

alter table public.clients
  add column if not exists logo_url text,
  add column if not exists logo_source text,
  add column if not exists logo_checked_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'clients_logo_source_check' and conrelid = 'public.clients'::regclass) then
    alter table public.clients add constraint clients_logo_source_check
      check (logo_source is null or logo_source in ('auto', 'manual', 'upload'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'clients_logo_url_check' and conrelid = 'public.clients'::regclass) then
    alter table public.clients add constraint clients_logo_url_check
      check (logo_url is null or (logo_url ~ '^https://' and length(logo_url) <= 1000));
  end if;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('client-logos', 'client-logos', true, 524288, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- ── Read back ───────────────────────────────────────────────────────────────
-- select column_name, data_type, is_nullable, column_default
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'clients'
--    and column_name in ('logo_url', 'logo_source', 'logo_checked_at');
-- select conname, pg_get_constraintdef(oid) from pg_constraint
--  where conrelid = 'public.clients'::regclass and conname like 'clients_logo_%';
-- select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'client-logos';
-- select count(*) from pg_policy where polrelid = 'public.clients'::regclass;   -- still 1
-- select count(*) from public.clients where logo_url is not null;               -- 0 right after apply

-- ── Rollback ────────────────────────────────────────────────────────────────
-- Push a dashboard build without the three columns in CLIENT_SELECT first.
-- delete from storage.objects where bucket_id = 'client-logos';  -- via the Storage API, not SQL, on current Supabase
-- delete from storage.buckets where id = 'client-logos';
-- alter table public.clients drop constraint if exists clients_logo_url_check,
--   drop constraint if exists clients_logo_source_check,
--   drop column if exists logo_checked_at, drop column if exists logo_source, drop column if exists logo_url;
