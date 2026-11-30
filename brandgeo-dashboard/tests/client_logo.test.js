/**
 * client_logo.test.js - _logo_detect.js, client-logo.js and src/lib/brandLogo.ts
 * (docs/qa/client-logo-detection-2026-11-30.md).
 *
 * Run: `node tests/client_logo.test.js` from brandgeo-dashboard/.
 *
 * Fakes: a scripted fetch and DNS lookup (no network), @supabase/supabase-js
 * (tests/helpers/fake_supabase_mem.js plus a storage stub) and _auth.js.
 * Fixtures use example.com style hosts only.
 */
const assert = require('assert')
const path = require('path')
const Module = require('module')
require('./helpers/ts_require')
const { createFakeSupabase } = require('./helpers/fake_supabase_mem')

process.env.SUPABASE_URL = 'http://localhost:54321'
process.env.SUPABASE_SERVICE_KEY = 'test-service-key-placeholder'

const FN = path.join(__dirname, '..', 'netlify', 'functions')
const D = require(path.join(FN, '_logo_detect.js'))
const { logoSources } = require(path.join(__dirname, '..', 'src', 'lib', 'brandLogo.ts'))

let passes = 0
let failures = 0
async function check(name, fn) {
  try { await fn(); passes++; console.log(`  ok   ${name}`) } catch (e) { failures++; console.log(`  FAIL ${name}\n       ${e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n       ') : e}`) }
}

// ── image fixtures ──────────────────────────────────────────────────────────
function png(w, h) {
  const b = Buffer.alloc(40)
  b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4)
  b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'ascii'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20)
  return b
}
function ico(size) {
  const b = Buffer.alloc(40); b.writeUInt16LE(0, 0); b.writeUInt16LE(1, 2); b.writeUInt16LE(1, 4); b[6] = size === 256 ? 0 : size; b[7] = size === 256 ? 0 : size
  return b
}
function gif(w, h) { const b = Buffer.alloc(16); b.write('GIF89a', 0, 'ascii'); b.writeUInt16LE(w, 6); b.writeUInt16LE(h, 8); return b }
function jpeg(w, h) {
  const b = Buffer.alloc(30); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xc0; b.writeUInt16BE(17, 4); b[6] = 8; b.writeUInt16BE(h, 7); b.writeUInt16BE(w, 9)
  return b
}
function webpVp8x(w, h) {
  const b = Buffer.alloc(32); b.write('RIFF', 0, 'ascii'); b.write('WEBP', 8, 'ascii'); b.write('VP8X', 12, 'ascii'); b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3)
  return b
}
const SVG = Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>')

// ── scripted fetch ──────────────────────────────────────────────────────────
function scripted(routes) {
  const calls = []
  async function fetchImpl(url, opts) {
    calls.push({ url, redirect: opts && opts.redirect })
    const r = routes[url]
    if (!r) return mkRes(404, Buffer.from('not found'), 'text/html')
    if (r.redirect) return mkRes(r.status || 301, Buffer.alloc(0), 'text/html', { location: r.redirect })
    return mkRes(r.status || 200, r.body, r.type || 'application/octet-stream', r.headers)
  }
  fetchImpl.calls = calls
  return fetchImpl
}
function mkRes(status, body, type, extra = {}) {
  const h = new Map(Object.entries({ 'content-type': type, ...extra }).map(([k, v]) => [k.toLowerCase(), String(v)]))
  return { status, headers: { get: (k) => h.get(k.toLowerCase()) ?? null }, body: null, async arrayBuffer() { return body } }
}
const publicLookup = async () => ['93.184.216.34']

// ── src/lib/brandLogo.ts ────────────────────────────────────────────────────
async function suiteLadder() {
  console.log('brandLogo.ts ladder')
  await check('stored logo first, then Google, then DuckDuckGo; no Clearbit', () => {
    const s = logoSources('https://cdn.example.com/logo.png', 'https://www.shop-example.com/x')
    assert.deepStrictEqual(s, [
      'https://cdn.example.com/logo.png',
      'https://www.google.com/s2/favicons?sz=128&domain_url=https://shop-example.com',
      'https://icons.duckduckgo.com/ip3/shop-example.com.ico',
    ])
    assert.ok(!s.some((u) => u.includes('clearbit')))
  })
  await check('no website and no logo gives no sources (initials)', () => {
    assert.deepStrictEqual(logoSources(null, ''), [])
    assert.deepStrictEqual(logoSources(null, 'not a host'), [])
  })
  await check('an http or javascript logo_url is ignored', () => {
    assert.deepStrictEqual(logoSources('http://x.example.com/a.png', null), [])
    assert.deepStrictEqual(logoSources('javascript:alert(1)', null), [])
  })
}

