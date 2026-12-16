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

// ── suggested prompts (stage 9c) ────────────────────────────────────────────

const SUGGEST_TTL_MS = 7 * 24 * 3600 * 1000
const SUGGEST_MAX = 3
const ADD_MAX = 5
const FALLBACK_CAP = 5            // the trigger's last resort: never unlimited

/** Cache shape in gsc_page_quadrants.suggested_prompts: { generated_at, items }. */
function freshSuggestions(sp, now) {
  if (!sp || typeof sp !== 'object' || Array.isArray(sp)) return null
  const t = Date.parse(sp.generated_at)
  if (!Number.isFinite(t) || !Array.isArray(sp.items)) return null
  if (now.getTime() - t >= SUGGEST_TTL_MS || t > now.getTime() + 60000) return null
  return sp.items.filter((x) => typeof x === 'string')
}

const SUGGEST_QUADRANT = 'hidden_ai_demand'
const trackedSet = (rows) => new Set(rows.filter((r) => r.is_active !== false).map((r) => normText(r.text)))
const normText = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase()

const CACHE_LOOKBACK_DAYS = 14   // a cache is at most 7 days old; its snapshot is a little older

/** The newest still fresh cache for these pages across every snapshot of the
 *  connection (D1): the nightly sync writes a new dated row, the cache must not
 *  die with the old one. Returns Map page_norm -> { generated_at, items }. */
async function freshCacheByPage(db, connId, pageNorms, now) {
  const out = new Map()
  const since = new Date(now.getTime() - CACHE_LOOKBACK_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 10)
  for (let i = 0; i < pageNorms.length; i += 100) {
    const { data, error } = await db.from('gsc_page_quadrants').select('page_norm, as_of, suggested_prompts')
      .eq('connection_id', connId).in('page_norm', pageNorms.slice(i, i + 100)).gte('as_of', since)
      .order('as_of', { ascending: false }).range(0, 999)
    if (error) return { error }
    for (const r of data || []) {
      const items = freshSuggestions(r.suggested_prompts, now)
      if (!items) continue
      const cur = out.get(r.page_norm)
      if (!cur || Date.parse(r.suggested_prompts.generated_at) > Date.parse(cur.generated_at)) {
        out.set(r.page_norm, { generated_at: r.suggested_prompts.generated_at, items })
      }
    }
  }
  return { map: out }
}

async function liveSnapshotRow(db, clientId, pageNorm, now) {
  const { data: conn, error: kErr } = await db.from('gsc_connections').select('id')
    .eq('client_id', clientId).neq('status', 'revoked').maybeSingle()
  if (kErr) return { status: 500, error: 'connection_read_failed' }
  if (!conn) return { status: 409, error: 'not_connected' }
  const { data: latest, error: lErr } = await db.from('gsc_page_quadrants').select('as_of')
    .eq('connection_id', conn.id).order('as_of', { ascending: false }).limit(1).maybeSingle()
  if (lErr) return { status: 500, error: 'quadrant_read_failed' }
  if (!latest) return { status: 404, error: 'page_not_found' }
  const { data: row, error: rErr } = await db.from('gsc_page_quadrants')
    .select('page_norm, quadrant, suggested_prompts')
    .eq('connection_id', conn.id).eq('as_of', latest.as_of).eq('page_norm', pageNorm).maybeSingle()
  if (rErr) return { status: 500, error: 'quadrant_read_failed' }
  if (!row) return { status: 404, error: 'page_not_found' }
  const c = await freshCacheByPage(db, conn.id, [pageNorm], now)
  if (c.error) return { status: 500, error: 'quadrant_read_failed' }
  return { conn, as_of: latest.as_of, row, cache: c.map.get(pageNorm) || null }
}

async function activePromptRows(db, clientId) {
  const rows = []
  for (let offset = 0; offset < 20000; offset += READ_PAGE) {
    const { data, error } = await db.from('prompts').select('id, text, is_active, position')
      .eq('client_id', clientId).order('id', { ascending: true }).range(offset, offset + READ_PAGE - 1)
    if (error) return { error }
    rows.push(...(data || []))
    if (!data || data.length < READ_PAGE) break
  }
  return { rows }
}

