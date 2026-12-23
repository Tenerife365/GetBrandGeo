/**
 * dashboardView.ts - Overview numbers from the shared results snapshot
 * (docs/arch/phase2-results-layer-spec.md section 10.3, Overview row).
 *
 * Pure: no supabase import, so it runs under node in tests/views_a.test.js.
 * Snapshot numbers come from metrics.ts. The windowed history rows (paged by
 * readResultHistory) only feed the Checks tile, the sparklines and the two
 * recent lists.
 */
import { ENGINE_META, type EngineId } from '../planConfig'
import { computeAiVisibilityScore, isNoAnswerRow, type AiVisibilityDimensions } from '../aiVisibilityScore'
import {
  buildSnapshotView, mentionRate, averagePosition, engineRates, visibilityScore, hasAnyMeasurement,
  sentimentByEngine, engineFailures,
  type ResultRow, type RateStat, type EngineBand,
} from '../metrics'
import { engineNotice, type EngineNotice } from '../engineNotice'
import type { AIResult, Prompt } from '../../types'

/** Columns read by readResultHistory for the Overview window. */
export const DASHBOARD_HISTORY_COLUMNS =
  'id, prompt_id, llm, brand_mentioned, brand_position, checked_at, response_snippet, competitors_mentioned, sentiment'

export interface DashboardHistoryRow {
  id: number
  prompt_id: number
  llm: string
  brand_mentioned: boolean
  brand_position: number | null
  checked_at: string
  response_snippet: string | null
  /** Stored competitor list (JSON text). Read for the answer inspector only. */
  competitors_mentioned?: string | null
  sentiment: string | null
}

// Trends (2026-12-23). A trend is cut by TIME, never by row count: one run asks
// every question within minutes, so slicing its rows would draw a line through
// different questions and call it a trend. Rates also compare like with like:
// some engines are asked monthly and an engine can be out for a week, so only
// the question and engine pairs present in every compared slice count.

export interface Trend {
  /** Oldest first, from the first real point. Null is a slice that cannot be compared. */
  points: (number | null)[]
  /** Days from the start of the first point to now. */
  days: number
}

export interface KpiTrends { mentionRate: Trend; avgPosition: Trend; volume: Trend; promptsChecked: Trend }

/** checked_at is stored in UTC without an offset; Date would read it as local time. */
export function utcMs(iso: string): number {
  return new Date(/[zZ]$|[+-]\d\d:?\d\d$/.test(iso) || !iso.includes('T') ? iso : `${iso}Z`).getTime()
}

type PairRow = DeltaRow & { prompt_id: number; llm: string; checked_at: string }

/**
 * Newest answer per question and engine in each group, cut to the pairs all kept
 * groups share. Works from the newest group back. A group with fewer than `min`
 * pairs, or one that would halve what is compared, is left out as null.
 */
export function likeForLike<T extends PairRow>(groups: ReadonlyArray<ReadonlyArray<T>>, min: number): (T[] | null)[] {
  const maps = groups.map(g => {
    const m = new Map<string, T>()
    for (const r of g) {
      const key = `${r.prompt_id}|${r.llm}`
      const had = m.get(key)
      if (!had || r.checked_at > had.checked_at) m.set(key, r)
    }
    return m
  })
  let common: string[] | null = null
  let base = 0
  const keep = maps.map(() => false)
  for (let i = maps.length - 1; i >= 0; i--) {
    if (maps[i].size === 0 || maps[i].size < min) continue
    const both: string[] = common === null ? [...maps[i].keys()] : (common as string[]).filter(k => maps[i].has(k))
    if (common === null) base = both.length
    else if (both.length < base / 2) continue
    common = both
    keep[i] = true
  }
  const shared = common ?? []
  return maps.map((m, i) => (keep[i] ? shared.flatMap(k => m.get(k) ?? []) : null))
}

/** Days of history the Overview reads: two windows, and never under four weeks. */
export function historyDays(periodDays: number | null | undefined): number | null {
  return periodDays == null || !(periodDays > 0) ? null : Math.max(2 * periodDays, 28)
}

/** Weekly slices up to eight, then longer ones, never shorter than a day. */
export function sliceCount(days: number): number {
  if (days < 28) return Math.max(1, Math.min(7, Math.ceil(days)))
  return days <= 90 ? Math.min(8, Math.round(days / 7)) : 12
}

