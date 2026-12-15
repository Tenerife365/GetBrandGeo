/**
 * gsc_sync.test.js - Hybrid Truth ingestion and quadrant job against fakes
 * (docs/arch/hybrid-truth-engine.md 4.8, 5, 7.2, 7.3; build plan stage 4).
 * No network, no database. The service-account key is generated here.
 * Run: node tests/gsc_sync.test.js
 */
require('./helpers/ts_require')
const assert = require('assert')
const crypto = require('crypto')
const path = require('path')
const { createFakeGscDb } = require('./helpers/fake_gsc_db')

const FN = path.join(__dirname, '..', 'netlify', 'functions')
const S = require(path.join(FN, '_gsc_sync.js'))
const Qd = require(path.join(FN, '_gsc_quadrants.js'))
const worker = require(path.join(FN, 'gsc-sync-background.js'))

let passed = 0
async function check(name, fn) { await fn(); passed++; console.log(`ok ${passed} - ${name}`) }

// LA today 2026-05-23, so the newest final date is 2026-05-20.
const NOW = new Date('2026-05-23T18:00:00Z')
const noSleep = async () => {}

function res(status, body) {
  const text = body === undefined ? '' : JSON.stringify(body)
  return { ok: status >= 200 && status < 300, status, text: async () => text }
}

// Fake Search Console: two pages per type; the AI scope shows page a only.
function fakeGsc({ failOnDate = null, failStatus = 429 } = {}) {
  const calls = []
  const fetchImpl = async (url, init) => {
    if (url === 'https://oauth2.googleapis.com/token') return res(200, { access_token: 'tok' })
    const body = JSON.parse(init.body)
    calls.push(body)
    if (failOnDate && body.startDate === failOnDate) return res(failStatus)
    const gen = body.scope === 'generativeAi'
    if (!body.dimensions) return res(200, { rows: [{ clicks: gen ? 2 : 20, impressions: gen ? 40 : 400, position: 5 }] })
    const rows = [{ keys: ['https://www.example.com/a/?utm_source=x'], clicks: gen ? 2 : 12, impressions: gen ? 40 : 240, position: 3 }]
    if (!gen) rows.push({ keys: ['https://example.com/b'], clicks: 8, impressions: 160, position: 6 })
    return res(200, { rows })
  }
  return { calls, fetchImpl }
}

function seedBase(db, conn = {}) {
  db.seed('clients', [
    { id: 1, plan: 'growth' }, { id: 2, plan: 'essentials' }, { id: 3, plan: 'managed' },
  ])
  db.seed('gsc_connections', [
    { id: 11, client_id: 1, property: 'sc-domain:example.com', auth_method: 'service_account', status: 'pending', backfill_from: '2026-05-18', synced_through: null, last_sync_at: null, ...conn },
  ])
}

