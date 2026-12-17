# Hybrid Truth Engine: build plan

Status: PLAN ONLY. Nothing below is built, applied, pushed or created.
Spec: `docs/arch/hybrid-truth-engine.md` (`d95c94e`, on main since 2026-12-15).
Section numbers in this file (for example "spec 4.2") point into that spec.

Every stage that applies a migration, pushes, deploys, schedules a cron job or
creates a credential waits for Constantin's go typed in the session that does
it. A relayed go does not count.

---

## A. Questions for Constantin (rule these first)

**RULED 2026-12-15, Constantin: "Accept all defaults".** Relayed by the
BG-Master session. Every row below is decided as its proposed default: D1
Growth and up with a teaser below; D2 Route A first, Route B review in
parallel; D3 yes for Perplexity and ChatGPT, Gemini only if its links are real
page URLs; D4 one property per client; D5 per-country after release one; D6
the spec section 9 thresholds; D7 keep snapshots forever. Do not re-argue.

| | Question | Proposed default |
|---|---|---|
| D1 | Which plans get the Google AI Reality module? | Growth and up (Growth, Growth PRO, Managed, Pro, Enterprise). Free, Radar and Essentials see a read-only teaser with an upgrade line. |
| D2 | Which Google login route first? | Route A first: a service account you add as a Restricted user on each property. Start Google's review for Route B (a "Connect" button) in parallel; it ships when Google approves. |
| D3 | Start storing the source URLs that Perplexity and ChatGPT already return? | Yes, Perplexity and ChatGPT in Phase 2. Gemini only if its links turn out to be real page URLs (they may be Google redirect links; stage 3b checks). No extra API cost. |
| D4 | How many Search Console properties per client in release one? | One. |
| D5 | Per-country Google data (to match a client's locations) in release one? | No, after release one. Release one shows all countries together. |
| D6 | Quadrant thresholds | As in spec section 9 (50 impression floor, prompt visibility 0.4, Trap at AI CTR half the overall CTR or less, Gap at AI impression share under 2 percent). Tunable later in one file. |
| D7 | How long to keep the daily Google snapshots? | Forever. Revisit if a client passes about 2 million rows a year. |

---

## B. Click steps for Constantin (Route A)

Do these in this order. Steps 1 to 3 need no go from anyone but you. Step 4
needs the proof script from stage 1, so wait for that before step 4.

### B1. Google Cloud project and the Search Console API

1. Open https://console.cloud.google.com and sign in with the Google account
   you want to own BrandGEO's Google Cloud work.
2. Top bar, project picker, **New project**. Name: `brandgeo-gsc`. Location:
   leave as shown. **Create**. Wait for the notification, then select the new
   project in the picker.
3. Left menu, **APIs & Services**, **Library**. Search `Google Search Console
   API`. Open it, click **Enable**.
4. No billing account is needed: this API is free.

### B2. The service account and its key

1. Left menu, **IAM & Admin**, **Service Accounts**, **+ Create service
   account**.
2. Name: `brandgeo-gsc-reader`. Description: `Read-only Search Console access
   for BrandGEO`. **Create and continue**.
3. "Grant this service account access to project": add **no role**. Click
   **Continue**, then **Done**.
4. Copy the account's email from the list. It looks like
   `brandgeo-gsc-reader@<project-id>.iam.gserviceaccount.com`. You need it in B3.
5. Click the account, tab **Keys**, **Add key**, **Create new key**, **JSON**,
   **Create**. A `.json` file downloads. Do not email it, upload it or paste it
   into any chat.
6. If **Create new key** is greyed out or fails with a policy message, your
   Google organization blocks key creation (Google turns this on by default for
   newer organizations). Fix: **IAM & Admin**, **Organization Policies**, find
   "Disable service account key creation", **Manage policy**, override it for
   project `brandgeo-gsc` only, set to **Not enforced**. This needs the
   Organization Policy Administrator role. Then repeat step 5.

### B3. Restricted user on the getbrandgeo.com property

1. Open https://search.google.com/search-console with the Google account that
   is an **Owner** of the getbrandgeo.com property.
2. Property picker (top left): select getbrandgeo.com. Note whether it is a
   **Domain** property (shown as `getbrandgeo.com`) or a **URL prefix**
   property (shown as `https://getbrandgeo.com/`). Tell the build session which.
3. Left menu, bottom, **Settings**, **Users and permissions**, **Add user**.
4. Email: the service-account email from B2 step 4. Permission: **Restricted**.
   **Add**.

### B4. Run the proof, then store the key in Supabase Vault

1. Run the proof script from stage 1 with the downloaded file, in PowerShell
   (put the real file name of the downloaded key in place of KEYFILE):
   ```powershell
   node "C:\Users\const\Constantin Daniel Goane\BrandGEO\.claude\worktrees\hybrid-truth\scripts\gsc-proof.js" "$env:USERPROFILE\Downloads\KEYFILE.json"
   ```
   It prints only the property list, six totals, page counts and whether
   Google refuses the query dimension, never the key or the token. The last
   line reads PROOF PASSED or PROOF FAILED. Paste the output to the build
   session; it holds no secret.
2. Store the key in Vault. In the Supabase dashboard, project `brandgeo-dashboard`:
   **Integrations**, **Vault**, **Secrets**, **Add new secret**.
   - Name: `gsc_service_account`
   - Secret: open the `.json` file in Notepad, select all, copy, paste the
     whole file.
   - Description: `Search Console read-only service account key`.
   - **Save**.
   The dashboard form is preferred over the SQL Editor because the SQL Editor
   keeps a history of what you ran. If the Vault page is not there, use the SQL
   Editor once with this line, the key pasted between the two `$k$` markers,
   then delete that query from the editor's history:
   ```sql
   select vault.create_secret($k$PASTE_THE_WHOLE_JSON_HERE$k$, 'gsc_service_account', 'Search Console read-only service account key');
   ```
3. Delete the downloaded `.json` file and empty the Recycle Bin.
4. Tell the build session "stored". It reads back only the name and date, never
   the value:
   ```sql
   select name, created_at from vault.secrets where name = 'gsc_service_account';
   ```

### B5. Route B, optional, can start any time

Only if D2 keeps Route B for later. Same project: **APIs & Services**, **OAuth
consent screen** (External; app name BrandGEO; support email on
getbrandgeo.com; logo; privacy and terms URLs on getbrandgeo.com; authorized
domain `getbrandgeo.com`; scope `https://www.googleapis.com/auth/webmasters.readonly`),
then **Credentials**, **Create credentials**, **OAuth client ID**, Web
application, redirect URI
`https://app.getbrandgeo.com/.netlify/functions/gsc-oauth-callback`. Then submit
the app for verification. Do not put its id or secret anywhere yet; stage 11
says where.

---

## C. Stages in order

Model rule: builders on Sonnet, anything that touches credentials, RLS, Vault
or a function gate on Opus, reviewers on Opus.

### Stage 0. Rulings and Google setup

| | |
|---|---|
| Owner | Constantin (rulings, B1 to B3) |
| Files | none |
| Acceptance | D1 to D7 answered; B1 to B3 done; property type (Domain or URL prefix) reported. |
| Waits on | nothing |

### Stage 1. Service-account proof

| | |
|---|---|
| Owner | bg-backend, Opus (handles a private key at run time) |
| Files | `scripts/gsc-proof.js` (new, Node built-ins only: `crypto` for the signed token, `fetch` for the calls) |
| What it does | Takes the path of the key file as its only argument. Gets an access token with scope `webmasters.readonly`, calls `sites.list`, then for one final date and each of `web`, `webMultimodal`, `discover` runs `searchanalytics.query` with `scope: generativeAi` and with `scope: overall`, no dimensions. Then one call with `dimensions: ['query']` and `scope: generativeAi`, to record whether Google refuses it (spec 1, row 4b). Prints property names, permission levels, totals and the refusal message. Never prints the key, the token or a response body beyond those fields. |
| Run by | Constantin, on his machine (B4 step 1). The key never enters an agent's transcript. |
| Acceptance | `sites.list` shows getbrandgeo.com with `siteRestrictedUser`; the six totals print; generative AI clicks are at most overall clicks for each type; the `query` result is recorded in the spec's section 1 table. |
| If it fails | Service accounts cannot be property users: Route A is dead, D2 becomes Route B only, stages 2 onward wait for Google's verification. |
| Waits on | D2, stage 0 |

Stage 1 built 2026-12-16 on the branch: `scripts/gsc-proof.js` reuses the
production `_gsc_client.js` (Node built-ins only), so a pass also proves the
sync job's own token, sites.list and fetchDate code against real Google.
`tests/gsc_proof.test.js`, 6 checks against a fake Google with a throwaway
key, including that the key, the token and query text never print. Not run
against Google: that is B4 step 1, on Constantin's machine.

Stage 1 PASSED live, 2026-12-16, on Constantin's machine (output read by
BG-Master, no secret in it). What changed from B2 and B3:

