/**
 * _logo_detect.js - find a usable logo for a client's website, server side.
 *
 * WHY THIS EXISTS (measured 2026-11-30, docs/qa/client-logo-detection-2026-11-30.md):
 * the dashboard asked logo.clearbit.com first, and that host no longer
 * resolves at all (ENOTFOUND for 36 of 36 client domains). Every client fell
 * through to Google's favicon service, which answers 404 with a 16 px grey
 * globe for sites it has no icon for. Six of 36 clients showed no logo that
 * way, and their own sites carried one the whole time: an apple-touch-icon,
 * a schema.org logo, or a header <img> named "logo".
 *
 * ORDER (square brand marks first, because the tile is square and small):
 *   1. apple-touch-icon declared in the page (largest first, at least 64 px)
 *   2. <link rel="icon"> of at least 64 px, or SVG
 *   3. /apple-touch-icon.png at the site root
 *   4. Google's favicon service, accepted only on 200 and at least 64 px
 *   5. schema.org Organization logo from the page's JSON-LD
 *   6. the first header <img> whose src, class, id or alt says "logo"
 *   7. any smaller declared icon, then /favicon.ico (at least 16 px)
 *   8. DuckDuckGo's icon service, accepted only on 200
 * og:image is never used: it is a social banner, not a logo.
 *
 * SAFETY. The website is typed by a customer, so every fetch goes through
 * safeFetch(): https only, no internal host names, every DNS answer must be a
 * public address (addressIsPublic from _contact_routes.js, the same classifier
 * the contact-route resolver uses), redirects followed by hand and re-checked
 * at each hop, a per-request timeout and a byte cap. The same DNS rebinding
 * gap documented in _contact_routes.js applies here: the check and the
 * connection are two lookups.
 *
 * Pure enough to test: fetchImpl, lookup and now are injectable.
 */
const { addressIsPublic } = require('./_contact_routes')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const BLOCKED_SUFFIXES = ['.local', '.localhost', '.internal', '.lan', '.home', '.corp', '.intranet']
const MAX_REDIRECTS = 4
const PAGE_MAX_BYTES = 1500000
const IMAGE_MAX_BYTES = 5000000   // declared size above this is refused: too heavy for a sidebar tile
const IMAGE_HEAD_BYTES = 65536     // enough of any image to read its dimensions
const MAX_URL_LEN = 1000

/** domainOf('https://www.x.com/a') -> 'x.com'; null when there is no usable host. */
function domainOf(website) {
  if (!website || typeof website !== 'string') return null
  const s = website.trim()
  if (!s) return null
  try {
    const u = new URL(s.includes('://') ? s : `https://${s}`)
    const h = u.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '')
    if (!h || !h.includes('.')) return null
    return h
  } catch (_) { return null }
}

/** true for an https URL of sane length whose host is not an internal name or a literal IP. */
function isSafeHttpsUrl(url) {
  if (typeof url !== 'string' || url.length > MAX_URL_LEN) return false
  let u
  try { u = new URL(url) } catch (_) { return false }
  if (u.protocol !== 'https:') return false
  if (u.username || u.password) return false
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!host || host === 'localhost' || !host.includes('.') && !host.includes(':')) return false
  if (BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return false
  // A literal IP is refused outright: a logo lives on a named host.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return false
  return true
}

async function defaultLookup(host) {
  const { lookup } = require('dns').promises
  const answers = await lookup(host, { all: true, verbatim: true })
  return answers.map((a) => a.address)
}

