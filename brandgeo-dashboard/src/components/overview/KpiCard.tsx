import { useId, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import type { DeltaDirection } from '../../lib/views/dashboardView'

export interface KpiDelta {
  direction: DeltaDirection
  /** Already formatted, for example "+4 pts" or "-0.5". */
  text: string
}

/** A sparkline needs this many real points; below it the tile draws nothing. */
export const SPARK_MIN_POINTS = 3

/** Area sparkline from real points only. */
function Sparkline({ points }: { points: number[] }) {
  const gid = useId()
  if (points.length < SPARK_MIN_POINTS) return null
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

function DeltaPill({ delta }: { delta: KpiDelta }) {
  const tone =
    delta.direction === 'better' ? 'bg-pos-tint text-pos-ink'
      : delta.direction === 'worse' ? 'bg-neg-tint text-neg'
        : 'bg-surface-3 text-ink-2'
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

export default function KpiCard({
  icon, label, value, unit, sub, delta, spark, emptyLabel,
}: {
  icon: ReactNode
  label: string
  value: string | number | null
  unit?: string
  sub: string
  delta?: KpiDelta | null
  spark?: number[]
  emptyLabel?: string
}) {
  return (
    <div className="card-interactive rounded-card border border-line bg-surface shadow-card p-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-meta text-ink-2 min-w-0">
          <span className="shrink-0 text-ink-3" aria-hidden="true">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
        {delta && <DeltaPill delta={delta} />}
      </div>
      <p className="m-0 mt-2 text-kpi text-ink tabular-nums">
        {value === null
          ? <span className="text-body text-ink-3">{emptyLabel ?? 'Not measured yet'}</span>
          : <>{value}{unit && <span className="text-heading text-ink-2">{unit}</span>}</>}
      </p>
      <p className="m-0 mt-1 text-meta text-ink-3">{sub}</p>
      {spark !== undefined && <Sparkline points={spark} />}
    </div>
  )
}
