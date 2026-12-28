/**
 * _audit_names.js - one list of companies for a whole audit, counted in every
 * full answer.
 *
 * Each answer used to be judged alone. On 27 Dec 2026 the model kept a company in
 * five answers and refused it in three others, and an answer that opened with
 * "the most cited are A, B, C and D" was stored with one name. A reader who opens
 * the answer sees that, so the counts have to hold against the text.
 *
 *   1. candidates: what _analysis.js finds, plus names in a bold list with commas
 *   2. votes: the model's yes or no per answer, added up over the audit
 *   3. count: every accepted name is looked for in every full answer
 *
 * Only for audits. Collected client data keeps its own rules. No extra API call.
 */
const { isCompanyName, dedupeKey, scanForKnownCompetitors, buildBrandMatchers } = require('./_analysis')
const { classifyCompetitors } = require('./_competitor_filter')
const { nameKey } = require('./_not_rivals')

const NAMES_AT_ONCE = 15        // model calls at the same time
const MAX_CANDIDATES = 15       // what one model call reads
const PROSE = 99                // position of a name found in the text, not in a list
const RETRY_AFTER_MS = 4000     // a short rate limit is over by then

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const straight = (s) => String(s || '').replace(/[\u2018\u2019]/g, "'")
/** "Later", "Close", "Fresh": a name that is also a word. "HubSpot", "G2" and "Peec AI" are not. */
const isPlainWord = (name) => /^\p{Lu}[\p{Ll}'\u2019]+$/u.test(name)

/**
 * A plain word counts as a name only where it cannot be the first word of a
 * sentence, a bullet or a heading, and is not the start of a longer name. At the
 * start of a line it counts when a list of names follows ("Later, Buffer and ...")
 * or when it stands alone as a list entry ("11. **Later**: ...", "| Later |").
 * A missed name makes a count lower, and the report says so. A wrong one is false.
 */
function plainWordIsNamed(text, word) {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(word)}(?![\\p{L}\\p{N}])`, 'gu')
  for (const m of text.matchAll(re)) {
    const after = text.slice(m.index + word.length)
    // "1. Slack - team chat", "### Slack": the entry is the name itself.
    if (/(^|\n)[ \t]*(#{1,6}[ \t]+(\d+[.)][ \t]*)?|\d+[.)][ \t]+)$/.test(text.slice(0, m.index)) && /^[ \t]*(:|[-\u2013\u2014][ \t]|\r?\n|$)/.test(after)) return true
    if (/^['\u2019]?[ \t-]+[\p{Lu}\p{N}]/u.test(after)) continue
    const before = text.slice(0, m.index).replace(/[*_"'\u201c\u2018([ \t]+$/u, '')
    const opens = !before || /[\n.!?:;|#>\u2022\u2026-]$/u.test(before) || /(^|\n)\s*\d+[.)]$/.test(before)
    const entry = /\*\*$/.test(text.slice(0, m.index)) ? /^(:\*\*|\*\*\s*([:(|\n\u2013\u2014-]|$))/.test(after) : /\|\s*$/.test(before) && /^\s*\|/.test(after)
    if (!opens || entry || /^\**(,| (and|or|vs\.?|y|o|e|und|et|\u0219i)) \**\p{Lu}/u.test(after)) return true
  }
  return false
}

/**
 * "When I Work" is a company, "When I work with small teams" is not: every word
 * stored with a capital needs one in the text. A spelling this cannot find
 * ("X and Y" for "X & Y") stays with the scan that found it.
 */
function capitalsMatch(text, name) {
  const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '')
  const words = fold(name).trim().split(/\s+/)
  if (words.length < 2) return true
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${words.map((w) => `(${escaped(w)})`).join('[\\s_.-]+')}(?![\\p{L}\\p{N}])`, 'giu')
  const all = [...fold(text).matchAll(re)]
  return !all.length || all.some((m) => words.every((w, i) => !/^\p{Lu}/u.test(w) || /^\p{Lu}/u.test(m[i + 1])))
}

/** The text without the longer accepted names that contain this one: "Zoho Books" is not a mention of "Zoho". */
function withoutLonger(text, forms, all) {
  const longer = all.filter((n) => forms.every((f) => f !== n) && forms.some((f) => n.length > f.length && ` ${n} `.includes(` ${f} `)))
  return longer.sort((a, b) => b.length - a.length).reduce((t, n) => t.replace(new RegExp(escaped(n), 'giu'), ' \u00a7 '), text)
}

