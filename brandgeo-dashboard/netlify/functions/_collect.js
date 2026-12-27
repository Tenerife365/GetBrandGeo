/**
 * _collect.js — shared collection engine core (SCALE-SPEC.md §3.3).
 *
 * Extracts the engine-calling + row-building logic that used to be copy-pasted
 * (with drift) across collect-prompt.js / collect-claude.js / collect-chatgpt.js
 * into ONE place, so the collection worker (collection-worker-background.js) can
 * run the engines DIRECTLY instead of HTTP-calling Netlify functions from inside
 * Netlify. The three HTTP endpoints stay (the manual "Refresh this prompt" button
 * still uses them) but become thin wrappers over this module — exactly the
 * _analysis.js extraction pattern that already worked, and the same shape as
 * _prospect_engines.js does for the Instant Audit Engine.
 *
 * Underscore prefix = Netlify does NOT expose this as a public endpoint.
 *
 * The engine callers below are the LIVE implementations, lifted verbatim from
 * the three collectors as of 2026-07-15 (post the §12.3 cost fixes + the §12.3b
 * Gemini revert + the #109 never-fail-silently rewrite):
 *   - callChatGPT  ← collect-chatgpt.js (gpt-5.5, reasoning:low, web_search_preview)
 *   - callClaude   ← collect-claude.js  (web_search_20250305 with max_uses 1, wall-clock time budget)
 *   - callGemini   ← collect-prompt.js  (2.5-flash + 3.1-flash-lite fallback,
 *                    per-attempt AbortController, never returns a null errorCode)
 *   - callOpenRouter (perplexity/sonar, meta llama) ← collect-prompt.js
 * Claude runs WITH web search (see the comment in callClaude: it was removed as a
 * cost cut once and that broke what the engine measures; do NOT remove it). Do
 * NOT switch Gemini to a 3.x reasoning model here without re-reading the
 * cost/latency notes in those files (§12.3 / §12.3b).
 */

const { analyseResponse, stripEngineLabels } = require('./_analysis')
const { classifyCompetitors } = require('./_competitor_filter')
const { costForRow } = require('./_cost')
const { describeFailure, refusedUnbilled, callWithRetries } = require('./_engine_errors')
const { withLostNames } = require('./_serp_names')

// ─── Geographic / language context ───────────────────────────────────────────
// Identical across all three collectors. Without geo context, API calls from the
// US Netlify server return US-centric results; we replicate a local user by
// telling every LLM exactly where the end-user is searching from.
//   1. market_label / region_label from the caller (explicit, always correct)
//   2. TLD inference from brand_website (fallback only)
//
// Worldwide (docs/arch/multi-location-collection.md section 6.6, owner question
// 2, unanswered on 2026-11-13, so the recommended default ships): a location
// WW / ALL resolves to market label 'Worldwide' with no region. With
// WORLDWIDE_NEUTRAL true the system text then names no place at all and keeps
// only the language instruction, instead of "You are a user based in
// Worldwide". With it false, such a location falls back to the website TLD,
// as scheduled runs did before 2026-11-13. A WW continent region (label such as
// Europe) is a specific region and keeps the "Europe, Worldwide" wording either
// way. This constant is the one place to change that ruling.
const WORLDWIDE_NEUTRAL = true
const WORLDWIDE_MARKET_LABEL = 'Worldwide'
const LANGUAGE_INSTRUCTION = 'Respond in the same language as the question.'

function buildSystemContext(cfg, marketLabel, regionLabel) {
  let location = 'the relevant local market'

  const hasSpecificRegion = Boolean(
    regionLabel &&
    !regionLabel.startsWith('All ') &&
    regionLabel !== 'All regions' &&
    regionLabel !== 'All states' &&
    regionLabel !== 'All provinces' &&
    regionLabel !== 'All emirates'
  )
  const worldwideOnly = marketLabel === WORLDWIDE_MARKET_LABEL && !hasSpecificRegion
  if (worldwideOnly && WORLDWIDE_NEUTRAL) return LANGUAGE_INSTRUCTION

  if (marketLabel && !worldwideOnly) {
    location = hasSpecificRegion ? `${regionLabel}, ${marketLabel}` : marketLabel
  } else {
    const raw = (cfg.brand_website || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '')
    const tld = raw.split('.').pop()?.toLowerCase()
    const tldMap = {
      ro: 'Romania',      uk: 'United Kingdom', de: 'Germany',    fr: 'France',
      es: 'Spain',        it: 'Italy',           nl: 'Netherlands', pl: 'Poland',
      au: 'Australia',    ca: 'Canada',          us: 'United States', pt: 'Portugal',
      be: 'Belgium',      ch: 'Switzerland',     at: 'Austria',    hu: 'Hungary',
      cz: 'Czech Republic', se: 'Sweden',        dk: 'Denmark',    fi: 'Finland',
    }
    location = tldMap[tld] || 'the relevant local market'
  }

  return (
    `You are a user based in ${location}. ` +
    `Answer as if you are that local user — use local context and knowledge relevant to ${location}. ` +
    LANGUAGE_INSTRUCTION
  )
}

// ─── withTimeout ─────────────────────────────────────────────────────────────
function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error(`timeout after ${ms}ms`), { timedOut: true })), ms)),
  ])
}

/**
 * A provider's body as JSON. During an outage a gateway answers with an HTML
 * page; reading that as JSON used to throw, and the row then said "timeout".
 */
async function readJson(r) {
  try { return await r.json() } catch { return { error: { message: 'non-JSON response' }, notJson: true } }
}

// ─── Gemini — Google Search grounding + systemInstruction for geo context ──────
// (verbatim from collect-prompt.js — see the #109 / §12.3b notes there for why
// every exit carries an errorCode + detail and why the model list is what it is.)

// Grounded/thinking responses can split the answer across several parts and may
// put a non-text (thought/functionCall) part first — read every text part, skip
// thought parts (a thinking model's scratchpad must not reach analyseResponse).
function geminiText(d) {
  const parts = d?.candidates?.[0]?.content?.parts
  if (!Array.isArray(parts)) return null
  const t = parts
    .filter(p => p && p.thought !== true)
    .map(p => p?.text)
    .filter(s => typeof s === 'string' && s.length > 0)
    .join('\n')
    .trim()
  return t || null
}

function classifyGeminiError(httpStatus, err) {
  if (httpStatus === 429 || httpStatus === 402 ||
      err?.status === 'RESOURCE_EXHAUSTED' || err?.code === 429) return 'quota_exceeded'
  if (httpStatus === 401 || httpStatus === 403 ||
      err?.status === 'UNAUTHENTICATED' || err?.status === 'PERMISSION_DENIED') return 'auth_error'
  return 'api_error'
}

