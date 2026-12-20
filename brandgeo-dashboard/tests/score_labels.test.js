// Score wording (lib/scoreLabels.ts) and the plan notice rules
// (lib/planNotices.ts): one band per score on every page, one notice at a time.
const path = require('path')
require('./helpers/ts_require')
const L = f => require(path.join(__dirname, '..', 'src', 'lib', f))
const S = L('scoreLabels.ts')
const N = L('planNotices.ts')
const A = L('aiVisibilityScore.ts')
const { PILLAR_ORDER } = L('views/dashboardView.ts')

let passed = 0, failed = 0
function check(name, fn) {
  try { fn(); passed++ } catch (e) { failed++; console.log('FAIL', name, e.message) }
}
const eq = (a, b) => {
  const x = JSON.stringify(a), y = JSON.stringify(b)
  if (x !== y) throw new Error(x + ' !== ' + y)
}

check('band edges', () => {
  const at = s => S.scoreBand(s, { checked: 10, mentioned: 4 }).label
  eq([at(100), at(60), at(59), at(35), at(34), at(0)],
    ['Strong', 'Strong', 'Developing', 'Developing', 'Needs work', 'Needs work'])
})
check('nothing checked and never named are not a verdict', () => {
  eq(S.scoreBand(0, { checked: 0, mentioned: 0 }), { label: 'Not measured yet', tone: 'neutral' })
  eq(S.scoreBand(0, { checked: 10, mentioned: 0 }), { label: 'Not recommended yet', tone: 'neutral' })
})
check('every signal has all its words', () => {
  for (const k of PILLAR_ORDER) for (const f of ['title', 'short', 'what', 'pending']) {
    if (!S.PILLAR_LABELS[k] || !S.PILLAR_LABELS[k][f]) throw new Error(k + '.' + f)
  }
})

// The explanations must stay true to the calculation.
const E = ['a', 'b', 'c', 'd', 'e']
const cell = (prompt_id, llm, pos) => ({ prompt_id, llm, status: 'ok', brand_mentioned: pos !== undefined, brand_position: pos ?? null, sentiment: 'neutral', raw_response: 'x', response_snippet: 'x' })
const score = rows => {
  const m = new Map()
  rows.forEach(r => { if (!m.has(r.prompt_id)) m.set(r.prompt_id, new Map()); m.get(r.prompt_id).set(r.llm, r) })
  return A.computeAiVisibilityScore([...m.keys()], m, E).dimensions
}
check('accuracy is the top 3 share, and a mention without a rank counts', () => {
  eq(score([cell(1, 'a', 1), cell(1, 'b', 3), cell(1, 'c', 4), cell(1, 'd', null), cell(1, 'e')]).accuracy, 75)
})
check('consistency is the share of prompts named by 60% of engines', () => {
  const p1 = [cell(1, 'a', 1), cell(1, 'b', 1), cell(1, 'c', 1), cell(1, 'd'), cell(1, 'e')]
  const p2 = [cell(2, 'a', 1), cell(2, 'b', 1), cell(2, 'c'), cell(2, 'd'), cell(2, 'e')]
  eq(score([...p1, ...p2]).consistency, 50)
})

const row = (id, created_at, o = {}) => ({ id, client_id: 1, kind: 'plan_change', title: 't', body: 'b', meta: {}, cta_label: null, cta_url: null, created_at, dismissed_at: null, ...o })
check('only the newest open plan notice is shown', () => {
  eq(N.currentPlanNotice([]), null)
  eq(N.currentPlanNotice([row(1, '2026-12-01'), row(3, '2026-12-09'), row(2, '2026-12-05')]).id, 3)
  eq(N.currentPlanNotice([row(1, '2026-12-01'), row(2, '2026-12-01')]).id, 2)
  eq(N.currentPlanNotice([row(1, '2026-12-01'), row(3, '2026-12-09', { dismissed_at: '2026-12-10' })]).id, 1)
})
check('a future kind of notice is not swallowed here', () => eq(N.currentPlanNotice([row(1, '2026-12-01', { kind: 'other' })]), null))
check('shown on Overview and Account only', () => {
  eq(['/', '/account', '/account/', '/ai-visibility', '/accounts'].map(N.showsPlanNotice), [true, true, true, false, false])
})
check('a link to the page you are on is dropped', () => {
  const o = 'https://app.example.com'
  eq([o, o + '/', '/', o + '/account', o + '/?tab=plan', 'https://example.com/', null, 'http://'].map(u => N.noticeLinkIsUseful(u, o)),
    [false, false, false, true, true, true, false, false])
})

console.log(`score_labels: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
