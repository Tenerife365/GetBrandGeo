/**
 * prospectReport.ts - calls to netlify/functions/prospect-report.js, and the
 * small things the report pages share.
 */
import { supabase } from './supabase'

export const PREPARED_BY_KEY = 'bg_report_prepared_by'

export function readPreparedBy(): string {
  try { return window.localStorage.getItem(PREPARED_BY_KEY) ?? '' } catch { return '' }
}
export function storePreparedBy(v: string) {
  try { window.localStorage.setItem(PREPARED_BY_KEY, v) } catch { /* storage blocked: kept for this visit only */ }
}

/** The agency name travels after the #, which browsers never send to a server. */
export function reportPath(token: string, agency = '', print = false): string {
  const p = new URLSearchParams()
  if (agency.trim()) p.set('by', agency.trim())
  if (print) p.set('print', '1')
  const hash = p.toString()
  return `/audit/${encodeURIComponent(token)}/report${hash ? `#${hash}` : ''}`
}

export interface ProspectQuota { left_today: number; left_month: number }
export interface ProspectStart { token: string; status: 'ready' | 'collecting'; reused: boolean }

type Body = { action: 'status' } | { action: 'start'; domain: string } | { action: 'downloaded'; kind: 'client' | 'prospect'; client_id?: number }

async function post(body: Body, keepalive = false): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return { ok: false, status: 401, data: {} }
  const res = await fetch('/.netlify/functions/prospect-report', {
    method: 'POST',
    keepalive,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  })
  const data: unknown = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data: data && typeof data === 'object' ? data as Record<string, unknown> : {} }
}

export async function prospectQuota(): Promise<ProspectQuota | null> {
  const r = await post({ action: 'status' })
  const { left_today, left_month } = r.data
  return r.ok && typeof left_today === 'number' && typeof left_month === 'number' ? { left_today, left_month } : null
}

/** Throws an Error whose message is meant for the reader. */
export async function startProspectReport(domain: string): Promise<ProspectStart> {
  const r = await post({ action: 'start', domain })
  if (!r.ok || typeof r.data.token !== 'string') {
    throw new Error(typeof r.data.error === 'string' ? r.data.error : 'The report could not start. Please try again.')
  }
  return { token: r.data.token, status: r.data.status === 'ready' ? 'ready' : 'collecting', reused: r.data.reused === true }
}

/** agency_pdf_downloaded. Counted when Save as PDF is pressed; never in the reader's way. */
export function countPdf(kind: 'client' | 'prospect', clientId?: number | null) {
  void post({ action: 'downloaded', kind, ...(clientId ? { client_id: clientId } : {}) }, true).catch(() => undefined)
}
