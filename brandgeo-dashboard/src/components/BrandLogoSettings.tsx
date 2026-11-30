/**
 * BrandLogoSettings: the "Brand logo" card on Account. Re-detect the logo from
 * the brand's website, paste a link to an image, or upload one.
 *
 * Server: netlify/functions/client-logo.js. Who may change it: anyone who can
 * open the brand (admin, the brand's own viewer, an agency login); the server
 * checks access, this card only hides nothing. Admins also get a batch action
 * that looks up every client never checked.
 *
 * Demo mode has no backend: changes apply to the page only and say so.
 * copy: pending bg-copy (every visible string in this file)
 */
import { useEffect, useRef, useState } from 'react'
import { Loader2, RefreshCw, Upload, Link2, Wand2 } from 'lucide-react'
import { supabase, isDemoMode } from '../lib/supabase'
import type { Client } from '../lib/clientContext'
import BrandLogo from './BrandLogo'

const MAX_UPLOAD_BYTES = 512 * 1024
const UPLOAD_TYPES = ['image/png', 'image/jpeg', 'image/webp']

type LogoPatch = Pick<Client, 'logo_url' | 'logo_source' | 'logo_checked_at'>
type Msg = { ok: boolean; text: string } | null

async function callLogo(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token ?? ''
  const res = await fetch('/.netlify/functions/client-logo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({})) as Record<string, unknown>
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Something went wrong. Try again.')
  return data
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result || ''))
    r.onerror = () => reject(new Error('Could not read the file.'))
    r.readAsDataURL(file)
  })
}

function sourceLine(source: string | null | undefined, checkedAt: string | null | undefined, hasWebsite: boolean): string {
  if (source === 'upload') return 'Uploaded image.'
  if (source === 'manual') return 'Image from a link.'
  if (source === 'auto') return 'Found on your website.'
  if (checkedAt) return hasWebsite ? 'No logo was found on your website. Upload one or add a link.' : 'Add a website or upload a logo.'
  return hasWebsite ? 'Shown from your website icon.' : 'No website on file. Upload a logo or add a link.'
}

