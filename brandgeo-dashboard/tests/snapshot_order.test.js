/** snapshot_order.test.js - the paid snapshot, from the shop's call to the email, and the caps of the free check. node tests/snapshot_order.test.js */
const assert = require('assert')
const path = require('path')
const Module = require('module')
const { createFakeSupabase } = require('./helpers/fake_supabase_mem.js')

const FN = path.join(__dirname, '..', 'netlify', 'functions')
const put = (f, e) => { const m = new Module(f, null); m.filename = f; m.loaded = true; m.exports = e; require.cache[f] = m }
let db, mails, alerts, triggers, asked, dead, prompts, engineCalls
put(require.resolve('@supabase/supabase-js', { paths: [FN] }), { createClient: () => db })
put(path.join(FN, '_email.js'), { APP_URL: 'https://app.getbrandgeo.com', sendBrandedEmail: async (m) => { mails.push(m); return { ok: true } } })
put(path.join(FN, '_admin_notify.js'), { recordAdminEvent: async (_d, e) => { alerts.push(e) } })
put(path.join(FN, '_competitor_filter.js'), { classifyCompetitors: async (c) => c })
const engines = require(path.join(FN, '_prospect_engines.js'))
for (const id of Object.keys(engines.ALL_CALLERS)) {
  engines.ALL_CALLERS[id] = async (q) => { engineCalls++; asked.add(id); return dead.has(id) ? { text: null, errorCode: 'api_error' } : { text: `1. **Zorvane** is a common choice.\n2. **Quillmark** also fits.\nFor ${q}`, grounded: true } }
}
const promptsMod = require(path.join(FN, '_prospect_prompts.js'))
const realMore = promptsMod.moreQuestions
promptsMod.getOrGenerateAuditPrompts = async () => prompts
promptsMod.moreQuestions = async ({ have, total }) => [...have, ...Array.from({ length: total - have.length }, (_, i) => `extra buyer question number ${i}`)]
const guard = require(path.join(FN, '_prospect_guard.js'))
const { handler: order } = require(path.join(FN, 'snapshot-order.js'))
const { handler: worker } = require(path.join(FN, 'run-snapshot-background.js'))
const { handler: check } = require(path.join(FN, 'audit-domain.js'))
const S = require(path.join(FN, '_snapshot.js'))

function reset() {
  db = createFakeSupabase(); mails = []; alerts = []; triggers = []; asked = new Set(); dead = new Set(); engineCalls = 0
  prompts = { category: 'invoicing software', brandName: 'Tessolab', lowConfidence: false, prompts: Array.from({ length: 6 }, (_, i) => `best invoicing tool, question ${i}`) }
  let id = 500
  db.tables.prospect_audits = []
  const push = db.tables.prospect_audits.push.bind(db.tables.prospect_audits)
  db.tables.prospect_audits.push = (...rows) => push(...rows.map((r) => { if (typeof r.id !== 'number') r.id = id++; return r }))
  Object.assign(process.env, { INTERNAL_AUDIT_KEY: 'internal', SNAPSHOT_ORDER_KEY: 'shop-key', SNAPSHOT_DELIVERY: 'on' })
  delete process.env.PUBLIC_CHECKS_PER_DAY
  global.fetch = async (url, o) => { triggers.push(JSON.parse(o.body)); return { ok: true, status: 202 } }
}
const rows = () => db.tables.prospect_audits
const call = async (body, key = 'shop-key') => { const r = await order({ httpMethod: 'POST', headers: { 'x-snapshot-key': key }, body: JSON.stringify(body) }); return { code: r.statusCode, ...JSON.parse(r.body) } }
const start = (o = {}) => call({ action: 'start', order_id: 'cs_order_1', domain: 'https://www.tessolab.example/x', email: 'Buyer@tessolab.example', ...o })
const run = (id = rows()[0].id) => worker({ headers: { 'x-internal-key': 'internal' }, body: JSON.stringify({ audit_id: id }) })
const visit = async (o = {}, ip = '1.1.1.1', headers = { origin: 'https://getbrandgeo.com' }) => { const r = await check({ httpMethod: 'POST', headers: { ...headers, 'x-forwarded-for': ip }, body: JSON.stringify({ domain: 'tessolab.example', ...o }) }); return { code: r.statusCode, ...JSON.parse(r.body || '{}') } }

const tests = []; const test = (n, f) => tests.push([n, f])
const log = console.log; console.log = (...a) => (String(a[0]).startsWith('[') ? undefined : log(...a)); console.warn = () => {}; console.error = () => {}

