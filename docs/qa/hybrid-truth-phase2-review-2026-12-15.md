FAIL

# Hybrid Truth Engine, stages 2 to 4: bg-verify review (build plan stage 5)

Reviewer: bg-verify, read-only. Date: 2026-12-15.
Subject: worktree `.claude/worktrees/hybrid-truth`, branch `worktree-hybrid-truth`,
commits `8da3846` and `2c47c80`, diff `git diff 2f0e3c7..2c47c80` (19 files, 2,960
insertions). The migration is NOT applied; nothing here is live.

## Verdict

**FAIL.** No live security exposure exists (nothing is applied or pushed), and the
gates, the Vault reader grants, RLS predicates and the KPI math are sound. But three
MAJOR findings make user-facing numbers wrong or undo an admin's remediation, and the
stage 5 acceptance requires every major closed and re-checked before apply and push:

1. The quadrant job sums page rows per CLIENT, not per connection, so a reconnect
   double counts and a property switch mixes two sites.
2. A disconnect made while a sync runs is reverted to `active` by the worker.
3. The PostgREST 1,000 row cap silently truncates the `gsc_page_window` RPC, the
   `prompt_pages` reads and the snapshot read, so any site with more than 1,000 pages
   gets wrong quadrants with no truncation flag.

Route back to bg-backend (Opus). The migration must not be applied until finding 1's
SQL change is folded into the file.

## Findings

### F1. MAJOR. Quadrants double count after a reconnect and mix properties after a switch

- Where: `db/supabase-gsc-hybrid-truth-2026-12-15.sql:219-237` (`gsc_page_window`
  filters `d.client_id = p_client_id` only, line 234);
  `netlify/functions/_gsc_quadrants.js:144-147` (calls it with the client id);
  `netlify/functions/gsc-report.js:86-94` (latest snapshot read by `client_id` only);
  `netlify/functions/gsc-connect.js:111-116` (disconnect keeps the data, by D7).
- Failure scenario A (the normal recovery path): a connection hits a 403 and becomes
  `status='error'`, `last_error='access_lost'` (`_gsc_sync.js:166`). Nothing moves it
  back to active; `connect` refuses with `already_connected` because the error row
  still holds the one-per-client index (migration line 49-50). The admin disconnects
  (row becomes `revoked`, data kept) and connects the same property again. The new
  connection id backfills from 2026-05-18 and writes a second full set of
  `gsc_page_daily` rows for the same dates and pages under the new `connection_id`.
  `gsc_page_window` sums both sets: every page's clicks and impressions are doubled in
  the snapshot. Absolute thresholds (`MIN_IMPRESSIONS` 50, `WINNER_MIN_GEN_CLICKS` 5,
  `TRAP_MIN_GEN_IMPRESSIONS` 100, `HIDDEN_MIN_GEN_IMPRESSIONS` 20) are then crossed by
  pages that do not meet them. This is the exact class spec 8.2 forbids.
- Failure scenario B: a client disconnects property P1 and connects property P2. The
  quadrant table now holds P1's pages beside P2's, with summed numbers where page_norm
  collides (for example a domain property and a URL-prefix property of the same host).
- Failure scenario C: after the reconnect, `gsc-report` shows the latest snapshot of
  the client, which can belong to the revoked connection, beside KPIs that correctly
  read the new connection only (`gsc-report.js:72`).
- The KPI strip is NOT affected: `gsc-report.js:72` filters `connection_id`.
- Fix direction: give `gsc_page_window` a `p_connection_id bigint` argument and filter
  on it (the PK already leads with `connection_id`, so an index exists); pass the
  active connection's id from `computeClientQuadrants`; add `connection_id` to
  `gsc_page_quadrants` (and its PK) or filter the report's snapshot read to the active
  connection's as_of range. Add a test with two connections of one client.

### F2. MAJOR. A disconnect during a running sync is silently reverted to active

- Where: `netlify/functions/_gsc_sync.js:150-156` (per-date
  `update({ synced_through: date, status: 'active', last_error: null }).eq('id', conn.id)`)
  and `:164-174` (`touchConnection` sets `status` with only `.eq('id', ...)`).
