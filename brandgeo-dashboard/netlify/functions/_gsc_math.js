/**
 * _gsc_math.js - every formula of the Hybrid Truth Engine, pure and tested
 * (docs/arch/hybrid-truth-engine.md sections 6.1, 8 and 9).
 *
 * Rules that make double counting impossible here:
 * - generativeAi numbers are a SUBSET of overall numbers. They are compared
 *   with overall as a share, never added to it.
 * - Ratios are ratios of sums over the window, never averages of daily ratios.
 * - KPIs read property totals (gsc_property_daily), never a sum of page rows:
 *   by-page counting counts one result twice when it shows two pages.
 * - Days and search types may be added (disjoint). Scopes may not.
 *
 * Quadrant thresholds are ruling D6 (2026-12-15): the spec section 9 values.
 */

const FLOOR_DATE = '2026-05-18'
const LAG_DAYS = 3
const SEARCH_TYPES = Object.freeze(['web', 'webMultimodal', 'discover'])

// D6 thresholds. Founder-tunable; change here only.
const Q = Object.freeze({
  MIN_IMPRESSIONS: 50,            // gen + overall impressions in the window
  V_HIGH: 0.4,                    // prompt visibility counted as "high"
  WINNER_MIN_GEN_CLICKS: 5,
  TRAP_MIN_GEN_IMPRESSIONS: 100,
  TRAP_CTR_RATIO: 0.5,            // gen_ctr <= 0.5 * overall_ctr
  HIDDEN_MIN_GEN_IMPRESSIONS: 20,
  HIDDEN_MIN_GEN_CLICKS: 1,
  GAP_PERCENTILE: 0.75,           // non_ai_clicks at or above the client's p75
  GAP_MAX_AI_SHARE: 0.02,
})
const WINDOW_DAYS = 28
const MIN_HISTORY_DATES = 7

// ── dates ────────────────────────────────────────────────────────────────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isIsoDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false
  const t = Date.parse(s + 'T00:00:00Z')
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s
}

function addDays(iso, n) {
  const t = Date.parse(iso + 'T00:00:00Z') + n * 86400000
  return new Date(t).toISOString().slice(0, 10)
}

function daysBetween(a, b) {   // b - a, inclusive count is this + 1
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)
}

/** Today's calendar date in America/Los_Angeles (GSC days are LA days). */
function laToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const get = (t) => parts.find((p) => p.type === t).value
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** The newest date that can be final: LA today minus 3. */
function lastFinalDate(now = new Date()) {
  return addDays(laToday(now), -LAG_DAYS)
}

/**
 * clampRange(start, end, now) -> { start, end } | null
 * start never before the floor, end never after LA today minus 3. null when
 * the range is empty or an input is not a real date: no request is made then.
 */
function clampRange(start, end, now = new Date()) {
  if (!isIsoDate(start) || !isIsoDate(end)) return null
  const s = start < FLOOR_DATE ? FLOOR_DATE : start
  const last = lastFinalDate(now)
  const e = end > last ? last : end
  if (s > e) return null
  return { start: s, end: e }
}

// ── sums and ratios ─────────────────────────────────────────────────────────

const ZERO = Object.freeze({ overall_clicks: 0, overall_impressions: 0, gen_clicks: 0, gen_impressions: 0 })

function num(v) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Sum the four count columns over rows (days and types are disjoint). */
function sumRows(rows) {
  const s = { overall_clicks: 0, overall_impressions: 0, gen_clicks: 0, gen_impressions: 0 }
  for (const r of rows || []) {
    s.overall_clicks += num(r.overall_clicks)
    s.overall_impressions += num(r.overall_impressions)
    s.gen_clicks += num(r.gen_clicks)
    s.gen_impressions += num(r.gen_impressions)
  }
  return s
}

/**
 * metrics(sums) -> the section 8.1 numbers.
 * A gen count above its overall count breaks Google's subset definition:
 * shares clamp to 1, non_ai_clicks to 0, and subset_violation is true so the
 * caller can count it in job_runs.detail.
 */
