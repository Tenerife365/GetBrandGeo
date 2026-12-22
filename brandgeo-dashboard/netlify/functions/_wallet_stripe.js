/**
 * _wallet_stripe.js - wallet top-ups on the Stripe side (docs/arch/wallet.md 8).
 *
 * Used by stripe-webhook.js, by wallet-checkout.js when the customer returns
 * from Stripe, and by the daily wallet-reconcile.js. All three may see the same
 * payment: the database credits a checkout session once, whoever comes first.
 *
 * Everything takes its database and Stripe client as arguments and opens none.
 */
const { recordAdminEvent, clientLabel } = require('./_admin_notify')

const KIND = 'wallet_topup'
/** Cents, VAT not included. The only list of what may be bought. */
const PACKS = Object.freeze({
  p15:  { paid: 1500,  bonus: 0 },
  p50:  { paid: 5000,  bonus: 500 },
  p150: { paid: 15000, bonus: 3000 },
  p500: { paid: 50000, bonus: 15000 },
})
const idOf = (v) => (v && typeof v === 'object' ? v.id : v) || null
const eur = (cents) => `EUR ${(cents / 100).toFixed(2)}`
const isTopup = (o) => !!o && !!o.metadata && o.metadata.kind === KIND

async function rpc(db, name, args) {
  const { data, error } = await db.rpc(name, args)
  if (error) throw new Error(`${name} failed: ${error.message}`)
  return data
}

async function brandsOf(db, accountId) {
  const { data, error } = await db.from('clients').select('id, name').eq('account_id', accountId).order('id')
  if (error) throw new Error(`brands read failed: ${error.message}`)
  return data || []
}

/**
 * creditSession(db, session, log) -> { ok, credited?, reason? }
 * Throws only when the database could not be asked, so Stripe sends it again.
 * A payment that does not match what we sell is never credited by guessing: a
 * person is told, because the customer did pay.
 */
async function creditSession(db, session, log) {
  if (!isTopup(session)) return { ok: false, reason: 'not_a_topup' }
  if (session.payment_status !== 'paid') return { ok: false, reason: 'not_paid_yet' }
  const pack = Object.prototype.hasOwnProperty.call(PACKS, session.metadata.pack) ? PACKS[session.metadata.pack] : null
  const accountId = Number(session.metadata.account_id)
  const tax = Number((session.total_details && session.total_details.amount_tax) || 0)
  const net = Number(session.amount_total) - tax
  const paymentIntent = idOf(session.payment_intent)
  const problem = !pack ? `unknown pack ${session.metadata.pack}` : !Number.isSafeInteger(accountId) ? 'no account'
    : session.currency !== 'eur' ? `currency ${session.currency}` : net !== pack.paid ? `${eur(net)} paid for a pack of ${eur(pack.paid)}`
      : !paymentIntent ? 'no payment' : null
  if (problem) {
    log(`top-up ${session.id} NOT credited: ${problem}`)
    await tellOnce(db, { type: 'wallet_topup_problem', key: session.id, title: 'A wallet top-up was paid but not credited', body: `Checkout ${session.id}: ${problem}. Check it in Stripe, then credit or refund it by hand.` })
    return { ok: false, reason: 'mismatch' }
  }
  const r = await rpc(db, 'wallet_credit_topup', {
    p_account_id: accountId, p_session_id: session.id, p_payment_intent_id: paymentIntent, p_invoice_id: idOf(session.invoice),
    p_pack: session.metadata.pack, p_paid_cents: pack.paid, p_bonus_cents: pack.bonus, p_tax_cents: tax,
    p_actor: session.metadata.user_id || null,
  })
  log(`top-up ${session.id}: ${r.credited ? 'credited' : 'already credited'} to account ${r.account_id}`)
  const brands = await brandsOf(db, r.account_id)
  await commission(db, { session, net, brands, log })
  if (r.credited) {
    const b = brands[0]
    await recordAdminEvent(db, {
      type: 'wallet_topup', client_id: b ? b.id : null, email: !!r.first,
      title: `${r.first ? 'First top-up' : 'Top-up'} ${eur(pack.paid)}: ${clientLabel(b)}`,
      body: `${clientLabel(b)} added ${eur(pack.paid)}${pack.bonus ? ` and got ${eur(pack.bonus)} on top` : ''}.`,
      meta: { account_id: r.account_id, session: session.id, pack: session.metadata.pack },
    })
  }
  return { ok: true, credited: r.credited, accountId: r.account_id }
}

/** One notice per thing, however often Stripe or the daily job brings it up. */
async function tellOnce(db, { type, key, title, body, client_id = null }) {
  const { data } = await db.from('admin_notifications').select('id').eq('type', type).eq('meta->>key', key).limit(1)
  if (data && data.length) return
  await recordAdminEvent(db, { type, client_id, title, body, meta: { key } })
}

/**
 * The partner who brought this customer earns on every top-up, on the amount
 * without VAT and without bonus. The first one is a 'sale', later ones are
 * 'recurring', so the program's own time limit applies. Never throws: a
 * commission must not stop a customer's credit.
 */
