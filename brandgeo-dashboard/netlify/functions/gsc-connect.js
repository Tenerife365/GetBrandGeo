/**
 * gsc-connect.js - Search Console connection management, Route A
 * (docs/arch/hybrid-truth-engine.md 3.1, 5.1; build plan stage 4).
 *
 * POST { action, client_id, ... }
 *   status           any user with access to the client: connection state,
 *                    whether the plan allows the module (D1), and the
 *                    service-account email to add as a Restricted user.
 *   list_properties  admin only: properties the service account can read.
 *   connect          admin only: { property, override_domain_check? }
 *   disconnect       admin only: marks the connection revoked; data is kept (D7).
 *
 * WHY connect IS ADMIN ONLY. Route A uses ONE service account that can read
 * every property any client has granted it. A viewer allowed to connect could
 * attach another client's property to their own brand and read its data. So in
 * release one an admin connects, the property must match the client's website
 * unless the admin overrides it, the service account must already see it, and
 * the database refuses a property already active on another client.
 * Route B (per-client OAuth) will let a client connect a property they prove
 * they own; it lands after Google's verification.
 */

const { createClient } = require('@supabase/supabase-js')
const { requireAuth } = require('./_auth')
const { getServiceAccountToken, parseServiceAccountKey, listSites } = require('./_gsc_client')
const { GSC_MIN_PLAN, gscAllowedFor } = require('./_gsc_plan')

const SAFE_COLUMNS = 'id, client_id, property, auth_method, status, last_error, backfill_from, synced_through, last_sync_at, created_at'
const PROPERTY_RE = /^(sc-domain:[a-z0-9.-]{3,253}|https?:\/\/[^\s/?#]{3,253}\/(?:[^\s?#]*\/)?)$/i

function reply(headers, statusCode, payload) {
  return { statusCode, headers, body: JSON.stringify(payload) }
}

function hostOfProperty(property) {
  if (property.toLowerCase().startsWith('sc-domain:')) return property.slice(10).toLowerCase()
  try { return new URL(property).hostname.toLowerCase().replace(/^www\./, '') } catch (_) { return null }
}

function hostOfWebsite(website) {
  if (typeof website !== 'string' || !website.trim()) return null
  const s = /^https?:\/\//i.test(website.trim()) ? website.trim() : `https://${website.trim()}`
  try { return new URL(s).hostname.toLowerCase().replace(/^www\./, '') } catch (_) { return null }
}

/** true when the property's host is the website's host or a subdomain of it (or the reverse). */
function propertyMatchesWebsite(property, website) {
  const a = hostOfProperty(property)
  const b = hostOfWebsite(website)
  if (!a || !b) return false
  return a === b || a.endsWith('.' + b) || b.endsWith('.' + a)
}

async function readKey(db) {
  const { data, error } = await db.rpc('gsc_service_account_key')
  if (error || !data) return null
  return data
}

async function run(event, deps = {}) {
  let body
  try { body = JSON.parse(event.body || '{}') } catch (_) { body = null }
  const action = body && typeof body.action === 'string' ? body.action : ''
  const adminActions = ['list_properties', 'connect', 'disconnect']
  const clientId = body ? body.client_id : null

  if (event.httpMethod !== 'OPTIONS' && (!body || !['status', ...adminActions].includes(action))) {
    return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'invalid_action' }) }
  }
  const needsClient = action !== 'list_properties'
  const auth = await requireAuth(event, {
    adminOnly: adminActions.includes(action),
    clientId: needsClient ? clientId : null,
  })
  if (auth.response) return auth.response
  const headers = auth.headers
  if (needsClient && (clientId === null || clientId === undefined)) return reply(headers, 400, { error: 'client_id required' })

  const db = deps.db || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const fetchImpl = deps.fetchImpl || fetch

  if (action === 'list_properties') {
    const raw = await readKey(db)
    if (!raw) return reply(headers, 503, { error: 'not_configured' })
    try {
      const token = await getServiceAccountToken(raw, { fetchImpl })
      const sites = await listSites({ token, fetchImpl })
      return reply(headers, 200, { properties: sites })
    } catch (e) {
      return reply(headers, 502, { error: (e && e.code) || 'google_error' })
    }
  }

  const { data: client, error: cErr } = await db.from('clients').select('id, plan, brand_website').eq('id', clientId).maybeSingle()
  if (cErr) return reply(headers, 500, { error: 'client_read_failed' })
  if (!client) return reply(headers, 404, { error: 'client_not_found' })
  const allowed = gscAllowedFor(client.plan)

  if (action === 'status') {
    const { data: conn, error } = await db.from('gsc_connections').select(SAFE_COLUMNS)
      .eq('client_id', client.id).neq('status', 'revoked').maybeSingle()
    if (error) return reply(headers, 500, { error: 'connection_read_failed' })
    let email = null
    if (allowed) {
      const raw = await readKey(db)
      if (raw) { try { email = parseServiceAccountKey(raw).client_email } catch (_) { email = null } }
    }
    return reply(headers, 200, { allowed, min_plan: GSC_MIN_PLAN, connection: conn || null, service_account_email: email })
  }

  if (action === 'disconnect') {
    const { error } = await db.from('gsc_connections').update({ status: 'revoked' })
      .eq('client_id', client.id).neq('status', 'revoked')
    if (error) return reply(headers, 500, { error: 'disconnect_failed' })
    return reply(headers, 200, { ok: true })
  }

  // connect
  if (!allowed) return reply(headers, 403, { error: 'plan_required', min_plan: GSC_MIN_PLAN })
  const property = typeof body.property === 'string' ? body.property.trim() : ''
  if (!PROPERTY_RE.test(property)) return reply(headers, 400, { error: 'invalid_property' })
  if (body.override_domain_check !== true && !propertyMatchesWebsite(property, client.brand_website)) {
    return reply(headers, 409, { error: 'property_domain_mismatch' })
  }
  const raw = await readKey(db)
  if (!raw) return reply(headers, 503, { error: 'not_configured' })
  let sites
  try {
    const token = await getServiceAccountToken(raw, { fetchImpl })
    sites = await listSites({ token, fetchImpl })
  } catch (e) {
    return reply(headers, 502, { error: (e && e.code) || 'google_error' })
  }
  const seen = sites.find((s) => s.siteUrl.toLowerCase() === property.toLowerCase() && s.permissionLevel && s.permissionLevel !== 'siteUnverifiedUser')
  if (!seen) return reply(headers, 409, { error: 'property_not_shared' })

  const { data: created, error: iErr } = await db.from('gsc_connections').insert({
    client_id: client.id, property: seen.siteUrl, auth_method: 'service_account', status: 'pending',
    created_by: auth.user && auth.user.id ? auth.user.id : null,
  }).select(SAFE_COLUMNS).maybeSingle()
  if (iErr) {
    if (iErr.code === '23505') return reply(headers, 409, { error: 'already_connected' })
    return reply(headers, 500, { error: 'connect_failed' })
  }

  // Start the first sync now; the daily cron covers it if this call is lost.
  try {
    const trigger = deps.triggerSync || (async (id) => {
      const base = process.env.URL || 'https://app.getbrandgeo.com'
      await fetch(`${base}/.netlify/functions/gsc-sync-background`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY || '' },
        body: JSON.stringify({ connection_ids: [id] }),
      })
    })
    if (created && created.id) await trigger(created.id)
  } catch (e) {
    console.error('[gsc-connect] first sync trigger failed')
  }
  return reply(headers, 200, { connection: created })
}

exports.handler = (event) => run(event)
exports._run = run
exports.propertyMatchesWebsite = propertyMatchesWebsite
