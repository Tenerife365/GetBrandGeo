# Wallet: one account, pay per check

Status: DESIGN, 2026-12-18, revised after `docs/qa/wallet-design-review-2026-12-18.md` (H1 to H5, M1 to M10). Nothing here is built. Roadmap item 2, with the parts of item 3 it depends on.

## 1. Decided by Constantin, 2026-12-18

| Decision | Value | His words |
|---|---|---|
| Price | EUR 0.29 per check, same for every engine | "Yes, design it", to the proposal below |
| Top-ups | EUR 15; 50 (+5 bonus); 150 (+30); 500 (+150) | same |
| Free credit | EUR 5, once per website | shown to him as a default, no objection |
| Features | all paid features open with the first top-up | shown to him as a default, no objection |
| Current customers | keep their plan and terms | shown to him as a default, no objection |
| Protected billing files | NOT yet allowed. Ask before touching (section 9) | |

A check is one question asked to one AI engine, with an answer. An answer that does not name the brand is still a check.
A check with no answer is never charged. That includes AI Overviews when Google shows none (8% of those checks).

## 2. Costs behind the price

45 days to 18 Dec, `ai_results.cost_eur`, EUR per check:

| Engine | Average | 95th percentile | Left at 0.29 | Left at 0.223 (EUR 500 top-up) |
|---|---|---|---|---|
| ChatGPT (gpt-5.5) | 0.091 | 0.137 | 69% | 59% |
| AI Overviews | 0.088 | 0.092 | 70% | 61% |
| Grok | 0.080 | 0.168 | 72% | 64% |
| Google AI Mode | 0.046 | 0.046 | 84% | 79% |
| Gemini | 0.032 | 0.032 | 89% | 86% |
| Claude | 0.032 | 0.040 | 89% | 86% |
| Perplexity | 0.005 | 0.006 | 98% | 98% |

Before Stripe fees, VAT and fixed costs. The two Google figures are our meter's, about twice the real cost (section 7). The dearest single Grok check cost EUR 0.43, above the price.
The watchdog therefore alerts when an engine's 7 day average passes EUR 0.145, half the price.

## 3. The account model

The wallet belongs to `accounts`, not to `clients`: an agency pays for all its brands from one balance. Every client already
has an account (75 of 75, checked 18 Dec), and every viewer is a member of one.

Two new plan ids, because about 15 places read `clients.plan` and nothing else:

| Plan id | Place in `PLAN_ORDER` | Engines | Active prompts | Locations | Paid features |
|---|---|---|---|---|---|
| `wallet_trial` | right after `free` | 5: all but the two Google ones | 10 | 1 | closed |
| `wallet` | right after `growth_pro` | all 7 | 200 | 8 | open |

- Order drives every gate by comparison, so inserting these two leaves each existing plan's gates as they are. A test must
  prove it: compare `hasFeature`, `mcpAllowedFor` and the Google AI gate for all 8 old plans before and after.
- One database function, `wallet_plan_for(account_id)`, decides: `wallet` when the account has a paid top-up that was not fully
  refunded, else `wallet_trial`. It is called by top-up, refund, grant end, subscription end, attach and detach, so a paying
  account never loses its features and a refunded one does not keep them. A top-up also moves the account's `free` brands.
- It stays `wallet` when the balance reaches 0: reading results is never blocked, only new checks are.
- Who may spend: a row in `account_members` for the brand's account, or an admin. An agency's guest passes `assertClientAccess`
  today, so quote and confirm need this second check; a guest gets 403 and sees no amounts. Who may top up: the account owner.
- A run started by an admin is never charged.
- Checkout refuses an account with no wallet brand: it could not spend the money.
- A client on an old plan is never charged from the wallet, even when a sister brand in the same account is.
- `free` is no longer given to new signups once this is on. It stays valid for old rows.

## 4. Money tables

All amounts are integer cents. No float, no rounding.

