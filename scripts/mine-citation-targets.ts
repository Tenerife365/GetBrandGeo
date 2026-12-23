/**
 * Which pages do AI engines cite when they answer the questions of one BrandGEO account?
 *
 * Read only. It reads stored answers (ai_results) and counts, for every cited page and every domain, in how
 * many answers it appears. One answer counts once per page and once per domain, however often it repeats the
 * link. It writes no row anywhere and calls no AI engine.
 *
 * Where the links come from: ai_results.citations (Google AI Overviews) and links inside response_text
 * (ChatGPT, Grok, Google AI Mode). Gemini, Claude and Perplexity answers are stored without their links, so
 * they can never add to a count. The report says how many answers could be read.
 *
 * Usage (from the repo root, Node 22.18 or newer):
 *   node scripts/mine-citation-targets.ts --client 2 --in rows.json      rows exported with --sql
 *   node scripts/mine-citation-targets.ts --client 2                     reads Supabase with GET requests; needs
 *                                                                        SUPABASE_URL and SUPABASE_SERVICE_KEY
 *   node scripts/mine-citation-targets.ts --client 2 --sql               prints the query for the SQL editor
 * Options: --own getbrandgeo.com   the account's own domain, counted apart
 *          --brand brandgeo        questions that contain this word are left out (they name the brand already)
 *          --scope active|all      active questions only, or stopped ones too (default all)
 *          --history               every stored answer, not only the newest per question and engine
 *          --top 25                rows per table         --json   machine readable output
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export interface Row {
  id: number
  prompt_id: number
  llm: string
  status: string | null
  brand_mentioned: boolean | null
  checked_at: string
  response_text: string | null
  citations: { link?: string | null }[] | null
  prompt_text: string
  is_active: boolean
}
export interface Target { key: string; answers: number; engines: string[]; prompts: number; last: string; pages?: number }
export interface Mined {
  answers: number; named: number; withLinks: number; ownCited: number
  byEngine: Record<string, { answers: number; withLinks: number }>
  pages: Target[]; domains: Target[]
}
export interface Options { own: string; brand: string; scope: 'active' | 'all'; history: boolean }

// Search and answer plumbing, never a page someone wrote.
const PLUMBING = /^(google\.[a-z.]+|(maps|news|images|play|accounts|consent|translate)\.google\.[a-z.]+)$|(^|\.)(gstatic\.com|googleusercontent\.com|schema\.org|w3\.org|bing\.com|example\.(com|org))$/
const TWO_PART = /\.(co|com|org|net|gov|ac)\.[a-z]{2}$/

/** Text around a link is cut off: end punctuation, and a closing bracket that was not opened inside the address. */
function trim(s: string): string {
  let depth = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++
    else if (s[i] === ')' && --depth < 0) { s = s.slice(0, i); break }
  }
  return s.replace(/[\]}>.,;:!?'"*`]+$/, '')
}

/** Tracking parameters, fragments, www and a trailing slash removed. Null when it is no usable web address. */
export function cleanUrl(raw: string): { page: string; domain: string } | null {
  let u: URL
  try { u = new URL(trim(raw.replace(/\\(.)/g, '$1').replace(/&amp;/g, '&'))) } catch { return null }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null
  const host = u.hostname.toLowerCase().replace(/^(www|m|amp)\./, '')
  if (PLUMBING.test(host)) return null
  if (host === 'youtu.be') return { page: `youtube.com/watch?v=${u.pathname.slice(1)}`, domain: 'youtube.com' }
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|gclid|fbclid|ref$|srsltid|hl$|nxtPuid$)/i.test(k)) u.searchParams.delete(k)
  if (/(^|\.)youtube\.com$/.test(host)) for (const k of [...u.searchParams.keys()]) if (k !== 'v' && k !== 'list') u.searchParams.delete(k)
  const q = u.searchParams.toString()
  const parts = host.split('.')
  const domain = parts.slice(TWO_PART.test(host) ? -3 : -2).join('.')
  return { page: host + (u.pathname.replace(/\/+$/, '') || '/') + (q ? `?${q}` : ''), domain }
}