async function callGemini(prompt, ctx, opts) {
  if (!process.env.GEMINI_API_KEY) {
    console.error('[Gemini] GEMINI_API_KEY not set — engine skipped')
    return { text: null, errorCode: 'auth_error', detail: 'GEMINI_API_KEY not set' }
  }

  // ⚠️ 3.5-flash was REVERTED 2026-07-13 (§12.3b — it timed out 10/10 grounded).
  // 2.0-flash was SHUT DOWN by Google 2026-06-01. Keep this list; re-attempt a
  // cheaper 3.x model only with thinking explicitly turned down AND measured
  // end-to-end against a real collection.
  const models = ['gemini-2.5-flash', 'gemini-3.1-flash-lite']
  let last = { errorCode: 'api_error', detail: 'no model returned a response' }

  // Budgets default to the tight HTTP values (must fit Netlify's 26s wall on the
  // manual "Refresh this prompt" path), but the worker passes generous overrides
  // via opts since it has a 15-min window (SCALE-SPEC §3 / CLAUDE.md §12.6).
  const GEMINI_BUDGET_MS  = opts?.geminiBudgetMs  ?? 18000
  const GEMINI_ATTEMPT_MS = opts?.geminiAttemptMs ?? 9000
  const deadline = Date.now() + GEMINI_BUDGET_MS

  for (const model of models) {
    for (const grounded of [true, false]) {
      const tag = `${model}${grounded ? '' : '/ungrounded'}`

      const remaining = deadline - Date.now()
      if (remaining <= 500) {
        const detail = `${tag}: gemini budget exhausted (${GEMINI_BUDGET_MS}ms) before attempt`
        console.error(`[Gemini] ${detail}`)
        return { text: null, errorCode: 'timeout', detail }
      }
      const attemptMs = Math.min(GEMINI_ATTEMPT_MS, remaining)
      const ac = new AbortController()
      const attemptTimer = setTimeout(() => ac.abort(), attemptMs)

      try {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
          {
            method: 'POST',
            signal: ac.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: ctx }] },
              contents:          [{ parts: [{ text: prompt }] }],
              ...(grounded ? { tools: [{ googleSearch: {} }] } : {}),
            }),
          }
        )
        const d = await r.json()
        clearTimeout(attemptTimer)

        const text = geminiText(d)
        if (text) {
          console.log(`[Gemini] ${tag} ok | len:`, text.length, '| preview:', text.slice(0, 200))
          return { text, model: tag, errorCode: null, detail: null }
        }

        if (d.error) {
          const errorCode = classifyGeminiError(r.status, d.error)
          const detail = `${tag}: HTTP ${r.status} ${d.error.status || ''} ${d.error.message || ''}`.trim()
          console.error(`[Gemini] ${detail}`)
          last = { errorCode, detail }
          if (errorCode === 'quota_exceeded' || errorCode === 'auth_error') {
            return { text: null, ...last }
          }
          if (r.status === 404 || d.error.code === 404) break
          continue
        }

        const finishReason = d.candidates?.[0]?.finishReason ?? 'unknown'
        const blockReason  = d.promptFeedback?.blockReason
        const detail = `${tag}: empty response (finishReason=${finishReason}` +
          `${blockReason ? `, blockReason=${blockReason}` : ''})`
        console.warn(`[Gemini] ${detail}`)
        last = { errorCode: 'empty_response', detail }
        continue
      } catch (e) {
        clearTimeout(attemptTimer)
        const timedOut = e.name === 'AbortError'
        const detail = timedOut
          ? `${tag}: attempt timed out after ${attemptMs}ms`
          : `${tag}: threw ${e.message}`
        console.error(`[Gemini] ${detail}`)
        last = { errorCode: timedOut ? 'timeout' : 'api_error', detail }
        continue
      }
    }
  }

  return { text: null, ...last }
}

