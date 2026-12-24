/**
 * The tracker of the "Not named to named" experiment: 6 brands, 10 questions each, half of them treated.
 *
 * It reads two local files and writes nothing to a database:
 *   plan.json    questions, arms, engines and runs (made with --assign before the first run). No brand names.
 *   rows.jsonl   one line per answer and one line per closed run, written by scripts/experiment-run.mjs
 *
 * Rules that keep the result honest, all fixed before the data exists:
 *   - The arms come from a public seed. Anyone can repeat the draw; a plan whose arms differ is refused.
 *   - The questions carry a fingerprint that is registered first. A changed question is refused.
 *   - A failed check is missing, never "not named".
 *   - An engine that answers under 80% of a run is an outage: that engine leaves the run for BOTH arms.
 *   - Runs are closed one after the other. Nothing can be added to a closed run.
 *   - Until the last run is closed there is no verdict, and weeks 4 to 6 show only how many answers came in.
 *
 * Usage (from the repo root, Node 22.18 or newer):
 *   node scripts/experiment-tracker.ts --fingerprint questions.json                    to register
 *   node scripts/experiment-tracker.ts --screened questions.json --rows screen.jsonl   which questions qualify
 *   node scripts/experiment-tracker.ts --assign questions.json --seed <public seed>    prints plan.json
 *   node scripts/experiment-tracker.ts --plan plan.json --rows rows.jsonl [--json]
 *   node scripts/experiment-tracker.ts --simulate                                      power and false positives
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export type Arm = 'treatment' | 'control'
export interface Question { id: string; brand: string; text: string }
export interface Assigned extends Question { arm: Arm }
export interface Source { name: string; questions: Question[] }
export interface Plan { name: string; seed: string; fingerprint: string; questions: Assigned[] }
export interface Row {
  run: number; prompt_id: string; llm: string; status: string; named: boolean | null
  error_code?: string | null; competitors?: string[]; closed?: undefined
}
export interface Close { run: number; closed: string }
export type Line = Row | Close

export const ENGINES = ['chatgpt', 'gemini', 'perplexity', 'google_ai']
export const RUNS = 12                    // two a week
export const PRIMARY = { from: 7, to: 12 } // the runs that decide
export const OUTAGE_BELOW = 0.8
export const MIN_ENGINES = 3
export const STREAK = 3
export const MIN_RUNS = 4   // primary runs with three working engines; fewer is inconclusive, never a failure
export const ALPHA = 0.05
export const DRAWS = 10_000
export const BRANDS = 6
export const PER_BRAND = 10

const hash = (s: string): string => createHash('sha256').update(s).digest('hex')
const groupBy = <T>(list: T[], key: (t: T) => string): Map<string, T[]> => {
  const m = new Map<string, T[]>()
  for (const t of list) { const k = key(t); const l = m.get(k); if (l) l.push(t); else m.set(k, [t]) }
  return m
}
const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length

/** Within each brand the questions are ordered by a hash of the public seed. The first half is treated. */
export function assign(questions: Question[], seed: string): Assigned[] {
  if (!seed.trim()) throw new Error('A public seed is needed')
  const arm = new Map<string, Arm>()
  for (const [brand, list] of groupBy(questions, q => q.brand)) {
    if (list.length % 2) throw new Error(`Brand ${brand} has an odd number of questions`)
    const order = [...list].sort((a, b) => (hash(`${seed}|${brand}|${a.id}`) < hash(`${seed}|${brand}|${b.id}`) ? -1 : 1))
    order.forEach((q, i) => arm.set(q.id, i < list.length / 2 ? 'treatment' : 'control'))
  }
  return questions.map(q => ({ ...q, arm: arm.get(q.id) as Arm }))
}

/** Covers everything that must not change after registration, and nothing that names a brand. */
export const fingerprint = (questions: Question[]): string =>
  hash(JSON.stringify([ENGINES, RUNS, PRIMARY.from, PRIMARY.to, questions.map(q => [q.id, q.brand, q.text])]))

