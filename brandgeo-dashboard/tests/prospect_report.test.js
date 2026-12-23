/** prospect_report.test.js - who may make a prospect report, its caps, and the email step. node tests/prospect_report.test.js */
const assert = require('assert')
const path = require('path')
const Module = require('module')
const { pathToFileURL } = require('url')
const { createFakeSupabase } = require('./helpers/fake_supabase_mem.js')

const FN = path.join(__dirname, '..', 'netlify', 'functions')
const put = (f, e) => { const m = new Module(f, null); m.filename = f; m.loaded = true; m.exports = e; require.cache[f] = m }
const H = { 'Content-Type': 'application/json' }
let db, who, mails, calls, answer
put(path.join(FN, '_auth.js'), {
  requireAuth: async () => (who ? { user: { id: who.id }, profile: { role: who.role, client_id: who.client_id ?? null }, supabase: db, headers: H } : { response: { statusCode: 401, headers: H, body: '{}' } }),
  assertClientAccess: async (a, id) => (a.profile.role === 'admin' || id === who.client_id ? { ok: true } : { ok: false, response: { statusCode: 403, headers: H, body: '{}' } }),
})
put(path.join(FN, '_hubspot.js'), { pushLeadToHubSpot: async () => ({ synced: false, reason: 'not_configured' }) })
put(path.join(FN, '_email.js'), { APP_URL: 'https://app.getbrandgeo.com', sendBrandedEmail: async (m) => { mails.push(m); return { ok: true } } })
put(require.resolve('@supabase/supabase-js', { paths: [FN] }), { createClient: () => db })
const { handler, LIMITS } = require(path.join(FN, 'prospect-report.js'))
const unlock = require(path.join(FN, 'unlock-audit-report.js')).handler
const { hashRequester } = require(path.join(FN, '_prospect_guard.js'))

const AGENCY = { id: 'u1', role: 'viewer', client_id: 1 }
const hash = hashRequester('account:10')
function reset(kind = 'agency', role = 'owner') {
  db = createFakeSupabase(); mails = []; calls = []; answer = null; let id = 900
  db.tables.prospect_audits = []
  who = AGENCY
  Object.assign(db.tables, { prospect_audits: [], prospect_leads: [], client_events: [], account_members: [{ account_id: 10, user_id: 'u1', role }], accounts: [{ id: 10, kind, home_client_id: 1 }] })
  process.env.INTERNAL_AUDIT_KEY = 'test-key'
  const push = db.tables.prospect_audits.push.bind(db.tables.prospect_audits)
  db.tables.prospect_audits.push = (...rows) => push(...rows.map((r) => { if (r.id === undefined || r.id === null) r.id = id++; return r }))
  global.fetch = async (url, o) => { calls.push({ url, headers: o.headers, signal: o.signal, body: JSON.parse(o.body) }); await new Promise((r) => setTimeout(r, 5)); return answer || { ok: true, status: 200, json: async () => ({ token: 'tok-new', status: 'collecting' }) } }
}
const audits = (n, o = {}) => { for (let i = 0; i < n; i++) db.tables.prospect_audits.push({ id: 100 + i, token: 't' + i, domain: `d${i}.example.com`, depth: 'full', status: 'ready', requester_ip_hash: hash, created_at: new Date(Date.now() - 3600e3).toISOString(), ...o }) }
const post = async (body, fn = handler) => { const r = await fn({ httpMethod: 'POST', headers: {}, body: JSON.stringify(body) }); return { code: r.statusCode, ...JSON.parse(r.body || '{}') } }
const start = (domain = 'https://www.New.example.com/page') => post({ action: 'start', domain })

const tests = []
const test = (n, f) => tests.push([n, f])
const quiet = console.error; console.error = () => {}; const log = console.log; console.log = (...a) => (String(a[0]).startsWith('[') ? undefined : log(...a)); console.warn = () => {}

