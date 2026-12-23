/**
 * inspectorFix.ts - which Fix This item belongs to what the Overview inspector
 * shows. Pure. It returns ids and titles only; the text itself always comes from
 * fixPrompt.ts, so a prompt copied here reads the same as one copied on
 * AI Visibility. Null means there is nothing honest to fix.
 */
import { fixIds } from '../fixStates'
import { fixEngineMissingTitle, fixPromptGapTitle } from '../aiVisibilityCopy'
import type { FixPromptItem } from '../fixPrompt'
import type { EngineDetail, PillarKey } from './dashboardView'

interface Cell { prompt_id: number; llm: string; brand_mentioned: boolean; brand_position: number | null }

/** Below this share an engine counts as missing the brand (metrics.ts bands). */
const MISSING_BELOW = 25

export function engineFix(e: Pick<EngineDetail, 'id' | 'label' | 'pct' | 'mentioned'> | undefined): FixPromptItem | null {
  if (!e || e.pct === null || e.pct >= 100) return null
  return e.pct < MISSING_BELOW
    ? { id: fixIds.engineMissing(e.id), title: fixEngineMissingTitle(e.label, e.mentioned) }
    : { id: fixIds.engineLow(e.id), title: `Named in ${e.pct}% of ${e.label} answers` }
}

/** Per question: how many engines name the brand, and its average rank where ranked. */
function perQuestion(cells: ReadonlyArray<Cell>) {
  const by = new Map<number, Cell[]>()
  for (const c of cells) by.set(c.prompt_id, [...(by.get(c.prompt_id) ?? []), c])
  return [...by].map(([id, cs]) => {
    const ranks = cs.flatMap(c => (c.brand_mentioned && c.brand_position ? [c.brand_position] : []))
    return {
      id,
      share: cs.filter(c => c.brand_mentioned).length / cs.length,
      rank: ranks.length ? ranks.reduce((a, b) => a + b, 0) / ranks.length : null,
    }
  })
}

/** "Often placed low" needs a question ranked below third on average, and at least a third of all ranks there. */
function rankingFix(cells: ReadonlyArray<Cell>, promptId?: number): FixPromptItem | null {
  const ranked = cells.filter(c => c.brand_mentioned && c.brand_position)
  const low = ranked.filter(c => (c.brand_position ?? 0) > 3).length
  const hit = perQuestion(cells).some(q => q.rank !== null && q.rank > 3 && (promptId === undefined || q.id === promptId))
  return hit && low * 3 >= ranked.length ? { id: fixIds.ranking(), title: 'Named below the top three' } : null
}

/** The widest true statement about missing mentions: everywhere, on some questions, or on one engine. */
function mentionFix(cells: ReadonlyArray<Cell>, engines: ReadonlyArray<EngineDetail>): FixPromptItem | null {
  const named = cells.filter(c => c.brand_mentioned).length
  if (named === cells.length) return null
  // "Across every engine" must hold for every engine, as in fixItems.ts.
  const byEngine = new Map<string, Cell[]>()
  for (const c of cells) byEngine.set(c.llm, [...(byEngine.get(c.llm) ?? []), c])
  if ([...byEngine.values()].every(cs => cs.filter(c => c.brand_mentioned).length * 4 < cs.length)) return { id: fixIds.visibilityAll(), title: 'Rarely named by AI engines' }
  // The same 60 percent rule the consistency signal and fixPrompt.ts use.
  const qs = perQuestion(cells)
  if (qs.some(q => q.share < 0.6) && qs.some(q => q.share >= 0.6)) return { id: fixIds.consistency(), title: 'Named for some questions and not for others' }
  return engineFix(engines.filter(e => e.pct !== null).sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))[0])
}

export function pillarFix(key: PillarKey, cells: ReadonlyArray<Cell>, engines: ReadonlyArray<EngineDetail>): FixPromptItem | null {
  if (cells.length === 0) return null
  switch (key) {
    case 'recognition':
    case 'consistency':
      return mentionFix(cells, engines)
    case 'reach':
      return engineFix(engines.find(e => e.pct === 0))
    case 'knowledge':
    case 'accuracy':
      return rankingFix(cells)
    case 'sentiment':
      return null
  }
}

/** One answer. Left out: the question when no engine names it, else that engine. */
export function answerFix(
  a: { prompt_id: number; llm: string; brand_mentioned: boolean; brand_position?: number | null; text: string | null },
  cells: ReadonlyArray<Cell>,
  engines: ReadonlyArray<EngineDetail>,
): FixPromptItem | null {
  // Named, but low in the list: judged on today's answers, not on this one alone.
  if (a.brand_mentioned) return a.brand_position && a.brand_position > 3 ? rankingFix(cells, a.prompt_id) : null
  if (!a.text) return null
  const same = cells.filter(c => c.prompt_id === a.prompt_id)
  if (same.length === 0) return null
  return same.some(c => c.brand_mentioned)
    ? engineFix(engines.find(e => e.id === a.llm))
    : { id: fixIds.promptGap(a.prompt_id), title: fixPromptGapTitle(a.text) }
}
