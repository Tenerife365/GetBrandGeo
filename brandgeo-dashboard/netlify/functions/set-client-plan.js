// ============================================================================
// set-client-plan.js  --  admin-only: change a client's plan/tier, or grant a
// one-off trial / complimentary plan for a period, with an optional
// congratulatory notification (in-dashboard banner + branded email) to the client.
//
// The clients table is service-role write-only, so this holds the service key
// behind requireAuth({ adminOnly: true }). Every change writes an append-only
// client_events audit row. Trials/comps set plan_grant_until so expire-plan-grants.js
// reverts them to Free automatically.
//
// POST body:
//   { client_id, plan,
//     grant_type: 'manual' | 'trial' | 'comp',   (default 'manual')
//     period_days?: number,        // trial/comp: days from today
//     grant_until?: 'YYYY-MM-DD',  // trial/comp: explicit end date (overrides period_days)
//     note?: string,               // internal label, e.g. "Managed launch bonus"
//     notify?: boolean,            // default true — banner + email to the client
//     message?: string }           // optional extra line in the client notice
//
// -> { ok, client_id, plan, plan_source, plan_grant_until, tone, warning?,
//      notified, email }
// ============================================================================
const { createClient } = require('@supabase/supabase-js');
const { requireAuth, readBrandAccount } = require('./_auth');
const { isWalletPlan, WALLET_PLANS, isValidPlan, planRank, planUnlocks, PLAN_LABELS, PLAN_ORDER } = require('./_plans');
const { refreshCadenceFor } = require('./_cost');
const { sendBrandedEmail, APP_URL } = require('./_email');
const { INTERNAL_RESEARCH_PLAN_SOURCE, RESEARCH_CATEGORY } = require('./_internal_research');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const GRANT_TYPES = new Set(['manual', 'trial', 'comp']);

function todayPlusDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}

