/**
 * collect-chatgpt.js
 * Dedicated HTTP endpoint for ChatGPT-only collection — the manual
 * "Refresh this prompt" path (collectionContext.runSinglePrompt) still uses it.
 *
 * Now a THIN WRAPPER over _collect.js (SCALE-SPEC.md §3.3): the engine caller
 * + row building live in the shared module so the collection worker runs the
 * exact same code. This file keeps only the HTTP concerns: auth, ownership,
 * the plan gate, rate/budget limits, the non-force monthly-skip check, and the
 * insert.
 *
 * POST body:
 *   { prompt_id, prompt_text, client_id, client_config, force?,
 *     market_label?, region_label?, market_id? }
 *   The three geo fields are accepted so an old tab does not 400, and IGNORED
 *   since 2026-11-13: the prompt is asked from its own location, resolved on
 *   the server (resolvePromptGeo below), and the row carries that stamp
 *   (location_id, asked_market_id, asked_region_id).
 *
 * Server-side gates (Phase 2, 2026-11-08), the same rules collect-prompt.js
 * applies to the fast engines:
 *   force: honoured for admins only (effectiveForce below). A non-admin's force
 *     is treated as false, so the monthly skip applies, and every 200 body
 *     carries force_ignored: true.
 *   plan: 'chatgpt' must be in activeEnginesFor(plan, engines_enabled) for the
 *     client's live clients row, read here with the service key. Nothing in the
 *     body (client_config included) can grant the engine. A client whose plan
 *     does not carry ChatGPT gets 200 { skipped: true, prompt_id, llm:
 *     'chatgpt', reason: 'no_engines_for_plan' }, the shape collect-prompt.js
 *     returns when it resolves no engine, and no engine call is made.
 *   prompt (2026-11-09, F1): prompt_id must be a prompts row of client_id,
 *     read with the service key before any spend (loadPromptForCollect below).
 *     A non-admin's prompt_text is ignored: the stored text goes to the engine.
 */

const { createClient } = require('@supabase/supabase-js')
const { requireAuth, checkCollectionLimits, assertClientAccess } = require('./_auth')
const { collectEngines } = require('./_collect')
const { withObservability, captureException } = require('./_observability')
const { activeEnginesFor } = require('./_cost')
const { isWalletPlan } = require('./_plans')
const { loadLocationRow, resolveLocation, fallbackGeo } = require('./_locations')

const ENGINE = 'chatgpt'

// Same rule as collect-prompt.js effectiveForce and enqueue-collection.js
// effectiveForceFor: only an admin's literal force: true is honoured. Defined
// here rather than required from another endpoint's module; the test
// tests/phase2_collector_gate.test.js asserts the three stay equal.
function effectiveForce(role, force) {
  return role === 'admin' && force === true
}

// Whether this endpoint's engine is in the client's live plan set. Uses the
// same activeEnginesFor the worker path and collect-prompt.js resolveEngines use.
function engineAllowed(plan, enginesEnabled) {
  return activeEnginesFor(plan, enginesEnabled).includes(ENGINE)
}

// F1, docs/qa/phase2-server-review-2026-11-08.md (2026-11-09). The prompts row
// is read with the service key BEFORE the plan gate, the limits check and any
// engine call. Until then prompt_id and prompt_text were taken from the body
// unchecked: a prompt_id that does not exist made the insert fail on
// ai_results_prompt_id_fkey AFTER the engine was billed, and every spend gate
// counts inserted rows only, so the calls were unbounded. Another client's
// prompt_id inserted a row under the caller's client_id.
//   no row                          -> 404 { error: 'Prompt not found' }
//   row of another client           -> 403, admins included (a row must never
//                                      pair a client with a foreign prompt)
//   lookup error                    -> 500, never falls through to collecting
//   non-admin, prompt not active    -> refused as { skip: 'prompt_inactive' }
//   non-admin                       -> the STORED text goes to the engine
//   admin                           -> the body text, as before
// The identical function sits in collect-claude.js and collect-prompt.js;
// tests/phase2_prompt_ownership.test.js asserts the three agree.
// N1 of docs/qa/phase2-server-rereview-2026-11-09.md: the canonical ids come
// back from the ROW (promptId: data.id, clientId: data.client_id), and the
// handler uses only those for every later read, the limits check, the insert
// and the response body. No body value reaches an ai_results row.
async function loadPromptForCollect(supabase, { promptId, clientId, role, bodyText }) {
  const { data, error } = await supabase
    .from('prompts')
    .select('id, text, client_id, is_active, location_id')
    .eq('id', promptId)
    .maybeSingle()
  if (error) return { status: 500, error: 'Prompt lookup failed', logMessage: error.message }
  if (!data) return { status: 404, error: 'Prompt not found' }
  if (String(data.client_id) !== String(clientId)) return { status: 403, error: 'Forbidden: prompt does not belong to this client' }
  const ids = { promptId: data.id, clientId: data.client_id }
  const isAdmin = role === 'admin'
  if (!isAdmin && data.is_active !== true) return { skip: 'prompt_inactive', ...ids }
  return { ok: true, text: isAdmin ? bodyText : data.text, ...ids, locationId: data.location_id ?? null }
}

