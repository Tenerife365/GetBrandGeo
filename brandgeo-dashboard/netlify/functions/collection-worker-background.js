/**
 * collection-worker-background.js  (SCALE-SPEC.md §3.3)
 *
 * Netlify Background Function — the `-background` filename suffix makes Netlify
 * run this asynchronously for up to 15 minutes (no netlify.toml timeout entry;
 * same mechanism as run-full-audit-background.js). This is what moves collection
 * OFF the user's browser tab: the tab enqueues jobs and closes; this worker does
 * the actual engine calls server-side.
 *
 * Flow:
 *   1. Claim a batch of pending collection_jobs via claim_collection_jobs()
 *      (FOR UPDATE SKIP LOCKED) — so two overlapping worker invocations never
 *      grab the same job, which is what makes self-chaining safe.
 *   2. Run each claimed job (its prompt across its engines) via _collect.js, the
 *      SAME code the HTTP endpoints use.
 *   3. Upsert ai_results (+ cost_eur + run_id), deduped on (run_id, prompt_id, llm)
 *      so a retried job never double-writes.
 *   4. Mark the job done (or retry/failed).
 *      An engine that gave no answer for a reason that can pass (provider down,
 *      rate limit, empty balance) gets a follow-up job hours later, in the same
 *      run, for that engine only (see scheduleFollowUp).
 *   5. Loop until the queue is drained or the time budget is near; if pending work
 *      remains, self-chain (fire-and-forget POST to this same function).
 *
 * Triggered by schedule-collections.js (hourly) and by enqueue-collection.js
 * (right after a manual "Run collection"), plus self-chaining. Not a public
 * endpoint in intent — gated by the shared internal key (INTERNAL_AUDIT_KEY,
 * the same secret run-full-audit-background.js already uses).
 */

const crypto = require('crypto')
const { createClient } = require('@supabase/supabase-js')
const { collectEngines } = require('./_collect')
const { planRetry } = require('./_engine_errors')
const { checkCollectionLimits } = require('./_auth')
const { activeEnginesFor } = require('./_cost')
const { settleJob } = require('./_wallet')
const { withObservability, captureMessage } = require('./_observability')

const BATCH_SIZE     = 5                  // in-flight prompts per claim (SCALE-SPEC §3.3)
const TIME_BUDGET_MS = 13 * 60 * 1000     // stop before Netlify's 15-min hard limit, leave room to self-chain
const MAX_ATTEMPTS   = 3                   // per job, before it's marked failed

// FAIL CLOSED (2026-11-08), same contract as _cron_auth.js. Until then an
// unset INTERNAL_AUDIT_KEY ACCEPTED every caller and only warned to a log, so a
// missing env var turned this background function into a public endpoint that
// spends LLM budget. Returns null on pass, or a response to return at once:
//   503  INTERNAL_AUDIT_KEY unset or empty
//   401  X-Internal-Key missing or wrong (was 403 before 2026-11-08; the only
//        callers fire and forget and never read the status, and Netlify answers
//        202 to the caller of a background function regardless)
function checkInternalKey(event) {
  const configured = process.env.INTERNAL_AUDIT_KEY
  if (!configured) {
    console.error('[Worker] INTERNAL_AUDIT_KEY is not set, refusing all requests')
    return { statusCode: 503, body: JSON.stringify({ error: 'internal auth not configured' }) }
  }
  const headers = (event && event.headers) || {}
  const provided = headers['x-internal-key'] || headers['X-Internal-Key']
  if (!provided) {
    console.warn('[Worker] rejected, missing X-Internal-Key')
    return { statusCode: 401, body: JSON.stringify({ error: 'unauthorized' }) }
  }
  // timingSafeEqual throws on unequal lengths, so the length check comes first.
  const a = Buffer.from(String(provided))
  const b = Buffer.from(configured)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    console.warn('[Worker] rejected, wrong X-Internal-Key')
    return { statusCode: 401, body: JSON.stringify({ error: 'unauthorized' }) }
  }
  return null
}

