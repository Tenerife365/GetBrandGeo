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
const { dueConnections, recordJobRun } = require('./_gsc_sync')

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
    due = await dueConnections(db, { now })
  } catch (e) {
    await recordJobRun(db, 'gsc-sync', false, { stage: 'connections', error: 'connections_read_failed' })
    return { statusCode: 500, body: JSON.stringify({ error: 'connections_read_failed' }) }
  }

  const ids = due.map((c) => c.id)
  let triggered = false
  let triggerError = null
  if (ids.length) {
    try { await trigger(ids); triggered = true } catch (e) { triggerError = 'trigger_failed' }
  }
  await recordJobRun(db, 'gsc-sync', !triggerError, { due: ids.length, triggered, error: triggerError })
  return { statusCode: 200, body: JSON.stringify({ due: ids.length, triggered }) }
}

exports.handler = (event) => run(event)
exports._run = run