/** "**Semrush, Ahrefs, and Peec AI**": one bold span, several names. Three or more only. */
function namesInBoldLists(text) {
  const out = []
  for (const [, span] of String(text || '').matchAll(/\*\*([^*\n]{8,400})\*\*/g)) {
    const parts = span.split(/\s*[,;]\s*(?:and\s+|or\s+|y\s+|e\s+|și\s+|und\s+|et\s+)?|\s+(?:and|or)\s+/i).map((p) => p.replace(/[.:]+$/, '').trim()).filter(Boolean)
    if (parts.length < 3) continue
    const names = parts.filter((p) => /^(?:[\p{Lu}\p{N}]|\p{Ll}+\p{Lu})/u.test(p) && p.split(/\s+/).length <= 5 && isCompanyName(p))
    // A sentence in bold gives one or two by accident. A list gives nearly all.
    if (names.length >= 3 && names.length >= parts.length - 1) out.push(...names.map((name) => ({ name, line: span.slice(0, 160) })))
  }
  return out
}

function candidatesOf(stored, text) {
  let list
  try { list = JSON.parse(stored || '[]') } catch { list = [] }
  if (!Array.isArray(list)) list = []
  const seen = new Set(list.map((c) => dedupeKey(c.name)))
  for (const { name, line } of namesInBoldLists(text)) {
    if (list.length >= MAX_CANDIDATES) break
    if (seen.has(dedupeKey(name))) continue
    seen.add(dedupeKey(name))
    list.push({ pos: PROSE, name, unsure: line })
  }
  return list
}

/** Accepted: a yes in two answers, or a yes in at least half of the answers that list it. */
function accepted(votes) {
  return [...votes.values()].filter((v) => v.yes >= 2 || (v.yes > 0 && v.yes * 2 >= v.seen))
}

/**
 * @param answers [{ text, prompt, competitors }] competitors as analyseResponse stores them
 * @returns {{ lists: (string|null)[], unread: number }} unread: answers the model could not judge, even at the second try
 */
async function readNames(answers, { domain, aliases, brandName, category, timeoutMs, retryAfterMs = RETRY_AFTER_MS, classify = classifyCompetitors }) {
  const cands = answers.map((a) => candidatesOf(a.competitors, a.text))
  const kept = new Array(answers.length).fill(null)
  let unread = 0
  const judge = async (i) => {
    if (!cands[i].length) { kept[i] = []; return }
    for (let round = 0; round < 2; round++) {
      if (round) await new Promise((r) => setTimeout(r, retryAfterMs))
      let failed = false
      const list = await classify(cands[i], {
        brand: brandName || domain.split('.')[0], snippet: answers[i].text, promptText: answers[i].prompt,
        industry: category, timeoutMs, allowUnknown: true, onUnread: () => { failed = true },
      })
      if (!failed) { kept[i] = list; return }
    }
    unread++
  }
  for (let i = 0; i < answers.length; i += NAMES_AT_ONCE) {
    await Promise.all(answers.slice(i, i + NAMES_AT_ONCE).map((_, k) => judge(i + k)))
  }

  // Nothing was judged: every answer keeps its own names, without the ones only the model could confirm.
  if (unread && cands.every((list, i) => !list.length || !kept[i])) {
    return { lists: cands.map((list) => { const sure = list.filter((c) => !c.unsure); return sure.length ? JSON.stringify(sure.map(({ pos, name }) => ({ pos, name }))) : null }), unread }
  }

  // An answer that was not judged has no vote. It is still searched for the accepted names.
  const votes = new Map()
  cands.forEach((list, i) => {
    if (!kept[i]) return
    const yes = new Set(kept[i].map((c) => nameKey(c.name)))
    for (const key of new Set(list.map((c) => nameKey(c.name)))) {
      const v = votes.get(key) || { key, seen: 0, yes: 0, forms: new Set() }
      v.seen++
      if (yes.has(key)) v.yes++
      votes.set(key, v)
    }
    for (const c of list) votes.get(nameKey(c.name)).forms.add(straight(c.name))
  })
  const good = accepted(votes)
  const goodKeys = new Set(good.map((v) => v.key))
  const matchers = buildBrandMatchers({ brand_aliases: aliases, brand_website: domain })
  const allForms = good.flatMap((v) => [...v.forms])

  const lists = answers.map((a, i) => {
    const out = [], have = new Set()
    const add = (pos, name) => { const k = nameKey(name); if (goodKeys.has(k) && !have.has(k)) { have.add(k); out.push({ pos, name }) } }
    for (const c of cands[i]) add(c.pos, c.name)
    for (const v of good) {
      if (have.has(v.key)) continue
      const text = withoutLonger(straight(a.text), [...v.forms], allForms)
      const found = scanForKnownCompetitors(text, [...v.forms], matchers).find(({ name }) => isPlainWord(name) ? plainWordIsNamed(text, name) : capitalsMatch(text, name))
      if (found) add(PROSE, found.name)
    }
    return out.length ? JSON.stringify(out) : null
  })
  return { lists, unread }
}

module.exports = { readNames, namesInBoldLists }
