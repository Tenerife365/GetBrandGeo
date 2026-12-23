/**
 * Account.tsx: the client's profile page (viewer or admin).
 * Header reads as the brand's own profile (logo + brand name + site + plan).
 * Shows plan-as-blocks with the current tier highlighted, subscription status +
 * billing dates (started / paid-until, manual for non-Stripe Managed clients,
 * editable by admins), change-email, and a secure change-password flow.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Mail, CreditCard, KeyRound, Loader2, Check, ShieldCheck, Globe, RefreshCw, Crown, Pencil, Gift, Trash2,
  Archive, AlertTriangle,
  SearchCheck, ChevronRight,
} from 'lucide-react'
import { supabase, isDemoMode } from '../lib/supabase'
import { useClient, type Client } from '../lib/clientContext'
import WalletPanel from '../components/WalletPanel'
import { PLAN_LABELS, ASSIGNABLE_PLANS, isWalletPlan, featureUnlockPlan, type Plan, isInternalResearch, INTERNAL_RESEARCH_LABEL, INTERNAL_RESEARCH_PLAN_SOURCE, RESEARCH_CATEGORY } from '../lib/planConfig'
import { PageTitle } from '../components/Typography'
import {
  buttonClasses, Card, SectionHeader, Badge, Button, IconButton, Combobox, MultiCombobox, SkeletonBlock,
} from '../components/ui'
import { useLocations, LocationFlag } from '../lib/locationsContext'
import { locationLabel, promptCountLabel } from '../lib/locations'
import { MARKETS } from '../lib/markets'
import { buildMarketOptions, buildRegionOptions } from '../lib/marketOptions'
import BrandLogo from '../components/BrandLogo'
import BrandLogoSettings from '../components/BrandLogoSettings'
import PromotionsPanel from '../components/PromotionsPanel'
import McpAccessSection from '../components/McpAccessSection'

interface ClientEvent {
  id: number
  type: string
  from_plan: string | null
  to_plan: string | null
  created_at: string
  meta: { grant_until?: string | null; note?: string | null } | null
}

const GRANT_TYPE_LABELS: Record<string, string> = {
  manual: 'Assign plan', trial: 'Free trial', comp: 'Complimentary', stripe: 'Stripe', signup: 'Signup', expired: 'Expired',
  package: 'Package', internal_research: INTERNAL_RESEARCH_LABEL,
}

/** Plan ladder for the "plans as blocks" section, display prices only (source
 *  of truth for billing is Stripe / PRICING-STRATEGY-2026-07.md §2). 'pro' is
 *  deliberately excluded here (legacy, no new signups, see planConfig.ts) and
 *  re-appended dynamically below ONLY for a client still on it, so existing Pro
 *  clients keep seeing their tier highlighted without it being offered to anyone
 *  else as an upgrade target. */
const PLAN_TIERS: { id: string; label: string; price: string }[] = [
  { id: 'free',       label: 'Free',       price: '€0' },
  // `radar` added 2026-07-31 (bg-verify F4). Without it `currentIdx` resolves to
  // -1 for a Radar client, so they see no current plan and no upgrade CTA on
  // their own account page. That was already reachable before the tier was
  // buyable, because both admin plan pickers enumerate PLAN_ORDER rather than
  // this list, so an admin could assign Radar to someone the page could not
  // then describe.
  { id: 'radar',      label: 'Radar',      price: '€29 / mo' },
  { id: 'essentials', label: 'Essentials', price: '€99 / mo' },
  { id: 'growth',     label: 'Growth',     price: '€299 / mo' },
  { id: 'growth_pro', label: 'Growth PRO', price: '€449 / mo' },
  { id: 'managed',    label: 'Managed',    price: 'Custom offer' },
  { id: 'enterprise', label: 'Enterprise', price: 'Custom' },
]
const PRO_TIER_LEGACY = { id: 'pro', label: 'Pro (legacy)', price: 'Custom offer' }

function domainOf(url?: string | null): string | null {
  if (!url) return null
  try {
    const u = url.includes('://') ? url : `https://${url}`
    return new URL(u).hostname.replace(/^www\./, '')
  } catch { return null }
}

/** Format a Stripe unix-seconds timestamp. */
const fmtUnix = (unixSec: number) =>
  new Date(unixSec * 1000).toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' })

/** Format a date string (YYYY-MM-DD or a full timestamp). Returns null if unusable. */
const fmtDateStr = (s?: string | null): string | null => {
  if (!s) return null
  const d = new Date(s)
  if (isNaN(d.getTime())) return null
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' })
}

interface SubInfo {
  active?: boolean
  status?: string
  current_period_end?: number
  cancel_at_period_end?: boolean
}

/**
 * Locations section (docs/design/multi-location-ui-2026-11-13.md section 8).
 * Same list, add and archive as the sidebar, through useLocations only. Errors
 * show the message the context already mapped through locationErrorMessage.
 */
