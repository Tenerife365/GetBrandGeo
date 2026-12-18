import { Link } from 'react-router-dom'
import { AlertTriangle, Play, X } from 'lucide-react'
import { useCollection } from '../../lib/collectionContext'
import { describeBlock } from './blockCopy'

/**
 * "Run live check": a normal (never forced) collection run for the active
 * engines. Progress is the real done/total the collection context reports; the
 * context has no per-engine progress, so none is shown.
 */
export default function RunLiveCheck({
  onRun, disabled, hideProgress,
}: {
  onRun: () => void
  disabled?: boolean
  /** The first-run hero shows the same progress. */
  hideProgress?: boolean
}) {
  const { collecting, progress } = useCollection()
  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((100 * progress.done) / progress.total)) : 0
  return (
    <div className="flex flex-col items-stretch sm:items-end gap-2 min-w-0">
      <button
        type="button"
        onClick={onRun}
        disabled={disabled || collecting}
        aria-busy={collecting}
        className="tactile-btn-primary inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[36px] px-4 rounded-control text-body font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <Play size={16} aria-hidden="true" />
        {/* copy: pending bg-copy */}
        {collecting ? 'Checking' : 'Run live check'}
      </button>
      {collecting && progress && !hideProgress && (
        <div className="w-full sm:w-64">
          <div
            role="progressbar"
            aria-label="Live check progress"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            className="h-2 rounded-full bg-surface-3 overflow-hidden"
          >
            <div className="h-full rounded-full bg-accent transition-[width] duration-[300ms] ease-out" style={{ width: `${pct}%` }} />
          </div>
          <p className="m-0 mt-1 text-meta text-ink-3 tabular-nums" aria-live="polite">
            {/* copy: pending bg-copy */}
            {progress.done} of {progress.total} checks done
          </p>
        </div>
      )}
    </div>
  )
}

export function RunBlockNotice() {
  const { lastBlockReason, clearBlockReason } = useCollection()
  if (!lastBlockReason) return null
  const b = describeBlock(lastBlockReason)
  return (
    <div role="status" className="mb-4 flex items-start justify-between gap-3 px-3 py-2.5 rounded-lg text-meta bg-warn-tint border border-warn">
      <div className="flex items-start gap-2 min-w-0">
        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-warn" aria-hidden="true" />
        <div className="min-w-0">
          <p className="m-0 font-semibold text-ink">{b.title}</p>
          <p className="m-0 text-ink-2">{b.body}</p>
          {b.action?.kind === 'link' && (
            <Link to={b.action.to} className="inline-block mt-1 text-accent-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 rounded">{b.action.label}</Link>
          )}
          {b.action?.kind === 'mailto' && (
            <a href={b.action.href} className="inline-block mt-1 text-accent-ink underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 rounded">{b.action.label}</a>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={clearBlockReason}
        aria-label="Dismiss"
        className="shrink-0 inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] rounded text-ink-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