// ─── OpenRouter — Perplexity (search built-in) and Grok (search via plugin) ────
// (verbatim from collect-prompt.js, plus the web plugin + real-cost metering)
//
// opts.web — attach OpenRouter's `web` plugin. Perplexity/sonar does NOT need
// it (Sonar bundles retrieval into its token price); Grok DOES, and without it
// Grok answers from training data only, which is the exact low-signal shape
// that got Meta AI retired on 2026-07-16. maxResults is billed per RESULT
// ($4/1,000), so it is the main cost lever on this path — 2 results keeps a
// Grok call near EUR 0.012 all-in.
async function callOpenRouter(model, prompt, ctx, opts = {}) {
  // OpenRouter can answer HTTP 200 with the real status inside error.code.
  const orStatus = (http, code) => (http < 400 && Number.isInteger(code) && code >= 400 && code < 600 ? code : http)
  if (!process.env.OPENROUTER_API_KEY) {
    console.error(`[OpenRouter:${model}] OPENROUTER_API_KEY not set — engine skipped`)
    return { text: null, errorCode: 'auth_error', detail: 'OPENROUTER_API_KEY not set' }
  }
  const messages = [
    { role: 'system', content: ctx },
    { role: 'user',   content: prompt },
  ]
  const body = {
    model,
    messages,
    max_tokens: 1000,
    // Ask OpenRouter to return what it ACTUALLY billed. This is strictly better
    // than modelling the price from tokens, because it already includes the web
    // plugin's per-result fee, provider routing markups and any mid-flight price
    // change. costForRow() prefers this over MODEL_PRICE_USD when present.
    usage: { include: true },
  }
  if (opts.web) {
    body.plugins = [{ id: 'web', max_results: opts.maxResults ?? 2 }]
  }
  // REASONING OFF, and this is the third time this codebase has been bitten by
  // the same thing. gpt-5.5 billed reasoning as uncapped output until effort was
  // capped to 'low'. gemini-3.5-flash thought by default and timed out on 10 of
  // 10 grounded calls, forcing a revert to 2.5-flash. grok-4.5 does it too.
  //
  // Measured on the first six production calls, 2026-07-29: EUR 0.165 per call
  // against a budgeted 0.012, which back-solves to roughly 30,000 output tokens
  // for an answer we truncate for analysis anyway. Four of those six also timed
  // out. The cost and the timeouts were never two bugs; they were one.
  //
  // BrandGEO measures what an engine ANSWERS, not how well it deliberates, so
  // extended reasoning buys nothing here and costs on both axes.
  // HOW it is turned down matters. `{ enabled: false }` is the obvious spelling
  // and it is the one that broke grok: 03df188 shipped it at 14:28 on 2026-07-29
  // and every grok call after that returned api_error, where calls before it
  // either succeeded or timed out. It is never quota (402/429/"credit" are
  // classified separately above), and OpenRouter lists x-ai/grok-4.5 as
  // supporting a `reasoning` parameter, so the field itself is understood. A
  // reasoning-native model refusing to have reasoning switched off entirely is
  // the reading that fits every observation.
  //
  // `{ effort: 'low' }` is the spelling that is already proven in this codebase:
  // it is exactly what capped gpt-5.5 (see callChatGPT below, which carries a
  // do-not-touch note about it). It keeps the model within its supported range
  // instead of asking it to stop thinking, and still collapses the ~30,000
  // output tokens that made grok cost EUR 0.165 a call.
  if (opts.noReasoning) {
    body.reasoning = { effort: 'low' }
  }
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization:  `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'HTTP-Referer': 'https://getbrandgeo.com',
      'X-Title':      'BrandGEO Monitor',
    },
    body: JSON.stringify(body),
  })
  const d = await readJson(r)
  if (d.error) {
    console.error(`[OpenRouter:${model}] error:`, JSON.stringify(d.error))
    const isQuota = r.status === 402 || r.status === 429 ||
      d.error.code === 402 || (d.error.message || '').toLowerCase().includes('credit')
    return { text: null, errorCode: d.notJson ? 'parse_error' : isQuota ? 'quota_exceeded' : 'api_error', detail: `HTTP ${orStatus(r.status, d.error.code)} ${d.error.message || ''}`.trim() }
  }
  const text = d.choices?.[0]?.message?.content ?? null
  // Real token counts for metering. OpenRouter mirrors the OpenAI chat shape.
  // searches:0 — Sonar bundles search into its token price, no separate fee.
  // costUsd is OpenRouter's own billed figure (credits charged for this call).
  // When present it wins over token-modelled pricing in estimateCostEur().
  const usage = d.usage
    ? {
        inputTokens:  d.usage.prompt_tokens ?? 0,
        outputTokens: d.usage.completion_tokens ?? 0,
        searches:     0,
        costUsd:      typeof d.usage.cost === 'number' ? d.usage.cost : undefined,
      }
    : null
  if (text) {
    console.log(`[OpenRouter:${model}] ok | tokens:`, usage ? `${usage.inputTokens}in/${usage.outputTokens}out` : 'n/a', '| preview:', text.slice(0, 200))
  } else {
    console.warn(`[OpenRouter:${model}] empty response:`, JSON.stringify(d).slice(0, 300))
  }
  return { text, usage, model: d.model || model, errorCode: text ? null : 'empty_response', detail: text ? null : 'empty response' }
}

// ─── ChatGPT — OpenAI Responses API, gpt-5.5, web_search_preview + geo ─────────
// (verbatim LIVE version from collect-chatgpt.js — reasoning:low cost cap; do NOT
// add max_output_tokens (400s the request) or text.verbosity (truncates lists).)
/**
 * Which OpenAI model represents "ChatGPT" for a given plan.
 *
 * TIERED ON PURPOSE, 2026-07-29, owner's decision after seeing the cost of the
 * flat switch to 4o-mini. That switch cut a Growth run 42% and immediately
 * changed a measurement: Bucate pe Roate was mentioned on the certification
 * prompt under gpt-5.5 at 13:05 and absent under gpt-4o-mini at 18:11, same
 * prompt, same day. Nothing failed; the weaker model simply answered
 * differently.
 *
 * That is the whole trade. A visibility score is only worth what the model
 * behind it is worth, and a person asking ChatGPT today gets GPT-5.x. So paying
 * plans, where the number is the product, keep the accurate model. Free and
 * Essentials, where the job is to show the product works at a price that has to
 * stay near zero marginal cost, get the cheap one.
 *
 * An unknown plan falls back to the CHEAP model deliberately. A corrupt or
 * missing plan value should not be able to spend the expensive one.
 */
const CHATGPT_MODEL_BY_PLAN = {
  free:       'gpt-4o-mini',
  essentials: 'gpt-4o-mini',
  growth:     'gpt-5.5',
  growth_pro: 'gpt-5.5',
  wallet_trial: 'gpt-5.5',
  wallet:     'gpt-5.5',
  managed:    'gpt-5.5',
  pro:        'gpt-5.5',
  enterprise: 'gpt-5.5',
}
function chatgptModelForPlan(plan) {
  return CHATGPT_MODEL_BY_PLAN[plan] || 'gpt-4o-mini'
}

async function callChatGPT(prompt, ctx, marketId, regionLabel, plan) {
  const isSpecificRegion = regionLabel &&
    !regionLabel.startsWith('All ') &&
    regionLabel !== 'All regions' &&
    regionLabel !== 'All states' &&
    regionLabel !== 'All provinces' &&
    regionLabel !== 'All emirates'
  const userLocation = (marketId && marketId !== 'WW')
    ? { type: 'approximate', country: marketId, ...(isSpecificRegion ? { city: regionLabel } : {}) }
    : null

  // MODEL SWITCH, 2026-07-29, owner's decision. gpt-5.5 measured EUR 0.108 a
  // call and is 74% of all marginal collection spend. It is also legacy since
  // the GPT-5.6 release, and OpenAI doubled the GPT-5 line on 2026-04-23, so we
  // were paying twice the old price for a superseded model. gpt-4o-mini is
  // $0.15/$0.60 per 1M against $5.00/$30.00.
  //
  // `reasoning` MUST NOT be sent to a non-reasoning model. It is a GPT-5-family
  // parameter and 4o-mini rejects it. This is the exact shape that broke grok
  // earlier today: one unsupported parameter, every call returning api_error,
  // and nobody noticing for hours. Hence the family check rather than a
  // hardcoded body.
  //
  // FALLBACK, and it is the reason this can ship the night before a customer
  // walkthrough. ChatGPT runs on EVERY plan including Free, so a wrong guess
  // here breaks collection for every client. If the primary model returns an
  // API error that is not a quota problem, we retry once on gpt-5.5. A 4xx
  // comes back in well under a second, so the retry fits inside the budget. The
  // worst case is the old cost and a loud log line, never a dead engine.
  // Remove the fallback once metered rows prove the primary works.
  const PRIMARY  = process.env.OPENAI_COLLECT_MODEL || chatgptModelForPlan(plan)
  const FALLBACK = 'gpt-5.5'
  const isReasoningModel = (m) => /^(gpt-5|o[134])/.test(m)

  const callOnce = async (model) => {
    const res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model,
        instructions: ctx,
        tools:        [{ type: 'web_search_preview', ...(userLocation ? { user_location: userLocation } : {}) }],
        input:        prompt,
        ...(isReasoningModel(model) ? { reasoning: { effort: 'low' } } : {}),
      }),
    })
    return { res, json: await readJson(res) }
  }

  let { res: r, json: d } = await callOnce(PRIMARY)
  let modelUsed = PRIMARY
  if (d.error && r.status !== 429 && r.status !== 402 && d.error.code !== 'insufficient_quota'
      && PRIMARY !== FALLBACK) {
    console.error(`[ChatGPT] ${PRIMARY} failed, falling back to ${FALLBACK}:`, JSON.stringify(d.error))
    ;({ res: r, json: d } = await callOnce(FALLBACK))
    modelUsed = FALLBACK
  }
  if (d.error) {
    console.error(`[ChatGPT:${modelUsed}] API error:`, JSON.stringify(d.error))
    const isQuota = r.status === 429 || r.status === 402 || d.error.code === 'insufficient_quota'
    return { text: null, errorCode: d.notJson ? 'parse_error' : isQuota ? 'quota_exceeded' : 'api_error', detail: `HTTP ${r.status} ${d.error.message || ''}`.trim() }
  }

  const text = (d.output || [])
    .filter(o => o.type === 'message')
    .flatMap(o => (o.content || []).filter(c => c.type === 'output_text').map(c => c.text))
    .join('\n')

  // Real token counts. The Responses API bills web-search results as input
  // tokens, so d.usage.input_tokens already includes the retrieved content —
  // no separate accounting needed for it. The $10/1k tool fee is added by
  // _cost.js from TOOL_FEE_USD; count the actual web_search calls made.
  const searches = (d.output || []).filter(o => o.type === 'web_search_call').length
  const usage = d.usage
    // `model` lets _cost.js price this row against the model that actually
    // answered rather than a single per-engine figure. chatgpt now runs two
    // models depending on plan, and they differ in price by more than 30x.
    ? { inputTokens: d.usage.input_tokens ?? 0, outputTokens: d.usage.output_tokens ?? 0, searches, model: modelUsed }
    : null
  if (text) {
    console.log(`[ChatGPT:${modelUsed}] location used:`, userLocation || 'none (worldwide)',
      '| tokens:', usage ? `${usage.inputTokens}in/${usage.outputTokens}out/${searches}search` : 'n/a',
      '| preview:', text.slice(0, 200))
  } else {
    console.warn('[ChatGPT] empty output — full response:', JSON.stringify(d).slice(0, 500))
  }
  return { text: text || null, usage, model: modelUsed, errorCode: text ? null : 'empty_response', detail: text ? null : 'empty output from Responses API' }
}

// ─── Claude — web search ON, streaming with a wall-clock time budget ──────────
// (LIVE version from collect-claude.js. The "NO web search" that used to be on
// this line was stale: 8b7496c removed web search and was reverted, and the
// long note on the anthropic-beta header below is the authority. Web search is
// ON and must stay on. Time budget is not a char cap. See §8.4 finding 1.4 /
// §12.3 before touching this.)
// The Claude model id, also written to ai_results.model on every claude row.
// claude-sonnet-5-5 was tried 2026-10-31 and reverted the same day: on 4 of 5
// OralStore prompts it spent all max_tokens (1000) without emitting a text
// block (stop_reason=max_tokens, empty_response). Re-try only with a measured
// max_tokens and a paired test against stored sonnet-4-6 rows.
const CLAUDE_MODEL = 'claude-sonnet-4-6'

async function callClaude(prompt, ctx, opts) {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) { console.error('[Claude] ANTHROPIC_API_KEY not set'); return { text: null, errorCode: 'auth_error', detail: 'ANTHROPIC_API_KEY not set' } }

  // Budget defaults to the tight HTTP value (must fit inside Netlify's 26s
  // function wall on the manual "Refresh this prompt" path); the worker passes
  // a generous override via opts.claudeBudgetMs (CLAUDE.md §12.6).
  const TIME_BUDGET_MS = opts?.claudeBudgetMs ?? 21000
  const deadline = Date.now() + TIME_BUDGET_MS

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type':      'application/json',
        'x-api-key':         apiKey,
        'anthropic-version': '2023-06-01',
        // Web search MUST stay on. It was removed by 8b7496c as a cost cut, which
        // silently made this engine answer from training data only — so it stopped
        // seeing web-present local businesses (BpR ranked #1 on 07-13 WITH search,
        // vanished on 07-15 WITHOUT it) while the client's own claude.ai (search on
        // by default) still ranks them top-3. That is measuring the wrong thing:
        // the product's whole premise is mirroring what a real user's engine says,
        // and a real user's Claude searches the web. Cost is controlled via
        // max_uses:1 + the time budget + collection frequency, never by blinding
        // the engine. (CLAUDE.md §1.2 / #63 / §12.3 — reconcile the cost math, do
        // NOT re-remove this.)
        'anthropic-beta':    'web-search-2025-03-05',
      },
      body: JSON.stringify({
        model:      CLAUDE_MODEL,
        max_tokens: 1000,
        stream:     true,
        system:     ctx,
        tools:      [{ type: 'web_search_20250305', name: 'web_search', max_uses: 1 }],
        messages:   [{ role: 'user', content: prompt }],
      }),
    })
    if (!r.ok) {
      const errText = await r.text().catch(() => '')
      console.error('[Claude] HTTP error:', r.status, errText.slice(0, 200))
      // Anthropic answers an empty prepaid balance with HTTP 400 and a "credit
      // balance is too low" message, not 402, so read the body as well.
      const isQuota = r.status === 429 || r.status === 402 ||
        errText.toLowerCase().includes('credit balance')
      return { text: null, errorCode: isQuota ? 'quota_exceeded' : 'api_error', detail: `HTTP ${r.status} ${errText.slice(0, 200)}`.trim() }
    }

    const reader   = r.body.getReader()
    const decoder  = new TextDecoder()
    let buf        = ''
    let text       = ''
    let stopReason = null
    let streamError = null
    let timedOut   = false
    // Usage arrives split across two SSE events: message_start carries
    // input_tokens (which INCLUDE the web-search results Anthropic injects),
    // message_delta carries the running output_tokens. server_tool_use counts
    // the billable searches. Captured for real metering in _cost.js.
    let inputTokens  = 0
    let outputTokens = 0
    let searches     = 0

    while (true) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) {
        timedOut = true
        reader.cancel('time budget exceeded').catch(() => {})
        break
      }

      let timer
      let result
      try {
        result = await Promise.race([
          reader.read(),
          new Promise((resolve) => { timer = setTimeout(() => resolve('__timeout__'), remaining) }),
        ])
      } finally {
        clearTimeout(timer)
      }

      if (result === '__timeout__') {
        timedOut = true
        reader.cancel('time budget exceeded').catch(() => {})
        break
      }

      const { done, value } = result
      if (done) break
      buf += decoder.decode(value, { stream: true })
      const lines = buf.split('\n')
      buf = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue
        const raw = line.slice(6).trim()
        if (!raw || raw === '[DONE]') continue
        try {
          const ev = JSON.parse(raw)
          if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
            text += ev.delta.text ?? ''
          }
          if (ev.type === 'message_start') {
            inputTokens  = ev.message?.usage?.input_tokens  ?? inputTokens
            outputTokens = ev.message?.usage?.output_tokens ?? outputTokens
          }
          if (ev.type === 'content_block_start' && ev.content_block?.type === 'server_tool_use') searches++
          if (ev.type === 'message_delta') {
            stopReason   = ev.delta?.stop_reason ?? stopReason
            outputTokens = ev.usage?.output_tokens ?? outputTokens
          }
          if (ev.type === 'error') {
            streamError = ev.error?.type || 'unknown'
            console.error('[Claude] stream error:', JSON.stringify(ev.error))
          }
        } catch { /* skip malformed SSE */ }
      }
    }

    if (text) {
      console.log('[Claude] ok | stop:', timedOut ? 'time_budget' : stopReason,
        '| tokens:', `${inputTokens}in/${outputTokens}out/${searches}search`,
        '| len:', text.length, '| preview:', text.slice(0, 200))
      // A time-budget cancel still incurred every token generated up to the
      // cut, so meter what actually ran rather than dropping the row's cost.
      return { text, usage: { inputTokens, outputTokens, searches }, errorCode: null, detail: null }
    }
    // An overload can arrive after the 200, inside the stream.
    if (streamError) {
      const http = streamError === 'overloaded_error' ? 529 : streamError === 'rate_limit_error' ? 429 : 500
      return { text: null, errorCode: 'api_error', detail: `HTTP ${http} stream error ${streamError}` }
    }
    console.warn('[Claude] stream done but no text | stop_reason:', timedOut ? 'time_budget' : stopReason)
    return { text: null, errorCode: 'empty_response', detail: `no text (stop_reason=${timedOut ? 'time_budget' : stopReason})` }
  } catch (e) {
    console.error('[Claude] threw:', e.message)
    return { text: null, errorCode: 'api_error', detail: `threw ${e.message}` }
  }
}

// ─── Google AI Mode — via SerpApi ─────────────────────────────────────────────
// The only way to capture Google's REAL AI Mode surface: Google has no public API
// for it, and the Gemini API is a different surface. Endpoint
// https://serpapi.com/search?engine=google_ai_mode. The response's top-level
// `reconstructed_markdown` is the full AI Mode answer as markdown (ideal for
// analyseResponse — it has the lists/rankings we parse); text_blocks[] is the
// structured fallback. Geo is via `gl` (country) — the LLM system prompt (`ctx`)
// doesn't apply here, SerpApi isn't a model we can steer.
function flattenAiModeBlocks(blocks) {
  const out = []
  const walk = (arr) => {
    for (const b of (Array.isArray(arr) ? arr : [])) {
      if (b && typeof b.snippet === 'string' && b.snippet) out.push(b.snippet)
      if (Array.isArray(b?.list)) walk(b.list)
    }
  }
  walk(blocks)
  return out.join('\n').trim()
}

async function callGoogleAiMode(prompt, _ctx, opts) {
  const key = process.env.SERPAPI_KEY
  if (!key) {
    console.error('[GoogleAIMode] SERPAPI_KEY not set, engine skipped')
    return { text: null, errorCode: 'auth_error', detail: 'SERPAPI_KEY not set' }
  }
  const params = new URLSearchParams({ engine: 'google_ai_mode', q: prompt, api_key: key })
  const marketId = opts?.marketId
  if (marketId && marketId !== 'WW') params.set('gl', String(marketId).toLowerCase())
  // Force a FRESH capture on every call (no_cache=true). SerpApi's AI Mode engine
  // sometimes fails to render/save the result ("XRAY file hasn't been saved —
  // resubmit your search") and then CACHES that empty miss, so identical re-runs
  // keep returning the same empty result for free. no_cache re-attempts the
  // capture (SerpApi's own "resubmit" advice) — this is also what a monitoring
  // product wants: current AI Mode data, not a cached snapshot. Trade-off: every
  // google_ai search consumes a SerpApi credit (no cache reuse).
  params.set('no_cache', 'true')

  const started = Date.now()
  try {
    const r = await fetch(`https://serpapi.com/search?${params.toString()}`)
    let d
    try { d = await r.json() } catch { return { text: null, errorCode: 'api_error', detail: `HTTP ${r.status} non-JSON response` } }

    const searchId = d?.search_metadata?.id
    const idTag = searchId ? ` [serpapi:${searchId}]` : ''

    if (d.error) {
      const msg = String(d.error)
      const lower = msg.toLowerCase()
      const isAuth  = r.status === 401 || lower.includes('invalid api key') || lower.includes('unauthorized')
      const isQuota = r.status === 429 || lower.includes('run out of searches') || lower.includes('exceeded') || lower.includes('rate limit')
      // SerpApi's (new-ish) AI Mode endpoint sometimes fails to capture the result
      // and asks you to resubmit ("...XRAY file hasn't been saved. Please contact
      // support or resubmit your search."). A search is still consumed. Flag it as
      // a transient SerpApi-side capture issue — NOT our bug, NOT a real "brand
      // absent" signal — so it's distinguishable and worth a manual resubmit.
      const isRetry = lower.includes("hasn't been saved") || lower.includes('resubmit') || lower.includes('xray')
      const isNoAiMode = lower.includes("hasn't returned") || lower.includes('no results') || lower.includes('not found') || lower.includes('ai mode')
      const errorCode = isAuth ? 'auth_error'
        : isQuota ? 'quota_exceeded'
        : isNoAiMode && !isRetry ? 'empty_response'
        : 'api_error'
      console.error('[GoogleAIMode] error:', msg)
      const prefix = isRetry ? 'SerpApi capture failed, resubmit: ' : ''
      return { text: null, errorCode, detail: `${prefix}HTTP ${r.status} ${msg}${idTag}`.slice(0, 400) }
    }

    let text = typeof d.reconstructed_markdown === 'string' ? d.reconstructed_markdown.trim() : ''
    if (!text) text = flattenAiModeBlocks(d.text_blocks)

    if (text) {
      // SerpApi loses some company names: see _serp_names.js.
      text = await withLostNames(text, d.search_metadata, { leftMs: (opts?.googleAiMs ?? 20500) - (Date.now() - started) })
      console.log('[GoogleAIMode] ok | len:', text.length, '| preview:', text.slice(0, 200))
      return { text, errorCode: null, detail: null }
    }

    // Success metadata but no AI Mode content. This is NOT a code failure and NOT
    // a real "brand absent" result — it means Google did not render an AI Mode
    // answer for this query (AI Mode is US/English-first; many non-English markets
    // have thin/no coverage), or SerpApi couldn't capture it. Record it with a
    // self-explanatory detail so the row never reads as a broken engine.
    const status = d?.search_metadata?.status || 'unknown'
    console.warn(`[GoogleAIMode] no AI Mode content (SerpApi status=${status})${idTag}`)
    return {
      text: null,
      errorCode: 'empty_response',
      detail: `Google AI Mode not shown for this query/market (SerpApi status=${status}, no text_blocks/reconstructed_markdown)${idTag}`,
    }
  } catch (e) {
    if (e.name === 'AbortError') return { text: null, errorCode: 'timeout', detail: 'aborted' }
    console.error('[GoogleAIMode] threw:', e.message)
    return { text: null, errorCode: 'api_error', detail: `threw ${e.message}` }
  }
}