async function suggest({ db, client, body, headers, now, deps }) {
  const pageNorm = typeof body.page_norm === 'string' ? body.page_norm : ''
  if (!pageNorm || pageNorm.length > 2048) return reply(headers, 400, { error: 'page_norm required' })
  const found = await liveSnapshotRow(db, client.id, pageNorm, now)
  if (found.error) return reply(headers, found.status, { error: found.error })
  // Design 3.6 item 6: suggestions exist for Hidden AI demand pages only.
  if (found.row.quadrant !== SUGGEST_QUADRANT) return reply(headers, 400, { error: 'not_eligible' })

  if (found.cache) {
    const own = await activePromptRows(db, client.id)
    if (own.error) return reply(headers, 500, { error: 'prompts_read_failed' })
    const tracked = trackedSet(own.rows)
    return reply(headers, 200, { allowed: true, page_norm: pageNorm, suggestions: found.cache.items.filter((t) => !tracked.has(normText(t))), cached: true, generated_at: found.cache.generated_at })
  }

  // Per client daily ceiling, shared with the Prompts page suggester. Fails open.
  try {
    const { DAILY_CALL_CAP } = require('./suggest-prompts')
    const since = new Date(now.getTime() - 24 * 3600 * 1000).toISOString()
    const { count } = await db.from('assistant_events').select('id', { count: 'exact', head: true })
      .eq('ip_hash', `client:${client.id}`).eq('kind', 'suggest_prompts').gte('created_at', since)
    if (count !== null && count !== undefined && count >= DAILY_CALL_CAP) {
      return reply(headers, 429, { error: 'suggestions_later' })
    }
  } catch (e) {
    console.warn('[gsc-report] suggestion rate check failed (continuing):', e.message)
  }

  // Counted before the call: a failed or aborted request still spends it (D2).
  try {
    const { error: uErr } = await db.from('assistant_events').insert([{ ip_hash: `client:${client.id}`, kind: 'suggest_prompts', meta: { client_id: client.id, source: 'gsc-report' } }])
    if (uErr) console.warn('[gsc-report] suggestion usage log failed:', String(uErr.message).slice(0, 200))
  } catch (e) {
    console.warn('[gsc-report] suggestion usage log failed:', e.message)
  }

  let texts
  try {
    const generate = deps.generate || (async (args) => {
      const { generateSuggestions } = require('./suggest-prompts')
      const apiKey = process.env.OPENAI_API_KEY
      if (!apiKey) throw new Error('suggester_not_configured')
      return generateSuggestions({
        apiKey, brand: args.brand, website: args.website,
        userMessage: `Suggest prompts that people ask AI assistants and that the page "${args.page_norm}" on this business's website could answer.`,
      })
    })
    texts = await generate({ brand: client.brand_name, website: client.brand_website, page_norm: pageNorm })
  } catch (e) {
    console.error(`[gsc-report] suggest failed client=${client.id} page=${pageNorm.slice(0, 120)}: ${String(e && e.message).slice(0, 200)}`)
    return reply(headers, 502, { error: 'suggestions_unavailable' })
  }

  // Drop what the client already tracks and duplicates inside the answer.
  const existing = await activePromptRows(db, client.id)
  if (existing.error) return reply(headers, 500, { error: 'prompts_read_failed' })
  const seen = trackedSet(existing.rows)
  const items = []
  for (const t of texts || []) {
    const k = normText(t)
    if (!k || seen.has(k)) continue
    seen.add(k)
    items.push(String(t).replace(/\s+/g, ' ').trim())
    if (items.length >= SUGGEST_MAX) break
  }

  const generatedAt = now.toISOString()
  {
    // Cached even when empty, so an all tracked answer is not regenerated.
    const { error: wErr } = await db.from('gsc_page_quadrants').update({ suggested_prompts: { generated_at: generatedAt, items } })
      .eq('connection_id', found.conn.id).eq('as_of', found.as_of).eq('page_norm', pageNorm)
    if (wErr) console.error(`[gsc-report] suggestion cache write failed client=${client.id}: ${String(wErr.message).slice(0, 200)}`)
  }
  return reply(headers, 200, { allowed: true, page_norm: pageNorm, suggestions: items, cached: false, generated_at: generatedAt })
}

/** The plan's active prompt cap, as enforce_prompt_cap reads it. */
async function promptCapFor(db, plan) {
  const { data, error } = await db.from('plan_prompt_caps').select('plan, prompt_cap').in('plan', [plan || 'free', 'free'])
  if (error) return { error }
  const usable = (r) => r && r.prompt_cap !== null && r.prompt_cap !== undefined && Number.isFinite(Number(r.prompt_cap))
  const own = (data || []).find((r) => r.plan === (plan || 'free'))
  const free = (data || []).find((r) => r.plan === 'free')
  return { cap: usable(own) ? Number(own.prompt_cap) : usable(free) ? Number(free.prompt_cap) : FALLBACK_CAP }
}

