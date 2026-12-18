/**
 * fake_gsc_db.js - a small in-memory stand-in for the supabase-js calls the
 * Hybrid Truth functions make: select with column projection, eq, neq, in,
 * gte, lte, order, limit, range, maybeSingle; insert (with .select()),
 * upsert with onConflict and ignoreDuplicates; update; rpc by name.
 *
 * createFakeGscDb({ rpc: { name: (args, db) => ({ data, error }) },
 *                   onInsert: (table, row, db) => error|null,
 *                   failOn: { 'table:op': error },
 *                   maxRows: 1000 })
 * maxRows caps every select and rpc answer the way PostgREST's db-max-rows
 * does, so a read that forgets to page loses rows here as it would live.
 * or() understands the 'col.is.null' and 'col.lt.value' terms only.
 *
 * A select that names a column production does not have answers 42703, as
 * Postgres would. COLUMNS was read from information_schema on 2026-12-18; a
 * table that is not listed is not checked.
 */

const COLUMNS = {
  clients: 'id,name,slug,brand_aliases,brand_website,created_at,known_competitors,engines_enabled,plan,default_market_id,default_region_id,stripe_customer_id,stripe_subscription_id,refresh_cadence,last_refresh_at,category,profile_urls,type,subscription_started_at,paid_until,plan_source,plan_grant_until,plan_grant_note,onboarding_complete,social_channel_limit,account_id,logo_url,logo_source,logo_checked_at',
  prompts: 'id,text,category,is_active,position,created_at,client_id,location_id',
  ai_results: 'id,prompt_id,llm,response_snippet,brand_mentioned,brand_position,sentiment,checked_at,created_at,competitors_mentioned,client_id,status,error_code,response_text,cost_eur,run_id,citations,model,location_id,asked_market_id,asked_region_id',
  prompt_pages: 'prompt_id,client_id,page_norm,source,created_at',
  plan_prompt_caps: 'plan,prompt_cap,updated_at,site_allowance',
  assistant_events: 'id,ip_hash,kind,meta,created_at',
  gsc_connections: 'id,client_id,property,site_host,auth_method,oauth_secret_id,google_account,status,last_error,backfill_from,synced_through,last_sync_at,created_at,created_by',
  gsc_property_daily: 'connection_id,client_id,date,search_type,overall_clicks,overall_impressions,overall_position,gen_clicks,gen_impressions,fetched_at',
  gsc_page_daily: 'connection_id,client_id,date,search_type,page_raw,page_norm,overall_clicks,overall_impressions,overall_position,gen_clicks,gen_impressions',
  gsc_page_quadrants: 'connection_id,client_id,as_of,window_days,page_norm,quadrant,metrics,suggested_prompts,computed_at',
}

function unknownColumn(table, cols) {
  if (!COLUMNS[table] || !cols || cols === '*') return null
  const known = new Set(COLUMNS[table].split(','))
  const bad = String(cols).split(',').map((c) => c.trim()).find((c) => c && !known.has(c))
  return bad ? { code: '42703', message: `column ${table}.${bad} does not exist` } : null
}

function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)) }

function cmp(a, b) {
  if (a === b) return 0
  if (a === null || a === undefined) return -1
  if (b === null || b === undefined) return 1
  return a < b ? -1 : 1
}