- Demonstrated with the project's own fake DB (scratch probe, not committed): a
  connection is synced; after the first date's 12 requests the row is set to
  `revoked`; the run continues and the final status is `active` (output:
  `dates_written 5 final status active`). The chained invocation then accepts it again
  because `dueConnections` (`_gsc_sync.js:77-78`) reads it as active.
- Why it matters: a backfill runs 13 minutes per invocation and up to 8 chained
  invocations (`gsc-sync-background.js:24-25`), so a disconnect in the first hour or two
  of a connection is very likely to land mid-run. Disconnect is the admin's remedy for a
  property attached to the wrong client, which is the cross-client case the build notes
  guard against. The UI would show the connection back as connected and the sync keeps
  writing that property's data under that client.
- Fix direction: every worker write to `gsc_connections` carries
  `.in('status', ['pending','active'])` (and the access_lost write
  `.neq('status','revoked')`); check the update's row count and stop the loop when it
  is 0. Add a test that flips the status mid-run.

### F3. MAJOR. The 1,000 row PostgREST cap truncates the page window, the mappings and the snapshot read

- Where:
  - `_gsc_quadrants.js:144` and `:146`: `db.rpc('gsc_page_window', ...)` with no paging.
    The function has no `ORDER BY` (migration line 227-236).
  - `_gsc_quadrants.js:151`: `prompt_pages` read, unpaged.
  - `gsc-report.js:90-93`: snapshot read with `.limit(2000)`, no order;
    `gsc-report.js:101`: `prompt_pages` read, unpaged; `gsc-report.js:121`: `truncated`
    is `length >= 2000`.
- Evidence the cap applies: `docs/arch/phase2-results-layer-spec.md:254` records that
  PostgREST's 1,000 row cap applies to function results too, and
  `docs/arch/mcp-stage2-fixes.md:240` records a measured truncation at 1,000 rows on
  client 1. The builder already pages `ai_results` and `gsc_property_daily` at 1,000
  (`_gsc_quadrants.js:22`, `gsc-report.js:19`), so the cap is known; it was missed here.
- Failure scenario: a site with 1,400 pages that had impressions in the 28 day window.
  The RPC returns an arbitrary 1,000 of them; the median share and the p75 of
  `non_ai_clicks` (`_gsc_math.js:302-303`) are computed over a random subset; 400 pages
  are missing from the snapshot; the previous window's RPC returns a different arbitrary
  1,000, so `gen_clicks_prev` reads 0 for pages that had clicks, which flips the Winner
  rule. Once a client has more than 1,000 `prompt_pages` rows (citation rows accumulate
  per prompt and page and are never purged), mapped pages read as unmapped and are
  classified Hidden AI Demand. The report's `truncated` flag can never be true, because
  the server returns at most 1,000 rows to a `.limit(2000)`.
- Fix direction: page the RPC with `.range()` and add `order by d.page_norm` to the
  function, or return the window as one jsonb aggregate; page both `prompt_pages` reads
  at 1,000; in `gsc-report` order the snapshot read
  (`.order('metrics->gen_impressions', { ascending: false })`) and page it or set the
  cap to 1,000 with `truncated` computed against 1,000. Add a fake-DB test that enforces
  a 1,000 row cap on `rpc` and plain selects.

### F4. MEDIUM. Connections after the 50th by id are never scheduled

- Where: `netlify/functions/_gsc_sync.js:81` reads `.order('id').limit(50)` BEFORE the
  due filter and the plan filter at `:86-92`.
- Demonstrated with the fake DB: 51 active Growth connections, ids 1 to 50 up to date,
  id 51 never synced (`synced_through` null): `dueConnections` returns `[]`. Connection
  51 is only ever synced by the one-off trigger in `gsc-connect.js:146-159`; the daily
  cron never reaches it, and clients downgraded below Growth keep occupying slots.
- Fix direction: do the due test in SQL
  (`or=(synced_through.is.null,synced_through.lt.<lastFinal>,last_sync_at.lt.<now-20h>)`),
  order by `last_sync_at nulls first`, then apply the limit; filter the plan with a join
  or a second bounded read.

### F5. MEDIUM. The one-client-per-property guard does not stop one site's data reaching two clients

- Where: migration `:57-58` (`unique (lower(property)) where status <> 'revoked'`);
  `gsc-connect.js:47-52` (`propertyMatchesWebsite` also passes when the WEBSITE is a
  subdomain of the property host).
