import { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { Badge, StatusGlyph, buttonClasses } from '../ui'
import EngineChip from '../EngineChip'
import { ENGINE_META, type EngineId } from '../../lib/planConfig'
import { formatDate } from '../../lib/format'
import { formatAvgPosition } from '../../lib/metrics'
import { pillarDrivers, pillarMeasured, type EngineDetail, type PillarKey, type RecentEntry } from '../../lib/views/dashboardView'
import type { AIResult } from '../../types'
import { BAND_LABEL, BAND_TONE, PAUSED_LABEL, PAUSED_NOTE } from './blockCopy'

export type DrawerTarget =
  | { kind: 'pillar'; key: PillarKey; value: number | null }
  | { kind: 'engine'; id: string }
  | { kind: 'answer'; entry: RecentEntry }

// copy: pending bg-copy (every pillar line below)
const PILLAR_COPY: Record<PillarKey, { title: string; what: string }> = {
  recognition: { title: 'Recognition', what: 'How often an AI answer names your brand at all, across the latest answer to each prompt on each engine.' },
  knowledge: { title: 'Knowledge', what: 'How high your brand sits when an answer names it. It needs at least one answer that gives a ranked position.' },
  sentiment: { title: 'Sentiment', what: 'The tone of the answers that name your brand. It needs at least one answer that names you.' },
  accuracy: { title: 'Accuracy', what: 'How well the answers that name your brand describe it. It needs at least one answer that names you.' },
  reach: { title: 'Reach', what: 'How many of your active engines name your brand at least once.' },
  consistency: { title: 'Consistency', what: 'How evenly your brand is named across prompts, rather than on a few only.' },
}

const DRIVER_HEAD: Record<PillarKey, string> = {
  recognition: 'Answers that did not name your brand',
  consistency: 'Answers that did not name your brand',
  reach: 'Answers from engines that never named your brand',
  knowledge: 'Answers that named you below third',
  accuracy: 'Answers that named you below third',
  sentiment: 'Answers that named you without a positive tone',
}

function parseCompetitors(raw: string | null | undefined): string[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    if (!Array.isArray(v)) return []
    return v
      .map(x => (x && typeof x === 'object' && typeof (x as { name?: unknown }).name === 'string' ? (x as { name: string }).name : null))
      .filter((n): n is string => !!n)
      .slice(0, 8)
  } catch {
    return []
  }
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'

export default function InspectorDrawer({
  target, onClose, cells, engineDetail, promptText, triggerRef,
}: {
  target: DrawerTarget | null
  onClose: () => void
  cells: ReadonlyArray<AIResult>
  engineDetail: EngineDetail[]
  promptText: (id: number) => string | null
  triggerRef: { current: HTMLElement | null }
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const open = target !== null

  // Scroll lock on the app shell scroller (<main>) and body; focus in, focus back.
  useEffect(() => {
    if (!open) return
    const main = document.querySelector('main') as HTMLElement | null
    const prevMain = main?.style.overflow ?? ''
    const prevBody = document.body.style.overflow
    if (main) main.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    const trigger = triggerRef.current
    const raf = requestAnimationFrame(() => {
      const first = panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')
      first?.focus()
    })
    return () => {
      cancelAnimationFrame(raf)
      if (main) main.style.overflow = prevMain
      document.body.style.overflow = prevBody
      if (trigger && document.contains(trigger)) trigger.focus()
    }
  }, [open, triggerRef])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
    if (e.key !== 'Tab') return
    const nodes = panelRef.current ? Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)) : []
    if (nodes.length === 0) return
    const first = nodes[0], last = nodes[nodes.length - 1]
    const active = document.activeElement
    if (e.shiftKey && active === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus() }
  }

  const title = target?.kind === 'pillar' ? PILLAR_COPY[target.key].title
    : target?.kind === 'engine' ? (ENGINE_META[target.id as EngineId]?.label ?? target.id)
      : 'AI answer'

  const body = useMemo(() => {
    if (!target) return null
    if (target.kind === 'pillar') {
      const copy = PILLAR_COPY[target.key]
      const measured = pillarMeasured(target.key, cells)
      const drivers = measured ? pillarDrivers(target.key, cells, 5) : []
      return (
        <>
          <p className="m-0 text-heading text-ink tabular-nums">
            {measured && target.value !== null ? `${Math.round(target.value)}%` : 'Not measured yet'}
          </p>
          <p className="m-0 mt-2 text-body text-ink-2">{copy.what}</p>
          <h3 className="m-0 mt-5 text-body font-semibold text-ink">{DRIVER_HEAD[target.key]}</h3>
          {drivers.length === 0 ? (
            <p className="m-0 mt-2 text-body text-ink-3">
              {measured ? 'No stored answers pull this down right now.' : 'There is nothing to list until this is measured.'}
            </p>
          ) : (
            <ul className="m-0 mt-2 p-0 list-none divide-y divide-line">
              {drivers.map((c, i) => (
                <li key={`${c.prompt_id}-${c.llm}-${i}`} className="py-2 flex items-start gap-3">
                  {c.llm in ENGINE_META ? <EngineChip id={c.llm as EngineId} interactive={false} /> : <Badge tone="neutral">{c.llm}</Badge>}
                  <span className="min-w-0">
                    <span className="block text-body text-ink">{promptText(c.prompt_id) ?? `Prompt #${c.prompt_id}`}</span>
                    <span className="block text-meta text-ink-3 tabular-nums">{formatDate(c.checked_at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/ai-visibility" className={buttonClasses('secondary', 'sm')}>Open Fix this</Link>
            <Link to="/recommendations" className={buttonClasses('tertiary', 'sm')}>Recommendations</Link>
          </div>
        </>
      )
    }
    if (target.kind === 'engine') {
      const e = engineDetail.find(x => x.id === target.id)
      if (!e) return <p className="m-0 text-body text-ink-3">No data for this engine.</p>
      const misses = cells
        .filter(c => c.llm === e.id && !c.brand_mentioned)
        .slice().sort((a, b) => b.checked_at.localeCompare(a.checked_at)).slice(0, 5)
      const pos = formatAvgPosition(e.avgPosition)
      return (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={BAND_TONE[e.band] ?? 'neutral'}>{BAND_LABEL[e.band] ?? e.band}</Badge>
            {e.paused && e.band !== 'UNAVAILABLE' && <Badge tone="neutral">{PAUSED_LABEL}</Badge>}
            <span className="text-meta text-ink-3 tabular-nums">{e.checked} {e.checked === 1 ? 'answer' : 'answers'} checked</span>
          </div>
          {e.paused && <p className="m-0 mt-2 text-meta text-ink-3">{PAUSED_NOTE}</p>}
          <dl className="m-0 mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-control bg-surface-2 p-3">
              <dt className="text-meta text-ink-3">Named in</dt>
              <dd className="m-0 text-heading text-ink tabular-nums">{e.pct === null ? 'n/a' : `${e.pct}%`}</dd>
            </div>
            <div className="rounded-control bg-surface-2 p-3">
              <dt className="text-meta text-ink-3">Average position</dt>
              <dd className="m-0 text-heading text-ink tabular-nums">{pos ?? 'n/a'}</dd>
            </div>
          </dl>
          <h3 className="m-0 mt-5 text-body font-semibold text-ink">Answers that did not name your brand</h3>
          {misses.length === 0 ? (
            <p className="m-0 mt-2 text-body text-ink-3">None in the latest answers.</p>
          ) : (
            <ul className="m-0 mt-2 p-0 list-none divide-y divide-line">
              {misses.map((c, i) => (
                <li key={`${c.prompt_id}-${i}`} className="py-2">
                  <span className="block text-body text-ink">{promptText(c.prompt_id) ?? `Prompt #${c.prompt_id}`}</span>
                  <span className="block text-meta text-ink-3 tabular-nums">{formatDate(c.checked_at)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/ai-visibility" className={buttonClasses('secondary', 'sm')}>Open AI Visibility</Link>
            <Link to="/prompts" className={buttonClasses('tertiary', 'sm')}>Prompts</Link>
          </div>
        </>
      )
    }
    const r = target.entry
    const comps = parseCompetitors(r.competitors_mentioned)
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {r.llm in ENGINE_META ? <EngineChip id={r.llm as EngineId} interactive={false} /> : <Badge tone="neutral">{r.llm}</Badge>}
          <Badge tone={r.brand_mentioned ? 'pos' : 'neutral'} glyph={r.brand_mentioned ? <StatusGlyph kind="pos" size={12} /> : undefined}>
            {r.brand_mentioned ? 'Named' : 'Not named'}
          </Badge>
          {r.brand_mentioned && r.brand_position != null && <Badge tone="accent">{`#${r.brand_position}`}</Badge>}
        </div>
        <p className="m-0 mt-3 text-body font-semibold text-ink">{r.text ?? `Prompt #${r.prompt_id}`}</p>
        <p className="m-0 text-meta text-ink-3 tabular-nums">{formatDate(r.checked_at)}</p>
        <h3 className="m-0 mt-5 text-body font-semibold text-ink">What the engine said</h3>
        {r.response_snippet
          ? <p className="m-0 mt-2 text-body text-ink-2 whitespace-pre-wrap break-words">{r.response_snippet}</p>
          : <p className="m-0 mt-2 text-body text-ink-3">No stored text for this answer.</p>}
        {comps.length > 0 && (
          <>
            <h3 className="m-0 mt-5 text-body font-semibold text-ink">Also named in this answer</h3>
            <ul className="m-0 mt-2 p-0 list-none flex flex-wrap gap-2">
              {comps.map(n => <li key={n}><Badge tone="neutral">{n}</Badge></li>)}
            </ul>
          </>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/ai-visibility" className={buttonClasses('secondary', 'sm')}>Open AI Visibility</Link>
          <Link to="/recommendations" className={buttonClasses('tertiary', 'sm')}>Recommendations</Link>
        </div>
      </>
    )
  }, [target, cells, engineDetail, promptText])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div className="scrim absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspector-title"
        className="absolute right-0 top-0 h-full w-full sm:w-[420px] sm:max-w-full bg-surface border-l border-line shadow-card flex flex-col"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
          <h2 id="inspector-title" className="m-0 text-heading text-ink truncate">{title}</h2>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            aria-label="Close details"
            className="shrink-0 inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-control text-ink-2 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4">{body}</div>
      </div>
    </div>,
    document.body,
  )
}
