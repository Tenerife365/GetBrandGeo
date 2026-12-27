/** report_paper.test.js - what the printed report claims. node tests/report_paper.test.js */
const path = require('path')
require('./helpers/ts_require')
const P = require(path.join(__dirname, '..', 'src', 'lib', 'views', 'reportPaper.ts'))
const { computeAuditScore, buildResultMap } = require('../netlify/functions/_score')

let passed = 0, failed = 0
function check(name, fn) { try { fn(); passed++ } catch (e) { failed++; console.log('FAIL', name, e.message) } }
const eq = (a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(x + ' !== ' + y) }

// cell: [question, engine, position or 0 when not named, companies, text]
const row = ([q, engine, pos, others = [], snippet = null]) => ({
  prompt_id: q, prompt: `Question ${q}`, engine, brand_mentioned: pos > 0, brand_position: pos || null, sentiment: pos ? 'positive' : 'neutral',
  competitors_mentioned: others.length ? JSON.stringify(others.map((name, i) => ({ name, pos: i + 1 }))) : null, snippet,
})
const audit = (cells, extra = {}) => ({
  domain: 'northwind-books.example.com', brand_name: 'Northwind Books', checked_at: '2026-12-23T10:00:00Z', ai_score: 12, dimensions: {},
  engines_used: ['chatgpt', 'gemini', 'claude', 'perplexity', 'google_ai'], engine_results: cells.map(row), ...extra,
})
const paper = (cells, extra, opts) => { const { brandName, view } = P.auditReportView(audit(cells, extra)); return P.buildReportPaper(view, { brandName, ...opts }) }

const A = 'Ledgerly', B = 'Tallycraft'
const CELLS = [
  [1, 'chatgpt', 0, [A, B], `For a bakery, many people pick **${A}**. It files returns on its own.`],
  [1, 'claude', 0, [A], `Good options exist. ${A} is the simplest one here.`],
  [1, 'gemini', 0, [A], `${A} is popular.`],
  [2, 'chatgpt', 1, [A], 'Northwind Books comes first.'],
  [2, 'claude', 0, [], 'It depends on your size.'],
  [3, 'perplexity', 0, [B], `[${B}](https://t.example.com/x) is often named for teams.`],
]
const m = paper(CELLS)

check('finding: counts are answers, and the company named most is the rival', () => {
  eq([m.named, m.checked], [1, 6])
  eq(m.finding, `Northwind Books is named in 1 of 6 AI answers to buyer questions, while ${A} appears in 4.`)
  eq(m.share, [{ name: A, answers: 4, you: false }, { name: B, answers: 2, you: false }, { name: 'Northwind Books', answers: 1, you: true }])
})
check('finding: level, ahead and alone are said as they are', () => {
  const line = (n, r) => P.findingLine('Acme', n, 9, r === null ? null : { name: 'Zed', answers: r, you: false })
  eq(line(3, 3).endsWith('level with Zed.'), true)
  eq(line(5, 2).endsWith('The next company, Zed, appears in 2.'), true)
  eq(line(0, null), 'Acme is named in 0 of 9 AI answers to buyer questions.')
})
check('engine table: "instead" needs an answer that leaves the brand out and names a company', () => {
  const e = id => { const x = m.engines.find(y => y.id === id); return [x.checked, x.named, x.instead, x.rival && x.rival.name] }
  eq(e('chatgpt'), [2, 1, 1, A])
  eq(e('claude'), [2, 0, 1, A])
  eq(e('perplexity'), [1, 0, 1, B])
  eq(e('google_ai'), [0, 0, 0, null])
})
check('one name written twice in an answer is one answer', () => {
  const x = paper([[1, 'chatgpt', 0, [A, A.toUpperCase()]], [2, 'chatgpt', 0, []]])
  eq(x.share[0], { name: x.share[0].name, answers: 1, you: false })
})
check('the brand itself is never its own rival', () => {
  eq(paper([[1, 'chatgpt', 0, ['Northwind Books', A]]]).share.filter(s => !s.you).map(s => s.name), [A])
})
check('questions run weakest first', () => eq(m.questions.map(q => [q.id, q.named, q.checked]), [[1, 0, 3], [3, 0, 1], [2, 1, 2]]))

