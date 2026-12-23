/**
 * The three Monday numbers and the Q1 gate, in one command. Read only: GET requests and one local file.
 * It sends nothing, writes nothing and never guesses. A number without a source is printed as [DATA_GAP].
 *
 * Two sources:
 *   1. The database, for the engine numbers. With SUPABASE_URL and SUPABASE_SERVICE_KEY set it reads by itself.
 *      Without them: run the query from --sql in the SQL editor, save the result and pass it with --in.
 *   2. The founder's ledger, for money, calls and waiting leads. No table holds these. It is a private CSV file
 *      (default ops/revops/ledger.csv, never committed) with the header: date,kind,who,value,note
 *
 *   kind            who              value            meaning
 *   checked         (empty)          (empty)          "everything up to this date is entered". Needed every week.
 *   leads_over_24h  (empty)          count            leads waiting longer than 24 hours, counted that day
 *   agency_call     agency           (empty)          a real conversation or walkthrough with an agency
 *   cash_software   customer         EUR received     first payment for software or a pilot. A refund is negative
 *   cash_renewal    customer         EUR received     the same customer pays for software again
 *   cash_service    customer         EUR received     work by hand for BrandGEO. Retainers of other businesses stay out
 *   agency_on       agency           EUR a month      a paying agency starts. 0 during a pilot: a pilot is not repeatable
 *   other_on        customer         EUR a month      any other paying software customer starts
 *   off             agency/customer  (empty)          it stopped paying
 *   brand_on        account id       (empty)          a paid or pilot brand that must be checked every week
 *   brand_off       account id       (empty)          no longer
 *
 * Usage (from the repo root, Node 22.18 or newer):
 *   node scripts/monday-scoreboard.ts [--ledger file.csv] [--in rows.json] [--now 2027-01-04T08:00:00Z]
 *   node scripts/monday-scoreboard.ts --sql
 */
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const DAY = 86_400_000
const WORKING = 2 * 3_600_000
export const TARGET = 98                 // percent of planned answers
export const GATE = { from: '2027-01-01', to: '2027-03-31', agencies: 5, mrr: 2000, serviceCash: 3000, cash: 1500, calls: 5 }
const KINDS = ['checked', 'leads_over_24h', 'agency_call', 'cash_software', 'cash_renewal', 'cash_service', 'agency_on', 'other_on', 'off', 'brand_on', 'brand_off'] as const
type Kind = typeof KINDS[number]
const NEEDS_VALUE: Kind[] = ['leads_over_24h', 'cash_software', 'cash_renewal', 'cash_service', 'agency_on', 'other_on']
const NO_NAME: Kind[] = ['checked', 'leads_over_24h']

export interface Job { client_id: number; prompt_id: number; engines: string[]; status: string; created_at: string; scheduled_for: string | null; retry?: unknown }
export interface Answer { prompt_id: number; llm: string; checked_at: string }
export interface Db { taken_at: string; jobs: Job[]; answers: Answer[] }
export interface Line { date: string; kind: Kind; who: string; value: number }
export type Num = { value: number } | { gap: string }

const gap = (reason: string): Num => ({ gap: reason })
/** Postgres prints a time without a zone. It is UTC. */
const ms = (t: string): number => {
  const s = String(t).replace(' ', 'T')
  return Date.parse(/T.*[+-]\d\d$/.test(s) ? `${s}:00` : /(Z|T.*[+-]\d\d:?\d\d)$/.test(s) ? s : `${s}Z`)
}
const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10)

