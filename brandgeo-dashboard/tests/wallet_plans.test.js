/**
 * wallet_plans.test.js - the two wallet plans exist in every plan map, and
 * adding them changed nothing for the eight plans that were there before.
 *
 * BEFORE was printed from the code at 2313952, the commit before the wallet:
 *   node tests/wallet_plans.test.js --print
 *
 * Run: node tests/wallet_plans.test.js
 */
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const { requireTsFresh } = require('./helpers/ts_require')
const FN = path.join(__dirname, '..', 'netlify', 'functions')
const pc = requireTsFresh(path.join(__dirname, '..', 'src', 'lib', 'planConfig.ts'))
const cost = require(path.join(FN, '_cost.js'))
const plans = require(path.join(FN, '_plans.js'))
const { gscAllowedFor } = require(path.join(FN, '_gsc_plan.js'))
const loc = require(path.join(FN, '_locations.js'))

const OLD = ['free', 'radar', 'essentials', 'growth', 'growth_pro', 'managed', 'pro', 'enterprise']

function grants(p) {
  return {
    engines: cost.activeEnginesFor(p, null).join(','),
    uiEngines: pc.getActiveEngines(p, null).join(','),
    budget: cost.PLAN_MONTHLY_API_BUDGET_EUR[p], cooldown: cost.PLAN_COLLECTION_COOLDOWN_HOURS[p],
    cadence: cost.refreshCadenceFor(p, 'active'), research: cost.refreshCadenceFor(p, 'research'),
    mcp: plans.mcpAllowedFor(p), gsc: gscAllowedFor(p),
    features: ['ai_social', 'ai_seo', 'mcp_access'].map((f) => Number(pc.hasFeature(p, f))).join(''),
    locations: `${loc.locationLimitFor(p)}/${pc.locationLimitFor(p)}`,
    limits: JSON.stringify(pc.getPlanLimits(p)),
    above: OLD.filter((o) => pc.planRank(p) >= pc.planRank(o)).join(',') === OLD.filter((o) => plans.planRank(p) >= plans.planRank(o)).join(',')
      ? OLD.filter((o) => pc.planRank(p) >= pc.planRank(o)).length : 'mirror differs',
  }
}
if (process.argv.includes('--print')) {
  console.log(JSON.stringify(Object.fromEntries(OLD.map((p) => [p, grants(p)]))))
  process.exit(0)
}

let passed = 0
const check = (name, fn) => { fn(); passed++; console.log(`ok ${passed} - ${name}`) }
const BEFORE = require('./helpers/plans_before_wallet.json')

check('every plan sold before the wallet grants exactly what it did', () => {
  assert.deepStrictEqual(Object.keys(BEFORE), OLD)
  for (const p of OLD) assert.deepStrictEqual(JSON.parse(JSON.stringify(grants(p))), BEFORE[p], p)
})
check('the page and the server agree on both wallet plans', () => {
  assert.deepStrictEqual(pc.PLAN_ORDER, plans.PLAN_ORDER)
  assert.deepStrictEqual(pc.PLAN_ORDER.filter((p) => pc.isWalletPlan(p)), ['wallet_trial', 'wallet'])
  for (const p of ['wallet_trial', 'wallet']) {
    assert.ok(plans.isWalletPlan(p))
    assert.deepStrictEqual([...pc.PLAN_ENGINES[p]].sort(), [...cost.PLAN_LIVE_ENGINES[p]].sort(), p)
    for (const [name, map] of Object.entries(pc)) {
      if (/^PLAN_[A-Z_]+$/.test(name) && map && map.enterprise !== undefined) assert.ok(map[p] !== undefined, `planConfig ${name} has no ${p}`)
    }
    for (const [name, map] of Object.entries(cost)) {
      if (/^PLAN_[A-Z_]+$/.test(name) && map && map.enterprise !== undefined) assert.ok(map[p] !== undefined, `_cost ${name} has no ${p}`)
    }
  }
})
check('a trial wallet has no paid feature and no Google engine; a topped-up one has both', () => {
  const t = grants('wallet_trial'); const w = grants('wallet')
  assert.deepStrictEqual([t.mcp, t.gsc, t.features, t.locations], [false, false, '000', '1/1'])
  assert.deepStrictEqual([w.mcp, w.gsc, w.features, w.locations], [true, true, '011', '8/8'])
  assert.ok(!/google_ai|ai_overview/.test(t.engines) && /google_ai/.test(w.engines) && /ai_overview/.test(w.engines))
  assert.deepStrictEqual([t.cooldown, w.cooldown, t.cadence, w.cadence], [0, 0, 'manual', 'manual'])
  assert.ok(pc.planRank('wallet') < pc.planRank('managed'))
})
check('both wallet plans get the full ChatGPT model, the plan maps elsewhere know them', () => {
  const src = (f) => fs.readFileSync(path.join(FN, f), 'utf8')
  for (const p of ['wallet_trial', 'wallet']) {
    assert.match(src('_collect.js'), new RegExp(`\\b${p}:\\s+'gpt-5\\.5'`))
    for (const f of ['seo-crawl.js', 'seo-draft.js']) assert.match(src(f), new RegExp(`\\b${p}: \\d`), f)
  }
})
check('no admin screen or endpoint hands out a wallet plan', () => {
  assert.ok(!pc.ASSIGNABLE_PLANS.some((p) => pc.isWalletPlan(p)) && pc.ASSIGNABLE_PLANS.length === 8)
  for (const f of ['onboard-client.js', 'promotions-admin.js']) assert.match(fs.readFileSync(path.join(FN, f), 'utf8'), /filter\(\(p\) => !isWalletPlan\(p\)\)/, f)
  assert.match(fs.readFileSync(path.join(FN, 'set-client-plan.js'), 'utf8'), /\|\| isWalletPlan\(plan\)/)
})
console.log(`\n${passed} checks passed`)
