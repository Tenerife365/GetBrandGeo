// Tests for scripts/gsc-proof.js (Hybrid Truth stage 1) against a fake Google.
// A throwaway RSA key is generated here; no real key is used.
'use strict'
const assert = require('assert')
const crypto = require('crypto')
const path = require('path')
const proof = require(path.join(__dirname, '..', '..', 'scripts', 'gsc-proof.js'))

const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' })
const KEY = JSON.stringify({ client_email: 'reader@example-project.iam.gserviceaccount.com', private_key: PEM })
const TOKEN = 'ya29.FAKE-TOKEN-must-never-print'
const NOW = new Date('2026-12-16T12:00:00Z')

function res(status, body) {
  const text = body === undefined ? '' : JSON.stringify(body)
  return { ok: status >= 200 && status < 300, status, text: async () => text }
}

function fakeGoogle({ sites, totals, queryDim, tokenStatus = 200 }) {
  return async (url, opts = {}) => {
    if (url.includes('oauth2.googleapis.com/token')) {
      return tokenStatus === 200 ? res(200, { access_token: TOKEN, expires_in: 3600 }) : res(tokenStatus, { error: 'invalid_grant' })
    }
    if (url.endsWith('/sites')) return res(200, { siteEntry: sites })
    const body = JSON.parse(opts.body)
    if (body.dimensions && body.dimensions[0] === 'query') return queryDim
    if (body.dimensions && body.dimensions[0] === 'page') {
      return res(200, { rows: [{ keys: ['https://getbrandgeo.com/a'], clicks: 1, impressions: 5, position: 3 }] })
    }
    const t = totals[body.type][body.scope]
    return res(200, { rows: [{ clicks: t[0], impressions: t[1], position: 4 }] })
  }
}

const GOOD_TOTALS = {
  web: { overall: [100, 1000], generativeAi: [5, 200] },
  webMultimodal: { overall: [10, 80], generativeAi: [1, 20] },
  discover: { overall: [0, 0], generativeAi: [0, 0] },
}
const SITES = [{ siteUrl: 'sc-domain:getbrandgeo.com', permissionLevel: 'siteRestrictedUser' }, { siteUrl: 'https://other.example/', permissionLevel: 'siteOwner' }]

let passed = 0
async function check(name, fn) {
  try { await fn(); passed++ } catch (e) { console.error(`FAIL ${name}\n`, e); process.exitCode = 1 }
}

;(async () => {
  await check('a good run passes, prints the six totals and never the key or token', async () => {
    const out = []
    const r = await proof.run({
      keyRaw: KEY, now: () => NOW, log: (l) => out.push(l), sleep: async () => {},
      fetchImpl: fakeGoogle({ sites: SITES, totals: GOOD_TOTALS, queryDim: res(400, { error: { message: 'Dimension query is not supported for this scope.' } }) }),
    })
    const text = out.join('\n')
    assert.strictEqual(r.ok, true)
    assert.strictEqual(r.property, 'sc-domain:getbrandgeo.com')
    assert.strictEqual(r.date, '2026-12-13')
    assert.ok(text.includes('PROOF PASSED'))
    assert.ok(/web\s+100 \/ 1000\s+5 \/ 200/.test(text), text)
    assert.ok(text.includes('REFUSED, HTTP 400: Dimension query is not supported'))
    assert.ok(!text.includes(TOKEN) && !text.includes('PRIVATE KEY') && !text.includes(PEM.slice(40, 80)))
  })

  await check('AI clicks above overall fail the proof', async () => {
    const out = []
    const bad = { ...GOOD_TOTALS, web: { overall: [3, 1000], generativeAi: [5, 200] } }
    const r = await proof.run({ keyRaw: KEY, now: () => NOW, log: (l) => out.push(l), sleep: async () => {},
      fetchImpl: fakeGoogle({ sites: SITES, totals: bad, queryDim: res(200, { rows: [] }) }) })
    assert.strictEqual(r.ok, false)
    assert.ok(out.join('\n').includes('subset rule broken'))
  })

  await check('a property not shared with the account fails with the B3 hint', async () => {
    const out = []
    const r = await proof.run({ keyRaw: KEY, now: () => NOW, log: (l) => out.push(l),
      fetchImpl: fakeGoogle({ sites: [SITES[1]], totals: GOOD_TOTALS, queryDim: res(200, {}) }) })
    assert.strictEqual(r.ok, false)
    assert.ok(out.join('\n').includes('B3 step 4'))
  })

  await check('a rejected key fails at the token step', async () => {
    const out = []
    const r = await proof.run({ keyRaw: KEY, now: () => NOW, log: (l) => out.push(l),
      fetchImpl: fakeGoogle({ sites: SITES, totals: GOOD_TOTALS, queryDim: res(200, {}), tokenStatus: 400 }) })
    assert.strictEqual(r.ok, false)
    assert.ok(out.join('\n').includes('FAIL token: bad_credentials'))
  })

  await check('an accepted query dimension prints a count, never the queries', async () => {
    const out = []
    await proof.run({ keyRaw: KEY, now: () => NOW, log: (l) => out.push(l), sleep: async () => {},
      fetchImpl: fakeGoogle({ sites: SITES, totals: GOOD_TOTALS, queryDim: res(200, { rows: [{ keys: ['secret search phrase'], clicks: 1 }] }) }) })
    const text = out.join('\n')
    assert.ok(text.includes('ACCEPTED, 1 row(s)'))
    assert.ok(!text.includes('secret search phrase'))
  })

  await check('URL prefix property is picked when no Domain property exists', async () => {
    assert.strictEqual(proof.pickProperty([{ siteUrl: 'https://getbrandgeo.com/', permissionLevel: 'siteRestrictedUser' }]).siteUrl, 'https://getbrandgeo.com/')
    assert.strictEqual(proof.pickProperty([{ siteUrl: 'https://notgetbrandgeo.com/' }]), null)
  })

  console.log(`${passed} checks passed`)
})()
