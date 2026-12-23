import { useEffect, useId, useState, type ReactNode } from 'react'
import { Wrench } from 'lucide-react'
import { Badge, Meter, StatusGlyph } from '../ui'
import { useCountUp } from './useCountUp'
import StabilityStrip from './StabilityStrip'
import { PILLAR_ORDER, pillarMeasured, type PillarKey, type Stability } from '../../lib/views/dashboardView'
import type { AiVisibilityDimensions } from '../../lib/aiVisibilityScore'
import type { AIResult } from '../../types'
import { PILLAR_LABELS, SCORE_UNIT, scoreBand } from '../../lib/scoreLabels'

/**
 * Overview-local gradient dial. The shared GlowScoreDial takes neither a third
 * gradient stop nor a count-up, and shared components are out of scope here.
 */
function GradientDial({ score }: { score: number }) {
  const gid = useId()
  const shown = useCountUp(score)
  const r = 70
  const c = 2 * Math.PI * r
  // The arc is moved by CSS from empty to the score, so it glides instead of
  // stepping with the counted number.
  const [drawn, setDrawn] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(Math.max(0, Math.min(100, score))))
    return () => cancelAnimationFrame(id)
  }, [score])
  const off = c * (1 - drawn / 100)
  return (
    <div className="relative shrink-0" style={{ width: 168, height: 168 }}>
      <svg className="overflow-visible" width="168" height="168" viewBox="0 0 168 168" role="img" aria-label={`AI visibility score ${score} out of 100`}>
        <defs>
          {/* The svg is turned by a quarter, so the arc starts at the right of this box: indigo first, cyan at the tip. */}
          <linearGradient id={gid} x1="1" y1="0" x2="0" y2="0">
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
          className="dial-glow transition-[stroke-dashoffset] duration-[900ms] ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="text-kpi text-ink tabular-nums leading-none">{shown}</span>
        <span className="text-meta text-ink-3 mt-1">{SCORE_UNIT}</span>
      </div>
    </div>
  )
}

export default function OverviewHero({
  score, dimensions, cells, lowest, answer, context, action, stability, onPillar,
}: {
  score: number
  dimensions: AiVisibilityDimensions
  cells: ReadonlyArray<AIResult>
  lowest: PillarKey | null
  answer: string
  context: string
  action?: ReactNode
  /** Undefined hides the strip, null is still loading. */
  stability?: Stability | null
  onPillar: (key: PillarKey, trigger: HTMLElement) => void
}) {
  const b = scoreBand(score, { checked: cells.length, mentioned: cells.filter(c => c.brand_mentioned).length })
  return (
    <section aria-label="AI visibility score" className="rounded-card border border-line bg-surface shadow-card p-5 md:p-6">
      <div className="flex flex-col md:flex-row md:flex-wrap lg:flex-nowrap gap-6 md:items-center">
        <GradientDial score={score} />
        <div className="min-w-0 flex-1">
          <Badge tone={b.tone} glyph={b.tone === 'neutral' ? undefined : <StatusGlyph kind={b.tone} size={12} />}>{b.label}</Badge>
          <p className="m-0 mt-2 text-heading text-ink">{answer}</p>
          <p className="m-0 mt-1 text-meta text-ink-3">{context}</p>
          {action && <div className="mt-2 -ml-2.5">{action}</div>}
        </div>
        {stability !== undefined && <StabilityStrip data={stability} />}
      </div>
      <ul className="m-0 mt-5 p-0 list-none grid grid-cols-2 sm:grid-cols-3 gap-3">
        {PILLAR_ORDER.map(key => {
          const measured = pillarMeasured(key, cells)
          const v = dimensions[key]
          const num = measured && typeof v === 'number' ? v : null
          const weak = lowest === key && num !== null
          const copy = PILLAR_LABELS[key]
          return (
            <li key={key} className="min-w-0">
              <button
                type="button"
                onClick={e => onPillar(key, e.currentTarget)}
                aria-label={`${copy.title}: ${num === null ? copy.pending : Math.round(num) + ' percent'}. ${weak ? 'Your weakest signal. ' : ''}Open details`}
                className={`card-interactive flex h-full w-full flex-col justify-start text-left min-h-[44px] rounded-control border bg-surface-2 px-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink ${
                  !weak ? 'border-line' : num < 25 ? 'border-neg/70 ring-2 ring-neg/20' : 'border-warn/70 ring-2 ring-warn/20'
                }`}
              >
                {weak && (
                  <span className={`mb-1 flex w-full flex-wrap items-center justify-between gap-1 text-meta font-semibold ${num < 25 ? 'text-neg' : 'text-warn'}`}>
                    Weakest signal
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 ${num < 25 ? 'bg-neg-tint' : 'bg-warn-tint'}`}>
                      <Wrench size={11} aria-hidden="true" /> Fix
                    </span>
                  </span>
                )}
                {num === null ? (
                  <>
                    <p className="m-0 text-meta text-ink-2">{copy.title}</p>
                    <p className="m-0 mt-1 text-meta text-ink-3">{copy.pending}</p>
                  </>
                ) : (
                  <>
                    <div className="w-full"><Meter value={num} label={copy.title} valueLabel={`${Math.round(num)}%`} /></div>
                    <p className="m-0 mt-1.5 text-meta text-ink-3">{copy.short}</p>
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