- Scenarios:
  - `sc-domain:example.com`, `https://example.com/`, `https://www.example.com/` and
    `http://example.com/` are four distinct strings, so the index lets four clients
    each hold one of them, and every one of those properties returns overlapping data
    for the same site.
  - A client whose website is `brand2.agency.example` passes the domain check for
    `sc-domain:agency.example`, which also contains `brand1.agency.example`. In the
    agency model (one agency sharing one domain property) an admin connecting brand2
    gets no mismatch warning, and brand2's viewers then read brand1's pages through
    `gsc_page_daily` RLS on brand2's `client_id`.
- Both need an admin action (connect is admin only), so this is a weakened guardrail,
  not an open hole. The build notes present the index as the database-level cross-client
  guard, which it is only for byte-identical property strings.
- Fix direction: store and index a normalized host key (strip `sc-domain:`, scheme,
  `www.`, trailing slash) and refuse a property whose host equals, contains, or is
  contained by a host active on another client, unless an explicit admin override is
  recorded; drop the `b.endsWith('.' + a)` direction from `propertyMatchesWebsite` or
  make it require the override.

### F6. LOW. `synced_through` can move back when two workers sync one connection

- Where: `_gsc_sync.js:150-156`; trigger points `gsc-schedule.js:156-166` and the
  self-chain `gsc-sync-background.js:109-112`.
- Scenario: a connection is connected at 06:40 and its backfill is chaining. At 06:55
  the cron selects it again (it is behind `lastFinal`) and starts a second worker from an
  older `synced_through`. The second worker's unconditional update writes an earlier date
  over the first worker's later one. Data stays correct (idempotent upserts), but Google
  requests double, rate limits come sooner, and `gsc-report` (`:62`) and the quadrant
  `as_of` step back.
- Fix direction: conditional update
  `.or('synced_through.is.null,synced_through.lt.' + date)`, and a short lease column
  (for example `sync_started_at`) that `dueConnections` respects.

### F7. LOW. A recomputed snapshot is written in chunks with no cleanup

- Where: `_gsc_quadrants.js:167-174`.
- Scenario: the daily re-fetch writes rows but `synced_through` does not advance, so the
  same `as_of` is recomputed. A page that left the eligible set (a prompt archived, a
  mapping deleted) keeps its old row and old quadrant. A failure after the first chunk of
  500 leaves a half new snapshot that `gsc-report` reads as complete, and a reader during
  the write sees a partial snapshot.
- Fix direction: delete `(client_id, as_of)` rows not in the new set after the upsert,
  or write through one RPC in a transaction.

### F8. LOW. An unbounded `page_raw` in a btree primary key can stall a connection forever

- Where: migration `:89` (`page_raw text not null`, no length check) in the PK at `:96`.
- Scenario: Search Console reports one URL longer than the btree entry limit (about
  2.7 kB). The 1,000 row upsert chunk fails, `out.error = 'db_error'`, the date is never
  counted, and every later run fails on the same date. `page_norm` is capped at 2,048 by
  `_gsc_url.js:22`; `page_raw` is not.
- Fix direction: skip or truncate (and count in `detail`) any `page_raw` over 2,048
  characters before the upsert, plus a CHECK on length.

### F9. LOW. `chain` from the request body is not clamped

- Where: `gsc-sync-background.js:52-53`, `:109`.
- Scenario: a caller holding the internal key sends `"chain": -1000`; `chain < 8` holds
  for 1,008 self-chained invocations. Only internal-key holders can do it.
- Fix direction: `chain = Math.max(0, Math.min(MAX_CHAIN, Math.trunc(...)))`.

### F10. LOW. No per-request timeout on Google calls

- Where: `_gsc_client.js:149-153`, `:81`, `:180` (plain `fetch`, no `AbortSignal`).
- Scenario: one hung response holds the background function past its 13 minute budget
  (the deadline is checked only between dates, `_gsc_sync.js:122`) until Netlify kills it
  at 15 minutes; no `job_runs` row and no `touchConnection` are written for that run.
  In `gsc-connect` (26 s) a hung `listSites` returns a platform timeout instead of 502.
- Fix direction: `AbortSignal.timeout(20000)` on every fetch, mapped to
  `network_error`.

### F11. LOW. `access_lost` is terminal