/** Throws on the first line that cannot be used: a skipped payment would print a wrong sum. */
export function readLedger(text: string): Line[] {
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  if ((rows[0] ?? '').replace(/\s/g, '').toLowerCase() !== 'date,kind,who,value,note') throw new Error('line 1 must be: date,kind,who,value,note')
  const out: Line[] = []
  rows.slice(1).forEach((raw, i) => {
    if (!raw.trim() || raw.startsWith('#')) return
    const bad = (why: string) => new Error(`line ${i + 2}: ${why}`)
    if (raw.includes('"')) throw bad('no quotation marks, and no comma in a name')
    const cols = raw.split(',').map(c => c.trim())
    const [date = '', kind = '', who = '', value = '', note = ''] = cols
    if (cols.length > 5) throw bad('too many commas: none in names, notes or amounts')
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date)) || dayOf(Date.parse(date)) !== date) throw bad(`"${date}" is not a date like 2027-01-04`)
    const k = KINDS.find(x => x === kind)
    if (!k) throw bad(`"${kind}" is not a known kind`)
    if (!NO_NAME.includes(k) && !who) throw bad(`${k} needs a name in "who"`)
    if ((k === 'brand_on' || k === 'brand_off') && !/^\d+$/.test(who)) throw bad('"who" must be the account id')
    if (NEEDS_VALUE.includes(k) && !/^-?\d+(\.\d{1,2})?$/.test(value)) throw bad(`${k} needs a number like 750 or 750.50`)
    // 1,500 or 750,50 would arrive here as 1 or 750, with the rest as the note.
    if (NEEDS_VALUE.includes(k) && /^\d+$/.test(note)) throw bad(`is the amount ${value} or ${value},${note}? Write 1500 or 750.50, without a comma`)
    const n = Number(value || 0)
    if (n < 0 && !k.startsWith('cash_')) throw bad('only a payment can be negative')
    out.push({ date, kind: k, who: who.toLowerCase(), value: n })
  })
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/**
 * Planned answers of the last 7 days, one per question, engine and day. A retry within 48 hours counts as answered,
 * but an answer that belongs to the next planned check does not repair the one before.
 */
export function cells(db: Db, now: number): Map<number, { planned: number; answered: number }> {
  const answers = new Map<string, number[]>()
  for (const a of db.answers) {
    const k = `${a.prompt_id}|${a.llm}`
    const list = answers.get(k); if (list) list.push(ms(a.checked_at)); else answers.set(k, [ms(a.checked_at)])
  }
  const seen = new Set<string>(), plan = new Map<string, { client: number; at: number }[]>()
  for (const j of [...db.jobs].sort((a, b) => ms(a.created_at) - ms(b.created_at))) {
    const at = ms(j.created_at)
    if (Number.isNaN(at) || !Array.isArray(j.engines)) throw new Error('a planned check has no usable time or engine list')
    if (at < now - 7 * DAY || at > now) continue
    // A second try at a question that failed. The first one is counted already.
    if (j.retry) continue
    // Not due yet, or at work right now: no failure. Everything else without an answer is one, also a job that never started.
    if (j.status !== 'done' && ((j.scheduled_for && ms(j.scheduled_for) > now) || at > now - WORKING)) continue
    for (const e of new Set(j.engines)) {
      const key = `${j.prompt_id}|${e}`, cell = `${key}|${dayOf(at)}`
      if (seen.has(cell)) continue
      seen.add(cell)
      const list = plan.get(key); if (list) list.push({ client: j.client_id, at }); else plan.set(key, [{ client: j.client_id, at }])
    }
  }
  const out = new Map<number, { planned: number; answered: number }>()
  for (const [key, list] of plan) list.forEach(({ client, at }, i) => {
    const end = Math.min(at + 2 * DAY, list[i + 1]?.at ?? Infinity)
    const c = out.get(client) ?? { planned: 0, answered: 0 }
    c.planned++
    if ((answers.get(key) ?? []).some(t => t >= at && t < end)) c.answered++
    out.set(client, c)
  })
  return out
}

/** The state of every on/off pair at the end of `day`. */
function active(lines: Line[], day: string, on: Kind[], off: Kind): Map<string, Line> {
  const m = new Map<string, Line>()
  for (const l of lines) if (l.date <= day) { if (on.includes(l.kind)) m.set(l.who, l); else if (l.kind === off) m.delete(l.who) }
  return m
}

