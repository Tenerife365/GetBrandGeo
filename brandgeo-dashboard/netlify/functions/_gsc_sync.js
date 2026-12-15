/**
 * _gsc_sync.js - ingestion for the Hybrid Truth Engine
 * (docs/arch/hybrid-truth-engine.md 4.8, 5.1, 5.4; build plan stage 4).
 *
 * No .ts require here on purpose: gsc-schedule.js uses dueConnections() and
 * must stay on the default bundler (tests/ts_require_bundler.test.js).
 *
 * syncConnection walks forward one LA date at a time from
 *   synced_through - 3 days (the re-fetch of the newest final dates)
 * or backfill_from on the first run, up to LA today minus 3. Both scopes of a
 * date land in one row per key (upserts are idempotent on the primary keys).
 * synced_through moves forward only after every type and both scopes of a date
 * were written, and never moves back.
 *
 * Errors (spec 5.4): rate_limited and server_error stop this connection for the
 * run and keep synced_through; access_lost sets status 'error'. Only codes are
 * stored.
 */

const crypto = require('crypto')
const { FLOOR_DATE, addDays, lastFinalDate, clampRange, countSubsetViolations } = require('./_gsc_math')
const { fetchDate } = require('./_gsc_client')
const { norm } = require('./_gsc_url')
const { gscAllowedFor } = require('./_gsc_plan')

const REFETCH_DAYS = 3                 // re-fetch synced_through - 3 .. synced_through
const PAGE_UPSERT_CHUNK = 1000
const RESYNC_AFTER_MS = 20 * 3600 * 1000
const MAX_CONNECTIONS_PER_RUN = 50
const CONNECTION_READ_PAGE = 1000
const CONNECTION_READ_CAP = 20000
const MAX_PAGE_RAW = 2048             // the migration's CHECK on page_raw (review F8)
const SYNCABLE_STATUSES = ['pending', 'active']
const CONNECTION_COLUMNS = 'id, client_id, property, auth_method, status, backfill_from, synced_through, last_sync_at'

// Same fail-closed contract as collection-worker-background.js.
function checkInternalKey(event) {
  const configured = process.env.INTERNAL_AUDIT_KEY
  if (!configured) {
    console.error('[gsc-sync] INTERNAL_AUDIT_KEY is not set, refusing all requests')
    return { statusCode: 503, body: JSON.stringify({ error: 'internal auth not configured' }) }
  }
  const headers = (event && event.headers) || {}
  const provided = headers['x-internal-key'] || headers['X-Internal-Key']
  if (!provided) return { statusCode: 401, body: JSON.stringify({ error: 'unauthorized' }) }
  const a = Buffer.from(String(provided))
  const b = Buffer.from(configured)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { statusCode: 401, body: JSON.stringify({ error: 'unauthorized' }) }
  }
  return null
}

/** One row per invocation; never throws (an observability write must not fail the job). */
async function recordJobRun(db, job, ok, detail) {
  try {
    const { error } = await db.from('job_runs').insert({ job, ok, detail })
    if (error) console.error(`[${job}] job_runs write failed:`, error.message)
  } catch (e) {
    console.error(`[${job}] job_runs write threw:`, e && e.message)
  }
}

/** The plans of the given clients, { [id]: plan }. */
async function clientPlans(db, clientIds) {
  const out = {}
  for (let i = 0; i < clientIds.length; i += 500) {
    const { data, error } = await db.from('clients').select('id, plan').in('id', clientIds.slice(i, i + 500))
    if (error) throw new Error('clients_read_failed')
    for (const c of data || []) out[c.id] = c.plan
  }
  return out
}

/**
 * Connections a run should sync: Route A, pending or active, plan allowed (D1),
 * and either behind LA today minus 3 or not synced in the last 20 hours (the
 * daily re-fetch of the newest final dates). `ids` narrows to given ids.
 */
async function dueConnections(db, { now = new Date(), ids = null, limit = MAX_CONNECTIONS_PER_RUN } = {}) {
  // Read every candidate first, filter, THEN cap (review F4): a cap before the
  // due and plan filters left connection 51 and later never synced.
  const rows = []
  for (let offset = 0; offset < CONNECTION_READ_CAP; offset += CONNECTION_READ_PAGE) {
    let q = db.from('gsc_connections').select(CONNECTION_COLUMNS)
      .in('status', SYNCABLE_STATUSES)
      .eq('auth_method', 'service_account')
    if (ids) q = q.in('id', ids)
    const { data, error } = await q.order('id', { ascending: true }).range(offset, offset + CONNECTION_READ_PAGE - 1)
    if (error) throw new Error('connections_read_failed')
    rows.push(...(data || []))
    if (!data || data.length < CONNECTION_READ_PAGE) break
  }
  const plans = await clientPlans(db, [...new Set(rows.map((r) => r.client_id))])
  const lastFinal = lastFinalDate(now)
  return rows.filter((c) => {
    if (!gscAllowedFor(plans[c.client_id])) return false
    if (ids) return true
    if (!c.synced_through || c.synced_through < lastFinal) return true
    const last = c.last_sync_at ? Date.parse(c.last_sync_at) : 0
    return !Number.isFinite(last) || now.getTime() - last >= RESYNC_AFTER_MS
  })
    // Least recently synced first (never synced before all), so with more than
    // 50 due connections every one is reached within a few runs instead of
    // ids 1 to 50 every day (re-review N2).
    .sort((a, b) => {
      const ta = a.last_sync_at ? Date.parse(a.last_sync_at) : -Infinity
      const tb = b.last_sync_at ? Date.parse(b.last_sync_at) : -Infinity
      if (ta !== tb) return ta - tb
      return a.id - b.id
    })
    .slice(0, limit)
}

