/**
 * topUpMoments.ts: when a pay-per-check account is shown a top-up, and the words.
 *
 * One message at a time, on a moment that means something to the reader: the
 * first score is in, the balance does not cover a full run, or it is empty.
 * The "this run costs more than you have" moment lives in WalletConfirm, and a
 * locked engine or page says it itself. Every figure comes from the server's
 * own quote, so this never disagrees with the price shown before a run.
 * copy: pending bg-copy (every string below)
 */
import { ENGINE_META, PLAN_ENGINES, PLAN_LOCATION_LIMIT, PLAN_PROMPTS, isWalletPlan } from './planConfig'
import { checksLabel, formatCents, type WalletQuote } from './wallet'

export type TopUpMomentId = 'empty' | 'low' | 'first-score'

export interface TopUpMoment { id: TopUpMomentId; title: string; body: string }

export interface TopUpFacts {
  plan: string | null | undefined
  /** At least one usable answer is on the page. */
  hasScore: boolean
  /** A full run: every active prompt on every engine of the plan. */
  quote: Pick<WalletQuote, 'checks' | 'cents' | 'unit_price_cents' | 'balance_cents'>
  /** The smallest amount on sale, from the server. */
  fromCents: number
}

const euros = (cents: number): string => cents % 100 === 0 ? `€${cents / 100}` : formatCents(cents)

/** What a first top-up adds, from the plan tables, so it cannot drift from them. */
export function firstTopUpOpens(): string {
  const engines = PLAN_ENGINES.wallet.filter(e => !PLAN_ENGINES.wallet_trial.includes(e)).map(e => ENGINE_META[e].label)
  return [...engines, `up to ${PLAN_PROMPTS.wallet} prompts`].join(', ') + ` and ${PLAN_LOCATION_LIMIT.wallet} locations`
}

export function topUpMoment({ plan, hasScore, quote, fromCents }: TopUpFacts): TopUpMoment | null {
  if (!isWalletPlan(plan) || !hasScore || !(quote.checks > 0) || !(quote.unit_price_cents > 0) || !(fromCents > 0)) return null
  const trial = plan === 'wallet_trial'
  const left = Math.max(0, Math.floor(quote.balance_cents / quote.unit_price_cents))

  if (left === 0) {
    return {
      id: 'empty',
      title: trial ? 'Your free credit is used up' : 'Your balance is used up',
      body: `Your results stay here. Add ${euros(fromCents)} or more to check again.${trial ? ` Your first top-up also opens ${firstTopUpOpens()}.` : ''}`,
    }
  }
  if (trial) {
    return {
      id: 'first-score',
      title: 'What your first top-up opens',
      body: `${firstTopUpOpens()}, from ${euros(fromCents)}. You still have ${formatCents(quote.balance_cents)} of free credit, enough for ${checksLabel(left)}.`,
    }
  }
  if (quote.balance_cents < quote.cents) {
    return {
      id: 'low',
      title: 'Your balance does not cover a full run',
      body: `You have ${formatCents(quote.balance_cents)}. Checking every prompt on every engine is ${checksLabel(quote.checks)} and costs ${formatCents(quote.cents)}. Add to your balance, or run fewer engines.`,
    }
  }
  return null
}

// ── Dismissal ────────────────────────────────────────────────────────────────

export interface Dismissed { id: TopUpMomentId; balance: number }

/**
 * A dismissed message stays away. "Empty" and "low" may come back only after
 * money was added in between, which is a new situation and not a reminder.
 */
export function isDismissed(list: ReadonlyArray<Dismissed>, id: TopUpMomentId): boolean {
  return list.some(d => d.id === id)
}

/** Drops the dismissals a top-up has made out of date. */
export function keepDismissals(list: ReadonlyArray<Dismissed>, balance: number): Dismissed[] {
  return list.filter(d => d.id === 'first-score' || balance <= d.balance)
}

const key = (clientId: number) => `brandgeo_topup_dismissed_${clientId}`

export function readDismissals(clientId: number): Dismissed[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key(clientId)) ?? '[]')
    return Array.isArray(v) ? v.filter((d): d is Dismissed => !!d && typeof d.id === 'string' && typeof d.balance === 'number') : []
  } catch { return [] }
}

export function writeDismissals(clientId: number, list: ReadonlyArray<Dismissed>): void {
  try { localStorage.setItem(key(clientId), JSON.stringify(list)) } catch { /* shown again next visit */ }
}

// ── Limits ───────────────────────────────────────────────────────────────────

/** The prompt limit, for each kind of account. Only a price plan can "upgrade". */
export function promptLimitWords(plan: string | null | undefined, planLabel: string, cap: number, verb: string):
  { title: string; body: string; short: string; action: string | null } {
  if (plan === 'wallet_trial') {
    const more = `Up to ${PLAN_PROMPTS.wallet} open with your first top-up.`
    return {
      title: `You have used all ${cap} prompts.`,
      body: `${more} Or ${verb.toLowerCase()} one you no longer track.`,
      short: `You can track ${cap} prompts for now. ${more} Or ${verb.toLowerCase()} one to add another.`,
      action: 'See your balance',
    }
  }
  if (plan === 'wallet') {
    return {
      title: `You have used all ${cap} prompts.`,
      body: `${verb} a prompt you no longer track to add a new one.`,
      short: `You can track ${cap} prompts. ${verb} one to add another.`,
      action: null,
    }
  }
  return {
    title: `You have used all ${cap} prompts on ${planLabel}. Archive one or upgrade to add more.`,
    body: `${verb} a prompt you no longer track to add a new one, or upgrade for more.`,
    short: `Your plan allows ${cap} active prompts. ${verb} one to add another, or upgrade.`,
    action: 'Upgrade',
  }
}
