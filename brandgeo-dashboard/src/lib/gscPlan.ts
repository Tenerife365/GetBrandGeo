/**
 * gscPlan.ts: mirror of netlify/functions/_gsc_plan.js (ruling D1: Growth and
 * up; plans below see a read-only teaser). The server stays the authority: a
 * plan the mirror lets through but the server refuses renders the same teaser.
 */
import { planRank, PLAN_ORDER, PLAN_LABELS, type Plan } from './planConfig'

export const GSC_MIN_PLAN = 'growth'

export function gscAllowedFor(plan: string | null | undefined): boolean {
  return !!plan && PLAN_ORDER.includes(plan as Plan) && planRank(plan) >= planRank(GSC_MIN_PLAN)
}

export function gscPlanLabel(plan: string): string {
  return PLAN_LABELS[plan as Plan] ?? plan
}
