/**
 * GscConnectCard: connection state and the two connect steps. Admin acts,
 * viewer reads. Full card when not connected; notices for pending, delayed and
 * access lost; nothing when active and healthy. DisconnectButton lives here too
 * (the page puts it in the header).
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Check, Copy } from 'lucide-react'
import { Button, Card, Combobox, Notice, type ComboboxOption } from '../ui'
import { fmtDate, gscPost, connectErrorSlot, type GscConnection } from '../../lib/googleAiTypes'
import { FIXTURE_PROPERTIES } from '../../lib/googleAiFixture'
import { isDemoMode } from '../../lib/supabase'

// copy: google-ai-reality-2026-12-16.md 2.8 and 2.9
const ERR: Record<string, string> = {
  invalid_property: 'That property could not be read. Pick one from the list.',
  property_domain_mismatch: "This property is for a different domain than this client's website. Check you picked the right one, or tick the box to connect anyway.",
  property_not_shared: 'The email above does not have access to that property yet. Add it as a Restricted user in Search Console, wait a minute, then press Connect.',
  already_connected: 'This client already has a connected property. Disconnect it first to connect a different one.',
  plan_required: 'Google AI Reality is part of Growth and above. Upgrade in Account to connect.',
  not_configured: 'Google connections are not switched on for this account yet. Contact BrandGEO support and we will finish setup.',
  google: 'Google did not answer. This is not caused by your setup. Wait a minute and press Connect again.',
  connect_failed: 'The connection did not complete and nothing was saved. Press Connect again. If it fails twice, contact support.',
}

function EmailRow({ email }: { email: string | null }) {
  const [copied, setCopied] = useState(false)
  if (!email) return null
  const copy = async () => {
    try { await navigator.clipboard.writeText(email) } catch { /* clipboard may be blocked; the text stays selectable */ }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <code className="min-w-0 break-all rounded-control bg-surface-2 px-2 py-1 text-meta text-ink">{email}</code>
      <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy email'}</Button>
      <span className="sr-only" aria-live="polite">{copied ? 'Copied' : ''}</span>
    </div>
  )
}

