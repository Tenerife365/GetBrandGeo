/**
 * first_run.test.js - first-run.js: who gets seeded, the claim, the spend
 * bounds and what the Overview is told.
 *
 * Run: node tests/first_run.test.js
 *
 * Fakes: the database (tests/helpers/fake_supabase_mem.js), _auth.js, the
 * homepage read, the question writer, the queue and the worker kick. The real
 * question validator and brand rules run. No network. Fixtures name no real
 * company.
 */
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const Module = require('module')
const { createFakeSupabase } = require('./helpers/fake_supabase_mem')

const FN = path.join(__dirname, '..', 'netlify', 'functions')
let passed = 0
async function check(name, fn) { await fn(); passed++; console.log(`ok ${passed} - ${name}`) }
function installModule(resolved, exportsObj) {
  const m = new Module(resolved, null)
  m.filename = resolved; m.loaded = true; m.exports = exportsObj
  require.cache[resolved] = m
}

const USERS = {
  viewer: { user: { id: 'u-viewer' }, profile: { role: 'viewer', client_id: 1 } },
  guest: { user: { id: 'u-guest' }, profile: { role: 'viewer', client_id: 1 } },
  admin: { user: { id: 'u-admin' }, profile: { role: 'admin', client_id: null } },
}
let limits = { blocked: false }
const deny = (statusCode, error) => ({ statusCode, headers: {}, body: JSON.stringify({ error }) })
installModule(path.join(FN, '_auth.js'), {
  async requireAuth(event) {
    const who = USERS[(event.headers && event.headers.who) || '']
    return who ? { ...who, headers: {} } : { response: deny(401, 'Unauthorized') }
  },
  async assertClientAccess(auth, id) {
    return auth.profile.role === 'admin' || auth.profile.client_id === id ? { ok: true } : { ok: false, response: deny(403, 'Forbidden') }
  },
  parseClientId: (v) => (Number.isSafeInteger(v) && v > 0 ? v : null),
  checkCollectionLimits: async () => limits,
})
const firstRun = require(path.join(FN, 'first-run.js'))
const { needsWebsite } = (require('./helpers/ts_require'), require(path.join(__dirname, '..', 'src', 'lib', 'websiteStep')))
const { CLAIM_MS, RETRY_AFTER_MS, HOMEPAGE_MS, countryOf, isPlatformHost, ownNames, safeHomepage } = firstRun._test

const NOW = Date.parse('2026-12-18T10:00:00Z')
const GOOD = [
  'Which accounting software is easiest for a small bakery?',
  'What should I look for in a bookkeeping tool for freelancers?',
  'How much does cloud accounting cost for a five person team?',
  'Best invoicing tools that connect to a European bank account',
  'Which bookkeeping apps handle VAT returns automatically?',
  'What are good alternatives to spreadsheets for tracking expenses?',
]

function setup({ client = {}, now = NOW } = {}) {
  limits = { blocked: false }
  const db = createFakeSupabase()
  db.tables.clients = [{ id: 1, account_id: 10, name: 'Northwind Books', category: null, brand_website: 'northwindbooks.example.com', brand_aliases: ['Northwind Books'], first_run_at: null, ...client }]
  for (const t of ['prompts', 'collection_runs', 'collection_jobs', 'prospect_audits']) db.tables[t] = []
  db.tables.account_members = [{ account_id: 10, user_id: 'u-viewer', role: 'owner' }]
  db.tables.wallets = []
  const calls = { homepage: 0, write: [], enqueue: [], kick: 0 }
  const state = { now, gen: { prompts: GOOD, brandName: null }, queue: { runId: 77, totalJobs: 5, skipped: false } }
  const deps = {
    db: () => db,
    now: () => state.now,
    readHomepage: async () => { calls.homepage++; return { signal: 'Accounting software for small shops', ogSiteName: null } },
    writePrompts: async (domain, opts) => { calls.write.push({ domain, ...opts }); return state.gen },
    enqueue: async (_db, opts) => {
      calls.enqueue.push(opts)
      if (!state.queue.skipped) db.tables.collection_runs.push({ id: state.queue.runId, client_id: opts.clientId, total_jobs: state.queue.totalJobs })
      return state.queue
    },
    kick: async () => { calls.kick++ },
  }
  const ask = async (who = 'viewer', body = { client_id: 1 }) => {
    const r = await firstRun._run({ httpMethod: 'POST', headers: { who }, body: JSON.stringify(body) }, deps)
    return { code: r.statusCode, ...JSON.parse(r.body) }
  }
  /** The customer confirms, with the shown wording unless given. */
  const confirm = async (questions) => ask('viewer', { client_id: 1, questions: questions || db.tables.prompts.slice(0, 5).map((p) => p.text) })
  const active = () => db.tables.prompts.filter((p) => p.is_active)
  return { db, calls, state, deps, ask, confirm, active }
}