export interface Board {
  completion: Num; planned: string; leadsWaiting: Num; conversations: Num; cash7: Num; brandsClean: Num; brandsAll: Num
  gate: { agencies: Num; mrr: Num; cash: Num; serviceCash: Num; renewals: Num; calls: Num; verdict: string }
}

const NO_BRANDS = 'the ledger has no brand_on line'

export function board(db: Db | string, ledger: Line[] | string, now: number): Board {
  const today = dayOf(now), weekAgo = dayOf(now - 7 * DAY)
  const stale = typeof db !== 'string' && !(Math.abs(now - ms(db.taken_at)) <= DAY) ? `the database export is from ${String(db.taken_at).slice(0, 10)}` : null
  let perClient: ReturnType<typeof cells> | null = null, dbGap = typeof db === 'string' ? db : stale ?? ''
  if (typeof db !== 'string' && !stale) try { perClient = cells(db, now) } catch (e) { dbGap = (e as Error).message }
  let completion = gap(dbGap), planned = ''
  if (perClient) {
    const all = [...perClient.values()].reduce((s, c) => ({ planned: s.planned + c.planned, answered: s.answered + c.answered }), { planned: 0, answered: 0 })
    if (all.planned) planned = `, ${all.answered} of ${all.planned} answers`
    // Rounded down: 97.96 must not read as 98.
    completion = all.planned ? { value: Math.floor(1000 * all.answered / all.planned) / 10 } : gap('no check was planned in the last 7 days: look at the schedule')
  }

  const lines = typeof ledger === 'string' ? [] : ledger.filter(l => l.date <= today)
  const future = typeof ledger === 'string' ? undefined : ledger.find(l => l.date > today)
  const last = lines.filter(l => l.kind === 'checked').at(-1)?.date
  const ledgerGap = typeof ledger === 'string' ? ledger : future ? `the ledger has a line dated ${future.date}, after today`
    : !last ? 'the ledger has no "checked" line' : last < dayOf(now - DAY) ? `the ledger was last confirmed on ${last}` : null
  const own = (n: () => number): Num => (ledgerGap ? gap(ledgerGap) : { value: n() })
  const sum = (ks: Kind[], from: string, to = today) => Math.round(100 * lines.filter(l => ks.includes(l.kind) && l.date >= from && l.date <= to).reduce((s, l) => s + l.value, 0)) / 100
  const CASH: Kind[] = ['cash_software', 'cash_renewal', 'cash_service']
  const calls = (from: string, to = today) => new Set(lines.filter(l => l.kind === 'agency_call' && l.date >= from && l.date <= to).map(l => l.who)).size
  // The last 7 days without today's first hours twice: strictly after the same day last week.
  const from7 = dayOf(Date.parse(weekAgo) + DAY)

  const waiting = lines.filter(l => l.kind === 'leads_over_24h').at(-1)
  const leadsWaiting = typeof ledger === 'string' || future ? gap(ledgerGap ?? '') : !waiting ? gap('no leads_over_24h line in the ledger')
    : waiting.date < dayOf(now - DAY) ? gap(`waiting leads were last counted on ${waiting.date}`) : { value: waiting.value }

  const brands = [...active(lines, today, ['brand_on'], 'brand_off').keys()].map(Number)
  const clean = (id: number) => { const c = perClient?.get(id); return !!c && c.planned > 0 && 100 * c.answered / c.planned >= TARGET }

  const paying = active(lines, today < GATE.to ? today : GATE.to, ['agency_on', 'other_on'], 'off')
  const g = {
    agencies: own(() => [...paying.values()].filter(l => l.kind === 'agency_on').length),
    mrr: own(() => [...paying.values()].reduce((s, l) => s + l.value, 0)),
    cash: own(() => sum(CASH, GATE.from, GATE.to)), serviceCash: own(() => sum(['cash_service'], GATE.from, GATE.to)),
    renewals: own(() => lines.filter(l => l.kind === 'cash_renewal' && l.value > 0 && l.date >= GATE.from && l.date <= GATE.to).length), calls: own(() => calls(GATE.from, GATE.to)),
  }
  return {
    completion, planned, leadsWaiting, conversations: own(() => calls(from7)), cash7: own(() => sum(CASH, from7)),
    brandsClean: ledgerGap ? gap(ledgerGap) : !brands.length ? gap(NO_BRANDS) : perClient ? { value: brands.filter(clean).length } : gap(dbGap), brandsAll: !ledgerGap && !brands.length ? gap(NO_BRANDS) : own(() => brands.length),
    gate: { ...g, verdict: verdict(g) },
  }
}

