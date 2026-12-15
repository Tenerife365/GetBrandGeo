/**
 * _gsc_quadrants.js - the nightly quadrant job of the Hybrid Truth Engine
 * (docs/arch/hybrid-truth-engine.md 7.2, 7.3, 9; build plan stage 4).
 *
 * Requires src/lib/dailyDedupe.ts so prompt visibility uses the SAME dedupe
 * rule as every history read (newest answer per prompt, engine, UTC day).
 * Any function that requires this file must be esbuild-bundled
 * (netlify.toml, tests/ts_require_bundler.test.js).
 *
 * buildSnapshot() is pure and tested; computeClientQuadrants() is the thin
 * database wrapper.
 */

const { dedupeDaily } = require('../../src/lib/dailyDedupe.ts')
const { addDays, classifyPages, WINDOW_DAYS } = require('./_gsc_math')
const { norm } = require('./_gsc_url')

// Engines whose ai_results rows store cited URLs. Today Google AI Mode only;
// ruling D3 adds perplexity and chatgpt when build stage 3b lands.
const CITATION_ENGINES = new Set(['ai_overview'])
const RETIRED_ENGINES = new Set(['meta'])
const ANSWER_READ_PAGE = 1000
const ANSWER_READ_CAP = 60000
const SNAPSHOT_CHUNK = 500

function windows(asOf, windowDays = WINDOW_DAYS) {
  const curFrom = addDays(asOf, -(windowDays - 1))
  const prevTo = addDays(curFrom, -1)
  const prevFrom = addDays(prevTo, -(windowDays - 1))
  return { curFrom, curTo: asOf, prevFrom, prevTo }
}

function sumsOf(row) {
  return {
    overall_clicks: Number(row.overall_clicks) || 0,
    overall_impressions: Number(row.overall_impressions) || 0,
    gen_clicks: Number(row.gen_clicks) || 0,
    gen_impressions: Number(row.gen_impressions) || 0,
  }
}

/**
 * buildSnapshot({ curPages, prevPages, activePromptIds, promptPages, answers })
 *  -> { pages: classified[], citationLinks: [{ prompt_id, page_norm }] }
 *
 * curPages / prevPages: rows of gsc_page_window (page_norm, four sums, variants).
 * promptPages: existing prompt_pages rows for the client.
 * answers: ai_results rows (id, prompt_id, llm, checked_at, status,
 *          brand_mentioned, citations) inside the current window.
 */
function buildSnapshot({ curPages, prevPages, activePromptIds, promptPages, answers }) {
  const active = new Set((activePromptIds || []).map(Number))
  const pageSet = new Set((curPages || []).map((p) => p.page_norm))
  const prevBy = new Map((prevPages || []).map((p) => [p.page_norm, p]))

  const kept = dedupeDaily((answers || []).filter((a) =>
    a && a.status !== 'error' && !RETIRED_ENGINES.has(a.llm) && active.has(Number(a.prompt_id))))

  // Citation links: an answer of prompt P cites page X.
  const citedBy = new Map()        // answer id -> Set(page_norm)
  const citationLinks = new Map()  // "pid|page" -> link
  for (const a of kept) {
    if (!Array.isArray(a.citations)) continue
    const pages = new Set()
    for (const c of a.citations) {
      const link = c && typeof c.link === 'string' ? c.link : null
      if (!link) continue
      const n = norm(link)
      if (!pageSet.has(n)) continue
      pages.add(n)
      citationLinks.set(`${a.prompt_id}|${n}`, { prompt_id: Number(a.prompt_id), page_norm: n })
    }
    if (pages.size) citedBy.set(a.id, pages)
  }

  // Prompt set per page: manual, suggested and stored citation rows, plus the
  // citations found now.
  const promptsByPage = new Map()
  const add = (page, pid) => {
    if (!active.has(Number(pid))) return
    if (!promptsByPage.has(page)) promptsByPage.set(page, new Set())
    promptsByPage.get(page).add(Number(pid))
  }
  for (const r of promptPages || []) add(r.page_norm, r.prompt_id)
  for (const l of citationLinks.values()) add(l.page_norm, l.prompt_id)

  const byPrompt = new Map()
  for (const a of kept) {
    const pid = Number(a.prompt_id)
    if (!byPrompt.has(pid)) byPrompt.set(pid, [])
    byPrompt.get(pid).push(a)
  }

  const input = (curPages || []).map((p) => {
    const pids = promptsByPage.get(p.page_norm) || new Set()
    const rows = []
    for (const pid of pids) for (const a of byPrompt.get(pid) || []) rows.push(a)
    const mention = rows.length ? rows.filter((a) => a.brand_mentioned === true).length / rows.length : null
    const citeRows = rows.filter((a) => CITATION_ENGINES.has(a.llm))
    const citation = citeRows.length
      ? citeRows.filter((a) => (citedBy.get(a.id) || new Set()).has(p.page_norm)).length / citeRows.length
      : null
    const prev = prevBy.get(p.page_norm)
    return {
      page_norm: p.page_norm,
      cur: sumsOf(p),
      prev: prev ? sumsOf(prev) : {},
      variants: Number(p.variants) || 1,
      has_prompts: pids.size > 0,
      prompt_count: pids.size,
      prompt_visibility: citation !== null ? citation : mention,
      prompt_visibility_source: citation !== null ? 'citation_rate' : (mention !== null ? 'mention_rate' : null),
    }
  })

  return { pages: classifyPages(input), citationLinks: [...citationLinks.values()] }
}

