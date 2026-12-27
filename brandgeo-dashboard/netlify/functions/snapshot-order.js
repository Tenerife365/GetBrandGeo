/**
 * snapshot-order.js - a paid GEO snapshot starts here. Server to server: the
 * shop (AiSaasRadar) calls it after its own payment is confirmed. Never call it
 * from a browser, and never before the money is in.
 *
 * POST, header X-Snapshot-Key: SNAPSHOT_ORDER_KEY, always with order_id
 *   { action: 'start', domain, email? }    starts it; the same order again starts nothing
 *   { action: 'status' }
 *   { action: 'replace', domain, email? }  the buyer gave a wrong website: the old one ends, a new one starts
 *   { action: 'cancel' }                   refund: stops it, sends nothing, closes the report link
 *   { action: 'approve' }                  a person has read a snapshot in 'review'
 * Answer: { status, domain, report_url? }. status: running, review, ready, failed, cancelled.
 * 'review': the homepage could not be read, or the company names in some answers
 * could not be checked, so a person reads the report first.
 * 409: the order exists with another website or email, or was cancelled.
 * Without email we send nothing: take report_url from 'status' and send it yourself.
 *
 * The order id is stored as a hash in prospect_audits.requester_ip_hash.
 * ENV: SNAPSHOT_ORDER_KEY and INTERNAL_AUDIT_KEY. Without them: 503.
 */
const { createClient } = require('@supabase/supabase-js')
const { isPlausibleDomain, hashRequester, generateToken } = require('./_prospect_guard')
const { ENGINES, COST_EUR, ORDERS_PER_DAY, FAILED_PER_ORDER, ROWS_PER_ORDER, LIVE, sameKey, isStuck, endStuck, deliver, reportUrl } = require('./_snapshot')
const { recordAdminEvent } = require('./_admin_notify')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const REFUND = 'refund'   // error_message of every row of a cancelled order
const ORDER_RE = /^[A-Za-z0-9_-]{6,120}$/
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) })
const answer = (row, code = 200, more = {}) => reply(code, {
  ...more, status: row.snapshot_state, domain: row.domain,
  ...(row.snapshot_state === 'ready' ? { report_url: reportUrl(row.token) } : {}),
})

