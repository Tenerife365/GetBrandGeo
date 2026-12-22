/**
 * wallet-checkout.js - add money to a wallet with Stripe Checkout.
 *
 * POST { client_id, action }
 *   'status'  -> { open, can_top_up, packs, terms_url, terms_version }
 *   'create'  + { pack, accepted, accepted_version } -> { url }   the Stripe page
 *   'confirm' + { session_id } -> { credited | pending }          after the return
 *
 * Amounts come from PACKS on the server. Only an owner of the account may pay
 * into it. WALLET_TOPUPS must be 'open'; until then only an admin can, which is
 * how the first real payment is tested.
 */
const { randomUUID } = require('crypto')
const { createClient } = require('@supabase/supabase-js')
const { requireAuth, assertClientAccess, parseClientId } = require('./_auth')
const { hashIp } = require('./_prospect_guard')
const { TERMS_VERSION, TERMS_URL } = require('./_terms_gate')
const { walletAccess } = require('./_wallet')
const { isWalletPlan } = require('./_plans')
const { KIND, PACKS, idOf, isTopup, creditSession } = require('./_wallet_stripe')

const RETURN_URL = 'https://app.getbrandgeo.com/account'

/** The wallet's own Stripe customer, made once. */
async function customerFor(db, stripe, { accountId, wallet, clientId, email }) {
  if (wallet.stripe_customer_id) return wallet.stripe_customer_id
  const customer = await stripe.customers.create(
    { email: email || undefined, metadata: { kind: 'wallet', account_id: String(accountId), client_id: String(clientId) } },
    { idempotencyKey: `wallet-customer:${accountId}` })
  const { error } = await db.from('wallets').update({ stripe_customer_id: customer.id }).eq('account_id', accountId).is('stripe_customer_id', null)
  if (error) throw new Error(`customer not saved: ${error.message}`)
  return customer.id
}

async function run(event, deps) {
  const auth = await requireAuth(event)
  if (auth.response) return auth.response
  const reply = (statusCode, obj) => ({ statusCode, headers: auth.headers, body: JSON.stringify(obj) })
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' })
  let body
  try { body = JSON.parse(event.body || '{}') } catch { return reply(400, { error: 'Invalid JSON' }) }
  const clientId = body && typeof body === 'object' ? parseClientId(body.client_id) : null
  if (clientId === null) return reply(400, { error: 'Invalid client_id' })
  const access = await assertClientAccess(auth, clientId)
  if (!access.ok) return access.response
  const db = deps.db()
  const member = await walletAccess(db, auth, clientId)
  if (!member.ok) return member.response
  const { accountId, isAdmin } = member
  const open = process.env.WALLET_TOPUPS === 'open' || isAdmin
  const canTopUp = isAdmin || member.role === 'owner'

  if (body.action === 'status') {
    return reply(200, { open, can_top_up: canTopUp, terms_url: TERMS_URL, terms_version: TERMS_VERSION,
      packs: Object.entries(PACKS).map(([id, p]) => ({ id, paid_cents: p.paid, bonus_cents: p.bonus })) })
  }
  if (!canTopUp) return reply(403, { error: 'Only the account owner can add money.' })

  if (body.action === 'confirm') {
    const id = String(body.session_id || '')
    if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return reply(400, { error: 'Invalid session' })
    const session = await deps.stripe().checkout.sessions.retrieve(id).catch(() => null)
    if (!session || !isTopup(session) || Number(session.metadata.account_id) !== accountId) return reply(404, { error: 'Payment not found' })
    const r = await creditSession(db, session, (...a) => console.log('[wallet-checkout]', ...a))
    return reply(200, r.ok ? { credited: true } : { pending: true, reason: r.reason })
  }

  if (body.action !== 'create') return reply(400, { error: 'Unknown action' })
  if (!open) return reply(403, { error: 'Adding money is not open yet.', reason: 'closed' })
  const pack = Object.prototype.hasOwnProperty.call(PACKS, body.pack) ? PACKS[body.pack] : null
  if (!pack) return reply(400, { error: 'Unknown amount' })
  if (body.accepted !== true || body.accepted_version !== TERMS_VERSION) return reply(403, { error: 'Please accept the current terms to continue.', reason: 'terms' })
  const { data: wallet, error: wErr } = await db.from('wallets').select('stripe_customer_id, frozen_at').eq('account_id', accountId).maybeSingle()
  if (wErr) return reply(503, { error: 'Could not read the balance. Try again.' })
  if (!wallet) return reply(409, { error: 'This account has no wallet', reason: 'wallet_missing' })
  if (wallet.frozen_at) return reply(403, { error: 'This balance is on hold. Write to support@getbrandgeo.com.', reason: 'wallet_frozen' })

  const { data: brands, error: bErr } = await db.from('clients').select('plan').eq('account_id', accountId)
  if (bErr) return reply(503, { error: 'Could not read your account. Try again.' })
  if (!brands.some((b) => isWalletPlan(b.plan))) return reply(409, { error: 'Your brand is on a plan, so it does not use a balance.', reason: 'not_wallet_plan' })

  const reference = randomUUID()
  const { error: tErr } = await db.from('terms_acceptances').insert([{
    reference, terms_version: TERMS_VERSION, plan: 'wallet', period: body.pack, email: auth.user.email || null,
    requester_ip_hash: hashIp(event), user_agent: String((event.headers || {})['user-agent'] || '').slice(0, 500), origin: 'app',
  }])
  if (tErr) { console.error('[wallet-checkout] acceptance not recorded:', tErr.message); return reply(503, { error: 'We could not record your acceptance. Try again.' }) }

  const metadata = { kind: KIND, account_id: String(accountId), pack: body.pack, user_id: auth.user.id }
  try {
    const stripe = deps.stripe()
    const customer = await customerFor(db, stripe, { accountId, wallet, clientId, email: isAdmin ? null : auth.user.email })
    const session = await stripe.checkout.sessions.create({
      mode: 'payment', customer, client_reference_id: reference, metadata,
      line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: pack.paid, tax_behavior: 'exclusive',
        product_data: { name: `BrandGEO balance, EUR ${pack.paid / 100}`, description: pack.bonus ? `EUR ${pack.bonus / 100} extra credit included` : undefined } } }],
      // No payment method list: Stripe shows the ones switched on in the Dashboard that fit the buyer.
      automatic_tax: { enabled: true }, tax_id_collection: { enabled: true }, billing_address_collection: 'required',
      customer_update: { address: 'auto', name: 'auto' },
      payment_intent_data: { metadata }, invoice_creation: { enabled: true, invoice_data: { metadata } },
      success_url: `${RETURN_URL}?topup={CHECKOUT_SESSION_ID}`, cancel_url: `${RETURN_URL}?topup=cancelled`,
    })
    return reply(200, { url: session.url, id: idOf(session) })
  } catch (e) {
    console.error('[wallet-checkout] Stripe refused:', e.message)
    return reply(502, { error: 'Could not open the payment page. Nothing was charged. Try again.' })
  }
}

const LIVE = {
  db: () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY),
  stripe: () => require('stripe')(process.env.STRIPE_SECRET_KEY),
}
exports.handler = (event) => run(event, LIVE)
exports._run = (event, deps) => run(event, { ...LIVE, ...deps })
