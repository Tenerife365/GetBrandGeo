/**
 * WalletTopUp: pick an amount, accept the terms, pay on Stripe's page. Shown only
 * when the server says adding money is open and this login may do it.
 * Also finishes the return from Stripe (?topup=<session> or ?topup=cancelled).
 * copy: pending bg-copy (every string below)
 */
import { useEffect, useRef, useState } from 'react'
import { Button, cx } from './ui'
import { formatCents, walletCheckout, type TopUpInfo } from '../lib/wallet'

type Note = { tone: 'ok' | 'info' | 'bad'; text: string }

/** The return address is read once and cleaned, so a reload does not repeat it. */
function takeReturn(): string | null {
  const url = new URL(window.location.href)
  const value = url.searchParams.get('topup')
  if (value) {
    url.searchParams.delete('topup')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }
  return value
}

export default function WalletTopUp({ clientId, unitPriceCents, onCredited }: { clientId: number; unitPriceCents: number; onCredited: () => void }) {
  const [info, setInfo] = useState<TopUpInfo | null>(null)
  const [pack, setPack] = useState('p50')
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note | null>(null)
  const returned = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    setInfo(null)
    void walletCheckout<TopUpInfo>(clientId, { action: 'status' }).then(r => { if (!cancelled && r.ok) setInfo(r.data) })
    return () => { cancelled = true }
  }, [clientId])

  useEffect(() => {
    if (returned.current === undefined) returned.current = takeReturn()
    const session = returned.current
    if (!session) return
    if (session === 'cancelled') { setNote({ tone: 'info', text: 'Payment cancelled. Nothing was charged.' }); return }
    let cancelled = false
    void (async () => {
      setNote({ tone: 'info', text: 'Confirming your payment...' })
      let waiting = false
      for (let i = 0; i < 6 && !cancelled; i++) {
        const r = await walletCheckout<{ credited?: boolean; reason?: string }>(clientId, { action: 'confirm', session_id: session })
        if (cancelled) return
        if (r.ok && r.data.credited) { returned.current = null; setNote({ tone: 'ok', text: 'Payment received. Your balance is updated.' }); onCredited(); return }
        waiting = r.ok && r.data.reason === 'not_paid_yet'
        await new Promise(done => setTimeout(done, 2500))
      }
      if (!cancelled) setNote(waiting
        ? { tone: 'info', text: 'Your payment is still being confirmed by your bank. Your balance updates by itself once it is.' }
        : { tone: 'bad', text: 'We could not show your payment here yet. If you paid, it is safe and your balance updates by itself. Not there in an hour? Write to support@getbrandgeo.com.' })
    })()
    return () => { cancelled = true }
  }, [clientId, onCredited])

  // Back from Stripe's page with the browser's Back button: the form works again.
  useEffect(() => {
    const unlock = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false) }
    window.addEventListener('pageshow', unlock)
    return () => window.removeEventListener('pageshow', unlock)
  }, [])

  const pay = async () => {
    if (!info) return
    setBusy(true); setNote(null)
    const r = await walletCheckout<{ url?: string }>(clientId, { action: 'create', pack, accepted, accepted_version: info.terms_version })
    if (r.ok && r.data.url) { window.location.assign(r.data.url); return }   // stays busy until the page changes
    setBusy(false)
    setNote({ tone: 'bad', text: r.error ?? 'Could not open the payment page. Nothing was charged. Try again.' })
  }

  const chosen = info?.packs.find(p => p.id === pack)
  return (
    <>
      <p role="status" className={cx('m-0 text-body', note && 'mt-4', note?.tone === 'ok' ? 'text-pos-ink' : note?.tone === 'bad' ? 'text-neg' : 'text-ink-2')}>{note?.text}</p>
      {info?.open && info.can_top_up && (
        <fieldset className="m-0 mt-5 min-w-0 border-0 p-0" disabled={busy}>
          <legend className="p-0 text-body font-semibold text-ink">Add money</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {info.packs.map(p => (
              <label key={p.id} className={cx('relative flex min-h-[64px] cursor-pointer flex-col justify-center rounded-control border px-3 py-2 focus-within:ring-2 focus-within:ring-accent',
                pack === p.id ? 'border-accent bg-surface-3' : 'border-edge bg-surface-2 hover:bg-surface-3')}>
                <input type="radio" name="wallet-pack" value={p.id} checked={pack === p.id} onChange={() => setPack(p.id)} className="sr-only" />
                <span className="text-body font-semibold tabular-nums text-ink">{formatCents(p.paid_cents).replace('.00', '')}</span>
                <span className="text-meta text-ink-3">{p.bonus_cents > 0 ? `+ ${formatCents(p.bonus_cents).replace('.00', '')} extra` : `${Math.floor(p.paid_cents / unitPriceCents)} checks`}</span>
              </label>
            ))}
          </div>
          {chosen && (
            <p className="m-0 mt-2 text-meta text-ink-3">
              {`You get ${formatCents(chosen.paid_cents + chosen.bonus_cents)} of balance, ${Math.floor((chosen.paid_cents + chosen.bonus_cents) / unitPriceCents)} checks. VAT is added on the payment page.`}
            </p>
          )}
          <label className="mt-3 flex items-start gap-2 text-body text-ink-2">
            <input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} className="mt-1" />
            <span>I accept the <a href={info.terms_url} target="_blank" rel="noopener noreferrer" className="text-accent-ink underline underline-offset-2">terms</a>.</span>
          </label>
          <Button variant="primary" className="mt-3" loading={busy} disabled={!accepted || !chosen} onClick={() => { void pay() }}>
            {chosen ? `Pay ${formatCents(chosen.paid_cents).replace('.00', '')} plus VAT` : 'Pay'}
          </Button>
        </fieldset>
      )}
    </>
  )
}
