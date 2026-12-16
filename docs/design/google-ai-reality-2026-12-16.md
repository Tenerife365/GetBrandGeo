# Google AI Reality: design spec (stage 9a)

Status: SPEC. Owner: bg-design seat. Builders: bg-app (9d), after bg-copy (9b) and bg-backend (9c).
Inputs: `docs/arch/hybrid-truth-engine.md`, `docs/arch/hybrid-truth-build-plan.md` (D1 to D7 ruled),
`netlify/functions/gsc-report.js`, `gsc-connect.js`, `_gsc_math.js`.
Every visible string below is a slot marked `copy: pending bg-copy`. Slot names are in `code`. No final wording here.
Example data uses "Example client" only.

Facts that bind the page (new, 2026-12-16):
- The first connected property is a URL prefix property (`https://getbrandgeo.com/`). Show `connection.property` exactly as stored; never rewrite it, never assume `sc-domain:`.
- Google refuses the `query` dimension for AI data, so the page NEVER shows search queries, keywords or "top queries". Pages and prompts only. Slot `no_queries_note` (one line, in the quadrant section footer): says why there are no queries. Do not add a queries column, tab or placeholder.

## 1. The one thing

The AI slice of your Google clicks, as a share of the total (never an addition to it), and the pages that need action because of it. Everything else yields to the first KPI tile.

## 2. The 10-second test

After 10 seconds a first-time admin on a connected, synced account can say: "N clicks came from Google AI, that is X percent of my Google clicks, and these pages are the ones to act on." Failure modes this layout prevents: reading AI clicks as extra traffic (fixed by the split bar and the always visible sentence in tile A, section 3.3); a flat chart hiding the number (the chart is secondary, the number is first); a wall of table before the KPI (table is last and shows 25 rows).

Element count above the fold (limit nine): header (1), explainer sentence inside tile A (counts with A), four KPI tiles (2 to 5), trend card (6), quadrant filter chips as one group (7), search field (8), table (9). Connection card collapses to one slim row when active and does not count.

## 3. Layout spec

Route `/google-ai`, lazy chunk, sidebar group Insights, label slot `nav_label`. Wrapped in `ui/Page`. Heading order: h1 in `PageHeader`, h2 per section (KPI strip has a visually hidden h2, trend card h2, quadrant section h2), h3 in the drawer only.

### 3.1 Header (`PageHeader`)
- `title` slot `page_title`; `subtitle` slot `page_subtitle` (one sentence, what the page is).
- `badge`: connection `Badge` (section 7). `actions`: admin only, `Button variant="ghost" size="sm"` "Disconnect" slot `btn_disconnect`, shown only when status is active or error.
- Meta line under header (text-meta, ink-3): property string, "Synced through {synced_through}" slot `synced_through`, window dates from `window.from` to `window.to`. Dates formatted `D MMM YYYY`, Los Angeles days noted in the info popover, not here.

### 3.2 Reading order
Header, connection notice (only when not active or when `last_error` set), KPI strip, trend card, quadrant section. DOM order equals reading order at all breakpoints.

### 3.3 KPI strip (bento: importance encodes size)
Grid: `grid grid-cols-2 gap-4 md:grid-cols-4`. Tiles in DOM order A, B, C, D.

| Tile | 375 | 768 and 1280 | Source field |
|---|---|---|---|
| A AI clicks | col-span-2 | `md:col-span-2 md:row-span-2` | `kpis.current.ai_clicks` |
| B AI share of organic | col-span-2 | `md:col-span-2` | `kpis.current.ai_share_of_organic` |
| C AI CTR vs overall | col-span-1 | col-span-1 | `kpis.current.ai_ctr_delta` (sub: `gen_ctr`, `overall_ctr`) |
| D Multimodal plus Discover share | col-span-1 | col-span-1 | `kpis.current.multimodal_discover_share` |

Row heights: B, C, D 120px (Overview tile height); A spans two rows, so 256px (2 x 120 + 16 gap). At 375 every tile is natural height, minimum 120.