/** Every distinct cited page of one answer. */
export function linksOf(r: Row): { page: string; domain: string }[] {
  const raw = [
    ...(Array.isArray(r.citations) ? r.citations.map(c => c?.link ?? '') : []),
    ...((r.response_text ?? '').match(/https?:\/\/(?:(?!https?:\/\/)[^\s<>"|\]])+/g) ?? []),
  ]
  const out = new Map<string, { page: string; domain: string }>()
  for (const x of raw) { const c = x ? cleanUrl(x) : null; if (c) out.set(c.page, c) }
  return [...out.values()]
}
export function mine(rows: Row[], o: Options): Mined {
  if (!o.brand.trim()) throw new Error('--brand must not be empty')
  const brand = new RegExp([...o.brand.replace(/\s/g, '')].map(c => c.replace(/[^\p{L}\p{N}]/u, '\\$&')).join('\\s?'), 'i')
  let use = rows.filter(r => (r.status ?? 'ok') === 'ok' && (r.response_text ?? '').trim() !== '' &&
    !brand.test(r.prompt_text) && (o.scope === 'all' || r.is_active))
  if (!o.history) {
    const newest = new Map<string, Row>()
    for (const r of use) {
      const k = `${r.prompt_id}|${r.llm}`, had = newest.get(k)
      if (!had || r.checked_at > had.checked_at || (r.checked_at === had.checked_at && r.id > had.id)) newest.set(k, r)
    }
    use = [...newest.values()]
  }
  const byEngine: Mined['byEngine'] = {}
  type Acc = { answers: number; engines: Set<string>; prompts: Set<number>; last: string; pages: Set<string> }
  const pages = new Map<string, Acc>(), domains = new Map<string, Acc>()
  const add = (m: Map<string, Acc>, key: string, r: Row, own: string[]) => {
    const a = m.get(key) ?? { answers: 0, engines: new Set<string>(), prompts: new Set<number>(), last: '', pages: new Set<string>() }
    a.answers++; a.engines.add(r.llm); a.prompts.add(r.prompt_id)
    if (r.checked_at > a.last) a.last = r.checked_at
    own.forEach(p => a.pages.add(p)); m.set(key, a)
  }
  let withLinks = 0, ownCited = 0
  for (const r of use) {
    const e = (byEngine[r.llm] ??= { answers: 0, withLinks: 0 })
    e.answers++
    const all = linksOf(r), links = all.filter(l => l.domain !== o.own)
    if (all.length) { withLinks++; e.withLinks++ }
    if (all.length > links.length) ownCited++
    for (const l of links) add(pages, l.page, r, [])
    for (const d of new Set(links.map(l => l.domain))) add(domains, d, r, links.filter(l => l.domain === d).map(l => l.page))
  }
  const rank = (m: Map<string, Acc>, isDomain: boolean): Target[] => [...m].map(([key, a]) => ({
    key, answers: a.answers, engines: [...a.engines].sort(), prompts: a.prompts.size, last: a.last.slice(0, 10),
    ...(isDomain ? { pages: a.pages.size } : {}),
  })).sort((x, y) => y.answers - x.answers || y.engines.length - x.engines.length || y.prompts - x.prompts || (x.key < y.key ? -1 : 1))
  return { answers: use.length, named: use.filter(r => r.brand_mentioned).length, withLinks, ownCited, byEngine, pages: rank(pages, false), domains: rank(domains, true) }
}

export const sql = (client: number): string => `-- Read only. Export the result as JSON and pass it with --in.
select r.id, r.prompt_id, r.llm, r.status, r.brand_mentioned, r.checked_at, r.response_text, r.citations,
       p.text as prompt_text, p.is_active
from public.ai_results r
join public.prompts p on p.id = r.prompt_id and p.client_id = r.client_id
where r.client_id = ${client} and r.status = 'ok'
order by r.id;`

async function fetchRows(client: number): Promise<Row[]> {
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY
  if (!base || !key) throw new Error('[DATA_GAP] SUPABASE_URL and SUPABASE_SERVICE_KEY are not set. Use --sql, run it in the SQL editor and pass the export with --in.')
  const out: Row[] = []
  for (let from = 0; ; from += 500) {
    const u = `${base}/rest/v1/ai_results?client_id=eq.${client}&status=eq.ok&order=id&offset=${from}&limit=500` +
      '&select=id,prompt_id,llm,status,brand_mentioned,checked_at,response_text,citations,prompts!inner(text,is_active,client_id)'
    const res = await fetch(u, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
    if (!res.ok) throw new Error(`Supabase answered ${res.status}`)
    const page = await res.json() as (Omit<Row, 'prompt_text' | 'is_active'> & { prompts: { text: string; is_active: boolean; client_id: number } })[]
    for (const { prompts: p, ...r } of page) if (p.client_id === client) out.push({ ...r, prompt_text: p.text, is_active: p.is_active })
    if (page.length < 500) return out
  }
}

async function main(argv: string[]): Promise<void> {
  const val = (n: string, d = '') => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv[i + 1] ?? d }
  const client = Number(val('client'))
  if (!Number.isInteger(client) || client < 1) throw new Error('--client <id> is required')
  if (argv.includes('--sql')) { console.log(sql(client)); return }
  const file = val('in')
  const rows = file ? JSON.parse(readFileSync(file, 'utf8')) as Row[] : await fetchRows(client)
  const o: Options = { own: val('own', 'getbrandgeo.com').toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, ''), brand: val('brand', 'brandgeo'), scope: val('scope', 'all') === 'active' ? 'active' : 'all', history: argv.includes('--history') }
  const m = mine(rows, o), top = Number(val('top', '25'))
  if (argv.includes('--json')) { console.log(JSON.stringify({ ...m, pages: m.pages.slice(0, top), domains: m.domains.slice(0, top) }, null, 2)); return }
  console.log(`${m.answers} answers, ${m.named} name the brand, ${m.withLinks} hold links, ${m.ownCited} link to ${o.own}\n`)
  console.log('| Engine | Answers | With links |\n|---|---|---|')
  for (const [k, v] of Object.entries(m.byEngine).sort()) console.log(`| ${k} | ${v.answers} | ${v.withLinks} |`)
  for (const [name, list] of [['Domain', m.domains], ['Page', m.pages]] as const) {
    console.log(`\n| # | ${name} | Answers | Engines | Questions | Last seen |\n|---|---|---|---|---|---|`)
    list.slice(0, top).forEach((t, i) => console.log(`| ${i + 1} | ${t.key} | ${t.answers} | ${t.engines.join(', ')} | ${t.prompts} | ${t.last} |`))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e: Error) => { console.error(e.message); process.exitCode = 1 })
}
