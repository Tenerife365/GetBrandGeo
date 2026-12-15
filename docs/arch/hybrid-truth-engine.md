# Hybrid Truth Engine: Google Search Console AI telemetry beside prompt visibility

Status: SPEC, Phase 1 (read-only audit). Nothing built, no migration applied,
no credential created. Written 2026-12-15 against `main` at `7085121`.

Owner of this spec: bg-architect seat. Builders implement it verbatim; any
deviation comes back here first.

## 0. What this adds

BrandGEO today measures what AI engines SAY (synthetic prompts fired at seven
engines, stored in `ai_results`). Google Search Console now reports what Google's
own AI surfaces (AI Overviews, AI Mode, Discover) actually DELIVER to a site:
clicks, impressions and CTR, page by page. The Hybrid Truth Engine pulls that
first-party data per client, stores it as daily snapshots we keep forever, pairs
it with the overall (all of Search) numbers so the AI share is computed without
double counting, and joins it by normalized page URL to our prompt visibility
and citation data. The output is four quadrants per page and one dashboard
module.

## 1. API facts: what was checked against Google's documentation

Checked 2026-12-15 on `developers.google.com/webmaster-tools/v1/searchanalytics/query`,
`/webmaster-tools/limits`, `/v1/how-tos/all-your-data`, `/v1/how-tos/authorizing`
and Search Console Help articles 16984139 (generative AI report) and 17011364.

| # | Claim in the mission | Verdict | Notes |
|---|---|---|---|
| 1 | Request field `scope`: `overall` (default) or `generativeAi` | CONFIRMED | In the request body of `searchanalytics.query`. |
| 2 | With `generativeAi`, `type` is `web`, `webMultimodal` or `discover` | CONFIRMED | Documented as supported only for those three. The error for `image`, `video`, `news`, `googleNews` is not documented; we never send them (6.2). |
| 3 | Data floor 2026-05-18 | CONFIRMED | The scope row says data starts May 18, 2026. |
| 4a | No `position` metric with `generativeAi` | CONFIRMED | `rows[].position` is documented as not returned for `generativeAi` (nor for `discover` and `googleNews`). |
| 4b | No `query` dimension with `generativeAi`; dimensions limited to date, page, country, device | NOT CONFIRMED in the API docs | The Help article's AI report has only Pages, Countries, Dates, Devices tabs, which is consistent, but the API reference does not state the restriction. We send only `page` (and `country` for 4.4), so the design does not depend on it. Phase 4's live check records what the API does with `query`. |
| 5 | An empty result has no `rows` field | NOT CONFIRMED | Google documents "a successful response with zero rows". We treat a missing `rows` and `rows: []` identically as zero (6.4). |
| 6 | 16 months of retention | NOT CONFIRMED on the pages read | Irrelevant to the design: we persist our own snapshots from day one. |
| 7 | Paging | CONFIRMED | `rowLimit` 1 to 25,000 (default 1,000), `startRow` zero based. The how-to says at most 50,000 rows per day per search type. |
| 8 | Rate limits | CONFIRMED | Search Analytics: 1,200 queries a minute per site and per user, 40,000 a minute and 30,000,000 a day per project, plus a "load" quota in 10 minute and 1 day windows. Page dimension queries are the expensive kind. On a load error, wait 15 minutes. |
| 9 | Auth scope | CONFIRMED | `https://www.googleapis.com/auth/webmasters.readonly`. Whether a service account may be a user on a property is NOT documented on the pages read; it is common practice, and Phase 2 proves it on getbrandgeo.com before anything depends on it. |
| 10 | Freshness | CONFIRMED | `dataState`: `final` (default), `all`, `hourly_all`. Data typically lands after 2 to 3 days. With `all` and a date dimension the response carries `metadata.first_incomplete_date`. Dates are America/Los_Angeles days. |

Extra facts that bind the design:
- `aggregationType`: `auto`, `byPage`, `byProperty` (not for `discover`). A
  page dimension forces by-page counting (8.2).
- `dimensionFilterGroups.groupType` supports only `and`; `filterLists` only
  country and device.
- The mission's "December 9, 2026 release" was not found: the Search Central blog
  lists no such post and the release-notes URL returned 404. The `scope` field is
  in the live reference, so the build can proceed.

## 2. Repo audit: what exists today

### 2.1 Google credentials: none that work

