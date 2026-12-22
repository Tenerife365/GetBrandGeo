/**
 * wallet_topup_flow.test.js - signed Stripe events through the real webhook,
 * the checkout and the daily comparison, on a real Postgres. Stripe's network
 * calls are fakes; its signature check is the real one. No Stripe account is used.
 * Start wallet-test-pg as in wallet.test.js, then
 *   node tests/db/wallet_topup_flow.test.js
 */
const assert = require('assert')
const path = require('path')
const { randomUUID } = require('crypto')
const { ADMIN, q, check, runChecks, account, setup, teardown, count } = require('./harness')
const { FN, stub, startRest, stopRest } = require('./rest')

async function main() {
  await setup()
  await q(`create table admin_notifications (id bigserial primary key, type text not null, client_id integer, title text not null, body text not null default '', meta jsonb not null default '{}', created_at timestamptz not null default now());
    create table stripe_events (id text primary key, type text);
    create table terms_acceptances (id bigserial primary key, reference text not null unique, terms_version text not null, plan text not null, period text not null, email text, requester_ip_hash text, user_agent text, origin text);
    grant all on admin_notifications, stripe_events, terms_acceptances to service_role; grant usage on all sequences in schema public to service_role; notify pgrst, 'reload schema'`)
  const db = await startRest(1)
  delete process.env.RESEND_API_KEY
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test_placeholder', STRIPE_WEBHOOK_SECRET: 'whsec_placeholder', CRON_SECRET: 'c' })

  // Stripe: the real library for signatures, a small store instead of the network.
  const store = { sessions: new Map(), refunds: [], disputes: new Map(), customers: 0, created: [] }
  const listOf = (rows) => { const p = Promise.resolve({ data: rows }); p[Symbol.asyncIterator] = async function* () { yield* rows }; return p }
  const stripeFile = require.resolve('stripe'); const Real = require(stripeFile)
  const fake = () => ({
    webhooks: Real('sk_test_placeholder').webhooks,
    customers: { create: async () => ({ id: `cus_${++store.customers}` }) },
    checkout: { sessions: {
      create: async (o) => { store.created.push(o); return { id: 'cs_test_created', url: 'https://checkout.stripe.com/x' } },
      retrieve: async (id) => { if (!store.sessions.has(id)) throw new Error('No such session'); return store.sessions.get(id) },
      list: ({ payment_intent: pi }) => listOf([...store.sessions.values()].filter((s) => !pi || s.payment_intent === pi)),
    } },
    refunds: { list: () => listOf(store.refunds) },
    disputes: { retrieve: async (id) => { if (!store.disputes.has(id)) throw new Error('refused'); return store.disputes.get(id) }, list: () => listOf([...store.disputes.values()]) },
  })
  require.cache[stripeFile].exports = fake
  const users = new Map()
  stub('_auth.js', {
    requireAuth: async (e) => ({ user: { id: e.headers.who, email: 'buyer@example.com' }, profile: users.get(e.headers.who), headers: {}, supabase: db }),
    assertClientAccess: async () => ({ ok: true }),
  })
  const webhook = require(path.join(FN, 'stripe-webhook.js')).handler
  const checkout = require(path.join(FN, 'wallet-checkout.js')).handler
  const reconcile = require(path.join(FN, 'wallet-reconcile.js')).handler
  const signer = Real('sk_test_placeholder').webhooks

  const send = async (type, object) => {
    const body = JSON.stringify({ id: `evt_${randomUUID()}`, type, data: { object } })
    const sig = signer.generateTestHeaderString({ payload: body, secret: 'whsec_placeholder' })
    return (await webhook({ httpMethod: 'POST', headers: { 'stripe-signature': sig }, body })).statusCode
  }
  const call = async (who, body) => { const r = await checkout({ httpMethod: 'POST', headers: { who }, body: JSON.stringify(body) }); return { code: r.statusCode, ...JSON.parse(r.body) } }
  const session = (a, pack, net, over = {}) => {
    const id = `cs_test_${randomUUID().replace(/-/g, '')}`, tax = Math.round(net * 0.21)
    const s = { id, payment_status: 'paid', currency: 'eur', amount_total: net + tax, total_details: { amount_tax: tax }, payment_intent: `pi_${id}`, invoice: `in_${id}`, customer: 'cus_9',
      created: Math.floor(Date.now() / 1000), metadata: { kind: 'wallet_topup', account_id: String(a.acc), pack, user_id: a.user }, ...over }
    store.sessions.set(id, s); return s
  }
  const chargeOf = (s, refunded) => ({ id: `ch_${s.id}`, payment_intent: s.payment_intent, amount: s.amount_total, amount_refunded: refunded, metadata: s.metadata })
  const balance = (a) => q(`select balance_cents from wallets where account_id = ${a.acc}`).then(Number)
  const notices = (key) => q(`select count(*) from admin_notifications where meta ->> 'key' = '${key}'`).then(Number)

  check('a paid session is credited once by webhook, return and daily job; its invoice changes nothing', async () => {
    const a = await account(); users.set(a.user, { role: 'viewer' })
    const s = session(a, 'p50', 5000)
    assert.deepStrictEqual(await Promise.all([send('checkout.session.completed', s), send('checkout.session.completed', s), send('invoice.paid', { id: s.invoice, metadata: s.metadata, amount_paid: s.amount_total })]), [200, 200, 200])
    assert.strictEqual((await call(a.user, { client_id: a.id, action: 'confirm', session_id: s.id })).credited, true)
    assert.strictEqual(await balance(a), 5500)
    assert.strictEqual(await q(`select plan from clients where id = ${a.id}`), 'wallet')
    assert.strictEqual(await q(`select count(*) from stripe_events`), '0', 'no top-up goes through the old duplicate check')
    assert.strictEqual(await q(`select count(*) from admin_notifications where type = 'wallet_topup' and client_id = ${a.id}`), '1')
    assert.strictEqual(await q(`select count(*) from admin_notifications where type like '%package%' or title ilike '%package%'`), '0')
    const stranger = await account(); users.set(stranger.user, { role: 'viewer' })
    assert.strictEqual((await call(stranger.user, { client_id: stranger.id, action: 'confirm', session_id: s.id })).code, 404)
  })

  check('not paid yet, wrong amount, wrong currency, unknown pack: no credit, and one notice when money came in', async () => {
    const a = await account()
    const late = session(a, 'p15', 1500, { payment_status: 'unpaid' })
    assert.strictEqual(await send('checkout.session.completed', late), 200); assert.strictEqual(await balance(a), 0)
    late.payment_status = 'paid'
    assert.strictEqual(await send('checkout.session.async_payment_succeeded', late), 200); assert.strictEqual(await balance(a), 1500)
    for (const bad of [session(a, 'p50', 100), session(a, 'p15', 1500, { currency: 'usd' }), session(a, 'constructor', 1500)]) {
      await send('checkout.session.completed', bad); await send('checkout.session.completed', bad)
      assert.strictEqual(await notices(bad.id), 1)
      store.sessions.delete(bad.id)
    }
    assert.strictEqual(await balance(a), 1500)
  })

  check('refunds: partial twice, full, and one that arrives before its payment', async () => {
    const a = await account(); const s = session(a, 'p150', 15000)
    await send('checkout.session.completed', s); assert.strictEqual(await balance(a), 18000)
    for (const [back, left] of [[1815, 16200], [1815, 16200], [9075, 9000], [18150, 0]]) { assert.strictEqual(await send('charge.refunded', chargeOf(s, back)), 200); assert.strictEqual(await balance(a), left) }
    const b = await account(); const t = session(b, 'p15', 1500)
    assert.strictEqual(await send('charge.refunded', chargeOf(t, 1815)), 200); assert.strictEqual(await balance(b), 0)
    await send('checkout.session.completed', t); assert.strictEqual(await balance(b), 0, 'the payment comes after its refund')
  })

  check('a dispute follows what Stripe says now, not the order of the events', async () => {
    const a = await account(); const s = session(a, 'p15', 1500); await send('checkout.session.completed', s)
    const frozen = () => q(`select frozen_at is not null from wallets where account_id = ${a.acc}`)
    const d = { id: 'dp_1', payment_intent: s.payment_intent, status: 'needs_response' }; store.disputes.set(d.id, d)
    await send('charge.dispute.created', d); await send('charge.dispute.created', d)
    assert.deepStrictEqual([await frozen(), await notices('dp_1:open')], ['t', 1])
    d.status = 'won'
    await send('charge.dispute.closed', d); assert.strictEqual(await frozen(), 'f')
    await send('charge.dispute.created', { ...d, status: 'needs_response' }); assert.strictEqual(await frozen(), 'f', 'the first event again, late')
    assert.strictEqual(await send('charge.dispute.created', { id: 'dp_other', payment_intent: 'pi_subscription' }), 200, 'not ours: Stripe is not even asked')
    const b = await account(); const u = session(b, 'p15', 1500); await send('checkout.session.completed', u)
    const stopped = () => q(`select frozen_at is not null from wallets where account_id = ${b.acc}`)
    assert.strictEqual(await send('charge.dispute.created', { id: 'dp_unreadable', payment_intent: u.payment_intent, status: 'needs_response' }), 200)
    assert.strictEqual(await stopped(), 't', 'a dispute Stripe will not show us still stops the wallet')
    await q(`update wallets set frozen_at = null where account_id = ${b.acc}`)
    await send('charge.dispute.created', { id: 'dp_unreadable', payment_intent: u.payment_intent, status: 'needs_response' })
    assert.strictEqual(await stopped(), 'f', 'a repeat does not undo what a person decided')
    // The wallet is stopped but the notice fails: the next try still tells a person.
    const c = await account(); const n = session(c, 'p15', 1500); await send('checkout.session.completed', n)
    const e = { id: 'dp_2', payment_intent: n.payment_intent, status: 'needs_response' }; store.disputes.set(e.id, e)
    const from = db.from; db.from = (table) => { if (table === 'clients') { db.from = from; throw new Error('gone') } return from.call(db, table) }
    const { handleDispute } = require(path.join(FN, '_wallet_stripe.js'))
    await assert.rejects(handleDispute(db, fake(), e, () => {})); db.from = from
    assert.deepStrictEqual([await q(`select frozen_at is not null from wallets where account_id = ${c.acc}`), await notices('dp_2:open')], ['t', 0])
    assert.strictEqual(await send('charge.dispute.created', e), 200); assert.strictEqual(await notices('dp_2:open'), 1)
    await send('refund.failed', { id: 're_1', payment_intent: u.payment_intent }); await send('refund.failed', { id: 're_1', payment_intent: u.payment_intent })
    assert.strictEqual(await notices('re_1'), 1)
  })

  check('a database that does not answer makes Stripe send the event again', async () => {
    const a = await account(); const s = session(a, 'p15', 1500)
    await q('alter function wallet_credit_topup rename to wallet_credit_topup_x'); await q(`notify pgrst, 'reload schema'`)
    assert.strictEqual(await send('checkout.session.completed', s), 500)
    await q('alter function wallet_credit_topup_x rename to wallet_credit_topup'); await q(`notify pgrst, 'reload schema'`)
    await new Promise((r) => setTimeout(r, 1500))
    const run = async () => JSON.parse((await reconcile({ httpMethod: 'POST', headers: { 'x-cron-key': 'c' } })).body)
    const other = session(await account(), 'p50', 5000); await send('checkout.session.completed', other)
    store.refunds.push({ charge: chargeOf(other, 6050) })
    const c = await account(); const lost = session(c, 'p15', 1500); await send('checkout.session.completed', lost)
    store.disputes.set('dp_missed', { id: 'dp_missed', payment_intent: lost.payment_intent, status: 'needs_response' })
    const first = await run()
    assert.deepStrictEqual([first.late_credits, first.late_refunds, first.late_disputes, first.unmatched], [1, 1, 1, 0], 'the daily job finds all three')
    assert.strictEqual(await q(`select frozen_at is not null from wallets where account_id = ${c.acc}`), 't', 'and a dispute we never heard of')
    assert.strictEqual(await balance(a), 1500)
    const second = await run(); assert.deepStrictEqual([second.late_credits, second.late_refunds, second.late_disputes], [0, 0, 0])
    assert.strictEqual(await q(`select string_agg(ok::text, ',' order by id) from job_runs where job = 'wallet-reconcile'`), 'false,true')
    assert.strictEqual((await reconcile({ httpMethod: 'POST', headers: {} })).statusCode, 401)
  })
  await runChecks(1)

  check('checkout: closed until opened, owner only, terms first, amounts from the server', async () => {
    const a = await account(); const manager = randomUUID(), guest = randomUUID()
    for (const u of [a.user, manager, guest]) users.set(u, { role: 'viewer' }); users.set(ADMIN, { role: 'admin' })
    await q(`insert into auth.users (id, email) values ('${manager}', 'm@example.com')`)
    await q(`alter table account_members disable trigger user; insert into account_members (account_id, user_id, role) values (${a.acc}, '${manager}', 'manager'); alter table account_members enable trigger user`)
    const status = await call(a.user, { client_id: a.id, action: 'status' })
    assert.deepStrictEqual([status.open, status.can_top_up, status.packs.map((p) => `${p.paid_cents}+${p.bonus_cents}`).join()], [false, true, '1500+0,5000+500,15000+3000,50000+15000'])
    const body = { client_id: a.id, action: 'create', pack: 'p50', accepted: true, accepted_version: status.terms_version }
    assert.strictEqual((await call(a.user, body)).reason, 'closed')
    assert.strictEqual((await call(ADMIN, body)).code, 200, 'an admin can test before it opens')
    process.env.WALLET_TOPUPS = 'open'
    assert.deepStrictEqual([(await call(manager, body)).code, (await call(guest, body)).code], [403, 403])
    assert.strictEqual((await call(manager, { client_id: a.id, action: 'status' })).can_top_up, false)
    assert.strictEqual((await call(a.user, { ...body, accepted: 'yes' })).reason, 'terms')
    assert.strictEqual((await call(a.user, { ...body, accepted_version: 'old' })).reason, 'terms')
    assert.strictEqual((await call(a.user, { ...body, pack: 'toString' })).code, 400)
    store.created.length = 0
    assert.strictEqual((await call(a.user, { ...body, amount: 1 })).url, 'https://checkout.stripe.com/x')
    const o = store.created[0]
    assert.deepStrictEqual([o.line_items[0].price_data.unit_amount, o.mode, o.automatic_tax.enabled, o.tax_id_collection.enabled, o.payment_method_types, o.metadata.account_id], [5000, 'payment', true, true, undefined, String(a.acc)])
    assert.deepStrictEqual([o.payment_intent_data.metadata, o.invoice_creation.invoice_data.metadata], [o.metadata, o.metadata])
    assert.strictEqual(store.customers, 1, 'one Stripe customer per wallet')
    assert.strictEqual(await q(`select period || ' ' || (reference = '${o.client_reference_id}') from terms_acceptances order by id desc limit 1`), 'p50 true')
    await q(`update wallets set frozen_at = now() where account_id = ${a.acc}`)
    assert.strictEqual((await call(a.user, body)).reason, 'wallet_frozen')
    const planned = await account(); users.set(planned.user, { role: 'viewer' }); await q(`update clients set plan = 'growth' where id = ${planned.id}`)
    assert.strictEqual((await call(planned.user, { ...body, client_id: planned.id })).reason, 'not_wallet_plan')
  })

  check('Google engines are sold only while the shared pool covers them', async () => {
    const { googlePaused } = require(path.join(FN, '_wallet.js'))
    await q('delete from collection_jobs')
    const both = ['chatgpt', 'google_ai', 'ai_overview']
    const at = (left) => googlePaused(db, both, 10, async () => left).then((r) => r.length)
    assert.deepStrictEqual([await at(530), await at(529), await at(null)], [0, 2, 2])
    const a = await account({ prompts: 1 })
    await q(`with r as (insert into collection_runs (client_id) values (${a.id}) returning id) insert into collection_jobs (run_id, client_id, prompt_id, prompt_text, client_config, engines) select id, ${a.id}, ${a.promptIds[0]}, 'x', '{}', array['gemini','ai_overview'] from r`)
    assert.deepStrictEqual([await at(531), await at(532)], [2, 0], 'what is queued already is counted')
    assert.deepStrictEqual(await googlePaused(db, ['gemini'], 10, async () => { throw new Error('not asked') }), [])
  })

  check('a cancelled subscription returns to the wallet, or to Free without one', async () => {
    const a = await account(); const none = await account({ plan: 'growth', open: false })
    await q(`alter table clients add column if not exists stripe_customer_id text, add column if not exists stripe_subscription_id text`); await q(`notify pgrst, 'reload schema'`); await new Promise((r) => setTimeout(r, 1500))
    await q(`update clients set plan = 'growth', stripe_customer_id = 'cus_a' where id = ${a.id}; update clients set stripe_customer_id = 'cus_b' where id = ${none.id}`)
    assert.deepStrictEqual([await send('customer.subscription.deleted', { id: 'sub_a', customer: 'cus_a' }), await send('customer.subscription.deleted', { id: 'sub_b', customer: 'cus_b' })], [200, 200])
    assert.strictEqual(await q(`select string_agg(plan || ':' || refresh_cadence, ' ' order by id) from clients where id in (${a.id}, ${none.id})`), 'wallet_trial:manual free:monthly')
  })
  await runChecks(1)
  console.log(`\n${count()} checks passed`)
}
main().catch((e) => { console.error('FAIL', e.message || e); process.exitCode = 1 })
  .finally(async () => { stopRest(); await teardown() })