// ── _logo_detect.js pure parts ──────────────────────────────────────────────
async function suitePure() {
  console.log('_logo_detect.js pure')
  await check('domainOf strips scheme, www and path', () => {
    assert.strictEqual(D.domainOf('https://www.shop-example.com/a?b'), 'shop-example.com')
    assert.strictEqual(D.domainOf('shop-example.co.uk'), 'shop-example.co.uk')
    assert.strictEqual(D.domainOf(''), null)
    assert.strictEqual(D.domainOf('localhost'), null)
  })
  await check('isSafeHttpsUrl refuses http, internal names, IP literals and credentials', () => {
    assert.ok(D.isSafeHttpsUrl('https://cdn.example.com/logo.png'))
    for (const u of ['http://cdn.example.com/a.png', 'https://localhost/a.png', 'https://printer.local/a.png', 'https://10.0.0.1/a.png',
      'https://[::1]/a.png', 'https://user:pw@cdn.example.com/a.png', 'https://metadata.internal/x', 'ftp://cdn.example.com/a', 'https://intranet/a.png',
      'https://cdn.example.com/' + 'a'.repeat(1001)]) {
      assert.ok(!D.isSafeHttpsUrl(u), u)
    }
  })
  await check('imageInfo reads png, ico, gif, jpeg, webp and svg', () => {
    assert.deepStrictEqual(D.imageInfo(png(180, 180)), { format: 'png', w: 180, h: 180 })
    assert.deepStrictEqual(D.imageInfo(ico(48)), { format: 'ico', w: 48, h: 48 })
    assert.deepStrictEqual(D.imageInfo(ico(256)), { format: 'ico', w: 256, h: 256 })
    assert.deepStrictEqual(D.imageInfo(gif(64, 32)), { format: 'gif', w: 64, h: 32 })
    assert.deepStrictEqual(D.imageInfo(jpeg(300, 200)), { format: 'jpeg', w: 300, h: 200 })
    assert.deepStrictEqual(D.imageInfo(webpVp8x(512, 512)), { format: 'webp', w: 512, h: 512 })
    assert.strictEqual(D.imageInfo(SVG, 'image/svg+xml').format, 'svg')
    assert.strictEqual(D.imageInfo(Buffer.from('<!doctype html><html><body>404</body></html>')), null)
  })
  await check('candidatesFromHtml sorts touch icons, splits icons by size, reads JSON-LD and header logos', () => {
    const html = `<head>
      <link rel="icon" href="/fav-16.png" sizes="16x16">
      <link rel="apple-touch-icon" href="/touch-120.png" sizes="120x120">
      <link rel="apple-touch-icon" sizes="180x180" href="/touch-180.png">
      <link rel="icon" type="image/svg+xml" href="/mark.svg">
      <link rel="icon" href="/fav-192.png" sizes="192x192">
      <script type="application/ld+json">{"@type":"Organization","logo":{"@type":"ImageObject","url":"https:\\/\\/cdn.example.com\\/org-logo.png"}}</script>
      </head><body><img src="/img/arrow.png"><img class="site-logo" src="/img/brand.png" alt="Brand">
      <img src="/img/footer-logo.png"><img src="/img/partner-logo-acme.png"></body>`
    const c = D.candidatesFromHtml(html, 'https://shop-example.com/')
    assert.deepStrictEqual(c.touch, ['https://shop-example.com/touch-180.png', 'https://shop-example.com/touch-120.png'])
    assert.deepStrictEqual(c.iconLarge, ['https://shop-example.com/mark.svg', 'https://shop-example.com/fav-192.png'])
    assert.deepStrictEqual(c.iconSmall, ['https://shop-example.com/fav-16.png'])
    assert.deepStrictEqual(c.schema, ['https://cdn.example.com/org-logo.png'])
    assert.deepStrictEqual(c.header, ['https://shop-example.com/img/brand.png'])
  })
  await check('og:image is never a candidate', () => {
    const c = D.candidatesFromHtml('<meta property="og:image" content="https://shop-example.com/banner.jpg">', 'https://shop-example.com/')
    assert.deepStrictEqual([...c.touch, ...c.iconLarge, ...c.iconSmall, ...c.schema, ...c.header], [])
  })
}

