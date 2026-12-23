import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Search, Building2, MapPin, CornerDownLeft, Lock, ArrowRight, Zap } from 'lucide-react'
import {
  buildPaletteSections, groupCounts, wrapIndex,
  type PaletteWorkspace, type PaletteLocation, type PaletteRoute, type PaletteAction, type PaletteOption, type WorkspaceGroupKey,
} from '../lib/commandPalette'

// Command palette. Loaded lazily by Layout after the first open, inside its own
// error boundary. Imports nothing from `motion`. Everything it may show is passed
// in by Layout (the same lists the sidebar and the brand switcher already use),
// so it cannot widen what any login can see or reach.
//
// WAI-ARIA 1.2 combobox: the input owns focus, the listbox is only referenced
// through aria-activedescendant. The active option is kept in view by setting
// scrollTop on the list, never scrollIntoView (it scrolls the app shell).

const GROUP_ORDER: WorkspaceGroupKey[] = ['active', 'free', 'test', 'research', 'archived']
const GROUP_LABEL: Record<WorkspaceGroupKey, string> = {
  active: 'Active', free: 'Free', test: 'Test', research: 'Research', archived: 'Archived',
}

export interface CommandPaletteProps {
  open:          boolean
  onClose:       () => void
  workspaces:    PaletteWorkspace[]
  /** Group chips are an admin tool; a single list is enough for an agency login. */
  showGroupChips: boolean
  routes:        PaletteRoute[]
  actions:       PaletteAction[]
  activeId:      number | null
  /** Locations of the open workspace; empty when it has only one. */
  locations:     PaletteLocation[]
  onSelectWorkspace: (id: number) => void
  onSelectLocation:  (id: number | null) => void
  onNavigate:    (to: string) => void
  onAction:      (actionId: string) => void
}