Tile A content (top to bottom): label (`label-caps`) slot `kpi_ai_clicks_label`; value in `text-kpi` (32/36) with `tabular-nums`; delta pill; a `SplitBar` (existing `ui/SplitBar`) with two segments: AI clicks (`bg-accent`) and the rest of Google clicks (`bg-surface-3`), values `ai_clicks` and `overall_clicks`, no third segment; legend line with both counts; then the persistent sentence `ai_not_extra` (text-meta, ink-2, always visible, never behind a hover). Sparkline: area from `trend[].all.gen_clicks`, only when 3 or more points, otherwise the existing "Not enough history yet" line is not repeated because the delta pill already says it. If `SplitBar` props do not fit, use `ui/Meter`; do not edit either.

Tiles B, C, D use `components/overview/KpiCard` unchanged (props: `icon`, `label`, `value`, `unit`, `sub`, `delta`, `spark`, `emptyLabel`). If KpiCard cannot express tile A, the builder composes A from `ui/Card` and copies KpiCard's markup classes; KpiCard itself is not edited (shared component, props frozen).

Delta: each tile compares `current` with `previous` from the same `kpis` object. Arithmetic on the client is limited to one pure function `kpiDelta(current, previous)` in `googleAiTypes.ts` (subtraction and formatting only). Open question 1 offers moving it to the server.
Direction: tiles A, B, C: higher is `better`. Tile D: never `better` or `worse`; always `unchanged` styling with the signed text, because a larger multimodal share is neither good nor bad.
`enough_history` false: no delta pill, `sub` reads slot `kpi_not_enough_history` ("Not enough history yet" family), value still shows.

### 3.4 Trend card
`Card` standard pad (20), `h2` slot `trend_title`, `AiShareInfo` button beside it, `SegmentedControl` right aligned at 768 and up, full width on its own row at 375. Options and `ariaLabel` slot `trend_toggle_label`: All (`all`), Web (`web`), Multimodal (`webMultimodal`), Discover (`discover`); labels slots `type_all`, `type_web`, `type_multimodal`, `type_discover`. Default All. Caption under the toggle (text-meta) slot `trend_toggle_scope`: the toggle changes this chart only, KPIs and table do not change.
Chart: Recharts `AreaChart`, one series: `trend[i][type].gen_clicks` by `trend[i].date`. Height 280 at 1024 and up, 220 at 768, 200 at 375. Y axis from 0, integer ticks, no secondary axis. Overall clicks are not plotted (they would flatten the AI line); they appear in the tooltip as "All Google clicks" with `overall_clicks` of the same type. The tooltip shows two given numbers and does no division.
Do not interpolate missing dates; render points only for dates present.
Replace the chart with one sentence (a sentence replaces a chart) when: fewer than 7 points (slot `trend_thin`, with the count of synced days); or every value in the selected type is 0 (slot `trend_zero`, "no AI clicks recorded in this period", distinct from not synced).

### 3.5 Quadrant section
`h2` slot `quadrant_title`, `AiShareInfo` button, caption slot `quadrant_window` stating the table always covers the last 28 synced days ending `quadrants.as_of`, independent of the global time filter (the KPI window follows the filter; the table does not; this is why the caption exists). Truncation: when `quadrants.truncated`, line slot `quadrant_truncated` ("showing the top pages by AI impressions, total_pages in all").
- Filter chips (`ChipGroup`/`Chip`): All pages (`total_pages`), four quadrants with `counts.validated_winner`, `counts.zero_click_trap`, `counts.hidden_ai_demand`, `counts.ai_visibility_gap`, and No signal (`counts.none`). Single select. Chip carries glyph, name and count, so state never relies on colour.
- Search field (`ui/Select`-style input, 40px high) slot `search_pages`, filters `page_norm` by substring on the client (a filter, not a metric).
- Table columns at 1024 and up: Page (`page_norm`, middle truncated, full text in `title` and drawer), Quadrant (`Badge`), AI clicks (`metrics.gen_clicks`), AI impressions (`metrics.gen_impressions`), AI CTR (`metrics.gen_ctr`), AI share of impressions (`metrics.ai_impression_share`), Prompts (`metrics.prompt_count`). At 768 drop AI share of impressions and Prompts. Default order is server order (AI impressions descending). Every numeric header is a `button` inside `th` with `aria-sort`; sort is a client reorder of given numbers.
- Rows: 48px, entire row is a button opening the drawer (`aria-haspopup="dialog"`). 25 rows shown, then "Show 25 more" slot `show_more` (progressive disclosure, no pagination). Use `tableClasses.ts` and `.table-head-sticky`.
- 375: no table. Card list, one `glass-lite`-free plain `Card` row each (min 64px, hit target the full card): line 1 page path (2 lines max), line 2 Badge, line 3 two numbers "AI clicks" and "AI CTR". Same filter, search, show more.
- Footer line (text-meta) slot `no_queries_note`.

