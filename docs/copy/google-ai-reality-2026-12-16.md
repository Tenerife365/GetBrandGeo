# Google AI Reality: copy deck (stage 9b)

Status: COPY. Owner: bg-copy. Inputs: `docs/design/google-ai-reality-2026-12-16.md` (slot names and rulings), `docs/arch/hybrid-truth-engine.md` (sections 8 and 9), `docs/arch/hybrid-truth-build-plan.md` (D1 to D7).
Builders: bg-app (9d) pastes the Text column exactly. `{curly}` words are filled in by code. Placeholders: `{n}`, `{total}`, `{plan}`, `{property}`, `{date}`, `{days}`, `{email}`.

## 1. Voice check

- Who speaks: BrandGEO, plainly, as a measurement tool that reports what Google reports and what our own checks found.
- To whom: a business owner or marketer who has noticed AI answers and does not know the vocabulary. Admin acts on the page, viewer reads it.
- Level of knowledge: none of GEO, some of Google Search Console. Every term is explained once, in the sentence where it first matters. Sentences are short, verbs are direct, no hedging filler.

Fixed wording rules for this page:
- Say "Google reports". Never say Google confirms anything about ChatGPT, Perplexity or any engine other than Google's own AI features in Search.
- Never say the page shows search queries or keywords. Google does not provide them for AI data.
- AI clicks are always described as part of Google clicks, never added to them.
- No cost or billing wording of any kind in any message on this page.

## 2. Copy table

Length caps from the spec: tile labels 24 characters, badge names 20, notices 140, `ai_not_extra` under 90, `ai_not_extra_long` under 280, `no_queries_note` under 110.

### 2.1 Navigation and header

| Slot | Text | Note |
|---|---|---|
| `nav_label` | Google AI Reality | Sidebar, group Insights |
| `page_title` | Google AI Reality | h1 |
| `page_subtitle` | See how many of your Google clicks come from Google's AI features, and which pages to act on. | One sentence |
| `btn_disconnect` | Disconnect | Admin only |
| `synced_through` | Synced through {date} | Meta line |
| `badge_connected` | Connected | Badge, pos |
| `badge_pending` | First sync running | Badge, accent, 18 characters |
| `badge_error` | Needs attention | Badge, neg |
| `badge_not_connected` | Not connected | Badge, neutral |
| `badge_revoked` | Disconnected | Badge, neutral |

### 2.2 KPI strip

| Slot | Text | Note |
|---|---|---|
| `kpi_strip_heading` | Key numbers for the selected period | Visually hidden h2 |
| `kpi_ai_clicks_label` | AI clicks from Google | 21 characters. Tile A |
| `kpi_ai_clicks_legend` | {ai} from AI, {rest} from the rest of Google | Under the split bar. Both numbers given by the server |
| `ai_not_extra` | AI clicks are part of your Google clicks, not extra. | Always visible in tile A, 52 characters |
| `kpi_ai_share_label` | AI share of Google clicks | 24 characters. Tile B |
| `kpi_ai_share_sub` | of all your clicks from Google | Tile B sub line |
| `kpi_ctr_delta_label` | AI click rate vs overall | 24 characters. Tile C |
| `kpi_ctr_delta_sub` | AI {gen_ctr}, overall {overall_ctr} | CTR written out in the drawer, not here |
| `kpi_multimodal_label` | Image and Discover share | 24 characters. Tile D |
| `kpi_multimodal_sub` | of your AI clicks came from image search or Discover | No better or worse styling |
| `kpi_vs_previous` | vs previous {days} days | Under every delta |
| `kpi_not_enough_history` | Not enough history yet. Deltas appear after 7 synced days in both periods. | Replaces the delta pill |
| `kpi_value_none` | n/a | When a share has no denominator, never 0 |

### 2.3 Explainer popover