// ─── Google AI Overviews, via SerpApi ────────────────────────────────────────
// A DIFFERENT SURFACE FROM google_ai, deliberately. `google_ai` is Google AI
// Mode: the separate conversational tab a user has to switch to on purpose. AI
// Overviews is the AI summary block that appears on an ORDINARY google.com
// results page by default, which is a far higher-reach surface. A brand can be
// present in one and absent from the other, so they are two engines, not two
// names for the same measurement. Do not merge them.
//
// SERPAPI FLOW IS TWO-STEP AND BOTH BRANCHES ARE LIVE:
//   1. engine=google with the prompt as `q`. If the response's `ai_overview`
//      object carries `text_blocks`, the content arrived in ONE search.
//   2. If it carries `page_token` instead, Google deferred rendering and the
//      content needs a SECOND call to engine=google_ai_overview with that
//      token. That second call BILLS AS A SECOND SERPAPI SEARCH. The token
//      expires in roughly 4 minutes, so it is followed immediately in the same
//      invocation and never queued.
//   3. No `ai_overview` key at all, or an `ai_overview.error`, is a LEGITIMATE
//      MEASUREMENT rather than a failure. See AI_OVERVIEW_NOT_SHOWN below.
//
// usage.serpSearches carries the real count (1 or 2) so _cost.js bills what was
// actually consumed instead of a blended average.