### 3.6 Row drawer (`QuadrantDrawer`, new file)
Behaviour copied from `InspectorDrawer` (focus trap, Escape closes, focus returns to the row, `.scrim`), but a new component; InspectorDrawer is not edited. 440px right panel at 768 and up; bottom sheet at 375 (full width, max-height 85vh, content scrolls, grab area not required). Close `IconButton` 44px.
Content order:
1. h3: `page_norm`; below it a `Badge` for the quadrant and one line explaining that quadrant, slot `quadrant_explain_{key}`.
2. Metrics (`ReadoutRow` list): AI clicks with "was `gen_clicks_prev`" slot `was_n`; AI impressions; AI CTR; Overall CTR; AI CTR vs overall (`ai_ctr_delta`, in points); AI share of impressions; Clicks not from AI (`non_ai_clicks`); Prompt visibility (`prompt_visibility`) with a source label from `prompt_visibility_source` (`citation_rate` slot `vis_source_citation`, `mention_rate` slot `vis_source_mention`, null slot `vis_none`, shown as "n/a", never 0).
3. Notes, only when true: `impressions_upper_bound` slot `note_upper_bound` (with `collapsed_variants`); `subset_violation` slot `note_clamped`.
4. Mapped prompts: `prompts[]` rows (`text`, `source`: citation, manual, suggested as neutral `Badge`). Empty: slot `no_mapped_prompts`. Manual rows have a Remove icon button (44px).
5. Map to prompt (every row): `ui/Combobox` of active prompts (from the existing results context `allActivePrompts`) plus `Button variant="secondary" size="sm"` slot `btn_map`. Writes a `prompt_pages` row with `source = manual` through the existing Supabase client under RLS. Afterwards refetch `gsc-report`; the quadrant label does not change until the nightly job, so show slot `quadrant_updates_nightly`.
6. Suggested prompts, only when `quadrant === 'hidden_ai_demand'`: up to 3 lines from `suggested_prompts` with checkboxes (all checked), `Button variant="primary" size="sm"` slot `btn_add_suggested`. `suggested_prompts` null: slot `suggestions_weekly` (prepared weekly; no spinner). The request shape belongs to stage 9c; this spec fixes only the states: adding (button `loading`, layout fixed), added (button replaced by slot `added_n` and a link to `/prompts`), refused by plan prompt cap (locked-by-plan state: slot `cap_reached` with link to `/account`), refused by budget (slot `budget_blocked`, no euro figures, no credits wording), generic error (`Notice tone="neg"` with retry). Never mention API cost to the viewer.

## 4. Connection card (`GscConnectCard`)

Rendered as the full card when not connected, pending, error or the first sync is running; collapses to the header badge plus meta line when active and healthy. Admin acts, viewer reads.

