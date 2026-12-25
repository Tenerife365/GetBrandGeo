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
 * each account has a daily and a monthly cap, on top of the monthly budget
 * audit-domain.js checks. The row that uses up the cap is written BEFORE it is
 * counted and before anything is paid, so requests sent together cannot pass it.
 * The caller is written to
 * prospect_audits.requester_ip_hash as a hash of the account, never of a person.
 * A report on the same website stays the same report for 7 days.
 *
 * ENV: INTERNAL_AUDIT_KEY (without it no report starts).
 */
const { requireAuth, assertClientAccess } = require('./_auth')
const { isPlausibleDomain, normalizeDomain, hashRequester, generateToken, isStaleAudit } = require('./_prospect_guard')
const { estimateAuditCost, FULL_ENGINES } = require('./_prospect_engines')

// The agency pilot includes 5 reports in 90 days (founder, 2026-12-25). Two in a
// calendar month always leave room for those 5.
const PER_DAY = 2
const PER_MONTH = 2
const ADMIN_PER_DAY = 40
const REUSE_MS = 7 * 86_400_000
const QUESTIONS = 6              // what a full audit asks, for the cost written on the reserved row
const TRIGGER_MS = 20_000        // netlify.toml gives this function 26 s

const NOT_NOW = 'Reports are not available right now. Please try again later.'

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

/** Rows of this requester since `sinceMs` that hold a report or are still making one. */
async function liveRows(supabase, hash, sinceMs, nowMs) {
  const { data, error } = await supabase
    .from('prospect_audits').select('id, token, domain, status, created_at')
    .eq('requester_ip_hash', hash).eq('depth', 'full').neq('status', 'error')
    .gte('created_at', new Date(sinceMs).toISOString())
    .order('id', { ascending: false }).limit(1000)
  if (error || !Array.isArray(data)) throw new Error(`prospect_audits read: ${error ? error.message : 'no rows'}`)
  return data.filter((r) => !isStaleAudit(r, nowMs))
}

const windowStart = (nowMs) => {
  const d = new Date(nowMs)
  return Math.min(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1), nowMs - REUSE_MS)
}

function quotaOf(who, rows, nowMs) {
  const d = new Date(nowMs)
  const month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
  const since = (ms) => rows.filter((r) => Date.parse(r.created_at) >= ms).length
  const today = who.perDay - since(nowMs - 86_400_000)
  return { today, month: who.perMonth === null ? today : who.perMonth - since(month) }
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

    if (body && body.action === 'status') {
      const q = quotaOf(who, await liveRows(supabase, hash, windowStart(now), now), now)
      return reply(auth, 200, { left_today: Math.max(0, q.today), left_month: Math.max(0, q.month) })
    }
    if (!body || body.action !== 'start') return reply(auth, 400, { error: 'Unknown action' })

    const domain = normalizeDomain(body.domain || '')
    if (!isPlausibleDomain(domain)) return reply(auth, 400, { error: 'Enter a website, for example example.com' })

    const reused = (r) => reply(auth, 200, { token: r.token, status: r.status === 'ready' ? 'ready' : 'collecting', reused: true })
    const same = (rows) => rows.find((r) => r.domain === domain && now - Date.parse(r.created_at) < REUSE_MS)
    const before = same(await liveRows(supabase, hash, windowStart(now), now))
    if (before) return reused(before)

    if (!process.env.INTERNAL_AUDIT_KEY) {
      console.error('[ProspectReport] INTERNAL_AUDIT_KEY is not set')
      return reply(auth, 503, { error: NOT_NOW })
    }

    // 1. Take the place. 2. Count, this row included. 3. Pay.
    const nowIso = new Date(now).toISOString()
    const { data: mine, error: insErr } = await supabase.from('prospect_audits').insert([{
      token: generateToken(), domain, depth: 'full', status: 'generating_prompts', created_via: 'internal', unlocked: true,
      engines_used: FULL_ENGINES, estimated_cost_eur: estimateAuditCost(FULL_ENGINES, QUESTIONS),
      requester_ip_hash: hash, created_at: nowIso, updated_at: nowIso,
    }]).select('id, token').single()
    if (insErr || !mine) throw new Error(`prospect_audits insert: ${insErr ? insErr.message : 'no row'}`)
    // Nothing was paid for this row: it leaves the caps and the budget again.
    const release = async (why) => {
      const { error } = await supabase.from('prospect_audits')
        .update({ status: 'error', error_message: why, estimated_cost_eur: 0, updated_at: new Date().toISOString() })
        .eq('id', mine.id).eq('status', 'generating_prompts')
      if (error) console.error('[ProspectReport] row not released:', error.message)
    }

    let rows
    try { rows = await liveRows(supabase, hash, windowStart(now), now) } catch (e) { await release('count failed'); throw e }
    // The oldest one: a younger twin is about to give up its own row as well.
    const twin = same(rows.filter((r) => r.id < mine.id).reverse())
    if (twin) { await release('duplicate request'); return reused(twin) }
    // A younger twin gives its own row up, so it must not use this caller's place.
    const quota = quotaOf(who, rows.filter((r) => !(r.domain === domain && r.id > mine.id)), now)
    if (quota.today < 0 || quota.month < 0) {
      await release('over the cap')
      return reply(auth, 429, { error: quota.month < 0
        ? 'You have used the prospect reports for this month.'
        : 'You have used the prospect reports for today. Try again tomorrow.' })
    }

    const base = process.env.URL || 'https://app.getbrandgeo.com'
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), Math.max(1000, TRIGGER_MS - (Date.now() - now)))
    try {
      const res = await fetch(`${base}/.netlify/functions/audit-domain`, {
        method: 'POST',
        signal: stop.signal,
        headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY },
        body: JSON.stringify({ domain, depth: 'full', requester: hash, audit_id: mine.id }),
      })
      if (!res.ok) {
        console.error(`[ProspectReport] audit-domain answered ${res.status}`)
        await release(`audit-domain ${res.status}`)
        return reply(auth, res.status === 429 ? 429 : 502, { error: NOT_NOW })
      }
    } catch (e) {
      // Slow, not lost: audit-domain goes on by itself and fills this row. If it
      // never does, the row counts as failed after a while (isStaleAudit).
      console.warn('[ProspectReport] no answer from audit-domain yet:', e.message)
    } finally { clearTimeout(timer) }
    return reply(auth, 200, { token: mine.token, status: 'collecting', reused: false })
  } catch (e) {
    console.error('[ProspectReport]', e.message)
    return reply(auth, 500, { error: 'Something went wrong. Please try again.' })
  }
}

exports.LIMITS = { PER_DAY, PER_MONTH, ADMIN_PER_DAY }
