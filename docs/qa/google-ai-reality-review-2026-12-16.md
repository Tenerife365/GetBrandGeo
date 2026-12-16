FAIL

# Google AI Reality, stage 9e review (bg-verify, read-only)

Date: 2026-12-16. Reviewer seat: bg-verify (Opus). Worktree `.claude/worktrees/hybrid-truth`, branch `worktree-hybrid-truth`.
Scope: `git diff 2ca0182..c53cfa2` minus docs (stage 9c server, stage 9d page). Specs read: `docs/design/google-ai-reality-2026-12-16.md` (with the section 14 rulings), `docs/copy/google-ai-reality-2026-12-16.md`, `docs/arch/hybrid-truth-build-plan.md` stage 9, `docs/arch/hybrid-truth-engine.md` sections 9 and 10.
Nothing was edited except this file. No git writes, no database writes, no call to Google or OpenAI. The two builds wrote to the scratchpad only (`--outDir`), never to `brandgeo-dashboard/dist`.

Counts: BLOCKER 0, MAJOR 1, MEDIUM 2, LOW 9, INFO 6.

Why FAIL and not PASS WITH FINDINGS: one MAJOR makes the drawer tell the viewer "Added 3 prompts" when nothing was added (a false user-facing number, section 6), and the design's "added" and "mapped" states cannot be seen for more than the length of a refetch. The fix is small and local to two files. Everything else (auth, plan gate, cap, cross-client isolation, build, entry chunk, dashes, demo mode) passed.

## 1. Acceptance criteria