- **Account.** The new `brandgeo-gsc-reader` account could not be added in
  Search Console: "email not found", Google's known bug with service accounts
  created since April 2026. The key belongs instead to the existing
  `indexing@brandgeo-502609.iam.gserviceaccount.com` (created July 2026, the
  account of the dropped Indexing API work). Constantin lowered it on the
  property from Owner to **Restricted** and made a new JSON key. Owed:
  delete that account's older keys in Google Cloud (IAM & Admin, Service
  Accounts, indexing, Keys) so only the key in Vault is live, and delete the
  unused `brandgeo-gsc-reader` account.
- **Property.** getbrandgeo.com is a **URL prefix** property,
  `https://getbrandgeo.com/`, not a Domain property. It covers only
  `https://getbrandgeo.com/` URLs (not `http://` or `www.`). `gsc-connect.js`
  already accepts it: `hostOfProperty` gives `getbrandgeo.com`, the website
  match passes. Stage 7's connection row uses `property = 'https://getbrandgeo.com/'`.
- **Totals for 2026-12-13:** web overall 0 clicks and 49 impressions, AI 0 and
  2, 21 pages; webMultimodal and discover 0 and 0. AI never above overall.
- **Query dimension:** refused, HTTP 400, "Request for scope GENERATIVE_AI
  cannot be grouped by QUERY". Spec section 1 row 4b is now CONFIRMED.