function withTimeout(promise, ms, label) {
  let t
  return Promise.race([
    promise,
    new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${label} timed out`)), ms) }),
  ]).finally(() => clearTimeout(t))
}

/**
 * readCapped(res, maxBytes, truncate) -> Buffer
 * With truncate, stop quietly at maxBytes (a page head or an image header is
 * all the caller needs). Without it, more than maxBytes is an error.
 */
async function readCapped(res, maxBytes, truncate = false) {
  if (!res.body || typeof res.body.getReader !== 'function') {
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > maxBytes) { if (truncate) return buf.subarray(0, maxBytes); throw new Error('too_large') }
    return buf
  }
  const reader = res.body.getReader()
  const chunks = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(Buffer.from(value))
    total += value.length
    if (total >= maxBytes) {
      try { await reader.cancel() } catch (_) { /* ignore */ }
      if (truncate) return Buffer.concat(chunks).subarray(0, maxBytes)
      if (total > maxBytes) throw new Error('too_large')
      break
    }
  }
  return Buffer.concat(chunks)
}

/**
 * safeFetch(url, opts) -> { ok, status, url, type, buf, length } | { ok: false, error }
 * length is the declared Content-Length, or null.
 * Never throws.
 */
async function safeFetch(url, { timeoutMs = 6000, maxBytes = IMAGE_MAX_BYTES, truncate = false, accept = '*/*', fetchImpl = globalThis.fetch, lookup = defaultLookup } = {}) {
  let current = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isSafeHttpsUrl(current)) return { ok: false, error: 'refused url', url: current }
    const host = new URL(current).hostname
    let addresses
    try {
      addresses = await withTimeout(Promise.resolve().then(() => lookup(host)), 3000, 'dns')
    } catch (_) {
      return { ok: false, error: 'dns failed', url: current }
    }
    const list = Array.isArray(addresses) ? addresses : [addresses]
    if (!list.length || !list.every(addressIsPublic)) return { ok: false, error: 'non-public address', url: current }

    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), timeoutMs)
    try {
      const res = await fetchImpl(current, {
        redirect: 'manual',
        signal: ctl.signal,
        headers: { 'user-agent': UA, accept, 'accept-language': 'en;q=0.9,*;q=0.5' },
      })
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location')
        if (!loc) return { ok: false, error: 'redirect without location', url: current }
        try { current = new URL(loc, current).href } catch (_) { return { ok: false, error: 'bad redirect', url: current } }
        continue
      }
      const length = Number(res.headers.get('content-length')) || null
      const buf = await readCapped(res, maxBytes, truncate)
      const type = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
      return { ok: res.status >= 200 && res.status < 300, status: res.status, url: current, type, buf, length }
    } catch (e) {
      const why = e && e.message === 'too_large' ? 'too large'
        : e && e.name === 'AbortError' ? 'timed out'
        : `fetch failed${e && e.cause && e.cause.code ? ` (${e.cause.code})` : ''}`
      return { ok: false, error: why, url: current }
    } finally {
      clearTimeout(timer)
    }
  }
  return { ok: false, error: 'too many redirects', url: current }
}

/**
 * imageInfo(buf, type) -> { format, w, h } | null
 * Reads the header only. SVG reports w = h = Infinity (it scales).
 */
function imageInfo(buf, type = '') {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.length >= 24) return { format: 'png', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
  if (buf[0] === 0 && buf[1] === 0 && buf[2] === 1 && buf[3] === 0) {
    const n = buf.readUInt16LE(4)
    let best = 0
    for (let i = 0; i < n && 6 + i * 16 + 1 < buf.length; i++) {
      const w = buf[6 + i * 16] || 256
      if (w > best) best = w
    }
    return best ? { format: 'ico', w: best, h: best } : null
  }
  if (buf.toString('ascii', 0, 3) === 'GIF' && buf.length >= 10) return { format: 'gif', w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP' && buf.length >= 30) {
    const chunk = buf.toString('ascii', 12, 16)
    if (chunk === 'VP8X') return { format: 'webp', w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) }
    if (chunk === 'VP8L') {
      const b = buf.readUInt32LE(21)
      return { format: 'webp', w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }
    }
    if (chunk === 'VP8 ') return { format: 'webp', w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff }
    return null
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue }
      const m = buf[i + 1]
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { format: 'jpeg', w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue }
      i += 2 + buf.readUInt16BE(i + 2)
    }
    return null
  }
  const head = buf.toString('utf8', 0, Math.min(buf.length, 2048)).toLowerCase()
  if (/<svg[\s>]/.test(head) || (type === 'image/svg+xml' && head.includes('<svg'))) return { format: 'svg', w: Infinity, h: Infinity }
  return null
}

function attrOf(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? (m[2] ?? m[3] ?? m[4] ?? '').trim() : null
}

function absUrl(u, base) {
  if (!u || /^(data|javascript|blob):/i.test(u)) return null
  try {
    const abs = new URL(u.replace(/&amp;/g, '&'), base)
    if (abs.protocol === 'http:') abs.protocol = 'https:'
    return abs.href
  } catch (_) { return null }
}

function largestSize(sizes) {
  if (!sizes) return 0
  if (/any/i.test(sizes)) return 512
  let best = 0
  for (const m of String(sizes).matchAll(/(\d+)\s*x\s*(\d+)/gi)) best = Math.max(best, Math.min(Number(m[1]), Number(m[2])))
  return best
}

/**
 * candidatesFromHtml(html, baseUrl) -> { touch: [], iconLarge: [], iconSmall: [], schema: [], header: [] }
 * Each entry is an absolute https URL. Order inside each list is preference.
 */
function candidatesFromHtml(html, baseUrl) {
  const out = { touch: [], iconLarge: [], iconSmall: [], schema: [], header: [] }
  const text = String(html || '')
  const touch = []
  const icons = []
  for (const tag of text.match(/<link\b[^>]*>/gi) || []) {
    const rel = (attrOf(tag, 'rel') || '').toLowerCase()
    const href = absUrl(attrOf(tag, 'href'), baseUrl)
    if (!href) continue
    const size = largestSize(attrOf(tag, 'sizes'))
    if (rel.includes('apple-touch-icon')) touch.push({ href, size: size || 180 })
    else if (/(^|\s)icon(\s|$)/.test(rel)) {
      const svg = /\.svg(\?|$)/i.test(href) || /svg/i.test(attrOf(tag, 'type') || '')
      icons.push({ href, size: svg ? 512 : size })
    }
  }
  touch.sort((a, b) => b.size - a.size)
  icons.sort((a, b) => b.size - a.size)
  out.touch = touch.map((t) => t.href)
  out.iconLarge = icons.filter((i) => i.size >= 64).map((i) => i.href)
  out.iconSmall = icons.filter((i) => i.size < 64).map((i) => i.href)

  for (const block of text.match(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []) {
    const re = /"logo"\s*:\s*(?:\{[^{}]*?"(?:url|contentUrl)"\s*:\s*)?"([^"]+)"/gi
    for (const m of block.matchAll(re)) {
      const u = absUrl(m[1].replace(/\\\//g, '/'), baseUrl)
      if (u && !out.schema.includes(u)) out.schema.push(u)
    }
  }

  for (const tag of text.match(/<img\b[^>]*>/gi) || []) {
    const src = attrOf(tag, 'src')
    const dataSrc = attrOf(tag, 'data-src') || attrOf(tag, 'data-lazy-src')
    const hay = [src, dataSrc, attrOf(tag, 'class'), attrOf(tag, 'id'), attrOf(tag, 'alt')].filter(Boolean).join(' ').toLowerCase()
    if (!/logo/.test(hay) || /footer|partner|client|award|payment|sponsor/.test(hay)) continue
    const u = absUrl(src && !/^data:/i.test(src) ? src : dataSrc, baseUrl)
    if (u && !out.header.includes(u)) out.header.push(u)
    if (out.header.length >= 2) break
  }
  return out
}

function googleFaviconUrl(domain) {
  return `https://www.google.com/s2/favicons?sz=128&domain_url=https://${domain}`
}
function ddgFaviconUrl(domain) {
  return `https://icons.duckduckgo.com/ip3/${domain}.ico`
}

/** Is this fetched resource an image of at least minPx on its short side? */
function acceptImage(res, minPx, { wide = false } = {}) {
  if (!res || !res.ok || !res.buf || !res.buf.length) return null
  if (res.length && res.length > IMAGE_MAX_BYTES) return null
  const info = imageInfo(res.buf, res.type)
  if (!info) return null
  if (info.format === 'svg') return info
  if (wide) return info.h >= 24 && info.w >= 48 ? info : null
  return Math.min(info.w, info.h) >= minPx ? info : null
}

/**
 * detectLogo(website, deps) -> { logoUrl, source, info, tried: [{ kind, url, result }] }
 * logoUrl is null when nothing qualified. Never throws.
 */
async function detectLogo(website, { fetchImpl = globalThis.fetch, lookup = defaultLookup, budgetMs = 18000, now = () => Date.now() } = {}) {
  const domain = domainOf(website)
  const tried = []
  if (!domain) return { logoUrl: null, source: null, info: null, tried, domain: null }
  const started = now()
  const left = () => budgetMs - (now() - started)
  const f = (url, opts = {}) => safeFetch(url, { fetchImpl, lookup, timeoutMs: Math.max(1000, Math.min(6000, left())), ...opts })

  // The home page: apex first, then www.
  let page = null
  for (const home of [`https://${domain}/`, `https://www.${domain}/`]) {
    if (left() <= 1000) break
    const r = await f(home, { maxBytes: PAGE_MAX_BYTES, truncate: true, accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' })
    tried.push({ kind: 'home', url: home, result: r.ok ? `ok ${r.status}` : (r.error || `http ${r.status}`) })
    if (r.ok && r.buf) { page = r; break }
  }
  const html = page ? page.buf.toString('utf8') : ''
  const c = page ? candidatesFromHtml(html, page.url) : { touch: [], iconLarge: [], iconSmall: [], schema: [], header: [] }

  const plan = [
    ...c.touch.slice(0, 2).map((url) => ({ kind: 'apple-touch-icon', url, min: 64 })),
    ...c.iconLarge.slice(0, 2).map((url) => ({ kind: 'site-icon', url, min: 64 })),
    { kind: 'apple-touch-icon', url: `https://${page ? new URL(page.url).hostname : domain}/apple-touch-icon.png`, min: 64 },
    { kind: 'google-favicon', url: googleFaviconUrl(domain), min: 64 },
    ...c.schema.slice(0, 2).map((url) => ({ kind: 'schema-logo', url, min: 32, wide: true })),
    ...c.header.slice(0, 2).map((url) => ({ kind: 'header-logo', url, min: 32, wide: true })),
    ...c.iconSmall.slice(0, 2).map((url) => ({ kind: 'site-icon', url, min: 16 })),
    { kind: 'favicon-ico', url: `https://${page ? new URL(page.url).hostname : domain}/favicon.ico`, min: 16 },
    { kind: 'google-favicon', url: googleFaviconUrl(domain), min: 24 },
    { kind: 'duckduckgo-favicon', url: ddgFaviconUrl(domain), min: 16 },
  ]
  const seen = new Map()
  for (const step of plan) {
    if (left() <= 800) { tried.push({ kind: step.kind, url: step.url, result: 'skipped: time budget' }); break }
    let r = seen.get(step.url)
    if (!r) { r = await f(step.url, { maxBytes: IMAGE_HEAD_BYTES, truncate: true }); seen.set(step.url, r) }
    const info = acceptImage(r, step.min, { wide: !!step.wide })
    const why = r.error || (!r.ok ? `http ${r.status}` : r.length && r.length > IMAGE_MAX_BYTES ? 'too large' : 'not a usable image')
    tried.push({ kind: step.kind, url: step.url, result: info ? `ok ${info.format} ${info.w}x${info.h}` : why })
    if (info) {
      // Store the URL the browser will ask for. For the two icon services that
      // is the service URL itself (they answer per domain, and redirect).
      const keep = step.kind === 'google-favicon' || step.kind === 'duckduckgo-favicon' ? step.url : (isSafeHttpsUrl(r.url) ? r.url : step.url)
      return { logoUrl: keep, source: step.kind, info, tried, domain }
    }
  }
  return { logoUrl: null, source: null, info: null, tried, domain }
}

module.exports = {
  UA,
  IMAGE_MAX_BYTES,
  IMAGE_HEAD_BYTES,
  MAX_URL_LEN,
  domainOf,
  isSafeHttpsUrl,
  safeFetch,
  imageInfo,
  candidatesFromHtml,
  googleFaviconUrl,
  ddgFaviconUrl,
  acceptImage,
  detectLogo,
}
