-- Daily health check of the engines and the Search Console sync.
-- NOT APPLIED. Run by hand, after netlify/functions/health-watchdog.js is live.
-- No new table, column or function: one cron job and one watch row.
--
-- Until HEALTH_WATCHDOG_TO is set in Netlify the function runs dry: it writes
-- what it would send into job_runs and sends nothing.
--
-- BEFORE: expect 0
-- select count(*) from cron.job where jobname = 'health-watchdog';

begin;

insert into ops.watch_expectations (job, source, max_silence, consecutive, enabled, note)
values ('health-watchdog', 'job_runs', interval '50 hours', 1, true, 'Daily engine and Search Console check, 07:30 UTC')
on conflict (job) do nothing;

-- 07:30 UTC: after gsc-sync (06:55), before the working day.
select cron.schedule('health-watchdog', '30 7 * * *', $job$
  select net.http_post(url := 'https://app.getbrandgeo.com/.netlify/functions/health-watchdog', body := '{}'::jsonb, timeout_milliseconds := 30000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')));
$job$);

commit;

-- READ BACK
-- select jobname, schedule, active from cron.job where jobname = 'health-watchdog';                 -- 1 row, 30 7 * * *, true
-- select ran_at, ok, detail from public.job_runs where job = 'health-watchdog' order by ran_at desc limit 3;   -- after 07:30 UTC
--
-- The watch row counts as silent until the first run, so the hourly digest may
-- name it once if this is applied more than an hour before 07:30 UTC.
--
-- ROLLBACK
-- select cron.unschedule('health-watchdog');
-- delete from ops.watch_expectations where job = 'health-watchdog';