function metrics(sums) {
  const s = sums || ZERO
  const oc = num(s.overall_clicks), oi = num(s.overall_impressions)
  const gc = num(s.gen_clicks), gi = num(s.gen_impressions)
  const subset_violation = gc > oc || gi > oi
  const overall_ctr = oi > 0 ? oc / oi : 0
  const gen_ctr = gi > 0 ? gc / gi : 0
  const ai_click_share = oc > 0 ? Math.min(1, gc / oc) : 0
  const ai_impression_share = oi > 0 ? Math.min(1, gi / oi) : 0
  return {
    overall_clicks: oc, overall_impressions: oi, gen_clicks: gc, gen_impressions: gi,
    overall_ctr, gen_ctr, ai_click_share, ai_impression_share,
    non_ai_clicks: Math.max(0, oc - gc),
    ai_ctr_delta: gen_ctr - overall_ctr,
    subset_violation,
  }
}

/** Count rows whose gen numbers exceed their overall numbers. */
function countSubsetViolations(rows) {
  let n = 0
  for (const r of rows || []) {
    if (num(r.gen_clicks) > num(r.overall_clicks) || num(r.gen_impressions) > num(r.overall_impressions)) n++
  }
  return n
}

// ── KPI strip (spec 8.3), from gsc_property_daily rows ───────────────────────

function windowRows(rows, from, to) {
  return (rows || []).filter((r) => r.date >= from && r.date <= to)
}

function kpiBlock(rows) {
  const m = metrics(sumRows(rows))
  const genByType = {}
  for (const t of SEARCH_TYPES) genByType[t] = sumRows(rows.filter((r) => r.search_type === t)).gen_clicks
  const mmDisc = genByType.webMultimodal + genByType.discover
  return {
    ai_clicks: m.gen_clicks,
    overall_clicks: m.overall_clicks,
    ai_share_of_organic: m.ai_click_share,
    ai_ctr_delta: m.ai_ctr_delta,
    gen_ctr: m.gen_ctr,
    overall_ctr: m.overall_ctr,
    multimodal_discover_share: m.gen_clicks > 0 ? mmDisc / m.gen_clicks : 0,
    gen_clicks_by_type: genByType,
    synced_dates: new Set(rows.map((r) => r.date)).size,
    subset_violation: m.subset_violation,
  }
}

/**
 * kpis(propertyRows, { from, to }) -> { current, previous, enough_history }
 * previous is the window of equal length ending the day before `from`.
 */
function kpis(propertyRows, { from, to }) {
  const len = daysBetween(from, to) + 1
  const prevTo = addDays(from, -1)
  const prevFrom = addDays(prevTo, -(len - 1))
  const current = kpiBlock(windowRows(propertyRows, from, to))
  const previous = kpiBlock(windowRows(propertyRows, prevFrom, prevTo))
  const enough = current.synced_dates >= MIN_HISTORY_DATES && previous.synced_dates >= MIN_HISTORY_DATES
  return {
    window: { from, to, prev_from: prevFrom, prev_to: prevTo },
    current,
    previous,
    enough_history: enough,
    delta: enough ? kpiDeltas(current, previous) : null,
  }
}

/**
 * One delta per KPI tile figure: abs = current - previous (in the figure's own
 * unit: clicks, or a 0 to 1 share or CTR gap, so the client formats points),
 * pct = abs / previous, null when previous is 0 (no base to divide by).
 * Only built when enough_history is true; the client does no arithmetic.
 */
const DELTA_FIELDS = Object.freeze(['ai_clicks', 'overall_clicks', 'ai_share_of_organic', 'ai_ctr_delta', 'multimodal_discover_share'])
function kpiDeltas(current, previous) {
  const out = {}
  for (const f of DELTA_FIELDS) {
    const cur = Number(current[f]) || 0
    const prev = Number(previous[f]) || 0
    out[f] = { abs: cur - prev, pct: prev !== 0 ? (cur - prev) / Math.abs(prev) : null }
  }
  return out
}

