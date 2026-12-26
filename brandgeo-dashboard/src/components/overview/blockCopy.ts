/**
 * blockCopy.ts - customer wording for a refused collection run.
 *
 * A local copy of AIVisibility.tsx's describeCollectionBlock, which is private
 * to that page and out of this task's write scope. Keep the two in step.
 * Rule carried over: never print the server's own text, because it can name
 * our euro cost of goods. Only the cooldown message is passed through.
 *
 * copy: pending bg-copy (every string below)
 */
import type { CollectionBlockReason } from '../../lib/collectionContext'
import { describeWalletBlock } from '../../lib/wallet'

export type BlockAction =
  | { kind: 'link'; to: string; label: string }
  | { kind: 'mailto'; href: string; label: string }

export function describeBlock(block: CollectionBlockReason): { title: string; body: string; action?: BlockAction } {
  const wallet = describeWalletBlock(block.reason)
  if (wallet) return wallet
  switch (block.reason) {
    case 'cooldown': {
      const hrs = block.retryAfterHours
      return {
        title: 'On cooldown',
        body: block.message
          ?? (hrs
            ? `Your plan sets how often a check can run. The next one is available in about ${hrs} hour${hrs === 1 ? '' : 's'}.`
            : 'Your plan sets how often a check can run. Try again shortly.'),
      }
    }
    case 'already_running':
      return { title: 'Already starting', body: 'A check is already starting for this brand. Give it a moment, then reload the page.' }
    case 'hourly_ceiling':
      return { title: 'Rate limit reached', body: 'Too many checks ran in the last hour. Wait a bit, then try again.' }
    case 'monthly_budget':
      return {
        title: 'Monthly limit reached',
        body: 'This plan has used its check allowance for the month. Contact support to raise it.',
        action: {
          kind: 'mailto',
          href: 'mailto:support@getbrandgeo.com?subject=' + encodeURIComponent('Raise my monthly collection allowance'),
          label: 'Contact support',
        },
      }
    case 'platform_budget':
      return { title: 'Paused for everyone', body: 'Checks are paused platform wide right now. Try again later.' }
    case 'budget_unverifiable':
      return { title: 'Temporarily unavailable', body: 'We could not confirm your check allowance just now. Try again in a few minutes.' }
    case 'no active prompts':
      return {
        title: 'Nothing to check',
        body: 'There are no active prompts to check yet. Add one in Prompts, then run again.',
        action: { kind: 'link', to: '/prompts', label: 'Go to Prompts' },
      }
    case 'no active engines':
      return { title: 'Nothing to check', body: 'No AI engines are active on this plan right now.' }
    case 'nothing to collect (already up to date)':
      return { title: 'Already up to date', body: 'Every active prompt has already been checked this month. Nothing new to check.' }
    case 'client not found':
      return { title: 'Could not start', body: 'This client could not be found. Reload the page and try again.' }
    default:
      return { title: 'Could not start the check', body: 'Something went wrong starting the run. Check your connection and try again.' }
  }
}

/** Human labels for the engine bands (the 50 and 25 percent bands in metrics.ts). */
export const BAND_LABEL: Record<string, string> = {
  KNOW: 'Often named',
  PARTIAL: 'Sometimes named',
  MISSING: 'Rarely named',
  UNAVAILABLE: 'Paused',
  NOT_MEASURED: 'Not measured yet',
}

/** "Rarely" is not true for an engine that never named the brand. */
export const bandLabel = (band: string, mentioned: number): string =>
  band === 'MISSING' && mentioned === 0 ? 'Not named' : BAND_LABEL[band] ?? band

export const BAND_TONE: Record<string, 'pos' | 'warn' | 'neg' | 'neutral'> = {
  KNOW: 'pos',
  PARTIAL: 'warn',
  MISSING: 'neg',
  UNAVAILABLE: 'neutral',
  NOT_MEASURED: 'neutral',
}
