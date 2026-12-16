/**
 * googleAiTypes.ts: response shapes of gsc-report and gsc-connect, display
 * formatters, and the two network helpers the Google AI Reality page uses.
 *
 * No metric is computed here. Every ratio, sum and delta arrives from the
 * server (netlify/functions/_gsc_math.js). The formatters only turn a given
 * number into text (a 0 to 1 share into a percent string, a signed difference
 * into "+0.4 pts").
 */
import { supabase, isDemoMode } from './supabase'

export type SearchTypeKey = 'all' | 'web' | 'webMultimodal' | 'discover'
export type QuadrantKey = 'validated_winner' | 'zero_click_trap' | 'hidden_ai_demand' | 'ai_visibility_gap'
export type QuadrantOrNone = QuadrantKey | 'none'
export type ConnectionStatus = 'pending' | 'active' | 'error' | 'revoked'

export const QUADRANT_KEYS: QuadrantKey[] = ['validated_winner', 'zero_click_trap', 'hidden_ai_demand', 'ai_visibility_gap']

export interface GscConnection {
  id?: number
  property: string
  status: ConnectionStatus
  last_error: string | null
  synced_through: string | null
  last_sync_at: string | null
}

export interface KpiBlock {
  ai_clicks: number
  overall_clicks: number
  ai_share_of_organic: number
  ai_ctr_delta: number
  gen_ctr: number
  overall_ctr: number
  multimodal_discover_share: number
  gen_clicks_by_type: Record<string, number>
  synced_dates: number
  subset_violation: boolean
}

export interface KpiDeltaEntry { abs: number; pct: number | null }
export type KpiDeltaField = 'ai_clicks' | 'overall_clicks' | 'ai_share_of_organic' | 'ai_ctr_delta' | 'multimodal_discover_share'
export type KpiDeltas = Record<KpiDeltaField, KpiDeltaEntry>

export interface Kpis {
  window: { from: string; to: string }
  current: KpiBlock
  previous: KpiBlock
  enough_history: boolean
  /** Precomputed on the server. Null while enough_history is false. */
  delta: KpiDeltas | null
}

export interface TrendPoint {
  date: string
  all: { gen_clicks: number; overall_clicks: number }
  web: { gen_clicks: number; overall_clicks: number }
  webMultimodal: { gen_clicks: number; overall_clicks: number }
  discover: { gen_clicks: number; overall_clicks: number }
}

export interface PageMetrics {
  overall_clicks: number
  overall_impressions: number
  gen_clicks: number
  gen_impressions: number
  overall_ctr: number
  gen_ctr: number
  ai_click_share: number
  ai_impression_share: number
  non_ai_clicks: number
  ai_ctr_delta: number
  subset_violation: boolean
  gen_clicks_prev: number
  prompt_visibility: number | null
  prompt_visibility_source: 'citation_rate' | 'mention_rate' | null
  has_prompts: boolean
  prompt_count: number
  collapsed_variants: number
  impressions_upper_bound: boolean
}

export interface MappedPrompt { prompt_id: number; text: string; source: 'citation' | 'manual' | 'suggested' }

export interface QuadrantPage {
  page_norm: string
  quadrant: QuadrantKey | null
  metrics: PageMetrics
  suggested_prompts: string[] | null
  prompts: MappedPrompt[]
}

export interface Quadrants {
  as_of: string
  counts: Record<QuadrantOrNone, number>
  total_pages: number
  pages: QuadrantPage[]
  truncated: boolean
}

/** gsc-report action report, every shape it can answer with status 200. */
export type GscReport =
  | { allowed: false; min_plan: string }
  | { allowed: true; connected: false; connection?: GscConnection }
  | { allowed: true; connected: true; connection: GscConnection; window: { from: string; to: string } | null; kpis: Kpis | null; trend: TrendPoint[]; quadrants: Quadrants | null }

/** gsc-connect action status. */
export interface GscStatus {
  allowed: boolean
  min_plan: string
  connection: GscConnection | null
  service_account_email: string | null
}

export interface AddSuggestedResult { added: number; already_tracked?: number; refused: 'prompt_cap' | null; mapped: boolean }

// ── network ──────────────────────────────────────────────────────────────────

export interface GscResult<T> { status: number; data: T | null; error: string | null }

