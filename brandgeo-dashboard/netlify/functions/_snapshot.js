/**
 * _snapshot.js - the paid GEO snapshot (EUR 49, sold on aisaasradar.com): what
 * is asked, when the result is good enough to send, and the email.
 *
 * prospect_audits.snapshot_state: running, review, ready, failed, cancelled. The
 * worker ends 'running' in one conditional update, so a cancelled order is never
 * sent and a try that is not the last one never looks finished. The database
 * allows one live row per order (db/supabase-prospect-audits-src-2026-12-27.sql).
 *
 * ENGINES holds only what can be delivered. Google AI Mode comes back here, and
 * in the offer, on the same day: it needs 20 SerpApi searches per snapshot.
 */
const crypto = require('crypto')
const { sendBrandedEmail, APP_URL } = require('./_email')
const { recordAdminEvent } = require('./_admin_notify')

const ENGINES = ['chatgpt', 'perplexity', 'gemini']
const QUESTIONS = 20
const MIN_ANSWERS = 17          // per engine, of 20. Below that nothing is sent.
const COST_EUR = 2.4            // 20 x (chatgpt 0.0815 + gemini 0.032 + perplexity 0.0051), average of our own checks 24 to 26 Dec 2026
const ORDERS_PER_DAY = 25       // different orders
const FAILED_PER_ORDER = 3      // then a person looks. A leaked key costs at most about EUR 360 a day (25 x 3 x two tries)
const ROWS_PER_ORDER = 8        // corrections included
const STUCK_MS = 20 * 60_000    // the platform ends a worker after 15 minutes
const LIVE = ['running', 'review', 'ready']

/** SNAPSHOT_DELIVERY=on sends the finished report to the buyer. The founder switches it. */
const deliverySetting = () => String(process.env.SNAPSHOT_DELIVERY || '').trim().toLowerCase()
const deliveryOn = () => deliverySetting() === 'on'

const reportUrl = (token) => `${APP_URL}/audit/${encodeURIComponent(token)}/report`

function sameKey(given, wanted) {
  const a = Buffer.from(String(given || '')), b = Buffer.from(String(wanted || ''))
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b)
}

/** The engines that did not answer often enough, or [] when the snapshot can go out. */
function shortOf(engineResults) {
  const rows = Array.isArray(engineResults) ? engineResults : []
  return ENGINES.map((e) => ({ engine: e, answers: rows.filter((r) => r && r.engine === e).length }))
    .filter((x) => x.answers < MIN_ANSWERS)
}

function snapshotEmail({ domain, token, engineResults }) {
  const rows = Array.isArray(engineResults) ? engineResults : []
  const named = rows.filter((r) => r && r.brand_mentioned).length
  return {
    subject: `Your GEO snapshot for ${domain}`,
    heading: 'Your GEO snapshot is ready',
    paragraphs: [
      `We asked ${QUESTIONS} buyer questions on ChatGPT, Perplexity and Gemini. ${rows.length} answers came back, and ${named} of them ${named === 1 ? 'names' : 'name'} ${domain}.`,
      'The report lists every question, the companies named where you were not, and up to three fixes. Press "Save as PDF" on the page to keep it. The page stays online for 90 days.',
      'Is something wrong in it? Reply to this email.',
    ],
    cta: { label: 'Open my snapshot', url: reportUrl(token) },
    footerNote: `You get this email because a GEO snapshot was ordered for ${domain} on aisaasradar.com. BrandGEO runs the test.`,
  }
}

async function sendSnapshot(row) {
  if (!deliveryOn() || !row.email) return false
  const r = await sendBrandedEmail({
    to: row.email, replyTo: 'contact@getbrandgeo.com',
    ...snapshotEmail({ domain: row.domain, token: row.token, engineResults: row.engine_results }),
  })
  if (!r || !r.ok) console.error('[Snapshot] email not sent:', r && r.error)
  return !!(r && r.ok)
}

const isStuck = (row, nowMs = Date.now()) => row.snapshot_state === 'running' && nowMs - Date.parse(row.created_at) > STUCK_MS

/** Ends a stuck run and tells us, once, whoever notices it first: the shop's call or the hourly job. */
async function endStuck(db, row) {
  const { data } = await db.from('prospect_audits')
    .update({ snapshot_state: 'failed', error_message: 'the run stopped without an end', updated_at: new Date().toISOString() })
    .eq('id', row.id).eq('snapshot_state', 'running').select('id')
  if (!data || !data.length) return
  await recordAdminEvent(db, { type: 'snapshot_problem', title: `GEO snapshot stopped: ${row.domain}`, body: 'Paid order. The run stopped without an end. The buyer has received nothing. Send the order again.' })
}

/** Sends the finished report, or tells us to. The row is already 'ready'. */
async function deliver(db, row) {
  const sent = await sendSnapshot(row).catch(() => false)
  if (!sent) {
    await recordAdminEvent(db, {
      type: 'snapshot_problem', title: `GEO snapshot ready, not sent: ${row.domain}`,
      body: `${!row.email ? 'The order came without an email address.' : deliveryOn() ? 'The email failed.' : deliverySetting() ? 'Sending is switched off.' : 'Sending is switched off: SNAPSHOT_DELIVERY does not reach the live app.'} Report: ${reportUrl(row.token)}`,
    })
  }
  return sent
}

/** Called every hour by schedule-collections.js. */
async function reportStuckSnapshots(db) {
  try {
    const { data, error } = await db.from('prospect_audits').select('id, domain, created_at, snapshot_state')
      .eq('created_via', 'snapshot').eq('snapshot_state', 'running').limit(100)
    if (error) throw new Error(error.message)
    for (const row of (data || []).filter((r) => isStuck(r))) await endStuck(db, row)
  } catch (e) { console.warn('[Snapshot] stuck check failed:', e.message) }
}

module.exports = { FAILED_PER_ORDER, ROWS_PER_ORDER, LIVE, isStuck, endStuck, deliver, reportStuckSnapshots, ENGINES, QUESTIONS, MIN_ANSWERS, COST_EUR, ORDERS_PER_DAY, deliveryOn, reportUrl, sameKey, shortOf, snapshotEmail, sendSnapshot }