```sql
create table public.wallets (
  account_id       integer primary key references public.accounts(id) on delete restrict,
  stripe_customer_id text,                 -- reused for every top-up, never written to clients
  balance_cents    bigint      not null default 0,
  unit_price_cents integer     not null default 29 check (unit_price_cents > 0),
  first_topup_at   timestamptz,
  frozen_at        timestamptz,            -- set by a dispute, blocks new checks
  updated_at       timestamptz not null default now()
);

create table public.wallet_transactions (  -- append only
  id              bigint generated always as identity primary key,
  account_id      integer     not null references public.accounts(id) on delete restrict,
  kind            text        not null check (kind in ('free_credit','topup','bonus','checks','unanswered','refund','adjustment')),
  amount_cents    bigint      not null check (amount_cents <> 0),
  balance_after   bigint      not null,
  client_id       integer,
  run_id          bigint,
  job_id          bigint,
  checks          integer,
  stripe_ref      text,
  note            text,
  created_by      uuid,
  idempotency_key text        not null unique,
  created_at      timestamptz not null default now()
);

create table public.wallet_free_grants (   -- one free credit per website
  domain     text primary key,
  account_id integer not null unique,
  granted_at timestamptz not null default now()
);

alter table public.collection_jobs
  add column charged_cents integer not null default 0,
  add column settled_at    timestamptz;
alter table public.collection_runs
  add column unit_price_cents integer,
  add column charged_account_id integer,
  add column request_key      uuid unique;
```

- The balance may go below zero only through a refund or dispute. Checks can never take it there.
- `on delete restrict` protects money history, so three places must change with it: `cleanup_empty_account` skips accounts with a
  wallet; `account_attach_brand`, which deletes the old account itself, moves the balance to the new one in the same transaction
  (two `adjustment` lines) and keeps the empty account; `delete-client.js` refuses while paid balance is left.
- RLS: SELECT for `is_account_member(account_id)` or admin. No write policy. All writes go through the functions below,
  `security definer`, `search_path = ''`. This project gives EXECUTE on every new function to `anon` and `authenticated` by
  default, so each one needs the exact line
  `revoke execute on function ... from public, anon, authenticated; grant execute on function ... to service_role;`.
  Without it anyone could credit himself from the browser.
- `unit_price_cents` sits on the wallet so a later price change does not alter what an existing customer pays unless he
  chooses to.

## 5. Charging for checks

Charge first, give back what was not answered. This is simpler than reserving money, and two runs can never spend the same
euro.

```
quote    wallet-quote.js     -> checks, cents, balance. Writes nothing.
confirm  "Run 15 checks, EUR 4.35" -> enqueue-collection.js with request_key and the confirmed cents
charge   wallet_enqueue_run() in ONE transaction:
           read the plan again: only wallet plans are charged. Refuse any question over 500 characters
           lock the wallet row, refuse if frozen
           over the cost ceiling (below) -> refuse
           same request_key seen before for the same brand -> return that run, charge nothing
           checks x unit price differs from the confirmed cents -> refuse, send the new price
           balance too low -> refuse, say how much is missing
           insert run with charged_account_id, insert jobs (charged_cents on each), one 'checks' line, lower the balance
settle   wallet_settle_job(job_id), when the job ends as done or failed:
           lock the job row, stop if settled_at is set or the job is not done or failed
           count its engines without a good answer ('error', and the [no_ai_overview] row)
           if any: one 'unanswered' line on charged_account_id, raise that balance
           set settled_at
sweep    hourly: settle finished jobs with charged_cents > 0 and no settled_at
```

- The job key for a give-back is `unanswered:<job_id>`, so a retry, the reaper and the sweep can all try and only one counts.
- A job that retries up to 3 times is charged once. On a retry the worker skips engines that already have a good answer, and a
  good answer replaces an error row. Today the first row wins even when it is an error.
