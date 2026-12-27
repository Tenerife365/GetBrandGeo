// Company names SerpApi loses in Google answers (2026-12-26). All names invented.
const assert = require('assert')
const { restoreNames, withLostNames, nameFromLabel } = require('../netlify/functions/_serp_names')
const { flattenAiOverviewBlocks } = require('../netlify/functions/_collect')
const { analyseResponse } = require('../netlify/functions/_analysis')

let n = 0
const test = async (name, fn) => { await fn(); n++; console.log('ok', name) }

const chip = (name) => `<div data-container-id="3e747c3d-4538" style='display: contents;'><span jsuid="a"><!--qk a/b--><span class="">${name}</span><!--TgQPHd|||kB0Yic|[[&quot;${name}&quot;,&quot;7d46f5c09e5aa8a6&quot;,&quot;&quot;]]--></span></div>`
const lost = (url, label) => `<span><a class="g" href="/url?sa=i&amp;url=${url}&amp;ved=2"><!--TgQPHd|||kB0Yic|[[&quot;${url}&quot;,null]]--></a><!--TgQPHd|||kB0Yic;u9;kE|[[[&quot;${label}&quot;,&quot;&quot;]]]--></span>`
const comps = (t) => JSON.parse(analyseResponse(t, {}).competitors_mentioned || '[]').map(c => c.name)