async function commission(db, { session, net, brands, log }) {
  try {
    const service = require('./_affiliate_service')
    const core = require('./_affiliate_core')
    const program = await service.getProgramBySlug(db, process.env.AFFILIATE_STRIPE_PROGRAM_SLUG || 'brandgeo')
    if (!program) return
    const email = (session.customer_details && session.customer_details.email) || null
    const keys = [`stripe_customer:${idOf(session.customer)}`, ...brands.map((b) => `client:${b.id}`), ...(email ? [`email:${core.hashEmail(email)}`] : [])]
    let a = null
    for (const key of keys) { a = await service.findAttribution(db, program.id, key); if (a) break }
    if (!a) return
    const invoiceId = idOf(session.invoice)
    const r = await service.recordConversion(db, {
      program, membershipId: a.membership_id, source: a.source, actor: { type: 'stripe', label: 'wallet top-up' },
      input: {
        // Never the invoice id: it may be missing the first time we see a payment.
        idempotency_key: `stripe_session:${session.id}`,
        conversion_type: a.first_sale_at ? 'recurring' : 'sale', external_id: session.id,
        external_customer_id: a.external_customer_id, customer_email: email, amount_cents: net, currency: 'EUR', status: 'confirmed',
        occurred_at: new Date((session.created || Date.now() / 1000) * 1000).toISOString(), metadata: { via: 'wallet' },
      },
      stripe: { checkout_session_id: session.id, invoice_id: invoiceId, payment_intent_id: idOf(session.payment_intent), customer_id: idOf(session.customer) },
    })
    log(r.ok ? `top-up commission ${r.duplicate ? 'already recorded' : 'recorded'}` : `top-up commission refused (${r.error})`)
  } catch (e) { log(`top-up commission failed (ignored): ${e.message}`) }
}

/** Takes back what Stripe paid back. `charge.amount_refunded` is a running total. */
async function refundCharge(db, charge, log) {
  const r = await rpc(db, 'wallet_refund_topup', { p_payment_intent_id: idOf(charge.payment_intent), p_refunded_cents: charge.amount_refunded, p_charged_cents: charge.amount })
  if (r.found && r.taken_back > 0) log(`refund of ${idOf(charge.payment_intent)}: ${r.taken_back} cents taken back from account ${r.account_id}`)
  return r
}

const CLOSED_FOR_US = new Set(['won', 'warning_closed', 'prevented'])
/** -> false: not about a top-up. 'seen': nothing left to do. 'changed': the wallet was stopped, started or charged now. */
async function handleDispute(db, stripe, object, log) {
  const { data: ours, error } = await db.from('wallet_topups').select('account_id, disputed_at, dispute_lost_at').eq('payment_intent_id', idOf(object.payment_intent) || '').maybeSingle()
  if (error) throw new Error(`top-up lookup failed: ${error.message}`)
  if (!ours) { log(`dispute ${object.id} is not about a top-up`); return false }
  // Events can arrive in the wrong order, so ask Stripe how it stands now.
  const d = await stripe.disputes.retrieve(object.id).catch((e) => { log(`dispute ${object.id} unreadable, using the event: ${e.message}`); return object })
  const state = CLOSED_FOR_US.has(d.status) ? 'won' : d.status === 'lost' ? 'lost' : 'open'
  // Done before: then a stop that a person lifted since must stay lifted.
  const done = state === 'won' ? !ours.disputed_at : state === 'lost' ? !!ours.dispute_lost_at : !!ours.disputed_at
  const { account_id: holder } = done ? ours : await rpc(db, 'wallet_dispute', { p_payment_intent_id: idOf(d.payment_intent), p_state: state })
  // Also when it was done before: the first try may have failed right here.
  const [b] = await brandsOf(db, holder)
  await tellOnce(db, {
    type: 'wallet_dispute', key: `${d.id}:${state}`, client_id: b ? b.id : null, title: `Payment dispute ${state}: ${clientLabel(b)}`,
    body: state === 'won' ? 'The wallet works again, unless another dispute is open.'
      : state === 'lost' ? 'The money was taken back from the balance. The wallet stays stopped until you decide.'
        : 'The wallet is stopped until the dispute is decided. Answer it in Stripe before its deadline.',
  })
  return done ? 'seen' : 'changed'
}

/** The bank sent a refund back to us. Rare, and the customer must be asked how to pay them, so a person decides. */
async function refundFailed(db, refund) {
  const { data: ours, error } = await db.from('wallet_topups').select('account_id').eq('payment_intent_id', idOf(refund.payment_intent) || '').maybeSingle()
  if (error) throw new Error(`top-up lookup failed: ${error.message}`)
  if (!ours) return false
  await tellOnce(db, { type: 'wallet_refund_failed', key: refund.id, title: 'A wallet refund did not reach the customer',
    body: `Refund ${refund.id} of account ${ours.account_id} failed at the bank. The balance was already taken back. Refund another way, or put the credit back by hand.` })
  return true
}

/**
 * handleWalletEvent(...) -> true when the event was about a wallet top-up and is
 * finished, 'affiliate' when the partner side still has to see it, else false.
 * Throws when it could not finish, so the webhook answers 500 and Stripe retries.
 */
async function handleWalletEvent({ db, stripe, type, object, log }) {
  if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
    if (!isTopup(object)) return false
    await creditSession(db, object, log)
    return true
  }
  // The same payment once more, as an invoice. The session did all of it.
  if (type === 'invoice.paid') return isTopup(object)
  if (type === 'charge.refunded') {
    if (!isTopup(object)) return false        // Stripe copies the payment's metadata to its charge
    const r = await refundCharge(db, object, log)
    if (!r.found) {
      // Paid back before the payment itself reached us: credit it first, then take it back.
      const { data: [session] } = await stripe.checkout.sessions.list({ payment_intent: idOf(object.payment_intent), limit: 1 })
      if (session && (await creditSession(db, session, log)).ok) await refundCharge(db, object, log)
    }
    return 'affiliate'
  }
  if (type === 'refund.failed') return refundFailed(db, object)
  if (type === 'charge.dispute.created' || type === 'charge.dispute.closed') {
    return !!(await handleDispute(db, stripe, object, log))
  }
  return false
}

module.exports = { KIND, PACKS, idOf, isTopup, creditSession, refundCharge, refundFailed, handleDispute, handleWalletEvent }
