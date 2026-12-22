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
  db.tables.clients = [{ id: 1, name: 'Northwind Books', category: null, brand_website: 'northwindbooks.example.com', brand_aliases: ['Northwind Books'], first_run_at: null, ...client }]
  for (const t of ['prompts', 'collection_runs', 'collection_jobs', 'prospect_audits']) db.tables[t] = []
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
  return { db, calls, state, deps, ask }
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

  await check('a new account gets 5 questions and one queued run', async () => {
    const s = setup()
    assert.deepStrictEqual(await s.ask(), { code: 200, status: 'started', run_id: 77, total_jobs: 5, picked: 'site' })
    const ps = s.db.tables.prompts
    assert.deepStrictEqual(ps.map((p) => p.text), GOOD.slice(0, 5))
    assert.deepStrictEqual(ps.map((p) => p.position), [1, 2, 3, 4, 5])
    assert.ok(ps.every((p) => p.client_id === 1 && p.is_active === true && p.category === 'general'))
    assert.deepStrictEqual(s.calls.enqueue, [{ clientId: 1, force: false, trigger: 'scheduled', createdBy: 'u-viewer' }])
    assert.strictEqual(s.calls.kick, 1)
    assert.ok(s.db.tables.clients[0].first_run_at)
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
    assert.deepStrictEqual(r.map((x) => x.status).sort(), ['in_progress', 'started'])
    assert.strictEqual(s.db.tables.prompts.length, 5)
    assert.strictEqual(s.calls.enqueue.length, 1)
    assert.strictEqual(s.calls.write.length, 1)
  })

  await check('a reload mid-run follows the same run; a finished run is not repeated', async () => {
    const s = setup()
    await s.ask()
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
    assert.strictEqual((await s.ask()).status, 'started')
    assert.strictEqual(s.calls.write.length, 2)
  })

  await check('questions saved but not queued: the retry only queues', async () => {
    const s = setup()
    s.state.queue = { skipped: true, reason: 'location read failed' }
    assert.strictEqual((await s.ask()).status, 'unavailable')
    assert.strictEqual(s.db.tables.prompts.length, 5)
    s.state.now += RETRY_AFTER_MS
    // Production returns created_at without a zone.
    for (const p of s.db.tables.prompts) p.created_at = p.created_at.replace('Z', '')
    assert.strictEqual((await s.ask()).status, 'unavailable', 'a second queue failure')
    s.state.now += RETRY_AFTER_MS
    s.state.queue = { runId: 78, totalJobs: 5, skipped: false }
    const r = await s.ask()
    assert.deepStrictEqual([r.status, r.picked], ['started', undefined])
    assert.strictEqual(s.db.tables.prompts.length, 5)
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
    assert.deepStrictEqual([r.status, r.picked], ['started', 'guess'])
    assert.ok(Date.now() - t0 < HOMEPAGE_MS + 1500)
    assert.strictEqual(s.calls.write[0].homepage, null)
  })

  await check('questions that name the brand are dropped; fewer than 3 left saves nothing', async () => {
    let s = setup()
    s.state.gen = { prompts: ['Is Northwind Books good for bakeries?', ...GOOD.slice(0, 3)] }
    assert.strictEqual((await s.ask()).status, 'started')
    assert.deepStrictEqual(s.db.tables.prompts.map((p) => p.text), GOOD.slice(0, 3))
    s = setup()
    s.state.gen = { prompts: ['Is Northwind Books good for bakeries?', ...GOOD.slice(0, 2)] }
    assert.strictEqual((await s.ask()).status, 'unavailable')
    assert.strictEqual(s.db.tables.prompts.length, 0)
  })

  await check('the free check questions are reused, with no paid call when there are enough', async () => {
    let s = setup()
    s.db.tables.prospect_audits.push({ id: 5, domain: 'northwindbooks.example.com', brand_name: null, generated_prompts: GOOD.map((text, id) => ({ id, text })) })
    assert.strictEqual((await s.ask()).status, 'started')
    assert.deepStrictEqual([s.calls.homepage, s.calls.write.length], [0, 0])
    s.db.tables.prospect_audits = []
    assert.deepStrictEqual(s.db.tables.prompts.map((p) => p.text), GOOD.slice(0, 5))
    s = setup()
    s.db.tables.prospect_audits.push({ id: 5, domain: 'northwindbooks.example.com', brand_name: null, generated_prompts: [{ text: 'best companies like northwindbooks' }, { text: GOOD[5] }] })
    await s.ask()
    assert.deepStrictEqual(s.db.tables.prompts.map((p) => p.text), [GOOD[5], ...GOOD.slice(0, 4)])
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
  })

  console.log(`\n${passed} checks passed`)
}
main().catch((e) => { console.error('FAIL', e); process.exit(1) })
