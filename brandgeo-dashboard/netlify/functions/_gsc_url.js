/**
 * _gsc_url.js - the ONE URL normalization for the Hybrid Truth Engine
 * (docs/arch/hybrid-truth-engine.md 7.1).
 *
 * Used on Search Console page URLs (gsc_page_daily.page_norm) and on the
 * links in ai_results.citations, so both sides of the join meet in one shape.
 * Pure, no imports.
 *
 * normalizePage(raw) -> { norm, unparsed }
 *   1. Parse with new URL(); a string that does not parse as http(s) is kept
 *      trimmed and flagged unparsed (never dropped silently).
 *   2. Lower case host (URL does this), default port dropped (URL does this),
 *      leading "www." dropped.
 *   3. Fragment dropped, which removes the "#:~:text=" highlights.
 *   4. Tracking parameters dropped; the rest kept, sorted by key.
 *   5. Trailing "/" removed except on the root; duplicate slashes collapsed.
 *   6. Percent-encoded unreserved characters decoded, nothing else.
 *   7. Output host + path + ('?' + query), no scheme.
 */

const TRACKING_EXACT = new Set(['gclid', 'fbclid', 'msclkid', 'srsltid', '_ga'])
const MAX_LEN = 2048

function isTracking(key) {
  const k = key.toLowerCase()
  return k.startsWith('utm_') || TRACKING_EXACT.has(k)
}

// %41 -> A, %7E -> ~ ; leaves %2F, %20 and every reserved escape alone.
function decodeUnreserved(s) {
  return s.replace(/%([0-9A-Fa-f]{2})/g, (m, hex) => {
    const ch = String.fromCharCode(parseInt(hex, 16))
    return /[A-Za-z0-9\-._~]/.test(ch) ? ch : '%' + hex.toUpperCase()
  })
}

function normalizePage(raw) {
  const s = typeof raw === 'string' ? raw.trim() : ''
  if (!s) return { norm: '', unparsed: true }
  let u
  try {
    u = new URL(s)
  } catch (_) {
    return { norm: s.slice(0, MAX_LEN), unparsed: true }
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { norm: s.slice(0, MAX_LEN), unparsed: true }
  }

  let host = u.hostname.toLowerCase()
  if (host.startsWith('www.')) host = host.slice(4)
  if (u.port) host += ':' + u.port   // URL already drops 80 and 443

  let path = decodeUnreserved(u.pathname || '/').replace(/\/{2,}/g, '/')
  if (path.length > 1 && path.endsWith('/')) path = path.replace(/\/+$/, '')
  if (path === '' ) path = '/'

  const kept = []
  for (const [k, v] of u.searchParams) {
    if (!isTracking(k)) kept.push([k, v])
  }
  kept.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)))
  const query = kept.length ? '?' + new URLSearchParams(kept).toString() : ''

  // The root renders as the host alone, so "example.com/" and "example.com"
  // are one page.
  const out = host + (path === '/' ? '' : path) + query
  return { norm: out.slice(0, MAX_LEN), unparsed: false }
}

/** Convenience: the normalized string only. */
function norm(raw) {
  return normalizePage(raw).norm
}

module.exports = { normalizePage, norm, isTracking }
