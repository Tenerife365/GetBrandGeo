import { useId } from 'react'
import type { Stability } from '../../lib/views/dashboardView'

const WORD: Record<Stability['state'], string> = { steady: 'Steady', moving: 'Moving', building: 'Too few weeks' }
const WEEK = ['3 weeks ago', '2 weeks ago', 'Last week', 'This week']

function line(s: Stability): string {
  if (s.measured === 0) return 'No full week of checks yet.'
  if (s.state === 'building') return `${s.measured} of 4 weeks can be compared.`
  return s.low === s.high ? `${s.low} in every measured week.` : `Between ${s.low} and ${s.high}, week by week.`
}

/** The score of the last four rolling weeks, beside the headline score. */
export default function StabilityStrip({ data }: { data: Stability | null }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="w-full lg:w-60 shrink-0 rounded-control border border-line bg-surface-2 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={id} className="m-0 text-meta font-semibold text-ink-2">4 week stability</h3>
        {data && <span className={`text-meta font-semibold ${data.state === 'steady' ? 'text-pos-ink' : data.state === 'moving' ? 'text-warn' : 'text-ink-3'}`}>{WORD[data.state]}</span>}
      </div>
      {data ? (
        <>
          <ol className="m-0 mt-3 p-0 list-none grid grid-cols-4 gap-2 items-end">
            {data.weeks.map((w, i) => (
              <li key={WEEK[i]} title={WEEK[i]} className="flex flex-col items-center gap-1">
                <span className="flex h-10 w-full items-end" aria-hidden="true">
                  {w.score === null
                    ? <span className="block h-full w-full rounded-badge border border-dashed border-line-2" />
                    : <span className="stability-bar block w-full rounded-badge" style={{ height: `${Math.max(8, w.score)}%` }} />}
                </span>
                <span className="text-meta text-ink tabular-nums">
                  <span className="sr-only">{WEEK[i]}: </span>
                  {w.score ?? <><span aria-hidden="true" className="text-ink-3">n/a</span><span className="sr-only">not measured</span></>}
                </span>
              </li>
            ))}
          </ol>
          <p className="m-0 mt-2 text-meta text-ink-2 tabular-nums">{line(data)}</p>
        </>
      ) : (
        <div className="mt-3 h-[84px] rounded-control bg-surface-3 animate-pulse motion-reduce:animate-none" aria-busy="true" />
      )}
      <p className="m-0 mt-1 text-meta text-ink-3">Single runs fluctuate. These weeks compare only the questions and engines they share, so they can differ from the score.</p>
    </section>
  )
}