- `netlify/functions/_indexing.js` reads `GOOGLE_JSON_KEY` (a service-account
  JSON) for the Indexing API. That variable was dropped on 2026-07-28 because the
  key (about 2.3 KB) breaks Netlify's 4 KB Lambda environment ceiling.
  `ping-sitemap.js` and `force-index.js` run IndexNow only and report
  `google_skipped: NO_CREDENTIALS`.
- `poll-inbound-replies.js` holds the only Google OAuth pattern: a refresh-token
  grant against `oauth2.googleapis.com/token` from four `GMAIL_*` env vars, for
  BrandGEO's own mailbox. Not per client.
- `googleapis` is a dependency of the dashboard package.
- No table, function or UI touches Search Console. No client has connected a
  Google property.

So the build needs a new credential route (section 3).

### 2.2 Scheduling and gates

- pg_cron jobs POST to Netlify functions through `pg_net` with an `x-cron-key`
  header read from Supabase Vault (`cron_secret`). The function checks it with
  `requireCronAuth()` in `_cron_auth.js` and fails closed (503 when `CRON_SECRET`
  is unset). Live: `schedule-collections` at `10 * * * *`, `ping-sitemap` at
  `10 5 * * *`.
- Long work runs in a `*-background` function gated by `X-Internal-Key`
  (`INTERNAL_AUDIT_KEY`, `timingSafeEqual`, fail closed), started by the cron
  function. `schedule-collections` starting `collection-worker-background` is the
  model.
- Every scheduled run writes one `public.job_runs` row; `ops.watchdog_findings()`
  alerts through `ops.watch_expectations`.

### 2.3 Data we will join to

- `ai_results`: fields used are `client_id`, `prompt_id`, `llm`,
  `brand_mentioned`, `checked_at`, `status`, `location_id`, `citations`. History
  reads keep one answer per prompt, engine and UTC day (`src/lib/dailyDedupe.ts`,
  live since `7085121`).
- `ai_results.citations` (jsonb array of `{title, link, source, index}`) is
  populated ONLY for Google AI Mode (`llm = 'ai_overview'`): 177 rows in the last
  60 days, 175 non-empty (read 2026-12-15). The other six engines store NULL.
  This is the largest constraint on the page join (section 7).
- `prompts`: `id`, `client_id`, `text`, `category`, `is_active`, `position`,
  `location_id`. No URL column: a prompt is not tied to a page today.
- `client_locations`: `id`, `client_id`, `market_id` (ISO 3166-1 alpha-2, or
  `WW`), `region_id`, `is_primary`, `archived_at`.
- `seo_pages`: crawled client pages, `unique (client_id, url)`, with `title` and
  `content_md`; the best existing list of a client's own URLs. Its RLS still uses
  `get_my_client_id()`, not `has_client_access()`; the new tables must not copy
  that.
- `public.has_client_access(cid)` is true for the client's own login or a
  `user_clients` row. It does NOT include admins, so every new policy reads
  `public.is_admin() or public.has_client_access(client_id)`.

### 2.4 Rules that constrain the build

- No file under `netlify/functions` may require a `.ts` file unless esbuild
  bundles it. Shared math lives in plain JS.
- Do not touch `_plans.js`, `_cost.js`, `PLAN_ORDER` or the billing files. Plan
  gating for this module uses one new constant (section 10).
- Nothing `Layout.tsx` imports may pull `motion` into the entry chunk.
- Migration first, read back, then push.

## 3. Authentication: two routes, one ingestion path

Both routes end in a short-lived access token with scope `webmasters.readonly`
that `_gsc_client.js` uses. Nothing downstream knows which route produced it.

### 3.1 Route A: a service account added to the client's property (recommended first)

