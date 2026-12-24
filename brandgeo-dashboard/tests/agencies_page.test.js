/**
 * agencies_page.test.js - pins the pure half of the admin page /agencies
 * (src/lib/agencyAdmin.ts) and where the page is mounted.
 * Run: `node tests/agencies_page.test.js` from brandgeo-dashboard/.
 * Fixtures: invented names, example.test addresses.
 */
require('./helpers/ts_require')
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const SRC = path.join(__dirname, '..', 'src')
const A = require(path.join(SRC, 'lib', 'agencyAdmin.ts'))

let passed = 0
let failed = 0
function check(name, fn) {
  try { fn(); passed++ } catch (e) { failed++; console.log('FAIL: ' + name + '\n  ' + (e && e.message)) }
}

const brand = (id, account_id, extra = {}) => ({ id, name: `Brand ${id}`, account_id, category: 'active', stripe_customer_id: null, stripe_subscription_id: null, ...extra })
const list = [
  brand(1, 10), brand(2, 11, { stripe_customer_id: 'cus_x' }), brand(3, 12, { stripe_subscription_id: 'sub_x' }),
  brand(4, 13, { category: 'research' }), brand(5, 14, { category: 'archived' }), brand(6, 15, { category: 'test' }),
  brand(7, 20), brand(8, 20), brand(9, 21), brand(10, null), brand(11, 16, { category: null }),
]

check('convert picker: single brand accounts outside our own groups, never an agency', () => {
  assert.deepStrictEqual(A.convertibleBrands(list, [21]).map(b => b.id), [1, 2, 3, 11])
})
check('add picker: the same without a Stripe customer or subscription', () => {
  assert.deepStrictEqual(A.attachableBrands(list, [21]).map(b => b.id), [1, 11])
})

const members = [
  { user_id: 'u-owner', email: 'owner@example.test', role: 'owner', created_at: '' },
  { user_id: 'u-man', email: 'man@example.test', role: 'manager', created_at: '' },
]
const row = (user_id, client_id) => ({ user_id, email: `${user_id}@example.test`, client_id, role: 'member', created_at: '' })
check('brand logins leave the team out and list a login once per brand', () => {
  const rows = { backfill: [], primary: [row('u-owner', 1), row('u-guest', 7), row('u-old', 1)], account: [row('u-man', 7)], direct: [row('u-guest', 7), row('u-guest', 8)] }
  assert.deepStrictEqual(A.brandLogins({ members, rows }).map(l => [l.id, l.client_id]), [['u-guest', 7], ['u-old', 1], ['u-guest', 8]])
})
check('only the single owner left is protected', () => {
  assert.strictEqual(A.isLastOwner(members, 'u-owner'), true)
  assert.strictEqual(A.isLastOwner(members, 'u-man'), false)
  assert.strictEqual(A.isLastOwner([...members, { ...members[0], user_id: 'u-2' }], 'u-owner'), false)
})
check('checks add up; a missing address falls back to a short id', () => {
  assert.strictEqual(A.checksTotal({ complete: true, missing: { count: 1 }, stale: { count: 2 }, stray: { count: 3 } }), 6)
  assert.strictEqual(A.loginName({ email: null, id: '12345678-aaaa' }), 'Login 12345678')
  assert.strictEqual(A.loginName({ email: 'a@example.test', user_id: 'x' }), 'a@example.test')
})

check('answers: data, server sentence, failed ban with its retry, no body', () => {
  assert.deepStrictEqual(A.readAgencyResponse(200, { ok: true }), { ok: true, data: { ok: true } })
  assert.deepStrictEqual(A.readAgencyResponse(422, { error: 'Last owner.', code: 'last_owner' }), { ok: false, code: 'last_owner', message: 'Last owner.', retry: null })
  const retry = { action: 'ban_removed', account_id: 4, user_id: 'u' }
  assert.deepStrictEqual(A.readAgencyResponse(500, { error: 'x', code: 'ban_failed', ban_failed: true, retry }).retry, retry)
  assert.strictEqual(A.readAgencyResponse(500, { error: 'x', code: 'db_error', retry }).retry, null)
  const none = A.readAgencyResponse(502, null)
  assert.ok(none.ok === false && none.code === 'unknown' && /Could not reach/.test(none.message))
})

check('the route and the admin menu item exist, the page is gated on isAdmin', () => {
  const app = fs.readFileSync(path.join(SRC, 'App.tsx'), 'utf8')
  const layout = fs.readFileSync(path.join(SRC, 'components', 'Layout.tsx'), 'utf8')
  const page = fs.readFileSync(path.join(SRC, 'pages', 'Agencies.tsx'), 'utf8')
  assert.ok(/path="\/agencies" element=\{<PrivateRoute>/.test(app))
  assert.ok(/ADMIN_ROUTE_PREFIXES = \[[^\]]*'\/agencies'/.test(layout))
  assert.ok(/adminItems[\s\S]{0,1200}to: '\/agencies'/.test(layout))
  assert.ok(/const enabled = isAdmin && !isDemoMode/.test(page))
  assert.ok(/if \(!enabled\) \{/.test(page))
})

console.log(`${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
