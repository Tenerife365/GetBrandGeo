/**
 * _auth.js — shared auth/security helper for all Netlify functions.
 *
 * Underscore prefix = Netlify does NOT expose this as a public endpoint.
 *
 * Provides:
 *  1. CORS preflight handling
 *  2. Origin whitelist (blocks requests from outside app.getbrandgeo.com)
 *  3. Supabase JWT verification (blocks unauthenticated / bot callers)
 *  4. Role check — adminOnly flag for privileged functions
 *  5. Client ownership check — viewers can only trigger collection for their own client
 *  6. assertClientAccess(auth, targetClientId): INVARIANT M of
 *     docs/arch/agency-multi-brand.md 5.1 (admin, default brand until P4, or
 *     a user_clients row), and the banned_until refusal of 4.6
 *
 * Rate/cost limiting for collection calls is NOT part of requireAuth() itself
 * (see checkCollectionLimits() below) — see SCALE-SPEC.md §2 and the comment
 * above that function for why it moved out of the universal auth gate.
 */

const { createClient } = require('@supabase/supabase-js')
const { PLAN_LIVE_ENGINE_COUNT, PLAN_MONTHLY_API_BUDGET_EUR } = require('./_cost')
const { isWalletPlan } = require('./_plans')

const ALLOWED_ORIGINS = [
  'https://app.getbrandgeo.com',
  'http://localhost:5173',   // Vite dev
  'http://localhost:3000',
]

const HOURLY_CEILING_FLOOR = 150  // never go below this even for a 1-prompt free client
const VALID_PLANS = Object.keys(PLAN_LIVE_ENGINE_COUNT)

// ── CORS helpers ───────────────────────────────────────────────────────────────

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
  return {
    'Access-Control-Allow-Origin':  allowed,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  }
}

function preflight(origin) {
  return { statusCode: 204, headers: corsHeaders(origin), body: '' }
}

function err(statusCode, message, origin) {
  console.warn(`[Auth] ${statusCode}: ${message}`)
  return { statusCode, headers: corsHeaders(origin), body: JSON.stringify({ error: message }) }
}

// ── Main auth function ─────────────────────────────────────────────────────────

/**
 * Call at the top of every Netlify function handler.
 *
 * @param {object}  event           — Netlify event object
 * @param {object}  opts
 * @param {boolean} opts.adminOnly  — require admin role (default false)
 * @param {number}  opts.clientId   — if provided, verify user owns this client
 *
 * Returns either:
 *   { response }           — caller MUST immediately return response (error / preflight)
 *   { user, supabase, headers }  — auth passed, proceed
 */
async function requireAuth(event, { adminOnly = false, clientId = null } = {}) {
  const origin = event.headers['origin'] || event.headers['Origin'] || ''

  // ── 1. CORS preflight ──
  if (event.httpMethod === 'OPTIONS') {
    return { response: preflight(origin) }
  }

  // ── 2. Origin check ──
  // Allow empty origin (e.g. server-to-server / curl in dev) only in local dev.
  // In production the browser always sends Origin, so a missing Origin from an
  // unknown caller is suspicious — but we can't 100% block it without breaking
  // some legitimate server-side calls. We log it and continue.
  if (origin && !ALLOWED_ORIGINS.includes(origin)) {
    return { response: err(403, 'Forbidden: origin not allowed', origin) }
  }

  // ── 3. JWT verification ──
  const authHeader = event.headers['authorization'] || event.headers['Authorization'] || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) {
    return { response: err(401, 'Unauthorized: missing token', origin) }
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)

  const { data: { user }, error: userErr } = await supabase.auth.getUser(token)
  if (userErr || !user) {
    return { response: err(401, 'Unauthorized: invalid or expired token', origin) }
  }

  // ── 3b. Banned login (docs/arch/agency-multi-brand.md 4.6) ──
  // agency-admin.js bans a removed staff member or guest for 876000h. Until
  // P4 the default-brand disjunct still grants their old brand, so every
  // authenticated Netlify path refuses a user whose ban has not lapsed,
  // whether or not Supabase itself still accepts the token.
  if (isBannedUser(user)) {
    return { response: err(401, 'Unauthorized: login disabled', origin) }
  }

  // ── 4. Role check ──
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role, client_id')
    .eq('id', user.id)
    .single()

  if (!profile) {
    return { response: err(403, 'Forbidden: no user profile found', origin) }
  }

  if (adminOnly && profile.role !== 'admin') {
    return { response: err(403, 'Forbidden: admin access required', origin) }
  }

  const auth = { user, profile, supabase, headers: corsHeaders(origin) }

  // ── 5. Client access check (ledger row 1, docs/arch/agency-multi-brand.md 5.3) ──
  // Admins may act on any client. Anyone else needs INVARIANT M for the
  // target: the default brand (until P4) or a user_clients row.
  if (clientId !== null && clientId !== undefined) {
    const access = await assertClientAccess(auth, clientId)
    if (!access.ok) return { response: access.response }
  }

  return auth
}

