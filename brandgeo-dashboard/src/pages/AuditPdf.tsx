/**
 * AuditPdf.tsx - the printable report of one audit (/audit/:token/report).
 *
 * Public like /audit/:token: the token is the key, and an audit that is still
 * locked shows nothing here. Two readers: an agency with a prospect report, and
 * a visitor who unlocked the free check. After the #: `by` puts an agency name
 * on the cover, `print=1` opens the print window as soon as the page is ready.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowLeft, Loader2, Printer } from 'lucide-react'
import { auditMethod, auditReportView, buildReportPaper, type AuditForPaper } from '../lib/views/reportPaper'
import { reportTitle } from '../lib/views/reportView'
import { countPdf } from '../lib/prospectReport'
import ReportPaper from '../components/report/ReportPaper'
import { Button, buttonClasses } from '../components/ui'

const POLL_MS = 3000
/** Reads that fail one after another before the page says so. */
const MAX_MISSES = 15

type Loaded =
  | { state: 'loading' | 'working' | 'locked' | 'missing' }
  | { state: 'failed'; message: string }
  | { state: 'ready'; audit: AuditForPaper }

export default function AuditPdf() {
  const { token = '' } = useParams<{ token: string }>()
  const { hash } = useLocation()
  const params = useMemo(() => new URLSearchParams(hash.slice(1)), [hash])
  const [agency, setAgency] = useState(() => (params.get('by') ?? '').slice(0, 80))
  const autoPrint = params.get('print') === '1'
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const [today] = useState(() => new Date())

  useLayoutEffect(() => {
    const root = document.documentElement
    const wasLight = root.classList.contains('light')
    root.classList.add('light')
    return () => { if (!wasLight) root.classList.remove('light') }
  }, [])

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let misses = 0
    const read = async () => {
      let next: Loaded | null = null
      try {
        const res = await fetch(`/.netlify/functions/get-audit-report?token=${encodeURIComponent(token)}`)
        if (res.status >= 400 && res.status < 500) next = { state: 'missing' }
        else if (res.ok) {
          const d = await res.json()
          if (d.status === 'ready') next = d.unlocked ? { state: 'ready', audit: d } : { state: 'locked' }
          else if (d.status === 'error') next = { state: 'failed', message: d.error_message || 'This check could not finish.' }
          else next = { state: 'working' }
        }
      } catch { /* a dropped connection: the next read tries again */ }
      if (!live) return
      misses = next ? 0 : misses + 1
      if (misses >= MAX_MISSES) next = { state: 'failed', message: 'The report could not be loaded. Reload the page to try again.' }
      if (next) setLoaded(next)
      if (!next || next.state === 'working') timer = setTimeout(read, POLL_MS)
    }
    void read()
    return () => { live = false; if (timer) clearTimeout(timer) }
  }, [token])

  const audit = loaded.state === 'ready' ? loaded.audit : null
  const paper = useMemo(() => {
    if (!audit) return null
    const { brandName, view } = auditReportView(audit)
    return view.dash.score && view.dash.cells.length > 0
      ? { brandName, view, score: view.dash.score, model: buildReportPaper(view, { brandName }) }
      : null
  }, [audit])

  // The browser proposes the page title as the PDF file name.
  useEffect(() => {
    if (!paper) return
    const before = document.title
    document.title = reportTitle(paper.brandName, today, agency)
    return () => { document.title = before }
  }, [paper, today, agency])

  const save = useCallback(() => {
    // Sent only for a signed-in agency: a visitor has no session, so nothing leaves the page.
    if (agency.trim()) countPdf('prospect')
    window.print()
  }, [agency])

  const printed = useRef(false)
  useEffect(() => {
    if (!paper || !autoPrint || printed.current) return
    // Give the logo and the fonts a moment, so the first page is complete.
    const id = setTimeout(() => { printed.current = true; void document.fonts.ready.then(save) }, 900)
    return () => clearTimeout(id)
  }, [paper, autoPrint, save])

  if (!paper) {
    const text = loaded.state === 'locked' ? 'This report opens after the email step on its own page.'
      : loaded.state === 'missing' ? 'This report link is no longer available. Reports are kept for 90 days.'
      : loaded.state === 'failed' ? loaded.message
      : loaded.state === 'ready' ? 'No engine answered in this check, so there is nothing to report.'
      : null
    return (
      <main className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="max-w-md text-center" role="status">
          {text === null
            ? <>
                <Loader2 size={28} aria-hidden="true" className="mx-auto mb-4 text-accent-ink animate-spin motion-reduce:animate-none" />
                <h1 className="m-0 text-heading">Asking the AI engines</h1>
                <p className="m-0 mt-2 text-body text-ink-2">The report opens here by itself, most often within a minute.</p>
              </>
            : <>
                <h1 className="m-0 text-heading">No report to show</h1>
                <p className="m-0 mt-2 mb-5 text-body text-ink-2">{text}</p>
                {loaded.state === 'locked' && <Link to={`/audit/${encodeURIComponent(token)}`} className={buttonClasses('primary')}>Open that page</Link>}
              </>}
        </div>
      </main>
    )
  }

  return (
    <div className="report-screen min-h-screen bg-canvas text-ink">
      <div className="print:hidden sm:sticky top-0 z-10 bg-surface border-b border-line">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-end gap-3">
          <Link to={`/audit/${encodeURIComponent(token)}`} className={buttonClasses('tertiary')}>
            <ArrowLeft size={16} aria-hidden="true" /> Web version
          </Link>
          <label className="flex flex-col gap-1 text-meta text-ink-2 grow sm:grow-0">
            Agency on the cover (optional)
            <input
              value={agency}
              onChange={e => setAgency(e.target.value)}
              maxLength={80}
              placeholder="Your agency"
              className="h-9 px-3 rounded-control border border-edge bg-surface text-body text-ink w-full sm:w-52"
            />
          </label>
          <Button variant="primary" icon={Printer} className="sm:ml-auto" onClick={save}>Save as PDF</Button>
          <p className="m-0 w-full text-meta text-ink-2">In the print window, choose Save as PDF as the printer.</p>
        </div>
      </div>
      <main className="my-6 px-4 print:m-0 print:p-0" data-report-ready="1">
        <ReportPaper
          method={audit ? auditMethod(audit) : null}
          brandName={paper.brandName}
          website={audit?.domain}
          agency={agency}
          date={audit?.checked_at ? new Date(audit.checked_at) : today}
          score={paper.score}
          cells={paper.view.dash.cells}
          model={paper.model}
          caution={audit?.low_confidence ? 'The website could not be read in full, so these questions are a best guess of what its buyers ask.' : null}
        />
      </main>
    </div>
  )
}
