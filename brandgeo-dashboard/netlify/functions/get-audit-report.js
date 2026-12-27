/**
 * get-audit-report.js
 * Public read endpoint for an Instant Audit report (SALES-ENGINE.md §2.3/§2.4).
 * GET /.netlify/functions/get-audit-report?token=<token>
 * Header X-Internal-Key (optional) - matching INTERNAL_AUDIT_KEY returns the
 * full report without needing unlocked=true, for Prospect Radar / other
 * internal callers that don't go through the public email-gate.
 *
 * Response shapes:
 *   404 { error }                                       - unknown token
 *   200 { status: 'pending'|'generating_prompts'|'collecting', domain }
 *   200 { status: 'error', domain, error_message }
 *   200 { status: 'ready', unlocked: false, domain, category, ai_score,
 *         low_confidence, gap_count, engine_states,
 *         competitor_names: string[], competitor_count,
 *         open_prompts: [{ question, engine, answer, brand_mentioned,
 *         named }], questions: string[], web_search, report_email,
 *         brand_name, checked_at }                         - teaser (no email yet)
 *   200 { status: 'ready', unlocked: true, ...everything above plus
 *         dimensions, engine_results, top_gaps, competitor_flags,
 *         depth, engines_used }                            - full (unlocked/internal)
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THE GATE IS SPLIT BY GRANULARITY, NOT BY FIELD NAME. Ruling 2026-08-14.
 *
 * The measured problem. 8 public audits ever, 2 unlocked, both founder tests on
 * getbrandgeo.com. All 8 scored ai_score 0 with both screening engines
 * `missing`, and that is truthful, not a detection bug: the brand strings appear
 * nowhere in the stored engine_results. The screening audit asks generic
 * CATEGORY questions, and a small brand is essentially never named in the answer
 * to a generic category question, so the free result was near-constant across
 * the whole SMB segment this funnel is aimed at. Meanwhile all 8 carried 2 to 6
 * named competitors, which is the only visitor-specific thing the audit knows,
 * and it was the part behind the gate. A visitor got a bare 0 with no evidence,
 * which reads as a broken tool, while the persuasive part sat unread.
 *
 * Why the obvious fix is wrong. `top_gaps` is built as the first three
 * `competitor_flags` re-keyed (_score.js:167-170), and 6 of the 8 public audits
 * carry 3 or more flags, so `top_gaps` is a strict subset of `competitor_flags`
 * on every public audit that has ever run. "Competitor names in front,
 * `top_gaps` behind" would leave the gate protecting a re-labelled copy of what
 * is already free, and the first prospect to compare the two screens would see
 * it.
 *
 * The ruling. The gate protects the JOIN, not the VALUES.
 *
 *   In front of the gate  - the diagnosis:
 *     engine_states       which engines answered, and whether each named you
 *     competitor_names    the DEDUPLICATED SET of names, no engine, no prompt
 *     competitor_count    how many distinct names there were
 *
 *   Behind the gate       - the attribution and the evidence:
 *     competitor_flags    which engine named which competitor on which prompt
 *     top_gaps            the same, prioritised
 *     engine_results      the answer snippets, the only place they exist at all
 *     dimensions          the six-dimension breakdown
 *
 * Deliberately NOT in front of the gate: a per-engine competitor count. With
 * only two screening engines (_prospect_engines.js:395), a per-engine count plus
 * the global name list frequently reconstructs the pairing by arithmetic - a
 * split of 0 and 2 attributes both names outright. That would be the gated asset
 * leaking through a sum. The free view therefore carries a per-engine VERDICT
 * and a name SET, and nothing that pairs the two.
 *
 * Why an email is still worth giving after this change. The free view answers
 * "am I invisible, and who was named while I was not". It cannot answer "on
 * which buyer question, in which engine, in whose words". On audit 61 the free
 * view shows six karting brands and two engines that did not name the visitor;
 * the gated view is the only place that says the question "family-friendly
 * karting venues" returned K1 Speed on Gemini and Crofton Go-Kart Raceway on
 * Perplexity, and shows the sentence each engine actually wrote. The first is
 * the diagnosis and it is what makes someone care. The second is the worksheet:
 * which question to attack first and the wording to attack it with. It is also
 * the only surface carrying engine_results snippets anywhere in the funnel.
 *
 * Note on framing for any caller rendering this: every entry in
 * `competitor_flags` comes from a row where the brand was NOT mentioned
 * (_score.js:150 returns early on `brand_mentioned`). So "named in answers where
 * you were not" is true of every name in `competitor_names` by construction,
 * including on a high-scoring audit. "Named INSTEAD OF you" is a per-prompt
 * claim and must not be used in the free view, which has no per-prompt data to
 * support it.
 *
 * AMENDED 2026-12-20 (Founder roadmap, landing item 5: leave one or two real
 * questions fully visible). ONE question is now open before the email: its text,
 * the engine, the start of the stored answer and the company named in it. The
 * gate still protects the join for every OTHER question. `open_prompts` is empty
 * when the audit holds fewer than two different questions, because then the open
 * one would be the whole report.
 *
 * AMENDED 2026-12-23: an answer Gemini wrote with Google Search is never served
 * from here, open or gated: Google's terms allow it only to the person who
 * asked, with its Search Suggestions. The visitor gets it once, in the reply of
 * audit-domain.js. Rules and switch: _open_answer.js.
 *
 * AMENDED 2026-12-23 (Founder, Prompt 3: show the locked cards for the other
 * questions). `questions` lists the TEXT of every question that got an answer.
 * With one or two answers the list is left out: beside the names it would tell
 * which question named whom. `question_count` is always sent.
 * What stays behind the email is the outcome of each: who was named and whether
 * the visitor was. The name set beside a question list still pairs nothing.
 * `web_search` is true only when Gemini searched for every answer, and
 * `report_email` only when unlocking also sends the link by email.
 *
 * No new API call, no new query, no new stored column. `competitor_names` is
 * derived at read time from the `competitor_flags` this function already selects
 * (`select('*')`), so the eight existing rows gain the field with no migration,
 * no backfill and no write. Per-audit cost is unchanged.
 */

