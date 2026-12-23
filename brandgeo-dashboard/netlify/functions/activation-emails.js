/**
 * activation-emails.js -- daily cron, x-cron-key. Four emails that bring a person
 * back to the step they stopped at:
 *
 *   invite_reminder   invited, never in, link ran out     -> a new 30 day link
 *   setup_unfinished  no confirmation, brand or questions -> that step
 *   results_ready     first answers arrived after they left
 *   inactive_week     away 7 days, new answers since
 *
 * Who gets what is decided in SQL (activation_due). Each person gets each email
 * once, at most one in 3 days, and never after opting out.
 *
 * OFF until ACTIVATION_EMAILS_FROM holds a date (YYYY-MM-DD). The date is the
 * switch and the limit: nothing that happened before it is mailed.
 *
 * POST { "dry_run": true, "from": "2026-11-01" } lists ids and kinds, sends
 * nothing and writes nothing; it also works while the switch is off.
 *
 * Logs and job_runs hold ids, kinds and status numbers, never an address or the
 * mail service's message (it can quote the address).
 */

const { createClient } = require('@supabase/supabase-js')
const { requireCronAuth } = require('./_cron_auth')
const { recordJobRun } = require('./_gsc_sync')
const { sendBrandedEmail, APP_URL } = require('./_email')
const { deliverInvite, isAccepted, channelEnabled } = require('./_invite_link')
const { newUnsubscribe } = require('./email-unsubscribe')

const JOB = 'activation-emails'
const MAX_PER_RUN = 15
const RUN_BUDGET_MS = 14000     // no new email after this; the function stops at 26 s
const SEND_TIMEOUT_MS = 8000

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
function parseFrom(value) {
  if (!DATE_RE.test(value || '')) return null
  const d = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d.toISOString()
}