The client (or Constantin, for BrandGEO's own sites) opens Search Console,
Settings, Users and permissions, and adds BrandGEO's service-account email as a
Restricted user. We then call `sites.list` to confirm the property is visible.

Needs:
- A Google Cloud project with the Search Console API enabled, one service
  account, one JSON key. Constantin creates these; agents never create
  credentials.
- The key must NOT go into a Netlify env var (the 4 KB ceiling that killed
  `GOOGLE_JSON_KEY`). It goes into Supabase Vault as `gsc_service_account`,
  pasted by Constantin in the SQL Editor. The background function reads it
  through a new `ops.gsc_service_account()`: SECURITY DEFINER, empty
  `search_path`, EXECUTE for `service_role` only, revoked from PUBLIC, anon and
  authenticated. Read once per invocation, never logged.
- Netlify env cost: zero bytes.

Pros: no Google app verification, works for BrandGEO's own property at once, no
per-client token storage. Cons: the client does a manual step in Search Console;
one key reaches every connected property (read-only, Restricted user; rotate by
adding a new key and deleting the old).

Unconfirmed: the docs read do not state that a service account can be a property
user. The first Phase 2 step proves it on getbrandgeo.com. If it fails, Route B
is the only route.

### 3.2 Route B: per-client OAuth ("Connect Google Search Console")

The client clicks Connect, consents with scope `webmasters.readonly`, Google
redirects to `https://app.getbrandgeo.com/.netlify/functions/gsc-oauth-callback`,
we exchange the code for a refresh token, list their properties, they pick one.

Needs:
- An OAuth client (Web application) in the same Cloud project with that redirect
  URI, and a consent screen (External) with app name, logo, privacy and terms
  URLs on getbrandgeo.com, `app.getbrandgeo.com` as an authorized domain.
  Constantin creates these.
- `webmasters.readonly` is a sensitive scope, so the app needs Google's
  verification before general use. Until then: at most 100 test users, an
  "unverified app" warning, and in Testing status refresh tokens expire after 7
  days, which breaks a daily sync. Route B is not usable for customers until
  verification is granted.
- Env: `GSC_OAUTH_CLIENT_ID` and `GSC_OAUTH_CLIENT_SECRET`, about 110 bytes.
  Check the remaining env budget first.
- Refresh tokens live in Supabase Vault, one secret per connection, written and
  read only through service-role SECURITY DEFINER functions. The connection row
  keeps only the Vault secret id. Disconnect revokes the token at Google
  (`oauth2.googleapis.com/revoke`) and deletes the secret.
- The OAuth `state` is signed, single use, 10 minutes, bound to the user id and
  client id (same shape as the MCP OAuth work in `_oauth.js`), so a callback
  cannot attach a property to a client the user cannot access.

### 3.3 Recommendation

Build Route A first behind one interface and prove it on getbrandgeo.com. Start
Google's verification for Route B in parallel, since it takes weeks and nothing
waits on it. Offer Route A to customers as "Give BrandGEO read access" with a
copy button for the email; make Route B the default once verified.

## 4. Database schema

One migration, `db/supabase-gsc-hybrid-truth-<date>.sql`, applied by Constantin,
read back, then the push. RLS on every table.

### 4.1 `public.gsc_connections`

```sql
create table public.gsc_connections (
  id                 bigint generated always as identity primary key,
  client_id          integer not null references public.clients(id) on delete cascade,
  property           text not null,          -- 'sc-domain:example.com' or 'https://example.com/'
  auth_method        text not null check (auth_method in ('service_account','oauth')),
  oauth_secret_id    uuid,                   -- vault secret id, oauth only, not readable by users
  google_account     text,                   -- the Google login that granted oauth, shown to the client
  status             text not null default 'pending'
                       check (status in ('pending','active','error','revoked')),
  last_error         text,                   -- short code, never a raw Google body
  backfill_from      date not null default date '2026-05-18',
  synced_through     date,                   -- last date fully written with dataState final
  last_sync_at       timestamptz,
  created_at         timestamptz not null default now(),
  created_by         uuid,
  check (backfill_from >= date '2026-05-18'),
  check (auth_method = 'oauth' or oauth_secret_id is null)
);
create unique index gsc_connections_client_property on public.gsc_connections (client_id, property)
  where status <> 'revoked';
create index gsc_connections_due on public.gsc_connections (synced_through) where status = 'active';
```

`authenticated` gets a column grant on every column except `oauth_secret_id`
(the technique of the 2026-11-09 prompts column grants). Writes go through
service-role functions only: no INSERT, UPDATE or DELETE policy for users.

One active property per client in release one (decision D4).

### 4.2 `public.gsc_property_daily` (property totals, the KPI source)

```sql
create table public.gsc_property_daily (
  connection_id       bigint not null references public.gsc_connections(id) on delete cascade,
  client_id           integer not null references public.clients(id) on delete cascade,
  date                date not null,
  search_type         text not null check (search_type in ('web','webMultimodal','discover')),
  overall_clicks      integer not null default 0,
  overall_impressions bigint  not null default 0,
  overall_position    real,                   -- overall only; null for discover
  gen_clicks          integer not null default 0,
  gen_impressions     bigint  not null default 0,
  fetched_at          timestamptz not null default now(),
  primary key (connection_id, date, search_type),
  check (date >= date '2026-05-18')
);
create index gsc_property_daily_client_date on public.gsc_property_daily (client_id, date);
```

### 4.3 `public.gsc_page_daily` (page rows, the quadrant source)

```sql
create table public.gsc_page_daily (
  connection_id       bigint not null references public.gsc_connections(id) on delete cascade,
  client_id           integer not null references public.clients(id) on delete cascade,
  date                date not null,
  search_type         text not null check (search_type in ('web','webMultimodal','discover')),
  page_raw            text not null,          -- exactly as GSC returned it
  page_norm           text not null,          -- _gsc_url.normalize(page_raw)
  overall_clicks      integer not null default 0,
  overall_impressions bigint  not null default 0,
  overall_position    real,
  gen_clicks          integer not null default 0,
  gen_impressions     bigint  not null default 0,
  primary key (connection_id, date, search_type, page_raw),
  check (date >= date '2026-05-18')
);
create index gsc_page_daily_client_norm_date on public.gsc_page_daily (client_id, page_norm, date);
create index gsc_page_daily_client_date on public.gsc_page_daily (client_id, date);
```

Both scopes live in ONE row on purpose: no query can add `generativeAi` numbers
to `overall` numbers by forgetting a `where scope =` filter, because there is no
scope column to forget. CTR is never stored; it is recomputed from clicks and
impressions (section 8).

### 4.4 `public.gsc_page_country_daily` (optional, per location)

Same shape as 4.3 plus `country text not null` (GSC's ISO 3166-1 alpha-3, lower
case) in the primary key. Filled only for the countries of the client's
non-archived, non-`WW` locations. A separate table so no query can add a
per-country row to an all-countries row. Can ship after release one (D5).

### 4.5 `public.prompt_pages` (the link between a prompt and a page)

```sql
create table public.prompt_pages (
  prompt_id   integer not null references public.prompts(id) on delete cascade,
  client_id   integer not null references public.clients(id) on delete cascade,
  page_norm   text not null,
  source      text not null check (source in ('citation','manual','suggested')),
  created_at  timestamptz not null default now(),
  primary key (prompt_id, page_norm)
);
create index prompt_pages_client_norm on public.prompt_pages (client_id, page_norm);
```

A trigger refuses a row whose `prompt_id` belongs to another client (the same
rule as the composite FK on `prompts.location_id`).

### 4.6 `public.gsc_page_quadrants` (nightly snapshot the UI reads)

```sql
create table public.gsc_page_quadrants (
  client_id         integer not null references public.clients(id) on delete cascade,
  as_of             date not null,             -- last final date in the window
  window_days       smallint not null default 28,
  page_norm         text not null,
  quadrant          text check (quadrant in ('validated_winner','zero_click_trap','hidden_ai_demand','ai_visibility_gap')),
  metrics           jsonb not null,            -- every number in section 8 for this page
  suggested_prompts jsonb,                     -- hidden_ai_demand only, array of strings
  primary key (client_id, as_of, page_norm)
);
```

`quadrant` is null for pages that meet no rule; they are stored so the table can
say "no signal" honestly.

### 4.7 RLS for every table above

```sql
alter table public.<t> enable row level security;
create policy <t>_select on public.<t> for select to authenticated
  using (public.is_admin() or public.has_client_access(client_id));
```

`prompt_pages` also gets INSERT and DELETE policies with the same predicate, so a
viewer can map a page to a prompt ("manual"). No other write policy exists;
ingestion and the quadrant job use the service key. `anon` gets nothing. The
migration's readback proves a viewer of client A reads 0 rows of client B in
every table, inside a block that always rolls back (the agency R3 pattern).

### 4.8 Backfill and daily sync

- Backfill: on activation, `backfill_from` is 2026-05-18 (never earlier, enforced
  by CHECK). The worker walks forward one date at a time from
  `coalesce(synced_through + 1, backfill_from)`.
- Daily: each run re-fetches the last 4 final dates (newest final data can still
  settle) and every date after `synced_through`, up to today minus 3 days in
  America/Los_Angeles. Upserts are idempotent on the primary keys.
- `synced_through` moves forward only after every type and both scopes for that
  date were written. A partial date is retried next run.
- No purge: snapshots outlive Google's retention. A site with 2,000 pages that
  get impressions every day writes at most 6,000 page rows a day (three types),
  about 2.2 million a year; small clients a few hundred a day. Revisit a weekly
  roll-up after 24 months (D7).

## 5. Worker and cron

### 5.1 Functions (plain JS, CommonJS, like their neighbours)

| File | Gate | Role |
|---|---|---|
| `_gsc_url.js` | helper | URL normalization (7.1), also applied to `ai_results.citations[].link`. |
| `_gsc_math.js` | helper | Every formula in section 8 and the quadrant rules, pure, tested. |
| `_gsc_client.js` | helper | Token acquisition (route A or B), `searchanalytics.query` with paging and backoff, the type, scope and dimension allow-lists, date clamping. Plain `fetch` against the REST endpoint, not the `googleapis` SDK, so the request body is fully ours and testable with a fake fetch. |
| `gsc-connect.js` | `requireAuth` + `assertClientAccess` | Actions `start_oauth`, `list_properties`, `connect`, `disconnect`, `status`. |
| `gsc-oauth-callback.js` | signed `state` | Route B code exchange, Vault write, redirect to the app. |
| `gsc-schedule.js` | `requireCronAuth` | Picks active connections due a sync, starts the worker, writes `job_runs`. |
| `gsc-sync-background.js` | `X-Internal-Key`, fail closed | Ingestion for a bounded list of connections, then the quadrant job for each client touched. 15 minute budget. |
| `gsc-report.js` | `requireAuth` + `assertClientAccess` | Reads only: KPIs, trend series, latest quadrant snapshot. |

`netlify.toml`: `timeout = 26` for `gsc-connect`, `gsc-report`,
`gsc-oauth-callback`, `gsc-schedule`.

### 5.2 Cron

```sql
select cron.schedule('gsc-sync', '55 6 * * *', $job$
  select net.http_post(
    url     := 'https://app.getbrandgeo.com/.netlify/functions/gsc-schedule',
    body    := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type','application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
  ); $job$);
```

Daily is enough: GSC lags 2 to 3 days. 06:55 UTC is clear of the existing jobs.
A `ops.watch_expectations` row for `gsc-sync` (max age 26 h) ships in the same
migration, disabled until the first connection exists. The `cron.schedule` line
is commented out in the file and run only after the push.

### 5.3 Request plan per connection, per date

For each type in (`web`, `webMultimodal`, `discover`):
1. Property totals: `scope: overall` and `scope: generativeAi`, no dimensions,
   `aggregationType: auto`, `dataState: final`. Six requests a date.
2. Pages: the same two scopes with `dimensions: ['page']`, `rowLimit: 25000`,
   paged with `startRow` until a response has fewer than 25,000 rows.
3. Merge 1 and 2 by key in memory. A page or total present in one scope and
   absent in the other gets 0 on the missing side (absence is 0, never null).

Backfill for one property, 2026-05-18 to 2026-12-12: about 209 dates times 12
requests, roughly 2,500, plus paging on large sites. At a self-imposed 2 requests
a second that is about 21 minutes, so a backfill spans two or three background
invocations resumed from `synced_through`. Daily: under 60 requests.

### 5.4 Errors

- 429 or load quota: stop this connection for this run, keep `synced_through`,
  `last_error = 'rate_limited'`. Next run resumes. No tight retry loop.
- 401 or 403: `status = 'error'`, `last_error = 'access_lost'`, shown in the UI
  with the reconnect action. The watchdog does not alert on it (the client's
  action, not ours).
- 5xx: up to 2 retries with backoff, then as 429.
- Only codes are stored; Google response bodies are never stored or logged whole.

## 6. Ingestion rules the tests pin

### 6.1 Date clamping

`clampRange(start, end, today)`: `start = max(start, 2026-05-18)`,
`end = min(end, today_LA - 3)`; null when `start > end`, and then no request is
made. A date before the floor is never sent.

### 6.2 Allow-lists

- `scope` is exactly `overall` or `generativeAi`.
- `type` is exactly `web`, `webMultimodal` or `discover` for both scopes (they
  are paired, so overall is fetched for the same three types only).
- Dimensions are exactly `[]`, `['page']`, or `['page','country']` (4.4).
  `query`, `searchAppearance` and `hour` are never sent. A test asserts that no
  `generativeAi` request contains `query` and that nothing reads `position` from
  a `generativeAi` response.
- `dataState` is `final` for anything written to the snapshot tables.

### 6.3 Paging

Continue with `startRow += rowLimit` while the last response returned exactly
`rowLimit` rows. Hard stop at 50,000 rows per date and type; reaching it records
`truncated: true` in `job_runs.detail`.

### 6.4 Empty responses

`rows` missing, `rows: []` and an empty 200 body all mean zero rows. For property
totals that writes an explicit zero row, so the UI can tell "no AI traffic" from
"not synced yet". For pages it writes nothing.

## 7. Joining GSC pages to prompt visibility

### 7.1 URL normalization (`_gsc_url.js`, one implementation)

In order:
1. Parse with `new URL()`; on failure keep the trimmed string flagged
   `unparsed` (never dropped silently).
2. Lower case scheme and host; drop a default port; drop a leading `www.`.
3. Drop the fragment (this removes the `#:~:text=` highlights that AI Overview
   links carry).
4. Drop tracking parameters `utm_*`, `gclid`, `fbclid`, `msclkid`, `srsltid`,
   `_ga`. Keep every other parameter, sorted by key.
5. Remove a trailing `/` except on the root; collapse duplicate slashes.
6. Decode percent-encoded unreserved characters only.
7. Output `host + path + ('?' + query when present)`, no scheme, so `http` and
   `https` collapse into one page.

Clicks on two raw URLs that normalize to one page are disjoint and may be added.
Impressions may not be strictly disjoint (two variants in one result count twice
by page), so a collapsed page's impressions are labelled an upper bound
(`metrics.collapsed_variants > 1`).

### 7.2 Which prompts belong to a page

The union of:
1. `citation`: prompts whose deduped answers in the window cite a URL that
   normalizes to the page. Today only Google AI Mode stores citations (2.3), so
   coverage is thin. Decision D3: start storing the citations Perplexity, ChatGPT
   (web search) and Gemini (grounding) already return; that edit is in
   `_collect.js`, not on the do-not-touch list.
2. `manual`: mappings users save in the quadrant table or on the Prompts page.
3. `suggested`: prompts created by "Add Suggested Prompts", mapped at creation.

The quadrant job writes `citation` rows into `prompt_pages`, so a mapping
survives after its answer leaves the window.

### 7.3 Prompt visibility per page

Over the window, from `ai_results` deduped by the `dailyDedupe.ts` rule (newest
answer per prompt, engine, UTC day), excluding `status = 'error'` and retired
engines:
- `prompt_mention_rate` = answers with `brand_mentioned` / answers, over the
  page's prompt set and all active engines.
- `prompt_citation_rate` = answers citing the page / answers from engines that
  store citations. Null, never 0, when no engine in the set stores citations.
- `prompt_visibility` = `prompt_citation_rate` when not null, else
  `prompt_mention_rate`. The UI says which one it shows.

The dedupe must be the same code. `dailyDedupe.ts` is pure and already
esbuild-bundled for `mcp-server.js`; the background function requires it the same
way and is added to the bundler test, or a JS mirror is pinned to it by a test.

### 7.4 Locations

`prompts.location_id` gives `client_locations.market_id` (alpha-2). GSC countries
are alpha-3 lower case. A new `_iso3.js` mirror maps every market in
`_market_regions.js`; a test fails when a market lacks one. The default view is
all countries (4.3). With one location chosen in the sidebar, the module reads
4.4 for that country and that location's prompts only. `WW` uses 4.3.

## 8. The math, and how it avoids double counting

### 8.1 Per page or property, over a window, after summing each column over days

```
overall_ctr         = overall_impressions > 0 ? overall_clicks / overall_impressions : 0
gen_ctr             = gen_impressions > 0 ? gen_clicks / gen_impressions : 0
ai_click_share      = overall_clicks > 0 ? gen_clicks / overall_clicks : 0
ai_impression_share = overall_impressions > 0 ? gen_impressions / overall_impressions : 0
non_ai_clicks       = max(0, overall_clicks - gen_clicks)
ai_ctr_delta        = gen_ctr - overall_ctr
```

Ratios are ratios of sums, never averages of daily ratios. GSC's own `ctr` field
is not stored or used.

`gen_*` is a subset of `overall_*` by Google's definition. If a row ever shows
`gen > overall`, shares clamp to 1, `non_ai_clicks` to 0, and the row is counted
in `job_runs.detail.subset_violations`, so we learn if the assumption breaks.

### 8.2 What may be added

| Sum across | Allowed | Why |
|---|---|---|
| days | yes | disjoint |
| search types (`web`, `webMultimodal`, `discover`) | yes | disjoint surfaces |
| scopes (`overall` plus `generativeAi`) | NEVER | AI is inside overall; the schema has no scope column, so it cannot happen by accident |
| page rows into a property total | NEVER for impressions; KPIs read `gsc_property_daily` | by-page counting counts one result twice when it shows two pages |
| raw URLs into one normalized page | clicks yes, impressions as an upper bound | 7.1 |
| per-country rows into all countries | NEVER | separate table (4.4) |

### 8.3 KPI strip (from `gsc_property_daily`, selected window)

- First-party AI clicks = sum of `gen_clicks` over the three types.
- AI share of organic = sum `gen_clicks` / sum `overall_clicks`, three types.
- AI CTR delta = `gen_ctr - overall_ctr`, after summing the three types.
- Multimodal plus Discover share = (`gen_clicks` webMultimodal + `gen_clicks`
  discover) / sum `gen_clicks`.

Each shows the change against the previous window of equal length, and "Not
enough history yet" when either window has fewer than 7 synced dates (the
Overview rule from `deed5f6`).