test('an agency owner starts a full audit in the name of the account, never of the person', async () => {
  const r = await start()
  assert.deepStrictEqual([r.code, r.status, r.reused], [200, 'collecting', false])
  const row = db.tables.prospect_audits[0]
  assert.deepStrictEqual(calls[0].body, { domain: 'new.example.com', depth: 'full', requester: hash, audit_id: row.id })
  assert.deepStrictEqual([row.token, row.requester_ip_hash, row.unlocked, row.estimated_cost_eur > 1], [r.token, hash, true, true])
  assert.ok(calls[0].signal)
  assert.strictEqual(calls[0].headers['X-Internal-Key'], 'test-key')
})
test('a direct account, a member without the role and a stranger are refused before any cost', async () => {
  reset('direct'); assert.strictEqual((await start()).code, 403)
  reset('agency', 'guest'); assert.strictEqual((await start()).code, 403)
  reset(); db.tables.account_members = []; assert.strictEqual((await start()).code, 403)
  who = null; assert.strictEqual((await start()).code, 401)
  assert.strictEqual(calls.length, 0)
})
test('an admin may, without an account', async () => {
  who = { id: 'a1', role: 'admin' }
  assert.strictEqual((await start()).code, 200)
  assert.strictEqual(calls[0].body.requester, hashRequester('admin'))
})
test('the same website within 7 days is the same report', async () => {
  audits(1, { domain: 'new.example.com', token: 'old' })
  assert.deepStrictEqual(await start(), { code: 200, token: 'old', status: 'ready', reused: true })
  assert.strictEqual(calls.length, 0)
})
test('a report of another account, a failed one and an old one are not reused', async () => {
  audits(1, { domain: 'new.example.com', requester_ip_hash: 'x'.repeat(64) })
  audits(1, { domain: 'new.example.com', status: 'error' })
  audits(1, { domain: 'new.example.com', created_at: new Date(Date.now() - 8 * 864e5).toISOString() })
  assert.strictEqual((await start()).reused, false)
})
test('a second press while it runs gets the same run; a stuck run is started again', async () => {
  audits(1, { domain: 'new.example.com', token: 'run', status: 'collecting', created_at: new Date(Date.now() - 60e3).toISOString() })
  assert.deepStrictEqual(await start(), { code: 200, token: 'run', status: 'collecting', reused: true })
  db.tables.prospect_audits[0].created_at = new Date(Date.now() - 20 * 60e3).toISOString()
  assert.strictEqual((await start()).reused, false)
})
test('daily cap: refused at the cap, failed runs do not count', async () => {
  audits(LIMITS.PER_DAY - 1); audits(3, { status: 'error' })
  assert.deepStrictEqual((await post({ action: 'status' })).left_today, 1)
  audits(1)
  assert.strictEqual((await start()).code, 429)
  assert.strictEqual(calls.length, 0)
})
test('twenty presses at once never start more than the cap', async () => {
  const r = await Promise.all(Array.from({ length: 20 }, (_, i) => start(`many${i}.example.com`)))
  assert.ok(calls.length <= LIMITS.PER_DAY, String(calls.length))
  assert.ok(r.every((x) => x.code === 200 || x.code === 429))
  assert.strictEqual(db.tables.prospect_audits.filter((a) => a.status !== 'error').length, calls.length)
})
test('the same website pressed three times at once is one report', async () => {
  const r = await Promise.all([start(), start(), start()])
  assert.strictEqual(calls.length, 1)
  assert.strictEqual(new Set(r.map((x) => x.token)).size, 1)
})
test('a refused run gives its place and its cost back, and says nothing about money', async () => {
  answer = { ok: false, status: 429, json: async () => ({}) }
  const r = await start()
  assert.deepStrictEqual([r.code, r.error], [429, 'Reports are not available right now. Please try again later.'])
  assert.deepStrictEqual(db.tables.prospect_audits.map((a) => [a.status, a.estimated_cost_eur]), [['error', 0]])
  assert.strictEqual((await post({ action: 'status' })).left_today, LIMITS.PER_DAY)
})
test('no answer in time: the report goes on under the same link', async () => {
  global.fetch = async () => { throw new Error('aborted') }
  const r = await start()
  assert.deepStrictEqual([r.code, r.status, r.token], [200, 'collecting', db.tables.prospect_audits[0].token])
})
test('at the cap a report that exists still opens', async () => {
  audits(LIMITS.PER_DAY)
  assert.deepStrictEqual((await start('d0.example.com')).reused, true)
})
test('a run without a result after ten minutes is a failed one', async () => {
  const { handler: read } = require(path.join(FN, 'get-audit-report.js'))
  const get = async () => JSON.parse((await read({ httpMethod: 'GET', headers: {}, queryStringParameters: { token: 't0' } })).body)
  audits(1, { status: 'collecting', created_at: new Date().toISOString() })
  assert.strictEqual((await get()).status, 'collecting')
  db.tables.prospect_audits[0].created_at = new Date(Date.now() - 11 * 60e3).toISOString()
  assert.strictEqual((await get()).status, 'error')
  Object.assign(db.tables.prospect_audits[0], { status: 'error', error_message: 'TypeError: x is not a function' })
  assert.strictEqual((await get()).error_message, 'This check could not finish. Please run it again.')
})
test('a table that cannot be read stops the report', async () => {
  const from = db.from.bind(db)
  db.from = (t) => { if (t !== 'prospect_audits') return from(t); throw new Error('down') }
  assert.strictEqual((await start()).code, 500)
  assert.strictEqual(calls.length, 0)
})
test('bad domain, unknown action and a missing key', async () => {
  assert.strictEqual((await start('not a domain')).code, 400)
  assert.strictEqual((await post({ action: 'x' })).code, 400)
  delete process.env.INTERNAL_AUDIT_KEY
  assert.strictEqual((await start()).code, 503)
})
test('a saved PDF is counted under a brand the login can open', async () => {
  await post({ action: 'downloaded', kind: 'prospect' })
  assert.deepStrictEqual(db.tables.client_events.map(e => [e.client_id, e.type, e.meta.kind]), [[1, 'agency_pdf_downloaded', 'prospect']])
  assert.strictEqual((await post({ action: 'downloaded', kind: 'client', client_id: 2 })).code, 403)
})

