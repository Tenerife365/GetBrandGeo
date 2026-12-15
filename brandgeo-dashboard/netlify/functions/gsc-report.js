/**
 * gsc-report.js - read-only data for the Google AI Reality module
 * (docs/arch/hybrid-truth-engine.md 8.3, 9, 10; build plan stage 4).
 *
 * POST { client_id, window_days? }  (window_days 7 to 365, default 28)
 * requireAuth with the client id (admin, the default brand or a user_clients
 * row). Plans below GSC_MIN_PLAN (D1) get { allowed: false } and no data, so
 * the page can show its teaser.
 *
 * Every number is computed here by _gsc_math.js; the client does no math.
 * KPIs read gsc_property_daily only, never page rows (spec 8.2).
 */

const { createClient } = require('@supabase/supabase-js')
const { requireAuth } = require('./_auth')
const { GSC_MIN_PLAN, gscAllowedFor } = require('./_gsc_plan')
const { FLOOR_DATE, addDays, lastFinalDate, kpis, trendSeries } = require('./_gsc_math')

const PROPERTY_READ_PAGE = 1000
const PROPERTY_READ_CAP = 6000
const QUADRANT_PAGE_CAP = 2000
const READ_PAGE = 1000                 // PostgREST's per-response ceiling
const SNAPSHOT_READ_CAP = 50000
const PROMPT_PAGES_READ_CAP = 100000

function reply(headers, statusCode, payload) {
  return { statusCode, headers, body: JSON.stringify(payload) }
}

function windowDaysOf(v) {
  const n = Number(v)
  if (v === undefined || v === null) return 28
  return Number.isInteger(n) && n >= 7 && n <= 365 ? n : null
}

