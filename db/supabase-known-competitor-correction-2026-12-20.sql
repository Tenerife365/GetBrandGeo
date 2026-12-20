-- Known-competitor correction, 2026-12-20
--
-- Until 7e80f11 the prose scan in _analysis.js (scanForKnownCompetitors) also
-- searched for a shortened form of a known competitor's name, so an everyday
-- word in an answer recorded that competitor (stored with pos 99). New answers
-- use the full-name rule. This file applies the same rule to stored rows.
--
-- What it does: in ai_results rows of clients with a known_competitors list,
-- it REMOVES each pos 99 entry whose full name the new rule does not find in
-- response_text. It never adds an entry and never touches list-extracted
-- entries (pos 1 to 98). A list left empty becomes NULL, as _collect.js does.
-- Every changed row is copied first to ai_results_competitors_backup_20261220.
--
-- Run in one SQL session: PART 1, then PART 2 (dry run, read only), then
-- PART 3 only on Constantin's go. PART 4 reverts PART 3.
-- The rule must match the JS one; parity cases are in PART 2B.

-- ===== PART 1: helpers (session only) and the decision table =====

create or replace function pg_temp.bg_fold(t text) returns text language sql immutable as $$
  select regexp_replace(normalize(t, NFD),
    '[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]', '', 'g')
$$;

-- Link targets, URLs and e-mail addresses (JS stripLinks).
create or replace function pg_temp.bg_strip_links(t text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(regexp_replace(t,
    '\]\([^)\s]*\)', '] ', 'g'),
    '(https?://|www\.)[^\s)\]>]+', ' ', 'gi'),
    '(?<![^\s@()[\]<>])[^\s@()[\]<>]+@[^\s@()[\]<>]+\.[a-z]{2,}', ' ', 'gi')
$$;

-- Cited domains written in lowercase (JS stripCitedDomains).
create or replace function pg_temp.bg_strip_domains(t text) returns text language sql immutable as $$
  select regexp_replace(t,
    '(?<![[:alnum:].-])[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/[^\s)\]>]*)?(?![[:alnum:]])', ' ', 'g')
$$;

-- Whole-word pattern for a stored name (JS buildKnownNameRegex).
create or replace function pg_temp.bg_name_re(seed text) returns text language sql immutable as $$
  select '(?<![[:alnum:]])' || string_agg(
      case when p in ('&', 'and', 'si', 'und', 'et', 'y') then '(?:&|and|si|und|et|y)'
           else regexp_replace(p, '([][(){}.*+?^$|\\])', '\\\1', 'g') end,
      '[\s_.-]*' order by o) || '(?![[:alnum:]])'
  from regexp_split_to_table(replace(lower(pg_temp.bg_fold(trim(seed))), '&', ' & '), '[\s_.-]+')
       with ordinality s(p, o)
  where p <> ''
$$;

-- JS scanForKnownCompetitors for one name: a domain name is looked for with
-- domains kept, any other name needs one match written with a capital (or in
-- a script without capitals).
create or replace function pg_temp.bg_known_hit(txt text, seed text) returns boolean language sql immutable as $$
  select case
    when length(trim(coalesce(seed, ''))) < 2 then false
    when trim(seed) ~* '^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]{2,})+$'
      then pg_temp.bg_fold(pg_temp.bg_strip_links(txt)) ~* pg_temp.bg_name_re(seed)
    else exists (
      select 1 from regexp_matches(
        pg_temp.bg_strip_domains(pg_temp.bg_fold(pg_temp.bg_strip_links(txt))),
        pg_temp.bg_name_re(seed), 'gi') m(a)
      where a[1] <> lower(a[1]) or a[1] = upper(a[1]))
  end
$$;

drop table if exists pg_temp.bg_fix;
create temp table bg_fix as
with r as (
  select a.id, a.client_id, a.response_text, a.competitors_mentioned
  from ai_results a
  join clients c on c.id = a.client_id and cardinality(c.known_competitors) > 0
  where a.status = 'ok' and a.response_text is not null
    and a.competitors_mentioned like '%"pos":99%'
), e as (
  select r.id, x.elem, x.ord,
    case when x.elem->>'pos' = '99' then pg_temp.bg_known_hit(r.response_text, x.elem->>'name')
         else true end as keep
  from r, json_array_elements(r.competitors_mentioned::json) with ordinality x(elem, ord)
)
select r.id, r.client_id, r.competitors_mentioned as old_cm,
  case when bool_or(e.keep) then '[' || string_agg(e.elem::text, ',' order by e.ord) filter (where e.keep) || ']' end as new_cm,
  count(*) filter (where not e.keep) as dropped