B4 step 2 DONE 2026-12-16: Constantin stored the key in Vault as
`gsc_service_account` (created 10:56:53Z). Read back without the value: valid
JSON, type service_account, client_email the indexing account, private key
whole.

Dry run DONE 2026-12-16 on Constantin's "Yes, run the dry run" typed in the
build session: READBACK GSC 29 pass, 0 fail, ended in its deliberate error.
Read back after: 0 tables, 0 functions, 0 watch rows, 0 scratch clients or
users. Stage 9a to 9d built on the branch (design, copy, report additions,
page); 9e review FAIL then fixed (d87eef3).

Migration APPLIED 2026-12-16 on Constantin's "Apply it" and "Retry, I'll
approve" typed in the build session, as `20261216170847
gsc_hybrid_truth_2026_12_15`. Read back: RLS on all 5 tables, 7 policies, 0
anon or PUBLIC grants, oauth_secret_id and created_by not granted, the Vault
reader and page window executable by service_role only, both watch rows
present and disabled, 0 connections; the Vault reader returns the stored key
as service_role. Next: the push (functions and page in one Netlify build, with
BATCH_PUSH=1) on Constantin's go, then stage 7 (connection row and cron).

PUSHED and LIVE 2026-12-16 on Constantin's "Push it" typed in the build
session: origin/main merged into the branch (clean), checks re-run (tsc 0,
86 of 89 test files, the 3 others pass in the main checkout, build 0, worker
bundle loads), then `BATCH_PUSH=1 git push origin HEAD:main`, dec84e5..3970aa0,
one Netlify build. Read from outside: `health` answers commit 3970aa0,
built_at 17:12:39Z, supabase, jobs and watchdog ok; gsc-report and gsc-connect
answer 401 without a login, gsc-schedule 401 without the cron key;
/google-ai answers 200; the entry chunk carries "Google AI Reality" and the
lazy chunk GoogleAiReality-xrcQiH4d.js the AI clicks sentence. Not checked by
anyone: the page signed in. Next: stage 7 on Constantin's go.

Stage 7 DONE 2026-12-16 on Constantin's "Start stage 7" typed in the build
session. One SQL insert (no admin login exists for an agent): connection id 1,
client 2, property `https://getbrandgeo.com/`, site_host getbrandgeo.com,
service_account, status pending, backfill_from 2026-05-18. `cron.job` 12
`gsc-sync`, `55 6 * * *`, active, the same net.http_post and X-Cron-Key
pattern as schedule-collections. The scheduler picks pending and active
connections, so the first run is 2026-12-17 06:55Z.

