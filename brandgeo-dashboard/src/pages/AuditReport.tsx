/**
 * AuditReport.tsx, public, unauthenticated report page for the Instant Audit
 * Engine (SALES-ENGINE.md §2, CLAUDE.md §10 Component A). Route: /audit/:token,
 * outside PrivateRoute in App.tsx.
 *
 * Polls get-audit-report.js while the audit is still running (screening
 * audits are usually already 'ready' by the time this page loads, since
 * audit-domain.js runs them synchronously before returning a token, full
 * audits run in the background and this page will show a live "generating"
 * state for those). Shows a free teaser (score only) until the visitor
 * submits an email via unlock-audit-report.js, then shows the full
 * per-engine breakdown.
 */

import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { Loader2, AlertTriangle, TrendingUp, Mail, ArrowRight, Download, Lock } from 'lucide-react'
import { SentimentDot } from '../components/ScoreBadge'
import BrandGeoMark from '../components/BrandGeoLogo'
import { ENGINE_META } from '../lib/planConfig'
import { auditMethod, auditReportView, buildReportPaper } from '../lib/views/reportPaper'
import { reportPath } from '../lib/prospectReport'
import { PILLAR_ORDER, pillarMeasured } from '../lib/views/dashboardView'
import { PILLAR_LABELS } from '../lib/scoreLabels'
import { aggregateCompetitors } from '../lib/competitorFilter'
import { readableSnippet } from '../lib/answerText'

type ReportStatus = 'pending' | 'generating_prompts' | 'collecting' | 'ready' | 'error'

// The question left open before the email (get-audit-report.js, ruling 2026-12-20).
interface OpenPrompt {
  question: string; engine: string; answer: string
  brand_mentioned: boolean; named: string | null
}

interface TeaserReport {
  status: 'ready'; unlocked: false
  domain: string; category: string | null; ai_score: number; low_confidence: boolean; gap_count: number
  // Already returned by get-audit-report.js's `shared` object (the granularity
  // ruling documented there: the gate protects the JOIN, not the VALUES), but
  // never typed on this interface until now. No backend change.
  engine_states: Record<string, 'know' | 'partial' | 'missing' | 'unavailable'>
  competitor_names: string[]
  competitor_count: number
  open_prompts?: OpenPrompt[]
  /** Text of every question that got an answer. Its outcome stays behind the email. */
  questions?: string[]
  question_count?: number
  web_search?: boolean
  report_email?: boolean
}

interface EngineResult {
  prompt_id: number; prompt: string; engine: string
  brand_mentioned: boolean; brand_position: number | null; sentiment: string
  competitors_mentioned: string | null; snippet: string | null; grounded?: boolean; told_buyer?: boolean
}

interface Gap {
  engine: string; prompt: string; issue: 'competitor_named' | 'not_mentioned'; competitor_named?: string
}

interface FullReport {
  status: 'ready'; unlocked: true
  domain: string; market?: string | null; category: string | null; ai_score: number; low_confidence: boolean
  depth: 'screening' | 'full'; engines_used: string[]
  dimensions: Record<string, number>
  // 'unavailable' = we could not reach this engine (quota/timeout/API error).
  // Deliberately NOT the same as 'missing', which means the engine answered and
  // never named the brand. Claiming the first is the second would be telling a
  // prospect an AI engine has never heard of them when we simply failed to ask.
  engine_states: Record<string, 'know' | 'partial' | 'missing' | 'unavailable'>
  engine_results: EngineResult[]
  top_gaps: Gap[]
  competitor_flags: { engine: string; prompt: string; competitor_name: string }[]
  questions?: string[]
  question_count?: number
  brand_name?: string | null
  checked_at?: string | null
}

interface PendingReport { status: Exclude<ReportStatus, 'ready'>; domain: string; error_message?: string }

type Report = TeaserReport | FullReport | PendingReport

// Single source for engine names is ENGINE_META in planConfig.ts (dashboard
// guardrail: never re-declare an engine label locally). Falls back to the raw
// id for a value engine_states could in principle carry that ENGINE_META does
// not yet know about, so an unrecognised id degrades to its own name rather
// than to a blank chip.
function engineLabel(engine: string): string {
  return ENGINE_META[engine as keyof typeof ENGINE_META]?.label ?? engine
}