// The email step of the free check
const locked = (o = {}) => { db.tables.prospect_audits.push({ id: 5, token: 'tk', domain: 'new.example.com', status: 'ready', unlocked: false, email: null, email_captured_at: null, ...o }) }
const send = (email = 'Pat@Example.com ') => post({ token: 'tk', email }, unlock)
test('email step: stored once, opened, and no email while the switch is off', async () => {
  delete process.env.AUDIT_REPORT_EMAIL; locked()
  assert.deepStrictEqual(await send(), { code: 200, ok: true, token: 'tk', emailed: false })
  const a = db.tables.prospect_audits[0]
  assert.deepStrictEqual([a.unlocked, a.email, !!a.email_captured_at], [true, 'pat@example.com', true])
  assert.deepStrictEqual(db.tables.prospect_leads.map(l => [l.audit_id, l.email]), [[5, 'pat@example.com']])
  await send(); assert.strictEqual(db.tables.prospect_leads.length, 1)
  assert.strictEqual(mails.length, 0)
})
test('email step: with the switch on, one email per check whatever is typed next', async () => {
  process.env.AUDIT_REPORT_EMAIL = 'on'; locked()
  assert.strictEqual((await send()).emailed, true)
  assert.strictEqual((await send('other@example.com')).emailed, false)
  assert.deepStrictEqual(mails.map(m => m.to), ['pat@example.com'])
  assert.strictEqual(db.tables.prospect_audits[0].email, 'pat@example.com')
  assert.strictEqual(mails[0].cta.url, 'https://app.getbrandgeo.com/audit/tk')
  delete process.env.AUDIT_REPORT_EMAIL
})
test('email step: a bad address and a filled trap store nothing', async () => {
  locked()
  assert.strictEqual((await send('nope')).code, 400)
  await post({ token: 'tk', email: 'a@b.co', honeypot: 'x' }, unlock)
  assert.strictEqual(db.tables.prospect_audits[0].unlocked, false)
})

