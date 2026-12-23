/**
 * ClientReport.tsx - a printable AI visibility report for one brand (/report).
 *
 * Saved as a PDF through the browser's own print dialog. The jsPDF export that
 * used to exist was removed for known security holes (bf22630): do not bring a
 * PDF library back for this. No sidebar and always on the light palette,
 * because it is meant for paper and for someone who has no login.
 *
 * Read only. Numbers come from lib/views/reportView.ts, which reuses the
 * Overview and Competitors helpers; the pages are components/report/ReportPaper.tsx.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { supabase, isDemoMode } from '../lib/supabase'
import { mockAIResults } from '../lib/mockData'
import { useClient } from '../lib/clientContext'
import { useResults } from '../lib/resultsContext'
import { useLocations } from '../lib/locationsContext'
import { locationScopeLine } from '../lib/locations'
import { readResultHistory } from '../lib/historyRead'
import { nextSeq, isStale } from '../lib/resultsGuards'
import {
  DASHBOARD_HISTORY_COLUMNS, buildStability, filterWindowRows, type DashboardHistoryRow,
} from '../lib/views/dashboardView'
import { buildReportView, periodSentence, reportTitle } from '../lib/views/reportView'
import { buildReportPaper } from '../lib/views/reportPaper'
import { countPdf, readPreparedBy, storePreparedBy } from '../lib/prospectReport'
import ReportPaper from '../components/report/ReportPaper'
import LoadErrorCard from '../components/LoadErrorCard'
import RouteSkeleton from '../components/RouteSkeleton'
import { Button, SegmentedControl, buttonClasses } from '../components/ui'

type PeriodKey = '7' | '30' | '90'
const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
]

const MAX_RECS = 3

interface ReportRec {
  id: number
  title: string
  action: string | null
  priority: 'critical' | 'high' | 'medium'
  status: string
  position: number | null
}

export default function ClientReport() {
  const { activeClientId, activeClient, activeEngines } = useClient()
  const { snapshot, status, reload } = useResults()
  const { locations, isMulti, selected } = useLocations()
  const brandName = activeClient?.name ?? 'Your brand'

  const [periodKey, setPeriodKey] = useState<PeriodKey>('30')
  const periodDays = Number(periodKey)
  const [preparedBy, setPreparedBy] = useState(readPreparedBy)
  const [history, setHistory] = useState<DashboardHistoryRow[] | null>(null)
  const [historyFailed, setHistoryFailed] = useState(false)
  /** The read hit its row cap: a comparison from it would be wrong, so none is shown. */
  const [historyPartial, setHistoryPartial] = useState(false)
  const [recs, setRecs] = useState<ReportRec[] | null>(null)
  const [recsFailed, setRecsFailed] = useState(false)
  const [today] = useState(() => new Date())

  // Paper is white: use the light palette while this page is open, then put the
  // person's own theme back.
  useLayoutEffect(() => {
    const root = document.documentElement
    const wasLight = root.classList.contains('light')
    root.classList.add('light')
    return () => { if (!wasLight) root.classList.remove('light') }
  }, [])

  // The browser proposes the page title as the PDF file name.
  useEffect(() => {
    const before = document.title
    document.title = reportTitle(brandName, today, preparedBy)
    return () => { document.title = before }
  }, [brandName, today, preparedBy])

  const changePreparedBy = (v: string) => {
    setPreparedBy(v)
    storePreparedBy(v)
  }

  // Twice the period, so it can be compared with the one before it, and never
  // less than the four weeks the stability line needs.
  const historySeq = useRef(0)
  const loadHistory = useCallback(async () => {
    const seq = nextSeq(historySeq)
    setHistory(null)
    setHistoryFailed(false)
    if (isDemoMode) {
      setHistory(mockAIResults.map(r => ({
        id: r.id, prompt_id: r.prompt_id, llm: r.llm, brand_mentioned: r.brand_mentioned,
        brand_position: r.brand_position, checked_at: r.checked_at, response_snippet: r.response_snippet, sentiment: r.sentiment,
      })))
      return
    }
    if (!activeClientId) return
    const res = await readResultHistory<DashboardHistoryRow>(supabase, {
      clientId: activeClientId,
      sinceIso: new Date(Date.now() - Math.max(28, 2 * periodDays) * 86_400_000).toISOString(),
      columns: DASHBOARD_HISTORY_COLUMNS,
    })
    if (isStale(historySeq, seq)) return
    if (res.error) { setHistoryFailed(true); return }
    setHistoryPartial(res.truncated)
    setHistory(res.rows)
  }, [activeClientId, periodDays])
  useEffect(() => { void loadHistory() }, [loadHistory])

  // The same stored advice the Recommendations page shows, open items only.
  const recsSeq = useRef(0)
  const loadRecs = useCallback(async () => {
    const seq = nextSeq(recsSeq)
    setRecs(null)
    setRecsFailed(false)
    if (isDemoMode || !activeClientId) { setRecs([]); return }
    const { data, error } = await supabase
      .from('recommendation_runs')
      .select('id, generated_at, recommendations(id, title, action, priority, status, position)')
      .eq('client_id', activeClientId)
      .order('generated_at', { ascending: false })
      .limit(1)
    if (isStale(recsSeq, seq)) return
    if (error) { setRecsFailed(true); return }
    const all = (data?.[0] as { recommendations?: ReportRec[] } | undefined)?.recommendations ?? []
    setRecs(all
      .filter(r => r.status !== 'dismissed' && r.status !== 'actioned')
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .slice(0, MAX_RECS))
  }, [activeClientId])
  useEffect(() => { void loadRecs() }, [loadRecs])

  // The history is client-wide: the location filter applies by prompt id.
  const locationPromptIds = snapshot?.locationPromptIds ?? null
  const enginesKey = activeEngines.join(',')
  const view = useMemo(() => {
    if (!snapshot) return null
    const usable = historyPartial ? null : history
    return buildReportView({
      rows: snapshot.rows,
      activePrompts: snapshot.activePrompts,
      prompts: snapshot.prompts,
      activeEngines: enginesKey ? enginesKey.split(',') : [],
      history: usable && locationPromptIds ? usable.filter(r => locationPromptIds.has(r.prompt_id)) : usable,
      periodDays,
      brandName,
    })
  }, [snapshot, history, historyPartial, locationPromptIds, enginesKey, periodDays, brandName])

  const model = useMemo(() => {
    if (!view || !snapshot) return null
    const active = new Set(snapshot.activePrompts.map(p => p.id))
    const tracked = history && !historyPartial
      ? filterWindowRows(history, enginesKey ? enginesKey.split(',') : []).filter(r => active.has(r.prompt_id))
      : null
    return buildReportPaper(view, {
      brandName,
      recs: recs ?? [],
      stability: tracked ? buildStability(tracked, view.dash.cells.length, Date.now()) : null,
    })
  }, [view, snapshot, history, historyPartial, enginesKey, brandName, recs])

  if (!snapshot || !view) {
    return status === 'error'
      ? <div className="max-w-3xl mx-auto p-6"><LoadErrorCard onRetry={() => reload()} /></div>
      : <RouteSkeleton />
  }

  const { dash } = view
  const ready = dash.hasAnyMeasurement && dash.score !== null && dash.mention.checked > 0
  // Never print a half-loaded or half-failed report.
  const settled = (history !== null) && (recs !== null)
  const canPrint = ready && settled
  return (
    <div className="report-screen min-h-screen bg-canvas text-ink">
      <div className="print:hidden sm:sticky top-0 z-10 bg-surface border-b border-line">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-end gap-3">
          <Link to="/" className={buttonClasses('tertiary')}>
            <ArrowLeft size={16} aria-hidden="true" /> Back to Overview
          </Link>
          <SegmentedControl options={PERIODS} value={periodKey} onChange={setPeriodKey} ariaLabel="Comparison period" />
          <label className="flex flex-col gap-1 text-meta text-ink-2 grow sm:grow-0">
            Agency on the cover (optional)
            <input
              value={preparedBy}
              onChange={e => changePreparedBy(e.target.value)}
              maxLength={80}
              placeholder="Your agency"
              className="h-9 px-3 rounded-control border border-edge bg-surface text-body text-ink w-full sm:w-52"
            />
          </label>
          <Button variant="primary" icon={Printer} className="sm:ml-auto" disabled={!canPrint} onClick={() => { countPdf('client', activeClientId); window.print() }}>
            Save as PDF
          </Button>
          {canPrint && <p className="m-0 w-full text-meta text-ink-2">In the print window, choose Save as PDF as the printer.</p>}
          {!ready && <p className="m-0 w-full text-meta text-ink-2">The report opens up after the first check of your questions.</p>}
        </div>
      </div>

      {(historyFailed || recsFailed) && (
        <div className="print:hidden max-w-[210mm] mx-auto px-4 pt-4">
          <LoadErrorCard
            message="Part of this report couldn't load, so it can't be saved yet."
            onRetry={() => { if (historyFailed) void loadHistory(); if (recsFailed) void loadRecs() }}
          />
        </div>
      )}

      <main className="my-6 px-4 print:m-0 print:p-0">
        {!ready || !dash.score || !model ? (
          <p className="max-w-[210mm] mx-auto text-body text-ink">
            {dash.promptCount === 0
              ? 'There are no questions to report on yet. Add a question first.'
              : 'These questions have not been checked yet. The report fills in after the first check.'}
          </p>
        ) : (
          <ReportPaper
            brandName={brandName}
            website={activeClient?.brand_website}
            logoUrl={activeClient?.logo_url}
            agency={preparedBy}
            date={today}
            scope={isMulti ? locationScopeLine(locations.length, selected.size) : null}
            score={dash.score}
            cells={dash.cells}
            model={model}
            periodLine={view.period ? periodSentence(view.period) : null}
            newestAnswer={view.latestChecked}
            unchecked={view.uncheckedCount}
          />
        )}
      </main>
    </div>
  )
}