// ── detectLogo with a scripted network ──────────────────────────────────────
async function suiteDetect() {
  console.log('detectLogo')
  const G = D.googleFaviconUrl('shop-example.com')
  await check('apple-touch-icon on the page wins over Google', async () => {
    const f = scripted({
      'https://shop-example.com/': { body: Buffer.from('<link rel="apple-touch-icon" href="/t.png">'), type: 'text/html' },
      'https://shop-example.com/t.png': { body: png(180, 180), type: 'image/png' },
      [G]: { body: png(128, 128), type: 'image/png' },
    })
    const r = await D.detectLogo('shop-example.com', { fetchImpl: f, lookup: publicLookup })
    assert.strictEqual(r.source, 'apple-touch-icon')
    assert.strictEqual(r.logoUrl, 'https://shop-example.com/t.png')
    assert.ok(!f.calls.some((c) => c.url === G), 'Google not asked once a site icon qualified')
    assert.ok(f.calls.every((c) => c.redirect === 'manual'), 'redirects followed by hand')
  })
  await check('no icons and Google 404 globe: the header logo is used', async () => {
    const f = scripted({
      'https://shop-example.com/': { body: Buffer.from('<img src="/images/logo.png">'), type: 'text/html' },
      [G]: { status: 404, body: png(16, 16), type: 'image/png' },
      'https://shop-example.com/images/logo.png': { body: png(622, 139), type: 'image/png' },
    })
    const r = await D.detectLogo('https://www.shop-example.com', { fetchImpl: f, lookup: publicLookup })
    assert.strictEqual(r.source, 'header-logo')
    assert.strictEqual(r.logoUrl, 'https://shop-example.com/images/logo.png')
  })
  await check('Google is stored as its service URL when it is the first good source', async () => {
    const f = scripted({ 'https://shop-example.com/': { body: Buffer.from('<p>hi</p>'), type: 'text/html' }, [G]: { body: png(128, 128), type: 'image/png' } })
    const r = await D.detectLogo('shop-example.com', { fetchImpl: f, lookup: publicLookup })
    assert.strictEqual(r.source, 'google-favicon')
    assert.strictEqual(r.logoUrl, G)
  })
  await check('apex refused, www works: candidates resolve against www', async () => {
    const f = scripted({
      'https://shop-example.com/': { status: 403, body: Buffer.from('no'), type: 'text/html' },
      'https://www.shop-example.com/': { body: Buffer.from('<link rel="icon" sizes="192x192" href="/i.png">'), type: 'text/html' },
      'https://www.shop-example.com/i.png': { body: png(192, 192), type: 'image/png' },
    })
    const r = await D.detectLogo('shop-example.com', { fetchImpl: f, lookup: publicLookup })
    assert.strictEqual(r.logoUrl, 'https://www.shop-example.com/i.png')
  })
  await check('a site that resolves to a private address is never fetched', async () => {
    const f = scripted({})
    const r = await D.detectLogo('shop-example.com', { fetchImpl: f, lookup: async () => ['10.1.2.3'] })
    assert.strictEqual(r.logoUrl, null)
    assert.strictEqual(f.calls.length, 0)
  })
  await check('a redirect to an internal host is refused at the hop', async () => {
    const f = scripted({
      'https://shop-example.com/': { body: Buffer.from('<link rel="apple-touch-icon" href="/t.png">'), type: 'text/html' },
      'https://shop-example.com/t.png': { redirect: 'https://169.254.169.254/latest/meta-data' },
    })
    const r = await D.safeFetch('https://shop-example.com/t.png', { fetchImpl: f, lookup: publicLookup })
    assert.strictEqual(r.ok, false)
    assert.strictEqual(r.error, 'refused url')
    assert.ok(!f.calls.some((c) => c.url.includes('169.254')))
  })
  await check('an image declared over 5 MB is refused, a 16 px icon is too small for the 64 px steps', async () => {
    const f = scripted({
      'https://shop-example.com/': { body: Buffer.from('<img class="logo" src="/big.png"><link rel="icon" href="/tiny.png" sizes="16x16">'), type: 'text/html' },
      'https://shop-example.com/big.png': { body: png(4000, 1000), type: 'image/png', headers: { 'content-length': 7368508 } },
      'https://shop-example.com/tiny.png': { body: png(16, 16), type: 'image/png' },
    })
    const r = await D.detectLogo('shop-example.com', { fetchImpl: f, lookup: publicLookup })
    assert.strictEqual(r.source, 'site-icon', 'falls to the small icon step')
    assert.strictEqual(r.info.w, 16)
    assert.ok(r.tried.some((t) => t.url.endsWith('/big.png') && t.result === 'too large'))
  })
  await check('nothing anywhere gives null with every step recorded', async () => {
    const r = await D.detectLogo('shop-example.com', { fetchImpl: scripted({}), lookup: publicLookup })
    assert.strictEqual(r.logoUrl, null)
    assert.ok(r.tried.length >= 5)
  })
}