check('excerpts: real words around the name, never from an answer that used Google', () => {
  eq(m.excerpts.map(x => [x.engine, x.company, x.text]), [
    ['ChatGPT', A, `For a bakery, many people pick ${A}. It files returns on its own.`],
    ['Perplexity', B, `${B} is often named for teams.`],
  ])
  eq(paper([[1, 'gemini', 0, [A], `${A} is popular.`], [2, 'google_ai', 0, [A], `${A} is popular.`]]).excerpts, [])
})
check('six questions, three fixes and two excerpts fit on page 3', () => {
  const x = paper([1, 2, 3, 4, 5, 6].flatMap(q => ['chatgpt', 'claude'].map(e => [q, e, 0, [A, B], `${A} is the one most people start with, because the bank feed works on day one and the report is easy to read.`])))
  eq([x.shown.length, x.fixes.length, x.excerpts.length, x.appendix.length], [6, 3, 2, 0])
})
check('excerpts: a long answer is cut at a word and says so', () => {
  const t = 'Start here. ' + 'filler words go on '.repeat(40) + `then ${A} appears. ` + 'more text follows '.repeat(40)
  const x = P.excerptAround(t, A, 200)
  if (!x.includes(A) || !x.startsWith('... ') || x.length > 210) throw new Error(x)
  eq(P.excerptAround(`Pick ${A}. It is simple and fil`, A, 200), `Pick ${A}. It is simple and ...`)
  eq(P.excerptAround(`1. **${A}** is first.\n2. **${B}** is next.`, A), `${A} is first. ${B} is next.`)
  eq(P.excerptAround('No such name here.', A), null)
  eq(P.shortQuestion('Best tools that connect to a bank'), 'Best tools that connect to a bank')
  eq(P.shortQuestion('word '.repeat(60)).endsWith(' ...'), true)
  eq(P.excerptAround(null, A), null)
})

check('fixes: three, each tied to an answer', () => {
  eq(m.fixes.length, 3)
  eq(m.fixes[0].title, 'Answer this question on one page: "Question 1"')
  eq(m.fixes[0].why, `Northwind Books is not in any of the 3 answers. Named there: ${A}, ${B}.`)
  eq(m.fixes[1].title, 'Close the gap on Gemini')
  eq(m.fixes[1].why, 'Named in 0 of 1 answer there, against 1 of 2 on ChatGPT.')
})
check('fixes: nothing invented for a brand named everywhere', () => {
  eq(paper([[1, 'chatgpt', 1], [2, 'chatgpt', 2], [1, 'claude', 1]]).fixes, [])
})
check('fixes: stored recommendations come first, without an action they are left out', () => {
  eq(paper(CELLS, {}, { recs: [{ title: 'R1', action: 'Do it' }, { title: 'R2', action: null }] }).fixes.map(f => f.title).slice(0, 2), ['R1', 'Answer this question on one page: "Question 1"'])
})
check('no text promises a place or a result', () => {
  const all = JSON.stringify(m) + P.DRIFT_NOTE
  if (/guarantee|will rank|ensure|[\u2013\u2014]/i.test(all)) throw new Error('claim or dash')
})