## 9. Quadrants

Window: the last 28 synced final dates, compared with the 28 before. Thresholds
are relative to the client's own pages, since an absolute click count means
nothing across a 20 page site and a 20,000 page site. Constants live in
`_gsc_math.js` and are Founder-tunable (D6). Only pages with
`gen_impressions + overall_impressions >= 50` in the window are classified.

| Quadrant | Rule (all must hold) |
|---|---|
| Validated AI Winner | page has prompts; `prompt_visibility >= 0.4`; `gen_clicks >= 5` and `gen_clicks >= gen_clicks_prev`; `ai_ctr_delta >= 0` |
| Zero-Click Citation Trap | page has prompts; `prompt_visibility >= 0.4`; `ai_impression_share >= the client's median`; `gen_impressions >= 100`; `gen_ctr <= 0.5 * overall_ctr` |
| Hidden AI Demand | page has NO row in `prompt_pages`; `gen_impressions >= 20` or `gen_clicks >= 1` |
| AI Visibility Gap | `non_ai_clicks >= the client's 75th percentile`; `ai_impression_share < 0.02` |

Precedence when two hold: Hidden AI Demand (depends only on the mapping), then
Trap, then Winner, then Gap. Trap and Winner exclude each other through the CTR
rule; Gap and Trap through the impression share.

