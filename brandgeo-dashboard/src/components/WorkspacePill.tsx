import { forwardRef } from 'react'
import BrandLogo from './BrandLogo'

// The workspace identity at the top of the sidebar. Replaces the client select,
// the Group select and the Internal/Research control. For a login that can switch
// workspace it is a button that opens the command palette; for a single-brand
// viewer it is static brand text. Imports nothing from `motion`, and nothing
// heavy, because Layout renders it on every route.

export interface WorkspacePillProps {
  name:        string
  website?:    string | null
  logoUrl?:    string | null
  /** Group label shown to admins only (Active, Research, ...). */
  groupLabel?: string | null
  /** Subtitle for a static identity. */
  subtitle?:   string
  /** When false the pill is plain text, not a button. */
  interactive: boolean
  shortcut:    string
  expanded?:   boolean
  onOpen:      () => void
}

const WorkspacePill = forwardRef<HTMLButtonElement, WorkspacePillProps>(function WorkspacePill(p, ref) {
  const logo = <BrandLogo name={p.name} website={p.website} logoUrl={p.logoUrl} sizeClass="w-9 h-9" roundedClass="rounded-lg" textClass="text-xs" />

  if (!p.interactive) {
    return (
      <div className="mx-2 my-1.5 px-2 py-2 flex-shrink-0 sidebar-well">
        <div className="flex items-center gap-2.5 px-1 py-1">
          {logo}
          <span className="min-w-0 text-left">
            <span className="block text-sm font-medium text-ink truncate">{p.name}</span>
            <span className="block text-meta text-ink-3">{p.subtitle ?? 'Your dashboard'}</span>
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-2 my-1.5 px-2 py-2 flex-shrink-0 sidebar-well">
      <button
        ref={ref}
        type="button"
        onClick={p.onOpen}
        aria-haspopup="dialog"
        aria-expanded={!!p.expanded}
        aria-keyshortcuts="Control+K Meta+K"
        aria-label={`Workspace ${p.name}. Open the command palette`} /* copy: pending bg-copy */
        className="side-row min-h-[44px] sm:min-h-0 gap-2.5"
      >
        {logo}
        <span className="flex-1 min-w-0 text-left">
          <span className="block text-sm font-medium text-ink truncate">{p.name}</span>
          {p.groupLabel && <span className="block text-meta text-ink-3 truncate">{p.groupLabel}</span>}
        </span>
        <kbd className="hidden sm:inline-block flex-shrink-0 text-meta text-ink-3 border border-line-2 rounded-badge px-1.5 py-0.5 font-sans">{p.shortcut}</kbd>
      </button>
    </div>
  )
})

export default WorkspacePill