- A charged job still `pending` after 6 hours raises an alert.
- The quote leaves out every engine that is paused, not only Google.
- **Cost ceiling.** A refused answer is refunded, but the engine still bills us, so the balance alone does not stop a loop. Per
  account and month: our cost may not pass EUR 3 plus 60% of what was charged and kept. Normal use stays near 30%. Someone who
  forces timeouts stops at EUR 3.
- Today the run and its jobs are inserted by two separate calls with a manual undo. For wallet clients the function replaces
  both. Old plans keep the present path, so nothing changes for them.
- One manual path per check: `collect-prompt`, `collect-chatgpt` and `collect-claude` insert results directly, outside the
  queue. They refuse wallet clients. "Refresh this prompt" queues a run of one prompt instead and uses `followRun`, which
  is live since `2313952`.

**Limits that change for wallet clients**

| Limit | Old plans | Wallet |
|---|---|---|
| Cooldown between manual runs | yes | none. Paying is the limit |
| Monthly cost budget | 15% of price | the cost ceiling below |
| "Already checked this month" skip | yes | none. A paid run always asks again |
| Google engines once per 30 days | yes | none, but see section 7 |
| Hourly ceiling, platform budget | yes | kept, against abuse and bugs |
| Automatic schedule | weekly or monthly | off until the customer turns it on |

The schedule must start as `manual`. A customer is never charged for a run he did not ask for. Weekly checking with
automatic top-up is item 5.

## 6. Signup and free credit

1. `provision-account.js` creates the client on `wallet_trial`, cadence `manual`.
2. `wallet_grant_free(account_id, domain)` inserts the domain in `wallet_free_grants` and credits EUR 5. A domain already there
   gets nothing, and the account still works.
3. `first-run.js` asks its 5 questions on ChatGPT and Gemini: 10 checks, EUR 2.90. It leaves EUR 2.10, 7 checks, for the
   customer's first own run. Our cost is about EUR 0.62. It runs by itself only while the account has never topped up, so it can
   never spend paid money without a confirm.

The website is typed by the customer and not verified, so "once per website" alone is not enough:
- the key is the registrable domain, so subdomains do not count as new websites;
- no free credit for mail, social and website-builder hosts (the list in `first-run.js`);
- at most 2 grants per IP address a day. `provision-account.js` records the hashed IP itself, because Google sign-in never passes
  through `signup_attempts`;
- at most 10 grants a day in all, of which 5 are kept for logins whose confirmed email is on the website's own domain. Above it the account
  is created without credit and the admin feed says so;
- worst case per fake account: EUR 3, the cost ceiling.

An account without a website gets no automatic credit. An admin can add it by hand.

## 7. Google engines run from a shared pool

Google AI Mode uses 1 SerpApi credit per check and AI Overviews about 1.9 (measured). The plan holds 1,000 a month (USD 25, 24 Nov 2026).
One question on both engines uses about 2.9, so the whole platform gets about 345 such questions a month. Old plans used 423
credits in November.

- Trial accounts do not get these two engines, or free credit could empty the pool in a day. 500 credits stay reserved for old plans.
- Before a run is charged, the function checks the credits left, counting charged checks that have not finished. If the run does not fit, those two engines are
  shown as paused, in the approved wording (no credits, quota, billing or errors), and left out of the quote.
- The watchdog alerts at 70%. The next SerpApi size must be bought BEFORE the wallet opens to the public.
- `_cost.js` still says 500 credits and counts each at EUR 0.046, about twice what it costs. Correct both, knowing that the
  lower figure also loosens the cost budgets of old plans that use Google engines.

## 8. Top-ups (the part of roadmap item 3 the wallet cannot open without)

- `wallet-checkout.js`: signed-in account owner, body is a pack id. Amounts come from the server's own table. It creates a
  Stripe Checkout session in `payment` mode, on the wallet's saved Stripe customer, with an invoice, no promotion codes, and
  `metadata: { kind: 'wallet_topup', account_id, pack }` on the session, the payment intent AND the invoice.
