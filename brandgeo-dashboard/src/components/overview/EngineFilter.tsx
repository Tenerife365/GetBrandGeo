import { ENGINE_META, type EngineId } from '../../lib/planConfig'

/**
 * Engine pill group: "All engines" plus one pill per active engine. A pure
 * view filter; the page applies it to rows it already holds.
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
    `inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[32px] px-3 rounded-badge border text-meta transition-colors duration-[180ms] ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${
      active ? 'bg-accent-tint border-accent-ink text-accent-ink font-semibold' : 'bg-surface border-edge text-ink-2 hover:bg-surface-2'
    }`
  return (
    // copy: pending bg-copy
    <div role="group" aria-label="Filter by AI engine" className="flex flex-wrap gap-2">
      <button type="button" className={pill(value === null)} aria-pressed={value === null} onClick={() => onChange(null)}>
        {/* copy: pending bg-copy */}All engines
      </button>
      {engines.map(id => {
        const meta = ENGINE_META[id]
        const on = value === id
        return (
          <button key={id} type="button" className={pill(on)} aria-pressed={on} onClick={() => onChange(on ? null : id)}>
            <span className="inline-block rounded-full shrink-0" style={{ width: 8, height: 8, backgroundColor: meta.chartColor }} aria-hidden="true" />
            {meta.label}
          </button>
        )
      })}
    </div>
  )
}
