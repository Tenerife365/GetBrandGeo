/**
 * useScheduledRetries: engine -> when the next follow-up check of this brand is
 * planned. Follow-ups are collection_jobs rows with client_config.retry, written
 * by collection-worker-background.js. A failed read shows nothing: the pages
 * then say "Temporarily degraded" or "Paused", which is still true.
 */
import { useEffect, useState } from 'react'
import { supabase, isDemoMode } from './supabase'

const NONE: ReadonlyMap<string, string> = new Map()

/** Earliest planned time per engine. Pure, tested in tests/engine_notice.test.js. */
export function earliestByEngine(rows: ReadonlyArray<{ engines: string[] | null; scheduled_for: string }>): Map<string, string> {
  const out = new Map<string, string>()
  for (const r of rows) {
    for (const e of r.engines ?? []) {
      const had = out.get(e)
      if (!had || r.scheduled_for < had) out.set(e, r.scheduled_for)
    }
  }
  return out
}

export function useScheduledRetries(clientId: number, refreshKey: unknown): ReadonlyMap<string, string> {
  const [state, setState] = useState<{ clientId: number; map: ReadonlyMap<string, string> }>({ clientId: 0, map: NONE })
  useEffect(() => {
    if (isDemoMode || !clientId) return
    let stale = false
    void (async () => {
      const { data, error } = await supabase
        .from('collection_jobs')
        .select('engines, scheduled_for')
        .eq('client_id', clientId)
        .eq('status', 'pending')
        .not('client_config->>retry', 'is', null)
        .order('scheduled_for')
        .limit(500)
      if (stale) return
      if (error) console.error('[Retries] read failed:', error.message)
      setState({ clientId, map: error || !data ? NONE : earliestByEngine(data) })
    })()
    return () => { stale = true }
  }, [clientId, refreshKey])
  return state.clientId === clientId ? state.map : NONE
}
