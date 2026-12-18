/**
 * wallet_flow.test.js - a paid run from quote to give-back, with the real
 * functions, the real supabase-js, PostgREST and Postgres. Only the engines,
 * the login check and the worker kick are fakes. Local containers only:
 * start wallet-test-pg as in wallet.test.js, then
 *   node tests/db/wallet_flow.test.js
 */
const assert = require('assert')
const http = require('http')
const path = require('path')
const Module = require('module')
const { createHmac, randomUUID } = require('crypto')
const { execFileSync } = require('child_process')
const { DB, q, check, runChecks, account, setup, teardown, count } = require('./harness')

const FN = path.join(__dirname, '..', '..', 'netlify', 'functions')
const SECRET = 'local_test_only_secret_of_32_characters_or_more'
const PGRST_PORT = 55440, PROXY_PORT = 55441, PGRST = 'wallet-test-rest'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function token(claims) {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp: Math.floor(Date.now() / 1000) + 3600, ...claims })}`
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`
}
function stub(name, over) {
  const file = path.join(FN, name)
  const real = require(file)
  const m = new Module(file, null); m.filename = file; m.loaded = true; m.exports = { ...real, ...over }
  require.cache[file] = m
}

let proxy
async function startRest() {
  execFileSync('docker', ['exec', '-e', 'PGPASSWORD=local_test_only', 'wallet-test-pg', 'psql', '-h', '127.0.0.1', '-U', 'supabase_admin', '-d', 'postgres', '-qc', "alter role authenticator with login password 'local_test_only'"])
  execFileSync('docker', ['run', '-d', '--rm', '--name', PGRST, '--network', 'container:wallet-test-pg', '-e', `PGRST_DB_URI=postgres://authenticator:local_test_only@127.0.0.1:5432/${DB}`,
    '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', `PGRST_JWT_SECRET=${SECRET}`, '-e', 'PGRST_SERVER_PORT=3999', 'public.ecr.aws/supabase/postgrest:v16.7'])
  // supabase-js speaks to <url>/rest/v1. The container shares the database's
  // network and publishes no port, so each request goes in through docker exec.
  proxy = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c)).on('end', () => {
      const args = ['exec', '-i', 'wallet-test-pg', 'curl', '-s', '-i', '-X', req.method, '--data-binary', '@-']
      for (const h of ['authorization', 'content-type', 'prefer', 'accept']) if (req.headers[h]) args.push('-H', `${h}: ${req.headers[h]}`)
      args.push(`http://127.0.0.1:3999${req.url.replace('/rest/v1', '')}`)
      const p = require('child_process').spawn('docker', args); const out = []
      p.stdout.on('data', (d) => out.push(d))
      p.on('close', () => {
        const raw = Buffer.concat(out).toString('utf8'); const cut = raw.indexOf('\r\n\r\n')
        const [status, ...hs] = raw.slice(0, cut).split('\r\n')
        for (const h of hs) { const i = h.indexOf(':'); if (/^(content-type|content-range)$/i.test(h.slice(0, i))) res.setHeader(h.slice(0, i), h.slice(i + 1).trim()) }
        res.statusCode = Number(status.split(' ')[1]) || 502; res.end(raw.slice(cut + 4))
      })
      p.stdin.end(Buffer.concat(chunks))
    })
  }).listen(PROXY_PORT)
}