- `stripe-webhook.js` gets ONE early branch for `kind = wallet_topup`, on every event type, wallet `invoice.paid` included. Without it, today's code treats every one-time payment
  as a package and raises "package not provisioned" for each top-up.
- The branch runs BEFORE the `stripe_events` duplicate check. Today a function killed between recording the event and handling
  it loses that event for good. Crediting is safe to repeat, because its key is `topup:<checkout session id>`.
- It credits only when `payment_status = 'paid'`, the currency is `eur`, and `amount_total` minus tax equals the pack. Paid amount and bonus are two lines.
- If crediting fails it answers 500, so Stripe sends the event again. A daily job also compares Stripe's paid sessions with the
  ledger and alerts on any gap.
- Launch with methods that settle at once (card, Apple Pay, Google Pay, PayPal, Bizum, iDEAL, Bancontact, BLIK). SEPA direct
  debit can be returned for weeks, so it waits.
- Refund: takes back the amount and its share of the bonus, keyed per refund, because Stripe's `amount_refunded` is a running total.
  A dispute sets `frozen_at`; winning it clears it. New event types: `checkout.session.async_payment_succeeded`,
  `charge.dispute.created`, `charge.dispute.closed`. Constantin enables them on the endpoint in the Stripe Dashboard.
- Prices exclude VAT. The customer pays the top-up plus VAT and gets the full top-up as credit.
- Affiliates: commission on each top-up, on the amount without VAT and without bonus. Today's code uses `amount_total`, which
  includes VAT, so the wallet branch
  passes a copy of the session with the net amount. `invoice.paid` for a wallet invoice records nothing, or the sale would count twice.
  The 12 month limit applies only to type `recurring`, so the branch checks the window itself.

## 9. Files

| File | Change | Protected |
|---|---|---|
| `src/lib/planConfig.ts` | two plan ids in `PLAN_ORDER` and each map | `PLAN_ORDER` yes |
| `netlify/functions/_plans.js` | the same two ids, label, blurb | yes |
| `netlify/functions/_cost.js` | the same two ids in each map; SerpApi pool figures | yes |
| `netlify/functions/stripe-webhook.js` | one early branch, three event types; a cancelled subscription returns to `wallet_plan_for()` | yes |
| `netlify/functions/expire-plan-grants.js` | an ended grant returns to `wallet_plan_for()`, not `free`, from step C on | yes |
| `netlify/functions/_affiliate_stripe.js` | none; the branch hands it the net amount | yes, not touched |
| `accept-terms.js`, `_terms_gate.js` | none; top-ups record acceptance in their own function | yes, not touched |
| new: `_wallet.js`, `wallet-quote.js`, `wallet-checkout.js`, `wallet-sweep.js` | | no |
| `_enqueue.js`, `_auth.js`, `enqueue-collection.js`, `first-run.js`, `provision-account.js`, `collection-worker-background.js`, `schedule-collections.js` | wallet branch in each | no |
| three `collect-*` endpoints | refuse wallet clients | no |
| `_collect.js` | ChatGPT model for the new ids. An unknown plan gets gpt-4o-mini, the weak one | no |
| `_locations.js`, `seo-crawl.js`, `seo-draft.js` | their own plan maps: an unknown plan gets 1 location and 0 pages | no |
| `explee-import-background.js` | which plan imported leads start on | no |
| `set-client-plan.js`, `onboard-client.js`, `promotions-admin.js`, three plan pickers | do not offer the wallet ids by hand | no |
| `delete-client.js`, `_revenue.js`, `revenue-report.js`, `_affiliate_core.js`, `AffiliatePortal.tsx` | refuse, or know the wallet | no |
| `generate-recommendations.js`, `seo-audit-page.js` | a limit of 10 a day per brand. Today they have none, on any plan | no |
| tests: `mcp_server`, `phase2_collector_gate`, `gsc_math`, `locations_view`, `refresh_cadence` | hand-written plan lists | no |
| `AIVisibility.tsx`, `Prompts.tsx`, `Dashboard.tsx`, `Account.tsx`, `Layout.tsx` | price on the Run button, balance, history, top-up | no |
| database | section 4, plus two rows in `plan_prompt_caps` | his go |

