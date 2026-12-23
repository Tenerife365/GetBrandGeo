/**
 * prospect-report.js - the "Prospect PDF" of an agency: one full audit of a
 * brand the agency wants to win. Signed-in callers only, unlike the public
 * audit functions it builds on.
 *
 * POST { action: 'status' }                 -> { left_today, left_month }
 * POST { action: 'start', domain }          -> { token, status, reused }
 * POST { action: 'downloaded', kind, client_id? } -> { ok }   agency_pdf_downloaded
 *
 * Who: an admin, or an owner or manager of an agency account. 'downloaded' is
 * open to every signed-in login, because the client report uses it too.
 *
 * Cost: a full audit is about EUR 1.20 of engine calls (estimateAuditCost), so
 * each account has a daily and a monthly cap, on top of the monthly budget and
 * the hourly limit audit-domain.js already checks. The caller is written to
 * prospect_audits.requester_ip_hash as a hash of the account, never of a person.
 * A report on the same website stays the same report for 7 days.
 *
 * ENV: INTERNAL_AUDIT_KEY (without it no report starts).
 */
const { requireAuth, assertClientAccess } = require('./_auth')
const { isPlausibleDomain, normalizeDomain, hashRequester } = require('./_prospect_guard')

const PER_DAY = 5
const PER_MONTH = 20
const ADMIN_PER_DAY = 40
const REUSE_MS = 7 * 86_400_000
const RUNNING_MS = 10 * 60_000   // a run older than this without a result is not coming back

const reply = (auth, statusCode, body) => ({ statusCode, headers: auth.headers, body: JSON.stringify(body) })

/** { key, perDay, perMonth, homeClientId } or null when the login may not make reports. */
async function requesterOf(auth) {
  if (auth.profile.role === 'admin') {
    return { key: 'admin', perDay: ADMIN_PER_DAY, perMonth: null, homeClientId: null }
  }
  const { data: member, error } = await auth.supabase
    .from('account_members').select('account_id, role').eq('user_id', auth.user.id)
  if (error) throw new Error(`account_members read: ${error.message}`)
  const ids = (member || []).filter((r) => r.role === 'owner' || r.role === 'manager').map((r) => r.account_id)
  if (!ids.length) return null
  const { data: accounts, error: aErr } = await auth.supabase
    .from('accounts').select('id, kind, home_client_id').in('id', ids).eq('kind', 'agency').limit(1)
  if (aErr) throw new Error(`accounts read: ${aErr.message}`)
  const account = accounts && accounts[0]
  if (!account) return null
  return { key: `account:${account.id}`, perDay: PER_DAY, perMonth: PER_MONTH, homeClientId: account.home_client_id ?? null }
}

/** Reports of this requester that cost something since `sinceIso`. */
async function countSince(supabase, hash, sinceIso) {
  const { count, error } = await supabase
    .from('prospect_audits').select('id', { count: 'exact', head: true })
    .eq('requester_ip_hash', hash).eq('depth', 'full').neq('status', 'error').gte('created_at', sinceIso)
  if (error || count === null || count === undefined) throw new Error(`prospect_audits count: ${error ? error.message : 'no count'}`)
  return count
}

async function quotaOf(supabase, who, hash, nowMs) {
  const month = new Date(nowMs)
  const monthStart = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1)).toISOString()
  const day = await countSince(supabase, hash, new Date(nowMs - 86_400_000).toISOString())
  const left_today = Math.max(0, who.perDay - day)
  if (who.perMonth === null) return { left_today, left_month: left_today }
  const used = await countSince(supabase, hash, monthStart)
  return { left_today, left_month: Math.max(0, who.perMonth - used) }
}

exports.handler = async (event) => {
  const auth = await requireAuth(event)
  if (auth.response) return auth.response
  if (event.httpMethod !== 'POST') return reply(auth, 405, { error: 'Method Not Allowed' })

  let body
  try { body = JSON.parse(event.body || '{}') } catch { return reply(auth, 400, { error: 'Invalid JSON' }) }
  const { supabase } = auth

  try {
    const who = await requesterOf(auth)

    if (body && body.action === 'downloaded') {
      const clientId = body.kind === 'client' ? body.client_id : (who && who.homeClientId) || auth.profile.client_id
      // An admin has no brand of their own: nothing to count a prospect report under.
      if (!clientId) return reply(auth, 200, { ok: true })
      const access = await assertClientAccess(auth, clientId)
      if (!access.ok) return access.response
      const { error } = await supabase.from('client_events').insert({
        client_id: clientId, actor: auth.user.id, type: 'agency_pdf_downloaded',
        meta: { kind: body.kind === 'client' ? 'client' : 'prospect' },
      })
      // The type needs db/supabase-client-events-pdf-2026-12-24.sql.
      if (error) console.error('[ProspectReport] event not written:', error.message)
      return reply(auth, 200, { ok: true })
    }

    if (!who) return reply(auth, 403, { error: 'Prospect PDFs are part of agency accounts.' })
    const hash = hashRequester(who.key)
    const now = Date.now()

    if (body && body.action === 'status') return reply(auth, 200, await quotaOf(supabase, who, hash, now))
    if (!body || body.action !== 'start') return reply(auth, 400, { error: 'Unknown action' })

    const domain = normalizeDomain(body.domain || '')
    if (!isPlausibleDomain(domain)) return reply(auth, 400, { error: 'Enter a website, for example example.com' })

    const { data: earlier, error: readErr } = await supabase
      .from('prospect_audits').select('token, status, created_at')
      .eq('requester_ip_hash', hash).eq('depth', 'full').eq('domain', domain).neq('status', 'error')
      .gte('created_at', new Date(now - REUSE_MS).toISOString())
      .order('created_at', { ascending: false }).limit(1)
    if (readErr) throw new Error(`prospect_audits read: ${readErr.message}`)
    const last = earlier && earlier[0]
    if (last && (last.status === 'ready' || now - Date.parse(last.created_at) < RUNNING_MS)) {
      return reply(auth, 200, { token: last.token, status: last.status === 'ready' ? 'ready' : 'collecting', reused: true })
    }

    const quota = await quotaOf(supabase, who, hash, now)
    if (quota.left_today <= 0) return reply(auth, 429, { error: 'You have used the prospect reports for today. Try again tomorrow.' })
    if (quota.left_month <= 0) return reply(auth, 429, { error: 'You have used the prospect reports for this month.' })

    if (!process.env.INTERNAL_AUDIT_KEY) {
      console.error('[ProspectReport] INTERNAL_AUDIT_KEY is not set')
      return reply(auth, 503, { error: 'Reports are not available right now. Please try again later.' })
    }
    const base = process.env.URL || 'https://app.getbrandgeo.com'
    const res = await fetch(`${base}/.netlify/functions/audit-domain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY },
      body: JSON.stringify({ domain, depth: 'full', requester: hash }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.token) {
      console.error(`[ProspectReport] audit-domain answered ${res.status}`)
      return reply(auth, res.status === 429 ? 429 : 502, { error: 'The report could not start. Please try again in a few minutes.' })
    }
    return reply(auth, 200, { token: data.token, status: 'collecting', reused: false })
  } catch (e) {
    console.error('[ProspectReport]', e.message)
    return reply(auth, 500, { error: 'Something went wrong. Please try again.' })
  }
}

exports.LIMITS = { PER_DAY, PER_MONTH, ADMIN_PER_DAY }
