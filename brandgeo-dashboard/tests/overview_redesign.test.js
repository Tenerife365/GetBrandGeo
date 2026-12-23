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
check('view: window.latest has at most 5 and is newest first', () => {
  const v = D.buildDashboardView({ ...base, history: HIST, periodDays: null, nowMs: NOW2 })
  if (v.window.latest.length > 5) throw new Error('too many')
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

// trends: cut by time, never by row count
check('historyDays: two windows, never under four weeks', () => {
  eq([7, 30, 90, null, 0].map(D.historyDays), [28, 60, 180, null, null])
})
check('sliceCount: weekly up to eight, days when short', () => {
  eq([0.02, 3, 14, 28, 60, 180].map(D.sliceCount), [1, 3, 7, 4, 8, 12])
})
// one run: every question on every engine; hit(prompt, engine) says who is named
const runAt = (d, prompts, engines, hit, pos = 1) => prompts.flatMap(p => engines.map(llm => ({
  id: 1, prompt_id: p, llm, brand_mentioned: hit(p, llm), brand_position: hit(p, llm) ? pos : null,
  checked_at: iso(d), response_snippet: 'x', sentiment: hit(p, llm) ? 'positive' : null, competitors_mentioned: null,
})))
const P4 = [1, 2, 3, 4], E2 = ['chatgpt', 'gemini']
const trends = (rs, min = 1) => D.buildTrends(rs, rs, min, NOW - 28 * DAY, NOW)
check('trend: one run is one point, whatever its size', () => {
  eq(trends(runAt(1, P4, E2, () => true)).mentionRate, { points: [100], days: 7 })
})
check('trend: oldest first, days counted from the first real point', () => {
  const t = trends([...runAt(1, P4, E2, () => true, 2), ...runAt(8, P4, E2, p => p < 3, 5), ...runAt(15, P4, E2, () => false)])
  eq(t.mentionRate, { points: [0, 50, 100], days: 21 })
  eq(t.avgPosition, { points: [5, 2], days: 14 })
  eq(t.volume, { points: [8, 8, 8], days: 21 })
  eq(t.promptsChecked.points, [4, 4, 4])
})
check('trend: an engine asked once a month does not move the line', () => {
  const same = (p, e) => e !== 'google_ai'
  const t = trends([1, 8, 15, 22].flatMap(d => runAt(d, P4, d === 8 ? [...E2, 'google_ai'] : E2, same)), 4)
  eq(t.mentionRate.points, [100, 100, 100, 100])
})
check('trend: a part run is a gap, not a number', () => {
  const t = trends([...runAt(1, P4, E2, () => true), ...runAt(8, [1], ['gemini'], () => false), ...runAt(15, P4, E2, () => true)], 4)
  eq(t.mentionRate.points, [100, null, 100])
})
check('utcMs: a stored time without an offset is UTC', () => {
  eq(D.utcMs('2026-11-10T12:00:00'), NOW)
  eq(D.utcMs('2026-11-10T12:00:00.000Z'), NOW)
  eq(D.utcMs('2026-11-10T13:00:00+01:00'), NOW)
})

// stability
check('stability: four equal weeks are steady', () => {
  const s = D.buildStability([1, 8, 15, 22].flatMap(d => runAt(d, P4, E2, p => p < 3)), 8, NOW)
  eq([s.state, s.measured, s.low === s.high], ['steady', 4, true])
})
check('stability: identical answers stay steady when monthly engines join one week or one is out', () => {
  const hit = (p, e) => !e.startsWith('google') && e !== 'ai_overview'
  const all = [...E2, 'claude', 'perplexity']
  const rs = [1, 8, 15, 22].flatMap(d => runAt(d, P4, d === 8 ? [...all, 'google_ai', 'ai_overview'] : d === 15 ? all.slice(0, 3) : all, hit))
  const s = D.buildStability(rs, 24, NOW)
  eq([s.state, s.measured, s.low === s.high], ['steady', 4, true])
})
check('stability: a wide swing is moving, in date order', () => {
  const s = D.buildStability([...runAt(1, P4, E2, () => true), ...runAt(8, P4, E2, p => p < 3), ...runAt(15, P4, E2, () => false)], 8, NOW)
  eq(s.state, 'moving')
  eq(s.weeks[0], { score: null, checked: 0 })
  if (!(s.weeks[3].score > s.weeks[1].score)) throw new Error('order')
})
check('stability: a part run has no score and is never called zero', () => {
  const s = D.buildStability([...runAt(1, P4, E2, () => true), ...runAt(8, [1], ['gemini'], () => false)], 8, NOW)
  eq([s.weeks[2].score, s.measured, s.state], [null, 1, 'building'])
})
check('stability: the newest answer of a week wins', () => {
  const s = D.buildStability([...runAt(2, P4, E2, () => false), ...runAt(1, P4, E2, () => true)], 8, NOW)
  eq([s.weeks[3].checked, s.weeks[3].score > 0], [8, true])
})
check('view: changes compare the same questions, archived ones and one refreshed cell stay out', () => {
  const ps = P4.map(id => ({ id, text: 'q' + id, category: 'c', is_active: id < 4, position: id, created_at: iso(300) }))
  const build = history => D.buildDashboardView({
    rows: M.deriveLatestRows(runAt(1, [1, 2, 3], E2, () => true).map((r, i) => ({ ...r, id: i + 1, status: 'ok' }))),
    activePrompts: ps.slice(0, 3), prompts: ps, activeEngines: E2, history, periodDays: 7, nowMs: NOW,
  }).window
  eq(build([...runAt(1, [1, 2, 3], E2, () => true), ...runAt(8, P4, E2, p => p !== 4)]).deltas.mentionRate, 0)
  const one = build([...runAt(1, [1], ['gemini'], () => true), ...runAt(8, [1, 2, 3], E2, () => false)])
  eq([one.deltas.mentionRate, one.previousChecks, one.hasEarlier], [null, 6, true])
})

// inspector fixes
const X = L('views/inspectorFix.ts')
const FP = L('fixPrompt.ts')
const eng = (id, pct, mentioned = 1) => ({ id, label: id.toUpperCase(), pct, mentioned })
check('answerFix: question gap when nobody names it, engine fix when someone does', () => {
  const a = { prompt_id: 1, llm: 'gemini', brand_mentioned: false, text: 'best bakery' }
  eq(X.answerFix(a, [cell('gemini', false), cell('chatgpt', false)], []).id, 'prompt_gap:1')
  eq(X.answerFix(a, [cell('gemini', false), cell('chatgpt', true, 1)], [eng('gemini', 10)]).id, 'engine_missing:gemini')
  eq(X.answerFix(a, [cell('gemini', false), cell('chatgpt', true, 1)], [eng('gemini', 60)]).id, 'engine_low:gemini')
})
check('answerFix: a named answer has nothing to fix', () => {
  eq(X.answerFix({ prompt_id: 1, llm: 'gemini', brand_mentioned: true, brand_position: 1, text: 'q' }, [cell('gemini', true, 1)], []), null)
  eq(X.answerFix({ prompt_id: 1, llm: 'gemini', brand_mentioned: true, brand_position: 5, text: 'q' }, [cell('gemini', true, 5)], []).id, 'ranking')
})
const at = (prompt_id, llm, m, pos) => ({ ...cell(llm, m, pos), prompt_id })
check('ranking fix: one low rank among good ones is not a claim', () => {
  const cs = [at(1, 'chatgpt', true, 5), at(1, 'gemini', true, 1), at(1, 'claude', true, 1)]
  eq(X.pillarFix('knowledge', cs, []), null)
  eq(X.answerFix({ prompt_id: 1, llm: 'chatgpt', brand_mentioned: true, brand_position: 5, text: 'q' }, cs, []), null)
})
check('consistency fix: only when some questions pass and some fail', () => {
  const three = [1, 2, 3].flatMap(p => [at(p, 'chatgpt', true, 1), at(p, 'gemini', true, 1), at(p, 'claude', true, 1), at(p, 'grok', false)])
  eq(X.pillarFix('consistency', three, [eng('chatgpt', 100), eng('grok', 0, 0)]).id, 'engine_missing:grok')
  eq(X.pillarFix('consistency', [...three, at(4, 'chatgpt', false), at(4, 'gemini', false)], []).id, 'consistency')
  eq(X.pillarFix('recognition', [at(1, 'gemini', false), at(2, 'gemini', false)], []).id, 'visibility:all')
  const oneGood = [1, 2].flatMap(p => [at(p, 'chatgpt', true, 1), ...['gemini', 'claude', 'grok', 'perplexity'].map(e => at(p, e, false))])
  eq(X.pillarFix('recognition', oneGood, [eng('chatgpt', 100), eng('gemini', 0, 0)]).id, 'engine_missing:gemini')
})
check('pillarFix: ids the fix builder knows, null when there is nothing to fix', () => {
  const cs = [cell('gemini', false), cell('chatgpt', true, 5, 'neutral')]
  for (const k of D.PILLAR_ORDER) {
    const f = X.pillarFix(k, cs, [eng('gemini', 0, 0), eng('chatgpt', 100)])
    if (k === 'sentiment') { eq(f, null); continue }
    if (!FP.fixKindOf(f.id)) throw new Error(k + ' ' + f.id)
  }
  eq(X.pillarFix('recognition', [cell('gemini', true, 1)], []), null)
  eq(X.pillarFix('recognition', [], []), null)
})

// stored sources
const { parseSources } = L('answerSources.ts')
check('sources: reads the stored shape, drops unsafe and repeated links', () => {
  const s = parseSources([{ link: 'https://www.example.com/a', title: 'A' }, { link: 'https://www.example.com/a' }, { link: 'javascript:alert(1)' }, { title: 'no link' }, 'https://example.org/b'])
  eq(s, [{ url: 'https://www.example.com/a', title: 'A', host: 'example.com' }, { url: 'https://example.org/b', title: 'example.org', host: 'example.org' }])
  eq([null, 'x', {}, '[]'].map(v => parseSources(v).length), [0, 0, 0, 0])
})

// shell: seven core items, the rest in Settings or the admin console
const fs = require('fs')
const srcOf = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').replace(/\r\n/g, '\n')
check('sidebar: seven core routes in the agreed order', () => {
  const l = srcOf('components/Layout.tsx')
  const list = l.slice(l.indexOf('const nav:'), l.indexOf('// Short labels'))
  eq([...list.matchAll(/to: '([^']+)'/g)].map(m => m[1]), ['/', '/ai-visibility', '/competitors', '/mentions', '/recommendations', '/prompts', '/seo'])
})
check('Google AI and MCP access are reachable from Settings, Integrations', () => {
  const a = srcOf('pages/Account.tsx')
  const at = a.indexOf('id="integrations"')
  if (at < 0 || a.indexOf('to="/google-ai"') < at || a.indexOf('<McpAccessSection') < at) throw new Error('order')
})

console.log(`overview_redesign: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
