/**
 * audit-domain.js
 * Public entrypoint for the Instant Audit Engine (SALES-ENGINE.md §2,
 * CLAUDE.md §10 Component A). Creates a prospect audit for an arbitrary
 * domain and either:
 *   - runs it to completion synchronously (SCREENING depth, fast/cheap
 *     enough to fit Netlify's 26s function limit, see the engine choice
 *     rationale in _prospect_engines.js), or
 *   - kicks off run-full-audit-background.js and returns immediately
 *     (FULL depth, 5 engines x 6 prompts can't fit in 26s).
 *
 * POST body: { domain: string, depth?: 'screening'|'full', email?: string, honeypot?: string }
 * Headers:   X-Internal-Key (optional, Prospect Radar / internal callers,
 *            see the internal-endpoint contract note at the bottom of this file)
 *
 * PUBLIC (non-internal) callers are always forced to 'screening' depth,
 * regardless of what they request, SALES-ENGINE.md §5: "the full audit
 * only for prospects the human greenlights or inbound leads who convert",
 * never a raw anonymous visitor. Only internal callers may request 'full'.
 */

const { createClient } = require('@supabase/supabase-js')
const { analyseResponse } = require('./_analysis')
const { rivalsOnly } = require('./_not_rivals')
const { classifyCompetitors } = require('./_competitor_filter')
const { openPromptForVisitor, withoutGoogleText } = require('./_open_answer')
const {
  buildAuditContext, withTimeout, ALL_CALLERS, SCREENING_ENGINES, FULL_ENGINES, estimateAuditCost,
} = require('./_prospect_engines')
const { getOrGenerateAuditPrompts, buildProspectAliases, checkedQuestions, MAX_OWN_QUESTIONS } = require('./_prospect_prompts')
const { computeAuditScore, buildResultMap, computeEngineStates, computeGapsAndFlags, enginesWithResults } = require('./_score')
const {
  guardPublicRequest, checkMonthlyBudget, checkGlobalHourlyLimit, generateToken, isPlausibleDomain, normalizeDomain, isInternalCaller,
  overCapAfterInsert, cleanSrc,
} = require('./_prospect_guard')

const SCREENING_PROMPT_COUNT = 5   // one question open, four behind the email (Prompt 3, 2026-12-23; was 4)
const MAX_REUSED_QUESTIONS = MAX_OWN_QUESTIONS   // a paid snapshot can leave 20 on the domain; a report still asks its own number
const FULL_BUDGET_SHARE = 0.75     // of the monthly budget; the rest is kept for the public check
const FAST_TIMEOUT = 22000         // per-call ceiling inside the synchronous screening path

// The screening path must finish inside Netlify's 26 s function wall
// (netlify.toml: audit-domain timeout = 26). Since 2026-11-30 the engine budget
// is worked out from the time already spent, so a slow prompt step shortens the
// engine calls instead of pushing the whole request past the wall.
const FINISH_BY_MS        = 24000  // aim to have the row written by here
const CLASSIFY_RESERVE_MS = 3000   // kept back for the competitor pass after the engines
const ENGINE_BUDGET_MAX_MS = 20000 // Gemini's grounded attempt may use up to this
const ENGINE_BUDGET_MIN_MS = 8000  // never ask an engine for less than this
const CLASSIFY_MAX_MS     = 8000   // _competitor_filter.js default
const CLASSIFY_MIN_MS     = 1000

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)) }

// Per prompt, per engine outcome of a screening run, written into
// generated_prompts so a failed prompt is visible in the data. get-audit-report
// never returns generated_prompts, and the prompt-reuse path reads only .text.
// detail is the engine's own error line, already scrubbed of any key.
function screeningOutcome(errorCode, detail) {
  return errorCode
    ? { ok: false, reason: errorCode, detail: String(detail || '').slice(0, 300) }
    : { ok: true }
}

