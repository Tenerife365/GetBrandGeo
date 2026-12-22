/** wallet.ts: what the browser needs of a pay-per-check account (docs/arch/wallet.md). */
import { supabase } from './supabase'
import { formatDate } from './format'
import type { EngineId } from './planConfig'

export interface WalletQuote {
  checks: number
  cents: number
  unit_price_cents: number
  balance_cents: number
  prompts?: number
  engines?: EngineId[]
  paused?: EngineId[]
  reason?: string
}

export interface WalletTransaction {
  id: number
  kind: string
  amount_cents: number
  balance_after: number
  checks: number | null
  created_at: string
}

/** 435 -> "€4.35", -29 -> "-€0.29". */
export function formatCents(cents: number): string {
  return `${cents < 0 ? '-' : ''}€${(Math.abs(cents) / 100).toFixed(2)}`
}

/** The next credit to expire, as credit_next_expiry() returns it. */
export interface CreditExpiry { expires_on: string; left_cents: number }

// copy: pending bg-copy
export const expiryLabel = (e: CreditExpiry): string =>
  `Credit lasts 12 months from the day it is added, and the oldest is used first. Next to expire: ${formatCents(e.left_cents)} at the end of ${formatDate(`${e.expires_on}T12:00:00`)}.`

export const checksLabel = (n: number): string => `${n} check${n === 1 ? '' : 's'}`

// copy: pending bg-copy
const KIND_LABEL: Record<string, string> = {
  free_credit: 'Free credit',
  topup: 'Top-up',
  bonus: 'Bonus credit',
  topup_refund: 'Top-up refunded',
  bonus_refund: 'Bonus credit removed',
  adjustment: 'Correction by BrandGEO',
  transfer: 'Moved between accounts',
  expired: 'Expired credit',
}

export function transactionLabel(t: Pick<WalletTransaction, 'kind' | 'checks'>): string {
  if (t.kind === 'checks') return t.checks ? checksLabel(t.checks) : 'Checks'
  if (t.kind === 'unanswered') return t.checks ? `${checksLabel(t.checks)} not answered, given back` : 'Given back'
  return KIND_LABEL[t.kind] ?? 'Other'
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession()
  return { 'Content-Type': 'application/json', ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}) }
}

/** A random v4 UUID. crypto.randomUUID is missing in Safari before 15.4. */
export function newRequestKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/**
 * The key of a paid request, kept from before it is sent until its answer is
 * read. It survives a reload, so a run that did start is found, not paid again.
 * In memory as well, for a browser that blocks storage.
 */
const unconfirmed = new Map<number, string>()
const storageKey = (clientId: number) => `wallet-unconfirmed:${clientId}`
export function rememberPaidRequest(clientId: number, key: string | null): void {
  if (key) unconfirmed.set(clientId, key); else unconfirmed.delete(clientId)
  try {
    if (key) sessionStorage.setItem(storageKey(clientId), key); else sessionStorage.removeItem(storageKey(clientId))
  } catch { /* storage blocked */ }
}
export function unconfirmedRequest(clientId: number): string | undefined {
  if (unconfirmed.has(clientId)) return unconfirmed.get(clientId)
  try { return sessionStorage.getItem(storageKey(clientId)) ?? undefined } catch { return undefined }
}

/** The price of a run, or the reason there is none. Writes nothing on the server. */
export async function fetchWalletQuote(
  clientId: number, engines?: EngineId[], promptIds?: number[],
  /** The key of a paid request that got no answer: its run comes back if it did start. */
  requestKey?: string,
): Promise<{ quote: WalletQuote } | { run: { run_id: number; total_jobs: number } } | { reason: string }> {
  const res = await fetch('/.netlify/functions/wallet-quote', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ client_id: clientId, active_engines: engines, prompt_ids: promptIds, request_key: requestKey }),
  }).catch(() => null)
  if (!res) return { reason: 'request_failed' }
  if (res.status === 403) return { reason: 'wallet_members_only' }
  const body = await res.json().catch(() => null)
  if (!res.ok || !body) return { reason: body?.reason ?? 'request_failed' }
  if (body.run_id) return { run: { run_id: body.run_id, total_jobs: body.total_jobs } }
  return body.checks > 0 ? { quote: body as WalletQuote } : { reason: body.reason ?? 'nothing_to_check' }
}

export interface TopUpInfo {
  open: boolean
  can_top_up: boolean
  terms_url: string
  terms_version: string
  packs: { id: string; paid_cents: number; bonus_cents: number }[]
}

/** wallet-checkout.js. Never throws; `error` is the server's own customer wording. */
export async function walletCheckout<T>(clientId: number, body: Record<string, unknown>): Promise<{ ok: true; data: T; error?: undefined } | { ok: false; error?: string }> {
  const res = await fetch('/.netlify/functions/wallet-checkout', {
    method: 'POST', headers: await authHeaders(), body: JSON.stringify({ client_id: clientId, ...body }),
  }).catch(() => null)
  const data = res ? await res.json().catch(() => null) : null
  return res?.ok && data ? { ok: true, data: data as T } : { ok: false, error: typeof data?.error === 'string' ? data.error : undefined }
}

/**
 * Customer wording for the wallet's refusals, shared by every page that shows a
 * refused run. Null for a reason that is not the wallet's.
 * copy: pending bg-copy
 */
export function describeWalletBlock(reason: string): { title: string; body: string } | null {
  switch (reason) {
    case 'insufficient_balance':
      return { title: 'Not enough balance', body: 'Your balance does not cover this run. Nothing was charged. Pick fewer engines, or add to your balance in Account.' }
    case 'price_changed':
    case 'prompts_changed':
      return { title: 'The price changed', body: 'Your prompts or engines changed since you saw the price. Nothing was charged. Run again to see the new one.' }
    case 'nothing_to_check':
      return { title: 'Nothing to check', body: 'There is no active prompt with an available AI engine right now. Nothing was charged.' }
    case 'prompt_too_long':
      return { title: 'A prompt is too long', body: 'One of your prompts is too long to check. Shorten it in Prompts, then run again. Nothing was charged.' }
    case 'wallet_members_only':
      return { title: 'Ask the account owner', body: 'Only someone in this account can spend its balance.' }
    case 'wallet_frozen':
    case 'wallet_missing':
    case 'not_wallet_plan':
    case 'cost_ceiling':
      return { title: 'Checks are on hold', body: 'We could not start this run and nothing was charged. Write to support@getbrandgeo.com and we will sort it out.' }
    case 'wallet_unconfirmed':
      return { title: 'No answer yet', body: 'We could not confirm that your run started. Run it again: if it did start, we pick it up and you are not charged twice.' }
    case 'wallet_confirm_needed':
    case 'request_key_mismatch':
    case 'wallet_unavailable':
      return { title: 'Could not start the check', body: 'Something went wrong. Check your balance in Account, then try again.' }
    default:
      return null
  }
}
