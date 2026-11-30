// ============================================================================
// client-logo.js - a client's brand logo: detect it, point at it, or upload it.
//
// POST { action, client_id, ... }
//   detect        { client_id, force? }   find a logo on the client's website
//                                         (_logo_detect.js). Without force a
//                                         logo set by hand (manual or upload)
//                                         is kept. Re-detect in the UI sends
//                                         force: true.
//   set_url       { client_id, url }      use this https image URL. Checked
//                                         server side: it must load and be an
//                                         image of at least 32 px.
//   upload        { client_id, content_type, data_base64 }
//                                         PNG, JPEG or WebP, at most 512 KB,
//                                         32 to 4096 px. Stored in the public
//                                         bucket client-logos.
//   detect_missing { only_unchecked? }    ADMIN. Runs detect for clients with a
//                                         website, no logo set by hand, and no
//                                         check yet (or every auto logo when
//                                         only_unchecked is false), inside one
//                                         invocation's time budget. Returns
//                                         { processed, remaining }; the UI
//                                         calls again until remaining is 0.
//
// -> { logo_url, logo_source, logo_checked_at, ... }
//
// WHO: anyone with access to the brand (admin, the brand's own viewer, an
// agency login with a user_clients row), via requireAuth({ clientId }).
// A logo is cosmetic, shown only to people who can already open the brand,
// and Re-detect undoes any change. detect_missing is admin only.
//
// STORAGE: clients.logo_url / logo_source / logo_checked_at
// (db/supabase-client-logo-2026-11-30.sql). The bucket has no storage policy,
// so only this function (service key) can write to it; reads are public URLs.
// ============================================================================
const { createClient } = require('@supabase/supabase-js')
const { requireAuth, parseClientId } = require('./_auth')
const { detectLogo, safeFetch, imageInfo, isSafeHttpsUrl, IMAGE_HEAD_BYTES, IMAGE_MAX_BYTES } = require('./_logo_detect')

const BUCKET = 'client-logos'
const UPLOAD_MAX_BYTES = 512 * 1024
const UPLOAD_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const MIN_PX = 32
const MAX_PX = 4096
// A viewer may not run detection more than once a minute per brand: each run
// makes up to a dozen outbound requests to a site the customer typed.
const VIEWER_DETECT_COOLDOWN_MS = 60 * 1000
const BATCH_BUDGET_MS = 19000

