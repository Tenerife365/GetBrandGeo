// Top-up messages (lib/topUpMoments.ts): which one, when, and the limit wording.
const path = require('path')
require('./helpers/ts_require')
const store = new Map()
global.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
// supabase.ts reads import.meta.env, which only Vite provides; the rules never use it.
const sb = path.join(__dirname, '..', 'src', 'lib', 'supabase.ts')
require.cache[sb] = { id: sb, filename: sb, loaded: true, exports: { supabase: {}, isDemoMode: false } }
const L = f => require(path.join(__dirname, '..', 'src', 'lib', f))
const T = L('topUpMoments.ts')
const P = L('planConfig.ts')

let passed = 0, failed = 0
function check(name, fn) {
  try { fn(); passed++ } catch (e) { failed++; console.log('FAIL', name, e.message) }
}
const eq = (a, b) => {
  const x = JSON.stringify(a), y = JSON.stringify(b)
  if (x !== y) throw new Error(x + ' !== ' + y)
}
const ok = (v, m) => { if (!v) throw new Error(m || 'not true') }

const at = (plan, balance, checks = 50, hasScore = true) => T.topUpMoment({
  plan, hasScore, fromCents: 1500,
  quote: { checks, cents: checks * 29, unit_price_cents: 29, balance_cents: balance },
})
const id = (...a) => at(...a)?.id ?? null

check('only pay-per-check accounts, only with a score', () => {
  for (const p of P.PLAN_ORDER) if (!P.isWalletPlan(p)) eq(id(p, 0), null)
  eq([id(null, 0), id(undefined, 0), id('wallet_trial', 210, 50, false), id('wallet', 0, 0)], [null, null, null, null])
})
check('trial: first score, then empty under one check', () => {
  eq([id('wallet_trial', 210), id('wallet_trial', 29), id('wallet_trial', 28), id('wallet_trial', 0)], ['first-score', 'first-score', 'empty', 'empty'])
})
check('paid: quiet when a full run is covered, to the cent', () => {
  eq([id('wallet', 1450), id('wallet', 1449), id('wallet', 28), id('wallet', -300)], [null, 'low', 'empty', 'empty'])
})
check('no price or no amount on sale says nothing', () => {
  eq(T.topUpMoment({ plan: 'wallet', hasScore: true, fromCents: Infinity, quote: { checks: 0, cents: 0, unit_price_cents: 29, balance_cents: 0 } }), null)
  eq(T.topUpMoment({ plan: 'wallet', hasScore: true, fromCents: 0, quote: { checks: 5, cents: 145, unit_price_cents: 29, balance_cents: 0 } }), null)
  eq(T.topUpMoment({ plan: 'wallet', hasScore: true, fromCents: 1500, quote: { checks: 5, cents: 0, unit_price_cents: 0, balance_cents: 0 } }), null)
})
check('the words carry the account\'s own figures', () => {
  eq(at('wallet_trial', 210).body, 'Google AI Mode, Google AI Overviews, up to 200 prompts and 8 locations, from €15. You still have €2.10 of free credit, enough for 7 checks.')
  eq(at('wallet', 600, 294).body, 'You have €6.00. Checking every prompt on every engine is 294 checks and costs €85.26. Add to your balance, or run fewer engines.')
  ok(at('wallet', 0).body.startsWith('Your results stay here.'))
  ok(!at('wallet', 0).body.includes('first top-up') && at('wallet_trial', 0).body.includes('first top-up'))
})
check('dismissed stays dismissed until money is added', () => {
  T.writeDismissals(7, [{ id: 'low', balance: 600 }, { id: 'first-score', balance: 210 }])
  const list = T.readDismissals(7)
  ok(T.isDismissed(list, 'low') && !T.isDismissed(list, 'empty'))
  eq(T.keepDismissals(list, 300).length, 2)
  eq(T.keepDismissals(list, 5000).map(d => d.id), ['first-score'])
  eq(T.readDismissals(8), [])
})
check('broken or blocked storage is an empty list', () => {
  store.set('brandgeo_topup_dismissed_9', '{oops'); eq(T.readDismissals(9), [])
  store.set('brandgeo_topup_dismissed_9', '[1,null,{"id":"low"}]'); eq(T.readDismissals(9), [])
})
check('only a price plan is told to upgrade, and its words did not change', () => {
  const g = T.promptLimitWords('growth', 'Growth', 35, 'Archive')
  eq(g, {
    title: 'You have used all 35 prompts on Growth. Archive one or upgrade to add more.',
    body: 'Archive a prompt you no longer track to add a new one, or upgrade for more.',
    short: 'Your plan allows 35 active prompts. Archive one to add another, or upgrade.', action: 'Upgrade',
  })
  for (const p of P.WALLET_PLANS) ok(!/upgrade|plan/i.test(JSON.stringify(T.promptLimitWords(p, 'Pay as you go', 10, 'Archive'))), p)
  eq(T.promptLimitWords('wallet', 'x', 200, 'Archive').action, null)
})
check('no long dashes', () => {
  const all = [at('wallet_trial', 210), at('wallet_trial', 0), at('wallet', 0), at('wallet', 30)].concat(P.WALLET_PLANS.map(p => T.promptLimitWords(p, 'x', 10, 'Archive')))
  ok(!/[\u2013\u2014]/.test(JSON.stringify(all)))
})

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
