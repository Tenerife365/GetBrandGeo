/** answer_text.test.js: fixtures for src/lib/answerText.ts. Invented names only. */
const assert = require('assert')
const path = require('path')
require('./helpers/ts_require')
const { readableSnippet } = require(path.join(__dirname, '..', 'src', 'lib', 'answerText'))

const cut = 'ith an ornate interior.\n\n[19] [Halden \\- Museum of Glass](https://example.com/a?b=c) \u2014 Halden brings glass work indoors. ' + 'The hall shows old and new pieces from the island and its makers. '.repeat(3) + 'It ope'
const out = readableSnippet(cut)
assert.ok(out.startsWith('... an ornate interior.'), out)
assert.ok(out.includes('Halden - Museum of Glass, Halden brings'), out)
assert.ok(out.endsWith('It ...'), out)
assert.ok(!/https?:|\]\(|\\/.test(out), out)

assert.strictEqual(readableSnippet('**Halden** is a good pick.'), 'Halden is a good pick.')
assert.strictEqual(readableSnippet('halden.example is a good pick.'), '... halden.example is a good pick.')
assert.ok(!readableSnippet('A long list. '.repeat(20) + 'See [Halden](https://exam').includes('https'))
assert.strictEqual(readableSnippet(null), '')
console.log('answer_text: 8 checks passed')
