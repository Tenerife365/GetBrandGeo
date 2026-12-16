/**
 * QuadrantDrawer: detail for one page row. Right panel from 768, bottom sheet
 * below. Focus trap, Escape closes, focus returns to the row (behaviour copied
 * from InspectorDrawer, which is not edited). Numbers are the server's.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Trash2, X } from 'lucide-react'
import { Badge, Button, Combobox, IconButton, Notice, type ComboboxOption } from '../ui'
import { QUADRANT_META, QuadrantBadge } from './QuadrantTable'
import {
  fmtClicks, fmtImpressions, fmtPts, fmtShare, gscPost, mapPromptToPage, unmapPromptFromPage,
  type AddSuggestedResult, type QuadrantPage,
} from '../../lib/googleAiTypes'
import { isDemoMode } from '../../lib/supabase'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
const SRC_LABEL = { citation: 'Cited', manual: 'Added by you', suggested: 'Suggested' } as const

type AddState =
  | { kind: 'idle' } | { kind: 'adding' } | { kind: 'added'; n: number }
  | { kind: 'cap' } | { kind: 'budget' } | { kind: 'error' }

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-b-0">
      <dt className="text-meta text-ink-3">{label}</dt>
      <dd className="m-0 text-right text-body text-ink tabular-nums">
        {value}
        {note && <span className="block text-meta text-ink-3">{note}</span>}
      </dd>
    </div>
  )
}

export default function QuadrantDrawer({ page, clientId, activePrompts, onClose, onMapped, triggerRef }: {
  page: QuadrantPage | null
  clientId: number
  activePrompts: { id: number; text: string }[]
  isAdmin?: boolean
  onClose: () => void
  onMapped: () => void
  triggerRef: { current: HTMLElement | null }
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const open = page !== null
  const [pick, setPick] = useState<string | null>(null)
  const [mapping, setMapping] = useState(false)
  const [mapNote, setMapNote] = useState(false)
  const [mapFailed, setMapFailed] = useState(false)
  const [add, setAdd] = useState<AddState>({ kind: 'idle' })
  const [fetched, setFetched] = useState<string[] | null>(null)
  const [checked, setChecked] = useState<Record<string, boolean>>({})

  const key = page?.page_norm ?? ''
  useEffect(() => {
    setPick(null); setMapNote(false); setMapFailed(false); setAdd({ kind: 'idle' }); setFetched(null); setChecked({})
  }, [key])

  const suggestions = page?.suggested_prompts ?? fetched
  useEffect(() => {
    if (!page || page.quadrant !== 'hidden_ai_demand' || page.suggested_prompts || isDemoMode) return
    let live = true
    gscPost<{ suggestions?: string[] }>('gsc-report', { action: 'suggest', client_id: clientId, page_norm: page.page_norm }).then(r => {
      if (live && r.status === 200 && r.data?.suggestions?.length) setFetched(r.data.suggestions)
    })
    return () => { live = false }
  }, [page, clientId])

  useEffect(() => {
    if (!suggestions) return
    setChecked(Object.fromEntries(suggestions.map(s => [s, true])))
  }, [suggestions])

  useEffect(() => {
    if (!open) return
    const main = document.querySelector('main') as HTMLElement | null
    const prevMain = main?.style.overflow ?? ''
    const prevBody = document.body.style.overflow
    if (main) main.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    const trigger = triggerRef.current
    const raf = requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus())
    return () => {
      cancelAnimationFrame(raf)
      if (main) main.style.overflow = prevMain
      document.body.style.overflow = prevBody
      if (trigger && document.contains(trigger)) trigger.focus()
    }
  }, [open, triggerRef])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return }
    if (e.key !== 'Tab') return
    const nodes = panelRef.current ? Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)) : []
    if (!nodes.length) return
    const first = nodes[0], last = nodes[nodes.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const options: ComboboxOption[] = useMemo(() => activePrompts.map(p => ({ value: String(p.id), label: p.text })), [activePrompts])

  if (!page || typeof document === 'undefined') return null
  const m = page.metrics
  const q = page.quadrant ?? 'none'
  const visSource = m.prompt_visibility_source === 'citation_rate' ? 'from how often AI engines cited this page'
    : m.prompt_visibility_source === 'mention_rate' ? 'from how often AI engines mentioned your brand' : null

  const doMap = async () => {
    if (!pick) return
    setMapping(true); setMapFailed(false)
    const ok = await mapPromptToPage(clientId, Number(pick), page.page_norm)
    setMapping(false)
    if (ok) { setMapNote(true); setPick(null); onMapped() } else setMapFailed(true)
  }
  const doUnmap = async (id: number) => {
    if (await unmapPromptFromPage(clientId, id, page.page_norm)) onMapped()
  }
  const chosen = suggestions ? suggestions.filter(s => checked[s]) : []
  const doAdd = async () => {
    if (!chosen.length) return
    setAdd({ kind: 'adding' })
    if (isDemoMode) { setAdd({ kind: 'added', n: chosen.length }); return }
    const r = await gscPost<AddSuggestedResult>('gsc-report', { action: 'add_suggested', client_id: clientId, page_norm: page.page_norm, prompts: chosen })
    if (r.status === 200 && r.data) {
      if (r.data.added > 0) { setAdd({ kind: 'added', n: r.data.added }); onMapped() }
      else if (r.data.refused === 'prompt_cap') setAdd({ kind: 'cap' })
      else setAdd({ kind: 'added', n: r.data.already_tracked ?? chosen.length })
    } else if (r.status === 429) setAdd({ kind: 'budget' })
    else setAdd({ kind: 'error' })
  }

  return createPortal(
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div className="scrim absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gar-drawer-title"
        className="absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col rounded-t-card border-t border-line bg-surface-2 shadow-raised animate-[reveal-up_260ms_var(--ease-out)] motion-reduce:animate-none md:inset-x-auto md:right-0 md:top-0 md:h-full md:max-h-none md:w-[440px] md:rounded-none md:border-l md:border-t-0"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h3 id="gar-drawer-title" className="m-0 break-all text-heading text-ink">{page.page_norm}</h3>
            <div className="mt-2"><QuadrantBadge q={q} /></div>
            <p className="m-0 mt-2 text-meta text-ink-2">{QUADRANT_META[q].explain}</p>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            aria-label="Close"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-control text-ink-2 hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
          <dl className="m-0">
            <Row label="AI clicks" value={fmtClicks(m.gen_clicks)} note={`was ${fmtClicks(m.gen_clicks_prev)} before`} />
            <Row label="AI impressions" value={fmtImpressions(m.gen_impressions)} />
            <Row label="AI click rate" value={fmtShare(m.gen_ctr, m.gen_impressions > 0)} />
            <Row label="Overall click rate" value={fmtShare(m.overall_ctr, m.overall_impressions > 0)} />
            <Row label="AI vs overall click rate" value={fmtPts(m.ai_ctr_delta)} />
            <Row label="AI share of impressions" value={fmtShare(m.ai_impression_share, m.overall_impressions > 0)} />
            <Row label="Clicks not from AI" value={fmtClicks(m.non_ai_clicks)} />
            <Row
              label="Prompt visibility"
              value={m.prompt_visibility === null ? 'n/a, no prompts mapped' : fmtShare(m.prompt_visibility)}
              note={m.prompt_visibility === null ? undefined : visSource ?? undefined}
            />
          </dl>

          {m.impressions_upper_bound && (
            <p className="m-0 text-meta text-ink-2">{`This page appears under ${m.collapsed_variants} web addresses. Impressions are an upper limit because Google may count one result twice.`}</p>
          )}
          {m.subset_violation && (
            <p className="m-0 text-meta text-ink-2">Google reported more AI activity than total activity for this page, so shares are capped at 100%.</p>
          )}

          <section>
            <h3 className="m-0 text-body font-semibold text-ink">Prompts that track this page</h3>
            {page.prompts.length === 0 ? (
              <p className="m-0 mt-2 text-body text-ink-3">No prompts track this page yet. Map one below.</p>
            ) : (
              <ul className="m-0 mt-2 list-none divide-y divide-line p-0">
                {page.prompts.map(p => (
                  <li key={`${p.prompt_id}`} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1 text-body text-ink">{p.text}</span>
                    <Badge tone="neutral">{SRC_LABEL[p.source]}</Badge>
                    {p.source === 'manual' && <IconButton label="Remove" icon={Trash2} onClick={() => doUnmap(p.prompt_id)} />}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <label className="block text-body font-semibold text-ink" htmlFor="gar-map-prompt">Map to a prompt</label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <Combobox id="gar-map-prompt" options={options} value={pick} onChange={setPick} ariaLabel="Map to a prompt" placeholder="Map to a prompt" />
              </div>
              <Button variant="secondary" size="sm" loading={mapping} disabled={!pick} onClick={doMap}>Map prompt</Button>
            </div>
            <div aria-live="polite">
              {mapNote && <p className="m-0 mt-2 text-meta text-ink-2">Saved. The page group updates after tonight&apos;s run.</p>}
            </div>
            {mapFailed && <p className="m-0 mt-2 text-meta text-neg">Could not add the prompts. Your list is unchanged. Press Retry.</p>}
          </section>

          {q === 'hidden_ai_demand' && (
            <section>
              <h3 className="m-0 text-body font-semibold text-ink">Suggested prompts</h3>
              {!suggestions ? (
                <p className="m-0 mt-2 text-body text-ink-3">Suggestions for this page are prepared once a week. Check back soon.</p>
              ) : add.kind === 'added' ? (
                <p className="m-0 mt-2 text-body text-ink" aria-live="polite">
                  {add.n === 1 ? 'Added 1 prompt. See it on the ' : `Added ${add.n} prompts. See them on the `}
                  <Link to="/prompts" className="text-accent-ink underline underline-offset-2">Prompts page</Link>.
                </p>
              ) : (
                <>
                  <ul className="m-0 mt-2 list-none space-y-1 p-0">
                    {suggestions.slice(0, 3).map(s => (
                      <li key={s}>
                        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 py-2 text-body text-ink md:min-h-0">
                          <input
                            type="checkbox"
                            checked={!!checked[s]}
                            onChange={e => setChecked(c => ({ ...c, [s]: e.target.checked }))}
                            className="mt-1 h-4 w-4 shrink-0 accent-[rgb(var(--accent-strong))]"
                          />
                          <span className="min-w-0">{s}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2">
                    <Button variant="primary" size="sm" loading={add.kind === 'adding'} disabled={!chosen.length} onClick={doAdd}>Add selected prompts</Button>
                  </div>
                  {add.kind === 'cap' && (
                    <p className="m-0 mt-2 text-meta text-ink-2">Not added. Your plan&apos;s prompt limit is reached. Remove a prompt or upgrade in <Link to="/account" className="text-accent-ink underline underline-offset-2">Account</Link>.</p>
                  )}
                  {add.kind === 'budget' && (
                    <p className="m-0 mt-2 text-meta text-ink-2">Not added right now. Try again later, or add the prompts yourself on the <Link to="/prompts" className="text-accent-ink underline underline-offset-2">Prompts page</Link>.</p>
                  )}
                  {add.kind === 'error' && (
                    <div className="mt-2">
                      <Notice tone="neg" title="Could not add the prompts. Your list is unchanged. Press Retry." action={<Button variant="secondary" size="sm" onClick={doAdd}>Retry</Button>} />
                    </div>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
