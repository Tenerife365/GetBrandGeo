/**
 * _gsc_client.js - Google Search Console Search Analytics client for the
 * Hybrid Truth Engine (docs/arch/hybrid-truth-engine.md 3, 5.3, 5.4, 6).
 *
 * Plain fetch against the REST endpoint, not the googleapis SDK, so every
 * request body is ours and testable with a fake fetch. Node built-ins only.
 *
 * What this file guarantees (tests/gsc_client.test.js pins each):
 * - scope is exactly 'overall' or 'generativeAi'; type exactly 'web',
 *   'webMultimodal' or 'discover'; dimensions exactly [] or ['page'].
 *   'query', 'searchAppearance' and 'hour' are never sent.
 * - dataState is 'final' on every request.
 * - Nothing reads `position` from a generativeAi response.
 * - A date before 2026-05-18 is never sent.
 * - Paging continues while a page returns exactly rowLimit rows and stops at
 *   50,000 rows per date and type (truncated: true).
 * - A missing `rows`, `rows: []` and an empty 200 body all mean zero rows.
 * - Errors carry a short code only; Google response bodies are never logged.
 *
 * Route B (OAuth) will produce its token elsewhere; everything below the token
 * is shared.
 */

const crypto = require('crypto')
const { FLOOR_DATE, SEARCH_TYPES, isIsoDate } = require('./_gsc_math')

const SCOPE_READONLY = 'https://www.googleapis.com/auth/webmasters.readonly'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const API_BASE = 'https://searchconsole.googleapis.com/webmasters/v3'
const ROW_LIMIT = 25000
const MAX_ROWS_PER_DATE_TYPE = 50000
const SCOPES = Object.freeze(['overall', 'generativeAi'])
const ALLOWED_DIMENSIONS = Object.freeze([[], ['page']])
// Every Google call is bounded (review F10): a hung request must not outlive
// the worker's 13 minute budget.
const FETCH_TIMEOUT_MS = 30000
function timeoutSignal() { return AbortSignal.timeout(FETCH_TIMEOUT_MS) }

class GscError extends Error {
  constructor(code, status) {
    super(code)
    this.name = 'GscError'
    this.code = code          // rate_limited | access_lost | server_error | bad_request | bad_credentials | network_error
    this.status = status || null
  }
}

// ── token (Route A: service account) ─────────────────────────────────────────

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}

/** Parse the Vault JSON key. Returns { client_email, private_key } or throws bad_credentials. */
function parseServiceAccountKey(raw) {
  let k
  try { k = typeof raw === 'string' ? JSON.parse(raw) : raw } catch (_) { throw new GscError('bad_credentials') }
  if (!k || typeof k.client_email !== 'string' || typeof k.private_key !== 'string' ||
      !k.private_key.includes('PRIVATE KEY')) {
    throw new GscError('bad_credentials')
  }
  return { client_email: k.client_email, private_key: k.private_key }
}

