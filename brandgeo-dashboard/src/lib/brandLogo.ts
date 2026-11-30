/**
 * brandLogo.ts: which image URLs a BrandLogo tile tries, in order. Pure, so
 * tests/client_logo.test.js can pin the ladder. See components/BrandLogo.tsx.
 */

export function domainOf(url?: string | null): string | null {
  if (!url) return null
  try {
    const u = url.includes('://') ? url : `https://${url}`
    const h = new URL(u).hostname.replace(/^www\./, '')
    return h.includes('.') ? h : null
  } catch { return null }
}

/** The ordered list of image URLs to try for one brand. */
export function logoSources(logoUrl?: string | null, website?: string | null): string[] {
  const out: string[] = []
  // data:image/ only ever comes from a demo-mode preview; the server stores https.
  if (logoUrl && /^(https:\/\/|data:image\/)/i.test(logoUrl)) out.push(logoUrl)
  const domain = domainOf(website)
  if (domain) {
    out.push(`https://www.google.com/s2/favicons?sz=128&domain_url=https://${domain}`)
    out.push(`https://icons.duckduckgo.com/ip3/${domain}.ico`)
  }
  return Array.from(new Set(out))
}
