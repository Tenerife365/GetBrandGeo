/**
 * WalletPanel: the balance and its history on the Account page. Reads through
 * row level security, so it stays empty for anyone outside the account.
 * copy: pending bg-copy (every string below)
 */
import { useCallback, useEffect, useState } from 'react'
import { Button } from './ui'
import WalletTopUp from './WalletTopUp'
import { supabase } from '../lib/supabase'
import { useCollection } from '../lib/collectionContext'
import { useClient } from '../lib/clientContext'
import { formatDate } from '../lib/format'
import { expiryLabel, formatCents, transactionLabel, type CreditExpiry, type WalletTransaction } from '../lib/wallet'

const PAGE = 20

export default function WalletPanel({ clientId }: { clientId: number }) {
  const { lastCompletedAt } = useCollection()
  const { refreshClients } = useClient()
  const [limit, setLimit] = useState(PAGE)
  const [version, setVersion] = useState(0)
  const onCredited = useCallback(() => { setVersion(v => v + 1); void refreshClients(clientId) }, [clientId, refreshClients])
  const [state, setState] = useState<{ clientId: number; failed: boolean; wallet: { balance_cents: number; unit_price_cents: number } | null; rows: WalletTransaction[]; expiry: CreditExpiry | null } | null>(null)

  useEffect(() => { setLimit(PAGE) }, [clientId])
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { data: client, error: cErr } = await supabase.from('clients').select('account_id').eq('id', clientId).maybeSingle()
      const accountId = client?.account_id as number | undefined
      const [w, t, x] = accountId === undefined ? [null, null, null] : await Promise.all([
        supabase.from('wallets').select('balance_cents, unit_price_cents').eq('account_id', accountId).maybeSingle(),
        supabase.from('wallet_transactions').select('id, kind, amount_cents, balance_after, checks, created_at')
          .eq('account_id', accountId).order('id', { ascending: false }).limit(limit + 1),
        // The date is extra: without it the balance still shows.
        supabase.rpc('credit_next_expiry', { p_account_id: accountId }),
      ])
      if (cancelled) return
      setState({ clientId, failed: !!(cErr || w?.error || t?.error), wallet: w?.data ?? null, rows: (t?.data ?? []) as WalletTransaction[], expiry: ((x?.data ?? []) as CreditExpiry[])[0] ?? null })
    })()
    return () => { cancelled = true }
  }, [clientId, limit, lastCompletedAt, version])

  const s = state?.clientId === clientId ? state : null
  if (!s) return <p className="text-body text-ink-3" role="status">Loading your balance...</p>
  if (s.failed) return <p className="text-body text-ink-2" role="alert">We could not load your balance. Reload the page to try again.</p>
  if (!s.wallet) return <p className="text-body text-ink-2">Only someone in this account can see its balance.</p>

  return (
    <div>
      <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
        <div>
          <div className="text-meta text-ink-3">Balance</div>
          <div className="text-title-sm tabular-nums text-ink">{formatCents(s.wallet.balance_cents)}</div>
        </div>
        <p className="m-0 text-body text-ink-2">
          {`Enough for ${Math.max(0, Math.floor(s.wallet.balance_cents / s.wallet.unit_price_cents))} checks at ${formatCents(s.wallet.unit_price_cents)} each. One check is one prompt on one AI engine.`}
        </p>
      </div>
      {s.expiry && <p className="m-0 mt-2 text-meta text-ink-3">{expiryLabel(s.expiry)}</p>}
      <WalletTopUp clientId={clientId} unitPriceCents={s.wallet.unit_price_cents} onCredited={onCredited} />
      <h3 className="m-0 mt-5 text-body font-semibold text-ink">History</h3>
      {s.rows.length === 0 ? <p className="m-0 mt-2 text-body text-ink-3">Nothing yet.</p> : (
        <ul className="m-0 mt-2 list-none divide-y divide-line p-0">
          {s.rows.slice(0, limit).map(t => (
            <li key={t.id} className="flex items-baseline gap-3 py-2 text-body">
              <span className="w-20 shrink-0 text-meta text-ink-3">{formatDate(t.created_at)}</span>
              <span className="min-w-0 flex-1 text-ink-2">{transactionLabel(t)}</span>
              <span className={`tabular-nums ${t.amount_cents > 0 ? 'text-pos-ink' : 'text-ink'}`}>{`${t.amount_cents > 0 ? '+' : ''}${formatCents(t.amount_cents)}`}</span>
              <span className="hidden w-20 text-right text-meta tabular-nums text-ink-3 sm:block"><span className="sr-only">Balance after: </span>{formatCents(t.balance_after)}</span>
            </li>
          ))}
        </ul>
      )}
      {s.rows.length > limit && <Button variant="tertiary" size="sm" className="mt-2" onClick={() => setLimit(l => l + PAGE)}>Show more</Button>}
    </div>
  )
}
