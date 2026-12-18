/**
 * gsc_math.test.js - the Hybrid Truth math (docs/arch/hybrid-truth-engine.md
 * 6.1, 8 and 9): date clamping, ratios of sums, subset clamping, the no double
 * counting rule, the KPI strip, quadrant precedence and the impression floor.
 * Run: node tests/gsc_math.test.js
 */
const assert = require('assert')
const path = require('path')
const M = require(path.join(__dirname, '..', 'netlify', 'functions', '_gsc_math.js'))
const { gscAllowedFor, GSC_MIN_PLAN } = require(path.join(__dirname, '..', 'netlify', 'functions', '_gsc_plan.js'))

let passed = 0
function check(name, fn) { fn(); passed++; console.log(`ok ${passed} - ${name}`) }
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`)

// 2026-12-15 18:00 UTC is 10:00 in Los Angeles, so LA today is 2026-12-15.
const NOW = new Date('2026-12-15T18:00:00Z')

check('laToday uses the Los Angeles day, not UTC', () => {
  assert.strictEqual(M.laToday(new Date('2026-12-16T05:00:00Z')), '2026-12-15')
  assert.strictEqual(M.laToday(new Date('2026-12-16T09:00:00Z')), '2026-12-16')
})

check('clampRange: floor, LA today minus 3, inverted and invalid ranges', () => {
  assert.deepStrictEqual(M.clampRange('2026-01-01', '2026-06-01', NOW), { start: '2026-05-18', end: '2026-06-01' })
  assert.deepStrictEqual(M.clampRange('2026-12-01', '2026-12-31', NOW), { start: '2026-12-01', end: '2026-12-12' })
  assert.strictEqual(M.clampRange('2026-12-13', '2026-12-14', NOW), null)
  assert.strictEqual(M.clampRange('2026-06-02', '2026-06-01', NOW), null)
  assert.strictEqual(M.clampRange('2026-02-30', '2026-06-01', NOW), null)
  assert.strictEqual(M.clampRange('2026-01-01', '2026-05-17', NOW), null)
})

check('metrics: the section 8.1 formulas and the zero guards', () => {
  const m = M.metrics({ overall_clicks: 200, overall_impressions: 10000, gen_clicks: 20, gen_impressions: 4000 })
  close(m.overall_ctr, 0.02, 'overall_ctr')
  close(m.gen_ctr, 0.005, 'gen_ctr')
  close(m.ai_click_share, 0.1, 'ai_click_share')
  close(m.ai_impression_share, 0.4, 'ai_impression_share')
  assert.strictEqual(m.non_ai_clicks, 180)
  close(m.ai_ctr_delta, -0.015, 'ai_ctr_delta')
  assert.strictEqual(m.subset_violation, false)
  const z = M.metrics({})
  assert.strictEqual(z.overall_ctr, 0); assert.strictEqual(z.gen_ctr, 0)
  assert.strictEqual(z.ai_click_share, 0); assert.strictEqual(z.ai_impression_share, 0)
})

check('subset violation is clamped and flagged', () => {
  const m = M.metrics({ overall_clicks: 5, overall_impressions: 100, gen_clicks: 9, gen_impressions: 150 })
  assert.strictEqual(m.ai_click_share, 1)
  assert.strictEqual(m.ai_impression_share, 1)
  assert.strictEqual(m.non_ai_clicks, 0)
  assert.strictEqual(m.subset_violation, true)
  assert.strictEqual(M.countSubsetViolations([
    { overall_clicks: 5, gen_clicks: 9 }, { overall_clicks: 5, gen_clicks: 1 },
    { overall_impressions: 1, gen_impressions: 2 },
  ]), 2)
})

check('ratios are ratios of sums, not averages of daily ratios', () => {
  const days = [
    { overall_clicks: 1, overall_impressions: 10, gen_clicks: 1, gen_impressions: 1 },
    { overall_clicks: 99, overall_impressions: 990, gen_clicks: 0, gen_impressions: 9 },
  ]
  const m = M.metrics(M.sumRows(days))
  close(m.ai_click_share, 0.01, 'share of sums')   // mean of daily ratios would be 0.5
})

// The no double counting fixture: one property, one day, one type. Google
// showed two of the site's pages in one AI result 30 times, so each page reports
// 30 impressions but the property counts the result once.
const PROPERTY = [
  { date: '2026-12-01', search_type: 'web', overall_clicks: 100, overall_impressions: 1000, gen_clicks: 10, gen_impressions: 30 },
]
const PAGES = [
  { page_norm: 'example.com/a', overall_clicks: 60, overall_impressions: 600, gen_clicks: 6, gen_impressions: 30 },
  { page_norm: 'example.com/b', overall_clicks: 40, overall_impressions: 500, gen_clicks: 4, gen_impressions: 30 },
]

check('no double counting: adding scopes gives a different, wrong answer', () => {
  const k = M.kpis(PROPERTY, { from: '2026-12-01', to: '2026-12-01' })
  const wrongTotal = PROPERTY[0].overall_clicks + PROPERTY[0].gen_clicks
  assert.notStrictEqual(wrongTotal, k.current.overall_clicks)
  assert.strictEqual(k.current.overall_clicks, 100)
  assert.strictEqual(k.current.ai_clicks, 10)
  close(k.current.ai_share_of_organic, 0.1, 'share')
})

check('no double counting: adding pages into a property inflates impressions; KPIs read the property', () => {
  const fromPages = M.sumRows(PAGES)
  const k = M.kpis(PROPERTY, { from: '2026-12-01', to: '2026-12-01' })
  assert.strictEqual(fromPages.gen_impressions, 60)
  assert.notStrictEqual(fromPages.gen_impressions, PROPERTY[0].gen_impressions)
  assert.strictEqual(k.current.gen_ctr, PROPERTY[0].gen_clicks / PROPERTY[0].gen_impressions)
})

check('kpis: types add up, multimodal plus discover share, previous window, history flag', () => {
  const rows = []
  for (let i = 0; i < 14; i++) {
    const date = M.addDays('2026-11-01', i)
    rows.push({ date, search_type: 'web', overall_clicks: 100, overall_impressions: 1000, gen_clicks: 6, gen_impressions: 100 })
    rows.push({ date, search_type: 'webMultimodal', overall_clicks: 10, overall_impressions: 100, gen_clicks: 3, gen_impressions: 20 })
    rows.push({ date, search_type: 'discover', overall_clicks: 10, overall_impressions: 100, gen_clicks: 1, gen_impressions: 10 })
  }
  const k = M.kpis(rows, { from: '2026-11-08', to: '2026-11-14' })
  assert.strictEqual(k.window.prev_from, '2026-11-01')
  assert.strictEqual(k.window.prev_to, '2026-11-07')
  assert.strictEqual(k.current.ai_clicks, 70)
  assert.strictEqual(k.current.overall_clicks, 840)
  close(k.current.multimodal_discover_share, 28 / 70, 'mm+discover share')
  assert.strictEqual(k.enough_history, true)
  const short = M.kpis(rows, { from: '2026-11-12', to: '2026-11-14' })
  assert.strictEqual(short.enough_history, false)
})

check('kpis: precomputed deltas only with enough history, null base gives null pct', () => {
  const rows = []
  for (let i = 0; i < 14; i++) {
    const date = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10)
    const cur = i >= 7
    rows.push({ date, search_type: 'web', overall_clicks: 100, overall_impressions: 1000, gen_clicks: cur ? 20 : 10, gen_impressions: 100 })
  }
  const k = M.kpis(rows, { from: '2026-11-08', to: '2026-11-14' })
  assert.strictEqual(k.enough_history, true)
  assert.strictEqual(k.delta.ai_clicks.abs, 70)
  close(k.delta.ai_clicks.pct, 1, 'ai_clicks pct')
  close(k.delta.ai_share_of_organic.abs, 0.1, 'share abs')
  assert.strictEqual(k.delta.overall_clicks.abs, 0)
  // Previous share of discover is zero: no base, pct null, abs still given.
  assert.strictEqual(k.delta.multimodal_discover_share.pct, null)
  const short = M.kpis(rows, { from: '2026-11-12', to: '2026-11-14' })
  assert.strictEqual(short.enough_history, false)
  assert.strictEqual(short.delta, null)
})

check('trendSeries: one point per date, all equals the sum of the types', () => {
  const s = M.trendSeries([
    { date: '2026-12-02', search_type: 'web', gen_clicks: 2, overall_clicks: 20 },
    { date: '2026-12-01', search_type: 'web', gen_clicks: 1, overall_clicks: 10 },
    { date: '2026-12-01', search_type: 'discover', gen_clicks: 3, overall_clicks: 5 },
  ])
  assert.deepStrictEqual(s.map((p) => p.date), ['2026-12-01', '2026-12-02'])
  assert.deepStrictEqual(s[0].all, { gen_clicks: 4, overall_clicks: 15 })
  assert.deepStrictEqual(s[0].webMultimodal, { gen_clicks: 0, overall_clicks: 0 })
})

check('percentile interpolates and survives empty input', () => {
  assert.strictEqual(M.percentile([], 0.5), 0)
  assert.strictEqual(M.percentile([4], 0.75), 4)
  assert.strictEqual(M.percentile([1, 2, 3, 4], 0.5), 2.5)
})

function page(name, cur, extra = {}) {
  return { page_norm: name, cur, prev: extra.prev || {}, has_prompts: false, prompt_visibility: null, ...extra }
}

check('quadrants: each rule fires on its own fixture', () => {
  const pages = [
    page('winner', { overall_clicks: 100, overall_impressions: 2000, gen_clicks: 20, gen_impressions: 300 },
      { has_prompts: true, prompt_visibility: 0.6, prev: { gen_clicks: 10 } }),
    page('trap', { overall_clicks: 100, overall_impressions: 2000, gen_clicks: 1, gen_impressions: 900 },
      { has_prompts: true, prompt_visibility: 0.5 }),
    page('hidden', { overall_clicks: 10, overall_impressions: 300, gen_clicks: 0, gen_impressions: 40 }),
    page('gap', { overall_clicks: 500, overall_impressions: 5000, gen_clicks: 0, gen_impressions: 10 },
      { has_prompts: true, prompt_visibility: 0.1 }),
    page('nothing', { overall_clicks: 1, overall_impressions: 100, gen_clicks: 0, gen_impressions: 0 },
      { has_prompts: true, prompt_visibility: 0.1 }),
  ]
  const out = Object.fromEntries(M.classifyPages(pages).map((p) => [p.page_norm, p.quadrant]))
  assert.deepStrictEqual(out, {
    winner: 'validated_winner', trap: 'zero_click_trap', hidden: 'hidden_ai_demand',
    gap: 'ai_visibility_gap', nothing: null,
  })
})

check('quadrants: Hidden AI Demand wins over Gap; Trap wins over Winner', () => {
  const pages = [
    page('hidden-and-gap', { overall_clicks: 900, overall_impressions: 9000, gen_clicks: 1, gen_impressions: 20 }),
    page('other', { overall_clicks: 1, overall_impressions: 100, gen_clicks: 0, gen_impressions: 0 }, { has_prompts: true }),
  ]
  assert.strictEqual(M.classifyPages(pages)[0].quadrant, 'hidden_ai_demand')
  // gen_ctr 0.02 vs overall 0.05: Trap; prompt visibility high and clicks rising.
  const both = page('t', { overall_clicks: 100, overall_impressions: 2000, gen_clicks: 6, gen_impressions: 300 },
    { has_prompts: true, prompt_visibility: 0.9, prev: { gen_clicks: 1 } })
  assert.strictEqual(M.classifyPages([both])[0].quadrant, 'zero_click_trap')
})

check('quadrants: the 50 impression floor keeps a page out', () => {
  const out = M.classifyPages([page('small', { overall_clicks: 3, overall_impressions: 30, gen_clicks: 1, gen_impressions: 19 })])
  assert.strictEqual(out[0].eligible, false)
  assert.strictEqual(out[0].quadrant, null)
})

check('quadrants: a page with no AI and no clicks is never a Gap', () => {
  const pages = [
    page('a', { overall_clicks: 0, overall_impressions: 100 }, { has_prompts: true }),
    page('b', { overall_clicks: 0, overall_impressions: 100 }, { has_prompts: true }),
  ]
  assert.deepStrictEqual(M.classifyPages(pages).map((p) => p.quadrant), [null, null])
})

check('quadrants: collapsed variants mark impressions as an upper bound', () => {
  const out = M.classifyPages([page('v', { overall_impressions: 100 }, { variants: 2 })])
  assert.strictEqual(out[0].metrics.collapsed_variants, 2)
  assert.strictEqual(out[0].metrics.impressions_upper_bound, true)
})

check('D1: Growth and up get the module', () => {
  assert.strictEqual(GSC_MIN_PLAN, 'growth')
  for (const p of ['growth', 'growth_pro', 'wallet', 'managed', 'pro', 'enterprise']) assert.strictEqual(gscAllowedFor(p), true, p)
  for (const p of ['free', 'radar', 'essentials', 'nonsense', null, 'toString']) assert.strictEqual(gscAllowedFor(p), false, String(p))
})

console.log(`\n${passed} checks passed`)