/** Rows by equal slice of time between startMs and nowMs. */
function sliceRows<T extends { checked_at: string }>(rows: ReadonlyArray<T>, startMs: number, nowMs: number): T[][] {
  const span = nowMs - startMs
  if (!(span > 0)) return []
  const n = sliceCount(span / DAY_MS)
  const groups: T[][] = Array.from({ length: n }, () => [])
  for (const r of rows) {
    const at = utcMs(r.checked_at)
    if (!Number.isFinite(at) || at < startMs || at > nowMs) continue
    groups[Math.min(n - 1, Math.floor(((at - startMs) / span) * n))].push(r)
  }
  return groups
}

/**
 * The four card trends. `tracked` holds the active questions only and feeds the
 * rates; `all` holds every check made and feeds the counts.
 */
export function buildTrends(all: ReadonlyArray<PairRow>, tracked: ReadonlyArray<PairRow>, min: number, startMs: number, nowMs: number): KpiTrends {
  const make = (values: (number | null)[]): Trend => {
    const first = values.findIndex(v => v !== null)
    if (first < 0) return { points: [], days: 0 }
    return { points: values.slice(first), days: Math.max(1, Math.round(((values.length - first) / values.length) * ((nowMs - startMs) / DAY_MS))) }
  }
  const same = likeForLike(sliceRows(tracked, startMs, nowMs), min)
  const every = sliceRows(all, startMs, nowMs)
  // Time before the first check is not a zero, it is nothing.
  const first = every.findIndex(g => g.length > 0)
  const count = (of: (g: PairRow[]) => number) => make(every.map((g, i) => (first < 0 || i < first ? null : of(g))))
  return {
    mentionRate: make(same.map(g => (g ? rowsMentionRate(g) : null))),
    avgPosition: make(same.map(g => (g ? rowsAvgPosition(g) : null))),
    volume: count(g => g.length),
    promptsChecked: count(g => new Set(g.map(r => r.prompt_id)).size),
  }
}

// Four week stability

export interface StabilityWeek { score: number | null; checked: number }
export interface Stability {
  /** Four rolling seven day weeks, oldest first. */
  weeks: StabilityWeek[]
  measured: number
  low: number | null
  high: number | null
  /** 'building' until three weeks can be compared. */
  state: 'steady' | 'moving' | 'building'
}

/** The same distance fixStates.ts calls a real change: smaller moves are noise. */
export const STEADY_POINTS = 10

/**
 * The AI visibility score of each of the last four rolling weeks, over the same
 * questions and engines in every scored week (likeForLike). A week with answers
 * for under half of `expected` has no score: a part run is not comparable.
 */
export function buildStability(
  tracked: ReadonlyArray<DashboardHistoryRow>,
  expected: number,
  nowMs: number,
): Stability {
  const week = 7 * DAY_MS
  const groups: DashboardHistoryRow[][] = [[], [], [], []]
  for (const r of tracked) {
    const back = Math.floor((nowMs - utcMs(r.checked_at)) / week)
    if (back >= 0 && back < 4) groups[3 - back].push(r)
  }
  const weeks = likeForLike(groups, expected / 2).map((g, i): StabilityWeek => {
    const checked = new Set(groups[i].map(r => `${r.prompt_id}|${r.llm}`)).size
    if (!g) return { score: null, checked }
    const map = new Map<number, Map<string, DashboardHistoryRow>>()
    for (const r of g) map.set(r.prompt_id, (map.get(r.prompt_id) ?? new Map<string, DashboardHistoryRow>()).set(r.llm, r))
    return { score: computeAiVisibilityScore([...map.keys()], map, [...new Set(g.map(r => r.llm))]).aiScore, checked }
  })
  const scores = weeks.map(x => x.score).filter((s): s is number => s !== null)
  const low = scores.length ? Math.min(...scores) : null
  const high = scores.length ? Math.max(...scores) : null
  return {
    weeks, measured: scores.length, low, high,
    state: scores.length < 3 || low === null || high === null ? 'building' : high - low <= STEADY_POINTS ? 'steady' : 'moving',
  }
}

export interface EngineBar {
  id: string
  label: string
  rate: number
  count: number
  color: string
}

export interface RecentEntry {
  id: number
  prompt_id: number
  llm: string
  brand_mentioned: boolean
  brand_position: number | null
  checked_at: string
  text: string | null
  response_snippet: string | null
  competitors_mentioned: string | null
  sentiment: string | null
}

export type SentimentTone = 'positive' | 'neutral' | 'negative'

/** One active engine, for the engine matrix and the engine inspector. */
export interface EngineDetail {
  id: string
  label: string
  color: string
  checked: number
  mentioned: number
  /** Null when the engine has no checks. */
  pct: number | null
  avgPosition: number | null
  band: EngineBand
  /** The newest check failed on every prompt: shown greyed as "Paused". */
  paused: boolean
  /** Set when the newest check left questions unanswered on this engine. */
  notice: EngineNotice | null
  /** Dominant tone among answers that name the brand. Null when none do. */
  sentiment: SentimentTone | null
}