| Slot | Text | Note |
|---|---|---|
| `ai_share_info_label` | What does AI share mean? | Accessible name of the Info button |
| `ai_not_extra_long` | AI clicks are already counted inside your total Google clicks, so never add them together. Google reports days in Los Angeles time, and data arrives 2 to 3 days late. | 163 characters |

### 2.4 Trend card

| Slot | Text | Note |
|---|---|---|
| `trend_title` | AI clicks over time | h2 |
| `trend_toggle_label` | Choose where the clicks came from | Segmented control aria label |
| `type_all` | All | |
| `type_web` | Web | |
| `type_multimodal` | Multimodal | Google's own type name (`webMultimodal`); no claim about which surfaces it covers |
| `type_discover` | Discover | |
| `trend_toggle_scope` | This choice changes the chart only. The numbers above and the table do not change. | |
| `trend_tooltip_ai` | AI clicks | |
| `trend_tooltip_all` | All Google clicks | |
| `trend_thin` | Only {n} days of data so far. The chart appears after 7 synced days. | Replaces the chart |
| `trend_zero` | Google reported no AI clicks in this period. Data is syncing normally. | Distinct from not synced |
| `chart_summary` | Line chart of AI clicks per day from {from} to {to}. The same numbers are in the table below the chart. | aria-label |

### 2.5 Quadrant section

| Slot | Text | Note |
|---|---|---|
| `quadrant_title` | Pages to act on | h2 |
| `quadrant_window` | Always covers the last 28 synced days, ending {date}. It does not follow the time filter. | Label on the table |
| `quadrant_truncated` | Showing the {n} pages with the most AI impressions, out of {total}. | |
| `chip_all` | All pages | |
| `chip_none` | No signal | Pages with too little data to sort |
| `search_pages` | Search pages | Placeholder and label |
| `show_more` | Show 25 more | |
| `col_page` | Page | |
| `col_quadrant` | Group | Header for the quadrant column |
| `col_ai_clicks` | AI clicks | |
| `col_ai_impressions` | AI impressions | |
| `col_ai_ctr` | AI click rate | |
| `col_ai_share` | AI share of impressions | |
| `col_prompts` | Prompts | |
| `no_queries_note` | No search queries are shown. Google does not provide them for AI data. | 72 characters |
| `no_snapshot_yet` | The first page groups appear after tonight's update. Check back tomorrow. | Empty state, first snapshot |
| `no_pages_in_filter` | No pages in this group right now. Pick another group or clear the search. | |

### 2.6 The four groups (quadrants)

Names are 20 characters or fewer. Each explanation is what the group means; the action is the one thing to do.

| Slot | Text | Note |
|---|---|---|
| `quadrant_name_validated_winner` | Validated AI winner | 19 characters |
| `quadrant_explain_validated_winner` | AI engines cite this page for your prompts, and Google's AI features send it clicks that are holding or growing. Action: keep it current and reuse its structure on weaker pages. | Plain explanation and what to do |
| `quadrant_name_zero_click_trap` | Zero click trap | 14 characters |
| `quadrant_explain_zero_click_trap` | AI engines cite this page and Google's AI features show it often, but far fewer people click than on your other results. Action: add something an AI summary cannot give, such as a tool, a price or a next step. | |
| `quadrant_name_hidden_ai_demand` | Hidden AI demand | 16 characters |
| `quadrant_explain_hidden_ai_demand` | Google's AI features already show or click through to this page, but none of your prompts track it. Action: add the suggested prompts so BrandGEO checks it. | |
| `quadrant_name_ai_visibility_gap` | AI visibility gap | 17 characters |
| `quadrant_explain_ai_visibility_gap` | This page earns many clicks from regular Google results, but Google's AI features rarely show it. Action: add a clear, direct answer to the question the page covers. | |
| `quadrant_name_none` | No signal | Pages with fewer than 50 impressions in the window |
| `quadrant_explain_none` | Not enough data in the last 28 days to place this page in a group. | |

### 2.7 Row drawer

