import { useId, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import type { DeltaDirection, Trend } from '../../lib/views/dashboardView'

export interface KpiDelta {
  direction: DeltaDirection
  /** Already formatted, for example "+4 pts" or "-0.5". */
  text: string
}

/** A trend line needs this many real points; below it the card says so in words. */
export const SPARK_MIN_POINTS = 3

/** Smooth path through the points that never rises above or falls below them. */
export function smoothPath(pts: ReadonlyArray<readonly [number, number]>): string {
  const f = (n: number) => n.toFixed(1)
  const slope = (i: number) => (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0])
  const tangent = pts.map((_, i) => {
    if (i === 0) return slope(0)
    if (i === pts.length - 1) return slope(i - 1)
    const a = slope(i - 1), b = slope(i)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]
    const h = (x1 - x0) / 3
    d += ` C${f(x0 + h)} ${f(y0 + tangent[i] * h)} ${f(x1 - h)} ${f(y1 - tangent[i + 1] * h)} ${f(x1)} ${f(y1)}`
  }
  return d
}

/** Area sparkline. A slice without a comparable number is a gap, never a guess. `lowerIsBetter` turns it so up is always good. */
function Sparkline({ points, lowerIsBetter }: { points: (number | null)[]; lowerIsBetter: boolean }) {
  const gid = useId()
  const w = 120, h = 40, pad = 3
  const real = points.filter((v): v is number => v !== null)
  const min = Math.min(...real), max = Math.max(...real)
  const y = (v: number) => {
    if (max === min) return h / 2
    const up = (v - min) / (max - min)
    return h - pad - (lowerIsBetter ? 1 - up : up) * (h - 2 * pad)
  }
  const runs: [number, number][][] = [[]]
  points.forEach((v, i) => {
    if (v === null) { if (runs[runs.length - 1].length) runs.push([]) }
    else runs[runs.length - 1].push([(i * w) / (points.length - 1), y(v)])
  })
  return (
    <svg className="block w-full" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={h}>
          <stop offset="0%" style={{ stopColor: 'rgb(var(--grad-mid) / 0.32)' }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--grad-mid) / 0)' }} />
        </linearGradient>
      </defs>
      {runs.filter(r => r.length > 0).map(r => {
        const [x0, y0] = r[0]
        const x1 = r[r.length - 1][0]
        const line = r.length > 1 ? smoothPath(r) : `M${x0} ${y0} h0.01`
        return (
          <g key={x0}>
            {r.length > 1 && <path d={`${line} L${x1} ${h} L${x0} ${h} Z`} fill={`url(#${gid})`} />}
            <path d={line} fill="none" strokeWidth={r.length > 1 ? 2 : 5} strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ stroke: 'rgb(var(--grad-mid))' }} />
          </g>
        )
      })}
    </svg>
  )
}

function DeltaPill({ delta }: { delta: KpiDelta }) {
  const tone =
    delta.direction === 'better' ? 'bg-pos-tint text-pos-ink'
      : delta.direction === 'worse' ? 'bg-neg-tint text-neg'
        : 'bg-surface-3 text-ink-2'
  const Icon = delta.direction === 'better' ? ArrowUpRight : delta.direction === 'worse' ? ArrowDownRight : Minus
  const word = delta.direction === 'better' ? 'better' : delta.direction === 'worse' ? 'worse' : 'unchanged'
  return (
    <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-badge px-2 py-0.5 text-meta font-semibold tabular-nums ${tone}`}>
      <Icon size={12} aria-hidden="true" />
      {delta.text}
      <span className="sr-only">{`, ${word} ${delta.direction === 'better' || delta.direction === 'worse' ? 'than' : 'from'} the previous period`}</span>
    </span>
  )
}

export default function KpiCard({
  icon, label, value, unit, sub, delta, tag, trend, trendLabel = 'Trend', trendLoading = false, lowerIsBetter = false, emptyLabel,
}: {
  icon: ReactNode
  label: string
  value: string | number | null
  unit?: string
  sub: string
  delta?: KpiDelta | null
  /** Shown when there is no change to give: "Baseline" for a first period. */
  tag?: { text: string; title: string } | null
  /** Null while it loads or when it failed. Leave out for a card without a trend. */
  trend?: Trend | null
  /** What the line shows, when that is not the number above it. */
  trendLabel?: string
  trendLoading?: boolean
  lowerIsBetter?: boolean
  emptyLabel?: string
}) {
  return (
    <div className="card-interactive flex flex-col rounded-card border border-line bg-surface shadow-card p-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-meta text-ink-2 min-w-0">
          <span className="shrink-0 text-ink-3" aria-hidden="true">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
        {delta
          ? <DeltaPill delta={delta} />
          : tag && <span title={tag.title} className="shrink-0 rounded-badge bg-surface-3 px-2 py-0.5 text-meta font-semibold text-ink-2">{tag.text}<span className="sr-only">. {tag.title}</span></span>}
      </div>
      <p className="m-0 mt-2 text-kpi text-ink tabular-nums">
        {value === null
          ? <span className="text-body text-ink-3">{emptyLabel ?? 'Not measured yet'}</span>
          : <>{value}{unit && <span className="text-heading text-ink-2">{unit}</span>}</>}
      </p>
      <p className="m-0 mt-1 text-meta text-ink-3">{sub}</p>
      {trend !== undefined && <div className="mt-auto pt-3">
        {trend && trend.points.filter(v => v !== null).length >= SPARK_MIN_POINTS ? (
          <>
            <div className="-mx-4 overflow-hidden"><Sparkline points={trend.points} lowerIsBetter={lowerIsBetter} /></div>
            <p className="m-0 mt-1 text-meta text-ink-3 tabular-nums">{trendLabel}, last {trend.days} days</p>
          </>
        ) : trendLoading ? (
          <div className="h-[60px] rounded-control bg-surface-3 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <p className="m-0 flex min-h-[60px] items-center rounded-control border border-dashed border-line-2 px-3 text-meta text-ink-3">
            {trend ? 'The trend line starts after a few more comparable checks.' : 'No trend to show right now.'}
          </p>
        )}
      </div>}
    </div>
  )
}
