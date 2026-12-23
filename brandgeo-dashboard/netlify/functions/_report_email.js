/**
 * _report_email.js - the free check's report link, by email, to the person who
 * asked for it. OFF unless AUDIT_REPORT_EMAIL is 'on' in Netlify: the founder
 * switches it. While it is off nothing says that an email is coming
 * (`report_email` in get-audit-report.js drives the button).
 *
 * One email per check, never more (unlock-audit-report.js claims the row).
 */
const { sendBrandedEmail, APP_URL } = require('./_email')

const reportEmailOn = () => process.env.AUDIT_REPORT_EMAIL === 'on'

function reportEmail({ domain, token }) {
  const url = `${APP_URL}/audit/${encodeURIComponent(token)}`
  return {
    subject: `Your AI visibility report for ${domain}`,
    heading: 'Your report is ready',
    paragraphs: [
      `Here is the report you asked for on ${domain}: every buyer question we asked Gemini, who it named, and what to fix first.`,
      'You can save it as a PDF from the same page. We keep it for 90 days.',
    ],
    cta: { label: 'Open my report', url },
    footerNote: 'You get this one email because this address was entered on getbrandgeo.com. If that was not you, ignore it.',
  }
}

/** True only when the mail service took it. Never throws: the report is open anyway. */
async function sendReportEmail({ to, domain, token }) {
  if (!reportEmailOn()) return false
  try {
    const r = await sendBrandedEmail({ to, ...reportEmail({ domain, token }) })
    if (!r.ok) console.error('[ReportEmail] not sent:', r.error)
    return !!r.ok
  } catch (e) {
    console.error('[ReportEmail] threw:', e.message)
    return false
  }
}

module.exports = { reportEmailOn, reportEmail, sendReportEmail }