| Slot | Text | Note |
|---|---|---|
| `drawer_close` | Close | Icon button label |
| `m_ai_clicks` | AI clicks | ReadoutRow |
| `was_n` | was {n} before | Previous 28 days |
| `m_ai_impressions` | AI impressions | |
| `m_ai_ctr` | AI click rate | |
| `m_overall_ctr` | Overall click rate | |
| `m_ctr_delta` | AI vs overall click rate | In points |
| `m_ai_share` | AI share of impressions | |
| `m_non_ai_clicks` | Clicks not from AI | |
| `m_prompt_visibility` | Prompt visibility | |
| `vis_source_citation` | from how often AI engines cited this page | Source label |
| `vis_source_mention` | from how often AI engines mentioned your brand | Source label |
| `vis_none` | n/a, no prompts mapped | Never shown as 0 |
| `note_upper_bound` | This page appears under {n} web addresses. Impressions are an upper limit because Google may count one result twice. | Uses `collapsed_variants` |
| `note_clamped` | Google reported more AI activity than total activity for this page, so shares are capped at 100%. | `subset_violation` |
| `prompts_heading` | Prompts that track this page | h3 |
| `src_citation` | Cited | Source badge |
| `src_manual` | Added by you | Source badge |
| `src_suggested` | Suggested | Source badge |
| `no_mapped_prompts` | No prompts track this page yet. Map one below. | |
| `btn_remove_prompt` | Remove | Manual rows only |
| `map_label` | Map to a prompt | |
| `btn_map` | Map prompt | |
| `quadrant_updates_nightly` | Saved. The page group updates after tonight's run. | |
| `suggestions_heading` | Suggested prompts | Hidden AI demand only |
| `suggestions_weekly` | Suggestions for this page are prepared once a week. Check back soon. | When `suggested_prompts` is null |
| `btn_add_suggested` | Add selected prompts | Primary |
| `added_n` | Added {n} prompts. See them on the Prompts page. | Link on "Prompts page" to `/prompts`. Singular: "Added 1 prompt." |
| `cap_reached` | Not added. Your plan's prompt limit is reached. Remove a prompt or upgrade in Account. | Link to `/account` |
| `budget_blocked` | Not added right now. Try again later, or add the prompts yourself on the Prompts page. | No cost wording |
| `add_error` | Could not add the prompts. Your list is unchanged. Press Retry. | Notice neg, Retry button `btn_retry` |
| `btn_retry` | Retry | |

### 2.8 Connect card

Admin and viewer wording are given as two rows per state.

| Slot | Text | Note |
|---|---|---|
| `connect_title` | Connect Google Search Console | Card heading |
| `connect_step1` | Step 1. In Search Console, open Settings, then Users and permissions, and add this email as a Restricted user: {email} | Admin and viewer both see the email and Copy |
| `btn_copy` | Copy email | |
| `copied` | Copied | Swaps in for 1.5 seconds |
| `connect_step2` | Step 2. Pick the property you shared, then connect. | Admin only |
| `btn_connect` | Connect | Primary |
| `property_picker_label` | Search Console property | |
| `override_domain_label` | Connect even if the domain differs from this client's website | Admin only, after `property_domain_mismatch` |
| `viewer_ask_admin` | Google AI Reality is not connected yet. Ask an admin on your account to finish the two steps above. | Viewer, not connected |
| `first_sync` | Connected to {property}. The first sync is running and can take several minutes. This page fills in when it finishes. | Admin and viewer, pending |
| `first_sync_long` | The first sync is taking longer than expected. Reload in a while. If it still shows no data tomorrow, disconnect and connect again. | After 30 minutes. Viewer: "ask an admin to disconnect and connect again" |
| `first_sync_long_viewer` | The first sync is taking longer than expected. Reload in a while, or ask an admin to check the connection. | Viewer |
| `sync_delayed` | Google is slow to answer. Sync resumes by itself. Showing data through {date}. | Active with `rate_limited`. Admin and viewer |
| `access_lost` | BrandGEO can no longer read {property}. Share it again with the email above as a Restricted user, then press Retry. Your earlier data stays. | Admin, error |
| `btn_retry_sync` | Retry | Admin |
| `retry_nothing` | Nothing to retry. The connection is working. | 409 `nothing_to_retry` |
| `access_lost_viewer` | BrandGEO can no longer read this property. Ask an admin to share it again with the email above and press Retry. Your earlier data stays. | Viewer, error |
| `confirm_disconnect` | Disconnect {property}? Your saved history is kept. You can connect again at any time. | Confirm dialog body |
| `btn_confirm_disconnect` | Disconnect | |
| `btn_cancel` | Cancel | |
| `disconnected_ok` | Disconnected. Your saved history is kept. | Admin, right after the click |
| `revoked_admin` | This connection was disconnected. Your saved history is kept. Connect again to resume syncing. | Admin, status revoked, with the Not connected steps below |
| `revoked_viewer` | This connection was disconnected. Your saved history is kept. Ask an admin to connect again. | Viewer, status revoked |

