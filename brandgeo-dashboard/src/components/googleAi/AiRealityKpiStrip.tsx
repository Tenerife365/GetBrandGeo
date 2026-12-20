/**
 * AiRealityKpiStrip: the four key numbers, bento sized. Tile A (AI clicks) is
 * the one thing: its value, its split against all Google clicks, and the
 * sentence that AI clicks are part of the total. B, C and D reuse KpiCard.
 * Every number and delta arrives from the server; this file only formats.
 */
import { useId } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus, MousePointerClick, Percent, Image as ImageIcon, Gauge } from 'lucide-react'
import KpiCard from '../overview/KpiCard'
import { useCountUp } from '../overview/useCountUp'
import {
  fmtClicks, fmtPts, fmtShare, formatKpiDelta,
  type FormattedDelta, type KpiBlock, type KpiDeltas, type TrendPoint,
} from '../../lib/googleAiTypes'

// copy: google-ai-reality-2026-12-16.md 2.2
const NOT_EXTRA = 'AI clicks are part of your Google clicks, not extra.'
const NO_HISTORY = 'Not enough history yet. Deltas appear after 7 synced days in both periods.'

function Sparkline({ points }: { points: number[] }) {
  const gid = useId()
  if (points.length < 3) return null
  const w = 120, h = 36, pad = 2
  const min = Math.min(...points), max = Math.max(...points)
  const span = max - min || 1
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (points.length - 1)
  const y = (v: number) => h - pad - ((v - min) / span) * (h - 2 * pad)
  const line = points.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${h} L${x(0).toFixed(1)} ${h} Z`
  return (
    <svg className="mt-3 w-full" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'rgb(var(--grad-mid) / 0.35)' }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--grad-mid) / 0)' }} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" strokeWidth="1.5" vectorEffect="non-scaling-stroke" style={{ stroke: 'rgb(var(--grad-mid))' }} />
    </svg>
  )
}

function Pill({ delta }: { delta: FormattedDelta }) {
  const tone = delta.direction === 'better' ? 'bg-pos-tint text-pos-ink' : delta.direction === 'worse' ? 'bg-neg-tint text-neg' : 'bg-surface-3 text-ink-2'
  const Icon = delta.direction === 'better' ? ArrowUpRight : delta.direction === 'worse' ? ArrowDownRight : Minus
  const word = delta.direction === 'better' ? 'better' : delta.direction === 'worse' ? 'worse' : 'unchanged'
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-badge px-2 py-0.5 text-meta font-semibold tabular-nums ${tone}`}>
      <Icon size={12} aria-hidden="true" />
      {delta.text}
      <span className="sr-only">{`, ${word} ${delta.direction === 'better' || delta.direction === 'worse' ? 'than' : 'from'} the previous period`}</span>
    </span>
  )
}

function AiClicksTile({ current, delta, enoughHistory, windowDays, trend }: {
  current: KpiBlock
  delta: FormattedDelta | null
  enoughHistory: boolean
  windowDays: number
  trend: TrendPoint[]
}) {
  const shown = useCountUp(current.ai_clicks, 500)
  // The bar width is the server's own share figure, not a ratio computed here.
  const fill = current.overall_clicks > 0 ? Math.min(100, Math.max(0, current.ai_share_of_organic * 100)) : 0
  return (
    <div className="card-interactive rounded-card border border-line bg-surface p-4 min-w-0 shadow-card col-span-2 md:row-span-2 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-meta text-ink-2 min-w-0">
          <MousePointerClick size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
          <span className="truncate">AI clicks from Google</span>
        </span>
        {enoughHistory && delta && <Pill delta={delta} />}
      </div>
      <p className="m-0 mt-2 text-kpi text-ink tabular-nums">{fmtClicks(shown)}</p>
      {enoughHistory && delta
        ? <p className="m-0 mt-1 text-meta text-ink-3">{`vs previous ${windowDays} days`}</p>
        : !enoughHistory && <p className="m-0 mt-1 text-meta text-ink-3">{NO_HISTORY}</p>}
      <div className="mt-4" role="img" aria-label={`${fmtClicks(current.ai_clicks)} of ${fmtClicks(current.overall_clicks)} Google clicks came from AI`}>
        <div className="flex h-3 gap-[2px] overflow-hidden rounded">
          {fill > 0 && <div className="bg-accent rounded-l rounded-r" style={{ width: `${fill}%` }} />}
          <div className="flex-1 bg-surface-3 rounded" />
        </div>
      </div>
      <p className="m-0 mt-3 text-meta text-ink-2 tabular-nums">{`${fmtClicks(current.ai_clicks)} from AI, out of ${fmtClicks(current.overall_clicks)} Google clicks`}</p>
      <p className="m-0 mt-2 text-meta text-ink-2">{NOT_EXTRA}</p>
      <div className="mt-auto">
        <Sparkline points={trend.map(p => p.all.gen_clicks)} />
      </div>
    </div>
  )
}

export default function AiRealityKpiStrip({ current, enoughHistory, windowDays, trend, delta }: {
  current: KpiBlock
  previous: KpiBlock
  enoughHistory: boolean
  windowDays: number
  trend: TrendPoint[]
  delta: KpiDeltas | null
}) {
  const vs = `vs previous ${windowDays} days`
  const dClicks = enoughHistory && delta ? formatKpiDelta(delta.ai_clicks, 'count') : null
  const dShare = enoughHistory && delta ? formatKpiDelta(delta.ai_share_of_organic, 'points') : null
  const dCtr = enoughHistory && delta ? formatKpiDelta(delta.ai_ctr_delta, 'points') : null
  const dMm = enoughHistory && delta ? formatKpiDelta(delta.multimodal_discover_share, 'points', true) : null
  const tail = (d: FormattedDelta | null, base: string) => (d ? `${base} · ${vs}` : enoughHistory ? base : `${base} · ${NO_HISTORY}`)
  const hasBase = current.overall_clicks > 0

  return (
    <section aria-labelledby="gar-kpi-heading">
      <h2 id="gar-kpi-heading" className="sr-only">Key numbers for the selected period</h2>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:auto-rows-[minmax(120px,auto)]">
        <AiClicksTile current={current} delta={dClicks} enoughHistory={enoughHistory} windowDays={windowDays} trend={trend} />
        <div className="col-span-2 min-w-0 [&>*]:h-full">
          <KpiCard
            icon={<Percent size={16} />}
            label="AI share of Google clicks"
            value={hasBase ? fmtShare(current.ai_share_of_organic) : null}
            emptyLabel="No Google clicks yet"
            sub={tail(dShare, 'of all your clicks from Google')}
            delta={dShare}
          />
        </div>
        <div className="col-span-1 min-w-0 [&>*]:h-full [&_span.rounded-badge]:whitespace-nowrap">
          <KpiCard
            icon={<Gauge size={16} />}
            label="AI click rate vs overall"
            value={fmtPts(current.ai_ctr_delta)}
            sub={tail(dCtr, `AI ${fmtShare(current.gen_ctr)}, overall ${fmtShare(current.overall_ctr)}`)}
            delta={dCtr}
          />
        </div>
        <div className="col-span-1 min-w-0 [&>*]:h-full [&_span.rounded-badge]:whitespace-nowrap">
          <KpiCard
            icon={<ImageIcon size={16} />}
            label="Image and Discover share"
            value={current.ai_clicks > 0 ? fmtShare(current.multimodal_discover_share) : null}
            emptyLabel="No AI clicks yet"
            sub={tail(dMm, 'of your AI clicks came from image search or Discover')}
            delta={dMm}
          />
        </div>
      </div>
    </section>
  )
}