const STATE_STYLE: Record<string, string> = {
  know:        'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  partial:     'bg-amber-500/15 text-amber-400 border-amber-500/30',
  missing:     'bg-slate-700/60 text-slate-400 border-slate-600/40',
  // Same muted treatment the client dashboard already uses for an unreachable
  // engine (§1.8 "Temporarily unavailable"), so it never reads as a finding
  // about the brand.
  unavailable: 'bg-slate-700/60 text-slate-500 border-slate-600/40',
}

// Plain-English reading of the four states _score.js:124-139 can produce.
// Ported verbatim from brandgeo/web/site.js's STATE_PHRASE (site.js:266-271)
// per docs/copy/audit-score-presentation-2026-08-14.md section 2.3, so both
// surfaces say the same thing about the same data.
const STATE_PHRASE: Record<string, string> = {
  know: 'names you',
  partial: 'names you sometimes',
  missing: 'did not name you',
  // Never names a cause (Constantin, 2026-11-30): the engine is shown as paused.
  unavailable: 'paused',
}

// Only for a report from a server that does not send `questions` yet.
const SCREENING_PROMPT_COUNT = 4

// How many of the checked engines named the brand at least once. 'know' and
// 'partial' both count as named, matching STATE_PHRASE above. Works on both
// the teaser and full payloads, since engine_states is shared by both.
function engineNamedFraction(engineStates: Record<string, string>) {
  const ids = Object.keys(engineStates)
  const named = ids.filter(id => engineStates[id] === 'know' || engineStates[id] === 'partial').length
  return { named, total: ids.length }
}

// Answers the "but I searched my own name" objection before it is made. Until
// 27 Dec 2026 it said that the own name already shows up, which no check tests.
// The same words are in brandgeo/web/site.js. Text only; callers own the wrapper
// styling so it can sit inside a boxed note on the teaser and a plain card on
// the full view without duplicating the copy.
function PreemptText({ engineCount }: { engineCount: number }) {
  return (
    <>
      We asked {engineCount} AI {engineCount === 1 ? 'engine' : 'engines'} questions a buyer could type, and checked
      who each answer names. A search for your own name is a different test.
    </>
  )
}

// One line, same wording on the teaser and the full view, placed directly
// under the domain on both. The payload carries no timestamp for either view
// (get-audit-report.js returns none), so this is deliberately generic rather
// than a computed "audited on <date>": it states the retention policy
// (db/supabase-scheduled-jobs-migration.sql, purge-old-prospect-audits, 90
// days) instead of a date it does not have.
function RetentionNote() {
  return (
    <p className="text-xs text-slate-500 mb-3">
      A point-in-time measurement. We keep this report for 90 days.
    </p>
  )
}

// Status hue, not brand chrome and not engine identity. Violet is reserved for
// chrome (buttons, links, the loading spinner) per dashboard-visual-system.md
// section 8.6 rule 3, so it never appears here, and blue is already claimed by
// Gemini's engine colour in ENGINE_META, so reusing it for a score would blur
// the two colour channels the design system deliberately keeps apart.
// 54% of stored audits score 0, so the low band is the majority case, not an
// edge, and it has to read as a deliberate result, not fade into the page the
// way a muted grey does. Amber (already this file's caution vocabulary, see
// STATE_STYLE.partial and the low_confidence note) carries "there is real work
// to do" without a red "you failed" tone on a page written to invite a fix, not
// hand down a verdict.
//
// Two bands only, not four. A four-step ramp was tried and measured against
// dashboard-visual-system.md section 8.3's 15 floor for marks that co-render
// in one plot (the Breakdown grid renders six of these side by side): the two
// emerald steps and the two amber steps each measured roughly half that floor,
// so a 15 and a 45, or an 80 and a 60, were not reliably distinguishable by
// colour alone, and in light mode the top two emerald classes even resolve to
// the same hex. Both classes below already carry a light-mode override
// (index.css), unlike text-amber-500 and text-emerald-300, which did not.
// Section 13.6's "identity is never colour alone" is still satisfied: the
// number itself is always rendered next to the colour.
function scoreColor(score: number) {
  return score >= 50 ? 'text-emerald-400' : 'text-amber-400'
}

