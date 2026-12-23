import { ENGINE_META, type EngineId } from '../../lib/planConfig'

/** Inside this row "Google" is clear from the pair, so the two pills can be short. */
const SHORT: Partial<Record<EngineId, string>> = { google_ai: 'Google AI Mode', ai_overview: 'AI Overviews' }

/**
 * Engine pill group: "All engines" plus one pill per active engine. A pure
 * view filter; the page applies it to rows it already holds. On a wide screen it
 * sits in Layout's filter bar beside the time window, so the pills are compact.
 */
export default function EngineFilter({
  engines, value, onChange,
}: {
  engines: EngineId[]
  value: string | null
  onChange: (id: string | null) => void
}) {
  if (engines.length < 2) return null
  const pill = (active: boolean) =>
    `inline-flex items-center gap-1.5 min-h-[44px] md:min-h-[28px] px-3 md:px-2.5 rounded-full border text-meta whitespace-nowrap transition-colors duration-[180ms] ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink ${
      active ? 'bg-accent-tint border-accent-ink text-accent-ink font-semibold' : 'bg-surface border-edge text-ink-2 hover:bg-surface-2 hover:text-ink'
    }`
  return (
    <div role="group" aria-label="Filter by AI engine" className="flex flex-wrap gap-2 md:gap-1.5">
      <button type="button" className={pill(value === null)} aria-pressed={value === null} onClick={() => onChange(null)}>
        All engines
      </button>
      {engines.map(id => {
        const meta = ENGINE_META[id]
        const on = value === id
        return (
          <button key={id} type="button" className={pill(on)} aria-pressed={on} onClick={() => onChange(on ? null : id)}>
            <span className="inline-block rounded-full shrink-0" style={{ width: 8, height: 8, backgroundColor: meta.chartColor }} aria-hidden="true" />
            {SHORT[id] ?? meta.label}
          </button>
        )
      })}
    </div>
  )
}