// ── client-logo.js handler ──────────────────────────────────────────────────
function installModule(resolved, exportsObj) {
  const m = new Module(resolved, null)
  m.filename = resolved; m.loaded = true; m.exports = exportsObj
  require.cache[resolved] = m
}
let db = null
installModule(require.resolve('@supabase/supabase-js', { paths: [FN] }), { createClient: () => db })
const PROFILES = {
  'tok-admin': { id: '00000000-0000-4000-8000-0000000000a1', role: 'admin', client_id: null },
  'tok-viewerA': { id: '00000000-0000-4000-8000-0000000000b1', role: 'viewer', client_id: 1 },
}
installModule(path.join(FN, '_auth.js'), {
  parseClientId: require(path.join(FN, '_auth.js')).parseClientId,
  async requireAuth(event, { adminOnly = false, clientId = null } = {}) {
    if (event.httpMethod === 'OPTIONS') return { response: { statusCode: 204, headers: {}, body: '' } }
    const h = (event.headers && event.headers.authorization) || ''
    const p = PROFILES[h.replace(/^Bearer /, '')]
    if (!p) return { response: { statusCode: 401, headers: {}, body: JSON.stringify({ error: 'Unauthorized: missing token' }) } }
    if (adminOnly && p.role !== 'admin') return { response: { statusCode: 403, headers: {}, body: JSON.stringify({ error: 'Forbidden: admin access required' }) } }
    if (clientId !== null && p.role !== 'admin' && String(p.client_id) !== String(clientId)) {
      return { response: { statusCode: 403, headers: {}, body: JSON.stringify({ error: 'Forbidden: client mismatch' }) } }
    }
    return { user: { id: p.id }, profile: { role: p.role, client_id: p.client_id }, supabase: {}, headers: {} }
  },
})
// _auth.js is replaced above, but parseClientId is read from the real file first.
const { _test } = require(path.join(FN, 'client-logo.js'))

const NOW = new Date('2026-11-30T12:00:00.000Z')
function fresh() {
  db = createFakeSupabase()
  db.seed('clients', [
    { id: 1, name: 'Client A Example', brand_website: 'shop-example.com', category: 'active', logo_url: null, logo_source: null, logo_checked_at: null },
    { id: 2, name: 'Client B Example', brand_website: 'https://www.other-example.com/', category: 'active', logo_url: 'https://cdn.example.com/b.png', logo_source: 'manual', logo_checked_at: '2026-11-01T00:00:00.000Z' },
    { id: 3, name: 'Research Example', brand_website: null, category: 'research', logo_url: null, logo_source: null, logo_checked_at: null },
    { id: 4, name: 'Client D Example', brand_website: '', category: 'active', logo_url: null, logo_source: null, logo_checked_at: null },
  ])
  const objects = new Map()
  db.storageLog = []
  db.storage = {
    from(bucket) {
      return {
        async upload(p, buf, opts) { db.storageLog.push({ op: 'upload', bucket, p, type: opts.contentType, upsert: opts.upsert }); objects.set(p, buf); return { data: { path: p }, error: null } },
        getPublicUrl(p) { return { data: { publicUrl: `${process.env.SUPABASE_URL}/storage/v1/object/public/${bucket}/${p}` } } },
        async remove(paths) { db.storageLog.push({ op: 'remove', bucket, paths }); paths.forEach((p) => objects.delete(p)); return { data: [], error: null } },
      }
    },
  }
  return db
}
const goodSite = scripted({
  'https://shop-example.com/': { body: Buffer.from('<link rel="apple-touch-icon" href="/t.png">'), type: 'text/html' },
  'https://shop-example.com/t.png': { body: png(180, 180), type: 'image/png' },
  'https://cdn.example.com/new.png': { body: png(200, 200), type: 'image/png' },
  'https://cdn.example.com/page.html': { body: Buffer.from('<html></html>'), type: 'text/html' },
  'https://cdn.example.com/tiny.png': { body: png(16, 16), type: 'image/png' },
  'https://other-example.com/': { body: Buffer.from('<link rel="icon" sizes="192x192" href="/i.png">'), type: 'text/html' },
  'https://other-example.com/i.png': { body: png(192, 192), type: 'image/png' },
})
const handler = _test.makeHandler({ fetchImpl: goodSite, lookup: publicLookup, now: () => NOW })
const call = (tok, body) => handler({ httpMethod: 'POST', headers: { authorization: `Bearer ${tok}` }, body: JSON.stringify(body) })
const parse = (r) => JSON.parse(r.body)
const row = (id) => db.rows('clients').find((c) => c.id === id)

