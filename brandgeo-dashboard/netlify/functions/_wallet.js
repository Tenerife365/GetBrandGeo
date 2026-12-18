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
 * walletAccess(db, auth, clientId) -> { ok, accountId, isAdmin, role } | { ok: false, response }
 * Reading or spending a balance needs a login on the ACCOUNT. assertClientAccess
 * also passes an agency's guest, who must do neither. Call it after that one.
 */
async function walletAccess(db, auth, clientId) {
  const refuse = (statusCode, error) => ({ ok: false, response: { statusCode, headers: auth.headers, body: JSON.stringify({ error }) } })
  const { data: client, error } = await db.from('clients').select('account_id').eq('id', clientId).maybeSingle()
  if (error) return refuse(503, 'Could not check your access. Try again.')
  if (!client) return refuse(404, 'Client not found')
  if (auth.profile.role === 'admin') return { ok: true, accountId: client.account_id, isAdmin: true }
  const { data: member, error: mErr } = await db.from('account_members').select('user_id, role')
    .eq('account_id', client.account_id).eq('user_id', auth.user.id).maybeSingle()
  if (mErr) return refuse(503, 'Could not check your access. Try again.')
  return member ? { ok: true, accountId: client.account_id, isAdmin: false, role: member.role } : refuse(403, 'Forbidden')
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
 * googlePaused(db, engines, prompts) -> the Google engines that do not fit now.
 * Both read from one monthly pool of SerpApi credits that the old plans need
 * too. A wallet run gets them only while the pool, minus what is queued and
 * minus the part kept for the old plans, covers all of its questions. When the
 * pool cannot be read they are left out: an empty pool stops every customer.
 */
const GOOGLE_CREDITS = { google_ai: 1, ai_overview: 2 }
const KEPT_FOR_PLANS = 500
let poolRead = { at: 0, left: null }
async function googleCreditsLeft(now = Date.now()) {
  if (now - poolRead.at < 60000) return poolRead.left
  let left = null
  try {
    const r = await fetch(`https://serpapi.com/account.json?api_key=${encodeURIComponent(process.env.SERPAPI_KEY || '')}`, { signal: AbortSignal.timeout(5000) })
    const n = r.ok ? Number((await r.json()).total_searches_left) : NaN
    if (Number.isFinite(n)) left = n
  } catch { /* unreadable */ }
  if (left === null) console.warn('[Wallet] the Google credits could not be read; both engines are left out')
  poolRead = { at: now, left }
  return left
}
async function googlePaused(db, engines, prompts, creditsLeft = googleCreditsLeft) {
  const google = engines.filter((e) => GOOGLE_CREDITS[e])
  if (google.length === 0) return []
  const left = await creditsLeft()
  if (left === null) return google
  const { data, error } = await db.from('collection_jobs').select('engines').in('status', ['pending', 'running']).overlaps('engines', Object.keys(GOOGLE_CREDITS)).limit(1000)
  if (error) return google
  const cost = (list) => list.reduce((n, e) => n + (GOOGLE_CREDITS[e] || 0), 0)
  const queued = (data || []).reduce((n, j) => n + cost(j.engines), 0)
  return left - queued - KEPT_FOR_PLANS >= cost(google) * prompts ? [] : google
}

/**
 * planAfterEnd(db, clientId) -> 'free', or the wallet plan of an account that has
 * a wallet. For a subscription or a grant that ended. When it cannot be read the
 * answer is 'free', as it always was.
 */
async function planAfterEnd(db, clientId) {
  const { data, error } = await db.rpc('wallet_fallback_plan', { p_client_id: clientId })
  if (error) console.error(`[Wallet] fallback plan of client ${clientId} unreadable, using free: ${error.message}`)
  return !error && isWalletPlan(data) ? data : 'free'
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

/** The run a request key already started for this brand: { found: { run_id, total_jobs } | null } or { error }. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
async function findPaidRun(db, clientId, requestKey) {
  if (!UUID_RE.test(String(requestKey || ''))) return { found: null }
  const { data, error } = await db.from('collection_runs').select('id, total_jobs').eq('request_key', requestKey).eq('client_id', clientId).maybeSingle()
  return error ? { error } : { found: data ? { run_id: data.id, total_jobs: data.total_jobs } : null }
}

/**
 * takeFreeWork(db, clientId, kind) -> true when one more is allowed today.
 * A wallet account gets AI work without paying per use: fix suggestions and page
 * audits, ten of each a day. Counted before the work starts, in a table only the
 * server can write. The old plans have no such limit and this adds none.
 */
const FREE_WORK_MESSAGE = 'You can do this 10 times a day. Try again tomorrow.'
async function takeFreeWork(db, clientId, kind) {
  const { data: client, error } = await db.from('clients').select('plan').eq('id', clientId).maybeSingle()
  if (error) throw new Error(`plan read failed: ${error.message}`)
  if (!client || !isWalletPlan(client.plan)) return true
  const { data, error: tErr } = await db.rpc('wallet_take_free_work', { p_client_id: clientId, p_kind: kind })
  if (tErr) throw new Error(`daily count failed: ${tErr.message}`)
  return data === true
}

module.exports = { googlePaused, planAfterEnd, FREE_WORK_MESSAGE, takeFreeWork, UUID_RE, findPaidRun, REFUSAL_STATUS, walletAccess, readWallet, pausedEngines, settleJob }
