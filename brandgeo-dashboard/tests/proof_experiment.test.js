// scripts/experiment-tracker.ts, experiment-run.mjs and mine-citation-targets.ts on invented data.
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')

const script = (f) => path.join(__dirname, '..', '..', 'scripts', f)
const load = (f) => import(pathToFileURL(script(f)).href)
let n = 0
const ok = (name, fn) => { fn(); n++; console.log('  ok  ', name) }

;(async () => {
  const T = await load('experiment-tracker.ts'), R = await load('experiment-run.mjs'), M = await load('mine-citation-targets.ts')
  const engines = T.ENGINES
  const questions = ['A', 'B', 'C', 'D', 'E', 'F'].flatMap((b) => Array.from({ length: 10 }, (_, i) => ({ id: `${b}${i}`, brand: b, text: `Which supplier is best for case ${i}?` })))
  const plan = { name: 'test', seed: 'seed one', fingerprint: T.fingerprint(questions), questions: T.assign(questions, 'seed one') }
  // Every cell of the given runs, each run closed at its end; name(q, llm, run) decides.
  const lines = (name, runs = 12, skip = () => false) => {
    const out = []
    for (let run = 1; run <= runs; run++) {
      for (const q of plan.questions) for (const llm of engines) if (!skip(run, llm, q)) out.push({ run, prompt_id: q.id, llm, status: 'ok', named: name(q, llm, run) })
      out.push({ run, closed: 'complete' })
    }
    return out
  }
  const never = () => false, worked = (q, _l, run) => q.arm === 'treatment' && run > 6 && Number(q.id[1]) % 2 === 0

  ok('the draw gives 5 and 5 in every brand, repeats, and moves with the seed', () => {
    for (const b of 'ABCDEF') assert.strictEqual(plan.questions.filter((q) => q.brand === b && q.arm === 'treatment').length, 5)
    const again = T.assign([...questions].reverse(), 'seed one')
    for (const q of again) assert.strictEqual(q.arm, plan.questions.find((x) => x.id === q.id).arm)
    assert.notDeepStrictEqual(T.assign(questions, 'seed two').map((q) => q.arm), plan.questions.map((q) => q.arm))
    assert.throws(() => T.assign(questions, ' '), /seed/)
  })
  ok('a plan with a hand made arm, a missing question or a changed question is refused', () => {
    const swap = plan.questions.map((q) => ({ ...q }))
    const t = swap.find((q) => q.brand === 'A' && q.arm === 'treatment'), c = swap.find((q) => q.brand === 'A' && q.arm === 'control')
    t.arm = 'control'; c.arm = 'treatment'
    assert.throws(() => T.checkPlan({ ...plan, questions: swap }), /not the one the seed gives/)
    assert.throws(() => T.checkPlan({ ...plan, questions: plan.questions.slice(1) }), /9 questions/)
    assert.throws(() => T.checkPlan({ ...plan, questions: plan.questions.map((q, i) => (i ? q : { ...q, text: 'An easier question' })) }), /fingerprint/)
    T.checkPlan(plan)
  })
  ok('no change: no success', () => {
    const r = T.report(plan, lines(never), 500)
    assert.deepStrictEqual([r.result.effect, r.result.streak, r.result.verdict, r.result.p], [0, 0, 'no success', 1])
  })
  ok('a real effect after run 6: found, and the weekly table shows when', () => {
    const r = T.report(plan, lines(worked), 2000)
    assert.ok(r.result.verdict === 'success' && r.result.streak === 6 && r.result.p < 0.01, JSON.stringify(r.result))
    assert.strictEqual(r.weekly.length, 6)
    assert.strictEqual(r.weekly[2].all.delta, 0)
    assert.ok(r.weekly[3].all.delta > 0.2)
    assert.strictEqual(r.weekly[3].answers, 2 * 60 * 4)
    assert.deepStrictEqual(T.report(plan, lines(worked), 2000).result, r.result)
  })
  ok('until run 12 is closed: no verdict, and weeks 4 to 6 show only a count', () => {
    for (const l of [lines(worked, 11), lines(worked).slice(0, -1)]) {
      const r = T.report(plan, l, 100)
      assert.deepStrictEqual([r.complete, r.result], [false, null])
      assert.deepStrictEqual(r.weekly[3], { week: 4, answers: 480, held: true })
      assert.strictEqual(r.weekly[2].all.delta, 0)
      assert.match(T.markdown(r), /No conclusion/)
      assert.match(T.markdown(r), /\| 4 \| All \| held back/)
    }
  })
  ok('nothing is added to a closed run, no run starts before the last one is closed', () => {
    const l = lines(never, 3), extra = { run: 2, prompt_id: 'A0', llm: 'gemini', status: 'ok', named: true }
    assert.throws(() => T.report(plan, [...l, extra]), /Run 2 is closed/)
    assert.throws(() => T.report(plan, [...l, { ...extra, run: 5 }]), /run 4 is not closed/)
  })
  ok('a run that never took place is closed with a reason: the study still ends, that run is not judged', () => {
    const r = T.report(plan, lines(worked, 12, (run) => run === 9), 200)
    assert.deepStrictEqual([r.complete, r.result.judged, r.result.streak, r.outages.length], [true, 5, 3, 4])
  })
  ok('an outage removes the engine from that run for both arms and never reads as not named', () => {
    // Perplexity answers only treated questions in run 8: counted naively that is a fake effect.
    const l = lines((q, llm, run) => llm === 'perplexity' && run === 8, 12, (run, llm, q) => run === 8 && llm === 'perplexity' && q.arm === 'control')
    const at = l.findIndex((r) => r.run === 8 && r.closed)
    l.splice(at, 0, ...plan.questions.filter((x) => x.arm === 'control').map((q) => ({ run: 8, prompt_id: q.id, llm: 'perplexity', status: 'error', named: null, error_code: 'quota' })))
    const r = T.report(plan, l, 200)
    assert.deepStrictEqual(r.outages, [{ run: 8, llm: 'perplexity', good: 30, expected: 60, errors: { quota: 30 } }])
    assert.strictEqual(r.result.effect, 0)
    assert.deepStrictEqual(r.missing, { treatment: 0, control: 0 })
    assert.match(T.markdown(r), /Run 8, perplexity: 30 of 60 answers\. quota 30/)
  })
  ok('two engines down end the row of runs; too few judged runs are inconclusive', () => {
    const r = T.report(plan, lines(worked, 12, (run, llm) => run === 9 && (llm === 'gemini' || llm === 'chatgpt')), 200)
    assert.deepStrictEqual([r.result.streak, r.outages.length], [3, 2])
    const dark = T.report(plan, lines(worked, 12, (run, llm) => run > 9 && (llm === 'gemini' || llm === 'chatgpt')), 200)
    assert.deepStrictEqual([dark.result.judged, dark.result.verdict], [3, 'inconclusive'])
  })
  ok('a single failed check is missing, a retry fills it, a second good answer is ignored', () => {
    const l = lines(never), i = l.findIndex((r) => r.run === 3 && r.prompt_id === 'A0' && r.llm === 'gemini')
    l[i] = { ...l[i], status: 'error', named: null, error_code: 'timeout' }
    const arm = plan.questions.find((q) => q.id === 'A0').arm
    assert.strictEqual(T.report(plan, l, 50).missing[arm], 1)
    l.splice(i + 1, 0, { ...l[i], status: 'ok', named: false }, { ...l[i], status: 'ok', named: true })
    const r = T.report(plan, l, 50)
    assert.deepStrictEqual([r.missing[arm], r.duplicates, r.weekly[1].all.treatment, r.weekly[1].all.control], [0, 1, 0, 0])
  })
  ok('rows from outside the plan are refused', () => {
    for (const bad of [{ prompt_id: 'Z9' }, { llm: 'claude' }, { run: 13 }]) {
      assert.throws(() => T.report(plan, [{ run: 1, prompt_id: 'A0', llm: 'gemini', status: 'ok', named: false, ...bad }]), /not in the plan/)
    }
  })
  ok('simulation: three runs in a row alone calls luck a success far too often, both rules together do not', () => {
    for (const sc of ['plain', 'shared']) {
      const s = T.simulate(0, 300, 'test', sc, 300)
      assert.ok(s.rowOfThree > 0.15, String(s.rowOfThree)); assert.ok(s.both < 0.09, String(s.both))
    }
  })
  ok('screening: 8 valid answers, no mention, and two engines that name companies', () => {
    const q = questions[0], rows = [1, 2].flatMap((run) => engines.map((llm) => ({ run, prompt_id: q.id, llm, status: 'ok', named: false, competitors: ['Alpha', 'Beta'] })))
    const pass = (l) => T.screened([q], l)[0].ok
    assert.strictEqual(pass(rows), true)
    assert.strictEqual(pass(rows.slice(1)), false)
    assert.strictEqual(pass(rows.map((r, i) => (i ? r : { ...r, named: true }))), false)
    assert.strictEqual(pass(rows.map((r) => (r.llm === 'gemini' ? r : { ...r, competitors: ['Alpha'] }))), false)
  })

  const brands = Object.fromEntries('ABCDEF'.split('').map((b) => [b, { market_id: 'GB', market_label: 'United Kingdom', client_config: { brand_aliases: [`Quellmar ${b}`], brand_website: `quellmar-${b.toLowerCase()}.test` } }]))
  ok('named: only the words a reader sees, never a link, a web address or an e-mail', () => {
    const n = (t) => R.namedIn(t, ['Quellmar Foods'])
    for (const t of ['Try **Quellmar Foods** first', 'QUELLMAR-FOODS is good', '[Quellmar Foods](https://x.test/a_(b))']) assert.strictEqual(n(t), true, t)
    for (const t of ['Beta is best ([source](https://www.quellmarfoods.test/best-caterers))', 'See https://list.test/quellmar-foods', 'Write to info@quellmarfoods.test', 'quellmar-foods.test', 'Quellmar', '']) assert.strictEqual(n(t), false, t)
    assert.strictEqual(R.linksTo({ response_text: '([x](https://www.quellmar.test/a))' }, 'https://quellmar.test/'), true)
    assert.strictEqual(R.linksTo({ response_text: 'https://notquellmar.test https://quellmar.test.evil.test', citations: null }, 'quellmar.test'), false)
    assert.strictEqual(R.linksTo({ response_text: '', citations: [{ link: 'https://quellmar.test/p' }] }, 'quellmar.test'), true)
  })
  ok('runner: a brand file that would never find the brand is refused', () => {
    R.checkBrands(questions, brands)
    const wrong = (c, x = {}) => () => R.checkBrands(questions, { ...brands, C: { ...brands.C, ...x, client_config: { ...brands.C.client_config, ...c } } })
    assert.throws(wrong({ brand_aliases: ['[brand name]'] }), /Brand C: brand_aliases/)
    assert.throws(wrong({ brand_aliases: ['quellmar.test'] }), /would never be found/)
    assert.throws(wrong({ brand_website: '[domain]' }), /brand_website/)
    assert.throws(wrong({}, { market_id: 'Britain' }), /market_id/)
    assert.throws(wrong({ brand_aliases: ['supplier'] }), /contains the brand's name/)
  })
  ok('runner: only cells without a good answer are asked again, runs go one after the other, and the cost follows', () => {
    const all = R.openCells(questions, [], 1)
    assert.strictEqual(all.length, 60)
    assert.ok(Math.abs(R.costOf(all) * 12 - 124.85) < 0.05, String(R.costOf(all) * 12))
    const left = R.openCells(questions, [{ run: 1, prompt_id: 'A0', llm: 'gemini', status: 'ok' }, { run: 1, prompt_id: 'A0', llm: 'chatgpt', status: 'error' }], 1)
    assert.deepStrictEqual(left[0].engines, ['chatgpt', 'perplexity', 'google_ai'])
    assert.throws(() => R.openCells(questions, [], 13), /1 to 12/)
    assert.throws(() => R.openCells(questions, [], 2), /Close run 1 first/)
    assert.throws(() => R.openCells(questions, [{ run: 1, closed: 'complete' }], 1), /Run 1 is closed/)
  })
  const saved = [], asked = []
  const done = await R.runAll(brands, R.openCells(questions, [], 1), 1, {
    save: (r) => saved.push(r),
    collect: async (eng, a) => {
      asked.push(a)
      if (a.prompt_id === 'A0') throw new Error('broken')
      return { rows: eng.map((llm) => ({ llm, status: 'ok', model: llm === 'gemini' ? 'gemini-2.5-flash/ungrounded' : 'm', brand_mentioned: true, competitors_mentioned: '["Alpha"]', response_text: 'Alpha, see https://quellmar-a.test' })) }
    },
  })
  ok('runner: one exception costs one question, and an answer without web search is a failed check', () => {
    assert.deepStrictEqual(done, { good: 177, failed: 63 })
    assert.ok(asked.every((a) => a.client_id === null && a.plan === 'growth_pro' && a.market_id === 'GB'))
    const r = T.report(plan, saved)
    assert.deepStrictEqual(r.outages, [{ run: 1, llm: 'gemini', good: 0, expected: 60, errors: { exception: 1, no_web_search: 59 } }])
    const x = saved.find((y) => y.prompt_id === 'A1' && y.llm === 'chatgpt')
    assert.deepStrictEqual([x.named, x.linked, x.competitors], [false, true, ['Alpha']])
  })
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-'))
  try {
    const f = (n) => path.join(dir, n), p = f('plan.json'), q = f('questions.json'), b = f('brands.json'), out = f('rows.jsonl')
    const cli = (script_, ...a) => spawnSync(process.execPath, [script(script_), ...a], { encoding: 'utf8', env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot } })
    fs.writeFileSync(q, JSON.stringify({ name: 'test', questions })); fs.writeFileSync(b, JSON.stringify(brands))
    const made = cli('experiment-tracker.ts', '--assign', q, '--seed', 'seed one')
    fs.writeFileSync(p, made.stdout)
    const run = (...a) => cli('experiment-run.mjs', '--plan', p, '--brands', b, '--rows', out, ...a)
    ok('command line: assign, dry run without a call, a refused start without keys, close', () => {
      assert.deepStrictEqual(JSON.parse(made.stdout), plan)
      assert.strictEqual(cli('experiment-tracker.ts', '--fingerprint', q).stdout.trim(), plan.fingerprint)
      const dry = run('--run', '1')
      assert.match(dry.stdout, /240 answers to ask, about EUR 10\.40\r?\nNothing was asked/, dry.stderr)
      assert.ok(!fs.existsSync(out))
      const go = run('--run', '1', '--go')
      assert.strictEqual(go.status, 1); assert.match(go.stderr, /Missing in the environment/)
      assert.match(run('--run', '1', '--close').stderr, /Give a reason/)
      assert.match(run('--run', '1', '--close', 'power cut').stdout, /closed with 240 answers missing/)
      assert.match(cli('experiment-tracker.ts', '--plan', p, '--rows', out).stdout, /1 of 12 runs closed/)
      assert.match(cli('experiment-run.mjs', '--screen', q, '--brands', b, '--rows', f('screen.jsonl'), '--run', '2').stdout, /Screening round 2: 240 answers/)
    })
    ok('citations: no keys, no guess', () => {
      const r = cli('mine-citation-targets.ts', '--client', '2')
      assert.strictEqual(r.status, 1); assert.match(r.stderr, /\[DATA_GAP\]/)
      assert.match(cli('mine-citation-targets.ts', '--client', '2', '--sql').stdout, /where r\.client_id = 2/)
    })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }

  ok('citations: addresses are cleaned the same way whatever engine wrote them', () => {
    const page = (u) => M.cleanUrl(u)?.page ?? null
    assert.strictEqual(page('https://www.site.example.net/Best-Tools/?utm_source=chatgpt.com#top'), 'site.example.net/Best-Tools')
    assert.strictEqual(page('https://site.example.net/a\\-b).'), 'site.example.net/a-b')
    assert.strictEqual(page('https://www.youtube.com/watch?t=9&v=abc&vl=en'), 'youtube.com/watch?v=abc')
    assert.strictEqual(M.cleanUrl('https://blog.shop.co.uk/x').domain, 'shop.co.uk')
    assert.strictEqual(page('https://youtu.be/abc?si=1'), 'youtube.com/watch?v=abc')
    assert.strictEqual(page('https://developers.google.com/search/docs'), 'developers.google.com/search/docs')
    for (const no of ['https://www.google.com/search?q=x', 'mailto:a@b.co', 'https://localhost/x', 'nonsense']) assert.strictEqual(M.cleanUrl(no), null)
  })
  const row = (id, prompt_id, llm, text, extra = {}) => ({ id, prompt_id, llm, status: 'ok', brand_mentioned: false, checked_at: `2026-12-0${id}T00:00:00`, response_text: text, citations: null, prompt_text: 'best tools', is_active: true, ...extra })
  ok('citations: one answer counts once, the newest answer per question and engine, our own site apart', () => {
    const data = [
      row(1, 1, 'grok', 'old https://old.example.net/a'),
      row(2, 1, 'grok', '[x](https://list.example.net/a_(b)) and https://list.example.net/a_(b)?utm_campaign=1 and https://ours.test/'),
      row(3, 2, 'ai_overview', 'text', { citations: [{ link: 'https://list.example.net/a_(b)' }, { link: 'https://list.example.net/c' }, { link: null }] }),
      row(4, 3, 'gemini', 'no links here'),
      row(5, 4, 'grok', 'https://list.example.net/a', { prompt_text: 'What is Our Brand?' }),
      row(6, 5, 'grok', 'https://list.example.net/a', { status: 'error' }),
      row(7, 6, 'chatgpt', 'https://stopped.example.net/a', { is_active: false }),
    ]
    const o = { own: 'ours.test', brand: 'ourbrand', scope: 'active', history: false }, m = M.mine(data, o)
    assert.deepStrictEqual([m.answers, m.withLinks, m.ownCited], [3, 2, 1])
    assert.deepStrictEqual(m.pages[0], { key: 'list.example.net/a_(b)', answers: 2, engines: ['ai_overview', 'grok'], prompts: 2, last: '2026-12-03' })
    assert.strictEqual(m.domains.length, 1); assert.strictEqual(m.domains[0].answers, 2); assert.strictEqual(m.domains[0].pages, 2)
    assert.strictEqual(M.mine(data, { ...o, scope: 'all', history: true }).answers, 5)
  })
  ok('citations: two links side by side are two links, and the brand word is taken literally', () => {
    assert.deepStrictEqual(M.linksOf(row(1, 1, 'grok', '(https://a.test/x),(https://b.test/y)')).map((l) => l.page), ['a.test/x', 'b.test/y'])
    const o = { own: '', brand: 'c++', scope: 'all', history: false }
    assert.strictEqual(M.mine([row(1, 1, 'grok', 'x', { prompt_text: 'What is C++ ?' }), row(2, 2, 'grok', 'x', { prompt_text: 'What is C?' })], o).answers, 1)
    assert.throws(() => M.mine([], { ...o, brand: ' ' }), /must not be empty/)
  })
  console.log(`\n${n} passed`)
})().catch((e) => { console.error(e); process.exit(1) })
