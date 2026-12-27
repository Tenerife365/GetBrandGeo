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
import { plainAnswer as plain } from '../answerText'
import { aggregateCompetitors, mergeKey } from '../competitorFilter'
import { deriveLatestRows, formatAvgPosition, rankedAnswers } from '../metrics'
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
  /** Questions on page 3. */
  shown: PaperQuestion[]
  /** Every question again, split by page. Empty when page 3 shows them all. */
  appendix: PaperQuestion[][]
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const labelOf = (id: string) => ENGINE_META[id as EngineId]?.label ?? id
/** A name that would break a table cell, cut for display only. */
export const shortName = (n: string) => (n.length <= 40 ? n : `${n.slice(0, 37).replace(/\s+\S*$/, '')}...`)

interface CellName { key: string; name: string; ranked: boolean }
/** The companies of one answer, read once per answer: a client can have over a thousand. */
type NamesOf = (c: AIResult) => ReadonlyArray<CellName>
function namesReader(brandName: string): NamesOf {
  const own = mergeKey(brandName)
  const seen = new Map<AIResult, CellName[]>()
  return c => {
    let names = seen.get(c)
    if (!names) {
      names = aggregateCompetitors([c], 100)
        .map(x => ({ key: mergeKey(x.name), name: x.name, ranked: !x.proseOnly }))
        .filter(x => x.key !== own)
      seen.set(c, names)
    }
    return names
  }
}

/** Companies by the number of answers that name them, the brand left out. */
function companies(cells: ReadonlyArray<AIResult>, namesOf: NamesOf, limit: number): PaperShare[] {
  const by = new Map<string, { answers: number; ranked: number; forms: Map<string, number> }>()
  for (const c of cells) for (const n of namesOf(c)) {
    const e = by.get(n.key) ?? { answers: 0, ranked: 0, forms: new Map<string, number>() }
    e.answers++
    if (n.ranked) e.ranked++
    e.forms.set(n.name, (e.forms.get(n.name) ?? 0) + 1)
    by.set(n.key, e)
  }
  return [...by.values()]
    .sort((a, b) => b.answers - a.answers || b.ranked - a.ranked)
    .slice(0, limit)
    .map(e => ({ name: [...e.forms].sort((a, b) => b[1] - a[1])[0][0], answers: e.answers, you: false }))
}

export function findingLine(brand: string, named: number, checked: number, rival: PaperShare | null): string {
  const mine = `${brand} is named in ${named} of ${plural(checked, 'AI answer', 'AI answers')} to buyer questions`
  // The reader only finds names in lists and bold text, so "no one else" is not ours to say.
  if (!rival) return `${mine}.`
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

function buildFixes(brand: string, questions: PaperQuestion[], engines: PaperEngine[], rival: PaperShare | null, named: number, avgPosition: number | null, ranked: number): PaperFix[] {
  const out: PaperFix[] = []
  const gaps = questions.filter(q => q.named === 0)
  const answerPage = (q: PaperQuestion): PaperFix => ({
    title: `Answer this question on one page: "${shortQuestion(q.text)}"`,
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
      why: `When engines rank ${brand}, its average place is ${formatAvgPosition(avgPosition)}, from ${plural(ranked, 'ranked answer', 'ranked answers')}.`,
      action: 'Add proof next to each main claim: named customers with permission, figures with a date, and recent reviews.',
    })
  }
  // Before a second page of the same kind: the places the answers can read about you.
  const lookUp = gaps[1] ?? gaps[0]
  if (lookUp && rival && rival.answers >= named && !out.some(f => f.title.startsWith('Close the gap'))) {
    out.push({
      title: 'Get listed where buyers compare',
      why: null,
      action: `Search the web for "${shortQuestion(lookUp.text)}". Open the comparison articles, directories and review pages that come up, and ask each one to add ${brand}, with the same name and description everywhere.`,
    })
  }
  for (const q of gaps.slice(1)) out.push(answerPage(q))
  return out.slice(0, MAX_FIXES)
}

// Heights in CSS pixels at A4 less the margins, measured on printed pages: the footer
// says "page 3 of 4", so what is given to a sheet has to fit on it.
const SHEET_PX = 935
const LINE_PX = 20.5
const lines = (text: string, perLine: number) => Math.max(1, Math.ceil(text.length / perLine))
const rowPx = (q: PaperQuestion) => 12 + LINE_PX * Math.max(lines(shortQuestion(q.text), 42), lines(q.others.join(', '), 26))
const TABLE_HEAD_PX = 95

