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

/** "**Semrush, Ahrefs, and Peec AI**": one bold span, several names. Three or more only. */
function namesInBoldLists(text) {
  const out = []
  for (const [, span] of String(text || '').matchAll(/\*\*([^*\n]{8,400})\*\*/g)) {
    const parts = span.split(/\s*[,;]\s*(?:and\s+|or\s+|y\s+|e\s+|și\s+|und\s+|et\s+)?|\s+(?:and|or)\s+/i).map((p) => p.replace(/[.:]+$/, '').trim()).filter(Boolean)
    if (parts.length < 3) continue
    const names = parts.filter((p) => /^[\p{Lu}\p{N}]/u.test(p) && p.split(/\s+/).length <= 5 && isCompanyName(p))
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
async function readNames(answers, { domain, aliases, brandName, category, timeoutMs, classify = classifyCompetitors }) {
  const cands = answers.map((a) => candidatesOf(a.competitors, a.text))
  const kept = new Array(answers.length).fill(null)
  let unread = 0
  const judge = async (i) => {
    if (!cands[i].length) { kept[i] = []; return }
    for (let round = 0; round < 2; round++) {
      let failed = false
      const list = await classify(cands[i], {
        brand: brandName || domain.split('.')[0], snippet: answers[i].text, promptText: answers[i].prompt,
        industry: category, timeoutMs, allowUnknown: true, onUnread: () => { failed = true },
      })
      kept[i] = list
      if (!failed) return
    }
    unread++
  }
  for (let i = 0; i < answers.length; i += NAMES_AT_ONCE) {
    await Promise.all(answers.slice(i, i + NAMES_AT_ONCE).map((_, k) => judge(i + k)))
  }

  const votes = new Map()
  cands.forEach((list, i) => {
    const yes = new Set(kept[i].map((c) => nameKey(c.name)))
    for (const key of new Set(list.map((c) => nameKey(c.name)))) {
      const v = votes.get(key) || { key, seen: 0, yes: 0, forms: new Set() }
      v.seen++
      if (yes.has(key)) v.yes++
      votes.set(key, v)
    }
    for (const c of list) votes.get(nameKey(c.name)).forms.add(c.name)
  })
  const good = accepted(votes)
  const goodKeys = new Set(good.map((v) => v.key))
  const matchers = buildBrandMatchers({ brand_aliases: aliases, brand_website: domain })

  const lists = answers.map((a, i) => {
    const out = [], have = new Set()
    const add = (pos, name) => { const k = nameKey(name); if (goodKeys.has(k) && !have.has(k)) { have.add(k); out.push({ pos, name }) } }
    for (const c of cands[i]) add(c.pos, c.name)
    for (const v of good) {
      if (have.has(v.key)) continue
      const found = scanForKnownCompetitors(a.text || '', [...v.forms], matchers)[0]
      if (found) add(PROSE, found.name)
    }
    return out.length ? JSON.stringify(out) : null
  })
  return { lists, unread }
}

module.exports = { readNames, namesInBoldLists }
