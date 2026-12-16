/**
 * QuadrantTable: "Pages to act on". Server order is AI impressions descending;
 * the filter, search and column sort here only reorder or hide rows the server
 * already sent. The table always covers the snapshot's 28 days, independent of
 * the time filter (labelled). Below 768 it is a card list.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, CircleDashed, Eye, Minus, type LucideIcon } from 'lucide-react'
import { Badge, Card, Chip, SkeletonTable, tableClasses, type BadgeTone } from '../ui'
import {
  fmtClicks, fmtDate, fmtImpressions, fmtShare, QUADRANT_KEYS,
  type QuadrantOrNone, type QuadrantPage, type Quadrants,
} from '../../lib/googleAiTypes'
import AiShareInfo from './AiShareInfo'

// copy: google-ai-reality-2026-12-16.md 2.5 and 2.6
export const QUADRANT_META: Record<QuadrantOrNone, { name: string; explain: string; tone: BadgeTone; icon: LucideIcon }> = {
  validated_winner: {
    name: 'Validated AI winner', tone: 'pos', icon: CheckCircle2,
    explain: "AI engines cite this page for your prompts, and Google's AI features send it clicks that are holding or growing. Action: keep it current and reuse its structure on weaker pages.",
  },
  zero_click_trap: {
    name: 'Zero click trap', tone: 'warn', icon: AlertTriangle,
    explain: "AI engines cite this page and Google's AI features show it often, but far fewer people click than on your other results. Action: add something an AI summary cannot give, such as a tool, a price or a next step.",
  },
  hidden_ai_demand: {
    name: 'Hidden AI demand', tone: 'accent', icon: Eye,
    explain: "Google's AI features already show or click through to this page, but none of your prompts track it. Action: add the suggested prompts so BrandGEO checks it.",
  },
  ai_visibility_gap: {
    name: 'AI visibility gap', tone: 'neutral', icon: CircleDashed,
    explain: "This page earns many clicks from regular Google results, but Google's AI features rarely show it. Action: add a clear, direct answer to the question the page covers.",
  },
  none: {
    name: 'No signal', tone: 'neutral', icon: Minus,
    explain: 'Not enough data in the last 28 days to place this page in a group.',
  },
}

export function QuadrantBadge({ q }: { q: QuadrantOrNone }) {
  const m = QUADRANT_META[q]
  const Icon = m.icon
  return <Badge tone={m.tone} glyph={<Icon size={12} aria-hidden="true" />}>{m.name}</Badge>
}

/** Middle truncation of a long path; the full text stays in title and the drawer. */
function mid(s: string, max = 56): string {
  return s.length <= max ? s : `${s.slice(0, 30)}\u2026${s.slice(s.length - 22)}`
}

type SortKey = 'gen_clicks' | 'gen_impressions' | 'gen_ctr' | 'ai_impression_share' | 'prompt_count'
type SortState = { key: SortKey; dir: 'desc' | 'asc' } | null

const PAGE_STEP = 25