/** The engines of this prompt that already have a good answer in this run. */
async function answeredInRun(supabase, job) {
  const { data, error } = await supabase.from('ai_results').select('llm')
    .eq('run_id', job.run_id).eq('prompt_id', job.prompt_id).eq('status', 'ok')
  if (error) throw new Error(`answered engines read failed: ${error.message}`)
  return new Set((data || []).map(r => r.llm))
}

/**
 * Of a follow-up job, the engines still worth asking: the question is unchanged
 * and active, the plan still has the engine, nobody got an answer since, and the
 * month's budget is not used up. The original check was allowed hours ago, so
 * all of this is read again. 'later' when the limits say "not this hour".
 */
async function stillWanted(supabase, job, retry) {
  const { data: prompt, error: pErr } = await supabase.from('prompts').select('text, is_active').eq('id', job.prompt_id).eq('client_id', job.client_id).maybeSingle()
  if (pErr) throw new Error(`prompt read failed: ${pErr.message}`)
  if (!prompt || !prompt.is_active || prompt.text !== job.prompt_text) return []
  const { data: client, error: cErr } = await supabase.from('clients').select('plan, engines_enabled').eq('id', job.client_id).maybeSingle()
  if (cErr) throw new Error(`client read failed: ${cErr.message}`)
  if (!client) return []
  const allowed = new Set(activeEnginesFor(client.plan, client.engines_enabled))
  const { data: later, error: lErr } = await supabase.from('ai_results').select('llm')
    .eq('client_id', job.client_id).eq('prompt_id', job.prompt_id).eq('status', 'ok').gte('checked_at', retry.since)
  if (lErr) throw new Error(`later answers read failed: ${lErr.message}`)
  const have = new Set((later || []).map(r => r.llm))
  const wanted = job.engines.filter(e => allowed.has(e) && !have.has(e))
  if (wanted.length === 0) return []
  const limit = await checkCollectionLimits(supabase, job.client_id)
  if (limit.blocked) {
    console.warn(`[Worker] follow-up job ${job.id} not asked: ${limit.reason}`)
    return ['hourly_ceiling', 'budget_unverifiable'].includes(limit.reason) ? 'later' : []
  }
  return wanted
}

/**
 * Queue one later job for the engines that gave no answer. Same run, so the
 * answer replaces the failed row instead of adding a second one. The run's
 * total_jobs is not raised: the run counts as finished without it, and readers
 * leave jobs with client_config.retry out of their progress count.
 * A paid (wallet) check is never followed up: its money was already given back.
 * Best effort: a failure here must not undo the answers that did arrive.
 */
async function scheduleFollowUp(supabase, job, failures) {
  if (job.charged_cents > 0) return null
  const prev = (job.client_config && job.client_config.retry) || null
  const round = prev ? prev.round : 0
  const plan = planRetry(failures, round)
  if (!plan) return null
  const at = new Date(Date.now() + plan.delayMs).toISOString()
  const { error } = await supabase.from('collection_jobs').insert({
    run_id: job.run_id, client_id: job.client_id, prompt_id: job.prompt_id, prompt_text: job.prompt_text,
    client_config: { ...(job.client_config || {}), retry: { round: round + 1, since: prev ? prev.since : new Date().toISOString() } },
    market_id: job.market_id, market_label: job.market_label, region_label: job.region_label,
    region_id: job.region_id ?? null, location_id: job.location_id ?? null,
    engines: plan.engines, scheduled_for: at,
  })
  if (error) { console.error(`[Worker] follow-up of job ${job.id} not queued: ${error.message}`); return null }
  return { engines: plan.engines, at, round: round + 1 }
}

