/**
 * _snapshot.js - the paid GEO snapshot (EUR 49, sold on aisaasradar.com): what
 * is asked, when the result is good enough to send, and the two emails.
 *
 * ENGINES holds only what can be delivered. Google AI Mode comes back here, and
 * in the offer, on the same day: it needs 20 SerpApi searches per snapshot.
 */
const crypto = require('crypto')
const { sendBrandedEmail, APP_URL } = require('./_email')

const ENGINES = ['chatgpt', 'perplexity', 'gemini']
const QUESTIONS = 20
const MIN_ANSWERS = 17          // per engine, of 20. Below that nothing is sent.
const COST_EUR = 2.4            // 20 x (chatgpt 0.0815 + gemini 0.032 + perplexity 0.0051), average of our own checks 24 to 26 Dec 2026
const ORDERS_PER_DAY = 25       // a leaked key costs at most about EUR 60 a day

/** SNAPSHOT_DELIVERY=on sends the finished report to the buyer. The founder switches it. */
const deliveryOn = () => process.env.SNAPSHOT_DELIVERY === 'on'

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
      'The report lists every question, the companies named where you were not, and three fixes. Press "Save as PDF" on the page to keep it. The page stays online for 90 days.',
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

module.exports = { ENGINES, QUESTIONS, MIN_ANSWERS, COST_EUR, ORDERS_PER_DAY, deliveryOn, reportUrl, sameKey, shortOf, snapshotEmail, sendSnapshot }