export default function AuditReport() {
  const { token } = useParams<{ token: string }>()
  const [report, setReport] = useState<Report | null>(null)
  // Terminal: an unknown or malformed token, a request that can never become a
  // 200 on retry. Replaces the whole page with the same card shape the
  // backend's own status:'error' branch uses (see FatalCard/`report.status
  // === 'error'` below) rather than surfacing the server's own error text,
  // which is never shown to a visitor.
  const [fatalError, setFatalError] = useState<{ heading: string; body: string } | null>(null)
  // Non-terminal: a 5xx or a network blip. Shown as a banner while polling
  // keeps running, since the next poll can still succeed.
  const [transientError, setTransientError] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
  }

  const fetchReport = async () => {
    if (!token) return
    try {
      const res = await fetch(`/.netlify/functions/get-audit-report?token=${encodeURIComponent(token)}`)
      if (!res.ok) {
        // The server's own error text is never rendered to a visitor: status
        // code alone decides what they see, so there is nothing to read from
        // the body and no res.json() call that could throw on an HTML error
        // page from a platform-level failure.
        if (res.status === 404) {
          setFatalError({
            heading: 'This report link is no longer available',
            body: 'We keep every report for 90 days after it is generated. This one has expired, or the link was mistyped.',
          })
          stopPolling()
        } else if (res.status >= 400 && res.status < 500) {
          // Any other 4xx (a bad request, a forbidden request) is also
          // permanent: it cannot become a 200 on retry, so this stops polling
          // too rather than hitting a dead endpoint every 4 seconds forever.
          setFatalError({
            heading: "We couldn't load this report",
            body: 'Something about this request did not go through. Try opening the link again, or run a new audit.',
          })
          stopPolling()
        } else {
          // 5xx is left polling: it can be transient (a cold start, a dropped
          // connection), unlike a 4xx.
          setTransientError('Having trouble reaching your report. Still trying.')
        }
        return
      }
      const data = await res.json()
      // Clear any earlier failure now that a fetch actually succeeded, so a
      // transient network blip does not leave a stale error banner on screen
      // once the page recovers.
      setFatalError(null)
      setTransientError(null)
      setReport(data)
      // 'ready' and 'error' are both terminal: nothing about this token will
      // change again without a brand new audit run, so stop polling on either
      // outcome, not just the successful one.
      if (data.status === 'ready' || data.status === 'error') stopPolling()
    } catch {
      setTransientError('Network error loading this report. Still trying.')
    }
  }

  useEffect(() => {
    fetchReport()
    pollRef.current = setInterval(fetchReport, 4000)
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // This route sits outside <Layout>, which is the only other place in the app
  // that writes document.title (Layout.tsx), so a cold visitor's tab reads the
  // generic app title 'BrandGEO Dashboard' the whole time this page is open,
  // even once we know whose report it is. domain is present on every variant
  // of Report (teaser, full, and pending/error), so this only needs to wait
  // for `report` to exist at all.
  useEffect(() => {
    if (!report?.domain) return
    document.title = `${report.domain} · AI visibility audit · BrandGEO`
    return () => { document.title = 'BrandGEO Dashboard' }
  }, [report?.domain])

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault()
    setUnlockError(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setUnlockError('Enter a valid email address'); return }
    setUnlocking(true)
    try {
      const res = await fetch('/.netlify/functions/unlock-audit-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, email }),
      })
      const data = await res.json()
      if (!res.ok) { setUnlockError(data.error || 'Could not unlock report.'); setUnlocking(false); return }
      await fetchReport()
    } catch {
      setUnlockError('Network error. Please try again.')
    }
    setUnlocking(false)
  }

  return (
    <div className="min-h-screen bg-dark-900 px-4 py-10">
      <div className="max-w-2xl mx-auto">
        {/* Goes to the marketing site, not to /audit. This route is
            `/audit/:token`, public and usually reached from an emailed link by
            someone who has never signed in, so "home" for them is
            getbrandgeo.com. /audit is a sibling form, not a parent. */}
        <BrandGeoMark size="sm" href="https://getbrandgeo.com" ariaLabel="BrandGEO: go to getbrandgeo.com" className="mb-6" />

        {/* A dead or unreachable token replaces the whole page: there is
            nothing else useful to show alongside it, and this is the only
            branch a purged link (90 days, db/supabase-scheduled-jobs-migration.sql)
            or a mistyped token ever reaches. */}
        {fatalError ? (
          <div className="bg-dark-800 border border-red-500/20 rounded-card p-card-feature text-center">
            <AlertTriangle size={28} className="text-red-400 mx-auto mb-4" />
            <h1 className="text-lg font-semibold text-white mb-1">{fatalError.heading}</h1>
            <p className="text-sm text-slate-400 mb-5">{fatalError.body}</p>
            <a
              href="https://getbrandgeo.com/#free-audit"
              className="inline-block bg-accent-strong hover:bg-accent-strong-hover text-on-accent font-medium py-2.5 px-5 rounded-lg text-sm transition-colors"
            >
              Run a new audit
            </a>
          </div>
        ) : (
        <>
        {transientError && (
          <div className="bg-dark-800 border border-red-500/20 rounded-lg p-4 mb-4 text-sm text-red-400 flex items-center gap-2">
            <AlertTriangle size={16} /> {transientError}
          </div>
        )}

        {!transientError && !report && (
          <div className="p-8 text-slate-500 text-sm animate-pulse">Loading your report…</div>
        )}

        {report && report.status !== 'ready' && report.status !== 'error' && (
          <div className="bg-dark-800 border border-dark-700 rounded-card p-card-feature text-center">
            <Loader2 size={28} className="animate-spin text-brand-400 mx-auto mb-4" />
            <h1 className="text-lg font-semibold text-white mb-1">{`Auditing ${report.domain}…`}</h1>
            <p className="text-sm text-slate-400">
              Asking AI engines the questions a buyer asks before they know you exist. This usually takes under a minute.
            </p>
          </div>
        )}

        {/* Terminal failure, not a step on the way to a result. No spinner:
            nothing is in progress and polling has already stopped (fetchReport
            clears the interval on this status), so an endlessly spinning icon
            here would be a lie about what is happening. The affordance is a
            real link, not just retry copy, because there is nothing on this
            page for the visitor to click otherwise. */}
        {report && report.status === 'error' && (
          <div className="bg-dark-800 border border-red-500/20 rounded-card p-card-feature text-center">
            <AlertTriangle size={28} className="text-red-400 mx-auto mb-4" />
            <h1 className="text-lg font-semibold text-white mb-1">We couldn't finish this audit</h1>
            <p className="text-sm text-slate-400 mb-5">
              {report.error_message || `Something interrupted the check before we could score ${report.domain}.`}
            </p>
            <a
              href="https://getbrandgeo.com/#free-audit"
              className="inline-block bg-accent-strong hover:bg-accent-strong-hover text-on-accent font-medium py-2.5 px-5 rounded-lg text-sm transition-colors"
            >
              Run a new audit
            </a>
          </div>
        )}

        {report && report.status === 'ready' && !report.unlocked && (
          <div className="bg-dark-800 border border-dark-700 rounded-card p-card-feature text-center">
            <p className="text-sm text-slate-400 mb-1">{report.domain}{report.category ? ` · ${report.category}` : ''}</p>
            <RetentionNote />
            <div className={`text-6xl font-bold tabular-nums my-4 ${scoreColor(report.ai_score)}`}>
              {report.ai_score}<span className="text-2xl text-slate-500 font-normal">/100</span>
            </div>
            <h1 className="text-lg font-semibold text-white mb-1">AI Visibility Score (screening sample)</h1>
            <p className="text-sm text-slate-300 mb-4">
              {engineNamedFraction(report.engine_states).named} of {engineNamedFraction(report.engine_states).total} AI {engineNamedFraction(report.engine_states).total === 1 ? 'engine' : 'engines'} named you, at least once, across {report.question_count || SCREENING_PROMPT_COUNT} buyer questions.
            </p>
            <p className="text-sm text-slate-400 text-left bg-dark-700/60 border border-dark-600 rounded-lg p-4 mb-4">
              <PreemptText engineCount={engineNamedFraction(report.engine_states).total} />
            </p>
            {Object.keys(report.engine_states).length > 0 && (
              <div className="text-left bg-dark-700/60 border border-dark-600 rounded-lg p-4 mb-4">
                <div className="flex flex-wrap gap-2">
                  {Object.entries(report.engine_states).map(([engine, state]) => (
                    <span
                      key={engine}
                      className={`text-xs px-2.5 py-1 rounded-full border font-medium ${STATE_STYLE[state] ?? STATE_STYLE.unavailable}`}
                      title={state === 'unavailable'
                        ? 'Temporarily paused during your audit. This is not a result about your brand.'
                        : undefined}
                    >
                      {engineLabel(engine)}: {STATE_PHRASE[state] ?? state}
                    </span>
                  ))}
                </div>
                {report.competitor_count > 0 && (
                  <div className="mt-3">
                    <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">
                      {report.competitor_count === 1 ? 'Named in an answer where you were not' : 'Named in answers where you were not'}
                    </div>
                    <p className="text-sm font-semibold text-brand-400">
                      {report.competitor_names.join(', ')}
                      {report.competitor_count > report.competitor_names.length
                        ? `, and ${report.competitor_count - report.competitor_names.length} more`
                        : ''}
                    </p>
                  </div>
                )}
              </div>
            )}
            {(report.open_prompts ?? []).map(p => (
              <div key={`${p.engine}:${p.question}`} className="text-left bg-dark-700/60 border border-dark-600 rounded-lg p-4 mb-4">
                <div className="text-xs text-slate-400 mb-1">One buyer question, open to you</div>
                <p className="text-sm font-semibold text-white mb-2">{p.question}</p>
                <p className="text-xs text-slate-400 mb-1">
                  {engineLabel(p.engine)} {p.brand_mentioned ? 'named you' : p.named ? `named ${p.named}, not you` : 'did not name you'}
                </p>
                <p className="text-sm text-slate-300 break-words">{p.answer.replace(/\*\*/g, '')}{/[.!?]$/.test(p.answer) ? '' : '\u2026'}</p>
              </div>
            ))}
            <LockedList report={report} />
            <h2 className="text-base font-semibold text-white mb-3">
              Unlock the full {report.question_count ? `${report.question_count}-prompt ` : ''}Gemini report and downloadable PDF
            </h2>
            {report.low_confidence && (
              <p className="text-xs text-amber-400/80 mb-4">
                We couldn't fully analyse your homepage, so this is a lower-confidence estimate. The full report will still show exactly what we checked.
              </p>
            )}
            <form onSubmit={unlock} className="max-w-sm mx-auto space-y-3">
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <label htmlFor="unlock-email" className="sr-only">Email address to unlock the full report</label>
                <input
                  id="unlock-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full pl-9 pr-3 py-2.5 bg-dark-700 border border-dark-600 rounded-lg text-sm text-white focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition"
                />
              </div>
              {unlockError && <p className="text-xs text-red-400">{unlockError}</p>}
              <button
                type="submit"
                disabled={unlocking}
                className="w-full flex items-center justify-center gap-2 bg-accent-strong hover:bg-accent-strong-hover disabled:opacity-60 text-on-accent font-medium py-2.5 rounded-lg text-sm transition-colors"
              >
                {unlocking ? <Loader2 size={16} className="animate-spin" /> : null}
                {report.report_email ? 'Send My Report' : 'Open My Report'}
              </button>
              <p className="text-xs text-slate-400">
                Real Gemini {report.web_search ? 'web-search ' : ''}check · No credit card · Ready in seconds.
              </p>
            </form>
          </div>
        )}

        {report && report.status === 'ready' && report.unlocked && (
          <FullReportView report={report} token={token ?? ''} />
        )}
        </>
        )}
      </div>
    </div>
  )
}