export default function QuadrantTable({ quadrants, onOpen, loading = false }: {
  quadrants: Quadrants | null
  onOpen: (page: QuadrantPage, trigger: HTMLElement | null) => void
  loading?: boolean
}) {
  const [filter, setFilter] = useState<'all' | QuadrantOrNone>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortState>(null)
  const [shown, setShown] = useState(PAGE_STEP)
  const infoId = 'gar-quadrant-info'
  const seen = useRef(false)

  useEffect(() => { setShown(PAGE_STEP) }, [filter, query, sort])
  useEffect(() => { seen.current = true }, [])

  const rows = useMemo(() => {
    if (!quadrants) return []
    const q = query.trim().toLowerCase()
    let list = quadrants.pages.filter(p => (filter === 'all' || (p.quadrant ?? 'none') === filter) && (!q || p.page_norm.toLowerCase().includes(q)))
    if (sort) {
      const k = sort.key
      const sign = sort.dir === 'desc' ? -1 : 1
      list = list.slice().sort((a, b) => sign * (a.metrics[k] - b.metrics[k]))
    }
    return list
  }, [quadrants, filter, query, sort])

  const cycleSort = (key: SortKey) => setSort(s => (!s || s.key !== key ? { key, dir: 'desc' } : s.dir === 'desc' ? { key, dir: 'asc' } : null))

  const header = (
    <div className="relative flex flex-wrap items-center gap-x-2 gap-y-1">
      <h2 className="m-0 text-heading text-ink">Pages to act on</h2>
      <AiShareInfo id={infoId} />
    </div>
  )

  if (loading) {
    return (
      <section className="space-y-3">
        {header}
        <SkeletonTable rows={6} cols={7} />
      </section>
    )
  }

  const windowCaption = quadrants
    ? `Always covers the last 28 synced days, ending ${fmtDate(quadrants.as_of)}. It does not follow the time filter.`
    : null

  const th = (key: SortKey, label: string, extra = '') => {
    const active = sort?.key === key
    const aria = active ? (sort!.dir === 'desc' ? 'descending' : 'ascending') : 'none'
    return (
      <th scope="col" aria-sort={aria} className={`${tableClasses.thRight} ${extra}`}>
        <button type="button" onClick={() => cycleSort(key)} className="inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink rounded-badge">
          {label}
          {active && (sort!.dir === 'desc' ? <ArrowDown size={12} aria-hidden="true" /> : <ArrowUp size={12} aria-hidden="true" />)}
        </button>
      </th>
    )
  }

  let body: ReactNode
  if (!quadrants) {
    body = (
      <Card><p className="m-0 text-body text-ink-2">The first page groups appear after tonight&apos;s update. Check back tomorrow.</p></Card>
    )
  } else {
    const visible = rows.slice(0, shown)
    const open = (p: QuadrantPage, el: HTMLElement | null) => onOpen(p, el)
    body = (
      <>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="group" aria-label="Filter pages by group" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1 md:flex-wrap md:overflow-visible">
            <Chip selected={filter === 'all'} count={quadrants.total_pages} onClick={() => setFilter('all')}>All pages</Chip>
            {QUADRANT_KEYS.map(k => {
              const Icon = QUADRANT_META[k].icon
              return (
                <Chip key={k} selected={filter === k} count={quadrants.counts[k]} onClick={() => setFilter(k)}>
                  <span className="inline-flex items-center gap-1">{filter !== k && <Icon size={12} aria-hidden="true" />}{QUADRANT_META[k].name}</span>
                </Chip>
              )
            })}
            <Chip selected={filter === 'none'} count={quadrants.counts.none} onClick={() => setFilter('none')}>
              <span className="inline-flex items-center gap-1">{filter !== 'none' && <Minus size={12} aria-hidden="true" />}No signal</span>
            </Chip>
          </div>
          <label className="block md:w-64">
            <span className="sr-only">Search pages</span>
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search pages"
              className="h-10 w-full rounded-control border border-edge bg-surface-2 px-3 text-body text-ink placeholder:text-ink-3 hover:border-line-2 transition-colors duration-[180ms]"
            />
          </label>
        </div>

        {rows.length === 0 ? (
          <Card><p className="m-0 text-body text-ink-2">No pages in this group right now. Pick another group or clear the search.</p></Card>
        ) : (
          <>
            <div className={`${tableClasses.wrap} hidden md:block`}>
              <table className={tableClasses.table}>
                <thead>
                  <tr>
                    <th scope="col" className={tableClasses.th}>Page</th>
                    <th scope="col" className={tableClasses.th}>Group</th>
                    {th('gen_clicks', 'AI clicks')}
                    {th('gen_impressions', 'AI impressions')}
                    {th('gen_ctr', 'AI click rate')}
                    {th('ai_impression_share', 'AI share of impressions', 'hidden lg:table-cell')}
                    {th('prompt_count', 'Prompts', 'hidden lg:table-cell')}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p, i) => (
                    <tr
                      key={p.page_norm}
                      className={`${tableClasses.tr} cursor-pointer h-12 ${i < 8 ? 'reveal-row' : ''}`}
                      style={{ ['--i' as string]: i } as React.CSSProperties}
                      onClick={e => open(p, e.currentTarget.querySelector('button'))}
                    >
                      <td className={`${tableClasses.td} max-w-[260px]`}>
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          title={p.page_norm}
                          onClick={e => { e.stopPropagation(); open(p, e.currentTarget) }}
                          className="block w-full text-left truncate rounded-badge text-ink hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
                        >
                          {mid(p.page_norm)}
                        </button>
                      </td>
                      <td className={tableClasses.td}><QuadrantBadge q={p.quadrant ?? 'none'} /></td>
                      <td className={tableClasses.tdRight}>{fmtClicks(p.metrics.gen_clicks)}</td>
                      <td className={tableClasses.tdRight}>{fmtImpressions(p.metrics.gen_impressions)}</td>
                      <td className={tableClasses.tdRight}>{fmtShare(p.metrics.gen_ctr, p.metrics.gen_impressions > 0)}</td>
                      <td className={`${tableClasses.tdRight} hidden lg:table-cell`}>{fmtShare(p.metrics.ai_impression_share, p.metrics.overall_impressions > 0)}</td>
                      <td className={`${tableClasses.tdRight} hidden lg:table-cell`}>{p.metrics.prompt_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="m-0 list-none space-y-2 p-0 md:hidden">
              {visible.map(p => (
                <li key={p.page_norm}>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={e => open(p, e.currentTarget)}
                    className="block w-full min-h-[64px] rounded-card border border-line bg-surface p-4 text-left shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
                  >
                    <span className="block break-all text-body text-ink line-clamp-2">{p.page_norm}</span>
                    <span className="mt-2 block"><QuadrantBadge q={p.quadrant ?? 'none'} /></span>
                    <span className="mt-2 flex gap-4 text-meta text-ink-2 tabular-nums">
                      <span>AI clicks {fmtClicks(p.metrics.gen_clicks)}</span>
                      <span>AI click rate {fmtShare(p.metrics.gen_ctr, p.metrics.gen_impressions > 0)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {rows.length > shown && (
              <div className="flex justify-center">
                <button type="button" onClick={() => setShown(n => n + PAGE_STEP)} className="inline-flex h-10 items-center rounded-control border border-edge bg-surface-2 px-3.5 text-body text-ink hover:bg-surface-3 max-md:min-h-[44px]">
                  Show 25 more
                </button>
              </div>
            )}
          </>
        )}
      </>
    )
  }

  return (
    <section className="space-y-3">
      {header}
      {windowCaption && <p className="m-0 text-meta text-ink-3">{windowCaption}</p>}
      {quadrants?.truncated && (
        <p className="m-0 text-meta text-ink-3">{`Showing the ${quadrants.pages.length} pages with the most AI impressions, out of ${quadrants.total_pages}.`}</p>
      )}
      {body}
      <p className="m-0 text-meta text-ink-3">No search queries are shown. Google does not provide them for AI data.</p>
    </section>
  )
}
