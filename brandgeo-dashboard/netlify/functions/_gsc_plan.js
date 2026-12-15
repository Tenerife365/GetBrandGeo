/**
 * _gsc_plan.js - which plans get the Google AI Reality module.
 *
 * Ruling D1, 2026-12-15: Growth and up; plans below see a read-only teaser.
 * A threshold over planRank() from _plans.js, the same shape as MCP_MIN_PLAN.
 * _plans.js and the plan ladder are read, never edited.
 */
const { isValidPlan, planRank } = require('./_plans')

const GSC_MIN_PLAN = 'growth'

function gscAllowedFor(plan) {
  return isValidPlan(plan) && planRank(plan) >= planRank(GSC_MIN_PLAN)
}

module.exports = { GSC_MIN_PLAN, gscAllowedFor }
