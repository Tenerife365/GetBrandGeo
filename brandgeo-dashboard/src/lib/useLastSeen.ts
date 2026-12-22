import { useEffect } from 'react'
import { supabase } from './supabase'

const EVERY_MS = 120_000
const GAP_MS = 60_000
let last = 0

function touch() {
  if (Date.now() - last < GAP_MS) return
  last = Date.now()
  // Only used to decide whether an email is needed, so a failure is ignored.
  supabase.rpc('touch_last_seen').then(() => {}, () => {})
}

/**
 * Records that the signed-in person has the dashboard open, so that
 * activation-emails.js never tells someone who is here to come back.
 */
export function useLastSeen(active: boolean) {
  useEffect(() => {
    if (!active) return
    const whenVisible = () => { if (document.visibilityState === 'visible') touch() }
    whenVisible()
    const timer = window.setInterval(whenVisible, EVERY_MS)
    document.addEventListener('visibilitychange', touch)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', touch)
    }
  }, [active])
}
