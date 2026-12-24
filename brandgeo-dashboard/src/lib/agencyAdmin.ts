/**
 * agencyAdmin: types, transport and pure helpers of the admin page /agencies
 * (docs/arch/agency-multi-brand.md 9.1). Every action goes to
 * netlify/functions/agency-admin.js; this file decides nothing about access.
 * Pure helpers are tested in tests/agencies_page.test.js.
 */

export type AgencyRole = 'owner' | 'manager'

export interface AgencyChecks {
  complete: boolean
  missing: { count: number }
  stale: { count: number }
  stray: { count: number }
}

export interface AgencySummary {
  id: number
  name: string
  home_client_id: number | null
  created_at: string
  brand_count: number
  member_count: number
}

export interface AgencyMember {
  user_id: string
  email: string | null
  role: AgencyRole
  created_at: string
}

export interface AgencyBrand {
  id: number
  name: string
  plan: string
  category: string | null
  is_home: boolean
  active_prompts: number
}

export interface AgencyAccessRow {
  user_id: string
  email: string | null
  client_id: number
  role: string
  created_at: string
}

export interface AgencyDetail {
  account: { id: number; name: string; kind: 'direct' | 'agency'; home_client_id: number | null; created_at: string }
  members: AgencyMember[]
  brands: AgencyBrand[]
  brands_truncated: boolean
  rows: Record<string, AgencyAccessRow[]>
  rows_complete: boolean
  checks: AgencyChecks
}

export interface AgencyListResponse { accounts: AgencySummary[]; checks: AgencyChecks }

export interface LoginRef { id: string; email: string | null }

/** The answer of convert or attach_brand without confirm. */
export interface AgencyPreview {
  account: { id: number; name: string; kind: string }
  brand: { id: number; name: string } | null
  brand_count?: number
  users: LoginRef[]
  blocked_message?: string | null
}

export interface BanRetry { action: 'ban_removed'; account_id: number | null; user_id: string }

export interface InviteResult { sent: boolean; message?: string }

/** A row of clients as the pickers read it. */
export interface PickerBrand {
  id: number
  name: string
  account_id: number | null
  category: string | null
  stripe_customer_id: string | null
  stripe_subscription_id: string | null
}

export type AgencyResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; retry: BanRetry | null }

const UNREACHABLE = 'Could not reach the server. Reload the page before you try again: the change may have been saved.'

/** Map one HTTP answer of agency-admin.js. A failed ban carries its retry. */
export function readAgencyResponse<T>(status: number, body: unknown): AgencyResult<T> {
  const b = body && typeof body === 'object' ? body as Record<string, unknown> : null
  if (status >= 200 && status < 300 && b) return { ok: true, data: b as T }
  const r = b && b.ban_failed === true ? b.retry as BanRetry | undefined : undefined
  return {
    ok: false,
    code: b && typeof b.code === 'string' ? b.code : 'unknown',
    message: b && typeof b.error === 'string' ? b.error : UNREACHABLE,
    retry: r && typeof r.user_id === 'string' && typeof r.account_id === 'number' ? r : null,
  }
}

export async function agencyPost<T>(body: Record<string, unknown>): Promise<AgencyResult<T>> {
  const { supabase } = await import('./supabase')
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const token = session?.access_token ?? ''
    const res = await fetch('/.netlify/functions/agency-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    })
    return readAgencyResponse<T>(res.status, await res.json().catch(() => null))
  } catch {
    return { ok: false, code: 'unreachable', message: UNREACHABLE, retry: null }
  }
}

const OWN_GROUPS = new Set(['research', 'archived', 'test'])

/**
 * Brands that can become an agency: a brand alone in its account, in an account
 * that is not an agency yet, outside our own client groups.
 */
export function convertibleBrands(brands: PickerBrand[], agencyIds: number[]): PickerBrand[] {
  const perAccount = new Map<number, number>()
  for (const b of brands) if (b.account_id !== null) perAccount.set(b.account_id, (perAccount.get(b.account_id) ?? 0) + 1)
  return brands.filter(b => b.account_id !== null
    && !agencyIds.includes(b.account_id)
    && perAccount.get(b.account_id) === 1
    && !OWN_GROUPS.has(b.category ?? ''))
}

/** Brands that can be added to an agency: the same, without a Stripe link. The server checks again. */
export function attachableBrands(brands: PickerBrand[], agencyIds: number[]): PickerBrand[] {
  return convertibleBrands(brands, agencyIds).filter(b => !b.stripe_customer_id && !b.stripe_subscription_id)
}

export interface BrandLogin extends LoginRef { client_id: number }

/** Logins that hold a brand without being on the agency's team, one entry per login and brand. */
export function brandLogins(detail: Pick<AgencyDetail, 'members' | 'rows'>): BrandLogin[] {
  const team = new Set(detail.members.map(m => m.user_id))
  const seen = new Set<string>()
  const out: BrandLogin[] = []
  for (const list of Object.values(detail.rows)) {
    for (const r of list) {
      const key = `${r.user_id}|${r.client_id}`
      if (team.has(r.user_id) || seen.has(key)) continue
      seen.add(key)
      out.push({ id: r.user_id, email: r.email, client_id: r.client_id })
    }
  }
  return out
}

/** True for the one owner left: the server refuses to remove that login. */
export function isLastOwner(members: AgencyMember[], userId: string): boolean {
  const owners = members.filter(m => m.role === 'owner')
  return owners.length === 1 && owners[0].user_id === userId
}

export function checksTotal(c: AgencyChecks): number {
  return c.missing.count + c.stale.count + c.stray.count
}

/** The address, or a short id when the address could not be read. */
export function loginName(l: { email: string | null; id?: string; user_id?: string }): string {
  return l.email ?? `Login ${(l.id ?? l.user_id ?? '').slice(0, 8)}`
}