- Where: `_gsc_sync.js:166`, `dueConnections` statuses `:30`, `gsc-connect.js:137-143`.
- Scenario: a single 403 that is not a quota reason (for example a transient permission
  hiccup) moves the connection to `error`; it is never retried and cannot be reconnected
  without a disconnect, which leads into F1.
- Fix direction: a `reconnect` admin action that re-checks `sites.list` and sets the same
  row back to `active`, keeping its id.

### F12. INFO. Column grant on `gsc_connections` and `select *`

- Where: migration `:174-176`.
- With a column-level SELECT only, a PostgREST `select=*` (the supabase-js default when
  `.select()` has no argument) fails with permission denied. No app code does this today:
  every read in the diff names columns and uses the service key. The stage 6 UI must
  name columns, as `gsc-connect.js:28` does.

### F13. INFO. Viewers may delete `citation` and `suggested` rows of their own client

- Where: migration `:207-209`. Matches spec 4.7. A deleted `citation` row is re-created
  by the next job while the answer stays in the window; a deleted `suggested` row returns
  the page to Hidden AI Demand. Own client only, no cross-client effect.

### F14. INFO. Undeclared deviations from the spec

- Watchdog `max_silence` is 50 hours (migration `:268`); spec 5.2 says 26 hours.
- Hidden AI Demand keys on mappings to ACTIVE prompts (`_gsc_quadrants.js:80`), spec 9
  says "no row in prompt_pages". Defensible, but not in the build notes.
- `CITATION_ENGINES = ['ai_overview']` (`_gsc_quadrants.js:20`) is correct against
  `_collect.js:850-874` (only Google AI Overviews persists citations); spec 7.2 calls it
  "Google AI Mode", which is the spec text being loose, not the code.
- Stage 3 lists `tests/gsc_quadrants.test.js` and `tests/gsc_plan_mirror.test.js`; the
  quadrant checks live in `gsc_sync.test.js` and `gsc_math.test.js`, and no mirror test
  exists because `_gsc_plan.js` requires `_plans.js` directly.

### F15. INFO. A misconfigured worker key is invisible to the watched job

- Where: `gsc-schedule.js:137-144`, `:168`. A background function answers 202 before its
  handler runs, so the schedule records `triggered: true` even when the worker then
  refuses with 401 or 503 and writes no `job_runs` row. The watchdog watches `gsc-sync`
  only. Same shape as the existing collection worker. Consider a second expectation on
  `gsc-sync-worker` once the cron is enabled.