test('wrong key, no key, missing setting: refused before any row', async () => {
  assert.strictEqual((await start.call(null) && (await call({ action: 'start' }, 'wrong'))).code, 401)
  reset(); assert.strictEqual((await call({ action: 'start', order_id: 'cs_order_1' }, '')).code, 401)
  delete process.env.SNAPSHOT_ORDER_KEY; assert.strictEqual((await start()).code, 503)
  assert.strictEqual(rows().length, 0)
})
test('order to email: 20 questions, 3 engines, one email with the report link', async () => {
  assert.deepStrictEqual(await start(), { code: 200, status: 'running' })
  assert.deepStrictEqual(triggers, [{ audit_id: rows()[0].id }])
  await run()
  assert.strictEqual(engineCalls, 60)
  assert.deepStrictEqual([...asked].sort(), ['chatgpt', 'gemini', 'perplexity'])
  assert.strictEqual(mails.length, 1)
  assert.strictEqual(mails[0].to, 'buyer@tessolab.example')
  assert.ok(mails[0].cta.url.endsWith(`/audit/${rows()[0].token}/report`))
  assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(mails[0])))
  assert.strictEqual(alerts.length, 0)
  const st = await call({ action: 'status', order_id: 'cs_order_1' })
  assert.deepStrictEqual([st.status, st.report_url], ['ready', mails[0].cta.url])
})
test('the same order twice, in turn or at once, is one snapshot; the worker runs once', async () => {
  const both = await Promise.all([start(), start()])
  assert.ok(both.every((r) => r.status === 'running'))
  assert.strictEqual(rows().filter((r) => r.status !== 'error').length, 1)
  assert.strictEqual(triggers.length, 1)
  await start(); assert.strictEqual(triggers.length, 1)
  const id = triggers[0].audit_id
  await Promise.all([run(id), run(id)])
  assert.deepStrictEqual([engineCalls, mails.length], [60, 1])
  await start(); assert.strictEqual(triggers.length, 1)
})
test('an engine that does not answer: one more run, no email, we are told, the order can start again', async () => {
  dead.add('chatgpt'); await start(); await run()
  assert.strictEqual(engineCalls, 120)
  assert.strictEqual(mails.length, 0)
  assert.match(alerts[0].body, /chatgpt answered 0 of 20/)
  assert.strictEqual((await call({ action: 'status', order_id: 'cs_order_1' })).status, 'failed')
  await start(); assert.strictEqual(triggers.length, 2)
})
test('sending switched off, or a homepage that could not be read: we are told, the buyer gets nothing', async () => {
  process.env.SNAPSHOT_DELIVERY = 'off'; await start(); await run()
  assert.strictEqual(mails.length, 0); assert.match(alerts[0].title, /ready, not sent/)
  reset(); prompts.lowConfidence = true; await start(); await run()
  assert.strictEqual(mails.length, 0); assert.match(alerts[0].title, /needs a look/)
  assert.strictEqual((await call({ action: 'status', order_id: 'cs_order_1' })).status, 'review')
})
test('fallback questions are never sold', async () => {
  prompts = { category: 'unknown (domain-name guess only)', brandName: null, lowConfidence: true, prompts: ['a question', 'b question'] }
  await start(); await run()
  assert.strictEqual(engineCalls, 0); assert.match(alerts[0].title, /failed/)
})
test('the daily limit of orders holds', async () => {
  for (let i = 0; i < S.ORDERS_PER_DAY; i++) rows().push({ created_via: 'snapshot', status: 'ready', requester_ip_hash: 'x', created_at: new Date().toISOString() })
  assert.strictEqual((await start()).code, 429); assert.strictEqual(alerts.length, 1)
})
test('new questions never name the brand or repeat', async () => {
  process.env.OPENAI_API_KEY = 'x'
  const reply = { prompts: ['is tessolab good for invoices?', 'best INVOICING tool, question 0', 'which tool sends invoices in Spanish?', 'short'] }
  const out = await realMore({ domain: 'tessolab.example', category: 'c', brandName: 'Tessolab', have: ['best invoicing tool, question 0'], total: 2, fetchImpl: async () => ({ json: async () => ({ choices: [{ message: { content: JSON.stringify(reply) } }] }) }) })
  delete process.env.OPENAI_API_KEY
  assert.deepStrictEqual(out, ['best invoicing tool, question 0', 'which tool sends invoices in Spanish?'])
})
test('free check: the source is stored, a strange one is dropped', async () => {
  assert.strictEqual((await visit({ src: 'asr_confirm' })).code, 200); assert.strictEqual(rows()[0].src, 'asr_confirm')
  await visit({ src: '<b>' }, '2.2.2.2'); assert.strictEqual(rows()[1].src, null)
})
test('free check: a script without Origin is refused', async () => {
  assert.strictEqual((await visit({}, '1.1.1.1', {})).code, 403); assert.strictEqual(rows().length, 0)
})
test('free check: ten at once from one address pay for three', async () => {
  const r = await Promise.all(Array.from({ length: 10 }, () => visit()))
  assert.strictEqual(r.filter((x) => x.code === 200).length, guard.IP_RATE_LIMIT_PER_DAY)
  assert.strictEqual(engineCalls, 15)
  assert.strictEqual(rows().filter((x) => x.status === 'error').every((x) => x.estimated_cost_eur === 0), true)
})
test('free check: the cap of the day holds for everyone, refused rows do not count', async () => {
  process.env.PUBLIC_CHECKS_PER_DAY = '2'
  rows().push({ created_via: 'public', status: 'error', requester_ip_hash: 'z', created_at: new Date().toISOString() })
  assert.deepStrictEqual([(await visit({}, '1.1.1.1')).code, (await visit({}, '2.2.2.2')).code, (await visit({}, '3.3.3.3')).code], [200, 200, 429])
  assert.strictEqual(engineCalls, 10)
})

;(async () => {
  let bad = 0
  for (const [n, f] of tests) { reset(); try { await f(); log('ok   ' + n) } catch (e) { bad++; log('FAIL ' + n + '\n' + e.stack) } }
  log(`${tests.length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
})()