function syncRange(conn, now) {
  const floor = conn.backfill_from && conn.backfill_from > FLOOR_DATE ? conn.backfill_from : FLOOR_DATE
  let start = conn.synced_through ? addDays(conn.synced_through, -REFETCH_DAYS) : floor
  if (start < floor) start = floor
  return clampRange(start, lastFinalDate(now), now)
}

/**
 * syncConnection(db, conn, { token, fetchImpl, sleep, now, clock, deadline, throttleMs })
 *  -> { connection_id, client_id, dates_written, requests, pages_written,
 *       subset_violations, truncated, error, synced_through, complete }
 * deadline is an epoch ms compared with clock().
 */
async function syncConnection(db, conn, opts) {
  const { token, fetchImpl, sleep, now = new Date(), clock = () => Date.now(), deadline = Infinity, throttleMs } = opts
  const out = {
    connection_id: conn.id, client_id: conn.client_id, dates_written: 0, requests: 0, pages_written: 0,
    subset_violations: 0, truncated: [], skipped_long_urls: 0, error: null,
    synced_through: conn.synced_through || null, complete: false, revoked: false,
  }
  const range = syncRange(conn, now)
  if (!range) {
    out.complete = true
    await touchConnection(db, conn, out, now)
    return out
  }

  for (let date = range.start; date <= range.end; date = addDays(date, 1)) {
    if (clock() >= deadline) break
    // Stop at once if the connection was disconnected meanwhile (review F2).
    if (!(await connectionLive(db, conn.id))) { out.revoked = true; break }
    let day
    try {
      day = await fetchDate({ token, property: conn.property, date, fetchImpl, sleep, throttleMs })
    } catch (e) {
      out.error = (e && e.code) || 'unknown_error'
      break
    }
    out.requests += day.requests
    out.subset_violations += countSubsetViolations(day.property) + countSubsetViolations(day.pages)
    for (const t of day.truncated) out.truncated.push(`${date}:${t}`)

    const fetchedAt = now.toISOString()
    const propRows = day.property.map((r) => ({ ...r, connection_id: conn.id, client_id: conn.client_id, fetched_at: fetchedAt }))
    const { error: pErr } = await db.from('gsc_property_daily').upsert(propRows, { onConflict: 'connection_id,date,search_type' })
    if (pErr) { out.error = 'db_error'; break }

    const pageRows = []
    for (const r of day.pages) {
      // A URL past the key limit would fail the whole date on every run.
      // Bytes, not characters: the btree key limit is in bytes (re-review N4).
      if (Buffer.byteLength(r.page_raw, 'utf8') > MAX_PAGE_RAW) { out.skipped_long_urls++; continue }
      pageRows.push({ ...r, page_norm: norm(r.page_raw), connection_id: conn.id, client_id: conn.client_id })
    }
    let pageFail = false
    for (let i = 0; i < pageRows.length; i += PAGE_UPSERT_CHUNK) {
      const { error: gErr } = await db.from('gsc_page_daily')
        .upsert(pageRows.slice(i, i + PAGE_UPSERT_CHUNK), { onConflict: 'connection_id,date,search_type,page_raw' })
      if (gErr) { pageFail = true; break }
    }
    if (pageFail) { out.error = 'db_error'; break }

    out.dates_written++
    out.pages_written += pageRows.length
    if (!out.synced_through || date > out.synced_through) {
      out.synced_through = date
      // Never over a revoked row (review F2), and only forward even when an
      // overlapping run already moved it further (review F6).
      const { data: moved, error: cErr } = await db.from('gsc_connections')
        .update({ synced_through: date, status: 'active', last_error: null })
        .eq('id', conn.id)
        .neq('status', 'revoked')
        .or(`synced_through.is.null,synced_through.lt.${date}`)
        .select('id')
      if (cErr) { out.error = 'db_error'; break }
      if (!moved || moved.length === 0) {
        const still = await connectionLive(db, conn.id)
        if (!still) { out.revoked = true; break }
      }
    }
  }

  out.complete = !out.error && !out.revoked && !!out.synced_through && out.synced_through >= range.end
  await touchConnection(db, conn, out, now)
  return out
}

/** false when the row is gone or revoked; true on a read error (fail toward continuing). */
async function connectionLive(db, id) {
  const { data, error } = await db.from('gsc_connections').select('status').eq('id', id).maybeSingle()
  if (error) return true
  return !!data && data.status !== 'revoked'
}

async function touchConnection(db, conn, out, now) {
  if (out.revoked) return
  const patch = { last_sync_at: now.toISOString() }
  if (out.error === 'access_lost') { patch.status = 'error'; patch.last_error = 'access_lost' }
  else if (out.error) patch.last_error = out.error
  else {
    patch.last_error = null
    if (out.dates_written > 0) patch.status = 'active'
  }
  // A disconnect made while this run was going wins (review F2).
  const { error } = await db.from('gsc_connections').update(patch).eq('id', conn.id).neq('status', 'revoked')
  if (error) console.error('[gsc-sync] connection update failed for', conn.id)
}

/** Parse { connection_ids: [positive ints] } from a request body; null when absent or invalid. */
function parseConnectionIds(body) {
  let parsed = null
  try { parsed = body ? JSON.parse(body) : null } catch (_) { return null }
  const ids = parsed && Array.isArray(parsed.connection_ids) ? parsed.connection_ids : null
  if (!ids) return null
  const clean = ids.filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, MAX_CONNECTIONS_PER_RUN)
  return clean.length ? [...new Set(clean)] : null
}

module.exports = {
  REFETCH_DAYS, MAX_CONNECTIONS_PER_RUN, CONNECTION_COLUMNS,
  checkInternalKey, recordJobRun, clientPlans, dueConnections, syncRange, syncConnection, parseConnectionIds,
}