// One location per prompt (docs/arch/multi-location-collection.md 6.2,
// 2026-11-13). The place a prompt is asked from is resolved HERE, on the
// server, from the prompt's own location_id and the client's id; the
// market_label, region_label and market_id of the body are ignored. A null
// location_id, or a row that is not returned for this client, is asked at the
// client's default country (fallbackGeo, the pre 2026-11-13 behaviour). A
// failed read refuses BEFORE any engine call, so no money is spent on an
// answer asked from the wrong place:
//   ok          -> { ok: true, geo: { location_id, market_id, region_id, market_label, region_label } }
//   read error  -> { status: 500, error: 'Location lookup failed', reason: 'location_read_failed', logMessage }
// The identical function sits in collect-claude.js and collect-prompt.js;
// tests/phase2_prompt_ownership.test.js asserts the three agree.
async function resolvePromptGeo(supabase, { clientId, locationId, clientRow }) {
  if (locationId == null) return { ok: true, geo: fallbackGeo(clientRow) }
  const res = await loadLocationRow(supabase, clientId, locationId)
  if (!res.ok) return { status: 500, error: 'Location lookup failed', reason: 'location_read_failed', logMessage: res.error }
  return { ok: true, geo: res.row ? resolveLocation(res.row) : fallbackGeo(clientRow) }
}

// N1 (2026-11-09): an id from the body is accepted only as a positive safe
// integer (a JSON number) or as the canonical decimal string of one ("7").
// Anything else is null and the handler answers 400 { error: 'Invalid id' }
// before any read. postgrest-js stringifies filter values, so [7] used to find
// prompt 7 and pass the F1 check, then failed the insert as 22P02 AFTER the
// engine was billed, and every spend gate counts inserted rows only.
// Rejected on purpose: arrays, objects, booleans, 7.5, -1, 0, 1e21 and any
// unsafe integer, "7x", " 7", "+7", "7.0", and "07". A leading zero is refused
// so each id has one spelling; no caller sends one (collectionContext.tsx posts
// the numeric ids it read from Supabase). The identical function sits in
// collect-claude.js and collect-prompt.js; tests/phase2_prompt_ownership.test.js
// asserts the three agree.
//
// I1 (2026-11-09, docs/qa/phase2-server-final-2026-11-09.md): prompts.id,
// prompts.client_id, ai_results.prompt_id and ai_results.client_id are all
// int4, so an id above 2147483647 is refused here too. It used to pass as a
// safe integer, then the prompts lookup raised 22003 (out of range) and the
// handler answered 500 with an error-level log line on demand.
const PG_INT_MAX = 2147483647
function parseId(v) {
  let n = null
  if (typeof v === 'number') n = v
  else if (typeof v === 'string' && /^[1-9][0-9]*$/.test(v)) n = Number(v)
  return Number.isSafeInteger(n) && n > 0 && n <= PG_INT_MAX ? n : null
}

