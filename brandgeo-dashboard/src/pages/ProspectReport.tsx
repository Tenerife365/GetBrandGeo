/**
 * ProspectReport.tsx - "Prospect PDF" (/prospect-report): an agency types a
 * domain and its own name, and gets a printable report on that brand.
 *
 * Owners and managers of an agency account, and admins. The server decides
 * (netlify/functions/prospect-report.js); this page only mirrors it.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { useClient } from '../lib/clientContext'
import { prospectQuota, readPreparedBy, reportPath, startProspectReport, storePreparedBy, type ProspectQuota } from '../lib/prospectReport'
import { Button, Card, Notice, Page, PageHeader } from '../components/ui'

const INPUT = 'h-10 w-full px-3 rounded-control border border-edge bg-surface text-body text-ink'

export default function ProspectReport() {
  const navigate = useNavigate()
  const { canMakeProspectReports } = useClient()
  const [domain, setDomain] = useState('')
  const [agency, setAgency] = useState(readPreparedBy)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [quota, setQuota] = useState<ProspectQuota | null>(null)

  useEffect(() => {
    if (!canMakeProspectReports) return
    let live = true
    prospectQuota().then(q => { if (live) setQuota(q) }).catch(() => undefined)
    return () => { live = false }
  }, [canMakeProspectReports])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!domain.trim() || !agency.trim()) { setError('Enter the website and your agency name.'); return }
    setError(null)
    setBusy(true)
    storePreparedBy(agency.trim())
    try {
      const { token } = await startProspectReport(domain.trim())
      navigate(reportPath(token, agency, true))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The report could not start. Please try again.')
      setBusy(false)
    }
  }

  return (
    <Page>
      <PageHeader title="Prospect PDF" subtitle="A three page AI visibility report on a brand you want to win, with your agency on the cover." />
      {!canMakeProspectReports ? (
        <Notice tone="accent" title="Part of agency accounts">Write to us from Support and we will set yours up.</Notice>
      ) : (
        <Card className="max-w-xl">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <label className="block text-meta text-ink-2">
              Website of the brand
              <input value={domain} onChange={e => setDomain(e.target.value)} placeholder="example.com" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={253} className={`${INPUT} mt-1`} />
            </label>
            <label className="block text-meta text-ink-2">
              Your agency, as it should read on the cover
              <input value={agency} onChange={e => setAgency(e.target.value)} placeholder="Your agency" maxLength={80} className={`${INPUT} mt-1`} />
            </label>
            {error && <p role="alert" className="m-0 text-body text-neg">{error}</p>}
            <Button type="submit" variant="primary" icon={FileText} disabled={busy || (quota !== null && Math.min(quota.left_today, quota.left_month) <= 0)}>
              {busy ? 'Writing the buyer questions' : 'Generate Prospect PDF'}
            </Button>
            <p className="m-0 text-meta text-ink-2">
              Up to six buyer questions on five AI engines, most often ready within a minute. The same website within 7 days opens the report you already have.
              {quota && ` ${quota.left_today} left today, ${quota.left_month} this month.`}
            </p>
          </form>
        </Card>
      )}
    </Page>
  )
}