function LocationsSection({ plan, isAdmin, onUpgrade }: { plan: string; isAdmin: boolean; onUpgrade?: () => void }) {
  const { locations, limit, used, status, refresh, canEdit, add, archive, setPrimary, setSelected } = useLocations()
  const { activeClientId, refreshClients } = useClient()
  const [error, setError] = useState<string | null>(null)
  const [live, setLive] = useState('')
  const [hintId, setHintId] = useState<number | null>(null)
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [pickMarket, setPickMarket] = useState<string | null>(null)
  const [pickRegions, setPickRegions] = useState<string[]>([])
  const rowRefs = useRef<Record<number, HTMLLIElement | null>>({})

  const planLabel = PLAN_LABELS[(plan || 'free') as Plan] ?? plan
  const finiteLimit = Number.isFinite(limit) && limit < 1000
  const atLimit = finiteLimit && used >= limit
  const liveKeys = new Set(locations.map(l => `${l.market_id}|${l.region_id}`))
  const marketsLeft = MARKETS.filter(m => !m.regions.every(r => liveKeys.has(`${m.id}|${r.id}`)))
  const pickedMarket = pickMarket ? MARKETS.find(m => m.id === pickMarket) ?? null : null
  const slotsLeft = finiteLimit ? Math.max(0, limit - used) : 25
  const regionMax = isAdmin ? 25 : Math.min(25, slotsLeft)

  // Focus follows the inline confirm: into it on open.
  useEffect(() => {
    if (confirmId !== null) document.getElementById('acct-loc-confirm-btn')?.focus()
  }, [confirmId])

  const startPick = (marketId: string) => {
    setError(null)
    const m = MARKETS.find(x => x.id === marketId)
    if (!m) return
    if (m.regions.length <= 1) {
      void (async () => {
        setBusy(true)
        const r = await add(m.id, ['ALL'])
        setBusy(false)
        if (!r.ok) setError(r.message)
        else setLive(`${m.label} added`)
      })()
      return
    }
    setPickMarket(m.id)
    setPickRegions(liveKeys.has(`${m.id}|ALL`) ? [] : ['ALL'])
  }

  const submitPick = async () => {
    if (!pickedMarket || pickRegions.length === 0) return
    setBusy(true)
    const r = await add(pickedMarket.id, pickRegions)
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    setLive(`${pickRegions.length === 1 ? '1 location' : `${pickRegions.length} locations`} added`)
    setPickMarket(null)
    setPickRegions([])
  }

  const doArchive = async (id: number, label: string) => {
    // Focus goes to the next row's archive button, else the Add input, because the
    // row that held it is about to disappear.
    const archivable = locations.filter(l => !l.is_primary)
    const at = archivable.findIndex(l => l.id === id)
    const nextId = at >= 0 ? archivable[at + 1]?.id : undefined
    setError(null)
    setHintId(null)
    setBusy(true)
    const r = await archive(id)
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    setLive(`${label} archived`)
    requestAnimationFrame(() => {
      const next = nextId !== undefined
        ? rowRefs.current[nextId]?.querySelector<HTMLButtonElement>('button[aria-label^="Archive "]')
        : null
      if (next) next.focus(); else document.getElementById('acct-loc-add')?.focus()
    })
  }

  const doMakePrimary = async (id: number, label: string) => {
    setError(null)
    setBusy(true)
    const r = await setPrimary(id)
    setBusy(false)
    if (!r.ok) { setError(r.message); return }
    // clients.default_market_id and default_region_id follow the primary on the server:
    // re-read the client so the sidebar and the other pages show the new primary.
    await refreshClients(activeClientId)
    setConfirmId(null)
    setLive(`${label} is now the primary location`)
    requestAnimationFrame(() => rowRefs.current[id]?.focus())
  }

  const closeConfirm = (id: number) => {
    setConfirmId(null)
    requestAnimationFrame(() => document.getElementById(`acct-loc-mp-${id}`)?.focus())
  }

  return (
    <Card pad="feature" className="mb-6">
      <section aria-label="Locations">
        <SectionHeader
          title="Locations"
          count={used}
          description={`Where your prompts are asked from.${finiteLimit ? ` ${used} of ${limit} on ${planLabel}.` : ''}`}
        />
        <div className="sr-only" role="status" aria-live="polite">{live}</div>
        {error && <p role="alert" className="m-0 mt-2 text-meta text-neg">{error}</p>}

        {status === 'loading' && (
          <ul role="list" className="mt-3 divide-y divide-line rounded-card border border-line bg-surface">
            {[0, 1].map(i => (
              <li key={i} className="min-h-[56px] px-4 py-3 flex items-center"><SkeletonBlock className="h-4 w-1/2" /></li>
            ))}
          </ul>
        )}

        {status === 'error' && (
          <div className="mt-3 flex items-center gap-3 rounded-control border border-line p-3">
            <AlertTriangle size={16} aria-hidden="true" className="text-warn shrink-0" />
            <span className="text-body text-ink flex-1">Could not load locations.</span>
            <Button variant="secondary" size="sm" onClick={() => { void refresh() }}>Retry</Button>
          </div>
        )}

        {status === 'ready' && (
          <>
            <ul role="list" className="mt-3 divide-y divide-line rounded-card border border-line bg-surface">
              {locations.map(l => {
                const label = locationLabel(l)
                const blocked = l.active_prompts > 0
                return (
                  <li
                    key={l.id}
                    ref={el => { rowRefs.current[l.id] = el }}
                    tabIndex={-1}
                    className="min-h-[56px] px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2 outline-none"
                  >
                    <LocationFlag marketId={l.market_id} size={16} />
                    <span className="text-body text-ink min-w-0 truncate" title={label}>{label}</span>
                    {l.is_primary && <Badge tone="neutral">Primary</Badge>}
                    <span className="text-meta text-ink-2 tabular-nums">{promptCountLabel(l.active_prompts)}</span>
                    {canEdit && !l.is_primary && (
                      <div className="flex items-center gap-2 ml-auto">
                        {isAdmin && (
                          <Button
                            id={`acct-loc-mp-${l.id}`}
                            variant="tertiary"
                            size="sm"
                            aria-label={`Make ${label} the primary location`}
                            onClick={() => { setError(null); setHintId(null); setConfirmId(l.id) }}
                          >
                            Make primary
                          </Button>
                        )}
                        <IconButton
                          icon={Archive}
                          label={`Archive ${label}`}
                          aria-disabled={blocked}
                          disabled={busy && !blocked}
                          onClick={() => {
                            if (blocked) { setHintId(l.id); return }
                            void doArchive(l.id, label)
                          }}
                        />
                      </div>
                    )}
                    {hintId === l.id && blocked && (
                      <p className="w-full m-0 text-meta text-ink-2">
                        {`Archive its ${promptCountLabel(l.active_prompts)} first. A location is removed only when it is empty.`}
                        {' '}
                        <Link to="/prompts" onClick={() => setSelected([l.id])} className="text-accent-ink underline">Open prompts</Link>
                      </p>
                    )}
                    {confirmId === l.id && (
                      <div
                        role="group"
                        aria-label={`Make ${label} the primary location`}
                        className="w-full mt-1 rounded-control bg-surface-2 border border-line p-3 space-y-2"
                        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); closeConfirm(l.id) } }}
                      >
                        <p className="m-0 text-body text-ink">
                          {`New prompts will be asked from ${label} by default. Existing prompts keep their location.`}
                        </p>
                        <div className="flex items-center gap-2">
                          <Button id="acct-loc-confirm-btn" variant="primary" size="sm" loading={busy} onClick={() => { void doMakePrimary(l.id, label) }}>
                            Make primary
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => closeConfirm(l.id)}>Cancel</Button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>

            {isDemoMode && <p className="m-0 mt-3 text-meta text-ink-3">Not available in the demo</p>}

            {canEdit && (
              <div className="mt-4 space-y-2">
                {atLimit && !isAdmin ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="m-0 text-meta text-ink-2">{`Location limit reached on ${planLabel}.`}</p>
                    {onUpgrade && <Button variant="secondary" size="sm" onClick={onUpgrade}>Upgrade</Button>}
                  </div>
                ) : (
                  <>
                    {atLimit && isAdmin && (
                      <p className="m-0 text-meta text-ink-2">{`${used} of ${limit} on ${planLabel}. Admin can add more.`}</p>
                    )}
                    {pickedMarket ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-meta text-ink-2">
                          <LocationFlag marketId={pickedMarket.id} size={16} />
                          <span>{pickedMarket.label}</span>
                        </div>
                        <MultiCombobox
                          size="md"
                          options={buildRegionOptions(pickedMarket)}
                          values={pickRegions}
                          onChange={setPickRegions}
                          ariaLabel={`Regions in ${pickedMarket.label}`}
                          placeholder="Pick regions"
                          exclusiveValue="ALL"
                          disabledReasons={Object.fromEntries(
                            pickedMarket.regions.filter(r => liveKeys.has(`${pickedMarket.id}|${r.id}`)).map(r => [r.id, 'Added']),
                          )}
                          maxSelected={regionMax}
                          maxReason="Limit reached"
                        />
                        <div className="flex items-center gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            loading={busy}
                            disabled={pickRegions.length === 0}
                            onClick={() => { void submitPick() }}
                          >
                            {pickRegions.length > 1 ? `Add ${pickRegions.length}` : 'Add'}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => { setPickMarket(null); setPickRegions([]) }}>Cancel</Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <label htmlFor="acct-loc-add" className="block text-meta text-ink-2">Add a location</label>
                        <Combobox
                          id="acct-loc-add"
                          size="md"
                          clearOnSelect
                          options={buildMarketOptions(marketsLeft)}
                          value={null}
                          onChange={startPick}
                          ariaLabel="Add a location"
                          placeholder="Type a country"
                        />
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </Card>
  )
}

export default function Account() {
  const { activeClient, activeClientId, isAdmin, patchClient, refreshClients, activeBrandAccountKind } = useClient()
  // A link to one part of the page (/account#integrations). Layout scrolls <main>
  // to the top on a route change, so this runs just after it.
  const { hash } = useLocation()
  useEffect(() => {
    const id = hash.slice(1)
    if (!id) return
    const timer = window.setTimeout(() => {
      const el = document.getElementById(id)
      const main = document.getElementById('main-content')
      if (el && main) main.scrollTo({ top: main.scrollTop + el.getBoundingClientRect().top - main.getBoundingClientRect().top - 24 })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [hash])
  // Agency spec section 8, guard 1: self-serve billing only on a direct account.
  // 'agency', 'unknown' (loading or read error) and null (admin) all hide it.
  const selfServeBilling = activeBrandAccountKind === 'direct'
  const brandName = activeClient?.name ?? 'Your brand'
  const website = activeClient?.brand_website ?? null
  const domain = domainOf(website)
  // Demo mode has no client row to patch, so the Brand logo card previews here.
  const [demoLogo, setDemoLogo] = useState<Pick<Client, 'logo_url' | 'logo_source' | 'logo_checked_at'>>({ logo_url: null, logo_source: null, logo_checked_at: null })
  const logo = isDemoMode ? demoLogo : {
    logo_url: activeClient?.logo_url ?? null,
    logo_source: activeClient?.logo_source ?? null,
    logo_checked_at: activeClient?.logo_checked_at ?? null,
  }
  const [email, setEmail] = useState('')
  const [sub, setSub] = useState<SubInfo | null>(null)

  // billing dates (admin editor), localDates overrides activeClient after a save
  const [localDates, setLocalDates] = useState<{ started: string | null; paid: string | null } | null>(null)
  const [editingDates, setEditingDates] = useState(false)
  const [startedInput, setStartedInput] = useState('')
  const [paidInput, setPaidInput] = useState('')
  const [datesSaving, setDatesSaving] = useState(false)
  const [datesMsg, setDatesMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // change email
  const [newEmail, setNewEmail] = useState('')
  const [emailSaving, setEmailSaving] = useState(false)
  const [emailMsg, setEmailMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // change password (current pw -> emailed code -> new pw)
  const [oldPw, setOldPw] = useState('')
  const [pw1, setPw1] = useState('')
  const [pw2, setPw2] = useState('')
  const [pwStage, setPwStage] = useState<'form' | 'code'>('form')
  const [pwCode, setPwCode] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const [billingLoading, setBillingLoading] = useState(false)

  // ── Admin: manage plan / grant a trial or comp ──────────────────────────────
  const [planInput, setPlanInput] = useState<Plan>('free')
  const [grantType, setGrantType] = useState<'manual' | 'trial' | 'comp'>('manual')
  const [grantDays, setGrantDays] = useState(30)
  const [planNote, setPlanNote] = useState('')
  const [notifyClient, setNotifyClient] = useState(true)
  const [planMessage, setPlanMessage] = useState('')
  const [planSaving, setPlanSaving] = useState(false)
  const [planMsg, setPlanMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [events, setEvents] = useState<ClientEvent[]>([])
  const [clientUsers, setClientUsers] = useState<{ email: string | null; role: string; last_sign_in_at: string | null; confirmed: boolean }[]>([])

  // Admin: delete-account (danger zone)
  const [delConfirm, setDelConfirm] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [delMsg, setDelMsg] = useState<{ ok: boolean; text: string } | null>(null)

  // Reset any local date override when switching clients.
  useEffect(() => { setLocalDates(null); setEditingDates(false); setDatesMsg(null) }, [activeClientId])

  // Seed + reset the plan editor when the client changes.
  useEffect(() => {
    setPlanInput((activeClient?.plan as Plan) ?? 'free')
    setGrantType('manual'); setGrantDays(30); setPlanNote(''); setPlanMessage('')
    setNotifyClient(true); setPlanMsg(null)
    setDelConfirm(''); setDelMsg(null); setDeleting(false)
  }, [activeClientId, activeClient?.plan])

  // Admin: recent plan-change audit trail for this client.
  const loadEvents = useCallback(async () => {
    if (!isAdmin || !activeClientId || isDemoMode) { setEvents([]); return }
    try {
      const { data } = await supabase
        .from('client_events')
        .select('id, type, from_plan, to_plan, created_at, meta')
        .eq('client_id', activeClientId)
        .order('created_at', { ascending: false })
        .limit(6)
      setEvents((data as ClientEvent[]) ?? [])
    } catch { setEvents([]) } // table not migrated yet
  }, [isAdmin, activeClientId])
  useEffect(() => { loadEvents() }, [loadEvents])

  // Admin: the login users attached to this client (email + last sign-in), so a
  // wrong/test address on file is visible without opening Supabase.
  const loadClientUsers = useCallback(async () => {
    if (!isAdmin || !activeClientId || isDemoMode) { setClientUsers([]); return }
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token ?? ''
      const res = await fetch('/.netlify/functions/client-users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ client_id: activeClientId }),
      })
      if (res.ok) { const d = await res.json(); setClientUsers(d.users ?? []) } else setClientUsers([])
    } catch { setClientUsers([]) }
  }, [isAdmin, activeClientId])
  useEffect(() => { loadClientUsers() }, [loadClientUsers])

  const grantEndPreview = (() => {
    if (grantType === 'manual') return null
    const d = new Date(); d.setDate(d.getDate() + grantDays)
    return d.toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' })
  })()

  const savePlan = async () => {
    setPlanMsg(null); setPlanSaving(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token ?? ''
      const res = await fetch('/.netlify/functions/set-client-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          client_id: activeClientId,
          plan: planInput,
          grant_type: grantType,
          ...(grantType !== 'manual' ? { period_days: grantDays } : {}),
          note: planNote || null,
          notify: notifyClient,
          message: planMessage || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || (data as { error?: string }).error) {
        throw new Error((data as { error?: string }).error || 'Could not update the plan.')
      }
      const d = data as { plan_source?: string; plan_grant_until?: string | null; warning?: string; email?: { sent?: boolean; skipped?: boolean } }
      patchClient(activeClientId, {
        plan: planInput, plan_source: d.plan_source ?? grantType, plan_grant_until: d.plan_grant_until ?? null,
      })
      const parts = [`Plan set to ${PLAN_LABELS[planInput]}.`]
      if (notifyClient) parts.push(d.email?.sent ? 'Client notified by email + banner.' : d.email?.skipped ? 'Banner shown; email skipped (no client email on file).' : 'Client banner shown.')
      if (d.warning) parts.push(d.warning)
      setPlanMsg({ ok: true, text: parts.join(' ') })
      loadEvents()
    } catch (e) {
      setPlanMsg({ ok: false, text: (e as Error).message })
    } finally {
      setPlanSaving(false)
    }
  }

  const deleteAccount = async () => {
    if (deleting) return
    setDelMsg(null); setDeleting(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token ?? ''
      const res = await fetch('/.netlify/functions/delete-client', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ client_id: activeClientId, confirm: delConfirm.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || (data as { error?: string }).error) throw new Error((data as { error?: string }).error || 'Could not delete the account.')
      const warnings = (data as { warnings?: string[] }).warnings
      setDelMsg({
        ok: true,
        text: `Deleted "${(data as { name?: string }).name ?? 'the account'}".${warnings?.length ? ` (${warnings.length} warning(s) logged.)` : ''} Reloading…`,
      })
      setTimeout(() => window.location.reload(), 1400)  // re-init picks a remaining client
    } catch (e) {
      setDelMsg({ ok: false, text: (e as Error).message })
      setDeleting(false)
    }
  }

  // Load the signed-in user's email.
  useEffect(() => {
    if (isDemoMode) { setEmail('demo@getbrandgeo.com'); return }
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''))
  }, [activeClientId])

  // Subscription status + renewal date (Netlify function → Stripe). No-ops in dev
  // preview (functions don't run under `vite`); shows after deploy. Only relevant
  // for Stripe self-serve clients; Managed/Pro are covered by the manual dates below.
  useEffect(() => {
    if (isDemoMode || !activeClientId) return
    ;(async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token ?? ''
        const res = await fetch('/.netlify/functions/get-subscription', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ client_id: activeClientId }),
        })
        if (res.ok) setSub(await res.json())
      } catch { /* function unavailable (e.g. dev), just hide the date */ }
    })()
  }, [activeClientId])

  const openBilling = async () => {
    if (billingLoading) return
    setBillingLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token ?? ''
      const res = await fetch('/.netlify/functions/create-portal-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ client_id: activeClientId }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.url) { window.location.href = data.url; return }
      alert(data?.error || 'Could not open the billing portal. Please try again.')
    } catch { alert('Could not open the billing portal. Please try again.') }
    setBillingLoading(false)
  }

  const changeEmail = async () => {
    setEmailMsg(null)
    if (!/^\S+@\S+\.\S+$/.test(newEmail.trim())) { setEmailMsg({ ok: false, text: 'Enter a valid email address.' }); return }
    setEmailSaving(true)
    const { error } = await supabase.auth.updateUser({ email: newEmail.trim() })
    setEmailSaving(false)
    if (error) { setEmailMsg({ ok: false, text: error.message }); return }
    setNewEmail('')
    setEmailMsg({ ok: true, text: 'Confirmation sent. Check both your old and new inbox to complete the change.' })
  }

  // Step 1: verify the current password, then email a confirmation code.
  const startPasswordChange = async () => {
    setPwMsg(null)
    if (!oldPw)          { setPwMsg({ ok: false, text: 'Enter your current password.' }); return }
    if (pw1.length < 8)  { setPwMsg({ ok: false, text: 'New password must be at least 8 characters.' }); return }
    if (pw1 !== pw2)     { setPwMsg({ ok: false, text: 'The two new passwords do not match.' }); return }
    setPwSaving(true)
    const { error: signErr } = await supabase.auth.signInWithPassword({ email, password: oldPw })
    if (signErr) { setPwSaving(false); setPwMsg({ ok: false, text: 'Your current password is incorrect.' }); return }
    const { error: reauthErr } = await supabase.auth.reauthenticate()
    setPwSaving(false)
    if (reauthErr) { setPwMsg({ ok: false, text: reauthErr.message }); return }
    setPwStage('code')
    setPwMsg({ ok: true, text: 'We emailed you a confirmation code. Enter it below to finish.' })
  }

  // Step 2: apply the new password with the emailed code (nonce).
  const confirmPasswordChange = async () => {
    setPwMsg(null)
    if (!pwCode.trim()) { setPwMsg({ ok: false, text: 'Enter the code from your email.' }); return }
    setPwSaving(true)
    const { error } = await supabase.auth.updateUser({ password: pw1, nonce: pwCode.trim() })
    setPwSaving(false)
    if (error) { setPwMsg({ ok: false, text: error.message }); return }
    setOldPw(''); setPw1(''); setPw2(''); setPwCode(''); setPwStage('form')
    setPwMsg({ ok: true, text: 'Password updated.' })
  }

  /**
   * null when no client record is loaded, NOT an em dash. The old '-' fallback was
   * rendered straight into "{planLabel} plan" in the header, which read as the
   * broken string "- plan" rather than as an absence (UI/UX audit 2026-07-30, F4).
   * Every consumer below now words its own empty case.
   */
  // An internal research workspace shows as that, never as the 'pro' plan it
  // carries only to pick research engines (ruling 2026-11-25).
  const planLabel: string | null = activeClient
    ? (isInternalResearch(activeClient)
        ? INTERNAL_RESEARCH_LABEL
        : (PLAN_LABELS[activeClient.plan as keyof typeof PLAN_LABELS] ?? activeClient.plan))
    : null
  // Mirrors set-client-plan.js isInternalResearchLocked: the server refuses a
  // plan change on such a row until its category leaves Research.
  const internalResearchLocked = !!activeClient
    && activeClient.plan_source === INTERNAL_RESEARCH_PLAN_SOURCE
    && activeClient.category === RESEARCH_CATEGORY
  const hasStripe = !!activeClient?.stripe_customer_id
  // Show the legacy Pro block only for a client still on it (see PLAN_TIERS comment
  // above). Insert it where planConfig.ts's PLAN_ORDER puts it, before Enterprise,
  // not appended last, otherwise currentIdx lands on the final block and Enterprise
  // stops reading as an upgrade for the one client type that can still be on Pro.
  const displayedTiers = activeClient?.plan === 'pro'
    ? PLAN_TIERS.flatMap(t => t.id === 'enterprise' ? [PRO_TIER_LEGACY, t] : [t])
    : PLAN_TIERS
  const onWallet = isWalletPlan(activeClient?.plan)
  const currentIdx = displayedTiers.findIndex(p => p.id === activeClient?.plan)

  // Self-serve tiers have a real checkout: getbrandgeo.com/#pricing, gated behind
  // accept-terms per the standing C3 ruling (docs/growth/outbound-infra.md and
  // CLAUDE.md's Stripe migration notes). Managed and Enterprise stay email, since
  // those are done-for-you plans with no self-serve checkout to send anyone to.
  const SELF_SERVE_UPGRADE_TARGETS: string[] = ['radar', 'essentials', 'growth', 'growth_pro']

  const upgradeTo = (tier: { id: string; label: string }) => {
    // Never reach checkout or the billing portal off a direct account. The callers
    // are already gated on selfServeBilling; this guard is the last line behind them.
    if (!selfServeBilling) {
      window.location.href = `mailto:support@getbrandgeo.com?subject=${encodeURIComponent(`Plan change: ${tier.label}`)}`
      return
    }
    if (hasStripe) { openBilling(); return }
    if (SELF_SERVE_UPGRADE_TARGETS.includes(tier.id)) {
      window.open('https://getbrandgeo.com/#pricing', '_blank', 'noopener,noreferrer')
      return
    }
    window.location.href =
      `mailto:support@getbrandgeo.com?subject=${encodeURIComponent(`Upgrade to ${tier.label}`)}`
  }

  // ── Effective billing dates ────────────────────────────────────────────────
  const startedRaw = localDates ? localDates.started : (activeClient?.subscription_started_at ?? null)
  const paidRaw    = localDates ? localDates.paid    : (activeClient?.paid_until ?? null)
  const startedStr = fmtDateStr(startedRaw ?? activeClient?.created_at)  // fall back to record creation
  const paidUntilStr = paidRaw
    ? fmtDateStr(paidRaw)
    : (sub?.active && sub.current_period_end ? fmtUnix(sub.current_period_end) : null)

  const openDateEditor = () => {
    setStartedInput((startedRaw ?? activeClient?.created_at ?? '').slice(0, 10))
    setPaidInput(paidRaw ?? '')
    setDatesMsg(null)
    setEditingDates(true)
  }

  const saveDates = async () => {
    setDatesMsg(null); setDatesSaving(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token ?? ''
      const res = await fetch('/.netlify/functions/set-client-billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          client_id: activeClientId,
          subscription_started_at: startedInput || null,
          paid_until: paidInput || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error((data as { error?: string }).error || 'Could not save dates.')
      setLocalDates({ started: startedInput || null, paid: paidInput || null })
      setEditingDates(false)
      setDatesMsg({ ok: true, text: 'Billing dates saved.' })
    } catch (e) {
      setDatesMsg({ ok: false, text: (e as Error).message })
    } finally {
      setDatesSaving(false)
    }
  }

  const inputCls = 'w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500'
  const primaryBtn = 'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-accent-strong text-on-accent hover:bg-accent-strong-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed'

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-3xl mx-auto">
      {/* Header, brand identity: logo + name + site + plan */}
      <div className="flex items-center gap-4 mb-8">
        <BrandLogo name={brandName} website={website} logoUrl={logo.logo_url} sizeClass="w-14 h-14" roundedClass="rounded-2xl" textClass="text-lg" />
        <div className="min-w-0">
          <PageTitle className="truncate">{brandName}</PageTitle>
          <p className="text-sm text-slate-400 mt-0.5 truncate flex items-center gap-2 flex-wrap">
            {domain && (
              <a href={`https://${domain}`} target="_blank" rel="noopener noreferrer"
                className="text-brand-400 hover:text-brand-300 inline-flex items-center gap-1">
                <Globe size={13} /> {domain}
              </a>
            )}
            {domain && <span className="text-slate-600">·</span>}
            <span>{!planLabel ? 'No plan set' : onWallet ? planLabel : `${planLabel} plan`}</span>
          </p>
        </div>
      </div>

      {/* Profile */}
      <div className="bg-dark-800 rounded-xl p-6 mb-6">
        <h2 className="text-sm font-semibold text-slate-300 mb-4">Profile</h2>
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-5">
          <Field icon={<Globe size={15} />}       label="Website"      value={domain}      emptyLabel="No website on file" />
          <Field icon={<Mail size={15} />}        label="Email"        value={email}       emptyLabel="No email on file" />
          <Field icon={<ShieldCheck size={15} />} label="Access level" value={isAdmin ? 'Admin' : 'Member'} />
          <Field icon={<CreditCard size={15} />}  label="Current plan" value={planLabel}   emptyLabel="Not set" />
        </div>
      </div>

      {/* Brand logo: re-detect, paste a link, or upload (client-logo.js) */}
      {(activeClient || isDemoMode) && (
        <BrandLogoSettings
          clientId={activeClient?.id ?? activeClientId}
          name={brandName}
          website={website}
          logoUrl={logo.logo_url ?? null}
          logoSource={logo.logo_source ?? null}
          logoCheckedAt={logo.logo_checked_at ?? null}
          isAdmin={isAdmin}
          onChange={(cid, patch) => { if (isDemoMode) setDemoLogo(patch); else patchClient(cid, patch) }}
          onBatchDone={() => { void refreshClients(activeClient?.id) }}
        />
      )}

      {/* Pay per check: a balance instead of a plan. Admins see both. */}
      {onWallet && (
        <div className="bg-dark-800 rounded-xl p-6 mb-6">
          <h2 className="text-sm font-semibold text-slate-300 mb-4">Balance</h2>
          <WalletPanel clientId={activeClientId} />
        </div>
      )}

      {/* Plan & billing */}
      {(!onWallet || isAdmin) && <div className="bg-dark-800 rounded-xl p-6 mb-6">
        <h2 className="text-sm font-semibold text-slate-300 mb-1">Plan &amp; billing</h2>

        {/* Subscription status line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs mb-4">
          {sub?.active ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Active subscription
              </span>
              {sub.current_period_end && (
                <span className="text-slate-500">
                  · {sub.cancel_at_period_end ? 'ends' : 'renews'} on{' '}
                  <span className="text-slate-300">{fmtUnix(sub.current_period_end)}</span>
                </span>
              )}
            </>
          ) : (
            planLabel
              ? <span className="text-slate-500">You&apos;re on the <span className="text-slate-300 font-medium">{planLabel}</span> plan.</span>
              : <span className="text-slate-500">No plan is set on this account yet.</span>
          )}
          {hasStripe && selfServeBilling && (
            <button onClick={openBilling} disabled={billingLoading}
              className="ml-auto inline-flex items-center gap-1.5 text-brand-400 hover:text-brand-300 font-medium">
              {billingLoading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
              Manage &amp; renew
            </button>
          )}
        </div>

        {/* Billing dates, client since / paid until (manual for non-Stripe clients) */}
        <div className="flex flex-wrap items-center gap-x-10 gap-y-3 mb-5 pb-5 border-b border-dark-700">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-0.5">Client since</div>
            <div className={`text-sm font-medium ${startedStr ? 'text-slate-200' : 'text-slate-300 italic'}`}>{startedStr ?? 'Not set'}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-0.5">Paid until</div>
            <div className={`text-sm font-medium ${paidUntilStr ? 'text-slate-200' : 'text-slate-500'}`}>{paidUntilStr ?? 'Not set'}</div>
          </div>
          {isAdmin && !editingDates && (
            <button onClick={openDateEditor}
              className="ml-auto inline-flex items-center gap-1.5 text-xs text-brand-400 hover:text-brand-300 font-medium">
              <Pencil size={12} /> Edit dates
            </button>
          )}
          {datesMsg && !editingDates && (
            <span className={`text-xs w-full ${datesMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{datesMsg.text}</span>
          )}
        </div>

        {/* Admin date editor */}
        {isAdmin && editingDates && (
          <div className="mb-5 pb-5 border-b border-dark-700">
            <div className="grid sm:grid-cols-2 gap-4 max-w-md">
              <label className="block">
                <span className="block text-[10px] uppercase tracking-wide text-slate-500 mb-1">Client since</span>
                <input type="date" value={startedInput} onChange={e => setStartedInput(e.target.value)} className={inputCls} />
              </label>
              <label className="block">
                <span className="block text-[10px] uppercase tracking-wide text-slate-500 mb-1">Paid until</span>
                <input type="date" value={paidInput} onChange={e => setPaidInput(e.target.value)} className={inputCls} />
              </label>
            </div>
            <div className="flex items-center gap-3 mt-3">
              <button onClick={saveDates} disabled={datesSaving} className={primaryBtn}>
                {datesSaving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save dates
              </button>
              <button onClick={() => { setEditingDates(false); setDatesMsg(null) }}
                className="text-xs text-slate-500 hover:text-slate-300">Cancel</button>
              {datesMsg && <span className={`text-xs ${datesMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{datesMsg.text}</span>}
            </div>
            <p className="text-[11px] text-slate-600 mt-2">Leave a field empty to clear it. Used for Managed/Pro clients billed outside the self-serve card flow.</p>
          </div>
        )}

        {/* Plans as blocks, current highlighted, higher tiers upgradeable */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {displayedTiers.map((tier, i) => {
            const isCurrent = tier.id === activeClient?.plan
            const isUpgrade = currentIdx >= 0 && i > currentIdx
            return (
              <div key={tier.id}
                className={`rounded-xl p-4 border flex flex-col ${
                  isCurrent
                    ? 'border-brand-500/50 bg-brand-500/10 ring-1 ring-brand-500/30'
                    : 'border-dark-700 bg-dark-800'
                }`}>
                <div className="flex items-center gap-1.5">
                  <span className={`text-sm font-semibold ${isCurrent ? 'text-brand-200' : 'text-slate-200'}`}>{tier.label}</span>
                  {isCurrent && <Crown size={12} className="text-brand-300" />}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{tier.price}</div>
                {isCurrent ? (
                  <span className="mt-3 text-[10px] font-bold uppercase tracking-wide text-brand-300">Your plan</span>
                ) : isUpgrade ? (
                  selfServeBilling ? (
                    <button onClick={() => upgradeTo(tier)}
                      className="mt-3 text-xs font-medium text-brand-400 hover:text-brand-300 text-left">
                      Upgrade →
                    </button>
                  ) : null
                ) : (
                  <span className="mt-3 text-[10px] text-slate-600">Included below</span>
                )}
              </div>
            )
          })}
        </div>
        {selfServeBilling && !hasStripe && (
          <p className="text-[11px] text-slate-600 mt-3">
            Upgrading to Radar, Essentials, Growth or Growth PRO opens our pricing page to complete checkout.
            Managed and Enterprise are handled by our team, so upgrading those opens an email to us instead.
          </p>
        )}
        {/* copy: pending bg-copy */}
        {!selfServeBilling && (
          <p className="text-meta text-ink-3 mt-3">
            To change this plan, contact us at{' '}
            <a href="mailto:support@getbrandgeo.com" className="text-accent-ink hover:underline underline-offset-2">support@getbrandgeo.com</a>.
          </p>
        )}
      </div>}

      {/* Locations (docs/design/multi-location-ui-2026-11-13.md section 8). */}
      <LocationsSection
        plan={activeClient?.plan ?? 'free'}
        isAdmin={isAdmin}
        onUpgrade={selfServeBilling && currentIdx >= 0 && displayedTiers[currentIdx + 1] ? () => upgradeTo(displayedTiers[currentIdx + 1]) : undefined}
      />

      {/* Integrations: Google AI Reality (Search Console) and MCP access. Both
          left the sidebar on 2026-12-23; the page itself keeps its own route. */}
      <h2 id="integrations" className="scroll-mt-6 text-heading text-ink mt-10 mb-4">Integrations</h2>
      <Link to="/google-ai" className="card-interactive flex items-center gap-4 bg-surface border border-line rounded-card shadow-card p-5 mb-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink">
        <SearchCheck size={18} className="text-accent-ink flex-shrink-0" aria-hidden="true" />
        <span className="flex-1 min-w-0">
          <span className="block text-body font-semibold text-ink">Google AI Reality</span>
          <span className="block text-meta text-ink-2">Connect Google Search Console and see how many of your Google clicks come from Google's AI features.</span>
        </span>
        <ChevronRight size={16} className="text-ink-3 flex-shrink-0" aria-hidden="true" />
      </Link>

      {/* MCP access (docs/arch/mcp-access.md section 7.2). Placed after the plan
          blocks. Visible to an admin for any client, and to a viewer for their
          own; McpAccessSection itself hides in demo mode. */}
      <McpAccessSection
        clientId={activeClientId}
        plan={activeClient?.plan ?? 'free'}
        isAdmin={isAdmin}
        onUpgrade={selfServeBilling
          ? () => upgradeTo({ id: featureUnlockPlan('mcp_access') ?? 'radar', label: PLAN_LABELS[featureUnlockPlan('mcp_access') ?? 'radar'] })
          // Agency and other non-direct brands never reach checkout: email us instead.
          : () => { window.location.href = `mailto:support@getbrandgeo.com?subject=${encodeURIComponent(`Plan change: ${PLAN_LABELS[featureUnlockPlan('mcp_access') ?? 'radar']}`)}` }}
      />

      {/* Manage plan (admin) */}
      {isAdmin && (
        <div className="bg-dark-800 rounded-xl p-6 mb-6">
          <h2 className="text-sm font-semibold text-slate-300 mb-1 flex items-center gap-2">
            <Gift size={15} className="text-brand-400" /> Manage plan
            <span className="text-[10px] font-normal uppercase tracking-wide text-slate-500 border border-dark-600 rounded px-1.5 py-0.5">Admin</span>
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Change this client&apos;s tier, or grant a one-off trial or complimentary plan for a period.
            Trials and comps revert to Free automatically when they end.
          </p>

          {/* current state */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mb-5 text-xs">
            <div><span className="text-slate-500">Current: </span><span className="text-slate-200 font-medium">{planLabel}</span></div>
            {activeClient?.plan_source && (
              <div><span className="text-slate-500">Source: </span><span className="text-slate-300">{GRANT_TYPE_LABELS[activeClient.plan_source] ?? activeClient.plan_source}</span></div>
            )}
            {activeClient?.plan_grant_until && (
              <div><span className="text-slate-500">Reverts to Free: </span><span className="text-amber-300">{fmtDateStr(activeClient.plan_grant_until)}</span></div>
            )}
          </div>

          {/* Login users on this account, so a wrong/test email (who a notification
              would go to) is visible without opening Supabase. */}
          <div className="mb-5">
            <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-1.5">Users on this account (notifications go here)</div>
            {clientUsers.length === 0 ? (
              <p className="text-xs text-slate-500">No login user attached yet, so a grant will show the dashboard banner but has no address to email.</p>
            ) : (
              <ul className="space-y-1">
                {clientUsers.map((u, i) => (
                  <li key={i} className="text-xs text-slate-300 flex items-center gap-2 flex-wrap">
                    <Mail size={12} className="text-slate-500 shrink-0" />
                    <span className={u.email ? 'text-slate-200' : 'text-slate-300 italic'}>{u.email ?? 'No email on file'}</span>
                    <span className="text-slate-600">· {u.role}</span>
                    {!u.confirmed && <span className="text-amber-400/80">· not confirmed</span>}
                    <span className="text-slate-600">· {u.last_sign_in_at ? `last in ${fmtDateStr(u.last_sign_in_at)}` : 'never signed in'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {internalResearchLocked && (
            <p className="text-xs text-amber-300 mb-4 max-w-xl">
              {/* copy: pending bg-copy */}
              Internal research workspace: not a client, no compensation. Its plan only picks the research engines.
              To make it a client, move it out of the Research category first, then change the plan here.
            </p>
          )}

          <div className="grid sm:grid-cols-2 gap-4 max-w-xl">
            <label className="block">
              <span className="block text-[10px] uppercase tracking-wide text-slate-500 mb-1">Plan</span>
              <select value={planInput} onChange={e => setPlanInput(e.target.value as Plan)} className={inputCls}>
                {(isWalletPlan(planInput) ? [planInput, ...ASSIGNABLE_PLANS] : ASSIGNABLE_PLANS).map(p => <option key={p} value={p}>{PLAN_LABELS[p]}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="block text-[10px] uppercase tracking-wide text-slate-500 mb-1">Type</span>
              <select value={grantType} onChange={e => setGrantType(e.target.value as 'manual' | 'trial' | 'comp')} className={inputCls}>
                <option value="manual">Assign plan (no expiry)</option>
                <option value="trial">Free trial (reverts to Free)</option>
                <option value="comp">Complimentary (reverts to Free)</option>
              </select>
            </label>
          </div>

          {grantType !== 'manual' && (
            <div className="mt-4 flex flex-wrap items-end gap-4 max-w-xl">
              <label className="block">
                <span className="block text-[10px] uppercase tracking-wide text-slate-500 mb-1">Period (days)</span>
                <input type="number" min={1} max={3650} value={grantDays}
                  onChange={e => setGrantDays(Math.max(1, Math.min(3650, parseInt(e.target.value || '0', 10) || 1)))}
                  className={`${inputCls} w-32`} />
              </label>
              {grantEndPreview && (
                <span className="text-xs text-slate-400 pb-2">Ends <span className="text-slate-200">{grantEndPreview}</span></span>
              )}
            </div>
          )}

          <label className="block mt-4 max-w-xl">
            <span className="block text-[10px] uppercase tracking-wide text-slate-500 mb-1">Internal note (optional)</span>
            <input value={planNote} onChange={e => setPlanNote(e.target.value)} placeholder="e.g. Managed launch bonus" className={inputCls} />
          </label>

          <label className="flex items-center gap-2 mt-4 text-sm text-slate-300 cursor-pointer">
            <input type="checkbox" checked={notifyClient} onChange={e => setNotifyClient(e.target.checked)} className="accent-violet-500 w-4 h-4" />
            Notify the client (dashboard banner + email)
          </label>

          {notifyClient && (
            <label className="block mt-3 max-w-xl">
              <span className="block text-[10px] uppercase tracking-wide text-slate-500 mb-1">Extra line in the message (optional)</span>
              <textarea rows={2} value={planMessage} onChange={e => setPlanMessage(e.target.value)}
                placeholder="e.g. Thanks for being an early supporter, enjoy Managed on us." className={inputCls} />
            </label>
          )}

          <div className="flex items-center gap-3 mt-5 flex-wrap">
            <button onClick={savePlan} disabled={planSaving || internalResearchLocked} className={primaryBtn}>
              {planSaving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              {grantType === 'manual' ? 'Apply plan' : grantType === 'trial' ? 'Grant trial' : 'Grant complimentary'}
            </button>
            {planMsg && <span className={`text-xs ${planMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{planMsg.text}</span>}
          </div>

          {/* audit trail */}
          {events.length > 0 && (
            <div className="mt-6 pt-5 border-t border-dark-700">
              <h3 className="text-[10px] uppercase tracking-wide text-slate-500 mb-2">Recent changes</h3>
              <ul className="space-y-1.5">
                {events.map(ev => (
                  <li key={ev.id} className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
                    <span className="text-slate-500">{fmtDateStr(ev.created_at)}</span>
                    <span className="text-slate-300">
                      {ev.from_plan ? `${PLAN_LABELS[ev.from_plan as Plan] ?? ev.from_plan} → ` : ''}
                      {PLAN_LABELS[ev.to_plan as Plan] ?? ev.to_plan ?? 'an unrecorded plan'}
                    </span>
                    <span className="text-slate-600">· {ev.type.replace(/_/g, ' ')}</span>
                    {ev.meta?.grant_until && <span className="text-amber-400/80">until {fmtDateStr(ev.meta.grant_until)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Promotions (admin, platform-wide, PRICING-STRATEGY-2026-07.md §8, §12 T2b) */}
      {isAdmin && <PromotionsPanel />}

      {/* Change email */}
      <div className="bg-dark-800 rounded-xl p-6 mb-6">
        <h2 className="text-sm font-semibold text-slate-300 mb-1 flex items-center gap-2"><Mail size={15} className="text-slate-500" /> Change email</h2>
        <p className="text-xs text-slate-500 mb-4">We&apos;ll email both your old and new address to confirm the change.</p>
        <div className="space-y-3 max-w-sm">
          <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="New email address"
            aria-label="New email address" className={inputCls} />
          <div className="flex items-center gap-3">
            <button onClick={changeEmail} disabled={emailSaving || !newEmail} className={primaryBtn}>
              {emailSaving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Update email
            </button>
            {emailMsg && <span className={`text-xs ${emailMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{emailMsg.text}</span>}
          </div>
        </div>
      </div>

      {/* Change password */}
      <div className="bg-dark-800 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-slate-300 mb-1 flex items-center gap-2"><KeyRound size={15} className="text-slate-500" /> Change password</h2>
        <p className="text-xs text-slate-500 mb-4">For your security, confirm your current password, then a code we email you.</p>
        <div className="space-y-3 max-w-sm">
          {pwStage === 'form' ? (
            <>
              <input type="password" value={oldPw} onChange={e => setOldPw(e.target.value)} placeholder="Current password"
                aria-label="Current password" className={inputCls} />
              <input type="password" value={pw1} onChange={e => setPw1(e.target.value)} placeholder="New password"
                aria-label="New password" className={inputCls} />
              <input type="password" value={pw2} onChange={e => setPw2(e.target.value)} placeholder="Confirm new password"
                aria-label="Confirm new password" onKeyDown={e => e.key === 'Enter' && startPasswordChange()} className={inputCls} />
              <div className="flex items-center gap-3">
                <button onClick={startPasswordChange} disabled={pwSaving || !oldPw || !pw1 || !pw2} className={primaryBtn}>
                  {pwSaving ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} Continue
                </button>
                {pwMsg && <span className={`text-xs ${pwMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{pwMsg.text}</span>}
              </div>
            </>
          ) : (
            <>
              <input value={pwCode} onChange={e => setPwCode(e.target.value)} placeholder="6-digit code from your email"
                aria-label="Email confirmation code" onKeyDown={e => e.key === 'Enter' && confirmPasswordChange()} className={inputCls} />
              <div className="flex items-center gap-3">
                <button onClick={confirmPasswordChange} disabled={pwSaving || !pwCode} className={primaryBtn}>
                  {pwSaving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Confirm new password
                </button>
                <button onClick={() => { setPwStage('form'); setPwMsg(null); setPwCode('') }}
                  className="text-xs text-slate-500 hover:text-slate-300">Cancel</button>
              </div>
              {pwMsg && <span className={`text-xs ${pwMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{pwMsg.text}</span>}
            </>
          )}
        </div>
      </div>

      {/* Danger zone (admin), delete the whole account + its login user(s) */}
      {isAdmin && (
        <div className="bg-dark-800 rounded-xl p-6 mt-6 border border-red-500/20">
          <h2 className="text-sm font-semibold text-red-300 mb-1 flex items-center gap-2">
            <Trash2 size={15} /> Delete account
            <span className="text-[10px] font-normal uppercase tracking-wide text-slate-500 border border-dark-600 rounded px-1.5 py-0.5">Admin</span>
          </h2>
          <p className="text-xs text-slate-500 mb-4 max-w-xl">
            Permanently deletes <span className="text-slate-300">{brandName}</span>, all of its data
            (prompts, results, competitors, recommendations, social posts, notifications) and its
            login user(s). This cannot be undone. Blocked if an admin user is attached.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 max-w-md">
            <input
              value={delConfirm}
              onChange={e => setDelConfirm(e.target.value)}
              placeholder={`Type "${activeClient?.slug ?? ''}" to confirm`}
              aria-label="Type the account slug to confirm deletion"
              autoComplete="off"
              className={inputCls}
            />
            <button
              onClick={deleteAccount}
              disabled={deleting || !activeClient?.slug || delConfirm.trim() !== activeClient.slug}
              className={`${buttonClasses('danger')} shrink-0`}
            >
              {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Delete
            </button>
          </div>
          {delMsg && <p className={`text-xs mt-3 ${delMsg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{delMsg.text}</p>}
        </div>
      )}
    </div>
  )
}

/**
 * A labelled profile value. An absent value says what is absent, in words, rather
 * than rendering a bare em dash: the audit found five of those on this page and a
 * dash carries the meaning "no data" without ever saying it (F4/F5). The empty
 * wording is deliberately NOT dimmed to slate-500/600 the way a placeholder dash
 * usually is; it renders at the same text-slate-300 the rest of the page uses for
 * secondary copy, because at 4.5:1 the reader has to be able to read the reason
 * the field is blank.
 */
function Field({ icon, label, value, emptyLabel = 'Not set' }: {
  icon: React.ReactNode
  label: string
  value: string | null | undefined
  emptyLabel?: string
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-slate-500 mb-1">
        {icon}<span className="text-xs font-medium uppercase tracking-wide">{label}</span>
      </div>
      {value
        ? <div className="text-sm text-slate-200 font-medium break-words">{value}</div>
        : <div className="text-sm text-slate-300 italic break-words">{emptyLabel}</div>}
    </div>
  )
}
