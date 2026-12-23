/**
 * engine_retry.test.js - what a failed engine call is recorded as, when it is
 * asked again, and that a failure never replaces a good answer or costs money.
 * Run from brandgeo-dashboard/: node tests/engine_retry.test.js
 */
const assert = require('assert')
const path = require('path')

const FN = path.join(__dirname, '..', 'netlify', 'functions')
const E = require(path.join(FN, '_engine_errors.js'))
const KEYS = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'SERPAPI_KEY']
for (const k of KEYS) process.env[k] = 'test'
const { collectEngines } = require(path.join(FN, '_collect.js'))
const { _processJob } = require(path.join(FN, 'collection-worker-background.js'))

const tests = []
const check = (name, fn) => tests.push([name, fn])
const reason = (errorCode, detail) => E.describeFailure({ errorCode, detail }).reason

check('the messages of the December outage are an empty balance, not a rate limit', () => {
  assert.strictEqual(reason('quota_exceeded', 'HTTP 429 You have no credits remaining. Add credits to continue using the API'), 'quota')
  // Stored in September to November: too many open calls, not an empty balance.
  assert.strictEqual(reason('quota_exceeded', 'HTTP 402 This request would exceed your available credits given your current in-flight requests. Retry after in-flight requests settle'), 'rate_limit')
  // The link names a page called rate-limits; the message is about the quota.
  assert.strictEqual(reason('quota_exceeded', 'HTTP 429 You exceeded your current quota, please check your plan and billing details. See https://ai.google.dev/gemini-api/docs/rate-limits.'), 'quota')
  assert.strictEqual(reason('quota_exceeded', 'HTTP 402 Insufficient credits. Add more using https://openrouter.ai/settings/credits'), 'quota')
  assert.strictEqual(reason('quota_exceeded', 'HTTP 400 {"error":{"message":"Your credit balance is too low to access the Anthropic API."}}'), 'quota')
  assert.strictEqual(reason('quota_exceeded', 'HTTP 429 You exceeded your current quota, please check your plan and billing details.'), 'quota')
})

check('every other failure has its own reason and keeps the HTTP status', () => {
  assert.deepStrictEqual(E.describeFailure({ errorCode: 'quota_exceeded', detail: 'HTTP 429 Rate limit reached for gpt-5.5 on tokens per min (TPM)' }), { reason: 'rate_limit', code: 'rate_limited', http_status: 429 })
  assert.strictEqual(reason('quota_exceeded', 'gemini-2.5-flash: HTTP 429 RESOURCE_EXHAUSTED Quota exceeded for metric: GenerateRequestsPerMinute'), 'rate_limit')
  assert.deepStrictEqual(E.describeFailure({ errorCode: 'api_error', detail: 'HTTP 503 overloaded' }), { reason: 'server', code: 'server_error', http_status: 503 })
  assert.strictEqual(reason('api_error', 'HTTP 529 stream error overloaded_error'), 'server')
  assert.strictEqual(reason('api_error', 'threw fetch failed'), 'network')
  assert.strictEqual(reason('timeout', 'timeout after 60000ms'), 'timeout')
  assert.strictEqual(reason('parse_error', 'HTTP 200 non-JSON response'), 'parse')
  assert.strictEqual(reason('parse_error', 'HTTP 502 non-JSON response'), 'server')
  assert.strictEqual(reason('auth_error', 'OPENAI_API_KEY not set'), 'auth')
  assert.strictEqual(reason('empty_response', 'empty output'), 'empty')
  assert.strictEqual(reason('api_error', "SerpApi capture failed, resubmit: HTTP 200 XRAY file hasn't been saved."), 'capture')
  assert.strictEqual(reason('api_error', 'HTTP 400 invalid parameter'), 'other')
})

check('follow-ups are bounded, and only for reasons that can pass', () => {
  assert.strictEqual(E.planRetry([{ engine: 'claude', reason: 'auth' }, { engine: 'gemini', reason: 'empty' }], 0), null)
  assert.deepStrictEqual(E.planRetry([{ engine: 'grok', reason: 'timeout' }, { engine: 'claude', reason: 'auth' }], 0), { engines: ['grok'], delayMs: 1.5 * 3600000 })
  assert.deepStrictEqual([0, 1, 2, 3].map((r) => E.planRetry([{ engine: 'chatgpt', reason: 'quota' }], r)?.delayMs / 3600000 || null), [6, 24, 72, null])
})

check('waits grow, stay under the cap, and stop before the job runs too long', async () => {
  assert.deepStrictEqual([1, 2, 3].map((n) => E.backoffMs(n, () => 0)), [2000, 8000, 10000])
  let clock = 0; let calls = 0
  const r = await E.callWithRetries(async () => { calls++; clock += 90000; return { errorCode: 'api_error', detail: 'HTTP 503' } }, { timeoutMs: 90000, now: () => clock, sleep: async (ms) => { clock += ms }, random: () => 0 })
  assert.deepStrictEqual([calls, r.attempts], [1, 1])
})

