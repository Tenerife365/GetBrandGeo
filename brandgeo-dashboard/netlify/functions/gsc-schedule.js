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

async function triggerWorker(ids) {
  const base = process.env.URL || 'https://app.getbrandgeo.com'
  await fetch(`${base}/.netlify/functions/gsc-sync-background`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY || '' },
    body: JSON.stringify({ connection_ids: ids }),
  })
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
  let batches = 0
  let failedBatches = 0
  for (let i = 0; i < ids.length; i += MAX_CONNECTIONS_PER_RUN) {
    try { await trigger(ids.slice(i, i + MAX_CONNECTIONS_PER_RUN)); batches++ } catch (e) { failedBatches++ }
  }
  const triggered = batches > 0
  const triggerError = failedBatches ? 'trigger_failed' : null
  await recordJobRun(db, 'gsc-sync', !triggerError, { due: ids.length, triggered, batches, failed_batches: failedBatches, error: triggerError })
  return { statusCode: 200, body: JSON.stringify({ due: ids.length, triggered, batches }) }
}

exports.handler = (event) => run(event)
exports._run = run
