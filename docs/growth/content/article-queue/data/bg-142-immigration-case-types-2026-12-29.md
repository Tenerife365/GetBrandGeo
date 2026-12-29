# BG-142 data record: case types in immigration lawyer answers (2026-12-29)

Topic 48 `immigration-case-types` from `topics.md`. Read only; SELECT and WITH only. No person's
name, firm name, address or phone number is recorded here: the repository is public.

## Basis

- Clients 28 to 47 (20 US city research clients), `ai_results.status = 'ok'`,
  `checked_at < '2026-08-01'` (the July collection, 2026-07-24 and 2026-07-25).
- Immigration only (rn = 4, by `row_number() over (partition by client_id order by id)` on `prompts`):
  97 answers: chatgpt 19, claude 20, gemini 20, google_ai 18, perplexity 20.
- Text column `response_text`, backslashes stripped (`chr(92)`). `citations` and
  `competitors_mentioned` not used.
- Stored text caps: claude about 3,800 characters, chatgpt and google_ai 10,000. Counts are lower bounds.
- "green card" was tested separately (79 of 97 answers) and left out of the family group:
  it also appears in generic process text.

## Query 1: case types by engine

```sql
with p as (select id, client_id, row_number() over (partition by client_id order by id) rn
           from prompts where client_id between 28 and 47),
r as (select a.id, a.llm, replace(a.response_text, chr(92), '') t
      from ai_results a join p on p.id = a.prompt_id
      where p.rn = 4 and a.client_id between 28 and 47 and a.status = 'ok'
        and a.checked_at < '2026-08-01'),
m as (select id, llm,
 t ~* '\m(family-based|family immigration|family-sponsored|marriage-based|spousal|family visa|family petition)' as fam,
 t ~* '\m(h-1b|employment-based|business immigration|work visa|eb-[0-9]|perm)\M' as emp,
 t ~* '\masylum' as asy,
 t ~* '\m(deportation|removal defense|removal proceedings|immigration court)' as rem,
 t ~* '\m(citizenship|naturalization)' as cit,
 t ~* '\m(daca|u visa|vawa|t visa)' as hum
 from r),
s as (select *, fam::int+emp::int+asy::int+rem::int+cit::int+hum::int k from m)
select coalesce(llm,'ALL') llm, count(*) n, sum(fam::int) fam, sum(emp::int) emp, sum(asy::int) asy,
 sum(rem::int) rem, sum(cit::int) cit, sum(hum::int) hum, sum((k>=4)::int) four_plus,
 sum((k=0)::int) none, round(avg(k),1) avg_types
from s group by rollup(llm) order by llm;
```

| Engine | n | family | employment | asylum | removal | citizenship | humanitarian | 4+ types | none | avg |
|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 97 | 89 | 63 | 83 | 94 | 85 | 36 | 84 | 1 | 4.6 |
| chatgpt | 19 | 16 | 18 | 19 | 19 | 19 | 14 | 19 | 0 | 5.5 |
| claude | 20 | 19 | 16 | 15 | 19 | 19 | 6 | 19 | 0 | 4.7 |
| gemini | 20 | 18 | 11 | 17 | 18 | 17 | 4 | 17 | 1 | 4.3 |
| google_ai | 18 | 18 | 15 | 17 | 18 | 17 | 11 | 18 | 0 | 5.3 |
| perplexity | 20 | 18 | 3 | 15 | 20 | 13 | 1 | 11 | 0 | 3.5 |

A first run that put "green card" in the family group gave family 93 (chatgpt 17, claude 20,
gemini 18, google_ai 18, perplexity 20); the table above uses the stricter group.

## Query 2: employment passages read by hand (claude, gemini, perplexity)

Every answer with an employment term (up to two passages of about 90 characters before the
match, plus the match count) was read. An answer counts as firm-attached when at least one
passage attaches the term to a named firm or lawyer (a firm description or "focuses on" line);
otherwise it is advice or an offer to the buyer.

```sql
-- same p as Query 1, text with whitespace collapsed
select llm, id, (select count(*) from regexp_matches(t, '<employment pattern>', 'gi')) nm,
 (select string_agg(x[1], ' || ') from (select regexp_matches(t,
   '(.{0,90}<employment pattern>.{0,40})', 'gi') x limit 2) q) s
from r where t ~* '<employment pattern>' and llm in ('perplexity','gemini','claude') order by llm, id;
```

| Engine | answers with an employment term | firm-attached | advice or offer only |
|---|---|---|---|
| claude | 16 | 15 | 1 |
| gemini | 11 | 10 | 1 |
| perplexity | 3 | 0 | 3 |

ChatGPT (18) and Google AI Mode (15) matches were not read; their counts are counts of the words.
