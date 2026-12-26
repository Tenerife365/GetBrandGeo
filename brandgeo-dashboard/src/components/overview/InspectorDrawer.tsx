import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCheck, ChevronRight, Copy, X } from 'lucide-react'
import { Badge, Button, StatusGlyph, buttonClasses } from '../ui'
import AnswerSources from './AnswerSources'
import EngineChip from '../EngineChip'
import { readableSnippet } from '../../lib/answerText'
import { ENGINE_META, type EngineId } from '../../lib/planConfig'
import { formatDate } from '../../lib/format'
import { formatAvgPosition, rankedAnswers } from '../../lib/metrics'
import { pillarDrivers, pillarMeasured, type EngineDetail, type PillarKey, type RecentEntry } from '../../lib/views/dashboardView'
import type { AIResult } from '../../types'
import { NOT_MEASURED_LABEL, PILLAR_LABELS } from '../../lib/scoreLabels'
import { FIX_COPY } from '../../lib/aiVisibilityCopy'
import { answerFix, engineFix, pillarFix } from '../../lib/views/inspectorFix'
import type { FixPromptItem } from '../../lib/fixPrompt'
import { bandLabel, BAND_TONE } from './blockCopy'

export type DrawerTarget =
  | { kind: 'pillar'; key: PillarKey; value: number | null }
  | { kind: 'engine'; id: string }
  | { kind: 'answer'; entry: RecentEntry }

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

/** A snapshot answer in the shape the answer view reads. */
function toEntry(c: AIResult, text: string | null): RecentEntry {
  return {
    id: c.id, prompt_id: c.prompt_id, llm: c.llm, brand_mentioned: c.brand_mentioned, brand_position: c.brand_position,
    checked_at: c.checked_at, text, response_snippet: c.response_snippet,
    competitors_mentioned: c.competitors_mentioned ?? null, sentiment: c.sentiment,
  }
}

