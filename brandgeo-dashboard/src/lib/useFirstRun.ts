/**
 * useFirstRun: asks first-run.js to give a new account its first questions and
 * first collection, then follows that run. The server decides whether the
 * account is eligible; this hook asks once each time the page opens a client.
 * The questions wait for the customer: nothing is checked before confirm().
 *
 * phase
 *   idle       nothing to show; the page renders its normal state
 *   asking     waiting for the first answer (kept to a skeleton)
 *   preparing  the server is choosing the questions
 *   confirm    the questions are on screen, waiting for the customer
 *   checking   the run is in progress
 *   done       the run ended while this page was open
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { useCollection } from './collectionContext'

export type FirstRunPhase = 'idle' | 'asking' | 'preparing' | 'confirm' | 'checking' | 'done'

/** Where the questions came from, when this visit saw them being chosen. */
export type FirstRunPicked = 'site' | 'guess' | null

/** What the first check of a prepaid account asks and costs. Absent on a plan. */
interface FirstRunPrice { engines?: string[]; checks?: number; cents?: number }

/** The proposed questions, and more to swap in. */
export interface FirstQuestionSet extends FirstRunPrice { questions: string[]; spares: string[]; picked: FirstRunPicked }

interface FirstRunReply extends FirstRunPrice { status?: string; run_id?: number; total_jobs?: number; picked?: 'site' | 'guess'; questions?: string[]; spares?: string[]; error?: string }

/** One call to first-run.js. null when it could not be reached. A 400 carries a sentence for the customer. */
export async function callFirstRun(body: Record<string, unknown>): Promise<{ ok: boolean; refused: string | null; reply: FirstRunReply | null } | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/.netlify/functions/first-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: JSON.stringify(body),
    })
    const reply = await res.json().catch(() => null) as FirstRunReply | null
    return { ok: res.ok, refused: res.status === 400 ? reply?.error ?? null : null, reply }
  } catch {
    return null
  }
}

/** The first check on free credit asks two engines (WALLET_FIRST_ENGINES in first-run.js). */
export const TRIAL_FIRST_ENGINES = ['chatgpt', 'gemini'] as const

const CONFIRM_FAILED = 'We could not save your questions. Check your connection and try again.'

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
}): { phase: FirstRunPhase; proposal: FirstQuestionSet | null; confirm: (questions: string[], cents?: number) => Promise<string | null> } {
  const { followRun, progress } = useCollection()
  const [state, setState] = useState<{ clientId: number | null; phase: FirstRunPhase; proposal: FirstQuestionSet | null }>({ clientId: null, phase: 'idle', proposal: null })
  const askedFor = useRef<number | null>(null)
  // Each change of client ends the question in flight, so coming back to a
  // client asks again instead of waiting for an answer that was dropped.
  const turn = useRef(0)
  useEffect(() => {
    turn.current++
    askedFor.current = null
    setState({ clientId: null, phase: 'idle', proposal: null })
  }, [clientId])
  const reread = useRef(refresh)
  useEffect(() => { reread.current = refresh })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  // Returns a sentence for the customer when their questions were not taken.
  const ask = useCallback(async (id: number, quiet: boolean, questions?: string[], cents?: number): Promise<string | null> => {
    const mine = turn.current
    const live = () => alive.current && turn.current === mine
    const show = (phase: FirstRunPhase, proposal: FirstQuestionSet | null = null) => { if (live()) setState({ clientId: id, phase, proposal }) }
    // An account that already has prompts keeps its normal page until the
    // server says a run is in progress.
    if (!quiet) show('asking')
    const slow = setTimeout(() => { if (!quiet) show('preparing') }, PREPARING_AFTER_MS)
    try {
      for (let i = 0; i < MAX_ASKS && live(); i++) {
        const sending = i === 0 && questions ? questions : null
        const res = await callFirstRun(sending ? { client_id: id, questions: sending, expected_cents: cents } : { client_id: id })
        if (sending && !res?.ok) return res?.refused ?? CONFIRM_FAILED
        const reply = res?.ok ? res.reply : null
        if (reply?.status === 'confirm' && reply.questions?.length) {
          show('confirm', { questions: reply.questions, spares: reply.spares ?? [], picked: reply.picked ?? null, engines: reply.engines, checks: reply.checks, cents: reply.cents })
          return null
        }
        if (reply?.status === 'in_progress') { await wait(ASK_AGAIN_MS); continue }
        if ((reply?.status === 'started' || reply?.status === 'running') && reply.run_id && live()) {
          clearTimeout(slow)
          show('checking')
          void reread.current()
          await followRun(id, reply.run_id, reply.total_jobs ?? 0)
          // The answers must be on screen before the hero steps aside.
          if (live()) await reread.current()
          show('done')
          return null
        }
        break
      }
      show('idle')
      // Saved, but the check could not start: the page now lists the questions.
      if (questions) void reread.current()
      return null
    } catch {
      show('idle')
      return null
    } finally {
      clearTimeout(slow)
    }
  }, [followRun])

  useEffect(() => {
    if (!wanted || !clientId || askedFor.current === clientId) return
    askedFor.current = clientId
    void ask(clientId, hasPrompts)
  }, [wanted, clientId, hasPrompts, ask])

  const confirm = useCallback((questions: string[], cents?: number) => ask(clientId, true, questions, cents), [ask, clientId])

  // Back on the page while this client's run is already being watched.
  if (wanted && progress?.clientId === clientId && (state.clientId !== clientId || state.phase === 'idle' || state.phase === 'asking')) {
    return { phase: 'checking', proposal: null, confirm }
  }
  if (state.clientId === clientId) return { phase: state.phase, proposal: state.proposal, confirm }
  // Not asked yet: hold the skeleton, so the empty card does not flash first.
  return { phase: wanted && !hasPrompts ? 'asking' : 'idle', proposal: null, confirm }
}
