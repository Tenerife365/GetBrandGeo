const path = require('path')
require('./helpers/ts_require')
const L = f => require(path.join(__dirname, '..', 'src', 'lib', f))
const M = L('metrics.ts')
const D = L('views/dashboardView.ts')
const F = require('./fixtures/results-fixture')

let passed = 0, failed = 0
function check(name, fn) {
  try { fn(); passed++ } catch (e) { failed++; console.log('FAIL', name, e.message) }
}
const eq = (a, b) => {
  const x = JSON.stringify(a), y = JSON.stringify(b)
  if (x !== y) throw new Error(x + ' !== ' + y)
}

const DAY = 86_400_000
const NOW = new Date('2026-11-10T12:00:00Z').getTime()
const iso = d => new Date(NOW - d * DAY).toISOString()
const row = (d, m, pos) => ({ checked_at: iso(d), brand_mentioned: m, brand_position: pos === undefined ? null : pos })

// splitPeriods
check('split: all time keeps every row current', () => {
  const rs = [row(1, true, 1), row(100, false)]
  const s = D.splitPeriods(rs, null, NOW)
  eq([s.current.length, s.previous.length], [2, 0])
})
check('split: zero or negative window is all time', () => {
  eq(D.splitPeriods([row(1, true)], 0, NOW).previous.length, 0)
  eq(D.splitPeriods([row(1, true)], -7, NOW).previous.length, 0)
})
check('split: 7 day window separates current from previous', () => {
  const rs = [row(1, true), row(6, true), row(8, false), row(13, false), row(20, true)]
  const s = D.splitPeriods(rs, 7, NOW)
  eq([s.current.length, s.previous.length], [2, 2])
})
check('split: invalid dates are dropped', () => {
  const s = D.splitPeriods([{ checked_at: 'nope' }, row(1, true)], 7, NOW)
  eq([s.current.length, s.previous.length], [1, 0])
})

// rates
check('rowsMentionRate empty is null', () => eq(D.rowsMentionRate([]), null))
check('rowsMentionRate rounds', () => eq(D.rowsMentionRate([row(1, true), row(1, false), row(1, false)]), 33))
check('rowsAvgPosition ignores unranked and unmentioned', () => {
  eq(D.rowsAvgPosition([row(1, true, 2), row(1, true, 4), row(1, true), row(1, false, 1)]), 3)
  eq(D.rowsAvgPosition([row(1, true)]), null)
})

// deltas
check('deltas: both sides present', () => {
  const cur = [row(1, true, 2), row(2, true, 2), row(3, false)]
  const prev = [row(9, true, 4), row(10, false)]
  const d = D.computePeriodDeltas(cur, prev)
  eq(d.mentionRate, 67 - 50)
  eq(d.avgPosition, -2)
  eq(d.checks, 50)
})
check('deltas: empty previous gives null for all', () => {
  eq(D.computePeriodDeltas([row(1, true, 1)], []), { mentionRate: null, avgPosition: null, checks: null })
})
check('deltas: empty current gives null for all', () => {
  eq(D.computePeriodDeltas([], [row(1, true, 1)]), { mentionRate: null, avgPosition: null, checks: null })
})
check('deltas: position needs ranked mentions on both sides', () => {
  const d = D.computePeriodDeltas([row(1, true, 1)], [row(9, true)])
  eq(d.avgPosition, null)
  eq(d.mentionRate, 0)
})

// direction
check('direction: mention rate up is better', () => {
  eq(D.deltaDirection('mentionRate', 5), 'better')
  eq(D.deltaDirection('mentionRate', -5), 'worse')
})
check('direction: position down is better', () => {
  eq(D.deltaDirection('avgPosition', -1), 'better')
  eq(D.deltaDirection('avgPosition', 0.5), 'worse')
})
check('direction: zero is flat, null is none', () => {
  eq(D.deltaDirection('checks', 0), 'flat')
  eq(D.deltaDirection('checks', null), null)
})