/** Daily series for the trend chart: one point per date, per type and all. */
function trendSeries(propertyRows) {
  const byDate = new Map()
  for (const r of propertyRows || []) {
    if (!byDate.has(r.date)) {
      const blank = {}
      for (const t of ['all', ...SEARCH_TYPES]) blank[t] = { gen_clicks: 0, overall_clicks: 0 }
      byDate.set(r.date, blank)
    }
    const d = byDate.get(r.date)
    for (const key of ['all', r.search_type]) {
      if (!d[key]) continue
      d[key].gen_clicks += num(r.gen_clicks)
      d[key].overall_clicks += num(r.overall_clicks)
    }
  }
  return [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, v]) => ({ date, ...v }))
}

// ── quadrants (spec section 9) ───────────────────────────────────────────────

/** Linear interpolation percentile over finite numbers; 0 for an empty list. */
function percentile(values, p) {
  const xs = (values || []).filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
  if (xs.length === 0) return 0
  if (xs.length === 1) return xs[0]
  const idx = (xs.length - 1) * p
  const lo = Math.floor(idx), hi = Math.ceil(idx)
  return xs[lo] + (xs[hi] - xs[lo]) * (idx - lo)
}

/**
 * classifyPages(pages) -> pages with { quadrant, metrics, eligible }
 *
 * Each input: { page_norm, cur: sums, prev: sums, has_prompts: bool,
 *               prompt_visibility: number|null }
 * Precedence: Hidden AI Demand, Trap, Winner, Gap. Pages under the impression
 * floor are kept with quadrant null and eligible false.
 */
function classifyPages(pages) {
  const prepared = (pages || []).map((p) => {
    const m = metrics(p.cur)
    const mp = metrics(p.prev)
    const eligible = m.gen_impressions + m.overall_impressions >= Q.MIN_IMPRESSIONS
    return { p, m, mp, eligible }
  })
  const eligible = prepared.filter((x) => x.eligible)
  const medianShare = percentile(eligible.map((x) => x.m.ai_impression_share), 0.5)
  const p75NonAi = percentile(eligible.map((x) => x.m.non_ai_clicks), Q.GAP_PERCENTILE)

  return prepared.map(({ p, m, mp, eligible: ok }) => {
    let quadrant = null
    if (ok) {
      const pv = typeof p.prompt_visibility === 'number' ? p.prompt_visibility : null
      const high = pv !== null && pv >= Q.V_HIGH
      const hidden = !p.has_prompts &&
        (m.gen_impressions >= Q.HIDDEN_MIN_GEN_IMPRESSIONS || m.gen_clicks >= Q.HIDDEN_MIN_GEN_CLICKS)
      const trap = p.has_prompts && high &&
        m.ai_impression_share >= medianShare &&
        m.gen_impressions >= Q.TRAP_MIN_GEN_IMPRESSIONS &&
        m.gen_ctr <= Q.TRAP_CTR_RATIO * m.overall_ctr
      const winner = p.has_prompts && high &&
        m.gen_clicks >= Q.WINNER_MIN_GEN_CLICKS && m.gen_clicks >= mp.gen_clicks &&
        m.ai_ctr_delta >= 0
      const gap = m.non_ai_clicks >= p75NonAi && m.non_ai_clicks > 0 &&
        m.ai_impression_share < Q.GAP_MAX_AI_SHARE
      if (hidden) quadrant = 'hidden_ai_demand'
      else if (trap) quadrant = 'zero_click_trap'
      else if (winner) quadrant = 'validated_winner'
      else if (gap) quadrant = 'ai_visibility_gap'
    }
    return {
      page_norm: p.page_norm,
      quadrant,
      eligible: ok,
      metrics: {
        ...m,
        gen_clicks_prev: mp.gen_clicks,
        prompt_visibility: typeof p.prompt_visibility === 'number' ? p.prompt_visibility : null,
        prompt_visibility_source: p.prompt_visibility_source || null,
        has_prompts: !!p.has_prompts,
        prompt_count: p.prompt_count || 0,
        collapsed_variants: p.variants || 1,
        impressions_upper_bound: (p.variants || 1) > 1,
      },
    }
  })
}

module.exports = {
  FLOOR_DATE, LAG_DAYS, SEARCH_TYPES, Q, WINDOW_DAYS, MIN_HISTORY_DATES,
  isIsoDate, addDays, daysBetween, laToday, lastFinalDate, clampRange,
  sumRows, metrics, countSubsetViolations, kpis, trendSeries,
  percentile, classifyPages,
}
