#!/usr/bin/env node
/**
 * gsc-proof.js: Hybrid Truth stage 1, the service-account proof.
 *
 * Run by Constantin on his own machine (build plan B4 step 1). The key file
 * never enters an agent's transcript, and this script never prints the key,
 * the access token or a response body beyond the fields listed below.
 *
 *   node scripts/gsc-proof.js <path-to-key.json> [property]
 *
 * property is optional; without it the script picks the getbrandgeo.com
 * property from sites.list (Domain property first, then URL prefix).
 *
 * It uses the production client (brandgeo-dashboard/netlify/functions/
 * _gsc_client.js, Node built-ins only), so a pass proves the code the sync job
 * runs, not a copy of it:
 *   1. a service-account token, scope webmasters.readonly;
 *   2. sites.list: every property and its permission level;
 *   3. fetchDate for the last final date: totals for web, webMultimodal and
 *      discover in both scopes (six totals) plus page counts;
 *   4. one raw call with dimensions ['query'] and scope generativeAi, to record
 *      whether Google refuses it (spec section 1, row 4b). Only the status, the
 *      error message and a row count are printed, never a query.
 *
 * Exit 0 when the proof passes, 1 when it fails. A pass means: the property is
 * listed, the six totals came back, and generative AI clicks and impressions
 * are at most overall for every type.
 */
'use strict'

const fs = require('fs')
const path = require('path')

const FN_DIR = path.join(__dirname, '..', 'brandgeo-dashboard', 'netlify', 'functions')
const gsc = require(path.join(FN_DIR, '_gsc_client.js'))
const { lastFinalDate } = require(path.join(FN_DIR, '_gsc_math.js'))

const TARGET_HOST = 'getbrandgeo.com'

function pickProperty(sites, wanted) {
  if (wanted) return sites.find((s) => s.siteUrl === wanted) || null
  return sites.find((s) => s.siteUrl === `sc-domain:${TARGET_HOST}`)
    || sites.find((s) => /^https?:\/\/(www\.)?getbrandgeo\.com\/$/.test(s.siteUrl))
    || null
}

function errText(e) {
  if (e instanceof gsc.GscError) return `${e.code}${e.status ? ` (HTTP ${e.status})` : ''}`
  return 'unexpected error'
}

/** The raw query-dimension probe. Returns { status, message, rows }. */
async function probeQueryDimension({ token, property, date, fetchImpl }) {
  const body = { startDate: date, endDate: date, type: 'web', scope: 'generativeAi', dimensions: ['query'], rowLimit: 10, dataState: 'final' }
  const url = `${gsc.API_BASE}/sites/${encodeURIComponent(property)}/searchAnalytics/query`
  let res
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(gsc.FETCH_TIMEOUT_MS),
    })
  } catch (_) {
    return { status: null, message: 'network error', rows: null }
  }
  let data = null
  try { data = JSON.parse(await res.text()) } catch (_) { data = null }
  if (res.ok) return { status: res.status, message: null, rows: data && Array.isArray(data.rows) ? data.rows.length : 0 }
  const msg = data && data.error && typeof data.error.message === 'string' ? data.error.message.slice(0, 300) : null
  return { status: res.status, message: msg, rows: null }
}

async function run({ keyRaw, property: wanted, fetchImpl = fetch, now = () => new Date(), log = console.log, sleep } = {}) {
  let ok = true
  const fail = (line) => { ok = false; log(`FAIL ${line}`) }

  let token
  try {
    token = await gsc.getServiceAccountToken(keyRaw, { fetchImpl, now: () => now().getTime() })
    log('PASS token: a read-only access token was issued')
  } catch (e) {
    fail(`token: ${errText(e)}. Check that the file is the JSON key from B2 step 5.`)
    return { ok }
  }

  let sites
  try {
    sites = await gsc.listSites({ token, fetchImpl })
  } catch (e) {
    fail(`sites.list: ${errText(e)}. Check that the Search Console API is enabled (B1 step 3).`)
    return { ok }
  }
  log(`sites.list: ${sites.length} propert${sites.length === 1 ? 'y' : 'ies'}`)
  for (const s of sites) log(`  ${s.siteUrl}  ${s.permissionLevel || 'unknown'}`)

  const site = pickProperty(sites, wanted)
  if (!site) {
    fail(`property: ${wanted || TARGET_HOST} is not shared with the service account (B3 step 4).`)
    return { ok }
  }
  if (site.permissionLevel !== 'siteRestrictedUser') {
    log(`NOTE ${site.siteUrl} is ${site.permissionLevel}, expected siteRestrictedUser; reads still work.`)
  }
  log(`property used: ${site.siteUrl}`)

  const date = lastFinalDate(now())
  let result
  try {
    result = await gsc.fetchDate({ token, property: site.siteUrl, date, fetchImpl, ...(sleep ? { sleep } : {}) })
  } catch (e) {
    fail(`searchanalytics.query for ${date}: ${errText(e)}`)
    return { ok, property: site.siteUrl }
  }
  log(`date ${date} (last final day, Pacific time), ${result.requests} requests`)
  log('  type           overall clicks / impr    AI clicks / impr    pages')
  for (const r of result.property) {
    const pages = result.pages.filter((p) => p.search_type === r.search_type).length
    log(`  ${r.search_type.padEnd(14)} ${String(r.overall_clicks).padStart(8)} / ${String(r.overall_impressions).padEnd(10)} ${String(r.gen_clicks).padStart(6)} / ${String(r.gen_impressions).padEnd(10)} ${pages}`)
    if (r.gen_clicks > r.overall_clicks || r.gen_impressions > r.overall_impressions) {
      fail(`${r.search_type}: AI figures exceed overall (subset rule broken)`)
    }
  }
  if (result.property.length !== 3) fail(`expected 3 types, got ${result.property.length}`)
  if (result.truncated.length) log(`NOTE page rows cut at the cap for: ${result.truncated.join(', ')}`)

  const q = await probeQueryDimension({ token, property: site.siteUrl, date, fetchImpl })
  if (q.status === 200) log(`query dimension with scope generativeAi: ACCEPTED, ${q.rows} row(s) (not printed)`)
  else log(`query dimension with scope generativeAi: REFUSED, HTTP ${q.status}${q.message ? `: ${q.message}` : ''}`)

  log(ok ? 'PROOF PASSED' : 'PROOF FAILED')
  return { ok, property: site.siteUrl, date, query: q }
}

if (require.main === module) {
  const file = process.argv[2]
  if (!file) {
    console.log('Usage: node scripts/gsc-proof.js <path-to-key.json> [property]')
    process.exit(1)
  }
  let keyRaw
  try { keyRaw = fs.readFileSync(file, 'utf8') } catch (_) {
    console.log(`FAIL cannot read ${file}`)
    process.exit(1)
  }
  run({ keyRaw, property: process.argv[3] })
    .then((r) => process.exit(r.ok ? 0 : 1))
    .catch(() => { console.log('FAIL unexpected error'); process.exit(1) })
}

module.exports = { run, pickProperty, probeQueryDimension }