async function main() {
  await check('no token 401, another client 403, bad id 400', async () => {
    const s = setup()
    assert.strictEqual((await s.ask('nobody')).code, 401)
    assert.strictEqual((await s.ask('viewer', { client_id: 2 })).code, 403)
    assert.strictEqual((await s.ask('viewer', { client_id: 'x' })).code, 400)
    assert.strictEqual((await s.ask('viewer', null)).code, 400)
    assert.strictEqual(s.calls.write.length, 0)
  })

  await check('a new account is shown 5 questions and nothing runs before the customer confirms', async () => {
    const s = setup()
    const shown = { code: 200, status: 'confirm', questions: GOOD.slice(0, 5), spares: GOOD.slice(5) }
    assert.deepStrictEqual(await s.ask(), { ...shown, picked: 'site' })
    const ps = s.db.tables.prompts
    assert.deepStrictEqual(ps.map((p) => p.text), GOOD)
    assert.deepStrictEqual(ps.map((p) => p.position), [1, 2, 3, 4, 5, 6])
    assert.ok(ps.every((p) => p.client_id === 1 && p.is_active === false && p.category === 'suggested'))
    assert.deepStrictEqual([s.calls.enqueue.length, s.calls.kick], [0, 0])
    for (const wait of [0, CLAIM_MS, 30 * RETRY_AFTER_MS]) {
      s.state.now += wait
      assert.deepStrictEqual(await s.ask(), shown, 'a reload shows the same questions')
    }
    assert.deepStrictEqual([s.calls.write.length, s.calls.enqueue.length], [1, 0])
  })

  await check('confirming runs the final wording once and deletes nothing', async () => {
    const s = setup()
    await s.ask()
    const mine = ['  Which accounting tool\nsuits a bakery? ', GOOD[5], ...GOOD.slice(2, 5)]
    assert.deepStrictEqual(await s.confirm(mine), { code: 200, status: 'started', run_id: 77, total_jobs: 5 })
    assert.deepStrictEqual(s.active().map((p) => p.text), ['Which accounting tool suits a bakery?', GOOD[5], ...GOOD.slice(2, 5)])
    assert.strictEqual(s.db.tables.prompts.length, 6)
    assert.ok(s.active().every((p) => p.category === 'general' && p.created_at === s.db.tables.clients[0].first_run_at))
    assert.deepStrictEqual([s.db.tables.prompts[5].category, s.db.tables.prompts[5].is_active], ['suggested', false], 'the spare stays a suggestion')
    assert.deepStrictEqual(s.calls.enqueue, [{ clientId: 1, force: false, trigger: 'scheduled', createdBy: 'u-viewer' }])
    assert.strictEqual(s.calls.kick, 1)
    assert.ok(s.db.tables.clients[0].first_run_at)
  })

  await check('two confirms at once start one run; a late one is told to wait', async () => {
    const s = setup()
    await s.ask()
    const r = await Promise.all([s.confirm(), s.confirm()])
    assert.deepStrictEqual(r.map((x) => x.status).sort(), ['in_progress', 'started'])
    assert.deepStrictEqual([s.calls.enqueue.length, s.active().length], [1, 5])
  })

  await check('questions that cannot be asked are refused, and nothing is saved', async () => {
    const s = setup()
    await s.ask()
    const q = GOOD.slice(0, 5)
    for (const [bad, why] of [
      [q.slice(0, 4), /changed/], ['x', /changed/], [[...q.slice(0, 4), ' '], /Question 5 is too short/],
      [[...q.slice(0, 4), 'a'.repeat(301)], /over 300/], [[...q.slice(0, 4), q[0].toUpperCase()], /Question 5 is there twice/], [[...q.slice(0, 4), 7], /too short/],
    ]) {
      const r = await s.confirm(bad)
      assert.strictEqual(r.code, 400)
      assert.match(r.error, why)
    }
    assert.deepStrictEqual([s.active().length, s.calls.enqueue.length], [0, 0])
    assert.strictEqual((await setup().confirm(q)).status, 'not_eligible', 'no proposal yet')
  })

  await check('a confirm that cannot be saved stays open for another try', async () => {
    const s = setup()
    await s.ask()
    const from = s.db.from.bind(s.db)
    s.db.from = (t) => { const b = from(t); if (t === 'prompts') b.upsert = async () => ({ error: { message: 'down' } }); return b }
    assert.strictEqual((await s.confirm()).code, 500)
    s.db.from = from
    assert.strictEqual((await s.ask()).status, 'confirm')
    assert.strictEqual((await s.confirm()).status, 'started')
  })

  await check('confirmed over a spend limit: the questions are kept and a later visit starts them', async () => {
    const s = setup()
    await s.ask()
    limits = { blocked: true, reason: 'platform_budget' }
    assert.strictEqual((await s.confirm()).status, 'unavailable')
    assert.deepStrictEqual([s.active().length, s.calls.enqueue.length], [5, 0])
    limits = { blocked: false }
    s.state.now += RETRY_AFTER_MS + 1000
    assert.strictEqual((await s.ask()).status, 'started')
  })

  await check('the website step fills a checkout client and never touches a tracked brand', async () => {
    const paid = { name: 'acme-books.example.com', brand_website: null, brand_aliases: null, onboarding_complete: false }
    const send = (s, extra, who) => s.ask(who, { client_id: 1, ...extra })
    let s = setup({ client: paid })
    assert.strictEqual(needsWebsite(s.db.tables.clients[0]), true)
    for (const website of ['', 'nonsense', 'https://www.linkedin.com/in/someone', 'gmail.com', 7]) {
      const r = await send(s, { website })
      assert.strictEqual(r.code, 400, String(website))
      assert.match(r.error, /^Enter/)
    }
    assert.strictEqual((await send(s, { website: 'x.com' }, 'admin')).status, 'not_eligible')
    assert.strictEqual((await s.ask('viewer', { client_id: 2, website: 'acme-books.example.com' })).code, 403)
    assert.strictEqual((await send(s, { website: 'https://www.Acme-Books.example.com/shop' })).status, 'saved')
    let c = s.db.tables.clients[0]
    assert.deepStrictEqual([c.name, c.brand_website, c.brand_aliases, c.onboarding_complete], ['Acme Books', 'acme-books.example.com', ['Acme Books', 'acme-books'], true])
    assert.strictEqual(needsWebsite(c), false)
    assert.strictEqual((await s.ask()).status, 'confirm', 'the questions follow')
    assert.strictEqual((await send(s, { website: 'other.example.com' }, 'guest')).code, 403, 'a guest cannot change it')
    s = setup({ client: { ...paid, name: 'Acme' } })
    await send(s, { website: 'acme-books.example.com', brand_name: 'Other' })
    assert.strictEqual(s.db.tables.clients[0].name, 'Acme', 'a real name is kept')
    s = setup({ client: paid })
    await send(s, { website: 'acme-books.example.com', brand_name: ' Acme  Books Ltd ' })
    assert.strictEqual(s.db.tables.clients[0].name, 'Acme Books Ltd')
    s = setup({ client: paid })
    assert.strictEqual((await send(s, { no_website: true })).status, 'saved')
    c = s.db.tables.clients[0]
    assert.deepStrictEqual([c.name, c.brand_website, c.onboarding_complete], ['acme-books.example.com', null, true])
    assert.strictEqual((await send(s, { website: 'acme-books.example.com' })).status, 'saved', 'a no can be taken back')
    assert.strictEqual((await s.ask()).status, 'confirm')
    // Tracked: it has a question of its own, archived or not, or a run.
    for (const rows of [{ prompts: [{ id: 9, client_id: 1, text: 'mine', is_active: false, category: 'general' }] }, { collection_runs: [{ id: 3, client_id: 1, total_jobs: 1 }] }]) {
      for (const onboarding_complete of [true, false]) {
        s = setup({ client: { onboarding_complete } })
        Object.assign(s.db.tables, rows)
        assert.strictEqual(needsWebsite(s.db.tables.clients[0]), false)
        assert.strictEqual((await send(s, { website: 'other.example.com', brand_name: 'Other' })).status, 'saved')
        c = s.db.tables.clients[0]
        assert.deepStrictEqual([c.name, c.brand_website, c.onboarding_complete], ['Northwind Books', 'northwindbooks.example.com', true])
      }
    }
    for (const row of [null, { ...paid, category: 'research' }, { ...paid, onboarding_complete: undefined }]) assert.strictEqual(needsWebsite(row), false)
  })

  await check('a wrong website is corrected before the first check: new questions, old names dropped, nothing deleted', async () => {
    const s = setup({ client: { name: 'shop.example.com', brand_website: null, brand_aliases: null, onboarding_complete: false } })
    const site = (website, extra) => s.ask('viewer', { client_id: 1, website, ...extra })
    await site('wrong-books.example.com')
    await s.ask()
    s.state.gen = { prompts: GOOD.slice().reverse(), brandName: null }
    assert.strictEqual((await site('right-books.example.com')).status, 'saved')
    const c = s.db.tables.clients[0]
    assert.deepStrictEqual([c.name, c.brand_website, c.brand_aliases, c.first_run_at], ['Right Books', 'right-books.example.com', ['Right Books', 'right-books'], null])
    assert.deepStrictEqual((await s.ask()).questions, GOOD.slice().reverse().slice(0, 5))
    assert.deepStrictEqual([s.db.tables.prompts.length, s.calls.write.length], [12, 2])
    assert.strictEqual((await s.ask('viewer', { client_id: 1, questions: GOOD.slice(0, 5) })).status, 'started')
    assert.strictEqual(s.active().length, 5)
    assert.strictEqual((await site('third.example.com')).status, 'saved')
    assert.strictEqual(c.brand_website, 'right-books.example.com', 'fixed once a check has run')
  })

  await check('website corrections are limited, because each one writes new questions', async () => {
    const s = setup()
    const codes = []
    for (let i = 0; i < 7; i++) { await s.ask(); codes.push((await s.ask('viewer', { client_id: 1, website: `site${i}.example.com` })).code) }
    assert.deepStrictEqual(codes, [200, 200, 200, 200, 400, 400, 400])
  })

  await check('a correction while the questions are being written drops them', async () => {
    const s = setup()
    const write = s.deps.writePrompts
    s.deps.writePrompts = async (...a) => { assert.strictEqual((await s.ask('viewer', { client_id: 1, website: 'other.example.com' })).status, 'saved'); return write(...a) }
    assert.strictEqual((await s.ask()).status, 'in_progress')
    assert.strictEqual(s.db.tables.prompts.length, 0, 'questions for the old website are not kept')
    s.deps.writePrompts = write
    assert.strictEqual((await s.ask()).status, 'confirm')
    assert.strictEqual(s.calls.write[1].domain, 'other.example.com')
  })

  await check('a prepaid account sees engines and price first, and pays only what it saw', async () => {
    const s = setup({ client: { plan: 'wallet_trial' } })
    s.db.tables.wallets.push({ account_id: 10, balance_cents: 500, unit_price_cents: 29, paid_cents: 0, frozen_at: null })
    const shown = await s.ask()
    assert.deepStrictEqual([shown.engines, shown.checks, shown.cents], [['chatgpt', 'gemini'], 10, 290])
    assert.deepStrictEqual((await s.ask()).cents, 290, 'also after a reload')
    const questions = GOOD.slice(0, 5)
    for (const expected_cents of [undefined, 100, '290']) {
      const r = await s.ask('viewer', { client_id: 1, questions, expected_cents })
      assert.strictEqual(r.code, 400)
      assert.match(r.error, /price/)
    }
    assert.deepStrictEqual([s.calls.enqueue.length, s.active().length], [0, 0])
    assert.strictEqual((await s.ask('viewer', { client_id: 1, questions, expected_cents: 290 })).status, 'started')
    assert.deepStrictEqual(s.calls.enqueue[0].activeEngines, ['chatgpt', 'gemini'])
    assert.strictEqual((await s.ask('guest')).status, 'not_eligible')
  })

  await check('a confirm that stops halfway shows the questions again', async () => {
    const s = setup()
    await s.ask()
    s.db.tables.clients[0].first_run_at = new Date(NOW + 5000).toISOString()   // claimed, then the function died
    assert.strictEqual((await s.ask()).status, 'confirm')
    assert.strictEqual((await s.confirm()).status, 'started')
  })

  await check('an admin, a research workspace and a site-less brand are left alone', async () => {
    let s = setup()
    assert.strictEqual((await s.ask('admin')).status, 'not_eligible')
    for (const client of [{ category: 'research' }, { brand_website: '' }, { brand_website: null }, { brand_website: 'linkedin.com' }, { brand_website: 'https://www.linkedin.com/in/someone' }]) {
      s = setup({ client })
      assert.strictEqual((await s.ask()).status, 'not_eligible', JSON.stringify(client))
      assert.deepStrictEqual([s.calls.write.length, s.calls.enqueue.length, s.db.tables.prompts.length], [0, 0, 0])
      assert.strictEqual(s.db.tables.clients[0].first_run_at, null)
    }
  })

  await check('prompts the customer wrote, archived ones included, are never added to or run', async () => {
    for (const is_active of [true, false]) {
      const s = setup()
      s.db.tables.prompts.push({ id: 9, client_id: 1, text: 'mine', is_active })
      assert.strictEqual((await s.ask()).status, 'not_eligible')
      assert.deepStrictEqual([s.calls.write.length, s.calls.enqueue.length, s.db.tables.prompts.length], [0, 0, 1])
    }
  })

  await check('two requests at once: one seeds, the other is told to wait', async () => {
    const s = setup()
    const r = await Promise.all([s.ask(), s.ask()])
    assert.deepStrictEqual(r.map((x) => x.status).sort(), ['confirm', 'in_progress'])
    assert.strictEqual(s.db.tables.prompts.length, 6)
    assert.strictEqual(s.calls.enqueue.length, 0)
    assert.strictEqual(s.calls.write.length, 1)
  })

  await check('a reload mid-run follows the same run; a finished run is not repeated', async () => {
    const s = setup()
    await s.ask()
    await s.confirm()
    s.db.tables.collection_jobs.push({ id: 1, run_id: 77, client_id: 1, status: 'running' })
    assert.deepStrictEqual(await s.ask(), { code: 200, status: 'running', run_id: 77, total_jobs: 5 })
    s.db.tables.collection_jobs[0].status = 'done'
    assert.strictEqual((await s.ask()).status, 'not_eligible')
    assert.strictEqual(s.calls.enqueue.length, 1)
  })

  await check('over a spend limit nothing is claimed, written or queued', async () => {
    const s = setup()
    limits = { blocked: true, reason: 'platform_budget', message: 'EUR 1 of EUR 1' }
    const r = await s.ask()
    assert.deepStrictEqual(r, { code: 200, status: 'unavailable' })
    assert.deepStrictEqual([s.calls.homepage, s.calls.write.length, s.calls.enqueue.length], [0, 0, 0])
    assert.strictEqual(s.db.tables.clients[0].first_run_at, null)
  })

  await check('a failed question call saves nothing and is retried only after the wait', async () => {
    const s = setup()
    s.state.gen = { error: 'http_error' }
    assert.strictEqual((await s.ask()).status, 'unavailable')
    assert.strictEqual(s.db.tables.prompts.length, 0)
    assert.strictEqual((await s.ask()).status, 'unavailable', 'nothing is in progress after a failure')
    s.state.now += CLAIM_MS
    assert.strictEqual((await s.ask()).status, 'unavailable')
    assert.strictEqual(s.calls.write.length, 1)
    s.state.now += RETRY_AFTER_MS
    s.state.gen = { prompts: GOOD }
    assert.strictEqual((await s.ask()).status, 'confirm')
    assert.strictEqual(s.calls.write.length, 2)
  })

  await check('questions saved but not queued: the retry only queues', async () => {
    const s = setup()
    s.state.queue = { skipped: true, reason: 'location read failed' }
    await s.ask()
    assert.strictEqual((await s.confirm()).status, 'unavailable')
    assert.strictEqual(s.active().length, 5)
    s.state.now += RETRY_AFTER_MS + 1000
    // Production returns created_at without a zone.
    for (const p of s.db.tables.prompts) p.created_at = p.created_at.replace('Z', '')
    assert.strictEqual((await s.ask()).status, 'unavailable', 'a second queue failure')
    s.state.now += RETRY_AFTER_MS
    s.state.queue = { runId: 78, totalJobs: 5, skipped: false }
    assert.strictEqual((await s.ask()).status, 'started')
    assert.strictEqual(s.active().length, 5)
    assert.strictEqual(s.calls.write.length, 1)
  })

  await check('after a failed attempt, a prompt the customer adds is not run for them', async () => {
    for (const later of [-CLAIM_MS, 0, 30 * 1000 - CLAIM_MS, 5 * 1000, 5 * 60 * 1000]) {
      const s = setup()
      s.state.gen = { error: 'http_error' }
      await s.ask()
      s.db.tables.prompts.push({ id: 9, client_id: 1, text: 'mine', is_active: true, created_at: new Date(NOW + CLAIM_MS + later + 7).toISOString() })
      s.state.now += 2 * RETRY_AFTER_MS
      assert.strictEqual((await s.ask()).status, 'not_eligible')
      assert.strictEqual(s.calls.enqueue.length, 0)
    }
  })

  await check('a homepage that never answers is dropped in time and the questions are marked as a guess', async () => {
    const s = setup()
    s.deps.readHomepage = () => new Promise(() => {})
    const t0 = Date.now()
    const r = await s.ask()
    assert.deepStrictEqual([r.status, r.picked], ['confirm', 'guess'])
    assert.ok(Date.now() - t0 < HOMEPAGE_MS + 1500)
    assert.strictEqual(s.calls.write[0].homepage, null)
  })

  await check('questions that name the brand are dropped; fewer than 3 left saves nothing', async () => {
    let s = setup()
    s.state.gen = { prompts: ['Is Northwind Books good for bakeries?', ...GOOD.slice(0, 3)] }
    assert.strictEqual((await s.ask()).status, 'confirm')
    assert.deepStrictEqual(s.db.tables.prompts.map((p) => p.text), GOOD.slice(0, 3))
    s = setup()
    s.state.gen = { prompts: ['Is Northwind Books good for bakeries?', ...GOOD.slice(0, 2)] }
    assert.strictEqual((await s.ask()).status, 'unavailable')
    assert.strictEqual(s.db.tables.prompts.length, 0)
  })

  await check('the free check questions are reused, with no paid call when there are enough', async () => {
    let s = setup()
    s.db.tables.prospect_audits.push({ id: 5, domain: 'northwindbooks.example.com', brand_name: null, generated_prompts: GOOD.map((text, id) => ({ id, text })) })
    assert.strictEqual((await s.ask()).status, 'confirm')
    assert.deepStrictEqual([s.calls.homepage, s.calls.write.length], [0, 0])
    s.db.tables.prospect_audits = []
    assert.deepStrictEqual(s.db.tables.prompts.map((p) => p.text), GOOD)
    s = setup()
    s.db.tables.prospect_audits.push({ id: 5, domain: 'northwindbooks.example.com', brand_name: null, generated_prompts: [{ text: 'best companies like northwindbooks' }, { text: GOOD[5] }] })
    await s.ask()
    assert.deepStrictEqual(s.db.tables.prompts.map((p) => p.text), [GOOD[5], ...GOOD.slice(0, 5)])
  })

  await check('an older audit without questions does not hide a newer one that has them', async () => {
    const s = setup()
    s.db.tables.prospect_audits.push({ id: 4, domain: 'northwindbooks.example.com', brand_name: null, generated_prompts: null }, { id: 5, domain: 'northwindbooks.example.com', brand_name: null, generated_prompts: GOOD.map((text, id) => ({ id, text })) })
    await s.ask()
    assert.strictEqual(s.calls.write.length, 0)
  })

  await check('only a name the site declares or its domain spells out is stored', async () => {
    const client = { name: 'Nwbooks', brand_website: 'nwbooks.example.com', brand_aliases: ['Nwbooks', 'nwbooks'] }
    let s = setup({ client })
    s.state.gen = { prompts: GOOD, brandName: 'Zenith Hardware Group' }
    await s.ask()
    assert.deepStrictEqual(s.db.tables.clients[0].brand_aliases, ['Nwbooks', 'nwbooks'], 'a guess is not stored')
    s = setup({ client })
    s.deps.readHomepage = async () => { s.db.tables.clients[0].brand_aliases = ['Nwbooks', 'Edited']; return { signal: 'Books', ogSiteName: 'Northwind Books' } }
    s.state.gen = { prompts: GOOD, brandName: 'Northwind Books' }
    await s.ask()
    assert.deepStrictEqual(s.db.tables.clients[0].brand_aliases, ['Nwbooks', 'Edited', 'Northwind Books'], 'an edit made meanwhile survives')
    assert.deepStrictEqual(ownNames({ domain: 'gokickball.com', modelName: 'Kickball' }), ['Kickball'])
    assert.deepStrictEqual(ownNames({ domain: 'northwind-books.com', modelName: 'Northwind Books' }), ['Northwind Books'])
    assert.deepStrictEqual(ownNames({ domain: 'apextools.com', modelName: 'Zenith Hardware Group' }), [])
    assert.deepStrictEqual(ownNames({ domain: 'apextools.com', modelName: 'Apex' }), [])
    for (const [domain, modelName] of [['book.com', 'Booking.com'], ['face.com', 'Facebook']]) assert.deepStrictEqual(ownNames({ domain, modelName }), [], modelName)
    for (const siteName of ['Blog', 'Shop', 'Linktree', 'Online Shop', 'My Blog']) assert.deepStrictEqual(ownNames({ domain: 'nwbooks.com', siteName }), [], siteName)
    assert.deepStrictEqual(ownNames({ domain: 'nwbooks.com', siteName: 'NW Books' }), ['NW Books'])
  })

  await check('a site that forwards elsewhere does not lend its name', async () => {
    const page = (url) => async () => ({ ok: true, url, buf: Buffer.from('<title>Books and more</title><meta name="description" content="Accounting for small shops"><meta property="og:site_name" content="Other Firm">') })
    assert.strictEqual((await safeHomepage('nwbooks.com', 1000, page('https://www.nwbooks.com/'))).ogSiteName, 'Other Firm')
    assert.strictEqual((await safeHomepage('nwbooks.com', 1000, page('https://nwbooks.ro/'))).ogSiteName, 'Other Firm')
    const moved = await safeHomepage('nwbooks.com', 1000, page('https://otherfirm.com/'))
    assert.ok(moved.signal && moved.ogSiteName === null)
    const profile = await safeHomepage('nwbooks.com', 1000, page('https://linktr.ee/nwbooks'))
    assert.ok(!profile || !profile.signal)
  })

  await check('a prompt added while the questions were written wins', async () => {
    const s = setup()
    const gen = s.state.gen
    Object.defineProperty(s.state, 'gen', { get() { s.db.tables.prompts.push({ id: 50, client_id: 1, text: 'mine', is_active: true }); return gen } })
    assert.strictEqual((await s.ask()).status, 'not_eligible')
    assert.deepStrictEqual(s.db.tables.prompts.map((p) => p.text), ['mine'])
    assert.strictEqual(s.calls.enqueue.length, 0)
    assert.strictEqual(s.db.tables.clients[0].first_run_at, null)
  })

  await check('national domains set the country, generic two-letter ones do not', async () => {
    assert.strictEqual(countryOf('firma.ro'), 'Romania')
    assert.strictEqual(countryOf('shop.co.uk'), countryOf('shop.gb'))
    for (const d of ['tool.io', 'tool.ai', 'tool.co', 'tool.com']) assert.strictEqual(countryOf(d), null, d)
    assert.ok(isPlatformHost('uk.linkedin.com') && isPlatformHost('x.com') && !isPlatformHost('netflix.com') && !isPlatformHost('box.com'))
    assert.ok(isPlatformHost('gmail.com') && isPlatformHost('wordpress.com') && !isPlatformHost('bakery.wordpress.com'))
  })

  await check('the Overview never asks for an admin or in demo, and its copy names no cost', async () => {
    const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')
    assert.ok(/wanted: !isDemoMode && !isRealAdmin/.test(src('pages/Dashboard.tsx')))
    assert.ok(!/credit|quota|billing|budget|error/i.test(src('components/overview/FirstRunHero.tsx')))
    assert.match(src('components/Layout.tsx'), /!affiliateMode && <WebsiteStep \/>/)
    assert.match(src('components/WebsiteStep.tsx'), /isDemoMode \|\| isRealAdmin/)
  })

  console.log(`\n${passed} checks passed`)
}
main().catch((e) => { console.error('FAIL', e); process.exit(1) })
