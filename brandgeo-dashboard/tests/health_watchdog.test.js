/**
 * health_watchdog.test.js - when the daily check speaks, what it says, and that
 * it sends nothing until an address is set.
 * Run from brandgeo-dashboard/: node tests/health_watchdog.test.js
 */
const assert = require('assert')
const path = require('path')
const W = require(path.join(__dirname, '..', 'netlify', 'functions', 'health-watchdog.js'))
const { judge, compose } = W._test

const NOW = Date.parse('2026-12-10T07:30:00.000Z')
const ago = (h) => new Date(NOW - h * 3600000).toISOString()
const eng = (engine, asked, answered, over = {}) => ({ engine, asked, answered, badRuns: 0, code: null, ...over })
const keys = (engines, sync = null) => judge(engines, sync).problems.map((p) => p.key)

const tests = []
const check = (name, fn) => tests.push([name, fn])

check('95 percent is fine, below it is not, and a handful of checks proves nothing', () => {
  assert.deepStrictEqual(keys([eng('grok', 100, 95)]), [])
  assert.deepStrictEqual(keys([eng('grok', 100, 94)]), ['low:grok'])
  assert.deepStrictEqual(keys([eng('grok', 5, 4)]), [])
  assert.strictEqual(judge([eng('grok', 1000, 949)], null).rate, 94.9)
  assert.strictEqual(judge([eng('grok', 0, 0)], null).rate, null)
})

check('an engine is named after more than 3 silent runs, not after 3, however few checks it had', () => {
  assert.deepStrictEqual(keys([eng('claude', 3, 0, { badRuns: 3 })]), [])
  assert.deepStrictEqual(keys([eng('claude', 3, 0, { badRuns: 4 })]), ['stopped:claude'])
})

check('many small shortfalls that no engine explains are still reported', () => {
  assert.deepStrictEqual(keys([eng('grok', 9, 6), eng('claude', 9, 8)]), ['low:all'])
})

check('the email says what is wrong and where to fix it, without dashes', () => {
  const m = compose(judge([eng('chatgpt', 40, 0, { badRuns: 6, code: 'quota_exceeded' }), eng('gemini', 40, 40)], { code: 'gsc-sync_silent' }))
  assert.strictEqual(m.subject, 'BrandGEO: 2 things need you today')
  assert.match(m.bullets[0], /ChatGPT answered 0 of 40 checks.*prepaid balance at OpenAI is empty.*Top up at platform\.openai\.com/)
  assert.match(m.bullets[1], /Search Console sync did not run/)
  assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(m)))
})

// ── the handler ─────────────────────────────────────────────────────────────
function fakeDb({ results = [row('gemini', 9, 30, 'ok')], queue = [], jobs, connections = [{ status: 'active' }], fail = false } = {}) {
  const tables = {
    ai_results: results, collection_jobs: queue, gsc_connections: connections,
    job_runs: jobs || [{ job: 'gsc-sync', ok: true, ran_at: ago(0.5), detail: {} }, { job: 'gsc-sync-worker', ok: true, ran_at: ago(0.5), detail: { errors: {} } }],
  }
  const db = { written: [] }
  db.from = (t) => {
    let rows = tables[t].slice(); let head = false; let max = Infinity
    const q = {
      select: (_c, o) => { head = !!(o && o.head); return q }, eq: (c, v) => { rows = rows.filter((r) => r[c] === v); return q }, neq: (c, v) => { rows = rows.filter((r) => r[c] !== v); return q },
      lt: (c, v) => { rows = rows.filter((r) => r[c] < v); return q },
      gte: (c, v) => { rows = rows.filter((r) => r[c] >= v); return q }, order: (c) => { rows.sort((a, b) => (a[c] < b[c] ? 1 : -1)); return q }, limit: (n) => { max = n; return q },
      insert: async (r) => { db.written.push(r); return { error: null } },
      then: (res, rej) => Promise.resolve(fail ? { data: null, error: { message: 'secret text' } } : { data: head ? null : rows.slice(0, max), count: rows.length, error: null }).then(res, rej),
    }
    return q
  }
  return db
}
const row = (llm, run_id, h, status, error_code = null) => ({ llm, run_id, checked_at: ago(h), status, error_code })
// Four runs of ChatGPT without an answer while Gemini is well: 20 November.
const outage = [1, 2, 3, 4].flatMap((run) => Array.from({ length: 12 }, () => [row('chatgpt', run, run * 5, 'error', 'quota_exceeded'), row('gemini', run, run * 5, 'ok')]).flat())
process.env.CRON_SECRET = 'cron-test'
const call = async (db, { body = {}, key = 'cron-test', send } = {}) => {
  const sent = []
  const res = await W._run({ httpMethod: 'POST', headers: { 'x-cron-key': key }, body: JSON.stringify(body) }, { db, now: () => NOW, send: send || (async (m) => { sent.push(m); return { ok: true } }) })
  return { code: res.statusCode, ...JSON.parse(res.body), mails: sent }
}