| State | Trigger (field) | Admin sees | Viewer sees |
|---|---|---|---|
| Not connected | `connected: false` | Step 1: the service account email (`service_account_email` from `gsc-connect` action `status`) with a Copy button, instruction to add it in Search Console as a Restricted user, slot `connect_step1`. Step 2: `ui/Combobox` of `list_properties` results, `Button primary` Connect, slot `connect_step2`. Admin only checkbox "connect even if the domain differs" appears only after error `property_domain_mismatch` (sends `override_domain_check`). | Same explanation and the email with Copy (so they can add it), no property picker, no Connect, slot `viewer_ask_admin`. |
| Pending / first sync | `connection.status = 'pending'`, or `synced_through` null (`window`, `kpis` null) | Slim `Notice tone="accent"` with property and slot `first_sync`; page body is the loading skeleton below. Refetch every 60 s while pending, max 30 min, then stop and show slot `first_sync_long`. | Same, no actions. |
| Active | `status = 'active'` | `Badge pos` plus Disconnect (ghost, confirm dialog, slot `confirm_disconnect` says history is kept). | `Badge pos`, no actions. |
| Active with `last_error` | e.g. `rate_limited` | `Notice tone="warn"` slot `sync_delayed` (resumes by itself); data stays at full opacity with its "Synced through" date. | Same. |
| Error, access lost | `status = 'error'`, `last_error = 'access_lost'` | `Notice tone="neg"`, slot `access_lost`, instruction to re-share the property, `Button` Retry (action `retry`; 409 `nothing_to_retry` shows slot `retry_nothing`). Last data stays visible. | `Notice tone="neg"`, slot `access_lost_viewer`, email with Copy, "ask an admin to retry". |
| Revoked | The report returns `connected: false` for a revoked row, so this is not distinguishable by field. Shown only locally after the admin's own Disconnect: slot `disconnected_ok` ("history is kept"), then the Not connected card. | as left | Not connected card. |

Connect error codes to string slots (admin): `invalid_property`, `property_domain_mismatch`, `property_not_shared`, `already_connected`, `plan_required`, `not_configured` (503), any 502 Google code, `connect_failed`. Slot name `err_{code}`. Raw Google bodies are never shown.
Route B (Connect with Google button) is not designed here; reserve nothing visible.

## 5. Plan teaser (below Growth, D1)

Decision: `src/lib/gscPlan.ts` mirrors `GSC_MIN_PLAN` (pinned by `tests/gsc_plan_mirror.test.js`). Below the plan the page renders the teaser immediately and does NOT call `gsc-report`; if the server answers `allowed: false` the same teaser renders (server is the authority). Loading skeleton is chosen from the mirror, so a plan below Growth never flashes the data layout.
Teaser layout: top `Card` (hero): `h2`, one sentence, `Badge accent` with the plan name from `min_plan` (label via `PLAN_TIERS`/`planConfig`), `Button variant="primary"` "Upgrade to {plan}" slot `upgrade_cta` linking to `/account` (same pattern as the locked engine card, not Essentials-specific wording). Below: a 2 by 2 grid (1 column at 375) of the four quadrant definition cards, each a plain `Card` with glyph, name slot `quadrant_name_{key}`, one explanatory line slot `quadrant_explain_{key}`. No numbers, no sample chart, no blurred fake data (no invented numbers).

## 6. States per component

Skeletons match the final layout (no spinners, no reflow): KPI strip uses `SkeletonStat` in the same bento grid (A at 256px at 768 and up); trend uses `SkeletonChart h=280/220/200`; table uses `SkeletonTable rows=6 cols=7` (cards at 375).

| Component | Empty | Loading | Partial | Error | Locked by plan | Success |
|---|---|---|---|---|---|---|
| Page shell | Not connected card | skeleton page | first sync notice, thin data sentences | `Notice neg` plus `LoadErrorCard` with Retry on `gsc-report` failure (the card, not a blank page) | teaser | all sections |
| Connect card | step 1 and 2 | disabled buttons with `loading` on Connect | pending notice | codes in section 4 | not shown (teaser instead) | slim badge |
| KPI strip | not shown until a first date exists | skeleton | `enough_history` false: values without deltas | not shown (page error) | not shown | values, deltas, split bar |
| Trend card | `trend_zero` sentence | skeleton | under 7 days: `trend_thin` sentence | card keeps title and shows `Notice` | not shown | chart |
| Quadrant table | counts all 0, `quadrants` null: slot `no_snapshot_yet` (first snapshot appears after the nightly job); filter with 0 results: slot `no_pages_in_filter` | skeleton | `truncated` line | `Notice neg` | not shown | rows |
| Drawer | no mapped prompts line, no suggestions line | button `loading` only | `suggested_prompts` null | inline `Notice` | cap reached state | mapped or added states |