Suggested prompts for Hidden AI Demand: up to 3 per page, generated server side
by the existing `suggest-prompts.js` logic from the page's `seo_pages.title` and
the start of `content_md` (or the URL path when never crawled). Generated once per
page per week, cached in `suggested_prompts`. "Add Suggested Prompts" creates them
through the same path as the Prompts page, so the plan prompt cap and location
rules apply unchanged, and writes `prompt_pages` rows with `source = 'suggested'`.
This is the module's only LLM spend; it is bounded by the weekly cache and counts
against the client's existing budget checks.

## 10. Dashboard module

Route `/google-ai`, lazy chunk, sidebar group Insights, label "Google AI Reality"
(copy pending bg-copy). Files in `brandgeo-dashboard/src/`:

- `pages/GoogleAiReality.tsx`: shell; one `gsc-report` read per client and
  window; follows the global time filter (All time starts 2026-05-18).
- `components/googleAi/GscConnectCard.tsx`: not connected, pending and error
  states; Route A copy-the-email steps; Route B Connect button when enabled.
- `components/googleAi/AiRealityKpiStrip.tsx`: four tiles, reuses
  `components/overview/KpiCard.tsx`.
- `components/googleAi/AiTrendChart.tsx`: AI clicks and overall clicks per day,
  segmented toggle All, Web, Multimodal, Discover; colours from `chartTheme.ts`.