## Acceptance criteria (build plan stages 2, 3, 4)

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 2.1 | Dry run in a rolled-back block passes | NOT CHECKED | No database writes permitted in this review. |
| 2.2 | Every table has RLS on | PASS (by source) | migration `:163-167`, five `enable row level security`. |
| 2.3 | `anon` has no grant | PASS (by source) | `:169-171` revokes all from public, anon, authenticated; no later grant to anon. Default ACL read live: postgres default grants on tables include anon, so the explicit revoke is required and present. |
| 2.4 | `authenticated` cannot select `oauth_secret_id` | PASS (by source) | `:174-176` column list omits `oauth_secret_id` and `created_by`. |
| 2.5 | Vault reader executable by `service_role` only | PASS (by source and live ACL) | `:247-262`: SECURITY DEFINER, `search_path = ''`, revoke from public, anon, authenticated, grant to service_role. Live `pg_default_acl` (owner postgres, schema public, type f) grants EXECUTE to anon and authenticated, and PUBLIC keeps its built-in EXECUTE (`is_admin` shows `=X/postgres`); the revoke after create removes all three. Through PostgREST `/rpc` authenticated then gets permission denied. |
| 2.6 | RLS probe, viewer of A reads 0 rows of B | NOT CHECKED | Needs the applied schema. Predicates read: every policy is `is_admin() or has_client_access(client_id)` (`:182-209`); `has_client_access` read live: SECURITY DEFINER, `search_path ''`, own default brand or a `user_clients` row. |
| 2.7 | Reader returns a non-null value as service role | NOT CHECKED | Live: `vault.secrets` has 0 rows named `gsc_service_account`; Constantin has not stored it yet. |
| 3.1 | Date clamping and the 2026-05-18 floor | PASS | `_gsc_math.js:149-156`, `_gsc_client.js:98`; `node tests/gsc_math.test.js` 16 checks passed. |
| 3.2 | Empty rows give zero | PASS | `_gsc_client.js:124-129`, `:158-161`; `gsc_client.test.js` 9 checks passed. |
| 3.3 | No `query` dimension, no `position` from generativeAi, three types, `dataState: final` | PASS | `_gsc_client.js:32-33`, `:97-120`, `:225`, `:251-259`. |
| 3.4 | Paging stops below rowLimit, hard stop 50,000 | PASS | `_gsc_client.js:262-267`. |
| 3.5 | No double counting fixture, subset clamp | PASS for the math, FAIL for the page window | `_gsc_math.js:185-201`; but F1 (page window sums across connections). |
| 3.6 | Normalization table | PASS | `_gsc_url.js:37-69`; `gsc_url.test.js` 5 checks passed. |
| 3.7 | Quadrant precedence and the 50 floor | PASS for the rules, FAIL for the inputs | `_gsc_math.js:294-342`; inputs truncated by F3. |
| 3.8 | No function file requires a `.ts` file on the default bundler | PASS | `node tests/ts_require_bundler.test.js` 6 passed; `_gsc_quadrants.js:14` is the only `.ts` require and only `gsc-sync-background` reaches it (`netlify.toml` esbuild block). `npx esbuild` bundled the worker and it loaded (`function function`); the other three load with plain `require`. |
| 3.9 | `_plans.js`, `_cost.js`, `PLAN_ORDER` unchanged | PASS | `git diff --stat 2f0e3c7..2c47c80` lists neither file. |
| 4.1 | All node tests pass | PASS for the five GSC files | gsc_url 5, gsc_math 16, gsc_client 9, gsc_sync 14, gsc_endpoints 12, all passed. The full 87 file suite was not run by me. |
| 4.2 | `tsc` exit 0 | PASS | `npx tsc --noEmit` exit 0 in the worktree. |
| 4.3 | Build exit 0 | NOT CHECKED | Not run (it writes `dist/`); the builder reports exit 0. |
| 4.4 | `gsc-schedule` 401 without key, fail closed | PASS | `_cron_auth.js:49-77` (405, 503, 401); `gsc_endpoints.test.js` check 1. |
| 4.5 | Worker 401 without key, 503 when unset | PASS | `_gsc_sync.js:34-49`; `gsc_sync.test.js` worker gate check. |
| 4.6 | `gsc-connect`, `gsc-report` 401 unauthenticated; A gets 403 for B | PASS | `_auth.js:70-136` with `assertClientAccess`; both functions pass `clientId` (`gsc-connect.js:71-74`, `gsc-report.js:37`); tests check 401 and cross-client 403. |
| 4.7 | 429 stops and keeps `synced_through`; 401/403 sets `access_lost` | PASS | `_gsc_client.js:131-171`, `_gsc_sync.js:126-129`, `:164-170`; tests pass. |
| 4.8 | No Google response body logged | PASS | Bodies are parsed only for the quota reason (`_gsc_client.js:164-168`) and never logged; errors carry codes (`GscError`); `job_runs.detail` holds counts and codes. |
| 4.9 | Schedule skips clients below Growth | PASS | `_gsc_sync.js:87`, `_gsc_plan.js:297-299`. |

## Security

- Gates: `gsc-schedule` uses `requireCronAuth` (fail closed). The worker gate fails
  closed on an unset key (503) and compares with `timingSafeEqual`. `gsc-connect` admin
  actions use `adminOnly: true`; `status` and `gsc-report` use `requireAuth` with the
  client id, which runs `assertClientAccess`.
- Cross-client writes through the worker: the worker accepts connection ids from its
  body (`gsc-sync-background.js:54`), but `dueConnections` re-reads each row from the
  database and `syncConnection` writes the row's own `client_id`
  (`_gsc_sync.js:135`, `:139`). A caller with the internal key can only make existing
  connections sync; it cannot redirect data to another client. No finding.
- Secrets: the key is read through `rpc('gsc_service_account_key')` and used only to
  sign the assertion (`_gsc_client.js:61-68`); `status` returns only `client_email`
  (`gsc-connect.js:104-107`). No response or `job_runs.detail` carries the key, the
  access token or a Google body (tests assert this). Secret scan on the diff: 95 lines
  match the name pattern (variable names such as `token`, `service_role`); a value
  pattern scan (private key blocks, `sk-`, JWT, Google API key, OAuth client secret
  prefixes) returned 0; the test key is generated at runtime
  (`tests/gsc_client.test.js:16`).