export default function CommandPalette(p: CommandPaletteProps) {
  const { open, onClose } = p
  const uid = useId()
  const listId = `${uid}-list`
  const [query, setQuery] = useState('')
  const [groupFilter, setGroupFilter] = useState<WorkspaceGroupKey | null>(null)
  const [idx, setIdx] = useState(0)
  const dialogRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  // Remember what opened it, focus the field, and hand focus back on close.
  useEffect(() => {
    if (!open) return
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setQuery(''); setGroupFilter(null); setIdx(0)
    const t = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => {
      window.clearTimeout(t)
      const el = openerRef.current
      openerRef.current = null
      if (el && document.contains(el)) el.focus()
    }
  }, [open])

  const sections = useMemo(
    () => buildPaletteSections({ workspaces: p.workspaces, routes: p.routes, actions: p.actions, locations: p.locations, activeId: p.activeId, query, groupFilter }),
    [p.workspaces, p.routes, p.actions, p.locations, p.activeId, query, groupFilter],
  )
  const flat = sections.flat
  const chips = useMemo(() => groupCounts(p.workspaces, GROUP_ORDER), [p.workspaces])

  // Keep the index inside the list when filtering shrinks it.
  useEffect(() => { setIdx(i => (i >= flat.length ? 0 : i)) }, [flat.length])

  // Active option in view: scrollTop on the list only.
  useEffect(() => {
    const list = listRef.current
    if (!open || !list) return
    const el = list.querySelector<HTMLElement>('[data-active="true"]')
    if (!el) return
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight
  }, [open, idx, flat])

  if (!open) return null

  const optId = (o: PaletteOption) => `${uid}-opt-${o.key}`
  const choose = (o: PaletteOption | undefined) => {
    if (!o) return
    if (o.kind === 'workspace') p.onSelectWorkspace(o.id)
    else if (o.kind === 'location') p.onSelectLocation(o.id)
    else if (o.kind === 'route') p.onNavigate(o.to)
    else p.onAction(o.actionId)
    onClose()
  }

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      // Close the palette only; do not let the Layout handler close the drawer too.
      e.preventDefault()
      e.nativeEvent.stopPropagation()
      onClose()
      return
    }
    if (e.key === 'Tab') {
      // Focus trap: cycle through the controls inside the dialog.
      const nodes = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('input, button:not([disabled])') ?? [])
      if (nodes.length === 0) return
      const cur = nodes.indexOf(document.activeElement as HTMLElement)
      const next = e.shiftKey ? (cur <= 0 ? nodes.length - 1 : cur - 1) : (cur === nodes.length - 1 ? 0 : cur + 1)
      e.preventDefault()
      nodes[next].focus()
      return
    }
    if (document.activeElement !== inputRef.current) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => wrapIndex(i + 1, flat.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => wrapIndex(i - 1, flat.length)) }
    else if (e.key === 'Home') { e.preventDefault(); setIdx(0) }
    else if (e.key === 'End') { e.preventDefault(); setIdx(Math.max(0, flat.length - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); choose(flat[idx]) }
  }

  const renderGroup = (title: string, items: PaletteOption[]) => {
    if (items.length === 0) return null
    const headId = `${uid}-h-${title.replace(/\s+/g, '-')}`
    return (
      <div role="group" aria-labelledby={headId} key={title}>
        <div id={headId} className="label-caps px-3 pt-3 pb-1">{title}</div>
        {items.map(o => {
          const i = flat.indexOf(o)
          const active = i === idx
          return (
            <div
              key={o.key}
              id={optId(o)}
              role="option"
              aria-selected={active}
              data-active={active ? 'true' : undefined}
              onMouseMove={() => { if (!active) setIdx(i) }}
              onClick={() => choose(o)}
              className={`flex items-center gap-2.5 px-3 min-h-[44px] sm:min-h-[36px] text-base sm:text-sm cursor-pointer ${active ? 'bg-surface-2 text-ink' : 'text-ink-2'}`}
            >
              {o.kind === 'workspace' && <Building2 size={14} className="flex-shrink-0 text-ink-3" aria-hidden="true" />}
              {o.kind === 'location' && <MapPin size={14} className="flex-shrink-0 text-ink-3" aria-hidden="true" />}
              {o.kind === 'route' && (o.locked ? <Lock size={13} className="flex-shrink-0 text-ink-3" aria-hidden="true" /> : <ArrowRight size={14} className="flex-shrink-0 text-ink-3" aria-hidden="true" />)}
              {o.kind === 'action' && <Zap size={14} className="flex-shrink-0 text-ink-3" aria-hidden="true" />}
              <span className="flex-1 min-w-0 truncate">{o.label}</span>
              {(o.kind === 'workspace' || o.kind === 'location') && o.current && <span className="text-meta text-accent-ink flex-shrink-0">Current</span>}
              <span className="text-meta text-ink-3 flex-shrink-0">{o.hint}</span>
              {active && <CornerDownLeft size={12} className="hidden sm:block flex-shrink-0 text-ink-3" aria-hidden="true" />}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[70]" onKeyDown={onKeyDown}>
      <div className="scrim absolute inset-0" onMouseDown={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette" /* copy: pending bg-copy */
        className="absolute inset-0 sm:inset-auto sm:top-[12vh] sm:left-1/2 sm:-translate-x-1/2 sm:w-[560px] sm:max-h-[70vh] flex flex-col bg-surface sm:border sm:border-line-2 sm:rounded-card sm:shadow-raised overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-3 border-b border-line min-h-[52px]">
          <Search size={16} className="text-ink-3 flex-shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={flat[idx] ? optId(flat[idx]) : undefined}
            aria-label="Search workspaces, locations and pages" /* copy: pending bg-copy */
            placeholder="Search workspaces, locations and pages" /* copy: pending bg-copy */
            value={query}
            onChange={e => { setQuery(e.target.value); setIdx(0) }}
            autoComplete="off"
            spellCheck={false}
            className="flex-1 min-w-0 bg-transparent text-base sm:text-sm text-ink placeholder:text-ink-3 outline-none h-11"
          />
          <button type="button" onClick={onClose} className="sm:hidden text-sm text-ink-2 px-2 min-h-[44px]">Close</button>
        </div>

        {p.showGroupChips && chips.length > 1 && (
          <div className="flex flex-wrap gap-1.5 px-3 py-2 border-b border-line" role="group" aria-label="Filter workspaces by group" /* copy: pending bg-copy */>
            <button
              type="button"
              aria-pressed={groupFilter === null}
              onClick={() => { setGroupFilter(null); setIdx(0) }}
              className={`px-2.5 min-h-[36px] sm:min-h-[28px] rounded-badge text-meta font-medium border ${groupFilter === null ? 'bg-accent-tint text-accent-ink border-accent-ink/40' : 'text-ink-2 border-transparent hover:bg-surface-2'}`}
            >All</button>
            {chips.map(c => (
              <button
                key={c.key}
                type="button"
                aria-pressed={groupFilter === c.key}
                onClick={() => { setGroupFilter(groupFilter === c.key ? null : c.key); setIdx(0) }}
                className={`px-2.5 min-h-[36px] sm:min-h-[28px] rounded-badge text-meta font-medium border ${groupFilter === c.key ? 'bg-accent-tint text-accent-ink border-accent-ink/40' : 'text-ink-2 border-transparent hover:bg-surface-2'}`}
              >{GROUP_LABEL[c.key]} <span className="opacity-60">{c.count}</span></button>
            ))}
          </div>
        )}

        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Results" /* copy: pending bg-copy */
          className="relative flex-1 overflow-y-auto pb-2"
        >
          {renderGroup('Workspaces', sections.workspaces)}
          {renderGroup('Locations', sections.locations)}
          {renderGroup('Go to', sections.routes)}
          {renderGroup('Actions', sections.actions)}
          {flat.length === 0 && (
            <div className="px-3 py-6 text-sm text-ink-3" role="presentation">No match</div>
          )}
        </div>
      </div>
    </div>
  )
}