- `components/googleAi/QuadrantTable.tsx`: filter by quadrant, URL search, sort by
  any metric, a row drawer with the numbers and the mapped prompts, "Add
  Suggested Prompts" on Hidden AI Demand rows, "Map to prompt" on every row.
- `components/googleAi/AiShareInfo.tsx`: the tooltip. Draft for bg-copy: "AI
  clicks are part of your Google organic clicks, not extra. We show them as a
  share of the total, so nothing is counted twice."
- `lib/googleAiTypes.ts`: the `gsc-report` response types. No math on the
  client; every number arrives computed by `_gsc_math.js`.
- `lib/googleAiFixture.ts`: demo-mode data, so the page can be measured headless.

Only the sidebar link touches `Layout.tsx`. Plan gating is D1; until ruled, one
constant `GSC_MIN_PLAN` in a new file, read on client and server, with no edit to
the plan ladder files.

## 11. Phase 4 tests

`tests/gsc_math.test.js`, `tests/gsc_url.test.js`, `tests/gsc_client.test.js`
(fake fetch), `tests/gsc_quadrants.test.js`, `tests/iso3_mirror.test.js`:
- date clamping: before the floor, after today minus 3, inverted range, the LA
  day boundary;
- empty rows: missing `rows`, `rows: []`, empty body all give zero; the property
  zero row is written;