async function processJob(supabase, job, invId) {
  const nowIso = () => new Date().toISOString()
  try {
    const engines = Array.isArray(job.engines) ? job.engines : []
    if (engines.length === 0) {
      await supabase.from('collection_jobs')
        .update({ status: 'done', finished_at: nowIso(), error: 'no engines' })
        .eq('id', job.id)
      return { id: job.id, status: 'done', rows: 0 }
    }

    // A second attempt and a follow-up ask only what is still unanswered
    // (docs/arch/wallet.md section 5 for charged jobs).
    const retry = (job.client_config && job.client_config.retry) || null
    let asking = retry ? await stillWanted(supabase, job, retry) : engines
    if (asking === 'later') {
      if ((job.attempts || 0) < MAX_ATTEMPTS) {
        await supabase.from('collection_jobs')
          .update({ status: 'pending', scheduled_for: new Date(Date.now() + 3600_000).toISOString() }).eq('id', job.id)
        return { id: job.id, status: 'retry' }
      }
      asking = []
    }
    if (asking.length > 0 && (retry || (job.attempts || 0) > 1)) {
      const have = await answeredInRun(supabase, job)
      asking = asking.filter(e => !have.has(e))
    }

    const { rows, summary, failures = [] } = asking.length === 0 ? { rows: [], summary: {} } : await collectEngines(asking, {
      prompt_id:     job.prompt_id,
      prompt_text:   job.prompt_text,
      client_id:     job.client_id,
      client_config: job.client_config,
      market_label:  job.market_label,
      region_label:  job.region_label,
      market_id:     job.market_id,
      run_id:        job.run_id,
      // Set by _enqueue.js from the clients row when the job was created.
      plan:          job.client_config?.plan ?? null,
      worker:        true,   // generous per-engine timeouts (15-min budget) — CLAUDE.md §12.6
      // Where the answer is asked from, stamped on every row this job writes
      // (ok and error). _enqueue.js resolved it on the server from the
      // prompt's location_id (docs/arch/multi-location-collection.md 6.1). A
      // null location_id with a market_id is the fallback: the client's
      // default country, asked as before 2026-11-13. A job queued before the
      // migration carries neither column and stamps nulls plus its market_id.
      asked: {
        location_id: job.location_id ?? null,
        market_id:   job.market_id ?? null,
        region_id:   job.region_id ?? null,
      },
    })

    // One row per (run_id, prompt_id, llm). A good answer replaces the failed row
    // of an earlier attempt, and clears its error code. A failure never replaces
    // anything: a row that is already there stays as it is.
    const good = rows.filter(r => r.status === 'ok').map(r => ({ ...r, error_code: null }))
    const bad = rows.filter(r => r.status !== 'ok')
    // What earlier tries of the same question cost stays in the month's total.
    if (rows.length > 0 && (retry || (job.attempts || 0) > 1)) {
      const { data: before, error: bErr } = await supabase.from('ai_results').select('llm, cost_eur')
        .eq('run_id', job.run_id).eq('prompt_id', job.prompt_id).eq('status', 'error').gt('cost_eur', 0)
      if (bErr) throw new Error(`earlier cost read failed: ${bErr.message}`)
      for (const b of before || []) {
        const r = rows.find(x => x.llm === b.llm)
        if (!r) continue
        const total = Number(b.cost_eur) + Number(r.cost_eur || 0)
        const now = good.find(x => x.llm === b.llm)
        if (now) { now.cost_eur = total; continue }
        const { error: cErr } = await supabase.from('ai_results').update({ cost_eur: total })
          .eq('run_id', job.run_id).eq('prompt_id', job.prompt_id).eq('llm', b.llm).eq('status', 'error')
        if (cErr) throw new Error(`earlier cost write failed: ${cErr.message}`)
      }
    }
    for (const [set, ignoreDuplicates] of [[good, false], [bad, true]]) {
      if (set.length === 0) continue
      const { error: upErr } = await supabase.from('ai_results').upsert(set, { onConflict: 'run_id,prompt_id,llm', ignoreDuplicates })
      if (upErr) throw new Error(`upsert failed: ${upErr.message}`)
    }

    // What failed and why, as JSON: engine, reason, provider HTTP status, attempts.
    const { error: doneErr } = await supabase.from('collection_jobs')
      .update({ status: 'done', finished_at: nowIso(), error: failures.length ? JSON.stringify({ failures }).slice(0, 2000) : null })
      .eq('id', job.id)
    await settleJob(supabase, job)
    // Not queued when the job could not be closed: the reaper runs it again.
    const followUp = doneErr || failures.length === 0 ? null : await scheduleFollowUp(supabase, job, failures)
    if (followUp) console.log(`[Worker/${invId}] job ${job.id}: ${followUp.engines.join(',')} asked again at ${followUp.at} (round ${followUp.round})`)

    console.log(`[Worker/${invId}] job ${job.id} done | client ${job.client_id} prompt ${job.prompt_id} | ` +
      Object.entries(summary).map(([e, s]) => `${e}=${s}`).join(' '))
    return { id: job.id, status: 'done', rows: rows.length }
  } catch (e) {
    const msg = (e && e.message ? e.message : String(e)).slice(0, 500)
    // claim_collection_jobs already incremented attempts, so job.attempts is the
    // count INCLUDING this run. Retry until MAX_ATTEMPTS, then give up.
    if ((job.attempts || 0) >= MAX_ATTEMPTS) {
      await supabase.from('collection_jobs')
        .update({ status: 'failed', finished_at: nowIso(), error: msg })
        .eq('id', job.id)
      await settleJob(supabase, job)
      console.error(`[Worker/${invId}] job ${job.id} FAILED after ${job.attempts} attempts: ${msg}`)
      await captureMessage('job_failed', 'error', { fn: 'collection-worker-background', tags: { job_id: job.id, run_id: job.run_id, attempts: job.attempts } })
      return { id: job.id, status: 'failed' }
    }
    // Requeue for another pass (a small delay avoids an instant hot-retry loop).
    const retryAt = new Date(Date.now() + 60_000).toISOString()
    await supabase.from('collection_jobs')
      .update({ status: 'pending', scheduled_for: retryAt, error: msg })
      .eq('id', job.id)
    console.warn(`[Worker/${invId}] job ${job.id} error (attempt ${job.attempts}), requeued: ${msg}`)
    return { id: job.id, status: 'retry' }
  }
}

