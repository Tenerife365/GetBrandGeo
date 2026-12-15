/**
 * gsc_endpoints.test.js - gates and contracts of gsc-schedule, gsc-connect and
 * gsc-report (docs/arch/hybrid-truth-engine.md 5.1, 8.3, 10; build plan stage 4).
 *
 * Fakes: _auth.js (a requireAuth that honours adminOnly and clientId the way
 * the real one does), the database (tests/helpers/fake_gsc_db.js) and fetch.
 * No network. Fixtures name no real client.
 * Run: node tests/gsc_endpoints.test.js
 */
const assert = require('assert')
const crypto = require('crypto')
const path = require('path')
const Module = require('module')
const { createFakeGscDb } = require('./helpers/fake_gsc_db')

const FN = path.join(__dirname, '..', 'netlify', 'functions')

let passed = 0
async function check(name, fn) { await fn(); passed++; console.log(`ok ${passed} - ${name}`) }

function installModule(resolved, exportsObj) {
  const m = new Module(resolved, null)
  m.filename = resolved; m.loaded = true; m.exports = exportsObj
  require.cache[resolved] = m
}

const PROFILES = {
  'tok-admin':   { id: '00000000-0000-4000-8000-0000000000a1', role: 'admin',  client_id: null },
  'tok-viewerA': { id: '00000000-0000-4000-8000-0000000000b1', role: 'viewer', client_id: 1 },
}
installModule(path.join(FN, '_auth.js'), {
  async requireAuth(event, { adminOnly = false, clientId = null } = {}) {
    const h = (event.headers && (event.headers.authorization || event.headers.Authorization)) || ''
    const token = h.startsWith('Bearer ') ? h.slice(7) : ''
    const p = PROFILES[token]
    if (!p) return { response: { statusCode: 401, headers: {}, body: JSON.stringify({ error: 'Unauthorized: missing token' }) } }
    if (adminOnly && p.role !== 'admin') return { response: { statusCode: 403, headers: {}, body: JSON.stringify({ error: 'Forbidden: admin access required' }) } }
    if (clientId !== null && clientId !== undefined && p.role !== 'admin' && String(p.client_id) !== String(clientId)) {
      return { response: { statusCode: 403, headers: {}, body: JSON.stringify({ error: 'Forbidden: client mismatch' }) } }
    }
    return { user: { id: p.id }, profile: { role: p.role, client_id: p.client_id }, supabase: {}, headers: { 'Content-Type': 'application/json' } }
  },
})

const schedule = require(path.join(FN, 'gsc-schedule.js'))
const connect = require(path.join(FN, 'gsc-connect.js'))
const report = require(path.join(FN, 'gsc-report.js'))

