import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Instagram, Facebook, Linkedin, MapPin, Twitter, Link2, RefreshCw, Send,
  CalendarClock, CheckCircle2, AlertTriangle, Clock, Sparkles, ExternalLink, Plus,
  AtSign, Cloud, Music2, Youtube, Image, MessagesSquare, Ghost, ShieldCheck,
  Pencil, Ban, Zap, Lock,
} from 'lucide-react'
import { supabase, isDemoMode } from '../lib/supabase'
import { useClient } from '../lib/clientContext'
import { hasFeature, getPlanLimits, channelBaseAvailable, channelTier, socialChannelLimit } from '../lib/planConfig'
import { PageTitle } from '../components/Typography'
import FeatureLocked from '../components/FeatureLocked'
import AllowanceMeter from '../components/AllowanceMeter'
import type {
  SocialAccount, SocialMedia, SocialPlatform, SocialPost, SocialPostTarget, SocialTargetStatus,
} from '../types'

// Social Boost (social-boost.js): a GEO-derived post idea + its grounding context.
type BoostIdea = { source: string; title: string; why: string; brief: string; context: string }
const boostLabel = (s: string) =>
  s === 'visibility_gap' ? 'Gap' : s === 'recommendation' ? 'Fix' : s === 'competitor' ? 'Vs' : 'Idea'
const boostBadge = (s: string) =>
  s === 'visibility_gap' ? 'bg-amber-500/15 text-amber-300'
  : s === 'recommendation' ? 'bg-brand-500/15 text-brand-300'
  : s === 'competitor' ? 'bg-cyan-500/15 text-cyan-300'
  : 'bg-slate-600/30 text-slate-300'

// Brand Kit (social-brandkit.js): the real facts + voice the generator writes
// from. Stored in social_profiles.brand_voice. The richer this is, the more
// concrete (and less placeholder-y) the generated posts.
type BrandKit = {
  about: string; tone: string; audience: string; cta: string; logo_url: string
  key_facts: string[]; hashtags: string[]; banned_words: string[]; colors: string[]
}
const EMPTY_KIT: BrandKit = {
  about: '', tone: '', audience: '', cta: '', logo_url: '',
  key_facts: [], hashtags: [], banned_words: [], colors: [],
}
function KitField({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-white mb-1">{label}</label>
      {hint && <p className="text-[11px] text-slate-500 mb-1.5">{hint}</p>}
      {children}
    </div>
  )
}

// ── Platform metadata ────────────────────────────────────────────────────────
// All 13 networks Ayrshare supports (mirrors _publishing.js PLATFORMS + the DB
// check constraints). A client may connect any subset — one account or all of
// them — so nothing here caps that. `focus` marks the four the product leads
// with: they sort first and are always shown, while the rest surface once the
// client actually has that network connected, keeping the UI honest without
// limiting it.
const PLATFORMS: {
  id: SocialPlatform
  label: string
  icon: typeof Instagram
  limit: number
  hint: string
  focus: boolean
}[] = [
  { id: 'instagram', label: 'Instagram',       icon: Instagram, limit: 2200,  hint: 'Needs at least one image or video.', focus: true },
  { id: 'facebook',  label: 'Facebook',        icon: Facebook,  limit: 63206, hint: 'Conversational tone works best.',    focus: true },
  { id: 'linkedin',  label: 'LinkedIn',        icon: Linkedin,  limit: 3000,  hint: '3 to 5 hashtags, professional.',     focus: true },
  { id: 'gbp',       label: 'Google Business', icon: MapPin,    limit: 1500,  hint: 'Include a clear call to action.',    focus: true },
  { id: 'x',         label: 'X',               icon: Twitter,   limit: 280,   hint: 'One idea, at most 1 hashtag.',       focus: false },
  { id: 'threads',   label: 'Threads',         icon: AtSign,    limit: 500,   hint: 'Casual and direct.',                 focus: false },
  { id: 'bluesky',   label: 'Bluesky',         icon: Cloud,     limit: 300,   hint: 'Short and plain.',                   focus: false },
  { id: 'tiktok',    label: 'TikTok',          icon: Music2,    limit: 2200,  hint: 'Caption for a video. Needs media.',  focus: false },
  { id: 'youtube',   label: 'YouTube',         icon: Youtube,   limit: 5000,  hint: 'Video description. Needs media.',    focus: false },
  { id: 'pinterest', label: 'Pinterest',       icon: Image,     limit: 500,   hint: 'Needs an image.',                    focus: false },
  { id: 'reddit',    label: 'Reddit',          icon: MessagesSquare, limit: 10000, hint: 'Community-first, no marketing voice.', focus: false },
  { id: 'telegram',  label: 'Telegram',        icon: Send,      limit: 4096,  hint: 'Broadcast to subscribers.',          focus: false },
  { id: 'snapchat',  label: 'Snapchat',        icon: Ghost,     limit: 250,   hint: 'Very short and casual.',             focus: false },
]

// Networks that cannot publish without an image or video attached.
const NEEDS_MEDIA: SocialPlatform[] = ['instagram', 'tiktok', 'youtube', 'pinterest']

const platformMeta = (id: SocialPlatform) => PLATFORMS.find(p => p.id === id)

type Tab = 'accounts' | 'composer' | 'calendar' | 'brandkit'

interface PublishTargetResult {
  platform: SocialPlatform
  status: SocialTargetStatus
  ref?: string | null
  permalink?: string | null
  error?: string | null
}

// ── Shared styles (DESIGN-SYSTEM.md tokens) ──────────────────────────────────
const card = 'bg-dark-800 border border-dark-700 rounded-xl'
const inputCls = 'w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500'
const primaryBtn = 'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-accent-strong text-on-accent hover:bg-accent-strong-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
const secondaryBtn = 'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-dark-700 text-slate-200 border border-dark-600 hover:bg-dark-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { cls: string; icon: typeof Clock; label: string }> = {
    published: { cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30', icon: CheckCircle2,  label: 'Published' },
    scheduled: { cls: 'bg-brand-500/10 text-brand-300 border-brand-500/30',       icon: CalendarClock, label: 'Scheduled' },
    publishing:{ cls: 'bg-brand-500/10 text-brand-300 border-brand-500/30',       icon: Clock,         label: 'Publishing' },
    pending:   { cls: 'bg-dark-700 text-slate-400 border-dark-600',               icon: Clock,         label: 'Pending' },
    draft:     { cls: 'bg-dark-700 text-slate-400 border-dark-600',               icon: Clock,         label: 'Draft' },
    partial:   { cls: 'bg-amber-500/10 text-amber-400 border-amber-500/30',       icon: AlertTriangle, label: 'Partial' },
    failed:    { cls: 'bg-rose-500/10 text-rose-400 border-rose-500/30',          icon: AlertTriangle, label: 'Failed' },
    skipped:   { cls: 'bg-dark-700 text-slate-500 border-dark-600',               icon: Clock,         label: 'Skipped' },
    canceled:  { cls: 'bg-dark-700 text-slate-500 border-dark-600',               icon: Clock,         label: 'Canceled' },
  }
  const m = map[status] ?? map.pending
  const Icon = m.icon
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs border ${m.cls}`}>
      <Icon size={12} /> {m.label}
    </span>
  )
}

// Parse the media textarea (one URL per line) into the SocialMedia[] the API wants.
function parseMedia(raw: string): SocialMedia[] {
  return raw
    .split(/[\n,]/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(url => ({ url, type: /\.(mp4|mov|m4v|webm)(\?|$)/i.test(url) ? 'video' as const : 'image' as const }))
}

// ISO timestamp -> the value a <input type="datetime-local"> expects (local
// wall-clock, no timezone), so an edited post keeps its scheduled time.
function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function authedPost<T>(fn: string, body: unknown): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession()
  const token = session?.access_token ?? ''
  const res = await fetch(`/.netlify/functions/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string })?.error || `Request failed (${res.status})`)
  return data as T
}

interface AyrProfile {
  title: string | null
  refId: string | null
  status: string | null
  suspended: boolean
  platforms: SocialPlatform[]
  claimed_by: number | null
}

interface RemotePost {
  ref: string | null
  text: string
  platforms: SocialPlatform[]
  scheduledAt: string | null
  status: string
  permalink: string | null
  createdAt: string | null
  external: boolean
}

interface Binding {
  bound: boolean
  profile_title: string | null
  ref_id: string | null
  key_hint: string | null
}

