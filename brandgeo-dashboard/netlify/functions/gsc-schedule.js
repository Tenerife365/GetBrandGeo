/**
 * gsc-schedule.js - daily trigger of the Hybrid Truth sync
 * (docs/arch/hybrid-truth-engine.md 5.2; build plan stages 4 and 7).
 *
 * Auth: X-Cron-Key (_cron_auth.js), fail closed. Called by pg_cron job
 * 'gsc-sync' at 06:55 UTC once it is scheduled (stage 7, on Constantin's go).
 * Picks due connections and starts gsc-sync-background with their ids.
 * Writes one job_runs row 'gsc-sync' per run (watched by ops.watch_expectations).
 * Zero Google calls here; the worker makes them.
 */

const { createClient } = require('@supabase/supabase-js')
const { requireCronAuth } = require('./_cron_auth')
const { dueConnections, recordJobRun, MAX_CONNECTIONS_PER_RUN } = require('./_gsc_sync')

// Every due connection gets a worker today: one background run per batch of
// MAX_CONNECTIONS_PER_RUN, least recently synced first (re-review N2).
const MAX_DUE_PER_DAY = 2000
// Triggers run a few at a time, each bounded, so 40 batches fit well inside
// the 26 s function timeout and the job_runs row is always written (third
// review T2).
const TRIGGER_CONCURRENCY = 5
const TRIGGER_TIMEOUT_MS = 5000

// A background function answers 202 when it accepts the call. Anything else
// is a failed batch, counted and logged (third review T1). A 202 does not
// prove the worker's own key gate passed; the 'gsc-sync-worker' watch
// expectation covers that.
async function triggerWorker(ids) {
  const base = process.env.URL || 'https://app.getbrandgeo.com'
  const res = await fetch(`${base}/.netlify/functions/gsc-sync-background`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY || '' },
    body: JSON.stringify({ connection_ids: ids }),
    signal: AbortSignal.timeout(TRIGGER_TIMEOUT_MS),
  })
  if (res.status !== 202) throw new Error(`trigger_status_${res.status}`)
}

async function run(event, deps = {}) {
  const gate = requireCronAuth(event)
  if (gate) return gate.response

  const db = deps.db || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const trigger = deps.trigger || triggerWorker
  const now = deps.now ? deps.now() : new Date()

  let due
  try {
    due = await dueConnections(db, { now, limit: MAX_DUE_PER_DAY })
  } catch (e) {
    await recordJobRun(db, 'gsc-sync', false, { stage: 'connections', error: 'connections_read_failed' })
    return { statusCode: 500, body: JSON.stringify({ error: 'connections_read_failed' }) }
  }

  const ids = due.map((c) => c.id)
  const groups = []
  for (let i = 0; i < ids.length; i += MAX_CONNECTIONS_PER_RUN) groups.push(ids.slice(i, i + MAX_CONNECTIONS_PER_RUN))
  let batches = 0
  let failedBatches = 0
  for (let i = 0; i < groups.length; i += TRIGGER_CONCURRENCY) {
    const results = await Promise.allSettled(groups.slice(i, i + TRIGGER_CONCURRENCY).map((g) => trigger(g)))
    for (const r of results) { if (r.status === 'fulfilled') batches++; else failedBatches++ }
  }
  const triggered = batches > 0
  const triggerError = failedBatches ? 'trigger_failed' : null
  // The watchdog reads any `error` key as a failure (detail ? 'error'), so the
  // key is written only when there is one.
  await recordJobRun(db, 'gsc-sync', !triggerError, { due: ids.length, triggered, batches, failed_batches: failedBatches, ...(triggerError ? { error: triggerError } : {}) })
  return { statusCode: 200, body: JSON.stringify({ due: ids.length, triggered, batches }) }
}

exports.handler = (event) => run(event)
exports._run = run
exports._triggerWorker = triggerWorker