class Query {
  constructor(db, table) {
    this.db = db; this.table = table; this.op = 'select'; this.cols = '*'
    this.filters = []; this.orders = []; this.lim = null; this.rng = null; this.mode = 'many'
    this.payload = null; this.opts = {}; this.returning = false
  }
  select(cols = '*') { if (this.op === 'select') this.cols = cols; else { this.returning = true; this.cols = cols } return this }
  insert(rows) { this.op = 'insert'; this.payload = Array.isArray(rows) ? rows : [rows]; return this }
  upsert(rows, opts = {}) { this.op = 'upsert'; this.payload = Array.isArray(rows) ? rows : [rows]; this.opts = opts; return this }
  update(patch) { this.op = 'update'; this.payload = patch; return this }
  delete() { this.op = 'delete'; return this }
  eq(c, v) { this.filters.push((r) => r[c] === v || (r[c] != null && v != null && String(r[c]) === String(v))); return this }
  neq(c, v) { this.filters.push((r) => r[c] !== v); return this }
  in(c, vs) { const s = new Set((vs || []).map(String)); this.filters.push((r) => r[c] != null && s.has(String(r[c]))); return this }
  gte(c, v) { this.filters.push((r) => r[c] != null && cmp(r[c], v) >= 0); return this }
  lte(c, v) { this.filters.push((r) => r[c] != null && cmp(r[c], v) <= 0); return this }
  lt(c, v) { this.filters.push((r) => r[c] != null && cmp(r[c], v) < 0); return this }
  or(expr) {
    const terms = String(expr).split(',').map((t) => {
      const [col, op, ...rest] = t.split('.')
      const val = rest.join('.')
      if (op === 'is' && val === 'null') return (r) => r[col] === null || r[col] === undefined
      if (op === 'lt') return (r) => r[col] != null && cmp(String(r[col]), val) < 0
      throw new Error('fake or(): unsupported term ' + t)
    })
    this.filters.push((r) => terms.some((f) => f(r)))
    return this
  }
  order(c, { ascending = true } = {}) { this.orders.push([c, ascending]); return this }
  limit(n) { this.lim = n; return this }
  range(a, b) { this.rng = [a, b]; return this }
  maybeSingle() { this.mode = 'maybe'; return this }
  single() { this.mode = 'single'; return this }
  project(rows) {
    if (this.cols === '*' || !this.cols) return rows.map(clone)
    const keys = this.cols.split(',').map((s) => s.trim()).filter(Boolean)
    return rows.map((r) => { const o = {}; for (const k of keys) o[k] = clone(r[k]); return o })
  }
  then(res, rej) { return this.run().then(res, rej) }
  async run() {
    const db = this.db
    db.calls.push({ table: this.table, op: this.op })
    const fail = db.failOn[`${this.table}:${this.op}`]
    if (fail) return { data: null, error: fail }
    const t = db.tables[this.table] = db.tables[this.table] || []
    const match = (r) => this.filters.every((f) => f(r))

    if (this.op === 'select') {
      const missing = unknownColumn(this.table, this.cols)
      if (missing) return { data: null, error: missing }
      let rows = t.filter(match)
      for (const [c, asc] of [...this.orders].reverse()) rows = rows.slice().sort((a, b) => (asc ? 1 : -1) * cmp(a[c], b[c]))
      if (this.rng) rows = rows.slice(this.rng[0], this.rng[1] + 1)
      if (this.lim !== null) rows = rows.slice(0, this.lim)
      if (db.maxRows) rows = rows.slice(0, db.maxRows)
      const out = this.project(rows)
      if (this.mode === 'maybe') return out.length > 1 ? { data: null, error: { message: 'multiple rows' } } : { data: out[0] || null, error: null }
      if (this.mode === 'single') return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { message: 'not single' } }
      return { data: out, error: null }
    }
    if (this.op === 'insert') {
      const written = []
      for (const row of this.payload) {
        const err = db.onInsert && db.onInsert(this.table, row, db)
        if (err) return { data: null, error: err }
        const r = { ...clone(row) }
        if (r.id === undefined) r.id = ++db.seq
        t.push(r); written.push(r)
      }
      if (this.returning) {
        const out = this.project(written)
        return this.mode === 'maybe' || this.mode === 'single' ? { data: out[0] || null, error: null } : { data: out, error: null }
      }
      return { data: null, error: null }
    }
    if (this.op === 'upsert') {
      const keys = String(this.opts.onConflict || 'id').split(',').map((s) => s.trim())
      for (const row of this.payload) {
        const i = t.findIndex((r) => keys.every((k) => String(r[k]) === String(row[k])))
        if (i === -1) t.push(clone(row))
        else if (!this.opts.ignoreDuplicates) t[i] = { ...t[i], ...clone(row) }
      }
      return { data: null, error: null }
    }
    if (this.op === 'update') {
      const hit = []
      for (const r of t) if (match(r)) { Object.assign(r, clone(this.payload)); hit.push(r) }
      return { data: this.returning ? this.project(hit) : null, error: null }
    }
    if (this.op === 'delete') {
      db.tables[this.table] = t.filter((r) => !match(r))
      return { data: null, error: null }
    }
    throw new Error('unsupported op ' + this.op)
  }
}

function createFakeGscDb({ rpc = {}, onInsert = null, failOn = {}, maxRows = null } = {}) {
  const db = {
    tables: {}, calls: [], seq: 1000, failOn, onInsert, maxRows,
    from(t) { return new Query(db, t) },
    async rpc(name, args) {
      db.calls.push({ rpc: name, args })
      const h = rpc[name]
      if (!h) return { data: null, error: { message: 'no such function' } }
      const out = await h(args, db)
      if (db.maxRows && out && Array.isArray(out.data)) return { ...out, data: out.data.slice(0, db.maxRows) }
      return out
    },
    seed(t, rows) { db.tables[t] = (db.tables[t] || []).concat(clone(rows)) },
  }
  return db
}

module.exports = { createFakeGscDb }
