/**
 * AiTrendChart: one series, AI clicks per day, for the chosen search type. The
 * toggle changes this chart only. Overall clicks appear in the tooltip as a
 * given number; nothing is divided or summed here.
 */
import { useId, useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, SegmentedControl, type SegmentedOption } from '../ui'
import { useChartTheme, gridProps, axisProps } from '../../lib/chartTheme'
import { fmtClicks, fmtDate, fmtDateShort, type SearchTypeKey, type TrendPoint } from '../../lib/googleAiTypes'
import AiShareInfo from './AiShareInfo'

// copy: google-ai-reality-2026-12-16.md 2.4
const OPTIONS: SegmentedOption<SearchTypeKey>[] = [
  { value: 'all', label: 'All' },
  { value: 'web', label: 'Web' },
  { value: 'webMultimodal', label: 'Multimodal' },
  { value: 'discover', label: 'Discover' },
]
const SCOPE = 'This choice changes the chart only. The numbers above and the table do not change.'

function Tip({ active, payload, label, byDate, type }: {
  active?: boolean
  payload?: { value?: number }[]
  label?: string
  byDate: Map<string, TrendPoint>
  type: SearchTypeKey
}) {
  const t = useChartTheme()
  if (!active || !payload?.length || !label) return null
  const p = byDate.get(label)
  return (
    <div className="rounded-control border px-3 py-2 text-meta tabular-nums" style={{ background: t.tooltipSurface, borderColor: t.tooltipBorder, color: t.tooltipInk }}>
      <div className="font-semibold">{fmtDate(label)}</div>
      <div>AI clicks: {fmtClicks(Number(payload[0].value ?? 0))}</div>
      {p && <div>All Google clicks: {fmtClicks(p[type].overall_clicks)}</div>}
    </div>
  )
}

export default function AiTrendChart({ trend, defaultType = 'all' }: { trend: TrendPoint[]; defaultType?: SearchTypeKey }) {
  const [type, setType] = useState<SearchTypeKey>(defaultType)
  const t = useChartTheme()
  const gid = useId()
  const infoId = `${gid}-trend-info`

  const data = useMemo(() => trend.map(p => ({ date: p.date, clicks: p[type].gen_clicks })), [trend, type])
  const byDate = useMemo(() => new Map(trend.map(p => [p.date, p])), [trend])
  const thin = trend.length < 7
  const allZero = data.length > 0 && data.every(d => d.clicks === 0)
  const reduce = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const tickEvery = Math.max(0, Math.ceil(data.length / 6) - 1)
  const first = trend[0]?.date
  const last = trend[trend.length - 1]?.date

  return (
    <Card>
      <div className="relative flex flex-wrap items-center gap-x-2 gap-y-3">
        <h2 className="m-0 text-heading text-ink">AI clicks over time</h2>
        <AiShareInfo id={infoId} />
        <div className="w-full md:ml-auto md:w-auto">
          <SegmentedControl options={OPTIONS} value={type} onChange={setType} ariaLabel="Choose where the clicks came from" className="w-full md:w-auto" />
        </div>
      </div>
      <p className="m-0 mt-2 text-meta text-ink-3">{SCOPE}</p>
      <div className="mt-4">
        {thin ? (
          <p className="m-0 py-8 text-body text-ink-2">{`Only ${trend.length} ${trend.length === 1 ? 'day' : 'days'} of data so far. The chart appears after 7 synced days.`}</p>
        ) : allZero ? (
          <p className="m-0 py-8 text-body text-ink-2">Google reported no AI clicks in this period. Data is syncing normally.</p>
        ) : (
          <>
            <div
              role="img"
              aria-label={`Line chart of AI clicks per day from ${fmtDate(first)} to ${fmtDate(last)}. The same numbers are in the table below the chart.`}
              className="h-[200px] md:h-[220px] lg:h-[280px] w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id={`${gid}-fill`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" style={{ stopColor: 'rgb(var(--grad-mid) / 0.35)' }} />
                      <stop offset="100%" style={{ stopColor: 'rgb(var(--grad-mid) / 0)' }} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...gridProps(t)} />
                  <XAxis dataKey="date" {...axisProps(t)} interval={tickEvery} tickFormatter={(v: string) => fmtDateShort(v)} minTickGap={16} />
                  <YAxis {...axisProps(t)} allowDecimals={false} domain={[0, 'auto']} width={36} />
                  <Tooltip content={<Tip byDate={byDate} type={type} />} />
                  <Area
                    type="monotone"
                    dataKey="clicks"
                    stroke={t.you}
                    strokeWidth={2}
                    fill={`url(#${gid}-fill)`}
                    isAnimationActive={!reduce}
                    animationDuration={260}
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <table className="sr-only">
              <caption>AI clicks per day</caption>
              <thead><tr><th scope="col">Date</th><th scope="col">AI clicks</th></tr></thead>
              <tbody>
                {data.map(d => <tr key={d.date}><td>{fmtDate(d.date)}</td><td>{fmtClicks(d.clicks)}</td></tr>)}
              </tbody>
            </table>
          </>
        )}
      </div>
    </Card>
  )
}