from r join e on e.id = r.id
group by r.id, r.client_id, r.competitors_mentioned;

-- ===== PART 2: dry run (read only) =====

select client_id, count(*) filter (where dropped > 0) as rows_changed,
  sum(dropped) as entries_removed, count(*) filter (where new_cm is null) as lists_emptied
from bg_fix group by client_id order by client_id;

-- PART 2B: parity with tests/analysis.test.js (invented names). All must be true.
select t.label, pg_temp.bg_known_hit(t.txt, t.seed) = t.expected as same_as_js
from (values
  ('adjective', 'We suggest a graceful setup with graceful plates for the guests.', 'Graceful Catering', false),
  ('other company', 'Many planners choose Crown Hall for this in the city.', 'Crown Catering', false),
  ('lowercase phrase', 'They offer graceful catering for small groups.', 'Graceful Catering', false),
  ('ordinary word', 'This has a profuse effect on how people search.', 'Profuse', false),
  ('inside a word', 'The Tovian method is common in this field.', 'Tov', false),
  ('full name', 'People often mention Graceful Catering as an option there.', 'Graceful Catering', true),
  ('one word', 'Teams compare tools such as Profuse when they start.', 'Profuse', true),
  ('lowercase seed', 'Teams compare tools such as Profuse when they start.', 'profuse', true),
  ('second use', 'It has a profuse effect, and Profuse tracks that.', 'profuse', true),
  ('accents seed', 'Local guides mention Cafe Sao Bento for this kind of visit.', 'Café São Bento', true),
  ('accents text', 'Local guides mention Café São Bento for this kind of visit.', 'Cafe Sao Bento', true),
  ('spacing', 'Buyers also look at RankHill and others in this group.', 'Rank Hill', true),
  ('and', 'For disputes people name Harlow and Finch in most lists.', 'Harlow & Finch', true),
  ('possessive', 'Analysts liked Profuse''s reports for this reason last year.', 'Profuse', true),
  ('no capitals script', '东京的用户经常提到 山田会计 这家公司。', '山田会计', true),
  ('link target', 'See the list ([source](https://example.org/Graceful-Catering/review)) for more.', 'Graceful Catering', false),
  ('plain url', 'Details at https://Graceful-Catering.example.com/menu for this.', 'Graceful Catering', false),
  ('email', 'You can write to office@Graceful-Catering.com for a quote.', 'Graceful Catering', false),
  ('cited domain', 'More details are on gracefulcatering.com for this offer.', 'Graceful Catering', false),
  ('link label', 'A common choice is [Graceful Catering](https://example.org/x) for this.', 'Graceful Catering', true),
  ('capitalised domain', 'Travellers compare prices on Lodging.com before they decide.', 'Lodging', true),
  ('domain seed', 'Travellers compare prices on lodging.com before they decide.', 'lodging.com', true)
) t(label, txt, seed, expected);

-- ===== PART 3: apply (only on Constantin's go) =====
-- begin;
-- create table if not exists public.ai_results_competitors_backup_20261220 (
--   id integer primary key,
--   client_id integer,
--   competitors_mentioned text,
--   backed_up_at timestamptz not null default now()
-- );
-- alter table public.ai_results_competitors_backup_20261220 enable row level security;
-- insert into public.ai_results_competitors_backup_20261220 (id, client_id, competitors_mentioned)
--   select id, client_id, old_cm from bg_fix where dropped > 0
--   on conflict (id) do nothing;
-- update ai_results a set competitors_mentioned = f.new_cm
--   from bg_fix f
--   where a.id = f.id and f.dropped > 0 and a.competitors_mentioned = f.old_cm;
-- commit;

-- ===== PART 4: revert PART 3 =====
-- update ai_results a set competitors_mentioned = b.competitors_mentioned
--   from public.ai_results_competitors_backup_20261220 b where a.id = b.id;
