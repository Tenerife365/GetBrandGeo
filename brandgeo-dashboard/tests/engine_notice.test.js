/**
 * engine_notice.test.js - the status line of an engine with unanswered checks.
 * Run from brandgeo-dashboard/: node tests/engine_notice.test.js
 */
const assert = require('assert')
const path = require('path')
require('./helpers/ts_require')
const { engineNotice } = require(path.join(__dirname, '..', 'src', 'lib', 'engineNotice'))
const { engineFailures } = require(path.join(__dirname, '..', 'src', 'lib', 'metrics'))
const { buildDashboardView } = require(path.join(__dirname, '..', 'src', 'lib', 'views', 'dashboardView'))

let passed = 0
const check = (name, fn) => { fn(); passed++; console.log('  ok -', name) }
const now = Date.parse('2026-12-23T12:00:00Z')
const at = (h) => new Date(now + h * 3600000).toISOString()

check('a healthy or never asked engine has no line', () => {
  assert.strictEqual(engineNotice({ failed: 0, latest: 5, hasEarlier: true }), null)
  assert.strictEqual(engineNotice({ failed: 0, latest: 0, hasEarlier: false, retryAt: at(2) }), null)
})
check('part failed reads degraded, all failed reads paused', () => {
  const some = engineNotice({ failed: 2, latest: 5, hasEarlier: true })
  assert.deepStrictEqual([some.label, some.note], ['Temporarily degraded', 'This engine gave no answer to 2 of 5 questions on the last check. Earlier results stay visible.'])
  assert.strictEqual(engineNotice({ failed: 5, latest: 5, hasEarlier: true }).label, 'Paused')
})
check('"retry scheduled" needs a queued check, and says when', () => {
  const n = engineNotice({ failed: 5, latest: 5, hasEarlier: false, retryAt: at(5.5), now })
  assert.deepStrictEqual([n.label, n.note], ['Engine retry scheduled', 'This engine gave no answers on the last check. We ask it again in about 6 hours.'])
  assert.match(engineNotice({ failed: 1, latest: 5, hasEarlier: true, retryAt: at(-1), now }).note, /within about an hour/)
  assert.match(engineNotice({ failed: 1, latest: 5, hasEarlier: true, retryAt: at(72), now }).note, /about 3 days/)
})
check('no line names a cause or uses a long dash', () => {
  for (const failed of [1, 5]) for (const retryAt of [null, at(3)]) for (const hasEarlier of [true, false]) {
    const n = engineNotice({ failed, latest: 5, hasEarlier, retryAt, now })
    assert.ok(!/credit|quota|billing|budget|error|key|balance|[\u2013\u2014]/i.test(n.label + n.note), n.note)
  }
})
check('the Overview shows the earlier share, never 0%, while an engine fails', () => {
  const row = (id, status, over) => ({ id, prompt_id: 1, llm: 'claude', status, brand_mentioned: status === 'ok', brand_position: null, sentiment: null, checked_at: `2026-12-0${id}T00:00:00`, response_snippet: '', competitors_mentioned: null, is_latest: false, is_last_nonerror: false, is_usable: false, ...over })
  const rows = [row(1, 'ok', { is_last_nonerror: true, is_usable: true }), row(2, 'error', { is_latest: true })]
  assert.deepStrictEqual([...engineFailures(rows, [1], ['claude'])], [['claude', { latest: 1, failed: 1 }]])
  const p = [{ id: 1, text: 'Which firm?', category: 'general', is_active: true, position: 1 }]
  const v = buildDashboardView({ rows, activePrompts: p, prompts: p, activeEngines: ['claude'], history: null, nowMs: now, retries: new Map([['claude', at(4)]]) })
  const e = v.engineDetail[0]
  assert.deepStrictEqual([e.pct, e.checked, e.notice.kind], [100, 1, 'retry'])
})
console.log(`\n${passed} checks passed`)
