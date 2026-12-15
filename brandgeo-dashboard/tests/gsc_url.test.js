/**
 * gsc_url.test.js - the normalization table of docs/arch/hybrid-truth-engine.md 7.1.
 * Run: node tests/gsc_url.test.js
 */
const assert = require('assert')
const path = require('path')
const { normalizePage, norm } = require(path.join(__dirname, '..', 'netlify', 'functions', '_gsc_url.js'))

let passed = 0
function check(name, fn) { fn(); passed++; console.log(`ok ${passed} - ${name}`) }

const TABLE = [
  ['https://example.com/', 'example.com'],
  ['https://example.com', 'example.com'],
  ['http://example.com/', 'example.com'],
  ['https://www.example.com/a/', 'example.com/a'],
  ['https://EXAMPLE.com/A', 'example.com/A'],
  ['https://example.com:443/a', 'example.com/a'],
  ['http://example.com:80/a', 'example.com/a'],
  ['https://example.com:8443/a', 'example.com:8443/a'],
  ['https://example.com/a#section', 'example.com/a'],
  ['https://example.com/a#:~:text=best%20catering', 'example.com/a'],
  ['https://example.com/a?utm_source=x&utm_medium=y', 'example.com/a'],
  ['https://example.com/a?gclid=1&fbclid=2&msclkid=3&srsltid=4&_ga=5', 'example.com/a'],
  ['https://example.com/a?b=2&a=1&utm_campaign=z', 'example.com/a?a=1&b=2'],
  ['https://example.com//a///b/', 'example.com/a/b'],
  ['https://example.com/%7Euser', 'example.com/~user'],
  ['https://example.com/a%2Fb', 'example.com/a%2Fb'],
  ['https://example.com/a%20b', 'example.com/a%20b'],
]

check('the 7.1 table maps every input to its expected page', () => {
  for (const [input, expected] of TABLE) assert.strictEqual(norm(input), expected, input)
})

check('http and https collapse into one page', () => {
  assert.strictEqual(norm('http://www.example.com/x/'), norm('https://example.com/x'))
})

check('unparsable input is kept and flagged, never dropped', () => {
  const r = normalizePage('  not a url  ')
  assert.deepStrictEqual(r, { norm: 'not a url', unparsed: true })
  assert.strictEqual(normalizePage('mailto:a@example.com').unparsed, true)
  assert.deepStrictEqual(normalizePage(''), { norm: '', unparsed: true })
  assert.deepStrictEqual(normalizePage(null), { norm: '', unparsed: true })
})

check('a parsed URL is not flagged', () => {
  assert.strictEqual(normalizePage('https://example.com/a').unparsed, false)
})

check('output never exceeds 2048 characters', () => {
  assert.ok(norm('https://example.com/' + 'a'.repeat(5000)).length <= 2048)
})

console.log(`\n${passed} checks passed`)