// WHY THIS IS A NORMAL 'ok' ROW AND NOT AN ERROR CODE.
// "Google showed no AI Overview for this query" is the single most common
// outcome on this surface and it is a real result: the brand was not surfaced,
// because nothing was surfaced. Recording it as status='error' would be wrong
// three times over. (a) The dashboard greys an engine card as "Temporarily
// unavailable" when it sees error rows and no ok rows, so a correctly working
// engine would read as broken. (b) Every ai_results query in the app filters
// with .neq('status','error'), so the measurement would be silently dropped
// from the score instead of counted as a miss. (c) It would still be charged
// full cost, since the SerpApi search was consumed either way.
//
// buildResultRow() treats falsy text as error_code 'no_response', so the row
// carries this sentinel string rather than an empty one. analyseResponse() on
// it yields brand_mentioned=false, position null, sentiment neutral, no
// competitors, which is exactly the intended record. The wording deliberately
// avoids "Google" and any other plausible brand alias, because matchesAlias()
// runs boundary-aware regexes over the whole response text and a customer
// aliased to a word appearing here would register a false mention.
const AI_OVERVIEW_NOT_SHOWN =
  '[no_ai_overview] No AI Overview block was rendered for this query in this location.'

// Flatten SerpApi's nested text_blocks into one plain-text string for
// analyseResponse. Block shapes seen in the wild: `paragraph` ({snippet}),
// `list` ({list:[{title?,snippet}]}) and `expandable` ({title, text_blocks}).
//
// List items are emitted as markdown BULLETS, never as a numbered list. That is
// a correctness constraint, not a style choice: _analysis.js's
// extractTopRankedResults() reads literal "1." lines as a ranking, and an AI
// Overview bullet list is frequently unordered ("things to consider"), so
// numbering it here would fabricate a brand_position. As bullets, a position is
// only derived when detectBulletPosition() finds a lead-in that explicitly
// declares an ordering, which is the existing never-fabricate-a-rank rule.
//
// `table` ({table: [[header cells], [cells], ...]}) becomes a markdown table. When
// SerpApi loses the company name in a first cell it drops the cell, so a short row
// gets an empty first cell: its second column must never be read as a company.
function flattenTable(rows) {
  const cells = rows.filter(Array.isArray).map(r => r.map(c => String(c ?? '').replace(/[|\s]+/g, ' ').trim()))
  const width = Math.max(0, ...cells.map(r => r.length))
  if (cells.length < 2 || width < 2) return []
  const line = (r) => `| ${[...Array(width - r.length).fill(''), ...r].join(' | ')} |`
  return [line(cells[0]), `|${' --- |'.repeat(width)}`, ...cells.slice(1).map(line)]
}

// When Google shows a company with its Maps profile, SerpApi puts the name in
// `local_result.title` and leaves the sentence without it. Until 2026-12-27 that
// field was not read and the bullet reached us with no name.
function placeName(b) {
  const name = String(b.local_result?.title ?? '').split(' \u2022 ')[0].replace(/\s+/g, ' ').trim()
  const start = String(b.title || b.snippet || '').trim().toLowerCase()
  return name && !start.startsWith(name.toLowerCase()) ? name : ''
}

function flattenAiOverviewBlocks(blocks, { asList = false, depth = 0 } = {}) {
  const out = []
  if (depth > 6) return out   // defensive: expandable blocks nest, but not deeply
  for (const b of (Array.isArray(blocks) ? blocks : [])) {
    if (!b || typeof b !== 'object') continue
    const title = typeof b.title === 'string' ? b.title.trim() : ''
    const snip  = typeof b.snippet === 'string' ? b.snippet.trim() : ''
    const line  = [placeName(b), title, snip].filter(Boolean).join(': ')
    if (line) out.push(asList ? `- ${line}` : line)
    if (Array.isArray(b.table))       out.push(...flattenTable(b.table))
    if (Array.isArray(b.list))        out.push(...flattenAiOverviewBlocks(b.list,        { asList: true,  depth: depth + 1 }))
    if (Array.isArray(b.text_blocks)) out.push(...flattenAiOverviewBlocks(b.text_blocks, { asList: false, depth: depth + 1 }))
  }
  return out
}

