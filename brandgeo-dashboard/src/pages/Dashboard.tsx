import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { FileText, RefreshCw, TrendingUp, Target, Hash, Eye, Radar } from 'lucide-react'
import { supabase, isDemoMode } from '../lib/supabase'
import { mockAIResults } from '../lib/mockData'
import { useClient } from '../lib/clientContext'
import { useI18n } from '../lib/i18nContext'
import { useTimeFilter } from '../lib/timeFilterContext'
import { useCollection } from '../lib/collectionContext'
import { useCollectionLanded } from '../lib/useCollectionLanded'
import { ENGINE_META, type EngineId } from '../lib/planConfig'
import type { AiVisibilityDimensions } from '../lib/aiVisibilityScore'
import { useResults } from '../lib/resultsContext'
import { nextSeq, isStale } from '../lib/resultsGuards'
import { readResultHistory } from '../lib/historyRead'
import { formatAvgPosition } from '../lib/metrics'
import {
  buildDashboardView, DASHBOARD_HISTORY_COLUMNS, deltaDirection, lowestPillar,
  type DashboardHistoryRow, type PeriodDeltas, type PillarKey, type SparkPoint,
} from '../lib/views/dashboardView'
import LoadErrorCard from '../components/LoadErrorCard'
import {
  Page, PageHeader, HeroAnswer, Card, Badge, Button,
  SkeletonHero, SkeletonReadout, SkeletonBlock, buttonClasses,
} from '../components/ui'
import OverviewHero from '../components/overview/OverviewHero'
import KpiCard, { SPARK_MIN_POINTS, type KpiDelta } from '../components/overview/KpiCard'
import EngineFilter from '../components/overview/EngineFilter'
import RunLiveCheck, { RunBlockNotice } from '../components/overview/RunLiveCheck'
import EngineMatrix from '../components/overview/EngineMatrix'
import TopUpNudge from '../components/overview/TopUpNudge'
import FirstRunHero from '../components/overview/FirstRunHero'
import FirstQuestions from '../components/overview/FirstQuestions'
import { WebsiteDialog } from '../components/WebsiteStep'
import LatestAnswers from '../components/overview/LatestAnswers'
import InspectorDrawer, { type DrawerTarget } from '../components/overview/InspectorDrawer'
import { TRIAL_FIRST_ENGINES, useFirstRun } from '../lib/useFirstRun'
import { useScheduledRetries } from '../lib/useScheduledRetries'
import { useLocations } from '../lib/locationsContext'
import { locationScopeLine } from '../lib/locations'

