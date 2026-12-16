/**
 * GoogleAiReality: how many of your Google clicks come from Google's AI
 * features, and which pages to act on. Route /google-ai, lazy chunk.
 * Data: gsc-report (read) and gsc-connect (connection). The server computes
 * every number; this page formats and lays them out. Demo mode renders the
 * fixture (?state= picks a state) and makes no network call.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import { Badge, Card, Notice, Page, PageHeader, SkeletonChart, SkeletonStat, SkeletonTable } from '../components/ui'
import LoadErrorCard from '../components/LoadErrorCard'
import AiRealityKpiStrip from '../components/googleAi/AiRealityKpiStrip'
import AiTrendChart from '../components/googleAi/AiTrendChart'
import GoogleAiTeaser from '../components/googleAi/GoogleAiTeaser'
import GscConnectCard, { DisconnectButton } from '../components/googleAi/GscConnectCard'
import QuadrantDrawer from '../components/googleAi/QuadrantDrawer'
import QuadrantTable from '../components/googleAi/QuadrantTable'
import { useClient } from '../lib/clientContext'
import { useTimeFilter } from '../lib/timeFilterContext'
import { useResults } from '../lib/resultsContext'
import { isDemoMode } from '../lib/supabase'
import { gscAllowedFor, GSC_MIN_PLAN } from '../lib/gscPlan'
import { fixtureReport, fixtureStatus, FIXTURE_STATES, type FixtureState } from '../lib/googleAiFixture'
import { fmtDate, gscPost, windowDaysFor, type GscConnection, type GscReport, type GscStatus, type QuadrantPage } from '../lib/googleAiTypes'

const POLL_MS = 60_000
const POLL_MAX_MS = 30 * 60_000

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:auto-rows-[minmax(120px,auto)]">
        <div className="col-span-2 rounded-card border border-line bg-surface p-4 md:row-span-2 min-h-[120px]"><SkeletonStat /></div>
        <div className="col-span-2 rounded-card border border-line bg-surface p-4 min-h-[120px]"><SkeletonStat /></div>
        <div className="col-span-1 rounded-card border border-line bg-surface p-4 min-h-[120px]"><SkeletonStat /></div>
        <div className="col-span-1 rounded-card border border-line bg-surface p-4 min-h-[120px]"><SkeletonStat /></div>
      </div>
      <Card><SkeletonChart h={220} /></Card>
      <SkeletonTable rows={6} cols={7} />
    </div>
  )
}

export default function GoogleAiReality() {
  const { activeClientId, activeClient, isAdmin: realAdmin } = useClient()
  const { timeRange } = useTimeFilter()
  const results = useResults()
  const [params] = useSearchParams()
  const windowDays = windowDaysFor(timeRange)
  // Demo mode never signs in as an admin; ?admin=1 shows the admin view of the fixture.
  const isAdmin = isDemoMode ? params.get('admin') === '1' : realAdmin
  const ready = isDemoMode || !!activeClient

  const rawState = isDemoMode ? params.get('state') : null
  const demoState: FixtureState = (FIXTURE_STATES as string[]).includes(rawState ?? '') ? (rawState as FixtureState) : 'ready'

  const plan = activeClient?.plan ?? null
  const mirrorAllowed = isDemoMode ? demoState !== 'teaser' : gscAllowedFor(plan)

  const [report, setReport] = useState<GscReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [status, setStatus] = useState<GscStatus | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [justDisconnected, setJustDisconnected] = useState(false)
  const [firstSyncLong, setFirstSyncLong] = useState(false)
  const [selected, setSelected] = useState<QuadrantPage | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const scopeRef = useRef('')
  const reload = useCallback(() => setReloadKey(k => k + 1), [])

  useEffect(() => {
    if (!ready) return
    if (!mirrorAllowed) { setLoading(false); setReport(null); return }
    let live = true
    // A refetch of the same client and window keeps the last report on screen
    // (the drawer and its messages stay put). Only a new scope shows the skeleton.
    const scope = `${activeClientId}|${windowDays}|${demoState}`
    const sameScope = scopeRef.current === scope
    scopeRef.current = scope
    if (!sameScope) setReport(null)
    setLoading(true); setLoadError(false)
    if (isDemoMode) {
      const r = fixtureReport(demoState)
      if (r === 'load_error') { setLoadError(true); setReport(null) } else setReport(r)
      setStatus(fixtureStatus())
      setLoading(false)
      return
    }
    gscPost<GscReport>('gsc-report', { client_id: activeClientId, window_days: windowDays }).then(async r => {
      if (!live) return
      if (r.status !== 200 || !r.data) {
        if (sameScope) { setLoading(false); return } // keep what the viewer already has
        setLoadError(true); setReport(null); setLoading(false); return
      }
      setReport(r.data)
      const d = r.data
      const needsEmail = d.allowed && (!d.connected || d.connection.status === 'error')
      if (needsEmail) {
        const s = await gscPost<GscStatus>('gsc-connect', { action: 'status', client_id: activeClientId })
        if (live && s.data) setStatus(s.data)
      }
      if (live) setLoading(false)
    })
    return () => { live = false }
  }, [ready, activeClientId, windowDays, mirrorAllowed, reloadKey, demoState])

  // Pending first sync: refetch every 60 s, stop after 30 minutes.
  const pending = !!report && report.allowed && report.connected && (report.connection.status === 'pending' || !report.connection.synced_through)
  useEffect(() => {
    if (!pending || isDemoMode) return
    setFirstSyncLong(false)
    const t0 = Date.now()
    const id = window.setInterval(() => {
      if (Date.now() - t0 >= POLL_MAX_MS) { window.clearInterval(id); setFirstSyncLong(true); return }
      reload()
    }, POLL_MS)
    return () => window.clearInterval(id)
  }, [pending, reload])
  useEffect(() => { if (isDemoMode && demoState === 'pending') setFirstSyncLong(false) }, [demoState])

  const activePrompts = useMemo(
    () => (results.snapshot?.allActivePrompts ?? []).map(p => ({ id: p.id, text: p.text })),
    [results.snapshot],
  )

  if (!ready || (loading && !report)) {
    return (
      <Page>
        <PageHeader title="Google AI Reality" subtitle="See how many of your Google clicks come from Google's AI features, and which pages to act on." />
        <PageSkeleton />
      </Page>
    )
  }

  const header = (badge?: React.ReactNode, actions?: React.ReactNode) => (
    <PageHeader
      title="Google AI Reality"
      badge={badge}
      subtitle="See how many of your Google clicks come from Google's AI features, and which pages to act on."
      actions={actions}
    />
  )

  // Locked by plan: the mirror, or the server's own answer.
  if (!mirrorAllowed || (report && !report.allowed)) {
    const min = report && !report.allowed ? report.min_plan : GSC_MIN_PLAN
    return <Page>{header()}<GoogleAiTeaser minPlan={min} /></Page>
  }

  if (loadError || !report) {
    return (
      <Page>
        {header()}
        <LoadErrorCard message="This is a loading problem on our side, not caused by you. Your data is safe. Press Retry." onRetry={reload} />
      </Page>
    )
  }

  const connected = report.connected
  const conn: GscConnection | null = report.connected ? report.connection : (report.connection ?? null)
  const email = status?.service_account_email ?? null

  let badge: React.ReactNode
  if (!conn || conn.status === 'revoked') {
    badge = <Badge tone="neutral">{conn ? 'Disconnected' : 'Not connected'}</Badge>
  } else if (conn.status === 'error') {
    badge = <Badge tone="neg" glyph={<AlertTriangle size={12} aria-hidden="true" />}>Needs attention</Badge>
  } else if (conn.status === 'pending' || !conn.synced_through) {
    badge = <Badge tone="accent" glyph={<Clock size={12} aria-hidden="true" />}>First sync running</Badge>
  } else {
    badge = <Badge tone="pos" glyph={<CheckCircle2 size={12} aria-hidden="true" />}>Connected</Badge>
  }
  const canDisconnect = isAdmin && conn && (conn.status === 'active' || conn.status === 'error')

  const card = (
    <GscConnectCard
      clientId={activeClientId}
      isAdmin={isAdmin}
      connection={conn}
      serviceAccountEmail={email}
      onChanged={() => { setJustDisconnected(false); reload() }}
      firstSyncLong={firstSyncLong}
      justDisconnected={justDisconnected}
    />
  )

  if (!connected) {
    return (
      <Page>
        {header(badge)}
        <div className="space-y-4">
          {!conn && <h2 className="m-0 text-heading text-ink">Connect Google Search Console to start</h2>}
          {card}
        </div>
      </Page>
    )
  }

  const window_ = report.window
  const meta = (
    <p className="m-0 mb-4 text-meta text-ink-3 break-all">
      {conn!.property}
      {conn!.synced_through && ` · Synced through ${fmtDate(conn!.synced_through)}`}
      {window_ && ` · ${fmtDate(window_.from)} to ${fmtDate(window_.to)}`}
    </p>
  )

  const hasData = !!report.kpis
  const thinBanner = hasData && !report.kpis!.enough_history
  const showCard = conn!.status !== 'active' || !!conn!.last_error || !conn!.synced_through

  return (
    <Page>
      {header(badge, canDisconnect ? (
        <DisconnectButton clientId={activeClientId} property={conn!.property} onDone={() => { setJustDisconnected(true); reload() }} />
      ) : undefined)}
      {meta}
      <div className="space-y-6">
        {showCard && card}
        {!hasData ? (
          <PageSkeleton />
        ) : (
          <>
            {thinBanner && !showCard && (
              <Notice tone="accent" title={`Early data: ${report.kpis!.current.synced_dates} days synced. Trends and changes appear after 7 days.`} />
            )}
            <AiRealityKpiStrip
              current={report.kpis!.current}
              previous={report.kpis!.previous}
              enoughHistory={report.kpis!.enough_history}
              windowDays={windowDays}
              trend={report.trend}
              delta={report.kpis!.delta}
            />
            <AiTrendChart trend={report.trend} />
            <QuadrantTable
              quadrants={report.quadrants}
              onOpen={(p, el) => { triggerRef.current = el; setSelected(p) }}
            />
          </>
        )}
      </div>
      <QuadrantDrawer
        page={selected && report.quadrants ? (report.quadrants.pages.find(p => p.page_norm === selected.page_norm) ?? selected) : selected}
        clientId={activeClientId}
        activePrompts={activePrompts}
        isAdmin={isAdmin}
        onClose={() => setSelected(null)}
        onMapped={reload}
        triggerRef={triggerRef}
      />
    </Page>
  )
}