function json(statusCode, headers, body) {
  return { statusCode, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

function publicView(row) {
  return { logo_url: row.logo_url || null, logo_source: row.logo_source || null, logo_checked_at: row.logo_checked_at || null }
}

/** The storage path of a logo we uploaded ourselves, else null. */
function ownUploadPath(url, supabaseUrl) {
  if (!url || !supabaseUrl) return null
  const prefix = `${String(supabaseUrl).replace(/\/$/, '')}/storage/v1/object/public/${BUCKET}/`
  return url.startsWith(prefix) ? decodeURIComponent(url.slice(prefix.length).split('?')[0]) : null
}

async function writeLogo(sb, clientId, patch) {
  const { data, error } = await sb.from('clients').update(patch).eq('id', clientId).select('id, logo_url, logo_source, logo_checked_at')
  if (error) return { error }
  const row = Array.isArray(data) ? data[0] : data
  if (!row) return { error: { message: 'client not found' } }
  return { row }
}

async function removeOldUpload(sb, previousUrl, newUrl) {
  const oldPath = ownUploadPath(previousUrl, process.env.SUPABASE_URL)
  if (!oldPath || previousUrl === newUrl) return
  try { await sb.storage.from(BUCKET).remove([oldPath]) } catch (e) { console.warn(`[client-logo] could not remove ${oldPath}: ${e && e.message}`) }
}

/** Validate a base64 upload. -> { ok, buf, ext, info } | { ok: false, error } */
function checkUpload(contentType, dataBase64) {
  const ext = UPLOAD_TYPES[contentType]
  if (!ext) return { ok: false, error: 'Use a PNG, JPEG or WebP image.' }
  if (typeof dataBase64 !== 'string' || !dataBase64) return { ok: false, error: 'No image received.' }
  const clean = dataBase64.replace(/^data:[^,]*,/, '')
  if (clean.length > Math.ceil(UPLOAD_MAX_BYTES * 4 / 3) + 8 || !/^[A-Za-z0-9+/=\s]+$/.test(clean)) return { ok: false, error: 'The image must be 512 KB or smaller.' }
  const buf = Buffer.from(clean, 'base64')
  if (!buf.length) return { ok: false, error: 'No image received.' }
  if (buf.length > UPLOAD_MAX_BYTES) return { ok: false, error: 'The image must be 512 KB or smaller.' }
  const info = imageInfo(buf, contentType)
  const formatOk = info && ((ext === 'png' && info.format === 'png') || (ext === 'jpg' && info.format === 'jpeg') || (ext === 'webp' && info.format === 'webp'))
  if (!formatOk) return { ok: false, error: 'The file is not the image type it claims to be.' }
  if (Math.min(info.w, info.h) < MIN_PX) return { ok: false, error: `The image must be at least ${MIN_PX} px on each side.` }
  if (Math.max(info.w, info.h) > MAX_PX) return { ok: false, error: `The image must be at most ${MAX_PX} px on each side.` }
  return { ok: true, buf, ext, info }
}

async function runDetect(sb, client, nowIso, deps) {
  const res = await detectLogo(client.brand_website, deps)
  const patch = { logo_checked_at: nowIso, logo_url: res.logoUrl, logo_source: res.logoUrl ? 'auto' : null }
  const w = await writeLogo(sb, client.id, patch)
  if (w.error) return { error: w.error }
  if (client.logo_source === 'upload') await removeOldUpload(sb, client.logo_url, res.logoUrl)
  return { row: w.row, detected_from: res.source, tried: res.tried }
}

function makeHandler(deps = {}) {
  const now = deps.now || (() => new Date())
  return async function handler(event) {
    if (event.httpMethod === 'OPTIONS') {
      const pre = await requireAuth(event)
      return pre.response
    }
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' }

    let body
    try { body = JSON.parse(event.body || '{}') } catch (_) { body = null }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Invalid body' }) }
    }
    const action = body.action

    // ── Admin batch ────────────────────────────────────────────────────────
    if (action === 'detect_missing') {
      const auth = await requireAuth(event, { adminOnly: true })
      if (auth.response) return auth.response
      const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
      const onlyUnchecked = body.only_unchecked !== false
      const { data: rows, error } = await sb.from('clients').select('id, brand_website, category, logo_url, logo_source, logo_checked_at').order('id')
      if (error) return json(500, auth.headers, { error: 'Could not read clients.', code: 'clients_read' })
      const todo = (rows || []).filter((c) => c.brand_website && String(c.brand_website).trim()
        && c.category !== 'research'
        && c.logo_source !== 'manual' && c.logo_source !== 'upload'
        && (!onlyUnchecked || !c.logo_checked_at))
      const started = Date.now()
      const results = []
      for (const c of todo) {
        const left = BATCH_BUDGET_MS - (Date.now() - started)
        if (left < 6000) break
        const r = await runDetect(sb, c, now().toISOString(), { fetchImpl: deps.fetchImpl, lookup: deps.lookup, budgetMs: Math.min(12000, left - 1000) })
        results.push({ client_id: c.id, found: !!(r.row && r.row.logo_url), source: r.detected_from || null, error: r.error ? 'write failed' : undefined })
      }
      return json(200, auth.headers, { processed: results.length, remaining: todo.length - results.length, results })
    }

    if (!['detect', 'set_url', 'upload'].includes(action)) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Unknown action' }) }
    }
    const clientId = parseClientId(body.client_id)
    if (clientId === null) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Invalid client_id' }) }
    }
    const auth = await requireAuth(event, { clientId })
    if (auth.response) return auth.response
    const isAdmin = auth.profile && auth.profile.role === 'admin'
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)

    const { data: client, error: readErr } = await sb.from('clients')
      .select('id, brand_website, logo_url, logo_source, logo_checked_at').eq('id', clientId).maybeSingle()
    if (readErr) return json(500, auth.headers, { error: 'Could not read the client.', code: 'client_read' })
    if (!client) return json(404, auth.headers, { error: 'Client not found.' })

    if (action === 'detect') {
      const force = body.force === true
      if (!force && (client.logo_source === 'manual' || client.logo_source === 'upload')) {
        return json(200, auth.headers, { ...publicView(client), kept: true })
      }
      if (!client.brand_website || !String(client.brand_website).trim()) {
        return json(422, auth.headers, { error: 'This brand has no website on file, so there is nothing to search.', code: 'no_website' })
      }
      if (!isAdmin && client.logo_checked_at && now().getTime() - Date.parse(client.logo_checked_at) < VIEWER_DETECT_COOLDOWN_MS) {
        return json(429, auth.headers, { error: 'The logo was just checked. Try again in a minute.', code: 'cooldown' })
      }
      const r = await runDetect(sb, client, now().toISOString(), { fetchImpl: deps.fetchImpl, lookup: deps.lookup })
      if (r.error) return json(500, auth.headers, { error: 'Could not save the logo.', code: 'client_write' })
      return json(200, auth.headers, { ...publicView(r.row), detected_from: r.detected_from, tried: isAdmin ? r.tried : undefined })
    }

    if (action === 'set_url') {
      const url = typeof body.url === 'string' ? body.url.trim() : ''
      if (!isSafeHttpsUrl(url)) return json(400, auth.headers, { error: 'Paste a full https:// link to an image.', code: 'bad_url' })
      const res = await safeFetch(url, { fetchImpl: deps.fetchImpl, lookup: deps.lookup, maxBytes: IMAGE_HEAD_BYTES, truncate: true })
      if (!res.ok) return json(422, auth.headers, { error: 'That link did not load. Check it opens in a browser.', code: 'unreachable', detail: res.error || `http ${res.status}` })
      if (res.length && res.length > IMAGE_MAX_BYTES) return json(422, auth.headers, { error: 'That image is over 5 MB. Use a smaller file.', code: 'too_large' })
      const info = imageInfo(res.buf, res.type)
      if (!info) return json(422, auth.headers, { error: 'That link is not an image (PNG, JPEG, WebP, GIF, ICO or SVG).', code: 'not_image' })
      if (info.format !== 'svg' && Math.min(info.w, info.h) < MIN_PX) return json(422, auth.headers, { error: `That image is too small. Use one at least ${MIN_PX} px on each side.`, code: 'too_small' })
      const w = await writeLogo(sb, clientId, { logo_url: url, logo_source: 'manual', logo_checked_at: now().toISOString() })
      if (w.error) return json(500, auth.headers, { error: 'Could not save the logo.', code: 'client_write' })
      if (client.logo_source === 'upload') await removeOldUpload(sb, client.logo_url, url)
      return json(200, auth.headers, publicView(w.row))
    }

    // upload
    const chk = checkUpload(body.content_type, body.data_base64)
    if (!chk.ok) return json(400, auth.headers, { error: chk.error, code: 'bad_upload' })
    const path = `${clientId}/${now().getTime()}-${Math.random().toString(36).slice(2, 8)}.${chk.ext}`
    const up = await sb.storage.from(BUCKET).upload(path, chk.buf, { contentType: body.content_type, upsert: false, cacheControl: '31536000' })
    if (up && up.error) {
      console.error(`[client-logo] upload failed for client ${clientId}: ${up.error.message}`)
      return json(500, auth.headers, { error: 'Could not store the image.', code: 'storage_write' })
    }
    const pub = sb.storage.from(BUCKET).getPublicUrl(path)
    const publicUrl = pub && pub.data && pub.data.publicUrl
    if (!publicUrl) return json(500, auth.headers, { error: 'Could not store the image.', code: 'storage_url' })
    const w = await writeLogo(sb, clientId, { logo_url: publicUrl, logo_source: 'upload', logo_checked_at: now().toISOString() })
    if (w.error) {
      try { await sb.storage.from(BUCKET).remove([path]) } catch (_) { /* ignore */ }
      return json(500, auth.headers, { error: 'Could not save the logo.', code: 'client_write' })
    }
    if (client.logo_source === 'upload') await removeOldUpload(sb, client.logo_url, publicUrl)
    return json(200, auth.headers, publicView(w.row))
  }
}

exports.handler = makeHandler()
exports._test = { makeHandler, checkUpload, ownUploadPath, BUCKET, UPLOAD_MAX_BYTES }
