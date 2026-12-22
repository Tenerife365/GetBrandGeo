/**
 * wallet-expiry.js - daily: prepaid credit expires 12 months after it was added,
 * and its owner is told by email at least 30 days before (terms.html, prepaid
 * credit; db/supabase-wallet-expiry-2026-12-22.sql).
 *
 * The email goes out first and is recorded after. If the record fails the owner
 * gets it again tomorrow. Credit without a record never expires, so a mail
 * problem costs us time and never costs a customer money.
 *
 * Called by pg_cron with x-cron-key. POST { "dry_run": true } lists account ids,
 * dates and amounts, sends nothing and writes nothing. Writes one job_runs row
 * for the watchdog. Logs hold account ids, never an address.
 */
const { createClient } = require('@supabase/supabase-js')
const { requireCronAuth } = require('./_cron_auth')
const { recordJobRun } = require('./_gsc_sync')
const { sendBrandedEmail, APP_URL } = require('./_email')

const JOB = 'wallet-expiry'
const MAX_PER_RUN = 40
const RUN_BUDGET_MS = 14000     // no new email after this; the function stops at 26 s
const SEND_TIMEOUT_MS = 8000

const eur = (cents) => `€${(cents / 100).toFixed(2)}`
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** lots: [{ expires_on, left_cents }], earliest first. */
function compose(lots) {
  const total = eur(lots.reduce((n, l) => n + Number(l.left_cents), 0))
  const one = lots.length === 1
  return {
    subject: one ? `${total} of your BrandGEO credit expires on ${day(lots[0].expires_on)}` : `${total} of your BrandGEO credit expires soon`,
    heading: 'Some of your credit is about to expire',
    paragraphs: [
      `Credit lasts 12 months from the day it is added. You have ${total} that you have not used yet.`,
      one ? `You can use it until the end of ${day(lots[0].expires_on)} (UTC). After that it is taken off your balance.`
        : 'You can use each part until the end of its date (UTC). After that it is taken off your balance.',
      'Your next checks use this credit first.',
    ],
    bullets: one ? [] : lots.map((l) => `${eur(Number(l.left_cents))} until ${day(l.expires_on)}`),
    cta: { label: 'See my balance', url: `${APP_URL}/account` },
    footerNote: 'You get this email because you own this BrandGEO account and its credit has an end date.',
  }
}

async function sendOnce(send, message, timeoutMs) {
  let timer
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false }), timeoutMs) })
  try { return !!(await Promise.race([send(message), timeout])).ok } catch { return false } finally { clearTimeout(timer) }
}

async function rpc(db, name, args) {
  const { data, error } = await db.rpc(name, args)
  if (error) throw new Error(`${name} failed (${error.code || 'n/a'})`)
  return data
}

/** The addresses of an account's owners. A login that is switched off is not one. */
async function ownersOf(db, accountId, now) {
  const { data, error } = await db.from('account_members').select('user_id').eq('account_id', accountId).eq('role', 'owner')
  if (error) throw new Error(`owners read failed (${error.code || 'n/a'})`)
  const out = []
  for (const m of data || []) {
    const { data: got, error: uErr } = await db.auth.admin.getUserById(m.user_id)
    if (uErr) throw new Error('owner login read failed')
    const u = got && got.user
    if (u && u.email && !(u.banned_until && new Date(u.banned_until) > now)) out.push(u.email)
  }
  return out
}

async function run(event, deps = {}) {
  const gate = requireCronAuth(event)
  if (gate) return gate.response
  const db = deps.db || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const send = deps.send || sendBrandedEmail
  const started = Date.now()
  const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

  let body
  try { body = JSON.parse(event.body || '{}') || {} } catch { return reply(400, { error: 'bad_json' }) }

  const out = { told: 0, no_owner: 0, not_sent: 0, left_for_tomorrow: 0, expired_accounts: 0, expired_cents: 0 }
  let error = null
  try {
    if (body.dry_run === true) return reply(200, { dry_run: true, due: await rpc(db, 'wallet_expiry_due') })
    const gone = await rpc(db, 'wallet_expire')
    out.expired_accounts = gone.accounts
    out.expired_cents = gone.cents

    const byAccount = new Map()
    for (const r of (await rpc(db, 'wallet_expiry_due')) || []) byAccount.set(r.account_id, [...(byAccount.get(r.account_id) || []), r])
    let n = 0
    for (const [accountId, lots] of byAccount) {
      if (n++ >= MAX_PER_RUN || Date.now() - started > RUN_BUDGET_MS) { out.left_for_tomorrow++; continue }
      try {
        const owners = await ownersOf(db, accountId, new Date())
        if (!owners.length) { out.no_owner++; console.error(`[${JOB}] account ${accountId}: no owner to tell`); continue }
        // One email each, so owners do not see each other's address. One that arrives is a notice.
        const sent = await Promise.all(owners.map((to) => sendOnce(send, { ...compose(lots), to }, deps.sendTimeoutMs || SEND_TIMEOUT_MS)))
        if (!sent.some(Boolean)) { out.not_sent++; console.error(`[${JOB}] account ${accountId}: email not sent`); continue }
        for (const l of lots) await rpc(db, 'wallet_expiry_noticed', { p_transaction_ids: l.transaction_ids, p_expires_on: l.expires_on })
        out.told++
      } catch (e) { out.not_sent++; console.error(`[${JOB}] account ${accountId}: ${e.message}`) }
    }
  } catch (e) { error = String(e.message).slice(0, 300); console.error(`[${JOB}] ${error}`) }

  if (body.dry_run === true) return reply(500, { error })
  await recordJobRun(db, JOB, !error && !out.no_owner && !out.not_sent, error ? { ...out, error } : out)
  return reply(error ? 500 : 200, error ? { ...out, error } : out)
}

exports.handler = (event) => run(event)
exports._run = run
exports._compose = compose