### 2.9 Connect errors (admin), slot `err_{code}`

Raw Google responses are never shown.

| Slot | Text | Note |
|---|---|---|
| `err_invalid_property` | That property could not be read. Pick one from the list. | |
| `err_property_domain_mismatch` | This property is for a different domain than this client's website. Check you picked the right one, or tick the box to connect anyway. | Shows the override checkbox |
| `err_property_not_shared` | The email above does not have access to that property yet. Add it as a Restricted user in Search Console, wait a minute, then press Connect. | |
| `err_already_connected` | This client already has a connected property. Disconnect it first to connect a different one. | One property per client |
| `err_plan_required` | Google AI Reality is part of Growth and above. Upgrade in Account to connect. | Link to `/account` |
| `err_not_configured` | Google connections are not switched on for this account yet. Contact BrandGEO support and we will finish setup. | 503 |
| `err_google` | Google did not answer. This is not caused by your setup. Wait a minute and press Connect again. | Any 502 from Google |
| `err_connect_failed` | The connection did not complete and nothing was saved. Press Connect again. If it fails twice, contact support. | |

### 2.10 Plan teaser (below Growth, D1)

| Slot | Text | Note |
|---|---|---|
| `teaser_title` | See what Google's AI features do for your clicks | h2 |
| `teaser_body` | Google AI Reality shows how many of your Google clicks come from Google's AI features, and which pages to fix first. It is part of Growth and above. | One paragraph. Names Growth |
| `teaser_plan_badge` | {plan} and above | Badge accent. Plan from `min_plan`, which is Growth today |
| `upgrade_cta` | Upgrade to {plan} | Links to `/account` |
| `teaser_groups_heading` | The four page groups you get | h3 above the definition cards |

The four definition cards on the teaser reuse `quadrant_name_{key}` and `quadrant_explain_{key}` from 2.6. No numbers, no sample chart.

### 2.11 Page states

| Slot | Text | Note |
|---|---|---|
| `empty_not_connected_title` | Connect Google Search Console to start | Page empty state heading, with the connect card |
| `empty_not_connected_body` | Google AI Reality reads the numbers Google already reports for your site. Setup takes two steps and about two minutes. | |
| `thin_data_banner` | Early data: {n} days synced. Trends and changes appear after 7 days. | Notice accent above the KPI strip |
| `load_error_title` | Could not load Google AI Reality | `LoadErrorCard` |
| `load_error_body` | This is a loading problem on our side, not caused by you. Your data is safe. Press Retry. | |
| `live_synced` | Sync updated: data through {date}. | `aria-live` polite |

## 3. Number narration

For each metric: what it is, what good looks like, the one action.