check('a company in every answer leads, however many others are ranked', () => {
  const cells = []
  for (let q = 1; q <= 24; q++) for (const e of ['chatgpt', 'claude', 'perplexity']) cells.push([q, e, 0, [`Rival${q}${e}`, `Other${q}${e}`]])
  const big = cells.map(row).map(r => ({ ...r, competitors_mentioned: JSON.stringify([...JSON.parse(r.competitors_mentioned), { name: 'Bigrival', pos: 99 }]) }))
  const { view, brandName } = P.auditReportView(audit([], { engine_results: big, engines_used: ['chatgpt', 'claude', 'perplexity'] }))
  eq(P.buildReportPaper(view, { brandName }).share[0], { name: 'Bigrival', answers: 72, you: false })
})
check('a large client is worked out without a freeze', () => {
  const cells = []
  for (let q = 1; q <= 150; q++) for (const e of ['chatgpt', 'gemini', 'claude', 'perplexity', 'google_ai']) cells.push([q, e, 0, [A, B, `Firm${q}`, `House${q}`]])
  const { view, brandName } = P.auditReportView(audit(cells))
  const t = Date.now(); const x = P.buildReportPaper(view, { brandName }); const ms = Date.now() - t
  if (ms > 2500) throw new Error(`${ms} ms`)
  eq(x.appendix.flat().length, 60)
  eq(x.appendix.every(p => p.length > 0 && p.length < 26), true)
})
check('long questions and names give page 3 less, never more', () => {
  const long = 'Which accounting software would you recommend for a family bakery with three shops, eleven employees and one part time bookkeeper in the south?'
  const cells = [1, 2, 3, 4, 5, 6].flatMap(q => ['chatgpt', 'claude'].map(e => row([q, e, 0, ['The Extraordinarily Long Company Name of Accounting', B, A], `${B} is good.`]))).map(r => ({ ...r, prompt: `${long} ${r.prompt_id}` }))
  const { view, brandName } = P.auditReportView(audit([], { engine_results: cells, engines_used: ['chatgpt', 'claude'] }))
  const x = P.buildReportPaper(view, { brandName, recs: [{ title: long + long, action: 'Do this. '.repeat(60) }] })
  eq(x.shown.length < 6 && x.shown.length >= 3, true)
  eq(x.appendix.flat().length, 6)
  eq(x.fixes.every(f => f.title.length < 180), true)
  eq(x.share.every(s => s.name.length <= 40), true)
})

check('snapshot: the published figure without history, the range with it', () => {
  eq(P.snapshotLine(null), P.DRIFT_NOTE)
  eq(P.snapshotLine({ state: 'building', low: 1, high: 2, weeks: [], measured: 2 }), P.DRIFT_NOTE)
  eq(P.snapshotLine({ state: 'moving', low: 61, high: 73, weeks: [], measured: 4 }).includes('ran between 61 and 73'), true)
})
check('the page shows the score the audit stored', () => {
  const cells = CELLS.map(row)
  const { dimensions, aiScore } = computeAuditScore([1, 2, 3], buildResultMap(cells), audit([]).engines_used)
  const { view } = P.auditReportView(audit(CELLS, { ai_score: aiScore, dimensions }))
  eq([view.dash.score.aiScore, view.dash.score.dimensions.recognition], [aiScore, dimensions.recognition])
})
check('a domain stands in for a missing brand name', () => eq(P.auditReportView(audit(CELLS, { brand_name: null })).brandName, 'northwind-books.example.com'))

check('the method sentence: only what was done, and only for audits that carry the mark', () => {
  const said = (engines, mark, market) => P.auditMethod({ ...audit([]), market, engine_results: engines.map((engine) => ({ ...row([1, engine, 0]), ...(engine === 'google_ai' || !mark ? {} : { told_buyer: true }), ...(engine === 'gemini' ? { grounded: true } : {}) })) })
  eq(said(['chatgpt', 'claude'], true, 'United Kingdom'), 'Each engine was told that the question comes from a buyer, and to use local context for the United Kingdom where it applies.')
  eq(said(['chatgpt', 'google_ai'], true, 'Spain'), 'Each engine except Google AI Mode was told that the question comes from a buyer, and to use local context for Spain where it applies.')
  eq(said(['google_ai'], true, 'Spain'), '')
  eq(said(['chatgpt', 'gemini'], false, 'Spain'), 'Gemini searched the web for 1 of its 1 answer.')
})

console.log(`report_paper: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
