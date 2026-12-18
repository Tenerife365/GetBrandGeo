/**
 * useFirstRun: asks first-run.js to give a new account its first questions and
 * first collection, then follows that run. The server decides whether the
 * account is eligible; this hook only asks once per client and page visit.
 *
 * phase
 *   idle       nothing to show; the page renders its normal state
 *   asking     waiting for the first answer (kept to a skeleton)
 *   preparing  the server is choosing the questions
 *   checking   the run is in progress
 *   done       the run ended while this page was open
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { useCollection } from './collectionContext'

export type FirstRunPhase = 'idle' | 'asking' | 'preparing' | 'checking' | 'done'

interface FirstRunReply { status?: string; run_id?: number; total_jobs?: number }

const PREPARING_AFTER_MS = 1200   // a "no" comes back faster than this
const ASK_AGAIN_MS = 4000
const MAX_ASKS = 10               // another tab holds the claim for 40 s at most

const wait = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) })

export function useFirstRun({ clientId, wanted, hasPrompts, refresh }: {
  clientId: number
  wanted: boolean
  hasPrompts: boolean
  /** Re-reads the page's data: once when the questions exist, once at the end. */
  refresh: () => Promise<unknown>
}): FirstRunPhase {
  const { followRun } = useCollection()
  const [state, setState] = useState<{ clientId: number; phase: FirstRunPhase }>({ clientId, phase: 'idle' })
  const askedFor = useRef<number | null>(null)
  const current = useRef(clientId)
  useEffect(() => { current.current = clientId }, [clientId])
  const reread = useRef(refresh)
  useEffect(() => { reread.current = refresh })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const ask = useCallback(async (id: number, quiet: boolean) => {
    const live = () => alive.current && current.current === id
    const show = (phase: FirstRunPhase) => { if (live()) setState({ clientId: id, phase }) }
    // An account that already has prompts keeps its normal page until the
    // server says a run is in progress.
    if (!quiet) show('asking')
    const slow = setTimeout(() => { if (!quiet) show('preparing') }, PREPARING_AFTER_MS)
    try {
      for (let i = 0; i < MAX_ASKS && live(); i++) {
        const { data: { session } } = await supabase.auth.getSession()
        const res = await fetch('/.netlify/functions/first-run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
          body: JSON.stringify({ client_id: id }),
        }).catch(() => null)
        const reply: FirstRunReply | null = res && res.ok ? await res.json().catch(() => null) : null
        if (reply?.status === 'in_progress') { await wait(ASK_AGAIN_MS); continue }
        if ((reply?.status === 'started' || reply?.status === 'running') && reply.run_id && live()) {
          clearTimeout(slow)
          show('checking')
          void reread.current()
          await followRun(id, reply.run_id, reply.total_jobs ?? 0)
          // The answers must be on screen before the hero steps aside.
          if (live()) await reread.current()
          show('done')
          return
        }
        break
      }
      show('idle')
    } finally {
      clearTimeout(slow)
    }
  }, [followRun])

  useEffect(() => {
    if (!wanted || !clientId || askedFor.current === clientId) return
    askedFor.current = clientId
    void ask(clientId, hasPrompts)
  }, [wanted, clientId, hasPrompts, ask])

  return state.clientId === clientId ? state.phase : 'idle'
}
