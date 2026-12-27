/**
 * run-snapshot-background.js - makes one paid snapshot, from the reserved row to
 * the email: 20 questions, 3 engines, a check of the result, delivery.
 * Started only by snapshot-order.js (X-Internal-Key). Up to 15 minutes.
 *
 * Nothing thin goes out: an engine with fewer than MIN_ANSWERS answers means one
 * more full run, then a message to us. Every end that is not "sent" is a message
 * to us too. A worker the platform kills is found by reportStuckSnapshots.
 */
const { createClient } = require('@supabase/supabase-js')
const { getOrGenerateAuditPrompts, buildProspectAliases, moreQuestions } = require('./_prospect_prompts')
const { QUESTIONS, COST_EUR, shortOf, deliver, reportUrl } = require('./_snapshot')
const { recordAdminEvent } = require('./_admin_notify')
const fullRun = require('./run-full-audit-background')

const done = (body) => ({ statusCode: 200, body })

exports.handler = async (event) => {
  const denied = fullRun.checkInternalKey(event)
  if (denied) return denied
  let body
  try { body = JSON.parse(event.body || '{}') } catch { body = {} }
  const id = body.audit_id
  if (!Number.isSafeInteger(id)) return { statusCode: 400, body: 'Missing audit_id' }

  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const stamped = (v) => ({ ...v, updated_at: new Date().toISOString() })
  const load = async () => {
    const { data, error } = await db.from('prospect_audits').select('*').eq('id', id).single()
    if (error || !data) throw new Error(`row not read: ${error ? error.message : 'missing'}`)
    return data
  }
  const set = async (v) => {
    const { error } = await db.from('prospect_audits').update(stamped(v)).eq('id', id)
    if (error) throw new Error(`row not written: ${error.message}`)
  }
  /** Ends the run. The row, or null when the order was cancelled meanwhile. */
  const end = async (state, more = {}) => {
    const { data, error } = await db.from('prospect_audits').update(stamped({ snapshot_state: state, ...more }))
      .eq('id', id).eq('snapshot_state', 'running').select('*')
    if (error) throw new Error(`end not written: ${error.message}`)
    return (data && data[0]) || null
  }
  const tellUs = (title, text) => recordAdminEvent(db, { type: 'snapshot_problem', title, body: text, meta: { audit_id: id } })

  let domain = `order row ${id}`
  try {
    // One worker per row: the first to claim it goes on.
    const { data: claimed, error } = await db.from('prospect_audits').update(stamped({ status: 'pending' }))
      .eq('id', id).eq('snapshot_state', 'running').eq('status', 'generating_prompts').select('id, domain')
    if (error) throw new Error(`claim failed: ${error.message}`)
    if (!claimed || !claimed.length) return done('nothing to do')
    domain = claimed[0].domain

    const base = await getOrGenerateAuditPrompts(db, domain)
    // The fallback questions name the domain itself: never sell those.
    const have = /^unknown/.test(base.category || '') ? [] : base.prompts
    const questions = have.length ? await moreQuestions({ domain, category: base.category, brandName: base.brandName, have, total: QUESTIONS }) : []
    if (questions.length < QUESTIONS) throw new Error(`only ${questions.length} of ${QUESTIONS} questions could be written`)

    await set({
      category: base.category, low_confidence: base.lowConfidence, brand_name: base.brandName || null,
      generated_prompts: questions.map((text, i) => ({ id: i, text })),
    })

    let row, short, unread = 0
    for (let run = 1; run <= 2; run++) {
      if ((await load()).snapshot_state !== 'running') return done('cancelled')
      await set({ status: 'generating_prompts', estimated_cost_eur: Number((COST_EUR * run).toFixed(2)) })
      const ran = await fullRun.handler({ headers: event.headers, body: JSON.stringify({
        audit_id: id, brand_aliases: buildProspectAliases(domain, base.brandName), brand_name: base.brandName || null,
      }) })
      try { unread = JSON.parse(ran.body).unread || 0 } catch { unread = 0 }
      row = await load()
      short = row.status === 'ready' ? shortOf(row.engine_results) : null
      if (short && !short.length) break
    }

    if (!short || short.length) {
      const why = short ? short.map((s) => `${s.engine} answered ${s.answers} of ${QUESTIONS}`).join(', ') : 'the run failed'
      if (await end('failed')) await tellUs(`GEO snapshot not sent: ${domain}`, `Paid order, two runs made, ${why}. The buyer has received nothing.`)
      return done('not sent')
    }
    if (row.low_confidence || unread) {
      if (await end('review')) await tellUs(`GEO snapshot needs a look: ${domain}`, `${row.low_confidence ? 'The homepage could not be read, so the questions are a guess.' : `The company names in ${unread} answers were not checked.`} Nothing was sent. Read it: ${reportUrl(row.token)} Then approve, replace or cancel the order with its order id from the shop.`)
      return done('review')
    }
    const ready = await end('ready')
    if (!ready) return done('cancelled')
    const sent = await deliver(db, ready)
    console.log(`[Snapshot] audit:${id} ready sent:${sent}`)
    return done(sent ? 'sent' : 'not sent')
  } catch (e) {
    console.error('[Snapshot]', e.message)
    await end('failed', { status: 'error', error_message: String(e.message).slice(0, 300) }).catch(() => null)
    await tellUs(`GEO snapshot failed: ${domain}`, `Paid order. Reason: ${String(e.message).slice(0, 200)}. The buyer has received nothing.`)
    return done('failed')
  }
}
