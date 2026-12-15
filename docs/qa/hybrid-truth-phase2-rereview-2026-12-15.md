FAIL

# Hybrid Truth Engine, fix round re-review (stage 5, second pass)

Reviewer: bg-verify, read-only. Date: 2026-12-15.
Subject: worktree `.claude/worktrees/hybrid-truth`, branch `worktree-hybrid-truth`,
commit `a646dd6`, diff `git diff 2c47c80..a646dd6` (13 files). First review:
`docs/qa/hybrid-truth-phase2-review-2026-12-15.md` (FAIL, F1 to F15).
The migration is NOT applied; nothing here is live. No live security exposure.

## Verdict

**FAIL.** The three original MAJOR findings are closed, each reproduced. But the
F10 fix introduced a new MAJOR (N1): the 30 s timeout also covers reading the
response body, and a body read that aborts is swallowed as "zero rows", so a slow
Search Console answer is stored as a day of zeros and `synced_through` moves past
it. F4 is only partly closed (N2, MEDIUM): with more than 50 due connections the
same 50 are picked every day and the rest are never synced by the cron.

The migration file itself has no new defect above LOW. N4 (a CHECK on characters
where the btree limit is bytes) is cheap to fold in before applying. N1 and N2 are
code only and block the push, not the apply. Route back to bg-backend (Opus).

## F1 to F11

| # | Sev. | Status | Evidence |
|---|---|---|---|
| F1 | MAJOR | CLOSED | `gsc_page_window` filters `d.connection_id = p_connection_id` (migration `:247`); `gsc_page_quadrants` carries `connection_id`, PK `(connection_id, as_of, page_norm)` (`:152`, `:161`); the job passes the connection (`_gsc_quadrants.js:182-183`, `:209`), its upsert `onConflict` `connection_id,as_of,page_norm` (`:214`) equals the PK; the report reads the live connection's latest snapshot only (`gsc-report.js:90`, `:100`). Test "F1 and F3" seeds a revoked connection's duplicate page and the stored impressions stay 100; the report test ignores a revoked connection's newer snapshot. Live: 0 `gsc_page_window` overloads, 0 `gsc_*` tables, so no 3-arg signature can linger. |
| F2 | MAJOR | CLOSED | Liveness check before each date (`_gsc_sync.js:135`), `.neq('status','revoked')` on both writes (`:175`, `:208`), the `.update().select('id')` row count checked (`:179-182`), revoked runs skip `touchConnection` (`:199`) and the quadrant job (`gsc-sync-background.js:94`). Probe through the whole worker, revoke at request 13 and 30: `status revoked`, `chained null`, `revoked 1`, `quadrants 0` in both. |
| F3 | MAJOR | CLOSED (named reads) | RPC ordered by `page_norm` and clamped `least(greatest(p_limit,1),1000)` (migration `:250-252`), paged (`_gsc_quadrants.js:143-154`); both `prompt_pages` reads paged in PK order (`:156-168`, `gsc-report.js:138-147`); snapshot paged in `page_norm` order, sorted whole, `truncated` against 2,000 (`gsc-report.js:96-120`, `:142`). Each paged order is a total order (unique key), so offset paging is stable on a static table. Tests at 1,500 rows under a 1,000 cap pass. One more read of the same class was left: N3. |
| F4 | MEDIUM | PARTIAL | The original scenario is closed (test: 59 up to date plus one null returns `[51]`). But candidates are still ordered by `id` before the 50 cap (`_gsc_sync.js:89`, `:102`) and `gsc-schedule.js:35` makes one call a day. See N2. |
| F5 | MEDIUM | CLOSED | `site_host` NOT NULL with CHECK (migration `:33-34`), unique where not revoked (`:62-63`); overlap refused for equal, parent or child hosts (`gsc-connect.js:173-183`); a property broader than the website needs the override (`:79-84`). `hostOfProperty` only returns strings that pass the same regex, and every output I produced passes the SQL CHECK (probe below). Only `gsc-connect.js:185` inserts into `gsc_connections` (grep), and it always sets `site_host`. Residuals: N8, N9. |
| F6 | LOW | CLOSED | `.or('synced_through.is.null,synced_through.lt.<date>')` on the forward move (`_gsc_sync.js:176`); valid PostgREST syntax (no reserved characters in an ISO date); test "F6" passes. Two workers on one connection are still possible (no lease), see N5. |
| F7 | LOW | PARTIAL | Stale rows are deleted after the write by `computed_at < computedAt` (`_gsc_quadrants.js:217-218`); rows this run wrote carry the exact same ISO value, so `lt` never deletes them. Not closed, as the amendment says: a failure after the first chunk still leaves a mixed snapshot, and `gsc-report` can read a snapshot while it is being written. |
| F8 | LOW | PARTIAL | CHECK `length(page_raw) <= 2048` (migration `:94`) and the skip (`_gsc_sync.js:155`) agree: JS `.length` counts UTF-16 units, never fewer than Postgres characters, so no kept row can fail the CHECK. Closed for ASCII URLs. Not closed for multibyte URLs: N4. |
| F9 | LOW | CLOSED | `gsc-sync-background.js:55`; a non-integer becomes `MAX_CHAIN` (no further chain), negatives clamp to 0; test "F9" (`-50` chains to 1, `999` does not chain). |
| F10 | LOW | CLOSED, with a new defect | `AbortSignal.timeout(30000)` on the token, query and sites calls (`_gsc_client.js:36-37`, `:85`, `:157`, `:185`). The timeout now also aborts body reads, which `safeJson` turns into zero rows: N1. Bound is per request, not per date: N10. |
| F11 | LOW | CLOSED | Admin-only `retry` moves the client's `error` row to `pending`, keeps id and `synced_through`, triggers a sync (`gsc-connect.js:141-148`); viewer gets 403 (test "F11"). Gating notes: N12. |