Watch rows, both left DISABLED on purpose, read from ops.watchdog_findings():
- `gsc-sync`: an enabled expectation with no job_runs row reads as
  job_silent at once. Enable it after the first `gsc-sync` row exists:
  `update ops.watch_expectations set enabled = true where job = 'gsc-sync';`
- `gsc-sync-worker`: job_unscheduled fires for any enabled expectation
  without a cron.job row of the same name, and the worker has none, so
  enabling it alerts forever. The third review's T1 row is therefore inert.
  OPEN: watch the worker another way (gsc-schedule reading the worker's last
  job_runs row, or a watchdog clause for job_runs-only jobs); a
  watchdog change is an ops migration and needs its own go.

Next: stage 8, the backfill. Either the cron walks it from tomorrow, or
gsc-schedule is started once by hand now with the same net.http_post.

Stage 8 backfill DONE 2026-12-17. The 06:55Z cron had already started it
before Constantin's "Start it now", so nothing was started by hand. Three
chained worker runs (07:08, 07:21, 07:32Z: 76, 76 and 66 dates, all ok, 0
subset violations), the first quadrant snapshot written by the first.
synced_through 2026-12-13 (Los Angeles today minus 3), status active, no
error, 630 `gsc_property_daily` rows (210 days by 3 types). Totals for 7 to 13
Dec, web: 0 clicks, 340 impressions, AI 0 clicks and 13 impressions;
discover and webMultimodal all 0. OWED: Constantin compares that week with
Search Console by hand.

Watch row `gsc-sync`: enabled on his "Turn it on", then disabled again at
07:13Z the same minute, because ops.watchdog_findings() counts
`detail ? 'error'` as a failure and gsc-schedule wrote `error: null` on a
clean run (job_failed on an ok row). Fixed in `7206f2b` (the key is written
only on a failed trigger, test pinned), pushed on his "Push it now" with
BATCH_PUSH=1 as `3970aa0..7206f2b`; health answered commit 7206f2b, built_at
07:38:51Z; gsc-schedule answers 401 without the cron key. Re-enable the row
after the next clean daily row (2026-12-18 06:55Z), on his go. Other
job_runs writers carrying a null `error` key would trip the same rule.

### Stage 2. Migration

| | |
|---|---|
| Owner | bg-backend, Opus; then bg-verify, Opus, reviews the SQL before it is applied |
| Files | `db/supabase-gsc-hybrid-truth-<date>.sql` (new) |
| Contents | Spec 4.1 to 4.7: `gsc_connections` with the column grant that hides `oauth_secret_id`, `gsc_property_daily`, `gsc_page_daily`, `prompt_pages` with its same-client trigger, `gsc_page_quadrants` (its `suggested_prompts` column is the weekly cache), RLS select on `is_admin() or has_client_access(client_id)`, insert and delete on `prompt_pages`; `ops.gsc_service_account()` (SECURITY DEFINER, empty `search_path`, EXECUTE for `service_role` only); `ops.watch_expectations` row for `gsc-sync`, disabled; the `cron.schedule` line commented out; rollback in the footer. `gsc_page_country_daily` only if D5 says release one. |
| Acceptance | Dry run inside a block that always rolls back passes. After Constantin applies it: every table exists with RLS on; `anon` has no grant; `authenticated` cannot select `oauth_secret_id`; the function is executable by `service_role` only; RLS probe: a viewer of client A reads 0 rows of client B in every new table; `ops.gsc_service_account()` returns a non-null value of the expected length when called as service role (value not printed). |
| Waits on | stage 1 passing; D4 (unique index), D5 (country table), D7 (no purge job); Constantin's go to apply |

### Stage 3. Helpers and their tests

| | |
|---|---|
| Owner | bg-backend: Sonnet for `_gsc_url.js` and `_gsc_math.js`; Opus for `_gsc_client.js` |
| Files | `netlify/functions/_gsc_url.js`, `_gsc_math.js`, `_gsc_client.js`, `_gsc_plan.js` (the `GSC_MIN_PLAN` constant), `_iso3.js` only if D5 is release one; `tests/gsc_url.test.js`, `gsc_math.test.js`, `gsc_client.test.js` (fake fetch), `gsc_quadrants.test.js`, `gsc_plan_mirror.test.js` |
| Acceptance | Spec section 11 checks pass: date clamping, empty rows give zero, no `query` dimension and no `position` read on any `generativeAi` call, only the three types, `dataState: final`, paging stops below `rowLimit`, the no-double-counting fixture, subset violations clamped and counted, the normalization table, quadrant precedence and the 50 impression floor. No file under `netlify/functions` requires a `.ts` file. `_plans.js`, `_cost.js` and `PLAN_ORDER` unchanged. |
| Waits on | D1 (`GSC_MIN_PLAN`), D6 (constants in `_gsc_math.js`); stage 2 applied |

