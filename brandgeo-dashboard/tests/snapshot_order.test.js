/** snapshot_order.test.js - the paid snapshot, from the shop's call to the email, and the caps of the free check. node tests/snapshot_order.test.js */
const assert = require('assert')
const path = require('path')
const Module = require('module')
const { createFakeSupabase } = require('./helpers/fake_supabase_mem.js')

const FN = path.join(__dirname, '..', 'netlify', 'functions')
const put = (f, e) => { const m = new Module(f, null); m.filename = f; m.loaded = true; m.exports = e; require.cache[f] = m }
let onEngine, db, mails, alerts, triggers, asked, dead, prompts, engineCalls
put(require.resolve('@supabase/supabase-js', { paths: [FN] }), { createClient: () => db })
put(path.join(FN, '_email.js'), { APP_URL: 'https://app.getbrandgeo.com', sendBrandedEmail: async (m) => { mails.push(m); return { ok: true } } })
put(path.join(FN, '_admin_notify.js'), { recordAdminEvent: async (_d, e) => { alerts.push(e) } })
put(path.join(FN, '_competitor_filter.js'), { classifyCompetitors: async (c) => c })
const engines = require(path.join(FN, '_prospect_engines.js'))
for (const id of Object.keys(engines.ALL_CALLERS)) {
  engines.ALL_CALLERS[id] = async (q) => { engineCalls++; asked.add(id); if (onEngine) await onEngine(engineCalls); return dead.has(id) ? { text: null, errorCode: 'api_error' } : { text: `1. **Zorvane** is a common choice.\n2. **Quillmark** also fits.\nFor ${q}`, grounded: true } }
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
const report = require(path.join(FN, 'get-audit-report.js')).handler
const unlock = require(path.join(FN, 'unlock-audit-report.js')).handler

function reset() {
  db = createFakeSupabase(); mails = []; alerts = []; triggers = []; asked = new Set(); dead = new Set(); engineCalls = 0
  prompts = { category: 'invoicing software', brandName: 'Tessolab', lowConfidence: false, prompts: Array.from({ length: 6 }, (_, i) => `best invoicing tool, question ${i}`) }
  db.extraUnique = { prospect_audits: [{ cols: ['requester_ip_hash'], where: (x) => x.created_via === 'snapshot' && ['running', 'review', 'ready'].includes(x.snapshot_state) }] }
  onEngine = null; let id = 500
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

const realFetch = global.fetch
const tests = []; const test = (n, f) => tests.push([n, f])
const log = console.log; console.log = (...a) => (String(a[0]).startsWith('[') ? undefined : log(...a)); console.warn = () => {}; console.error = () => {}

test('wrong key, no key, missing setting: refused before any row', async () => {
  assert.strictEqual((await start.call(null) && (await call({ action: 'start' }, 'wrong'))).code, 401)
  reset(); assert.strictEqual((await call({ action: 'start', order_id: 'cs_order_1' }, '')).code, 401)
  delete process.env.SNAPSHOT_ORDER_KEY; assert.strictEqual((await start()).code, 503)
  assert.strictEqual(rows().length, 0)
})
test('order to email: 20 questions, 3 engines, one email with the report link', async () => {
  assert.deepStrictEqual(await start(), { code: 200, status: 'running', domain: 'tessolab.example' })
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
  assert.strictEqual(rows().length, 1)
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
  reset(); delete process.env.SNAPSHOT_DELIVERY; await start(); await run()
  assert.strictEqual(mails.length, 0); assert.match(alerts[0].body, /does not reach the live app/)
  reset(); process.env.SNAPSHOT_DELIVERY = ' On '; await start(); await run(); assert.strictEqual(mails.length, 1)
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
  for (let i = 0; i < 40; i++) rows().push({ created_via: 'snapshot', snapshot_state: 'failed', requester_ip_hash: 'one', created_at: new Date().toISOString() })
  assert.strictEqual((await start()).code, 200, 'one failing order never blocks another buyer')
  reset()
  for (let i = 0; i < S.ORDERS_PER_DAY; i++) rows().push({ created_via: 'snapshot', snapshot_state: 'ready', requester_ip_hash: 'x' + i, created_at: new Date().toISOString() })
  assert.strictEqual((await start()).code, 429); assert.strictEqual(alerts.length, 1)
})
test('a repeat between the two tries starts nothing and reads as running', async () => {
  dead.add('chatgpt'); await start()
  const seen = []
  onEngine = async (n) => { if (n === 61) { dead.clear(); seen.push((await call({ action: 'status', order_id: 'cs_order_1' })).status, (await start()).status) } }
  await run()
  assert.deepStrictEqual(seen, ['running', 'running'])
  assert.deepStrictEqual([rows().length, engineCalls, mails.length], [1, 120, 1])
})
test('a wrong website: start says 409, replace ends the old one and sends only the new one', async () => {
  await start({ domain: 'tesolab.example' })
  const old = rows()[0].id
  assert.deepStrictEqual([(await start()).code, (await start()).domain], [409, 'tesolab.example'])
  assert.strictEqual((await start({ action: 'replace' })).domain, 'tessolab.example')
  await run(old); assert.strictEqual(engineCalls, 0)
  await run(rows()[1].id)
  assert.deepStrictEqual([mails.length, /tessolab\.example/.test(mails[0].subject)], [1, true])
})
test('refund: before, during and after the run nothing more is sent and the link closes', async () => {
  await start(); await call({ action: 'cancel', order_id: 'cs_order_1' }); await run()
  assert.deepStrictEqual([engineCalls, mails.length], [0, 0])
  assert.strictEqual((await start()).code, 409)
  reset(); await start()
  onEngine = async (n) => { if (n === 5) await call({ action: 'cancel', order_id: 'cs_order_1' }) }
  await run(); assert.strictEqual(mails.length, 0)
  reset(); await start(); await run()
  const get = async () => (await report({ httpMethod: 'GET', headers: {}, queryStringParameters: { token: rows()[0].token } }))
  const open = await get()
  assert.strictEqual(open.statusCode, 200); assert.ok(!/buyer@/.test(open.body))
  await call({ action: 'cancel', order_id: 'cs_order_1' })
  assert.strictEqual((await get()).statusCode, 404)
})
test('a report in review: the link comes to us only, sent after a person approves', async () => {
  prompts.lowConfidence = true; await start(); await run()
  const body = JSON.parse((await report({ httpMethod: 'GET', headers: {}, queryStringParameters: { token: rows()[0].token } })).body)
  assert.strictEqual(body.status, 'ready')
  assert.ok(alerts[0].body.includes(rows()[0].token), 'we get the link')
  assert.strictEqual((await call({ action: 'status', order_id: 'cs_order_1' })).report_url, undefined, 'the shop does not')
  assert.strictEqual((await call({ action: 'approve', order_id: 'cs_order_1' })).status, 'ready')
  await call({ action: 'approve', order_id: 'cs_order_1' })
  assert.strictEqual(mails.length, 1)
})
test('a dead worker is found by the hourly job, told once, and the order starts again', async () => {
  await start(); rows()[0].created_at = new Date(Date.now() - 21 * 60e3).toISOString()
  await S.reportStuckSnapshots(db); await S.reportStuckSnapshots(db)
  assert.strictEqual(alerts.length, 1); assert.match(alerts[0].title, /stopped/)
  await start(); assert.strictEqual(triggers.length, 2)
})
test('a database error at the claim is told, not swallowed', async () => {
  await start(); db.faults.push({ table: 'prospect_audits', op: 'update', times: 1, error: { message: 'down' } })
  await run(); assert.strictEqual(alerts.length, 1); assert.strictEqual(rows()[0].snapshot_state, 'failed')
})
test('the same replace again starts nothing, and keeps the address of the order', async () => {
  await start({ domain: 'tesolab.example' })
  const fix = () => call({ action: 'replace', order_id: 'cs_order_1', domain: 'tessolab.example' })
  await fix(); await fix()
  assert.strictEqual(rows().length, 2)
  await run(rows()[1].id); await fix()
  assert.deepStrictEqual([rows().length, mails.length, mails[0].to], [2, 1, 'buyer@tessolab.example'])
})
test('a refund before the start, or at the same moment as a correction, wins', async () => {
  assert.strictEqual((await call({ action: 'cancel', order_id: 'cs_order_1' })).status, 'cancelled')
  assert.strictEqual((await start()).code, 409); assert.strictEqual(triggers.length, 0)
  for (let gap = 0; gap < 12; gap++) {
    reset(); await start({ domain: 'tesolab.example' }); triggers.length = 0
    const late = async () => { for (let i = 0; i < gap; i++) await null; return call({ action: 'cancel', order_id: 'cs_order_1' }) }
    await Promise.all([start({ action: 'replace' }), late()])
    for (const t of triggers) await run(t.audit_id)
    assert.strictEqual(mails.length, 0, `gap ${gap}`)
    assert.ok(rows().every((x) => x.snapshot_state === 'cancelled'), `gap ${gap}`)
  }
})
test('a dead run is told also when the shop asks first', async () => {
  await start(); rows()[0].created_at = new Date(Date.now() - 21 * 60e3).toISOString()
  assert.strictEqual((await call({ action: 'status', order_id: 'cs_order_1' })).status, 'failed')
  await S.reportStuckSnapshots(db); assert.strictEqual(alerts.length, 1)
})
test('one IPv6 line is one visitor, however it is written', async () => {
  assert.strictEqual(guard.networkOf('2a01:4f8::1'), guard.networkOf('2a01:04f8:0:0:9:8:7:6'))
  assert.notStrictEqual(guard.networkOf('2a01:4f8:0:1::1'), guard.networkOf('2a01:4f8::1'))
  assert.strictEqual(guard.networkOf('1.2.3.4'), '1.2.3.4')
})
test('one order stops after three failures', async () => {
  dead.add('gemini')
  for (let i = 0; i < 3; i++) { await start(); await run(rows()[i].id) }
  assert.strictEqual((await start()).code, 429)
})
test('without an email nothing is sent, we get the link', async () => {
  await start({ email: undefined }); await run()
  assert.strictEqual(mails.length, 0); assert.match(alerts[0].body, /without an email address.*\/report/)
})
test('websites as buyers type them; addresses and internal names are refused and told', async () => {
  const { hostOf } = require(path.join(FN, 'snapshot-order.js'))
  assert.deepStrictEqual(['tessolab.com?utm=1', 'tessolab.com:443', 'https://WWW.tessolab.com./a', 'm\u00fcller.de'].map(hostOf), ['tessolab.com', 'tessolab.com', 'tessolab.com', 'xn--mller-kva.de'])
  assert.deepStrictEqual(['169.254.169.254', '127.0.0.1', 'foo.internal', 'localhost', 'a@b.com', '2130706433', ''].map(hostOf), Array(7).fill(null))
  assert.strictEqual((await start({ domain: '10.0.0.5' })).code, 400); assert.strictEqual(alerts.length, 1)
})
test('nobody becomes a lead through the link of a paid report', async () => {
  await start(); await run(); db.tables.prospect_leads = []
  await unlock({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ token: rows()[0].token, email: 'x@evil.example' }) })
  assert.strictEqual(db.tables.prospect_leads.length, 0); assert.strictEqual(rows()[0].email, 'buyer@tessolab.example')
})
test('paid snapshots do not use up the budget of the free check, nor refused checks its hour', async () => {
  for (let i = 0; i < 120; i++) rows().push({ created_via: 'snapshot', snapshot_state: 'ready', requester_ip_hash: 's' + i, estimated_cost_eur: 2.4, created_at: new Date().toISOString() }, { created_via: 'public', status: 'error', requester_ip_hash: 'burst', estimated_cost_eur: 0, created_at: new Date().toISOString() })
  assert.strictEqual((await visit()).code, 200)
})
test('a homepage on a private address or one that never ends is not read', async () => {
  const dns = require('dns'), real = dns.promises.lookup, http = require('http')
  let asked = 0; global.fetch = async () => { asked++; return { ok: true, status: 200, text: async () => '<title>x</title>' } }
  dns.promises.lookup = async () => [{ address: '10.0.0.5' }]
  assert.strictEqual(await promptsMod.fetchHomepageSignal('inside.example'), null); assert.strictEqual(asked, 0)
  dns.promises.lookup = async () => [{ address: '93.184.216.34' }]
  const srv = http.createServer((_q, res) => { res.writeHead(200); const t = setInterval(() => res.write('a'), 50); res.on('close', () => clearInterval(t)) })
  await new Promise((ok) => srv.listen(0, ok))
  global.fetch = (_u, o) => realFetch(`http://127.0.0.1:${srv.address().port}/`, o)
  const t0 = Date.now(); assert.strictEqual(await promptsMod.fetchHomepageSignal('drip.example'), null)
  assert.ok(Date.now() - t0 < 14000)
  dns.promises.lookup = () => new Promise((ok) => setTimeout(() => ok([{ address: '93.184.216.34' }]), 20000).unref())
  const keep = setInterval(() => {}, 1000), t1 = Date.now()
  assert.strictEqual(await promptsMod.fetchHomepageSignal('slowdns.example'), null)
  assert.ok(Date.now() - t1 < 14000, 'DNS is on the same clock'); clearInterval(keep); srv.closeAllConnections(); srv.close(); dns.promises.lookup = real
})
test('new questions never name the brand or repeat', async () => {
  process.env.OPENAI_API_KEY = 'x'
  const reply = { prompts: ['is tessolab good for invoices?', 'best INVOICING tool, question 0', 'which tool sends invoices in Spanish?', 'short'] }
  const out = await realMore({ domain: 'tessolab.example', category: 'c', brandName: 'Tessolab', have: ['best invoicing tool, question 0'], total: 2, fetchImpl: async () => ({ json: async () => ({ choices: [{ message: { content: JSON.stringify(reply) } }] }) }) })
  const pay = await realMore({ domain: 'payroll.example', category: 'payroll software', brandName: 'Payroll', have: [], total: 1, fetchImpl: async () => ({ json: async () => ({ choices: [{ message: { content: '{"prompts":["best payroll software for ten people"]}' } }] }) }) })
  assert.strictEqual(pay.length, 1, 'a category word is not a brand')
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
