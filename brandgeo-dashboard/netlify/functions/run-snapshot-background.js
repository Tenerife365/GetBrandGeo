/**
 * run-snapshot-background.js - makes one paid snapshot, from the reserved row to
 * the email: 20 questions, 3 engines, a check of the result, delivery.
 * Started only by snapshot-order.js (X-Internal-Key). Up to 15 minutes.
 *
 * Nothing thin goes out: an engine with fewer than MIN_ANSWERS answers means one
 * more full run, then a message to us. Every end that is not "sent" is a message
 * to us too, so a paid order can never stop in silence.
 */
const { createClient } = require('@supabase/supabase-js')
const { getOrGenerateAuditPrompts, buildProspectAliases, moreQuestions } = require('./_prospect_prompts')
const { QUESTIONS, COST_EUR, shortOf, sendSnapshot, deliveryOn, reportUrl } = require('./_snapshot')
const { recordAdminEvent } = require('./_admin_notify')
const fullRun = require('./run-full-audit-background')

exports.handler = async (event) => {
  const denied = fullRun.checkInternalKey(event)
  if (denied) return denied
  let body
  try { body = JSON.parse(event.body || '{}') } catch { body = {} }
  const id = body.audit_id
  if (!Number.isSafeInteger(id)) return { statusCode: 400, body: 'Missing audit_id' }

  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const load = async () => (await db.from('prospect_audits').select('*').eq('id', id).single()).data
  const set = (v) => db.from('prospect_audits').update({ ...v, updated_at: new Date().toISOString() }).eq('id', id)
  const tellUs = (title, text) => recordAdminEvent(db, { type: 'snapshot_problem', title, body: text, meta: { audit_id: id } })

  // One worker per row: the first to claim it goes on.
  const { data: claimed } = await db.from('prospect_audits').update({ status: 'pending', updated_at: new Date().toISOString() })
    .eq('id', id).eq('created_via', 'snapshot').eq('status', 'generating_prompts').select('id, domain')
  if (!claimed || !claimed.length) return { statusCode: 200, body: 'nothing to do' }
  const { domain } = claimed[0]

  try {
    const base = await getOrGenerateAuditPrompts(db, domain)
    // The fallback questions name the domain itself: never sell those.
    const have = /^unknown/.test(base.category || '') ? [] : base.prompts
    const questions = have.length ? await moreQuestions({ domain, category: base.category, brandName: base.brandName, have, total: QUESTIONS }) : []
    if (questions.length < QUESTIONS) throw new Error(`only ${questions.length} of ${QUESTIONS} questions could be written`)

    await set({
      category: base.category, low_confidence: base.lowConfidence, brand_name: base.brandName || null,
      generated_prompts: questions.map((text, i) => ({ id: i, text })),
    })

    let row
    for (let run = 1; run <= 2; run++) {
      await set({ status: 'generating_prompts', estimated_cost_eur: Number((COST_EUR * run).toFixed(2)) })
      await fullRun.handler({ headers: event.headers, body: JSON.stringify({
        audit_id: id, brand_aliases: buildProspectAliases(domain, base.brandName), brand_name: base.brandName || null,
      }) })
      row = await load()
      if (row && row.status === 'ready' && !shortOf(row.engine_results).length) break
    }

    const short = row && row.status === 'ready' ? shortOf(row.engine_results) : null
    if (!short || short.length) {
      const why = short ? short.map((s) => `${s.engine} answered ${s.answers} of ${QUESTIONS}`).join(', ') : 'the run failed'
      await tellUs(`GEO snapshot not sent: ${domain}`, `Paid order, two runs made, ${why}. The buyer has received nothing.`)
      return { statusCode: 200, body: 'not sent' }
    }
    // The buyer reads this page, so it must not say "low confidence" without us knowing.
    if (row.low_confidence) {
      await tellUs(`GEO snapshot needs a look: ${domain}`, `The homepage could not be read, so the questions are a guess. Not sent. Report: ${reportUrl(row.token)}`)
      return { statusCode: 200, body: 'not sent' }
    }

    const sent = await sendSnapshot(row)
    if (!sent) await tellUs(`GEO snapshot ready, not sent: ${domain}`, `${deliveryOn() ? 'The email failed.' : 'Sending is switched off.'} Report: ${reportUrl(row.token)}`)
    console.log(`[Snapshot] audit:${id} ready sent:${sent}`)
    return { statusCode: 200, body: sent ? 'sent' : 'not sent' }
  } catch (e) {
    console.error('[Snapshot]', e.message)
    await set({ status: 'error', error_message: String(e.message).slice(0, 300) })
    await tellUs(`GEO snapshot failed: ${domain}`, `Paid order. Reason: ${String(e.message).slice(0, 200)}. The buyer has received nothing.`)
    return { statusCode: 200, body: 'failed' }
  }
}