// pillars
const cell = (llm, m, pos, s) => ({ prompt_id: 1, llm, brand_mentioned: m, brand_position: pos ?? null, sentiment: s ?? 'none', checked_at: iso(1) })
check('pillarMeasured: no cells means nothing measured', () => {
  D.PILLAR_ORDER.forEach(k => eq(D.pillarMeasured(k, []), false))
})
check('pillarMeasured: cells without any mention', () => {
  const cs = [cell('chatgpt', false), cell('gemini', false)]
  eq(D.pillarMeasured('recognition', cs), true)
  eq(D.pillarMeasured('reach', cs), true)
  eq(D.pillarMeasured('consistency', cs), true)
  eq(D.pillarMeasured('knowledge', cs), false)
  eq(D.pillarMeasured('sentiment', cs), false)
  eq(D.pillarMeasured('accuracy', cs), false)
})
check('pillarMeasured: knowledge needs a ranked mention', () => {
  eq(D.pillarMeasured('knowledge', [cell('chatgpt', true, null, 'neutral')]), false)
  eq(D.pillarMeasured('knowledge', [cell('chatgpt', true, 2, 'neutral')]), true)
  eq(D.pillarMeasured('sentiment', [cell('chatgpt', true, null, 'neutral')]), true)
})
check('lowestPillar: needs two measured pillars', () => {
  const dims = { recognition: 0, knowledge: 0, sentiment: 0, accuracy: 0, reach: 0, consistency: 0 }
  eq(D.lowestPillar(dims, []), null)
})
check('lowestPillar: ignores unmeasured zeros', () => {
  const cs = [cell('chatgpt', false), cell('gemini', true, 2, 'positive'), cell('claude', false)]
  const dims = { recognition: 33, knowledge: 95, sentiment: 100, accuracy: 100, reach: 100, consistency: 0 }
  eq(D.lowestPillar(dims, cs), 'consistency')
})
check('lowestPillar: unmeasured pillar is never chosen', () => {
  const cs = [cell('chatgpt', false), cell('gemini', false)]
  const dims = { recognition: 0, knowledge: 0, sentiment: 0, accuracy: 0, reach: 0, consistency: 0 }
  eq(D.lowestPillar(dims, cs), null)
})
check('lowestPillar: no spread means no highlight', () => {
  const cs = [cell('chatgpt', true, 1, 'positive')]
  const dims = { recognition: 100, knowledge: 100, sentiment: 100, accuracy: 100, reach: 100, consistency: 100 }
  eq(D.lowestPillar(dims, cs), null)
})
check('pillarDrivers: recognition lists unnamed answers, newest first', () => {
  const cs = [
    { ...cell('chatgpt', false), checked_at: iso(5) },
    { ...cell('gemini', true, 1, 'positive'), checked_at: iso(4) },
    { ...cell('claude', false), checked_at: iso(2) },
  ]
  const d = D.pillarDrivers('recognition', cs)
  eq(d.map(c => c.llm), ['claude', 'chatgpt'])
})
check('pillarDrivers: limit applies', () => {
  const cs = Array.from({ length: 8 }, (_, i) => ({ ...cell('chatgpt', false), checked_at: iso(i + 1) }))
  eq(D.pillarDrivers('recognition', cs, 3).length, 3)
})
check('pillarDrivers: reach lists engines that never named the brand', () => {
  const cs = [cell('chatgpt', true, 1, 'positive'), cell('gemini', false), cell('chatgpt', false)]
  eq(D.pillarDrivers('reach', cs).map(c => c.llm), ['gemini'])
})
check('pillarDrivers: knowledge lists mentions below third', () => {
  const cs = [cell('chatgpt', true, 1, 'positive'), cell('gemini', true, 5, 'positive')]
  eq(D.pillarDrivers('knowledge', cs).map(c => c.llm), ['gemini'])
})
check('pillarDrivers: sentiment lists non warm mentions', () => {
  const cs = [cell('chatgpt', true, 1, 'positive'), cell('gemini', true, 2, 'neutral'), cell('claude', false)]
  eq(D.pillarDrivers('sentiment', cs).map(c => c.llm), ['gemini'])
})

// buildDashboardView additions
const rows = M.deriveLatestRows(F.history)
const activePrompts = F.prompts.filter(p => F.activePromptIds.includes(p.id))
const engines = F.activeEngines
const base = { rows, activePrompts, prompts: F.prompts, activeEngines: engines }
const NOW2 = new Date('2026-11-06T00:00:00Z').getTime()
// The page feeds history newest first (readResultHistory and the demo sort); mirror that.
const HIST = F.history.slice().sort((a, b) => b.checked_at.localeCompare(a.checked_at) || b.id - a.id)

check('view: engineDetail lists every active engine in the snapshot', () => {
  const v = D.buildDashboardView({ ...base, history: null })
  const ids = v.engineDetail.map(e => e.id)
  engines.forEach(e => { if (!ids.includes(e)) throw new Error('missing ' + e) })
})
check('view: engineDetail pct agrees with checked and mentioned', () => {
  const v = D.buildDashboardView({ ...base, history: null })
  v.engineDetail.forEach(e => {
    if (e.checked === 0) { eq(e.pct, null); return }
    eq(e.pct, Math.round((100 * e.mentioned) / e.checked))
  })
})
check('view: window.latest has at most 4 and is newest first', () => {
  const v = D.buildDashboardView({ ...base, history: HIST, periodDays: null, nowMs: NOW2 })
  if (v.window.latest.length > 4) throw new Error('too many')
  const at = v.window.latest.map(x => x.checked_at)
  eq(at, at.slice().sort().reverse())
})
check('view: window.latest carries snippet and mention flag', () => {
  const v = D.buildDashboardView({ ...base, history: HIST, periodDays: null, nowMs: NOW2 })
  v.window.latest.forEach(x => {
    if (typeof x.brand_mentioned !== 'boolean') throw new Error('flag')
    if (!('response_snippet' in x) || !('competitors_mentioned' in x)) throw new Error('fields')
  })
})
check('view: all time has no deltas and no previous checks', () => {
  const v = D.buildDashboardView({ ...base, history: HIST, periodDays: null, nowMs: NOW2 })
  eq(v.window.deltas, { mentionRate: null, avgPosition: null, checks: null })
  eq(v.window.previousChecks, 0)
})
check('view: a 3 day window splits current from previous', () => {
  const v = D.buildDashboardView({ ...base, history: HIST, periodDays: 3, nowMs: NOW2 })
  const kept = D.filterWindowRows(F.history, engines)
  const s = D.splitPeriods(kept, 3, NOW2)
  eq(v.window.checks, s.current.length)
  eq(v.window.previousChecks, s.previous.length)
})
check('view: cells match the population', () => {
  const v = D.buildDashboardView({ ...base, history: null })
  const sv = M.buildSnapshotView(rows, F.activePromptIds, engines)
  eq(v.cells.length, sv.population.cells.length)
  eq(v.promptIds, sv.population.promptIds)
})

console.log(`overview_redesign: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
