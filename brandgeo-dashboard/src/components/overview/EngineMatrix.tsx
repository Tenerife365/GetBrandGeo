import { ChevronRight } from 'lucide-react'
import EngineChip from '../EngineChip'
import { Badge } from '../ui'
import { ENGINE_META, type EngineId } from '../../lib/planConfig'
import { formatAvgPosition } from '../../lib/metrics'
import type { EngineDetail } from '../../lib/views/dashboardView'
import { BAND_LABEL, bandLabel } from './blockCopy'

const SENT_DOT: Record<string, string> = { positive: 'bg-pos', neutral: 'bg-ink-3', negative: 'bg-neg' }
const SENT_WORD: Record<string, string> = { positive: 'Mostly positive', neutral: 'Mostly neutral', negative: 'Mostly negative' }

export default function EngineMatrix({
  engines, onOpen,
}: {
  engines: EngineDetail[]
  onOpen: (engineId: string, trigger: HTMLElement) => void
}) {
  return (
    <section aria-labelledby="engine-matrix-h" className="rounded-card border border-line bg-surface shadow-card p-4 md:p-5 min-w-0">
      <h2 id="engine-matrix-h" className="m-0 text-heading text-ink">{/* copy: pending bg-copy */}AI engine visibility</h2>
      {engines.length === 0 ? (
        <p className="m-0 mt-3 text-body text-ink-3">{/* copy: pending bg-copy */}No engines are active on this plan yet.</p>
      ) : (
        <>
        <div className="mt-3 flex items-center gap-3 px-1 pb-2 border-b border-line text-meta text-ink-3" aria-hidden="true">
          <span className="w-[5.5rem] sm:w-28 shrink-0">Engine</span>
          <span className="flex-1 min-w-0">Named in</span>
          <span className="w-12 shrink-0 text-right">Position</span>
          <span className="w-8 shrink-0 text-center">Tone</span>
          <span className="w-4 shrink-0" />
        </div>
        <ul className="m-0 p-0 list-none divide-y divide-line">
          {engines.map(e => {
            const pos = formatAvgPosition(e.avgPosition)
            const known = e.id in ENGINE_META
            const measured = e.pct !== null
            // The newest check left questions unanswered: the row says so without
            // naming a cause. The bar is greyed only when no question got an answer.
            return (
              <li key={e.id} title={e.notice?.note}>
                <button
                  type="button"
                  onClick={ev => onOpen(e.id, ev.currentTarget)}
                  aria-label={`${e.label}: ${measured ? e.pct + ' percent named' : 'not measured yet'}${e.notice ? `, ${e.notice.label}` : measured ? ', answering' : ''}. Open details`}
                  className="w-full text-left flex items-center gap-3 min-h-[56px] py-2.5 px-1 rounded-control hover:bg-surface-2 transition-colors duration-[180ms] ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                >
                  <span className="w-[5.5rem] sm:w-28 shrink-0">
                    {known ? <EngineChip id={e.id as EngineId} interactive={false} /> : <Badge tone="neutral">{e.label}</Badge>}
                  </span>
                  <span className="flex-1 min-w-0">
                    {measured ? (
                      <>
                        <span className={`block h-2 rounded-full bg-surface-3 overflow-hidden${e.paused ? ' opacity-50' : ''}`} aria-hidden="true">
                          <span className="block h-full rounded-full" style={{ width: `${e.pct}%`, backgroundColor: e.color }} />
                        </span>
                        <span className="mt-1 block text-meta text-ink-3 tabular-nums">
                          {e.pct}%{BAND_LABEL[e.band] && !e.paused && <span className="hidden sm:inline">, {bandLabel(e.band, e.mentioned).toLowerCase()}</span>}
                        </span>
                      </>
                    ) : (
                      !e.notice && <span className="text-meta text-ink-3">{/* copy: pending bg-copy */}Not measured yet</span>
                    )}
                    {measured && !e.notice && (
                      <span className="mt-0.5 inline-flex items-center gap-1.5 text-meta text-ink-2">
                        <span className="inline-block h-1.5 w-1.5 rounded-full bg-pos" aria-hidden="true" />Answering
                      </span>
                    )}
                    {e.notice && <Badge tone={e.paused ? 'neutral' : 'warn'} className="mt-1 !h-auto min-h-5 py-0.5 !whitespace-normal">{e.notice.label}</Badge>}
                  </span>
                  <span className="shrink-0 text-meta text-ink-2 tabular-nums w-12 text-right" title="Average position when named">
                    {pos ?? <span className="text-ink-3">n/a</span>}
                  </span>
                  <span className="shrink-0 w-8 flex justify-center">
                    {e.sentiment ? (
                      <span className={`inline-block rounded-full ${SENT_DOT[e.sentiment]}`} style={{ width: 10, height: 10 }} role="img" aria-label={SENT_WORD[e.sentiment]} title={SENT_WORD[e.sentiment]} />
                    ) : (
                      <span className="sr-only">No sentiment yet</span>
                    )}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
        </>
      )}
    </section>
  )
}
