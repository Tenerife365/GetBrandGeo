/**
 * /agencies (admin only): turn an account into an agency, add and take out
 * brands, create and remove logins. Backend: agency-admin.js, which checks the
 * admin role and every rule again; nothing here grants access.
 * Convert, add, take out and remove open a dialog that names the brand and the
 * logins concerned before the change is sent. The open agency is in the
 * address (?account=12), so a reload keeps it.
 */
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, Building2, RefreshCw } from 'lucide-react'
import { supabase, isDemoMode } from '../lib/supabase'
import { useClient } from '../lib/clientContext'
import { PLAN_LABELS, type Plan } from '../lib/planConfig'
import EmptyState from '../components/EmptyState'
import {
  Badge, Button, Card, Combobox, Notice, Page, PageHeader, SectionHeader, Select, SkeletonTable, cx, tableClasses,
} from '../components/ui'
import {
  agencyPost, attachableBrands, brandLogins, checksTotal, convertibleBrands, isLastOwner, loginName,
  type AgencyChecks, type AgencyDetail, type AgencyListResponse, type AgencyPreview, type AgencyResult, type AgencyRole,
  type AgencySummary, type BanRetry, type InviteResult, type LoginRef, type PickerBrand,
} from '../lib/agencyAdmin'

type Message = { tone: 'accent' | 'warn' | 'neg'; title: string; body?: string }

interface Ask {
  title: string
  lines: string[]
  logins?: LoginRef[]
  confirmLabel: string
  danger?: boolean
  /** Sent on confirm. Absent when the change is not possible: the dialog then only explains why. */
  body?: Record<string, unknown>
  done: string
  /** Opens this account after the change. */
  openAccount?: number
}

const field = 'h-10 w-full rounded-control bg-surface-2 border border-edge px-3 text-body text-ink placeholder:text-ink-3 hover:border-line-2 transition-colors duration-[180ms] ease-out motion-reduce:transition-none max-md:min-h-[44px] max-md:text-base'

const planName = (p: string) => PLAN_LABELS[p as Plan] ?? p
const day = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { dateStyle: 'medium' })
}

