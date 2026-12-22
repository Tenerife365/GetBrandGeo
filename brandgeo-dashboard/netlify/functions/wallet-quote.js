/**
 * wallet-quote.js - what a run would cost a wallet account. Writes nothing.
 *
 * POST { client_id, active_engines?, prompt_ids?, request_key? } -> 200
 *   { checks, cents, unit_price_cents, balance_cents, prompts, engines, paused }
 *   or { run_id, total_jobs } when a run with that request_key already exists
 * The browser shows `cents` and sends it back to enqueue-collection.js, which
 * refuses the run when the price has changed since.
 */
const { createClient } = require('@supabase/supabase-js')
const { requireAuth, assertClientAccess, parseClientId } = require('./_auth')
const { enqueueClientCollection } = require('./_enqueue')
const { walletAccess, readWallet, findPaidRun } = require('./_wallet')

async function run(event, deps) {
  const auth = await requireAuth(event)
  if (auth.response) return auth.response
  const reply = (statusCode, obj) => ({ statusCode, headers: auth.headers, body: JSON.stringify(obj) })
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' })
  let body
  try { body = JSON.parse(event.body || '{}') } catch { return reply(400, { error: 'Invalid JSON' }) }
  const clientId = body && typeof body === 'object' ? parseClientId(body.client_id) : null
  if (clientId === null) return reply(400, { error: 'Invalid client_id' })
  const access = await assertClientAccess(auth, clientId)
  if (!access.ok) return access.response
  const db = deps.db()
  const member = await walletAccess(db, auth, clientId)
  if (!member.ok) return member.response

  // After a lost answer the browser asks first whether that run exists.
  if (body.request_key !== undefined) {
    const run = await findPaidRun(db, clientId, body.request_key)
    if (run.error) return reply(503, { error: 'Could not check your last run. Try again.' })
    if (run.found) return reply(200, run.found)
  }

  const { wallet, error } = await readWallet(db, member.accountId)
  if (error) return reply(503, { error: 'Could not read the balance. Try again.' })
  if (!wallet) return reply(409, { error: 'This account has no wallet', reason: 'wallet_missing' })
  const q = await enqueueClientCollection(db, {
    clientId, trigger: 'manual', wallet: { quote: true },
    activeEngines: Array.isArray(body.active_engines) ? body.active_engines : null,
    promptIds: Array.isArray(body.prompt_ids) ? body.prompt_ids : null,
  })
  if (q.reason === 'not_wallet_plan') return reply(409, { error: 'This brand is on a plan', reason: q.reason })
  if (q.skipped) return reply(q.transient ? 503 : 200, { checks: 0, cents: 0, reason: q.reason, unit_price_cents: wallet.unit_price_cents, balance_cents: wallet.balance_cents, paused: q.paused || [] })
  return reply(200, {
    checks: q.checks, cents: q.checks * wallet.unit_price_cents, unit_price_cents: wallet.unit_price_cents,
    balance_cents: wallet.balance_cents, prompts: q.totalJobs, engines: q.engines, paused: q.paused,
  })
}

exports.handler = (event) => run(event, { db: () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY) })
exports._run = run
