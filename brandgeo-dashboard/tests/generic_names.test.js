/**
 * generic_names.test.js - everyday words, headings and kinds of company are not
 * competitors, in any trade, and real companies made of plain words still are.
 * Also keeps the write rule (_analysis.js) and the read rule (competitorFilter.ts)
 * equal. Run from brandgeo-dashboard/: node tests/generic_names.test.js
 */
const assert = require('assert')
const path = require('path')
require('./helpers/ts_require')
const A = require(path.join(__dirname, '..', 'netlify', 'functions', '_analysis.js'))
const F = require(path.join(__dirname, '..', 'src', 'lib', 'competitorFilter'))

let passed = 0
const check = (name, fn) => { fn(); passed++; console.log(`ok ${passed} - ${name}`) }

const JUNK = {
  'one everyday word': ['Pricing', 'Website', 'Metrics', 'Note', 'Expertise', 'Logistics', 'Feedback', 'Timeframe', 'Agencies', 'TRANSPARENCY', 'Reviews'],
  'marketing terms': ['Content Marketing', 'Digital Marketing Agency', 'Social Proof', 'Lead Generation', 'Email Marketing', 'Customer Reviews', 'Brand Mentions', 'Local Search Visibility', 'Thought Leadership Strategy', 'Search Engine Rankings'],
  'headings and criteria': ['Key Features', 'Key Question', 'Best Value', 'Overall Best Features', 'Summary Verdict', 'Data Access & Pricing', 'Security and Compliance Certifications', 'Engine & Location Coverage', 'The Type of Search', 'Case Studies'],
  'contract language': ['Financial Terms', 'Contract Terms', 'Costs, Fees, and Payment Terms', 'Replacement Guarantee & Refund Terms', 'Duration and Termination Clauses', 'Fully Loaded Employer Costs', 'Sourcing and Screening Process', 'Your Internal Capacity'],
  'a kind of company': ['Regional Specialist Agencies', 'Established Full-Service Agencies', 'Dedicated Luxury Caterers', 'Enterprise Real-Time Transportation Visibility Platforms', 'Real-Time Visibility Platforms', 'High-End & Luxury Boutique Agencies', 'Top Orlando-Specific Management Companies', 'Specialized Private Consultancies', 'Local Plumbing Companies', 'Independent Dental Suppliers'],
  'labels and questions': ['Best for', 'Best for Budget & Affordability', 'Option A', 'What are the fees', 'How to Choose', 'For Tech & Product Leadership', 'Head of People', 'HR Manager', 'DevOps Engineer', 'Hiring Manager Interview'],
  'times and amounts': ['09:00 AM', 'Hour 3', 'Hour 7\u20138', 'Day 1', 'Ziua 1 & 2', 'Horas 1 e 2', '15% and 25% OTE', '4x and 5x OTE'],
}
// Real, well known companies, chosen because their names are plain words.
const COMPANIES = [
  'The Agency', 'The Standard', 'The Trade Desk', 'Mention', 'Best Buy', 'Best Western', 'Main Line Health', 'Global Payments', 'Legal & General',
  'General Motors', 'Community Health Systems', 'Independent Health', 'Regional Finance', 'Brand Finance', 'Fast Company', 'Constant Contact',
  'Content Marketing Institute', 'Human Interest', 'Monday.com', 'Enterprise', 'Compass', 'Format', 'Motion', 'Crayon', 'Public', '3M', '7-Eleven',
  'Focus Features', 'Capital One', 'Social Media Examiner', 'Surfer SEO', 'Specialized', 'First Data', 'NTT Data', 'Expert Market',
  'Harbor Property Management', 'Specialized Property Management', 'Westfield Wealth Management', 'Dale Carnegie Training', 'Who What Wear', 'For Eyes',
  'Strategy', 'Smart Insights', 'Growth Marketing Pro', 'Top Growth Marketing', 'Head of Zeus', 'Best for Britain', 'Leading Real Estate Companies', 'Brand Finance', 'Time Doctor',
  'Dedicated Realty', 'Boutique Air', 'Local Falcon', 'Trusted Housesitters', 'People Data Labs', 'SuccessFactors', 'Day One', 'Level 3 Communications',
]

for (const [kind, names] of Object.entries(JUNK)) {
  check(`${kind}: not a competitor`, () => { for (const n of names) assert.deepStrictEqual([n, A.isCompanyName(n), F.isLikelyCompanyName(n)], [n, false, false]) })
}
check('companies made of plain words stay', () => {
  for (const n of COMPANIES) assert.deepStrictEqual([n, A.isGenericName(n), F.isGenericName(n), A.isCompanyName(n), F.isLikelyCompanyName(n)], [n, false, false, true, true])
})
check('the write rule and the read rule agree', () => {
  const lists = require(path.join(__dirname, '..', 'src', 'lib', 'genericNames.json'))
  const words = Object.values(lists).flatMap((s) => s.split(/[ |]/))
  const pool = [...words.filter((_, i) => i % 9 === 0), 'Acme', '7', 'x']
  for (const a of pool) for (const b of pool) for (const n of [`${a} ${b}`, `The ${a} & ${b}`, `${a} Acme ${b}`]) assert.strictEqual(A.isGenericName(n), F.isGenericName(n), n)
  for (const n of [...Object.values(JUNK).flat(), ...COMPANIES, '', '!!']) assert.strictEqual(A.isGenericName(n), F.isGenericName(n), n)
})
check('an answer keeps its companies and drops its headings', () => {
  const text = '1. **Northwind Catering** - corporate lunches\n2. **Contract Terms** - ask first\n3. **Dedicated Event Caterers** - for weddings\n4. **The Agency** - brokers'
  const got = JSON.parse(A.analyseResponse(text, { brand_aliases: ['Zenbrand'], known_competitors: [] }).competitors_mentioned).map((c) => c.name)
  assert.deepStrictEqual(got, ['Northwind Catering', 'The Agency'])
})
check('a competitor the client listed is found even when its name is generic', () => {
  const r = A.analyseResponse('Many buyers compare Expert Reviews with others.', { brand_aliases: ['Zenbrand'], known_competitors: ['Expert Reviews'] })
  assert.match(String(r.competitors_mentioned), /Expert Reviews/)
  // And the dashboard shows it, while the same words in a list stay hidden.
  const shown = (pos) => F.aggregateCompetitors([{ llm: 'gemini', competitors_mentioned: JSON.stringify([{ pos, name: 'Expert Reviews' }]) }]).length
  assert.deepStrictEqual([shown(99), shown(1)], [1, 0])
})
console.log(`\n${passed} checks passed`)
