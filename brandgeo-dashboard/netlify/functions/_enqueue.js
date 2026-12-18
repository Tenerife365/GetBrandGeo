/**
 * _enqueue.js - shared "build a collection run + its jobs for one client"
 * helper (SCALE-SPEC.md §3). Used by BOTH enqueue-collection.js (manual "Run
 * collection" from the browser) and schedule-collections.js (the hourly cron),
 * so the job-building rules live in exactly one place.
 *
 * A run = one collection_runs row + N collection_jobs rows (one job per active
 * prompt, each carrying the engine set to run for that prompt). The worker then
 * drains the jobs. Nothing here calls an engine - it only reads state and writes
 * the queue.
 *
 * TWO INDEPENDENT DECISIONS, AND CONFLATING THEM WAS A DEFECT. Until 2026-08-14
 * a single `force` flag controlled both of the following, so there was no way to
 * ask for one without the other:
 *
 *   (a) WHAT TO COLLECT   is `force`
 *         true  : every active prompt across every active engine.
 *         false : only the (prompt, engine) pairs NOT already collected OK this
 *                 calendar month; a prompt with nothing left is skipped.
 *
 *   (b) WHAT TO DO WITH THE ROWS ALREADY THERE is `replaceExisting`
 *         true  : DELETE existing ai_results for (client, prompts, engines)
 *                 before enqueueing. Destructive, and the correct meaning of a
 *                 human clicking "Force Refresh": redo today's collection and
 *                 get rid of the stale rows I am replacing.
 *         false : leave prior rows alone. The new run writes alongside them
 *                 under its own run_id, so history accumulates.
 *
 * WHY THEY HAD TO BE SPLIT. A scheduled weekly refresh needs (a) true. It has to
 * recollect inside the same calendar month, or the month-skip makes weekly a
 * no-op from the second run of the month onward. But it must NOT have (b), because the
 * delete carried no date filter and therefore erased ALL prior history for those
 * prompts and engines, every cycle, forever. Trend over time is the thing the
 * paid tiers sell, so the scheduler was deleting the product's core value on a
 * timer. Measured 2026-08-14: client 1 held 277 rows over 8 distinct collection
 * days across 5 runs; client 52, already on weekly, held 6 rows over 1 day.
 * That second number is what this bug looks like from the outside.
 *
 * The default below is deliberately derived from `trigger`, not left to the
 * caller: an automated run replaces nothing unless someone asks for it in so
 * many words. A future scheduled caller that forgets the flag still accumulates.
 *
 * ACCUMULATION IS SAFE AT THE SCHEMA LEVEL, no migration needed. The only
 * uniqueness on ai_results is uq_ai_results_run_prompt_llm (run_id, prompt_id,
 * llm), and every run mints a fresh run_id, so week N+1's rows never collide
 * with week N's. Verified against production 2026-08-14.
 */

const { activeEnginesFor, MONTHLY_CAPPED_ENGINES, MONTHLY_CAP_DAYS, PLAN_COLLECTION_COOLDOWN_HOURS } = require('./_cost')
// COUNTRY_NAMES moved to _country_names.js on 2026-11-13 (the require cycle
// _locations.js would otherwise have); re-exported below so its existing
// readers (explee-import-background.js, tests/markets_data.test.js) keep working.
const { COUNTRY_NAMES } = require('./_country_names')
const { isWalletPlan } = require('./_plans')
const { pausedEngines, googlePaused } = require('./_wallet')
const { geoForPrompt, loadLocationsByIds } = require('./_locations')

