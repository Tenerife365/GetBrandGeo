-- Warm pipeline audit. Read only: four SELECTs, run one at a time in the Supabase SQL editor.
-- Put the account ids in the list of each query. With the 0 left in, a query returns nothing: that is not a result. Never save ids with names in this file: the repository is public.
-- "Linked or named" is the product's own flag (ai_results.brand_mentioned). It also counts a link to the brand's own site.

-- 1. Where does each account stand? One row per account.
select c.id, c.name, c.brand_website, c.plan, c.plan_source, c.paid_until, c.plan_grant_until, c.refresh_cadence,
       (select count(*) from prompts p where p.client_id = c.id and p.is_active) as questions,
       (select max(r.checked_at)::date from ai_results r where r.client_id = c.id and r.status = 'ok') as last_answer,
       (select max(u.last_sign_in_at)::date from user_clients uc join auth.users u on u.id = uc.user_id where uc.client_id = c.id) as last_sign_in,
       (select max(i.expires_at)::date from client_invite_links i where i.client_id = c.id and i.revoked_at is null and i.accepted_at is null) as open_invite_until
from clients c
where c.id in (0)                                  -- account ids
order by c.id;

-- 2. The latest result per engine: the newest answer to every active question, not older than 35 days.
with newest as (
  select distinct on (r.prompt_id, r.llm) r.client_id, r.llm, r.checked_at, r.brand_mentioned
  from ai_results r join prompts p on p.id = r.prompt_id and p.client_id = r.client_id and p.is_active
  where r.client_id in (0) and r.status = 'ok'     -- account ids
    and r.checked_at > now() - interval '35 days'
  order by r.prompt_id, r.llm, r.checked_at desc, r.id desc)
select client_id, llm, count(*) filter (where brand_mentioned) as linked_or_named, count(*) as questions_answered,
       min(checked_at)::date as oldest, max(checked_at)::date as newest
from newest group by 1, 2 order by 1, 2;

-- 3. Did the share rise? Only questions answered in BOTH windows by the same engine count, so new or stopped
--    questions cannot move it. Each question first gets its own average, so one with more checks does not weigh more.
--    Set the four dates to two periods in which the account was measured. Stopped questions stay in when both have answers.
--    Check first that no brand name was added in between: old answers were counted with the old names.
--    A rise here is a difference between two periods. It has no control group: it never proves the cause.
with w as (
  select date '2026-08-01' as a_from, date '2026-09-01' as a_to, date '2026-12-01' as b_from, date '2027-01-01' as b_to),
q as (
  select r.client_id, r.llm, r.prompt_id,
         avg(r.brand_mentioned::int) filter (where r.checked_at >= a_from and r.checked_at < a_to) as a,
         avg(r.brand_mentioned::int) filter (where r.checked_at >= b_from and r.checked_at < b_to) as b,
         array_agg(distinct r.checked_at::date) filter (where r.checked_at >= a_from and r.checked_at < a_to) as a_days,
         array_agg(distinct r.checked_at::date) filter (where r.checked_at >= b_from and r.checked_at < b_to) as b_days
  from ai_results r cross join w
  where r.client_id in (0) and r.status = 'ok'     -- account ids
  group by 1, 2, 3)
select client_id, llm, count(*) as same_questions,
       round(100 * avg(a), 1) as before_pct, round(100 * avg(b), 1) as after_pct,
       count(*) filter (where b > a) as questions_up, count(*) filter (where b < a) as questions_down,
       min(cardinality(a_days)) as fewest_days_before, min(cardinality(b_days)) as fewest_days_after
from q where a is not null and b is not null
group by 1, 2 order by 1, 2;

-- 4. Free accounts: who signed in, who never did.
select c.id, c.name, c.brand_website, c.created_at::date as created,
       max(u.last_sign_in_at)::date as last_sign_in,
       case when max(u.last_sign_in_at) is null then 'B: never signed in' else 'A: signed in' end as cohort,
       (select count(*) from prompts p where p.client_id = c.id and p.is_active) as questions,
       (select max(r.checked_at)::date from ai_results r where r.client_id = c.id and r.status = 'ok') as last_answer
from clients c left join user_clients uc on uc.client_id = c.id left join auth.users u on u.id = uc.user_id
where c.plan = 'free'
group by c.id order by cohort, c.id;
