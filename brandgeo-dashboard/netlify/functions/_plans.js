// ============================================================================
// _plans.js  --  CommonJS mirror of the plan facts the frontend keeps in
// src/lib/planConfig.ts. Netlify functions can't import the Vite-bundled .ts at
// runtime, so the ladder, the labels and the human blurbs are carried here as a
// hand-synced copy (same tradeoff already accepted for _cost.js <-> planConfig
// ENGINE_COST_EUR and _score.js <-> aiVisibilityScore.ts).
// UPDATE PLAN_ORDER / PLAN_LABELS / PLAN_BLURB TOGETHER WITH planConfig.ts.
//
// The per-plan ENGINE table is deliberately NOT mirrored here any more. It used
// to be (a PLAN_ENGINES map plus a LIVE_ENGINES filter set) and it drifted:
// Growth was promising a fifth engine it is not entitled to, and growth_pro was
// missing from every table in this file (docs/qa/plans-divergence-b1.md F1-F4).
// planUnlocks() now derives engines from _cost.js's PLAN_LIVE_ENGINES through
// activeEnginesFor(), which is the copy that ENFORCES entitlement, so what the
// upgrade email promises and what the collection queue actually runs cannot
// disagree. Do not reintroduce a per-plan engine table here.
// ============================================================================

const { activeEnginesFor } = require('./_cost');

// Mirror of planConfig.ts PLAN_ORDER. MUST match it index for index, for all
// eight plans. planRank() below reads the INDEX, and set-client-plan.js:47 uses
// planRank to decide whether a plan change is announced to the customer as an
// upgrade or a downgrade. When growth_pro was missing from this array it ranked
// 0, so a EUR 449 upgrade was emailed to the buyer in downgrade tone with the
// Free plan's blurb. A plan missing here does not throw; it silently becomes
// Free (see planUnlocks below). That is the defect class this file has already
// shipped once, so verify against planConfig.ts rather than assuming.
// `radar` inserted at position 1, 2026-07-31 (ruling decision 1).
// The wallet (docs/arch/wallet.md): pay per check, no plan price. 'wallet_trial' is an
// account that has never topped up, 'wallet' one that has. Their places in the order
// decide the gates: after free and before radar (paid features closed), after
// growth_pro and before managed (open). wallet_apply_plan() in the database sets them.
const PLAN_ORDER = ['free', 'wallet_trial', 'radar', 'essentials', 'growth', 'growth_pro', 'wallet', 'managed', 'pro', 'enterprise'];
const WALLET_PLANS = ['wallet_trial', 'wallet'];
const isWalletPlan = (p) => WALLET_PLANS.includes(p);

// Mirror of planConfig.ts PLAN_LABELS.
const PLAN_LABELS = {
  free: 'Free', radar: 'Radar', essentials: 'Essentials', growth: 'Growth',
  growth_pro: 'Growth PRO', managed: 'Managed', pro: 'Pro', enterprise: 'Enterprise',
  wallet_trial: 'Pay as you go', wallet: 'Pay as you go',
};

// Engine id -> human label, for the congrats email + banner. Display only; the
// per-plan engine SET comes from _cost.js, never from this file.
// EVERY engine id that activeEnginesFor() can return MUST have a key here.
// planUnlocks() does `ENGINE_LABELS[e] || e`, so a missing key does not throw,
// it prints the raw id. `ai_overview` was missing for the few hours between the
// engine shipping and this line, which would have emailed a customer the literal
// string "ai_overview" in the list of what their EUR 449 just bought. This file
// is the copy a paying customer reads at the moment they are charged.
const ENGINE_LABELS = {
  chatgpt: 'ChatGPT', gemini: 'Gemini', claude: 'Claude', perplexity: 'Perplexity',
  meta: 'Meta AI', google_ai: 'Google AI Mode', ai_overview: 'Google AI Overviews',
  copilot: 'Copilot', deepseek: 'DeepSeek', grok: 'Grok',
};