async function selfChain() {
  try {
    const base = process.env.URL || 'https://app.getbrandgeo.com'
    await fetch(`${base}/.netlify/functions/collection-worker-background`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY || '' },
      body: '{}',
    })
  } catch (e) {
    console.error('[Worker] self-chain trigger failed:', e.message)
  }
}

exports.handler = withObservability('collection-worker-background', async (event) => {
  // Before ANY database read or engine call.
  const denied = checkInternalKey(event)
  if (denied) return denied

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const invId = Math.random().toString(36).slice(2, 8).toUpperCase()
  const deadline = Date.now() + TIME_BUDGET_MS

  let totalProcessed = 0
  let batches = 0

  while (Date.now() < deadline) {
    const { data: claimed, error: claimErr } = await supabase.rpc('claim_collection_jobs', { batch_size: BATCH_SIZE })
    if (claimErr) {
      console.error(`[Worker/${invId}] claim failed:`, claimErr.message)
      break
    }
    if (!claimed || claimed.length === 0) break   // queue drained

    batches++
    await Promise.all(claimed.map(job => processJob(supabase, job, invId)))
    totalProcessed += claimed.length
  }

  // If work is still pending (we hit the time budget, or new jobs arrived while
  // running), hand off to a fresh invocation. SKIP LOCKED makes an overlap safe.
  let pending = 0
  const { count } = await supabase
    .from('collection_jobs')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'pending')
    .lte('scheduled_for', new Date().toISOString())
  pending = count || 0

  if (pending > 0) {
    console.log(`[Worker/${invId}] processed ${totalProcessed} in ${batches} batch(es); ${pending} still pending — self-chaining`)
    await selfChain()
  } else {
    console.log(`[Worker/${invId}] processed ${totalProcessed} in ${batches} batch(es); queue drained`)
  }

  return { statusCode: 200, body: JSON.stringify({ processed: totalProcessed, batches, pending }) }
})

exports.checkInternalKey = checkInternalKey
exports._processJob = processJob