const cleanName = (name) => String(name || '').replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, 80) || 'your brand'
const many = (n, one, more) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`

/** The words of one email, and of its short dashboard copy (null: no dashboard yet). */
function compose(row, inviteUrl = null) {
  const brand = cleanName(row.client_name)
  const answers = row.answers || 0
  const named = row.named || 0
  const namedText = named === 0
    ? `${answers === 1 ? 'It does not name' : 'None of them names'} ${brand}.`
    : `${named === answers ? (answers === 1 ? 'It names' : 'All of them name') : `${named.toLocaleString('en-US')} of them ${named === 1 ? 'names' : 'name'}`} ${brand}.`

  switch (`${row.kind}${row.variant ? `:${row.variant}` : ''}`) {
    case 'invite_reminder':
      return {
        mail: {
          subject: `Your BrandGEO login for ${brand} is not set up yet`,
          heading: `Set up your login for ${brand}`,
          paragraphs: [
            `You were invited to BrandGEO, which checks whether AI assistants name ${brand} when people ask them for advice.`,
            'The link we sent before has run out. This is a new one, and it works for 30 days. You choose a password and you are in.',
          ],
          cta: { label: 'Set up my login', url: inviteUrl },
          footerNote: 'If this invite is not for you, you can ignore this email.',
        },
        card: null,
      }
    case 'setup_unfinished:unconfirmed':
      return {
        mail: {
          subject: 'Your BrandGEO signup is not finished',
          heading: 'One step left in your signup',
          paragraphs: [
            'You started a BrandGEO signup with this address, but the address was not confirmed.',
            'If the link in our first email no longer works, enter your details once more and we will send a new one.',
          ],
          cta: { label: 'Get a new link', url: `${APP_URL}/signup` },
          footerNote: 'If you did not sign up, you can ignore this email.',
        },
        card: null,
      }
    case 'setup_unfinished:no_brand':
      return {
        mail: {
          subject: 'Add your website to BrandGEO',
          heading: 'Your account has no brand yet',
          paragraphs: [
            'You have a BrandGEO login, but no website is connected to it, so there is nothing to check.',
            'Add your website and we will write the first questions. You confirm them, and the first check starts.',
          ],
          cta: { label: 'Add my website', url: `${APP_URL}/welcome` },
        },
        card: null,
      }
    case 'setup_unfinished:no_questions':
      return {
        mail: {
          subject: 'Your first BrandGEO check has not started',
          heading: 'Choose your first questions',
          paragraphs: [
            'BrandGEO asks AI assistants the questions your customers ask, then shows you who they name. No question is confirmed in your account yet, so nothing has been checked.',
            'Open your dashboard to confirm the questions we suggest, or write your own. Three to five are enough.',
          ],
          cta: { label: 'Choose my questions', url: `${APP_URL}/` },
        },
        card: { title: 'Choose your first questions', body: 'Nothing has been checked yet, because no question is confirmed. Three to five are enough to start.', cta_label: 'Write my own', cta_url: '/prompts' },
      }
    case 'results_ready':
      return {
        mail: {
          subject: `Your first results for ${brand} are in`,
          heading: `First results for ${brand}`,
          paragraphs: [
            `We collected ${many(answers, 'answer', 'answers')} from AI assistants. ${namedText}`,
            'In your dashboard you can read every answer and see who was named in it.',
          ],
          cta: { label: 'See my results', url: `${APP_URL}/` },
        },
        card: { title: 'Your first results are in', body: `${many(answers, 'answer', 'answers')} collected. ${namedText}`, cta_label: null, cta_url: null },
      }
    case 'inactive_week':
      return {
        mail: {
          subject: `${many(answers, 'new answer', 'new answers')} for ${brand} since your last visit`,
          heading: 'New since your last visit',
          paragraphs: [
            `We collected ${many(answers, 'new answer', 'new answers')} from AI assistants since you were last here. ${namedText}`,
            'Open your dashboard to read them and see what changed.',
          ],
          cta: { label: 'See what changed', url: `${APP_URL}/` },
        },
        card: { title: 'New since your last visit', body: `${many(answers, 'new answer', 'new answers')} collected. ${namedText}`, cta_label: null, cta_url: null },
      }
    default:
      return null
  }
}

/** 'sent' | 'failed' (refused, may be retried) | 'unknown' (no clear answer, never retried). */
async function sendOnce(send, message, timeoutMs) {
  let timer
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false, timedOut: true }), timeoutMs) })
  let res
  try { res = await Promise.race([send(message), timeout]) } catch { res = { ok: false } } finally { clearTimeout(timer) }
  if (res && res.ok) return { status: 'sent', code: null }
  const http = res && res.status
  if (res && res.skipped) return { status: 'failed', code: 'not_configured' }
  if (http >= 400 && http < 500) return { status: 'failed', code: `http_${http}` }
  return { status: 'unknown', code: res && res.timedOut ? 'timeout' : http ? `http_${http}` : 'network' }
}

async function run(event, deps = {}) {
  const gate = requireCronAuth(event)
  if (gate) return gate.response

  const db = deps.db || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const send = deps.send || sendBrandedEmail
  const deliver = deps.deliver || deliverInvite
  const now = deps.now || (() => new Date())
  const started = Date.now()
  const elapsed = deps.elapsed || (() => Date.now() - started)
  const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

  let body = {}
  try { body = JSON.parse(event.body || '{}') || {} } catch { return reply(400, { error: 'bad_json' }) }
  const dryRun = body.dry_run === true

  const setting = (process.env.ACTIVATION_EMAILS_FROM || '').trim()
  const from = parseFrom(dryRun && body.from ? String(body.from) : setting)
  if (!from) {
    if (dryRun) return reply(400, { error: 'from_date_needed' })
    if (!setting) { await recordJobRun(db, JOB, true, { off: true }); return reply(200, { off: true }) }
    await recordJobRun(db, JOB, false, { error: 'bad_from_date' })
    return reply(500, { error: 'bad_from_date' })
  }

  const list = await db.rpc('activation_due', { p_from: from, p_now: now().toISOString() })
  if (list.error) {
    console.error(`[${JOB}] due read failed (${list.error.code || 'n/a'})`)
    if (!dryRun) await recordJobRun(db, JOB, false, { error: 'due_read_failed' })
    return reply(500, { error: 'due_read_failed' })
  }
  const due = list.data || []
  if (dryRun) {
    return reply(200, { dry_run: true, from, due: due.map((d) => ({ user_id: d.user_id, client_id: d.client_id, kind: d.kind, variant: d.variant, answers: d.answers, named: d.named })) })
  }

  const count = { due: due.length, sent: 0, failed: 0, unknown: 0, skipped: 0 }
  let lastCode = null
  let writeFailed = false
  const codes = {}

  // A run that died between taking an email and saving its result: we cannot know whether
  // it went out, so it is closed as unknown, never retried, and reported once.
  const dead = await db.from('activation_emails').update({ status: 'unknown', error: 'interrupted' })
    .eq('status', 'claimed').lt('claimed_at', new Date(now().getTime() - 3600e3).toISOString()).select('id')
  if (dead.error) { writeFailed = true; console.error(`[${JOB}] interrupted emails not closed (${dead.error.code || 'n/a'})`) }
  if ((dead.data || []).length) { count.unknown += dead.data.length; codes.interrupted = dead.data.length }

  // While invite links are switched off a new one would not open, so no reminder is taken.
  const linksOff = process.env.INVITE_REDEEM_DISABLED === '1' || !channelEnabled()
  const todo = linksOff ? due.filter((d) => d.kind !== 'invite_reminder') : due
  count.skipped += due.length - todo.length

  for (const row of todo.slice(0, MAX_PER_RUN)) {
    if (elapsed() > RUN_BUDGET_MS) break
    const label = `${row.kind} user ${row.user_id}`
    try {
      // Read the person again: they may have signed in since the list was made.
      const got = await db.auth.admin.getUserById(row.user_id)
      const user = got && got.data && got.data.user
      const waiting = row.kind === 'invite_reminder' || row.variant === 'unconfirmed'
      if (!user || !user.email || (waiting && isAccepted(user)) || !compose(row, 'x')) { count.skipped++; continue }

      const unsub = newUnsubscribe()
      const claim = await db.rpc('activation_claim', { p_user: row.user_id, p_kind: row.kind, p_client: row.client_id, p_variant: row.variant, p_hash: unsub.hash })
      if (claim.error) { console.error(`[${JOB}] ${label}: claim failed (${claim.error.code || 'n/a'})`); count.skipped++; writeFailed = true; continue }
      if (!claim.data) { count.skipped++; continue }

      let invite = null
      let outcome = null
      if (row.kind === 'invite_reminder') {
        invite = await deliver(db, {
          user, role: 'viewer', clientId: row.client_id, clientName: row.client_name,
          source: 'activation-email', actor: null, delivery: 'copy', replaceLive: false, now,
        })
        if (!invite || !invite.ok || !invite.inviteUrl) outcome = { status: 'failed', code: `invite_${(invite && invite.code) || 'error'}` }
      }
      const words = compose(row, invite && invite.inviteUrl)
      if (!outcome) outcome = await sendOnce(send, { ...words.mail, to: user.email, kind: 'marketing', unsubscribeUrl: unsub.url }, deps.sendTimeoutMs || SEND_TIMEOUT_MS)

      // A refused reminder: its new link reached nobody, so it must not stay open.
      if (outcome.status === 'failed' && invite && invite.linkId) {
        await db.from('client_invite_links').update({ revoked_at: now().toISOString(), revoked_reason: 'send_failed' }).eq('id', invite.linkId).is('revoked_at', null)
      }
      const saved = await db.from('activation_emails')
        .update({ status: outcome.status, error: outcome.code, sent_at: outcome.status === 'sent' ? now().toISOString() : null })
        .eq('id', claim.data)
      if (saved.error) { writeFailed = true; console.error(`[${JOB}] ${label}: status not saved (${saved.error.code || 'n/a'})`) }

      // Not a problem: they got a working link, or came in, a moment before us.
      const overtaken = ['invite_busy', 'invite_already_accepted'].includes(outcome.code)
      count[overtaken ? 'skipped' : outcome.status]++
      if (outcome.code) codes[outcome.code] = (codes[outcome.code] || 0) + 1
      console.log(`[${JOB}] ${label}: ${outcome.status}${outcome.code ? ` (${outcome.code})` : ''}`)

      // House rule: every email also shows, shorter, in the dashboard. Once per client.
      if (outcome.status === 'sent' && words.card && row.client_id) {
        const before = await db.from('activation_emails').select('user_id').eq('client_id', row.client_id).eq('kind', row.kind).eq('status', 'sent')
        if (!before.error && !(before.data || []).some((r) => r.user_id !== row.user_id)) {
          const note = await db.from('client_notifications').insert({ client_id: row.client_id, kind: 'activation', ...words.card, meta: { email: row.kind } })
          if (note.error) console.error(`[${JOB}] ${label}: dashboard note not saved (${note.error.code || 'n/a'})`)
        }
      }
      lastCode = outcome.code
      // The mail service is refusing everyone: stop, the rest go tomorrow.
      if (['http_401', 'http_403', 'http_429', 'not_configured'].includes(lastCode)) break
    } catch (e) {
      count.skipped++
      writeFailed = true
      console.error(`[${JOB}] ${label}: threw`)
    }
  }

  const error = count.failed || count.unknown ? 'send_problem' : writeFailed ? 'write_problem' : null
  await recordJobRun(db, JOB, !error, { ...count, ...(Object.keys(codes).length ? { codes } : {}), ...(error ? { error } : {}) })
  return reply(200, count)
}

exports.handler = (event) => run(event)
exports._run = run
exports._compose = compose
exports._parseFrom = parseFrom
