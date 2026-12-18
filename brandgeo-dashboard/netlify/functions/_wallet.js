/**
 * _wallet.js - server helpers for wallet accounts (docs/arch/wallet.md).
 *
 * The money itself is only ever moved by the database functions in
 * db/supabase-wallet-2026-12-18.sql. Nothing here writes a balance.
 */
const { FREE_ERROR_CODES } = require('./_cost')
const { isWalletPlan } = require('./_plans')

/** Refusals of wallet_enqueue_run() and the status the browser gets. */
const REFUSAL_STATUS = {
  insufficient_balance: 402, price_changed: 409, prompts_changed: 409, prompt_too_long: 400, nothing_to_check: 200,
  wallet_frozen: 403, wallet_missing: 409, not_wallet_plan: 409, cost_ceiling: 429, request_key_mismatch: 409,
}

/**
 * walletAccess(db, auth, clientId) -> { ok, accountId, isAdmin } | { ok: false, response }
 * Reading or spending a balance needs a login on the ACCOUNT. assertClientAccess
 * also passes an agency's guest, who must do neither. Call it after that one.
 */
async function walletAccess(db, auth, clientId) {
  const refuse = (statusCode, error) => ({ ok: false, response: { statusCode, headers: auth.headers, body: JSON.stringify({ error }) } })
  const { data: client, error } = await db.from('clients').select('account_id').eq('id', clientId).maybeSingle()
  if (error) return refuse(503, 'Could not check your access. Try again.')
  if (!client) return refuse(404, 'Client not found')
  if (auth.profile.role === 'admin') return { ok: true, accountId: client.account_id, isAdmin: true }
  const { data: member, error: mErr } = await db.from('account_members').select('user_id')
    .eq('account_id', client.account_id).eq('user_id', auth.user.id).maybeSingle()
  if (mErr) return refuse(503, 'Could not check your access. Try again.')
  return member ? { ok: true, accountId: client.account_id, isAdmin: false } : refuse(403, 'Forbidden')
}

async function readWallet(db, accountId) {
  const { data, error } = await db.from('wallets').select('balance_cents, unit_price_cents, paid_cents, frozen_at').eq('account_id', accountId).maybeSingle()
  return error ? { error } : { wallet: data || null }
}

/**
 * pausedEngines(db) -> Set of engines that cannot answer right now: their last
 * three checks, on any account in the last day, all failed at the provider's
 * door. They are left out of a quote, because asking them only moves money out
 * and back. A read error pauses nothing.
 */
const PAUSE_SAMPLE = 3
async function pausedEngines(db, engines, now = () => Date.now()) {
  const since = new Date(now() - 86400000).toISOString()
  const paused = new Set()
  await Promise.all(engines.map(async (llm) => {
    const { data, error } = await db.from('ai_results').select('status, error_code').eq('llm', llm)
      .gte('checked_at', since).order('checked_at', { ascending: false }).limit(PAUSE_SAMPLE)
    if (!error && data && data.length === PAUSE_SAMPLE && data.every((r) => r.status === 'error' && FREE_ERROR_CODES.has(r.error_code))) paused.add(llm)
  }))
  return paused
}

/**
 * settleJob(db, job) - give back what this job did not answer. Never throws:
 * the hourly wallet_sweep() settles whatever was missed here.
 */
async function settleJob(db, job) {
  if (!(job.charged_cents > 0)) return
  try {
    const { data, error } = await db.rpc('wallet_settle_job', { p_job_id: job.id })
    if (error) console.error(`[Wallet] settle job ${job.id} failed, left to the sweep: ${error.message}`)
    else if (data > 0) console.log(`[Wallet] job ${job.id}: ${data} unanswered check(s) given back`)
  } catch (e) { console.error(`[Wallet] settle job ${job.id} threw, left to the sweep: ${e.message}`) }
}

/**
 * Daily limit on AI work a wallet account gets without paying per use: fix
 * suggestions and page audits. Each kind has its own count, over 24 hours.
 * The old plans have no such limit and this does not add one for them.
 */
const FREE_WORK_PER_DAY = 10
const FREE_WORK_MESSAGE = `You can do this ${FREE_WORK_PER_DAY} times a day. Try again tomorrow.`
const dayAgo = () => Date.now() - 86400000
async function onWalletPlan(db, clientId) {
  const { data, error } = await db.from('clients').select('plan').eq('id', clientId).maybeSingle()
  if (error) throw new Error(`plan read failed: ${error.message}`)
  return !!data && isWalletPlan(data.plan)
}
async function suggestionsLimitReached(db, clientId) {
  if (!await onWalletPlan(db, clientId)) return false
  const { count, error } = await db.from('recommendation_runs').select('id', { count: 'exact', head: true })
    .eq('client_id', clientId).gte('generated_at', new Date(dayAgo()).toISOString())
  if (error) throw new Error(`suggestion count failed: ${error.message}`)
  return (count || 0) >= FREE_WORK_PER_DAY
}
/** Audits overwrite their page's row, so each row keeps the times of its own (audit.runs). */
const recentRuns = (audit) => (audit && Array.isArray(audit.runs) ? audit.runs.filter((t) => t > dayAgo()) : [])
async function auditsLimitReached(db, clientId) {
  if (!await onWalletPlan(db, clientId)) return false
  const { data, error } = await db.from('seo_pages').select('audit').eq('client_id', clientId).not('audit', 'is', null)
  if (error) throw new Error(`audit count failed: ${error.message}`)
  return (data || []).reduce((n, p) => n + recentRuns(p.audit).length, 0) >= FREE_WORK_PER_DAY
}

module.exports = { FREE_WORK_PER_DAY, FREE_WORK_MESSAGE, recentRuns, suggestionsLimitReached, auditsLimitReached, REFUSAL_STATUS, walletAccess, readWallet, pausedEngines, settleJob }