// Plain "X, Y and Z" join of the plan's real engine names, sourced from
// ENGINE_META so it can never name an engine the plan does not run.
function joinEngineNames(ids: EngineId[]): string {
  const names = ids.map(id => ENGINE_META[id]?.label ?? id)
  if (names.length === 0) return 'AI engines'
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

// Staggered reveal index for the first four top-level blocks (CSS keyframe, no motion import).
const rv = (i: number) => ({ '--i': i } as CSSProperties)

const sparkNumbers = (pts: SparkPoint[] | undefined): number[] | undefined =>
  pts ? pts.map(p => p.v).filter((v): v is number => v != null) : undefined

/**
 * Top-of-page "what to do next" callout. Sourced from the persisted
 * recommendation_runs/recommendations tables, not recomputed here. One embedded
 * read (run plus its recommendations).
 */
interface TopRec {
  id: number
  title: string
  priority: 'critical' | 'high' | 'medium'
  status?: string
  position?: number | null
}

export default function Dashboard() {
  const { activeClientId, activeClient, activeEngines, isRealAdmin } = useClient()
  // clientContext rebuilds this array on every render, so memo deps use a
  // stable string key instead of the array identity.
  const activeEnginesKey = activeEngines.join(',')
  const { t } = useI18n()
  const { getStartDate, timeRange, setTimeRange } = useTimeFilter()
  const { lastCompletedAt, clearBlockReason, runCollection } = useCollection()
  const brandName = activeClient?.name ?? 'your brand'
  const greeting = (() => {
    const h = new Date().getHours()
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  })()

  const { snapshot, status, loadError, reload } = useResults()
  const { locations, isMulti, selected } = useLocations()
  const [history, setHistory] = useState<DashboardHistoryRow[] | null>(null)
  const [historyFailed, setHistoryFailed] = useState(false)
  const [topRecs, setTopRecs]     = useState<TopRec[]>([])
  const [recsLoaded, setRecsLoaded] = useState(false)
  const [engineFilter, setEngineFilter] = useState<string | null>(null)
  const [drawer, setDrawer] = useState<DrawerTarget | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)

  // Window length in days (null is all time). The history read covers twice the
  // window so the previous equal-length period can be compared.
  const windowDays = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : timeRange === '90d' ? 90 : null

  // A client switch drops the engine filter, any open drawer and a stale notice.
  useEffect(() => { setEngineFilter(null); setDrawer(null); clearBlockReason() }, [activeClientId, clearBlockReason])

  // Window history: only the Checks tile, the sparklines and the two recent
  // lists read it. Paged (readResultHistory) so a long window is never cut at
  // 1,000 rows. A sequence guard drops an older response that lands late.
  const historySeq = useRef(0)
  const loadHistory = useCallback(async (quiet: boolean) => {
    const seq = nextSeq(historySeq)
    if (!quiet) { setHistory(null); setHistoryFailed(false) }
    if (isDemoMode) {
      setHistory(mockAIResults
        .map(r => ({
          id: r.id, prompt_id: r.prompt_id, llm: r.llm, brand_mentioned: r.brand_mentioned,
          brand_position: r.brand_position, checked_at: r.checked_at, response_snippet: r.response_snippet,
        }))
        .sort((a, b) => b.checked_at.localeCompare(a.checked_at) || b.id - a.id))
      return
    }
    const res = await readResultHistory<DashboardHistoryRow>(supabase, {
      clientId: activeClientId,
      sinceIso: windowDays ? new Date(Date.now() - 2 * windowDays * 86_400_000).toISOString() : (getStartDate()?.toISOString() ?? null),
      columns: DASHBOARD_HISTORY_COLUMNS,
    })
    if (isStale(historySeq, seq)) return
    if (res.error) { setHistoryFailed(true); return }
    setHistoryFailed(false)
    setHistory(res.rows)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClientId, timeRange])

  useEffect(() => { void loadHistory(false) }, [loadHistory])

  // The snapshot reloads itself on lastCompletedAt (resultsContext); the window
  // history does not, so re-read it quietly (rows stay on screen).
  useCollectionLanded(lastCompletedAt, () => { void loadHistory(true) })

  // The window history is client-wide: the location filter applies by prompt id.
  const locationPromptIds = snapshot?.locationPromptIds ?? null
  const historyInScope = useMemo(() => {
    let h = history
    if (h && locationPromptIds) h = h.filter(r => locationPromptIds.has(r.prompt_id))
    if (h && engineFilter) h = h.filter(r => r.llm === engineFilter)
    return h
  }, [history, locationPromptIds, engineFilter])

  // The engine pill narrows the same snapshot client side. No new query.
  const shownEngines = useMemo<EngineId[]>(
    () => (engineFilter ? activeEngines.filter(e => e === engineFilter) : activeEngines),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engineFilter, activeEnginesKey],
  )
  const shownRows = useMemo(
    () => (snapshot ? (engineFilter ? snapshot.rows.filter(r => r.llm === engineFilter) : snapshot.rows) : []),
    [snapshot, engineFilter],
  )

  const retries = useScheduledRetries(activeClientId, snapshot?.loadedAt)
  const view = useMemo(() => snapshot
    ? buildDashboardView({
        rows: shownRows,
        activePrompts: snapshot.activePrompts,
        prompts: snapshot.prompts,
        activeEngines: shownEngines,
        history: historyInScope,
        periodDays: windowDays,
        retries,
      })
    : null, [snapshot, shownRows, shownEngines, historyInScope, windowDays, retries])

  // "What to do next": reads the SAME persisted advice Recommendations.tsx
  // shows. One embedded read (the run and its recommendations together), so
  // there is no second round trip. Independent of the snapshot so a slower
  // read never delays the rest of the page.
  useEffect(() => {
    if (isDemoMode || !activeClientId) { setTopRecs([]); setRecsLoaded(true); return }
    let cancelled = false
    ;(async () => {
      setRecsLoaded(false)
      const { data: runRows } = await supabase
        .from('recommendation_runs')
        .select('id, generated_at, recommendations(id, title, priority, status, position)')
        .eq('client_id', activeClientId)
        .order('generated_at', { ascending: false })
        .limit(1)
      const recs = ((runRows?.[0] as { recommendations?: TopRec[] } | undefined)?.recommendations ?? [])
        .filter(r => r.status !== 'dismissed')
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .slice(0, 2)
      if (!cancelled) { setTopRecs(recs); setRecsLoaded(true) }
    })()
    return () => { cancelled = true }
  }, [activeClientId])

  const scoreData: { dimensions: AiVisibilityDimensions; aiScore: number } | null = view?.score ?? null
  const win = view?.window ?? null
  const spark = win?.sparks ?? null
  const avgPosSpark = spark && spark.avgPosition.filter(p => p.v != null).length >= 2
    ? sparkNumbers(spark.avgPosition)
    : undefined
  const checkedCount = view?.mention.checked ?? 0

  // A new account gets its first questions written for it, confirms them and
  // sees its first check.
  const { phase: firstRun, proposal, confirm } = useFirstRun({
    clientId: activeClientId,
    wanted: !isDemoMode && !isRealAdmin && !!snapshot && snapshot.allRows.length === 0,
    hasPrompts: !!snapshot?.prompts.some(p => p.is_active),
    refresh: () => reload({ quiet: true }),
  })

  const firstEngines: EngineId[] = activeClient?.plan === 'wallet_trial' ? [...TRIAL_FIRST_ENGINES] : activeEngines
  const [siteOpen, setSiteOpen] = useState(false)
  useEffect(() => setSiteOpen(false), [activeClientId])
  const canAddSite = !isDemoMode && !isRealAdmin && !!snapshot && snapshot.prompts.length === 0 && snapshot.allRows.length === 0
    && !!activeClient && !activeClient.brand_website?.trim() && activeClient.category !== 'research'

  const promptText = useCallback(
    (id: number) => snapshot?.prompts.find(p => p.id === id)?.text ?? null,
    [snapshot],
  )

  const openDrawer = (target: DrawerTarget, trigger: HTMLElement) => {
    triggerRef.current = trigger
    setDrawer(target)
  }

  const runLiveCheck = () => {
    if (!activeClientId) return
    void (async () => {
      // Same call AI Visibility makes: every active engine, never forced. The
      // engine filter changes what this page shows, not what a run collects.
      await runCollection(activeClientId, false, undefined, activeEngines)
      void reload({ quiet: true })
      void loadHistory(true)
    })()
  }

  const refreshButton = (
    <Button variant="secondary" icon={RefreshCw} className="tactile-btn-secondary"
      onClick={() => { void reload({ quiet: true }); void loadHistory(true) }}>
      {t.dash_refresh}
    </Button>
  )

  // Content-shaped skeleton: mirrors the real page so nothing reflows when data arrives.
  if (!snapshot || !view) {
    if (status === 'error') return (
      <Page>
        <PageHeader title={`${greeting}, ${brandName}`} />
        <LoadErrorCard onRetry={() => reload()} />
      </Page>
    )
    return (
      <Page>
        <PageHeader title={`${greeting}, ${brandName}`} actions={refreshButton} />
        <div className="space-y-4 md:space-y-6">
          <SkeletonHero />
          <Card pad="standard"><SkeletonBlock className="h-16 w-full" /></Card>
          <SkeletonReadout />
          <SkeletonBlock className="h-12 w-full" />
        </div>
      </Page>
    )
  }

  const topRec = topRecs[0]
  const lowest: PillarKey | null = scoreData ? lowestPillar(scoreData.dimensions, view.cells) : null

  // Period over period. No pill for all time, an empty side, or prompts.
  const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
  const deltaFor = (kind: keyof PeriodDeltas, text: (n: number) => string): KpiDelta | null => {
    const d = win?.deltas[kind] ?? null
    const dir = deltaDirection(kind, d)
    return d === null || dir === null ? null : { direction: dir, text: text(d) }
  }
  const mentionDelta = deltaFor('mentionRate', n => `${signed(Math.round(n))} pts`)
  const posDelta = deltaFor('avgPosition', n => signed(n))
  const checksDelta = deltaFor('checks', n => `${signed(n)}%`)

  const engineLabel = engineFilter ? (ENGINE_META[engineFilter as EngineId]?.label ?? engineFilter) : null

  return (
    <Page>
      <PageHeader
        title={`${greeting}, ${brandName}`}
        subtitle={isMulti ? locationScopeLine(locations.length, selected.size) : undefined}
        actions={
          <div className="flex flex-col sm:flex-row sm:items-start gap-2">
            {view.hasAnyMeasurement && (
              <Link to="/report" className={buttonClasses('secondary')}>
                <FileText size={16} aria-hidden="true" /> PDF report
              </Link>
            )}
            {refreshButton}
            <RunLiveCheck onRun={runLiveCheck} disabled={activeEngines.length === 0 || firstRun === 'asking' || firstRun === 'preparing' || firstRun === 'confirm'} hideProgress={firstRun === 'checking' && !view.hasAnyMeasurement} />
          </div>
        }
      />

      {loadError && <LoadErrorCard message="Couldn't refresh these results. What you see may be out of date." onRetry={() => reload({ quiet: true })} />}

      {/* Always mounted, so a screen reader hears each change of text. */}
      <p className="sr-only" role="status">
        {/* copy: pending bg-copy */}
        {firstRun === 'preparing' ? 'Choosing the questions your buyers ask.'
          : firstRun === 'confirm' ? 'Your first questions are ready. Confirm or change them to start.'
          : firstRun === 'checking' ? 'Checking your first questions. Your score appears here when the answers are in.'
            : firstRun === 'done' && view.hasAnyMeasurement ? 'Your first score is ready.' : ''}
      </p>

      {siteOpen && <WebsiteDialog clientId={activeClientId} onClose={() => setSiteOpen(false)} />}

      <div className="space-y-4 md:space-y-6">
        <RunBlockNotice />

        {activeEngines.length > 1 && (
          <EngineFilter engines={activeEngines} value={engineFilter} onChange={id => { setEngineFilter(id); clearBlockReason() }} />
        )}

        {/* Zero-data first run: never render a zero as though it were a
            measurement. No score, no label, no 0%. */}
        {!view.hasAnyMeasurement && firstRun === 'asking' && <HeroAnswer loading answer="" />}
        {!view.hasAnyMeasurement && (firstRun === 'preparing' || firstRun === 'checking') && (
          <FirstRunHero
            clientId={activeClientId}
            phase={firstRun}
            engines={joinEngineNames(firstEngines)}
            site={activeClient?.brand_website || null}
            prompts={snapshot.allActivePrompts}
          />
        )}
        {!view.hasAnyMeasurement && firstRun === 'confirm' && proposal && (
          <FirstQuestions key={activeClientId} proposal={proposal} engines={joinEngineNames((proposal.engines as EngineId[] | undefined) ?? firstEngines)}
            site={activeClient?.brand_website || null} onChangeSite={() => setSiteOpen(true)} onConfirm={confirm} />
        )}
        {!view.hasAnyMeasurement && (firstRun === 'idle' || firstRun === 'done') && (
          <div className="reveal" style={rv(0)}>
          <HeroAnswer
            empty={{
              icon: Radar,
              title: 'Not measured yet',
              body:
                view.promptCount === 0
                  ? `BrandGEO measures how ${joinEngineNames(shownEngines)} ${shownEngines.length === 1 ? 'answers' : 'answer'} real buyer questions about ${brandName}. Add a prompt to start.`
                  : `BrandGEO is about to check how ${joinEngineNames(shownEngines)} ${shownEngines.length === 1 ? 'answers' : 'answer'} ${view.promptCount} tracked prompt${view.promptCount === 1 ? '' : 's'} about ${brandName}. Run the first collection to see your score.`,
              actionLabel: view.promptCount === 0 ? 'Add a prompt' : 'Run first collection',
              actionTo: view.promptCount === 0 ? '/prompts' : '/ai-visibility',
            }}
            answer=""
          />
          {/* Someone who said they have no website, or gave it later. */}
          {canAddSite && (
            <p className="mt-3 mb-0 text-center">
              <button type="button" onClick={() => setSiteOpen(true)} className={buttonClasses('tertiary', 'sm')}>Add your website, and we write the first questions</button>
            </p>
          )}
          </div>
        )}

        {view.hasAnyMeasurement && scoreData && (
          <div className="reveal" style={rv(0)}>
            <OverviewHero
              score={scoreData.aiScore}
              dimensions={scoreData.dimensions}
              cells={view.cells}
              lowest={lowest}
              answer={view.mention.pct === null
                ? 'Your brand has not been checked yet.'
                : `Your brand is named in ${view.mention.pct}% of the AI answers checked${engineLabel ? ` on ${engineLabel}` : ''}.`}
              context={`Based on the latest answer to each prompt on each engine: ${checkedCount} checked, all time.`}
              action={<Link to="/ai-visibility" className={buttonClasses('tertiary')}>View full breakdown</Link>}
              onPillar={(key, trigger) => openDrawer({ kind: 'pillar', key, value: scoreData.dimensions[key] }, trigger)}
            />
          </div>
        )}

        {firstRun !== 'asking' && firstRun !== 'preparing' && firstRun !== 'checking' && (
          <TopUpNudge hasScore={view.hasAnyMeasurement} />
        )}

        {/* "What to do next": the SAME persisted advice /recommendations shows. */}
        {recsLoaded && topRec && (
          <Card interactive pad="standard" className="reveal" style={rv(1)}>
            <h2 className="m-0 text-heading text-ink">What to do next</h2>
            <div className="mt-2 flex items-start gap-3">
              <Badge tone="neutral">{topRec.priority}</Badge>
              <p className="m-0 text-body text-ink min-w-0">{topRec.title}</p>
            </div>
            <Link to="/recommendations" className={`${buttonClasses('tertiary', 'sm')} mt-2 -ml-2.5`}>
              View all recommendations
            </Link>
          </Card>
        )}

        {view.hasAnyMeasurement && (
          <section aria-labelledby="key-metrics-h" className="reveal" style={rv(2)}>
            <h2 id="key-metrics-h" className="sr-only">Key metrics</h2>
            {win && win.checks === 0 && timeRange !== 'all' && windowDays != null && (
              <div className="flex flex-wrap items-center gap-2 mb-3 text-meta text-ink-3">
                <span>No checks in the last {windowDays} days.</span>
                <Button variant="tertiary" size="sm" onClick={() => setTimeRange('all')}>Show all time</Button>
              </div>
            )}
            {historyFailed && (
              <LoadErrorCard
                message="Couldn't load recent activity."
                onRetry={() => { void loadHistory(false) }}
              />
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard
                icon={<TrendingUp size={16} />}
                label={t.dash_statMentionRate}
                value={view.mention.pct}
                unit={view.mention.pct === null ? undefined : '%'}
                sub={t.dash_statMentionRateSub}
                delta={mentionDelta}
                spark={sparkNumbers(spark?.mentionRate) ?? []}
              />
              <KpiCard
                icon={<Target size={16} />}
                label={t.dash_statAvgPos}
                value={formatAvgPosition(view.avgPosition)}
                sub={t.dash_statAvgPosSub}
                delta={posDelta}
                spark={avgPosSpark ?? []}
              />
              <KpiCard
                icon={<Hash size={16} />}
                label={t.dash_statPrompts}
                value={view.promptCount}
                sub={t.dash_statPromptsSub}
              />
              <KpiCard
                icon={<Eye size={16} />}
                label={t.dash_statChecks}
                value={win ? win.checks : null}
                emptyLabel={historyFailed ? 'Unavailable' : 'Loading'}
                sub="In the selected window"
                delta={checksDelta}
                spark={sparkNumbers(spark?.volume) ?? []}
              />
            </div>
            {spark && (sparkNumbers(spark.volume) ?? []).length < SPARK_MIN_POINTS && (
              <p className="m-0 mt-2 text-meta text-ink-3">Trend lines appear here once this period has more checks.</p>
            )}
          </section>
        )}

        {view.hasAnyMeasurement && (
          <div className="reveal grid grid-cols-1 lg:grid-cols-12 gap-4" style={rv(3)}>
            <div className="lg:col-span-7 min-w-0">
              <EngineMatrix engines={view.engineDetail} onOpen={(id, trigger) => openDrawer({ kind: 'engine', id }, trigger)} />
            </div>
            <div className="lg:col-span-5 min-w-0">
              <LatestAnswers
                entries={win ? win.latest : null}
                loading={!win && !historyFailed}
                failed={historyFailed}
                onOpen={(entry, trigger) => openDrawer({ kind: 'answer', entry }, trigger)}
              />
            </div>
          </div>
        )}
      </div>

      <InspectorDrawer
        target={drawer}
        onClose={() => setDrawer(null)}
        cells={view.cells}
        engineDetail={view.engineDetail}
        promptText={promptText}
        triggerRef={triggerRef}
      />
    </Page>
  )
}
