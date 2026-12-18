/** wallet_client.test.js - the browser's side of a paid run. Run: node tests/wallet_client.test.js */
const assert = require('assert')
const path = require('path')
const Module = require('module')
const { requireTsFresh } = require('./helpers/ts_require')
const LIB = path.join(__dirname, '..', 'src', 'lib')
const fake = new Module(path.join(LIB, 'supabase.ts'), null)
Object.assign(fake, { filename: fake.id, loaded: true, exports: { supabase: {} } })
require.cache[fake.id] = fake

const store = new Map()
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }
const load = () => requireTsFresh(path.join(LIB, 'wallet.ts'))   // a fresh copy is a reloaded page

global.sessionStorage = storage
let w = load()
const key = w.newRequestKey()
assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
w.rememberPaidRequest(7, key)
w = load()
assert.strictEqual(w.unconfirmedRequest(7), key, 'kept over a reload')
assert.strictEqual(w.unconfirmedRequest(8), undefined, 'per brand')
w.rememberPaidRequest(7, null)
assert.strictEqual(load().unconfirmedRequest(7), undefined)
console.log('ok 1 - the key of an unanswered paid request survives a reload, until it is answered')

global.sessionStorage = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
w = load(); w.rememberPaidRequest(7, key)
assert.strictEqual(w.unconfirmedRequest(7), key)
w.rememberPaidRequest(7, null)
assert.strictEqual(w.unconfirmedRequest(7), undefined)
console.log('ok 2 - blocked storage falls back to memory')

assert.deepStrictEqual([435, -29, 0].map(w.formatCents), ['€4.35', '-€0.29', '€0.00'])
console.log('ok 3 - amounts')
