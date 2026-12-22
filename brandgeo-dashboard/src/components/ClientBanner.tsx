/**
 * ClientBanner.tsx — dismissible in-dashboard notices for the active client
 * (plan grants, plan changes, expired trials). Reads client_notifications via
 * the RLS'd anon client (the owning client + admins can see them; the client
 * can also dismiss its own). Rendered at the top of the main content area in
 * Layout, but shown on Overview and Account only, and only the newest notice:
 * each one replaces the last, so dismissing it closes the older ones with it.
 * The rules live in lib/planNotices.ts.
 */
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { X, Sparkles, Gift, AlertTriangle } from 'lucide-react'
import { supabase, isDemoMode } from '../lib/supabase'
import { useClient } from '../lib/clientContext'
import { PLAN_NOTICE_KINDS, currentPlanNotice, noticeLinkIsUseful, showsPlanNotice } from '../lib/planNotices'
import type { ClientNotification } from '../types'

const ICON: Record<string, typeof Gift> = {
  plan_grant: Gift,
  plan_change: Sparkles,
  trial_expired: AlertTriangle,
}

export default function ClientBanner() {
  const { activeClientId } = useClient()
  const { pathname } = useLocation()
  const [notice, setNotice] = useState<ClientNotification | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setNotice(null)
    setFailed(false)
    if (!activeClientId || isDemoMode) return
    // A slow answer for the previous client must not land on this one.
    let cancelled = false
    supabase
      .from('client_notifications')
      .select('*')
      .eq('client_id', activeClientId)
      .in('kind', [...PLAN_NOTICE_KINDS])
      .is('dismissed_at', null)
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data }) => {
        if (!cancelled) setNotice(currentPlanNotice((data as ClientNotification[] | null) ?? []))
      })
    return () => { cancelled = true }
  }, [activeClientId])

  const dismiss = async (n: ClientNotification) => {
    setNotice(null)  // optimistic
    setFailed(false)
    const { error } = await supabase
      .from('client_notifications')
      .update({ dismissed_at: new Date().toISOString() })
      .eq('client_id', n.client_id)
      .in('kind', [...PLAN_NOTICE_KINDS])
      .is('dismissed_at', null)
      .lte('created_at', n.created_at)
    // Not saved: bring it back now rather than on the next visit.
    if (error) { setNotice(n); setFailed(true) }
  }

  // The client check covers a switch made while a dismissal was still saving.
  if (!notice || notice.client_id !== activeClientId || !showsPlanNotice(pathname)) return null

  const Icon = ICON[notice.kind] ?? Sparkles
  const warn = notice.kind === 'trial_expired'
  return (
    <div className="px-4 sm:px-6 md:px-10 pt-4">
      <div
        className={`relative rounded-xl border p-4 pr-14 flex items-start gap-3 ${
          warn ? 'bg-warn-tint border-warn/30' : 'bg-accent-tint border-accent-ink/40'
        }`}
      >
        <Icon size={18} className={`${warn ? 'text-warn' : 'text-accent-ink'} shrink-0 mt-0.5`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{notice.title}</p>
          <p className="text-sm text-ink-2 mt-0.5">{notice.body}</p>
          {notice.cta_url && noticeLinkIsUseful(notice.cta_url, window.location.origin) && (
            <a href={notice.cta_url} className="inline-block mt-2 text-sm font-medium text-accent-ink hover:underline">
              {notice.cta_label ?? 'Open'} →
            </a>
          )}
          {failed && <p role="alert" className="text-sm text-ink-2 mt-2">This notice could not be dismissed. Try again.</p>}
        </div>
        <button
          type="button"
          onClick={() => dismiss(notice)}
          aria-label="Dismiss notice"
          className="absolute top-1 right-1 inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-2 hover:text-ink hover:bg-dark-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