### Stage 3b. Store citations for more engines (only if D3 is yes)

| | |
|---|---|
| Owner | bg-backend, Opus (it writes every `ai_results` row) |
| Files | `netlify/functions/_collect.js`, a new test `tests/citations_capture.test.js` |
| What | Perplexity (via OpenRouter) and ChatGPT (`url_citation` annotations) write their source URLs into the existing `ai_results.citations` column, same `{title, link, source, index}` shape. Gemini only if a measured sample shows real page URLs rather than redirect links. No change to any engine call, model, token limit or cost constant. |
| Acceptance | Test with recorded response fixtures for each engine; existing collector tests pass; one admin single-cell refresh after the push writes non-empty `citations` for each engine in scope. |
| Waits on | D3; runs beside stage 3, ships in the same push as stage 4 |

### Stage 4. Sync job, quadrant job, report endpoint

| | |
|---|---|
| Owner | bg-backend, Opus |
| Files | `netlify/functions/gsc-schedule.js` (`requireCronAuth`), `gsc-sync-background.js` (`X-Internal-Key`, fail closed), `gsc-connect.js` (Route A actions: `list_properties`, `connect`, `disconnect`, `status`), `gsc-report.js` (reads only); `netlify.toml` (`timeout = 26` for `gsc-schedule`, `gsc-connect`, `gsc-report`); tests `tests/gsc_sync.test.js`, `tests/gsc_report.test.js` |
| What | Spec 4.8, 5.1 to 5.4, 7.2, 7.3, section 9. Ingestion walks dates from `synced_through`, writes both scopes into one row, moves `synced_through` only after a full date. The quadrant job runs after ingestion for each client touched, writes `citation` rows into `prompt_pages` and the snapshot into `gsc_page_quadrants`. The schedule skips clients below `GSC_MIN_PLAN`. Every run writes `job_runs`. |
| Acceptance | All node tests pass, `tsc` exit 0, build exit 0. Unauthenticated calls: `gsc-schedule` 401 without `x-cron-key`, `gsc-sync-background` 401 without the internal key and 503 when the key is unset, `gsc-connect` and `gsc-report` 401. A viewer of client A gets 403 for client B. 429 stops the connection for the run and keeps `synced_through`; 401/403 sets `access_lost`. No Google response body is logged. |
| Waits on | stages 2 and 3; D1 |

### Build notes for stages 2 to 4 (written 2026-12-15, worktree branch, not pushed)

Stages 2 (file only, NOT applied), 3 and 4 are written and tested against
fakes. Deviations from the spec, each on purpose, for the stage 5 reviewer:
- The Vault reader is `public.gsc_service_account_key()`, not
  `ops.gsc_service_account()`: PostgREST exposes only `public`, and the
  function is reached with `supabase.rpc()`. Still `service_role` only.
- New `public.gsc_page_window(client, from, to)` (service_role only) sums page
  rows per normalized page inside the database, so the quadrant job never pages
  a large site's 56 days of rows out of Postgres.
- New unique index on `lower(property)` where not revoked, and `gsc-connect`
  makes `connect`, `list_properties` and `disconnect` admin only. Route A uses
  one service account that can read every property any client shared with it;
  without both, a viewer could attach another client's property and read its
  data. `connect` also requires the property host to match the client's
  website (admin override) and the service account to already see it.
  Viewers get `status` only, with the email to add as a Restricted user.
- Quadrant Gap also requires `non_ai_clicks > 0`, so a client whose pages all
  have zero clicks gets no Gap rows from a zero percentile.
- The snapshot stores pages above the 50 impression floor only; eligible pages
  that meet no rule are stored with quadrant null.
- Stage 3b (citations for more engines) is not built; `CITATION_ENGINES` in
  `_gsc_quadrants.js` is the one line it extends.