/** What the email opens: the other questions, the share of voice and the PDF. */
function LockedList({ report }: { report: TeaserReport }) {
  const open = report.open_prompts?.[0]?.question
  const rest = (report.questions ?? []).filter(q => q !== open)
  const cards: { title: string; sub?: string }[] = [
    ...rest.map(title => ({ title })),
    ...(report.competitor_count > 0 ? [{ title: 'Share of voice', sub: 'Other companies were named where you were not. See how often each one appears.' }] : []),
    { title: 'PDF summary', sub: 'Your score, who Gemini names question by question, and what to fix first.' },
  ]
  return (
    <ul aria-label="In the full report" className="m-0 mb-5 p-0 list-none space-y-2 text-left">
      {cards.map(c => (
        <li key={c.title} className="bg-dark-700/60 border border-dark-600 rounded-lg p-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words text-sm font-semibold text-white">{c.title}</span>
            <span className="shrink-0 flex items-center gap-1 text-xs text-slate-400"><Lock size={12} aria-hidden="true" /> Locked</span>
          </div>
          {c.sub
            ? <p className="m-0 mt-1 text-sm text-slate-400">{c.sub}</p>
            // Plain bars, not blurred text: there is no answer here to read.
            : <div aria-hidden="true" className="mt-2 flex gap-1.5 blur-[3px]">
                <span className="h-2 w-1/3 rounded-full bg-accent/60" />
                <span className="h-2 w-1/2 rounded-full bg-dark-600" />
              </div>}
        </li>
      ))}
    </ul>
  )
}

