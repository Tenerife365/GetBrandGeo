# Wallet: one account, pay per check

Status: DESIGN, 2026-12-18. Nothing here is built. Roadmap item 2, with the parts of item 3 it depends on.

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
A check with no answer is never charged.

## 2. Costs behind the price

45 days to 18 Dec, `ai_results.cost_eur`, EUR per check:

| Engine | Average | 95th percentile | Left at 0.29 | Left at 0.223 (EUR 500 top-up) |
|---|---|---|---|---|
| AI Overviews | 0.088 | 0.092 | 70% | 61% |
| ChatGPT | 0.080 | 0.137 | 72% | 64% |
| Grok | 0.080 | 0.168 | 72% | 64% |
| Google AI Mode | 0.046 | 0.046 | 84% | 79% |
| Gemini | 0.032 | 0.032 | 89% | 86% |
| Claude | 0.032 | 0.040 | 89% | 86% |
| Perplexity | 0.005 | 0.006 | 98% | 98% |

Before Stripe fees, VAT and fixed costs. The dearest single Grok check cost EUR 0.43, above the price.
The watchdog therefore alerts when an engine's 7 day average passes EUR 0.145, half the price.

## 3. The account model

The wallet belongs to `accounts`, not to `clients`: an agency pays for all its brands from one balance. Every client already
has an account (75 of 75, checked 18 Dec), and every viewer is a member of one.

Two new plan ids, because about 15 places read `clients.plan` and nothing else:

| Plan id | Place in `PLAN_ORDER` | Engines | Active prompts | Locations | Paid features |
|---|---|---|---|---|---|
| `wallet_trial` | right after `free` | all 7 | 10 | 1 | closed |
| `wallet` | right after `growth_pro` | all 7 | 200 | 8 | open |

- Order drives every gate by comparison, so inserting these two leaves each existing plan's gates as they are. A test must
  prove it: compare `hasFeature`, `mcpAllowedFor` and the Google AI gate for all 8 old plans before and after.
- The first paid top-up moves every `wallet_trial` client of the account to `wallet`, in the same transaction as the credit.
  It stays `wallet` when the balance reaches 0: reading results is never blocked, only new checks are.
- A client on an old plan is never charged from the wallet, even when a sister brand in the same account is.
- `free` is no longer given to new signups once this is on. It stays valid for old rows.

## 4. Money tables

All amounts are integer cents. No float, no rounding.

```sql
create table public.wallets (
  account_id       integer primary key references public.accounts(id) on delete restrict,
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
  add column request_key      uuid unique;
```

- The balance may go below zero only through a refund or dispute. Checks can never take it there.
- `on delete restrict`: an account with money history cannot be deleted by accident. `cleanup_empty_account` deletes empty
  accounts today, so it must skip accounts that have a wallet.
- RLS: SELECT for `is_account_member(account_id)` or admin. No write policy. All writes go through the functions below,
  `security definer`, `search_path = ''`, execute granted to `service_role` only.
- `unit_price_cents` sits on the wallet so a later price change does not alter what an existing customer pays unless he
  chooses to.

## 5. Charging for checks

Charge first, give back what was not answered. This is simpler than reserving money, and two runs can never spend the same
euro.

```
quote    wallet-quote.js     -> checks, cents, balance. Writes nothing.
confirm  "Run 15 checks, EUR 4.35" -> enqueue-collection.js with request_key and the confirmed cents
charge   wallet_enqueue_run() in ONE transaction:
           lock the wallet row, refuse if frozen
           same request_key seen before -> return that run, charge nothing
           checks x unit price differs from the confirmed cents -> refuse, send the new price
           balance too low -> refuse, say how much is missing
           insert run, insert jobs (charged_cents on each), one 'checks' line, lower the balance
settle   wallet_settle_job(job_id), when the job ends as done or failed:
           lock the job row, stop if settled_at is set
           count its engines with no ai_results row of status other than 'error'
           if any: one 'unanswered' line, raise the balance
           set settled_at
sweep    hourly: settle finished jobs with charged_cents > 0 and no settled_at
```

- The job key for a give-back is `unanswered:<job_id>`, so a retry, the reaper and the sweep can all try and only one counts.
- A job that retries up to 3 times is charged once.
- Today the run and its jobs are inserted by two separate calls with a manual undo. For wallet clients the function replaces
  both. Old plans keep the present path, so nothing changes for them.
- One manual path per check: `collect-prompt`, `collect-chatgpt` and `collect-claude` insert results directly, outside the
  queue. They refuse wallet clients. "Refresh this prompt" queues a run of one prompt instead and uses `followRun`, which
  is live since `2313952`.

**Limits that change for wallet clients**

| Limit | Old plans | Wallet |
|---|---|---|
| Cooldown between manual runs | yes | none. Paying is the limit |
| Monthly cost budget | 15% of price | none. The balance is the limit |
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
   customer's first own run. Our cost is about EUR 0.56.

The website is typed by the customer and not verified, so "once per website" alone is not enough:
- no free credit for mail, social and website-builder hosts (the list in `first-run.js`);
- at most 2 grants per IP address a day, through the existing `signup_attempts` record;
- a platform limit of 40 grants a day. Above it the account is created without credit and the admin feed says so;
- our worst case per fake account is about EUR 1.50.

An account without a website gets no automatic credit. An admin can add it by hand.

## 7. Google engines run from a shared pool

Google AI Mode uses 1 SerpApi credit per check and AI Overviews about 1.5. The plan holds 1,000 a month (USD 25, 24 Nov 2026).
One question on both engines uses about 2.5, so the whole platform gets about 400 such questions a month.

- Before a run is charged, the function checks the credits left this month. If the run does not fit, those two engines are
  shown as paused, in the approved wording (no credits, quota, billing or errors), and left out of the quote.
