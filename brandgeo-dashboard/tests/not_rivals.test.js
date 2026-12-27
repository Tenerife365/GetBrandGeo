/** not_rivals.test.js - which names may stand as "named instead of you". node tests/not_rivals.test.js */
const assert = require('assert')
const path = require('path')
const FN = path.join(__dirname, '..', 'netlify', 'functions')
const { isRival, rivalsOnly, withRivalsOnly, nameKey } = require(path.join(FN, '_not_rivals.js'))
const { readNames, namesInBoldLists } = require(path.join(FN, '_audit_names.js'))
const { buildReportPayload } = require(path.join(FN, 'get-audit-report.js'))

const tests = []
const test = (name, f) => tests.push([name, f])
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
test('real rivals of 15 other businesses stay', () => {
  const yes = [['cryptocurrency exchange', 'Gemini'], ['personal finance app', 'Copilot'], ['used car retailer', 'Clutch'], ['AI meeting notes software', 'Microsoft Copilot'], ['AI image generator', 'ChatGPT'],
    ['grammar checker', 'ChatGPT'], ['AI customer support software', 'ChatGPT'], ['team chat software', 'Discord'], ['email marketing software', 'Substack'], ['data visualization software', 'Looker Studio'],
    ['financial data provider', 'Bloomberg'], ['IT advisory and consulting', 'Gartner'], ['VR headsets', 'Meta'], ['smart home speakers', 'Alexa'], ['online reputation management software', 'Trustpilot'],
    ['hotel booking platform', 'Tripadvisor'], ['SEO software', 'Google Search Console']]
  for (const [category, name] of yes) assert.strictEqual(isRival(name, { ...shop, category }), true, `${category}: ${name}`)
})
test('a business that only uses these sites gets none of them', () => {
  const no = [['restaurant', 'Tripadvisor'], ['restaurant', 'Google Maps'], ['boutique hotel', 'Trustpilot'], ['SEO agency', 'Google Search Console'], ['search engine optimization agency', 'Google'], ['digital advertising agency', 'LinkedIn'],
    ['social media marketing agency', 'Facebook'], ['community dental clinic', 'LinkedIn'], ['community bank', 'Facebook'], ['medical coding and billing', 'ChatGPT'], ['virtual assistant services', 'ChatGPT'],
    ['job costing software', 'LinkedIn'], ['court reporting services', 'Google'], ['trendy fashion store', 'Google Trends'], ['accommodating events venue', 'Facebook'],
    ['invoicing software', 'ChatGPT/OpenAI'], ['invoicing software', 'Facebook/Instagram'], ['invoicing software', 'G2 / Capterra']]
  for (const [category, name] of no) assert.strictEqual(isRival(name, { ...shop, category }), false, `${category}: ${name}`)
})
test('one company under two spellings is counted once, products keep their name', () => {
  assert.strictEqual(nameKey('Zorvane.AI'), nameKey('Zorvane AI')); assert.strictEqual(nameKey('Quarzo'), nameKey('Quarzo AI'))
  assert.notStrictEqual(nameKey('Zorvane'), nameKey('Zorvane Radar')); assert.notStrictEqual(nameKey('Dubai'), nameKey('Dub'))
  const row = { ...stored, competitor_flags: [], top_gaps: [], engine_results: [answer(0, 'chatgpt', ['Zorvane.AI']), answer(1, 'chatgpt', ['Zorvane AI', 'Zorvane.AI']), answer(2, 'chatgpt', ['Zorvane.AI'])] }
  assert.deepStrictEqual(withRivalsOnly(row).engine_results.map((x) => JSON.parse(x.competitors_mentioned).map((c) => c.name)), [['Zorvane.AI'], ['Zorvane.AI'], ['Zorvane.AI']])
})
test('names in one bold list are read, a bold sentence is not', () => {
  assert.deepStrictEqual(namesInBoldLists('The most cited are **Zorvane, Quillmark, Peek AI, Halden, and Velmora Suite**.').map((x) => x.name), ['Zorvane', 'Quillmark', 'Peek AI', 'Halden', 'Velmora Suite'])
  assert.deepStrictEqual(namesInBoldLists('**Set a budget, compare plans, and ask for a trial**'), [])
  assert.deepStrictEqual(namesInBoldLists('**Zorvane** and **Quillmark**'), [])
})
const ask = (answers, classify) => readNames(answers, { domain: shop.domain, aliases: ['Tessolab'], brandName: 'Tessolab', category: 'invoicing software', classify })
const names = (l) => (l ? JSON.parse(l).map((c) => c.name) : [])
test('a company accepted in the audit is counted in every full answer that names it', async () => {
  const answers = [
    { prompt: 'a', text: '1. **Zorvane**\n2. **Quillmark**', competitors: '[{"pos":1,"name":"Zorvane"},{"pos":2,"name":"Quillmark"}]' },
    { prompt: 'b', text: 'Many people pick Zorvane for this, others stay with Quillmark.', competitors: null },
    { prompt: 'c', text: 'The usual picks are **Halden, Zorvane, Velmora and Orvo**.', competitors: null },
    { prompt: 'd', text: 'Nothing fits.', competitors: null },
  ]
  const { lists, unread } = await ask(answers, async (c) => c)
  assert.strictEqual(unread, 0)
  assert.deepStrictEqual(lists.map(names), [['Zorvane', 'Quillmark'], ['Zorvane', 'Quillmark'], ['Halden', 'Zorvane', 'Velmora', 'Orvo'], []])
})
test('votes: refused everywhere stays out, one no among several yes does not remove', async () => {
  const one = (i) => ({ prompt: `q${i}`, text: '1. **Zorvane**\n2. **Grand Halden Hotel**', competitors: '[{"pos":1,"name":"Zorvane"},{"pos":2,"name":"Grand Halden Hotel"}]' })
  let calls = 0
  const { lists } = await ask([one(0), one(1), one(2)], async (c) => (calls++ === 1 ? [] : c.filter((x) => x.name === 'Zorvane')))
  assert.deepStrictEqual(lists.map(names), [['Zorvane'], ['Zorvane'], ['Zorvane']])
})
test('a model that cannot answer is asked twice, then reported', async () => {
  let calls = 0
  const { unread } = await ask([{ prompt: 'a', text: '**Zorvane**', competitors: '[{"pos":1,"name":"Zorvane"}]' }], async (c, ctx) => { calls++; ctx.onUnread(); return c })
  assert.deepStrictEqual([calls, unread], [2, 1])
})
;(async () => {
  for (const [name, f] of tests) { await f(); console.log('ok  ' + name) }
  console.log(`${tests.length} passed, 0 failed`)
})().catch((e) => { console.error(e); process.exit(1) })