## New findings

### N1. MAJOR. A body read cut by the new timeout is stored as a day of zeros

- Where: `_gsc_client.js:128-133` (`safeJson` returns `null` when `res.text()`
  throws), `:163-166` (a `null` body on a 200 becomes `rows = []`), with the new
  `signal: timeoutSignal()` at `:157`.
- Demonstrated (scratch probe `p3_body.js`, `AbortSignal.timeout` shortened to
  300 ms, real Node 24 `fetch` against a local server that sends `200` headers at
  once and the JSON body one second later):
  `queryOnce returned [] (no error thrown)` and `fetchDate property rows
  [["web",0,0],["webMultimodal",0,0],["discover",0,0]] pages 0 truncated []`.
- Failure scenario: Google answers a 25,000-row page request (several MB) and the
  whole exchange passes 30 s. `fetchDate` gets zero totals and zero pages for that
  type and scope, `syncConnection` upserts them (overwriting any good row of that
  date) and moves `synced_through` forward (`_gsc_sync.js:149-182`). The daily
  re-fetch covers only the last 3 days (`:26`, `:107`), so during a backfill the
  zeros are permanent. The KPI strip and the quadrant inputs read them as truth,
  with no flag; this is the class spec 8.2 forbids. Before the fix round only a
  connection reset mid-body could do this; the timeout makes every slow answer do it.
- Fix direction: in the `res.ok` branch read the text inside its own try; a read
  error is `network_error` and goes through the retry loop; a non-empty body that
  does not parse is `server_error` (retry); only an empty body or a parsed object
  without `rows` means zero. Same rule in `listSites` and the token call. Add a
  test whose fake `res.text()` rejects.

### N2. MEDIUM. More than 50 due connections: the same 50 every day, the rest never

- Where: `_gsc_sync.js:89` (`order('id')`), `:102` (`slice(0, 50)` after the
  filter); `gsc-schedule.js:35-46` (one `dueConnections` call, one worker trigger
  per day).
- Demonstrated (scratch probe `p2_due.js`, 60 active Growth connections, all
  synced the day before, worker simulated as syncing what it is given):
  four days running, `due returned 50, ids 1..50; not synced since 12-14: 10 (51..60)`.
  Every connection is due daily (20 h resync), so ids 51 and up are never picked;
  their `synced_through` falls behind and stays there.
- Fix direction: sort the filtered candidates by `last_sync_at` nulls first (or
  `synced_through` nulls first) before the cap, which was the first review's
  direction; or have `gsc-schedule` trigger one worker per batch of 50 until every
  due id is covered. Add the steady-state case above as a test.

### N3. LOW. The active prompts read is one page; the comment's bound is wrong

- Where: `_gsc_quadrants.js:185-187`; the comment says "200 at most", but
  `PLAN_PROMPTS.enterprise` is 100,000 (`src/lib/planConfig.ts:564`) and an admin
  may onboard over the cap. Enterprise is above Growth, so it gets the module.
- Demonstrated (scratch probe `p6_prompts.js`, fake DB capped at 1,000, one page
  mapped by hand to the highest prompt id): 900 prompts gives `quadrant null,
  has_prompts true`; 1,200 prompts gives `quadrant hidden_ai_demand, has_prompts false`.
  Answers of prompts past the first 1,000 are also dropped from visibility.
- Fix direction: page it like `readPromptPages`, and fix the comment.

### N4. LOW. `page_raw` CHECK counts characters; the btree limit counts bytes

- Where: migration `:94`, `_gsc_sync.js:32`, `:155`; the key is the PK
  `(connection_id, date, search_type, page_raw)` (`:101`).