async function readAnswers(db, clientId, fromDate, toDate) {
  const out = []
  for (let offset = 0; offset < ANSWER_READ_CAP; offset += ANSWER_READ_PAGE) {
    const { data, error } = await db.from('ai_results')
      .select('id, prompt_id, llm, checked_at, status, brand_mentioned, citations')
      .eq('client_id', clientId)
      .gte('checked_at', `${fromDate}T00:00:00`)
      .lte('checked_at', `${toDate}T23:59:59.999`)
      .order('id', { ascending: true })
      .range(offset, offset + ANSWER_READ_PAGE - 1)
    if (error) throw new Error('answers_read_failed')
    out.push(...(data || []))
    if (!data || data.length < ANSWER_READ_PAGE) break
  }
  return out
}

/**
 * computeClientQuadrants(db, clientId, { asOf, windowDays, now })
 *  -> { as_of, pages, counts, citation_links }
 * Stores eligible pages only (the 50 impression floor), with quadrant null for
 * eligible pages that meet no rule.
 */
async function computeClientQuadrants(db, clientId, { asOf, windowDays = WINDOW_DAYS, now = new Date() }) {
  const w = windows(asOf, windowDays)
  const cur = await db.rpc('gsc_page_window', { p_client_id: clientId, p_from: w.curFrom, p_to: w.curTo })
  if (cur.error) throw new Error('page_window_failed')
  const prev = await db.rpc('gsc_page_window', { p_client_id: clientId, p_from: w.prevFrom, p_to: w.prevTo })
  if (prev.error) throw new Error('page_window_failed')

  const prompts = await db.from('prompts').select('id').eq('client_id', clientId).eq('is_active', true)
  if (prompts.error) throw new Error('prompts_read_failed')
  const pp = await db.from('prompt_pages').select('prompt_id, page_norm').eq('client_id', clientId)
  if (pp.error) throw new Error('prompt_pages_read_failed')
  const answers = await readAnswers(db, clientId, w.curFrom, w.curTo)

  const snap = buildSnapshot({
    curPages: cur.data || [], prevPages: prev.data || [],
    activePromptIds: (prompts.data || []).map((r) => r.id),
    promptPages: pp.data || [], answers,
  })

  if (snap.citationLinks.length) {
    const rows = snap.citationLinks.map((l) => ({ ...l, client_id: clientId, source: 'citation' }))
    const { error } = await db.from('prompt_pages').upsert(rows, { onConflict: 'prompt_id,page_norm', ignoreDuplicates: true })
    if (error) throw new Error('prompt_pages_write_failed')
  }

  const stored = snap.pages.filter((p) => p.eligible).map((p) => ({
    client_id: clientId, as_of: asOf, window_days: windowDays, page_norm: p.page_norm,
    quadrant: p.quadrant, metrics: p.metrics, computed_at: now.toISOString(),
  }))
  for (let i = 0; i < stored.length; i += SNAPSHOT_CHUNK) {
    const { error } = await db.from('gsc_page_quadrants').upsert(stored.slice(i, i + SNAPSHOT_CHUNK), { onConflict: 'client_id,as_of,page_norm' })
    if (error) throw new Error('snapshot_write_failed')
  }

  const counts = { validated_winner: 0, zero_click_trap: 0, hidden_ai_demand: 0, ai_visibility_gap: 0, none: 0 }
  for (const p of stored) counts[p.quadrant || 'none']++
  return { as_of: asOf, pages: stored.length, counts, citation_links: snap.citationLinks.length }
}

module.exports = { CITATION_ENGINES, RETIRED_ENGINES, windows, buildSnapshot, computeClientQuadrants }