Checks run: 5 new test files, 56 checks; all 87 node test files: 84 pass, 3
fail only in a worktree (`explee_import`, `mcp_admin`, `phase2_collector_gate`
read source text and fail on CRLF line endings; they pass in the main
checkout and no file they read was edited); `tsc` exit 0; `vite build` exit 0;
`gsc-sync-background.js` bundles with esbuild and loads.

Stage 5 review, 2026-12-15: `docs/qa/hybrid-truth-phase2-review-2026-12-15.md`
returned FAIL (F1 to F3 MAJOR, F4 and F5 MEDIUM). All of them, plus LOW F6
to F11, are fixed in the worktree; see the amendment at the end of that report.
The fix round changes the migration (`site_host`, `gsc_page_quadrants.connection_id`,
`gsc_page_window` by connection and paged, a `page_raw` length CHECK) and adds
the admin `retry` action. A re-review of the fix round is owed before the
migration is applied.

Stage 5 re-review, 2026-12-15: `docs/qa/hybrid-truth-phase2-rereview-2026-12-15.md`
returned FAIL on one new MAJOR (N1, a timed-out body read as zero rows) and one
MEDIUM (N2, connections past 50 starved). Both, plus N3, N4, N5 and N7, are
fixed in the worktree; see that report's amendment. The migration changed
again (keyset `gsc_page_window`, byte-length `page_raw` CHECK, composite keys
tying `connection_id` to `client_id`). Before apply: a dry run that rolls back
and the RLS probe, then Constantin's go.

Stage 5 third review, 2026-12-15: `docs/qa/hybrid-truth-phase2-third-review-2026-12-15.md`
returned PASS WITH FINDINGS; N1 to N5 and N7 closed, nothing above LOW. T1 and
T2 fixed after it. Prepared, not run: `db/supabase-gsc-hybrid-truth-dryrun-2026-12-15.sql`,
the rollback-only dry run with the viewer RLS probe (expected answer
"READBACK GSC: 29 pass, 0 fail."). Live dry run 2026-12-15 in the master
session: 28 of 29, everything rolled back and read back as gone. The one
fail was the probe's own expectation (the same-client trigger refuses with
23514 before RLS refuses with 42501); the check now accepts either. No
migration change. Next: a re-run of the dry run, then the apply, the
readback and the push, each on Constantin's go.

### Stage 5. bg-verify review of stages 2 to 4

| | |
|---|---|
| Owner | bg-verify, Opus. Read-only. |
| Files | `docs/qa/hybrid-truth-phase2-review-<date>.md` |
| Acceptance | PASS or PASS WITH FINDINGS, every blocker and major closed by the builder and re-checked. Lenses: gates fail closed, the Vault reader cannot be reached by `authenticated`, RLS probe, no double counting, date clamping against the 2026-05-18 floor, request budget per run. |
| Waits on | stage 4 |

### Stage 6. Push (Netlify build 1 of 2)

| | |
|---|---|
| Owner | BG-Master seat, on Constantin's go |
| Command | `$env:BATCH_PUSH=1; git push` from the checkout that holds the merged commits |
| Acceptance | `health` answers the new commit; `gsc-schedule`, `gsc-sync-background`, `gsc-connect`, `gsc-report` answer 401 unauthenticated; no UI yet, so customers see nothing new. |
| Waits on | stage 5 PASS; migration applied and read back first (the order rule) |

### Stage 7. Connection row and cron

| | |
|---|---|
| Owner | BG-Master seat, on Constantin's go |
| What | One `gsc_connections` row for client 2 (getbrandgeo.com, `auth_method = 'service_account'`, the property name from B3), made through `gsc-connect` as admin or one SQL insert. Then the spec 5.2 `cron.schedule('gsc-sync', '55 6 * * *', ...)` statement, then enable the `gsc-sync` watch expectation. |
| Acceptance | `cron.job` lists `gsc-sync` active; next morning `job_runs` has one `gsc-sync` row with `ok = true`; `gsc_connections.status = 'active'`. |
| Waits on | stage 6 live |

### Stage 8. Backfill for client 2

