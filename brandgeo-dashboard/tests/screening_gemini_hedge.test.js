/**
 * The free check's Gemini caller (_prospect_engines.js callGemini), 2026-11-30:
 * the grounded request may use the whole budget, an ungrounded request starts
 * beside it after hedgeAfterMs (or at once if the grounded one fails), and the
 * first answer wins. Uses a fake fetch with small time scales; no network.
 *
 * Run: node tests/screening_gemini_hedge.test.js
 */
'use strict'
const assert = require('assert')

process.env.GEMINI_API_KEY = 'test-key-not-real'
const { callGemini } = require('../netlify/functions/_prospect_engines')

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

// plan: { 'gemini-2.5-flash|g': step, 'gemini-2.5-flash|u': step, ... }
// step: { after: ms, text } | { after: ms, status, error } | { hang: true } | { after, throws }
function fakeFetch(plan) {
  const calls = []
  const fn = (url, init) => {
    const model = /models\/([^:]+):/.exec(url)[1]
    const body = JSON.parse(init.body)
    const key = `${model}|${body.tools ? 'g' : 'u'}`
    const call = { key, aborted: false, at: Date.now() }
    calls.push(call)
    const step = plan[key] || { hang: true }
    return new Promise((resolve, reject) => {
      let timer = null
      init.signal.addEventListener('abort', () => {
        call.aborted = true
        clearTimeout(timer)
        const e = new Error('The operation was aborted'); e.name = 'AbortError'
        reject(e)
      })
      if (step.hang) return
      timer = setTimeout(() => {
        if (step.throws) return reject(new Error(step.throws))
        const status = step.status || 200
        const payload = step.error
          ? { error: step.error }
          : { candidates: [{ content: { parts: [{ text: step.text }] }, ...(step.meta ? { groundingMetadata: step.meta } : {}) }] }
        resolve({ status, json: async () => payload })
      }, step.after || 0)
    })
  }
  fn.calls = calls
  return fn
}

let passed = 0
async function check(name, fn) {
  await fn()
  passed++
  console.log(`ok - ${name}`)
}

