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

export function pillarFix(key: PillarKey, cells: ReadonlyArray<Cell>, engines: ReadonlyArray<EngineDetail>): FixPromptItem | null {
  if (cells.length === 0) return null
  const named = cells.filter(c => c.brand_mentioned)
  switch (key) {
    case 'recognition':
      if (named.length === cells.length) return null
      return named.length * 4 < cells.length
        ? { id: fixIds.visibilityAll(), title: 'Rarely named by AI engines' }
        : { id: fixIds.consistency(), title: 'Named for some questions and not for others' }
    case 'consistency':
      return named.length === cells.length ? null : { id: fixIds.consistency(), title: 'Named for some questions and not for others' }
    case 'reach':
      return engineFix(engines.find(e => e.pct === 0))
    case 'knowledge':
    case 'accuracy':
      return named.some(c => c.brand_position !== null && c.brand_position > 3)
        ? { id: fixIds.ranking(), title: 'Named below the top three' }
        : null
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
  // Named, but low in the list: the same fix as a low Knowledge signal.
  if (a.brand_mentioned) return a.brand_position && a.brand_position > 3 ? { id: fixIds.ranking(), title: 'Named below the top three' } : null
  if (!a.text) return null
  const same = cells.filter(c => c.prompt_id === a.prompt_id)
  if (same.length === 0) return null
  return same.some(c => c.brand_mentioned)
    ? engineFix(engines.find(e => e.id === a.llm))
    : { id: fixIds.promptGap(a.prompt_id), title: fixPromptGapTitle(a.text) }
}
