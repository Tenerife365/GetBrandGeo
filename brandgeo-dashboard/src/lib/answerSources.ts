/** Pure reader of ai_results.citations. Stored shape: [{ link, title, source, index }]. */
export interface AnswerSource { url: string; title: string; host: string }

export function parseSources(raw: unknown, limit = 8): AnswerSource[] {
  let list = raw
  if (typeof list === 'string') { try { list = JSON.parse(list) } catch { return [] } }
  if (!Array.isArray(list)) return []
  const out: AnswerSource[] = []
  for (const x of list) {
    const o = typeof x === 'string' ? { link: x } : x && typeof x === 'object' ? (x as Record<string, unknown>) : null
    const link = o ? [o.link, (o as Record<string, unknown>).url].find((v): v is string => typeof v === 'string') : undefined
    if (!link || !o) continue
    let u: URL
    try { u = new URL(link) } catch { continue }
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || out.some(s => s.url === u.href)) continue
    const host = u.hostname.replace(/^www\./, '')
    const title = (o as Record<string, unknown>).title
    out.push({ url: u.href, title: typeof title === 'string' && title.trim() ? title.trim() : host, host })
    if (out.length === limit) break
  }
  return out
}
