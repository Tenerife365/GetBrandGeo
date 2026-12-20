/**
 * planNotices.ts: which plan notice a client sees, and where.
 *
 * Every client_notifications row today is about the plan (given, changed, trial
 * ended), so only the newest one is true. Older open rows used to stack above
 * every page and contradict it.
 */
import type { ClientNotification } from '../types'

export const PLAN_NOTICE_KINDS: ReadonlyArray<ClientNotification['kind']> = ['plan_grant', 'plan_change', 'trial_expired']

/** The two pages where a plan notice is useful: the landing page and the plan page. */
const NOTICE_PATHS = ['/', '/account']

export function showsPlanNotice(pathname: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return NOTICE_PATHS.includes(p)
}

/** The newest open plan notice, whatever order the rows arrive in. */
export function currentPlanNotice(rows: ReadonlyArray<ClientNotification>): ClientNotification | null {
  let newest: ClientNotification | null = null
  for (const r of rows) {
    if (r.dismissed_at || !PLAN_NOTICE_KINDS.includes(r.kind)) continue
    if (!newest || r.created_at > newest.created_at || (r.created_at === newest.created_at && r.id > newest.id)) newest = r
  }
  return newest
}

/** "Open your dashboard" is for the email. Inside the dashboard it leads nowhere new. */
export function noticeLinkIsUseful(ctaUrl: string | null, origin: string): boolean {
  if (!ctaUrl) return false
  try {
    const u = new URL(ctaUrl, origin)
    return !(u.origin === new URL(origin).origin && u.pathname === '/' && !u.search && !u.hash)
  } catch { return false }
}
