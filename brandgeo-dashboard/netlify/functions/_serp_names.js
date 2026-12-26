// Puts back company names that SerpApi loses when it turns a Google answer
// into data.
//
// Google wraps some names in an interactive label. SerpApi's parser skips that
// label, so the answer reaches us as "- : a platform that ..." or "Peec AI , ,
// and Ahrefs". Proven on 2026-12-26 with three stored searches: the names are
// in the page SerpApi keeps for each search (search_metadata.raw_html_file).
//
// A name is only inserted where the words around it in the page match the words
// around the gap in the answer, exactly once. No match, no change. Every
// failure returns the text as it came: this step can never cost an answer.

const MAX_HTML = 4_000_000
const FETCH_MS = 5000
const CONTEXT = 24
const MARK = '\u0001'

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' '
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

// The label is Google's text, not ours: plain characters on one line only.
function cleanName(raw) {
  const s = decode(String(raw || '')).replace(/[\u0000-\u001f[\]|<>*_`\\]/g, ' ').replace(/\s+/g, ' ').trim()
  return s.length >= 2 && s.length <= 80 && /\p{L}/u.test(s) ? s : null
}

const squash = (s) => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '')

// AI Overview: the link is there with no text, next to a label such as
// "Acme AI search visibility". Only the leading words that also stand in the
// link's own host are the name. The rest of the label is Google's search phrase.
function nameFromLabel(label, url) {
  const clean = cleanName(label)
  let host = ''
  try { host = new URL(url).hostname.replace(/^www\./, '') } catch { return null }
  const parts = host.split('.')
  const core = squash(parts.slice(0, -1).join('') || host)
  if (!clean || !core) return null
  const words = clean.split(' ')
  for (let n = words.length; n > 0; n--) {
    const s = squash(words.slice(0, n).join(' '))
    if (s.length >= 3 && core.includes(s)) return words.slice(0, n).join(' ')
  }
  return null
}

// The page as plain text, block ends as line breaks, one MARK per lost name.
function readPage(html) {
  const names = []
  const mark = (name) => { names.push(name); return MARK }
  let s = html.replace(/\u0001/g, '')

  // AI Mode: <div data-container-id><span>...<span class="">NAME</span>...</div>
  s = s.replace(/<div data-container-id="[^"]*"[^>]*>((?:(?!<\/?div\b)[\s\S]){0,4000}?)<\/div>/g, (whole, inner) => {
    const label = /\|kB0Yic\|\[\[&quot;(.{1,200}?)&quot;,&quot;[0-9a-f]{8,}&quot;/.exec(inner)
    if (!label) return whole
    const shown = inner.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '')
    const name = cleanName(shown)
    return name ? mark(name) : whole
  })

  // AI Overview: <a href="/url?...url=LINK...">(nothing)</a><!--...[[["LABEL"...-->
  s = s.replace(/<a\b([^>]*)>((?:\s|<!--(?:(?!-->)[\s\S])*-->)*)<\/a>\s*<!--((?:(?!-->)[\s\S]){0,4000}?)-->/g, (whole, attrs, _in, comment) => {
    const href = /\bhref="([^"]*)"/.exec(attrs)
    const label = /\|\[\[\[&quot;(.{1,200}?)&quot;/.exec(comment)
    if (!href || !label) return whole
    const url = /[?&]url=([^&]+)/.exec(decode(href[1]))
    let target = url ? url[1] : decode(href[1])
    try { target = decodeURIComponent(target) } catch { /* keep as it is */ }
    const name = nameFromLabel(label[1], target)
    return name ? mark(name) : whole
  })

  s = s.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(?:p|div|li|ul|ol|table|tbody|thead|tr|td|th|h[1-6]|br|hr|section)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
  return { text: decode(s), names }
}

// Same reduced form for both sides: no spaces, no markdown signs, a line break
// for the end of a block or a table cell. `at` maps back to the original.
function reduce(text, { page = false } = {}) {
  let out = ''
  const at = []
  const marks = []
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (page && c === MARK) { marks.push(out.length); continue }
    if (c === '\n' || c === '\r' || (!page && c === '|')) {
      out += '\n'; at.push(i)
      continue
    }
    if (/[\s\u200b\ufeff*_#`\\|]/.test(c)) continue
    out += c; at.push(i)
  }
  return { out, at, marks }
}

