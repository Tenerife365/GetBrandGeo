/**
 * reportPaper.ts - what the printed report says, page by page.
 *
 * One model for three readers: a client's own report (/report), a prospect
 * report made by an agency, and the PDF of the free check. Pure, so node tests
 * can load it. Every number is counted from the answers on hand. Where the
 * answers do not support a sentence, the sentence is left out.
 */
import type { AIResult, Prompt } from '../../types'
import { ENGINE_META, type EngineId } from '../planConfig'
import { aggregateCompetitors, competitorKey } from '../competitorFilter'
import { deriveLatestRows, formatAvgPosition } from '../metrics'
import { buildReportView, type ReportView } from './reportView'
import type { Stability } from './dashboardView'

/** Questions shown on page 3. A longer list continues on its own page. */
export const PAPER_QUESTION_LIMIT = 6
export const PAPER_APPENDIX_LIMIT = 60
const MAX_EXCERPTS = 2
const MAX_FIXES = 3
const EXCERPT_CHARS = 220
const ACTION_CHARS = 240

/**
 * Answers written with Google Search are not quoted on paper that travels to
 * other people: the rule of the free audit (netlify/functions/_open_answer.js).
 */
const NOT_QUOTED = new Set(['gemini', 'google_ai', 'ai_overview'])

/** Published on the homepage with its method. Change both together. */
export const DRIFT_NOTE =
  'One check is a snapshot. In our own data, about 1 in 7 answers changed between two checks at most a week apart: the brand appeared, or it was gone (486 of 3,466 pairs, 11 brands, July to December 2026).'

export interface PaperShare { name: string; answers: number; you: boolean }
export interface PaperEngine {
  id: string
  label: string
  checked: number
  named: number
  /** Answers that leave the brand out and name another company. */
  instead: number
  rival: PaperShare | null
  notice: string | null
}
export interface PaperQuestion {
  id: number
  text: string
  checked: number
  named: number
  /** Companies named in the answers that leave the brand out, most named first. */
  others: string[]
}
export interface PaperExcerpt { question: string; engine: string; company: string; text: string }
export interface PaperFix { title: string; why: string | null; action: string }

