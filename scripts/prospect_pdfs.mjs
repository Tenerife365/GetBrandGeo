#!/usr/bin/env node
/**
 * prospect_pdfs.mjs - prospect reports for a list of brands, saved as PDF files.
 * For the founder's outreach test. It sends nothing to anyone.
 *
 * The list is a CSV file with a header line: domain,agency
 *
 *   $env:INTERNAL_AUDIT_KEY = Read-Host "Key"
 *   node scripts/prospect_pdfs.mjs docs/growth/outbound/agencies.csv
 *
 * With your own questions (at most 10 for each brand), one text file for each domain:
 *   node scripts/prospect_pdfs.mjs docs/growth/outbound/agencies.csv --questions docs/growth/outbound/questions
 * The file is <domain>.txt, one question on a line. Its first line must be "# checked".
 * Whoever read the questions writes that line. Without it nothing is asked.
 *
 * Options:
 *   --dry          show the list and the estimated cost, call nothing
 *   --out <dir>    default: docs/growth/outbound/prospect-pdfs (git-ignored)
 *   --base <url>   default: https://app.getbrandgeo.com
 *
 * A file that is already there is skipped, so a stopped run can be started again.
 * Needs Node 22 or newer and Google Chrome. The report links are never printed:
 * anyone who holds one can open the report.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const COST_EUR = 1.17   // estimateAuditCost(FULL_ENGINES, 6) on 2026-12-23
const COST_QUESTIONS = 6
const MAX_QUESTIONS = 10
const MAX_ROWS = 40
const POLL_MS = 3000
const WAIT_MS = 180_000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** CSV with quotes. Returns [{ domain, agency }]; throws on a line it cannot use. */
export function readList(text) {
  const rows = []
  let row = [], cell = '', quoted = false
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const lines = rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some(Boolean))
  const head = (lines.shift() || []).map((h) => h.toLowerCase())
  const d = head.indexOf('domain'), a = head.indexOf('agency')
  if (d < 0 || a < 0) throw new Error('The first line must name the columns: domain,agency')
  return lines.map((r, i) => {
    const domain = (r[d] || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')
    const agency = (r[a] || '').slice(0, 80)
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) || !agency) throw new Error(`Line ${i + 2}: a domain and an agency are needed`)
    return { domain, agency }
  })
}

/** The questions of one brand. Throws when nobody has checked them, or when one names the brand. */
export function readQuestions(text, domain) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  if (!/^#\s*checked\b/i.test(lines[0] || '')) throw new Error('the first line is not "# checked": read the questions first')
  const list = lines.filter((l) => !l.startsWith('#'))
  if (!list.length || list.length > MAX_QUESTIONS) throw new Error(`1 to ${MAX_QUESTIONS} questions are needed, found ${list.length}`)
  if (new Set(list.map((q) => q.toLowerCase())).size !== list.length) throw new Error('a question is there twice')
  const flat = (v) => v.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const root = flat(domain.split('.')[0])
  for (const q of list) {
    if (q.length < 8 || q.length > 300) throw new Error(`a question must have 8 to 300 characters: ${q.slice(0, 60)}`)
    if (root.length > 3 && flat(q).includes(root)) throw new Error(`a question names the brand: ${q.slice(0, 60)}`)
  }
  return list
}

export function fileName({ domain, agency }) {
  const safe = (v) => v.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
  return `${safe(agency)} - ${safe(domain)}.pdf`
}

async function startAudit(base, key, domain, questions) {
  const res = await fetch(`${base}/.netlify/functions/audit-domain`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Key': key },
    body: JSON.stringify({ domain, depth: 'full', ...(questions ? { questions } : {}) }),
  })
  const d = await res.json().catch(() => ({}))
  if (!res.ok || !d.token) throw new Error(d.error || `the check did not start (${res.status})`)
  // A wrong key is not refused, it is treated as a visitor: one engine only.
  if (d.status !== 'collecting') throw new Error('the key was not accepted')
  // A server without this feature would ask its own six questions and say nothing.
  if (questions && d.own_questions !== questions.length) throw new Error('the live app does not take your questions yet')
  return d.token
}

async function waitReady(base, token) {
  const end = Date.now() + WAIT_MS
  while (Date.now() < end) {
    const d = await fetch(`${base}/.netlify/functions/get-audit-report?token=${encodeURIComponent(token)}`).then((r) => r.json()).catch(() => ({}))
    if (d.status === 'ready') return
    if (d.status === 'error') throw new Error(d.error_message || 'the check failed')
    await sleep(POLL_MS)
  }
  throw new Error('no result after 3 minutes')
}

function chromePath() {
  const found = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
  ].find((p) => p && existsSync(p))
  if (!found) throw new Error('Google Chrome was not found. Set CHROME_PATH.')
  return found
}

