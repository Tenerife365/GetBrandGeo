/**
 * unlock-audit-report.js
 * Email-gate for the Instant Audit Engine's full report (SALES-ENGINE.md
 * §2.4 "gate the full report behind an email... straight into HubSpot as a
 * lead"). POST { token, email, honeypot? } -> marks the audit unlocked,
 * upserts a prospect_leads row, and best-effort pushes to HubSpot (see
 * _hubspot.js, degrades gracefully if HUBSPOT_API_KEY isn't set yet).
 */

const { createClient } = require('@supabase/supabase-js')
const { corsHeaders, preflight, err, PUBLIC_ALLOWED_ORIGINS } = require('./_prospect_guard')
const { pushLeadToHubSpot } = require('./_hubspot')
const { sendReportEmail } = require('./_report_email')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

exports.handler = async (event) => {
  const origin = event.headers['origin'] || event.headers['Origin'] || ''
  if (event.httpMethod === 'OPTIONS') return preflight(origin)
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: corsHeaders(origin), body: 'Method Not Allowed' }
  if (origin && !PUBLIC_ALLOWED_ORIGINS.includes(origin)) return err(403, 'Forbidden: origin not allowed', origin)

  let body
  try { body = JSON.parse(event.body || '{}') } catch { return err(400, 'Invalid JSON', origin) }

  if (body.honeypot) {
    // Bot-guard (same convention as _prospect_guard.js's guardPublicRequest),
    // pretend success rather than reveal the check to a bot form-filler.
    return { statusCode: 200, headers: corsHeaders(origin), body: JSON.stringify({ ok: true }) }
  }

  const token = body.token
  const email = String(body.email || '').trim().toLowerCase()
  if (!token) return err(400, 'Missing token', origin)
  if (!EMAIL_RE.test(email)) return err(400, 'Please enter a valid email address', origin)

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const { data: audit, error: fetchErr } = await supabase.from('prospect_audits').select('*').eq('token', token).single()
  if (fetchErr || !audit) return err(404, 'Audit not found', origin)

  // A paid snapshot is open already and its buyer is known: nobody else becomes a lead on it.
  if (audit.created_via === 'snapshot') return { statusCode: 200, headers: corsHeaders(origin), body: JSON.stringify({ ok: true, token, emailed: false }) }

  const nowIso = new Date().toISOString()
  // The first address wins, in one statement: it is the visitor's own, and it
  // is what keeps one check from sending more than one email.
  const { data: claimed, error: updErr } = await supabase.from('prospect_audits').update({
    unlocked: true, email, email_captured_at: nowIso, updated_at: nowIso,
  }).eq('id', audit.id).is('email_captured_at', null).select('id')
  if (updErr) {
    console.error('[Unlock] update failed:', updErr.message)
    return { statusCode: 500, headers: corsHeaders(origin), body: JSON.stringify({ error: 'Could not unlock report. Please try again.' }) }
  }

  // Pressed again, with the same address or another one: already stored and open.
  const first = Array.isArray(claimed) && claimed.length > 0
  if (!first && email === String(audit.email || '').toLowerCase()) {
    return { statusCode: 200, headers: corsHeaders(origin), body: JSON.stringify({ ok: true, token, emailed: false }) }
  }

  const hubspotResult = await pushLeadToHubSpot({
    email, domain: audit.domain, auditToken: token, score: audit.ai_score, category: audit.category,
  })

  // hubspot_error records WHY a push did not land (funnel audit F6). Before
  // this, a failed push and a missing API key and a lead nobody had tried to
  // push were all the same row: hubspot_synced = false with no other trace. The
  // only lead this funnel has ever produced sat in that state for 22 days and
  // was indistinguishable from success at a glance, which is the same defect
  // shape as job_runs.ok on the roadmap.
  //
  // _hubspot.js has always returned a `reason` ('not_configured', 'api_error',
  // 'exception', 'already_exists'); this function simply threw it away. Null on
  // success, so the column reads as an exception log rather than a status.
  const { error: leadErr } = await supabase.from('prospect_leads').insert([{
    audit_id: audit.id, domain: audit.domain, email,
    source: 'instant_audit',
    hubspot_synced: hubspotResult.synced,
    hubspot_contact_id: hubspotResult.contactId,
    hubspot_error: hubspotResult.synced ? null : (hubspotResult.reason || 'unknown'),
    created_at: nowIso,
  }])

  if (leadErr) console.error(`[Unlock] lead row not written for audit ${audit.id}:`, leadErr.message)

  // Only on the first address, only while the switch is on (_report_email.js).
  const emailed = first ? await sendReportEmail({ to: email, domain: audit.domain, token }) : false

  console.log(`[Unlock] audit:${audit.id} emailed:${emailed} hubspot_synced:${hubspotResult.synced}${hubspotResult.synced ? '' : ` reason:${hubspotResult.reason || 'unknown'}`}`)

  return { statusCode: 200, headers: corsHeaders(origin), body: JSON.stringify({ ok: true, token, emailed }) }
}
