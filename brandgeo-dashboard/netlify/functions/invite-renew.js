/**
 * invite-renew.js -- POST, public, no JWT. The "Email me a new link" button of
 * /invite, shown when an invite link has expired or was replaced by a newer one.
 *
 * POST { token }   the token of the old link
 *   -> 200 { ok: true, sent: true }    a new link went to the STORED address
 *   -> 200 { ok: true, sent: false }   this link still works, nothing was sent
 *   -> 400 bad_request, 404 invalid, 410 used, 429 rate_limited,
 *      503 unavailable  (all as { ok: false, code })
 *   -> 403 { error } foreign Origin; 405 not POST
 *
 * The request never names an address and the answer never shows one: holding an
 * old link only lets someone send the invited person another copy. Links we
 * revoked on purpose ('revoked', 'send_failed') renew nothing.
 *
 * Kill switch: INVITE_REDEEM_DISABLED=1, the same one that stops /invite.
 * Logs: link id and user uuid only.
 */

const { createClient } = require('@supabase/supabase-js')
const { corsHeaders, ALLOWED_ORIGINS } = require('./_auth')
const { hashIp } = require('./_prospect_guard')
const { INVITE_TOKEN_RE, hashInviteToken, isAccepted, deliverInvite } = require('./_invite_link')

const LIMITS = { ip: 10, ipWindow: 3600, user: 3, userWindow: 86400 }
const tag = (error) => String((error && (error.code || error.status)) || 'n/a')

async function handle(event, { supabase = null, now = () => new Date(), deliver = deliverInvite } = {}) {
  const hdrs = event.headers || {}
  const origin = hdrs['origin'] || hdrs['Origin'] || ''
  const headers = Object.assign({}, corsHeaders(origin), {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  })
  const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) })
  const fail = (statusCode, code) => reply(statusCode, { ok: false, code })

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' }
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: 'Method Not Allowed' }
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply(403, { error: 'Forbidden: origin not allowed' })

  let body
  try { body = JSON.parse(event.body || '') } catch { return fail(400, 'bad_request') }
  const token = body && typeof body === 'object' ? body.token : null
  if (typeof token !== 'string' || !INVITE_TOKEN_RE.test(token)) return fail(400, 'bad_request')
  if (process.env.INVITE_REDEEM_DISABLED === '1') return fail(503, 'unavailable')

  const db = supabase || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  // 'ok' | 'limited' | 'error'
  const rate = async (key, limit, seconds) => {
    try {
      const { data, error } = await db.rpc('affiliate_rate_check', { p_key: key, p_limit: limit, p_window_seconds: seconds })
      if (error) { console.error(`[invite-renew] rate check failed (${tag(error)})`); return 'error' }
      return data === false ? 'limited' : 'ok'
    } catch (e) {
      console.error('[invite-renew] rate check threw')
      return 'error'
    }
  }

  try {
    if (await rate(`invite-renew:ip:${hashIp(event)}`, LIMITS.ip, LIMITS.ipWindow) === 'limited') return fail(429, 'rate_limited')

    const found = await db.from('client_invite_links')
      .select('id, user_id, client_id, expires_at, revoked_at, revoked_reason, accepted_at')
      .eq('token_hash', hashInviteToken(token)).maybeSingle()
    if (found.error) { console.error(`[invite-renew] link lookup failed (${tag(found.error)})`); return fail(503, 'unavailable') }
    const row = found.data
    if (!row) { console.log('[invite-renew] unknown token'); return fail(404, 'invalid') }
    const log = (outcome) => console.log(`[invite-renew] link ${row.id} user ${row.user_id}: ${outcome}`)

    if (row.revoked_at && row.revoked_reason !== 'superseded') { log('revoked'); return fail(404, 'invalid') }
    if (row.accepted_at) { log('used'); return fail(410, 'used') }
    if (!row.revoked_at && now().getTime() < Date.parse(row.expires_at || '')) { log('still valid'); return reply(200, { ok: true, sent: false }) }

    // An older link must not undo a withdrawal: the newest link that was sent decides.
    const links = await db.from('client_invite_links').select('id, revoked_reason')
      .eq('user_id', row.user_id).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(20)
    if (links.error) { log(`links read failed (${tag(links.error)})`); return fail(503, 'unavailable') }
    const newest = (links.data || []).find((l) => l.revoked_reason !== 'send_failed')
    if (newest && newest.revoked_reason === 'revoked') { log('withdrawn'); return fail(404, 'invalid') }

    const got = await db.auth.admin.getUserById(row.user_id)
    if (got.error && got.error.status !== 404 && !/not.?found/i.test(String(got.error.message || ''))) {
      log(`user read failed (${tag(got.error)})`)
      return fail(503, 'unavailable')
    }
    const user = got.data && got.data.user
    if (!user || !user.email) { log('user gone'); return fail(404, 'invalid') }
    if (Date.parse(user.banned_until || '') > now().getTime()) { log('login closed'); return fail(404, 'invalid') }

    const prof = await db.from('user_profiles').select('id, client_id, role').eq('id', user.id).maybeSingle()
    if (prof.error) { log(`profile read failed (${tag(prof.error)})`); return fail(503, 'unavailable') }
    const profile = prof.data
    if (!profile || profile.role !== 'viewer' || String(profile.client_id) !== String(row.client_id)) { log('profile mismatch'); return fail(404, 'invalid') }
    if (isAccepted(user)) { log('used'); return fail(410, 'used') }

    const client = await db.from('clients').select('id, name').eq('id', row.client_id).maybeSingle()
    if (client.error || !client.data) { log(`client read failed (${tag(client.error)})`); return fail(503, 'unavailable') }

    // This one fails closed: it is what stops an old link from filling an inbox.
    const perUser = await rate(`invite-renew:user:${user.id}`, LIMITS.user, LIMITS.userWindow)
    if (perUser === 'limited') { log('rate limited'); return fail(429, 'rate_limited') }
    if (perUser === 'error') return fail(503, 'unavailable')

    const res = await deliver(db, {
      user, role: 'viewer', clientId: client.data.id, clientName: client.data.name,
      source: 'invite-renew', actor: null, delivery: 'email', rotate: false, restoreOnFailure: true, now,
    })
    if (res && res.ok) { log(`renewed (${res.channel})`); return reply(200, { ok: true, sent: true }) }
    const code = res && res.code
    log(`not renewed (${code || 'n/a'})`)
    if (code === 'already_accepted') return fail(410, 'used')
    if (code === 'email_rate_limited') return fail(429, 'rate_limited')
    return fail(503, 'unavailable')
  } catch (e) {
    console.error('[invite-renew] threw')
    return fail(503, 'unavailable')
  }
}

exports.handler = (event) => handle(event)
exports.handle = handle