// Period over period (pure, tested in tests/overview_redesign.test.js)

const DAY_MS = 86_400_000

/**
 * Splits history rows into the current window and the equal-length window
 * right before it. A null or non-positive periodDays means all time: every
 * row is current and there is no previous window to compare with.
 */
export function splitPeriods<T extends { checked_at: string }>(
  rows: ReadonlyArray<T>,
  periodDays: number | null | undefined,
  nowMs: number,
): { current: T[]; previous: T[] } {
  if (periodDays == null || !(periodDays > 0)) return { current: rows.slice(), previous: [] }
  const curStart = nowMs - periodDays * DAY_MS
  const prevStart = curStart - periodDays * DAY_MS
  const current: T[] = []
  const previous: T[] = []
  for (const r of rows) {
    const t = utcMs(r.checked_at)
    if (!Number.isFinite(t)) continue
    if (t >= curStart) current.push(r)
    else if (t >= prevStart) previous.push(r)
  }
  return { current, previous }
}

type DeltaRow = { brand_mentioned: boolean; brand_position: number | null }

/** Mention rate of a set of history rows, whole percent. Null when empty. */
export function rowsMentionRate(rows: ReadonlyArray<DeltaRow>): number | null {
  if (rows.length === 0) return null
  return Math.round((100 * rows.filter(r => r.brand_mentioned).length) / rows.length)
}

/** Average ranked position of the mentions that carry one. Null when none do. */
export function rowsAvgPosition(rows: ReadonlyArray<DeltaRow>): number | null {
  const ps = rows.filter(r => r.brand_mentioned && r.brand_position != null).map(r => r.brand_position as number)
  return ps.length === 0 ? null : ps.reduce((a, b) => a + b, 0) / ps.length
}

export interface PeriodDeltas {
  /** Percentage points, current minus previous. Null when either side is empty. */
  mentionRate: number | null
  /** Positions, current minus previous (negative is better). Null unless both sides have ranked mentions. */
  avgPosition: number | null
  /** Whole percent change in check volume. Null when either window has no checks. */
  checks: number | null
}

export function computePeriodDeltas(
  current: ReadonlyArray<DeltaRow>,
  previous: ReadonlyArray<DeltaRow>,
): PeriodDeltas {
  const mrCur = rowsMentionRate(current)
  const mrPrev = rowsMentionRate(previous)
  const apCur = rowsAvgPosition(current)
  const apPrev = rowsAvgPosition(previous)
  return {
    mentionRate: mrCur != null && mrPrev != null ? mrCur - mrPrev : null,
    avgPosition: apCur != null && apPrev != null ? Math.round((apCur - apPrev) * 10) / 10 : null,
    checks: current.length > 0 && previous.length > 0
      ? Math.round((100 * (current.length - previous.length)) / previous.length)
      : null,
  }
}

export type DeltaDirection = 'better' | 'worse' | 'flat'

/** For average position a lower number is better; for the other two a higher one is. */
export function deltaDirection(kind: 'mentionRate' | 'avgPosition' | 'checks', delta: number | null): DeltaDirection | null {
  if (delta == null) return null
  if (delta === 0) return 'flat'
  const up = delta > 0
  if (kind === 'avgPosition') return up ? 'worse' : 'better'
  return up ? 'better' : 'worse'
}

// Pillars (the explanations live in aiVisibilityScore.ts and are not copied here)

export type PillarKey = keyof AiVisibilityDimensions
export const PILLAR_ORDER: PillarKey[] = ['recognition', 'knowledge', 'sentiment', 'accuracy', 'reach', 'consistency']

type PillarCell = Pick<AIResult, 'prompt_id' | 'llm' | 'brand_mentioned' | 'brand_position' | 'sentiment'>

/**
 * Whether a pillar has a real number behind it. computeAiVisibilityScore
 * returns 0 for a pillar it could not measure (no mention, no ranked mention),
 * so a bare 0 cannot be told from a measured zero without looking at the cells.
 */
export function pillarMeasured(key: PillarKey, cells: ReadonlyArray<PillarCell>): boolean {
  if (cells.length === 0) return false
  const named = cells.filter(c => c.brand_mentioned)
  switch (key) {
    case 'recognition':
    case 'reach':
    case 'consistency':
      return true
    case 'knowledge':
      return named.some(c => c.brand_position != null && c.brand_position > 0)
    case 'sentiment':
    case 'accuracy':
      return named.length > 0
  }
}