// Shared SerpApi error classification for both AI surfaces.
function classifySerpApiError(httpStatus, msg) {
  const lower = String(msg || '').toLowerCase()
  if (httpStatus === 401 || lower.includes('invalid api key') || lower.includes('unauthorized')) return 'auth_error'
  if (httpStatus === 429 || lower.includes('run out of searches') || lower.includes('exceeded') || lower.includes('rate limit')) return 'quota_exceeded'
  return 'api_error'
}

async function callGoogleAiOverview(prompt, _ctx, opts) {
  const key = process.env.SERPAPI_KEY
  if (!key) {
    console.error('[AIOverview] SERPAPI_KEY not set, engine skipped')
    return { text: null, errorCode: 'auth_error', detail: 'SERPAPI_KEY not set' }
  }

  // Geo, derived exactly as callGoogleAiMode derives it, plus SerpApi's
  // `location` for a named region. `location` only accepts SerpApi's own
  // canonical location names and 400s on anything else, so a region that is not
  // a real place name (or is spelled differently than SerpApi expects) would
  // otherwise take the whole engine down for that client. One retry without it
  // covers that. A 400 on an invalid parameter is not a completed search and is
  // not billed by SerpApi, so the retry does not double-charge.
  const marketId = opts?.marketId
  const regionLabel = opts?.regionLabel
  const hasSpecificRegion = regionLabel &&
    !String(regionLabel).startsWith('All ') &&
    regionLabel !== 'All regions' && regionLabel !== 'All states' &&
    regionLabel !== 'All provinces' && regionLabel !== 'All emirates'

  const buildParams = (withLocation) => {
    const p = new URLSearchParams({ engine: 'google', q: prompt, api_key: key })
    if (marketId && marketId !== 'WW') p.set('gl', String(marketId).toLowerCase())
    if (withLocation && hasSpecificRegion) p.set('location', String(regionLabel))
    return p
  }

  // searches counts SerpApi searches that actually returned a result payload.
  // A rejected request (bad parameter, auth) is not counted, because SerpApi
  // does not bill failed searches.
  let searches = 0
  const started = Date.now()

  try {
    let r = await fetch(`https://serpapi.com/search?${buildParams(true).toString()}`)
    let d
    try { d = await r.json() } catch { return { text: null, errorCode: 'api_error', detail: `HTTP ${r.status} non-JSON response` } }

    // Retry once without `location` if that is what SerpApi rejected.
    if (d.error && /location/i.test(String(d.error)) && hasSpecificRegion) {
      console.warn('[AIOverview] SerpApi rejected location, retrying country-only:', String(d.error).slice(0, 160))
      r = await fetch(`https://serpapi.com/search?${buildParams(false).toString()}`)
      try { d = await r.json() } catch { return { text: null, errorCode: 'api_error', detail: `HTTP ${r.status} non-JSON response (location retry)` } }
    }

    const idTag = d?.search_metadata?.id ? ` [serpapi:${d.search_metadata.id}]` : ''

    if (d.error) {
      const msg = String(d.error)
      const errorCode = classifySerpApiError(r.status, msg)
      console.error('[AIOverview] error:', msg)
      return { text: null, errorCode, detail: `HTTP ${r.status} ${msg}${idTag}`.slice(0, 400) }
    }
    searches = 1

    let ao = d.ai_overview
    let pageMeta = d.search_metadata   // the search whose page holds the overview
    const usage = () => ({ serpSearches: searches })

    // Branch 3, no AI Overview on this SERP. A real measurement, not a fault.
    if (!ao || typeof ao !== 'object') {
      console.log(`[AIOverview] no ai_overview block on the SERP${idTag} | searches:`, searches)
      return { text: AI_OVERVIEW_NOT_SHOWN, usage: usage(), errorCode: null, detail: null }
    }

    // Branch 2 — Google deferred the overview; follow the token immediately.
    if (!Array.isArray(ao.text_blocks) && ao.page_token) {
      const p2 = new URLSearchParams({ engine: 'google_ai_overview', page_token: ao.page_token, api_key: key })
      const r2 = await fetch(`https://serpapi.com/search?${p2.toString()}`)
      let d2
      try { d2 = await r2.json() } catch { return { text: null, usage: usage(), errorCode: 'api_error', detail: `page_token follow-up: HTTP ${r2.status} non-JSON response${idTag}` } }
      if (d2.error) {
        const msg = String(d2.error)
        // A token that has expired (roughly 4 minutes) or a deferred overview
        // Google never rendered both land here. Neither is a broken engine.
        const lower = msg.toLowerCase()
        if (lower.includes("hasn't returned") || lower.includes('no results') || lower.includes('not found') || lower.includes('expired')) {
          searches = 2
          console.warn(`[AIOverview] page_token follow-up returned nothing: ${msg}${idTag}`)
          return { text: AI_OVERVIEW_NOT_SHOWN, usage: usage(), errorCode: null, detail: null }
        }
        searches = 2
        console.error('[AIOverview] page_token follow-up error:', msg)
        return { text: null, usage: usage(), errorCode: classifySerpApiError(r2.status, msg), detail: `page_token follow-up: HTTP ${r2.status} ${msg}${idTag}`.slice(0, 400) }
      }
      searches = 2
      ao = d2.ai_overview || {}
      pageMeta = d2.search_metadata
    }

    // SerpApi reports "Google hasn't returned any AI overview for this query"
    // as an error nested INSIDE ai_overview rather than at the top level.
    if (ao.error && !Array.isArray(ao.text_blocks)) {
      console.log(`[AIOverview] not shown: ${String(ao.error).slice(0, 160)}${idTag} | searches:`, searches)
      return { text: AI_OVERVIEW_NOT_SHOWN, usage: usage(), errorCode: null, detail: null }
    }

    let text = flattenAiOverviewBlocks(ao.text_blocks).join('\n').trim()
    // SerpApi loses some company names: see _serp_names.js.
    text = await withLostNames(text, pageMeta, { leftMs: (opts?.aiOverviewMs ?? 22500) - (Date.now() - started) })

    // CITATIONS ARE PERSISTED as of 2026-07-29, to ai_results.citations (see
    // db/supabase-citations-migration.sql). They go in their OWN column and never
    // into response_text: that field is the exact string analyseResponse()
    // parses, so appending "Sources: ..." would feed citation titles and domains
    // into competitor extraction and a cited publisher would start showing up in
    // the customer's competitor list.
    //
    // Normalised to a stable shape here rather than stored raw, so a change in
    // SerpApi's response shape does not silently change what is in the column.
    // Capped at 20 to bound the row.
    const refs = (Array.isArray(ao.references) ? ao.references : [])
      .slice(0, 20)
      .map((r, i) => ({
        title:  typeof r?.title  === 'string' ? r.title.slice(0, 300) : null,
        link:   typeof r?.link   === 'string' ? r.link.slice(0, 1000) : null,
        source: typeof r?.source === 'string' ? r.source.slice(0, 200) : null,
        index:  typeof r?.index  === 'number' ? r.index : i,
      }))
      .filter(r => r.link || r.source || r.title)

    if (text) {
      console.log('[AIOverview] ok | len:', text.length, '| searches:', searches,
        '| refs:', refs.length, refs.slice(0, 5).map(x => x?.source || x?.link).filter(Boolean).join(', '),
        '| preview:', text.slice(0, 200))
      return { text, usage: usage(), citations: refs, errorCode: null, detail: null }
    }

    // An ai_overview object with no readable text_blocks is the same outcome as
    // no ai_overview at all: nothing was shown to a searcher.
    console.log(`[AIOverview] ai_overview present but empty${idTag} | searches:`, searches)
    return { text: AI_OVERVIEW_NOT_SHOWN, usage: usage(), errorCode: null, detail: null }
  } catch (e) {
    if (e.name === 'AbortError') return { text: null, usage: searches ? { serpSearches: searches } : null, errorCode: 'timeout', detail: 'aborted' }
    console.error('[AIOverview] threw:', e.message)
    return { text: null, usage: searches ? { serpSearches: searches } : null, errorCode: 'api_error', detail: `threw ${e.message}` }
  }
}

