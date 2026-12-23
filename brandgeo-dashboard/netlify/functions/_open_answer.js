/**
 * _open_answer.js - which answer of a free audit is open before the email, and
 * the display rules for an answer that Gemini wrote with Google Search.
 *
 * Google's terms ("Grounding with Google Search") let such an answer be shown
 * only to the person who asked, unchanged, and together with the Search
 * Suggestions that came with it. So it travels once, in the reply to the
 * visitor's own request (audit-domain.js), in full and with its suggestions.
 * Neither the text nor the suggestions are stored, and the report link, which
 * can be opened by anyone who has it, never carries them.
 */

/** THE SWITCH: false hides every Google Search answer in the free audit. */
const SHOW_GOOGLE_ANSWER = true

// How many questions are fully readable before the email (ruling 2026-12-20).
// A public audit asks 4, so one open question leaves three behind the gate.
const MAX_OPEN_PROMPTS = 1
const MAX_SUGGESTIONS_CHARS = 60000

const cleanText = (v) => (typeof v === 'string' ? v.trim() : '')

/** Rows stored before 2026-12-23 do not say, so a Gemini row counts as one. */
const usedGoogleSearch = (r) => !!r && r.engine === 'gemini' && r.grounded !== false

/**
 * The suggestions block exactly as Google sent it, or null when it is missing
 * or holds anything that could run. Never repaired: a changed block may not be
 * shown, so the answer is then not shown either.
 */
function safeSuggestions(html) {
  if (typeof html !== 'string' || !html.trim() || html.length > MAX_SUGGESTIONS_CHARS) return null
  if (/<\s*\/?\s*(script|iframe|object|embed|form|base|meta|link)\b/i.test(html)) return null
  if (/<[^>]*[\s"'/]on[a-z]+\s*=/i.test(html) || /javascript\s*:/i.test(html)) return null
  return html
}

/**
 * The questions shown in full before the email. Best example first: an answer
 * that named another company and not the visitor, then any answer without the
 * visitor, then the first readable answer. Rows with no question or no answer
 * text are skipped, never rendered blank. Fail-soft on shape.
 * `usable` decides which answers may be shown at all.
 */
function pickOpen(results, competitorFlags, usable) {
  const all = (Array.isArray(results) ? results : []).filter((r) => r && cleanText(r.prompt))
  // With one question, the open one would be the whole report.
  if (new Set(all.map((r) => cleanText(r.prompt))).size < 2) return []

  const flags = Array.isArray(competitorFlags) ? competitorFlags : []
  const named = (r) => {
    if (r.brand_mentioned) return null
    const flag = flags.find((f) => f && f.engine === r.engine && cleanText(f.prompt) === cleanText(r.prompt) && cleanText(f.competitor_name))
    return flag ? cleanText(flag.competitor_name) : null
  }
  const rank = (r) => (r.brand_mentioned ? 2 : named(r) ? 0 : 1)

  return all
    .filter(usable)
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i)
    .slice(0, MAX_OPEN_PROMPTS)
    .map(({ r }) => ({ row: r, named: named(r) }))
}

/** From a stored audit: never an answer that used Google Search. */
function openPrompts(audit) {
  return pickOpen(audit.engine_results, audit.competitor_flags, (r) => cleanText(r.snippet) && !usedGoogleSearch(r))
    .map(({ row, named }) => ({
      question: cleanText(row.prompt), engine: row.engine, answer: cleanText(row.snippet),
      brand_mentioned: !!row.brand_mentioned, named,
    }))
}

/**
 * For the reply to the visitor who asked. `live` runs beside `results`:
 * [{ text, grounded, suggestionsHtml }], held in memory only.
 */
function openPromptForVisitor(results, competitorFlags, live, show = SHOW_GOOGLE_ANSWER) {
  const rows = results.map((r, i) => ({ ...r, ...live[i], suggestionsHtml: safeSuggestions(live[i] && live[i].suggestionsHtml) }))
  const [best] = pickOpen(rows, competitorFlags, (r) => cleanText(r.text) && (!usedGoogleSearch(r) || (show && r.suggestionsHtml)))
  if (!best) return null
  const { row, named } = best
  return {
    question: cleanText(row.prompt), engine: row.engine, answer: row.text, complete: true,
    brand_mentioned: !!row.brand_mentioned, named,
    ...(usedGoogleSearch(row) ? { search_suggestions_html: row.suggestionsHtml } : {}),
  }
}

/** Stored rows as the report may carry them: the text of a Google Search answer left out. */
const withoutGoogleText = (results) => (Array.isArray(results) ? results.map((r) => (usedGoogleSearch(r) ? { ...r, snippet: null } : r)) : results)

module.exports = { SHOW_GOOGLE_ANSWER, usedGoogleSearch, safeSuggestions, openPrompts, openPromptForVisitor, withoutGoogleText }
