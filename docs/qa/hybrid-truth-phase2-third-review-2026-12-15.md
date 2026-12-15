PASS WITH FINDINGS

# Hybrid Truth Engine, second fix round, third review (stage 5, third pass)

Reviewer: bg-verify, read-only. Date: 2026-12-15.
Subject: worktree `.claude/worktrees/hybrid-truth`, branch `worktree-hybrid-truth`,
commit `eb332d8`, diff `git diff a646dd6..eb332d8` (10 files, 475 insertions,
44 deletions). Earlier reports: `docs/qa/hybrid-truth-phase2-review-2026-12-15.md`
(F1 to F15) and `docs/qa/hybrid-truth-phase2-rereview-2026-12-15.md` (N1 to N12),
each with the builder's amendment. The migration is NOT applied; nothing here is
live. No live security exposure, no secret in the diff, no billing file touched.

## Verdict

**PASS WITH FINDINGS.** N1, N2, N3, N4, N5 and N7 are all CLOSED, each by
reproduction or by a live read of the database's collation behaviour, not by the
amendment's word. No F item regressed. The migration's new composite keys, the
keyset `gsc_page_window` and the byte CHECK are correct as written. This round
introduced no BLOCKER, MAJOR or MEDIUM. Two LOW items sit in `gsc-schedule.js`
(the new batch loop): its failure count cannot see a refused trigger (T1), and
the batches run one after another with no timeout inside a 26 s function (T2).
Neither can corrupt data; both only bite well above today's scale. Nothing here
blocks the migration dry run, the apply, or the push.

## Calibration (bg-verify)

1. Diff stat: `_gsc_client.js` 37, `_gsc_quadrants.js` 35, `_gsc_sync.js` 17,
   `gsc-schedule.js` 22, `tests/gsc_client.test.js` 15, `tests/gsc_endpoints.test.js`
   11, `tests/gsc_sync.test.js` 93, the migration 40, the build plan 8, the
   re-review 241. No packet `scope_write` was supplied for this round; every file
   is a Hybrid Truth module file, its tests, its migration or its docs, the same
   set the stage 4 build owned. No file outside it.
2. Secret scan on the round's diff: 23 lines match the name pattern (identifiers
   such as `token`, `service_role`, `access_token`); a value pattern scan (private
   key block, `sk-` key, JWT, Google API key, OAuth client secret prefix) returned 0.
3. Criteria: the six items under review, each objectively checkable (code path,
   test, probe or SQL). None unverifiable.
4. Baseline: the re-review recorded `tsc` exit 0 and the GSC suites green at
   `a646dd6`; here `tsc` exit 0 and 74 GSC checks pass at `eb332d8`.
5. Most sensitive functions touched: `gsc-schedule.js:30` `requireCronAuth`
   (fail closed), unchanged by this round; the worker's `checkInternalKey`
   (`_gsc_sync.js:37-52`, called at `gsc-sync-background.js:41`), unchanged.
6. Wrote this one file only; edited nothing reviewed; ran no state-changing git
   command and no write SQL.

## N1 to N5 and N7

