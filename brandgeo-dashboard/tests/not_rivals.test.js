/** not_rivals.test.js - which names may stand as "named instead of you". node tests/not_rivals.test.js */
const assert = require('assert')
const path = require('path')
const FN = path.join(__dirname, '..', 'netlify', 'functions')
const { isRival, rivalsOnly, withRivalsOnly } = require(path.join(FN, '_not_rivals.js'))
const { buildReportPayload } = require(path.join(FN, 'get-audit-report.js'))

let n = 0
const test = (name, f) => { f(); n++; console.log('ok  ' + name) }
const shop = { domain: 'tessolab.example', brandName: 'Tessolab', category: 'AI visibility intelligence' }

test('assistants, networks, directories, general tools and disciplines are not rivals', () => {
  for (const x of ['ChatGPT', 'ChatGPT (OpenAI)', 'Perplexity', 'Google Gemini', 'Claude', 'LinkedIn', 'YouTube', 'G2', 'G2.com', 'Trustpilot', 'Google Business Profile', 'Google Search Console', 'Generative Engine Optimization', 'Schema.org']) {
    assert.strictEqual(isRival(x, shop), false, x)
  }
})
test('a longer name that only starts like one stays', () => {
  for (const x of ['Google Cloud', 'LinkedIn Learning', 'Medium Rare Studio', 'Claude Monet Interiors', 'Perform.AI', 'Peec AI', 'HubSpot AI Search Grader', 'Zorvane']) {
    assert.strictEqual(isRival(x, shop), true, x)
  }
})
test('a group stays when the brand is in that business', () => {
  const as = (category) => ({ ...shop, category })
  assert.strictEqual(isRival('LinkedIn', as('job board')), true)
  assert.strictEqual(isRival('ChatGPT', as('AI writing assistant')), true)
  assert.strictEqual(isRival('Capterra', as('software review site')), true)
  assert.strictEqual(isRival('Google Analytics', as('web analytics software')), true)
  assert.strictEqual(isRival('YouTube', as('video hosting')), true)
  assert.strictEqual(isRival('LinkedIn', as('sports apparel and footwear')), false)
  assert.strictEqual(isRival('ChatGPT', as('answer engine optimization agency')), false)
  assert.strictEqual(isRival('ChatGPT', as('unknown (domain-name guess only)')), false)
})
test('the brand itself, in any spelling, is never its own rival', () => {
  for (const x of ['Tessolab', 'TESSOLAB', 'tessolab.example', 'Tesso Lab']) assert.strictEqual(isRival(x, shop), false, x)
  assert.strictEqual(isRival('Tessolab Rivals Ltd', shop), true)
  assert.strictEqual(isRival('Zorvane', { domain: null, brandName: null, category: null }), true)
})
test('a stored list: only removals, and a broken one is left alone', () => {
  assert.strictEqual(rivalsOnly('[{"pos":1,"name":"ChatGPT"},{"pos":2,"name":"Zorvane"}]', shop), '[{"pos":2,"name":"Zorvane"}]')
  assert.strictEqual(rivalsOnly('[{"pos":1,"name":"ChatGPT"}]', shop), null)
  assert.strictEqual(rivalsOnly('not json', shop), 'not json')
  assert.strictEqual(rivalsOnly(null, shop), null)
})
const answer = (prompt_id, engine, names, brand_mentioned = false) => ({
  prompt_id, engine, prompt: `question ${prompt_id}`, brand_mentioned, brand_position: null, sentiment: 'neutral', snippet: 'text', grounded: false,
  competitors_mentioned: names.length ? JSON.stringify(names.map((name, i) => ({ pos: i + 1, name }))) : null,
})
const stored = {
  domain: shop.domain, brand_name: shop.brandName, category: shop.category, ai_score: 0, engine_states: {}, dimensions: {}, engines_used: [], depth: 'full',
  engine_results: [answer(0, 'chatgpt', ['ChatGPT', 'Zorvane']), answer(0, 'perplexity', ['Quillmark']), answer(1, 'chatgpt', ['LinkedIn']), answer(2, 'chatgpt', ['Zorvane'], true), answer(3, 'gemini', ['Halden'])],
  competitor_flags: [{ engine: 'chatgpt', prompt: 'question 0', competitor_name: 'ChatGPT' }, { engine: 'chatgpt', prompt: 'question 1', competitor_name: 'LinkedIn' }],
  top_gaps: [{ engine: 'chatgpt', prompt: 'question 0', issue: 'competitor_named', competitor_named: 'ChatGPT' }],
}
test('an older report is corrected when it is read: answers, flags and gaps agree', () => {
  const before = JSON.stringify(stored)
  const out = buildReportPayload(stored, { canSeeFullReport: true })
  assert.deepStrictEqual(out.competitor_names, ['Zorvane', 'Quillmark', 'Halden'])
  assert.ok(!/ChatGPT"|LinkedIn/.test(JSON.stringify([out.top_gaps, out.competitor_flags, out.engine_results.map((r) => r.competitors_mentioned)])))
  assert.deepStrictEqual(out.top_gaps.map((g) => g.prompt), ['question 0', 'question 3', 'question 0'], 'another question comes before the same one again')
  assert.strictEqual(JSON.stringify(stored), before, 'the stored row is not changed')
  const locked = buildReportPayload(stored, { canSeeFullReport: false })
  assert.deepStrictEqual(locked.competitor_names, ['Zorvane', 'Quillmark', 'Halden'])
  assert.ok(!('engine_results' in locked))
})
test('a report with nothing to remove is the same object, broken rows do not throw', () => {
  const fine = { ...stored, engine_results: [answer(0, 'chatgpt', ['Zorvane'])], competitor_flags: [{ engine: 'chatgpt', prompt: 'question 0', competitor_name: 'Zorvane' }] }
  assert.strictEqual(withRivalsOnly(fine), fine)
  assert.strictEqual(withRivalsOnly(null), null)
  withRivalsOnly({ engine_results: [null, {}, { competitors_mentioned: '[null]' }], competitor_flags: [null] })
})
console.log(`${n} passed`)