;(async () => {
  const opts = (fetchImpl, extra = {}) => ({ budgetMs: 1500, hedgeAfterMs: 100, fetchImpl, ...extra })

  await check('grounded answers fast: no ungrounded request is made', async () => {
    const f = fakeFetch({ 'gemini-2.5-flash|g': { after: 20, text: 'grounded answer' } })
    const r = await callGemini('q', 'ctx', opts(f))
    assert.strictEqual(r.text, 'grounded answer')
    assert.strictEqual(r.errorCode, null)
    await sleep(150)
    assert.deepStrictEqual(f.calls.map(c => c.key), ['gemini-2.5-flash|g'])
  })

  await check('says whether Google Search was used, and passes its suggestions on unchanged', async () => {
    const ask = async (step) => { const r = await callGemini('q', 'ctx', opts(fakeFetch({ 'gemini-2.5-flash|g': { after: 5, text: 'a', ...step } }))); return [r.grounded, r.suggestionsHtml] }
    assert.deepStrictEqual(await ask({ meta: { searchEntryPoint: { renderedContent: '<b>x</b>' }, webSearchQueries: ['x'] } }), [true, '<b>x</b>'])
    assert.deepStrictEqual(await ask({ meta: { groundingChunks: [{}] } }), [true, null])
    assert.deepStrictEqual(await ask({ meta: {} }), [false, null], 'asked to search, answered without')
    assert.deepStrictEqual(await ask({}), [false, null])
  })

  await check('grounded slower than the old 9 s cap still wins (no early abort)', async () => {
    // The old code aborted grounded at a fixed attempt cap; here it answers at
    // 300 ms with the hedge already running and still counts.
    const f = fakeFetch({ 'gemini-2.5-flash|g': { after: 300, text: 'slow grounded' } })
    const r = await callGemini('q', 'ctx', opts(f))
    assert.strictEqual(r.text, 'slow grounded')
    assert.deepStrictEqual(f.calls.map(c => c.key), ['gemini-2.5-flash|g', 'gemini-2.5-flash|u'])
    assert.strictEqual(f.calls[1].aborted, true, 'the losing ungrounded request is aborted')
  })

  await check('grounded hangs: the hedged ungrounded answer wins and grounded is aborted', async () => {
    const f = fakeFetch({ 'gemini-2.5-flash|u': { after: 50, text: 'ungrounded answer' } })
    const t0 = Date.now()
    const r = await callGemini('q', 'ctx', opts(f))
    const took = Date.now() - t0
    assert.strictEqual(r.text, 'ungrounded answer')
    assert.ok(took >= 140 && took < 400, `took ${took} ms`)
    assert.strictEqual(f.calls[0].key, 'gemini-2.5-flash|g')
    assert.strictEqual(f.calls[0].aborted, true)
  })

  await check('grounded fails fast: ungrounded starts at once, not after the hedge delay', async () => {
    const f = fakeFetch({
      'gemini-2.5-flash|g': { after: 10, status: 500, error: { code: 500, status: 'INTERNAL', message: 'boom' } },
      'gemini-2.5-flash|u': { after: 10, text: 'ungrounded answer' },
    })
    const t0 = Date.now()
    const r = await callGemini('q', 'ctx', opts(f))
    assert.strictEqual(r.text, 'ungrounded answer')
    assert.ok(Date.now() - t0 < 90, 'did not wait for the 100 ms hedge')
  })

  await check('quota error stops at once and tries no other model', async () => {
    const f = fakeFetch({
      'gemini-2.5-flash|g': { after: 10, status: 429, error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'limit' } },
    })
    const r = await callGemini('q', 'ctx', opts(f))
    assert.strictEqual(r.text, null)
    assert.strictEqual(r.errorCode, 'quota_exceeded')
    await sleep(150)
    assert.deepStrictEqual(f.calls.map(c => c.key), ['gemini-2.5-flash|g'])
  })

  await check('retired model (404) moves on to the next model', async () => {
    const f = fakeFetch({
      'gemini-2.5-flash|g': { after: 10, status: 404, error: { code: 404, status: 'NOT_FOUND', message: 'gone' } },
      'gemini-3.1-flash-lite|g': { after: 10, text: 'lite answer' },
    })
    const r = await callGemini('q', 'ctx', opts(f))
    assert.strictEqual(r.text, 'lite answer')
    assert.ok(!f.calls.some(c => c.key === 'gemini-2.5-flash|u'), 'no ungrounded call to a retired model')
  })

  await check('both requests fail fast on the first model: the second model gets the rest of the budget', async () => {
    const err = { after: 10, status: 500, error: { code: 500, status: 'INTERNAL', message: 'boom' } }
    const f = fakeFetch({
      'gemini-2.5-flash|g': err,
      'gemini-2.5-flash|u': err,
      'gemini-3.1-flash-lite|g': { after: 10, text: 'lite answer' },
    })
    const r = await callGemini('q', 'ctx', opts(f))
    assert.strictEqual(r.text, 'lite answer')
  })

  await check('nothing answers: timeout inside the budget, every request aborted', async () => {
    const f = fakeFetch({})
    const t0 = Date.now()
    const r = await callGemini('q', 'ctx', opts(f))
    const took = Date.now() - t0
    assert.strictEqual(r.text, null)
    assert.strictEqual(r.errorCode, 'timeout')
    assert.ok(took >= 1480 && took < 1700, `took ${took} ms against a 1500 ms budget`)
    assert.ok(f.calls.length >= 2 && f.calls.every(c => c.aborted), 'all open requests aborted')
  })

  await check('a thrown error never stores the key in its detail', async () => {
    const f = fakeFetch({
      'gemini-2.5-flash|g': { after: 5, throws: 'failed to reach https://x/y?key=SECRET123 now' },
      'gemini-2.5-flash|u': { after: 5, throws: 'failed key=SECRET123' },
      'gemini-3.1-flash-lite|g': { after: 5, throws: 'key=SECRET123' },
      'gemini-3.1-flash-lite|u': { after: 5, throws: 'key=SECRET123' },
    })
    const r = await callGemini('q', 'ctx', opts(f))
    assert.strictEqual(r.text, null)
    assert.strictEqual(r.errorCode, 'api_error')
    assert.ok(!/SECRET123/.test(r.detail), r.detail)
    assert.ok(/key=\[redacted\]/.test(r.detail), r.detail)
  })

  await check('defaults: 20 s budget and 7 s hedge when no options are given', async () => {
    const src = require('fs').readFileSync(require.resolve('../netlify/functions/_prospect_engines'), 'utf8')
    assert.ok(/const GEMINI_BUDGET_MS\s+= 20000/.test(src))
    assert.ok(/const GEMINI_HEDGE_AFTER_MS = 7000/.test(src))
  })

  console.log(`\n${passed} checks passed`)
})().catch(e => { console.error(e); process.exit(1) })