/** What a buyer types as a website, to a bare host: ports, paths, a last dot and non-English letters included. */
function hostOf(input) {
  const s = String(input || '').trim()
  if (!s || /[\s@]/.test(s)) return null
  try {
    const host = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '')
    return isPlausibleDomain(host) ? host : null
  } catch { return null }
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
  const stamp = () => new Date().toISOString()
  const tellUs = (title, text) => recordAdminEvent(db, { type: 'snapshot_problem', title, body: text })

  try {
    const load = async () => {
      const { data, error } = await db.from('prospect_audits').select('*').eq('created_via', 'snapshot').eq('requester_ip_hash', hash).order('id', { ascending: false }).limit(50)
      if (error || !Array.isArray(data)) throw new Error(`prospect_audits read: ${error ? error.message : 'no rows'}`)
      for (const r of data) if (isStuck(r)) { await endStuck(db, r); r.snapshot_state = 'failed' }
      return data
    }
    const move = async (row, from, to) => {
      const { data, error } = await db.from('prospect_audits').update({ snapshot_state: to, updated_at: stamp() }).eq('id', row.id).in('snapshot_state', from).select('*')
      if (error) throw new Error(`prospect_audits update: ${error.message}`)
      return data && data[0]
    }
    const rows = await load()
    const live = rows.find((r) => LIVE.includes(r.snapshot_state))
    const last = live || rows[0]
    const action = body.action

    if (!['start', 'status', 'replace', 'cancel', 'approve'].includes(action)) return reply(400, { error: 'Unknown action' })
    if (action === 'cancel') {
      // Every row, also one that a call at the same moment is writing: that call looks for REFUND after its insert.
      const { data: hit, error } = await db.from('prospect_audits').update({ snapshot_state: 'cancelled', error_message: REFUND, updated_at: stamp() })
        .eq('created_via', 'snapshot').eq('requester_ip_hash', hash).select('*')
      if (error) throw new Error(`cancel: ${error.message}`)
      if (hit && hit.length) return answer(hit[hit.length - 1])
      // Refunded before it ever started: remembered, so a late 'start' does not run it.
      const { data: note, error: nErr } = await db.from('prospect_audits').insert([{
        token: generateToken(), domain: 'cancelled.invalid', depth: 'full', status: 'error', error_message: REFUND, created_via: 'snapshot',
        snapshot_state: 'cancelled', unlocked: true, engines_used: ENGINES, estimated_cost_eur: 0, requester_ip_hash: hash, created_at: stamp(), updated_at: stamp(),
      }]).select('*').single()
      if (nErr) throw new Error(`cancel: ${nErr.message}`)
      return answer(note)
    }
    if (!last && action !== 'start') return reply(404, { error: 'No such order' })
    if (action === 'status') return answer(last)
    if (action === 'approve') {
      const ready = await move(last, ['review'], 'ready')
      if (ready) await deliver(db, ready)
      return answer(ready || last)
    }

    const domain = hostOf(body.domain)
    // A correction without an email keeps the address of the order.
    const email = String(body.email || '').trim().toLowerCase() || (action === 'replace' && last.email) || null
    if (!domain || (email && !EMAIL_RE.test(email))) {
      await tellUs('GEO snapshot: a paid order could not start', `The ${domain ? 'email address' : 'website'} of the order is not usable. Ask the buyer, then send the order again.`)
      return reply(400, { error: `${domain ? 'email' : 'domain'} is not valid` })
    }
    if (live) {
      // The same call again, 'start' or 'replace', starts nothing.
      if (live.domain === domain && (!email || !live.email || live.email === email)) return answer(live)
      if (action === 'start') return answer(live, 409, { error: 'this order exists with another website or email: use replace' })
    }
    if (action === 'start') {
      if (last && last.snapshot_state === 'cancelled') return answer(last, 409, { error: 'this order was cancelled: use replace to open it again' })
    }
    if (rows.filter((r) => r.snapshot_state === 'failed').length >= FAILED_PER_ORDER || rows.length >= ROWS_PER_ORDER) {
      await tellUs('GEO snapshot: one order was tried too often', `Website: ${domain}. It does not start again by itself.`)
      return reply(429, { error: 'this order was tried too often, we look at it' })
    }

    const { data: day, error: dErr } = await db.from('prospect_audits').select('requester_ip_hash')
      .eq('created_via', 'snapshot').gte('created_at', new Date(Date.now() - 86_400_000).toISOString()).limit(1000)
    if (dErr) throw new Error(`prospect_audits count: ${dErr.message}`)
    const orders = new Set((day || []).map((r) => r.requester_ip_hash))
    if (!orders.has(hash) && orders.size >= ORDERS_PER_DAY) {
      await tellUs('GEO snapshots: the daily limit is reached', `More than ${ORDERS_PER_DAY} orders in 24 hours. New ones wait until the shop sends them again.`)
      return reply(429, { error: 'daily limit reached, send the order again tomorrow' })
    }

    if (action === 'replace' && live) await move(live, LIVE, 'cancelled')

    // Written before anything is paid. A second call at the same moment meets the unique index.
    const now = stamp()
    const { data: mine, error } = await db.from('prospect_audits').insert([{
      token: generateToken(), domain, email, email_captured_at: email ? now : null, unlocked: true,
      depth: 'full', status: 'generating_prompts', created_via: 'snapshot', snapshot_state: 'running',
      engines_used: ENGINES, estimated_cost_eur: COST_EUR,
      requester_ip_hash: hash, created_at: now, updated_at: now,
    }]).select('*').single()
    if (error && error.code === '23505') {
      const twin = (await load()).find((r) => LIVE.includes(r.snapshot_state))
      if (twin) return twin.domain === domain ? answer(twin) : answer(twin, 409, { error: 'this order exists with another website: use replace' })
    }
    if (error || !mine) throw new Error(`prospect_audits insert: ${error ? error.message : 'no row'}`)

    const known = new Set(rows.filter((r) => r.error_message === REFUND).map((r) => r.id))
    if ((await load()).some((r) => r.error_message === REFUND && !known.has(r.id))) {
      const { data: closed } = await db.from('prospect_audits').update({ snapshot_state: 'cancelled', error_message: REFUND, estimated_cost_eur: 0, updated_at: stamp() }).eq('id', mine.id).select('*')
      return answer((closed && closed[0]) || mine, 409, { error: 'this order was cancelled' })
    }

    const base = process.env.URL || 'https://app.getbrandgeo.com'
    const res = await fetch(`${base}/.netlify/functions/run-snapshot-background`, {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': process.env.INTERNAL_AUDIT_KEY },
      body: JSON.stringify({ audit_id: mine.id }),
    }).catch((e) => ({ ok: false, status: e.message }))
    if (!res.ok) {
      // Only a row no worker has taken: a slow answer can still mean it started.
      console.error('[SnapshotOrder] worker did not start:', res.status)
      const { data: freed } = await db.from('prospect_audits')
        .update({ snapshot_state: 'failed', status: 'error', error_message: 'worker did not start', estimated_cost_eur: 0, updated_at: stamp() })
        .eq('id', mine.id).eq('status', 'generating_prompts').eq('snapshot_state', 'running').select('id')
      if (freed && freed.length) return reply(502, { error: 'could not start, send the order again' })
    }
    return answer(mine)
  } catch (e) {
    console.error('[SnapshotOrder]', e.message)
    return reply(500, { error: 'Something went wrong, send the order again' })
  }
}

exports.hostOf = hostOf