async function main() {
  await check('dueConnections: plan gate (D1), status, Route A only, daily re-fetch', async () => {
    const db = createFakeGscDb()
    db.seed('clients', [{ id: 1, plan: 'growth' }, { id: 2, plan: 'essentials' }, { id: 3, plan: 'managed' }, { id: 4, plan: 'pro' }])
    db.seed('gsc_connections', [
      { id: 1, client_id: 1, auth_method: 'service_account', status: 'active', synced_through: '2026-05-20', last_sync_at: '2026-05-23T10:00:00Z' },
      { id: 2, client_id: 2, auth_method: 'service_account', status: 'active', synced_through: null },
      { id: 3, client_id: 3, auth_method: 'oauth', status: 'active', synced_through: null },
      { id: 4, client_id: 3, auth_method: 'service_account', status: 'error', synced_through: null },
      { id: 5, client_id: 4, auth_method: 'service_account', status: 'active', synced_through: '2026-05-19', last_sync_at: '2026-05-23T10:00:00Z' },
      { id: 6, client_id: 3, auth_method: 'service_account', status: 'active', synced_through: '2026-05-20', last_sync_at: '2026-05-22T10:00:00Z' },
    ])
    const due = await S.dueConnections(db, { now: NOW })
    assert.deepStrictEqual(due.map((c) => c.id), [6, 5], 'least recently synced first (re-review N2)')
    const byId = await S.dueConnections(db, { now: NOW, ids: [1, 2] })
    assert.deepStrictEqual(byId.map((c) => c.id), [1], 'ids still pass the plan gate')
  })

  await check('syncRange: first run from backfill_from, later from synced_through minus 3, never before the floor', async () => {
    assert.deepStrictEqual(S.syncRange({ backfill_from: '2026-05-18', synced_through: null }, NOW), { start: '2026-05-18', end: '2026-05-20' })
    assert.deepStrictEqual(S.syncRange({ backfill_from: '2026-05-18', synced_through: '2026-05-20' }, NOW), { start: '2026-05-18', end: '2026-05-20' })
    const later = new Date('2026-06-30T18:00:00Z')
    assert.deepStrictEqual(S.syncRange({ backfill_from: '2026-05-18', synced_through: '2026-06-20' }, later), { start: '2026-06-17', end: '2026-06-27' })
    assert.deepStrictEqual(S.syncRange({ backfill_from: '2026-01-01', synced_through: null }, NOW).start, '2026-05-18')
  })

  await check('syncConnection: writes both scopes in one row, normalizes pages, advances synced_through', async () => {
    const db = createFakeGscDb()
    seedBase(db)
    const g = fakeGsc()
    const conn = db.tables.gsc_connections[0]
    const r = await S.syncConnection(db, { ...conn }, { token: 'tok', fetchImpl: g.fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(r.error, null)
    assert.strictEqual(r.dates_written, 3)
    assert.strictEqual(r.requests, 36)
    assert.strictEqual(r.complete, true)
    assert.strictEqual(r.synced_through, '2026-05-20')
    assert.strictEqual(db.tables.gsc_property_daily.length, 9)
    const web = db.tables.gsc_property_daily.find((x) => x.date === '2026-05-18' && x.search_type === 'web')
    assert.deepStrictEqual([web.overall_clicks, web.gen_clicks, web.client_id, web.connection_id], [20, 2, 1, 11])
    assert.ok(!('scope' in web), 'no scope column')
    const pageA = db.tables.gsc_page_daily.find((x) => x.date === '2026-05-18' && x.search_type === 'web' && x.page_norm === 'example.com/a')
    assert.deepStrictEqual([pageA.overall_clicks, pageA.gen_clicks], [12, 2])
    const pageB = db.tables.gsc_page_daily.find((x) => x.date === '2026-05-18' && x.search_type === 'web' && x.page_norm === 'example.com/b')
    assert.deepStrictEqual([pageB.gen_clicks, pageB.gen_impressions], [0, 0], 'absent AI side is 0, never null')
    const c = db.tables.gsc_connections[0]
    assert.deepStrictEqual([c.status, c.synced_through, c.last_error], ['active', '2026-05-20', null])
  })

  await check('syncConnection: a re-run is idempotent and synced_through never moves back', async () => {
    const db = createFakeGscDb()
    seedBase(db, { status: 'active', synced_through: '2026-05-20' })
    const g = fakeGsc()
    const r = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, { token: 'tok', fetchImpl: g.fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(r.dates_written, 3)
    assert.strictEqual(db.tables.gsc_property_daily.length, 9, 'upserts, no duplicates')
    assert.strictEqual(db.tables.gsc_connections[0].synced_through, '2026-05-20')
  })

  await check('syncConnection: rate_limited stops the run and keeps progress; a partial date is not counted', async () => {
    const db = createFakeGscDb()
    seedBase(db)
    const g = fakeGsc({ failOnDate: '2026-05-19', failStatus: 429 })
    const r = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, { token: 'tok', fetchImpl: g.fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(r.error, 'rate_limited')
    assert.strictEqual(r.synced_through, '2026-05-18')
    assert.strictEqual(r.complete, false)
    const c = db.tables.gsc_connections[0]
    assert.deepStrictEqual([c.status, c.synced_through, c.last_error], ['active', '2026-05-18', 'rate_limited'])
    assert.ok(!db.tables.gsc_property_daily.some((x) => x.date === '2026-05-19'))
  })

  await check('syncConnection: access_lost marks the connection error', async () => {
    const db = createFakeGscDb()
    seedBase(db, { status: 'active', synced_through: '2026-05-20' })
    const g = fakeGsc({ failOnDate: '2026-05-18', failStatus: 403 })
    const r = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, { token: 'tok', fetchImpl: g.fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(r.error, 'access_lost')
    const c = db.tables.gsc_connections[0]
    assert.deepStrictEqual([c.status, c.last_error, c.synced_through], ['error', 'access_lost', '2026-05-20'])
  })

  await check('syncConnection: the deadline stops between dates, not inside one', async () => {
    const db = createFakeGscDb()
    seedBase(db)
    const g = fakeGsc()
    let t = 0
    const r = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, {
      token: 'tok', fetchImpl: g.fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0,
      clock: () => t, deadline: 0,
    })
    assert.strictEqual(r.dates_written, 0)
    assert.strictEqual(r.complete, false)
    t = 0
    let n = 0
    const r2 = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, {
      token: 'tok', fetchImpl: g.fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0,
      clock: () => (n++ === 0 ? 0 : 5), deadline: 1,
    })
    assert.strictEqual(r2.dates_written, 1)
    assert.strictEqual(r2.complete, false)
    assert.strictEqual(r2.error, null)
  })

  await check('parseConnectionIds keeps positive integers only, capped', async () => {
    assert.deepStrictEqual(S.parseConnectionIds(JSON.stringify({ connection_ids: [3, 3, -1, 'x', 1.5, 7] })), [3, 7])
    assert.strictEqual(S.parseConnectionIds('{}'), null)
    assert.strictEqual(S.parseConnectionIds('not json'), null)
  })

  await check('buildSnapshot: citations map prompts to pages, daily dedupe, errors and retired engines excluded', async () => {
    const cur = [
      { page_norm: 'example.com/a', overall_clicks: 100, overall_impressions: 2000, gen_clicks: 20, gen_impressions: 300, variants: 2 },
      { page_norm: 'example.com/b', overall_clicks: 10, overall_impressions: 300, gen_clicks: 0, gen_impressions: 40, variants: 1 },
    ]
    const prev = [{ page_norm: 'example.com/a', overall_clicks: 50, overall_impressions: 1000, gen_clicks: 10, gen_impressions: 100 }]
    const answers = [
      // Prompt 1, Google AI Mode, two runs the same day: only the newest counts.
      { id: 1, prompt_id: 1, llm: 'ai_overview', checked_at: '2026-05-20T08:00:00', status: 'ok', brand_mentioned: false, citations: [] },
      { id: 2, prompt_id: 1, llm: 'ai_overview', checked_at: '2026-05-20T09:00:00', status: 'ok', brand_mentioned: true,
        citations: [{ link: 'https://www.example.com/a/#:~:text=best', title: 't' }, { link: 'https://other.example/x' }] },
      { id: 3, prompt_id: 1, llm: 'chatgpt', checked_at: '2026-05-20T09:00:00', status: 'ok', brand_mentioned: true, citations: null },
      { id: 4, prompt_id: 1, llm: 'gemini', checked_at: '2026-05-20T09:00:00', status: 'error', brand_mentioned: false },
      { id: 5, prompt_id: 1, llm: 'meta', checked_at: '2026-05-20T09:00:00', status: 'ok', brand_mentioned: false },
      // Prompt 9 is archived: ignored even though it cites page b.
      { id: 6, prompt_id: 9, llm: 'ai_overview', checked_at: '2026-05-20T09:00:00', status: 'ok', brand_mentioned: true, citations: [{ link: 'https://example.com/b' }] },
    ]
    const snap = Qd.buildSnapshot({ curPages: cur, prevPages: prev, activePromptIds: [1, 2], promptPages: [], answers })
    assert.deepStrictEqual(snap.citationLinks, [{ prompt_id: 1, page_norm: 'example.com/a' }])
    const a = snap.pages.find((p) => p.page_norm === 'example.com/a')
    const b = snap.pages.find((p) => p.page_norm === 'example.com/b')
    assert.strictEqual(a.metrics.prompt_visibility, 1, 'the one deduped AI Mode answer cites page a')
    assert.strictEqual(a.metrics.prompt_visibility_source, 'citation_rate')
    assert.strictEqual(a.metrics.prompt_count, 1)
    assert.strictEqual(a.metrics.gen_clicks_prev, 10)
    assert.strictEqual(a.metrics.impressions_upper_bound, true)
    assert.strictEqual(a.quadrant, 'validated_winner')
    assert.strictEqual(b.metrics.has_prompts, false)
    assert.strictEqual(b.quadrant, 'hidden_ai_demand')
  })

  await check('buildSnapshot: manual mappings count; mention rate is used when no engine stores citations', async () => {
    const cur = [{ page_norm: 'example.com/c', overall_clicks: 100, overall_impressions: 2000, gen_clicks: 1, gen_impressions: 900 }]
    const answers = [
      { id: 1, prompt_id: 2, llm: 'chatgpt', checked_at: '2026-05-20T09:00:00', status: 'ok', brand_mentioned: true },
      { id: 2, prompt_id: 2, llm: 'claude', checked_at: '2026-05-20T09:00:00', status: 'ok', brand_mentioned: false },
    ]
    const snap = Qd.buildSnapshot({ curPages: cur, prevPages: [], activePromptIds: [2], promptPages: [{ prompt_id: 2, page_norm: 'example.com/c' }], answers })
    const c = snap.pages[0]
    assert.strictEqual(c.metrics.prompt_visibility, 0.5)
    assert.strictEqual(c.metrics.prompt_visibility_source, 'mention_rate')
    assert.strictEqual(c.quadrant, 'zero_click_trap')
  })

  // Worker, end to end against fakes.
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
  const KEY = JSON.stringify({ client_email: 'reader@test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) })

  function workerDb({ key = KEY } = {}) {
    const db = createFakeGscDb({
      rpc: {
        gsc_service_account_key: () => ({ data: key, error: null }),
        gsc_page_window: (args, d) => pageWindow(args, d),
      },
    })
    seedBase(db)
    db.seed('prompts', [{ id: 1, client_id: 1, is_active: true }])
    db.seed('ai_results', [
      { id: 1, client_id: 1, prompt_id: 1, llm: 'ai_overview', checked_at: '2026-05-19T09:00:00', status: 'ok', brand_mentioned: true, citations: [{ link: 'https://example.com/a' }] },
    ])
    return db
  }

  // Mirrors public.gsc_page_window: by CONNECTION, ordered by page, paged.
  function pageWindow({ p_connection_id, p_from, p_to, p_after, p_limit }, d) {
          const by = new Map()
          for (const r of d.tables.gsc_page_daily || []) {
            if (r.connection_id !== p_connection_id || r.date < p_from || r.date > p_to) continue
            const x = by.get(r.page_norm) || { page_norm: r.page_norm, overall_clicks: 0, overall_impressions: 0, gen_clicks: 0, gen_impressions: 0, raws: new Set() }
            x.overall_clicks += r.overall_clicks; x.overall_impressions += r.overall_impressions
            x.gen_clicks += r.gen_clicks; x.gen_impressions += r.gen_impressions; x.raws.add(r.page_raw)
            by.set(r.page_norm, x)
          }
          const all = [...by.values()].map(({ raws, ...x }) => ({ ...x, variants: raws.size }))
            .sort((a, b) => (a.page_norm < b.page_norm ? -1 : 1))
          const lim = Math.min(Math.max(p_limit, 1), 1000)
          const rest = p_after === null || p_after === undefined ? all : all.filter((x) => x.page_norm > p_after)
          return { data: rest.slice(0, lim), error: null }
  }

  const KEY_ENV = 'k'.repeat(32)
  const authed = (body = '{}') => ({ httpMethod: 'POST', headers: { 'x-internal-key': KEY_ENV }, body })

  await check('worker gate: 503 when the key is unset, 401 when missing or wrong', async () => {
    delete process.env.INTERNAL_AUDIT_KEY
    assert.strictEqual((await worker._run(authed(), { db: workerDb() })).statusCode, 503)
    process.env.INTERNAL_AUDIT_KEY = KEY_ENV
    assert.strictEqual((await worker._run({ httpMethod: 'POST', headers: {}, body: '{}' }, { db: workerDb() })).statusCode, 401)
    assert.strictEqual((await worker._run({ httpMethod: 'POST', headers: { 'x-internal-key': 'x'.repeat(32) }, body: '{}' }, { db: workerDb() })).statusCode, 401)
  })

  await check('worker: no Vault key writes a failed job_runs row and makes no Google call', async () => {
    const db = workerDb({ key: null })
    let fetched = 0
    await worker._run(authed(), { db, now: () => NOW, fetchImpl: async () => { fetched++; return res(200, {}) } })
    assert.strictEqual(fetched, 0)
    const jr = db.tables.job_runs[0]
    assert.deepStrictEqual([jr.job, jr.ok, jr.detail.error], ['gsc-sync-worker', false, 'no_credentials'])
  })

  await check('worker: syncs, computes the snapshot, maps citations, records counts only', async () => {
    const db = workerDb()
    const g = fakeGsc()
    const out = await worker._run(authed(), { db, now: () => NOW, fetchImpl: g.fetchImpl, sleep: noSleep, throttleMs: 0 })
    assert.strictEqual(out.statusCode, 200)
    const jr = db.tables.job_runs[0]
    assert.strictEqual(jr.job, 'gsc-sync-worker')
    assert.strictEqual(jr.ok, true)
    assert.strictEqual(jr.detail.dates_written, 3)
    assert.strictEqual(jr.detail.quadrants, 1)
    assert.ok(!JSON.stringify(jr.detail).includes('PRIVATE KEY'))
    assert.ok(!JSON.stringify(jr.detail).includes('tok'), 'no token in the log row')
    const snap = db.tables.gsc_page_quadrants
    assert.ok(snap.length >= 1)
    assert.ok(snap.every((r) => r.as_of === '2026-05-20' && r.client_id === 1))
    assert.deepStrictEqual(db.tables.prompt_pages, [{ prompt_id: 1, page_norm: 'example.com/a', client_id: 1, source: 'citation' }])
  })

  await check('worker: an unfinished backfill self-chains with the remaining ids', async () => {
    const db = workerDb()
    const g = fakeGsc()
    let chained = null
    let t = 0
    await worker._run(authed(), {
      db, now: () => NOW, fetchImpl: g.fetchImpl, sleep: noSleep, throttleMs: 0,
      clock: () => (t += 1000), budgetMs: 2500, selfChain: async (ids, chain) => { chained = { ids, chain } },
    })
    assert.deepStrictEqual(chained, { ids: [11], chain: 1 })
  })

  // ── review fixes (docs/qa/hybrid-truth-phase2-review-2026-12-15.md) ──

  await check('F2: a disconnect during a sync is never turned back to active', async () => {
    const db = createFakeGscDb()
    seedBase(db)
    const g = fakeGsc()
    let calls = 0
    const fetchImpl = async (url, init) => {
      const r = await g.fetchImpl(url, init)
      if (++calls === 12) db.tables.gsc_connections[0].status = 'revoked'   // admin disconnects after date 1
      return r
    }
    const r = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, { token: 'tok', fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(r.revoked, true)
    assert.strictEqual(r.complete, false)
    assert.strictEqual(db.tables.gsc_connections[0].status, 'revoked')
    assert.strictEqual(r.dates_written, 1)
  })

  await check('F6: synced_through in the database never moves back under an overlapping run', async () => {
    const db = createFakeGscDb()
    seedBase(db, { status: 'active', synced_through: '2026-05-20' })
    const g = fakeGsc()
    // This run read the row before the other run advanced it.
    const stale = { ...db.tables.gsc_connections[0], synced_through: null }
    await S.syncConnection(db, stale, { token: 'tok', fetchImpl: g.fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(db.tables.gsc_connections[0].synced_through, '2026-05-20')
    assert.strictEqual(db.tables.gsc_connections[0].status, 'active')
  })

  await check('F4: the cap applies after the due and plan filters', async () => {
    const db = createFakeGscDb({ maxRows: 1000 })
    db.seed('clients', [{ id: 1, plan: 'growth' }])
    const rows = []
    for (let i = 1; i <= 60; i++) {
      rows.push({ id: i, client_id: 1, auth_method: 'service_account', status: 'active',
        synced_through: i === 51 ? null : '2026-05-20', last_sync_at: '2026-05-23T10:00:00Z' })
    }
    db.seed('gsc_connections', rows)
    const due = await S.dueConnections(db, { now: NOW })
    assert.deepStrictEqual(due.map((c) => c.id), [51])
  })

  await check('F8: a URL past the key limit is skipped and counted, the date still lands', async () => {
    const db = createFakeGscDb()
    seedBase(db)
    const g = fakeGsc()
    const fetchImpl = async (url, init) => {
      const r = await g.fetchImpl(url, init)
      const b = init && init.body ? JSON.parse(init.body) : null
      if (b && b.dimensions && b.scope === 'overall' && b.type === 'web') {
        const data = JSON.parse(await r.text())
        data.rows.push({ keys: ['https://example.com/' + 'x'.repeat(3000)], clicks: 1, impressions: 2 })
        return res(200, data)
      }
      return r
    }
    const r = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, { token: 'tok', fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(r.error, null)
    assert.strictEqual(r.skipped_long_urls, 3)
    assert.ok(db.tables.gsc_page_daily.every((x) => x.page_raw.length <= 2048))
  })

  await check('F1 and F3: the quadrant job reads its own connection only, past 1,000 pages', async () => {
    const db = createFakeGscDb({ maxRows: 1000, rpc: { gsc_page_window: (args, d) => pageWindow(args, d) } })
    db.seed('prompts', [])
    const day = []
    for (let i = 0; i < 1500; i++) {
      day.push({ connection_id: 11, client_id: 1, date: '2026-05-19', search_type: 'web', page_raw: `https://example.com/p${i}`,
        page_norm: `example.com/p${String(i).padStart(4, '0')}`, overall_clicks: 10, overall_impressions: 100, gen_clicks: 1, gen_impressions: 10 })
    }
    // A revoked connection of the same client with the same pages: must not double them.
    day.push({ connection_id: 10, client_id: 1, date: '2026-05-19', search_type: 'web', page_raw: 'https://example.com/p0',
      page_norm: 'example.com/p0000', overall_clicks: 10, overall_impressions: 100, gen_clicks: 1, gen_impressions: 10 })
    db.seed('gsc_page_daily', day)
    const out = await Qd.computeClientQuadrants(db, { connectionId: 11, clientId: 1, asOf: '2026-05-20', now: NOW })
    assert.strictEqual(out.pages, 1500)
    const first = db.tables.gsc_page_quadrants.find((r) => r.page_norm === 'example.com/p0000')
    assert.strictEqual(first.metrics.overall_impressions, 100, 'not doubled by the revoked connection')
    assert.ok(db.tables.gsc_page_quadrants.every((r) => r.connection_id === 11))
  })

  await check('F7: a recompute deletes snapshot rows it did not write', async () => {
    const db = createFakeGscDb({ rpc: { gsc_page_window: (args, d) => pageWindow(args, d) } })
    db.seed('prompts', [])
    db.seed('gsc_page_daily', [{ connection_id: 11, client_id: 1, date: '2026-05-19', search_type: 'web', page_raw: 'https://example.com/a',
      page_norm: 'example.com/a', overall_clicks: 10, overall_impressions: 100, gen_clicks: 1, gen_impressions: 10 }])
    db.seed('gsc_page_quadrants', [
      { connection_id: 11, client_id: 1, as_of: '2026-05-20', page_norm: 'example.com/gone', quadrant: 'ai_visibility_gap', metrics: {}, computed_at: '2026-05-22T00:00:00.000Z' },
      { connection_id: 11, client_id: 1, as_of: '2026-05-19', page_norm: 'example.com/older', quadrant: null, metrics: {}, computed_at: '2026-05-21T00:00:00.000Z' },
    ])
    await Qd.computeClientQuadrants(db, { connectionId: 11, clientId: 1, asOf: '2026-05-20', now: NOW })
    const pages = db.tables.gsc_page_quadrants.map((r) => `${r.as_of}:${r.page_norm}`).sort()
    assert.deepStrictEqual(pages, ['2026-05-19:example.com/older', '2026-05-20:example.com/a'])
  })

  await check('F9: chain is clamped; a negative value cannot skip MAX_CHAIN', async () => {
    let t = 0
    const run = async (chainValue) => {
      const db = workerDb()
      let chained = null
      t = 0
      await worker._run(authed(JSON.stringify({ chain: chainValue })), {
        db, now: () => NOW, fetchImpl: fakeGsc().fetchImpl, sleep: noSleep, throttleMs: 0,
        clock: () => (t += 1000), budgetMs: 2500, selfChain: async (ids, chain) => { chained = chain },
      })
      return chained
    }
    assert.strictEqual(await run(-50), 1)
    assert.strictEqual(await run(999), null, 'at the cap, no further chain')
  })

  // ── re-review fixes (docs/qa/hybrid-truth-phase2-rereview-2026-12-15.md) ──

  await check('N1: a body cut off mid-read is never written as a day of zeros', async () => {
    const db = createFakeGscDb()
    seedBase(db)
    const g = fakeGsc()
    // Every success body on 2026-05-19 fails while being read (the timeout abort).
    const fetchImpl = async (url, init) => {
      const r = await g.fetchImpl(url, init)
      const b = init && init.body && url.includes('searchAnalytics') ? JSON.parse(init.body) : null
      if (b && b.startDate === '2026-05-19') return { ok: true, status: 200, text: async () => { throw new Error('aborted') } }
      return r
    }
    const r = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, { token: 'tok', fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(r.error, 'network_error')
    assert.strictEqual(r.synced_through, '2026-05-18')
    assert.ok(!db.tables.gsc_property_daily.some((x) => x.date === '2026-05-19'), 'no zero row for the failed date')
  })

  await check('N2: least recently synced connections go first, so none starves', async () => {
    const db = createFakeGscDb({ maxRows: 1000 })
    db.seed('clients', [{ id: 1, plan: 'growth' }])
    const rows = []
    for (let i = 1; i <= 60; i++) {
      rows.push({ id: i, client_id: 1, auth_method: 'service_account', status: 'active', synced_through: '2026-05-20',
        last_sync_at: i <= 50 ? '2026-05-22T07:00:00Z' : '2026-05-21T07:00:00Z' })
    }
    db.seed('gsc_connections', rows)
    const due = await S.dueConnections(db, { now: NOW })
    assert.strictEqual(due.length, 50)
    assert.deepStrictEqual(due.slice(0, 10).map((c) => c.id), [51, 52, 53, 54, 55, 56, 57, 58, 59, 60])
    const all = await S.dueConnections(db, { now: NOW, limit: 2000 })
    assert.strictEqual(all.length, 60)
  })

  await check('N3: active prompts are read past 1,000 for the page mapping', async () => {
    const db = createFakeGscDb({ maxRows: 1000, rpc: { gsc_page_window: (args, d) => pageWindow(args, d) } })
    const prompts = []
    for (let i = 1; i <= 1200; i++) prompts.push({ id: i, client_id: 1, is_active: true })
    db.seed('prompts', prompts)
    db.seed('prompt_pages', [{ prompt_id: 1100, client_id: 1, page_norm: 'example.com/a', source: 'manual' }])
    db.seed('gsc_page_daily', [{ connection_id: 11, client_id: 1, date: '2026-05-19', search_type: 'web', page_raw: 'https://example.com/a',
      page_norm: 'example.com/a', overall_clicks: 10, overall_impressions: 100, gen_clicks: 1, gen_impressions: 30 }])
    await Qd.computeClientQuadrants(db, { connectionId: 11, clientId: 1, asOf: '2026-05-20', now: NOW })
    const row = db.tables.gsc_page_quadrants[0]
    assert.strictEqual(row.metrics.has_prompts, true)
    assert.notStrictEqual(row.quadrant, 'hidden_ai_demand')
  })

  await check('N4: the URL limit counts bytes, so a long non-ASCII URL is skipped', async () => {
    const db = createFakeGscDb()
    seedBase(db)
    const g = fakeGsc()
    const longJa = 'https://example.com/' + '\u65e5'.repeat(1000)   // 1,020 characters, 3,020 bytes
    const fetchImpl = async (url, init) => {
      const r = await g.fetchImpl(url, init)
      const b = init && init.body ? JSON.parse(init.body) : null
      if (b && b.dimensions && b.scope === 'overall' && b.type === 'web') {
        const data = JSON.parse(await r.text())
        data.rows.push({ keys: [longJa], clicks: 1, impressions: 2 })
        return res(200, data)
      }
      return r
    }
    const r = await S.syncConnection(db, { ...db.tables.gsc_connections[0] }, { token: 'tok', fetchImpl, sleep: noSleep, now: NOW, throttleMs: 0 })
    assert.strictEqual(r.skipped_long_urls, 3)
    assert.ok(db.tables.gsc_page_daily.every((x) => Buffer.byteLength(x.page_raw, 'utf8') <= 2048))
  })

  await check('N5: the page window is keyset-paged on page_norm', async () => {
    const calls = []
    const db = createFakeGscDb({ maxRows: 1000, rpc: { gsc_page_window: (args, d) => { calls.push(args); return pageWindow(args, d) } } })
    db.seed('prompts', [])
    const day = []
    for (let i = 0; i < 1200; i++) {
      day.push({ connection_id: 11, client_id: 1, date: '2026-05-19', search_type: 'web', page_raw: `https://example.com/p${i}`,
        page_norm: `example.com/p${String(i).padStart(4, '0')}`, overall_clicks: 1, overall_impressions: 100, gen_clicks: 0, gen_impressions: 0 })
    }
    db.seed('gsc_page_daily', day)
    const out = await Qd.computeClientQuadrants(db, { connectionId: 11, clientId: 1, asOf: '2026-05-20', now: NOW })
    assert.strictEqual(out.pages, 1200)
    const cur = calls.filter((c) => c.p_from === '2026-04-23')
    assert.deepStrictEqual(cur.map((c) => c.p_after), [null, 'example.com/p0999'])
    assert.ok(calls.every((c) => !('p_offset' in c)))
  })

  console.log(`\n${passed} checks passed`)
}

main().catch((e) => { console.error('FAIL', e); process.exit(1) })