// ─── Engine registry ──────────────────────────────────────────────────────────
// Normalized caller map: every engine is (promptText, ctx, opts) => { text, errorCode, detail }.
// opts carries { marketId, regionLabel } (ChatGPT + Google AI Mode use them).
const ENGINE_CALLERS = {
  chatgpt:    (p, ctx, o) => callChatGPT(p, ctx, o?.marketId, o?.regionLabel, o?.plan),
  gemini:     (p, ctx, o) => callGemini(p, ctx, o),
  claude:     (p, ctx, o) => callClaude(p, ctx, o),
  perplexity: (p, ctx)    => callOpenRouter('perplexity/sonar', p, ctx),
  meta:       (p, ctx)    => callOpenRouter('meta-llama/llama-3.1-70b-instruct', p, ctx),
  google_ai:  (p, ctx, o) => callGoogleAiMode(p, ctx, o),
  // Grok went live 2026-07-29 as the 6th engine, Growth PRO and up. Routed
  // through OpenRouter rather than xAI directly for two reasons: the transport
  // already exists and is proven, and xAI's own free-credit tier is paid for
  // with a data-sharing opt-in that would put customer prompts into xAI's
  // training set — not acceptable for a B2B product. web:true is load-bearing,
  // see the note on callOpenRouter.
  grok:       (p, ctx)    => callOpenRouter('x-ai/grok-4.5', p, ctx, { web: true, noReasoning: true }),
  // Google AI Overviews went live as the 7th engine, Growth PRO and up. Same
  // SerpApi account as google_ai but a different Google surface: the AI summary
  // on an ordinary results page, not the AI Mode tab. Costs 1 SerpApi search,
  // or 2 when Google defers the overview behind a page_token.
  ai_overview: (p, ctx, o) => callGoogleAiOverview(p, ctx, o),
}

// The model each engine runs when the caller does not report the one that
// answered (error rows, SerpApi surfaces). gemini and chatgpt are absent on
// purpose: they choose per call (fallback chain, plan), so a row without a
// reported model stays null rather than naming a guess.
const ENGINE_MODEL = {
  claude:      CLAUDE_MODEL,
  perplexity:  'perplexity/sonar',
  meta:        'meta-llama/llama-3.1-70b-instruct',
  grok:        'x-ai/grok-4.5',
  google_ai:   'serpapi/google_ai_mode',
  ai_overview: 'serpapi/google_ai_overview',
}

// Per-engine outer timeout (ms), CONTEXT-AWARE (CLAUDE.md §12.6).
//
// HTTP path (the manual "Refresh this prompt" button → collect-*.js): tight
// values that must fit Netlify's 26s function wall. gemini/perplexity/meta keep
// collect-prompt's 20s FAST_TIMEOUT; claude/chatgpt self-bound internally and
// these caps only backstop an infinite hang — on the 26s HTTP path Netlify's own
// kill fires first, so they never actually fire there.
const ENGINE_TIMEOUT_MS = {
  gemini:     20000,
  perplexity: 20000,
  meta:       20000,
  claude:     24000,
  // 24000, down from 40000, for the same reason as grok below. 40000 is well past
  // this function's 26s Netlify wall, so it could never fire: any chatgpt call
  // slower than the wall was killed by the platform with no row written. Nothing
  // real is lost by capping it, because a call returning at 25s still cannot have
  // its row inserted before the kill — that window was never actually succeeding,
  // it was only failing invisibly. At 24000 it fails visibly instead. The worker
  // path (ENGINE_TIMEOUT_MS_WORKER) keeps its long budget and is where slow
  // chatgpt calls are supposed to run.
  chatgpt:    24000,
  google_ai:  22000,   // SerpApi AI Mode scrape; a touch over the fast engines
  // 21000, down from 26000. 26000 was EXACTLY the Netlify wall for this function
  // (netlify.toml sets collect-prompt to 26s), so there was no headroom at all:
  // when grok ran long, the platform killed the process at the same instant the
  // AbortController was due to fire. The abort never ran, the error row was never
  // inserted, and the request simply died. That breaks the #109 guarantee of one
  // row per engine, ok OR error, never silence — and to the user it looks like
  // the refresh button does nothing at all, with no error anywhere to explain it.
  // Reported live 2026-07-29: repeated refreshes produced a perplexity row and no
  // grok row of any kind.
  //
  // 21000 leaves ~5s to build and insert the rows, so a slow grok now lands as a
  // visible timeout instead of vanishing. With reasoning disabled (03df188) grok
  // returns well inside this; if it does not, the model is the problem and the
  // error row will say so. The worker path keeps 60000 and is unaffected.
  grok:       21000,
  // Up to TWO sequential SerpApi calls (the page_token branch), so it needs more
  // headroom than google_ai. Still under Netlify's 26s wall; if it does blow,
  // the row lands as a timeout, having consumed 1-2 SerpApi searches.
  ai_overview: 24000,
}

// WORKER path (collection-worker-background.js): the whole reason the queue
// exists is to escape the 26s wall (SCALE-SPEC §2.2) — a background function gets
// 15 minutes. gpt-5.5 (reasoning + web search) legitimately runs 45-60s on some
// prompts, so the old 40s cap was firing as a false `timeout` the moment ChatGPT
// came back online (CLAUDE.md §12.6). These generous caps let slow prompts finish
// instead of erroring; they're still far inside the 13-min worker budget.
const ENGINE_TIMEOUT_MS_WORKER = {
  gemini:     45000,   // outer cap; gemini's own internal budget (below) is 40s
  perplexity: 40000,
  meta:       40000,
  claude:     60000,
  chatgpt:    90000,
  google_ai:  45000,   // SerpApi AI Mode can be slow; generous in the 15-min worker
  grok:       60000,   // worker path, matched to claude rather than sonar
  ai_overview: 60000,  // two sequential SerpApi calls; generous in the 15-min worker
}

// Gemini's internal model-fallback budget is separate from the outer timeout
// above (it lives inside callGemini). The worker passes these generous values so
// the 2.5-flash → 3.1-flash-lite chain isn't cut off at 18s.
const GEMINI_BUDGET_WORKER_MS  = 40000
const GEMINI_ATTEMPT_WORKER_MS = 20000

// Claude's own wall-clock streaming budget (inside callClaude) is likewise
// separate from the ENGINE_TIMEOUT_MS_WORKER.claude outer cap above — without
// this override callClaude falls back to its 21000ms default internally and
// never actually uses the worker's more generous 60s allowance. 5s margin
// under the 60000ms outer cap so the internal budget always resolves first.
const CLAUDE_BUDGET_WORKER_MS = 55000