async function addSuggested({ db, client, body, headers, now, auth }) {
  const pageNorm = typeof body.page_norm === 'string' ? body.page_norm : ''
  if (!pageNorm || pageNorm.length > 2048) return reply(headers, 400, { error: 'page_norm required' })
  if (!Array.isArray(body.prompts) || body.prompts.length < 1 || body.prompts.length > ADD_MAX
      || body.prompts.some((p) => typeof p !== 'string')) {
    return reply(headers, 400, { error: 'prompts must be 1 to 5 texts' })
  }
  const found = await liveSnapshotRow(db, client.id, pageNorm, now)
  if (found.error) return reply(headers, found.status, { error: found.error })

  // Only texts we suggested for this page, still inside the week (in any
  // snapshot of this connection), can be added.
  const offered = found.cache ? found.cache.items : null
  const offeredByKey = new Map((offered || []).map((t) => [normText(t), t]))
  const chosen = []
  for (const p of body.prompts) {
    const t = offeredByKey.get(normText(p))
    if (!t) return reply(headers, 400, { error: 'not_suggested' })
    if (!chosen.includes(t)) chosen.push(t)
  }

  const existing = await activePromptRows(db, client.id)
  if (existing.error) return reply(headers, 500, { error: 'prompts_read_failed' })
  const active = existing.rows.filter((r) => r.is_active !== false)
  const have = new Set(active.map((r) => normText(r.text)))
  const fresh = chosen.filter((t) => !have.has(normText(t)))

  // The insert below runs with the service key, which the cap trigger waves
  // through, so the plan cap is applied here exactly as the trigger reads it.
  // BrandGEO admins may exceed a cap, as in the trigger.
  const isAdmin = !!(auth.profile && auth.profile.role === 'admin')
  let room = fresh.length
  let capValue = null
  if (!isAdmin) {
    const c = await promptCapFor(db, client.plan)
    if (c.error) return reply(headers, 500, { error: 'cap_read_failed' })
    capValue = c.cap
    room = Math.max(0, Math.min(fresh.length, c.cap - active.length))
  }
  const toAdd = fresh.slice(0, room)
  const refused = toAdd.length < fresh.length ? 'prompt_cap' : null
  if (toAdd.length === 0) {
    return reply(headers, 200, { added: 0, already_tracked: chosen.length - fresh.length, refused, mapped: true })
  }

  const maxPos = existing.rows.reduce((m, r) => Math.max(m, Number(r.position) || 0), 0)
  // No location_id: the prompt trigger places each prompt in the primary
  // location, as the Prompts page does for a one location client.
  const rows = toAdd.map((text, i) => ({ text, category: 'general', position: maxPos + 1 + i, client_id: client.id }))
  const { data: inserted, error: iErr } = await db.from('prompts').insert(rows).select('id, text')
  if (iErr) {
    const msg = String(iErr.message || '')
    console.error(`[gsc-report] add_suggested insert failed client=${client.id}: ${msg.slice(0, 200)}`)
    if (msg.includes('prompt_cap_reached')) return reply(headers, 200, { added: 0, already_tracked: chosen.length - fresh.length, refused: 'prompt_cap', mapped: true })
    if (msg.includes('location_archived') || msg.includes('location_invalid')) return reply(headers, 409, { error: 'location_unavailable' })
    return reply(headers, 500, { error: 'prompt_insert_failed' })
  }
  const made = inserted || []

  // Re-count after the write: two adds racing past the same count must not
  // leave a plan over its cap. Roll back what this call added if so.
  if (!isAdmin && capValue !== null) {
    const after = await activePromptRows(db, client.id)
    const unreadable = !!after.error
    if (unreadable || after.rows.filter((r) => r.is_active !== false).length > capValue) {
      // Fail closed: a recount that cannot be read is treated as over the cap.
      if (unreadable) console.error(`[gsc-report] add_suggested recount failed client=${client.id}: ${String(after.error.message).slice(0, 200)}`)
      const { error: dErr } = await db.from('prompts').delete().in('id', made.map((r) => r.id))
      if (dErr) {
        console.error(`[gsc-report] add_suggested rollback failed client=${client.id}: ${String(dErr.message).slice(0, 200)}`)
        return reply(headers, 500, { error: 'rollback_failed' })
      }
      if (unreadable) return reply(headers, 500, { error: 'cap_check_failed' })
      return reply(headers, 200, { added: 0, already_tracked: chosen.length - fresh.length, refused: 'prompt_cap', mapped: true })
    }
  }

  let mapped = true
  if (made.length) {
    const { error: mErr } = await db.from('prompt_pages').upsert(
      made.map((r) => ({ prompt_id: r.id, client_id: client.id, page_norm: pageNorm, source: 'suggested' })),
      { onConflict: 'prompt_id,page_norm', ignoreDuplicates: true })
    if (mErr) {
      mapped = false
      console.error(`[gsc-report] add_suggested page map failed client=${client.id}: ${String(mErr.message).slice(0, 200)}`)
    }
  }
  return reply(headers, 200, { added: made.length, already_tracked: chosen.length - fresh.length, refused, mapped })
}