| # | Sev. (was) | Status | Evidence |
|---|---|---|---|
| N1 | MAJOR | CLOSED | `strictJson` (`_gsc_client.js:136-141`): a rejected `res.text()` throws `network_error`, unparseable text throws `server_error`, only an empty body is `null`. The success branch (`:179-194`) retries both through the same bounded loop and returns `[]` only for `null` or a body without `rows`. Probe `r3/p1_body.js`, real Node 24 `fetch`, timeout shortened to 300 ms, server sends 200 headers then the body after 1 s: `slow body threw network_error requests 3`; `slow then fast returned [{...clicks:7...}] requests 2`; `fetchDate threw network_error`. So a cut body is never zeros, and `syncConnection` stops before writing the date (`_gsc_sync.js:147-151`); suite test "N1" confirms `synced_through` stays `2026-05-18` and no row exists for the failed date. |
| N2 | MEDIUM | CLOSED | `dueConnections` filters, then sorts by `last_sync_at` ascending with never-synced first and `id` as tiebreak, then caps (`_gsc_sync.js:96-112`); `gsc-schedule.js:39` asks for up to 2,000 and `:48-50` triggers one worker per 50. Probe `r3/p2_due.js` (fake DB, real `gsc-schedule._run`, worker simulated): 60 connections, three days, `batches [50,10] synced today 60/60` each day. With a worker that finishes only 20 of each 50 and no chain, 130 connections rotate with staleness bounded at 3 days, none starved. The real worker also chains unfinished ids (`gsc-sync-background.js:113-116`). New LOW items in the batch loop: T1, T2. |
| N3 | LOW | CLOSED | `readActivePromptIds` pages in `id` order (a total order) (`_gsc_quadrants.js:164-174`) and replaces the single read (`:205`). Suite test "N3": 1,200 prompts under a 1,000 row cap, prompt 1,100 mapped, `has_prompts true`, not `hidden_ai_demand`. The stale "200 at most" comment is gone. Residual cap: T5. |
| N4 | LOW | CLOSED | CHECK `octet_length(page_raw) <= 2048` (migration `:99`) and skip `Buffer.byteLength(r.page_raw,'utf8') > 2048` (`_gsc_sync.js:32`, `:166`) agree at the boundary: live SQL gives `octet_length` 2,048 for a URL of 676 CJK, 507 four-byte emoji, 1,014 two-byte and 2,028 ASCII characters; JS `Buffer.byteLength` gives 2,048 for the same strings and keeps them (`r3/p4_bytes.js`). A 2,048 byte `page_raw` plus the other three key columns stays under the 2,704 byte btree maximum. `page_norm` is also bounded: `norm()` slices to 2,048 UTF-16 units (`_gsc_url.js:22`, `:68`) and parsed output is ASCII, so every `page_norm` index entry (`gsc_page_daily_client_norm_date`, the quadrant PK) is at most 2,048 bytes; probe output `norm bytes 2048 norm ascii true` for every case. See T7 for a pre-existing side effect of that slice. |
| N5 | LOW | CLOSED | Function now `gsc_page_window(bigint, date, date, text, integer)` with `(p_after is null or d.page_norm > p_after)` before `group by`, same column in `order by`, `limit` clamped 1 to 1,000, no offset (migration `:239-261`). Caller passes `p_after: after`, `null` first, then the last returned `page_norm` verbatim, and stops on a short page (`_gsc_quadrants.js:147-161`). Live read: database default collation is ICU `en-US`, `collisdeterministic = true`, PostgreSQL 17.6. Live SELECT over 25 literal page strings chosen to stress the collation (case, `-` `_` `.` `~` `/` `%20` `%2F`, composed and decomposed accents, a ligature, `p0999 / p10 / p1000`): `inconsistent 0, ties 0`, meaning for every value the count of values `>` it equals its distance from the end of the `order by` list. So `>` and `order by` agree, and a keyset cursor can neither repeat nor skip a row that exists across both calls. The order differs from JS code unit order (`example.com/A` sorts between `example.com/a` and `Example.com/a`), which does not matter because no JS code compares cursors. Grant, revoke (`:263-264`), readback R4 (`:341`) and rollback (`:352`) all name the exact new signature. Live: 0 `gsc_page_window` functions exist, so no `(..., integer, integer)` overload can linger. |
| N7 | INFO | CLOSED | `constraint gsc_connections_id_client unique (id, client_id)` (`:51`) is valid inline table constraint syntax and a non-partial unique constraint, which a foreign key requires. The three data tables drop the single column FK and declare `foreign key (connection_id, client_id) references public.gsc_connections (id, client_id) on delete cascade` (`:83`, `:107`, `:168`); types match (`bigint`/`bigint`, `integer`/`integer`, `clients.id` is `integer`, read live); both columns are NOT NULL, so MATCH SIMPLE always checks and the removed single column FK loses nothing. Cascade lookups are served by each PK, which leads with `connection_id`; the `clients` cascade by the `client_id` indexes. Deleting a client fires two cascade paths (clients to data, clients to connection to data); both are CASCADE, so the second finds nothing and nothing fails. Every writer supplies a matching pair from one row: `_gsc_sync.js:158`, `:167` (`conn.id`, `conn.client_id` read together in `CONNECTION_COLUMNS`) and `_gsc_quadrants.js:226` fed from `gsc-sync-background.js:104` (`conn.id`, `conn.client_id`); grep finds no other writer of the three tables. The RI lock (FOR KEY SHARE on the connection row) does not conflict with the code's updates, which touch no key column. `site_host` is in the `authenticated` column grant (`:189`); `oauth_secret_id` and `created_by` stay out. |

## F1 to F11 regression line

