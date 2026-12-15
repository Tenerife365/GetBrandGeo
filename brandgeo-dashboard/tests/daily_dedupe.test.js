/**
 * daily_dedupe.test.js pins src/lib/dailyDedupe.ts, which history reads use so a
 * Force Refresh that keeps earlier rows does not count a day twice.
 * Run: node tests/daily_dedupe.test.js
 */
require('./helpers/ts_require')
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const { dedupeDaily, dailyKey } = require(path.join(__dirname, '..', 'src', 'lib', 'dailyDedupe.ts'))

let n = 0
const ok = (m) => { n++; console.log('  ok - ' + m) }

const row = (id, prompt_id, llm, checked_at, extra = {}) => ({ id, prompt_id, llm, checked_at, ...extra })

console.log('1. one answer per prompt, engine and UTC day; the newest wins')
{
  const rows = [
    row(10, 1, 'gemini', '2026-12-15T08:03:00Z', { brand_mentioned: false }),
    row(9, 1, 'gemini', '2026-12-15T08:02:00Z', { brand_mentioned: true }),
    row(8, 1, 'gemini', '2026-12-08T10:10:00Z'),
    row(7, 1, 'claude', '2026-12-15T08:02:00Z'),
    row(6, 2, 'gemini', '2026-12-15T07:00:00Z'),
  ]
  const out = dedupeDaily(rows)
  assert.deepStrictEqual(out.map((r) => r.id), [10, 8, 7, 6])
  ok('same day, same prompt and engine: only the newer row (10) is kept')
  ok('an earlier day (8), another engine (7) and another prompt (6) are all kept')
}

console.log('2. order does not matter; ties on time go to the higher id')
{
  const rows = [
    row(1, 1, 'gemini', '2026-12-15T08:00:00Z'),
    row(3, 1, 'gemini', '2026-12-15T09:00:00Z'),
    row(2, 1, 'gemini', '2026-12-15T09:00:00Z'),
  ]
  assert.deepStrictEqual(dedupeDaily(rows).map((r) => r.id), [3])
  ok('oldest-first input still keeps the newest; a time tie keeps id 3')
}

console.log('3. rows that cannot be keyed are kept, and nothing else changes')
{
  const rows = [row(5, null, 'gemini', '2026-12-15T08:00:00Z'), row(4, 1, null, '2026-12-15T08:00:00Z'), { id: 3 }]
  assert.strictEqual(dedupeDaily(rows).length, 3)
  assert.strictEqual(dailyKey({ id: 1, prompt_id: 1, llm: 'gemini', checked_at: '2026-12-15T23:59:59Z' }), '1|gemini|2026-12-15')
  assert.deepStrictEqual(dedupeDaily([]), [])
  ok('null prompt, null engine and bare rows pass through; key is the UTC day')
}

console.log('4. a week of history with one same-day rerun keeps the 28-day count apart from today')
{
  const before = []
  let id = 1
  for (const d of ['2026-11-24', '2026-12-01', '2026-12-08']) for (const p of [1, 2, 3]) before.push(row(id++, p, 'gemini', `${d}T10:10:00Z`))
  const today = [1, 2, 3].map((p) => row(id++, p, 'gemini', '2026-12-15T10:10:00Z'))
  const rerun = [1, 2, 3].map((p) => row(id++, p, 'gemini', '2026-12-15T12:00:00Z'))
  const all = [...before, ...today, ...rerun]
  const out = dedupeDaily(all)
  assert.strictEqual(out.length, before.length + 3)
  assert.ok(out.every((r) => !today.includes(r)), 'the earlier same-day answers give way to the rerun')
  ok(`9 earlier rows kept, today counted once (3), not twice: ${out.length} rows`)
}

console.log('5. the readers use it')
{
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
  assert.match(read('src/lib/historyRead.ts'), /dedupeDaily\(res\.rows/)
  assert.match(read('netlify/functions/mcp-server.js'), /rows = dedupeDaily\(rows\)/)
  ok('historyRead.ts and the MCP summary scan both dedupe')
}

console.log('6. the MCP summary reports an engine with only failed checks as paused, in viewer-safe words')
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'netlify', 'functions', 'mcp-server.js'), 'utf8')
  const m = src.match(/const PAUSED_NOTE = '([^']+)'/)
  assert.ok(m, 'PAUSED_NOTE exists')
  assert.doesNotMatch(m[1], /credit|quota|billing|error|provider/i)
  assert.match(src, /status: 'paused', note: PAUSED_NOTE/)
  ok('note reads "' + m[1] + '" and names no credit, quota, billing or error')
}

console.log(`\nPASS: ${n} assertions`)