exports.handler = async (event) => {
  const startedAt = Date.now()
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)

  let body
  try { body = JSON.parse(event.body || '{}') } catch { body = {} }

  const guard = await guardPublicRequest(event, supabase, { honeypotField: body.honeypot || '' })
  if (guard.response) return guard.response
  const { origin, headers, ipHash, internal } = guard

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: 'Method Not Allowed' }
  }

  if (!isPlausibleDomain(normalizeDomain(body.domain || ''))) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Please enter a valid domain, e.g. example.com' }) }
  }
  const domain = normalizeDomain(body.domain)
  // Before any cost: a reserved row that cannot be found must not become a second one.
  if (internal && body.audit_id !== undefined && !Number.isSafeInteger(body.audit_id)) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid audit_id' }) }
  }

  const depth = internal && body.depth === 'full' ? 'full' : 'screening'
  // Questions a person has checked, for the founder's outreach reports. Refused rather
  // than shortened: a report must never quietly ask something else.
  const ownQuestions = internal && body.questions !== undefined ? checkedQuestions(body.questions) : null
  if (internal && body.questions !== undefined && (!ownQuestions || depth !== 'full')) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: `questions must be 1 to ${MAX_OWN_QUESTIONS} different texts of 8 to 300 characters, for a full report` }) }
  }
  const budget = await checkMonthlyBudget(supabase)
  // Full reports stop earlier, so they can never switch off the public check.
  if (!budget.withinBudget || (depth === 'full' && budget.spent >= budget.budget * FULL_BUDGET_SHARE)) {
    console.warn(`[Audit] monthly budget reached: €${budget.spent}/€${budget.budget}`)
    return { statusCode: 429, headers, body: JSON.stringify({ error: 'Instant audits are temporarily paused for this month. Please check back soon, or contact us directly.' }) }
  }

  // Global hourly circuit breaker (same spirit as _auth.js's 150-row/hr
  // per-client limit), catches a fast burst the monthly budget check alone
  // wouldn't stop in time. Internal callers (Radar, site widget backend) are
  // exempt, they're expected to run controlled batches, not anonymous spikes.
  if (!internal) {
    const hourly = await checkGlobalHourlyLimit(supabase)
    if (!hourly.withinLimit) {
      console.warn(`[Audit] global hourly limit reached: ${hourly.count}/${hourly.limit}`)
      return { statusCode: 429, headers, body: JSON.stringify({ error: 'Instant audits are experiencing high demand right now. Please try again in a few minutes.' }) }
    }
  }

  const invId = Math.random().toString(36).slice(2, 8).toUpperCase()
  console.log(`[Audit/${invId}] domain:${domain} depth:${depth} internal:${internal}`)

  // ── 1. Get or generate prompts ──────────────────────────────────────────────
  // FIX 2026-08-14 (docs/qa/audit-scoring-investigation-2026-08-14.md §4): this
  // used to call generateAuditPrompts(domain) unconditionally, regenerating the
  // whole prompt set through gpt-4o-mini at temperature 0.4 on every audit, so
  // the same domain audited twice was not the same measurement (revenuehunt.com
  // scored 54 then 0 three minutes apart, sharing only 1 of 6 prompts).
  // getOrGenerateAuditPrompts() reuses the domain's prior prompt set when one
  // exists, so a repeat audit of the same domain is now reproducible. The one
  // deliberate way to force a fresh set (category changed, a bad generation) is
  // `regeneratePrompts: true` in the POST body, and it is gated to internal
  // callers only. A public visitor must never be able to trigger a regeneration,
  // since that would reopen exactly this defect for anyone who found the flag.
  const forceRegeneratePrompts = internal && body.regeneratePrompts === true
  const generated = await getOrGenerateAuditPrompts(supabase, domain, { forceRegenerate: forceRegeneratePrompts })
  const promptsAll = (ownQuestions || generated.prompts.slice(0, MAX_REUSED_QUESTIONS)).map((text, id) => ({ id, text }))
  const engines = depth === 'screening' ? SCREENING_ENGINES : FULL_ENGINES
  const promptsToRun = depth === 'screening' ? promptsAll.slice(0, SCREENING_PROMPT_COUNT) : promptsAll
  const estimatedCost = estimateAuditCost(engines, promptsToRun.length)

  // FIX 2026-07-16: brand identity for an anonymous prospect used to be
  // synthesized as [domain.split('.')[0]] ONLY, a single domain-root token.
  // That fails to match a real brand name whenever it diverges from the
  // domain root (e.g. gokickflip.com -> "Kickflip"), confirmed on 4 real
  // domains where the brand was genuinely named/ranked in engine responses
  // but analyseResponse() had no matching alias to check against, producing
  // a false ai_score: 0. generateAuditPrompts() now also extracts the real
  // brand name (from og:site_name / title / meta, one already-happening LLM
  // call, no new network round-trip); buildProspectAliases() turns that into
  // a small, deduped multi-entry alias list, mirroring how real clients'
  // brand_aliases (CLAUDE.md §3) hold multiple name variants, not one guess.
  // Falls back to [domain-root] alone if no brand name was extracted, same
  // as before. See _prospect_prompts.js for the full rationale.
  const prospectAliases = buildProspectAliases(domain, generated.brandName)
  console.log(`[Audit/${invId}] brand_name:${generated.brandName || '(none)'} aliases:[${prospectAliases.join(', ')}] prompts:${generated.reused ? 'reused' : 'generated'}`)

  const token = generateToken()
  const nowIso = new Date().toISOString()
  const baseRow = {
    token, domain,
    category: generated.category,
    depth,
    status: depth === 'screening' ? 'collecting' : 'generating_prompts',
    created_via: internal ? 'internal' : 'public',
    low_confidence: generated.lowConfidence,
    brand_name: generated.brandName || null,
    unlocked: internal || !!body.email,
    email: body.email || null,
    email_captured_at: body.email ? nowIso : null,
    generated_prompts: promptsAll,
    engines_used: engines,
    estimated_cost_eur: estimatedCost,
    // prospect-report.js names the account it acts for, already hashed.
    requester_ip_hash: internal && /^[a-f0-9]{64}$/.test(String(body.requester || '')) ? body.requester : ipHash,
    created_at: nowIso,
    updated_at: nowIso,
    ...(internal ? {} : { src: cleanSrc(body.src) }),
  }

  // prospect-report.js already wrote the row and handed out its token. Fill that
  // one; the status check means a second trigger finds nothing to fill.
  const reservedId = internal && depth === 'full' && body.audit_id ? body.audit_id : null
  const write = (row) => {
    if (!reservedId) return supabase.from('prospect_audits').insert([row]).select('id, token').single()
    const { token: _t, created_at: _c, ...rest } = row
    return supabase.from('prospect_audits').update(rest)
      .eq('id', reservedId).eq('domain', domain).eq('status', 'generating_prompts').is('generated_prompts', null)
      .select('id, token').single()
  }
  let { data: inserted, error: insErr } = await write(baseRow)

  // brand_name is a new column (db/supabase-prospect-audits-brand-name-migration.sql)
  // that this environment may not have migrated yet. Fail open rather than
  // breaking every audit request until Constantin runs it: retry once without
  // the field. This only degrades to "no brand-name reuse yet", it does not
  // block the audit itself.
  if (insErr && /brand_name/i.test(insErr.message || '')) {
    console.warn(`[Audit/${invId}] insert referenced brand_name, retrying without it (migration not yet applied?):`, insErr.message)
    const { brand_name, ...rowWithoutBrandName } = baseRow
    ;({ data: inserted, error: insErr } = await write(rowWithoutBrandName))
  }

  // Same for src (db/supabase-prospect-audits-src-2026-12-27.sql).
  if (insErr && /\bsrc\b/.test(insErr.message || '')) {
    console.warn(`[Audit/${invId}] no src column yet, retrying without it`)
    const { src, ...rowWithoutSrc } = baseRow
    ;({ data: inserted, error: insErr } = await write(rowWithoutSrc))
  }

  if (insErr || !inserted) {
    console.error(`[Audit/${invId}] insert failed:`, insErr?.message)
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Could not start audit. Please try again.' }) }
  }

  if (!internal) {
    const over = await overCapAfterInsert(supabase, { id: inserted.id, ipHash })
    if (over) {
      console.warn(`[Audit/${invId}] stopped before any engine call, over the cap: ${over}`)
      await supabase.from('prospect_audits').update({
        status: 'error', error_message: `over the cap: ${over}`, estimated_cost_eur: 0, updated_at: new Date().toISOString(),
      }).eq('id', inserted.id)
      return { statusCode: 429, headers, body: JSON.stringify({ error: over === 'ip'
        ? 'You have used your free checks for today. Try again tomorrow.'
        : 'All free checks for today are used. Try again tomorrow.' }) }
    }
  }

  // ── 2a. FULL depth, hand off to the background function and return now ───
  if (depth === 'full') {
    try {
      const base = process.env.URL || 'https://app.getbrandgeo.com'
      await withTimeout(
        fetch(`${base}/.netlify/functions/run-full-audit-background`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            // Self-to-self call, proves to run-full-audit-background.js that
            // this trigger came from audit-domain.js and not an arbitrary
            // public POST to the background function's own URL (Netlify
            // background functions are routable the same as any other
            // function unless the handler itself checks something).
            'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY || '',
          },
          // Thread the already-computed brand identity through to the FULL-depth
          // worker (fix 2026-07-16, see the comment above prospectAliases), it
          // has the identical false-zero-score bug at its own analyseResponse()
          // call site, and re-deriving this there would mean a second, wasteful
          // LLM call plus a third copy of the extraction logic.
          body: JSON.stringify({ audit_id: inserted.id, brand_aliases: prospectAliases, brand_name: generated.brandName || null }),
        }),
        5000,
      )
    } catch (e) {
      console.error(`[Audit/${invId}] failed to trigger background run:`, e.message)
      // Row stays 'generating_prompts', get-audit-report.js surfaces this as
      // still-running rather than erroring, and it can be manually re-triggered.
    }
    return { statusCode: 200, headers, body: JSON.stringify({ token: inserted.token, status: 'collecting', ...(ownQuestions ? { own_questions: ownQuestions.length } : {}) }) }
  }

  // ── 2b. SCREENING depth, run to completion now, synchronously ────────────
  const ctx = buildAuditContext(domain)
  const jobs = []
  for (const p of promptsToRun) {
    for (const engine of engines) {
      jobs.push({ promptId: p.id, promptText: p.text, engine })
    }
  }

  const engineBudgetMs = clamp(
    FINISH_BY_MS - (Date.now() - startedAt) - CLASSIFY_RESERVE_MS,
    ENGINE_BUDGET_MIN_MS, ENGINE_BUDGET_MAX_MS,
  )
  const jobTimeoutMs = Math.min(FAST_TIMEOUT, engineBudgetMs + 1000)
  const settled = await Promise.allSettled(
    jobs.map(j => withTimeout(ALL_CALLERS[j.engine](j.promptText, ctx, { budgetMs: engineBudgetMs }), jobTimeoutMs))
  )
  const outcomes = new Map()   // promptId -> { engine: outcome }
  const recordOutcome = (promptId, engine, outcome) => {
    if (!outcomes.has(promptId)) outcomes.set(promptId, {})
    outcomes.get(promptId)[engine] = outcome
  }

  const engineResults = []
  const live = []        // beside engineResults: full answers, for this reply only, never stored
  const scoreRows = []
  const promptTextById = new Map(promptsToRun.map(p => [p.id, p.text]))

  for (let i = 0; i < jobs.length; i++) {
    const { promptId, promptText, engine } = jobs[i]
    const result = settled[i]
    if (result.status === 'rejected') {
      console.warn(`[Audit/${invId}] ${engine} timed out for prompt ${promptId}`)
      recordOutcome(promptId, engine, screeningOutcome('timeout', `job cut at ${jobTimeoutMs}ms`))
      continue
    }
    const { text, errorCode, detail, grounded, suggestionsHtml } = result.value || {}
    if (errorCode || !text) {
      // #109: log WHY. A dropped engine is now reported as 'unavailable' rather
      // than 'missing' (see _score.js), so we never tell a prospect an engine
      // doesn't know them when the truth is we failed to ask it.
      console.warn(`[Audit/${invId}] ${engine} failed on prompt ${promptId}: ${errorCode || 'no text'} ${detail || ''}`)
      recordOutcome(promptId, engine, screeningOutcome(errorCode || 'empty_response', detail))
      continue
    }

    let analysis
    try {
      // No real client_aliases exist for an audited prospect, synthesize a
      // config from the domain plus the extracted real brand name (fix
      // 2026-07-16, see prospectAliases above), same shape analyseResponse
      // already expects (brand_aliases[] + brand_website).
      analysis = analyseResponse(text, { brand_aliases: prospectAliases, brand_website: domain, known_competitors: [] })
    } catch (e) {
      console.error(`[Audit/${invId}] analyseResponse threw:`, e.message)
      recordOutcome(promptId, engine, screeningOutcome('analysis_error', e.message))
      continue
    }
    recordOutcome(promptId, engine, screeningOutcome(null))

    engineResults.push({
      prompt_id: promptId, prompt: promptText, engine,
      brand_mentioned: analysis.brand_mentioned,
      brand_position: analysis.brand_position,
      sentiment: analysis.sentiment,
      competitors_mentioned: analysis.competitors_mentioned,
      snippet: analysis.response_snippet,
      ...(engine === 'gemini' ? { grounded: !!grounded } : {}), ...(engine === 'google_ai' ? {} : { told_buyer: true }),
    })
    live.push({ text, suggestionsHtml })   // same order as engineResults
    scoreRows.push({ prompt_id: promptId, engine, brand_mentioned: analysis.brand_mentioned, brand_position: analysis.brand_position, sentiment: analysis.sentiment, competitors_mentioned: analysis.competitors_mentioned })
  }

  // Semantic competitor gate (Master-Reasoning 2026-07-13). Runs as a PARALLEL post-pass
  // (not inline per engine) to keep this screening path inside Netlify's 26s window.
  // engineResults[i] and scoreRows[i] align by index. Fail-open (see _competitor_filter.js).
  const classifyTimeoutMs = clamp(startedAt + FINISH_BY_MS - Date.now(), CLASSIFY_MIN_MS, CLASSIFY_MAX_MS)
  await Promise.all(engineResults.map(async (er, i) => {
    if (!er.competitors_mentioned) return
    let cands; try { cands = JSON.parse(er.competitors_mentioned) } catch { return }
    const kept = await classifyCompetitors(cands, {
      brand: generated.brandName || domain.split('.')[0],
      snippet: er.snippet,
      promptText: er.prompt,          // which category the buyer is shopping for
      industry: generated.category,   // the audit path really does know this
      timeoutMs: classifyTimeoutMs,   // fail-open: on timeout the list stays unfiltered
    })
    er.competitors_mentioned = kept.length ? JSON.stringify(kept) : null   // every name: get-audit-report.js applies the rule
    if (scoreRows[i]) scoreRows[i].competitors_mentioned = rivalsOnly(er.competitors_mentioned, { domain, brandName: generated.brandName, category: generated.category })
  }))

  const resultMap = buildResultMap(scoreRows)
  const promptsWithOutcome = promptsAll.map(p =>
    outcomes.has(p.id) ? { ...p, screening: outcomes.get(p.id) } : p)
  const failedJobs = [...outcomes.values()]
    .reduce((n, byEngine) => n + Object.values(byEngine).filter(o => !o.ok).length, 0)
  const promptIds = promptsToRun.map(p => p.id)

  // #109: if EVERY engine failed we have no evidence at all. Publishing a
  // "0/100" scorecard here would be the worst possible outcome, we'd be telling
  // a prospect no AI engine knows them, on the basis of zero data, in the one
  // asset used to open a sales conversation. Fail loudly instead.
  const heardFrom = enginesWithResults(promptIds, resultMap, engines)
  if (heardFrom.length === 0) {
    console.error(`[Audit/${invId}] every engine failed for ${domain}, refusing to publish a 0/100 scorecard`)
    await supabase.from('prospect_audits').update({
      status: 'error',
      error_message: 'Could not reach the AI engines for this audit. Please try again shortly.',
      generated_prompts: promptsWithOutcome,
      updated_at: new Date().toISOString(),
    }).eq('id', inserted.id)
    return { statusCode: 503, headers, body: JSON.stringify({ error: 'Could not reach the AI engines right now. Please try again in a few minutes.' }) }
  }

  const { dimensions, aiScore } = computeAuditScore(promptIds, resultMap, engines)
  const engineStates = computeEngineStates(promptIds, resultMap, engines)
  const { topGaps, competitorFlags } = computeGapsAndFlags(promptTextById, resultMap)

  const { error: updErr } = await supabase.from('prospect_audits').update({
    status: 'ready',
    ai_score: aiScore,
    dimensions,
    engine_states: engineStates,
    // The text of a Google Search answer is not kept (_open_answer.js).
    engine_results: withoutGoogleText(engineResults),
    generated_prompts: promptsWithOutcome,
    top_gaps: topGaps,
    competitor_flags: competitorFlags,
    updated_at: new Date().toISOString(),
  }).eq('id', inserted.id)

  if (updErr) console.error(`[Audit/${invId}] update failed:`, updErr.message)

  console.log(`[Audit/${invId}] ready | score:${aiScore} | engines:${engines.join(',')} | failed jobs:${failedJobs}/${jobs.length} | engine budget:${engineBudgetMs}ms | ${Date.now() - startedAt}ms | cost:€${estimatedCost}`)

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      token: inserted.token,
      status: 'ready',
      teaser: { domain, ai_score: aiScore, category: generated.category },
      open_prompt: openPromptForVisitor(engineResults, competitorFlags, live),
    }),
  }
}

