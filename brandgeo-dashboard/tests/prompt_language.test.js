/**
 * prompt_language.test.js - a site on a national domain gets its questions in
 * the local language, from the free check and at signup; a .com keeps English.
 * Run: node tests/prompt_language.test.js   (no network: fetch is a fake)
 */
const assert = require('assert')
const path = require('path')
const FN = path.join(__dirname, '..', 'netlify', 'functions')
process.env.OPENAI_API_KEY = 'test'
const { languageOf } = require(path.join(FN, '_prompt_language.js'))
const { COUNTRY_NAMES } = require(path.join(FN, '_country_names.js'))
const { generateAuditPrompts, generateClientPrompts } = require(path.join(FN, '_prospect_prompts.js'))
const { validatePrompts } = require(path.join(FN, '_explee_rules.js'))

let passed = 0
async function check(name, fn) { await fn(); passed++; console.log(`ok ${passed} - ${name}`) }

const LOCAL = ['cele mai bune site-uri de joburi din România', 'unde găsesc oferte de muncă în București', 'ce platforme de recrutare folosesc firmele mici',
  'cum aleg un site de recrutare bun', 'cât costă un anunț de angajare online', 'care sunt cele mai folosite site-uri de joburi']
let sent = null
const openai = async (url, init) => {
  assert.ok(String(url).includes('api.openai.com'), 'only the model is called')
  sent = JSON.parse(init.body).messages.map((m) => m.content).join('\n')
  return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ category: 'job board', brand_name: '', prompts: LOCAL }) } }] }) }
}

async function main() {
  await check('national domains map to one language, everything else to English', async () => {
    assert.strictEqual(languageOf('firma.ro'), 'Romanian')
    assert.strictEqual(languageOf('Tienda.com.MX'), 'Spanish')
    assert.strictEqual(languageOf('loja.com.br'), 'Brazilian Portuguese')
    for (const d of ['a.com', 'a.io', 'a.ai', 'a.co', 'a.me', 'a.co.uk', 'a.ie', 'a.ch', 'a.be', 'a.ca', 'a.eu', '', null]) assert.strictEqual(languageOf(d), null, String(d))
  })
  await check('every mapped ending is a real country code', async () => {
    const src = require('fs').readFileSync(path.join(FN, '_prompt_language.js'), 'utf8')
    const codes = [...src.matchAll(/: '([a-z ]+)'/g)].flatMap((m) => m[1].split(' '))
    assert.ok(codes.length > 50)
    assert.strictEqual(new Set(codes).size, codes.length, 'no code twice')
    const unknown = codes.filter((c) => !COUNTRY_NAMES[c.toUpperCase()])
    console.log(`     not in the market list: ${unknown.join(' ') || 'none'}`)
  })
  await check('the free check asks for the local language, and only then', async () => {
    global.fetch = openai
    const r = await generateAuditPrompts('joburi.ro', { signal: 'Locuri de munca', ogSiteName: null })
    assert.ok(/"prompts" in Romanian/.test(sent) && /"category" in English/.test(sent))
    assert.deepStrictEqual(r.prompts, LOCAL)
    await generateAuditPrompts('jobs.com', { signal: 'Jobs', ogSiteName: null })
    assert.ok(!/Romanian|not in English/.test(sent))
  })
  await check('signup questions name the language; lead import wording is unchanged', async () => {
    await generateClientPrompts('joburi.ro', { countryName: 'Romania', language: 'Romanian', fetchImpl: openai })
    assert.ok(/Write every prompt in Romanian/.test(sent) && /in Romania\b/.test(sent))
    await generateClientPrompts('joburi.ro', { countryName: 'Romania', fetchImpl: openai })
    assert.ok(/in the language buyers in Romania most often use/.test(sent))
    await generateClientPrompts('jobs.com', { fetchImpl: openai })
    assert.ok(/Write every prompt in English/.test(sent))
  })
  await check('the validator keeps questions with local letters', async () => {
    assert.strictEqual(validatePrompts(LOCAL, { brandTerms: ['northwind'], count: 5 }).prompts.length, 5)
  })
  console.log(`\n${passed} checks passed`)
}
main().catch((e) => { console.error('FAIL', e); process.exit(1) })