// ── Brand access (docs/arch/agency-multi-brand.md 5.1 and 5.3) ─────────────────

const PG_INT4_MAX = 2147483647

/** A positive int4 from a number or its canonical digit string, else null. */
function parseClientId(v) {
  let n = null
  if (typeof v === 'number') n = v
  else if (typeof v === 'string' && /^[1-9][0-9]*$/.test(v)) n = Number(v)
  return Number.isSafeInteger(n) && n > 0 && n <= PG_INT4_MAX ? n : null
}

/**
 * true when the auth user carries a ban that has not lapsed. GoTrue writes
 * banned_until as an ISO timestamp and clears it (null) when a ban is lifted.
 * A non-empty value that does not parse is read as banned: this field only
 * ever narrows access, so an unreadable value fails closed.
 */
function isBannedUser(user) {
  if (!user) return false
  const v = user.banned_until
  if (v === null || v === undefined || v === '') return false
  const t = Date.parse(String(v))
  if (!Number.isFinite(t)) return true
  return t > Date.now()
}

/**
 * INVARIANT M for one target brand, after requireAuth passed.
 *
 * -> { ok: true } | { ok: false, response }
 *
 * 400 for a target that is not a positive int4. Admin: ok. Disjunct (c), the
 * caller's default brand (user_profiles.client_id), until P4. Otherwise one
 * service-key read of user_clients for (user, target). A read error is a 403,
 * never a fallback; no row is a 403. The 403 body is the one every caller
 * answered before this helper existed: { error: 'Forbidden: client mismatch' }.
 */
async function assertClientAccess(auth, targetClientId) {
  const headers = (auth && auth.headers) || corsHeaders('')
  const deny = (statusCode, message) => {
    console.warn(`[Auth] ${statusCode}: ${message}`)
    return { ok: false, response: { statusCode, headers, body: JSON.stringify({ error: message }) } }
  }
  const target = parseClientId(targetClientId)
  if (target === null) return deny(400, 'Invalid client_id')
  const profile = auth && auth.profile
  const user = auth && auth.user
  if (!profile || !user || !user.id) return deny(403, 'Forbidden: client mismatch')
  if (profile.role === 'admin') return { ok: true }
  if (profile.client_id !== null && profile.client_id !== undefined && String(profile.client_id) === String(target)) {
    return { ok: true }
  }
  const sb = auth.supabase
  if (!sb || typeof sb.from !== 'function') return deny(403, 'Forbidden: client mismatch')
  let res
  try {
    res = await sb.from('user_clients').select('client_id').eq('user_id', user.id).eq('client_id', target).maybeSingle()
  } catch (e) {
    console.error(`[Auth] user_clients read threw for user ${user.id} client ${target}: ${e && e.message ? e.message : e}`)
    return deny(403, 'Forbidden: client mismatch')
  }
  if (!res || res.error) {
    console.error(`[Auth] user_clients read failed for user ${user.id} client ${target}: ${res && res.error ? (res.error.code || res.error.message) : 'no result'}`)
    return deny(403, 'Forbidden: client mismatch')
  }
  if (!res.data) return deny(403, 'Forbidden: client mismatch')
  return { ok: true }
}

/**
 * The account behind one brand: clients.account_id, then accounts.kind.
 * -> { ok: true, accountId, kind } | { ok: false }
 * kind is 'direct' or 'agency'. A brand with no account_id, an account row
 * that is missing, a read error or a throw is { ok: false }: the callers
 * treat an unknown kind as the case that discloses less.
 */