| Metric | What it is | What good looks like | The one action |
|---|---|---|---|
| AI clicks from Google | Clicks Google reports from its AI features in Search. They are inside your total Google clicks. | The number holds or rises against the previous period. | Open "Pages to act on" and start with the Zero click trap group. |
| AI share of Google clicks | AI clicks divided by all Google clicks, for the period. | Rising over time. There is no fixed target. | If it is near 0%, check the AI visibility gap group. |
| AI click rate vs overall | How often people click when Google's AI features show your result, compared with all your Google results, in percentage points. | At or above 0 points. | If it is well below 0, open the Zero click trap group. |
| Image and Discover share | The part of your AI clicks that came from image and video results or Google Discover. | Neither good nor bad. It shows where the AI clicks come from. | Use it to decide whether image quality or Discover content deserves attention. |
| Prompt visibility (drawer) | How often AI engines cited this page, or mentioned your brand, across the prompts mapped to it, from BrandGEO's own checks. | 40% or more. | If it is low or n/a, map or add prompts for the page. |

## 4. Error and empty states

| State | What happened | Caused by the user? | Exact next step |
|---|---|---|---|
| Not connected | No Search Console property is linked. | No | Admin: follow steps 1 and 2. Viewer: ask an admin. |
| First sync running | Google data is being copied in. | No | Wait. The page refreshes by itself. |
| First sync slow | The first copy is taking over 30 minutes. | No | Reload later. Admin: disconnect and connect again if no data tomorrow. |
| Sync delayed | Google answered slowly. | No | None. It resumes by itself. |
| Access lost | BrandGEO lost access to the property. | Usually yes (access removed in Search Console) | Share the property again with the email shown, then Retry. |
| Disconnected | An admin disconnected the property. | Yes | Admin: connect again. Viewer: ask an admin. |
| Page load error | The report did not load. | No | Press Retry. |
| No pages in filter | The chosen group has no pages. | No | Pick another group or clear the search. |
| Prompts not added, cap reached | The plan's prompt limit is full. | Yes | Remove a prompt or upgrade in Account. |
| Prompts not added, blocked | The add could not run right now. | No | Try later, or add the prompts on the Prompts page. |

## 5. Compliance pass

The two mechanical checks from the bg-copy command set (dash scan and banned vocabulary scan) were run on this file after writing. Raw result: both returned no lines. The patterns are not printed here because printing them would make this file match itself.

Factual claims and where they trace:
- AI clicks are a subset of total Google clicks: engine spec section 8.1 and 8.2.
- Quadrant meanings, the 28 day window and the 50 impression floor: engine spec section 9, D6.
- Prompt visibility 40% and the suggested prompts weekly cache: engine spec section 9.
- Los Angeles days and 2 to 3 day lag: design spec section 9 (`ai_not_extra_long`).
- One property per client, Growth and above: build plan D1 and D4.
- No search queries: design spec facts that bind the page.
- No customer counts, no performance percentages, no competitor claims, no client names. No scaled or duplicated content. No schema.org markup on this page.

## 6. Handoff packet to bg-app (9d) and bg-backend (9c)

- bg-app: paste the Text column by slot name. Slots marked "Viewer" are used when `isAdmin` is false. Plurals: `added_n` reads "Added 1 prompt." for one. Numbers formatted per the design spec section 9.
- bg-backend: messages for add suggested prompts are `added_n`, `cap_reached`, `budget_blocked`, `add_error`. Return a machine code for each; the dashboard owns the words. No cost wording anywhere in any API message shown to the user.
- bg-design: `quadrant_explain_*` are the longest strings (about 190 characters); they fit the drawer, and on the teaser cards wrap to four lines at 375. No truncation is allowed.

## 7. Unsettled strings

- `kpi_ctr_delta_label` ("AI click rate vs overall", 24 characters) is at the cap; the design spec calls the metric "AI CTR". This deck spells it out for the reader who does not know CTR. Confirm with Constantin.
- `type_multimodal`: ruled by the build session 2026-12-16 as "Multimodal", the API's own name, because "Image and video" was not verified. "click rate" for CTR and the unnamed "Google's AI features" are accepted as written.
- Whether Google AI "features" should be named (AI Overviews, AI Mode) is not settled; this deck says "Google's AI features in Search" because the data source names no product.