Thin data rule: never print a trend, share or delta from fewer than the server's 7 synced dates; the server flag `enough_history` decides, the client does not recompute it.

## 7. Token application

Surfaces: page `bg-canvas`; cards `bg-surface` with `border border-line` and `shadow-card`, radius `rounded-card` (12px), padding `p-5` (`--card-pad-standard` 20px), compact tiles 16px. Controls `rounded-control` (8px), badges `rounded-badge` (6px). Drawer panel `bg-surface-2`, `shadow-raised`. Glass classes are not used on this page (restraint; AI Visibility owns that look). Text: `text-ink` values, `text-ink-2` supporting, `text-ink-3` meta, type roles only (`text-kpi`, `text-value`, `text-heading`, `text-body`, `text-meta`, `label-caps`). Raw hex values in this spec: none.
Accent: `bg-accent`, `text-accent-ink`, `bg-accent-tint` for AI series and selection. Charts: `useChartTheme()` (`you` for the AI series, `gridLine`, `axisInk`, tooltip tokens), gradient `rgb(var(--grad-mid) / 0.35)` to 0 as in KpiCard. No engine colours on this page (it is not per engine). No new tokens, no amendment to `DESIGN-SYSTEM.md`.
Connection and quadrant badges (glyph from lucide, never colour only):

| Key | Badge tone | Glyph |
|---|---|---|
| validated_winner | `pos` | CheckCircle2 |
| zero_click_trap | `warn` | AlertTriangle |
| hidden_ai_demand | `accent` | Eye |
| ai_visibility_gap | `neutral` | CircleDashed |
| none (no signal) | `neutral` | Minus |
| connected / pending / error | `pos` / `accent` / `neg` | CheckCircle2 / Clock / AlertTriangle |

Shared visual grammar: same card, badge, ReadoutRow, KPI and drawer vocabulary as the Overview pillars, so the page reads as one product.

## 8. Motion spec

Everything lives in the lazy chunk; nothing here is imported by `Layout.tsx`; no `motion` library import (CSS only), per the entry chunk rule.

| Element | Trigger | Property | Duration and easing | Stagger | Job | Reduced motion |
|---|---|---|---|---|---|---|
| KPI values | first data arrival | count up via existing `useCountUp` | `--motion-slow` 500ms, `--ease-out` | none | show the number was just measured | final value, no count |
| Trend area | chart mount and toggle change | Recharts built in animation of path | 260ms (`--motion-base`) | none | confirm the toggle changed this chart | `isAnimationActive={false}` |
| Quadrant rows | first render and filter change | opacity 0 to 1, `.reveal-row` | `--motion-fast` 180ms | 20ms per row, first 8 rows only | guide the eye to new content | no animation |
| Drawer | open and close | translateX 24px to 0 and opacity (bottom sheet: translateY) | 260ms `--ease-out` | none | show it is attached to the clicked row | opacity only, 0ms |
| Chip selection | click | background colour | `--motion-fast` | none | confirm the filter | instant |
| Copy button | click | label swaps to "Copied" slot `copied` for 1500ms | none | none | confirm the action | same (text change only) |

Decorative motion: none. Skeleton shimmer follows the existing skeleton class and is disabled under reduced motion.

## 9. Data legibility rules