- `gsc_page_window` is SECURITY INVOKER and revoked from authenticated; even if it were
  callable, RLS on `gsc_page_daily` would still scope it.
- `prompt_pages` trigger (`:120-140`) runs as the inserting user. Live read: authenticated
  has table SELECT on `prompts`, so the check sees the viewer's own prompts under prompts
  RLS. Prompt of client B with `client_id` A: refused by the trigger; `client_id` B: refused
  by the insert policy. The service role bypasses RLS and is checked the same way. Not
  bypassable. There is no UPDATE grant or policy on any new table, so updates by
  authenticated are impossible.
- Live security exposure: none.

## Accessibility

Not applicable: stages 2 to 4 add no UI. The stage 6 dashboard module needs its own
review (contrast, keyboard reach, focus, heading order, hit targets).

## Regression surface

- `netlify.toml`: four new blocks appended at the end; nothing existing changed.
- `src/lib/dailyDedupe.ts` is now required by `_gsc_quadrants.js`; any change to its
  key rule changes quadrant visibility. It is also used by `mcp-server.js` and the
  results layer.
- `_plans.js` (`isValidPlan`, `planRank`) is read by `_gsc_plan.js`; a rank change moves
  the D1 gate.
- `INTERNAL_AUDIT_KEY` now also gates `gsc-sync-background`; rotating it affects the
  collection worker, the audit and crawl functions and this worker together.
- `ops.watch_expectations` gains one disabled row; `ops.watchdog_findings()` reads that
  table, so enabling it changes alerting.
- Paths needing a manual look before push: `has_client_access` callers (no change),
  `tests/ts_require_bundler.test.js` (passes).

## Data and claim integrity

- KPIs: from `gsc_property_daily` only, filtered by `connection_id`
  (`gsc-report.js:70-75`), ratios of sums (`_gsc_math.js:185-201`), types added, scopes
  never added. Traced and sound.
- Quadrant numbers: traced to `gsc_page_window`; NOT sound because of F1 and F3.
- Deviations in the build notes:
  1. Vault reader in `public`: sound; live default ACL confirms the revoke is needed and
     sufficient.
  2. `gsc_page_window` in the database: sound as an idea; defective as written (F1, F3).
  3. `lower(property)` index plus admin-only connect: admin-only is sound; the index is
     weaker than described (F5).
  4. Gap requires `non_ai_clicks > 0`: sound; without it a site whose pages all have 0
     clicks would put every low-share page in Gap at a p75 of 0.
  5. Store eligible pages only: sound; spec 9 classifies only pages over the 50 floor,
     and storing the rest would grow the table with rows the UI cannot use.
  6. Stage 3b not built, `CITATION_ENGINES` is the extension point: sound.

## What I verified and how

- Read the full diff of all 19 files, spec sections 3 to 9, the build plan stages 2 to 5
  and the build notes; read `_auth.js` `requireAuth` and `assertClientAccess`,
  `_cron_auth.js`, `dailyDedupe.ts`, and `_collect.js:840-876` for which engine stores
  citations.
- Ran `node tests/<file>.test.js` for gsc_url, gsc_math, gsc_client, gsc_sync,
  gsc_endpoints and ts_require_bundler: all passed. `npx tsc --noEmit` exit 0. Bundled
  `gsc-sync-background.js` with esbuild into the scratchpad and loaded it.
- Two scratch probes against `tests/helpers/fake_gsc_db.js` (kept in the session
  scratchpad, not in the repo) demonstrated F2 and F4.
- Read-only SQL on `duiyifepitvugyulobqm`: `pg_default_acl` for schema public;
  definitions and ACLs of `has_client_access` and `is_admin`; columns and constraints
  of `ops.watch_expectations` (PK on `job`, so `on conflict (job)` is valid; `source`
  check allows `job_runs`; `consecutive` 1 to 5); authenticated grants on `prompts`;
  `pg_db_role_setting` (authenticated and authenticator `statement_timeout` 8 s); no
  `gsc_*` or `prompt_pages` table exists yet; no Vault secret `gsc_service_account`.
