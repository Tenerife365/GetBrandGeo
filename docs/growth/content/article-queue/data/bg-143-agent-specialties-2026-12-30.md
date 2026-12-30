# BG-143 data record: specialties in real estate agent answers (2026-12-30)

Topic 49 `agent-specialties` from `topics.md`. Read only; SELECT and WITH only. No person's name, firm name, address or phone number is recorded here: the repository is public.

## Basis

- Clients 28 to 47 (20 US city research clients), `ai_results.status = 'ok'`, `checked_at < '2026-08-01'` (July collection, 2026-07-24 and 2026-07-25).
- Real estate agent question only (rn = 2, by `row_number() over (partition by client_id order by id)` on `prompts`): 97 answers: chatgpt 19, claude 20, gemini 20, google_ai 18, perplexity 20.
- Text column `response_text`, backslashes stripped. `citations` and `competitors_mentioned` not used.
- Caps: claude about 3,800 characters, chatgpt and google_ai 10,000. Counts are lower bounds.

## Query 1: specialties by engine

```sql
with p as (select id, client_id, row_number() over (partition by client_id order by id) rn from prompts where client_id between 28 and 47),
r as (select a.id, a.llm, replace(a.response_text, chr(92), '') t from ai_results a join p on p.id=a.prompt_id where p.rn=2 and a.client_id between 28 and 47 and a.status='ok' and a.checked_at < '2026-08-01'),
m as (select id, llm,
 t ~* '\mluxury' lux,
 t ~* '\m(first-time|first time) (home ?)?buyer' ftb,
 t ~* '\mrelocat' rel,
 t ~* '\m(investor|investors|investment propert)' inv,
 t ~* '\m(condo|condos|condominium|condominiums)\M' con,
 t ~* '\m(new construction|new build)' nc
 from r)
select coalesce(llm,'ALL') llm, count(*) n, sum(lux::int) lux, sum(ftb::int) ftb, sum(con::int) con, sum(inv::int) inv, sum(rel::int) rel, sum(nc::int) nc from m group by rollup(llm) order by llm;
```

| Engine | n | luxury | first-time buyers | condos | investors | relocation | new construction |
|---|---|---|---|---|---|---|---|
| ALL | 97 | 63 | 69 | 42 | 34 | 30 | 17 |
| chatgpt | 19 | 11 | 18 | 11 | 12 | 11 | 7 |
| claude | 20 | 17 | 13 | 8 | 3 | 4 | 1 |
| gemini | 20 | 13 | 12 | 4 | 7 | 4 | 4 |
| google_ai | 18 | 16 | 15 | 13 | 11 | 8 | 3 |
| perplexity | 20 | 6 | 11 | 6 | 1 | 3 | 2 |

The topic's 2026-11-11 pre-check gave first-time buyers 58 and new construction 18 with a narrower pattern; the table above is today's re-run with the pattern shown.

## Query 2: luxury passages read by hand

First four luxury answers per engine by id (20 passages, about 110 characters before and 90 after the match), same `p` and `r` as Query 1 with whitespace collapsed. Classified by hand:

| Engine | read | tied to a named agent, team or brokerage | advice or buyer filter |
|---|---|---|---|
| chatgpt | 4 | 4 | 0 |
| claude | 4 | 3 | 1 |
| gemini | 4 | 2 | 2 |
| google_ai | 4 | 4 | 0 |
| perplexity | 4 | 3 | 1 |
| all | 20 | 16 | 4 |

The 4 non-attached: general advice about agents in a city (claude), a general "brokerages specialize in that niche" line and a generic Miami brokers line (gemini), a budget list with luxury as a price tier (perplexity). The other five counts were not read.