/**
 * The one pillar to flag as the weakest: lowest measured value. Needs at least
 * two measured pillars and a real spread, otherwise nothing is highlighted.
 */
export function lowestPillar(
  dimensions: AiVisibilityDimensions,
  cells: ReadonlyArray<PillarCell>,
): PillarKey | null {
  const measured = PILLAR_ORDER.filter(k => pillarMeasured(k, cells))
  if (measured.length < 2) return null
  let low = measured[0]
  let max = dimensions[measured[0]]
  for (const k of measured) {
    if (dimensions[k] < dimensions[low]) low = k
    if (dimensions[k] > max) max = dimensions[k]
  }
  return dimensions[low] < max ? low : null
}

/**
 * Stored answers that pull a pillar down, newest first, at most limit. Real
 * rows only: answers that do not name the brand (recognition, consistency,
 * reach), name it below third (knowledge, accuracy) or not warmly (sentiment).
 */
export function pillarDrivers<T extends PillarCell & { checked_at: string }>(
  key: PillarKey,
  cells: ReadonlyArray<T>,
  limit = 5,
): T[] {
  let pool: T[]
  switch (key) {
    case 'recognition':
    case 'consistency':
      pool = cells.filter(c => !c.brand_mentioned)
      break
    case 'reach': {
      const named = new Set(cells.filter(c => c.brand_mentioned).map(c => c.llm))
      pool = cells.filter(c => !named.has(c.llm))
      break
    }
    case 'knowledge':
    case 'accuracy':
      pool = cells.filter(c => c.brand_mentioned && c.brand_position != null && c.brand_position > 3)
      break
    case 'sentiment':
      pool = cells.filter(c => c.brand_mentioned && c.sentiment !== 'positive')
      break
  }
  return pool.slice().sort((a, b) => b.checked_at.localeCompare(a.checked_at)).slice(0, limit)
}

export interface DashboardView {
  /** M8. Null when there are no active prompts. */
  score: { dimensions: AiVisibilityDimensions; aiScore: number } | null
  /** M9. */
  hasAnyMeasurement: boolean
  promptCount: number
  /** M1 over the snapshot population. */
  mention: RateStat
  /** M2 over the snapshot population. */
  avgPosition: number | null
  /** M5 for active engines with at least one check. */
  engineBars: EngineBar[]
  /** M10 and the windowed lists, from the paged history. Null while it has not loaded. */
  window: {
    checks: number
    trends: KpiTrends
    stability: Stability
    /** Active prompts added inside the window. Null for all time. */
    promptsAdded: number | null
    recentMentioned: RecentEntry[]
    recentNotMentioned: RecentEntry[]
    /** The newest checks in the window, mentioned or not, up to 5. */
    latest: RecentEntry[]
    /** Period over period. All null for all time or when a side is empty. */
    deltas: PeriodDeltas
    /** Checks in the previous equal-length window. 0 for all time. */
    previousChecks: number
    /** Any check older than the window, as far back as the history read goes. */
    hasEarlier: boolean
  } | null
  /** Every active engine, for the matrix. Engines with no checks keep band NOT_MEASURED. */
  engineDetail: EngineDetail[]
  /** The snapshot answers the score is built from (one per prompt and engine). */
  cells: AIResult[]
  engineIds: string[]
  promptIds: number[]
}

/**
 * History rows that count for the window: active engines only, no-answer rows
 * dropped (they are not failures and were never winnable).
 */
export function filterWindowRows(
  history: ReadonlyArray<DashboardHistoryRow>,
  activeEngines: readonly string[],
): DashboardHistoryRow[] {
  const eng = new Set(activeEngines)
  return history.filter(r => eng.has(r.llm) && !isNoAnswerRow(r))
}

