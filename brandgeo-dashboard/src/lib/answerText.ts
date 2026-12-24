/**
 * answerText.ts - a stored answer excerpt as a person would read it.
 *
 * `response_snippet` is a 300 character cut of the engine's raw answer: it can
 * start and stop inside a word and carries Markdown and long links. Pure, so
 * node tests can load it.
 */

/** Plain text of an answer: no Markdown marks, links kept as their words. */
export function plainAnswer(text: string): string {
  return text
    .replace(/^\s*(?:\d+[.)]|[-*])\s+/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    // A link cut off by the end of the excerpt.
    .replace(/!?\[([^\]]*)\]\([^)]*$/, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\\(?=[^\p{L}\p{N}\s])/gu, '')
    .replace(/[*`]+/g, '')
    .replace(/[_#>|]+/g, ' ')
    .replace(/\s*[\u2013\u2014]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The stored excerpt without the half words at its ends, marked where it goes on. */
export function readableSnippet(snippet: string | null | undefined): string {
  const raw = (snippet ?? '').trim()
  // An answer starts with a capital, a digit or a mark. A small letter means the cut fell inside a word or a sentence.
  const cutStart = /^\p{Ll}/u.test(raw)
  let t = plainAnswer(cutStart ? raw.replace(/^\p{Ll}+[,.;:)]?\s+/u, '') : raw)
  if (!t) return ''
  if (!/[.!?:)"\u201d]$/.test(t) && raw.length >= 240) t = `${t.replace(/[\s,;]*\S*$/, '') || t} ...`
  return cutStart ? `... ${t}` : t
}