- request bodies: no `query` dimension and no `position` read on any
  `generativeAi` call; only the three types; `dataState: final`;
- paging stops below `rowLimit` and at 50,000;
- no double counting: a fixture where adding scopes, or adding pages into a
  property, gives a different answer than the KPI function, which must match the
  property table;
- subset violation is clamped and counted;
- the normalization table (fragments, `#:~:text=`, `www`, trailing slash,
  tracking parameters, `http` versus `https`, unparsable input);
- quadrant precedence and the 50 impression floor;
- the RLS probe in the migration readback (viewer of A reads 0 rows of B in all
  six tables and cannot read `oauth_secret_id`).

Live check: getbrandgeo.com (client 2) connected through Route A; backfill to
2026-05-18; one week of KPIs compared by hand with the Search Console generative
AI report; one scratch call sending `query` with `generativeAi`, so row 4b of
section 1 becomes a recorded fact.

## 12. Decisions owed by the Founder

- D1: which plans get the module (suggestion: Growth and up, a read-only teaser
  below).
- D2: Route A first and Route B later (recommended), or Route B only.
- D3: store citations for Perplexity, ChatGPT and Gemini so the join covers more
  than Google AI Mode. Without it most pages land in Hidden AI Demand until mapped
  by hand.
- D4: one Search Console property per client in release one (recommended), or
  several.