/** One engine on one question: named or not, who else, and the start of the answer when we may show it. */
function EngineAnswer({ result: r, own }: { result: EngineResult; own: string }) {
  const others = aggregateCompetitors([r], 100).map(c => c.name).filter(n => n.toLowerCase() !== own.toLowerCase())
  const text = readableSnippet(r.snippet)
  return (
    <li>
      <p className="m-0 text-sm text-slate-300 break-words">
        <span className="font-medium text-white">{engineLabel(r.engine)}</span>{': '}
        <span className={r.brand_mentioned ? 'text-emerald-400' : 'text-slate-300'}>
          {r.brand_mentioned ? (r.brand_position ? `names you, place ${r.brand_position}` : 'names you') : 'does not name you'}
        </span>
        {r.brand_mentioned && <span className="inline-block ml-1.5 align-middle"><SentimentDot value={r.sentiment} /></span>}
        {others.length > 0 && <>. {r.brand_mentioned ? 'Also named' : 'Named'}: {others.join(', ')}</>}
      </p>
      {text && (
        <details className="mt-1 text-xs text-slate-400">
          <summary className="cursor-pointer hover:text-slate-300">Part of the answer</summary>
          <p className="m-0 mt-1 break-words">{text}</p>
        </details>
      )}
    </li>
  )
}

