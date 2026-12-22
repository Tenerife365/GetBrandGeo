/**
 * WalletConfirm: the price of a run, asked before any money is spent. Opened by
 * CollectionProvider, so every button that starts a run goes through it.
 * copy: pending bg-copy (every string below)
 */
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Button } from './ui'
import { ENGINE_META } from '../lib/planConfig'
import { checksLabel, formatCents, type WalletQuote } from '../lib/wallet'

export default function WalletConfirm({ quote, onAnswer }: { quote: WalletQuote; onAnswer: (yes: boolean) => void }) {
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    // On the dialog, not on the button that pays: a second Enter must not spend.
    panelRef.current?.focus()
    return () => { if (before && document.contains(before)) before.focus() }
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onAnswer(false); return }
    if (e.key !== 'Tab') return
    const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])
    const first = nodes[0], last = nodes[nodes.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) { e.preventDefault(); last?.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus() }
  }

  const short = quote.cents > quote.balance_cents
  const names = (ids?: string[]) => (ids ?? []).map(id => ENGINE_META[id as keyof typeof ENGINE_META]?.label ?? id).join(', ')
  const row = 'flex items-baseline justify-between gap-4 text-body'

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" onKeyDown={onKeyDown}>
      <div className="scrim absolute inset-0" onClick={() => onAnswer(false)} aria-hidden="true" />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="wallet-confirm-title" aria-describedby="wallet-confirm-text" tabIndex={-1}
        className="relative outline-none w-full max-w-sm rounded-card border border-line bg-surface-2 p-5 shadow-raised">
        <h2 id="wallet-confirm-title" className="m-0 text-heading text-ink">{`Run ${checksLabel(quote.checks)}?`}</h2>
        <div id="wallet-confirm-text">
        <p className="m-0 mt-2 text-body text-ink-2">
          {`${quote.prompts ?? 0} prompt${quote.prompts === 1 ? '' : 's'} on ${names(quote.engines)}.`}
        </p>
        {!!quote.paused?.length && (
          <p className="m-0 mt-2 text-meta text-ink-3">{`${names(quote.paused)}: temporarily paused, so not asked and not charged.`}</p>
        )}
        <dl className="m-0 mt-4 space-y-1.5 border-t border-line pt-4">
          <div className={row}><dt className="text-ink-2">{`${checksLabel(quote.checks)} at ${formatCents(quote.unit_price_cents)}`}</dt><dd className="m-0 font-semibold tabular-nums text-ink">{formatCents(quote.cents)}</dd></div>
          <div className={row}><dt className="text-ink-2">Your balance</dt><dd className="m-0 tabular-nums text-ink">{formatCents(quote.balance_cents)}</dd></div>
          {!short && <div className={row}><dt className="text-ink-2">Left after this run</dt><dd className="m-0 tabular-nums text-ink">{formatCents(quote.balance_cents - quote.cents)}</dd></div>}
        </dl>
        <p className={`m-0 mt-3 text-meta ${short ? 'text-warn' : 'text-ink-3'}`}>
          {short
            ? `You need ${formatCents(quote.cents - quote.balance_cents)} more for this run. Pick fewer engines, or add to your balance in Account.`
            : 'A check that gets no answer is given back to your balance.'}
        </p>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => onAnswer(false)}>{short ? 'Close' : 'Cancel'}</Button>
          {short && <Button variant="primary" onClick={() => { onAnswer(false); window.location.assign('/account') }}>Go to balance</Button>}
          {!short && <Button variant="primary" onClick={() => onAnswer(true)}>{`Run ${checksLabel(quote.checks)} · ${formatCents(quote.cents)}`}</Button>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