async function readBrandAccount(supabase, clientId) {
  try {
    const c = await supabase.from('clients').select('id, account_id').eq('id', clientId).maybeSingle()
    if (!c || c.error || !c.data || c.data.account_id === null || c.data.account_id === undefined) return { ok: false }
    const a = await supabase.from('accounts').select('id, kind, home_client_id').eq('id', c.data.account_id).maybeSingle()
    if (!a || a.error || !a.data) return { ok: false }
    if (a.data.kind !== 'direct' && a.data.kind !== 'agency') return { ok: false }
    return { ok: true, accountId: a.data.id, kind: a.data.kind, homeClientId: a.data.home_client_id ?? null }
  } catch (e) {
    return { ok: false }
  }
}

// ── Collection rate/cost limiting (SCALE-SPEC.md §2) ────────────────────────────
//
// Replaces the old flat "150 ai_results rows/hr/client" check that used to sit
// inside requireAuth() step 6 above. That check was doing two unrelated jobs
// badly (SCALE-SPEC.md §2's own framing) — cost control and abuse control — with
// a real scoping bug on top: none of the 3 collect-*.js functions ever pass
// `clientId` into requireAuth(), so `clientId ?? profile.client_id` silently
// rate-limited the CALLING USER's own client, not the client the collection was
// actually being run for. For an admin running collection on behalf of a
// different client (the common path today — Constantin runs Force Refresh for
// research/managed clients from his own admin account), the ceiling was being
// checked against the wrong account entirely, and a Growth-tier client's real
// 150-prompt plan would still 429 around prompt 30 regardless, since the old
// limit was a flat number with no notion of plan size.
//
// Deliberately NOT folded back into requireAuth() as an unconditional step:
// requireAuth() is shared by 6+ non-collection endpoints (onboard-client,
// resend-invite, create-portal-session, generate-recommendations,
// suggest-prompts) that never write ai_results rows and have no business being
// budget-gated by a client's collection spend. checkCollectionLimits() is
// instead called explicitly by the 3 collect-*.js functions, AFTER they've
// parsed the request body and confirmed (via their existing manual ownership
// check) which client_id the call is really for — so the checks below are keyed
// to the correct target client, not whoever happens to be authenticated.
//
// Three checks, in cheapest-first order so an already-blocked client doesn't
// pay for two extra queries after the first one already says no:
//   1. Plan-derived hourly ceiling — abuse circuit-breaker only, sized so it
//      never blocks legitimate use: max(150, activePrompts × liveEngineCount).
//   2. Per-client monthly EUR budget — the real cost control, summing
//      ai_results.cost_eur since the start of the current calendar month
//      against PLAN_MONTHLY_API_BUDGET_EUR[plan] (see _cost.js for the
//      derivation of those numbers).
//   3. Platform-wide monthly EUR ceiling — the last line of defence, summing
//      cost_eur across ALL clients for the month against
//      process.env.PLATFORM_MONTHLY_API_BUDGET_EUR (mirrors
//      _prospect_guard.js's existing checkMonthlyBudget()/GLOBAL_HOURLY_LIMIT
//      pattern for the Instant Audit Engine — same shape, applied here to the
//      paying-client collection path, which never had an equivalent).

const PLATFORM_MONTHLY_API_BUDGET_EUR = Number(process.env.PLATFORM_MONTHLY_API_BUDGET_EUR || 12000)

// ── Monthly cost_eur sum, one server-side aggregate ──
//
// History: the original one-shot `.select('cost_eur')` summed only the first
// 1,000 rows (PostgREST's default cap) and read a query error as zero spend,
// so the gate failed OPEN. The 2026-11-08 fix paged the rows instead, which
// was exact but linear in volume (one round trip per 1,000 rows on every
// collect call) and carried a 50 page ceiling that blocked ALL collection
// platform-wide once a month passed 50,000 rows. Both are gone: the sum is now
// one call to public.sum_cost_eur(p_since, p_client_id), a LANGUAGE sql
// function executable by service_role only, from
// db/supabase-sum-cost-eur-rpc-2026-11-08.sql. That migration MUST be applied
// before this file deploys: without the function every call errors and this
// gate blocks all collection, by design. One round trip, no row cap, no
// ceiling.
//
// Do NOT replace this with `.select('cost_eur.sum()')`: PostgREST aggregates
// are disabled on this project (no pgrst.db_aggregates_enabled on the
// authenticator role), so that call errors every time, and the fail-closed
// contract below would turn it into a total collection outage.
//
// clientId null or undefined means the whole platform.
//
// Returns { ok: true, sum } or { ok: false, reason: 'query_error', error }.
// The caller blocks on ok: false with reason 'budget_unverifiable': a budget
// gate that cannot read the spend must not open. A null, missing, empty or
// non-numeric result is an error, never zero.
async function sumCostEur(supabase, { since, clientId = null } = {}) {
  let result
  try {
    result = await supabase.rpc('sum_cost_eur', { p_since: since, p_client_id: clientId ?? null })
  } catch (e) {
    return { ok: false, reason: 'query_error', error: e && e.message ? e.message : String(e) }
  }
  const { data, error } = result || {}
  if (error) return { ok: false, reason: 'query_error', error: error.message || String(error) }
  const numeric = typeof data === 'number' || (typeof data === 'string' && data.trim() !== '')
  const n = numeric ? Number(data) : NaN
  if (!Number.isFinite(n)) return { ok: false, reason: 'query_error', error: `non-numeric result: ${JSON.stringify(data)}` }
  return { ok: true, sum: n }
}