export interface ReportPaperModel {
  finding: string
  snapshot: string
  named: number
  checked: number
  share: PaperShare[]
  engines: PaperEngine[]
  /** Weakest first. */
  questions: PaperQuestion[]
  excerpts: PaperExcerpt[]
  fixes: PaperFix[]
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const labelOf = (id: string) => ENGINE_META[id as EngineId]?.label ?? id
const namesIn = (c: AIResult) => aggregateCompetitors([c], 20).map(x => x.name)
const has = (c: AIResult, name: string) => namesIn(c).some(n => competitorKey(n) === competitorKey(name))

/** Companies by the number of answers that name them, the brand left out. */
function companies(cells: ReadonlyArray<AIResult>, brandName: string, limit: number): PaperShare[] {
  const own = competitorKey(brandName)
  return aggregateCompetitors(cells.slice(), 50)
    .filter(c => competitorKey(c.name) !== own)
    .map(c => ({ name: c.name, answers: cells.filter(x => has(x, c.name)).length, you: false }))
    .sort((a, b) => b.answers - a.answers)
    .slice(0, limit)
}

export function findingLine(brand: string, named: number, checked: number, rival: PaperShare | null): string {
  const mine = `${brand} is named in ${named} of ${plural(checked, 'AI answer', 'AI answers')} to buyer questions`
  if (!rival) return `${mine}. No other company is named in them.`
  if (rival.answers > named) return `${mine}, while ${rival.name} appears in ${rival.answers}.`
  if (rival.answers === named) return `${mine}, level with ${rival.name}.`
  return `${mine}. The next company, ${rival.name}, appears in ${rival.answers}.`
}

export function snapshotLine(s: Stability | null): string {
  if (!s || s.state === 'building' || s.low === null || s.high === null) return DRIFT_NOTE
  const range = s.low === s.high ? `stayed at ${s.low}` : `ran between ${s.low} and ${s.high}`
  return `One check is a snapshot. Over the last 4 weeks the score ${range}, comparing the same questions and engines.`
}

/** Cut at the last full sentence that fits, or at a word with a mark that it goes on. */
export function clip(text: string, max: number, keep = 0): string {
  const t = text.trim()
  if (t.length <= max && /[.!?]$/.test(t)) return t
  const head = t.slice(0, max)
  const end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '))
  if (end + 1 > keep && end > max / 3) return head.slice(0, end + 1)
  // A stored answer can stop inside a word, so the last word goes too.
  const word = head.lastIndexOf(' ')
  return `${head.slice(0, word > keep ? word : head.length).replace(/[,;:]$/, '')} ...`
}

/** A question on one or two lines. Many have no question mark, so length alone decides. */
export const shortQuestion = (q: string) => (q.trim().length <= 130 ? q.trim() : clip(q, 130))

/** Plain text of an answer: no Markdown marks, links kept as their words. */
function plain(text: string): string {
  return text
    .replace(/^\s*(?:\d+[.)]|[-*])\s+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*`]+/g, '')
    .replace(/[_#>|]+/g, ' ')
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The part of a stored answer around a name, or null when the name is not in it. */
export function excerptAround(text: string | null, name: string, max = EXCERPT_CHARS): string | null {
  const t = plain(text ?? '')
  const at = t.toLowerCase().indexOf(name.toLowerCase())
  if (at < 0) return null
  const before = t.slice(0, at)
  const sentence = Math.max(before.lastIndexOf('. '), before.lastIndexOf('? '), before.lastIndexOf('! '), before.lastIndexOf(': '))
  let from = sentence < 0 ? 0 : sentence + 2
  if (at - from > max / 2) from = t.indexOf(' ', at - Math.floor(max / 2)) + 1
  return `${from > 0 ? '... ' : ''}${clip(t.slice(from), max, at - from + name.length)}`
}

function buildFixes(brand: string, questions: PaperQuestion[], engines: PaperEngine[], rival: PaperShare | null, named: number, avgPosition: number | null): PaperFix[] {
  const out: PaperFix[] = []
  const gaps = questions.filter(q => q.named === 0)
  const answerPage = (q: PaperQuestion): PaperFix => ({
    title: `Answer this question on one page: "${q.text}"`,
    why: `${brand} is not in ${q.checked === 1 ? 'the answer' : `any of the ${q.checked} answers`}.${q.others.length ? ` Named there: ${q.others.slice(0, 3).join(', ')}.` : ''}`,
    action: `Publish a page that answers it in its first two sentences, with the brand name, what it does and where.`,
  })
  if (gaps[0]) out.push(answerPage(gaps[0]))

  const answered = engines.filter(e => e.checked > 0)
  const best = [...answered].sort((a, b) => b.named / b.checked - a.named / a.checked)[0]
  const worst = [...answered].sort((a, b) => a.named / a.checked - b.named / b.checked)[0]
  if (best && worst && best.named / best.checked - worst.named / worst.checked >= 0.25) {
    out.push({
      title: `Close the gap on ${worst.label}`,
      why: `Named in ${worst.named} of ${plural(worst.checked, 'answer', 'answers')} there, against ${best.named} of ${best.checked} on ${best.label}.`,
      action: `Find the comparison articles, directories and review pages ${worst.rival ? `that already list ${worst.rival.name}` : 'in this category'}, and ask to be added with the same name and description everywhere.`,
    })
  }
  if (rival && rival.answers >= named) {
    out.push({
      title: `Publish an honest comparison with ${rival.name}`,
      why: `${rival.name} is in ${plural(rival.answers, 'answer', 'answers')}, ${brand} in ${named}.`,
      action: 'Say who each one suits, what it costs and what is different. Keep it factual and dated.',
    })
  }
  if (avgPosition !== null && avgPosition > 3) {
    out.push({
      title: 'Move up in the lists',
      why: `When engines rank ${brand}, its average place is ${formatAvgPosition(avgPosition)}.`,
      action: 'Add proof next to each main claim: named customers with permission, figures with a date, and recent reviews.',
    })
  }
  for (const q of gaps.slice(1)) out.push(answerPage(q))
  return out.slice(0, MAX_FIXES)
}

export function buildReportPaper(view: ReportView, opts: {
  brandName: string
  /** Stored recommendations, best first. They come before the ones worked out here. */
  recs?: ReadonlyArray<{ title: string; action: string | null }>
  stability?: Stability | null
}): ReportPaperModel {
  const { brandName } = opts
  const cells = view.dash.cells
  const named = cells.filter(c => c.brand_mentioned).length
  const rivals = companies(cells, brandName, 5)
  const rival = rivals[0] ?? null

  const engines = view.dash.engineDetail.map((e): PaperEngine => {
    const mine = cells.filter(c => c.llm === e.id)
    const without = mine.filter(c => !c.brand_mentioned && companies([c], brandName, 1).length > 0)
    return {
      id: e.id, label: e.label, checked: e.checked, named: e.mentioned, instead: without.length,
      rival: companies(without, brandName, 1)[0] ?? null, notice: e.notice?.label ?? null,
    }
  })

  const questions = [...view.notNamed, ...view.named].map((q): PaperQuestion => ({
    id: q.id, text: q.text, checked: q.checked, named: q.mentioned,
    others: companies(cells.filter(c => c.prompt_id === q.id && !c.brand_mentioned), brandName, 3).map(c => c.name),
  })).sort((a, b) => a.named / a.checked - b.named / b.checked || b.others.length - a.others.length)

  const excerpts: PaperExcerpt[] = []
  for (const q of questions) {
    if (excerpts.length === MAX_EXCERPTS) break
    const options = cells
      .filter(c => c.prompt_id === q.id && !c.brand_mentioned && !NOT_QUOTED.has(c.llm))
      .flatMap(c => companies([c], brandName, 5).flatMap(n => {
        const text = excerptAround(c.response_snippet, n.name)
        return text ? [{ question: q.text, engine: labelOf(c.llm), company: n.name, text }] : []
      }))
    const fresh = options.find(o => !excerpts.some(x => x.engine === o.engine)) ?? options[0]
    if (fresh) excerpts.push(fresh)
  }

  const own = buildFixes(brandName, questions, engines, rival, named, view.dash.avgPosition)
  const stored = (opts.recs ?? []).filter(r => r.action).map(r => ({ title: r.title, why: null, action: clip(plain(r.action ?? ''), ACTION_CHARS) }))

  return {
    finding: findingLine(brandName, named, cells.length, rival),
    snapshot: snapshotLine(opts.stability ?? null),
    named,
    checked: cells.length,
    share: [{ name: brandName, answers: named, you: true }, ...rivals].sort((a, b) => b.answers - a.answers),
    engines,
    questions,
    excerpts,
    fixes: [...stored, ...own].slice(0, MAX_FIXES),
  }
}

/** An unlocked audit as get-audit-report.js returns it, only what the paper needs. */
export interface AuditForPaper {
  domain: string
  brand_name?: string | null
  checked_at?: string | null
  ai_score: number
  dimensions: Record<string, number>
  engines_used: string[]
  engine_results: ReadonlyArray<{
    prompt_id: number; prompt: string; engine: string
    brand_mentioned: boolean; brand_position: number | null; sentiment: string
    competitors_mentioned: string | null; snippet: string | null
  }>
}

/** The same report from a prospect audit. The score is the one the audit stored. */
export function auditReportView(a: AuditForPaper): { brandName: string; view: ReportView } {
  const brandName = a.brand_name?.trim() || a.domain
  const at = a.checked_at ?? new Date(0).toISOString()
  const texts = new Map(a.engine_results.map(r => [r.prompt_id, r.prompt]))
  const prompts: Prompt[] = [...texts].map(([id, text], position) => ({ id, text, category: '', is_active: true, position, created_at: at }))
  const rows = deriveLatestRows(a.engine_results.map((r, id) => ({
    id: id + 1, prompt_id: r.prompt_id, llm: r.engine as AIResult['llm'], response_snippet: r.snippet,
    brand_mentioned: r.brand_mentioned, brand_position: r.brand_position,
    sentiment: (r.sentiment === 'positive' || r.sentiment === 'negative' ? r.sentiment : 'neutral'),
    checked_at: at, competitors_mentioned: r.competitors_mentioned, status: 'ok' as const, error_code: null,
  })))
  const view = buildReportView({ rows, activePrompts: prompts, prompts, activeEngines: a.engines_used, history: null, periodDays: 30, brandName })
  if (view.dash.score) {
    const d = { ...view.dash.score.dimensions }
    for (const k of Object.keys(d) as (keyof typeof d)[]) if (typeof a.dimensions?.[k] === 'number') d[k] = a.dimensions[k]
    view.dash.score = { aiScore: a.ai_score, dimensions: d }
  }
  return { brandName, view }
}