function monthStartIso() {
  const d = new Date()
  d.setDate(1); d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

/**
 * enqueueClientCollection(supabase, opts) -> { runId, totalJobs, skipped, reason?, transient? }
 *
 * transient: true is set only on a refusal caused by a failed read that says
 * nothing about the client (today: the client_locations read). A scheduled
 * caller retries such a refusal next hour instead of counting the cycle done.
 *
 * opts:
 *   clientId        (int, required)
 *   force           (bool)                     WHAT to collect; see (a) above
 *   replaceExisting (bool | null)              whether to DELETE prior rows first; see (b) above.
 *                                                null (default) → force && trigger === 'manual',
 *                                                i.e. only a human Force Refresh is destructive.
 *   trigger         ('manual' | 'scheduled')
 *   createdBy       (uuid | null)              - auth.users.id for manual; null for cron
 *   market          (any)                      - IGNORED since 2026-11-13. Kept in the signature
 *                                                so an old caller does not break. Every prompt
 *                                                is asked from its own location (prompts.location_id),
 *                                                resolved here from ids; see step 4.
 *   activeEngines   (string[] | null)          - explicit engine set (manual); null → derive from plan
 *   wallet          (object | null)            - how a brand on a wallet plan pays. Without it such a
 *                                                brand is refused, so no caller can run it for free
 *                                                by accident:
 *                                                  { quote: true }                 count only, write nothing
 *                                                  { requestKey, expectedCents }   charge; expectedCents null
 *                                                                                  accepts today's price
 *                                                  { uncharged: true }             an admin's run, on us
 *   promptIds       (number[] | null)          - wallet runs only: these prompts and no others
 */
async function enqueueClientCollection(supabase, {
  clientId, force = false, trigger = 'manual', createdBy = null, market = null, activeEngines = null,
  replaceExisting = null, wallet = null, promptIds: onlyPromptIds = null,
}) {
  void market   // ignored on purpose, see the opts note above
  // Fail safe toward keeping data: anything that is not an explicit request to
  // replace, from a manual trigger, accumulates.
  const replace = replaceExisting === null
    ? (force && trigger === 'manual')
    : !!replaceExisting

  // 1. Client
  const { data: client } = await supabase
    .from('clients')
    .select('id, name, plan, engines_enabled, brand_aliases, brand_website, known_competitors, default_market_id, default_region_id')
    .eq('id', clientId)
    .single()
  if (!client) return { runId: null, totalJobs: 0, skipped: true, reason: 'client not found' }
  // A caller that asked for a price, or means to pay, must never fall through to
  // an ordinary run: that one would be free and without limits.
  if (wallet && !wallet.uncharged && !isWalletPlan(client.plan))
    return { runId: null, totalJobs: 0, skipped: true, reason: 'not_wallet_plan' }

  // 2. Engines - the browser passes its plan-active set, but re-gate server-side
  // against the plan's live engines so a stale/forged request can't run an engine
  // the plan doesn't include (e.g. Google AI Mode is Growth PRO and up only).
  const allowed = new Set(activeEnginesFor(client.plan, client.engines_enabled))
  const requested = Array.isArray(activeEngines) && activeEngines.length > 0
    ? activeEngines
    : [...allowed]
  const engines = [...new Set(requested)].filter(e => allowed.has(e))
  if (!engines || engines.length === 0)
    return { runId: null, totalJobs: 0, skipped: true, reason: 'no active engines' }

  // 3. Active prompts
  const { data: prompts } = await supabase
    .from('prompts')
    .select('id, text, location_id')
    .eq('client_id', clientId)
    .eq('is_active', true)
    .order('position')
  if (!prompts || prompts.length === 0)
    return { runId: null, totalJobs: 0, skipped: true, reason: 'no active prompts' }

  const clientConfig = {
    brand_aliases:     client.brand_aliases     ?? [],
    brand_website:     client.brand_website     ?? '',
    known_competitors: client.known_competitors ?? [],
    // Selects the ChatGPT model on the worker path (CHATGPT_MODEL_BY_PLAN in
    // _collect.js). Safe to carry here because this object is built server-side
    // from the clients row, never from a request body. Snapshotted with the job,
    // so a plan change mid-queue does not retroactively alter jobs already
    // enqueued, which is the behaviour we want for a run the customer triggered.
    plan:              client.plan ?? null,
  }

  // 4. Geo, per prompt (docs/arch/multi-location-collection.md 6.1). Each
  // prompt is asked from its own location, for manual and scheduled runs
  // alike; the browser's market selection is not read. One read of
  // client_locations for this client, archived rows included, and only when
  // some prompt carries a location_id. A prompt with no location_id, or whose
  // row is not returned, is asked as before this change: the client's default
  // market at country level (fallbackGeo in _locations.js). Under the NOT NULL
  // column and its FK that cannot happen in production; it keeps a fake
  // database with no client_locations rows producing the old jobs.
  // A failed read refuses the run before anything is deleted or written,
  // rather than asking every prompt from the wrong place. The refusal is marked
  // transient: a read error (timeout, pool exhaustion) says nothing about the
  // client, so schedule-collections.js does not stamp last_refresh_at for it
  // and the next hourly run retries, instead of the client losing a whole cycle
  // (L1 of docs/qa/multi-location-review-server-2026-11-13.md).
  const locationIds = prompts.map(p => p.location_id).filter(v => v != null)
  const loc = await loadLocationsByIds(supabase, clientId, locationIds)
  if (!loc.ok) {
    console.error(`[Enqueue] client ${clientId}: client_locations read failed: ${loc.error}`)
    return { runId: null, totalJobs: 0, skipped: true, reason: 'location read failed', transient: true }
  }
  const geoByPrompt = new Map(prompts.map(p => [p.id, geoForPrompt(p, loc.byId, client)]))
  const unresolved = prompts.filter(p => geoByPrompt.get(p.id).location_id === null)
  if (unresolved.length > 0) {
    console.warn(`[Enqueue] client ${clientId}: ${unresolved.length} prompt(s) without a resolvable location, asked at the client default market (${client.default_market_id ?? 'none'}): ${unresolved.map(p => p.id).join(',')}`)
  }

  // 5. Decide each prompt's engine subset (force vs skip)
  // A wallet brand pays for what it asks, so it has no monthly skip and no
  // monthly cap on the Google engines: every prompt, every chosen engine.
  if (isWalletPlan(client.plan) && !(wallet && wallet.uncharged)) {
    return runFromWallet(supabase, { client, clientConfig, engines, prompts, geoByPrompt, trigger, createdBy, wallet, onlyPromptIds })
  }

  const promptIds = prompts.map(p => p.id)

  // Monthly cap (MONTHLY_CAPPED_ENGINES, e.g. google_ai/SerpApi): find the
  // (prompt, engine) pairs that already ran within MONTHLY_CAP_DAYS. Computed
  // BEFORE the replace-delete below, so a force refresh can't erase the evidence
  // and bypass the cap. Applies to force AND non-force alike. KEEP THIS QUERY
  // ABOVE THE DELETE. The ordering is the whole reason the cap is force-proof.
  let cappedSet = new Set()
  if (MONTHLY_CAPPED_ENGINES.some(e => engines.includes(e))) {
    const capWindow = new Date(Date.now() - MONTHLY_CAP_DAYS * 86400000).toISOString()
    const { data: recentCapped } = await supabase
      .from('ai_results')
      .select('prompt_id, llm')
      .eq('client_id', clientId)
      .in('prompt_id', promptIds)
      .in('llm', MONTHLY_CAPPED_ENGINES)
      .gte('checked_at', capWindow)
    cappedSet = new Set((recentCapped || []).map(r => `${r.prompt_id}:${r.llm}`))
  }

  let perPromptEngines  // Map<prompt_id, string[]>

  // (b) Replace: NO LONGER DELETES (2026-12-15). A manual Force Refresh used to
  // delete every earlier ai_results row for these prompts on the re-run engines,
  // with no date limit, so a client's trend restarted on each click (run 248,
  // client 2). It now keeps every row and only asks again; history reads keep
  // the newest answer per prompt, engine and UTC day (src/lib/dailyDedupe.ts).
  // The latest-answer layer (client_results_latest) already
  // takes the newest row per cell, so the dashboard shows the new answers.
  // `replace` is still reported so callers and logs can tell a manual force run.

  // (a) What to collect.
  if (force) {
    perPromptEngines = new Map(prompts.map(p => [p.id, engines.slice()]))
  } else {
    // Skip (prompt, engine) pairs already collected OK this month.
    const { data: existing } = await supabase
      .from('ai_results')
      .select('prompt_id, llm')
      .eq('client_id', clientId)
      .in('prompt_id', promptIds)
      .neq('status', 'error')
      .gte('checked_at', monthStartIso())
    const doneSet = new Set((existing || []).map(r => `${r.prompt_id}:${r.llm}`))
    perPromptEngines = new Map()
    for (const p of prompts) {
      const remaining = engines.filter(e => !doneSet.has(`${p.id}:${e}`))
      if (remaining.length > 0) perPromptEngines.set(p.id, remaining)
    }
  }

  // Apply the weekly cap on top (force + non-force): drop a capped engine from
  // any prompt that already ran it inside the window.
  if (cappedSet.size > 0) {
    for (const [pid, engs] of perPromptEngines) {
      const kept = engs.filter(e => !(MONTHLY_CAPPED_ENGINES.includes(e) && cappedSet.has(`${pid}:${e}`)))
      if (kept.length > 0) perPromptEngines.set(pid, kept)
      else perPromptEngines.delete(pid)
    }
  }

  const promptById = new Map(prompts.map(p => [p.id, p]))
  const jobPrompts = [...perPromptEngines.keys()]
  if (jobPrompts.length === 0)
    return { runId: null, totalJobs: 0, skipped: true, reason: 'nothing to collect (already up to date)' }

  // 6. Create the run
  // collection_runs.force records decision (a), WHAT was collected, which is what
  // the column has always meant. Decision (b), whether prior rows were replaced,
  // is not stored: `trigger` already separates the only two cases that exist
  // (manual force replaces, scheduled never does), and adding a column would be
  // a migration for something derivable. If a third caller ever needs a
  // different combination, add `replaced boolean` then, not now.
  const { data: run, error: runErr } = await supabase
    .from('collection_runs')
    .insert([{ client_id: clientId, trigger, force, total_jobs: jobPrompts.length, created_by: createdBy }])
    .select('id')
    .single()
  if (runErr || !run) return { runId: null, totalJobs: 0, skipped: true, reason: `run insert failed: ${runErr?.message}` }

  // 7. Insert the jobs
  // market_id, market_label, region_label are the columns the worker has always
  // read; region_id and location_id (added 2026-11-13) carry the stamp the
  // worker writes onto each ai_results row (packet 3).
  const jobRows = jobPrompts.map(pid => {
    const geo = geoByPrompt.get(pid)
    return {
      run_id:        run.id,
      client_id:     clientId,
      prompt_id:     pid,
      prompt_text:   promptById.get(pid).text,
      client_config: clientConfig,
      market_id:     geo.market_id,
      market_label:  geo.market_label,
      region_label:  geo.region_label,
      region_id:     geo.region_id,
      location_id:   geo.location_id,
      engines:       perPromptEngines.get(pid),
    }
  })

  const { error: jobsErr } = await supabase.from('collection_jobs').insert(jobRows)
  if (jobsErr) {
    // Roll back the run so we don't leave an orphan claiming total_jobs it never got.
    await supabase.from('collection_runs').delete().eq('id', run.id)
    return { runId: null, totalJobs: 0, skipped: true, reason: `jobs insert failed: ${jobsErr.message}` }
  }

  return { runId: run.id, totalJobs: jobRows.length, skipped: false, replaced: replace }
}

/** The wallet half of enqueueClientCollection. The database does the charging. */
async function runFromWallet(supabase, { client, clientConfig, engines, prompts, geoByPrompt, trigger, createdBy, wallet, onlyPromptIds }) {
  const skip = (reason, extra = {}) => ({ runId: null, totalJobs: 0, skipped: true, reason, ...extra })
  if (!wallet) return skip('wallet_confirm_needed')
  const only = onlyPromptIds ? new Set(onlyPromptIds.map(Number)) : null
  const chosen = only ? prompts.filter(p => only.has(p.id)) : prompts
  const paused = [...await pausedEngines(supabase, engines)]
  paused.push(...await googlePaused(supabase, engines.filter(e => !paused.includes(e)), chosen.length))
  const asking = engines.filter(e => !paused.includes(e))
  if (chosen.length === 0 || asking.length === 0) return skip('nothing_to_check', { paused })
  const checks = chosen.length * asking.length
  if (wallet.quote) return { runId: null, totalJobs: chosen.length, skipped: false, checks, engines: asking, paused }

  let expected = wallet.expectedCents
  if (expected === null || expected === undefined) {
    const { data, error } = await supabase.from('clients').select('account_id, accounts!clients_account_id_fkey(wallets(unit_price_cents))').eq('id', client.id).maybeSingle()
    const w = data && data.accounts && data.accounts.wallets
    const unit = w && (Array.isArray(w) ? w[0] : w)
    if (error || !unit) return skip('wallet_missing')
    expected = checks * unit.unit_price_cents
  }
  const { data, error } = await supabase.rpc('wallet_enqueue_run', {
    p_client_id: client.id, p_trigger: trigger, p_created_by: createdBy, p_request_key: wallet.requestKey, p_expected_cents: expected,
    p_jobs: chosen.map(p => ({ prompt_id: p.id, prompt_text: p.text, client_config: clientConfig, engines: asking, ...geoByPrompt.get(p.id) })),
  })
  if (error || !data) return skip(`wallet charge failed: ${error ? error.message : 'no answer'}`, { transient: true })
  if (!data.ok) return skip(data.reason, { quote: { checks: data.checks, cents: data.cents, balance_cents: data.balance_cents } })
  return { runId: data.run_id, totalJobs: data.total_jobs, skipped: false, replaced: false, checks: data.checks, cents: data.cents, balanceCents: data.balance_cents, replayed: !!data.replayed }
}

/**
 * triggerWorker() - fire-and-forget kick of collection-worker-background.js so a
 * freshly-enqueued run starts draining immediately instead of waiting for the
 * next hourly cron. Safe to over-call: SKIP LOCKED means a redundant invocation
 * just claims nothing and exits. Uses the shared internal key.
 */
async function triggerWorker() {
  try {
    const base = process.env.URL || 'https://app.getbrandgeo.com'
    await fetch(`${base}/.netlify/functions/collection-worker-background`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY || '' },
      body: '{}',
    })
  } catch (e) {
    console.error('[Enqueue] triggerWorker failed:', e.message)
  }
}

