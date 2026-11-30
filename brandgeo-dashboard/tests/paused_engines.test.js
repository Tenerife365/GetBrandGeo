/**
 * metrics.pausedEngines (2026-11-30): an engine is "Paused" for a client when
 * its newest attempt failed on every active prompt that has an attempt on it.
 * It clears by itself on the next ok row. Viewer copy names no cause.
 *
 * Run: node tests/paused_engines.test.js
 */
'use strict'
const assert = require('assert')
const path = require('path')
const fs = require('fs')
require('./helpers/ts_require')
const { pausedEngines } = require(path.join(__dirname, '..', 'src', 'lib', 'metrics'))

let passed = 0
const check = (name, fn) => { fn(); passed++; console.log(`ok - ${name}`) }

// Minimal ResultRow shape: only the fields pausedEngines reads.
const row = (prompt_id, llm, status, is_latest = true) => ({ prompt_id, llm, status, is_latest })

check('every newest attempt failed: paused', () => {
  const rows = [row(1, 'perplexity', 'error'), row(2, 'perplexity', 'error'), row(1, 'perplexity', 'ok', false)]
  assert.deepStrictEqual([...pausedEngines(rows, [1, 2], ['perplexity'])], ['perplexity'])
})

check('one newest attempt ok: not paused (clears on the next success)', () => {
  const rows = [row(1, 'grok', 'error'), row(2, 'grok', 'ok')]
  assert.strictEqual(pausedEngines(rows, [1, 2], ['grok']).size, 0)
})

check('older failures do not count, only the newest attempt per prompt', () => {
  const rows = [row(1, 'chatgpt', 'ok'), row(1, 'chatgpt', 'error', false)]
  assert.strictEqual(pausedEngines(rows, [1], ['chatgpt']).size, 0)
})

check('no attempts at all: not paused (that is "not measured")', () => {
  assert.strictEqual(pausedEngines([], [1, 2], ['gemini']).size, 0)
})

check('inactive prompts and engines are ignored', () => {
  const rows = [row(9, 'perplexity', 'error'), row(1, 'perplexity', 'ok'), row(1, 'meta', 'error')]
  assert.strictEqual(pausedEngines(rows, [1], ['perplexity']).size, 0)
})

check('each engine is judged on its own', () => {
  const rows = [row(1, 'perplexity', 'error'), row(1, 'grok', 'error'), row(1, 'gemini', 'ok')]
  assert.deepStrictEqual([...pausedEngines(rows, [1], ['gemini', 'perplexity', 'grok'])].sort(), ['grok', 'perplexity'])
})

check('viewer copy for the paused state names no cause', () => {
  const files = [
    'src/lib/aiVisibilityCopy.ts', 'src/components/overview/blockCopy.ts', 'src/pages/AuditReport.tsx',
  ].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'))
  const pausedLines = files.join('\n').split('\n').filter(l => /paused/i.test(l) && !/^\s*(\/\/|\*)/.test(l))
  assert.ok(pausedLines.length >= 5, 'paused copy present')
  for (const l of pausedLines) {
    assert.ok(!/credit|quota|billing|error|could not reach/i.test(l), `cause named: ${l.trim()}`)
  }
})

console.log(`\n${passed} checks passed`)