;(async () => {
  await test('AI Mode: bullets that start with a lost name', () => {
    const html = `<ul><li>${chip('Zorvane')}<span>: Built for large teams (from $60).</span></li><li>${chip('Quillmark AI')}<span><strong>:</strong> Good entry point for small teams.</span></li></ul>`
    const r = restoreNames('### Tools\n\n- : Built for large teams \\(from $60\\). [0]\n- **:** Good entry point for small teams.', html)
    assert.strictEqual(r.text, '### Tools\n\n- Zorvane: Built for large teams \\(from $60\\). [0]\n- **Quillmark AI:** Good entry point for small teams.')
    assert.deepStrictEqual(comps(r.text), ['Zorvane', 'Quillmark AI'])
  })
  await test('several lost names on one line keep their order', () => {
    const html = `<li>${chip('Zorvane')}<span> / </span>${chip('Quillmark')}<span> / </span>${chip('Tessolab')}<span>: Practical options for a quick look.</span></li>`
    assert.strictEqual(restoreNames('- / / : Practical options for a quick look.', html).text, '- Zorvane / Quillmark / Tessolab: Practical options for a quick look.')
  })
  await test('a name lost before a bracket goes before the escape sign', () => {
    const html = `<li>${chip('Zorvane')}<span> (Brand Lens): Tracks mentions at scale.</span></li>`
    assert.strictEqual(restoreNames('- \\(Brand Lens\\): Tracks mentions at scale.', html).text, '- Zorvane \\(Brand Lens\\): Tracks mentions at scale.')
  })
  await test('a name lost inside and at the end of a sentence', () => {
    const html = `<p>Reachable on foot via the ${chip('Zorvane')} every day of the year.</p><p>The most complete listing is still ${chip('Tessolab')}</p>`
    assert.strictEqual(restoreNames('Reachable on foot via the every day of the year.\nThe most complete listing is still', html).text,
      'Reachable on foot via the Zorvane every day of the year.\nThe most complete listing is still Tessolab')
  })
  await test('a name that is already there is not added twice', () => {
    const t = '- Zorvane: Built for large teams.'
    assert.deepStrictEqual(restoreNames(t, `<li>${chip('Zorvane')}<span>: Built for large teams.</span></li>`), { text: t, added: [] })
  })
  await test('the same words twice in the answer: nothing is guessed', () => {
    const t = '- : Built for large teams.\n- : Built for large teams.'
    assert.strictEqual(restoreNames(t, `<li>${chip('Zorvane')}<span>: Built for large teams.</span></li>`).text, t)
  })
  await test('AI Overview: a link without text takes the name its own address confirms', () => {
    const html = `<p>Tools such as Quillmark , ${lost('https://tryzorvane.com', 'Zorvane AI search visibility')}, and Tessolab track this.</p>`
    assert.strictEqual(restoreNames('Tools such as Quillmark , , and Tessolab track this.', html).text, 'Tools such as Quillmark , Zorvane, and Tessolab track this.')
    assert.strictEqual(nameFromLabel('Brand monitoring tools', 'https://tryzorvane.com'), null)
    assert.strictEqual(nameFromLabel('Zorvane AI', 'not a link'), null)
  })
  const table = { type: 'table', table: [['Platform', 'Engines', 'Price'], ['Quillmark', 'ChatGPT, Gemini', '$25'], ['ChatGPT, Perplexity, Copilot', '$99']] }
  await test('AI Overview: tables are kept, a short row has an empty first cell', () => {
    assert.deepStrictEqual(flattenAiOverviewBlocks([table]), ['| Platform | Engines | Price |', '| --- | --- | --- |', '| Quillmark | ChatGPT, Gemini | $25 |', '|  | ChatGPT, Perplexity, Copilot | $99 |'])
    assert.deepStrictEqual(flattenAiOverviewBlocks([{ type: 'table', table: 'x' }, { type: 'table', table: [] }]), [])
  })
  await test('AI Overview: a company shown with its Maps profile keeps its name', () => {
    const list = [
      { local_result: { title: 'Zorvane \u2022 Halden' }, snippet: 'Built for large teams.' },
      { local_result: { title: 'Quillmark' }, snippet: 'quillmark (Main Street 8) is a second option.' },
      { local_result: { title: 'Tessolab' }, list: [{ snippet: 'Best for: small teams' }] },
      { local_result: {}, snippet: 'No profile name.' },
      { local_result: null, snippet: 'No profile.' },
    ]
    assert.deepStrictEqual(flattenAiOverviewBlocks([{ type: 'list', list }]), [
      '- Zorvane: Built for large teams.', '- quillmark (Main Street 8) is a second option.',
      '- Tessolab', '- Best for: small teams', '- No profile name.', '- No profile.'])
  })
  await test('AI Overview: the lost first cell is filled', () => {
    const html = `<table><tr><td><strong>${lost('https://zorvane.com', 'Zorvane AI')}</strong></td><td>ChatGPT, Perplexity, Copilot</td><td>$99</td></tr></table>`
    const r = restoreNames(flattenAiOverviewBlocks([table]).join('\n'), html)
    assert.ok(r.text.includes('| Zorvane | ChatGPT, Perplexity, Copilot | $99 |'), r.text)
  })
  await test('the page is untrusted: markup in a name does not reach the answer', () => {
    const r = restoreNames('- : Built for large teams.', `<li>${chip('Zor&lt;b&gt;vane](x)')}<span>: Built for large teams.</span></li>`)
    assert.ok(!/[<>[\]]/.test(r.text.slice(2)), r.text)
  })
  const meta = { raw_html_file: 'https://serpapi.com/searches/abc/def.html' }
  const page = `<li>${chip('Zorvane')}<span>: Built for large teams.</span></li>`
  const T = '- : Built for large teams.'
  await test('reading the page: only SerpApi, no key, and every failure keeps the answer', async () => {
    let asked = null
    const good = async (u, o) => { asked = u; assert.strictEqual(o.redirect, 'error'); return { ok: true, text: async () => page } }
    assert.strictEqual(await withLostNames(T, meta, { fetchImpl: good }), '- Zorvane: Built for large teams.')
    assert.strictEqual(asked, meta.raw_html_file)
    asked = null
    for (const u of ['https://example.com/searches/a.html', 'http://serpapi.com/searches/a.html', 'https://serpapi.com.example.com/searches/a.html', undefined]) {
      assert.strictEqual(await withLostNames(T, { raw_html_file: u }, { fetchImpl: good }), T)
    }
    assert.strictEqual(await withLostNames(T, meta, { fetchImpl: good, leftMs: 500 }), T)
    assert.strictEqual(asked, null)
    assert.strictEqual(await withLostNames(T, undefined, { fetchImpl: good }), T)
    assert.strictEqual(await withLostNames(T, meta, { fetchImpl: async () => { throw new Error('down') } }), T)
    assert.strictEqual(await withLostNames(T, meta, { fetchImpl: async () => ({ ok: false, status: 404 }) }), T)
  })
  await test('a large hostile page does not hang', () => {
    const t0 = Date.now()
    restoreNames(T, '<div data-container-id="a">'.repeat(20000) + '<a href="x"> '.repeat(20000) + '<!--'.repeat(20000))
    assert.ok(Date.now() - t0 < 4000, `${Date.now() - t0} ms`)
  })
  console.log(`${n} passed`)
})().catch(e => { console.error(e); process.exit(1) })