/**
 * checkCollectionCooldown(supabase, clientId) ->
 *   { blocked, hoursRemaining?, nextAvailableAt?, message? }
 *
 * PRICING-STRATEGY-2026-07 §6 - blocks a MANUAL "Run collection" if the client
 * ran one within its plan's cooldown window (72/48/36h; free monthly; managed+
 * = 0 = no cooldown). Only manual runs count (trigger='manual'); scheduled
 * refresh is bounded by cadence + budget, not this. Callers apply admin bypass.
 */
async function checkCollectionCooldown(supabase, clientId) {
  const { data: client } = await supabase.from('clients').select('plan').eq('id', clientId).single()
  const cooldownH = PLAN_COLLECTION_COOLDOWN_HOURS[client?.plan] ?? PLAN_COLLECTION_COOLDOWN_HOURS.essentials
  if (!cooldownH || cooldownH <= 0) return { blocked: false }

  const { data: last } = await supabase
    .from('collection_runs')
    .select('created_at')
    .eq('client_id', clientId)
    .eq('trigger', 'manual')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!last?.created_at) return { blocked: false }

  const windowMs = cooldownH * 3_600_000
  const remainingMs = windowMs - (Date.now() - new Date(last.created_at).getTime())
  if (remainingMs <= 0) return { blocked: false }

  const hoursRemaining = Math.ceil(remainingMs / 3_600_000)
  return {
    blocked: true,
    hoursRemaining,
    nextAvailableAt: new Date(Date.now() + remainingMs).toISOString(),
    message: `Collection is on cooldown for your plan. The next run is available in about ${hoursRemaining} hour${hoursRemaining === 1 ? '' : 's'}.`,
  }
}