function paperPages(questions: PaperQuestion[], excerpts: PaperExcerpt[], fixes: PaperFix[]): Pick<ReportPaperModel, 'shown' | 'excerpts' | 'appendix'> {
  let left = SHEET_PX - TABLE_HEAD_PX
  if (fixes.length) left -= 45
  for (const f of fixes) left -= 12 + LINE_PX * (lines(f.title, 90) + (f.why ? lines(f.why, 97) : 0) + lines(f.action, 97))
  const shown: PaperQuestion[] = []
  for (const q of questions.slice(0, PAPER_QUESTION_LIMIT)) {
    left -= rowPx(q)
    if (left < 0 && shown.length >= 3) break
    shown.push(q)
  }
  const kept: PaperExcerpt[] = []
  left -= 45
  for (const x of excerpts) {
    left -= 12 + LINE_PX * lines(x.text, 95) + 18 * lines(`${x.engine}, asked ${shortQuestion(x.question)}`, 95)
    if (left < 0) break
    kept.push(x)
  }
  const appendix: PaperQuestion[][] = []
  if (shown.length < questions.length) {
    let room = 0
    for (const q of questions.slice(0, PAPER_APPENDIX_LIMIT)) {
      room -= rowPx(q)
      if (room < 0) { appendix.push([]); room = SHEET_PX - TABLE_HEAD_PX - rowPx(q) }
      appendix[appendix.length - 1].push(q)
    }
  }
  return { shown, excerpts: kept, appendix }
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
  const namesOf = namesReader(brandName)
  const rivals = companies(cells, namesOf, 5).map(r => ({ ...r, name: shortName(r.name) }))
  const rival = rivals[0] ?? null

  const engines = view.dash.engineDetail.map((e): PaperEngine => {
    const mine = cells.filter(c => c.llm === e.id)
    const without = mine.filter(c => !c.brand_mentioned && namesOf(c).length > 0)
    const top = companies(without, namesOf, 1)[0]
    return {
      id: e.id, label: e.label, checked: e.checked, named: e.mentioned, instead: without.length,
      rival: top ? { ...top, name: shortName(top.name) } : null, notice: e.notice?.label ?? null,
    }
  })

  const byQuestion = new Map<number, AIResult[]>()
  for (const c of cells) byQuestion.set(c.prompt_id, [...(byQuestion.get(c.prompt_id) ?? []), c])
  const questions = [...view.notNamed, ...view.named].map((q): PaperQuestion => ({
    id: q.id, text: q.text, checked: q.checked, named: q.mentioned,
    others: companies((byQuestion.get(q.id) ?? []).filter(c => !c.brand_mentioned), namesOf, 3).map(c => shortName(c.name)),
  })).sort((a, b) => a.named / a.checked - b.named / b.checked || b.others.length - a.others.length)

  const excerpts: PaperExcerpt[] = []
  for (const q of questions) {
    if (excerpts.length === MAX_EXCERPTS) break
    const options = (byQuestion.get(q.id) ?? [])
      .filter(c => !c.brand_mentioned && !NOT_QUOTED.has(c.llm))
      .flatMap(c => namesOf(c).slice(0, 5).flatMap(n => {
        const text = excerptAround(c.response_snippet, n.name)
        return text ? [{ question: q.text, engine: labelOf(c.llm), company: n.name, text }] : []
      }))
    const fresh = options.find(o => !excerpts.some(x => x.engine === o.engine)) ?? options[0]
    if (fresh) excerpts.push(fresh)
  }

  const own = buildFixes(brandName, questions, engines, rival, named, view.dash.avgPosition, rankedAnswers(cells))
  const stored = (opts.recs ?? []).filter(r => r.action).map(r => ({ title: shortQuestion(r.title), why: null, action: clip(plain(r.action ?? ''), ACTION_CHARS) }))

  const fixes = [...stored, ...own].slice(0, MAX_FIXES)
  return {
    finding: findingLine(brandName, named, cells.length, rival),
    snapshot: snapshotLine(opts.stability ?? null),
    named,
    checked: cells.length,
    share: [{ name: brandName, answers: named, you: true }, ...rivals].sort((a, b) => b.answers - a.answers),
    engines,
    questions,
    fixes,
    ...paperPages(questions, excerpts, fixes),
  }
}

/** An unlocked audit as get-audit-report.js returns it, only what the paper needs. */
export interface AuditForPaper {
  domain: string
  market?: string | null
  brand_name?: string | null
  checked_at?: string | null
  low_confidence?: boolean
  ai_score: number
  dimensions: Record<string, number>
  engines_used: string[]
  engine_results: ReadonlyArray<{
    prompt_id: number; prompt: string; engine: string
    brand_mentioned: boolean; brand_position: number | null; sentiment: string
    competitors_mentioned: string | null; snippet: string | null; grounded?: boolean; told_buyer?: boolean
  }>
}

/** What was done to get the answers, in the reader's words. Counted, never assumed. */
export function auditMethod(a: AuditForPaper): string {
  const gemini = a.engine_results.filter(r => r.engine === 'gemini')
  const searched = gemini.filter(r => r.grounded).length
  // Google AI Mode takes a question and no instruction. Older audits carry no mark, so nothing is said about them.
  const told = a.engine_results.filter(r => r.told_buyer)
  const place = a.market ? `, and to use local context for ${/^(United|Netherlands|Czech)/.test(a.market) ? 'the ' : ''}${a.market} where it applies` : ''
  const who = a.engine_results.some(r => r.engine === 'google_ai') ? 'Each engine except Google AI Mode' : 'Each engine'
  return ((told.length ? `${who} was told that the question comes from a buyer${place}.` : '')
    + (gemini.some(r => typeof r.grounded === 'boolean') ? ` Gemini searched the web for ${searched} of its ${plural(gemini.length, 'answer', 'answers')}.` : '')).trim()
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