export default function Social() {
  const { activeClientId, activeClient, isAdmin } = useClient()
  const [tab, setTab] = useState<Tab>('composer')

  // ── Accounts ───────────────────────────────────────────────────────────────
  const [accounts, setAccounts] = useState<SocialAccount[]>([])
  const [accountsLoading, setAccountsLoading] = useState(true)
  const [configured, setConfigured] = useState(true)
  const [accountsNote, setAccountsNote] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)

  // ── Profile binding (which Ayrshare workspace this client publishes to) ────
  const [binding, setBinding] = useState<Binding | null>(null)
  const [profiles, setProfiles] = useState<AyrProfile[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [profilesLoading, setProfilesLoading] = useState(false)
  const [chosenRef, setChosenRef] = useState<string | null>(null)
  const [keyInput, setKeyInput] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [bindBusy, setBindBusy] = useState(false)
  const [bindMsg, setBindMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // ADMIN-ONLY GUARD, do not drop. AI Social is admin-only and coming soon
  // (planConfig ADMIN_ONLY_FEATURES), and all eleven social-*.js functions are
  // requireAuth({ adminOnly: true }). A non-admin renders <FeatureLocked/> below,
  // but React still runs every effect in this component, so an ungated loader
  // fires a request that can only 403. The guard belongs here, not in the JSX.
  const loadAccounts = useCallback(async () => {
    if (!activeClientId || isDemoMode || !isAdmin) { setAccountsLoading(false); return }
    setAccountsLoading(true)
    try {
      const data = await authedPost<{ configured: boolean; bound?: boolean; profile_title?: string | null; accounts: SocialAccount[]; hint?: string; error?: string }>(
        'social-accounts', { client_id: activeClientId },
      )
      setConfigured(data.configured !== false)
      setAccounts(data.accounts ?? [])
      setAccountsNote(data.hint ?? data.error ?? null)
      // social-accounts reports binding too, so a non-admin also sees why the
      // list is empty rather than an unexplained blank tab.
      if (data.bound !== undefined) {
        setBinding(prev => ({
          bound: !!data.bound,
          profile_title: data.profile_title ?? prev?.profile_title ?? null,
          ref_id: prev?.ref_id ?? null,
          key_hint: prev?.key_hint ?? null,
        }))
      }
    } catch (e) {
      setAccountsNote((e as Error).message)
      setAccounts([])
    } finally {
      setAccountsLoading(false)
    }
  }, [activeClientId, isAdmin])

  useEffect(() => { loadAccounts() }, [loadAccounts])

  const connected = useMemo(
    () => new Set(accounts.filter(a => a.status !== 'disconnected').map(a => a.platform)),
    [accounts],
  )

  // What to show: the four focus networks always, plus any other network this
  // client has actually connected. A client with a single Bluesky account sees
  // Bluesky; a client with nine networks sees all nine.
  const visiblePlatforms = useMemo(
    () => PLATFORMS.filter(p => p.focus || connected.has(p.id)),
    [connected],
  )

  // ── Posts-per-channel-this-month usage (PRICING-STRATEGY-2026-07 §12 T2a) ──
  // Mirrors social-publish.js's enforceSocialLimits() count exactly (same
  // table, same status exclusions) so the meter matches what the server will
  // actually block on. Display-only — the server call is still the authority
  // at publish time.
  const [channelPostCounts, setChannelPostCounts] = useState<Record<string, number>>({})
  const loadChannelPostCounts = useCallback(async () => {
    if (!activeClientId || isDemoMode || !isAdmin) { setChannelPostCounts({}); return }
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
    const { data } = await supabase
      .from('social_post_targets').select('platform, status')
      .eq('client_id', activeClientId).gte('created_at', monthStart.toISOString())
    const counts: Record<string, number> = {}
    for (const r of data || []) {
      if (['failed', 'canceled', 'skipped'].includes(r.status)) continue
      counts[r.platform] = (counts[r.platform] ?? 0) + 1
    }
    setChannelPostCounts(counts)
  }, [activeClientId, isAdmin])
  useEffect(() => { loadChannelPostCounts() }, [loadChannelPostCounts])

  // Admin: read the current binding (and the key hint, which social-accounts
  // does not carry). Non-admins get their binding state from social-accounts.
  const loadBinding = useCallback(async () => {
    if (!activeClientId || isDemoMode || !isAdmin) return
    try {
      const data = await authedPost<Binding & { error?: string }>(
        'social-profile', { client_id: activeClientId, action: 'get' },
      )
      if (!data.error) setBinding(data)
    } catch { /* the Accounts tab still renders; binding UI just stays collapsed */ }
  }, [activeClientId, isAdmin])

  useEffect(() => { loadBinding() }, [loadBinding])

  // Reset the picker when switching clients — a half-entered key must never
  // carry over to a different workspace.
  useEffect(() => {
    setPickerOpen(false); setChosenRef(null); setKeyInput(''); setNewTitle(''); setBindMsg(null)
  }, [activeClientId])

  const loadProfiles = async () => {
    setProfilesLoading(true); setBindMsg(null)
    try {
      const data = await authedPost<{ profiles: AyrProfile[]; hint?: string; error?: string }>(
        'social-profile', { client_id: activeClientId, action: 'list' },
      )
      if (data.error) { setBindMsg({ ok: false, text: data.error }); return }
      setProfiles(data.profiles ?? [])
      if (!data.profiles?.length) {
        setBindMsg({ ok: false, text: data.hint || 'No profiles found on the Ayrshare account.' })
      }
    } catch (e) {
      setBindMsg({ ok: false, text: (e as Error).message })
    } finally {
      setProfilesLoading(false)
    }
  }

  const openPicker = () => { setPickerOpen(true); if (!profiles.length) loadProfiles() }

  const bindProfile = async () => {
    if (!keyInput.trim() || bindBusy) return
    setBindBusy(true); setBindMsg(null)
    const chosen = profiles.find(p => p.refId === chosenRef)
    try {
      const data = await authedPost<Binding & { accounts?: SocialAccount[]; error?: string }>(
        'social-profile',
        {
          client_id: activeClientId,
          action: 'bind',
          profile_key: keyInput.trim(),
          ref_id: chosen?.refId ?? null,
          profile_title: chosen?.title ?? null,
        },
      )
      if (data.error) { setBindMsg({ ok: false, text: data.error }); return }
      setBinding(data)
      setKeyInput(''); setPickerOpen(false)
      const n = data.accounts?.length ?? 0
      setBindMsg({
        ok: true,
        text: `Linked to ${data.profile_title || 'the profile'}. ${n} channel${n === 1 ? '' : 's'} connected.`,
      })
      loadAccounts()
    } catch (e) {
      setBindMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBindBusy(false)
    }
  }

  const createProfile = async () => {
    if (!newTitle.trim() || bindBusy) return
    setBindBusy(true); setBindMsg(null)
    try {
      const data = await authedPost<Binding & { hint?: string; error?: string }>(
        'social-profile', { client_id: activeClientId, action: 'create', title: newTitle.trim() },
      )
      if (data.error) { setBindMsg({ ok: false, text: data.error }); return }
      setBinding(data)
      setNewTitle(''); setPickerOpen(false)
      setBindMsg({ ok: true, text: data.hint || 'Profile created and linked.' })
      loadAccounts()
    } catch (e) {
      setBindMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBindBusy(false)
    }
  }

  const unbindProfile = async () => {
    if (bindBusy) return
    setBindBusy(true); setBindMsg(null)
    try {
      await authedPost('social-profile', { client_id: activeClientId, action: 'unbind' })
      setBinding({ bound: false, profile_title: null, ref_id: null, key_hint: null })
      setAccounts([])
      setBindMsg({ ok: true, text: 'Unlinked. Publishing is blocked for this client until a profile is linked again.' })
    } catch (e) {
      setBindMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBindBusy(false)
    }
  }

  const startLinking = async () => {
    setLinking(true)
    try {
      const data = await authedPost<{ url: string | null; hint?: string; error?: string }>(
        'social-link', { client_id: activeClientId },
      )
      if (data.url) {
        window.open(data.url, '_blank', 'noopener')
        // The linking page is a separate tab and tells us nothing when it
        // finishes, so refresh the list when the user comes back to this one.
        const onReturn = () => { loadAccounts(); window.removeEventListener('focus', onReturn) }
        window.addEventListener('focus', onReturn)
        return
      }
      setAccountsNote(data.hint || data.error || 'In-app linking is not available on this plan.')
    } catch (e) {
      setAccountsNote((e as Error).message)
    } finally {
      setLinking(false)
    }
  }

  // ── Composer ───────────────────────────────────────────────────────────────
  const [baseText, setBaseText] = useState('')
  const [mediaRaw, setMediaRaw] = useState('')
  const [selected, setSelected] = useState<SocialPlatform[]>([])
  const [overrides, setOverrides] = useState<Partial<Record<SocialPlatform, string>>>({})
  const [scheduledAt, setScheduledAt] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string; targets?: PublishTargetResult[] } | null>(null)
  // Set when the composer is editing an existing scheduled post: on a successful
  // re-publish the original is canceled at the provider so it does not double-post.
  const [editingPostId, setEditingPostId] = useState<number | null>(null)

  // AI generation (Phase 2 — social-generate.js)
  const [brief, setBrief] = useState('')
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState<string | null>(null)

  // Cover image (social-image.js) — an on-brand card built from a headline.
  const [imgHeadline, setImgHeadline] = useState('')
  const [imgBusy, setImgBusy] = useState(false)
  const [imgErr, setImgErr] = useState<string | null>(null)
  const [imgPreview, setImgPreview] = useState<string | null>(null)

  // Social Boost (social-boost.js) — post ideas from this client's GEO data.
  const [boostIdeas, setBoostIdeas] = useState<BoostIdea[]>([])
  const [boostLoading, setBoostLoading] = useState(false)
  const [boostLoaded, setBoostLoaded] = useState(false)
  const [boostHint, setBoostHint] = useState<string | null>(null)
  const [boostContext, setBoostContext] = useState('')   // grounding for a picked idea

  // Brand Kit (social-brandkit.js)
  const [kit, setKit] = useState<BrandKit>(EMPTY_KIT)
  const [kitLoaded, setKitLoaded] = useState(false)
  const [kitLoading, setKitLoading] = useState(false)
  const [kitSaving, setKitSaving] = useState(false)
  const [kitSuggesting, setKitSuggesting] = useState(false)
  const [kitMsg, setKitMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Pre-select the connected MVP platforms once accounts load, without stomping
  // a selection the user has already made.
  const [autoSelected, setAutoSelected] = useState(false)
  useEffect(() => {
    if (autoSelected || accountsLoading) return
    const initial = PLATFORMS.filter(p => connected.has(p.id)).map(p => p.id)
    if (initial.length) { setSelected(initial); setAutoSelected(true) }
  }, [accountsLoading, connected, autoSelected])

  // Reset the composer when the workspace changes — a draft belongs to one client.
  useEffect(() => {
    setBaseText(''); setMediaRaw(''); setSelected([]); setOverrides({})
    setScheduledAt(''); setResult(null); setBrief(''); setGenError(null); setAutoSelected(false)
    setEditingPostId(null)
    setBoostIdeas([]); setBoostLoaded(false); setBoostHint(null); setBoostContext('')
    setKit(EMPTY_KIT); setKitLoaded(false); setKitMsg(null)
    setImgHeadline(''); setImgErr(null); setImgPreview(null)
  }, [activeClientId])

  // Handoff from AI SEO: a brief "Send to AI Social" stashes a prefill, then
  // routes here. Apply it into the composer's brief + grounding (same shape
  // Social Boost uses in-page). Keyed on activeClientId and applied only once,
  // so it runs AFTER the workspace-reset effect above on the render where the
  // client id settles (null -> value) instead of being wiped by it.
  const prefillApplied = useRef(false)
  useEffect(() => {
    if (prefillApplied.current || !activeClientId) return
    let raw: string | null = null
    try { raw = sessionStorage.getItem('brandgeo_social_prefill') } catch { raw = null }
    prefillApplied.current = true
    if (!raw) return
    try { sessionStorage.removeItem('brandgeo_social_prefill') } catch { /* ignore */ }
    try {
      const p = JSON.parse(raw) as { brief?: string; context?: string }
      if (p.brief) setBrief(p.brief)
      if (p.context) setBoostContext(p.context)
      setTab('composer')
    } catch { /* malformed prefill — ignore */ }
  }, [activeClientId])

  const togglePlatform = (id: SocialPlatform) => {
    setSelected(prev => prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id])
  }

  const textFor = (id: SocialPlatform) => overrides[id] ?? baseText

  // First sentence/line of the base post, trimmed for a cover-image headline.
  const firstSentence = (t: string) => {
    const s = (t || '').replace(/\s+/g, ' ').trim()
    if (!s) return ''
    const cut = s.search(/[.!?](\s|$)/)
    const head = cut > 0 ? s.slice(0, cut + 1) : s
    return head.length > 90 ? head.slice(0, 89).trimEnd() + '…' : head
  }

  // Generate an on-brand cover card (social-image.js) and attach its URL.
  const genImage = async () => {
    const headline = (imgHeadline.trim() || firstSentence(baseText)).trim()
    if (!headline) { setImgErr('Write the post, or type a headline for the image.'); return }
    if (imgBusy) return
    setImgBusy(true); setImgErr(null)
    try {
      const data = await authedPost<{ url?: string; error?: string }>(
        'social-image', { client_id: activeClientId, headline },
      )
      if (data.error || !data.url) { setImgErr(data.error || 'Could not generate the image.'); return }
      setImgPreview(data.url)
      // Add the image URL to the media field so it publishes with the post.
      setMediaRaw(prev => prev.trim() ? `${prev.trim()}\n${data.url}` : data.url!)
    } catch (e) {
      setImgErr((e as Error).message)
    } finally {
      setImgBusy(false)
    }
  }

  const generate = async () => {
    if (!brief.trim() || generating) return
    setGenerating(true); setGenError(null)
    try {
      const data = await authedPost<{ base_text?: string; platforms?: Partial<Record<SocialPlatform, string>>; error?: string }>(
        'social-generate',
        {
          client_id: activeClientId,
          brief: brief.trim(),
          platforms: selected.length ? selected : visiblePlatforms.map(p => p.id),
          // Social Boost grounding, when the brief came from a GEO idea.
          context: boostContext || undefined,
        },
      )
      if (data.base_text) setBaseText(data.base_text)
      if (data.platforms) {
        setOverrides(prev => ({ ...prev, ...data.platforms }))
        // Surface what was generated so the per-platform cards are open to review.
        const generated = Object.keys(data.platforms) as SocialPlatform[]
        setSelected(prev => Array.from(new Set([...prev, ...generated.filter(p => !!platformMeta(p))])))
      }
    } catch (e) {
      setGenError((e as Error).message)
    } finally {
      setGenerating(false)
    }
  }

  // Social Boost: pull GEO-derived post ideas for this client.
  const loadBoost = async () => {
    if (boostLoading) return
    setBoostLoading(true); setBoostHint(null)
    try {
      const data = await authedPost<{ ideas?: BoostIdea[]; hint?: string | null; error?: string }>(
        'social-boost', { client_id: activeClientId },
      )
      setBoostIdeas(data.ideas ?? [])
      setBoostHint(data.hint ?? data.error ?? null)
    } catch (e) {
      setBoostHint((e as Error).message)
    } finally {
      setBoostLoaded(true); setBoostLoading(false)
    }
  }

  // Picking an idea fills the brief and stashes its GEO grounding for generate().
  const pickIdea = (idea: BoostIdea) => {
    setBrief(idea.brief)
    setBoostContext(idea.context)
    setGenError(null)
  }

  // ── Brand Kit ──────────────────────────────────────────────────────────────
  const loadKit = useCallback(async () => {
    // Same admin-only guard as loadAccounts above. This one runs on MOUNT for
    // everyone, because the effect below fires it for the default Composer tab.
    // setKitLoaded(true) settles the effect so it does not retry every render.
    if (!activeClientId || isDemoMode || !isAdmin) { setKitLoaded(true); return }
    setKitLoading(true)
    try {
      const data = await authedPost<{ brand_kit?: Partial<BrandKit> }>(
        'social-brandkit', { client_id: activeClientId, action: 'load' },
      )
      setKit({ ...EMPTY_KIT, ...(data.brand_kit || {}) })
    } catch { /* leave empty */ } finally {
      setKitLoading(false); setKitLoaded(true)
    }
  }, [activeClientId, isAdmin])

  const saveKit = async () => {
    if (kitSaving) return
    setKitSaving(true); setKitMsg(null)
    try {
      const data = await authedPost<{ ok?: boolean; brand_kit?: BrandKit; error?: string }>(
        'social-brandkit', { client_id: activeClientId, action: 'save', brand_kit: kit },
      )
      if (data.error) throw new Error(data.error)
      if (data.brand_kit) setKit({ ...EMPTY_KIT, ...data.brand_kit })
      setKitMsg({ ok: true, text: 'Brand kit saved. New posts will use it.' })
    } catch (e) {
      setKitMsg({ ok: false, text: (e as Error).message })
    } finally { setKitSaving(false) }
  }

  const suggestKit = async () => {
    if (kitSuggesting) return
    setKitSuggesting(true); setKitMsg(null)
    try {
      const data = await authedPost<{ brand_kit?: BrandKit; error?: string }>(
        'social-brandkit', { client_id: activeClientId, action: 'suggest' },
      )
      if (data.error) throw new Error(data.error)
      if (data.brand_kit) {
        setKit({ ...EMPTY_KIT, ...data.brand_kit })
        setKitMsg({ ok: true, text: 'Drafted from your brand. Review the facts and edit before saving.' })
      }
    } catch (e) {
      setKitMsg({ ok: false, text: (e as Error).message })
    } finally { setKitSuggesting(false) }
  }

  const publish = async () => {
    if (publishing) return
    setResult(null)
    if (!selected.length) { setResult({ ok: false, text: 'Pick at least one platform.' }); return }
    const media = parseMedia(mediaRaw)
    const needsMedia = selected.filter(p => NEEDS_MEDIA.includes(p))
    if (needsMedia.length && !media.length) {
      const names = needsMedia.map(p => platformMeta(p)?.label ?? p).join(' and ')
      setResult({ ok: false, text: `${names} need${needsMedia.length > 1 ? '' : 's'} at least one image or video URL.` })
      return
    }
    const tooLong = selected.find(p => {
      const meta = platformMeta(p)
      return meta && textFor(p).length > meta.limit
    })
    if (tooLong) {
      setResult({ ok: false, text: `${platformMeta(tooLong)!.label} text is over its ${platformMeta(tooLong)!.limit} character limit.` })
      return
    }
    if (!baseText.trim() && selected.some(p => !overrides[p]?.trim())) {
      setResult({ ok: false, text: 'Write the base post, or give every selected platform its own text.' })
      return
    }

    setPublishing(true)
    try {
      const data = await authedPost<{ post_id: number; status: string; targets?: PublishTargetResult[]; error?: string }>(
        'social-publish',
        {
          client_id: activeClientId,
          base_text: baseText,
          base_media: media,
          source: Object.keys(overrides).length && brief ? 'ai' : 'manual',
          brief: brief || null,
          scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
          targets: selected.map(p => ({
            platform: p,
            text: overrides[p] ?? null,
            media: null,
          })),
        },
      )
      if (data.error) { setResult({ ok: false, text: data.error }); return }
      const failed = (data.targets ?? []).filter(t => t.status === 'failed')
      const ok = data.status === 'published' || data.status === 'scheduled'

      // If this was an edit, retire the original post now that the replacement
      // is live, so the old copy does not also go out.
      let editNote = ''
      if (ok && editingPostId) {
        try {
          const del = await authedPost<{ status?: string; error?: string }>(
            'social-delete', { client_id: activeClientId, post_id: editingPostId },
          )
          editNote = del.error
            ? ' The previous scheduled post could not be canceled automatically. Cancel it from the Calendar.'
            : ' The previous scheduled post was canceled.'
        } catch {
          editNote = ' The previous scheduled post could not be canceled automatically. Cancel it from the Calendar.'
        }
        setEditingPostId(null)
      }

      setResult({
        ok,
        text: (data.status === 'scheduled'
          ? 'Scheduled.'
          : failed.length
            ? `Published with ${failed.length} failure${failed.length > 1 ? 's' : ''}.`
            : 'Published.') + editNote,
        targets: data.targets,
      })
      loadPosts()
      loadChannelPostCounts()
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message })
    } finally {
      setPublishing(false)
    }
  }

  // ── Calendar / queue ───────────────────────────────────────────────────────
  const [posts, setPosts] = useState<(SocialPost & { targets: SocialPostTarget[] })[]>([])
  const [postsLoading, setPostsLoading] = useState(true)
  const [refreshingId, setRefreshingId] = useState<number | null>(null)
  const [cancelingId, setCancelingId] = useState<number | null>(null)
  const [confirmingCancelId, setConfirmingCancelId] = useState<number | null>(null)
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const loadPosts = useCallback(async () => {
    if (!activeClientId || isDemoMode || !isAdmin) { setPostsLoading(false); return }
    setPostsLoading(true)
    const { data } = await supabase
      .from('social_posts')
      .select('*, targets:social_post_targets(*)')
      .eq('client_id', activeClientId)
      .order('created_at', { ascending: false })
      .limit(50)
    setPosts((data as (SocialPost & { targets: SocialPostTarget[] })[]) ?? [])
    setPostsLoading(false)
  }, [activeClientId, isAdmin])

  useEffect(() => { loadPosts() }, [loadPosts])

  // The provider's own queue, including posts scheduled outside BrandGEO. Shown
  // so nobody schedules a duplicate of something already lined up.
  const [remoteQueue, setRemoteQueue] = useState<RemotePost[]>([])
  const [queueLoading, setQueueLoading] = useState(false)

  const loadQueue = useCallback(async () => {
    if (!activeClientId || isDemoMode || !isAdmin) return
    setQueueLoading(true)
    try {
      const data = await authedPost<{ posts: RemotePost[] }>(
        'social-queue', { client_id: activeClientId, scheduled_only: true },
      )
      setRemoteQueue(data.posts ?? [])
    } catch { setRemoteQueue([]) } finally { setQueueLoading(false) }
  }, [activeClientId, isAdmin])

  useEffect(() => { if (tab === 'calendar') loadQueue() }, [tab, loadQueue])
  // Load the kit on the Brand kit tab AND the Composer (the cover-image tool
  // reads it to nudge the user when colours/logo are not set yet).
  useEffect(() => {
    if ((tab === 'brandkit' || tab === 'composer') && !kitLoaded) loadKit()
  }, [tab, kitLoaded, loadKit])

  // Only the ones BrandGEO did not create — ours already render from social_posts.
  const externalQueue = remoteQueue.filter(p => p.external)

  const refreshStatus = async (postId: number) => {
    setRefreshingId(postId)
    try {
      await authedPost('social-status', { client_id: activeClientId, post_id: postId })
      await loadPosts()
    } catch { /* status refresh is best-effort — the stored status stays */ }
    setRefreshingId(null)
  }

  // Cancel a scheduled post at the provider (deletePost per target), then reload
  // so it moves out of Scheduled with a Canceled badge.
  const cancelPost = async (postId: number) => {
    setCancelingId(postId); setActionMsg(null)
    try {
      const data = await authedPost<{ status?: string; error?: string; targets?: { platform: string; ok: boolean; error?: string | null }[] }>(
        'social-delete', { client_id: activeClientId, post_id: postId },
      )
      if (data.error) {
        setActionMsg({ ok: false, text: data.error })
      } else {
        const failed = (data.targets ?? []).filter(t => !t.ok)
        setActionMsg(failed.length
          ? { ok: false, text: `Canceled, but ${failed.length} platform${failed.length > 1 ? 's' : ''} could not be canceled at the provider.` }
          : { ok: true, text: 'Scheduled post canceled.' })
      }
      await loadPosts()
    } catch (e) {
      setActionMsg({ ok: false, text: (e as Error).message })
    } finally {
      setCancelingId(null); setConfirmingCancelId(null)
    }
  }

  // Load a scheduled post back into the Composer to edit it. The original stays
  // scheduled until a successful re-publish, which then cancels it (see publish()).
  const editPost = (post: SocialPost & { targets: SocialPostTarget[] }) => {
    setBaseText(post.base_text ?? '')
    setMediaRaw((post.base_media ?? []).map(m => m.url).join('\n'))
    setSelected((post.targets ?? []).map(t => t.platform))
    const ov: Partial<Record<SocialPlatform, string>> = {}
    for (const t of post.targets ?? []) {
      if (t.text_override != null) ov[t.platform] = t.text_override
    }
    setOverrides(ov)
    setScheduledAt(toLocalInput(post.scheduled_at))
    setEditingPostId(post.id)
    setResult(null)
    setActionMsg(null)
    setAutoSelected(true) // keep the loaded selection; don't let auto-select stomp it
    setTab('composer')
  }

  const scheduled = posts.filter(p => p.status === 'scheduled')
  const history = posts.filter(p => p.status !== 'scheduled')

  // ── Plan gate ────────────────────────────────────────────────────────────
  // AI Social is ADMIN-ONLY and coming soon: no plan grants it (planConfig
  // ADMIN_ONLY_FEATURES), so every non-admin sees the coming-soon screen, and
  // admins keep access for every client so the feature can be tested on real
  // accounts. Placed after all hooks so hook order is stable.
  if (!isAdmin && !hasFeature(activeClient?.plan ?? 'free', 'ai_social')) {
    return <FeatureLocked feature="ai_social" />
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  const tabs: { id: Tab; label: string }[] = [
    { id: 'composer', label: 'Composer' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'brandkit', label: 'Brand kit' },
    { id: 'accounts', label: 'Accounts' },
  ]

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-5xl mx-auto">
      <header className="mb-8">
        <PageTitle>AI Social</PageTitle>
        <p className="text-sm text-slate-400 mt-1">
          Write once, adapt per platform, publish or schedule for {activeClient?.name ?? 'this workspace'}.
        </p>
      </header>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-dark-700" role="tablist" aria-label="AI Social sections">
        {tabs.map(tb => (
          <button
            key={tb.id}
            role="tab"
            aria-selected={tab === tb.id}
            onClick={() => setTab(tb.id)}
            className={[
              'px-4 py-2.5 text-sm rounded-t-lg border-b-2 -mb-px transition-colors',
              tab === tb.id
                ? 'border-brand-400 text-brand-300 font-medium'
                : 'border-transparent text-slate-400 hover:text-slate-200',
            ].join(' ')}
          >
            {tb.label}
            {tb.id === 'calendar' && scheduled.length > 0 && (
              <span className="ml-2 text-xs text-slate-500">{scheduled.length}</span>
            )}
          </button>
        ))}
      </div>

      {!configured && (
        <div className={`${card} p-4 mb-6 flex items-start gap-3`}>
          <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-300">
            <p className="font-medium text-white">Publishing is not configured yet.</p>
            {isAdmin ? (
              <p className="text-slate-400 mt-1">
                Add <code className="text-slate-300">AYRSHARE_API_KEY</code> to the Netlify environment
                variables, then reload this page.
              </p>
            ) : (
              <p className="text-slate-400 mt-1">
                Publishing is temporarily unavailable. You can still write and generate copy.
                We are on it, and it will come back on its own.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── BRAND KIT ────────────────────────────────────────────────────── */}
      {tab === 'brandkit' && (
        <section className="space-y-4 max-w-2xl">
          <div className={`${card} p-5`}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-medium text-white">Brand kit</h2>
                <p className="text-xs text-slate-500 mt-1">
                  The real facts and voice the AI writes from. The more accurate this is, the more
                  concrete every generated post. New posts use it automatically.
                </p>
              </div>
              <button onClick={suggestKit} disabled={kitSuggesting || kitLoading} className={secondaryBtn}>
                <Sparkles size={14} className={kitSuggesting ? 'animate-pulse' : ''} />
                {kitSuggesting ? 'Drafting…' : 'Auto-fill from my brand'}
              </button>
            </div>

            {kitLoading ? (
              <p className="text-sm text-slate-500">Loading…</p>
            ) : (
              <div className="space-y-4">
                <KitField label="About" hint="One or two plain sentences: what the brand does and who for.">
                  <textarea rows={2} className={inputCls} value={kit.about}
                    onChange={e => setKit(k => ({ ...k, about: e.target.value }))}
                    placeholder="e.g. BrandGEO measures and improves how brands appear in AI answers." />
                </KitField>

                <KitField label="Key facts" hint="One per line. Only true, verifiable facts. The AI may use these and invent no others. Review anything that was auto-filled before saving.">
                  <textarea rows={5} className={inputCls} value={kit.key_facts.join('\n')}
                    onChange={e => setKit(k => ({ ...k, key_facts: e.target.value.split('\n') }))}
                    placeholder={'Monitors ChatGPT, Gemini, Claude, Perplexity and Google AI\nShows exactly where a brand is missing in AI answers\nManaged service, not just a dashboard'} />
                </KitField>

                <div className="grid sm:grid-cols-2 gap-4">
                  <KitField label="Tone">
                    <input className={inputCls} value={kit.tone}
                      onChange={e => setKit(k => ({ ...k, tone: e.target.value }))}
                      placeholder="e.g. direct, expert, warm" />
                  </KitField>
                  <KitField label="Audience">
                    <input className={inputCls} value={kit.audience}
                      onChange={e => setKit(k => ({ ...k, audience: e.target.value }))}
                      placeholder="e.g. marketing leaders at B2B SaaS" />
                  </KitField>
                  <KitField label="Default call to action">
                    <input className={inputCls} value={kit.cta}
                      onChange={e => setKit(k => ({ ...k, cta: e.target.value }))}
                      placeholder="e.g. Run a free AI visibility check" />
                  </KitField>
                  <KitField label="Preferred hashtags" hint="one per line">
                    <textarea rows={3} className={inputCls} value={kit.hashtags.join('\n')}
                      onChange={e => setKit(k => ({ ...k, hashtags: e.target.value.split('\n') }))}
                      placeholder={'#AIvisibility\n#GEO'} />
                  </KitField>
                </div>

                <KitField label="Words to avoid" hint="one per line, optional">
                  <textarea rows={2} className={inputCls} value={kit.banned_words.join('\n')}
                    onChange={e => setKit(k => ({ ...k, banned_words: e.target.value.split('\n') }))}
                    placeholder={'revolutionary\ngame-changer'} />
                </KitField>

                <div className="pt-3 border-t border-dark-700">
                  <p className="text-[11px] uppercase tracking-wide text-slate-500 mb-3">
                    Visual identity <span className="normal-case text-slate-600">(saved for upcoming branded images)</span>
                  </p>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <KitField label="Logo URL">
                      <input className={inputCls} value={kit.logo_url}
                        onChange={e => setKit(k => ({ ...k, logo_url: e.target.value }))}
                        placeholder="https://…/logo.png" />
                    </KitField>
                    <KitField label="Brand colors" hint="comma-separated hex">
                      <input className={inputCls} value={kit.colors.join(', ')}
                        onChange={e => setKit(k => ({ ...k, colors: e.target.value.split(',').map(c => c.trim()) }))}
                        placeholder="#8b5cf6, #0f172a" />
                    </KitField>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <button onClick={saveKit} disabled={kitSaving} className={primaryBtn}>
                    <CheckCircle2 size={15} /> {kitSaving ? 'Saving…' : 'Save brand kit'}
                  </button>
                  {kitMsg && <span className={`text-xs ${kitMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{kitMsg.text}</span>}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── ACCOUNTS ─────────────────────────────────────────────────────── */}
      {tab === 'accounts' && (
        <section className="space-y-4">
          {/* Which Ayrshare workspace this client publishes to. Ayrshare runs one
              profile per client, each with its own key; an unbound client is
              blocked from publishing rather than falling through to the primary
              profile (which would post to the wrong brand).
              Admin-only: this is internal plumbing, and a client's own workspace
              is provisioned automatically the first time they connect a channel,
              so there is nothing here for them to act on. */}
          {isAdmin && (
          <div className={`${card} p-5`}>
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="min-w-0">
                <h2 className="text-sm font-medium text-white">Publishing profile</h2>
                {binding?.bound ? (
                  <p className="text-xs text-slate-400 mt-1">
                    {activeClient?.name ?? 'This client'} publishes to{' '}
                    <span className="text-slate-200">{binding.profile_title || 'a linked profile'}</span>
                    {binding.ref_id && <span className="text-slate-600"> · {binding.ref_id.slice(0, 8)}…</span>}
                    {binding.key_hint && <span className="text-slate-600"> · key {binding.key_hint}</span>}
                  </p>
                ) : (
                  <p className="text-xs text-amber-400 mt-1 max-w-xl">
                    Not linked to a profile yet. Publishing is blocked for this client until
                    an admin links one, so nothing can go out on another brand's channels.
                  </p>
                )}
              </div>
              {isAdmin && (
                <div className="flex gap-2 shrink-0">
                  <button onClick={openPicker} className={secondaryBtn} disabled={bindBusy}>
                    {binding?.bound ? 'Change' : 'Link profile'}
                  </button>
                  {binding?.bound && (
                    <button onClick={unbindProfile} className={secondaryBtn} disabled={bindBusy}>Unlink</button>
                  )}
                </div>
              )}
            </div>

            {bindMsg && (
              <p className={`text-xs mt-3 ${bindMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{bindMsg.text}</p>
            )}

            {isAdmin && pickerOpen && (
              <div className="mt-4 pt-4 border-t border-dark-700 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-400 max-w-2xl">
                    Pick this client's profile, then paste its Profile Key from the Ayrshare
                    dashboard (Profiles, then the key icon). Ayrshare never returns keys through
                    its API, so this one paste is unavoidable. The key is verified against
                    Ayrshare before it is saved, and is never sent back to the browser.
                  </p>
                  <button onClick={loadProfiles} className={secondaryBtn} disabled={profilesLoading}>
                    <RefreshCw size={14} className={profilesLoading ? 'animate-spin' : ''} /> Reload
                  </button>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {profiles.map(p => (
                    <label
                      key={p.refId ?? p.title ?? Math.random()}
                      className={[
                        'flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors',
                        chosenRef === p.refId
                          ? 'bg-brand-500/10 border-brand-500/40'
                          : 'bg-dark-700/40 border-dark-600 hover:border-dark-500',
                      ].join(' ')}
                    >
                      <input
                        type="radio"
                        name="ayr-profile"
                        className="mt-1 accent-violet-500"
                        checked={chosenRef === p.refId}
                        onChange={() => setChosenRef(p.refId)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-white">{p.title || '(untitled profile)'}</span>
                        <span className="block text-xs text-slate-500 mt-0.5">
                          {p.platforms.length
                            ? p.platforms.map(pl => platformMeta(pl)?.label ?? pl).join(', ')
                            : 'No channels linked yet'}
                          {p.suspended && <span className="text-rose-400"> · suspended</span>}
                        </span>
                        {p.claimed_by != null && (
                          <span className="block text-xs text-amber-400 mt-0.5">
                            Already linked to client #{p.claimed_by}. Linking it here too would let
                            two clients post to the same channels.
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                  {!profilesLoading && profiles.length === 0 && (
                    <p className="text-xs text-slate-500">No profiles returned.</p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    className={inputCls}
                    type="password"
                    autoComplete="off"
                    aria-label="Profile Key"
                    placeholder="Paste the Profile Key for the selected profile"
                    value={keyInput}
                    onChange={e => setKeyInput(e.target.value)}
                  />
                  <button onClick={bindProfile} className={primaryBtn} disabled={bindBusy || !keyInput.trim()}>
                    <Link2 size={15} /> {bindBusy ? 'Verifying…' : 'Verify and link'}
                  </button>
                </div>

                <div className="pt-3 border-t border-dark-700">
                  <p className="text-xs text-slate-500 mb-2">
                    Or create a brand new profile. Its key is captured automatically, but it
                    starts with no channels, so you would link Instagram, Facebook, LinkedIn and
                    Google Business to it in Ayrshare afterwards.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      className={inputCls}
                      aria-label="New profile title"
                      placeholder={`New profile title, e.g. ${activeClient?.name ?? 'Client name'}`}
                      value={newTitle}
                      onChange={e => setNewTitle(e.target.value)}
                    />
                    <button onClick={createProfile} className={secondaryBtn} disabled={bindBusy || !newTitle.trim()}>
                      <Plus size={15} /> Create profile
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Self-service connect. The button opens a one-time secure page where
              the client authorises each network with that network's own login.
              Passwords never reach BrandGEO, and we store no social credentials —
              only the provider's revocable tokens. */}
          <div className={`${card} p-5`}>
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="min-w-0 max-w-2xl">
                <h2 className="text-sm font-medium text-white">Connect your channels</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Connect as many accounts as you like, on any of the supported networks.
                  You sign in with each network directly, so you never share a username or
                  password with us, and you can disconnect any account at any time.
                </p>
                <p className="text-xs text-slate-500 mt-2 inline-flex items-center gap-1.5">
                  <ShieldCheck size={13} className="text-emerald-400" />
                  The secure link is valid for 5 minutes and is created fresh each time.
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={loadAccounts} className={secondaryBtn} disabled={accountsLoading}>
                  <RefreshCw size={15} className={accountsLoading ? 'animate-spin' : ''} /> Refresh
                </button>
                <button onClick={startLinking} className={primaryBtn} disabled={linking || !configured}>
                  <Link2 size={15} /> {linking ? 'Opening…' : 'Connect accounts'}
                </button>
              </div>
            </div>
          </div>

          {accountsNote && (
            <p className="text-xs text-slate-400 bg-dark-800 border border-dark-700 rounded-lg p-card-compact">{accountsNote}</p>
          )}

          {/* One card per CONNECTED ACCOUNT, not per network: a client may run
              several Facebook Pages or Google Business locations, and collapsing
              them to one row per network would hide the extras. Networks with
              nothing connected still get a placeholder card so the four focus
              networks are visibly available to connect. */}
          <div className="grid gap-3 sm:grid-cols-2">
            {visiblePlatforms.flatMap(p => {
              const mine = accounts.filter(a => a.platform === p.id)
              const Icon = p.icon
              if (!mine.length) {
                return [(
                  <div key={p.id} className={`${card} p-4 flex items-center gap-3`}>
                    <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center shrink-0">
                      <Icon size={18} className="text-slate-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-white font-medium">{p.label}</p>
                      <p className="text-xs text-slate-500 truncate">Not connected</p>
                    </div>
                    {/* No status badge here: the row already reads "Not connected". */}
                  </div>
                )]
              }
              return mine.map((acc, i) => (
                <div key={`${p.id}-${acc.externalId ?? i}`} className={`${card} p-4 flex items-center gap-3`}>
                  <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center shrink-0">
                    <Icon size={18} className="text-brand-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-white font-medium">
                      {p.label}
                      {mine.length > 1 && <span className="text-slate-500 font-normal"> · {i + 1} of {mine.length}</span>}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {acc.displayName || acc.externalId || 'Connected'}
                    </p>
                  </div>
                  <StatusBadge status={acc.status === 'connected' ? 'published' : 'failed'} />
                </div>
              ))
            })}
          </div>
        </section>
      )}

      {/* ── COMPOSER ─────────────────────────────────────────────────────── */}
      {tab === 'composer' && (
        <section className="space-y-6">
          {editingPostId && (
            <div className={`${card} p-4 flex items-start gap-3 border-brand-500/40`}>
              <Pencil size={18} className="text-brand-400 shrink-0 mt-0.5" />
              <div className="text-sm text-slate-300 flex-1">
                <p className="font-medium text-white">Editing a scheduled post</p>
                <p className="text-slate-400 mt-1">
                  Publishing or scheduling creates the updated post and cancels the original,
                  so it is never sent twice.
                </p>
              </div>
              <button onClick={() => setEditingPostId(null)} className="text-xs text-slate-400 hover:text-slate-200 shrink-0">
                Stop editing
              </button>
            </div>
          )}

          {configured && binding && !binding.bound && (
            <div className={`${card} p-4 flex items-start gap-3`}>
              <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm text-slate-300">
                <p className="font-medium text-white">
                  {isAdmin
                    ? `${activeClient?.name ?? 'This client'} is not linked to a publishing profile.`
                    : 'No channels connected yet.'}
                </p>
                <p className="text-slate-400 mt-1">
                  {isAdmin
                    ? 'You can still write and generate copy, but publishing is blocked until the profile is linked, so a post cannot reach another brand’s channels. '
                    : 'You can still write and generate copy. To publish, connect at least one account first. '}
                  <button onClick={() => setTab('accounts')} className="text-brand-300 hover:underline">
                    Go to Accounts
                  </button>
                </p>
              </div>
            </div>
          )}

          {/* AI brief */}
          <div className={`${card} p-5`}>
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={16} className="text-brand-400" />
              <h2 className="text-sm font-medium text-white">Generate with AI</h2>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Describe what you want to say. Each platform gets its own version, written
              to be quotable by AI answer engines.
            </p>

            {/* Social Boost — post ideas grounded in this client's GEO data
                (AI Visibility gaps + Recommendations + Competitors). */}
            <div className="mb-3">
              {!boostLoaded ? (
                <button
                  onClick={loadBoost}
                  disabled={boostLoading}
                  className="inline-flex items-center gap-1.5 text-xs text-brand-300 hover:text-brand-200 border border-brand-500/30 bg-brand-500/10 rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-60"
                >
                  <Zap size={13} className={boostLoading ? 'animate-pulse' : ''} />
                  {boostLoading ? 'Finding your gaps…' : 'Social Boost: ideas from your AI visibility gaps'}
                </button>
              ) : boostIdeas.length ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wide text-slate-500">Ideas from your GEO data</span>
                    <button onClick={loadBoost} className="text-[11px] text-slate-500 hover:text-slate-300">refresh</button>
                  </div>
                  <div className="grid gap-1.5">
                    {boostIdeas.map((idea, i) => (
                      <button
                        key={i}
                        onClick={() => pickIdea(idea)}
                        className="text-left rounded-lg border border-dark-600 bg-dark-800/60 hover:border-brand-500/40 hover:bg-brand-500/5 px-3 py-2 transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${boostBadge(idea.source)}`}>{boostLabel(idea.source)}</span>
                          <span className="text-xs font-medium text-slate-200 truncate">{idea.title}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{idea.why}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">{boostHint || 'No GEO data to boost from yet.'}</p>
              )}
            </div>

            {boostContext && (
              <div className="flex items-center gap-1.5 mb-2 text-[11px] text-brand-300">
                <Zap size={12} /> Grounded in your GEO data
                <button onClick={() => setBoostContext('')} className="ml-1 text-slate-500 hover:text-slate-300">clear</button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                className={inputCls}
                aria-label="What the post is about"
                placeholder="e.g. Announce our new AI visibility report for restaurants"
                value={brief}
                onChange={e => setBrief(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') generate() }}
              />
              <button onClick={generate} className={primaryBtn} disabled={generating || !brief.trim()}>
                <Sparkles size={15} className={generating ? 'animate-pulse' : ''} />
                {generating ? 'Writing…' : 'Generate'}
              </button>
            </div>
            {genError && <p className="text-xs text-rose-400 mt-2">{genError}</p>}
          </div>

          {/* Base post */}
          <div className={`${card} p-5 space-y-4`}>
            <div>
              <label htmlFor="base-text" className="block text-sm font-medium text-white mb-2">Base post</label>
              <textarea
                id="base-text"
                rows={5}
                className={inputCls}
                placeholder="What do you want to share?"
                value={baseText}
                onChange={e => setBaseText(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="media" className="block text-sm font-medium text-white mb-2">
                Media URLs <span className="text-slate-500 font-normal">(one per line, optional)</span>
              </label>
              <textarea
                id="media"
                rows={2}
                className={inputCls}
                placeholder="https://getbrandgeo.com/images/post.png"
                value={mediaRaw}
                onChange={e => setMediaRaw(e.target.value)}
              />
            </div>
          </div>

          {/* Cover image — on-brand card generated from a headline (social-image.js) */}
          <div className={`${card} p-5`}>
            <div className="flex items-center gap-2 mb-3">
              <Image size={16} className="text-brand-400" />
              <h2 className="text-sm font-medium text-white">Cover image</h2>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Generate a clean, on-brand card from a short headline, added to your media above.
              Networks like Instagram, TikTok and Pinterest need an image to publish.
            </p>

            {/* Nudge: without brand colours/logo the card falls back to defaults +
                initials, so push the user to the Brand kit before they generate. */}
            {kitLoaded && (kit.colors.filter(Boolean).length === 0 || !kit.logo_url.trim()) && (
              <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-200/90">
                  <p>
                    For an image that matches your brand, add your{' '}
                    <span className="font-medium">
                      {[
                        kit.colors.filter(Boolean).length === 0 ? 'brand colors' : null,
                        !kit.logo_url.trim() ? 'logo' : null,
                      ].filter(Boolean).join(' and ')}
                    </span>{' '}
                    in the Brand kit first. Without them the card falls back to default colors and initials.
                  </p>
                  <button
                    onClick={() => setTab('brandkit')}
                    className="mt-1.5 min-h-6 text-amber-300 hover:text-amber-200 underline underline-offset-2"
                  >
                    Open Brand kit
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                className={inputCls}
                aria-label="Headline for the image"
                placeholder={firstSentence(baseText) || 'Headline for the image, e.g. Catering for 200+ guests'}
                value={imgHeadline}
                onChange={e => setImgHeadline(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') genImage() }}
              />
              <button onClick={genImage} className={primaryBtn} disabled={imgBusy}>
                <Image size={15} className={imgBusy ? 'animate-pulse' : ''} />
                {imgBusy ? 'Making…' : 'Generate image'}
              </button>
            </div>
            {imgErr && <p className="text-xs text-rose-400 mt-2">{imgErr}</p>}
            {imgPreview && (
              <div className="mt-3">
                <img
                  src={imgPreview}
                  alt="Generated cover"
                  className="w-40 h-40 object-cover rounded-lg border border-dark-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">Added to your media. Generate again to make another.</p>
              </div>
            )}
          </div>

          {/* Platform picker + per-platform overrides */}
          <div className={`${card} p-5`}>
            <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
              <h2 className="text-sm font-medium text-white">Platforms</h2>
              <AllowanceMeter
                label="Channels selected"
                used={selected.length}
                cap={socialChannelLimit(activeClient?.plan ?? 'free', activeClient?.social_channel_limit)}
              />
            </div>
            <div className="flex flex-wrap gap-2 mb-5">
              {visiblePlatforms.map(p => {
                const Icon = p.icon
                const on = selected.includes(p.id)
                const isConnected = connected.has(p.id)
                // Add-on channels (Instagram/TikTok, PRICING-STRATEGY-2026-07 §4) —
                // locked for self-serve plans until the add-on is purchasable
                // (channelBaseAvailable mirrors social-publish.js's
                // channelAllowedForPlan exactly). Admins keep full access
                // (they act on behalf of every plan, incl. Managed+).
                const addonLocked = !isAdmin && channelTier(p.id) === 'addon'
                  && !channelBaseAvailable(activeClient?.plan ?? 'free', p.id)
                if (addonLocked) {
                  return (
                    <button
                      key={p.id}
                      disabled
                      title="Growth PRO add-on. Not yet available for self-serve purchase. Contact us to enable it."
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm border border-dark-700 bg-dark-800/60 text-slate-600 cursor-not-allowed"
                    >
                      <Lock size={13} /> {p.label}
                      <span className="text-[10px] text-slate-600">Add-on</span>
                    </button>
                  )
                }
                return (
                  <button
                    key={p.id}
                    onClick={() => togglePlatform(p.id)}
                    aria-pressed={on}
                    title={isConnected ? 'Connected' : 'Not connected yet. Publishing will fail until it is linked.'}
                    className={[
                      'inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm border transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
                      on
                        ? 'bg-brand-500/15 text-brand-300 border-brand-500/40'
                        : 'bg-dark-700 text-slate-400 border-dark-600 hover:text-slate-200',
                    ].join(' ')}
                  >
                    <Icon size={15} /> {p.label}
                    {!isConnected && <span className="text-[10px] text-warn">not linked</span>}
                  </button>
                )
              })}
            </div>

            {selected.length > 0 && (
              <div className="flex flex-wrap gap-4 mb-5 -mt-2">
                {selected.map(id => (
                  <AllowanceMeter
                    key={id}
                    label={`${platformMeta(id)?.label ?? id} posts/mo`}
                    used={channelPostCounts[id] ?? 0}
                    cap={getPlanLimits(activeClient?.plan ?? 'free').socialPostsPerChannel}
                  />
                ))}
              </div>
            )}

            {selected.length === 0 && (
              <p className="text-xs text-slate-500">Pick a platform to see its version of the post.</p>
            )}

            <div className="space-y-4">
              {selected.map(id => {
                const meta = platformMeta(id)!
                const Icon = meta.icon
                const value = textFor(id)
                const over = value.length > meta.limit
                const isOverride = overrides[id] != null
                return (
                  <div key={id} className="bg-dark-700/40 border border-dark-600 rounded-lg p-4">
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon size={15} className="text-brand-300 shrink-0" />
                        <span className="text-sm text-white font-medium">{meta.label}</span>
                        <span className="text-xs text-slate-500 truncate hidden sm:inline">{meta.hint}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`text-xs ${over ? 'text-rose-400' : 'text-slate-500'}`}>
                          {value.length}/{meta.limit}
                        </span>
                        {isOverride && (
                          <button
                            className="text-xs text-slate-400 hover:text-slate-200"
                            onClick={() => setOverrides(prev => {
                              const next = { ...prev }; delete next[id]; return next
                            })}
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      rows={4}
                      aria-label={`${meta.label} post text`}
                      className={`${inputCls} ${over ? 'border-rose-500/60' : ''}`}
                      value={value}
                      onChange={e => setOverrides(prev => ({ ...prev, [id]: e.target.value }))}
                    />
                  </div>
                )
              })}
            </div>
          </div>

          {/* Schedule + publish */}
          <div className={`${card} p-5`}>
            <div className="flex flex-col sm:flex-row sm:items-end gap-4">
              <div className="flex-1">
                <label htmlFor="sched" className="block text-sm font-medium text-white mb-2">
                  Schedule <span className="text-slate-500 font-normal">(leave empty to publish now)</span>
                </label>
                <input
                  id="sched"
                  type="datetime-local"
                  className={inputCls}
                  value={scheduledAt}
                  onChange={e => setScheduledAt(e.target.value)}
                />
              </div>
              <button
                onClick={publish}
                className={primaryBtn}
                disabled={publishing || !configured || binding?.bound === false}
                title={binding?.bound === false ? 'This client is not linked to a publishing profile yet.' : undefined}
              >
                {scheduledAt ? <CalendarClock size={15} /> : <Send size={15} />}
                {publishing
                  ? 'Working…'
                  : editingPostId
                    ? (scheduledAt ? 'Update schedule' : 'Publish now')
                    : (scheduledAt ? 'Schedule' : 'Publish now')}
              </button>
            </div>

            {result && (
              <div className={`mt-4 rounded-lg border p-3 text-sm ${
                result.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}>
                <p>{result.text}</p>
                {result.targets && result.targets.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {result.targets.map(t => (
                      <li key={t.platform} className="flex items-center gap-2 text-xs text-slate-300">
                        <StatusBadge status={t.status} />
                        <span>{platformMeta(t.platform)?.label ?? t.platform}</span>
                        {t.permalink && (
                          <a href={t.permalink} target="_blank" rel="noopener noreferrer"
                             className="text-brand-300 hover:underline inline-flex items-center gap-1">
                            View <ExternalLink size={11} />
                          </a>
                        )}
                        {t.error && <span className="text-rose-400">{t.error}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── CALENDAR / QUEUE ─────────────────────────────────────────────── */}
      {tab === 'calendar' && (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Scheduled posts and everything published so far.</p>
            <button
              onClick={() => { loadPosts(); loadQueue() }}
              className={secondaryBtn}
              disabled={postsLoading || queueLoading}
            >
              <RefreshCw size={15} className={postsLoading || queueLoading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>

          {actionMsg && (
            <div className={`rounded-lg border p-3 text-sm ${
              actionMsg.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}>
              {actionMsg.text}
            </div>
          )}

          {/* Already scheduled at the provider but NOT created here — e.g. queued
              straight in Ayrshare. Shown read-only so nobody schedules a duplicate. */}
          {externalQueue.length > 0 && (
            <div>
              <h2 className="text-xs uppercase tracking-wider text-slate-500 mb-2">
                Already scheduled elsewhere
              </h2>
              <p className="text-xs text-slate-500 mb-3 max-w-2xl">
                These are queued on the connected accounts but were not created in BrandGEO,
                so they are shown read-only. Check here before scheduling something similar.
              </p>
              <div className="space-y-3">
                {externalQueue.map((p, i) => (
                  <article key={p.ref ?? i} className={`${card} p-4 border-dashed`}>
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm text-slate-200 whitespace-pre-wrap line-clamp-3">
                          {p.text || '(no text)'}
                        </p>
                        <p className="text-xs text-slate-500 mt-2">
                          {p.scheduledAt ? `For ${new Date(p.scheduledAt).toLocaleString()}` : 'No date'}
                          {p.platforms.length > 0 && (
                            <span> · {p.platforms.map(pl => platformMeta(pl)?.label ?? pl).join(', ')}</span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] uppercase tracking-wide text-slate-500 border border-dark-600 rounded px-1.5 py-0.5">
                          Outside BrandGEO
                        </span>
                        <StatusBadge status={p.status} />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {postsLoading && <div className={`${card} p-6 text-sm text-slate-500`}>Loading posts…</div>}

          {!postsLoading && posts.length === 0 && externalQueue.length === 0 && (
            <div className={`${card} p-8 text-center`}>
              <p className="text-white font-medium">Nothing scheduled yet</p>
              <p className="text-sm text-slate-400 mt-1 max-w-md mx-auto">
                Posts you publish or schedule from the Composer show up here with their
                per-platform status, so you can see what went live and what did not.
              </p>
              <button onClick={() => setTab('composer')} className={`${primaryBtn} mt-4`}>
                <Plus size={15} /> Write a post
              </button>
            </div>
          )}

          {[
            { label: 'Scheduled', rows: scheduled },
            { label: 'History', rows: history },
          ].filter(g => g.rows.length > 0).map(group => (
            <div key={group.label}>
              <h2 className="text-xs uppercase tracking-wider text-slate-500 mb-2">{group.label}</h2>
              <div className="space-y-3">
                {group.rows.map(post => (
                  <article key={post.id} className={`${card} p-4`}>
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm text-slate-200 whitespace-pre-wrap line-clamp-3">
                          {post.base_text || '(no base text)'}
                        </p>
                        <p className="text-xs text-slate-500 mt-2">
                          {post.scheduled_at
                            ? `For ${new Date(post.scheduled_at).toLocaleString()}`
                            : new Date(post.created_at).toLocaleString()}
                          {post.source === 'ai' && <span className="ml-2 text-brand-400">AI</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={post.status} />
                        <button
                          onClick={() => refreshStatus(post.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-dark-700 transition-colors"
                          aria-label={`Refresh status for post ${post.id}`}
                          disabled={refreshingId === post.id}
                        >
                          <RefreshCw size={14} className={refreshingId === post.id ? 'animate-spin' : ''} />
                        </button>
                        {post.status === 'scheduled' && (
                          confirmingCancelId === post.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                onClick={() => cancelPost(post.id)}
                                disabled={cancelingId === post.id}
                                className="px-2 py-1 rounded-md text-xs bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 disabled:opacity-50"
                              >
                                {cancelingId === post.id ? 'Canceling…' : 'Confirm cancel'}
                              </button>
                              <button
                                onClick={() => setConfirmingCancelId(null)}
                                disabled={cancelingId === post.id}
                                className="px-2 py-1 rounded-md text-xs text-slate-400 hover:text-slate-200"
                              >
                                Keep
                              </button>
                            </span>
                          ) : (
                            <>
                              <button
                                onClick={() => editPost(post)}
                                className="p-1.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-dark-700 transition-colors"
                                aria-label={`Edit scheduled post ${post.id}`}
                                title="Edit"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                onClick={() => { setConfirmingCancelId(post.id); setActionMsg(null) }}
                                className="p-1.5 rounded-md text-slate-500 hover:text-rose-300 hover:bg-dark-700 transition-colors"
                                aria-label={`Cancel scheduled post ${post.id}`}
                                title="Cancel"
                              >
                                <Ban size={14} />
                              </button>
                            </>
                          )
                        )}
                      </div>
                    </div>

                    {post.targets?.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-dark-700">
                        {post.targets.map(t => {
                          const meta = platformMeta(t.platform)
                          const Icon = meta?.icon ?? Send
                          return (
                            <span key={t.id} className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                              <Icon size={13} />
                              <StatusBadge status={t.status} />
                              {t.permalink && (
                                <a href={t.permalink} target="_blank" rel="noopener noreferrer"
                                   className="text-brand-300 hover:underline inline-flex items-center gap-1">
                                  View <ExternalLink size={11} />
                                </a>
                              )}
                              {t.error && <span className="text-rose-400 truncate max-w-[16rem]">{t.error}</span>}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