// ── the real callers, against a scripted provider ───────────────────────────
const realFetch = global.fetch
let calls = []
const answer = (status, body) => ({ ok: status < 400, status, json: async () => { if (typeof body === 'string') throw new SyntaxError('Unexpected token <'); return body }, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) })
const script = (list) => { calls = []; global.fetch = async (url) => { calls.push(String(url)); const next = list.length > 1 ? list.shift() : list[0]; if (next instanceof Error) throw next; return next } }
const good = answer(200, { model: 'perplexity/sonar', choices: [{ message: { content: 'Several firms offer this.' } }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.004 } })
const quiet = { sleep: async () => {}, random: () => 0 }
const ask = (worker) => collectEngines(['perplexity'], { prompt_id: 1, prompt_text: 'Which firm?', client_id: 9, client_config: { brand_aliases: ['Zorblat'], brand_website: 'zorblat.example' }, market_label: 'Spain', run_id: 5, worker, retry: quiet })

check('worker: 503, then a gateway page, then an answer gives one good row', async () => {
  script([answer(503, { error: { message: 'down' } }), answer(502, '<html>'), good])
  const { rows, failures } = await ask(true)
  assert.deepStrictEqual([calls.length, rows.length, rows[0].status, failures.length], [3, 1, 'ok', 0])
})

check('worker: a provider that stays down is asked three times, recorded in full, and costs nothing', async () => {
  script([answer(503, { error: { message: 'down' } })])
  const { rows, failures } = await ask(true)
  assert.strictEqual(calls.length, 3)
  assert.deepStrictEqual([rows[0].status, rows[0].error_code, rows[0].cost_eur], ['error', 'server_error', 0])
  assert.deepStrictEqual(failures, [{ engine: 'perplexity', reason: 'server', http_status: 503, attempts: 3 }])
})

check('worker: an empty balance is not asked again within the job', async () => {
  script([answer(402, { error: { code: 402, message: 'Insufficient credits.' } })])
  const { rows, failures } = await ask(true)
  assert.deepStrictEqual([calls.length, rows[0].error_code, rows[0].cost_eur, failures[0].reason], [1, 'quota_exceeded', 0, 'quota'])
})

check('the Refresh button path asks once, because it has 26 seconds in all', async () => {
  script([new TypeError('fetch failed')])
  const { failures } = await ask(false)
  assert.deepStrictEqual([calls.length, failures[0].reason, failures[0].attempts], [1, 'network', 1])
})

// ── the worker, against a small fake database ───────────────────────────────
function fakeDb({ results = [], prompt = { text: 'Which firm?', is_active: true }, plan = 'growth', spent = 0 } = {}) {
  const db = { results, inserted: [], jobUpdate: null, rpc: async () => ({ data: spent, error: null }) }
  db.from = (table) => {
    const f = []
    const q = {
      select: () => q, gte: (c, v) => { f.push((r) => r[c] >= v); return q }, gt: (c, v) => { f.push((r) => r[c] > v); return q }, in: () => q, order: () => q, limit: () => q, neq: () => q,
      eq: (c, v) => { f.push((r) => r[c] === v); return q },
      single: () => q.maybeSingle(),
      maybeSingle: async () => ({ data: table === 'prompts' ? prompt : table === 'clients' ? { plan, engines_enabled: null } : null, error: null }),
      insert: async (row) => { db.inserted.push(row); return { error: null } },
      update: (row) => {
        if (table !== 'ai_results') { db.jobUpdate = row; return { eq: async () => ({ error: null }) } }
        const w = []
        const u = { eq: (c, v) => { w.push((r) => r[c] === v); return u }, then: (res, rej) => { results.filter((r) => w.every((t) => t(r))).forEach((r) => Object.assign(r, row)); return Promise.resolve({ error: null }).then(res, rej) } }
        return u
      },
      upsert: async (rows, { ignoreDuplicates }) => {
        for (const row of rows) {
          const had = results.find((r) => r.run_id === row.run_id && r.prompt_id === row.prompt_id && r.llm === row.llm)
          if (!had) results.push({ ...row }); else if (!ignoreDuplicates) Object.assign(had, row)
        }
        return { error: null }
      },
      then: (res, rej) => Promise.resolve({ data: table === 'ai_results' ? results.filter((r) => f.every((t) => t(r))) : [], count: 0, error: null }).then(res, rej),
    }
    return q
  }
  return db
}
const job = (over = {}) => ({ id: 1, run_id: 5, client_id: 9, prompt_id: 1, prompt_text: 'Which firm?', client_config: { plan: 'growth', brand_aliases: ['Zorblat'] }, market_id: 'ES', engines: ['perplexity'], attempts: 1, charged_cents: 0, ...over })
const since = '2026-12-20T10:00:00.000Z'
const followUp = (round) => ({ client_config: { plan: 'growth', brand_aliases: ['Zorblat'], retry: { round, since } } })
const noCredit = () => script([answer(402, { error: { code: 402, message: 'Insufficient credits.' } })])

