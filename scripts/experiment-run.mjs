#!/usr/bin/env node
/**
 * One run of the "Not named to named" experiment: every question on every engine, once.
 *
 * It uses the engine code of the product (netlify/functions/_collect.js), so the questions are asked the same
 * way, but it runs on this computer and adds lines to a local file. It never opens the database, so no stored
 * customer answer or score changes. It does use up provider balance: with the product's own keys, 720 Google AI
 * Mode searches in six weeks come out of the search pool that customers use. Check that pool first.
 * Google AI Mode is limited to one check a month in the product; that limit is in the queue, not here, which is
 * why the experiment cannot use the normal schedule.
 *
 * Files:
 *   plan.json     from experiment-tracker.ts --assign. Public: codes and questions, no names.
 *   brands.json   private: { "A": { market_id, market_label, region_label?, client_config: { brand_aliases: [], brand_website } } }
 *   rows.jsonl    one line per answer, only ever added to
 *
 * Without --go it only prints what it would ask and what that costs.
 *   node scripts/experiment-run.mjs --screen questions.json --brands brands.json --rows screen.jsonl --run 1 [--go]
 *   node scripts/experiment-run.mjs --plan plan.json --brands brands.json --rows rows.jsonl --run 1 [--go]
 *   node scripts/experiment-run.mjs --plan plan.json --brands brands.json --rows rows.jsonl --run 1 --close "complete"
 *
 * --go needs OPENAI_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY and SERPAPI_KEY in the environment. Start the
 * same command again after a stop or an outage: it asks only the cells that have no good answer. Run 2 starts
 * only when run 1 is closed, and a closed run is never filled in later. A run that could not take place is
 * closed too, with its reason.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { ENGINES, RUNS, checkPlan } from './experiment-tracker.ts'

const require = createRequire(import.meta.url)
const { buildAliasRegex, matchesAlias } = require('../brandgeo-dashboard/netlify/functions/_analysis.js')

// Average cost of one answer in the last 30 days, EUR, read from ai_results on 23 December 2026 (gpt-5.5 for ChatGPT).
export const COST_EUR = { chatgpt: 0.0903, gemini: 0.032, perplexity: 0.0051, google_ai: 0.046 }
const KEYS = ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'SERPAPI_KEY']
const AT_ONCE = 3

export function readRows(file) {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l, i) => {
    try { return JSON.parse(l) } catch { throw new Error(`Line ${i + 1} of ${file} is cut off. Delete that line, its answer is asked again.`) }
  })
}

/** What a reader sees: link targets, web addresses and e-mail addresses taken out. A source link to the brand's new
 *  page is not a mention of the brand. */
export const readable = (text) => String(text ?? '')
  .replace(/\]\((?:[^()\n]|\([^()\n]*\))*\)/g, ']')
  .replace(/\S+@\S+\.\S+/g, ' ')
  .replace(/https?:\/\/\S+/g, ' ')
  .replace(/(?:[\p{L}\p{N}-]+\.)+[a-z]{2,24}(?![\p{L}\p{N}])(?:\/\S*)?/gu, ' ')

export const namedIn = (text, aliases) => matchesAlias(readable(text), aliases.map(buildAliasRegex).filter(Boolean))
const host = (site) => String(site).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')
export const linksTo = (row, site) => new RegExp(`(?<![a-z0-9-])${host(site).replace(/\./g, '\\.')}(?![a-z0-9-]|\\.[a-z0-9])`, 'i')
  .test(`${row.response_text ?? ''} ${JSON.stringify(row.citations ?? '')}`)

/** A wrong brand file would turn every answer into a false "not named", so it is refused before anything is paid. */
export function checkBrands(questions, brands) {
  for (const b of new Set(questions.map((q) => q.brand))) {
    const x = brands?.[b], c = x?.client_config, aliases = c?.brand_aliases
    const bad = (why) => { throw new Error(`Brand ${b}: ${why}`) }
    const filled = (v) => typeof v === 'string' && v.trim() !== '' && !v.includes('[')
    if (!Array.isArray(aliases) || !aliases.length || !aliases.every(filled)) bad('brand_aliases is missing or not filled in')
    if (!filled(c.brand_website) || !host(c.brand_website).includes('.')) bad('brand_website is missing or not filled in')
    if (!/^[A-Z]{2}$/.test(x.market_id ?? '') || !filled(x.market_label)) bad('market_id or market_label is missing or not filled in')
    for (const a of aliases) if (!namedIn(`We often hear about ${a} here`, [a])) bad(`the name "${a}" would never be found`)
    for (const q of questions) if (q.brand === b && namedIn(q.text, aliases)) bad(`question ${q.id} contains the brand's name`)
  }
}