export function verdict(g: Omit<Board['gate'], 'verdict'>): string {
  const v = Object.fromEntries(Object.entries(g).map(([k, n]) => [k, 'value' in n ? n.value : null])) as Record<keyof typeof g, number | null>
  if (Object.values(v).some(n => n === null)) return '[DATA_GAP]'
  const { agencies, mrr, cash, serviceCash, renewals, calls } = v as Record<keyof typeof g, number>
  if (agencies >= GATE.agencies || mrr >= GATE.mrr) return mrr > 0 ? 'GO: scale' : 'GO: scale, but on pilots only. Nothing repeats yet'
  if (serviceCash >= GATE.serviceCash && renewals === 0) return 'PIVOT: boutique agency tooling'
  if (cash < GATE.cash && calls < GATE.calls) return 'STOP: park the product'
  return 'NO RULE FITS: the founder decides'
}

const show = (n: Num, unit = ''): string => ('gap' in n ? '[DATA_GAP]' : `${unit === 'EUR' ? 'EUR ' : ''}${n.value}${unit === '%' ? '%' : ''}`)
const mark = (n: Num, ok: (v: number) => boolean): string => ('gap' in n ? '' : ok(n.value) ? '  ok' : '  BELOW TARGET')

export function text(b: Board, now: number): string {
  const left = Math.round((Date.parse(GATE.to) - Date.parse(dayOf(now))) / DAY), g = b.gate
  const when = now < Date.parse(GATE.from) ? 'counting starts on 1 January 2027' : left > 0 ? `as if it closed today, ${left} days left` : 'final reading'
  const gaps = [...new Set([b.completion, b.leadsWaiting, b.conversations, b.cash7, b.brandsClean, ...Object.values(g).filter((x): x is Num => typeof x !== 'string')].flatMap(n => ('gap' in n ? [n.gap] : [])))]
  return [
    `BrandGEO, Monday numbers, ${dayOf(now)}`, '',
    `1. Reliability and SLA     engine completion, 7 days: ${show(b.completion, '%')} (target ${TARGET}%${b.planned})${mark(b.completion, v => v >= TARGET)}`,
    `                           leads waiting over 24 h:   ${show(b.leadsWaiting)} (target 0)${mark(b.leadsWaiting, v => v === 0)}`,
    `2. Pipeline velocity       agency conversations, 7 days: ${show(b.conversations)}`,
    `3. Cash and workspaces     new cash, 7 days: ${show(b.cash7, 'EUR')}`,
    `                           paid or pilot brands with a clean weekly check: ${show(b.brandsClean)} of ${show(b.brandsAll)}`, '',
    `Q1 gate (${when}): ${now < Date.parse(GATE.from) ? 'not open yet' : g.verdict}`,
    `  Go     ${show(g.agencies)} of ${GATE.agencies} paying agencies, or ${show(g.mrr, 'EUR')} of EUR ${GATE.mrr} repeatable a month`,
    `  Pivot  ${show(g.serviceCash, 'EUR')} service cash (EUR ${GATE.serviceCash} or more) with ${show(g.renewals)} software renewals (0)`,
    `  Stop   ${show(g.cash, 'EUR')} new cash (under EUR ${GATE.cash}) and ${show(g.calls)} agencies spoken to (under ${GATE.calls})`,
    ...(gaps.length ? ['', ...gaps.map(x => `[DATA_GAP] ${x}`)] : []),
  ].join('\n')
}

