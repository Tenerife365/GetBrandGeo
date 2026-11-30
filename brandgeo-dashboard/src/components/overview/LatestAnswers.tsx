import { ChevronRight } from 'lucide-react'
import { Badge, StatusGlyph } from '../ui'
import EngineChip from '../EngineChip'
import { ENGINE_META, type EngineId } from '../../lib/planConfig'
import { formatDate } from '../../lib/format'
import type { RecentEntry } from '../../lib/views/dashboardView'

export default function LatestAnswers({
  entries, loading, failed, onOpen,
}: {
  entries: RecentEntry[] | null
  loading: boolean
  failed: boolean
  onOpen: (entry: RecentEntry, trigger: HTMLElement) => void
}) {
  return (
    <section aria-labelledby="latest-answers-h" className="rounded-card border border-line bg-surface shadow-card p-4 md:p-5 min-w-0">
      <h2 id="latest-answers-h" className="m-0 text-heading text-ink">{/* copy: pending bg-copy */}Latest AI answers</h2>
      {loading ? (
        <div className="mt-3 space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map(i => <div key={i} className="h-14 rounded-control bg-surface-3 animate-pulse" />)}
        </div>
      ) : failed || entries === null ? (
        <p className="m-0 mt-3 text-body text-ink-3">{/* copy: pending bg-copy */}Latest answers could not be loaded.</p>
      ) : entries.length === 0 ? (
        <p className="m-0 mt-3 text-body text-ink-3">{/* copy: pending bg-copy */}No checks in this window yet.</p>
      ) : (
        <ul className="m-0 mt-3 p-0 list-none divide-y divide-line">
          {entries.map(r => (
            <li key={r.id}>
              <button
                type="button"
                onClick={e => onOpen(r, e.currentTarget)}
                className="w-full text-left flex items-center gap-3 min-h-[56px] py-2 px-1 rounded-control hover:bg-surface-2 transition-colors duration-[180ms] ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
              >
                {r.llm in ENGINE_META
                  ? <EngineChip id={r.llm as EngineId} interactive={false} />
                  : <Badge tone="neutral">{r.llm}</Badge>}
                <span className="flex-1 min-w-0">
                  <span className="block text-body text-ink truncate">{r.text ?? `Prompt #${r.prompt_id}`}</span>
                  <span className="block text-meta text-ink-3 tabular-nums">{formatDate(r.checked_at)}</span>
                </span>
                <Badge tone={r.brand_mentioned ? 'pos' : 'neutral'} glyph={r.brand_mentioned ? <StatusGlyph kind="pos" size={12} /> : undefined}>
                  {/* copy: pending bg-copy */}{r.brand_mentioned ? 'Named' : 'Not named'}
                </Badge>
                <ChevronRight size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