check('without an address nothing is sent; the email is shown and the run is recorded as dry', async () => {
  delete process.env.HEALTH_WATCHDOG_TO
  const db = fakeDb({ results: outage })
  const r = await call(db)
  assert.deepStrictEqual([r.code, r.dry_run, r.problems, r.mails.length], [200, true, ['stopped:chatgpt'], 0])
  assert.match(r.email.bullets[0], /prepaid balance at OpenAI/)
  assert.deepStrictEqual([db.written.length, db.written[0].ok, db.written[0].detail.dry_run], [1, true, true])
})

check('with an address one email goes out; a good day is silent; dry_run never sends or writes', async () => {
  process.env.HEALTH_WATCHDOG_TO = 'founder@example.com'
  const bad = await call(fakeDb({ results: outage }))
  assert.deepStrictEqual([bad.sent, bad.mails.length, bad.mails[0].to], [true, 1, 'founder@example.com'])
  const well = await call(fakeDb({ results: outage.filter((r) => r.llm === 'gemini') }))
  assert.deepStrictEqual([well.sent, well.mails.length, well.problems], [false, 0, []])
  const db = fakeDb({ results: outage }); const dry = await call(db, { body: { dry_run: true } })
  assert.deepStrictEqual([dry.mails.length, db.written.length], [0, 0])
})

check('the job row never holds the address, and a refused email or a failed read marks the run failed', async () => {
  const db = fakeDb({ results: outage })
  await call(db, { send: async () => ({ ok: false, status: 403, error: 'founder@example.com is blocked' }) })
  assert.deepStrictEqual([db.written[0].ok, db.written[0].detail.error], [false, 'send_failed'])
  assert.ok(!JSON.stringify(db.written).includes('example.com'))
  const broken = await call(fakeDb({ fail: true }))
  assert.deepStrictEqual([broken.code, broken.error], [500, 'read_failed'])
})

check('Search Console: old, failed, partly failed or lost access is a problem; no connection is not', async () => {
  const jobs = (over) => [{ job: 'gsc-sync', ok: true, ran_at: ago(0.5), detail: {} }, { job: 'gsc-sync-worker', ok: true, ran_at: ago(0.5), detail: {}, ...over }]
  const got = async (o) => (await call(fakeDb(o), { body: { dry_run: true } })).problems
  assert.deepStrictEqual(await got({ jobs: jobs({ ran_at: ago(27) }) }), ['gsc:gsc-sync-worker_silent'])
  assert.deepStrictEqual(await got({ jobs: jobs({ ok: false }) }), ['gsc:gsc-sync-worker_failed'])
  assert.deepStrictEqual(await got({ jobs: jobs({ detail: { errors: { access_lost: 1 } } }) }), ['gsc:gsc-sync-worker_failed'])
  assert.deepStrictEqual(await got({ connections: [{ status: 'error' }] }), ['gsc:connection_error'])
  assert.deepStrictEqual(await got({ connections: [], jobs: [] }), [])
})

check('a queue that stands still is a problem, a quiet day is not', async () => {
  const got = async (o) => (await call(fakeDb(o), { body: { dry_run: true } })).problems
  assert.deepStrictEqual(await got({}), [])
  assert.deepStrictEqual(await got({ queue: [{ status: 'pending', scheduled_for: ago(2) }, { status: 'done', scheduled_for: ago(9) }, { status: 'pending', scheduled_for: ago(-5) }] }), [])
  assert.deepStrictEqual(await got({ queue: [{ status: 'pending', scheduled_for: ago(4) }] }), ['queue:overdue'])
  assert.deepStrictEqual(await got({ results: [row('gemini', 1, 80, 'ok')] }), ['queue:silent'])
})

check('only the scheduler may call it', async () => {
  assert.strictEqual((await call(fakeDb(), { key: 'wrong' })).code, 401)
})

;(async () => {
  const log = console.log; let failed = 0
  for (const [name, fn] of tests) {
    console.error = () => {}
    try { await fn(); log(`  ok   ${name}`) } catch (e) { failed++; log(`  FAIL ${name}\n       ${e && e.stack}`) }
  }
  log(`\n${tests.length - failed} of ${tests.length} checks passed`)
  process.exit(failed ? 1 : 0)
})()