const { createClient } = require('@supabase/supabase-js')
const { corsHeaders, preflight, err, isInternalCaller, isStaleAudit } = require('./_prospect_guard')
const { openPrompts, withoutGoogleText } = require('./_open_answer')
const { withRivalsOnly } = require('./_not_rivals')
const { marketOf } = require('./_prospect_engines')
const { reportEmailOn } = require('./_report_email')

// Screening depth runs at most 5 prompts x 1 engine since 2026-12-23 (4 before,
// on 2 engines until 2026-11-30), so at most 5 flags and 5 distinct names on a new public audit;
// older rows carry up to 8. The cap never bites on a public audit.
// It exists so a FULL-depth row (6 prompts x 5 engines = up to 30 flags) cannot
// make an ungated payload grow without bound. `competitor_count` always reports
// the true distinct total, so the cap hides names but never misstates a number.
const MAX_TEASER_COMPETITORS = 8

/**
 * The deduplicated set of competitor names on an audit, with every trace of
 * which engine said it and which question produced it stripped off.
 *
 * Deduplication is case-insensitive and the FIRST spelling wins, so a name the
 * engines wrote two ways is shown once, as the engine first wrote it, rather
 * than lowercased into something no visitor would recognise. Measured need:
 * audit 59 carries 4 flags and only 3 distinct names, because both Gemini and
 * Perplexity named "Microsoft Power BI".
 *
 * Anything that is not a non-empty string is dropped rather than rendered as a
 * blank chip. Fail-soft on shape: this runs on a public read path and a
 * malformed stored row must degrade to "no names" and never to a 500.
 */
function distinctCompetitorNames(competitorFlags) {
  if (!Array.isArray(competitorFlags)) return []
  const seen = new Set()
  const names = []
  for (const flag of competitorFlags) {
    const raw = flag && flag.competitor_name
    if (typeof raw !== 'string') continue
    const name = raw.trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    names.push(name)
  }
  return names
}

/** The stored reason can be a raw error line. A visitor only reads our own words. */
function viewerError(audit) {
  return /^Could not reach the AI engines/.test(audit.error_message || '')
    ? audit.error_message
    : 'This check could not finish. Please run it again.'
}

/** Every question that got an answer, once, in the order it was asked. */
function answeredQuestions(engineResults) {
  const rows = Array.isArray(engineResults) ? engineResults : []
  return [...new Set(rows.map((r) => (r && typeof r.prompt === 'string' ? r.prompt.trim() : '')).filter(Boolean))]
}