function restoreNames(text, html) {
  if (!text || !html) return { text, added: [] }
  const page = readPage(html)
  if (!page.names.length) return { text, added: [] }
  const src = reduce(page.text, { page: true })
  const dst = reduce(text)
  const inserts = []

  src.marks.forEach((pos, k) => {
    const line = src.out.lastIndexOf('\n', pos - 1) + 1
    const end = src.out.indexOf('\n', pos)
    const after = src.out.slice(pos, end < 0 ? undefined : end).slice(0, CONTEXT)
    const before = src.out.slice(line, pos).slice(after.length >= 12 ? -8 : -CONTEXT)

    // The name fills its block: a lost first table cell. The next cell is the
    // only context, and it must follow an empty first cell in the answer.
    if (!before && !after) {
      const next = /^\n+([^\n]+)/.exec(src.out.slice(pos, pos + 400))?.[1].slice(0, CONTEXT) || ''
      if (next.length < 8) return
      const cells = []
      for (let p = dst.out.indexOf(next); p >= 0; p = dst.out.indexOf(next, p + 1)) {
        const row = /(?:^|\n)\|[ \t]?([ \t]*\|[ \t]*)$/.exec(text.slice(Math.max(0, dst.at[p] - 40), dst.at[p]))
        if (row) cells.push(dst.at[p] - row[1].length)
      }
      if (cells.length === 1) inserts.push({ i: cells[0], k, name: page.names[k] })
      return
    }
    if (before.length + after.length < 8) return

    const hits = []
    const key = before + after
    for (let p = dst.out.indexOf(key); p >= 0; p = dst.out.indexOf(key, p + 1)) {
      const spot = p + before.length
      // The block starts with the name: so must the line in the answer.
      if (!before) {
        const from = dst.out.lastIndexOf('\n', spot - 1) + 1
        if (!/^(?:[-•]|\d+\.)?$/.test(dst.out.slice(from, spot))) continue
      }
      // The block ends with the name: so must the line in the answer.
      if (!after && spot < dst.out.length && !/[\n[]/.test(dst.out[spot])) continue
      hits.push(spot)
    }
    if (hits.length !== 1) return

    const spot = hits[0]
    let i = spot < dst.at.length ? dst.at[spot] : text.length
    while (i > 0 && text[i - 1] === '\\') i--
    inserts.push({ i, k, name: page.names[k] })
  })

  let out = text
  for (const { i, name } of inserts.sort((a, b) => b.i - a.i || b.k - a.k)) {
    const left = i > 0 && !/[\s(*[]/.test(out[i - 1]) ? ' ' : ''
    const right = i < out.length && /[\p{L}\p{N}(\\|/]/u.test(out[i]) ? ' ' : ''
    out = out.slice(0, i) + left + name + right + out.slice(i)
  }
  return { text: out, added: inserts.sort((a, b) => a.i - b.i).map(x => x.name) }
}

// Reads the page SerpApi kept for this search. The key is not sent. `leftMs` is
// what the caller can still spend; with under a second the step is skipped.
async function withLostNames(text, searchMetadata, { leftMs = FETCH_MS, fetchImpl = fetch } = {}) {
  try {
    const url = String(searchMetadata?.raw_html_file || '')
    const ms = Math.min(FETCH_MS, leftMs)
    if (!text || ms < 1000 || !/^https:\/\/serpapi\.com\/searches\/[\w./-]+\.html$/.test(url)) return text
    const r = await fetchImpl(url, { signal: AbortSignal.timeout(ms), redirect: 'error' })
    if (!r.ok) { console.warn('[SerpNames] page not read: HTTP', r.status); return text }
    const html = await r.text()
    if (html.length > MAX_HTML) { console.warn('[SerpNames] page too large:', html.length); return text }
    const done = restoreNames(text, html)
    if (done.added.length) console.log('[SerpNames] names put back:', done.added.length)
    return done.text
  } catch (e) {
    console.warn('[SerpNames] skipped:', e.message)
    return text
  }
}

module.exports = { withLostNames, restoreNames, nameFromLabel }