/** One headless Chrome for the whole run. */
export async function openPrinter() {
  const profile = mkdtempSync(join(tmpdir(), 'bg-pdf-'))
  const chrome = spawn(chromePath(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
  const portFile = join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 80 && !existsSync(portFile); i++) await sleep(150)
  await sleep(150)
  const port = readFileSync(portFile, 'utf8').split('\n')[0]
  let target
  for (let i = 0; i < 40 && !target; i++) {
    target = (await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).catch(() => [])).find((t) => t.type === 'page')
    if (!target) await sleep(150)
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
  let id = 0
  const open = new Map()
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && open.has(m.id)) { open.get(m.id)(m); open.delete(m.id) } }
  const call = (method, params = {}) => new Promise((ok, no) => {
    open.set(++id, (m) => (m.error ? no(new Error(m.error.message)) : ok(m.result)))
    ws.send(JSON.stringify({ id, method, params }))
  })
  const value = async (expression) => (await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value
  return {
    async print(url, file) {
      // A change after the # alone does not load the page again.
      await call('Page.navigate', { url: 'about:blank' })
      await call('Page.navigate', { url })
      const end = Date.now() + 45_000
      while (!(await value("!!document.querySelector('[data-report-ready]')").catch(() => false))) {
        if (Date.now() > end) throw new Error('the report page did not open')
        await sleep(250)
      }
      await value('document.fonts.ready.then(() => true)')
      await sleep(1200)   // the logo
      const { data } = await call('Page.printToPDF', { printBackground: true, preferCSSPageSize: true })
      writeFileSync(file, Buffer.from(data, 'base64'))
    },
    async close() {
      await call('Browser.close').catch(() => undefined)
      chrome.kill()
      await sleep(400)
      try { rmSync(profile, { recursive: true, force: true }) } catch { /* Chrome may still hold a file; it is in the temp folder */ }
    },
  }
}

async function main() {
  const args = process.argv.slice(2)
  const opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1] }
  const list = args.find((a, i) => !a.startsWith('--') && !['--out', '--base', '--questions'].includes(args[i - 1]))
  if (!list) throw new Error('Name the CSV file: node scripts/prospect_pdfs.mjs <file.csv> [--dry]')
  const out = resolve(opt('--out', 'docs/growth/outbound/prospect-pdfs'))
  const base = opt('--base', 'https://app.getbrandgeo.com').replace(/\/$/, '')

  const all = readList(readFileSync(list, 'utf8'))
  if (all.length > MAX_ROWS) throw new Error(`At most ${MAX_ROWS} lines in one run`)
  const todo = all.filter((r) => !existsSync(join(out, fileName(r))))
  const old = args.includes('--questions') ? all.length - todo.length : 0
  if (old) console.log(`${old} already there and kept as they are. If you changed their questions, delete the PDF first.`)
  // Every file is read before the first question is asked, so a list never stops halfway for a missing file.
  const folder = args.includes('--questions') ? opt('--questions', '') : null
  if (folder !== null && (!folder || folder.startsWith('--'))) throw new Error('Name the folder after --questions')
  for (const r of todo) {
    if (folder === null) continue
    try { r.questions = readQuestions(readFileSync(join(folder, `${r.domain}.txt`), 'utf8'), r.domain) } catch (e) { throw new Error(`${r.domain}: ${e.code === 'ENOENT' ? `no file ${r.domain}.txt` : e.message}`) }
  }
  const cost = todo.reduce((sum, r) => sum + COST_EUR * (r.questions ? r.questions.length / COST_QUESTIONS : 1), 0)
  console.log(`${all.length} in the list, ${all.length - todo.length} already done, ${todo.length} to make, about EUR ${cost.toFixed(2)}`)
  if (args.includes('--dry')) { todo.forEach((r) => { console.log(`  ${r.domain}  for ${r.agency}`); (r.questions || []).forEach((q) => console.log(`      ${q}`)) }); return }
  if (!todo.length) return
  const key = process.env.INTERNAL_AUDIT_KEY
  if (!key) throw new Error('Set INTERNAL_AUDIT_KEY first')

  mkdirSync(out, { recursive: true })
  const printer = await openPrinter()
  let failed = 0
  try {
    for (const r of todo) {
      const t = Date.now()
      try {
        const token = await startAudit(base, key, r.domain, r.questions)
        await waitReady(base, token)
        await printer.print(`${base}/audit/${encodeURIComponent(token)}/report#by=${encodeURIComponent(r.agency)}`, join(out, fileName(r)))
        console.log(`ok     ${r.domain}  ${Math.round((Date.now() - t) / 1000)} s`)
      } catch (e) {
        failed++
        console.log(`FAILED ${r.domain}  ${e.message}`)
        if (/key was not accepted|does not take your questions/.test(e.message)) break
      }
    }
  } finally { await printer.close() }
  console.log(`Saved in ${out}`)
  if (failed) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1 })
}