export function DisconnectButton({ clientId, property, onDone }: { clientId: number; property: string; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (open) cancelRef.current?.focus() }, [open])
  const go = async () => {
    setBusy(true)
    if (!isDemoMode) await gscPost('gsc-connect', { action: 'disconnect', client_id: clientId })
    setBusy(false); setOpen(false); onDone()
  }
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>Disconnect</Button>
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
          <div className="scrim absolute inset-0" onClick={() => setOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-labelledby="gar-disc-title" className="relative w-full max-w-[420px] rounded-card border border-line bg-surface-2 p-5 shadow-raised">
            <h3 id="gar-disc-title" className="m-0 text-body text-ink">{`Disconnect ${property}? Your saved history is kept. You can connect again at any time.`}</h3>
            <div className="mt-4 flex justify-end gap-2">
              <button ref={cancelRef} type="button" onClick={() => setOpen(false)} className="inline-flex h-10 items-center rounded-control px-3.5 text-body text-ink-2 hover:bg-surface-3 max-md:min-h-[44px]">Cancel</button>
              <Button variant="danger" loading={busy} onClick={go}>Disconnect</Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

export default function GscConnectCard({ clientId, isAdmin, connection, serviceAccountEmail, onChanged, firstSyncLong = false, justDisconnected = false }: {
  clientId: number
  isAdmin: boolean
  connection: GscConnection | null
  serviceAccountEmail: string | null
  onChanged: () => void
  firstSyncLong?: boolean
  justDisconnected?: boolean
}) {
  const [props, setProps] = useState<string[] | null>(null)
  const [property, setProperty] = useState<string | null>(null)
  const [override, setOverride] = useState(false)
  const [errCode, setErrCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [retryNote, setRetryNote] = useState(false)

  const status = connection?.status
  const notConnected = !connection || status === 'revoked'

  useEffect(() => {
    if (!notConnected || !isAdmin) return
    if (isDemoMode) { setProps(FIXTURE_PROPERTIES); return }
    let live = true
    gscPost<{ properties: { siteUrl: string }[] }>('gsc-connect', { action: 'list_properties', client_id: clientId }).then(r => {
      if (live) setProps(r.data?.properties?.map(p => p.siteUrl) ?? [])
    })
    return () => { live = false }
  }, [notConnected, isAdmin, clientId])

  const connect = async () => {
    if (!property) return
    setBusy(true); setErrCode(null)
    if (isDemoMode) { setBusy(false); onChanged(); return }
    const r = await gscPost('gsc-connect', { action: 'connect', client_id: clientId, property, ...(override ? { override_domain_check: true } : {}) })
    setBusy(false)
    if (r.status === 200) onChanged()
    else setErrCode(connectErrorSlot(r.status, r.error))
  }
  const retry = async () => {
    setBusy(true); setRetryNote(false)
    const r = isDemoMode ? { status: 200 } : await gscPost('gsc-connect', { action: 'retry', client_id: clientId })
    setBusy(false)
    if (r.status === 409) setRetryNote(true)
    else onChanged()
  }

  if (notConnected) {
    const options: ComboboxOption[] = (props ?? []).map(p => ({ value: p, label: p }))
    return (
      <Card>
        {justDisconnected && <p className="m-0 mb-3 text-body text-ink-2" aria-live="polite">Disconnected. Your saved history is kept.</p>}
        {status === 'revoked' && !justDisconnected && (
          <p className="m-0 mb-3 text-body text-ink-2">
            {isAdmin ? 'This connection was disconnected. Your saved history is kept. Connect again to resume syncing.' : 'This connection was disconnected. Your saved history is kept. Ask an admin to connect again.'}
          </p>
        )}
        <h2 className="m-0 text-heading text-ink">{isAdmin || status !== 'revoked' ? 'Connect Google Search Console' : 'Google Search Console'}</h2>
        {!connection && (
          <p className="m-0 mt-1 max-w-[72ch] text-body text-ink-2">Google AI Reality reads the numbers Google already reports for your site. Setup takes two steps and about two minutes.</p>
        )}
        <p className="m-0 mt-4 text-body text-ink">Step 1. In Search Console, open Settings, then Users and permissions, and add this email as a Restricted user:</p>
        <EmailRow email={serviceAccountEmail} />
        {isAdmin ? (
          <div className="mt-5">
            <p className="m-0 text-body text-ink">Step 2. Pick the property you shared, then connect.</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1 sm:max-w-[420px]">
                <Combobox options={options} value={property} onChange={setProperty} ariaLabel="Search Console property" placeholder="Search Console property" />
              </div>
              <Button variant="primary" loading={busy} disabled={!property} onClick={connect}>Connect</Button>
            </div>
            {errCode === 'property_domain_mismatch' && (
              <label className="mt-3 flex items-start gap-3 text-body text-ink">
                <input type="checkbox" checked={override} onChange={e => setOverride(e.target.checked)} className="mt-1 h-4 w-4 accent-[rgb(var(--accent-strong))]" />
                <span>Connect even if the domain differs from this client&apos;s website</span>
              </label>
            )}
            {errCode && (
              <p role="alert" className="m-0 mt-3 text-body text-neg">
                {ERR[errCode] ?? ERR.connect_failed}
                {errCode === 'plan_required' && <> <Link to="/account" className="underline underline-offset-2">Account</Link></>}
              </p>
            )}
          </div>
        ) : (
          <p className="m-0 mt-4 text-body text-ink-2">Google AI Reality is not connected yet. Ask an admin on your account to finish the two steps above.</p>
        )}
      </Card>
    )
  }

  if (status === 'pending' || (status === 'active' && !connection!.synced_through)) {
    return (
      <Notice tone="accent" title={
        firstSyncLong
          ? (isAdmin
            ? 'The first sync is taking longer than expected. Reload in a while. If it still shows no data tomorrow, disconnect and connect again.'
            : 'The first sync is taking longer than expected. Reload in a while, or ask an admin to check the connection.')
          : `Connected to ${connection!.property}. The first sync is running and can take several minutes. This page fills in when it finishes.`
      } />
    )
  }

  if (status === 'error') {
    return (
      <div className="space-y-3">
        <Notice
          tone="neg"
          title={isAdmin
            ? `BrandGEO can no longer read ${connection!.property}. Share it again with the email above as a Restricted user, then press Retry. Your earlier data stays.`
            : 'BrandGEO can no longer read this property. Ask an admin to share it again with the email above and press Retry. Your earlier data stays.'}
          action={isAdmin ? <Button variant="secondary" loading={busy} onClick={retry}>Retry</Button> : undefined}
        >
          {retryNote && 'Nothing to retry. The connection is working.'}
        </Notice>
        <div><EmailRow email={serviceAccountEmail} /></div>
      </div>
    )
  }

  if (connection!.last_error) {
    return <Notice tone="warn" title={`Google is slow to answer. Sync resumes by itself. Showing data through ${fmtDate(connection!.synced_through)}.`} />
  }
  return null
}
