# BG-144 data record: written web links in AI answers (2026-12-31)

Topic 65 `answer-links` from `topics.md`. Read only; SELECT and WITH only. No firm name, person's name, address or phone number is recorded here: the repository is public.

## Basis

- Clients 28 to 47, `ai_results.status = 'ok'`, `checked_at < '2026-08-01'` (July collection). 585 answers: chatgpt 114, claude 120, gemini 120, google_ai 111, perplexity 120.
- Prompt type by `row_number() over (partition by client_id order by id)` on `prompts`. Text column `response_text`, backslashes stripped. `citations` not used (null on every row).
- A link is `https?://` or `www.` written in the stored text. Caps: chatgpt and google_ai 10,000 characters, claude about 3,800: lower bounds. Says nothing about sources an interface shows beside the answer.

## Query 1: answers with a link, by engine

```sql
with p as (select id, client_id, row_number() over (partition by client_id order by id) rn from prompts where client_id between 28 and 47),
r as (select a.id, a.llm, p.rn, replace(a.response_text, chr(92), '') t from ai_results a join p on p.id=a.prompt_id where a.client_id between 28 and 47 and a.status='ok' and a.checked_at < '2026-08-01'),
m as (select id, llm, rn, t ~* '(https?://|\mwww\.)' lnk from r)
select coalesce(llm,'ALL') llm, count(*) n, sum(lnk::int) with_link from m group by rollup(llm) order by llm;
```

| Engine | n | with link |
|---|---|---|
| ALL | 585 | 231 |
| chatgpt | 114 | 113 |
| claude | 120 | 7 |
| gemini | 120 | 0 |
| google_ai | 111 | 111 |
| perplexity | 120 | 0 |

Every linked answer also carried a markdown-form link `[text](https://...)` (md_link equals with_link for every engine).

## Query 2: by question type

Same `p` and `r`, grouped by `rn`. Answers with a link out of n: 1 personal injury 37 of 97, 2 real estate agents 41 of 97, 3 property management 38 of 98, 4 immigration 40 of 97, 5 city question 37 of 97, 6 city question 38 of 99. Per question type, chatgpt linked in 19 of 19 (rn 6: 18 of 19) and google_ai in all (18, 18, 19, 18, 18, 20). Claude's 7: rn 2 four, rn 4 three. Every question type had a linked answer in all 20 cities.

## Query 3: where markdown links point (chatgpt and google_ai only)

Markdown links `\[text\]\(url\)` extracted with `regexp_matches`, host lowercased and stripped of `www.`. Host classed "directory, ranking, reference or platform" by a regex of hand-chosen substrings (rating and ranking sites, legal directories, listing portals, map and Google hosts, social sites, encyclopedia, news, government and education, national brokerage brands, property software). Everything else is "outside the list", which holds firm sites, other news and unsorted hosts.

| Engine | links | on list | outside list | answers with a link outside list |
|---|---|---|---|---|
| chatgpt | 960 | 626 | 334 | 92 of 113 |
| google_ai | 2,141 | 632 | 1,509 | 111 of 111 |

Link text: google_ai 132 anchors begin with a digit (mostly street addresses) and 36 read "Website" or "Directions"; chatgpt 5 and 0. A bare-URL count over the whole text gave google_ai 2,724 links and chatgpt 960; the article uses the markdown figures.

## Query 4: hand read of 12 answers

First six linked answers per engine by id (chatgpt, google_ai), link text and host read. chatgpt: 5 of 6 mostly directories, rankings, a listing site, an encyclopedia or a rating site; 1 of 6 (commercial real estate) linked to brokerage sites. google_ai: 6 of 6 included firm sites, with firm name, street address or "Website" as link text, plus map "Directions" links. Small sample, descriptive only. Firm names seen were not recorded.