check('a failed engine gets a follow-up in the same run, and the reason is stored', async () => {
  noCredit()
  const db = fakeDb()
  await _processJob(db, job(), 'T')
  assert.deepStrictEqual(JSON.parse(db.jobUpdate.error), { failures: [{ engine: 'perplexity', reason: 'quota', http_status: 402, attempts: 1 }] })
  assert.strictEqual(db.inserted.length, 1)
  const n = db.inserted[0]
  assert.deepStrictEqual([n.run_id, n.engines, n.client_config.retry.round], [5, ['perplexity'], 1])
  const hours = (Date.parse(n.scheduled_for) - Date.now()) / 3600000
  assert.ok(hours > 5.9 && hours <= 6)
})

check('the follow-up answer replaces the failed row and clears its error code', async () => {
  script([good])
  const db = fakeDb({ results: [{ run_id: 5, client_id: 9, prompt_id: 1, llm: 'perplexity', status: 'error', error_code: 'quota_exceeded', checked_at: since }] })
  await _processJob(db, job(followUp(1)), 'T')
  assert.deepStrictEqual([db.results.length, db.results[0].status, db.results[0].error_code, db.inserted.length], [1, 'ok', null, 0])
})

check('what earlier tries cost stays in the total, with a good answer and with another failure', async () => {
  const before = () => ({ run_id: 5, client_id: 9, prompt_id: 1, llm: 'perplexity', status: 'error', error_code: 'timeout', cost_eur: 0.02, checked_at: since })
  script([good])
  const plain = fakeDb(); await _processJob(plain, job(), 'T')
  const again = fakeDb({ results: [before()] }); await _processJob(again, job(followUp(1)), 'T')
  assert.strictEqual(again.results[0].status, 'ok')
  assert.ok(Math.abs(again.results[0].cost_eur - Number(plain.results[0].cost_eur || 0) - 0.02) < 1e-9)
  noCredit()
  const failed = fakeDb({ results: [before()] }); await _processJob(failed, job(followUp(1)), 'T')
  assert.deepStrictEqual([failed.results.length, failed.results[0].cost_eur, failed.results[0].error_code], [1, 0.02, 'timeout'])
})

check('a failure never replaces a good answer', async () => {
  noCredit()
  const db = fakeDb({ results: [{ run_id: 5, client_id: 9, prompt_id: 1, llm: 'perplexity', status: 'ok', response_text: 'kept', checked_at: '2026-12-01T00:00:00.000Z' }] })
  await _processJob(db, job(), 'T')
  assert.deepStrictEqual([db.results.length, db.results[0].status, db.results[0].response_text], [1, 'ok', 'kept'])
})

check('a follow-up asks nobody when the question changed, the plan lost the engine, or an answer came since', async () => {
  for (const db of [
    fakeDb({ prompt: { text: 'Another question?', is_active: true } }), fakeDb({ prompt: { text: 'Which firm?', is_active: false } }), fakeDb({ prompt: null }),
    fakeDb({ plan: 'free' }),
    fakeDb({ results: [{ run_id: 7, client_id: 9, prompt_id: 1, llm: 'perplexity', status: 'ok', checked_at: '2026-12-21T00:00:00.000Z' }] }),
  ]) {
    script([good])
    await _processJob(db, job(followUp(1)), 'T')
    assert.deepStrictEqual([calls.length, db.jobUpdate.status, db.inserted.length], [0, 'done', 0])
  }
})

check('a used up month ends a follow-up; an unreadable budget moves it by an hour', async () => {
  script([good])
  const over = fakeDb({ spent: 99999 }); await _processJob(over, job(followUp(1)), 'T')
  assert.deepStrictEqual([calls.length, over.jobUpdate.status], [0, 'done'])
  const unread = fakeDb({ spent: null }); await _processJob(unread, job(followUp(1)), 'T')
  assert.deepStrictEqual([calls.length, unread.jobUpdate.status], [0, 'pending'])
  await _processJob(unread, job({ ...followUp(1), attempts: 3 }), 'T')
  assert.deepStrictEqual([calls.length, unread.jobUpdate.status], [0, 'done'])
})

check('the last round ends it, and a paid wallet check is never followed up', async () => {
  noCredit()
  const last = fakeDb(); await _processJob(last, job(followUp(3)), 'T')
  assert.strictEqual(last.inserted.length, 0)
  const paid = fakeDb(); paid.rpc = async () => ({ data: 1, error: null })
  await _processJob(paid, job({ charged_cents: 29 }), 'T')
  assert.strictEqual(paid.inserted.length, 0)
})

;(async () => {
  const log = console.log; let failed = 0
  for (const [name, fn] of tests) {
    console.log = console.warn = console.error = () => {}
    try { await fn(); log(`  ok   ${name}`) } catch (e) { failed++; log(`  FAIL ${name}\n       ${e && e.stack}`) }
  }
  global.fetch = realFetch
  log(`\n${tests.length - failed} of ${tests.length} checks passed`)
  process.exit(failed ? 1 : 0)
})()
