/**
 * WebsiteStep: asks a new account for its website before anything else. A paid
 * checkout creates the client from the buyer's email only, so without this step
 * the dashboard would have nothing to check. first-run.js saves the answer once.
 * Not dismissible; someone without a website says so and goes on. The Overview
 * opens the same dialog, then with Cancel, to correct the answer.
 * copy: pending bg-copy (every string below)
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from './ui'
import { isDemoMode, supabase } from '../lib/supabase'
import { useClient } from '../lib/clientContext'
import { needsWebsite } from '../lib/websiteStep'
import { callFirstRun } from '../lib/useFirstRun'

const FIELD = 'mt-1.5 w-full rounded-control border border-edge bg-surface px-3 py-2 text-body max-md:text-[16px] text-ink placeholder:text-ink-3 focus:border-accent read-only:opacity-60'

export default function WebsiteStep() {
  const { activeClient, isRealAdmin } = useClient()
  if (isDemoMode || isRealAdmin || !needsWebsite(activeClient)) return null
  return <WebsiteDialog key={activeClient!.id} clientId={activeClient!.id} />
}

export function WebsiteDialog({ clientId, onClose }: { clientId: number; onClose?: () => void }) {
  const [website, setWebsite] = useState('')
  const [brand, setBrand] = useState('')
  const [busy, setBusy] = useState<'save' | 'none' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const panelRef = useRef<HTMLFormElement>(null)
  const firstRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    // The page behind can be neither clicked nor reached with Tab.
    const app = document.getElementById('root')
    app?.setAttribute('inert', '')
    firstRef.current?.focus()
    return () => { app?.removeAttribute('inert'); if (before && document.contains(before)) before.focus() }
  }, [])

  const fail = (text: string) => { setError(text); firstRef.current?.focus() }
  const send = async (kind: 'save' | 'none') => {
    if (busy) return
    if (kind === 'save' && !website.trim()) { fail('Enter your website address.'); return }
    setBusy(kind)
    setError(null)
    const res = await callFirstRun(kind === 'none' ? { client_id: clientId, no_website: true } : { client_id: clientId, website: website.trim(), brand_name: brand.trim() })
    // A full load, so every page starts from the saved brand.
    if (res?.ok && res.reply?.status === 'saved') { window.location.assign('/'); return }
    setBusy(null)
    fail(res?.refused ?? 'We could not save this. Check your connection and try again.')
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && onClose && !busy) { e.stopPropagation(); onClose(); return }
    if (e.key !== 'Tab') return
    const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('input:not([disabled]), button:not([disabled])') ?? [])
    const first = nodes[0], last = nodes[nodes.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus() }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" onKeyDown={onKeyDown}>
      <div className="scrim absolute inset-0" aria-hidden="true" />
      <form ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="website-step-title" aria-describedby="website-step-text" noValidate
        onSubmit={e => { e.preventDefault(); void send('save') }}
        className="relative w-full max-w-md rounded-card border border-line bg-surface-2 p-5 shadow-raised">
        <h2 id="website-step-title" className="m-0 text-heading text-ink">Which website should we check?</h2>
        <p id="website-step-text" className="m-0 mt-2 text-body text-ink-2">We read it to write the first questions your buyers ask. You confirm them before anything runs.</p>
        <label className="mt-4 block text-meta font-medium text-ink-2">
          Website
          <input ref={firstRef} value={website} onChange={e => { setWebsite(e.target.value); setError(null) }} readOnly={!!busy}
            type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} placeholder="yourcompany.com"
            aria-invalid={!!error} aria-describedby={error ? 'website-step-error' : undefined} className={FIELD} />
        </label>
        <label className="mt-3 block text-meta font-medium text-ink-2">
          Brand name (optional)
          <input value={brand} onChange={e => setBrand(e.target.value)} readOnly={!!busy} maxLength={80} autoComplete="organization" className={FIELD} />
        </label>
        <p id="website-step-error" role="alert" className="m-0 mt-3 text-body text-neg empty:hidden">{error}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button type="submit" variant="primary" loading={busy === 'save'} disabled={!!busy}>Continue</Button>
          {onClose ? <Button variant="ghost" disabled={!!busy} onClick={onClose}>Cancel</Button> : <>
          <Button variant="ghost" loading={busy === 'none'} disabled={!!busy} onClick={() => void send('none')}>I have no website</Button>
          <Button variant="ghost" className="ml-auto" disabled={!!busy} onClick={() => { void supabase.auth.signOut().then(() => window.location.assign('/login')) }}>Sign out</Button>
          </>}
        </div>
      </form>
    </div>,
    document.body,
  )
}