## 10. Order of work

| Step | What the customer sees | Gate |
|---|---|---|
| A. Ledger and charging | nothing. One internal account, credited by hand | his go on the migration and push |
| B. Top-ups | nothing. Constantin pays one real EUR 15 and is credited | accountant's answer on VAT; terms updated |
| C. New signups get the wallet; 27 free accounts move over, with EUR 5 for each that has a website, cadence `manual` | the new model | his go |
| D. Pricing page on the website | same day as C, so the site and the app never disagree | his go |

Never C before B: a customer whose free credit is gone must be able to pay. A single switch (`WALLET_SIGNUPS`) turns C off again.
Money already in a wallet stays usable when the switch is off.

Moving the free accounts costs at most about EUR 45 if every one uses all its credit. They lose something too: 25 of them get a
free check of their questions every month today. After the move they get 17 checks once. One has 15 active questions, above the new 10:
it keeps them and cannot add more.

## 11. Tests that must pass before step A goes live

1. Two runs at the same moment with money for one: one runs, the other is refused, the balance is right.
2. The same `request_key` twice: one run, one charge.
3. All engines fail: the full amount comes back, once, after worker, reaper and sweep have all tried.
4. Worker dies mid-run: the sweep settles it.
5. Sum of `wallet_transactions` equals `wallets.balance_cents` for every account, checked daily in production too.
6. Old plans: gates, engines, cooldown and schedule identical before and after. Budgets too, apart from the Google price correction.
7. A viewer cannot read another account's wallet or write any wallet table. Every wallet function called as `anon` and as a viewer is
   refused. A guest cannot quote, spend or see the balance.
8. The same Stripe event three times: one credit. An unpaid session: none. Two partial refunds take back the right total.
9. A brand with a balance is attached to an agency: the money arrives there, and nothing is lost or doubled.
10. An account that forces failures stops at the cost ceiling.

Run 1 to 5 and 7 against a real Postgres, not the in-memory fake, which does not model locks or RLS.

## 12. Still open

| Question | Who | Default until answered |
|---|---|---|
| VAT: due at top-up or at use | accountant | answered by Constantin 2026-12-18: due at top-up, as built |
| How bonus credit is treated for tax | accountant | open |
| Terms for prepaid credit: refunds, expiry, unused balance | lawyer | Constantin 2026-12-18: "Standard credit terms for token acquisition". Drafted so on `feat/wallet-terms`: 12 months, non-refundable, not transferable |
| Price of an AI SEO article draft, since each one costs us money | Constantin | not sold from the wallet in step C |
| Moving the 27 free accounts ends their free monthly check | Constantin, before step C | they stay on Free until he says yes |
| Affiliate commission on every top-up or only the first | Constantin | every top-up, inside the program's present time limit |

## 13. What it does to income

Same use, per month: Radar EUR 29 becomes 18, Essentials 99 becomes 68, Growth 299 becomes 186, Growth PRO 449 becomes 384.
Covering the tools he listed (about EUR 305) takes about 1,300 checks. Covering also 3 hours a day of his time takes about
58,000. The wallet opens the door; monthly auto top-up (item 5) and Managed have to carry the income.

## Before each step opens (added after the build review, 2026-12-18)

- **Before any wallet is opened:** the code is live, the `wallet-sweep` cron job runs, and its row is in `ops.watch_expectations`. After that the
  site may not be rolled back to a version without the wallet: the old code would run those brands free.
