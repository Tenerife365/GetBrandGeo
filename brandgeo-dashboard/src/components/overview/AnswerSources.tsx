import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { supabase, isDemoMode } from '../../lib/supabase'
import { parseSources, type AnswerSource } from '../../lib/answerSources'

/**
 * The pages one stored answer cited. Read on demand for that single answer, so
 * the Overview never loads them. Most engines hand back no list of sources; then
 * this draws nothing rather than suggesting the answer cited none.
 */
export default function AnswerSources({ clientId, resultId }: { clientId: number | null; resultId: number }) {
  const [sources, setSources] = useState<AnswerSource[]>([])

  useEffect(() => {
    setSources([])
    if (isDemoMode || !clientId) return
    let stale = false
    void (async () => {
      const { data, error } = await supabase
        .from('ai_results')
        .select('citations')
        .eq('client_id', clientId)
        .eq('id', resultId)
        .maybeSingle()
      if (!stale && !error) setSources(parseSources(data?.citations))
    })()
    return () => { stale = true }
  }, [clientId, resultId])

  if (sources.length === 0) return null
  return (
    <>
      <h3 className="m-0 mt-5 text-meta font-semibold text-ink-3">Sources cited in this answer</h3>
      <ul className="m-0 mt-2 p-0 list-none space-y-1">
        {sources.map(s => (
          <li key={s.url}>
            <a href={s.url} target="_blank" rel="noopener noreferrer nofollow"
              className="flex items-start gap-2 min-h-[36px] rounded-control px-1 py-1 text-body text-ink-2 hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink">
              <ExternalLink size={14} className="mt-1 shrink-0 text-ink-3" aria-hidden="true" />
              <span className="min-w-0"><span className="block truncate">{s.title}</span><span className="block text-meta text-ink-3 truncate">{s.host}</span></span>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
