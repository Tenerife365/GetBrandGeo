/**
 * wallet-reconcile.js - daily: every paid top-up and every refund of the last
 * days is in the ledger. It puts in what is missing, by the same functions as
 * the webhook, and says so, because then a webhook was lost.
 *
 * Called by pg_cron with x-cron-key. Writes one job_runs row for the watchdog.
 */
const { createClient } = require('@supabase/supabase-js')
const { requireCronAuth } = require('./_cron_auth')
const { isTopup, idOf, creditSession, refundCharge } = require('./_wallet_stripe')

const DAYS = 4

async function reconcile(db, stripe, log, now = Date.now()) {
  const gte = Math.floor(now / 1000) - DAYS * 86400
  const out = { topups: 0, late_credits: 0, unmatched: 0, refunds: 0, late_refunds: 0 }
  for await (const s of stripe.checkout.sessions.list({ created: { gte }, limit: 100 })) {
    if (!isTopup(s) || s.payment_status !== 'paid') continue
    out.topups++
    const r = await creditSession(db, s, log)
    if (!r.ok) out.unmatched++
    else if (r.credited) out.late_credits++
  }
  const seen = new Set()
  for await (const refund of stripe.refunds.list({ created: { gte }, limit: 100, expand: ['data.charge'] })) {
    const charge = refund.charge
    if (!isTopup(charge) || seen.has(idOf(charge))) continue
    seen.add(idOf(charge)); out.refunds++
    const r = await refundCharge(db, charge, log)
    if (r.found && r.taken_back > 0) out.late_refunds++
  }
  return out
}

exports.handler = async (event) => {
  const gate = requireCronAuth(event)
  if (gate) return gate.response
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  let ok = false, detail
  try {
    detail = await reconcile(db, require('stripe')(process.env.STRIPE_SECRET_KEY), (...a) => console.log('[wallet-reconcile]', ...a))
    ok = detail.late_credits + detail.late_refunds + detail.unmatched === 0
  } catch (e) { detail = { error: String(e.message).slice(0, 300) } }
  const { error } = await db.from('job_runs').insert({ job: 'wallet-reconcile', ok, detail })
  if (error) console.error('[wallet-reconcile] job_runs write failed:', error.message)
  return { statusCode: detail.error ? 500 : 200, body: JSON.stringify(detail) }
}
exports._reconcile = reconcile