No regression. The five suites pass, including the F1 to F11 named checks. F1
(per connection window) holds in the rewritten function (`:255`). F2 liveness and
`.neq('status','revoked')` writes are unchanged (`_gsc_sync.js:145`, `:186`, `:219`).
F3 is stronger (keyset). F4 is now fully closed with N2. F5 and F6 untouched.
F7 stays PARTIAL as recorded (mixed snapshot after a mid-write failure). F8 is
closed with N4. F9 and F11 untouched. F10 holds: every Google call still carries
`timeoutSignal()` (`_gsc_client.js:85`, `:173`, `:212`) and suite check "F10" passes.
403 and 429 still map as before (probe: `403 quota threw rate_limited`,
`403 plain threw access_lost`, `429 threw rate_limited`, one request each), and a
refused grant still maps to `bad_credentials` (`token400 threw bad_credentials`).

## New findings

### T1. LOW. The new batch failure count cannot see a refused trigger

- Where: `gsc-schedule.js:20-27` (`triggerWorker` awaits `fetch` and never reads
  the status), counted at `:48-53`.
- Demonstrated (`r3/p5_schedule.js`, the REAL `triggerWorker` against a local
  server answering 503 to every trigger, 120 due connections):
  `response {"due":120,"triggered":true,"batches":3}`,
  `job_runs [[true,0,null]]`. Three refused triggers are recorded as success with
  `failed_batches 0`.
- Failure scenario: a deploy without `gsc-sync-background`, or a platform 5xx,
  leaves every connection unsynced while the watched `gsc-sync` job reads ok, so
  the 50 hour watchdog never fires. Note that a Netlify background function
  answers 202 before its handler runs, so the worker's own 401 or 503 gate is not
  visible to the caller even after this fix; only platform failures are.
- Fix direction: throw in `triggerWorker` unless `res.status === 202`. To see the
  worker's own refusals, add a watch expectation on `gsc-sync-worker` rows (or
  have the schedule read the previous day's worker rows).
- Pre-existing in `triggerWorker` itself; this round built a per-batch failure
  count on top of it, so the count reads as coverage it does not give.

### T2. LOW. Up to 40 sequential triggers with no timeout inside a 26 s function

- Where: `gsc-schedule.js:18` (`MAX_DUE_PER_DAY = 2000`), `:48-50` (one awaited
  trigger per batch, in order), `:20-27` (no `signal`); `netlify.toml` gives
  `gsc-schedule` `timeout = 26`.
- Demonstrated (`r3/p5_schedule.js`, 2,000 due connections, a stand-in worker URL
  that answers in 650 ms): `batches 40 elapsed ms 26816 (function timeout 26000)`.
  One hung trigger alone blocks the loop the same way.
- Failure scenario: the function is killed before `recordJobRun` (`:53`), so no
  `gsc-sync` row is written for the day, batches after the kill are never started,
  and the gap is seen only by the 50 hour watchdog. Needs roughly 1,500 or more
  due connections at that latency, or one hung trigger at any scale above one
  batch.
- Fix direction: start the triggers concurrently with a small limit
  (`Promise.allSettled`, about 5 at a time) and `AbortSignal.timeout(5000)` on each,
  then write the `job_runs` row; or cap `MAX_DUE_PER_DAY` to what fits.

### T3. INFO. Parallel workers on one service account

- Where: `gsc-schedule.js:48-50`. Before this round one daily trigger started one
  worker; now up to 40 background workers run at once, each sending about two
  requests a second at the 500 ms throttle, all on the one Route A service account.
- Google documents per user and per site query limits for Search Analytics; I did
  not read this project's quota page. If they are hit, the codes map to
  `rate_limited` (probe above), the connection stops for the run and keeps
  `synced_through`, so the effect is delay, not wrong data. Worth a concurrency
  cap together with T2's fix.

### T4. INFO. A valid JSON body that is not an object reads as zero rows

- Where: `_gsc_client.js:188`. Probe: `200 "null" returned []`,
  `200 "[1,2]" returned []`. Google never answers this; a proxy or captive portal
  could. Fix direction: treat anything that is not a plain object as
  `server_error`, as is already done for a non-array `rows`.

### T5. INFO. Silent caps remain on the two newly paged reads

- `readActivePromptIds` reuses `ANSWER_READ_CAP` 60,000 (`_gsc_quadrants.js:23`,
  `:166`) while Enterprise allows 100,000 prompts; `readPageWindow` stops at
  `PAGE_WINDOW_CAP` 200,000 (`:122`, `:150`). Neither flags truncation. Same class
  as N11, recorded not fixed.

### T6. INFO. The readback does not check the new keys

- The readback block (migration `:313-345`) has no step for
  `gsc_connections_id_client` or the three composite FKs. Suggested R6:
  `select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint
  where conrelid in ('public.gsc_property_daily'::regclass, 'public.gsc_page_daily'::regclass,
  'public.gsc_page_quadrants'::regclass, 'public.gsc_connections'::regclass) and contype in ('f','u')`,
  expect three `(connection_id, client_id)` FKs with `ON DELETE CASCADE`, three
  `client_id` FKs, and the unique `(id, client_id)`.