/** A signed JWT assertion for the token endpoint (RS256, 1 hour). */
function buildAssertion(key, nowSec) {
  const header = { alg: 'RS256', typ: 'JWT' }
  const claim = { iss: key.client_email, scope: SCOPE_READONLY, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 }
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claim))}`
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(key.private_key)
  return `${unsigned}.${b64url(sig)}`
}

/**
 * getServiceAccountToken(rawKey, { fetchImpl, now }) -> access token string.
 * The token URL is fixed; token_uri inside the key file is ignored.
 */
async function getServiceAccountToken(rawKey, { fetchImpl = fetch, now = () => Date.now() } = {}) {
  const key = parseServiceAccountKey(rawKey)
  let assertion
  try { assertion = buildAssertion(key, Math.floor(now() / 1000)) } catch (_) { throw new GscError('bad_credentials') }
  const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString()
  let res
  try {
    res = await fetchImpl(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: timeoutSignal() })
  } catch (_) {
    throw new GscError('network_error')
  }
  if (!res.ok) throw new GscError(res.status >= 500 ? 'server_error' : 'bad_credentials', res.status)
  const data = await strictJson(res)
  if (!data || typeof data.access_token !== 'string') throw new GscError('bad_credentials', res.status)
  return data.access_token
}

// ── request bodies ──────────────────────────────────────────────────────────

/**
 * buildQueryBody({ date, type, scope, dimensions, startRow }) -> body
 * Throws bad_request for anything outside the allow-lists. One date per body.
 */
function buildQueryBody({ date, type, scope, dimensions = [], startRow = 0 }) {
  if (!isIsoDate(date) || date < FLOOR_DATE) throw new GscError('bad_request')
  if (!SEARCH_TYPES.includes(type)) throw new GscError('bad_request')
  if (!SCOPES.includes(scope)) throw new GscError('bad_request')
  const dims = Array.isArray(dimensions) ? dimensions : null
  if (!dims || !ALLOWED_DIMENSIONS.some((a) => a.length === dims.length && a.every((d, i) => d === dims[i]))) {
    throw new GscError('bad_request')
  }
  if (!Number.isInteger(startRow) || startRow < 0) throw new GscError('bad_request')
  const body = {
    startDate: date,
    endDate: date,
    type,
    scope,
    dataState: 'final',
    aggregationType: 'auto',
  }
  if (dims.length) {
    body.dimensions = dims.slice()
    body.rowLimit = ROW_LIMIT
    body.startRow = startRow
  }
  return body
}

// ── HTTP ────────────────────────────────────────────────────────────────────

/**
 * Read a SUCCESS body strictly (re-review N1). The 30 s timeout signal also
 * covers reading the body, and a body cut off half way must never turn into
 * "zero rows": that would write a day of zeros and move synced_through past it.
 *   body read fails (abort, reset)  -> GscError network_error (retried)
 *   body is not JSON                -> GscError server_error  (retried)
 *   empty body                      -> null (Google's documented zero-row 200)
 */
async function strictJson(res) {
  let text
  try { text = await res.text() } catch (_) { throw new GscError('network_error', res.status) }
  if (!text) return null
  try { return JSON.parse(text) } catch (_) { throw new GscError('server_error', res.status) }
}

/** Lenient read for ERROR bodies only (the 403 reason), where a miss is harmless. */
async function safeJson(res) {
  let text = ''
  try { text = await res.text() } catch (_) { return null }
  if (!text) return null
  try { return JSON.parse(text) } catch (_) { return null }
}

function mapStatus(status) {
  if (status === 429) return 'rate_limited'
  if (status === 401 || status === 403) return 'access_lost'
  if (status >= 500) return 'server_error'
  return 'bad_request'
}

/**
 * One searchanalytics.query call with up to 2 retries on 5xx.
 * 403 bodies naming a quota are rate_limited, not access_lost: Google answers
 * the load quota with 403 "quotaExceeded" or "rateLimitExceeded".
 */
async function queryOnce({ token, property, body, fetchImpl = fetch, sleep = defaultSleep }) {
  const url = `${API_BASE}/sites/${encodeURIComponent(property)}/searchAnalytics/query`
  let attempt = 0
  for (;;) {
    let res
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: timeoutSignal(),
      })
    } catch (_) {
      if (attempt < 2) { attempt++; await sleep(1000 * attempt); continue }
      throw new GscError('network_error')
    }
    if (res.ok) {
      let data
      try {
        data = await strictJson(res)
      } catch (e) {
        if (attempt < 2) { attempt++; await sleep(1000 * attempt); continue }
        throw e
      }
      // Zero rows only for an empty body or a body without `rows`.
      if (data === null || data.rows === undefined) return []
      if (!Array.isArray(data.rows)) {
        if (attempt < 2) { attempt++; await sleep(1000 * attempt); continue }
        throw new GscError('server_error', res.status)
      }
      return data.rows
    }
    let code = mapStatus(res.status)
    if (res.status === 403) {
      const data = await safeJson(res)
      const reasons = JSON.stringify((data && data.error && data.error.errors) || []).toLowerCase()
      if (reasons.includes('quota') || reasons.includes('ratelimit')) code = 'rate_limited'
    }
    if (code === 'server_error' && attempt < 2) { attempt++; await sleep(1000 * attempt); continue }
    throw new GscError(code, res.status)
  }
}

function defaultSleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

/** sites.list -> [{ siteUrl, permissionLevel }] only. */
async function listSites({ token, fetchImpl = fetch }) {
  let res
  try {
    res = await fetchImpl(`${API_BASE}/sites`, { headers: { Authorization: `Bearer ${token}` }, signal: timeoutSignal() })
  } catch (_) { throw new GscError('network_error') }
  if (!res.ok) throw new GscError(mapStatus(res.status), res.status)
  const data = await strictJson(res)
  const entries = data && Array.isArray(data.siteEntry) ? data.siteEntry : []
  return entries
    .filter((e) => e && typeof e.siteUrl === 'string')
    .map((e) => ({ siteUrl: e.siteUrl, permissionLevel: typeof e.permissionLevel === 'string' ? e.permissionLevel : null }))
}

// ── one date for one property ───────────────────────────────────────────────

function counts(row) {
  const c = Number(row && row.clicks)
  const i = Number(row && row.impressions)
  return { clicks: Number.isFinite(c) && c > 0 ? Math.round(c) : 0, impressions: Number.isFinite(i) && i > 0 ? Math.round(i) : 0 }
}

/**
 * fetchDate({ token, property, date, fetchImpl, sleep, throttleMs })
 *  -> { property: [3 rows], pages: [...], requests, truncated: [types] }
 *
 * For each type: totals for both scopes (no dimensions), then pages for both
 * scopes (paged). Merged by key; a side that is absent is 0, never null.
 * Only clicks and impressions are read from generativeAi rows; position is
 * read from overall rows only.
 */
async function fetchDate({ token, property, date, fetchImpl = fetch, sleep = defaultSleep, throttleMs = 500 }) {
  let requests = 0
  const truncated = []
  const call = async (body) => {
    if (requests > 0 && throttleMs > 0) await sleep(throttleMs)
    requests++
    return queryOnce({ token, property, body, fetchImpl, sleep })
  }

  const propertyRows = []
  const pageRows = []

  for (const type of SEARCH_TYPES) {
    // Totals.
    const totals = {}
    for (const scope of SCOPES) {
      const rows = await call(buildQueryBody({ date, type, scope, dimensions: [] }))
      const first = rows[0] || null
      totals[scope] = { ...counts(first), position: scope === 'overall' && first ? numOrNull(first.position) : null }
    }
    propertyRows.push({
      date,
      search_type: type,
      overall_clicks: totals.overall.clicks,
      overall_impressions: totals.overall.impressions,
      overall_position: type === 'discover' ? null : totals.overall.position,
      gen_clicks: totals.generativeAi.clicks,
      gen_impressions: totals.generativeAi.impressions,
    })

    // Pages.
    const merged = new Map()
    for (const scope of SCOPES) {
      let startRow = 0
      let fetched = 0
      for (;;) {
        const rows = await call(buildQueryBody({ date, type, scope, dimensions: ['page'], startRow }))
        for (const r of rows) {
          const page = r && Array.isArray(r.keys) ? r.keys[0] : null
          if (typeof page !== 'string' || !page) continue
          if (!merged.has(page)) {
            merged.set(page, { overall_clicks: 0, overall_impressions: 0, overall_position: null, gen_clicks: 0, gen_impressions: 0 })
          }
          const m = merged.get(page)
          const c = counts(r)
          if (scope === 'overall') {
            m.overall_clicks = c.clicks
            m.overall_impressions = c.impressions
            m.overall_position = type === 'discover' ? null : numOrNull(r.position)
          } else {
            m.gen_clicks = c.clicks
            m.gen_impressions = c.impressions
          }
        }
        fetched += rows.length
        if (rows.length < ROW_LIMIT) break
        if (fetched >= MAX_ROWS_PER_DATE_TYPE) {
          if (!truncated.includes(type)) truncated.push(type)
          break
        }
        startRow += ROW_LIMIT
      }
    }
    for (const [page, m] of merged) pageRows.push({ date, search_type: type, page_raw: page, ...m })
  }

  return { property: propertyRows, pages: pageRows, requests, truncated }
}

function numOrNull(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

module.exports = {
  SCOPE_READONLY, TOKEN_URL, API_BASE, ROW_LIMIT, FETCH_TIMEOUT_MS, MAX_ROWS_PER_DATE_TYPE, SCOPES,
  GscError, parseServiceAccountKey, buildAssertion, getServiceAccountToken,
  buildQueryBody, queryOnce, listSites, fetchDate,
}
