/**
 * Company names the reports used to lose (2026-12-25). All names are invented.
 * Run: node tests/competitor_names.test.js
 */
const assert = require('assert')
const { analyseResponse, stripEngineLabels, cleanCandidateName } = require('../netlify/functions/_analysis')
const { classifyCompetitors } = require('../netlify/functions/_competitor_filter')
const { buildResultRow } = require('../netlify/functions/_collect')

const cfg = { brand_aliases: ['Zenbrand'], brand_website: 'zenbrand.example', known_competitors: [] }
const parse = (text, known = []) => JSON.parse(analyseResponse(text, { ...cfg, known_competitors: known }).competitors_mentioned || '[]')
const sure = (text, known) => parse(text, known).filter(c => !c.unsure).map(c => c.name)
const unsure = (text, known) => parse(text, known).filter(c => c.unsure).map(c => c.name)
const reply = (names) => async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: `Category: x\n<keep>${JSON.stringify(names)}</keep>` }] }) })
let n = 0
const eq = (label, got, want) => { assert.deepStrictEqual(got, want, label); n++ }

async function main() {
  // Gemini: the colon stands inside the bold name.
  const colon = 'Studios to know:\n*   **Quarzo Gaming:** Known for style.\n    *   **Strength:** art.\n*   **Velmora City:** Daring maths.\n    *   **Strength:** risk.'
  eq('colon names wait for the gate', unsure(colon), ['Quarzo Gaming', 'Velmora City'])
  eq('and are never stated without it', sure(colon), [])
  eq('a label used twice is a field', unsure('* **Best Use:** a\n* **Quarzo Gaming:** b\n* **Best Use:** c'), ['Quarzo Gaming'])
  eq('a colon name the client listed is certain', sure(colon, ['Quarzo Gaming']), ['Quarzo Gaming'])

  // A linked lowercase name whose link goes to its own site.
  eq('linked own name', sure('* **[tinytoys](https://www.tinytoys.example):** wooden toys'), ['tinytoys'])
  eq('a long link does not hide the name', sure(`* **[Quarzo Gaming](https://quarzogaming.example/${'a'.repeat(150)})** is one`), ['Quarzo Gaming'])
  eq('a link to another site proves nothing', sure('* [read more](https://www.tinytoys.example/x) here'), [])
  eq('no bracket left in a name', cleanCandidateName('[tinytoys.example](https://tinytoys.example)'), 'tinytoys.example')

  // Tables: the first cell of each row, never the header.
  const table = '| Shop | Good for |\n|---|---|\n| **basalto** | Desks |\n| Velmora | Beds |'
  eq('table rows', unsure(table), ['Velmora', 'basalto'].sort((a, b) => table.indexOf(a) - table.indexOf(b)))

  // One company, two spellings in one answer; half a bracket.
  eq('short and long form are one', sure('**Orvo** and **Orvo Germany** and **Velmora**'), ['Orvo', 'Velmora'])
  eq('stray bracket', cleanCandidateName('Velmora Radar)'), 'Velmora Radar')
  eq('German heading', sure('**Für Design & Qualität**\n**Velmora**'), ['Velmora'])

  // A bold heading above a list is a section title or a company: the gate decides.
  const sections = '### **Quiet Garden Corners**\n* **Velmora Hill:** a\n* **Orvo Bay:** b\n\n### **Travel Tips**\n* **Stay:** c\n* **Plan Ahead:** d'
  eq('section titles are not certain', sure(sections), [])
  eq('section titles wait for the gate', unsure(sections).slice(0, 2), ['Quiet Garden Corners', 'Travel Tips'])
  eq('a listed company as a heading stays certain', sure(sections.replace('Travel Tips', 'Quarzo Gaming'), ['Quarzo Gaming']), ['Quarzo Gaming'])
  eq('company headings with the same fields stay certain', sure('### **Velmora**\n- **Pricing:** a\n- **Best for:** b\n### **Orvo Suite**\n- **Pricing:** c\n- **Best for:** d'), ['Velmora', 'Orvo Suite'])
  eq('company headings over plain text stay certain', sure('### **Velmora**\nA studio.\n### **Orvo Suite**\nA shop.'), ['Velmora', 'Orvo Suite'])

  // Google's labels and link ids.
  eq('labels', stripEngineLabels('Try \\[Beginn der Markierung\\] Eichwald \\[Ende der Markierung\\] now'), 'Try Eichwald now')
  eq('labels, English and Romanian', stripEngineLabels('[Highlight start] A [Highlight end] și [Începutul evidențierii] B [Sfârșitul evidențierii] .'), 'A și B .')
  eq('link ids', stripEngineLabels('Velmora _pNcXa6a5HYC4mtkP2OeQgQk_30 depends'), 'Velmora depends')
  eq('placeholders, links and snake_case stay', stripEngineLabels('[city] [Highlight](https://a.example/x) some_long_variable_name_30'), '[city] [Highlight](https://a.example/x) some_long_variable_name_30')
  eq('a short highlighted name counts', sure('Try \\[Beginn der Markierung\\] Eichwald \\[Ende der Markierung\\] now'), ['Eichwald'])
  const row = buildResultRow({ engine: 'google_ai', prompt_id: 1, client_id: 1, text: 'Try [Highlight start] Eichwald [Highlight end] now', client_config: cfg })
  eq('stored text is clean', row.response_text, 'Try Eichwald now')

  // The model gate.
  const list = [{ pos: 1, name: 'Velmora' }, { pos: 2, name: 'Orvo Suite' }, { pos: 3, name: 'Quarzo', unsure: 'Name: a line' }, { pos: 4, name: 'Pricing Notes', unsure: 'Name: a line' }]
  const known = { cfg: { ...cfg, known_competitors: ['Orvo'] }, apiKey: 'k' }
  eq('a listed competitor survives a no', (await classifyCompetitors(list, { ...known, fetchImpl: reply(['Quarzo']) })), [{ pos: 2, name: 'Orvo Suite' }, { pos: 3, name: 'Quarzo' }])
  eq('no answer: unsure names go, the rest stays', (await classifyCompetitors(list, { ...known, fetchImpl: async () => { throw new Error('x') } })).map(c => c.name), ['Velmora', 'Orvo Suite'])
  eq('no key: the same', (await classifyCompetitors(list, { ...known, apiKey: '' })).map(c => c.name), ['Velmora', 'Orvo Suite'])
  console.log(`${n} checks passed`)
}
main().catch(e => { console.error(e); process.exit(1) })
