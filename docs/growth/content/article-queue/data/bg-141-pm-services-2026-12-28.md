# BG-141 data record: services in property management answers (2026-12-28)

Topic 47 `pm-services`. Read only. No firm name, person, address or phone number is recorded; answers are referred to by `ai_results.id` only.

## Basis
- Clients 28 to 47, `status = 'ok'`, `checked_at < '2026-08-01'` (July collection, 24 and 25 July 2026).
- Property management only (rn = 3 by `row_number() over (partition by client_id order by id)` on `prompts`): 98 answers: chatgpt 19, claude 20, gemini 20, google_ai 19, perplexity 20.
- Text: `response_text` with backslashes stripped. `citations` and `competitors_mentioned` not used.
- Stored text caps: claude about 3,800 characters, chatgpt and google_ai 10,000: counts are lower bounds.
- Patterns were tightened from the 2026-11-10 pre-check: bare "maintenance", "reporting" and "commercial" were dropped (they match buyer-side prose), so maintenance is 41, not 80.

## Query (per engine counts, then rollup)
```sql
with p as (select id, client_id, row_number() over (partition by client_id order by id) rn from prompts where client_id between 28 and 47),
r as (select a.id, a.llm, replace(a.response_text, chr(92), '') t from ai_results a join p on p.id=a.prompt_id where p.rn=3 and a.client_id between 28 and 47 and a.status='ok' and a.checked_at < '2026-08-01'),
m as (select id, llm,
 t ~* '\m(tenant screening|screening (of )?(tenants|applicants)|tenant placement|background checks?|credit checks?)' as scr,
 t ~* '\m(rent collection|collects? rent|collecting rent|online rent|rent payments?)' as rent,
 t ~* '\m(maintenance (coordination|requests?|and repairs?|services?|team|staff)|repairs? (and|&) maintenance|property maintenance|maintenance & repairs?)' as maint,
 t ~* '\m(evictions?)' as evic,
 t ~* '\m(hoa|homeowners.? association|community association)' as hoa,
 t ~* '\m(owner portal|tenant portal|online portal|mobile app|owner and tenant portals?|resident portal)' as portal,
 t ~* '\m(financial reports?|owner statements?|monthly statements?|financial reporting|accounting)' as fin,
 t ~* '\m(24/7|24-hour|24 hour|emergency (maintenance|repair|service|response))' as emerg,
 t ~* '\m(leasing|tenant marketing|marketing (of )?(the )?(rental|vacanc|propert)|vacancy marketing|listing (and|&) marketing)' as leas,
 t ~* '\m(short-term rental|vacation rental|airbnb|str management)' as str
 from r)
select coalesce(llm,'ALL') llm, count(*) n, sum(scr::int) scr, sum(rent::int) rent, sum(maint::int) maint, sum(evic::int) evic, sum(hoa::int) hoa, sum(portal::int) portal, sum(fin::int) fin, sum(emerg::int) emerg, sum(leas::int) leas, sum(str::int) str from m group by rollup(llm) order by llm;
```
| Engine | n | screening | rent | maintenance | eviction | HOA | portal | reporting | 24/7 | leasing | short-term |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ALL | 98 | 69 | 46 | 41 | 54 | 35 | 20 | 44 | 39 | 64 | 17 |
| chatgpt | 19 | 13 | 9 | 3 | 16 | 8 | 8 | 11 | 5 | 19 | 4 |
| claude | 20 | 15 | 14 | 12 | 12 | 4 | 4 | 7 | 8 | 13 | 0 |
| gemini | 20 | 20 | 16 | 15 | 15 | 6 | 4 | 15 | 12 | 12 | 2 |
| google_ai | 19 | 19 | 7 | 11 | 10 | 9 | 4 | 11 | 14 | 18 | 8 |
| perplexity | 20 | 2 | 0 | 0 | 1 | 8 | 0 | 0 | 0 | 2 | 3 |

## Query 2: services per answer (sum of the ten flags)
| Engine | n | average | five or more | none |
|---|---|---|---|---|
| ALL | 98 | 4.4 | 54 | 9 |
| chatgpt | 19 | 5.1 | 13 | 0 |
| claude | 20 | 4.5 | 9 | 0 |
| gemini | 20 | 5.9 | 16 | 0 |
| google_ai | 19 | 5.8 | 16 | 0 |
| perplexity | 20 | 0.8 | 0 | 9 |

## Hand read
14 matching passages read (ids 2407, 2413, 2443, 2473, 2503, 2539, 2599, 2635, 2653, 2683, 2773, 2833, 2863, 2923): 11 attach the service to a firm; 3 (2443, 2503, 2833) are questions for the buyer to ask. Not every match was sorted.
Perplexity's 8 HOA mentions were not sorted by hand.