export default function BrandLogoSettings({
  clientId, name, website, logoUrl, logoSource, logoCheckedAt, isAdmin, onChange, onBatchDone,
}: {
  clientId: number
  name: string
  website: string | null
  logoUrl: string | null
  logoSource: string | null
  logoCheckedAt: string | null
  isAdmin: boolean
  /** Always told which client the patch belongs to: a reply may land after a switch. */
  onChange: (clientId: number, patch: LogoPatch) => void
  onBatchDone?: () => void
}) {
  const [busy, setBusy] = useState<null | 'detect' | 'url' | 'upload' | 'batch'>(null)
  const [msg, setMsg] = useState<Msg>(null)
  const [url, setUrl] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const autoTried = useRef<number | null>(null)
  const hasWebsite = !!(website && website.trim())

  useEffect(() => { setMsg(null); setUrl('') }, [clientId])

  const apply = (cid: number, data: Record<string, unknown>) => {
    onChange(cid, {
      logo_url: (data.logo_url as string | null) ?? null,
      logo_source: (data.logo_source as LogoPatch['logo_source']) ?? null,
      logo_checked_at: (data.logo_checked_at as string | null) ?? null,
    })
  }

  // First visit for a brand never checked: look once, quietly. The server
  // keeps a logo set by hand, so this can only fill a gap.
  useEffect(() => {
    if (isDemoMode || !hasWebsite || logoCheckedAt || logoSource) return
    if (autoTried.current === clientId) return
    autoTried.current = clientId
    const cid = clientId
    callLogo({ action: 'detect', client_id: cid }).then(d => apply(cid, d)).catch(() => { /* quiet: the favicon fallback still shows */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, hasWebsite, logoCheckedAt, logoSource])

  const redetect = async () => {
    setMsg(null)
    if (isDemoMode) {
      onChange(clientId, { logo_url: null, logo_source: null, logo_checked_at: null })
      setMsg({ ok: true, text: 'Demo: back to the website icon. Nothing was saved.' })
      return
    }
    setBusy('detect')
    try {
      const data = await callLogo({ action: 'detect', client_id: clientId, force: true })
      apply(clientId, data)
      setMsg(data.logo_url
        ? { ok: true, text: 'Logo found on your website.' }
        : { ok: false, text: 'No logo was found on your website. Upload one or add a link.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally { setBusy(null) }
  }

  const saveUrl = async () => {
    const value = url.trim()
    setMsg(null)
    if (!/^https:\/\/\S+$/i.test(value)) { setMsg({ ok: false, text: 'Paste a full https:// link to an image.' }); return }
    if (isDemoMode) {
      onChange(clientId, { logo_url: value, logo_source: 'manual', logo_checked_at: new Date().toISOString() })
      setUrl('')
      setMsg({ ok: true, text: 'Demo: logo shown on this page only. Nothing was saved.' })
      return
    }
    setBusy('url')
    try {
      apply(clientId, await callLogo({ action: 'set_url', client_id: clientId, url: value }))
      setUrl('')
      setMsg({ ok: true, text: 'Logo saved.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally { setBusy(null) }
  }

  const onFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = ''
    if (!file) return
    setMsg(null)
    if (!UPLOAD_TYPES.includes(file.type)) { setMsg({ ok: false, text: 'Use a PNG, JPEG or WebP image.' }); return }
    if (file.size > MAX_UPLOAD_BYTES) { setMsg({ ok: false, text: 'The image must be 512 KB or smaller.' }); return }
    setBusy('upload')
    try {
      const dataUrl = await readAsDataUrl(file)
      if (isDemoMode) {
        onChange(clientId, { logo_url: dataUrl, logo_source: 'upload', logo_checked_at: new Date().toISOString() })
        setMsg({ ok: true, text: 'Demo: logo shown on this page only. Nothing was saved.' })
        return
      }
      apply(clientId, await callLogo({ action: 'upload', client_id: clientId, content_type: file.type, data_base64: dataUrl.replace(/^data:[^,]*,/, '') }))
      setMsg({ ok: true, text: 'Logo uploaded.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally { setBusy(null) }
  }

  const batch = async () => {
    setMsg(null)
    setBusy('batch')
    let processed = 0, found = 0
    try {
      for (let round = 0; round < 20; round++) {
        const data = await callLogo({ action: 'detect_missing' })
        const results = Array.isArray(data.results) ? data.results as { found?: boolean }[] : []
        processed += results.length
        found += results.filter(r => r.found).length
        if (!data.remaining || results.length === 0) break
      }
      setMsg({ ok: true, text: processed ? `Checked ${processed} clients, found ${found} logos.` : 'Every client with a website has been checked.' })
      if (processed) onBatchDone?.()
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally { setBusy(null) }
  }

  const btn = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium bg-dark-700 border border-dark-600 text-slate-200 hover:border-brand-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
  const inputCls = 'flex-1 min-w-0 bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500'

  return (
    <div className="bg-dark-800 rounded-xl p-6 mb-6">
      <h2 className="text-sm font-semibold text-slate-300 mb-4">Brand logo</h2>
      <div className="flex items-start gap-4">
        <BrandLogo name={name} website={website} logoUrl={logoUrl} sizeClass="w-16 h-16" roundedClass="rounded-2xl" textClass="text-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-300">{sourceLine(logoSource, logoCheckedAt, hasWebsite)}</p>
          <p className="text-xs text-slate-500 mt-1">Shown in the sidebar and the brand switcher. PNG, JPEG or WebP, up to 512 KB. A square image works best.</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" className={btn} onClick={redetect} disabled={!!busy || (!hasWebsite && !isDemoMode)}
              title={hasWebsite ? undefined : 'Add a website first'}>
              {busy === 'detect' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Re-detect from website
            </button>
            <button type="button" className={btn} onClick={() => fileRef.current?.click()} disabled={!!busy}>
              {busy === 'upload' ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Upload image
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
              aria-label="Upload a logo image" onChange={e => onFile(e.target.files?.[0])} />
          </div>
          <form className="flex gap-2 mt-3" onSubmit={e => { e.preventDefault(); saveUrl() }}>
            <label className="sr-only" htmlFor="logo-url-input">Link to a logo image</label>
            <input id="logo-url-input" className={inputCls} type="url" inputMode="url" placeholder="https://example.com/logo.png"
              value={url} onChange={e => setUrl(e.target.value)} maxLength={1000} />
            <button type="submit" className={btn} disabled={!!busy || !url.trim()}>
              {busy === 'url' ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />} Use link
            </button>
          </form>
          <p aria-live="polite" className={`text-xs mt-3 min-h-[1rem] ${msg ? (msg.ok ? 'text-emerald-400' : 'text-amber-400') : ''}`}>{msg?.text ?? ''}</p>
          {isAdmin && !isDemoMode && (
            <div className="mt-3 pt-3 border-t border-dark-600">
              <button type="button" className={btn} onClick={batch} disabled={!!busy}>
                {busy === 'batch' ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />} Find missing logos for all clients
              </button>
              <p className="text-xs text-slate-500 mt-1">Admin only. Looks up every client with a website that was never checked. Logos set by hand are kept.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