/**
 * claimManualRun(supabase, clientId) -> { ok: true, release } | { ok: false, error? }
 *
 * The cooldown and the budget are read first and the run is written later, so
 * requests sent at the same moment would all pass. One update decides who goes
 * first; the others are told a run is starting. A claim left by a crash ends
 * after CLAIM_MS, which is longer than the function may live.
 */
const CLAIM_MS = 60 * 1000
async function claimManualRun(supabase, clientId) {
  const at = new Date().toISOString()
  const { data, error } = await supabase.from('clients').update({ manual_run_claimed_at: at }).eq('id', clientId)
    .or(`manual_run_claimed_at.is.null,manual_run_claimed_at.lt.${new Date(Date.now() - CLAIM_MS).toISOString()}`).select('id')
  if (error) return { ok: false, error: error.message }
  if (!data || data.length === 0) return { ok: false }
  return {
    ok: true,
    release: async () => {
      const { error: rErr } = await supabase.from('clients').update({ manual_run_claimed_at: null }).eq('id', clientId).eq('manual_run_claimed_at', at)
      if (rErr) console.warn(`[Enqueue] client ${clientId}: claim not released, it ends by itself: ${rErr.message}`)
    },
  }
}

module.exports = { enqueueClientCollection, triggerWorker, claimManualRun, checkCollectionCooldown, COUNTRY_NAMES }