/**
 * ── Internal endpoint contract, for Master-Sales-Engine (Prospect Radar) and
 * Master-SiteDesign (site widget) to consume without re-deriving anything ──
 *
 * POST https://app.getbrandgeo.com/.netlify/functions/audit-domain
 * Headers: Content-Type: application/json
 *          X-Internal-Key: <INTERNAL_AUDIT_KEY>   (required for 'full' depth
 *            and to bypass the public per-IP rate limit; omit entirely for
 *            normal public/site-widget calls, which are always 'screening')
 * Body:    { "domain": "example.com", "depth": "screening" | "full" }
 *          (depth is ignored, forced to 'screening', unless the internal
 *          key is present)
 *
 * Response (screening, synchronous):
 *   200 { "token": "...", "status": "ready", "teaser": { domain, ai_score, category } }
 *   Fetch the full breakdown with GET get-audit-report (below) using the
 *   same token + X-Internal-Key header to skip the email-gate.
 *
 * Response (full, async):
 *   200 { "token": "...", "status": "collecting" }
 *   Poll GET get-audit-report?token=... (with X-Internal-Key) every ~5-10s
 *   until status is "ready" or "error".
 *
 * GET https://app.getbrandgeo.com/.netlify/functions/get-audit-report?token=...
 * Headers: X-Internal-Key: <INTERNAL_AUDIT_KEY>   (returns the FULL report;
 *          omit to get only the free teaser fields, same as a public visitor)
 * Response: see get-audit-report.js's header comment for the exact shape.
 *
 * Errors: 400 invalid domain, 403 origin/internal-key rejected, 429 rate
 * limit or monthly budget reached, 500 internal error. All error bodies are
 * { "error": "<human-readable message>" }.
 */