| | |
|---|---|
| Owner | BG-Master seat starts it; Constantin compares numbers |
| What | Let the cron walk forward from 2026-05-18, or start `gsc-schedule` once by hand with the same `net.http_post` the cron uses. About 209 dates, two or three background runs. |
| Acceptance | `synced_through` reaches today minus 3 (LA time); `gsc_property_daily` has one row per date and type; one week of totals matches the Search Console generative AI report by hand (Constantin reads Search Console, the build session reads the table); `gen_clicks <= overall_clicks` on every row; the first `gsc_page_quadrants` snapshot exists. |
| Waits on | stage 7 |

### Stage 9. Phase 3: the Google AI Reality page (Netlify build 2 of 2)

Four steps, one push.

| Step | Owner and model | Files | Acceptance |
|---|---|---|---|
| 9a design | bg-design, Sonnet | `docs/design/google-ai-reality-<date>.md` | Layout for the KPI strip, trend chart with the All, Web, Multimodal, Discover toggle, quadrant table and drawer, connect card states, teaser for plans below D1; existing tokens only; phone layout. |
| 9b copy | bg-copy, Sonnet | `docs/copy/google-ai-reality-<date>.md` | Every string, including the "AI clicks are part of your Google clicks, not extra" tooltip and the four quadrant names and explanations; no dashes, no invented claims. |
| 9c suggestions endpoint | bg-backend, Sonnet | `gsc-report.js` action `suggest` (reuses `suggest-prompts.js` logic, weekly cache), "Add Suggested Prompts" through the existing prompt path so the prompt cap and location rules apply | Cap and budget checks refuse over-limit adds; cached suggestions are reused within the week. |
| 9d build | bg-app, Sonnet | `src/pages/GoogleAiReality.tsx`, `src/components/googleAi/{GscConnectCard,AiRealityKpiStrip,AiTrendChart,QuadrantTable,AiShareInfo}.tsx`, `src/lib/googleAiTypes.ts`, `src/lib/googleAiFixture.ts`, `src/lib/gscPlan.ts`, route in `App.tsx`, sidebar link only in `Layout.tsx` | `tsc` 0, all tests, build 0; no math on the client; entry chunk grows under 1 kB (the page is a lazy chunk); headless Chrome in demo mode at 1440, 1024, 390, 320, both themes: no sideways scroll, no text below AA. |
| 9e review | bg-verify, Opus | `docs/qa/google-ai-reality-review-<date>.md` | PASS or PASS WITH FINDINGS, all closed. |
| push | BG-Master, Constantin's go | `$env:BATCH_PUSH=1; git push` | `health` answers the new commit; the lazy chunk carries the new strings. |

Waits on: D1 (gating and teaser), D5 (location filter or not), D6 (shown
thresholds); stage 8 data for the signed-in check.

### Stage 10. Phase 4: live check and records

| | |
|---|---|
| Owner | BG-Master seat; Constantin signs in once |
| What | Spec section 11 tests already run from stage 3. Signed in as admin on client 2: the four KPIs match `gsc_property_daily` for the window; the trend toggle changes only the chart; one page of each quadrant opens its drawer; "Map to prompt" writes a `manual` row. CLAUDE.md CURRENT STATE entry and a handoff note. |
| Acceptance | All of the above recorded with numbers; anything not checked is listed as not checked. |
| Waits on | stage 9 live |

### Stage 11. Route B (later)

| | |
|---|---|
| Owner | bg-backend, Opus; bg-app, Sonnet; bg-verify, Opus |
| Files | `gsc-oauth-callback.js`, `gsc-connect.js` action `start_oauth`, Vault writers for refresh tokens, the Connect button in `GscConnectCard.tsx`; `GSC_OAUTH_CLIENT_ID` and `GSC_OAUTH_CLIENT_SECRET` in Netlify after the env budget is measured |
| Waits on | D2 keeping Route B; Google's verification granted |

---

## D. Builds, cost and timing

- Two Netlify builds in total: stage 6 and stage 9. Within the two-a-day cap.
- No new Netlify env bytes for Route A.
- Google API: about 2,500 requests for the backfill of one property, under 60 a
  day after that; free.
- LLM spend: only "Add Suggested Prompts", cached weekly, inside existing
  budget checks.
- Database: a small site writes a few hundred page rows a day; a 2,000 page site
  about 6,000.
- Critical path: rulings and B1 to B3 (Constantin), stage 1 proof, migration,
  stages 3 and 4, review, push, cron, backfill, then Phase 3. Stage 3b and
  stage 9a, 9b can run beside stages 3 and 4.