async function suiteHandler() {
  console.log('client-logo.js')
  await check('viewer detects for their own brand: stored as auto', async () => {
    fresh()
    const r = await call('tok-viewerA', { action: 'detect', client_id: 1 })
    assert.strictEqual(r.statusCode, 200, r.body)
    assert.strictEqual(parse(r).logo_url, 'https://shop-example.com/t.png')
    assert.strictEqual(row(1).logo_source, 'auto')
    assert.strictEqual(row(1).logo_checked_at, NOW.toISOString())
    assert.strictEqual(parse(r).tried, undefined, 'the probe trail is admin only')
  })
  await check('viewer cannot touch another brand', async () => {
    fresh()
    const r = await call('tok-viewerA', { action: 'set_url', client_id: 2, url: 'https://cdn.example.com/new.png' })
    assert.strictEqual(r.statusCode, 403)
    assert.strictEqual(row(2).logo_url, 'https://cdn.example.com/b.png')
  })
  await check('unauthenticated is 401, unknown action 400, bad client_id 400', async () => {
    fresh()
    assert.strictEqual((await call('nope', { action: 'detect', client_id: 1 })).statusCode, 401)
    assert.strictEqual((await call('tok-admin', { action: 'delete', client_id: 1 })).statusCode, 400)
    assert.strictEqual((await call('tok-admin', { action: 'detect', client_id: '1e0' })).statusCode, 400)
  })
  await check('detect without force keeps a logo set by hand; force replaces it', async () => {
    fresh()
    const kept = await call('tok-admin', { action: 'detect', client_id: 2 })
    assert.strictEqual(parse(kept).kept, true)
    assert.strictEqual(row(2).logo_source, 'manual')
    const forced = await call('tok-admin', { action: 'detect', client_id: 2, force: true })
    assert.strictEqual(forced.statusCode, 200, forced.body)
    assert.strictEqual(row(2).logo_url, 'https://other-example.com/i.png')
    assert.strictEqual(row(2).logo_source, 'auto')
    assert.ok(Array.isArray(parse(forced).tried), 'admin sees the trail')
  })
  await check('a viewer is held to one detect a minute; an admin is not', async () => {
    fresh()
    await call('tok-viewerA', { action: 'detect', client_id: 1 })
    const again = await call('tok-viewerA', { action: 'detect', client_id: 1, force: true })
    assert.strictEqual(again.statusCode, 429)
    assert.strictEqual((await call('tok-admin', { action: 'detect', client_id: 1, force: true })).statusCode, 200)
  })
  await check('detect on a brand with no website is 422', async () => {
    fresh()
    assert.strictEqual((await call('tok-admin', { action: 'detect', client_id: 4 })).statusCode, 422)
  })
  await check('set_url: http refused, a page refused, a tiny image refused, a real image saved as manual', async () => {
    fresh()
    assert.strictEqual((await call('tok-viewerA', { action: 'set_url', client_id: 1, url: 'http://cdn.example.com/new.png' })).statusCode, 400)
    assert.strictEqual(parse(await call('tok-viewerA', { action: 'set_url', client_id: 1, url: 'https://cdn.example.com/page.html' })).code, 'not_image')
    assert.strictEqual(parse(await call('tok-viewerA', { action: 'set_url', client_id: 1, url: 'https://cdn.example.com/tiny.png' })).code, 'too_small')
    assert.strictEqual(parse(await call('tok-viewerA', { action: 'set_url', client_id: 1, url: 'https://cdn.example.com/missing.png' })).code, 'unreachable')
    const ok = await call('tok-viewerA', { action: 'set_url', client_id: 1, url: 'https://cdn.example.com/new.png' })
    assert.strictEqual(ok.statusCode, 200, ok.body)
    assert.deepStrictEqual([row(1).logo_url, row(1).logo_source], ['https://cdn.example.com/new.png', 'manual'])
  })
  await check('upload: type, magic bytes, size and dimensions are checked server side', async () => {
    fresh()
    const up = (ct, buf) => call('tok-viewerA', { action: 'upload', client_id: 1, content_type: ct, data_base64: buf.toString('base64') })
    assert.strictEqual((await up('image/svg+xml', SVG)).statusCode, 400)
    assert.strictEqual((await up('image/png', jpeg(100, 100))).statusCode, 400, 'claims png, is jpeg')
    assert.strictEqual((await up('image/png', png(20, 20))).statusCode, 400, 'too small')
    assert.strictEqual((await up('image/png', png(5000, 100))).statusCode, 400, 'too large in px')
    assert.strictEqual((await up('image/png', Buffer.concat([png(100, 100), Buffer.alloc(600 * 1024)]))).statusCode, 400, 'over 512 KB')
    assert.strictEqual(db.storageLog.length, 0, 'nothing stored for a refused file')
  })
  await check('upload stores in client-logos under the client id, and a second upload removes the first', async () => {
    fresh()
    const first = await call('tok-viewerA', { action: 'upload', client_id: 1, content_type: 'image/png', data_base64: png(256, 256).toString('base64') })
    assert.strictEqual(first.statusCode, 200, first.body)
    const firstUrl = parse(first).logo_url
    assert.ok(firstUrl.startsWith('http://localhost:54321/storage/v1/object/public/client-logos/1/'))
    assert.ok(firstUrl.endsWith('.png'))
    assert.strictEqual(row(1).logo_source, 'upload')
    const up = db.storageLog.find((l) => l.op === 'upload')
    assert.deepStrictEqual([up.bucket, up.type, up.upsert], ['client-logos', 'image/png', false])
    const second = await call('tok-viewerA', { action: 'upload', client_id: 1, content_type: 'image/webp', data_base64: 'data:image/webp;base64,' + webpVp8x(300, 300).toString('base64') })
    assert.strictEqual(second.statusCode, 200, second.body)
    const removed = db.storageLog.find((l) => l.op === 'remove')
    assert.ok(removed && removed.paths[0] === firstUrl.split('/client-logos/')[1], 'old upload removed')
  })
  await check('detect_missing is admin only and skips research, hand-set and no-website rows', async () => {
    fresh()
    assert.strictEqual((await call('tok-viewerA', { action: 'detect_missing' })).statusCode, 403)
    const r = await call('tok-admin', { action: 'detect_missing' })
    assert.strictEqual(r.statusCode, 200, r.body)
    const b = parse(r)
    assert.deepStrictEqual(b.results.map((x) => x.client_id), [1])
    assert.strictEqual(b.remaining, 0)
    assert.strictEqual(row(1).logo_source, 'auto')
    assert.strictEqual(row(2).logo_source, 'manual')
    const again = parse(await call('tok-admin', { action: 'detect_missing' }))
    assert.strictEqual(again.processed, 0, 'a checked client is not checked twice')
  })
  await check('ownUploadPath only matches our own bucket', () => {
    assert.strictEqual(_test.ownUploadPath('http://localhost:54321/storage/v1/object/public/client-logos/1/a.png', 'http://localhost:54321'), '1/a.png')
    assert.strictEqual(_test.ownUploadPath('https://cdn.example.com/client-logos/1/a.png', 'http://localhost:54321'), null)
  })
}

;(async () => {
  await suiteLadder()
  await suitePure()
  await suiteDetect()
  await suiteHandler()
  console.log(`\n${passes} passed, ${failures} failed`)
  process.exit(failures ? 1 : 0)
})()
