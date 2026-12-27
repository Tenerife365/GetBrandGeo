-- Where a free check came from: the ?src= of the homepage link, for example asr_confirm.
-- audit-domain.js works without this column; the source is then not stored.
ALTER TABLE public.prospect_audits ADD COLUMN IF NOT EXISTS src text;