/** Copies the same agent-ready text Fix This gives, in one click. */
function CopyFix({ item, build, primary }: { item: FixPromptItem | null; build: (item: FixPromptItem) => string | null; primary?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const text = item ? build(item) : null
  useEffect(() => { setState('idle') }, [item?.id])
  useEffect(() => {
    if (state !== 'copied') return
    const t = window.setTimeout(() => setState('idle'), 2500)
    return () => window.clearTimeout(t)
  }, [state])
  if (!text) return null
  const copy = () => {
    if (!navigator.clipboard) { setState('failed'); return }
    navigator.clipboard.writeText(text).then(() => setState('copied'), () => setState('failed'))
  }
  return (
    <>
      <Button variant={primary ? 'primary' : 'secondary'} size="sm" onClick={copy}>
        {state === 'copied'
          ? <><CheckCheck size={14} aria-hidden="true" /> Copied</>
          : <><Copy size={14} aria-hidden="true" /> Copy fix prompt</>}
      </Button>
      <span role="status" className={state === 'failed' ? 'w-full text-meta text-neg' : 'sr-only'}>
        {state === 'copied' ? FIX_COPY.copiedAnnounce : state === 'failed' ? 'Your browser did not allow copying. Open Fix this on AI Visibility to copy the text.' : ''}
      </span>
    </>
  )
}

export default function InspectorDrawer({
  target, onClose, clientId, cells, engineDetail, promptText, buildFix, triggerRef,
}: {
  target: DrawerTarget | null
  onClose: () => void
  clientId: number | null
  cells: ReadonlyArray<AIResult>
  engineDetail: EngineDetail[]
  promptText: (id: number) => string | null
  /** The copyable text of a fix, or null when there is no evidence for one. */
  buildFix: (item: FixPromptItem) => string | null
  triggerRef: { current: HTMLElement | null }
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const open = target !== null
  // An answer opened from a list inside the panel. Back returns to that list.
  const [inner, setInner] = useState<RecentEntry | null>(null)
  const listAt = useRef<{ top: number; key: string | null }>({ top: 0, key: null })
  useEffect(() => { setInner(null) }, [target])
  const openInner = (c: AIResult, key: string) => {
    listAt.current = { top: scrollRef.current?.scrollTop ?? 0, key }
    setInner(toEntry(c, promptText(c.prompt_id)))
    requestAnimationFrame(() => { scrollRef.current?.scrollTo({ top: 0 }); panelRef.current?.querySelector<HTMLElement>('[data-back]')?.focus() })
  }
  const back = () => {
    setInner(null)
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: listAt.current.top })
      const row = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []).find(n => n.dataset.row === listAt.current.key)
      ;(row ?? closeRef.current)?.focus({ preventScroll: true })
    })
  }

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

  const outerTitle = target?.kind === 'pillar' ? PILLAR_LABELS[target.key].title
    : target?.kind === 'engine' ? (ENGINE_META[target.id as EngineId]?.label ?? target.id)
      : 'AI answer'
  const title = inner ? 'AI answer' : outerTitle

  // One stored answer in a list: opens it in place, the page behind never moves.
  const answerRow = (c: AIResult, i: number, showEngine: boolean) => {
    const key = `${c.prompt_id}-${c.llm}-${i}`
    return (
      <li key={key}>
        <button type="button" data-row={key} onClick={() => openInner(c, key)}
          className="w-full text-left flex items-start gap-3 min-h-[44px] py-2 px-1 rounded-control hover:bg-surface-2 transition-colors duration-[180ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink">
          {showEngine && (c.llm in ENGINE_META ? <EngineChip id={c.llm as EngineId} interactive={false} /> : <Badge tone="neutral">{c.llm}</Badge>)}
          <span className="flex-1 min-w-0">
            <span className="block text-body text-ink">{promptText(c.prompt_id) ?? `Prompt #${c.prompt_id}`}</span>
            <span className="block text-meta text-ink-3 tabular-nums">{formatDate(c.checked_at)}</span>
          </span>
          <ChevronRight size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
        </button>
      </li>
    )
  }

  const answerBody = (r: RecentEntry): ReactNode => {
    const comps = parseCompetitors(r.competitors_mentioned)
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {r.llm in ENGINE_META ? <EngineChip id={r.llm as EngineId} interactive={false} /> : <Badge tone="neutral">{r.llm}</Badge>}
          <Badge tone={r.brand_mentioned ? 'pos' : 'neutral'} glyph={r.brand_mentioned ? <StatusGlyph kind="pos" size={12} /> : undefined}>
            {r.brand_mentioned ? 'Named' : 'Not named'}
          </Badge>
          {r.brand_mentioned && r.brand_position != null && <Badge tone="accent">{`#${r.brand_position}`}</Badge>}
          <span className="text-meta text-ink-3 tabular-nums">{formatDate(r.checked_at)}</span>
        </div>
        <h3 className="m-0 mt-4 text-meta font-semibold text-ink-3">Prompt</h3>
        <p className="m-0 mt-1 text-body font-semibold text-ink">{r.text ?? `Prompt #${r.prompt_id}`}</p>
        <h3 className="m-0 mt-5 text-meta font-semibold text-ink-3">What the engine said</h3>
        {r.response_snippet
          ? <p className="m-0 mt-1 rounded-control border border-line bg-surface-2 p-3 text-body text-ink-2 whitespace-pre-wrap break-words">{readableSnippet(r.response_snippet)}</p>
          : <p className="m-0 mt-1 text-body text-ink-3">No stored text for this answer.</p>}
        {comps.length > 0 && (
          <>
            <h3 className="m-0 mt-5 text-meta font-semibold text-ink-3">Also named in this answer</h3>
            <ul className="m-0 mt-2 p-0 list-none flex flex-wrap gap-2">
              {comps.map(n => <li key={n} className="max-w-full"><Badge tone="neutral" className="!h-auto py-0.5 max-w-full !whitespace-normal break-words">{n}</Badge></li>)}
            </ul>
          </>
        )}
        <AnswerSources clientId={clientId} resultId={r.id} />
        <div className="mt-6 flex flex-wrap gap-2">
          <CopyFix item={answerFix(r, cells, engineDetail)} build={buildFix} primary />
          <Link to="/ai-visibility" className={buttonClasses('secondary', 'sm')}>View full page</Link>
        </div>
      </>
    )
  }

  const pillarBody = (key: PillarKey, value: number | null): ReactNode => {
    const measured = pillarMeasured(key, cells)
    const drivers = measured ? pillarDrivers(key, cells, 5) : []
    const fix = pillarFix(key, cells, engineDetail)
    return (
      <>
        <p className="m-0 text-heading text-ink tabular-nums">
          {measured && value !== null ? `${Math.round(value)}%` : NOT_MEASURED_LABEL}
        </p>
        <p className="m-0 mt-2 text-body text-ink-2">{PILLAR_LABELS[key].what}</p>
        <h3 className="m-0 mt-5 text-body font-semibold text-ink">{DRIVER_HEAD[key]}</h3>
        {drivers.length === 0 ? (
          <p className="m-0 mt-2 text-body text-ink-3">
            {measured ? 'No stored answers pull this down right now.' : 'There is nothing to list until this is measured.'}
          </p>
        ) : (
          <ul className="m-0 mt-2 p-0 list-none divide-y divide-line">{drivers.map((c, i) => answerRow(c, i, true))}</ul>
        )}
        {!fix && drivers.length > 0 && (
          <p className="m-0 mt-4 text-meta text-ink-3">No single fix stands out for this signal. Recommendations lists the next steps.</p>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <CopyFix item={fix} build={buildFix} primary />
          <Link to="/ai-visibility" className={buttonClasses('secondary', 'sm')}>View full page</Link>
          <Link to="/recommendations" className={buttonClasses('tertiary', 'sm')}>Recommendations</Link>
        </div>
      </>
    )
  }

  const engineBody = (id: string): ReactNode => {
    const e = engineDetail.find(x => x.id === id)
    if (!e) return <p className="m-0 text-body text-ink-3">No data for this engine.</p>
    const misses = cells
      .filter(c => c.llm === e.id && !c.brand_mentioned)
      .slice().sort((a, b) => b.checked_at.localeCompare(a.checked_at)).slice(0, 5)
    const pos = formatAvgPosition(e.avgPosition)
    const ranked = rankedAnswers(cells.filter(c => c.llm === e.id))
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {(e.band !== 'UNAVAILABLE' || !e.notice) && <Badge tone={BAND_TONE[e.band] ?? 'neutral'}>{bandLabel(e.band, e.mentioned)}</Badge>}
          {e.notice && <Badge tone={e.paused ? 'neutral' : 'warn'}>{e.notice.label}</Badge>}
          <span className="text-meta text-ink-3 tabular-nums">{e.checked} {e.checked === 1 ? 'answer' : 'answers'} checked</span>
        </div>
        {e.notice && <p className="m-0 mt-2 text-meta text-ink-3">{e.notice.note}</p>}
        <dl className="m-0 mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-control bg-surface-2 p-3">
            <dt className="text-meta text-ink-3">Named in</dt>
            <dd className="m-0 text-heading text-ink tabular-nums">{e.pct === null ? 'n/a' : `${e.pct}%`}</dd>
          </div>
          <div className="rounded-control bg-surface-2 p-3">
            <dt className="text-meta text-ink-3">Average position</dt>
            <dd className="m-0 text-heading text-ink tabular-nums">{pos ?? 'n/a'}</dd>
            {pos && <dd className="m-0 text-meta text-ink-3">from {ranked} ranked {ranked === 1 ? 'answer' : 'answers'}</dd>}
          </div>
        </dl>
        <h3 className="m-0 mt-5 text-body font-semibold text-ink">Answers that did not name your brand</h3>
        {misses.length === 0 ? (
          <p className="m-0 mt-2 text-body text-ink-3">None in the latest answers.</p>
        ) : (
          <ul className="m-0 mt-2 p-0 list-none divide-y divide-line">{misses.map((c, i) => answerRow(c, i, false))}</ul>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <CopyFix item={engineFix(e)} build={buildFix} primary />
          <Link to="/ai-visibility" className={buttonClasses('secondary', 'sm')}>View full page</Link>
        </div>
      </>
    )
  }

  if (!target || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div className="scrim scrim-in absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspector-title"
        className="absolute right-0 top-0 h-full w-full sm:w-[460px] sm:max-w-full bg-surface border-l border-line shadow-raised flex flex-col drawer-in focus:outline-none"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
          <div className="flex items-center gap-1 min-w-0">
            {inner && (
              <button type="button" data-back onClick={back} aria-label={`Back to ${outerTitle}`}
                className="-ml-2 shrink-0 inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-control text-ink-2 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink">
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
            )}
            <h2 id="inspector-title" className="m-0 text-heading text-ink truncate">{title}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            data-autofocus
            onClick={onClose}
            aria-label="Close details"
            className="shrink-0 inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-control text-ink-2 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain scrollbar-thin p-4">
          {inner ? answerBody(inner)
            : target.kind === 'pillar' ? pillarBody(target.key, target.value)
              : target.kind === 'engine' ? engineBody(target.id)
                : answerBody(target.entry)}
        </div>
      </div>
    </div>,
    document.body,
  )
}