// The founder's batch script
test('batch script: reads the list, names files Windows accepts', async () => {
  const B = await import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', 'prospect_pdfs.mjs')).href)
  assert.deepStrictEqual(B.readList('\uFEFFDomain,Agency\r\nhttps://www.A.example.com/x,"North, South ""SEO"""\r\n\r\n'), [{ domain: 'a.example.com', agency: 'North, South "SEO"' }])
  assert.throws(() => B.readList('site,agency\na.example.com,X'), /domain,agency/)
  assert.throws(() => B.readList('domain,agency\na.example.com,'), /Line 2/)
  assert.strictEqual(B.fileName({ domain: 'a.example.com', agency: 'A/B: "SEO"' }), 'A B SEO - a.example.com.pdf')
})
test('batch script: questions nobody checked, or that name the brand, are refused', async () => {
  const { readQuestions: q } = await import(pathToFileURL(path.join(__dirname, '..', '..', 'scripts', 'prospect_pdfs.mjs')).href)
  const ten = Array.from({ length: 10 }, (_, i) => `Which supplier fits case ${i}?`)
  assert.deepStrictEqual(q(`\uFEFF# checked 5 January\r\n${ten.join('\r\n')}\r\n\r\n# a note`, 'acme.example.com'), ten)
  assert.throws(() => q(ten.join('\n'), 'acme.example.com'), /not "# checked"/)
  assert.throws(() => q(`# checked\n${ten.join('\n')}\nWhich supplier is eleventh?`, 'acme.example.com'), /found 11/)
  assert.throws(() => q(`# checked\n${ten[0]}\n${ten[0].toUpperCase()}`, 'acme.example.com'), /twice/)
  assert.throws(() => q('# checked\nIs A.C.M.E. any good for me?', 'acme.example.com'), /names the brand/)
  assert.throws(() => q('# checked\nshort', 'acme.example.com'), /8 to 300/)
})
test('own questions: only for the internal key and a full report, asked as written', async () => {
  const audit = require(path.join(FN, 'audit-domain.js')).handler
  const run = async (body, key = 'test-key') => { const r = await audit({ httpMethod: 'POST', headers: key ? { 'x-internal-key': key, origin: 'https://getbrandgeo.com' } : { origin: 'https://getbrandgeo.com' }, body: JSON.stringify({ domain: 'acme.example.com', depth: 'full', ...body }) }); return r }
  const mine = ['Which supplier fits a small shop?', 'Who repairs  bikes on Sunday?']
  global.fetch = async (url, o) => { calls.push({ url: String(url), body: o && o.body }); return { ok: false, status: 503, headers: { get: () => '' }, text: async () => '', json: async () => ({}) } }
  for (const bad of [[], 'text', ['short'], [mine[0], mine[0]], Array.from({ length: 11 }, (_, i) => `Which supplier fits case ${i}?`), [mine[0], 7]]) assert.strictEqual((await run({ questions: bad })).statusCode, 400)
  assert.strictEqual((await run({ questions: mine, depth: 'screening' })).statusCode, 400)
  assert.strictEqual(db.tables.prospect_audits.length, 0)
  const done = await run({ questions: mine })
  assert.deepStrictEqual([done.statusCode, JSON.parse(done.body).own_questions], [200, 2])
  const row = db.tables.prospect_audits[0]
  assert.deepStrictEqual(row.generated_prompts, [{ id: 0, text: mine[0] }, { id: 1, text: 'Who repairs bikes on Sunday?' }])
  assert.strictEqual(row.depth, 'full')
  assert.ok(calls.some((c) => /run-full-audit-background/.test(c.url)))
})

;(async () => {
  let failed = 0
  for (const [n, f] of tests) { reset(); try { await f() } catch (e) { failed++; log('FAIL', n, e.message) } }
  console.error = quiet
  log(`prospect_report: ${tests.length - failed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
})()
