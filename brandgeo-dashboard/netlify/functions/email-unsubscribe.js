/**
 * email-unsubscribe.js -- public, no JWT. The opt-out behind the Unsubscribe
 * button and the List-Unsubscribe header of our optional emails.
 *
 * GET  ?t=TOKEN   a small page with one button. It changes nothing: mail
 *                 scanners open every link in an email before the person does.
 * POST ?t=TOKEN   stops optional emails for that login (also what a mail
 *                 program posts for one-click unsubscribe, RFC 8058).
 *
 * An unknown token gets the same page as a known one. Sign-in, invite and
 * billing emails are not optional and are not affected.
 */

const crypto = require('crypto')
const { createClient } = require('@supabase/supabase-js')
const { esc, APP_URL } = require('./_email')

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/
const PATH = '/.netlify/functions/email-unsubscribe'
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')

/** A new token with the address its email links to. Only the hash is stored. */
function newUnsubscribe() {
  const token = crypto.randomBytes(32).toString('base64url')
  return { hash: hashToken(token), url: `${APP_URL}${PATH}?t=${token}` }
}

function page(heading, text, token = null) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>BrandGEO emails</title></head>
<body style="margin:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
<main style="max-width:420px;margin:12vh auto 0;padding:28px 24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;">
<h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;">${esc(heading)}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#475569;">${esc(text)}</p>
${token ? `<form method="post" action="${PATH}?t=${esc(token)}" style="margin:20px 0 0;"><button type="submit" style="min-height:44px;padding:0 20px;border:0;border-radius:10px;background:#7c3aed;color:#ffffff;font-size:15px;font-weight:600;cursor:pointer;">Stop these emails</button></form>` : ''}
</main></body></html>`
}

async function handle(event, { supabase = null } = {}) {
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex',
  }
  const reply = (statusCode, html) => ({ statusCode, headers, body: html })
  const method = event.httpMethod
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') return reply(405, page('This page only opens from an email', 'Use the Unsubscribe button in the email we sent you.'))

  const token = String((event.queryStringParameters || {}).t || '')
  if (!TOKEN_RE.test(token)) return reply(400, page('This link is not complete', 'Open the Unsubscribe button in the email again, or reply to the email and we will do it for you.'))
  if (method !== 'POST') return reply(200, page('Stop optional emails?', 'We will no longer email you about your setup or your results. Emails you need to sign in or about a payment still arrive.', token))

  const retry = () => reply(503, page('That did not work', 'Please try again in a minute, or reply to the email and we will do it for you.', token))
  try {
    const db = supabase || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
    const { data, error } = await db.from('email_unsubscribe_tokens').select('user_id').eq('token_hash', hashToken(token)).maybeSingle()
    if (error) { console.error(`[email-unsubscribe] lookup failed (${error.code || 'n/a'})`); return retry() }
    if (data) {
      const ins = await db.from('email_optouts').insert({ user_id: data.user_id, reason: 'person' })
      // 23505: already opted out.
      if (ins.error && ins.error.code !== '23505') { console.error(`[email-unsubscribe] opt-out failed (${ins.error.code || 'n/a'})`); return retry() }
      console.log(`[email-unsubscribe] user ${data.user_id}: opted out`)
    } else {
      console.log('[email-unsubscribe] unknown token')
    }
    return reply(200, page('Done', 'You will not get these emails again.'))
  } catch (e) {
    console.error('[email-unsubscribe] threw')
    return retry()
  }
}

exports.handler = (event) => handle(event)
exports.handle = handle
exports.newUnsubscribe = newUnsubscribe