- D5: per-country data (4.4) in release one or after.
- D6: quadrant thresholds as in section 9, or other values.
- D7: keep snapshots forever (recommended), or roll up after 24 months.

## 13. Credentials and setup Constantin does (agents never create them)

1. Google Cloud: one project (or reuse an existing BrandGEO one); enable "Google
   Search Console API".
2. Route A: create a service account (no project roles), create one JSON key,
   store it in Supabase Vault as `gsc_service_account` from the SQL Editor, delete
   the downloaded file. Add the service-account email as a Restricted user on the
   getbrandgeo.com property in Search Console.
3. Route B (can start now, used later): consent screen (External, scope
   `webmasters.readonly`), a Web OAuth client with the callback URL in 3.2, then
   submit for verification. Set `GSC_OAUTH_CLIENT_ID` and
   `GSC_OAUTH_CLIENT_SECRET` in Netlify only after checking the env budget.
4. Approve and apply the migration, then the push with `BATCH_PUSH=1`.

## 14. Build order

Phase 2, ingestion: bg-backend on Opus (auth, RLS, secrets), then bg-verify.
1. Prove Route A by hand: a scratch script lists sites and runs one
   `generativeAi` query for getbrandgeo.com. Nothing merges until this works.
2. Migration (4.1 to 4.7, the Vault reader, cron commented out), applied and read
   back.
3. `_gsc_url.js`, `_gsc_math.js`, `_gsc_client.js` with their tests.
4. `gsc-schedule.js`, `gsc-sync-background.js`, `gsc-connect.js` (Route A
   actions), the quadrant job.
5. bg-verify review, then the push, then the cron, then the backfill for client 2.

Phase 3, the module: bg-design spec, bg-copy strings, bg-app on Sonnet,
bg-verify. One Netlify build.

Phase 4: the section 11 tests run from Phase 2 on; the live check on client 2; a
CLAUDE.md CURRENT STATE entry and a handoff note. Route B (`gsc-oauth-callback`
and the Connect button) lands when Google grants verification.
