// Pure option building for the command palette. No React, no imports beyond the
// search helper, so node tests can load it through the type-stripping require.
// The palette never decides who may see what: Layout passes in exactly the
// workspaces this login can already switch to and exactly the routes its own
// sidebar shows. This file only filters and orders them.
import { filterComboboxOptions } from './comboboxFilter'

export type WorkspaceGroupKey = 'active' | 'free' | 'test' | 'research' | 'archived'

export interface PaletteWorkspace {
  id:         number
  name:       string
  group:      WorkspaceGroupKey
  /** Admin grouping. Empty for an agency login, which then sees the market. */
  groupLabel: string
  website?:   string | null
  /** The workspace's own market, so typing a country finds it. */
  market?:    string | null
}

/** A location of the open workspace. `id` null means all of them. */
export interface PaletteLocation {
  id:      number | null
  label:   string
  current: boolean
}

export interface PaletteRoute {
  to:        string
  label:     string
  section:   string
  locked?:   boolean
  keywords?: string[]
}

export interface PaletteAction {
  id:        string
  label:     string
  keywords?: string[]
}

export type PaletteOption =
  | { kind: 'workspace'; key: string; label: string; hint: string; id: number; website?: string | null; current: boolean }
  | { kind: 'location';  key: string; label: string; hint: string; id: number | null; current: boolean }
  | { kind: 'route';     key: string; label: string; hint: string; to: string; locked: boolean }
  | { kind: 'action';    key: string; label: string; hint: string; actionId: string }

export interface PaletteSections {
  workspaces: PaletteOption[]
  locations:  PaletteOption[]
  routes:     PaletteOption[]
  actions:    PaletteOption[]
  /** Flat order used for arrow keys: workspaces, locations, routes, actions. */
  flat:       PaletteOption[]
}

export interface BuildArgs {
  workspaces:  PaletteWorkspace[]
  routes:      PaletteRoute[]
  actions:     PaletteAction[]
  locations?:  PaletteLocation[]
  activeId:    number | null
  query:       string
  /** null means every group. */
  groupFilter: WorkspaceGroupKey | null
}

export function buildPaletteSections(a: BuildArgs): PaletteSections {
  const ws = a.workspaces
    .filter(w => !a.groupFilter || w.group === a.groupFilter)
    .map(w => ({ label: w.name, keywords: w.market ? [w.groupLabel, w.market] : [w.groupLabel], w }))
  const workspaces: PaletteOption[] = filterComboboxOptions(ws, a.query).map(o => ({
    kind: 'workspace' as const, key: 'ws-' + o.w.id, label: o.w.name, hint: o.w.groupLabel || o.w.market || '',
    id: o.w.id, website: o.w.website, current: o.w.id === a.activeId,
  }))

  const ls = (a.locations ?? []).map(l => ({ label: l.label, keywords: ['location'], l }))
  const locations: PaletteOption[] = filterComboboxOptions(ls, a.query).map(o => ({
    kind: 'location' as const, key: 'lo-' + (o.l.id ?? 'all'), label: o.l.label, hint: 'Location', id: o.l.id, current: o.l.current,
  }))

  const rs = a.routes.map(r => ({ label: r.label, keywords: [r.section, ...(r.keywords ?? [])], r }))
  const routes: PaletteOption[] = filterComboboxOptions(rs, a.query).map(o => ({
    kind: 'route' as const, key: 'rt-' + o.r.to, label: o.r.label, hint: o.r.section, to: o.r.to, locked: !!o.r.locked,
  }))

  // Actions only appear once the person has typed, so the idle list stays short.
  const as = a.query.trim() ? a.actions.map(x => ({ label: x.label, keywords: x.keywords, x })) : []
  const actions: PaletteOption[] = filterComboboxOptions(as, a.query).map(o => ({
    kind: 'action' as const, key: 'ac-' + o.x.id, label: o.x.label, hint: 'Action', actionId: o.x.id,
  }))

  return { workspaces, locations, routes, actions, flat: workspaces.concat(locations, routes, actions) }
}

/** Group chips: only groups that hold at least one workspace. */
export function groupCounts(workspaces: PaletteWorkspace[], order: WorkspaceGroupKey[]): { key: WorkspaceGroupKey; count: number }[] {
  return order
    .map(key => ({ key, count: workspaces.filter(w => w.group === key).length }))
    .filter(g => g.count > 0)
}

/** Wrap an index into [0, n). */
export function wrapIndex(i: number, n: number): number {
  if (n <= 0) return 0
  return ((i % n) + n) % n
}

interface TypingTarget {
  tagName?:           string
  isContentEditable?: boolean
  getAttribute?:      (n: string) => string | null
}

/** True when a global shortcut must be ignored: focus is in a text field. */
export function isTypingTarget(el: TypingTarget | null): boolean {
  if (!el) return false
  if (el.isContentEditable) return true
  const tag = String(el.tagName ?? '').toUpperCase()
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const t = (el.getAttribute?.('type') ?? 'text').toLowerCase()
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(t)
  }
  const ce = el.getAttribute?.('contenteditable')
  return ce === '' || ce === 'true'
}
