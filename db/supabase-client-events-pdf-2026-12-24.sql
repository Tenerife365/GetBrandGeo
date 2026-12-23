-- Lets client_events hold 'agency_pdf_downloaded' (Prompt 3, 2026-12-23).
-- STAGED. Not applied. Without it the PDFs work and are simply not counted.
-- The list is the live constraint as read on 2026-12-23, plus one value.
begin;
alter table public.client_events drop constraint client_events_type_check;
alter table public.client_events add constraint client_events_type_check check (type = any (array[
  'plan_change', 'trial_grant', 'comp_grant', 'trial_expired', 'onboarded', 'signup', 'stripe_change',
  'stripe_provision', 'mcp_fix_marked', 'invite_resent', 'location_change', 'account_change',
  'admin_prompt_change', 'agency_pdf_downloaded'
]));
commit;