- Clicks and impressions: integers with thousands separators (`Intl.NumberFormat('en')`); impressions of 10,000 or more compact as `12.4k`; of 1,000,000 or more as `1.2M`.
- Shares and CTR: percent, one decimal under 10 percent (`2.4%`), integer at 10 percent or more; a value above 0 and under 0.1 percent shows `<0.1%`; exact 0 shows `0%`, and a share whose denominator is 0 shows `n/a`, never 0.
- CTR delta: percentage points with one decimal and a sign, `+0.4 pts`; zero is `0.0 pts`.
- Previous window: always labelled "vs previous N days" (N from window length), same unit as the value.
- Trend direction: arrow glyph plus signed text plus `sr-only` word (KpiCard already does this).
- Dates: `D MMM YYYY`; the chart axis `D MMM`, at most 6 ticks.
- A chart that a sentence could replace is replaced (section 3.4). A single value never gets a chart.
- Never show a number the server did not send; never show search queries (new fact above); never add AI clicks to overall clicks anywhere.
- Where the explanation sits: tile A carries the sentence `ai_not_extra` always visible; `AiShareInfo` (an `IconButton` with Info glyph, 44px hit target, `aria-expanded`, `aria-controls`) opens a click popover (not hover, so it works on phones) in the trend card header and the quadrant header with the long form, slot `ai_not_extra_long`, which also notes Los Angeles days and the 2 to 3 day data lag.

## 10. Accessibility floor

Contrast measured against `tailwind.config.js` and `src/index.css` token values (WCAG, text 4.5:1, graphics 3:1):

| Pair | Dark | Light |
|---|---|---|
| ink on surface | 15.54 | 19.86 |
| ink-2 on surface | 7.26 | 7.38 |
| ink-3 on surface | 5.66 | 6.03 |
| ink-3 on surface-2 (drawer) | 5.36 | 5.43 |
| ink-2 on surface-3 | 6.38 | 6.28 |
| accent-ink on surface | 6.93 | 7.10 |
| accent-ink on accent-tint | 5.88 | 5.98 |
| pos on pos-tint | 7.49 | 6.52 (pos-ink) |
| neg on neg-tint | 5.80 | 6.68 |
| warn on warn-tint | 9.00 | 7.79 |
| accent line on surface (graphic) | 4.45 | 5.70 |
| neutral edge on surface (graphic) | 3.49 | 5.41 |

All pass; `bg-verify` re-measures in a browser.
- Focus ring: the existing global focus ring (`ring-accent-ink` 2px with 2px offset); every interactive element visible on keyboard focus, including table rows, chips, sort headers, the drawer close.
- Hit targets 44 by 44 on touch (rows, chips, icon buttons, checkboxes); 40px minimum on pointer devices for dense controls.
- Table: real `table` semantics at 768 and up, `aria-sort` on sort headers; card list at 375 uses `ul` with a button per item. Drawer: `role="dialog"`, `aria-modal`, labelled by its h3, focus trap, Escape, focus return.
- Colour never alone: every badge has a glyph and text; chart is not the only carrier of the numbers (tile A and the tooltip text give them); chart has an `aria-label` summary slot `chart_summary` and a visually hidden table of the plotted points.
- Live region (`aria-live="polite"`) for "Copied", "Added N prompts", and sync status changes.
- `prefers-reduced-motion` per section 8.

## 11. Layout at three widths

- 375: one column; header actions below the title; KPI 2 columns (A and B full width, C and D half); toggle full width above the chart; chips scroll horizontally inside their row (page never scrolls sideways); card list; drawer is a bottom sheet.
- 768: KPI 4 columns bento as in 3.3; chart 220px; table with 5 columns; drawer 440px right panel.
- 1280: same bento, chart 280px, table with 7 columns; content width follows `Page`.
Light and dark both use only semantic tokens, so no per-theme branches exist in the components.

## 12. Reference frames

- KPI strip and bento: Stripe Dashboard overview, borrowing one dominant number with a split bar beside smaller supporting tiles.
- Trend card: Vercel Analytics, borrowing a single series with a plain segmented filter and no legend clutter.
- Quadrant table and drawer: Linear issue list with its side panel, borrowing full row click, dense 48px rows and the detail panel that keeps the list in place.
- Connect card: Raycast onboarding steps, borrowing two numbered steps with one copy action each.
- Teaser: Mercury locked features, borrowing a calm explanation with one upgrade action and no fake data.

