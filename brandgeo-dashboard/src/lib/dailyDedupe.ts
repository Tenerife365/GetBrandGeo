/**
 * dailyDedupe.ts - one answer per prompt, engine and UTC day in history reads.
 *
 * A manual Force Refresh used to delete every earlier ai_results row for the
 * prompts it re-ran, so a client's trend restarted on each click (run 248,
 * 2026-12-15). It now keeps every row and asks again. A second run on the same
 * day then leaves two answers for one prompt and engine; counting both would
 * weigh that day twice. Every history read therefore keeps only the newest
 * answer per (prompt_id, llm, UTC day). Earlier days are untouched.
 *
 * Pure, no imports, so netlify/functions/mcp-server.js can require it directly
 * (it is esbuild-bundled, see tests/ts_require_bundler.test.js).
 */

export interface DedupeRow {
  id: number
  prompt_id?: number | null
  llm?: string | null
  checked_at?: string | null
}

/** The key one answer is kept for, or null when the row cannot be keyed. */
export function dailyKey(row: DedupeRow): string | null {
  if (row.prompt_id == null || !row.llm || !row.checked_at) return null
  const day = String(row.checked_at).slice(0, 10)
  return `${row.prompt_id}|${row.llm}|${day}`
}

function newer(a: DedupeRow, b: DedupeRow): boolean {
  const ta = Date.parse(String(a.checked_at))
  const tb = Date.parse(String(b.checked_at))
  if (ta !== tb) return ta > tb
  return a.id > b.id
}

/**
 * Keep the newest row per (prompt_id, llm, UTC day). Rows that cannot be keyed
 * are kept as they are. Order of the input is preserved for the rows kept.
 */
export function dedupeDaily<Row extends DedupeRow>(rows: Row[]): Row[] {
  const best = new Map<string, Row>()
  for (const r of rows) {
    const k = dailyKey(r)
    if (k === null) continue
    const cur = best.get(k)
    if (!cur || newer(r, cur)) best.set(k, r)
  }
  return rows.filter((r) => {
    const k = dailyKey(r)
    return k === null || best.get(k) === r
  })
}