export const SQL = `-- Read only. Save the one value it returns as a .json file and pass it with --in.
select json_build_object(
  'taken_at', now(),
  'jobs', (select coalesce(json_agg(json_build_object('client_id', client_id, 'prompt_id', prompt_id, 'engines', engines, 'status', status,
             'created_at', created_at, 'scheduled_for', scheduled_for, 'retry', client_config->'retry')), '[]') from public.collection_jobs where created_at >= now() - interval '8 days'),
  'answers', (select coalesce(json_agg(json_build_object('prompt_id', prompt_id, 'llm', llm, 'checked_at', checked_at)), '[]')
             from public.ai_results where status = 'ok' and checked_at >= now() - interval '8 days')) as board;`

/** The object itself, or the way the SQL editor and the API wrap it: [{ "board": {...} }]. */
export function unwrap(x: unknown): Db {
  const first = Array.isArray(x) ? x[0] : x
  const o = (first && typeof first === 'object' && 'board' in first ? (first as { board: unknown }).board : first) as Partial<Db> | undefined
  const d = (typeof o === 'string' ? JSON.parse(o) : o) as Partial<Db> | undefined
  if (!d || !Array.isArray(d.jobs) || !Array.isArray(d.answers) || !d.taken_at) throw new Error('the file is not the result of --sql')
  return d as Db
}

async function readDb(now: number): Promise<Db | string> {
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY
  if (!base || !key) return 'no database connection: set SUPABASE_URL and SUPABASE_SERVICE_KEY, or use --sql and --in'
  const since = encodeURIComponent(new Date(now - 8 * DAY).toISOString())
  const all = async <T>(path: string): Promise<T[]> => {
    const out: T[] = []
    for (let from = 0; ; from += 1000) {
      const res = await fetch(`${base}/rest/v1/${path}&order=id&offset=${from}&limit=1000`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
      if (!res.ok) throw new Error(`the database answered ${res.status}`)
      const page = await res.json() as T[]
      out.push(...page)
      if (page.length < 1000) return out
    }
  }
  return {
    taken_at: new Date(now).toISOString(),
    jobs: await all<Job>(`collection_jobs?select=client_id,prompt_id,engines,status,created_at,scheduled_for,retry:client_config->retry&created_at=gte.${since}`),
    answers: await all<Answer>(`ai_results?select=prompt_id,llm,checked_at&status=eq.ok&checked_at=gte.${since}`),
  }
}

async function main(argv: string[]): Promise<void> {
  const val = (n: string) => { const i = argv.indexOf(`--${n}`); return i < 0 ? undefined : argv[i + 1] ?? '' }
  if (argv.includes('--sql')) { console.log(SQL); return }
  const now = val('now') === undefined ? Date.now() : ms(val('now')!)
  if (Number.isNaN(now)) throw new Error('--now needs a time like 2027-01-04T08:00:00Z')
  const file = val('in'), path = val('ledger') ?? 'ops/revops/ledger.csv'
  // A source that cannot be read becomes a gap with its reason. The other numbers still print.
  let db: Db | string, ledger: Line[] | string
  try { db = file === undefined ? await readDb(now) : unwrap(JSON.parse(readFileSync(file, 'utf8'))) } catch (e) { db = `the database numbers could not be read: ${(e as Error).message}` }
  try { ledger = existsSync(path) ? readLedger(readFileSync(path, 'utf8')) : `no ledger at ${path}` } catch (e) { ledger = `the ledger could not be read: ${(e as Error).message}` }
  console.log(text(board(db, ledger, now), now))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e: Error) => { console.error(e.message); process.exitCode = 1 })
}