async function main() {
  await setup()
  await startRest()
  process.env.SUPABASE_URL = `http://127.0.0.1:${PROXY_PORT}`
  process.env.SUPABASE_SERVICE_KEY = token({ role: 'service_role' })
  process.env.INTERNAL_AUDIT_KEY = 'k'
  const { createClient } = require('@supabase/supabase-js')
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
  for (let i = 0; i < 40 && (await db.from('wallets').select('account_id').limit(1)).error; i++) await new Promise((r) => setTimeout(r, 500))

  // Fakes: who is signed in, what each engine answers, and the worker's kick.
  const users = new Map()
  let blocked = false
  const realAuth = require(path.join(FN, '_auth.js'))
  stub('_auth.js', {
    requireAuth: async (e) => ({ user: { id: e.headers.who }, profile: users.get(e.headers.who), headers: {}, supabase: db }),
    checkCollectionLimits: async (...args) => (blocked ? { blocked: true, reason: 'hourly_ceiling', message: 'x' } : realAuth.checkCollectionLimits(...args)),
    assertClientAccess: async (auth, id) => (auth.profile.role === 'admin' || auth.profile.client_id === id ? { ok: true } : { ok: false, response: { statusCode: 403, headers: {}, body: '{}' } }),
  })
  let asked = []
  const answers = new Map()     // engine -> function(promptId) giving the row's extra fields
  stub('_collect.js', {
    collectEngines: async (engines, o) => {
      asked.push({ prompt: o.prompt_id, engines, plan: o.plan })
      return { summary: {}, rows: engines.map((llm) => ({ prompt_id: o.prompt_id, llm, client_id: o.client_id, run_id: o.run_id, status: 'ok', response_text: 'fine', cost_eur: 0.03, checked_at: new Date().toISOString(), ...(answers.get(llm) || (() => ({})))(o.prompt_id) })) }
    },
  })
  const enqueueMod = require(path.join(FN, '_enqueue.js'))
  stub('_enqueue.js', { triggerWorker: async () => {} })
  const enqueue = require(path.join(FN, 'enqueue-collection.js')).handler
  const firstRun = require(path.join(FN, 'first-run.js'))._run
  const quote = require(path.join(FN, 'wallet-quote.js')).handler
  const worker = require(path.join(FN, 'collection-worker-background.js')).handler
  const call = async (fn, who, body) => {
    const r = await fn({ httpMethod: 'POST', headers: { who }, body: JSON.stringify(body) })
    return { code: r.statusCode, ...JSON.parse(r.body || '{}') }
  }
  const work = () => worker({ httpMethod: 'POST', headers: { 'x-internal-key': 'k' }, body: '{}' })
  const login = (a, role = 'viewer') => { users.set(a.user, { role, client_id: a.id }); return a }
  const balance = async (a) => Number(await q(`select balance_cents from wallets where account_id = ${a.acc}`))

  check('quote, pay, answer, give back', async () => {
    const a = login(await account({ cents: 1000, prompts: 2 }))
    const p = await call(quote, a.user, { client_id: a.id, active_engines: ['chatgpt', 'gemini', 'grok', 'google_ai'] })
    assert.deepStrictEqual([p.code, p.checks, p.cents, p.unit_price_cents, p.balance_cents, p.engines.join(), p.paused.length], [200, 6, 174, 29, 1000, 'chatgpt,gemini,grok', 0], 'no Google engine before a top-up')
    answers.set('grok', (id) => (id === a.promptIds[0] ? { status: 'error', error_code: 'timeout', response_text: 'slow' } : {}))
    asked = []
    const key = randomUUID()
    const body = { client_id: a.id, active_engines: p.engines, request_key: key, expected_cents: p.cents }
    const r = await call(enqueue, a.user, body)
    assert.deepStrictEqual([r.code, r.total_jobs, r.cents, r.balance_cents], [200, 2, 174, 826])
    assert.strictEqual((await call(enqueue, a.user, body)).run_id, r.run_id, 'a resent click is the same run')
    await work()
    assert.deepStrictEqual(asked.map((x) => x.engines.length + x.plan), ['3wallet_trial', '3wallet_trial'])
    assert.strictEqual(await balance(a), 1000 - 174 + 29)
    assert.strictEqual(await q(`select bool_and(settled_at is not null and status = 'done') from collection_jobs where run_id = ${r.run_id}`), 't')
    answers.clear()

    const again = { client_id: a.id, active_engines: ['gemini'], prompt_ids: [a.promptIds[0]], request_key: randomUUID(), expected_cents: 29 }
    assert.strictEqual((await call(enqueue, a.user, again)).code, 200, 'one question, checked again the same day')
    await work()

    // A worker that stopped after one good and one bad answer: only the bad one is asked again.
    const r2 = await call(enqueue, a.user, { ...again, active_engines: ['gemini', 'claude'], request_key: randomUUID(), expected_cents: 58 })
    await q(`insert into ai_results (run_id, prompt_id, llm, client_id, status, response_text, cost_eur) values (${r2.run_id}, ${a.promptIds[0]}, 'gemini', ${a.id}, 'ok', 'first answer', 0.03), (${r2.run_id}, ${a.promptIds[0]}, 'claude', ${a.id}, 'error', 'cut off', 0.03);
      update collection_jobs set attempts = 1 where run_id = ${r2.run_id}`)
    asked = []
    const before = await balance(a)
    await work()
    assert.deepStrictEqual(asked.map((x) => x.engines.join()), ['claude'])
    assert.strictEqual(await q(`select string_agg(llm || ':' || status || ':' || response_text, ' ' order by llm) from ai_results where run_id = ${r2.run_id}`), 'claude:ok:fine gemini:ok:first answer')
    assert.strictEqual(await balance(a), before, 'everything was answered in the end')

    // Every refusal reaches the browser with its own status and the new price.
    const bad = async (over) => { const x = await call(enqueue, a.user, { ...again, request_key: randomUUID(), ...over }); return [x.code, x.reason] }
    assert.deepStrictEqual(await bad({ expected_cents: 10 }), [409, 'price_changed'])
    assert.deepStrictEqual(await bad({ request_key: 'x' }), [400, 'wallet_confirm_needed'])
    assert.deepStrictEqual(await bad({ expected_cents: undefined }), [400, 'wallet_confirm_needed'])
    assert.deepStrictEqual(await bad({ prompt_ids: [999999] }), [200, 'nothing_to_check'])
    await q(`select wallet_adjust(${a.acc}, ${-(await balance(a)) + 5}, 'empty it', '${a.user}', '${randomUUID()}')`)
    const poor = await call(enqueue, a.user, { ...again, request_key: randomUUID() })
    assert.deepStrictEqual([poor.code, poor.reason, poor.cents, poor.balance_cents], [402, 'insufficient_balance', 29, 5])

    // No caller can run a wallet brand for free by leaving the wallet out.
    const free = await enqueueMod.enqueueClientCollection(db, { clientId: a.id, force: true, trigger: 'scheduled' })
    assert.deepStrictEqual([free.skipped, free.reason], [true, 'wallet_confirm_needed'])

    // A login without a place in the account neither sees nor spends.
    const guest = { user: randomUUID(), id: a.id }
    login(guest)
    assert.strictEqual((await call(quote, guest.user, { client_id: a.id })).code, 403)
    assert.strictEqual((await call(enqueue, guest.user, { ...again, request_key: randomUUID() })).code, 403)

    // An admin's run is on us.
    const admin = { user: randomUUID(), id: null }
    login(admin, 'admin')
    const free2 = await call(enqueue, admin.user, { client_id: a.id, force: true, active_engines: ['gemini'] })
    assert.strictEqual(free2.code, 200)
    assert.strictEqual(await q(`select sum(charged_cents) from collection_jobs where run_id = ${free2.run_id}`), '0')
    await work()
    assert.strictEqual(await balance(a), 5)

    // First run on free credit takes today's price without a quote.
    const b = await account({ cents: 500 })
    const first = await enqueueMod.enqueueClientCollection(db, { clientId: b.id, trigger: 'scheduled', createdBy: b.user, activeEngines: ['chatgpt', 'gemini'], wallet: { requestKey: randomUUID(), expectedCents: null } })
    assert.deepStrictEqual([first.checks, first.cents, first.balanceCents], [10, 290, 210])

    // An engine whose provider turns us away is not sold.
    await q(`insert into ai_results (llm, status, error_code) select 'perplexity', 'error', 'quota_exceeded' from generate_series(1, 3)`)
    const q2 = await call(quote, a.user, { client_id: a.id, active_engines: ['perplexity', 'gemini'] })
    assert.deepStrictEqual([q2.engines.join(), q2.paused.join(), q2.checks], ['gemini', 'perplexity', 2])
  })

  check('a brand on an old plan still runs as before, with no wallet anywhere', async () => {
    const a = login(await account({ plan: 'growth', open: false, prompts: 2 }))
    const r = await call(enqueue, a.user, { client_id: a.id, active_engines: ['gemini'] })
    assert.deepStrictEqual([r.code, r.total_jobs, r.cents], [200, 2, undefined])
    assert.strictEqual((await call(enqueue, a.user, { client_id: a.id, active_engines: ['gemini'] })).reason, 'cooldown')
    assert.strictEqual((await call(quote, a.user, { client_id: a.id })).reason, 'wallet_missing')
  })

  check('ten free audits a day on a wallet; no new limit on the old plans', async () => {
    const W = require(path.join(FN, '_wallet.js'))
    const a = await account({ cents: 500 }); const old = await account({ plan: 'growth', open: false })
    const take = async (c) => { const r = []; for (let i = 0; i < 11; i++) r.push(await W.takeFreeWork(db, c.id, 'audit')); return r.filter(Boolean).length }
    assert.deepStrictEqual([await take(a), await take(old)], [10, 11])
  })

  check('ten clicks at the same moment on an old plan start one run, and the claim is free again after', async () => {
    const a = login(await account({ plan: 'growth', open: false, prompts: 2 }))
    const rs = await Promise.all(Array.from({ length: 10 }, () => call(enqueue, a.user, { client_id: a.id, active_engines: ['gemini'] })))
    assert.strictEqual(rs.filter((r) => r.code === 200).length, 1)
    assert.ok(rs.every((r) => r.code === 200 || (r.code === 429 && ['already_running', 'cooldown'].includes(r.reason))))
    assert.strictEqual(await q(`select count(*) || ' ' || (select manual_run_claimed_at is null from clients where id = ${a.id}) from collection_runs where client_id = ${a.id}`), '1 true')
    await q(`delete from collection_runs where client_id = ${a.id}; update clients set manual_run_claimed_at = now() - interval '2 minutes' where id = ${a.id}`)
    assert.strictEqual((await call(enqueue, a.user, { client_id: a.id, active_engines: ['gemini'] })).code, 200, 'a claim left by a crash ends by itself')
  })

  check('a price request never starts a run, whatever the plan of the brand', async () => {
    const a = login(await account({ cents: 1000, prompts: 2 }))
    await q(`update clients set plan = 'growth' where id = ${a.id}`)
    const r = await call(quote, a.user, { client_id: a.id })
    assert.deepStrictEqual([r.code, r.reason], [409, 'not_wallet_plan'])
    const e = await enqueueMod.enqueueClientCollection(db, { clientId: a.id, wallet: { requestKey: randomUUID(), expectedCents: 58 } })
    assert.deepStrictEqual([e.skipped, e.reason], [true, 'not_wallet_plan'])
    assert.strictEqual(await q(`select count(*) from collection_runs where client_id = ${a.id}`), '0')
  })

  check('a repeat after a lost answer gets its run back before any limit, and the quote finds it too', async () => {
    const a = login(await account({ cents: 1000, prompts: 2 }))
    const body = { client_id: a.id, active_engines: ['gemini'], request_key: randomUUID(), expected_cents: 58 }
    const none = await call(quote, a.user, { client_id: a.id, active_engines: ['gemini', 'gemini'], request_key: body.request_key })
    assert.deepStrictEqual([none.run_id, none.checks], [undefined, 2], 'no such run yet, and a repeated engine counts once')
    const r = await call(enqueue, a.user, body)
    blocked = true
    const again = await call(enqueue, a.user, body)
    assert.deepStrictEqual([again.code, again.run_id, again.total_jobs], [200, r.run_id, 2])
    assert.strictEqual((await call(enqueue, a.user, { ...body, request_key: randomUUID() })).code, 429)
    blocked = false
    const found = await call(quote, a.user, { client_id: a.id, request_key: body.request_key })
    assert.deepStrictEqual([found.run_id, found.total_jobs], [r.run_id, 2])
    assert.strictEqual(await balance(a), 942)
    const other = login(await account({ cents: 1000, prompts: 2 }))
    assert.strictEqual((await call(quote, other.user, { client_id: other.id, request_key: body.request_key })).run_id, undefined, 'never another brand\'s run')
  })

  check('the first run spends free credit for a member, never for a guest', async () => {
    const a = login(await account({ cents: 500, prompts: 0 }))
    await q(`update clients set brand_website = 'example.com' where id = ${a.id}`)
    const guest = login({ user: randomUUID(), id: a.id })
    const run = (who) => firstRun({ httpMethod: 'POST', headers: { who }, body: JSON.stringify({ client_id: a.id }) }, {
      db: () => db, now: () => Date.now(), enqueue: enqueueMod.enqueueClientCollection, kick: async () => {},
      readHomepage: async () => null, writePrompts: async () => ({ prompts: ['what is the best bakery in town', 'which bakery delivers fresh bread daily', 'where can I order a birthday cake online', 'who makes good sourdough bread nearby', 'what bakery is open on sunday morning'] }),
    })
    assert.strictEqual(JSON.parse((await run(guest.user)).body).status, 'not_eligible')
    assert.strictEqual(await balance(a), 500)
    const r = JSON.parse((await run(a.user)).body)
    assert.strictEqual(r.status, 'started')
    assert.strictEqual(await balance(a), 500 - 2 * 29 * r.total_jobs)
  })

  await runChecks(1)
  console.log(`\n${count()} checks passed`)
}

main().catch((e) => { console.error('FAIL', e.message || e); process.exitCode = 1 })
  .finally(async () => {
    if (proxy) { proxy.close(); proxy.closeAllConnections() }
    try { execFileSync('docker', ['stop', '-t', '1', PGRST], { stdio: 'ignore' }) } catch { /* not started */ }
    await teardown()
  })