const BUDGET_UNVERIFIABLE_MESSAGE = 'Collection is temporarily unavailable while usage is being verified. Try again shortly.'

function budgetUnverifiable(scope, clientId, res) {
  console.error(`[Auth] ${scope} spend could not be verified for client ${clientId}: ${res.reason}${res.error ? ` (${res.error})` : ''}, blocking`)
  return { blocked: true, reason: 'budget_unverifiable', message: BUDGET_UNVERIFIABLE_MESSAGE }
}

function monthStartIso() {
  const d = new Date()
  d.setDate(1)
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

/**
 * checkCollectionLimits(supabase, clientId) -> Promise<{ blocked, reason?, message?, detail? }>
 *
 * clientId: the CONFIRMED target client for this collection call (from the
 * request body, after the caller's own ownership check has already passed —
 * this function does not re-verify ownership, only spend/volume).
 *
 * options.platformSpent: optional. A caller that gates many clients in one
 * invocation (schedule-collections) computes the platform sum ONCE with
 * sumCostEur(supabase, { since: monthStartIso() }) and passes the number here,
 * so the platform query is not repeated per client. Only a finite number is
 * accepted; anything else falls back to querying, so a bad value can never
 * open the gate.
 */
async function checkCollectionLimits(supabase, clientId, { platformSpent: suppliedPlatformSpent } = {}) {
  if (!clientId) return { blocked: false }

  const { data: client } = await supabase
    .from('clients')
    .select('plan')
    .eq('id', clientId)
    .single()

  // Same fallback convention already established in clientContext.tsx (#104)
  // for a client with missing/unrecognized plan data.
  const plan = client && VALID_PLANS.includes(client.plan) ? client.plan : 'essentials'

  // ── 1. Plan-derived hourly ceiling (abuse circuit-breaker) ──
  const { count: activePromptCount } = await supabase
    .from('prompts')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', clientId)
    .eq('is_active', true)

  const hourlyCeiling = Math.max(
    HOURLY_CEILING_FLOOR,
    (activePromptCount || 0) * PLAN_LIVE_ENGINE_COUNT[plan],
  )

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const { count: hourlyCount } = await supabase
    .from('ai_results')
    .select('*', { count: 'exact', head: true })
    .eq('client_id', clientId)
    .gte('checked_at', hourAgo)

  if (hourlyCount !== null && hourlyCount >= hourlyCeiling) {
    console.warn(`[Auth] Hourly ceiling hit: client ${clientId} (${plan}) has ${hourlyCount} rows in last hour, ceiling ${hourlyCeiling}`)
    return {
      blocked: true,
      reason: 'hourly_ceiling',
      message: `Rate limit exceeded: max ${hourlyCeiling} LLM calls/hour for this plan. Try again later.`,
    }
  }

  // ── 2. Per-client monthly EUR budget ──
  // Not for a wallet account: wallet_enqueue_run() checks its balance and its own
  // cost ceiling. The hourly and platform ceilings still apply to it.
  const monthStart = monthStartIso()
  const clientSum = isWalletPlan(plan) ? { ok: true, sum: 0 } : await sumCostEur(supabase, { since: monthStart, clientId })
  if (!clientSum.ok) return budgetUnverifiable('client', clientId, clientSum)

  const clientSpent = clientSum.sum
  // FAIL CLOSED ON AN UNMAPPED PLAN. Without the fallback this lookup returns
  // undefined, `clientSpent >= undefined` is false (the comparison coerces to
  // NaN), and the plan collects with NO SPEND CAP AT ALL. The only remaining
  // limit would be the hourly ceiling above, which bounds row count and not
  // euros. It would also throw one line further down, where clientBudget.toFixed
  // builds the customer-facing message.
  //
  // REACHABILITY, stated precisely so this is not mistaken for a data-integrity
  // bug: `plan` is already coerced to 'essentials' at the top of this function
  // for anything outside VALID_PLANS, and VALID_PLANS derives from _cost.js's
  // PLAN_LIVE_ENGINES. So a corrupt or unknown clients.plan value CANNOT reach
  // here unmapped. The one way in is a plan present in PLAN_LIVE_ENGINES but
  // absent from PLAN_MONTHLY_API_BUDGET_EUR: two maps in the same file, keyed
  // independently, with nothing coupling them. That is a developer adding a tier
  // to one and not the other, which is exactly what shipping `radar` on
  // 2026-07-31 could have done.
  //
  // THE FALLBACK IS `free`, NOT ZERO, DELIBERATELY. Zero would block collection
  // outright for a plan whose only fault is a missing map entry, turning a
  // config omission into a customer-visible outage on a paid tier. The free
  // budget degrades the tier loudly (the customer hits a budget message quickly
  // and support hears about it) without breaking it, and it is the most
  // restrictive real budget on the ladder, so it cannot be more permissive than
  // whatever the correct entry would have been.
  // FAILS CLOSED for a plan this map does not know. Without the fallback the
  // lookup returns undefined, `clientSpent >= undefined` is false, and the
  // client has NO spend cap at all: the only remaining limit is the 150
  // rows/hour rate ceiling, which is roughly EUR 7,900 a month.
  //
  // Reachable by omission, not by attack. PLAN_ENGINES and this map are keyed
  // independently and nothing couples them, so adding a tier to one and
  // forgetting the other uncaps it. That is not hypothetical: the radar tier
  // was added to both on 2026-07-31 and would have shipped uncapped had the
  // second edit been missed.
  //
  // The fallback is `free`, not 0, deliberately. Zero blocks collection
  // outright for a plan that is merely missing from a map, turning a config
  // omission into an outage for a paying customer. The free budget degrades
  // the tier loudly without breaking it, and the warn below names the plan.
  const clientBudget = PLAN_MONTHLY_API_BUDGET_EUR[plan] ?? PLAN_MONTHLY_API_BUDGET_EUR.free

  if (clientSpent >= clientBudget) {
    console.warn(`[Auth] Monthly budget hit: client ${clientId} (${plan}) spent EUR ${clientSpent.toFixed(4)} of EUR ${clientBudget}`)
    return {
      blocked: true,
      reason: 'monthly_budget',
      message: `Monthly API budget exceeded for this plan (EUR ${clientSpent.toFixed(2)} of EUR ${clientBudget.toFixed(2)}). Contact support to raise this limit.`,
    }
  }

  // ── 3. Platform-wide monthly EUR ceiling ──
  let platformSpent
  if (typeof suppliedPlatformSpent === 'number' && Number.isFinite(suppliedPlatformSpent)) {
    platformSpent = suppliedPlatformSpent
  } else {
    const platformSum = await sumCostEur(supabase, { since: monthStart, clientId: null })
    if (!platformSum.ok) return budgetUnverifiable('platform', clientId, platformSum)
    platformSpent = platformSum.sum
  }

  if (platformSpent >= PLATFORM_MONTHLY_API_BUDGET_EUR) {
    console.error(`[Auth] PLATFORM-WIDE monthly budget hit: EUR ${platformSpent.toFixed(2)} of EUR ${PLATFORM_MONTHLY_API_BUDGET_EUR} — blocking client ${clientId}`)
    return {
      blocked: true,
      reason: 'platform_budget',
      message: 'Collection is temporarily paused platform-wide (monthly API budget reached). Try again later.',
    }
  }

  return { blocked: false, detail: { plan, hourlyCeiling, hourlyCount: hourlyCount || 0, clientSpent, clientBudget, platformSpent } }
}

module.exports = {
  requireAuth, corsHeaders, ALLOWED_ORIGINS, checkCollectionLimits, sumCostEur, monthStartIso,
  assertClientAccess, isBannedUser, parseClientId, readBrandAccount,
}
