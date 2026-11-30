/**
 * BrandLogo: a client's brand logo tile, reused across the app (sidebar,
 * brand switcher, Account) so brand identity is the same everywhere.
 *
 * Source ladder:
 *   1. clients.logo_url: found on the client's own site by client-logo.js,
 *      or pasted / uploaded in Account settings
 *   2. Google's favicon service for the site's domain
 *   3. DuckDuckGo's icon service
 *   4. initials
 *
 * logo.clearbit.com used to be step 1 for every client. It stopped resolving
 * (0 of 36 client domains, measured 2026-11-30), so it is gone. Google answers
 * an unknown site with a 16 px grey globe and a 404; a browser may still paint
 * that body, so any service image under 24 px is treated as a miss.
 */
import { useEffect, useMemo, useState } from 'react'
import { logoSources } from '../lib/brandLogo'

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function BrandLogo({
  name,
  website,
  logoUrl,
  sizeClass = 'w-9 h-9',
  roundedClass = 'rounded-lg',
  textClass = 'text-xs',
}: {
  name: string
  website?: string | null
  logoUrl?: string | null
  sizeClass?: string
  roundedClass?: string
  textClass?: string
}) {
  const sources = useMemo(() => logoSources(logoUrl, website), [logoUrl, website])
  const [idx, setIdx] = useState(0)
  useEffect(() => { setIdx(0) }, [sources])

  const src = idx < sources.length ? sources[idx] : null
  const isStored = !!logoUrl && src === logoUrl
  const next = () => setIdx(i => i + 1)

  return (
    <span className={`${sizeClass} ${roundedClass} bg-accent-tint text-accent-ink ring-1 ring-accent-ink/25 flex items-center justify-center ${textClass} font-semibold shrink-0 overflow-hidden`}>
      {src
        ? <img
            key={src}
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={next}
            onLoad={e => {
              // A stored logo is trusted at any size; a service placeholder is not.
              if (!isStored && e.currentTarget.naturalWidth > 0 && e.currentTarget.naturalWidth < 24) next()
            }}
            className="w-full h-full object-contain bg-on-accent"
          />
        : initials(name)}
    </span>
  )
}
