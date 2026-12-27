/**
 * scoreLabels.ts: the one place that names and explains the AI visibility
 * score. Overview, its side panel and AI Visibility all read from here, so the
 * same number cannot carry a different word, unit or explanation per page.
 *
 * Units: the overall score is a weighted average, so it reads "out of 100".
 * The six signals are shares and read in percent.
 *
 * Every `what` line describes what computeAiVisibilityScore really counts. If
 * a formula changes there, change the line here in the same commit.
 */
import type { PillarKey } from './views/dashboardView'

export const NOT_MEASURED_LABEL = 'Not measured yet'
export const SCORE_UNIT = 'out of 100'

export type ScoreTone = 'neutral' | 'pos' | 'warn' | 'neg'
export interface ScoreBand { label: string; tone: ScoreTone }

/**
 * The word next to the overall score. Nothing checked is not a verdict, and a
 * brand no answer names yet is told so instead of "Needs work".
 */
export function scoreBand(score: number, opts: { checked: number; mentioned: number }): ScoreBand {
  if (opts.checked === 0) return { label: NOT_MEASURED_LABEL, tone: 'neutral' }
  if (opts.mentioned === 0) return { label: 'Not recommended yet', tone: 'neutral' }
  if (score >= 60) return { label: 'Strong', tone: 'pos' }
  if (score >= 35) return { label: 'Developing', tone: 'warn' }
  return { label: 'Needs work', tone: 'neg' }
}

export interface PillarLabel {
  title: string
  /** A few words, shown under or beside the name. */
  short: string
  /** One or two sentences, shown when the signal is opened. */
  what: string
  /** Shown instead of a number while the signal has nothing to measure. */
  pending: string
}

export const PILLAR_LABELS: Record<PillarKey, PillarLabel> = {
  recognition: {
    title: 'Recognition',
    short: 'How often you are named',
    what: 'The share of AI answers that name your brand, across the latest answer to each prompt on each engine.',
    pending: 'Measured after the first check',
  },
  knowledge: {
    title: 'Knowledge',
    short: 'How high you rank',
    what: 'How high your brand sits when an answer names it: first place counts as 100% and lower places count less. It needs at least one answer that gives a ranked position.',
    pending: 'Measured once an answer ranks you',
  },
  sentiment: {
    title: 'Sentiment',
    short: 'Tone when you are named',
    what: 'The tone of the answers that name your brand: positive counts in full, neutral counts half. It needs at least one answer that names you.',
    pending: 'Measured once you are named',
  },
  accuracy: {
    title: 'Accuracy',
    short: 'Named in the top 3',
    what: 'The share of answers naming your brand that place it in the top 3. An answer that names you without a ranking counts as top 3. It needs at least one answer that names you.',
    pending: 'Measured once you are named',
  },
  reach: {
    title: 'Reach',
    short: 'Engines that name you',
    what: 'The share of AI engines that name your brand at least once, out of the engines that answered.',
    pending: 'Measured after the first check',
  },
  consistency: {
    title: 'Consistency',
    short: 'Questions where most engines name you',
    what: 'The share of your prompts where at least 60% of the engines checked name your brand.',
    pending: 'Measured after the first check',
  },
}