/** Native dialog: the browser keeps focus inside, closes on Escape and returns focus. */
function ConfirmDialog({ ask, busy, error, onConfirm, onClose }: {
  ask: Ask; busy: boolean; error: string | null; onConfirm: () => void; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={e => { e.preventDefault(); if (!busy) onClose() }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-card border border-line bg-surface p-5 text-ink shadow-raised backdrop:bg-black/60"
    >
      <h2 id={titleId} className="text-heading text-ink break-words">{ask.title}</h2>
      <div className="mt-2 space-y-2 text-body text-ink-2">
        {ask.lines.map(l => <p key={l} className="break-words">{l}</p>)}
      </div>
      {ask.logins && ask.logins.length > 0 && (
        <ul className="mt-3 max-h-48 overflow-y-auto rounded-control border border-line divide-y divide-line" aria-label="Logins concerned">
          {ask.logins.map(l => <li key={l.id} className="px-3 py-2 text-body text-ink break-all">{loginName(l)}</li>)}
        </ul>
      )}
      {error && <p role="alert" className="mt-3 text-body text-neg break-words">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={busy}>{ask.body ? 'Cancel' : 'Close'}</Button>
        {ask.body && (
          <Button variant={ask.danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>{ask.confirmLabel}</Button>
        )}
      </div>
    </dialog>
  )
}

function ChecksNotice({ checks }: { checks: AgencyChecks | null }) {
  if (!checks) return null
  const n = checksTotal(checks)
  if (n === 0 && checks.complete) return null
  return (
    <Notice tone={n > 0 ? 'neg' : 'warn'} title={n > 0 ? 'Access rows do not match the agency teams' : 'The access check is not complete'}>
      {n > 0
        ? `${checks.missing.count} missing, ${checks.stale.count} left over, ${checks.stray.count} without a reason. Fix these before you add another brand or login.`
        : 'There were too many rows to read in one check.'}
    </Notice>
  )
}

/** One labelled form control. */
function Labelled({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block min-w-0', className)}>
      <span className="mb-1 block text-meta text-ink-2">{label}</span>
      {children}
    </label>
  )
}

function AgenciesTable({ accounts, onOpen }: { accounts: AgencySummary[]; onOpen: (id: number) => void }) {
  return (
    <div className={tableClasses.wrap}>
      <table className={tableClasses.table}>
        <thead>
          <tr>
            <th scope="col" className={tableClasses.th}>Agency</th>
            <th scope="col" className={tableClasses.thRight}>Brands</th>
            <th scope="col" className={tableClasses.thRight}>Team logins</th>
            <th scope="col" className={tableClasses.th}>Account since</th>
            <th scope="col" className={tableClasses.thRight}><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {accounts.map(a => (
            <tr key={a.id} className={tableClasses.tr}>
              <td className={tableClasses.td}>{a.name}</td>
              <td className={tableClasses.tdRight}>{a.brand_count}</td>
              <td className={tableClasses.tdRight}>{a.member_count}</td>
              <td className={cx(tableClasses.tdMuted, 'whitespace-nowrap')}>{day(a.created_at)}</td>
              <td className={tableClasses.tdRight}>
                <Button variant="secondary" size="sm" onClick={() => onOpen(a.id)} aria-label={`Open ${a.name}`}>Open</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Agencies() {
  const { isAdmin, refreshClients } = useClient()
  const [params, setParams] = useSearchParams()
  const raw = params.get('account')
  const accountId = raw && /^[1-9][0-9]{0,9}$/.test(raw) ? Number(raw) : null

  const [accounts, setAccounts] = useState<AgencySummary[] | null>(null)
  const [detail, setDetail] = useState<AgencyDetail | null>(null)
  const [checks, setChecks] = useState<AgencyChecks | null>(null)
  const [brands, setBrands] = useState<PickerBrand[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const [retry, setRetry] = useState<BanRetry | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [askError, setAskError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [staff, setStaff] = useState<{ email: string; role: AgencyRole }>({ email: '', role: 'manager' })
  const [guest, setGuest] = useState<{ email: string; brand: string }>({ email: '', brand: '' })
  const seq = useRef(0)

  const enabled = isAdmin && !isDemoMode

  // A late answer of an earlier load is dropped, so a fast change of agency
  // never shows one agency's logins under another's name.
  const load = useCallback(async () => {
    if (!enabled) return
    const mine = ++seq.current
    setLoading(true)
    setLoadError(null)
    const [list, one, rows] = await Promise.all([
      agencyPost<AgencyListResponse>({ action: 'list' }),
      accountId === null ? null : agencyPost<AgencyDetail>({ action: 'list', account_id: accountId }),
      supabase.from('clients').select('id, name, account_id, category, stripe_customer_id, stripe_subscription_id').order('name'),
    ])
    if (mine !== seq.current) return
    setLoading(false)
    if (!list.ok) { setLoadError(list.message); return }
    setAccounts(list.data.accounts)
    setChecks(list.data.checks)
    if (one && !one.ok) { setDetail(null); setLoadError(one.message); return }
    setDetail(one ? one.data : null)
    if (rows.error) { setLoadError('Could not read the list of brands. The pickers below may be empty.'); return }
    setBrands((rows.data ?? []) as PickerBrand[])
  }, [enabled, accountId])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    setPicked(null)
    setStaff({ email: '', role: 'manager' })
    setGuest({ email: '', brand: '' })
  }, [accountId])
  useEffect(() => {
    document.title = 'Agencies · BrandGEO'
    return () => { document.title = 'BrandGEO Dashboard' }
  }, [])

  const open = (id: number | null) => {
    setMessage(null)
    setParams(id === null ? {} : { account: String(id) })
  }

  /** Every failed change: keep the retry of a failed ban until it worked. */
  const failed = (r: Extract<AgencyResult<unknown>, { ok: false }>, title: string) => {
    if (r.retry) setRetry(r.retry)
    else setMessage({ tone: 'neg', title, body: r.message })
  }

  const previewConvert = async () => {
    const brand = brands.find(b => String(b.id) === picked)
    if (!brand || brand.account_id === null) return
    setBusy('preview'); setMessage(null)
    const r = await agencyPost<AgencyPreview>({ action: 'convert', account_id: brand.account_id })
    setBusy(null)
    if (!r.ok) { failed(r, 'This account cannot be changed'); return }
    const p = r.data
    setAskError(null)
    setAsk({
      title: `Make ${brand.name} an agency?`,
      lines: [
        `${brand.name} becomes the agency's own brand. The plan and the results stay as they are.`,
        p.users.length > 0 ? 'These logins stay on the brand. The owner can open every brand you add later.' : 'No login is on this brand yet. Create the first owner after this step.',
      ],
      logins: p.users,
      confirmLabel: 'Make agency',
      body: { action: 'convert', account_id: brand.account_id, confirm: true, confirm_user_ids: p.users.map(u => u.id) },
      done: `${brand.name} is an agency now.`,
      openAccount: brand.account_id,
    })
  }

  const previewAttach = async () => {
    const brand = brands.find(b => String(b.id) === picked)
    if (!brand || !detail) return
    setBusy('preview'); setMessage(null)
    const r = await agencyPost<AgencyPreview>({ action: 'attach_brand', account_id: detail.account.id, client_id: brand.id })
    setBusy(null)
    if (!r.ok) { failed(r, 'This brand cannot be added'); return }
    const p = r.data
    setAskError(null)
    setAsk({
      title: `Add ${brand.name} to ${detail.account.name}?`,
      lines: p.blocked_message ? [p.blocked_message] : [
        `The whole team of ${detail.account.name} gets access to ${brand.name}. The brand keeps its own plan.`,
        p.users.length > 0 ? 'These logins keep access to this one brand, but no longer own the account.' : 'No login is on this brand.',
      ],
      logins: p.users,
      confirmLabel: 'Add brand',
      body: p.blocked_message ? undefined : { action: 'attach_brand', account_id: detail.account.id, client_id: brand.id, confirm: true, confirm_user_ids: p.users.map(u => u.id) },
      done: `${brand.name} is in ${detail.account.name} now.`,
    })
  }

  const confirmAsk = async () => {
    if (!ask?.body) return
    setBusy('confirm'); setAskError(null)
    const r = await agencyPost(ask.body)
    setBusy(null)
    if (!r.ok) {
      if (!r.retry) { setAskError(r.message); return }
      setAsk(null); setRetry(r.retry); void load(); return
    }
    setAsk(null); setPicked(null)
    setMessage({ tone: 'accent', title: ask.done })
    // The workspace list of this admin shows the same brands: keep it current.
    void refreshClients()
    if (ask.openAccount !== undefined && ask.openAccount !== accountId) setParams({ account: String(ask.openAccount) })
    else void load()
  }

  const createLogin = async (e: FormEvent, kind: 'staff' | 'guest') => {
    e.preventDefault()
    if (!detail) return
    const email = (kind === 'staff' ? staff.email : guest.email).trim()
    setBusy(kind); setMessage(null)
    const r = await agencyPost<{ invite: InviteResult }>(kind === 'staff'
      ? { action: 'create_staff_login', account_id: detail.account.id, email, role: staff.role }
      : { action: 'create_guest_login', client_id: Number(guest.brand), email })
    setBusy(null)
    if (!r.ok) { failed(r, 'The login was not created'); return }
    if (kind === 'staff') setStaff({ email: '', role: 'manager' })
    else setGuest({ email: '', brand: '' })
    setMessage(r.data.invite?.sent
      ? { tone: 'accent', title: `Invite sent to ${email}`, body: 'The link in the email works for 30 days.' }
      : { tone: 'warn', title: 'The login exists, the email was not sent', body: r.data.invite?.message })
    void load()
  }

  const retryBan = async () => {
    if (!retry) return
    setBusy('ban')
    const r = await agencyPost({ ...retry })
    setBusy(null)
    if (r.ok) { setRetry(null); setMessage({ tone: 'accent', title: 'The login is disabled now.' }) }
    else if (!r.retry) setMessage({ tone: 'neg', title: 'The login is still not disabled', body: r.message })
  }

  if (!enabled) {
    return (
      <Page>
        <PageHeader title="Agencies" />
        <EmptyState icon={Building2} title="Admins only" body="Agency accounts are managed by BrandGEO staff." actionLabel="Back to Overview" actionTo="/" variant="page" />
      </Page>
    )
  }

  const agencyIds = (accounts ?? []).map(a => a.id)
  const options = (accountId === null ? convertibleBrands(brands, agencyIds) : attachableBrands(brands, agencyIds))
    .map(b => ({ value: String(b.id), label: b.name }))
  const shown = accountId !== null && detail?.account.id === accountId ? detail : null
  const clientBrands = shown ? shown.brands.filter(b => !b.is_home) : []
  const others = shown ? brandLogins(shown) : []
  const brandName = (id: number) => shown?.brands.find(b => b.id === id)?.name ?? `Brand ${id}`

  return (
    <Page>
      <PageHeader
        title={shown ? shown.account.name : 'Agencies'}
        subtitle={shown
          ? 'The team opens every brand below. A brand login opens one brand only.'
          : 'An agency has one account with several brands. Each brand keeps its own plan and results.'}
        actions={<>
          {accountId !== null && <Button variant="ghost" icon={ArrowLeft} onClick={() => open(null)}>All agencies</Button>}
          <Button variant="secondary" icon={RefreshCw} onClick={() => { void load() }} loading={loading && accounts !== null}>Refresh</Button>
        </>}
      />

      <div className="space-y-4 md:space-y-6">
        {retry && (
          <Notice
            tone="neg"
            title="Access was removed, but the login is not disabled yet"
            action={<Button variant="primary" onClick={() => { void retryBan() }} loading={busy === 'ban'}>Disable login</Button>}
          >
            Do this before you leave the page. Until then the login can still sign in.
          </Notice>
        )}
        {message && (
          <Notice tone={message.tone} title={message.title} action={<Button variant="ghost" size="sm" onClick={() => setMessage(null)}>Close</Button>}>
            {message.body}
          </Notice>
        )}
        {loadError && <Notice tone="neg" title="Could not load everything" action={<Button variant="secondary" onClick={() => { void load() }}>Try again</Button>}>{loadError}</Notice>}
        <ChecksNotice checks={checks} />

        {loading && (accountId === null ? accounts === null : shown === null) && <SkeletonTable />}

        {accountId === null && accounts !== null && (
          <>
            {accounts.length > 0
              ? <AgenciesTable accounts={accounts} onOpen={open} />
              : <EmptyState icon={Building2} title="No agencies yet" body="Pick the brand of the agency itself below. It becomes the first brand of the account." variant="page" />}
            <Card>
              <SectionHeader title="Make an account an agency" description="Pick the agency's own brand. Accounts with more than one brand are not listed." />
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <Combobox options={options} value={picked} onChange={setPicked} ariaLabel="Brand of the agency" placeholder="Search a brand" className="w-full sm:max-w-sm" />
                <Button variant="primary" className="!h-10 max-md:!h-11" onClick={() => { void previewConvert() }} disabled={picked === null} loading={busy === 'preview'}>Check logins</Button>
              </div>
            </Card>
          </>
        )}

        {shown && (
          <>
            <section aria-label="Brands">
              <SectionHeader title="Brands" count={shown.brands.length} description={shown.brands_truncated ? 'Only the first 200 brands are shown.' : undefined} />
              <div className={tableClasses.wrap}>
                <table className={tableClasses.table}>
                  <thead>
                    <tr>
                      <th scope="col" className={tableClasses.th}>Brand</th>
                      <th scope="col" className={tableClasses.th}>Plan</th>
                      <th scope="col" className={tableClasses.thRight}>Active prompts</th>
                      <th scope="col" className={tableClasses.thRight}><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.brands.map(b => (
                      <tr key={b.id} className={tableClasses.tr}>
                        <td className={tableClasses.td}>
                          <span className="inline-flex flex-wrap items-center gap-2">{b.name}{b.is_home && <Badge tone="accent">Agency's own brand</Badge>}</span>
                        </td>
                        <td className={tableClasses.tdMuted}>{planName(b.plan)}</td>
                        <td className={tableClasses.tdRight}>{b.active_prompts}</td>
                        <td className={tableClasses.tdRight}>
                          {!b.is_home && (
                            <Button
                              variant="danger" size="sm" aria-label={`Take ${b.name} out of ${shown.account.name}`}
                              onClick={() => {
                                setAskError(null)
                                setAsk({
                                  title: `Take ${b.name} out of ${shown.account.name}?`,
                                  lines: [
                                    `The team of ${shown.account.name} loses access to ${b.name} at once. The results stay.`,
                                    others.some(o => o.client_id === b.id) ? 'These logins keep the brand and own it from now on.' : 'No other login is on this brand, so only an admin can open it afterwards.',
                                  ],
                                  logins: others.filter(o => o.client_id === b.id),
                                  confirmLabel: 'Take out', danger: true,
                                  body: { action: 'detach_brand', account_id: shown.account.id, client_id: b.id },
                                  done: `${b.name} has its own account again.`,
                                })
                              }}
                            >Take out</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Card className="mt-3">
                <SectionHeader level={3} title="Add a brand" description="Brands with a Stripe subscription, research brands and brands of other agencies are not listed. Create a new brand in Onboard client first." />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <Combobox options={options} value={picked} onChange={setPicked} ariaLabel="Brand to add" placeholder="Search a brand" className="w-full sm:max-w-sm" />
                  <Button variant="primary" className="!h-10 max-md:!h-11" onClick={() => { void previewAttach() }} disabled={picked === null} loading={busy === 'preview'}>Check logins</Button>
                </div>
              </Card>
            </section>

            <section aria-label="Agency team">
              <SectionHeader title="Agency team" count={shown.members.length} description="Owners and managers open every brand of the agency." />
              <div className={tableClasses.wrap}>
                <table className={tableClasses.table}>
                  <thead>
                    <tr>
                      <th scope="col" className={tableClasses.th}>Email</th>
                      <th scope="col" className={tableClasses.th}>Role</th>
                      <th scope="col" className={tableClasses.th}>Since</th>
                      <th scope="col" className={tableClasses.thRight}><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.members.length === 0 && <tr><td colSpan={4} className={tableClasses.tdMuted}>No login yet. Create the owner below.</td></tr>}
                    {shown.members.map(m => (
                      <tr key={m.user_id} className={tableClasses.tr}>
                        <td className={cx(tableClasses.td, 'break-all')}>{loginName(m)}</td>
                        <td className={tableClasses.tdMuted}>{m.role === 'owner' ? 'Owner' : 'Manager'}</td>
                        <td className={cx(tableClasses.tdMuted, 'whitespace-nowrap')}>{day(m.created_at)}</td>
                        <td className={tableClasses.tdRight}>
                          {isLastOwner(shown.members, m.user_id)
                            ? <span className="text-meta text-ink-3">Only owner</span>
                            : (
                              <Button
                                variant="danger" size="sm" aria-label={`Remove ${loginName(m)}`}
                                onClick={() => {
                                  setAskError(null)
                                  setAsk({
                                    title: `Remove ${loginName(m)}?`,
                                    lines: ['The login loses every brand of this agency and can no longer sign in. Its API keys stop working.', 'This page cannot undo it.'],
                                    confirmLabel: 'Remove login', danger: true,
                                    body: { action: 'remove_member', account_id: shown.account.id, user_id: m.user_id },
                                    done: `${loginName(m)} was removed and disabled.`,
                                  })
                                }}
                              >Remove</Button>
                            )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Card className="mt-3">
                <SectionHeader level={3} title="Create a team login" description="We send an invite by email as soon as you press the button." />
                <form onSubmit={e => { void createLogin(e, 'staff') }} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <Labelled label="Email" className="w-full sm:max-w-sm">
                    <input type="email" required maxLength={254} autoComplete="off" value={staff.email} onChange={e => setStaff(s => ({ ...s, email: e.target.value }))} className={field} />
                  </Labelled>
                  <Labelled label="Role">
                    <Select value={staff.role} onChange={e => setStaff(s => ({ ...s, role: e.target.value === 'owner' ? 'owner' : 'manager' }))} className="w-full max-md:min-h-[44px]">
                      <option value="manager">Manager</option>
                      <option value="owner">Owner</option>
                    </Select>
                  </Labelled>
                  <Button type="submit" variant="primary" className="!h-10 max-md:!h-11" loading={busy === 'staff'}>Create and send invite</Button>
                </form>
              </Card>
            </section>

            <section aria-label="Brand logins">
              <SectionHeader title="Brand logins" count={others.length} description="For the agency's customer. Each login opens one brand and sees nothing of the others." />
              {others.length > 0 && (
                <div className={tableClasses.wrap}>
                  <table className={tableClasses.table}>
                    <thead>
                      <tr>
                        <th scope="col" className={tableClasses.th}>Email</th>
                        <th scope="col" className={tableClasses.th}>Brand</th>
                        <th scope="col" className={tableClasses.thRight}><span className="sr-only">Action</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {others.map(l => (
                        <tr key={`${l.id}-${l.client_id}`} className={tableClasses.tr}>
                          <td className={cx(tableClasses.td, 'break-all')}>{loginName(l)}</td>
                          <td className={tableClasses.tdMuted}>{brandName(l.client_id)}</td>
                          <td className={tableClasses.tdRight}>
                            <span className="inline-flex flex-wrap justify-end gap-2">
                              {l.client_id === shown.account.home_client_id && (
                                <Button
                                  variant="secondary" size="sm" aria-label={`Make ${loginName(l)} a manager`}
                                  onClick={() => {
                                    setAskError(null)
                                    setAsk({
                                      title: `Make ${loginName(l)} a manager?`,
                                      lines: [`The login gets access to every brand of ${shown.account.name}, now and later.`],
                                      confirmLabel: 'Make manager',
                                      body: { action: 'add_staff', account_id: shown.account.id, user_id: l.id, role: 'manager' },
                                      done: `${loginName(l)} is on the team now.`,
                                    })
                                  }}
                                >Make manager</Button>
                              )}
                              <Button
                                variant="danger" size="sm" aria-label={`Remove ${loginName(l)}`}
                                onClick={() => {
                                  setAskError(null)
                                  setAsk({
                                    title: `Remove ${loginName(l)}?`,
                                    lines: [`The login loses ${brandName(l.client_id)} and can no longer sign in. Its API keys stop working.`, 'This page cannot undo it.'],
                                    confirmLabel: 'Remove login', danger: true,
                                    body: { action: 'remove_guest', client_id: l.client_id, user_id: l.id },
                                    done: `${loginName(l)} was removed and disabled.`,
                                  })
                                }}
                              >Remove</Button>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Card className="mt-3">
                <SectionHeader level={3} title="Create a brand login" description={clientBrands.length > 0 ? 'We send an invite by email as soon as you press the button.' : 'Add a brand first.'} />
                {clientBrands.length > 0 && (
                  <form onSubmit={e => { void createLogin(e, 'guest') }} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <Labelled label="Email" className="w-full sm:max-w-sm">
                      <input type="email" required maxLength={254} autoComplete="off" value={guest.email} onChange={e => setGuest(g => ({ ...g, email: e.target.value }))} className={field} />
                    </Labelled>
                    <Labelled label="Brand">
                      <Select required value={guest.brand} onChange={e => setGuest(g => ({ ...g, brand: e.target.value }))} className="w-full max-md:min-h-[44px]">
                        <option value="">Choose a brand</option>
                        {clientBrands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </Select>
                    </Labelled>
                    <Button type="submit" variant="primary" className="!h-10 max-md:!h-11" loading={busy === 'guest'}>Create and send invite</Button>
                  </form>
                )}
              </Card>
            </section>
          </>
        )}
      </div>

      {ask && (
        <ConfirmDialog ask={ask} busy={busy === 'confirm'} error={askError} onConfirm={() => { void confirmAsk() }} onClose={() => setAsk(null)} />
      )}
    </Page>
  )
}