export function checkPlan(p: Plan): void {
  const ids = new Set(p.questions.map(q => q.id))
  if (ids.size !== p.questions.length) throw new Error('A question id appears twice')
  const brands = groupBy(p.questions, q => q.brand)
  if (brands.size !== BRANDS) throw new Error(`The protocol has ${BRANDS} brands, the plan has ${brands.size}`)
  for (const [b, l] of brands) if (l.length !== PER_BRAND) throw new Error(`Brand ${b} has ${l.length} questions, the protocol says ${PER_BRAND}`)
  if (fingerprint(p.questions) !== p.fingerprint) throw new Error('The questions are not the registered ones: the fingerprint differs')
  const fair = new Map(assign(p.questions, p.seed).map(q => [q.id, q.arm]))
  for (const q of p.questions) if (fair.get(q.id) !== q.arm) throw new Error(`The arm of question ${q.id} is not the one the seed gives`)
}

export interface Cell { run: number; q: Assigned; llm: string; named: 0 | 1 }
export interface Outage { run: number; llm: string; good: number; expected: number; errors: Record<string, number> }
export interface Clean { cells: Cell[]; outages: Outage[]; missing: { treatment: number; control: number }; duplicates: number; closed: number[]; open: number | null }

export function clean(p: Plan, lines: Line[]): Clean {
  const byId = new Map(p.questions.map(q => [q.id, q]))
  const best = new Map<string, Row>(), errors = new Map<string, Record<string, number>>()
  const closed: number[] = []
  let duplicates = 0
  for (const r of lines) {
    if (!Number.isInteger(r.run) || r.run < 1 || r.run > RUNS) throw new Error(`Run ${r.run} is not in the plan`)
    if (r.run !== closed.length + 1) throw new Error(r.run <= closed.length ? `Run ${r.run} is closed, a later line was added to it` : `Run ${r.run} has lines although run ${closed.length + 1} is not closed`)
    if (r.closed !== undefined) { closed.push(r.run); continue }
    if (!byId.has(r.prompt_id)) throw new Error(`Question ${r.prompt_id} is not in the plan`)
    if (!ENGINES.includes(r.llm)) throw new Error(`Engine ${r.llm} is not in the plan`)
    const cell = `${r.run}|${r.prompt_id}|${r.llm}`
    if (r.status !== 'ok' || typeof r.named !== 'boolean') {
      const e = errors.get(`${r.run}|${r.llm}`) ?? {}, code = r.error_code || 'unknown'
      e[code] = (e[code] ?? 0) + 1; errors.set(`${r.run}|${r.llm}`, e)
    } else if (best.has(cell)) duplicates++
    else best.set(cell, r)
  }
  const started = [...new Set(lines.map(r => r.run))]
  const cells: Cell[] = [], outages: Outage[] = [], missing = { treatment: 0, control: 0 }
  for (const run of started) for (const llm of ENGINES) {
    const got = p.questions.flatMap(q => { const r = best.get(`${run}|${q.id}|${llm}`); return r ? [{ run, q, llm, named: r.named ? 1 : 0 } as Cell] : [] })
    if (got.length < OUTAGE_BELOW * p.questions.length) {
      outages.push({ run, llm, good: got.length, expected: p.questions.length, errors: errors.get(`${run}|${llm}`) ?? {} })
      continue
    }
    cells.push(...got)
    const have = new Set(got.map(c => c.q.id))
    for (const q of p.questions) if (!have.has(q.id)) missing[q.arm]++
  }
  return { cells, outages, missing, duplicates, closed, open: started.find(x => !closed.includes(x)) ?? null }
}

export interface Rate { treatment: number | null; control: number | null; delta: number | null; nT: number; nC: number }
export function rate(cells: Cell[]): Rate {
  const t = cells.filter(c => c.q.arm === 'treatment').map(c => c.named as number), k = cells.filter(c => c.q.arm === 'control').map(c => c.named as number)
  const T = t.length ? mean(t) : null, C = k.length ? mean(k) : null
  return { treatment: T, control: C, delta: T === null || C === null ? null : T - C, nT: t.length, nC: k.length }
}