async function run(event, deps = {}) {
  let body
  try { body = JSON.parse(event.body || '{}') } catch (_) { body = {} }
  const clientId = body ? body.client_id : null
  const auth = await requireAuth(event, { clientId })
  if (auth.response) return auth.response
  const headers = auth.headers
  if (clientId === null || clientId === undefined) return reply(headers, 400, { error: 'client_id required' })
  const action = body.action === undefined || body.action === null ? 'report' : body.action
  if (!['report', 'suggest', 'add_suggested'].includes(action)) return reply(headers, 400, { error: 'invalid action' })
  const windowDays = windowDaysOf(body.window_days)
  if (action === 'report' && windowDays === null) return reply(headers, 400, { error: 'invalid window_days' })

  const db = deps.db || createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  const now = deps.now ? deps.now() : new Date()

  const { data: client, error: cErr } = await db.from('clients')
    .select('id, plan, brand_name, brand_website').eq('id', clientId).maybeSingle()
  if (cErr) return reply(headers, 500, { error: 'client_read_failed' })
  if (!client) return reply(headers, 404, { error: 'client_not_found' })
  if (!gscAllowedFor(client.plan)) return reply(headers, 200, { allowed: false, min_plan: GSC_MIN_PLAN })

  if (action === 'suggest') return suggest({ db, client, body, headers, now, deps })
  if (action === 'add_suggested') return addSuggested({ db, client, body, headers, now, auth, deps })

  const { data: conn, error: kErr } = await db.from('gsc_connections')
    .select('id, property, status, last_error, synced_through, last_sync_at')
    .eq('client_id', client.id).neq('status', 'revoked').maybeSingle()
  if (kErr) return reply(headers, 500, { error: 'connection_read_failed' })
  if (!conn) {
    // A client whose newest connection was revoked reads as disconnected, not
    // as never connected (design ruling 3). Still no data.
    const { data: gone, error: gErr } = await db.from('gsc_connections')
      .select('id, property, status, last_error, synced_through, last_sync_at')
      .eq('client_id', client.id).eq('status', 'revoked')
      .order('id', { ascending: false }).limit(1).maybeSingle()
    if (gErr) return reply(headers, 500, { error: 'connection_read_failed' })
    if (gone) return reply(headers, 200, { allowed: true, connected: false, connection: { ...gone, status: 'revoked' } })
    return reply(headers, 200, { allowed: true, connected: false })
  }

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
    // Suggestions: the newest fresh cache across snapshots (D1), minus texts the
    // client already tracks (M1).
    const wantCache = pages.filter((p) => p.quadrant === SUGGEST_QUADRANT).map((p) => p.page_norm)
    let cacheMap = new Map()
    let trackedTexts = new Set()
    if (wantCache.length) {
      const c = await freshCacheByPage(db, conn.id, wantCache, now)
      if (c.error) return reply(headers, 500, { error: 'quadrant_read_failed' })
      cacheMap = c.map
      if (cacheMap.size) {
        const own = await activePromptRows(db, client.id)
        if (own.error) return reply(headers, 500, { error: 'prompts_read_failed' })
        trackedTexts = trackedSet(own.rows)
      }
    }
    const suggestionsFor = (p) => {
      const c = p.quadrant === SUGGEST_QUADRANT ? cacheMap.get(p.page_norm) : null
      return c ? c.items.filter((t) => !trackedTexts.has(normText(t))) : null
    }
    quadrants = {
      as_of: latest.as_of,
      counts,
      total_pages: sorted.length,
      // suggested_prompts is the weekly cache object in the table; the client
      // gets a plain list of texts while it is fresh, else null.
      pages: pages.map((p) => ({ ...p, suggested_prompts: suggestionsFor(p), prompts: byPage[p.page_norm] || [] })),
      truncated: sorted.length > QUADRANT_PAGE_CAP,
    }
  }

  return reply(headers, 200, { ...base, window: k.window, kpis: k, trend, quadrants })
}

exports.handler = (event) => run(event)
exports._run = run
