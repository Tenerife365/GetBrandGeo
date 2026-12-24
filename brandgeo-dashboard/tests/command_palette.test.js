/**
 * command_palette.test.js - pins src/lib/commandPalette.ts.
 * Run: `node tests/command_palette.test.js` from brandgeo-dashboard/.
 * Fixtures: fictional names only.
 */
require('./helpers/ts_require')
const assert = require('assert')
const path = require('path')
const { buildPaletteSections, groupCounts, wrapIndex, isTypingTarget } = require(path.join(__dirname, '..', 'src', 'lib', 'commandPalette.ts'))

let passed = 0
let failed = 0
function check(name, fn) {
  try { fn(); passed++ } catch (e) { failed++; console.log('FAIL: ' + name + '\n  ' + (e && e.message)) }
}

const ws = [
  { id: 1, name: 'Alpha Bakery',  group: 'active',   groupLabel: 'Active' },
  { id: 2, name: 'Beta Studio',   group: 'free',     groupLabel: 'Free' },
  { id: 3, name: 'City Research', group: 'research', groupLabel: 'Research' },
  { id: 4, name: 'Old Alpha',     group: 'archived', groupLabel: 'Archived' },
]
const routes = [
  { to: '/', label: 'Overview', section: 'Insights' },
  { to: '/seo', label: 'AI SEO', section: 'AI content and SEO', locked: true },
  { to: '/usage', label: 'Revenue', section: 'Admin console' },
]
const actions = [{ id: 'group:free', label: 'Move Alpha Bakery to Free', keywords: ['group'] }]
const base = { workspaces: ws, routes, actions, activeId: 1, query: '', groupFilter: null }

check('empty query lists every workspace and route, no actions', () => {
  const s = buildPaletteSections(base)
  assert.strictEqual(s.workspaces.length, 4)
  assert.strictEqual(s.routes.length, 3)
  assert.strictEqual(s.actions.length, 0)
  assert.strictEqual(s.flat.length, 7)
})

check('only the supplied workspaces and routes can appear', () => {
  const s = buildPaletteSections({ ...base, workspaces: [], routes: [routes[0]], query: 'o' })
  assert.strictEqual(s.workspaces.length, 0)
  assert.ok(s.routes.every(r => r.to === '/'))
})

check('group filter narrows workspaces only', () => {
  const s = buildPaletteSections({ ...base, groupFilter: 'research' })
  assert.deepStrictEqual(s.workspaces.map(o => o.id), [3])
  assert.strictEqual(s.routes.length, 3)
})

check('query matches label prefix first, then a word start, and a group keyword', () => {
  const s = buildPaletteSections({ ...base, query: 'alpha' })
  assert.deepStrictEqual(s.workspaces.map(o => o.id), [1, 4])
  const g = buildPaletteSections({ ...base, query: 'archived' })
  assert.deepStrictEqual(g.workspaces.map(o => o.id), [4])
})

check('an agency login sees the market, never our client groups', () => {
  const own = [{ id: 1, name: 'Alpha Bakery', group: 'active', groupLabel: '', market: 'Spain' }, { id: 2, name: 'Beta Studio', group: 'free', groupLabel: '' }]
  assert.deepStrictEqual(buildPaletteSections({ ...base, workspaces: own }).workspaces.map(o => o.hint), ['Spain', ''])
  assert.deepStrictEqual(buildPaletteSections(base).workspaces.map(o => o.hint), ['Active', 'Free', 'Research', 'Archived'])
})

check('current workspace is flagged', () => {
  const s = buildPaletteSections(base)
  assert.deepStrictEqual(s.workspaces.filter(o => o.current).map(o => o.id), [1])
})

check('locked route keeps its flag', () => {
  const s = buildPaletteSections({ ...base, query: 'seo' })
  assert.strictEqual(s.routes[0].locked, true)
})

check('actions appear only for a non-empty query that matches', () => {
  assert.strictEqual(buildPaletteSections({ ...base, query: 'group' }).actions.length, 1)
  assert.strictEqual(buildPaletteSections({ ...base, query: 'zzz' }).actions.length, 0)
})

check('flat order is workspaces, routes, actions', () => {
  const s = buildPaletteSections({ ...base, query: 'a' })
  const kinds = s.flat.map(o => o.kind)
  assert.ok(kinds.lastIndexOf('workspace') < kinds.indexOf('route'))
  assert.ok(kinds.lastIndexOf('route') < kinds.indexOf('action'))
})

check('locations: listed after workspaces, found by name, current flagged', () => {
  const locations = [{ id: null, label: 'All locations', current: false }, { id: 9, label: 'Spain · Madrid', current: true }]
  const s = buildPaletteSections({ ...base, locations })
  assert.deepStrictEqual(s.flat.map(o => o.kind).filter((k, i, a) => a.indexOf(k) === i), ['workspace', 'location', 'route'])
  assert.deepStrictEqual(buildPaletteSections({ ...base, locations, query: 'madrid' }).flat.map(o => [o.kind, o.id, o.current]), [['location', 9, true]])
})

check('a workspace is found by its market', () => {
  const s = buildPaletteSections({ ...base, workspaces: [{ ...ws[0], market: 'Portugal' }, ws[1]], query: 'portu' })
  assert.deepStrictEqual(s.workspaces.map(o => o.id), [1])
})

check('groupCounts hides empty groups and keeps the order', () => {
  const g = groupCounts(ws, ['active', 'free', 'test', 'research', 'archived'])
  assert.deepStrictEqual(g.map(x => x.key), ['active', 'free', 'research', 'archived'])
})

check('wrapIndex wraps both ways and survives empty', () => {
  assert.strictEqual(wrapIndex(-1, 5), 4)
  assert.strictEqual(wrapIndex(5, 5), 0)
  assert.strictEqual(wrapIndex(3, 0), 0)
})

check('isTypingTarget: text fields yes, buttons and body no', () => {
  const el = (tagName, type, extra = {}) => ({ tagName, getAttribute: n => (n === 'type' ? type : null), ...extra })
  assert.strictEqual(isTypingTarget(el('INPUT', 'text')), true)
  assert.strictEqual(isTypingTarget(el('INPUT', 'search')), true)
  assert.strictEqual(isTypingTarget(el('INPUT', 'checkbox')), false)
  assert.strictEqual(isTypingTarget(el('TEXTAREA')), true)
  assert.strictEqual(isTypingTarget(el('DIV', null, { isContentEditable: true })), true)
  assert.strictEqual(isTypingTarget(el('BUTTON')), false)
  assert.strictEqual(isTypingTarget(null), false)
})

console.log('command_palette: ' + passed + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
