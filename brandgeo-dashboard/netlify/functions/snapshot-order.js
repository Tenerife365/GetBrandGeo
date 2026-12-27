/**
 * snapshot-order.js - a paid GEO snapshot starts here. Server to server: the
 * shop (AiSaasRadar) calls it after its own payment is confirmed. Never call it
 * from a browser, and never before the money is in.
 *
 * POST, header X-Snapshot-Key: SNAPSHOT_ORDER_KEY
 *   { action: 'start', order_id, domain, email }  -> { status, report_url? }
 *   { action: 'status', order_id }                -> { status, report_url? }
 * status: 'running' | 'ready' | 'review' | 'failed'. report_url only with 'ready'.
 * 'review': we read it first, because the homepage could not be read.
 * The same order_id is the same snapshot: calling twice starts and costs one. A
 * failed one starts again on the next 'start'.
 *
 * The order id is stored as a hash in prospect_audits.requester_ip_hash.
 * ENV: SNAPSHOT_ORDER_KEY and INTERNAL_AUDIT_KEY. Without them: 503.
 */
const { createClient } = require('@supabase/supabase-js')
const { isPlausibleDomain, normalizeDomain, hashRequester, generateToken, isStaleAudit } = require('./_prospect_guard')
const { ENGINES, COST_EUR, ORDERS_PER_DAY, sameKey, shortOf, reportUrl } = require('./_snapshot')
const { recordAdminEvent } = require('./_admin_notify')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ORDER_RE = /^[A-Za-z0-9_-]{6,120}$/
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) })

const stateOf = (row) => {
  if (row.status === 'error' || isStaleAudit(row)) return 'failed'
  if (row.status !== 'ready') return 'running'
  if (shortOf(row.engine_results).length) return 'failed'
  return row.low_confidence ? 'review' : 'ready'
}
const answer = (row) => {
  const status = stateOf(row)
  return reply(200, { status, ...(status === 'ready' ? { report_url: reportUrl(row.token) } : {}) })
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method Not Allowed' })
  if (!process.env.SNAPSHOT_ORDER_KEY || !process.env.INTERNAL_AUDIT_KEY) {
    console.error('[SnapshotOrder] a key is not set, refusing')
    return reply(503, { error: 'not configured' })
  }
  const h = event.headers || {}
  if (!sameKey(h['x-snapshot-key'] || h['X-Snapshot-Key'], process.env.SNAPSHOT_ORDER_KEY)) return reply(401, { error: 'unauthorized' })

  let body
  try { body = JSON.parse(event.body || '{}') } catch { return reply(400, { error: 'Invalid JSON' }) }
  if (!body || !ORDER_RE.test(String(body.order_id || ''))) return reply(400, { error: 'order_id is missing or not valid' })
  const hash = hashRequester(`snapshot:${body.order_id}`)
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)

  try {
    const ofOrder = async () => {
      const { data, error } = await db.from('prospect_audits').select('*').eq('requester_ip_hash', hash).order('id', { ascending: true }).limit(20)
      if (error || !Array.isArray(data)) throw new Error(`prospect_audits read: ${error ? error.message : 'no rows'}`)
      return data
    }
    const rows = await ofOrder()
    const good = rows.find((r) => stateOf(r) !== 'failed')

    if (body.action === 'status') {
      if (!rows.length) return reply(404, { error: 'No such order' })
      return answer(good || rows[rows.length - 1])
    }
    if (body.action !== 'start') return reply(400, { error: 'Unknown action' })
    if (good) return answer(good)

    const domain = normalizeDomain(body.domain || '')
    const email = String(body.email || '').trim().toLowerCase()
    if (!isPlausibleDomain(domain)) return reply(400, { error: 'domain is not valid' })
    if (!EMAIL_RE.test(email)) return reply(400, { error: 'email is not valid' })

    const now = new Date().toISOString()
    const { count, error: cErr } = await db.from('prospect_audits').select('*', { count: 'exact', head: true })
      .eq('created_via', 'snapshot').gte('created_at', new Date(Date.now() - 86_400_000).toISOString())
    if (cErr) throw new Error(`prospect_audits count: ${cErr.message}`)
    if ((count ?? 0) >= ORDERS_PER_DAY) {
      await recordAdminEvent(db, { type: 'snapshot_problem', title: 'GEO snapshots: the daily limit is reached', body: `More than ${ORDERS_PER_DAY} orders in 24 hours. New ones wait until the shop sends them again.` })
      return reply(429, { error: 'daily limit reached, send the order again tomorrow' })
    }

    // Written before anything is paid. Two calls at once: the older row wins.
    const { data: mine, error } = await db.from('prospect_audits').insert([{
      token: generateToken(), domain, email, email_captured_at: now, unlocked: true,
      depth: 'full', status: 'generating_prompts', created_via: 'snapshot',
      engines_used: ENGINES, estimated_cost_eur: COST_EUR,
      requester_ip_hash: hash, created_at: now, updated_at: now,
    }]).select('id, token').single()
    if (error || !mine) throw new Error(`prospect_audits insert: ${error ? error.message : 'no row'}`)
    const release = (why) => db.from('prospect_audits')
      .update({ status: 'error', error_message: why, estimated_cost_eur: 0, updated_at: new Date().toISOString() })
      .eq('id', mine.id).eq('status', 'generating_prompts')

    const twin = (await ofOrder()).find((r) => r.id < mine.id && stateOf(r) !== 'failed')
    if (twin) { await release('duplicate request'); return answer(twin) }

    const base = process.env.URL || 'https://app.getbrandgeo.com'
    const res = await fetch(`${base}/.netlify/functions/run-snapshot-background`, {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY },
      body: JSON.stringify({ audit_id: mine.id }),
    }).catch((e) => ({ ok: false, status: e.message }))
    if (!res.ok) {
      console.error('[SnapshotOrder] worker did not start:', res.status)
      await release('worker did not start')
      return reply(502, { error: 'could not start, send the order again' })
    }
    return reply(200, { status: 'running' })
  } catch (e) {
    console.error('[SnapshotOrder]', e.message)
    return reply(500, { error: 'Something went wrong, send the order again' })
  }
}