// One human line per plan, for the congrats email + banner body. Every claim
// here has to be true of the plan it describes: this text is sent to a customer
// at the moment they are charged. Engine counts must match _cost.js's
// PLAN_LIVE_ENGINES; limits come from planConfig.ts's PLAN_* tables.
const PLAN_BLURB = {
  // Named the engine, so it changed when the engine did (1b, 2026-07-31). This
  // text is sent to a customer at the moment they are charged, and it would have
  // promised ChatGPT to someone whose account collects Gemini.
  free:       'A single AI engine (Gemini) so you can see where your brand stands.',
  // Every claim here is checked against what the tier actually grants, because
  // this string is sent to a customer at the moment they are charged: two
  // engines (PLAN_LIVE_ENGINES.radar), seven prompts (PLAN_PROMPTS.radar),
  // weekly (PLAN_COLLECTION_COOLDOWN_HOURS.radar = 168), one website. It does
  // not mention ChatGPT, which Radar does not carry, and it does not promise a
  // prompt count above the tier's own (ruling decision 4).
  // "checked weekly" WAS a promise the product did not keep (bg-verify F2):
  // nothing wrote clients.refresh_cadence, every row sat at the column default
  // 'manual', schedule-collections was inert, and no automatic collection ever
  // happened for anyone.
  //
  // RESTORED 2026-07-31, in the same change that made it true, exactly as the
  // note here asked. refreshCadenceFor() in _cost.js now derives the cadence from
  // the tier and five paths write it whenever a plan is established, so a Radar
  // client is provisioned with refresh_cadence='weekly' and the hourly
  // schedule-collections cron collects them. The other half of the claim was
  // already true and still is: PLAN_COLLECTION_COOLDOWN_HOURS.radar is 168, so
  // the customer may also force a fresh check once a week themselves.
  //
  // THE ONE CAVEAT, and it is why this says "from signup". No backfill was run,
  // so a client that existed before that change keeps 'manual' until its plan is
  // next written. Every Radar client is necessarily new, so the claim holds for
  // every reader of this string. If Radar is ever granted to a pre-existing
  // client by some route that does not write cadence, this sentence stops being
  // true for them.
  radar:      'Two AI engines, Gemini and Claude, across seven buyer prompts for one website, checked automatically every week from the day you sign up.',
  essentials: 'The three core AI engines, self-serve, for teams that run their own visibility.',
  // CORRECTED 2026-07-29. Three claims here were false at the moment of charge.
  // `growth` sold AI Social, which is admin-only and shows as coming soon to
  // customers. `growth_pro` sold "a faster refresh cycle", which stopped being
  // true when every paid plan moved to the same weekly cadence. `managed` said
  // five engines when it now has seven.
  growth:     'All five live AI engines, including Google AI Mode, plus site audit, for brands scaling their AI presence.',
  growth_pro: 'Two more AI engines than Growth, Grok and Google AI Overviews, at the same prompt allowance, plus three times the SEO page depth and more social channels.',
  managed:    'A done-for-you service across all seven live AI engines, with our team running your visibility and acting on the findings.',
  pro:        'Everything in Managed at higher volume, more markets, and priority support, with the next wave of engines unlocking automatically.',
  enterprise: 'Custom scale, dedicated support, and bespoke reporting for large brands and agencies.',
  // copy: pending bg-copy
  wallet_trial: 'Five live AI engines, paid per check from your balance.',
  wallet: 'All seven live AI engines, Google AI Reality, site audits and MCP access, paid per check from your balance.',
};

function isValidPlan(p) {
  return typeof p === 'string' && PLAN_ORDER.includes(p);
}

function planRank(p) {
  const i = PLAN_ORDER.indexOf(p);
  return i < 0 ? 0 : i;
}

// Remote MCP access (docs/arch/mcp-access.md). A threshold over planRank(), NOT
// a list of plans: _plans.js has drifted from planConfig.ts before (growth_pro
// missing from every table here, CLAUDE.md Growth PRO defects C1 to C4, and
// docs/qa/plans-divergence-b1.md F1 to F4), and a list would be one more copy
// of the ladder to drift. Unknown plan strings fail closed.
// UI mirror: planConfig.ts FEATURE_MIN_PLAN.mcp_access; tests/mcp_server.test.js
// proves the two agree for every plan in PLAN_ORDER.
const MCP_MIN_PLAN = 'radar';
function mcpAllowedFor(plan) {
  return isValidPlan(plan) && planRank(plan) >= planRank(MCP_MIN_PLAN);
}

// What a plan unlocks, in human terms, for notifications. engineLabels is
// derived from _cost.js's activeEnginesFor(), so it is exactly the set of
// engines the queue will run for this plan.
function planUnlocks(plan) {
  const key = isValidPlan(plan) ? plan : 'free';
  const engineLabels = activeEnginesFor(key, null).map((e) => ENGINE_LABELS[e] || e);
  return {
    plan: key,
    label: PLAN_LABELS[key],
    engineLabels,
    blurb: PLAN_BLURB[key],
  };
}

module.exports = {
  PLAN_ORDER, PLAN_LABELS, ENGINE_LABELS, PLAN_BLURB,
  WALLET_PLANS, isWalletPlan,
  isValidPlan, planRank, planUnlocks,
  MCP_MIN_PLAN, mcpAllowedFor,
};