exports.handler = withObservability('collect-chatgpt', async (event) => {
  const auth = await requireAuth(event)
  if (auth.response) return auth.response

  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: auth.headers, body: 'Method Not Allowed' }

  const invId = Math.random().toString(36).slice(2, 8).toUpperCase()

  let body
  try { body = JSON.parse(event.body) } catch {
    return { statusCode: 400, headers: auth.headers, body: 'Invalid JSON' }
  }

  // I2 (2026-11-09): the body must be a JSON object. null used to throw on the
  // destructure below (an unhandled error instead of a 400); a number, string,
  // boolean or array is refused the same way, before anything is read.
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return { statusCode: 400, headers: auth.headers, body: JSON.stringify({ error: 'Invalid body' }) }

  // market_label, region_label and market_id of the body are not read: the
  // place is resolved from the prompt's location (resolvePromptGeo above).
  const { prompt_id: rawPromptId, prompt_text, client_id: rawClientId, client_config } = body

  if (!rawPromptId || !prompt_text || !rawClientId || !client_config)
    return { statusCode: 400, headers: auth.headers, body: JSON.stringify({ error: 'Missing required fields' }) }

  // N1: ids are integers or nothing, checked before any read (parseId above).
  const bodyPromptId = parseId(rawPromptId)
  const bodyClientId = parseId(rawClientId)
  if (bodyPromptId === null || bodyClientId === null) {
    console.warn(`[ChatGPT/${invId}] user:${auth.user.id} refused 400: invalid id`)
    return { statusCode: 400, headers: auth.headers, body: JSON.stringify({ error: 'Invalid id' }) }
  }

  // Client access check (ledger row 2, docs/arch/agency-multi-brand.md 5.3):
  // admin, the default brand, or a user_clients row for the body client.
  const access = await assertClientAccess(auth, bodyClientId)
  if (!access.ok) return access.response

  const force = effectiveForce(auth.profile.role, body.force)
  const forceIgnored = !!body.force && !force
  const forceFlag = forceIgnored ? { force_ignored: true } : {}

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)

  // F1: the prompt must exist and belong to this client before anything costs money.
  const promptCheck = await loadPromptForCollect(supabase, {
    promptId: bodyPromptId, clientId: bodyClientId, role: auth.profile.role, bodyText: prompt_text,
  })
  if (promptCheck.status) {
    if (promptCheck.logMessage) console.error(`[ChatGPT/${invId}] prompt lookup failed:`, promptCheck.logMessage)
    else console.warn(`[ChatGPT/${invId}] user:${auth.user.id} prompt_id:${bodyPromptId} client_id:${bodyClientId} refused ${promptCheck.status}: ${promptCheck.error}`)
    return { statusCode: promptCheck.status, headers: auth.headers, body: JSON.stringify({ error: promptCheck.error }) }
  }
  // From here on only the canonical ids read from the prompts row are used.
  const prompt_id = promptCheck.promptId
  const client_id = promptCheck.clientId
  if (promptCheck.skip) {
    console.log(`[ChatGPT/${invId}] prompt_id:${prompt_id} is not active, refused for a non-admin`)
    return { statusCode: 200, headers: auth.headers, body: JSON.stringify({ skipped: true, prompt_id, llm: ENGINE, reason: promptCheck.skip, ...forceFlag }) }
  }
  const promptText = promptCheck.text

  // Plan and engine overrides come from the clients row, never from the body.
  // The same row also selects the ChatGPT model (CHATGPT_MODEL_BY_PLAN in
  // _collect.js: paid plans get gpt-5.5, free and essentials get gpt-4o-mini),
  // so a viewer cannot claim 'managed' in client_config and spend the expensive
  // model on our account. Until 2026-11-08 a failed lookup fell through to the
  // cheap model and still collected; it now refuses, as collect-prompt.js does.
  const { data: clientRow, error: clientErr } = await supabase
    .from('clients')
    .select('plan, engines_enabled, default_market_id')
    .eq('id', client_id)
    .maybeSingle()
  if (clientErr) {
    console.error(`[ChatGPT/${invId}] client lookup failed:`, clientErr.message)
    return { statusCode: 500, headers: auth.headers, body: JSON.stringify({ error: 'Client lookup failed' }) }
  }
  if (!clientRow) {
    return { statusCode: 404, headers: auth.headers, body: JSON.stringify({ error: 'Client not found' }) }
  }
  // A wallet brand is charged by the queue only. An answer written here would be free.
  if (isWalletPlan(clientRow.plan) && auth.profile.role !== 'admin') {
    return { statusCode: 409, headers: auth.headers, body: JSON.stringify({ error: 'Run this check from your balance', llm: ENGINE, reason: 'wallet_use_queue', ...forceFlag }) }
  }
  if (!engineAllowed(clientRow.plan, clientRow.engines_enabled)) {
    console.log(`[ChatGPT/${invId}] client_id:${client_id} plan:${clientRow.plan} does not include chatgpt, refused`)
    return { statusCode: 200, headers: auth.headers, body: JSON.stringify({ skipped: true, prompt_id, llm: ENGINE, reason: 'no_engines_for_plan', ...forceFlag }) }
  }

  // Where this prompt is asked from, resolved before the limits check and any
  // engine call (resolvePromptGeo above).
  const geoCheck = await resolvePromptGeo(supabase, { clientId: client_id, locationId: promptCheck.locationId, clientRow })
  if (geoCheck.status) {
    console.error(`[ChatGPT/${invId}] prompt_id:${prompt_id} client_id:${client_id} location ${promptCheck.locationId} lookup failed, refused before any engine call:`, geoCheck.logMessage)
    return { statusCode: geoCheck.status, headers: auth.headers, body: JSON.stringify({ error: geoCheck.error, llm: ENGINE, reason: geoCheck.reason, ...forceFlag }) }
  }
  const geo = geoCheck.geo

  // SCALE-SPEC.md §2 — see _auth.js's checkCollectionLimits doc comment.
  const limitCheck = await checkCollectionLimits(auth.supabase, client_id)
  if (limitCheck.blocked) {
    return { statusCode: 429, headers: auth.headers, body: JSON.stringify({ error: limitCheck.message, reason: limitCheck.reason }) }
  }

  console.log(`[ChatGPT/${invId}] user:${auth.user.id} prompt_id:${prompt_id} client_id:${client_id} force:${force}${forceIgnored ? ' (ignored for non-admin)' : ''}`)

  // For non-force: skip if ChatGPT already has a successful result this month
  if (!force) {
    const monthStart = new Date()
    monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
    const { data: existing } = await supabase
      .from('ai_results').select('llm')
      .eq('prompt_id', prompt_id).eq('client_id', client_id).eq('llm', ENGINE)
      .neq('status', 'error')
      .gte('checked_at', monthStart.toISOString())
    if (existing?.length > 0) {
      console.log(`[ChatGPT/${invId}] already ran this month, skipping`)
      return { statusCode: 200, headers: auth.headers, body: JSON.stringify({ skipped: true, llm: ENGINE, ...forceFlag }) }
    }
  }

  // For force: this endpoint deletes nothing. collect-prompt.js deletes only the
  // fast engines it is about to rerun (its enginesForDelete), never ChatGPT
  // rows, so an admin force here skips the monthly check and writes a new row
  // beside the older ones.
  const T0 = Date.now()
  const { rows } = await collectEngines([ENGINE], {
    prompt_id, prompt_text: promptText, client_id, client_config,
    market_label: geo.market_label, region_label: geo.region_label, market_id: geo.market_id,
    asked: { location_id: geo.location_id, market_id: geo.market_id, region_id: geo.region_id },
    plan: clientRow.plan ?? null,
  })
  const row = rows[0]
  console.log(`[ChatGPT/${invId}] call finished in ${Date.now() - T0}ms | status:${row.status}${row.status === 'error' ? ' ' + row.error_code : ''}`)

  // #109: always exactly one row — ok OR error, never silence.
  const { error: insErr } = await supabase.from('ai_results').insert([row])
  if (insErr) {
    // F4 (2026-11-09): the driver message stays in this log line and in the
    // captured exception. It used to be echoed as `detail` to any signed-in
    // caller (it named ai_results_prompt_id_fkey). collectionContext.tsx reads
    // only `reason`, the same shape collect-prompt.js already returns.
    console.error(`[ChatGPT/${invId}] insert FAILED:`, insErr.message)
    await captureException(insErr, { fn: 'collect-chatgpt', tags: { reason: 'insert_error', llm: ENGINE } })
    return { statusCode: 200, headers: auth.headers, body: JSON.stringify({ done: false, llm: ENGINE, reason: 'insert_error', ...forceFlag }) }
  }

  if (row.status === 'error') {
    return { statusCode: 200, headers: auth.headers, body: JSON.stringify({ done: false, llm: ENGINE, reason: row.error_code, ...forceFlag }) }
  }

  console.log(`[ChatGPT/${invId}] saved | mentioned:${row.brand_mentioned} | position:${row.brand_position} | sentiment:${row.sentiment}`)
  return {
    statusCode: 200,
    headers: auth.headers,
    body: JSON.stringify({ done: true, llm: ENGINE, summary: { brand_mentioned: row.brand_mentioned }, ...forceFlag }),
  }
})

exports.effectiveForce = effectiveForce
exports.engineAllowed = engineAllowed
exports.loadPromptForCollect = loadPromptForCollect
exports.resolvePromptGeo = resolvePromptGeo
exports.parseId = parseId
exports.ENGINE = ENGINE