/** Small seeded generator, so a second run of the tracker prints the same p value. */
export function random(seed: string): () => number {
  let a = parseInt(hash(seed).slice(0, 8), 16)
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** One value per question (its share of answers that name the brand), compared within brands.
 *  Each engine weighs the same, so an engine with more surviving runs does not count more. */
export function questionMeans(cells: Cell[]): { id: string; brand: string; arm: Arm; y: number }[] {
  return [...groupBy(cells, c => c.q.id).values()].map(l => ({
    id: l[0].q.id, brand: l[0].q.brand, arm: l[0].q.arm,
    y: mean([...groupBy(l, c => c.llm).values()].map(e => mean(e.map(c => c.named as number)))),
  }))
}
export function permutation(units: { brand: string; arm: Arm; y: number }[], rnd: () => number, draws = DRAWS): { effect: number; p: number } {
  const strata = [...groupBy(units, u => u.brand).values()].map(l => ({ y: l.map(u => u.y), t: l.map(u => u.arm === 'treatment'), nT: l.filter(u => u.arm === 'treatment').length }))
    .filter(s => s.nT > 0 && s.nT < s.y.length)
  if (!strata.length) return { effect: 0, p: 1 }
  const diff = (y: number[], sumT: number, nT: number, sum: number): number => sumT / nT - (sum - sumT) / (y.length - nT)
  const sums = strata.map(s => s.y.reduce((a, b) => a + b, 0))
  const effect = mean(strata.map((s, i) => diff(s.y, s.y.reduce((a, v, j) => a + (s.t[j] ? v : 0), 0), s.nT, sums[i])))
  let hits = 0
  for (let d = 0; d < draws; d++) {
    let total = 0
    for (let i = 0; i < strata.length; i++) {
      const y = strata[i].y.slice(); let sumT = 0
      for (let j = 0; j < strata[i].nT; j++) { const k = j + Math.floor(rnd() * (y.length - j)); [y[j], y[k]] = [y[k], y[j]]; sumT += y[j] }
      total += diff(y, sumT, strata[i].nT, sums[i])
    }
    if (total / strata.length >= effect - 1e-12) hits++
  }
  return { effect, p: (hits + 1) / (draws + 1) }
}

/** Longest row of consecutive primary runs in which the treated questions are named more often.
 *  A run with fewer than three working engines cannot be judged and ends the row. */
export function streak(cells: Cell[], from = PRIMARY.from, to = PRIMARY.to): { best: number; judged: number } {
  let best = 0, now = 0, judged = 0
  for (let run = from; run <= to; run++) {
    const l = cells.filter(c => c.run === run), r = rate(l), fit = new Set(l.map(c => c.llm)).size >= MIN_ENGINES && r.delta !== null
    if (fit) judged++
    now = fit && (r.delta as number) > 0 ? now + 1 : 0
    best = Math.max(best, now)
  }
  return { best, judged }
}

export interface Week { week: number; answers: number; all: Rate; brands: Record<string, Rate>; engines: Record<string, Rate> }
export interface Report extends Omit<Clean, 'cells'> {
  weekly: (Week | { week: number; answers: number; held: true })[]
  complete: boolean
  result: { effect: number; p: number; streak: number; judged: number; verdict: 'success' | 'no success' | 'inconclusive' } | null
}
export function report(p: Plan, lines: Line[], draws = DRAWS): Report {
  checkPlan(p)
  const { cells, ...rest } = clean(p, lines), complete = rest.closed.length === RUNS
  const brands = [...new Set(p.questions.map(q => q.brand))].sort()
  const weekOf = (run: number): number => Math.ceil(run / 2)
  const weekly: Report['weekly'] = [...new Set(lines.map(l => weekOf(l.run)))].map(week => {
    const l = cells.filter(c => weekOf(c.run) === week)
    if (!complete && week >= weekOf(PRIMARY.from)) return { week, answers: l.length, held: true }
    return {
      week, answers: l.length, all: rate(l),
      brands: Object.fromEntries(brands.map(b => [b, rate(l.filter(c => c.q.brand === b))])),
      engines: Object.fromEntries(ENGINES.map(e => [e, rate(l.filter(c => c.llm === e))])),
    }
  })
  let result: Report['result'] = null
  if (complete) {
    const t = permutation(questionMeans(cells.filter(c => c.run >= PRIMARY.from && c.run <= PRIMARY.to)), random(`${p.seed}|test`), draws), s = streak(cells)
    const verdict = s.judged < MIN_RUNS ? 'inconclusive' : t.effect > 0 && t.p < ALPHA && s.best >= STREAK ? 'success' : 'no success'
    result = { ...t, streak: s.best, judged: s.judged, verdict }
  }
  return { ...rest, weekly, complete, result }
}

/** Screening before the draw: two rounds on all engines. A question qualifies when all 8 answers are valid, none
 *  names the brand, and at least two engines name two or more companies. */
export function screened(questions: Question[], rows: Row[]): { id: string; brand: string; valid: number; named: number; engines: number; ok: boolean }[] {
  return questions.map(q => {
    const good = new Map(rows.filter(r => r.prompt_id === q.id && r.status === 'ok').map(r => [`${r.run}|${r.llm}`, r]))
    const l = [...good.values()], named = l.filter(r => r.named).length
    const engines = new Set(l.filter(r => (r.competitors ?? []).length >= 2).map(r => r.llm)).size
    return { id: q.id, brand: q.brand, valid: l.length, named, engines, ok: l.length === 2 * ENGINES.length && named === 0 && engines >= 2 }
  })
}

// ---------------------------------------------------------------- simulation, printed in the protocol

/** Share of answers that name the brand later on, for questions with no mention in their first two checks.
 *  Counted in BrandGEO's own database on 23 December 2026 (663 answers). */
export const BASE = { chatgpt: 0.092, gemini: 0.044, google_ai: 0.115, perplexity: 0.026 }

function gamma(k: number, rnd: () => number): number {
  if (k < 1) return gamma(k + 1, rnd) * Math.pow(rnd() || 1e-12, 1 / k)
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d)
  for (;;) {
    const x = Math.sqrt(-2 * Math.log(rnd() || 1e-12)) * Math.cos(2 * Math.PI * rnd()), v = Math.pow(1 + c * x, 3)
    if (v > 0 && Math.log(rnd() || 1e-12) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v
  }
}
const beta = (m: number, k: number, rnd: () => number): number => { const a = gamma(m * k, rnd), b = gamma((1 - m) * k, rnd); return a / (a + b) }

export type Scenario = 'plain' | 'shared' | 'late'
/** gain = average chance that an answer of a treated question that would not name the brand does so after all.
 *  Pages differ: some do nothing, some work well (a wide beta distribution).
 *   plain    the engines find a question easy or hard independently of each other; pages work from run 7
 *   shared   a question that is easy on one engine is easy on all of them
 *   late     shared, and each page starts to work at a random point: run 7 to 12, or too late for the study
 *  Returns how often each rule calls a success. */
export function simulate(gain: number, trials: number, seed: string, scenario: Scenario = 'plain', draws = 1000): { rowOfThree: number; test: number; both: number } {
  const rnd = random(seed), engines = Object.entries(BASE), average = mean(Object.values(BASE)), { from, to } = PRIMARY
  const questions: Assigned[] = Array.from({ length: BRANDS * PER_BRAND }, (_, i) => ({ id: String(i), brand: String(Math.floor(i / PER_BRAND)), text: '', arm: i % 2 ? 'control' : 'treatment' }))
  let a = 0, b = 0, c = 0
  for (let t = 0; t < trials; t++) {
    const cells: Cell[] = []
    for (const q of questions) {
      const g = q.arm === 'treatment' && gain > 0 ? beta(gain, 2, rnd) : 0, ease = beta(average, 3, rnd) / average
      const start = scenario === 'late' ? from + Math.floor(rnd() * (to - from + 2)) : from
      for (const [llm, m] of engines) {
        const base = scenario === 'plain' ? beta(m, 3, rnd) : Math.min(1, m * ease)
        for (let run = from; run <= to; run++) cells.push({ run, q, llm, named: rnd() < (run >= start ? base + (1 - base) * g : base) ? 1 : 0 })
      }
    }
    const s = streak(cells).best >= STREAK, r = permutation(questionMeans(cells), rnd, draws), ok = r.effect > 0 && r.p < ALPHA
    if (s) a++; if (ok) b++; if (s && ok) c++
  }
  return { rowOfThree: a / trials, test: b / trials, both: c / trials }
}

// ---------------------------------------------------------------- command line

const pct = (v: number | null): string => (v === null ? 'no data' : `${(100 * v).toFixed(1)}%`)
const points = (v: number | null): string => (v === null ? 'no data' : `${v > 0 ? '+' : ''}${(100 * v).toFixed(1)}`)

export function markdown(r: Report): string {
  const out = ['| Week | Group | Treatment | Control | Difference in points | Answers |', '|---|---|---|---|---|---|']
  for (const w of r.weekly) {
    if ('held' in w) { out.push(`| ${w.week} | All | held back | held back | held back | ${w.answers} |`); continue }
    const line = (name: string, x: Rate): string => `| ${w.week} | ${name} | ${pct(x.treatment)} | ${pct(x.control)} | ${points(x.delta)} | ${x.nT} + ${x.nC} |`
    out.push(line('All', w.all), ...Object.entries(w.brands).map(([b, x]) => line(`Brand ${b}`, x)), ...Object.entries(w.engines).map(([e, x]) => line(e, x)))
  }
  out.push('', r.outages.length ? 'Outages, left out for both arms:' : 'No engine outage.')
  for (const o of r.outages) out.push(`- Run ${o.run}, ${o.llm}: ${o.good} of ${o.expected} answers. ${Object.entries(o.errors).map(([k, n]) => `${k} ${n}`).join(', ') || 'no error row, never asked'}`)
  out.push(`Single failed checks: ${r.missing.treatment} treatment, ${r.missing.control} control. Extra answers ignored: ${r.duplicates}.`, '')
  out.push(r.result
    ? `Result: ${points(r.result.effect)} points, p = ${r.result.p.toFixed(4)}, ${r.result.streak} runs in a row, ${r.result.judged} runs judged. Verdict: ${r.result.verdict}.`
    : `${r.closed.length} of ${RUNS} runs closed. No conclusion, and no figures of weeks 4 to 6, before the last run is closed.`)
  return out.join('\n')
}

function main(argv: string[]): void {
  const val = (n: string): string => { const i = argv.indexOf(`--${n}`); return i < 0 ? '' : argv[i + 1] ?? '' }
  const json = <T>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T
  if (argv.includes('--simulate')) {
    console.log('| Assumption | Average gain | 3 runs in a row | Permutation test | Both |\n|---|---|---|---|---|')
    for (const sc of ['plain', 'shared', 'late'] as const) for (const gain of [0, 0.05, 0.1, 0.15, 0.2, 0.3]) {
      const s = simulate(gain, Number(val('trials')) || 5000, `power|${sc}|${gain}`, sc)
      console.log(`| ${sc} | ${pct(gain)} | ${pct(s.rowOfThree)} | ${pct(s.test)} | ${pct(s.both)} |`)
    }
    return
  }
  if (val('fingerprint')) { console.log(fingerprint(json<Source>(val('fingerprint')).questions)); return }
  if (val('assign')) {
    const src = json<Source>(val('assign'))
    const plan: Plan = { name: src.name, seed: val('seed'), fingerprint: fingerprint(src.questions), questions: assign(src.questions.map(({ id, brand, text }) => ({ id, brand, text })), val('seed')) }
    checkPlan(plan)
    console.log(JSON.stringify(plan, null, 2))
    return
  }
  if (!val('rows') || !(val('plan') || val('screened'))) throw new Error('Give --plan and --rows, or --screened and --rows, or --assign, --fingerprint, --simulate')
  const lines = readFileSync(val('rows'), 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l) as Line)
  if (val('screened')) {
    console.log('| Question | Brand | Valid answers of 8 | Name the brand | Engines that name companies | Qualifies |\n|---|---|---|---|---|---|')
    for (const q of screened(json<Source>(val('screened')).questions, lines as Row[])) console.log(`| ${q.id} | ${q.brand} | ${q.valid} | ${q.named} | ${q.engines} | ${q.ok ? 'yes' : 'no'} |`)
    return
  }
  const r = report(json<Plan>(val('plan')), lines)
  console.log(argv.includes('--json') ? JSON.stringify(r, null, 2) : markdown(r))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)) } catch (e) { console.error((e as Error).message); process.exitCode = 1 }
}
