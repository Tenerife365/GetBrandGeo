/**
 * TopUpNudge: one quiet, dismissible top-up message under the score.
 *
 * Nothing is fetched for a price plan, an admin or the demo. The server says
 * first whether top-ups are open and whether this person may pay, and only then
 * is the balance read, so it shows nothing at all while top-ups are closed.
 * Rules and words: lib/topUpMoments.ts.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Wallet, X } from 'lucide-react'
import { isDemoMode } from '../../lib/supabase'
import { useClient } from '../../lib/clientContext'
import { useCollection } from '../../lib/collectionContext'
import { isWalletPlan } from '../../lib/planConfig'
import { fetchWalletQuote, walletCheckout, type TopUpInfo } from '../../lib/wallet'
import {
  isDismissed, keepDismissals, readDismissals, topUpMoment, writeDismissals, type TopUpMoment,
} from '../../lib/topUpMoments'
import { Card, buttonClasses } from '../ui'

interface Shown { clientId: number; balance: number; moment: TopUpMoment }

export default function TopUpNudge({ hasScore }: { hasScore: boolean }) {
  const { activeClientId, activeClient, isRealAdmin } = useClient()
  const { collecting, lastBlockReason } = useCollection()
  const [shown, setShown] = useState<Shown | null>(null)
  const plan = activeClient?.plan
  const asks = hasScore && !collecting && !isRealAdmin && !isDemoMode && !!activeClientId && isWalletPlan(plan)

  // Asked again when a run ends, because that run spent some of the balance.
  useEffect(() => {
    setShown(null)
    if (!asks || !activeClientId) return
    let cancelled = false
    void (async () => {
      const status = await walletCheckout<TopUpInfo>(activeClientId, { action: 'status' })
      if (cancelled || !status.ok || !status.data.open || !status.data.can_top_up) return
      const amounts = (status.data.packs ?? []).map(p => p.paid_cents)
      if (amounts.length === 0) return
      const q = await fetchWalletQuote(activeClientId).catch(() => null)
      if (cancelled || !q || !('quote' in q)) return
      const balance = q.quote.balance_cents
      const before = readDismissals(activeClientId)
      const kept = keepDismissals(before, balance)
      if (kept.length !== before.length) writeDismissals(activeClientId, kept)
      const moment = topUpMoment({ plan, hasScore: true, quote: q.quote, fromCents: Math.min(...amounts) })
      if (moment && !isDismissed(kept, moment.id)) setShown({ clientId: activeClientId, balance, moment })
    })()
    return () => { cancelled = true }
  }, [asks, activeClientId, plan])

  // A refused run already says what to do about the balance.
  if (!shown || shown.clientId !== activeClientId || lastBlockReason) return null
  const { moment, balance, clientId } = shown

  const dismiss = () => {
    writeDismissals(clientId, [...readDismissals(clientId).filter(d => d.id !== moment.id), { id: moment.id, balance }])
    setShown(null)
  }

  return (
    <Card pad="standard" role="region" aria-labelledby="topup-nudge-h" className="relative flex items-start gap-3 pr-14">
      <Wallet size={18} className="mt-0.5 shrink-0 text-accent-ink" aria-hidden="true" />
      <div className="min-w-0">
        <h2 id="topup-nudge-h" className="m-0 text-body font-semibold text-ink">{moment.title}</h2>
        <p className="m-0 mt-1 text-body text-ink-2">{moment.body}</p>
        <Link to="/account" className={`${buttonClasses('secondary', 'sm')} mt-3`}>Top up in Account</Link>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss top-up message"
        className="absolute right-1 top-1 inline-flex h-11 w-11 items-center justify-center rounded-control text-ink-3 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </Card>
  )
}