function FullReportView({ report, token }: { report: FullReport; token: string }) {
  // Only site.js adds this, for visitors from AI SaaS Radar, while its SNAPSHOT_ON_SALE is true.
  const [search] = useSearchParams()
  const offersSnapshot = report.depth === 'screening' && search.get('offer') === 'snapshot'
  const mentionedCount = report.engine_results.filter(r => r.brand_mentioned).length
  const cellsChecked = report.engine_results.length
  const enginesAnswered = new Set(report.engine_results.map(r => r.engine)).size
  // Counted from the answers, so it always agrees with the list below.
  const promptCount = report.questions?.length || new Set(report.engine_results.map(r => r.prompt_id)).size
  const view = auditReportView(report).view
  const share = buildReportPaper(view, { brandName: report.brand_name || report.domain }).share
  // One card per question, with every engine's answer in it.
  const byQuestion = new Map<number, EngineResult[]>()
  for (const r of report.engine_results) byQuestion.set(r.prompt_id, [...(byQuestion.get(r.prompt_id) ?? []), r])
  // 'screening sample' is the copy deck's approved qualifier
  // (docs/copy/audit-score-presentation-2026-08-14.md section on Direction C),
  // ruled specifically because a 4-prompt, 2-engine screening sample cannot
  // support the precision a bare /100 implies. That reasoning does not hold
  // for a full-depth audit (6 prompts, up to 5 engines, per audit-domain.js),
  // so a full report gets its own honest word instead of inheriting the
  // screening qualifier it never earned.
  const depthLabel = report.depth === 'full' ? 'full audit' : 'screening sample'
  // Derived, not hardcoded. A screening run is one engine and a few questions,
  // a full run is up to five engines x six prompts, so a fixed
  // "of 8" would print a false, self-contradicting line on a full-depth audit
  // where most engines failed ("full audit" above a sentence describing the
  // screening shape). engines_used and promptCount are both already on this
  // report, so no new data is needed.
  const expectedCells = report.engines_used.length * promptCount
  return (
    <div className="space-y-4">
      <div className="bg-dark-800 border border-dark-700 rounded-xl p-6 text-center">
        <p className="text-sm text-slate-400 mb-1">{report.domain}{report.category ? ` · ${report.category}` : ''}</p>
        <RetentionNote />
        <div className={`text-5xl font-bold tabular-nums my-2 ${scoreColor(report.ai_score)}`}>
          {report.ai_score}<span className="text-xl text-slate-500 font-normal">/100</span>
        </div>
        <p className="text-xs text-slate-500">
          AI Visibility Score ({depthLabel}) · {mentionedCount} of {cellsChecked} answers named you · {enginesAnswered} engine{enginesAnswered === 1 ? '' : 's'} answered
        </p>
        {cellsChecked < expectedCells && (
          <p className="text-xs text-slate-500 mt-1">
            {cellsChecked} of {expectedCells} answers came back ({report.engines_used.length} engine{report.engines_used.length === 1 ? '' : 's'}, {promptCount} question{promptCount === 1 ? '' : 's'}). The missing ones are not counted against you.
          </p>
        )}
      </div>

      {report.low_confidence && (
        <p className="m-0 text-sm text-amber-400 bg-dark-800 border border-dark-700 rounded-xl p-5">
          We could not read the homepage, so these questions may not fit the business. Read the result with that in mind.
        </p>
      )}

      <div className="bg-brand-500/10 border border-brand-500/20 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="m-0 grow text-sm text-slate-300">The same report as a PDF, ready to share.</p>
        <Link
          to={reportPath(token, '', true)}
          className="inline-flex items-center justify-center gap-1.5 bg-accent-strong hover:bg-accent-strong-hover text-on-accent font-medium py-2.5 px-5 rounded-lg text-sm transition-colors"
        >
          <Download size={16} aria-hidden="true" /> Download the PDF
        </Link>
      </div>

      {/* Copy deck section 2.4, the shared pre-empt block. Placed directly
          under the score card, above Breakdown, unconditional on score. */}
      <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
        <p className="text-sm text-slate-400">
          <PreemptText engineCount={enginesAnswered} />
        </p>
      </div>

      {/* 6-dimension breakdown */}
      <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-300 mb-3">Breakdown</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {PILLAR_ORDER.map(k => {
            // The same rule as the PDF: a part nobody could measure is not a zero.
            const measured = pillarMeasured(k, view.dash.cells)
            const val = report.dimensions[k] ?? 0
            return (
              <div key={k} className="bg-dark-700 rounded-lg p-3">
                <div className="text-xs text-slate-400 mb-1">{PILLAR_LABELS[k].title}</div>
                {measured
                  ? <div className={`text-lg font-bold tabular-nums ${scoreColor(val)}`}>{val}%</div>
                  : <div className="text-sm font-semibold text-slate-300">Not measured</div>}
                <div className="text-xs text-slate-400 mt-1">{measured ? PILLAR_LABELS[k].short : PILLAR_LABELS[k].pending}</div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Per-engine KNOW / PARTIAL / MISSING / UNAVAILABLE */}
      <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-300 mb-3">By AI engine</h2>
        <div className="flex flex-wrap gap-2">
          {Object.entries(report.engine_states).map(([engine, state]) => (
            <span
              key={engine}
              className={`text-xs px-2.5 py-1 rounded-full border font-medium ${STATE_STYLE[state] ?? STATE_STYLE.unavailable}`}
              title={state === 'unavailable'
                ? 'Temporarily paused during your audit. This is not a result about your brand.'
                : undefined}
            >
              {engineLabel(engine)}: {STATE_PHRASE[state] ?? state}
            </span>
          ))}
        </div>
        {Object.values(report.engine_states).includes('unavailable') && (
          <p className="text-xs text-slate-500 mt-3">
            One or more engines were temporarily paused during your audit. They are shown as
            paused and are excluded from your score, so they are not counted against you.
          </p>
        )}
      </div>

      <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-300 mb-3">Share of voice</h2>
        <ul className="m-0 p-0 list-none space-y-2">
          {share.map(s => (
            <li key={`${s.you}-${s.name}`} className="flex justify-between gap-3 text-sm">
              <span className={`min-w-0 break-words ${s.you ? 'font-semibold text-white' : 'text-slate-300'}`}>{s.name}</span>
              <span className="shrink-0 tabular-nums text-slate-400">{s.answers} of {cellsChecked} answers</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Top gaps */}
      {report.top_gaps.length > 0 && (
        <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-1.5">
            <TrendingUp size={14} className="text-amber-400" /> Top gaps
          </h2>
          <ul className="space-y-2">
            {report.top_gaps.map((g, i) => (
              <li key={i} className="text-sm text-slate-300 bg-dark-700 rounded-lg p-3 break-words">
                <span className="font-medium text-white">{engineLabel(g.engine)}</span>{' '}
                {g.issue === 'competitor_named'
                  ? <>named <span className="text-amber-400 font-medium">{g.competitor_named}</span>, not you,</>
                  : <>did not name you</>}
                {' '}for "<span className="text-slate-400">{g.prompt}</span>"
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Full per-prompt results */}
      <div className="bg-dark-800 border border-dark-700 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-300 mb-1">The exact questions we asked</h2>
        <p className="text-xs text-slate-500 mb-3">
          {promptCount} {promptCount === 1 ? 'question' : 'questions'} a buyer could type, and what each AI engine answered. {auditMethod(report)} Company names are read by software, which can miss some, so a real count can be higher.
        </p>
        <ol className="m-0 p-0 list-none space-y-2">
          {[...byQuestion].map(([id, answers]) => (
            <li key={id} className="bg-dark-700 rounded-lg p-3 text-sm">
              <h3 className="m-0 mb-2 text-sm font-semibold text-white break-words">{answers[0].prompt}</h3>
              <ul className="m-0 p-0 list-none space-y-2">
                {answers.map(r => <EngineAnswer key={r.engine} result={r} own={report.brand_name || report.domain} />)}
              </ul>
            </li>
          ))}
        </ol>
      </div>

      {/* Terminal CTA. Until 2026-07-31 the only outbound link here was the
          marketing pricing anchor (funnel audit F5): a reader who had just been
          shown their own gaps was sent across domains to find for themselves the
          signup link this page could hand them with their domain already filled
          in. Pricing survives below as a secondary line, because wanting the
          price before opening an account is reasonable; it is simply no longer
          the only way out.

          A router <Link>, not an absolute URL, because this page is already
          served from app.getbrandgeo.com. Same destination, no full reload, and
          the query string survives either way. */}
      {/* The question above the button has to match where the button goes. It
          used to ask about continuous monitoring and lead to pricing, which was
          consistent. It now leads to FREE signup, and the free tier is one
          engine, five prompts and a manual refresh, so the continuous claim
          moved down to the line that leads to the plans. */}
      <div className="bg-brand-500/10 border border-brand-500/20 rounded-xl p-5 text-center">
        {offersSnapshot && (
          <div className="border-b border-brand-500/20 pb-5 mb-5">
            <p className="text-sm font-semibold text-white mb-1">GEO snapshot: 20 buyer questions on ChatGPT, Perplexity and Gemini</p>
            <p className="text-sm text-slate-300 mb-3">Where your product is named, which companies are named instead, and up to three things to fix. €49 once, before tax. No subscription.</p>
            <a
              href="https://aisaasradar.com/plans?plan=geosnapshot&src=bg_report#region"
              className="inline-flex items-center gap-1.5 bg-accent-strong hover:bg-accent-strong-hover text-on-accent font-medium py-2.5 px-5 rounded-lg text-sm transition-colors"
            >
              Order the snapshot <ArrowRight size={16} />
            </a>
            <p className="text-xs text-slate-500 mt-3">Sold on AI SaaS Radar, run by BrandGEO. Same team.</p>
          </div>
        )}
        <p className="text-sm text-slate-300 mb-3">Want to keep track of this, and work through each gap?</p>
        <Link
          to={`/signup?domain=${encodeURIComponent(report.domain)}`}
          className="inline-flex items-center gap-1.5 bg-accent-strong hover:bg-accent-strong-hover text-on-accent font-medium py-2.5 px-5 rounded-lg text-sm transition-colors"
        >
          <span className="min-w-0 break-all">Start tracking {report.domain}</span> <ArrowRight size={16} className="shrink-0" />
        </Link>
        <p className="text-xs text-slate-500 mt-3">
          Free to start, no credit card. For every engine, automatic refreshes and fix recommendations,{' '}
          <a href="https://getbrandgeo.com/#pricing" className="text-slate-400 hover:text-slate-300 underline">see the plans</a>.
        </p>
      </div>
    </div>
  )
}