- **Before top-ups open (step B):** the shared Google pool check of section 7, the alert on an engine's 7 day average cost, the admin list showing a
  topped-up account as paying.
- A guest of an agency can read `charged_cents` of a run. Accepted: it is the public price times the number of checks.

## Step B as built (2026-12-18, live but closed)

- Database: `db/supabase-wallet-topup-2026-12-18.sql`. Table `wallet_topups`, one row per paid session, and `wallet_credit_topup`,
  `wallet_refund_topup`, `wallet_dispute`, `wallet_fallback_plan`. It also extends `wallet_apply_plan` (a brand that tops up moves from
  category `free` to `active`) and `wallet_sweep` (an engine above EUR 0.145 per answer over 7 days makes the job fail, so the watchdog tells).
- Server: `_wallet_stripe.js` holds the packs and all handling. `stripe-webhook.js`, `wallet-checkout.js` (return from Stripe) and the
  daily `wallet-reconcile.js` use the same functions, so whoever comes first credits and the others change nothing.
- A refund that arrives before its payment credits first, then takes back. A dispute asks Stripe for the present state, so the order of events does not matter.
- Payment methods are not listed in code: Stripe shows those switched on in the Dashboard. Keep SEPA direct debit off.
- Google engines: `googlePaused()` in `_wallet.js` reads the SerpApi credits left, minus queued work, minus 500 kept for old plans. Unreadable means left out.
- `_cost.js` is unchanged: correcting its Google price would loosen the budgets of old plans, so that is a decision of its own.
- Switch: `WALLET_TOPUPS=open` in Netlify. Without it only an admin can pay, which is how the first real EUR 15 is tested.

**Expiry** (live since 2026-12-23, `e73791a`; the daily job is not scheduled yet): `db/supabase-wallet-expiry-2026-12-22.sql`, `wallet-expiry.js`, a line on the
Account page. What is left of each credit is worked out from the ledger (`wallet_lots`), never stored: the balance is what is left of the newest
credits. Rules:
- All credit, paid or free, can be used until the end of the day 12 months after it was added (UTC). The oldest goes first.
- Nothing expires without a recorded email. It is due 45 days before; a late one moves the date to 31 days after it.
- Every owner of the account gets the email. An account with no owner login keeps its credit, and the job reports it.
- A stopped wallet waits. A balance that moves to an agency starts a new 12 months there.
- The cron job and its watch row are at the foot of the SQL file, to be set with the first top-up.
- Merging with `feat/wallet-auto`: `tests/db/wallet.test.js` counts the `wallet_` functions, 22 on each branch and 26 together.

**Tax:** the public terms charge only IGIC 7%, only to customers in the Canary Islands. In Stripe Tax that is a Canary Islands IGIC registration,
separate from a Spanish VAT one. For the accountant: whether that also holds for private consumers in other EU countries.

**The terms date lives in three places** and changes in one commit: `terms.html`, `site.js` and `_terms_gate.js` (his own word needed), plus
the `site.js?v=` tag in `index.html`, or a returning buyer keeps the old script and is refused. Run `scripts/check-contract-gate.sh` after it.
He approved the prepaid terms on 2026-12-18 ("Terms are OK"). All are set to 18 December 2026, the day they were published.
Clause 10 promises active clients 14 days' notice of material changes. The prepaid rules reach no current account, so this matters for step C.

**To open, in this order:** accountant and lawyer answer; terms page updated and `TERMS_VERSION` with it; Stripe Tax set up in the Dashboard;
the migration; the push; four webhook events switched on (`checkout.session.async_payment_succeeded`, `charge.dispute.created`,
`charge.dispute.closed`, `refund.failed`), and the Stripe key must be allowed to read disputes and refunds; one real EUR 15 by an admin on an internal account, credited and then refunded; the `wallet-reconcile` job and its watch row; the switch.
Stripe has not seen this request yet: every Stripe test so far used a stand-in, with the real signature check.