function fmtDate(ymd) {
  const d = new Date(ymd);
  if (isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}

// Build the client-facing notice (banner text + email content) for a change.
function buildNotice({ brandName, fromPlan, toPlan, grantType, grantUntil, message }) {
  const u = planUnlocks(toPlan);
  const isGrant = grantType === 'trial' || grantType === 'comp';
  const tone = planRank(toPlan) > planRank(fromPlan) ? 'upgrade'
    : planRank(toPlan) < planRank(fromPlan) ? 'downgrade' : 'same';

  const engineLine = u.engineLabels.length
    ? `${u.engineLabels.length} AI engine${u.engineLabels.length > 1 ? 's' : ''} monitored: ${u.engineLabels.join(', ')}.`
    : null;
  const untilHuman = grantUntil ? fmtDate(grantUntil) : null;

  let title;
  let leadPara;
  if (isGrant) {
    title = `You've unlocked ${u.label} on BrandGEO`;
    leadPara = `We've activated the ${u.label} plan on your BrandGEO workspace${untilHuman ? `, complimentary through ${untilHuman}` : ''}. There's nothing to pay.`;
  } else if (tone === 'upgrade') {
    title = `Your BrandGEO plan is now ${u.label}`;
    leadPara = `Your BrandGEO workspace has been upgraded to the ${u.label} plan.`;
  } else {
    title = `Your BrandGEO plan is now ${u.label}`;
    leadPara = `Your BrandGEO workspace is now on the ${u.label} plan.`;
  }

  const bullets = [];
  if (engineLine) bullets.push(engineLine);
  if (u.blurb) bullets.push(u.blurb);
  if (isGrant && untilHuman) {
    bullets.push(`Complimentary through ${untilHuman}. Your workspace returns to Free after that unless you choose to continue.`);
  }

  // Banner body: one compact plain-text line.
  const body = [leadPara, engineLine, message ? message.trim() : null].filter(Boolean).join(' ');

  const paragraphs = [`Hi ${brandName} team,`, leadPara];
  if (message && message.trim()) paragraphs.push(message.trim());
  paragraphs.push('Sign in to see it in action.');

  return {
    kind: isGrant ? 'plan_grant' : 'plan_change',
    tone,
    title,
    body,
    meta: { plan: toPlan, unlocked: u.engineLabels, until: grantUntil || null, tone, grant_type: grantType },
    email: {
      subject: title,
      heading: title,
      paragraphs,
      bullets,
      cta: { label: 'Open your dashboard', url: APP_URL },
      footerNote: isGrant && untilHuman
        ? `This is a complimentary ${u.label} plan through ${untilHuman}. When it ends, your workspace returns to the Free plan unless you choose to continue. No card is charged.`
        : null,
    },
  };
}

// True when the plan must not be changed from here: plan source
// 'internal_research' AND category still 'research'. Moving the category is the
// explicit act that unlocks it.
function isInternalResearchLocked(client) {
  return !!client
    && client.plan_source === INTERNAL_RESEARCH_PLAN_SOURCE
    && client.category === RESEARCH_CATEGORY;
}

exports.handler = async (event) => {
  const auth = await requireAuth(event, { adminOnly: true });
  if (auth.response) return auth.response;
  const { headers } = auth;

  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: 'Method Not Allowed' };

  let body;
  try { body = JSON.parse(event.body); } catch { return { statusCode: 400, headers, body: 'Invalid JSON' }; }

  const { client_id, plan, note, message } = body;
  const grant_type = body.grant_type || 'manual';
  const notify = body.notify !== false;

  if (!client_id) return { statusCode: 400, headers, body: JSON.stringify({ error: 'client_id required' }) };
  // Enumerate from PLAN_ORDER, never by hand: a prose copy of the ladder is a
  // third mirror and drifts on its own (docs/qa/plans-divergence-b1.md §5).
  // A wallet plan needs a wallet, so only the database's wallet functions set it.
  if (!isValidPlan(plan) || isWalletPlan(plan)) return { statusCode: 400, headers, body: JSON.stringify({ error: `Invalid plan. One of: ${PLAN_ORDER.filter((p) => !WALLET_PLANS.includes(p)).join(', ')}` }) };
  if (!GRANT_TYPES.has(grant_type)) return { statusCode: 400, headers, body: JSON.stringify({ error: 'grant_type must be manual, trial or comp' }) };

  // Resolve the grant end date for trial/comp.
  let grantUntil = null;
  if (grant_type === 'trial' || grant_type === 'comp') {
    if (body.grant_until) {
      if (!DATE_RE.test(body.grant_until) || isNaN(Date.parse(body.grant_until))) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: 'grant_until must be YYYY-MM-DD' }) };
      }
      grantUntil = body.grant_until;
    } else if (Number.isInteger(body.period_days) && body.period_days > 0 && body.period_days <= 3650) {
      grantUntil = todayPlusDays(body.period_days);
    } else {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'A trial or comp needs period_days (1-3650) or grant_until (YYYY-MM-DD)' }) };
    }
    if (plan === 'free') {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'A trial or comp grant needs a paid plan, not Free' }) };
    }
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  // Load the current state (for from_plan, brand name, Stripe warning).
  // `category` is read for the refresh-cadence write below and for NOTHING else:
  // it is what keeps the 27 city-research clients out of automatic collection
  // even if an admin grants one of them a paid plan from this endpoint.
  const { data: client, error: ce } = await supabase
    .from('clients').select('id, name, plan, category, plan_source, stripe_subscription_id').eq('id', client_id).single();
  if (ce || !client) return { statusCode: 404, headers, body: JSON.stringify({ error: 'client not found' }) };

  // Internal research guard (2026-11-25). A row whose plan source is
  // 'internal_research' is one of BrandGEO's own city research workspaces; its
  // plan exists only to pick research engines. This endpoint would overwrite
  // plan_source with manual, trial or comp, which turns an internal workspace
  // into what every report reads as a client grant. So it is refused while the
  // row is still in the Research category. To make it a real client, the admin
  // first moves the category (set-client-category.js, the Category control in
  // the client switcher), and then sets the plan here.
  if (isInternalResearchLocked(client)) {
    return {
      statusCode: 409, headers,
      body: JSON.stringify({
        error: 'This is an internal research workspace. Move it out of the Research category first, then change its plan.',
        code: 'internal_research_locked',
      }),
    };
  }

  const fromPlan = client.plan || 'free';

  // ---- update the plan ------------------------------------------------------
  // refresh_cadence is written HERE, alongside plan, because this is one of the
  // moments a tier is established and the two must never disagree (2026-07-31).
  // Before this, an admin could move a client to Growth and the client would keep
  // whatever cadence it happened to hold — in practice 'manual', so the weekly
  // refresh the tier is sold on simply never happened. refreshCadenceFor returns
  // 'manual' for a research client regardless of the plan being granted.
  //
  // This writes cadence on an EXISTING row, which is correct and is not the
  // backfill that was ruled out: the trigger is a deliberate plan change by an
  // admin, not a sweep over the current book.
  //
  // last_refresh_at is deliberately NOT touched. A client mid-cycle keeps its
  // pending refresh; a plan change should not restart or skip the clock.
  const cadence = refreshCadenceFor(plan, client.category);
  const update = { plan, plan_source: grant_type, refresh_cadence: cadence };
  if (grant_type === 'trial' || grant_type === 'comp') {
    update.plan_grant_until = grantUntil;
    update.plan_grant_note = note || `${PLAN_LABELS[plan]} ${grant_type}`;
  } else {
    update.plan_grant_until = null;
    update.plan_grant_note = note || null;
  }

  const { error: ue } = await supabase.from('clients').update(update).eq('id', client_id);
  if (ue) {
    console.error('[set-client-plan] update failed:', ue.message);
    return { statusCode: 500, headers, body: JSON.stringify({ error: ue.message }) };
  }

  // ---- audit event ----------------------------------------------------------
  const eventType = grant_type === 'trial' ? 'trial_grant' : grant_type === 'comp' ? 'comp_grant' : 'plan_change';
  await supabase.from('client_events').insert({
    client_id, actor: auth.user.id, type: eventType, from_plan: fromPlan, to_plan: plan,
    meta: { grant_until: grantUntil, note: note || null, notified: notify, refresh_cadence: cadence },
  });

  // A manual change to a Stripe-billed client can be overwritten by the next
  // webhook — surface it rather than silently letting them drift.
  const warning = client.stripe_subscription_id
    ? 'This client has an active Stripe subscription; a Stripe event may later overwrite this manual change.'
    : null;

  // ---- notify the client (banner + email) -----------------------------------
  const notice = buildNotice({ brandName: client.name || 'there', fromPlan, toPlan: plan, grantType: grant_type, grantUntil, message });
  let emailResult = { sent: false };

  if (notify) {
    // Notice routing (docs/arch/agency-multi-brand.md 9.6). On a brand in an
    // agency account the brand's logins are the agency's end customer (a
    // guest), so no client_notifications row is written and the plan email
    // goes to the account's owners instead. When the account kind cannot be
    // read, nothing goes to the customer side at all: no banner, no email
    // (fail toward less disclosure, as expire-plan-grants.js does).
    const brandAccount = await readBrandAccount(supabase, client_id);
    const route = !brandAccount.ok ? 'unknown' : brandAccount.kind === 'agency' ? 'agency' : 'direct';

    if (route === 'direct') {
      await supabase.from('client_notifications').insert({
        client_id, kind: notice.kind, title: notice.title, body: notice.body,
        meta: notice.meta, cta_label: 'Open your dashboard', cta_url: APP_URL,
      });
    }

    // Recipients: the brand's logins (direct) or the account owners (agency),
    // each resolved through auth.users.
    const emails = [];
    if (route !== 'unknown') {
      try {
        const { data: rows, error: re } = route === 'agency'
          ? await supabase.from('account_members').select('user_id').eq('account_id', brandAccount.accountId).eq('role', 'owner')
          : await supabase.from('user_profiles').select('id').eq('client_id', client_id);
        if (re) console.warn('[set-client-plan] recipient lookup failed:', re.code || re.message);
        for (const r of rows || []) {
          const uid = route === 'agency' ? r.user_id : r.id;
          try {
            const { data } = await supabase.auth.admin.getUserById(uid);
            if (data?.user?.email) emails.push(data.user.email);
          } catch { /* skip a user we can't resolve */ }
        }
      } catch (e) { console.warn('[set-client-plan] email lookup failed:', e.message); }
    } else {
      console.warn(`[set-client-plan] client ${client_id}: account kind unreadable; customer notice and email skipped`);
    }

    if (route === 'unknown') {
      emailResult = { sent: false, skipped: true, error: 'account kind unreadable; customer notice skipped' };
    } else if (emails.length) {
      const r = await sendBrandedEmail({ to: emails, ...notice.email });
      emailResult = { sent: r.ok, skipped: r.skipped, error: r.error, recipients: emails.length };
    } else {
      emailResult = { sent: false, skipped: true, error: 'no client login email found' };
    }
  }

  console.log(`[set-client-plan] client ${client_id}: ${fromPlan} -> ${plan} (${grant_type}${grantUntil ? ' until ' + grantUntil : ''}, cadence ${cadence}) by ${auth.user.id}`);
  return {
    statusCode: 200, headers,
    body: JSON.stringify({
      ok: true, client_id, plan, plan_source: grant_type, plan_grant_until: grantUntil,
      refresh_cadence: cadence,
      tone: notice.tone, warning, notified: notify, email: emailResult,
    }),
  };
};

exports.isInternalResearchLocked = isInternalResearchLocked;
