/**
 * reportView.ts - numbers for the printable client report (/report).
 *
 * Pure: no React, no Supabase, so node tests can load it. Every number comes
 * from the same helpers the Overview and Competitors pages use, so a client can
 * never hold a PDF that disagrees with the dashboard.
 */
import { ENGINE_META, type EngineId } from '../planConfig'
import { buildSnapshotView, bestPosition, type ResultRow } from '../metrics'
import { buildCompetitorsView } from './competitorsView'
import {
  buildDashboardView, filterWindowRows, splitPeriods, rowsMentionRate,
  type DashboardHistoryRow, type DashboardView,
} from './dashboardView'
import type { Prompt } from '../../types'

export interface ReportPrompt {
  id: number
  text: string
  /** Engines with a usable answer. */
  checked: number
  /** Engines whose latest answer names the brand. */
  mentioned: number
  bestPosition: number | null
  /** Labels of the engines that name the brand. */
  engines: string[]
}

export interface ReportNameRow { name: string; count: number; you: boolean }

export interface ReportPeriod {
  days: number
  checks: number
  /** Whole percent. Null when the period has no checks. */
  rate: number | null
  previousChecks: number
  previousRate: number | null
}

export interface ReportView {
  dash: DashboardView
  /** Newest answer behind the snapshot numbers. */
  latestChecked: string | null
  /** The brand and its top competitors, most named first. */
  names: ReportNameRow[]
  named: ReportPrompt[]
  notNamed: ReportPrompt[]
  /** Active prompts with no usable answer yet. */
  uncheckedCount: number
  /** Null while the history is loading or could not be read. */
  period: ReportPeriod | null
}

export function buildReportView(input: {
  rows: ResultRow[]
  activePrompts: ReadonlyArray<Prompt>
  prompts: ReadonlyArray<Prompt>
  activeEngines: readonly string[]
  history: ReadonlyArray<DashboardHistoryRow> | null
  periodDays: number
  brandName: string
  nowMs?: number
}): ReportView {
  const { rows, activePrompts, prompts, activeEngines, history, periodDays, brandName } = input
  const nowMs = input.nowMs ?? Date.now()

  const dash = buildDashboardView({ rows, activePrompts, prompts, activeEngines, history: null, nowMs })
  const sv = buildSnapshotView(rows, activePrompts.map(p => p.id), activeEngines)
  const cv = buildCompetitorsView(sv, activePrompts)

  // The brand stays first when it ties with a competitor (stable sort).
  const names: ReportNameRow[] = [
    { name: brandName, count: cv.brandMentions, you: true },
    ...cv.topCompetitors.map(c => ({ name: c.name, count: c.totalMentions, you: false })),
  ].sort((a, b) => b.count - a.count)

  const named: ReportPrompt[] = []
  const notNamed: ReportPrompt[] = []
  let uncheckedCount = 0
  for (const p of activePrompts) {
    const cells = sv.population.cells.filter(c => c.prompt_id === p.id)
    if (cells.length === 0) { uncheckedCount++; continue }
    const hits = cells.filter(c => c.brand_mentioned)
    const row: ReportPrompt = {
      id: p.id,
      text: p.text,
      checked: cells.length,
      mentioned: hits.length,
      bestPosition: bestPosition(hits),
      engines: hits.map(c => ENGINE_META[c.llm as EngineId]?.label ?? c.llm),
    }
    if (hits.length > 0) named.push(row)
    else notNamed.push(row)
  }
  named.sort((a, b) =>
    b.mentioned / b.checked - a.mentioned / a.checked
    || (a.bestPosition ?? Infinity) - (b.bestPosition ?? Infinity) || 0)

  let period: ReportPeriod | null = null
  if (history) {
    const { current, previous } = splitPeriods(filterWindowRows(history, activeEngines), periodDays, nowMs)
    period = {
      days: periodDays,
      checks: current.length,
      rate: rowsMentionRate(current),
      previousChecks: previous.length,
      previousRate: rowsMentionRate(previous),
    }
  }

  return { dash, latestChecked: sv.latestChecked, names, named, notNamed, uncheckedCount, period }
}

/** One plain sentence comparing the period with the one before. */
export function periodSentence(p: ReportPeriod): string {
  const span = `the last ${p.days} days`
  if (p.rate === null) return `No checks ran in ${span}.`
  const base = `In ${span}, ${p.rate}% of ${p.checks} checked answer${p.checks === 1 ? '' : 's'} named the brand`
  if (p.previousRate === null) return `${base}. There is no earlier period to compare with yet.`
  const d = p.rate - p.previousRate
  if (d === 0) return `${base}, the same as in the ${p.days} days before.`
  return `${base}, ${d > 0 ? 'up' : 'down'} from ${p.previousRate}% in the ${p.days} days before.`
}

/** The browser proposes the page title as the PDF file name. */
export function reportTitle(brandName: string, now: Date, agency = ''): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const safe = (v: string) => v.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
  const brand = safe(brandName) || 'Brand'
  return safe(agency) ? `${safe(agency)} AI Visibility Assessment for ${brand} ${day}` : `${brand} AI visibility report ${day}`
}
