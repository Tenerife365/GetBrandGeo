import { forwardRef } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import BrandLogo from './BrandLogo'

// The workspace identity at the top of the sidebar: logo, brand, market and the
// shortcut that opens the command palette. The palette itself decides nothing
// about access; Layout passes it only what this login can already reach.
// Imports nothing from `motion`, because Layout renders it on every route.

export interface WorkspacePillProps {
  name:        string
  website?:    string | null
  logoUrl?:    string | null
  /** The market, or how many locations are shown. */
  market?:     string | null
  /** Group label shown to admins only (Active, Research, ...). */
  groupLabel?: string | null
  shortcut:    string
  expanded?:   boolean
  /** This login can open more than one brand: show that the pill switches. */
  canSwitch?:  boolean
  onOpen:      () => void
}

const WorkspacePill = forwardRef<HTMLButtonElement, WorkspacePillProps>(function WorkspacePill(p, ref) {
  const under = [p.market, p.groupLabel].filter(Boolean).join(' · ')
  return (
    <div className="mx-2 my-1.5 px-2 py-2 flex-shrink-0 sidebar-well">
      <button
        ref={ref}
        type="button"
        onClick={p.onOpen}
        aria-haspopup="dialog"
        aria-expanded={!!p.expanded}
        aria-keyshortcuts="Control+K Meta+K"
        aria-label={`${p.name}${under ? `, ${under}` : ''}. Switch or search`}
        className="side-row min-h-[44px] gap-2.5"
      >
        <BrandLogo name={p.name} website={p.website} logoUrl={p.logoUrl} sizeClass="w-8 h-8" roundedClass="rounded-lg" textClass="text-xs" />
        <span className="flex-1 min-w-0 text-left">
          <span className="block text-sm font-medium text-ink truncate" title={p.name}>{p.name}</span>
          <span className="flex items-center justify-between gap-2">
            <span className="min-w-0 text-meta text-ink-3 truncate" title={under}>{under}</span>
            <kbd className="hidden md:inline-block flex-shrink-0 text-[10px] leading-4 text-ink-3 border border-line-2 rounded-badge px-1 font-sans whitespace-nowrap">{p.shortcut}</kbd>
          </span>
        </span>
        {p.canSwitch && <ChevronsUpDown size={14} className="flex-shrink-0 text-ink-3" aria-hidden="true" />}
      </button>
    </div>
  )
})

export default WorkspacePill
