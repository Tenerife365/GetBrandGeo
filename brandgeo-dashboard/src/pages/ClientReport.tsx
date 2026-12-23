/**
 * ClientReport.tsx - a printable AI visibility report for one brand (/report).
 *
 * Saved as a PDF through the browser's own print dialog. The jsPDF export that
 * used to exist was removed for known security holes (bf22630): do not bring a
 * PDF library back for this. No sidebar and always on the light palette,
 * because it is meant for paper and for someone who has no login.
 *
 * Read only. Numbers come from lib/views/reportView.ts, which reuses the
 * Overview and Competitors helpers.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
import { formatAvgPosition } from '../lib/metrics'
import { PILLAR_LABELS, SCORE_UNIT, scoreBand } from '../lib/scoreLabels'
import {
  DASHBOARD_HISTORY_COLUMNS, PILLAR_ORDER, pillarMeasured, type DashboardHistoryRow,
} from '../lib/views/dashboardView'
import {
  buildReportView, periodSentence, reportTitle, REPORT_PROMPT_LIMIT, type ReportPrompt,
} from '../lib/views/reportView'
import BrandLogo from '../components/BrandLogo'
import LoadErrorCard from '../components/LoadErrorCard'
import RouteSkeleton from '../components/RouteSkeleton'
import { Badge, Button, SegmentedControl, buttonClasses } from '../components/ui'

type PeriodKey = '7' | '30' | '90'
const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
]

const PREPARED_BY_KEY = 'bg_report_prepared_by'
const MAX_RECS = 5

interface ReportRec {
  id: number
  title: string
  action: string | null
  priority: 'critical' | 'high' | 'medium'
  status: string
  position: number | null
}

const longDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

const TONE_WORD = { positive: 'Positive', neutral: 'Neutral', negative: 'Negative' } as const

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="m-0 text-heading text-ink break-after-avoid">{title}</h2>
      {note && <p className="m-0 mt-1 text-meta text-ink-2 break-after-avoid">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Bar({ pct, you = true }: { pct: number; you?: boolean }) {
  return (
    <div className="h-2 rounded-full bg-surface-3 overflow-hidden" aria-hidden="true">
      <div className={`h-full rounded-full ${you ? 'bg-accent' : 'bg-neu'}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  )
}

const TH = 'py-2 pr-3 text-left text-meta font-medium text-ink-2 border-b border-line-2'
const TD = 'py-2 pr-3 text-body text-ink border-b border-line align-top'

function PromptTable({ rows, named }: { rows: ReportPrompt[]; named: boolean }) {
  const shown = rows.slice(0, REPORT_PROMPT_LIMIT)
  const rest = rows.length - shown.length
  return (
    <>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th scope="col" className={TH}>Question</th>
            <th scope="col" className={`${TH} w-20 sm:w-32 print:w-32`}>{named ? 'Named by' : 'Checked on'}</th>
            {named && <th scope="col" className={`${TH} w-16 sm:w-28 print:w-28 pr-0`}>Best position</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map(p => (
            <tr key={p.id} className="break-inside-avoid">
              <td className={`${TD} break-words`}>
                {p.text}
                {named && <span className="block text-meta text-ink-2">{p.engines.join(', ')}</span>}
              </td>
              <td className={`${TD} tabular-nums`}>
                {named ? `${p.mentioned} of ${p.checked}` : p.checked} {p.checked === 1 ? 'engine' : 'engines'}
              </td>
              {named && <td className={`${TD} pr-0 tabular-nums`}>{p.bestPosition === null ? 'Not ranked' : `#${p.bestPosition}`}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {rest > 0 && <p className="m-0 mt-2 text-meta text-ink-2">And {rest} more in the dashboard.</p>}
    </>
  )
}

export default function ClientReport() {
  const { activeClientId, activeClient, activeEngines } = useClient()
  const { snapshot, status, reload } = useResults()
  const { locations, isMulti, selected } = useLocations()
  const brandName = activeClient?.name ?? 'Your brand'

  const [periodKey, setPeriodKey] = useState<PeriodKey>('30')
  const periodDays = Number(periodKey)
  const [preparedBy, setPreparedBy] = useState(() => {
    try { return window.localStorage.getItem(PREPARED_BY_KEY) ?? '' } catch { return '' }
  })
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
    document.title = reportTitle(brandName, today)
    return () => { document.title = before }
  }, [brandName, today])

  const changePreparedBy = (v: string) => {
    setPreparedBy(v)
    try { window.localStorage.setItem(PREPARED_BY_KEY, v) } catch { /* storage blocked: kept for this visit only */ }
  }

  // Twice the period, so it can be compared with the one before it.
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
      sinceIso: new Date(Date.now() - 2 * periodDays * 86_400_000).toISOString(),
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
  const band = dash.score
    ? scoreBand(dash.score.aiScore, { checked: dash.mention.checked, mentioned: dash.mention.mentioned })
    : null
  const maxNamed = Math.max(1, ...view.names.map(n => n.count))

  return (
    <div className="report-screen min-h-screen bg-canvas text-ink">
      <div className="print:hidden sm:sticky top-0 z-10 bg-surface border-b border-line">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-end gap-3">
          <Link to="/" className={buttonClasses('tertiary')}>
            <ArrowLeft size={16} aria-hidden="true" /> Back to Overview
          </Link>
          <SegmentedControl options={PERIODS} value={periodKey} onChange={setPeriodKey} ariaLabel="Comparison period" />
          <label className="flex flex-col gap-1 text-meta text-ink-2 grow sm:grow-0">
            Prepared by (optional)
            <input
              value={preparedBy}
              onChange={e => changePreparedBy(e.target.value)}
              maxLength={80}
              placeholder="Your name or agency"
              className="h-9 px-3 rounded-control border border-edge bg-surface text-body text-ink w-full sm:w-52"
            />
          </label>
          <Button variant="primary" icon={Printer} className="sm:ml-auto" disabled={!canPrint} onClick={() => window.print()}>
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

      <main className="report-paper max-w-[210mm] mx-auto my-6 bg-surface rounded-card border border-line p-6 sm:p-10 print:m-0 print:p-0 print:max-w-none print:border-0 print:rounded-none">
        <header className="flex items-start gap-4 pb-6 border-b border-line-2">
          <BrandLogo name={brandName} website={activeClient?.brand_website} logoUrl={activeClient?.logo_url} sizeClass="w-12 h-12" />
          <div className="min-w-0">
            <h1 className="m-0 text-title text-ink break-words">{brandName}: AI visibility report</h1>
            <p className="m-0 mt-1 text-body text-ink-2">
              {longDate(today)}{preparedBy.trim() && `. Prepared by ${preparedBy.trim()}`}
            </p>
            {isMulti && <p className="m-0 mt-1 text-meta text-ink-2">{locationScopeLine(locations.length, selected.size)}</p>}
          </div>
        </header>

        {!ready || !dash.score || !band ? (
          <p className="mt-6 text-body text-ink">
            {dash.promptCount === 0
              ? 'There are no questions to report on yet. Add a question first.'
              : 'These questions have not been checked yet. The report fills in after the first check.'}
          </p>
        ) : (
          <>
            <Section title="Summary">
              <div className="flex flex-wrap items-center gap-x-8 gap-y-4 break-inside-avoid">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-display text-ink tabular-nums">{dash.score.aiScore}</span>
                    <span className="text-body text-ink-2">{SCORE_UNIT}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-meta text-ink-2">
                    AI visibility score <Badge tone={band.tone}>{band.label}</Badge>
                  </div>
                </div>
                <dl className="m-0 grid grid-cols-3 gap-x-8 gap-y-2">
                  {[
                    { k: 'Answers that name the brand', v: `${dash.mention.pct}%` },
                    { k: 'Average position', v: formatAvgPosition(dash.avgPosition) ?? 'Not ranked' },
                    { k: 'Questions tracked', v: String(dash.promptCount) },
                  ].map(x => (
                    <div key={x.k} className="flex flex-col-reverse">
                      <dt className="text-meta text-ink-2">{x.k}</dt>
                      <dd className="m-0 text-value text-ink tabular-nums">{x.v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <p className="m-0 mt-4 text-body text-ink">
                AI engines named {brandName} in {dash.mention.mentioned} of {dash.mention.checked} answers.
                {view.period && ` ${periodSentence(view.period)}`}
              </p>
            </Section>

            <Section title="What the score is made of">
              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-8 gap-y-4">
                {PILLAR_ORDER.map(k => {
                  const measured = pillarMeasured(k, dash.cells)
                  const v = dash.score!.dimensions[k]
                  return (
                    <div key={k} className="break-inside-avoid">
                      <div className="flex justify-between gap-3 text-body text-ink">
                        <span>{PILLAR_LABELS[k].title}</span>
                        <span className="tabular-nums">{measured ? `${v}%` : 'Not measured'}</span>
                      </div>
                      <div className="mt-1"><Bar pct={measured ? v : 0} /></div>
                      <p className="m-0 mt-1 text-meta text-ink-2">{measured ? PILLAR_LABELS[k].short : PILLAR_LABELS[k].pending}</p>
                    </div>
                  )
                })}
              </div>
            </Section>

            <Section title="Engine by engine">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    {['Engine', 'Named in', 'Average position', 'Tone'].map(h => <th key={h} scope="col" className={TH}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {dash.engineDetail.map(e => (
                    <tr key={e.id} className="break-inside-avoid">
                      <td className={TD}>{e.label}</td>
                      <td className={`${TD} tabular-nums`}>
                        {e.pct === null ? (e.notice?.label ?? 'Not checked yet') : `${e.pct}% (${e.mentioned} of ${e.checked})${e.notice ? `, ${e.notice.label.toLowerCase()}` : ''}`}
                      </td>
                      <td className={`${TD} tabular-nums`}>{formatAvgPosition(e.avgPosition) ?? 'Not ranked'}</td>
                      <td className={TD}>{e.sentiment ? TONE_WORD[e.sentiment] : 'No mentions'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            {view.names.length > 1 && (
              <Section title="Who AI names in the same answers" note="How many times each name appears across the answers checked.">
                <ul className="m-0 p-0 list-none space-y-3">
                  {view.names.map(n => (
                    <li key={`${n.you}-${n.name}`} className="break-inside-avoid">
                      <div className="flex justify-between gap-3 text-body text-ink">
                        <span className={n.you ? 'font-semibold' : undefined}>{n.name}</span>
                        <span className="tabular-nums">{n.count}</span>
                      </div>
                      <div className="mt-1"><Bar pct={(100 * n.count) / maxNamed} you={n.you} /></div>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {view.named.length > 0 && (
              <Section title={`Questions where ${brandName} is named (${view.named.length})`}>
                <PromptTable rows={view.named} named />
              </Section>
            )}

            {view.notNamed.length > 0 && (
              <Section title={`Questions where ${brandName} is not named yet (${view.notNamed.length})`}>
                <PromptTable rows={view.notNamed} named={false} />
              </Section>
            )}

            {recs && recs.length > 0 && (
              <Section title="What to do next">
                <ol className="m-0 p-0 list-none space-y-4">
                  {recs.map((r, i) => (
                    <li key={r.id} className="flex gap-3 break-inside-avoid">
                      <span className="text-value text-accent-ink tabular-nums" aria-hidden="true">{i + 1}</span>
                      <div className="min-w-0">
                        <p className="m-0 text-body font-semibold text-ink">{r.title}</p>
                        {r.action && <p className="m-0 mt-1 text-body text-ink-2 whitespace-pre-line break-words">{r.action}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              </Section>
            )}

            <footer className="mt-10 pt-4 border-t border-line-2 text-meta text-ink-2 break-inside-avoid">
              <p className="m-0">
                How this is measured: each question is sent to each AI engine, and the latest answer is read for whether it names the brand, where it places it, and the tone.
                {view.uncheckedCount > 0 && ` ${view.uncheckedCount} ${view.uncheckedCount === 1 ? 'question has' : 'questions have'} no answer yet and ${view.uncheckedCount === 1 ? 'is' : 'are'} not counted.`}
                {view.latestChecked && ` Newest answer: ${longDate(new Date(view.latestChecked))}.`}
                {' '}AI answers change over time.
              </p>
              <p className="m-0 mt-2">Measured with BrandGEO, getbrandgeo.com</p>
            </footer>
          </>
        )}
      </main>
    </div>
  )
}