### T7. INFO, PRE-EXISTING. Long non-ASCII paths merge after the 2,048 slice

- `_gsc_url.js:68` slices the percent-encoded form to 2,048. A raw URL of 676 CJK
  characters (2,048 bytes, kept by the N4 skip) encodes to about 6,100 bytes, so
  only its first ~225 characters survive in `page_norm`; two such URLs sharing
  that prefix become one page, summed, with `variants` 2 (the upper bound label
  of spec 7.1 still applies). Not introduced by this round; recorded because N4's
  byte bound depends on that slice.

## What I verified and how

- Read the whole round diff, the full migration, `_gsc_client.js`, `_gsc_sync.js`,
  `_gsc_quadrants.js`, `_gsc_url.js`, `gsc-schedule.js`, `gsc-sync-background.js`,
  the connect paths that call the client, the fake DB and the new tests, the
  re-review and its amendment, and the build plan addition.
- Re-ran from `brandgeo-dashboard/`: `gsc_url` 5, `gsc_math` 16, `gsc_client` 11,
  `gsc_sync` 26, `gsc_endpoints` 16 (74 checks), `ts_require_bundler` 6, all exit
  0; `npx tsc --noEmit` exit 0.
- Probes in `C:\Users\const\AppData\Local\Temp\claude\s\012824152868\scratchpad\r3\`
  (none in the repo): `p1_body.js` (N1, status mapping, token path), `p2_due.js`
  (N2 over several days), `p4_bytes.js` (N4 byte counts and `page_norm` bounds),
  `p5_schedule.js` (T1, T2). Outputs quoted above.
- Retry loop bound, by reading: every `continue` in `queryOnce` follows
  `attempt++` under `attempt < 2` (`_gsc_client.js:176`, `:184`, `:190`, `:201`), so
  at most three requests; the probe counted exactly three.
- Read-only SQL on `duiyifepitvugyulobqm`: 0 `gsc*` relations, 0
  `gsc_page_window` and 0 `gsc_service_account_key` functions, 0 `gsc-sync` watch
  rows (nothing applied); collation ICU `en-US`, deterministic, PostgreSQL 17.6;
  the 25 string keyset consistency check; `octet_length` of the boundary strings;
  `clients.id` type and PK.
- Dash scan with `rg` on the round's diff: 0 em or en dashes in added lines (a
  Git Bash `grep` hit was the box drawing rule in a test comment); positive control
  fired.

## What I could not verify

- The migration itself was not executed: no dry run inside a rolled back block
  and no local Postgres was available, so the DDL (inline unique constraint,
  composite FKs, function) is checked by reading against PostgreSQL 17 rules, not
  by a parser. The dry run the build plan already requires before apply covers it.
- The RLS probe as a real viewer, and any write.
- Real PostgREST behaviour for `p_after: null` (standard JSON null to SQL NULL; not
  exercised against a live function, which does not exist yet).
- Google's actual quota numbers for one service account (T3), real latency of a
  Netlify background trigger (T2), and whether Search Console page keys arrive
  decoded (decides how often T7 and the N4 skip fire).
- `npm run build`, the full node suite, anything signed in or in a browser.

---

## Amendment, 2026-12-15: builder follow-up

Re-checked from the builder seat by tests and reading, not by a fourth review.

| Item | Action |
|---|---|
| T1 LOW | `gsc-schedule.js` throws unless the trigger answers 202, so a refused batch is counted in `failed_batches` and the `gsc-sync` row is `ok = false`. The migration adds a second disabled watch row, `gsc-sync-worker`, because a 202 does not prove the worker's own key gate passed; the stage 7 line enables both. |
| T2 LOW | Triggers run five at a time with a 5 s timeout each, so 40 batches end well inside 26 s. |
| T6 INFO | Covered by the new dry run file, sections G5 (composite keys, both unique indexes) and G8 (cascade). |
| T3, T4, T5, T7 | Recorded, unchanged. |

New file, prepared and NOT run: `db/supabase-gsc-hybrid-truth-dryrun-2026-12-15.sql`
(the migration body plus 29 read-back and viewer RLS checks, ending in a
deliberate error so everything rolls back). Constantin decides when it runs.

Re-run: GSC files 76 checks pass; all 87 node test files, 84 pass and the same
3 fail only in a worktree (CRLF source-text checks on unchanged files); `tsc`
exit 0; `vite build` exit 0; the worker bundles with esbuild and loads.
