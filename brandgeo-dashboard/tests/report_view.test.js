const fs = require('fs')
const path = require('path')
require('./helpers/ts_require')
const L = f => require(path.join(__dirname, '..', 'src', 'lib', f))
const M = L('metrics.ts')
const D = L('views/dashboardView.ts')
const R = L('views/reportView.ts')
const F = require('./fixtures/results-fixture')

let passed = 0, failed = 0
function check(name, fn) {
  try { fn(); passed++ } catch (e) { failed++; console.log('FAIL', name, e.message) }
}
const eq = (a, b) => {
  const x = JSON.stringify(a), y = JSON.stringify(b)
  if (x !== y) throw new Error(x + ' !== ' + y)
}

const rows = M.deriveLatestRows(F.history)
const activePrompts = F.prompts.filter(p => F.activePromptIds.includes(p.id))
const base = { rows, activePrompts, prompts: F.prompts, activeEngines: F.activeEngines, periodDays: 30, brandName: 'Northwind' }
const dash = D.buildDashboardView({ rows, activePrompts, prompts: F.prompts, activeEngines: F.activeEngines, history: null })
const v = R.buildReportView({ ...base, history: null })

check('score, mention rate and engines equal the Overview', () => {
  eq(v.dash.score, dash.score); eq(v.dash.mention, dash.mention); eq(v.dash.engineDetail, dash.engineDetail)
})
check('every active question lands in exactly one group', () =>
  eq(v.named.length + v.notNamed.length + v.uncheckedCount, activePrompts.length))
check('question counts add up to the answers checked and named', () => {
  const all = [...v.named, ...v.notNamed]
  eq(all.reduce((n, p) => n + p.checked, 0), dash.mention.checked)
  eq(all.reduce((n, p) => n + p.mentioned, 0), dash.mention.mentioned)
})
check('not named really means zero mentions', () => eq(v.notNamed.every(p => p.mentioned === 0 && p.checked > 0), true))
check('named questions run from most to least named', () => {
  const s = v.named.map(p => p.mentioned / p.checked)
  eq(s, s.slice().sort((a, b) => b - a))
})
check('names list holds the brand once and is sorted', () => {
  eq(v.names.filter(n => n.you).map(n => [n.name, n.count]), [['Northwind', dash.mention.mentioned]])
  const c = v.names.map(n => n.count)
  eq(c, c.slice().sort((a, b) => b - a))
})
check('no history means no period, not a zero', () => eq(v.period, null))
check('an empty period has no rate', () => {
  const p = R.buildReportView({ ...base, history: [] }).period
  eq(p, { days: 30, checks: 0, rate: null, previousChecks: 0, previousRate: null })
  eq(R.periodSentence(p), 'No checks ran in the last 30 days.')
})
check('period compares with the equal period before', () => {
  const now = Date.parse('2026-12-22T12:00:00Z')
  const h = (id, days, hit) => ({
    id, prompt_id: activePrompts[id % 2].id, llm: F.activeEngines[0], brand_mentioned: hit, brand_position: null,
    checked_at: new Date(now - days * 86400000).toISOString(), response_snippet: 'A full answer about vendors.',
  })
  // Two questions, one engine: the snapshot is as small, so two pairs are enough.
  const few = { ...base, rows: rows.filter(r => r.llm === F.activeEngines[0]).slice(0, 2), nowMs: now }
  const old = [h(2, 31, false), h(1, 40, false)]
  eq(R.buildReportView({ ...few, history: [h(4, 1, true), h(3, 2, false), ...old, h(0, 70, true)] }).period,
    { days: 30, checks: 2, rate: 50, previousChecks: 2, previousRate: 0 })
  // Only the newest answer of a question counts, as on the Overview.
  eq(R.buildReportView({ ...few, history: [h(4, 1, true), h(3, 2, true), h(6, 9, false), h(5, 9, false), ...old] }).period.rate, 100)
  // An archived question does not move the comparison.
  eq(R.buildReportView({ ...few, history: [h(4, 1, true), h(3, 2, false), ...old, { ...h(8, 35, true), prompt_id: 987654 }] }).period.previousRate, 0)
  // Full snapshot, two pairs: too few of the same questions, so no change is claimed.
  const thin = R.buildReportView({ ...base, nowMs: now, history: [h(4, 1, true), h(3, 2, false), ...old] }).period
  eq([thin.previousChecks, thin.previousRate], [2, null])
  eq(R.periodSentence(thin).includes('Too few of the same questions'), true)
})
const P = o => ({ days: 30, checks: 10, rate: 40, previousChecks: 10, previousRate: 40, ...o })
check('sentence: up, down, same, first period, one answer', () => {
  eq(R.periodSentence(P({ previousRate: 30 })), 'In the last 30 days, 40% of 10 checked answers named the brand, up from 30% in the 30 days before, on the same questions and engines.')
  eq(R.periodSentence(P({ previousRate: 55 })).includes('down from 55%'), true)
  eq(R.periodSentence(P({})).includes('the same as'), true)
  eq(R.periodSentence(P({ previousRate: null, previousChecks: 0 })).includes('no earlier period'), true)
  eq(R.periodSentence(P({ checks: 1 })).includes('1 checked answer named'), true)
})
check('file name drops characters Windows refuses', () =>
  eq(R.reportTitle('A/B: "Test" <Co>', new Date(2026, 0, 5)), 'A B Test Co AI visibility report 2026-01-05'))
check('no dashes and no PDF library', () => {
  const src = ['src/pages/ClientReport.tsx', 'src/lib/views/reportView.ts'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('')
  eq(/[\u2013\u2014]/.test(src), false)
  eq(/jspdf|html2canvas|pdfmake/i.test(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')), false)
})

console.log(`report_view: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