| # | Criterion (build plan 9c, 9d; brief items 1 to 5) | Result | Evidence |
|---|---|---|---|
| 1 | 9c: cap and budget checks refuse over-limit adds | PASS (cap), FAIL (budget, spec deviation, see D3) | `gsc-report.js:189-198` computes room from `plan_prompt_caps` (plan, then free, then 5, `promptCapFor` 159-167), `tests/gsc_endpoints.test.js` "9c add_suggested: the plan prompt cap refuses, in full or in part" passes. No budget check exists on `suggest` (only the shared 40 per day ceiling, 93-104). |
| 2 | 9c: cached suggestions reused within the week | FAIL in production shape | Cache lives on the dated snapshot row (`gsc-report.js:140-144`); the sync writes a new `as_of` every day a date lands (`gsc-sync-background.js:102-104`, `_gsc_quadrants.js:224-235`), so the cache survives at most until the next sync. Test passes only because the fake never advances `as_of`. See D1. |
| 3 | 9c: viewer cannot add for another client | PASS | `requireAuth(event, { clientId })` at `gsc-report.js:247` runs `assertClientAccess` (`_auth.js:176-206`); every read and write filters `client.id` (`liveSnapshotRow` 54-69, insert rows 211). Test "401 and cross-client 403" passes. |
| 4 | 9c: viewer cannot add text that was never suggested | PASS | `gsc-report.js:178-185`: each text must match a fresh cached suggestion of that page by normalised key; the stored text (not the caller's) is inserted. |
| 5 | 9c: two racing adds cannot leave the plan over cap | PASS (fail-safe) | Recount and rollback at `gsc-report.js:219-227`; test "a racing add that lands over the cap is rolled back" passes. Both racers roll back (I3). Fail-open on a recount read error (L1). |
| 6 | 9c: location rules respected | PASS | No `location_id` sent (`gsc-report.js:209-211`); `trg_prompt_location` fills the primary (`db/supabase-client-locations-2026-11-13.sql:175-199`); a primary can never be archived (check `client_locations_primary_live`, line 104); `location_archived` and `location_invalid` map to 409 (204). |
| 7 | Plan gate before every action | PASS | `gsc-report.js:263`, before the `suggest` and `add_suggested` branches (265-266). |
| 8 | Client mirror matches server | PASS | `gscPlan.ts` and `_gsc_plan.js` both `planRank(plan) >= planRank('growth')` with a valid-plan check. Ran `gscAllowedFor` server side for free, radar, essentials (false), growth, growth_pro, managed, pro, enterprise (true), `toString`, empty, null, `GROWTH` (false); `PLAN_ORDER` in `planConfig.ts:399` has the same eight in the same order. `tests/gsc_plan_mirror.test.js` 4 checks pass. |
| 9 | No math on the client beyond formatting; deltas from the server | PASS | Deltas from `_gsc_math.js` `kpiDeltas` (183-197), `enough_history` gated; client only formats (`googleAiTypes.ts:207-219`). The split bar width is the server's `ai_share_of_organic` times 100, clamped (`AiRealityKpiStrip.tsx:66`); sort and filter reorder given rows (design 3.5 allows). |
| 10 | Every design state renders | FAIL | Not connected, pending, active, delayed, access lost, revoked, teaser, empty snapshot, thin history and load error are all present (page 137-243, card 121-198, fixture states). The drawer's "added" and "mapped" states are destroyed by the refetch they trigger (M1). |
| 11 | Admin-only controls hidden from viewers and refused by the server | PASS | UI: Disconnect only when `isAdmin` (page 165), property picker and Connect only for admin (card 137-158), Retry only for admin (186). Server: `gsc-connect.js:87-95` sets `adminOnly` for `list_properties`, `connect`, `disconnect`, `retry`. The drawer has no admin-only controls; map and add are member actions under the same `has_client_access` rule as `prompts_insert`. |
| 12 | Strings match the copy deck | PASS WITH FINDINGS | Every slot checked by hand against deck 2.1 to 2.11; deviations L3, L4, I5. |
| 13 | No viewer copy names euros, credits, budget, quota, billing or errors | PASS | `rg -n -i "euro\|€\|credit\|budget\|quota\|billing\|\berror\b"` over the page and `components/googleAi`: hits are identifiers only (`status === 'error'`, `kind: 'budget'`), no rendered string. Server error codes are never rendered. |
| 14 | No em or en dashes | PASS | `rg -n` with a class of U+2014 and U+2013 over the page, components, three lib files, `gsc-report.js`, `_gsc_math.js`: 0 lines. Positive control (`printf 'a\xe2\x80\x94b'`) returned 1. |
| 15 | No motion import reachable from Layout | PASS | No `motion` or `framer` import in any new file; `Layout.tsx` adds one nav line, `Eye` was already imported (line 7); the page is `lazy()` (`App.tsx:28`). |
| 16 | Demo mode makes no network call | PASS by source | Every `gscPost`, `mapPromptToPage`, `unmapPromptFromPage` call is guarded by `isDemoMode` (page 77-83, drawer 63, 125, `googleAiTypes.ts:141,147`, card 96, 107, 115, 52). Not observed in a browser (section 7). |
| 17 | Node tests | PASS | 86 of 89 pass. The three failures are the known worktree ones (`explee_import`, `mcp_admin`, `phase2_collector_gate`). `gsc_endpoints` 26, `gsc_math` 17, `gsc_plan_mirror` 4, all pass. |
| 18 | `npx tsc --noEmit` | PASS | exit 0. |
| 19 | `npx vite build` | PASS | exit 0, built in 12.33 s. |
| 20 | Entry chunk grows under 1 kB | PASS | Base `2ca0182` (exported with `git archive` to the scratchpad, same `node_modules`): `index-DIcQyequ.js` 583,572 bytes. Head `c53cfa2`: `index-DMoUhenq.js` 584,247 bytes. Growth +675 bytes. Page chunk `GoogleAiReality-tULP0KZp.js` 60.39 kB (19.34 kB gzip). |

## 2. Security findings

No BLOCKER, no live exposure. Traced for `add_suggested`, client call to database write:
`QuadrantDrawer.tsx:126` POST `{ action: 'add_suggested', client_id, page_norm, prompts }` with the session JWT, then `requireAuth` (origin, JWT, ban, profile, `assertClientAccess`), then `clients` read, plan gate (`gscAllowedFor`), then `liveSnapshotRow` (live connection of that client, newest snapshot, that page), then match against the fresh cache, then cap, then service-key insert into `prompts` (trigger `enforce_prompt_cap` skips `service_role`; `trg_prompt_location` still runs), then recount and rollback, then `prompt_pages` upsert.
- Unauthenticated caller: 401 (`_auth.js` step 3). Test passes.
- Free tier or any plan below Growth: 200 `{ allowed: false, min_plan: 'growth' }`, no read past `clients`, no OpenAI call, no write.
- Member of another client: 403 `Forbidden: client mismatch` before any read.

### MEDIUM

**D2. Suggest spend is not tied to the quadrant, re-fires from the drawer, and failed calls are not counted.**
Where: `gsc-report.js:84-90` (no quadrant check), `140-144` (cache written only when `items` is non-empty), `115-126` versus `128` (the usage row is written only after a successful generation), `QuadrantDrawer.tsx:62-69` (effect keyed on the `page` object).
Failure: (a) a member can POST `suggest` for any page in the snapshot, not only Hidden AI demand pages, and each call draws on the client's 40 per day ceiling that the Prompts page AI Discover shares (`suggest-prompts.js:52`, same `client:<id>` subject), so opening drawers or scripting the action locks the Prompts page suggester out for a day with its 429. (b) When every generated text is already tracked, `items` is empty, nothing is cached, and every drawer open and every refetch (a new `page` object after each `reload`) makes another OpenAI call. (c) A parse failure or a 15 s abort is billed by OpenAI but writes no `assistant_events` row, so those calls never count toward the ceiling.
Fix: refuse `suggest` unless `found.row.quadrant === 'hidden_ai_demand'`; cache `{ generated_at, items: [] }` too; write the usage row before the call (as `suggest-prompts.js` does with `status`); key the drawer effect on `page.page_norm` and `page.quadrant`, not on the object.

### LOW

**L1. The cap is a JavaScript copy of the trigger and fails open in two places.**
Where: `gsc-report.js:188-198`, `219-227`.
Failure: if the post-insert recount read returns an error, the rows stay with no check (`!after.error &&`). The rollback `delete` result is not checked, so a failed delete answers `added: 0, refused: 'prompt_cap'` while the rows remain active. The copy also counts `is_active IS NULL` as active where the trigger counts only `is_active is true` (conservative today, but it is a second definition of the cap that can drift). Neither is attacker-controlled, hence LOW.
Fix: insert through an RPC that takes the per-client advisory lock and reads the cap exactly as `admin_add_prompts` does (`db/supabase-mcp-admin-2026-11-24.sql:262-277`), or insert with a user-scoped client so `enforce_prompt_cap` runs; at minimum treat a recount error or a delete error as a rollback failure (500, log).

## 3. Functional findings (ranked)

### MAJOR

**M1. Every refetch unmounts the drawer, so success states vanish, and a repeat Add reports prompts as added that were not.**
Where: `GoogleAiReality.tsx:76` (`setLoading(true)` on every effect run, including `reload()`), `118-125` (whole page replaced by the skeleton while loading, the drawer is not in that tree), `QuadrantDrawer.tsx:116` and `128` (success sets local state, then calls `onMapped`, which is `reload`), `130` (`added: 0` with `already_tracked` is shown as "Added N prompts"), `gsc-report.js:368` (the report returns the cached suggestions without removing ones now tracked).
Failure, step by step: a viewer opens a Hidden AI demand page, keeps three suggestions checked, presses "Add selected prompts". The server adds 3. The drawer sets "Added 3 prompts" and calls `reload`; the page renders the skeleton, the drawer unmounts, focus jumps to the row, and on load the drawer remounts with fresh state: the same three suggestions, all checked again, no confirmation. Pressing Add again returns `{ added: 0, already_tracked: 3, refused: null }` and the drawer says "Added 3 prompts. See them on the Prompts page." Nothing was added. The "Saved. The page group updates after tonight's run." note after Map prompt is lost the same way. Same mechanism makes the pending poll flash the whole page to a skeleton every 60 s.
Fix: show the skeleton only on first load and on a client or window change; on a refetch keep the current report on screen (a `refreshing` flag). Give `already_tracked` with `added: 0` its own text (bg-copy slot, for example "Already tracked. See them on the Prompts page."). Server side, filter tracked texts out of `suggested_prompts` in the report (the same `normText` set `suggest` uses).

### MEDIUM

**D1. The "weekly" suggestion cache lasts one day, and an add after a sync fails.**
Where: cache written on the `(connection_id, as_of, page_norm)` row (`gsc-report.js:140-144`); `computeClientQuadrants` runs with `asOf: r.synced_through` whenever a date was written (`gsc-sync-background.js:102-104`) and upserts rows without `suggested_prompts` for the new date (`_gsc_quadrants.js:224-232`); `add_suggested` reads only the newest snapshot (`gsc-report.js:54-69`, `178-185`).
Failure: after the next nightly sync the new snapshot has `suggested_prompts` null, so the drawer generates again (spend about seven times the engine spec's "once per page per week", section 9), and the copy "Suggestions for this page are prepared once a week" is untrue. A viewer who fetched suggestions before a sync and presses Add after it gets 400 `not_suggested`, shown as the generic "Could not add the prompts" error.
Fix: key the cache by connection and page, independent of `as_of` (a small table, or carry a fresh `suggested_prompts` forward in `computeClientQuadrants` from the previous snapshot), and let `add_suggested` accept a text offered for that page by any snapshot of the same connection within 7 days.

### LOW

**D3. Suggest input and budget differ from the engine spec.** `gsc-report.js:113` sends only the page URL; engine spec section 9 says the page's `seo_pages.title` and the start of `content_md`, URL only when never crawled. The same section says the spend "counts against the client's existing budget checks"; only the shared daily call ceiling applies. Fix: read `seo_pages` for the page when present; route the call through `checkCollectionLimits` or record its cost, or have the spec owner rule the deviation.

**L2. Partial adds and failed mapping are reported as plain success.** `QuadrantDrawer.tsx:128` shows "Added N" when the server also returned `refused: 'prompt_cap'` for the rest, and ignores `mapped: false` (prompts created but not linked to the page, `gsc-report.js:229-239`). Fix: show the cap line beside the count; show a short note when `mapped` is false.

**L3. Map failure uses the add error text.** `QuadrantDrawer.tsx:212` shows "Could not add the prompts. Your list is unchanged. Press Retry." for a failed map, with no Retry button. The deck has no map error slot. Route to bg-copy for a `map_error` slot.

**L4. Tile A legend deviates from the deck.** Deck `kpi_ai_clicks_legend` is "{ai} from AI, {rest} from the rest of Google"; the code renders "{ai} from AI, out of {total} Google clicks" (`AiRealityKpiStrip.tsx:86`). The builder avoided a client subtraction, which is right, but nothing re-ruled the string. Fix: the server sends `rest` (or `non_ai_clicks`) in the KPI block, or bg-copy re-rules the slot.

**L5. Escape in the prompt picker closes the whole drawer.** `Combobox.tsx:165-170` calls `e.nativeEvent.stopPropagation()`, which does not stop React's synthetic bubbling, and the drawer's `onKeyDown` (`QuadrantDrawer.tsx:94`) closes on any Escape. A keyboard user closing the listbox loses the drawer. Fix: in the drawer handler, return early when `e.defaultPrevented`.

**L6. Disconnect dialog: no focus trap, no focus return, failure ignored.** `GscConnectCard.tsx:50-54` calls `onDone` whatever the server answered; `58-70` has no Tab trap and does not return focus to the Disconnect button. Fix: trap Tab as the drawer does, return focus on close, show the `err_connect_failed` family text on a non-200.

**L7. Sub-threshold deltas read "0.0 pts" in green or red.** `fmtPts` prints "0.0 pts" under 0.05 points (`googleAiTypes.ts:180`) while `formatKpiDelta` styles by the raw sign (`209`, `217`), so a change of 0.0004 shows a coloured "better" arrow next to "0.0 pts". Fix: derive `direction` from the rounded text, or treat under 0.05 pts as flat.

**L8. Sync status has no live region.** Design 10 and deck `live_synced` ("Sync updated: data through {date}.") are not implemented; the pending poll changes state silently. Fix: one `aria-live="polite"` span fed by `synced_through` changes.

**L9. Two controls are 36 px on pointer devices.** "Show 25 more" (`QuadrantTable.tsx:223`) and the dialog Cancel (`GscConnectCard.tsx:64`) are `h-9` above 768 px; design 10 sets a 40 px floor for dense pointer controls (44 px on touch is met). Fix: `h-10`.

### INFO

- I1. Multi-location clients: suggested prompts land in the primary location only (`gsc-report.js:209-211`). Consistent with ruling D5 (all countries together in release one); record it for the D5 follow-up.
- I2. The `budget_blocked` state (`QuadrantDrawer.tsx:131`, `248-250`) is unreachable: `add_suggested` never answers 429. Harmless; either drop it or return 429 from `add_suggested` when a ceiling applies.
- I3. Two concurrent adds that together pass the cap both roll back, so neither lands even if one would fit. Fail-safe; the user retries.
- I4. Entry chunk +675 bytes, page chunk 60.39 kB (section 1 row 20).
- I5. `added_n` singular reads "Added 1 prompt. See it on the Prompts page."; the deck gives "Added 1 prompt." Acceptable variant, flag to bg-copy.
- I6. Active with any non-`access_lost` `last_error` shows "Google is slow to answer" (`GscConnectCard.tsx:195-197`). Only `access_lost` sets status `error` (`_gsc_sync.js:212-213`), so other codes are transient; the wording is the deck's for `rate_limited`.

## 4. Accessibility

Contrast, computed from `src/index.css` token values for every new text-on-surface pair the design table did not already cover (WCAG ratio, dark then light):

| Pair | Where | Dark | Light |
|---|---|---|---|
| neg on surface | connect error text, card | 7.01 | 8.02 |
| neg on surface-2 | map failure text, drawer | 6.64 | 7.23 |
| ink on surface-2 | drawer values, email code | 14.73 | 17.90 |
| ink-2 on surface-2 | drawer notes, popover | 6.88 | 6.65 |
| ink-3 on surface-2 | drawer labels, search placeholder | 5.36 | 5.43 |
| accent-ink on surface-2 | drawer links | 6.56 | 6.40 |
| pos-ink on pos-tint | delta pill better | 7.49 | 6.52 |
| neg on neg-tint | delta pill worse | 5.80 | 6.68 |
| ink-2 on surface-3 | delta pill flat | 6.38 | 6.28 |
| ink-3 on surface | meta lines, captions | 5.66 | 6.03 |

All pass 4.5:1. Not measured in a rendered browser (section 7).

Keyboard reachability by source: table row button (`QuadrantTable.tsx:181-189`), card list buttons (205-217), sort header buttons with `aria-sort` (105-116), chips, search input, Show more, Info `IconButton` with `aria-expanded` and Escape return (`AiShareInfo.tsx`), drawer close, checkboxes, combobox, Map, Add, Retry, Remove, connect card controls, Disconnect. Drawer: `role="dialog"`, `aria-modal`, labelled by its h3, Tab trap, Escape, focus return (`QuadrantDrawer.tsx:76-101`), except L5. Focus visibility: `focus-visible:ring-2 ring-accent-ink` on the new raw buttons; shared components keep the global ring.
Heading order: h1 (PageHeader), h2 sr-only KPI heading, h2 trend, h2 quadrant section; teaser h2 then h3; drawer h3 title with h3 sections (design allows h3 in the drawer). The not connected page shows an h2 "Connect Google Search Console to start" directly above the card's h2 "Connect Google Search Console" (`GoogleAiReality.tsx:184`, `GscConnectCard.tsx:131`): duplicate meaning, not a level skip.
Hit targets: rows 48 px, card items 64 px, drawer close 44 px, checkbox labels 44 px on touch; L9 for two 36 px pointer controls.
Live regions: Copied (card 40), Added (drawer 221, rendered together with its text, so some screen readers will not announce it), Saved (209). Sync status missing (L8).

## 5. Regression surface (found by grep)

- `netlify/functions/suggest-prompts.js`: new exports only; the handler body is unchanged. Callers: `src/pages/Prompts.tsx:130`, `:417`; `tests/agency_access.test.js:310-330` (passes). `gsc-report.js:96` and its default generator require it, so it is now bundled into `gsc-report` by the default bundler (no `.ts` require, rule of `tests/ts_require_bundler.test.js` holds).
- `_gsc_math.js` `kpis()`: adds `delta`; only consumer is `gsc-report.js:17`. `tests/gsc_math.test.js` passes.
- `gsc-report.js`: the no-action path is unchanged except the revoked branch (275-281) and `suggested_prompts` shaping (368). Consumer: the new page only.
- `Layout.tsx:689`: one nav entry, rendered on every route; label is a literal, not `i18nContext` (all other entries use `t.nav_*`), so it stays English in every language. Manual look: sidebar at 1440 and the phone "More" sheet.
- `App.tsx:28`, `:310`: lazy route inside `PrivateRoute` and `OnboardGate`.
- `prompts` writes now have a second service-key path (`add_suggested`) beside the Prompts page, `admin_add_prompts` and `mcp-server`. Any future change to `enforce_prompt_cap` or `plan_prompt_caps` must also change `promptCapFor` (L1).

## 6. Data and claim integrity

- KPI values and deltas: `gsc_property_daily` through `kpis()` and `kpiDeltas()` (`_gsc_math.js:160-197`). Delta only when `enough_history`, which needs 7 synced dates in both windows.
- Trend: `trendSeries` (`_gsc_math.js`), one point per date, rendered without interpolation.
- Table and drawer metrics: `gsc_page_quadrants.metrics` from `_gsc_quadrants.js`; counts are over every stored page (`gsc-report.js:332-333`).
- "Added N prompts": traced to `add_suggested.added`, except the `already_tracked` path, which prints a number that was not added (M1). Untraceable as worded.
- "Suggestions for this page are prepared once a week": contradicted by the snapshot lifecycle (D1).
- "data arrives 2 to 3 days late", "Los Angeles time": design section 9 and `lastFinalDate` in `_gsc_math.js`; consistent.
- "The page group updates after tonight's run": the nightly `gsc-sync` recomputes quadrants; consistent.
- Teaser: no numbers, no sample chart. Fixture uses "Example client" and `example.com`; no real client name in any new file.

## 7. What was not checked

- No browser was run. Layout at 1440, 1024, 768, 390 and 320, sideways scroll, both themes and the demo mode network silence were judged from source only. The build plan's headless Chrome pass for 9d remains owed by the builder seat or a later lens.
- Signed in against production, as an admin, a viewer, an agency member or a free account: not done.
- The live `enforce_prompt_cap`, `trg_prompt_location`, `plan_prompt_caps` and `gsc_page_quadrants` definitions were read from `db/` files, not from the database.
- OpenAI was not called; `generateSuggestions` was read, not run. Its 15 s abort was not timed against a real function cold start.
- Screen reader output, Firefox, a real phone.
- The `useCountUp`, `KpiCard`, `Combobox`, `Chip`, `SegmentedControl` and `IconButton` internals beyond the lines cited.
- The gzip budget and Lighthouse were not measured; only raw entry chunk bytes.

---

## Amendment, 2026-12-16: fix round

Fixed by a bg-backend and a bg-app builder in parallel, re-checked from the
build seat by tests and reading, not by a second review.

| Item | Fix |
|---|---|
| M1 | The page keeps the last report on screen during a refetch, so the drawer and its messages stay; the drawer words added, already tracked, cap refused and map failure from the response and never says added when nothing was; the report and suggest drop texts the client already tracks. |
| D1 | The suggestion cache is read across all snapshots of the connection (as_of within 14 days, generated within 7), so the nightly snapshot no longer resets it; add_suggested after a sync accepts texts offered within the week. |
| D2 | suggest answers 400 not_eligible unless the page is hidden_ai_demand; the usage row is written before the model call so failures count; an empty answer is cached; the page calls suggest once per page. |
| L1 | An unreadable recount rolls the insert back (500 cap_check_failed); a failed rollback returns 500 rollback_failed; both logged. |
| L2, L3, L5, L7, L9 | Fixed on the page. |
| Left | D3, L4, L6, L8, I2 and the INFO items, as recorded above. Three new strings are marked `copy: pending bg-copy`. |

Re-run: all gsc tests pass; 86 of 89 node test files pass, the same 3 fail
only in a worktree; `tsc` exit 0; `vite build` exit 0, entry chunk 584.16 kB.
No browser was run after the fixes.