## 13. Handoff packets

To bg-copy (9b): the slot names above, each with its state and a length cap: tile labels 24 characters, badge names 20, notices 140, `ai_not_extra` under 90, `ai_not_extra_long` under 280, `no_queries_note` under 110. No dashes, no invented claims.

To bg-backend (9c): the `suggest` and add-suggested contract must return the states in 3.6 item 6 (added count, cap refused, budget refused); no euro or credit wording in any user message; no new fields needed in `gsc-report` except optionally the precomputed deltas in open question 1.

To bg-app (9d), files:
- New: `src/pages/GoogleAiReality.tsx`; `src/components/googleAi/GscConnectCard.tsx`, `AiRealityKpiStrip.tsx`, `AiTrendChart.tsx`, `QuadrantTable.tsx`, `AiShareInfo.tsx`; allowed additions in the same folder: `QuadrantDrawer.tsx`, `GoogleAiTeaser.tsx`; `src/lib/googleAiTypes.ts`, `src/lib/googleAiFixture.ts`, `src/lib/gscPlan.ts`.
- Edit: `App.tsx` (lazy route), `Layout.tsx` (sidebar link only).
- Props (all fields from the responses, no client math):
  - `GoogleAiReality`: reads `gsc-report` with `{ client_id, window_days }`, `window_days` 7, 30, 90 from the global time filter, All time as days since 2026-05-18 capped at 365.
  - `GscConnectCard { clientId, isAdmin, connection, serviceAccountEmail, onChanged }`; `connection` is `{ id, property, status, last_error, synced_through, last_sync_at } | null`.
  - `AiRealityKpiStrip { current, previous, enoughHistory, window, trend }` from `kpis` and `trend`.
  - `AiTrendChart { trend, defaultType }` where `trend` is `{ date, all, web, webMultimodal, discover: { gen_clicks, overall_clicks } }[]`.
  - `QuadrantTable { quadrants, onOpen }` with `quadrants = { as_of, counts, total_pages, pages: { page_norm, quadrant, metrics, suggested_prompts, prompts[] }[], truncated }`.
  - `QuadrantDrawer { page, activePrompts, isAdmin, onClose, onMapped, triggerRef }`.
  - `GoogleAiTeaser { minPlan }` from `{ allowed: false, min_plan }`.
  - `AiShareInfo { id }`.
- Fixture covers every state in section 6 and 4 (demo mode), including `property: 'https://getbrandgeo.com/'` style prefix property and a client named "Example client".
- Acceptance extras for `bg-verify`: headless Chrome in demo mode at 1440, 1024, 768, 390, 320, both themes; no sideways scroll; no text under AA; entry chunk growth under 1 kB; the string `query` appears in no label.

## 14. Open questions for Constantin

1. Deltas: the client needs `current` minus `previous` for each tile. Accept one tiny display only function on the client (default), or have bg-backend add precomputed `delta` fields to `kpis` (cleaner against "no math on the client", costs one small edit to `_gsc_math.js` and its test).
2. The table always shows the last 28 synced days while the KPIs follow the global time filter. Accept the labelled difference (default), or lock the KPIs to 28 days too.
3. "Revoked" cannot be detected from `gsc-report` (it returns not connected). Accept showing it only right after an admin disconnects (default), or add a `was_disconnected_at` field.

### Rulings on section 14, build session, 2026-12-16

1. Deltas come from the server. bg-backend adds precomputed delta fields to
   `kpis` in `_gsc_math.js` with a test; `kpiDelta` on the client only formats.
2. Accepted: the quadrant table always covers the snapshot's 28 days while the
   KPIs follow the time filter. The table header carries a label slot saying so.
3. The report names a revoked connection: when a client's newest connection
   row is revoked and no live one exists, `gsc-report` returns
   `connection: { status: 'revoked', ... }` so the card can say disconnected
   at any time, not only right after the click.
