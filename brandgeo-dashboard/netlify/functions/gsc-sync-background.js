/**
 * gsc-sync-background.js - Hybrid Truth ingestion worker
 * (docs/arch/hybrid-truth-engine.md 5.1; build plan stage 4).
 *
 * Netlify Background Function (15 minutes). Gate: X-Internal-Key, fail closed
 * (503 when INTERNAL_AUDIT_KEY is unset, 401 when missing or wrong). Callers:
 * gsc-schedule.js (daily cron), gsc-connect.js (right after a connection is
 * made) and itself (self-chain while a backfill is unfinished).
 *
 * Reads the Route A key from Vault through public.gsc_service_account_key()
 * (service_role only), once per invocation, never logged. Syncs each due
 * connection, then recomputes the client's quadrant snapshot when new dates
 * were written. One job_runs row 'gsc-sync-worker' per invocation; detail has
 * counts and codes only.
 *
 * esbuild-bundled (netlify.toml): _gsc_quadrants.js requires dailyDedupe.ts.
 */

const { createClient } = require('@supabase/supabase-js')
const { getServiceAccountToken } = require('./_gsc_client')
const { checkInternalKey, recordJobRun, dueConnections, syncConnection, parseConnectionIds } = require('./_gsc_sync')
const { computeClientQuadrants } = require('./_gsc_quadrants')

const TIME_BUDGET_MS = 13 * 60 * 1000
const MAX_CHAIN = 8

async function selfChain(ids, chain) {
  try {
    const base = process.env.URL || 'https://app.getbrandgeo.com'
    await fetch(`${base}/.netlify/functions/gsc-sync-background`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY || '' },
      body: JSON.stringify({ connection_ids: ids, chain }),
    })
  } catch (e) {
    console.error('[gsc-sync] self-chain failed:', e && e.message)
  }
}

async function run(event, deps = {}) {
  const gate = checkInternalKey(event)
  if (gate) return gate

  const db = deps.db || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const clock = deps.clock || (() => Date.now())
  const now = deps.now ? deps.now() : new Date()
  const started = clock()
  const deadline = started + (deps.budgetMs || TIME_BUDGET_MS)
  const fetchImpl = deps.fetchImpl || fetch
  const chainFn = deps.selfChain || selfChain

  let chain = 0
  try { chain = Number(JSON.parse(event.body || '{}').chain) || 0 } catch (_) { chain = 0 }
  // Clamped (review F9): a negative or huge value must not slip past MAX_CHAIN.
  chain = Number.isInteger(chain) ? Math.min(Math.max(chain, 0), MAX_CHAIN) : MAX_CHAIN
  const ids = parseConnectionIds(event.body)

  const detail = { connections: 0, dates_written: 0, requests: 0, pages_written: 0, subset_violations: 0, truncated: [], errors: {}, quadrants: 0, chained: false }

  const { data: rawKey, error: keyErr } = await db.rpc('gsc_service_account_key')
  if (keyErr || !rawKey) {
    await recordJobRun(db, 'gsc-sync-worker', false, { ...detail, stage: 'credentials', error: 'no_credentials' })
    return { statusCode: 200, body: JSON.stringify({ ok: false, error: 'no_credentials' }) }
  }

  let token
  try {
    token = await getServiceAccountToken(rawKey, { fetchImpl })
  } catch (e) {
    await recordJobRun(db, 'gsc-sync-worker', false, { ...detail, stage: 'token', error: (e && e.code) || 'token_failed' })
    return { statusCode: 200, body: JSON.stringify({ ok: false, error: 'token_failed' }) }
  }

  let conns
  try {
    conns = await dueConnections(db, { now, ids })
  } catch (e) {
    await recordJobRun(db, 'gsc-sync-worker', false, { ...detail, stage: 'connections', error: 'connections_read_failed' })
    return { statusCode: 200, body: JSON.stringify({ ok: false, error: 'connections_read_failed' }) }
  }

  const unfinished = []
  let hardError = false
  for (const conn of conns) {
    if (clock() >= deadline) { unfinished.push(conn.id); continue }
    const r = await syncConnection(db, conn, { token, fetchImpl, sleep: deps.sleep, now, clock, deadline, throttleMs: deps.throttleMs })
    detail.connections++
    detail.dates_written += r.dates_written
    detail.requests += r.requests
    detail.pages_written += r.pages_written
    detail.subset_violations += r.subset_violations
    detail.truncated.push(...r.truncated.slice(0, 20))
    detail.skipped_long_urls = (detail.skipped_long_urls || 0) + r.skipped_long_urls
    if (r.revoked) { detail.revoked = (detail.revoked || 0) + 1; continue }
    if (r.error) {
      detail.errors[r.error] = (detail.errors[r.error] || 0) + 1
      // access_lost is the client's action (spec 5.4), not a job failure.
      if (r.error !== 'access_lost') hardError = true
    } else if (!r.complete) {
      unfinished.push(conn.id)
    }
    if (r.dates_written > 0 && r.synced_through) {
      try {
        await computeClientQuadrants(db, { connectionId: conn.id, clientId: conn.client_id, asOf: r.synced_through, now })
        detail.quadrants++
      } catch (e) {
        detail.errors[(e && e.message) || 'quadrants_failed'] = (detail.errors[(e && e.message) || 'quadrants_failed'] || 0) + 1
        hardError = true
      }
    }
  }

  if (unfinished.length && chain < MAX_CHAIN) {
    detail.chained = true
    await chainFn(unfinished, chain + 1)
  }
  detail.unfinished = unfinished.length
  detail.ms = clock() - started

  await recordJobRun(db, 'gsc-sync-worker', !hardError, detail)
  return { statusCode: 200, body: JSON.stringify({ ok: !hardError, connections: detail.connections, unfinished: unfinished.length }) }
}

exports.handler = (event) => run(event)
exports._run = run