// ─── Row builder ──────────────────────────────────────────────────────────────
// Turns one engine result into exactly one ai_results row — ok or error, NEVER
// silence (#109 / CLAUDE.md §8.13-14). Centralizes the row shape so the worker
// and the three HTTP endpoints agree byte-for-byte. run_id is set only when the
// caller passes one (the queue worker does; the manual endpoints leave it null,
// keeping their rows out of the uq_ai_results_run_prompt_llm partial index).
function buildResultRow({ engine, prompt_id, client_id, run_id = null, text, usage = null, citations = null, errorCode, detail, client_config, model = null, asked = null, unbilled = false }) {
  // model: which model produced this row (ai_results.model, added 2026-10-30),
  // so a model change can be judged on rows that name their model instead of
  // on dates. Null when the engine did not report one.
  const base = { prompt_id, llm: engine, client_id, model: model || ENGINE_MODEL[engine] || null, checked_at: new Date().toISOString() }
  if (run_id != null) base.run_id = run_id
  // asked: where this answer was asked from (docs/arch/multi-location-collection.md
  // sections 4.1 and 6.1), stamped on ok AND error rows alike. Written only when
  // the caller passes it (the worker and the three single cell collectors do), so
  // every other caller builds rows exactly as before 2026-11-13. A null
  // location_id means the prompt was asked at the client's default country
  // (the fallback of _locations.js).
  if (asked && typeof asked === 'object') {
    base.location_id     = asked.location_id ?? null
    base.asked_market_id = asked.market_id ?? null
    base.asked_region_id = asked.region_id ?? null
  }

  if (errorCode) {
    return {
      ...base,
      status: 'error',
      error_code: errorCode,
      brand_mentioned: false,
      response_text: detail ? String(detail).slice(0, 10000) : null,
      // Metered from real tokens when the provider returned usage before the
      // failure; falls back to the flat estimate otherwise.
      // A call the provider refused (HTTP 4xx, 5xx) never ran and costs nothing.
      cost_eur: unbilled && !usage ? 0 : costForRow(engine, errorCode, usage),
    }
  }

  if (!text) {
    return {
      ...base,
      status: 'error',
      error_code: 'no_response',
      brand_mentioned: false,
      response_text: 'engine returned no text and no error code',
      cost_eur: costForRow(engine, 'no_response', usage),
    }
  }

  let analysis
  try {
    analysis = analyseResponse(text, client_config)
  } catch (e) {
    return {
      ...base,
      status: 'error',
      error_code: 'analysis_error',
      brand_mentioned: false,
      response_text: `${e.message}\n---\n${text}`.slice(0, 10000),
      cost_eur: costForRow(engine, 'analysis_error', usage),
    }
  }

  return {
    ...base,
    status: 'ok',
    brand_mentioned:       analysis.brand_mentioned,
    brand_position:        analysis.brand_position,
    sentiment:             analysis.sentiment,
    response_snippet:      analysis.response_snippet,
    competitors_mentioned: analysis.competitors_mentioned,
    // Google's accessibility labels are not part of the answer (_analysis.js).
    response_text:         typeof text === 'string' ? stripEngineLabels(text).slice(0, 10000) : null,
    cost_eur:              costForRow(engine, null, usage),
    // NULL when the engine returned no citation data at all (six of seven
    // today), [] when it ran and cited nothing. Those are different findings and
    // must not collapse into each other.
    citations:             Array.isArray(citations) ? citations : null,
  }
}

// ─── collectEngines ───────────────────────────────────────────────────────────
// The single callable unit the worker (and the HTTP wrappers) use: run a set of
// engines for one prompt, in parallel with per-engine timeouts, and return the
// ready-to-insert ai_results rows (exactly one per requested engine). Does NO
// DB work — the caller handles reads/skip/delete/insert, so the endpoints keep
// their own force/skip semantics and the worker does its own upsert+dedup.
//
// With worker: true each engine is asked again after a short wait when the
// provider was busy or down (callWithRetries). The HTTP path has 26 s in all and
// asks once. `failures` holds one record per unanswered engine: { engine, reason,
// http_status, attempts }; the worker plans the later follow-up from it.
//
// Returns { rows, summary, ctx, failures }.
async function collectEngines(engines, {
  prompt_id, prompt_text, client_id, client_config,
  market_label, region_label, market_id, run_id = null, worker = false,
  // Selects the ChatGPT model (see CHATGPT_MODEL_BY_PLAN). MUST be resolved
  // server-side from the clients table, never taken from the request body: the
  // browser sends client_config, so a viewer claiming 'managed' would otherwise
  // buy themselves the expensive model on our account. Absent means cheap.
  plan = null,
  // { location_id, market_id, region_id } of the place the prompt is asked
  // from, resolved on the server. Stamped on every row when given; see
  // buildResultRow. Absent means rows are built exactly as before 2026-11-13.
  asked = null,
  retry = {},   // tests: { sleep, random, now }
}) {
  engines = [...new Set(engines)]   // one call per engine, whatever the caller sent
  const ctx  = buildSystemContext(client_config, market_label, region_label)
  // Context-aware timeouts (CLAUDE.md §12.6): the worker gets generous budgets
  // (15-min window); the HTTP endpoints keep the tight 26s-wall values.
  const timeouts = worker ? ENGINE_TIMEOUT_MS_WORKER : ENGINE_TIMEOUT_MS
  const defaultTimeout = worker ? 45000 : 20000
  const opts = {
    marketId: market_id,
    regionLabel: region_label,
    plan,
    ...(worker ? {
      geminiBudgetMs:  GEMINI_BUDGET_WORKER_MS,
      geminiAttemptMs: GEMINI_ATTEMPT_WORKER_MS,
      claudeBudgetMs:  CLAUDE_BUDGET_WORKER_MS,
      googleAiMs:      43000,   // just inside ENGINE_TIMEOUT_MS_WORKER
      aiOverviewMs:    58000,
    } : {}),
  }

  const settled = await Promise.all(engines.map((engine) => {
    const caller = ENGINE_CALLERS[engine]
    if (!caller) return { text: null, errorCode: 'api_error', detail: `unknown engine: ${engine}`, attempts: 0 }
    // Never rejects, so a crash in one engine is a recorded failure of that engine.
    const attempt = (ms) => withTimeout(caller(prompt_text, ctx, opts), ms).then(
      (r) => r ?? { text: null, errorCode: 'no_response', detail: 'engine returned nothing' },
      (e) => ({ text: null, errorCode: e?.timedOut ? 'timeout' : 'api_error', detail: e?.timedOut ? e.message : `threw ${e?.message || 'unknown'}` }),
    )
    return callWithRetries(attempt, { timeoutMs: timeouts[engine] ?? defaultTimeout, ...(worker ? {} : { maxAttempts: 1 }), ...retry })
  }))

  const rows = []
  const summary = {}
  const failures = []
  for (let i = 0; i < engines.length; i++) {
    const engine = engines[i]
    const { text, detail, usage, citations, model, attempts } = settled[i]
    const failure = settled[i].errorCode ? describeFailure(settled[i]) : null
    const row = buildResultRow({
      engine, prompt_id, client_id, run_id, text, usage, citations, detail, client_config, model, asked,
      errorCode: failure ? failure.code : null, unbilled: !!failure && refusedUnbilled(failure),
    })
    rows.push(row)
    if (row.status === 'error') {
      const f = failure || describeFailure({ errorCode: row.error_code })
      failures.push({ engine, reason: f.reason, http_status: f.http_status, attempts })
    }
    summary[engine] = row.status === 'error' ? row.error_code : (row.brand_mentioned ? 'mentioned' : 'not_mentioned')
  }

  // Semantic competitor gate (Master-Reasoning 2026-07-13): the structural extraction in
  // _analysis.js still leaks non-companies that no denylist can converge on (certifications,
  // section nouns, events/awards, the brand's own references). Filter each ok row's
  // competitor list through one Haiku call, all engines in parallel. FAIL-OPEN: any
  // failure leaves the structural list untouched, so this is never worse than before.
  await Promise.all(rows.map(async (row) => {
    if (row.status !== 'ok' || !row.competitors_mentioned) return
    let cands
    try { cands = JSON.parse(row.competitors_mentioned) } catch { return }
    // prompt_text is what tells the gate which product category the buyer is
    // shopping for; without it the model guesses from the brand name alone and
    // keeps adjacent businesses (venues for a caterer). See _competitor_filter.js.
    const kept = await classifyCompetitors(cands, {
      cfg: client_config, snippet: row.response_snippet, promptText: prompt_text,
    })
    row.competitors_mentioned = kept.length ? JSON.stringify(kept) : null
  }))

  return { rows, summary, ctx, failures }
}

module.exports = {
  buildSystemContext,
  WORLDWIDE_NEUTRAL,
  withTimeout,
  ENGINE_CALLERS,
  ENGINE_TIMEOUT_MS,
  buildResultRow,
  collectEngines,
  // exported individually too, for any caller that wants one engine directly
  callChatGPT, callClaude, callGemini, callOpenRouter, callGoogleAiOverview,
  flattenAiOverviewBlocks, AI_OVERVIEW_NOT_SHOWN,
}
