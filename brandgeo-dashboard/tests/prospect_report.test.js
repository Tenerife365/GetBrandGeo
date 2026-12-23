/** prospect_report.test.js - who may make a prospect report, its caps, and the email step. node tests/prospect_report.test.js */
const assert = require('assert')
const path = require('path')
const Module = require('module')
const { pathToFileURL } = require('url')
const { createFakeSupabase } = require('./helpers/fake_supabase_mem.js')

const FN = path.join(__dirname, '..', 'netlify', 'functions')
const put = (f, e) => { const m = new Module(f, null); m.filename = f; m.loaded = true; m.exports = e; require.cache[f] = m }
const H = { 'Content-Type': 'application/json' }
let db, who, mails, calls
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
  db = createFakeSupabase(); mails = []; calls = []
  who = AGENCY
  Object.assign(db.tables, { prospect_audits: [], prospect_leads: [], client_events: [], account_members: [{ account_id: 10, user_id: 'u1', role }], accounts: [{ id: 10, kind, home_client_id: 1 }] })
  process.env.INTERNAL_AUDIT_KEY = 'test-key'
  global.fetch = async (url, o) => { calls.push({ url, headers: o.headers, body: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => ({ token: 'tok-new', status: 'collecting' }) } }
}
const audits = (n, o = {}) => { for (let i = 0; i < n; i++) db.tables.prospect_audits.push({ id: 100 + i, token: 't' + i, domain: `d${i}.example.com`, depth: 'full', status: 'ready', requester_ip_hash: hash, created_at: new Date(Date.now() - 3600e3).toISOString(), ...o }) }
const post = async (body, fn = handler) => { const r = await fn({ httpMethod: 'POST', headers: {}, body: JSON.stringify(body) }); return { code: r.statusCode, ...JSON.parse(r.body || '{}') } }
const start = (domain = 'https://www.New.example.com/page') => post({ action: 'start', domain })

const tests = []
const test = (n, f) => tests.push([n, f])
const quiet = console.error; console.error = () => {}; const log = console.log; console.log = (...a) => (String(a[0]).startsWith('[') ? undefined : log(...a)); console.warn = () => {}

test('an agency owner starts a full audit in the name of the account, never of the person', async () => {
  const r = await start()
  assert.deepStrictEqual([r.code, r.token, r.status, r.reused], [200, 'tok-new', 'collecting', false])
  assert.deepStrictEqual(calls[0].body, { domain: 'new.example.com', depth: 'full', requester: hash })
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
  assert.strictEqual((await start()).token, 'tok-new')
})
test('daily cap: refused at the cap, failed runs do not count', async () => {
  audits(LIMITS.PER_DAY - 1); audits(3, { status: 'error' })
  assert.deepStrictEqual((await post({ action: 'status' })).left_today, 1)
  audits(1)
  assert.strictEqual((await start()).code, 429)
  assert.strictEqual(calls.length, 0)
})
test('a count that cannot be read stops the report', async () => {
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

;(async () => {
  let failed = 0
  for (const [n, f] of tests) { reset(); try { await f() } catch (e) { failed++; log('FAIL', n, e.message) } }
  console.error = quiet
  log(`prospect_report: ${tests.length - failed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
})()
