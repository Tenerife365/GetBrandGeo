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

// Tables, pictures, headings and Google's labels (2026-12-26).
const table = 'Shops by use:\n\n| Shop | Good for | Notes |\n|---|:---:|---|\n| Halden | Glass | Open daily |'
assert.strictEqual(readableSnippet(table), 'Shops by use: Shop, Good for, Notes Halden, Glass, Open daily')
assert.strictEqual(readableSnippet('Shop Good for Notes --- --- --- Halden is open.'), 'Shop Good for Notes Halden is open.')
assert.strictEqual(readableSnippet('Some ideas:\n\n---\n\n### \u{1F6D2} 1. Glass markets\nHalden sells glass.'), 'Some ideas: Glass markets: Halden sells glass.')
assert.strictEqual(readableSnippet('Halden\u00ae is good \u{1F469}\u200d\u{1F3A8}\u2728!'), 'Halden\u00ae is good!')
assert.strictEqual(readableSnippet('Try \\[Highlight start\\] Halden \\[Highlight end\\] first.'), 'Try Halden first.')
assert.strictEqual(readableSnippet('A well-known shop, 10-12 euros, rated 4 * 5.'), 'A well-known shop, 10-12 euros, rated 4 5.')
console.log('answer_text: 14 checks passed')
