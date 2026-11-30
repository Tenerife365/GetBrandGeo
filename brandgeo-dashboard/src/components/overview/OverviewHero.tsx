import { useId, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Badge, Meter, StatusGlyph } from '../ui'
import { useCountUp } from './useCountUp'
import { PILLAR_ORDER, pillarMeasured, type PillarKey } from '../../lib/views/dashboardView'
import type { AiVisibilityDimensions } from '../../lib/aiVisibilityScore'
import type { AIResult } from '../../types'

const LABELS: Record<PillarKey, string> = {
  recognition: 'Recognition', knowledge: 'Knowledge', sentiment: 'Sentiment',
  accuracy: 'Accuracy', reach: 'Reach', consistency: 'Consistency',
}

function band(score: number): { label: string; tone: 'pos' | 'warn' | 'neg' } {
  if (score >= 60) return { label: 'Strong', tone: 'pos' }
  if (score >= 35) return { label: 'Developing', tone: 'warn' }
  return { label: 'Needs work', tone: 'neg' }
}

/**
 * Overview-local gradient dial. The shared GlowScoreDial takes neither a third
 * gradient stop nor a count-up, and shared components are out of scope here.
 */
function GradientDial({ score }: { score: number }) {
  const gid = useId()
  const shown = useCountUp(score)
  const r = 70
  const c = 2 * Math.PI * r
  const off = c * (1 - Math.max(0, Math.min(100, shown)) / 100)
  return (
    <div className="relative shrink-0" style={{ width: 168, height: 168 }}>
      <svg width="168" height="168" viewBox="0 0 168 168" role="img" aria-label={`AI visibility score ${score} out of 100`}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: 'rgb(var(--grad-start))' }} />
            <stop offset="55%" style={{ stopColor: 'rgb(var(--grad-mid))' }} />
            <stop offset="100%" style={{ stopColor: 'rgb(var(--grad-cyan, var(--grad-end)))' }} />
          </linearGradient>
        </defs>
        <circle cx="84" cy="84" r={r} fill="none" strokeWidth="12" style={{ stroke: 'rgb(var(--grad-mid) / 0.16)' }} />
        <circle
          cx="84" cy="84" r={r} fill="none" strokeWidth="12" strokeLinecap="round"
          stroke={`url(#${gid})`}
          strokeDasharray={c} strokeDashoffset={off}
          transform="rotate(-90 84 84)"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="text-kpi text-ink tabular-nums leading-none">{shown}</span>
        <span className="text-meta text-ink-3 mt-1">{/* copy: pending bg-copy */}out of 100</span>
      </div>
    </div>
  )
}

export default function OverviewHero({
  score, dimensions, cells, lowest, answer, context, action, onPillar,
}: {
  score: number
  dimensions: AiVisibilityDimensions
  cells: ReadonlyArray<AIResult>
  lowest: PillarKey | null
  answer: string
  context: string
  action?: ReactNode
  onPillar: (key: PillarKey, trigger: HTMLElement) => void
}) {
  const b = band(score)
  return (
    <section aria-label="AI visibility score" className="rounded-card border border-line bg-surface shadow-card p-5 md:p-6">
      <div className="flex flex-col md:flex-row gap-6 md:items-center">
        <GradientDial score={score} />
        <div className="min-w-0 flex-1">
          <Badge tone={b.tone} glyph={<StatusGlyph kind={b.tone} size={12} />}>{b.label}</Badge>
          <p className="m-0 mt-2 text-heading text-ink">{answer}</p>
          <p className="m-0 mt-1 text-meta text-ink-3">{context}</p>
          {action && <div className="mt-2 -ml-2.5">{action}</div>}
        </div>
      </div>
      <ul className="m-0 mt-5 p-0 list-none grid grid-cols-2 sm:grid-cols-3 gap-3">
        {PILLAR_ORDER.map(key => {
          const measured = pillarMeasured(key, cells)
          const v = dimensions[key]
          const num = measured && typeof v === 'number' ? v : null
          const weak = lowest === key && num !== null
          return (
            <li key={key} className="min-w-0">
              <button
                type="button"
                onClick={e => onPillar(key, e.currentTarget)}
                aria-label={`${LABELS[key]}: ${num === null ? 'not measured yet' : Math.round(num) + ' percent'}. Open details`}
                className={`w-full text-left min-h-[44px] rounded-control border bg-surface-2 px-3 py-2.5 transition-colors duration-[180ms] ease-out hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
                  weak ? 'border-warn ring-2 ring-warn' : 'border-line'
                }`}
              >
                {weak && (
                  <span className="mb-1 inline-flex items-center gap-1 text-meta font-semibold text-warn">
                    <ArrowUpRight size={12} aria-hidden="true" />
                    {/* copy: pending bg-copy */}Fix
                  </span>
                )}
                {num === null ? (
                  <>
                    <p className="m-0 text-meta text-ink-2">{LABELS[key]}</p>
                    <p className="m-0 mt-1 text-meta text-ink-3">{/* copy: pending bg-copy */}Not measured yet</p>
                  </>
                ) : (
                  <Meter value={num} label={LABELS[key]} valueLabel={`${Math.round(num)}%`} />
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