function searchedForAll(engineResults) {
  const gemini = (Array.isArray(engineResults) ? engineResults : []).filter((r) => r && r.engine === 'gemini')
  return gemini.length > 0 && gemini.every((r) => r.grounded === true)
}

/**
 * The whole gate, as one pure function of a stored audit row. Split out of the
 * handler so the split can be tested without a database or a live token -
 * tests/audit_teaser_gate.test.js asserts the granularity directly rather than
 * trusting a field name, because a field-name split is exactly the mistake this
 * ruling exists to prevent.
 *
 * Caller must have already established that audit.status === 'ready'.
 */
function buildReportPayload(stored, { canSeeFullReport }) {
  const audit = withRivalsOnly(stored)
  const allNames = distinctCompetitorNames(audit.competitor_flags)
  const asked = answeredQuestions(audit.engine_results)

  const shared = {
    status: 'ready',
    domain: audit.domain,
    category: audit.category,
    ai_score: audit.ai_score,
    low_confidence: audit.low_confidence,
    // gap_count is unchanged: top_gaps.length, the count the widget has always
    // had. It is a count, not an attribution, so it stays free.
    gap_count: Array.isArray(audit.top_gaps) ? audit.top_gaps.length : 0,
    engine_states: audit.engine_states,
    competitor_names: allNames.slice(0, MAX_TEASER_COMPETITORS),
    competitor_count: allNames.length,
    open_prompts: openPrompts(audit),
    questions: asked.length > 2 ? asked : [],
    question_count: asked.length,
    web_search: searchedForAll(audit.engine_results),
    report_email: reportEmailOn(),
    brand_name: audit.brand_name || null,
    checked_at: audit.created_at || null,
  }

  if (!canSeeFullReport) return { ...shared, unlocked: false }

  // Unlocking must be a strict superset. A visitor who gives an email can never
  // LOSE something the free card had already shown them.
  return {
    ...shared,
    unlocked: true,
    questions: asked,
    depth: audit.depth,
    market: marketOf(audit.domain),
    engines_used: audit.engines_used,
    dimensions: audit.dimensions,
    engine_results: withoutGoogleText(audit.engine_results),
    top_gaps: audit.top_gaps,
    competitor_flags: audit.competitor_flags,
  }
}

exports.handler = async (event) => {
  const origin = event.headers['origin'] || event.headers['Origin'] || ''
  if (event.httpMethod === 'OPTIONS') return preflight(origin)
  if (event.httpMethod !== 'GET') return { statusCode: 405, headers: corsHeaders(origin), body: 'Method Not Allowed' }

  const token = event.queryStringParameters?.token
  if (!token) return err(400, 'Missing token', origin)

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const { data: audit, error } = await supabase.from('prospect_audits').select('*').eq('token', token).single()

  if (error || !audit) return err(404, 'Audit not found', origin)

  const headers = corsHeaders(origin)

  // A paid snapshot shows only its finished report, and nothing after a refund. In
  // 'review' only we have the link: it is in the message that asks us to read it.
  if (audit.created_via === 'snapshot' && !['ready', 'review'].includes(audit.snapshot_state) && !isInternalCaller(event)) {
    if (audit.snapshot_state === 'cancelled') return err(404, 'Audit not found', origin)
    const failed = audit.snapshot_state === 'failed'
    return { statusCode: 200, headers, body: JSON.stringify({
      status: failed ? 'error' : 'collecting', domain: audit.domain,
      error_message: failed ? 'This check could not finish. We are looking at it.' : undefined }) }
  }

  if (audit.status !== 'ready') {
    const status = isStaleAudit(audit) ? 'error' : audit.status
    return {
      statusCode: 200, headers,
      body: JSON.stringify({ status, domain: audit.domain, error_message: status === 'error' ? viewerError(audit) : undefined }),
    }
  }

  // Unchanged. The email gate and the internal-key bypass both keep exactly the
  // authority they had; only the contents of the two branches move.
  const canSeeFullReport = audit.unlocked || isInternalCaller(event)

  return {
    statusCode: 200, headers,
    body: JSON.stringify(buildReportPayload(audit, { canSeeFullReport })),
  }
}

exports.buildReportPayload = buildReportPayload
exports.distinctCompetitorNames = distinctCompetitorNames
exports.openPrompts = openPrompts
exports.MAX_TEASER_COMPETITORS = MAX_TEASER_COMPETITORS
