/**
 * gsc_client.test.js - netlify/functions/_gsc_client.js against a fake fetch
 * (docs/arch/hybrid-truth-engine.md 5.3, 5.4 and 6).
 * No network. The service-account key is generated here; no real key exists
 * in the repository.
 * Run: node tests/gsc_client.test.js
 */
const assert = require('assert')
const crypto = require('crypto')
const path = require('path')
const C = require(path.join(__dirname, '..', 'netlify', 'functions', '_gsc_client.js'))

let passed = 0
async function check(name, fn) { await fn(); passed++; console.log(`ok ${passed} - ${name}`) }

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const KEY = JSON.stringify({
  type: 'service_account',
  client_email: 'reader@test-project.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  token_uri: 'https://attacker.example/token',
})

function res(status, body) {
  const text = body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body))
  return { ok: status >= 200 && status < 300, status, text: async () => text }
}

const noSleep = async () => {}

async function main() {
  await check('token: signed RS256 assertion to the fixed token URL, key token_uri ignored', async () => {
    const calls = []
    const token = await C.getServiceAccountToken(KEY, {
      now: () => 1765800000000,
      fetchImpl: async (url, init) => { calls.push({ url, init }); return res(200, { access_token: 'ya29.test' }) },
    })
    assert.strictEqual(token, 'ya29.test')
    assert.strictEqual(calls.length, 1)
    assert.strictEqual(calls[0].url, 'https://oauth2.googleapis.com/token')
    const assertion = new URLSearchParams(calls[0].init.body).get('assertion')
    const [h, p, s] = assertion.split('.')
    const claim = JSON.parse(Buffer.from(p, 'base64url').toString())
    assert.strictEqual(claim.scope, 'https://www.googleapis.com/auth/webmasters.readonly')
    assert.strictEqual(claim.aud, 'https://oauth2.googleapis.com/token')
    assert.strictEqual(claim.exp - claim.iat, 3600)
    const ok = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), publicKey, Buffer.from(s, 'base64url'))
    assert.strictEqual(ok, true)
  })

  await check('token: a malformed key or a refused grant is bad_credentials', async () => {
    for (const bad of ['not json', '{}', JSON.stringify({ client_email: 'a', private_key: 'b' })]) {
      await assert.rejects(C.getServiceAccountToken(bad, { fetchImpl: async () => res(200, {}) }), (e) => e.code === 'bad_credentials')
    }
    await assert.rejects(C.getServiceAccountToken(KEY, { fetchImpl: async () => res(400, { error: 'invalid_grant' }) }), (e) => e.code === 'bad_credentials')
  })

  await check('request bodies: allow-lists, dataState final, floor date', async () => {
    const b = C.buildQueryBody({ date: '2026-12-01', type: 'web', scope: 'generativeAi', dimensions: ['page'] })
    assert.deepStrictEqual(b, {
      startDate: '2026-12-01', endDate: '2026-12-01', type: 'web', scope: 'generativeAi',
      dataState: 'final', aggregationType: 'auto', dimensions: ['page'], rowLimit: 25000, startRow: 0,
    })
    const bad = [
      { date: '2026-05-17', type: 'web', scope: 'overall' },
      { date: '2026-12-01', type: 'image', scope: 'overall' },
      { date: '2026-12-01', type: 'news', scope: 'generativeAi' },
      { date: '2026-12-01', type: 'web', scope: 'all' },
      { date: '2026-12-01', type: 'web', scope: 'generativeAi', dimensions: ['query'] },
      { date: '2026-12-01', type: 'web', scope: 'generativeAi', dimensions: ['page', 'query'] },
      { date: '2026-12-01', type: 'web', scope: 'overall', dimensions: ['searchAppearance'] },
      { date: '2026-12-01', type: 'web', scope: 'overall', dimensions: ['hour'] },
    ]
    for (const args of bad) assert.throws(() => C.buildQueryBody(args), (e) => e.code === 'bad_request', JSON.stringify(args))
  })

  // A fake Search Console: totals per scope and type, pages per scope and type.
  function fakeGsc({ pagesPerType = 2, bigWeb = 0, emptyShape = null } = {}) {
    const bodies = []
    const fetchImpl = async (url, init) => {
      const body = JSON.parse(init.body)
      bodies.push({ url, body })
      const gen = body.scope === 'generativeAi'
      if (!body.dimensions) {
        if (emptyShape === 'missing') return res(200, { responseAggregationType: 'byProperty' })
        if (emptyShape === 'empty') return res(200, { rows: [] })
        if (emptyShape === 'nobody') return res(200)
        return res(200, { rows: [{ clicks: gen ? 3 : 30, impressions: gen ? 50 : 500, ctr: 0.06, position: gen ? 99 : 4.2 }] })
      }
      if (emptyShape) return res(200, emptyShape === 'nobody' ? undefined : { rows: [] })
      const total = body.type === 'web' && bigWeb ? bigWeb : pagesPerType
      const start = body.startRow
      const n = Math.max(0, Math.min(25000, total - start))
      const rows = []
      for (let i = 0; i < n; i++) {
        const k = start + i
        rows.push({ keys: [`https://example.com/p${k}`], clicks: gen ? 1 : 10, impressions: gen ? 5 : 50, position: gen ? 77 : 3 })
      }
      return res(200, { rows })
    }
    return { bodies, fetchImpl }
  }

  await check('fetchDate: 12 requests, both scopes in one row, overall position only, no query ever sent', async () => {
    const g = fakeGsc()
    const out = await C.fetchDate({ token: 't', property: 'sc-domain:example.com', date: '2026-12-01', fetchImpl: g.fetchImpl, sleep: noSleep })
    assert.strictEqual(out.requests, 12)
    assert.strictEqual(g.bodies.length, 12)
    assert.ok(g.bodies[0].url.endsWith('/sites/sc-domain%3Aexample.com/searchAnalytics/query'))
    for (const { body } of g.bodies) {
      assert.strictEqual(body.dataState, 'final')
      assert.ok(!(body.dimensions || []).includes('query'))
      assert.ok(['overall', 'generativeAi'].includes(body.scope))
      assert.ok(['web', 'webMultimodal', 'discover'].includes(body.type))
    }
    assert.deepStrictEqual(out.property.map((r) => r.search_type), ['web', 'webMultimodal', 'discover'])
    const web = out.property[0]
    assert.deepStrictEqual(
      [web.overall_clicks, web.overall_impressions, web.gen_clicks, web.gen_impressions, web.overall_position],
      [30, 500, 3, 50, 4.2],
    )
    assert.strictEqual(out.property[2].overall_position, null, 'discover has no position')
    assert.strictEqual(out.pages.length, 6)
    const p = out.pages[0]
    assert.deepStrictEqual([p.overall_clicks, p.gen_clicks, p.gen_impressions, p.overall_position], [10, 1, 5, 3])
    assert.ok(!out.pages.some((r) => r.overall_position === 77), 'generativeAi position is never read')
    assert.ok(!out.property.some((r) => r.overall_position === 99), 'generativeAi position is never read')
  })

  await check('fetchDate: empty responses in every shape write explicit zero totals and no pages', async () => {
    for (const shape of ['missing', 'empty', 'nobody']) {
      const g = fakeGsc({ emptyShape: shape })
      const out = await C.fetchDate({ token: 't', property: 'p', date: '2026-12-01', fetchImpl: g.fetchImpl, sleep: noSleep })
      assert.strictEqual(out.property.length, 3, shape)
      for (const r of out.property) {
        assert.deepStrictEqual([r.overall_clicks, r.overall_impressions, r.gen_clicks, r.gen_impressions], [0, 0, 0, 0], shape)
      }
      assert.strictEqual(out.pages.length, 0, shape)
    }
  })

  await check('paging: continues at exactly rowLimit, stops below it, hard stop at 50,000', async () => {
    const g = fakeGsc({ bigWeb: 25000 })
    await C.fetchDate({ token: 't', property: 'p', date: '2026-12-01', fetchImpl: g.fetchImpl, sleep: noSleep })
    const webPageCalls = g.bodies.filter((b) => b.body.type === 'web' && b.body.dimensions)
    assert.deepStrictEqual(webPageCalls.map((b) => b.body.startRow), [0, 25000, 0, 25000])
    const huge = fakeGsc({ bigWeb: 80000 })
    const out = await C.fetchDate({ token: 't', property: 'p', date: '2026-12-01', fetchImpl: huge.fetchImpl, sleep: noSleep })
    const hugeCalls = huge.bodies.filter((b) => b.body.type === 'web' && b.body.dimensions)
    assert.deepStrictEqual(hugeCalls.map((b) => b.body.startRow), [0, 25000, 0, 25000])
    assert.deepStrictEqual(out.truncated, ['web'])
  })

  await check('errors: 429 and quota 403 are rate_limited, 401/403 access_lost, 5xx retried twice', async () => {
    const one = (status, body) => async () => res(status, body)
    const body = C.buildQueryBody({ date: '2026-12-01', type: 'web', scope: 'overall' })
    await assert.rejects(C.queryOnce({ token: 't', property: 'p', body, fetchImpl: one(429), sleep: noSleep }), (e) => e.code === 'rate_limited')
    await assert.rejects(C.queryOnce({ token: 't', property: 'p', body, fetchImpl: one(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }), sleep: noSleep }), (e) => e.code === 'rate_limited')
    await assert.rejects(C.queryOnce({ token: 't', property: 'p', body, fetchImpl: one(403, { error: { errors: [{ reason: 'forbidden' }] } }), sleep: noSleep }), (e) => e.code === 'access_lost')
    await assert.rejects(C.queryOnce({ token: 't', property: 'p', body, fetchImpl: one(401), sleep: noSleep }), (e) => e.code === 'access_lost')
    let n = 0
    await assert.rejects(C.queryOnce({ token: 't', property: 'p', body, fetchImpl: async () => { n++; return res(503) }, sleep: noSleep }), (e) => e.code === 'server_error')
    assert.strictEqual(n, 3)
    let m = 0
    const rows = await C.queryOnce({ token: 't', property: 'p', body, sleep: noSleep, fetchImpl: async () => (++m < 2 ? res(500) : res(200, { rows: [{ clicks: 1 }] })) })
    assert.strictEqual(rows.length, 1)
  })

  await check('the error message is the code only, never a Google body', async () => {
    const body = C.buildQueryBody({ date: '2026-12-01', type: 'web', scope: 'overall' })
    try {
      await C.queryOnce({ token: 't', property: 'p', body, sleep: noSleep, fetchImpl: async () => res(403, { error: { message: 'secret detail about the property' } }) })
      assert.fail('should throw')
    } catch (e) {
      assert.strictEqual(e.message, 'access_lost')
      assert.ok(!String(e.stack).includes('secret detail'))
    }
  })

  await check('listSites returns siteUrl and permissionLevel only', async () => {
    const sites = await C.listSites({ token: 't', fetchImpl: async () => res(200, { siteEntry: [{ siteUrl: 'sc-domain:example.com', permissionLevel: 'siteRestrictedUser', extra: 'x' }, { nope: 1 }] }) })
    assert.deepStrictEqual(sites, [{ siteUrl: 'sc-domain:example.com', permissionLevel: 'siteRestrictedUser' }])
  })

  await check('N1: a failed body read retries then is network_error; bad JSON and non-array rows are server_error', async () => {
    const body = C.buildQueryBody({ date: '2026-12-01', type: 'web', scope: 'overall' })
    let n = 0
    const aborted = async () => { n++; return { ok: true, status: 200, text: async () => { throw new Error('aborted') } } }
    await assert.rejects(C.queryOnce({ token: 't', property: 'p', body, fetchImpl: aborted, sleep: noSleep }), (e) => e.code === 'network_error')
    assert.strictEqual(n, 3, 'two retries')
    await assert.rejects(C.queryOnce({ token: 't', property: 'p', body, fetchImpl: async () => res(200, '{"rows": [1, '), sleep: noSleep }), (e) => e.code === 'server_error')
    await assert.rejects(C.queryOnce({ token: 't', property: 'p', body, fetchImpl: async () => res(200, { rows: 'x' }), sleep: noSleep }), (e) => e.code === 'server_error')
    let m = 0
    const flaky = async () => (++m === 1 ? { ok: true, status: 200, text: async () => { throw new Error('reset') } } : res(200, { rows: [{ clicks: 4 }] }))
    const rows = await C.queryOnce({ token: 't', property: 'p', body, fetchImpl: flaky, sleep: noSleep })
    assert.strictEqual(rows[0].clicks, 4)
    await assert.rejects(C.listSites({ token: 't', fetchImpl: aborted }), (e) => e.code === 'network_error')
  })

  await check('F10: every Google call carries a timeout signal', async () => {
    const seen = []
    const fetchImpl = async (url, init) => {
      seen.push(init && init.signal instanceof AbortSignal)
      if (url === 'https://oauth2.googleapis.com/token') return res(200, { access_token: 't' })
      if (url.endsWith('/sites')) return res(200, { siteEntry: [] })
      return res(200, { rows: [] })
    }
    await C.getServiceAccountToken(KEY, { fetchImpl })
    await C.listSites({ token: 't', fetchImpl })
    await C.queryOnce({ token: 't', property: 'p', body: C.buildQueryBody({ date: '2026-12-01', type: 'web', scope: 'overall' }), fetchImpl, sleep: noSleep })
    assert.deepStrictEqual(seen, [true, true, true])
    assert.strictEqual(C.FETCH_TIMEOUT_MS, 30000)
  })

  console.log(`\n${passed} checks passed`)
}

main().catch((e) => { console.error('FAIL', e); process.exit(1) })