/** The cells of this run that still have no good answer, grouped per question. Runs go strictly one after the other. */
export function openCells(questions, rows, run, { runs = RUNS, inOrder = true } = {}) {
  if (!Number.isInteger(run) || run < 1 || run > runs) throw new Error(`--run must be 1 to ${runs}`)
  if (inOrder) {
    const next = rows.filter((r) => r.closed !== undefined).length + 1
    if (run < next) throw new Error(`Run ${run} is closed`)
    if (run > next) throw new Error(`Close run ${next} first`)
  }
  const good = new Set(rows.filter((r) => r.run === run && r.status === 'ok').map((r) => `${r.prompt_id}|${r.llm}`))
  return questions.map((q) => ({ q, engines: ENGINES.filter((e) => !good.has(`${q.id}|${e}`)) })).filter((x) => x.engines.length)
}
export const costOf = (cells) => cells.reduce((sum, c) => sum + c.engines.reduce((s, e) => s + COST_EUR[e], 0), 0)

const list = (v) => { try { const l = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(l) ? l : [] } catch { return [] } }

export async function runAll(brands, cells, run, { collect, save, log = () => {} }) {
  const queue = [...cells]
  let good = 0, failed = 0
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const b = brands[c.q.brand]
      let rows
      try {
        ({ rows } = await collect(c.engines, {
          prompt_id: c.q.id, prompt_text: c.q.text, client_id: null, client_config: b.client_config,
          market_label: b.market_label, region_label: b.region_label ?? null, market_id: b.market_id, worker: true, plan: 'growth_pro',
        }))
      } catch (e) {
        rows = c.engines.map((llm) => ({ llm, status: 'error', error_code: 'exception', response_text: String(e?.message ?? e).slice(0, 500) }))
      }
      for (const r of rows) {
        // Gemini falls back to an answer without web search. It cannot see a new page, so it is a failed check here.
        const blind = r.status === 'ok' && /\/ungrounded$/.test(r.model ?? ''), ok = r.status === 'ok' && !blind
        if (ok) good++; else failed++
        save({
          run, brand: c.q.brand, prompt_id: c.q.id, llm: r.llm, model: r.model ?? null, checked_at: r.checked_at ?? new Date().toISOString(),
          status: ok ? 'ok' : 'error', error_code: blind ? 'no_web_search' : r.error_code ?? null,
          named: ok ? namedIn(r.response_text, b.client_config.brand_aliases) : null, linked: ok ? linksTo(r, b.client_config.brand_website) : null,
          position: ok ? r.brand_position ?? null : null, competitors: ok ? list(r.competitors_mentioned) : [],
          cost_eur: r.cost_eur ?? null, response_text: r.response_text ?? null, citations: r.citations ?? null,
        })
      }
      log(`${c.q.brand} ${c.q.id}: ${rows.map((r) => `${r.llm} ${r.status}`).join(', ')}`)
    }
  }))
  return { good, failed }
}

async function main(argv) {
  const val = (n) => { const i = argv.indexOf(`--${n}`); return i < 0 ? '' : argv[i + 1] ?? '' }
  const file = val('plan') || val('screen'), screening = !val('plan'), run = Number(val('run'))
  if (!file || !val('brands') || !val('rows')) throw new Error('Give --plan (or --screen), --brands, --rows and --run')
  const source = JSON.parse(readFileSync(file, 'utf8')), brands = JSON.parse(readFileSync(val('brands'), 'utf8')), { questions } = source
  if (!screening) checkPlan(source)
  checkBrands(questions, brands)
  const cells = openCells(questions, readRows(val('rows')), run, screening ? { runs: 2, inOrder: false } : {})
  const n = cells.reduce((s, c) => s + c.engines.length, 0), save = (row) => appendFileSync(val('rows'), JSON.stringify(row) + '\n')
  if (argv.includes('--close')) {
    if (screening) throw new Error('Screening rounds are not closed')
    if (!val('close').trim() || val('close').startsWith('--')) throw new Error('Give a reason: --close "complete"')
    save({ run, closed: val('close'), at: new Date().toISOString() })
    console.log(`Run ${run} is closed with ${n} answers missing. Nothing can be added to it.`)
    return
  }
  console.log(`${screening ? 'Screening round' : 'Run'} ${run}: ${n} answers to ask, about EUR ${costOf(cells).toFixed(2)}`)
  if (!argv.includes('--go')) { console.log('Nothing was asked. Add --go to start.'); return }
  const noKey = KEYS.filter((k) => !process.env[k])
  if (noKey.length) throw new Error(`Missing in the environment: ${noKey.join(', ')}`)
  delete process.env.ANTHROPIC_API_KEY // the product would use it to tidy competitor names, a cost this study does not need
  const { collectEngines } = require('../brandgeo-dashboard/netlify/functions/_collect.js')
  const r = await runAll(brands, cells, run, { collect: collectEngines, save, log: console.log })
  console.log(`${r.good} good answers, ${r.failed} failed.${r.failed ? ' Start the same command again for the failed ones.' : ''}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1 })
}
