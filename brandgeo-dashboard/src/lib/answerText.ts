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
    // Google's highlight labels, in any language: "[Highlight start]", "\\[Beginn der Markierung\\]".
    .replace(/\\?\[(?:Highlight (?:start|end)|(?:Beginn|Ende) der Markierung)\\?\]/gi, '')
    // Pictures, with the joiners and colour marks that belong to them. Not (c), (r) and TM.
    .replace(/(?![\u00a9\u00ae\u2122])\p{Extended_Pictographic}[\u200d\ufe0f\p{Emoji_Modifier}\p{Extended_Pictographic}]*|[\u{1f1e6}-\u{1f1ff}\u20e3\ufe0f]/gu, '')
    // Table rows: the line of dashes goes, cells become a list with commas.
    .replace(/^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*$/gm, '')
    .replace(/^[ \t]*\|(.*)$/gm, (_row, cells: string) => cells.split('|').map(c => c.trim()).filter(Boolean).join(', '))
    // The same line of dashes when the line breaks are already gone.
    .replace(/(^|[\s|]):?-{3,}:?(?=[\s|]|$)/g, '$1')
    // A heading gets a colon, so it does not run into the sentence below it.
    .replace(/^[ \t]*#{1,6}[ \t]+(?:\d+[.)][ \t]+)?(.*?[\p{L}\p{N})*])[ \t]*\r?\n(?=\s*\S)/gmu, '$1:\n')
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
    .replace(/ (?=[,.;:!?](?:\s|$))/g, '')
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