- Confirmed every upsert `onConflict` matches its table's primary key exactly:
  `connection_id,date,search_type`; `connection_id,date,search_type,page_raw`;
  `prompt_id,page_norm`; `client_id,as_of,page_norm`.

## What I could not verify

- The migration dry run and the RLS probe as a real viewer (no writes allowed).
- That a service account can be a Search Console property user, and that the API
  accepts `scope: generativeAi` and the three types as sent (spec 3.1 marks this
  unconfirmed; proven only on the first live run).
- Whether `aggregationType: auto` for `discover` totals aggregates by property or by
  page (Google's documentation describes page aggregation for some Discover views); if
  by page, Discover totals are by-page counts.
- The exact `db-max-rows` value of this project (PostgREST config, not readable by SQL);
  F3 relies on the project's own recorded 1,000 row measurements.
- Request time and statement time of `gsc_page_window` on a large site against the 8 s
  statement timeout.
- `npm run build`, the full 87 file node suite, and anything signed in or in a browser.

---

## Amendment, 2026-12-15: fix round by the builder seat

Every MAJOR and MEDIUM, and the LOW items F6 to F11, were fixed in the
worktree by the builder session that wrote stages 2 to 4. They were re-checked
from that seat by tests and by reading the code, NOT by a second bg-verify
run. A re-review of this fix round is still owed before the migration is
applied.

| Finding | Fix |
|---|---|
| F1 MAJOR | `gsc_page_window` takes `p_connection_id` and filters by connection. `gsc_page_quadrants` gains `connection_id`, primary key `(connection_id, as_of, page_norm)`. The quadrant job runs per connection; `gsc-report.js` reads the latest snapshot of the live connection only. |
| F2 MAJOR | Every `gsc_connections` update in `_gsc_sync.js` carries `.neq('status','revoked')`; the loop checks the row before each date and stops when it was revoked; a revoked run writes nothing more. |
| F3 MAJOR | `gsc_page_window` is ordered and paged (`p_limit`, `p_offset`, at most 1,000); the quadrant job, both `prompt_pages` reads, the snapshot read and the overlap read in `gsc-connect.js` page in 1,000s. The report sorts the whole snapshot before taking the top 2,000, returns `total_pages`, and `truncated` is now reachable. |
| F4 MEDIUM | `dueConnections` reads all candidates (paged), filters by due and plan, then caps at 50. |
| F5 MEDIUM | New `gsc_connections.site_host` (the host a property covers, lower case, no www, CHECKed); the unique index is on `site_host`, so `sc-domain:` and URL-prefix forms of one site collide. `gsc-connect` refuses a host that equals, contains or sits inside any live connection's host, and refuses a property broader than the client's website without the override. |
| F6 LOW | The forward move of `synced_through` is conditional: `synced_through is null or synced_through < date`. |
| F7 LOW | After writing a snapshot the job deletes rows of the same connection and `as_of` with an older `computed_at`. A run that fails mid-write can still leave a mix until the next success. |
| F8 LOW | `page_raw` CHECK `length <= 2048`; the sync skips longer URLs and counts them in `skipped_long_urls`. |
| F9 LOW | `chain` is clamped to 0 to `MAX_CHAIN`. |
| F10 LOW | Every Google fetch has a 30 s `AbortSignal.timeout`. |
| F11 LOW | New admin action `retry` in `gsc-connect.js`: an `error` connection goes back to `pending` with its history kept, and a sync starts. |
| F12 to F15 INFO | Not changed. F12 is noted for the stage 9 UI (name the columns). F14: the 50 h watchdog window is kept on purpose for a daily job (26 h would alert on one late run). F15 stays a known limit of background functions. |

Tests added for each fix: `gsc_sync.test.js` (F2, F4, F6, F7, F8, F9, and F1
with F3 at 1,500 pages under a 1,000-row cap), `gsc_endpoints.test.js` (F3,
F5, F11, and the report ignoring a revoked connection's newer snapshot),
`gsc_client.test.js` (F10). The fake database now caps every answer at 1,000
rows like PostgREST.

Re-run after the fixes: the GSC files 67 checks, all pass; all 87 node test
files, 84 pass and the same 3 fail only in a worktree (CRLF source-text
checks, unchanged files); `tsc` exit 0; `vite build` exit 0;
`gsc-sync-background.js` bundles with esbuild and loads.