- The watchdog alerts at 70%. The next SerpApi size must be bought BEFORE the wallet opens to the public.
- `_cost.js` still says 500 credits and counts each at EUR 0.046, about twice what it costs. Correct both in the same change.

## 8. Top-ups (the part of roadmap item 3 the wallet cannot open without)

- `wallet-checkout.js`: signed-in account owner, body is a pack id. Amounts come from the server's own table. It creates a
  Stripe Checkout session in `payment` mode, with `customer_creation: always`, an invoice, and
  `metadata: { kind: 'wallet_topup', account_id, pack }`.
- `stripe-webhook.js` gets ONE early branch for `kind = wallet_topup`. Without it, today's code treats every one-time payment
  as a package and raises "package not provisioned" for each top-up.
- The branch runs BEFORE the `stripe_events` duplicate check. Today a function killed between recording the event and handling
  it loses that event for good. Crediting is safe to repeat, because its key is `topup:<checkout session id>`.
- It credits only when `payment_status = 'paid'` and `amount_subtotal` equals the pack. Paid amount and bonus are two lines.
- If crediting fails it answers 500, so Stripe sends the event again. A daily job also compares Stripe's paid sessions with the
  ledger and alerts on any gap.
- Launch with methods that settle at once (card, Apple Pay, Google Pay, PayPal, Bizum, iDEAL, Bancontact, BLIK). SEPA direct
  debit can be returned for weeks, so it waits.
- Refund: takes back the amount and its share of the bonus. A dispute sets `frozen_at`. `charge.dispute.created` must be
  enabled on the Stripe endpoint, by Constantin, in the Dashboard.
- Prices exclude VAT. The customer pays the top-up plus VAT and gets the full top-up as credit.
- Affiliates: commission on each top-up, on the amount without VAT and without bonus. Today's code uses `amount_total`, which
  includes VAT, so the wallet branch passes the subtotal.

## 9. Files

| File | Change | Protected |
|---|---|---|
| `src/lib/planConfig.ts` | two plan ids in `PLAN_ORDER` and each map | `PLAN_ORDER` yes |
| `netlify/functions/_plans.js` | the same two ids, label, blurb | yes |
| `netlify/functions/_cost.js` | the same two ids in each map; SerpApi pool figures | yes |
| `netlify/functions/stripe-webhook.js` | one early branch, two event types | yes |
| `netlify/functions/expire-plan-grants.js` | an ended grant returns to `wallet_trial`, not `free` | yes |
| `netlify/functions/_affiliate_stripe.js` | none; the branch calls it with the subtotal | yes, not touched |
| `accept-terms.js`, `_terms_gate.js` | none; top-ups record acceptance in their own function | yes, not touched |
| new: `_wallet.js`, `wallet-quote.js`, `wallet-checkout.js`, `wallet-sweep.js` | | no |
| `_enqueue.js`, `_auth.js`, `enqueue-collection.js`, `first-run.js`, `provision-account.js`, `collection-worker-background.js`, `schedule-collections.js` | wallet branch in each | no |
| three `collect-*` endpoints | refuse wallet clients | no |
| `AIVisibility.tsx`, `Prompts.tsx`, `Dashboard.tsx`, `Account.tsx`, `Layout.tsx` | price on the Run button, balance, history, top-up | no |
| database | section 4, plus two rows in `plan_prompt_caps` | his go |

## 10. Order of work

| Step | What the customer sees | Gate |
|---|---|---|
| A. Ledger and charging | nothing. One internal account, credited by hand | his go on the migration and push |
| B. Top-ups | nothing. Constantin pays one real EUR 15 and is credited | accountant's answer on VAT; terms updated |
| C. New signups get the wallet; 27 free accounts move over with EUR 5 each | the new model | his go |
| D. Pricing page on the website | same day as C, so the site and the app never disagree | his go |

Never C before B: a customer whose free credit is gone must be able to pay. A single switch (`WALLET_SIGNUPS`) turns C off again.
Money already in a wallet stays usable when the switch is off.

Moving the 27 free accounts costs at most about EUR 41 if every one uses all its credit.

## 11. Tests that must pass before step A goes live

1. Two runs at the same moment with money for one: one runs, the other is refused, the balance is right.
2. The same `request_key` twice: one run, one charge.
3. All engines fail: the full amount comes back, once, after worker, reaper and sweep have all tried.
4. Worker dies mid-run: the sweep settles it.
5. Sum of `wallet_transactions` equals `wallets.balance_cents` for every account, checked daily in production too.
6. Old plans: gates, engines, budgets, cooldown and schedule identical before and after.
7. A viewer cannot read another account's wallet or write any wallet table.
8. The same Stripe event three times: one credit. An unpaid session: none.

Run 1 to 5 and 7 against a real Postgres, not the in-memory fake, which does not model locks or RLS.

## 12. Still open

| Question | Who | Default until answered |
|---|---|---|
| VAT: due at top-up or at use, and how bonus credit is treated | accountant | due at top-up; top-ups stay closed until answered |
| Terms for prepaid credit: refunds, expiry, unused balance | lawyer | paid credit does not expire |
| Price of an AI SEO article draft, since each one costs us money | Constantin | not sold from the wallet in step C |
| Affiliate commission on every top-up or only the first | Constantin | every top-up, inside the program's present time limit |

## 13. What it does to income

Same use, per month: Radar EUR 29 becomes 18, Essentials 99 becomes 68, Growth 299 becomes 186, Growth PRO 449 becomes 384.
Covering the tools he listed (about EUR 305) takes about 1,300 checks. Covering also 3 hours a day of his time takes about
58,000. The wallet opens the door; monthly auto top-up (item 5) and Managed have to carry the income.