const NOW = new Date('2026-12-15T18:00:00Z')   // newest final date 2026-12-12
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const KEY = JSON.stringify({ client_email: 'reader@test.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) })

function res(status, body) {
  const text = body === undefined ? '' : JSON.stringify(body)
  return { ok: status >= 200 && status < 300, status, text: async () => text }
}
function googleFake(sites) {
  return async (url) => {
    if (url === 'https://oauth2.googleapis.com/token') return res(200, { access_token: 'tok' })
    if (url.endsWith('/webmasters/v3/sites')) return res(200, { siteEntry: sites })
    return res(404)
  }
}

function baseDb({ key = KEY } = {}) {
  const db = createFakeGscDb({
    maxRows: 1000,
    rpc: { gsc_service_account_key: () => ({ data: key, error: null }) },
    onInsert: (table, row, d) => {
      if (table !== 'gsc_connections') return null
      const clash = (d.tables.gsc_connections || []).some((c) => c.status !== 'revoked' &&
        (c.client_id === row.client_id || c.site_host === row.site_host))
      return clash ? { code: '23505', message: 'duplicate key' } : null
    },
  })
  db.seed('clients', [
    { id: 1, plan: 'growth', brand_website: 'https://www.example.com' },
    { id: 2, plan: 'growth', brand_website: 'example.org' },
    { id: 3, plan: 'essentials', brand_website: 'example.net' },
  ])
  return db
}

const ev = (token, body) => ({ httpMethod: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) })
const bodyOf = (r) => JSON.parse(r.body)

async function main() {
  // ── gsc-schedule ──
  await check('schedule: 405, 503 fail closed, 401 on a missing or wrong key', async () => {
    const db = baseDb()
    assert.strictEqual((await schedule._run({ httpMethod: 'GET', headers: {} }, { db })).statusCode, 405)
    delete process.env.CRON_SECRET
    assert.strictEqual((await schedule._run({ httpMethod: 'POST', headers: {} }, { db })).statusCode, 503)
    process.env.CRON_SECRET = 'c'.repeat(32)
    assert.strictEqual((await schedule._run({ httpMethod: 'POST', headers: {} }, { db })).statusCode, 401)
    assert.strictEqual((await schedule._run({ httpMethod: 'POST', headers: { 'x-cron-key': 'x'.repeat(32) } }, { db })).statusCode, 401)
    assert.strictEqual((db.tables.job_runs || []).length, 0)
  })

  await check('schedule: triggers the worker with due ids and writes job_runs gsc-sync', async () => {
    const db = baseDb()
    db.seed('gsc_connections', [
      { id: 7, client_id: 1, property: 'sc-domain:example.com', auth_method: 'service_account', status: 'active', synced_through: '2026-12-10' },
      { id: 8, client_id: 3, property: 'sc-domain:example.net', auth_method: 'service_account', status: 'active', synced_through: null },
    ])
    let sent = null
    const r = await schedule._run({ httpMethod: 'POST', headers: { 'x-cron-key': 'c'.repeat(32) } }, { db, now: () => NOW, trigger: async (ids) => { sent = ids } })
    assert.strictEqual(r.statusCode, 200)
    assert.deepStrictEqual(sent, [7], 'the Essentials client is not synced (D1)')
    const jr = db.tables.job_runs[0]
    assert.deepStrictEqual([jr.job, jr.ok, jr.detail.due, jr.detail.triggered], ['gsc-sync', true, 1, true])
  })

  await check('N2: the daily trigger starts one worker per batch of 50, covering every due connection', async () => {
    const db = baseDb()
    const rows = []
    for (let i = 1; i <= 120; i++) rows.push({ id: i, client_id: 1, property: `sc-domain:s${i}.example.com`, auth_method: 'service_account', status: 'active', synced_through: null })
    db.seed('gsc_connections', rows)
    const batches = []
    const r = await schedule._run({ httpMethod: 'POST', headers: { 'x-cron-key': 'c'.repeat(32) } }, { db, now: () => NOW, trigger: async (ids) => { batches.push(ids.length) } })
    assert.deepStrictEqual(batches.slice().sort((a, b) => b - a), [50, 50, 20])
    assert.strictEqual(bodyOf(r).batches, 3)
  })

  await check('T1: a trigger that is not accepted (not 202) is a failed batch and a failed job_runs row', async () => {
    const realFetch = global.fetch
    try {
      global.fetch = async () => ({ status: 503 })
      await assert.rejects(schedule._triggerWorker([1]), /trigger_status_503/)
      global.fetch = async () => ({ status: 202 })
      await schedule._triggerWorker([1])
    } finally { global.fetch = realFetch }
    const db = baseDb()
    db.seed('gsc_connections', [{ id: 7, client_id: 1, property: 'sc-domain:example.com', auth_method: 'service_account', status: 'active', synced_through: null }])
    await schedule._run({ httpMethod: 'POST', headers: { 'x-cron-key': 'c'.repeat(32) } }, { db, now: () => NOW, trigger: async () => { throw new Error('trigger_status_503') } })
    const jr = db.tables.job_runs[0]
    assert.deepStrictEqual([jr.ok, jr.detail.failed_batches, jr.detail.error], [false, 1, 'trigger_failed'])
  })

  await check('T2: forty batches are triggered five at a time', async () => {
    const db = baseDb()
    const rows = []
    for (let i = 1; i <= 2000; i++) rows.push({ id: i, client_id: 1, property: `sc-domain:s${i}.example.com`, auth_method: 'service_account', status: 'active', synced_through: null })
    db.seed('gsc_connections', rows)
    let inFlight = 0, peak = 0, calls = 0
    const trigger = async () => { calls++; inFlight++; peak = Math.max(peak, inFlight); await new Promise((r) => setTimeout(r, 5)); inFlight-- }
    await schedule._run({ httpMethod: 'POST', headers: { 'x-cron-key': 'c'.repeat(32) } }, { db, now: () => NOW, trigger })
    assert.strictEqual(calls, 40)
    assert.strictEqual(peak, 5)
  })

  // ── gsc-connect ──
  await check('connect: 401 unauthenticated, 400 unknown action', async () => {
    const db = baseDb()
    assert.strictEqual((await connect._run(ev(null, { action: 'status', client_id: 1 }), { db })).statusCode, 401)
    assert.strictEqual((await connect._run(ev('tok-viewerA', { action: 'drop_table', client_id: 1 }), { db })).statusCode, 400)
  })

  await check('connect: a viewer reads status for their own brand only, never the secret id', async () => {
    const db = baseDb()
    db.seed('gsc_connections', [{ id: 7, client_id: 1, property: 'sc-domain:example.com', auth_method: 'service_account', status: 'active', oauth_secret_id: null, created_by: 'x' }])
    const r = await connect._run(ev('tok-viewerA', { action: 'status', client_id: 1 }), { db })
    assert.strictEqual(r.statusCode, 200)
    const b = bodyOf(r)
    assert.strictEqual(b.allowed, true)
    assert.strictEqual(b.service_account_email, 'reader@test.iam.gserviceaccount.com')
    assert.strictEqual(b.connection.id, 7)
    assert.ok(!('oauth_secret_id' in b.connection) && !('created_by' in b.connection))
    assert.ok(!r.body.includes('PRIVATE KEY'))
    assert.strictEqual((await connect._run(ev('tok-viewerA', { action: 'status', client_id: 2 }), { db })).statusCode, 403)
  })

  await check('connect: status below Growth says not allowed and withholds the email', async () => {
    const db = baseDb()
    const r = await connect._run(ev('tok-admin', { action: 'status', client_id: 3 }), { db })
    const b = bodyOf(r)
    assert.deepStrictEqual([b.allowed, b.min_plan, b.service_account_email], [false, 'growth', null])
  })

  await check('connect: list_properties, connect and disconnect are admin only', async () => {
    const db = baseDb()
    for (const action of ['list_properties', 'connect', 'disconnect']) {
      const r = await connect._run(ev('tok-viewerA', { action, client_id: 1, property: 'sc-domain:example.com' }), { db })
      assert.strictEqual(r.statusCode, 403, action)
    }
    assert.strictEqual((db.tables.gsc_connections || []).length, 0)
  })

  await check('connect: property must match the website unless overridden, and be shared with the service account', async () => {
    const db = baseDb()
    const fetchImpl = googleFake([{ siteUrl: 'sc-domain:example.com', permissionLevel: 'siteRestrictedUser' }, { siteUrl: 'sc-domain:example.org', permissionLevel: 'siteRestrictedUser' }])
    let r = await connect._run(ev('tok-admin', { action: 'connect', client_id: 1, property: 'sc-domain:example.org' }), { db, fetchImpl })
    assert.deepStrictEqual([r.statusCode, bodyOf(r).error], [409, 'property_domain_mismatch'])
    r = await connect._run(ev('tok-admin', { action: 'connect', client_id: 1, property: 'https://shop.example.com/' }), { db, fetchImpl })
    assert.deepStrictEqual([r.statusCode, bodyOf(r).error], [409, 'property_not_shared'])
    r = await connect._run(ev('tok-admin', { action: 'connect', client_id: 1, property: 'not a property' }), { db, fetchImpl })
    assert.deepStrictEqual([r.statusCode, bodyOf(r).error], [400, 'invalid_property'])
    r = await connect._run(ev('tok-admin', { action: 'connect', client_id: 3, property: 'sc-domain:example.net' }), { db, fetchImpl })
    assert.deepStrictEqual([r.statusCode, bodyOf(r).error], [403, 'plan_required'])
    assert.strictEqual((db.tables.gsc_connections || []).length, 0)
  })

  await check('connect: success inserts a pending Route A row and starts the first sync; a second claim is refused', async () => {
    const db = baseDb()
    const fetchImpl = googleFake([{ siteUrl: 'sc-domain:example.com', permissionLevel: 'siteRestrictedUser' }])
    let triggered = null
    const r = await connect._run(ev('tok-admin', { action: 'connect', client_id: 1, property: 'sc-domain:example.com' }), { db, fetchImpl, triggerSync: async (id) => { triggered = id } })
    assert.strictEqual(r.statusCode, 200)
    const row = db.tables.gsc_connections[0]
    assert.deepStrictEqual([row.client_id, row.property, row.site_host, row.auth_method, row.status], [1, 'sc-domain:example.com', 'example.com', 'service_account', 'pending'])
    assert.strictEqual(triggered, row.id)
    const again = await connect._run(ev('tok-admin', { action: 'connect', client_id: 2, property: 'sc-domain:example.com', override_domain_check: true }), { db, fetchImpl, triggerSync: async () => {} })
    assert.deepStrictEqual([again.statusCode, bodyOf(again).error], [409, 'already_connected'])
  })

  await check('connect: disconnect revokes and keeps the data', async () => {
    const db = baseDb()
    db.seed('gsc_connections', [{ id: 7, client_id: 1, property: 'sc-domain:example.com', auth_method: 'service_account', status: 'active' }])
    db.seed('gsc_property_daily', [{ connection_id: 7, client_id: 1, date: '2026-12-01', search_type: 'web' }])
    const r = await connect._run(ev('tok-admin', { action: 'disconnect', client_id: 1 }), { db })
    assert.strictEqual(r.statusCode, 200)
    assert.strictEqual(db.tables.gsc_connections[0].status, 'revoked')
    assert.strictEqual(db.tables.gsc_property_daily.length, 1)
  })

  await check('propertyMatchesWebsite: hosts, subdomains, www', async () => {
    assert.strictEqual(connect.propertyMatchesWebsite('sc-domain:example.com', 'https://www.example.com/'), true)
    assert.strictEqual(connect.propertyMatchesWebsite('https://blog.example.com/', 'example.com'), true)
    assert.strictEqual(connect.propertyMatchesWebsite('sc-domain:example.com', 'notexample.com'), false)
    assert.strictEqual(connect.propertyMatchesWebsite('sc-domain:example.com', ''), false)
  })

  // ── gsc-report ──
  await check('report: 401, cross-client 403, teaser below Growth, not connected', async () => {
    const db = baseDb()
    assert.strictEqual((await report._run(ev(null, { client_id: 1 }), { db })).statusCode, 401)
    assert.strictEqual((await report._run(ev('tok-viewerA', { client_id: 2 }), { db })).statusCode, 403)
    assert.deepStrictEqual(bodyOf(await report._run(ev('tok-admin', { client_id: 3 }), { db })), { allowed: false, min_plan: 'growth' })
    assert.deepStrictEqual(bodyOf(await report._run(ev('tok-viewerA', { client_id: 1 }), { db })), { allowed: true, connected: false })
    assert.strictEqual((await report._run(ev('tok-viewerA', { client_id: 1, window_days: 3 }), { db })).statusCode, 400)
  })

  await check('report: KPIs from property totals only, trend, latest snapshot with mapped prompts', async () => {
    const db = baseDb()
    db.seed('gsc_connections', [{ id: 7, client_id: 1, property: 'sc-domain:example.com', auth_method: 'service_account', status: 'active', synced_through: '2026-12-12' }])
    const rows = []
    for (let i = 0; i < 14; i++) {
      const d = new Date(Date.UTC(2026, 10, 29 + i)).toISOString().slice(0, 10)
      rows.push({ connection_id: 7, client_id: 1, date: d, search_type: 'web', overall_clicks: 100, overall_impressions: 1000, gen_clicks: 10, gen_impressions: 100 })
      rows.push({ connection_id: 7, client_id: 1, date: d, search_type: 'discover', overall_clicks: 20, overall_impressions: 200, gen_clicks: 5, gen_impressions: 50 })
    }
    db.seed('gsc_property_daily', rows)
    // Page rows that would inflate impressions if anything summed them.
    db.seed('gsc_page_daily', [{ connection_id: 7, client_id: 1, date: '2026-12-12', search_type: 'web', page_norm: 'example.com/a', gen_impressions: 999999 }])
    db.seed('gsc_page_quadrants', [
      { connection_id: 7, client_id: 1, as_of: '2026-12-05', page_norm: 'example.com/old', quadrant: 'validated_winner', metrics: { gen_impressions: 1 } },
      { connection_id: 7, client_id: 1, as_of: '2026-12-12', page_norm: 'example.com/a', quadrant: 'zero_click_trap', metrics: { gen_impressions: 900 } },
      { connection_id: 7, client_id: 1, as_of: '2026-12-12', page_norm: 'example.com/b', quadrant: null, metrics: { gen_impressions: 50 } },
      // A revoked earlier connection of the same client with a newer snapshot (review F1).
      { connection_id: 6, client_id: 1, as_of: '2026-12-13', page_norm: 'example.com/stale', quadrant: 'ai_visibility_gap', metrics: { gen_impressions: 5 } },
    ])
    db.seed('prompt_pages', [{ prompt_id: 5, client_id: 1, page_norm: 'example.com/a', source: 'manual' }])
    db.seed('prompts', [{ id: 5, client_id: 1, text: 'best example service' }])
    db.calls.length = 0
    const r = await report._run(ev('tok-viewerA', { client_id: 1, window_days: 7 }), { db, now: () => NOW })
    assert.strictEqual(r.statusCode, 200)
    const b = bodyOf(r)
    assert.deepStrictEqual(b.window, { from: '2026-12-06', to: '2026-12-12', prev_from: '2026-11-29', prev_to: '2026-12-05' })
    assert.strictEqual(b.kpis.current.ai_clicks, 105)
    assert.strictEqual(b.kpis.current.overall_clicks, 840)
    assert.strictEqual(b.kpis.enough_history, true)
    assert.strictEqual(b.trend.length, 7)
    assert.strictEqual(b.quadrants.as_of, '2026-12-12')
    assert.deepStrictEqual(b.quadrants.pages.map((p) => p.page_norm), ['example.com/a', 'example.com/b'])
    assert.deepStrictEqual(b.quadrants.pages[0].prompts, [{ prompt_id: 5, text: 'best example service', source: 'manual' }])
    assert.strictEqual(b.quadrants.counts.zero_click_trap, 1)
    assert.strictEqual(b.quadrants.counts.none, 1)
    assert.ok(!db.calls.some((c) => c.table === 'gsc_page_daily'), 'the report never reads page rows')
  })

  // ── review fixes ──

  await check('F3: the report pages the snapshot past 1,000 rows; counts cover every page', async () => {
    const db = baseDb()
    db.seed('gsc_connections', [{ id: 7, client_id: 1, property: 'sc-domain:example.com', site_host: 'example.com', auth_method: 'service_account', status: 'active', synced_through: '2026-12-12' }])
    const snap = []
    for (let i = 0; i < 1500; i++) {
      snap.push({ connection_id: 7, client_id: 1, as_of: '2026-12-12', page_norm: `example.com/p${String(i).padStart(4, '0')}`,
        quadrant: i < 10 ? 'hidden_ai_demand' : null, metrics: { gen_impressions: i } })
    }
    db.seed('gsc_page_quadrants', snap)
    const b = bodyOf(await report._run(ev('tok-viewerA', { client_id: 1 }), { db, now: () => NOW }))
    assert.strictEqual(b.quadrants.total_pages, 1500)
    assert.strictEqual(b.quadrants.pages.length, 1500)
    assert.strictEqual(b.quadrants.pages[0].page_norm, 'example.com/p1499', 'the true top page, not the top of the first 1,000')
    assert.strictEqual(b.quadrants.counts.hidden_ai_demand + b.quadrants.counts.none, 1500)
    assert.strictEqual(b.quadrants.truncated, false)
  })

  await check('F5: a property broader than the website is refused; overlapping hosts cannot reach two clients', async () => {
    const db = baseDb()
    db.tables.clients.push({ id: 4, plan: 'growth', brand_website: 'https://shop.example.com' })
    const fetchImpl = googleFake([
      { siteUrl: 'sc-domain:example.com', permissionLevel: 'siteRestrictedUser' },
      { siteUrl: 'https://example.com/', permissionLevel: 'siteRestrictedUser' },
      { siteUrl: 'https://blog.example.com/', permissionLevel: 'siteRestrictedUser' },
    ])
    // Website shop.example.com, property the whole of example.com: broader, refused.
    let r = await connect._run(ev('tok-admin', { action: 'connect', client_id: 4, property: 'sc-domain:example.com' }), { db, fetchImpl })
    assert.deepStrictEqual([r.statusCode, bodyOf(r).error], [409, 'property_domain_mismatch'])
    // Client 1 connects the domain property.
    r = await connect._run(ev('tok-admin', { action: 'connect', client_id: 1, property: 'sc-domain:example.com' }), { db, fetchImpl, triggerSync: async () => {} })
    assert.strictEqual(r.statusCode, 200)
    // The URL-prefix form of the same site, and a child host, for other clients: refused.
    for (const property of ['https://example.com/', 'https://blog.example.com/']) {
      r = await connect._run(ev('tok-admin', { action: 'connect', client_id: 2, property, override_domain_check: true }), { db, fetchImpl, triggerSync: async () => {} })
      assert.deepStrictEqual([r.statusCode, bodyOf(r).error], [409, 'already_connected'], property)
    }
    assert.strictEqual(connect.hostOfProperty('https://www.Example.com/'), 'example.com')
    assert.strictEqual(connect.hostOfProperty('sc-domain:bad_host'), null)
    assert.strictEqual(connect.hostsOverlap('example.com', 'shop.example.com'), true)
    assert.strictEqual(connect.hostsOverlap('example.com', 'notexample.com'), false)
  })

  await check('F11: an admin retry moves an access_lost connection back to pending and starts a sync', async () => {
    const db = baseDb()
    db.seed('gsc_connections', [{ id: 7, client_id: 1, property: 'sc-domain:example.com', site_host: 'example.com', auth_method: 'service_account', status: 'error', last_error: 'access_lost', synced_through: '2026-12-01' }])
    assert.strictEqual((await connect._run(ev('tok-viewerA', { action: 'retry', client_id: 1 }), { db })).statusCode, 403)
    let triggered = null
    const r = await connect._run(ev('tok-admin', { action: 'retry', client_id: 1 }), { db, triggerSync: async (id) => { triggered = id } })
    assert.strictEqual(r.statusCode, 200)
    const c = db.tables.gsc_connections[0]
    assert.deepStrictEqual([c.status, c.last_error, c.synced_through, triggered], ['pending', null, '2026-12-01', 7])
    const again = await connect._run(ev('tok-admin', { action: 'retry', client_id: 1 }), { db, triggerSync: async () => {} })
    assert.deepStrictEqual([again.statusCode, bodyOf(again).error], [409, 'nothing_to_retry'])
  })

  console.log(`\n${passed} checks passed`)
}

main().catch((e) => { console.error('FAIL', e); process.exit(1) })