export function buildDashboardView(input: {
  rows: ResultRow[]
  activePrompts: ReadonlyArray<Prompt>
  prompts: ReadonlyArray<Prompt>
  activeEngines: readonly EngineId[] | readonly string[]
  history: ReadonlyArray<DashboardHistoryRow> | null
  /** Length of the selected window in days; null or absent means all time. */
  periodDays?: number | null
  /** Clock for the window split. Defaults to Date.now(); tests pass a fixed one. */
  nowMs?: number
  /** engine -> time of its queued follow-up check (useScheduledRetries). */
  retries?: ReadonlyMap<string, string>
}): DashboardView {
  const { rows, activePrompts, prompts, activeEngines, history, periodDays, nowMs, retries } = input
  const ids = activePrompts.map(p => p.id)
  const sv = buildSnapshotView(rows, ids, activeEngines)
  const mention = mentionRate(sv.population)

  const bars: EngineBar[] = engineRates(sv.population, sv.errorEngines)
    .filter(e => e.checked > 0)
    .map(e => ({
      id: e.engine,
      label: ENGINE_META[e.engine as EngineId]?.label ?? e.engine,
      rate: e.pct ?? 0,
      count: e.checked,
      color: ENGINE_META[e.engine as EngineId]?.chartColor ?? '#94a3b8',
    }))

  let win: DashboardView['window'] = null
  if (history) {
    const all = filterWindowRows(history, activeEngines)
    const now = nowMs ?? Date.now()
    const { current: kept, previous } = splitPeriods(all, periodDays, now)
    const days = historyDays(periodDays)
    const oldest = all.reduce((m, r) => Math.min(m, utcMs(r.checked_at) || m), now)
    const trendStart = days === null ? oldest : now - days * DAY_MS
    // Rates and changes speak about the questions tracked today, as the headline
    // numbers do. Counts and the feed keep every check that was made.
    const active = new Set(ids)
    const half = sv.population.cells.length / 2
    const [was, is] = likeForLike([previous, kept].map(g => g.filter(r => active.has(r.prompt_id))), half)
    const tracked = all.filter(r => active.has(r.prompt_id))
    const textOf = new Map<number, string>()
    for (const p of prompts) textOf.set(p.id, p.text)
    const toEntry = (r: DashboardHistoryRow): RecentEntry => ({
      id: r.id,
      prompt_id: r.prompt_id,
      llm: r.llm,
      brand_mentioned: r.brand_mentioned,
      brand_position: r.brand_position,
      checked_at: r.checked_at,
      text: textOf.get(r.prompt_id) ?? null,
      response_snippet: r.response_snippet ?? null,
      competitors_mentioned: r.competitors_mentioned ?? null,
      sentiment: r.sentiment ?? null,
    })
    win = {
      checks: kept.length,
      trends: buildTrends(all, tracked, half, trendStart, now),
      stability: buildStability(tracked, sv.population.cells.length, now),
      promptsAdded: periodDays == null || !(periodDays > 0)
        ? null
        : activePrompts.filter(p => utcMs(p.created_at) >= now - periodDays * DAY_MS).length,
      recentMentioned: kept.filter(r => r.brand_mentioned).slice(0, 5).map(toEntry),
      recentNotMentioned: kept.filter(r => !r.brand_mentioned).slice(0, 5).map(toEntry),
      latest: kept.slice(0, 5).map(toEntry),
      deltas: { ...computePeriodDeltas(is ?? [], was ?? []), checks: computePeriodDeltas(kept, previous).checks },
      previousChecks: previous.length,
      hasEarlier: all.length > kept.length,
    }
  }

  const sent = sentimentByEngine(sv.population)
  const failures = engineFailures(rows, ids, activeEngines)
  const engineDetail: EngineDetail[] = engineRates(sv.population, sv.errorEngines).map(e => {
    const s = sent[e.engine]
    const f = failures.get(e.engine) ?? { latest: 0, failed: 0 }
    let tone: SentimentTone | null = null
    if (s && s.total > 0) {
      const top = Math.max(s.positive, s.neutral, s.negative)
      const winners = (['positive', 'neutral', 'negative'] as const).filter(k => s[k] === top)
      tone = winners.length === 1 ? winners[0] : 'neutral'
    }
    return {
      id: e.engine,
      label: ENGINE_META[e.engine as EngineId]?.label ?? e.engine,
      color: ENGINE_META[e.engine as EngineId]?.chartColor ?? '#94a3b8',
      checked: e.checked,
      mentioned: e.mentioned,
      pct: e.pct,
      avgPosition: e.avgPosition,
      band: e.band,
      paused: f.latest > 0 && f.failed === f.latest,
      notice: engineNotice({ ...f, hasEarlier: e.checked > 0, retryAt: retries?.get(e.engine), now: nowMs }),
      sentiment: tone,
    }
  })

  return {
    score: ids.length > 0 ? visibilityScore(sv.population, sv.results) : null,
    hasAnyMeasurement: hasAnyMeasurement(rows),
    promptCount: ids.length,
    mention,
    avgPosition: averagePosition(sv.population.cells),
    engineBars: bars,
    window: win,
    engineDetail,
    cells: sv.population.cells,
    engineIds: sv.population.engineIds,
    promptIds: sv.population.promptIds,
  }
}