async function run(event, deps = {}) {
  let body
  try { body = JSON.parse(event.body || '{}') } catch (_) { body = {} }
  const clientId = body ? body.client_id : null
  const auth = await requireAuth(event, { clientId })
  if (auth.response) return auth.response
  const headers = auth.headers
  if (clientId === null || clientId === undefined) return reply(headers, 400, { error: 'client_id required' })
  const windowDays = windowDaysOf(body.window_days)
  if (windowDays === null) return reply(headers, 400, { error: 'invalid window_days' })

  const db = deps.db || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const now = deps.now ? deps.now() : new Date()

  const { data: client, error: cErr } = await db.from('clients').select('id, plan').eq('id', clientId).maybeSingle()
  if (cErr) return reply(headers, 500, { error: 'client_read_failed' })
  if (!client) return reply(headers, 404, { error: 'client_not_found' })
  if (!gscAllowedFor(client.plan)) return reply(headers, 200, { allowed: false, min_plan: GSC_MIN_PLAN })

  const { data: conn, error: kErr } = await db.from('gsc_connections')
    .select('id, property, status, last_error, synced_through, last_sync_at')
    .eq('client_id', client.id).neq('status', 'revoked').maybeSingle()
  if (kErr) return reply(headers, 500, { error: 'connection_read_failed' })
  if (!conn) return reply(headers, 200, { allowed: true, connected: false })

  const base = { allowed: true, connected: true, connection: conn }
  if (!conn.synced_through) return reply(headers, 200, { ...base, window: null, kpis: null, trend: [], quadrants: null })

  const lastFinal = lastFinalDate(now)
  const to = conn.synced_through < lastFinal ? conn.synced_through : lastFinal
  let from = addDays(to, -(windowDays - 1))
  if (from < FLOOR_DATE) from = FLOOR_DATE
  const prevFrom = addDays(from, -windowDays)
  const readFrom = prevFrom < FLOOR_DATE ? FLOOR_DATE : prevFrom

  const propertyRows = []
  for (let offset = 0; offset < PROPERTY_READ_CAP; offset += PROPERTY_READ_PAGE) {
    const { data, error } = await db.from('gsc_property_daily')
      .select('date, search_type, overall_clicks, overall_impressions, gen_clicks, gen_impressions')
      .eq('client_id', client.id).eq('connection_id', conn.id)
      .gte('date', readFrom).lte('date', to)
      .order('date', { ascending: true }).order('search_type', { ascending: true })
      .range(offset, offset + PROPERTY_READ_PAGE - 1)
    if (error) return reply(headers, 500, { error: 'property_read_failed' })
    propertyRows.push(...(data || []))
    if (!data || data.length < PROPERTY_READ_PAGE) break
  }

  const k = kpis(propertyRows, { from, to })
  const trend = trendSeries(propertyRows.filter((r) => r.date >= from))

  // Latest quadrant snapshot of THIS connection only (review F1): after a
  // reconnect the revoked connection's snapshots stay in the table.
  let quadrants = null
  const { data: latest, error: lErr } = await db.from('gsc_page_quadrants').select('as_of')
    .eq('connection_id', conn.id).order('as_of', { ascending: false }).limit(1).maybeSingle()
  if (lErr) return reply(headers, 500, { error: 'quadrant_read_failed' })
  if (latest && latest.as_of) {
    // PostgREST answers at most 1,000 rows (review F3): page the snapshot, so
    // counts cover every page and the top QUADRANT_PAGE_CAP are the real top.
    const rows = []
    for (let offset = 0; offset < SNAPSHOT_READ_CAP; offset += READ_PAGE) {
      const { data, error: qErr } = await db.from('gsc_page_quadrants')
        .select('page_norm, quadrant, metrics, suggested_prompts')
        .eq('connection_id', conn.id).eq('as_of', latest.as_of)
        .order('page_norm', { ascending: true })
        .range(offset, offset + READ_PAGE - 1)
      if (qErr) return reply(headers, 500, { error: 'quadrant_read_failed' })
      rows.push(...(data || []))
      if (!data || data.length < READ_PAGE) break
    }
    const sorted = rows.slice().sort((a, b) =>
      ((b.metrics && b.metrics.gen_impressions) || 0) - ((a.metrics && a.metrics.gen_impressions) || 0))
    const counts = { validated_winner: 0, zero_click_trap: 0, hidden_ai_demand: 0, ai_visibility_gap: 0, none: 0 }
    for (const p of sorted) counts[p.quadrant || 'none'] = (counts[p.quadrant || 'none'] || 0) + 1
    const pages = sorted.slice(0, QUADRANT_PAGE_CAP)

    // Mapped prompts per page, for the row drawer (paged, review F3).
    const maps = []
    for (let offset = 0; offset < PROMPT_PAGES_READ_CAP; offset += READ_PAGE) {
      const { data, error: mErr } = await db.from('prompt_pages').select('prompt_id, page_norm, source')
        .eq('client_id', client.id)
        .order('prompt_id', { ascending: true }).order('page_norm', { ascending: true })
        .range(offset, offset + READ_PAGE - 1)
      if (mErr) return reply(headers, 500, { error: 'prompt_pages_read_failed' })
      maps.push(...(data || []))
      if (!data || data.length < READ_PAGE) break
    }
    const pageSet = new Set(pages.map((p) => p.page_norm))
    const relevant = maps.filter((m) => pageSet.has(m.page_norm))
    const promptIds = [...new Set(relevant.map((m) => m.prompt_id))]
    const texts = {}
    for (let i = 0; i < promptIds.length; i += 500) {
      const { data: ps, error: pErr } = await db.from('prompts').select('id, text')
        .eq('client_id', client.id).in('id', promptIds.slice(i, i + 500))
      if (pErr) return reply(headers, 500, { error: 'prompts_read_failed' })
      for (const p of ps || []) texts[p.id] = p.text
    }
    const byPage = {}
    for (const m of relevant) {
      if (!(m.prompt_id in texts)) continue
      ;(byPage[m.page_norm] = byPage[m.page_norm] || []).push({ prompt_id: m.prompt_id, text: texts[m.prompt_id], source: m.source })
    }
    quadrants = {
      as_of: latest.as_of,
      counts,
      total_pages: sorted.length,
      pages: pages.map((p) => ({ ...p, prompts: byPage[p.page_norm] || [] })),
      truncated: sorted.length > QUADRANT_PAGE_CAP,
    }
  }

  return reply(headers, 200, { ...base, window: k.window, kpis: k, trend, quadrants })
}

exports.handler = (event) => run(event)
exports._run = run