- Shown: `octet_length(repeat('日',1000))` is 3,000 and `length` is 1,000 (live
  SQL). Such a URL passes both the CHECK and the JS skip yet exceeds the 2,704 byte
  btree entry maximum, unless index compression brings it under. If Search Console
  returns decoded non-ASCII page keys (not verified), that date fails with
  `db_error` on every run, which is the original F8. `page_norm` is ASCII for
  parsed URLs (WHATWG `URL` percent-encodes the path, `_gsc_url.js:42-68`), so its
  indexes are safe.
- Fix direction: `check (octet_length(page_raw) <= 2000)` and skip on
  `Buffer.byteLength(r.page_raw, 'utf8') > 2000`. Fold into the file before apply.

### N5. LOW. Offset paging of the page window duplicates or skips a page under a concurrent write

- Where: `_gsc_quadrants.js:143-154` with migration `:250-252`.
- Demonstrated (scratch probe `p4_offset.js`, the test suite's own model of the
  function, one page inserted between the first and second call):
  `current window rows read 1501 distinct 1500 duplicated [ 'example.com/p0999' ]
  new page read false`. In Postgres a duplicate landing in one upsert chunk fails
  the chunk ("cannot affect row a second time"); across chunks a page is simply
  missing until the next recompute.
- Needs a second worker writing the same connection during the job, which F6's
  fix still allows (no lease; cron plus self-chain or connect trigger).
- Fix direction: keyset paging (`p_after text`, `where d.page_norm > p_after`), or
  the lease from the first review's F6 direction.

### N6. INFO. Each page call re-aggregates the whole window

- Where: migration `:240-252`. Every call groups all rows of the window before
  `limit/offset`, so cost is about (pages / 1,000) full aggregations per window,
  two windows per run. Read live: `authenticator` has `statement_timeout=8s`,
  `service_role` has no setting, so each call likely has 8 s. Not measured on a
  large site. Keyset paging with `page_norm > p_after` in the WHERE and an index
  on `(connection_id, page_norm, date)` would prune; `gsc_page_daily_client_norm_date`
  (`:104-105`) is no longer used by any code path here.

### N7. INFO. Schema notes

- `site_host` is not in the `authenticated` column grant (migration `:182-184`); the
  stage 9 UI must not expect it through RLS.
- No composite FK ties `(connection_id, client_id)` on the data tables to
  `gsc_connections (id, client_id)`; RLS keys on `client_id` and correctness relies
  on the writers copying `conn.client_id` (`_gsc_sync.js:148`, `:156`,
  `gsc-sync-background.js:104`). Correct today; service key only.

### N8. INFO. The overlap check is read then insert

- `gsc-connect.js:173-190`: two concurrent admin connects of a parent and a child
  host for different clients both pass; the unique index catches equal hosts only.
  Admin only. A single RPC with an advisory lock would close it.

### N9. INFO. Hosts the regex refuses

- Probe `p1_hosts.js`: `https://my_site.example.com/` gives `null` (WHATWG allows
  `_`, the regex does not); `sc-domain:bücher.de` fails `PROPERTY_RE` (ASCII only),
  while `https://bücher.de/` becomes `xn--bcher-kva.de`. Both fail closed
  (`400 invalid_property`). Ports drop correctly (`https://example.com:8443/` gives
  `example.com`). Every non-null output passed the SQL CHECK in a live SELECT
  (`example.com`, `xn--bcher-kva.de`, `xn--80ak6aa92e.xn--p1ai`, `203.0.113.5`).

### N10. INFO. The timeout bounds a request, not a date

- `_gsc_sync.js:133` checks the deadline between dates only. One date is up to 18
  requests; if each runs just under 30 s, a date started near the 13 minute mark
  passes Netlify's 15 minute kill and no `job_runs` row is written. Pass the
  deadline into `fetchDate`.

### N11. INFO. Report read caps and cost

- `gsc-report.js:23-24`: the 50,000 snapshot cap and the 100,000 mapping cap are
  silent (`total_pages` and counts stop at the cap). Up to 150 sequential reads in
  a 26 s function at those caps. The mapping read takes every row of the client,
  not only the 2,000 pages returned (`:138-148`). `readAnswers` still caps at
  60,000 silently (`_gsc_quadrants.js:23`, unchanged code).

### N12. INFO. `retry` gating

- `gsc-connect.js:141-148` does not check the plan or re-read `sites.list`.
  Harmless: `dueConnections` filters the plan, and a still-missing share returns
  the row to `error` on the first request.

## What I verified and how

- Read the full diff `2c47c80..a646dd6`, the whole migration, `_gsc_client.js`,
  `_gsc_sync.js`, `_gsc_quadrants.js`, `gsc-connect.js`, `gsc-report.js`,
  `gsc-sync-background.js`, `gsc-schedule.js`, `_gsc_url.js`, the fake DB and the
  new tests; the first review and its amendment.