/** POST to a Netlify function with the Supabase session token. Demo mode never reaches it. */
export async function gscPost<T>(fn: 'gsc-report' | 'gsc-connect', body: Record<string, unknown>): Promise<GscResult<T>> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token ?? ''
    const res = await fetch(`/.netlify/functions/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => null)
    const error = !res.ok ? (data && typeof data.error === 'string' ? data.error : `http_${res.status}`) : null
    return { status: res.status, data, error }
  } catch {
    return { status: 0, data: null, error: 'network_error' }
  }
}

/** Manual prompt to page mapping, under RLS (prompt_pages grants insert and delete to the client's members). */
export async function mapPromptToPage(clientId: number, promptId: number, pageNorm: string): Promise<boolean> {
  if (isDemoMode) return true
  const { error } = await supabase.from('prompt_pages').insert({ prompt_id: promptId, client_id: clientId, page_norm: pageNorm, source: 'manual' })
  return !error
}

export async function unmapPromptFromPage(clientId: number, promptId: number, pageNorm: string): Promise<boolean> {
  if (isDemoMode) return true
  const { error } = await supabase.from('prompt_pages').delete()
    .eq('client_id', clientId).eq('prompt_id', promptId).eq('page_norm', pageNorm).eq('source', 'manual')
  return !error
}

// ── formatting (text only, no metrics) ──────────────────────────────────────

const INT = new Intl.NumberFormat('en')

export function fmtClicks(n: number): string {
  return INT.format(Math.round(n))
}

/** Impressions: 10,000 and up compact to 12.4k, 1,000,000 and up to 1.2M. */
export function fmtImpressions(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`
  return fmtClicks(n)
}

/** A 0 to 1 share as percent text. `hasBase` false (denominator 0) reads n/a, never 0. */
export function fmtShare(ratio: number | null | undefined, hasBase = true): string {
  if (ratio === null || ratio === undefined || !hasBase) return 'n/a'
  const p = ratio * 100
  if (p === 0) return '0%'
  if (p < 0.1) return '<0.1%'
  return p < 10 ? `${p.toFixed(1)}%` : `${Math.round(p)}%`
}

/** A signed 0 to 1 gap as percentage points, "+0.4 pts". */
export function fmtPts(diff: number): string {
  const pts = diff * 100
  if (Math.abs(pts) < 0.05) return '0.0 pts'
  return `${pts > 0 ? '+' : '-'}${Math.abs(pts).toFixed(1)} pts`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-12-12" to "12 Dec 2026". Pure string work, no timezone. */
export function fmtDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  if (!m) return ''
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`
}

export function fmtDateShort(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : iso
}

export type DeltaTone = 'better' | 'worse' | 'flat'

export interface FormattedDelta { direction: DeltaTone; text: string }

/**
 * Display text for one server delta. kind 'count' shows the absolute change and,
 * when the server sent one, its percent; kind 'points' shows percentage points.
 * neutral true (the multimodal tile) always styles as flat.
 */
export function formatKpiDelta(entry: KpiDeltaEntry | undefined, kind: 'count' | 'points', neutral = false): FormattedDelta | null {
  if (!entry) return null
  const sign = entry.abs > 0 ? 1 : entry.abs < 0 ? -1 : 0
  let text: string
  if (kind === 'points') {
    text = fmtPts(entry.abs)
  } else {
    const head = sign === 0 ? '0' : `${sign > 0 ? '+' : '-'}${fmtClicks(Math.abs(entry.abs))}`
    text = entry.pct === null || sign === 0 ? head : `${head} (${entry.pct > 0 ? '+' : '-'}${Math.round(Math.abs(entry.pct) * 100)}%)`
  }
  const rounds0 = kind === 'points' && Math.abs(entry.abs * 100) < 0.05
  const direction: DeltaTone = neutral || sign === 0 || rounds0 ? 'flat' : sign > 0 ? 'better' : 'worse'
  return { direction, text }
}

/** Requested window length for the global time filter. All time runs from the data floor, capped at 365. */
export function windowDaysFor(range: '7d' | '30d' | '90d' | 'all'): number {
  if (range === '7d') return 7
  if (range === '30d') return 30
  if (range === '90d') return 90
  const floor = Date.UTC(2026, 4, 18)
  const days = Math.floor((Date.now() - floor) / 86_400_000)
  return Math.min(365, Math.max(7, days))
}

/** Error code from a connect call to its copy-deck slot. */
export function connectErrorSlot(status: number, code: string | null): string {
  if (code === 'invalid_property' || code === 'property_domain_mismatch' || code === 'property_not_shared'
    || code === 'already_connected' || code === 'plan_required' || code === 'not_configured') return code
  if (status === 502) return 'google'
  return 'connect_failed'
}