- Re-ran from `brandgeo-dashboard/`: `gsc_url` 5, `gsc_math` 16, `gsc_client` 10,
  `gsc_sync` 21, `gsc_endpoints` 15 (67 checks), `ts_require_bundler` 6, all exit 0;
  `npx tsc --noEmit` exit 0.
- Six scratch probes in
  `C:\Users\const\AppData\Local\Temp\claude\s\012824152868\scratchpad\rr\`
  (`p1_hosts.js`, `p2_due.js`, `p3_body.js`, `p4_offset.js`, `p5_revoke.js`,
  `p6_prompts.js`), none in the repo; outputs quoted above.
- Read-only SQL on `duiyifepitvugyulobqm`: 0 `gsc_page_window` overloads and 0
  `gsc_*` tables; role settings (authenticator and authenticated 8 s, service_role
  none); `standard_conforming_strings` on, so `\.` in the CHECK is a literal dot;
  database collation `en_US.UTF-8`; the CHECK regex evaluated on ten sample hosts;
  byte and character length of a 1,000-character CJK string.
- Fake DB fidelity: `maxRows` caps selects and RPC answers like `db-max-rows`, but
  only when a test passes it (the F3 and F4 tests do); `or()` models only
  `is.null` and `lt`, which is all the code sends; `update().select()` returns the
  matched rows like `return=representation`. It does not model CHECKs, NOT NULL,
  unique indexes (the endpoint test adds one by hook), or a duplicate key inside
  one upsert, so N4 and N5's Postgres errors are by reasoning, not by test.
- Secret scan on the fix diff: 28 lines match the name pattern (identifiers such
  as `token`, `service_role`); a value pattern scan (private key block, `sk-`, JWT,
  Google API key, OAuth client secret prefix) returned 0.

## What I could not verify

- The migration dry run, the RLS probe as a real viewer, and any write: not
  permitted in this review.
- Whether Search Console returns page keys percent-encoded or decoded (decides
  whether N4 can fire), and whether it lists IDN domain properties in Unicode or
  punycode (N9).
- Real Google response times for 25,000-row pages (how often N1 fires).
- `gsc_page_window` timing on a large site against the 8 s statement timeout (N6),
  and whether PostgREST applies the authenticator's 8 s to `service_role` requests.
- `npm run build`, the full node suite, anything signed in or in a browser.

---

## Amendment, 2026-12-15: second fix round by the builder seat

Fixed in the worktree and re-checked from the builder seat by tests and by
reading the code, NOT by a third bg-verify run.

| Item | Fix |
|---|---|
| N1 MAJOR | `_gsc_client.js` reads success bodies with `strictJson`: a failed body read is `network_error`, an unparseable body is `server_error`, both retried twice then thrown. Zero rows only for an empty body or a body without `rows`; a non-array `rows` is `server_error`. Token and `sites.list` use the same strict read. |
| N2 MEDIUM | `dueConnections` sorts least recently synced first (never synced before all), then caps. `gsc-schedule.js` reads up to 2,000 due connections and starts one worker per batch of 50, so every due connection gets a run each day. |
| N3 LOW | Active prompt ids are paged past 1,000. |
| N4 LOW | The migration CHECK is `octet_length(page_raw) <= 2048`; the sync skips by `Buffer.byteLength`. |
| N5 LOW | `gsc_page_window(bigint, date, date, text, integer)` is keyset-paged on `page_norm` (`p_after`), so a concurrent write cannot repeat or skip a page. The grant, revoke, readback and rollback lines name the new signature. |
| N7 INFO | `site_host` is added to the `authenticated` column grant. `gsc_connections` gains `unique (id, client_id)` and the three data tables reference it with a composite foreign key, so a row's connection and client always agree. |
| F7, N6, N8 to N12 | Unchanged and recorded. F7: a failed mid-write run can still leave a mixed snapshot until the next success. N8: two simultaneous admin connects of overlapping hosts can race the read-then-insert overlap check (the equal-host case is still closed by the unique index). |

Tests added: `gsc_client.test.js` (N1), `gsc_sync.test.js` (N1 end to end,
N2, N3, N4, N5), `gsc_endpoints.test.js` (N2 batching). The first
`dueConnections` test's expected order changed on purpose (N2).

Re-run: GSC files 74 checks, all pass; all 87 node test files, 84 pass and the
same 3 fail only in a worktree (CRLF source-text checks on unchanged files);
`tsc` exit 0; `vite build` exit 0; the worker bundles with esbuild and loads.
Still not done: a dry run of the migration inside a block that rolls back, and
the RLS probe as a real viewer; both need a database write and wait for the
apply step.
