BLOCK (the design, not the idea): five High findings must be written into `docs/arch/wallet.md` before the step A migration is drafted. All have small fixes.

# Wallet design review, 2026-12-18

Reviewed: `docs/arch/wallet.md` at `f6c35e2`. Method: read the real code, plus read-only SELECT and catalog queries on
production. Nothing was built, run or written to the database. Section 1 decisions were not reopened.
Paths are under `brandgeo-dashboard/netlify/functions/` unless they start with `src/` or `tests/`. `§` means a section of the design.

## High

### H1. Attaching a brand to an agency will fail as soon as that brand has a wallet (§4, §3)
- `public.account_attach_brand` runs its own `delete from public.accounts ... where a.id = v_src`. It does not go through
  `cleanup_empty_account`, the only function §4 changes. With `wallets.account_id ... on delete restrict` that delete raises a
  foreign key error, so every attach of a wallet brand rolls back.
- Skipping the delete is not enough: the same function has just removed the confirmed users from `account_members` of the old
  account, so its paid balance would belong to an account nobody can open.
- `delete-client.js` has the second half of the problem: with the trigger skipping wallet accounts, the login is deleted and the
  money stays on an account with no owner.
- Fix: list `account_attach_brand` in §4 and §9. If the source account has a wallet, move the balance to the target in the same
  transaction (two `adjustment` lines) and keep the empty account row. Refuse `delete-client` while the paid balance is not 0.

### H2. An agency's end customer (guest) can spend the agency's money and see its balance (§3, §5)
- `enqueue-collection.js:70` authorises with `assertClientAccess` (`_auth.js:176`): any `user_clients` row or default brand passes.
  Guests created by `account_create_guest_profile` pass it. The wallet belongs to the agency account.
- §4 limits reading the table to `is_account_member`, but §5 has `wallet-quote.js` return the balance and names no role check.
- Only top-up is restricted (§8, "account owner"). Who may spend is never stated.
- No agency account exists today (75 direct, 0 agency), so this is not live. It becomes live with the first one.
- Fix: quote and confirm require a row in `account_members` for the brand's account, or admin. A guest gets 403 and no amounts.

### H3. Refused answers are refunded but still cost us, and nothing limits the loop (§5)
- §5 removes the cooldown and the monthly cost budget because "the balance is the limit". A failed check returns its money, so the
  balance does not go down. `_cost.js:265` states that timeouts and empty answers are billed to us in full.
- Already happening without intent: 21 of 383 billable Grok calls in 45 days ended as `timeout`.
- Exploit: a free account asks a question built to time out, gets EUR 5 back, repeats. The only remaining stop is the hourly ceiling,
  150 rows per client per hour (`_auth.js:359`). At EUR 0.02 to 0.08 per call that is about EUR 70 to 290 a day per account.
- Related: `prompts.text` has no length limit in the database and a viewer can insert directly (policy `prompts_insert`). The app's
  longest prompt today is 186 characters. A 100,000 token prompt on gpt-5.5 at USD 5 per million input tokens costs about EUR 0.46
  before the answer, against a price of EUR 0.29.
- Fix: (a) keep a cost ceiling for wallet brands on `sum_cost_eur`, for example EUR 3 a month for `wallet_trial`, and for `wallet` a
  stop when refunded cost passes a share of money charged; (b) `wallet_enqueue_run` refuses a prompt over 500 characters, the limit
  `admin_add_prompts` already uses.

### H4. The money functions will be callable from the browser unless the design says REVOKE (§4)
- §4 says "execute granted to `service_role` only". In this project the default privileges on schema `public` give EXECUTE on every new
  function to `anon` and `authenticated` by name (read from `pg_default_acl`). A migration that only adds
  `grant execute ... to service_role`, or only revokes from `public`, leaves `wallet_grant_free`, the credit function and
  `wallet_enqueue_run` open through `/rest/v1/rpc`, as `security definer`. Anyone could credit themselves.
- Fix: write the exact line in §4: `revoke execute ... from public, anon, authenticated`. Extend test 7 in §11: call each function as
  `anon` and as a viewer and expect a permission error.

### H5. Affiliate commission: VAT included, no time limit (§8, §9, §12)
- §9 says `_affiliate_stripe.js` needs no change because the branch "calls it with the subtotal". There is no such argument:
  `onCheckoutCompleted` reads `session.amount_total` (line 181).
- §8 asks for an invoice on each top-up, so `invoice.paid` also arrives and is outside the one early branch. It reaches
  `onInvoicePaid`, which records `amount_paid`, VAT included (line 211), under the key `stripe_invoice:<id>`. Whichever event comes first
  wins. If the session carries no invoice id, the keys differ and both are paid.
- §12 says commission stays "inside the program's present time limit". That limit is 12 months and is applied through
  `recurring_until` to type `recurring`. Top-ups are recorded as `sale`, and `computeCommission` (`_affiliate_core.js:223`) checks the window only for `recurring`. The
  10% would never end.
- Fix: put the wallet marker on the invoice too (`invoice_creation.invoice_data.metadata`), ignore `invoice.paid` for wallet invoices, pass
  a copy of the session with `amount_total` set to the net paid amount, and check `recurring_until` in the wallet branch before calling.

## Medium

### M1. Files and gates missing from §9
Complete list from a search of `src`, functions, tests, scripts and database functions:

| Place | What happens if it is left as is |
|---|---|
| `_collect.js:336` `CHATGPT_MODEL_BY_PLAN` | An unknown plan gets `gpt-4o-mini`. A paying wallet customer silently gets the Free model. First runs too |
| `_locations.js:28` `PLAN_LOCATION_LIMIT` | Unknown plan gets 1 location. The table in §3 promises 8 |
| `seo-crawl.js:37` `CRAWL_PAGE_CAP` | Unknown plan gets 0: "AI SEO is not included on this plan" to someone who paid to open it |
| `seo-draft.js` `DRAFT_MONTHLY_CAP` | Unknown plan gets 0. That matches §12, but must be written down as a choice |
| `stripe-webhook.js:1007` | A cancelled subscription returns to `free`, not to the wallet. See M2 |
| `set-client-plan.js`, `onboard-client.js:74`, `promotions-admin.js:46`, plan pickers in `Account.tsx`, `Onboard.tsx`, `PromotionsPanel.tsx` | All accept or list every plan id, so an admin can hand out `wallet` with no top-up and no wallet row |
| `explee-import-background.js:1032` | Creates accounts on `free` and starts a run. §3 says `free` is no longer given to new accounts |
| `_revenue.js:103`, `revenue-report.js`, `_affiliate_core.js:656`, `AffiliatePortal.tsx:100` | Labels, ladder and revenue by plan do not know the wallet |
| `src/lib/gscPlan.ts`, `_gsc_plan.js` | No edit needed: threshold on Growth, so `wallet` passes and `wallet_trial` does not |
| `tests/mcp_server.test.js:596` | Asserts the exact list of allowed plans and will fail |
| `tests/phase2_collector_gate.test.js:210`, `tests/gsc_math.test.js:209`, `tests/locations_view.test.js`, `tests/refresh_cadence.test.js` | Hand lists or mirrors to extend |

Index use itself is safe: every gate compares with `planRank`, and the inserted ids keep the relative order of the 8 old plans. Database:
`enforce_prompt_cap` and `admin_add_prompts` read `plan_prompt_caps`, so two rows are enough (fill `site_allowance` too). No other database
function names a plan. One side effect: `set-client-plan.js` words its email by rank, so `free` to `wallet_trial` reads as an upgrade and
`wallet` to Growth PRO as a downgrade. Do not move the 27 accounts through it.

### M2. Who gets moved to which plan has gaps (§3, §8, §9)
- The first top-up moves only `wallet_trial` brands. A brand on `free` (an old row, a cancelled subscription, a signup while
  `WALLET_SIGNUPS` is off) can pay and then cannot spend. An account with only old-plan brands can also pay for nothing.
- An ended grant returns to `wallet_trial` even if the account has already topped up: paid features close for a paying customer. Between
  steps A and C it would also put a customer on `wallet_trial` with no wallet. One grant ends on 2026-12-24.
- A brand added to a topped-up account later stays `wallet_trial`. A `wallet` brand detached from an agency keeps every paid feature
  in an account that never paid.
- A full refund of the only top-up leaves `wallet` and all paid features open.
- Fix: one database function, `wallet_plan_for(account_id)`, returning `wallet` when a paid, not fully refunded top-up exists, else
  `wallet_trial`. Call it from top-up, refund, grant end, subscription end, attach and detach. Top-up also moves `free` brands.
  Checkout refuses an account with no wallet brand.

### M3. Charge and settle need four more lines in the function contract (§5)
- `wallet_settle_job` as written stops only on `settled_at`. It must also refuse unless the job is `done` or `failed`; otherwise a call
  during a retry refunds checks that are then answered.
- Store the charged `account_id` on the run. Settling through `clients.account_id` refunds the wrong account if the brand moved in between.
- `wallet_enqueue_run` must read the plan again inside the transaction (the JavaScript read can be stale, and an old-plan brand must never
  be charged) and check that a repeated `request_key` belongs to the same brand.
- The worker ignores the error of its own "mark done" update (`collection-worker-background.js`, `processJob`). The reaper then requeues
  the job after 30 minutes and all engines are asked again. The upsert with `ignoreDuplicates` keeps the first row, even an error, so a good
  second answer is thrown away and refunded. Fix: on a retry, skip engines that have an `ok` row and let a good row replace an error row.
- Checked and fine: the worker writes one row per requested engine, unknown engines included, so no engine is skipped without a row. The
  "no engines" path ends as `done` and the sweep covers it. A job nobody claims stays `pending` and keeps the money: add an alert after 6 hours.

### M4. "No answer is never charged" is not true for AI Overviews (§1, §5)
- When Google shows no overview, `_collect.js` writes status `ok` with the text `[no_ai_overview] ...`. The settle rule counts it as
  answered. 17 of 210 AI Overview rows in 45 days (8%).
- Fix: either settle counts that sentinel as unanswered (we lose up to EUR 0.05 each), or the Run button says it counts. He must choose.

### M5. The Google pool can be emptied by free accounts, and old plans pay for it (§7, §3, §6)
- `wallet_trial` has all 7 engines. A free account that adds its own question first skips the first run and can spend all 17 checks on AI
  Overviews, about 32 credits. 40 grants a day is about 1,280 credits, more than the month's 1,000, in one day.
- Existing plans already used 423 credits in November. Paused engines would then hit customers on old plans too, whose terms §1 protects.
- The check counts finished rows, so two runs at the same time can both "fit".
- Fix: no Google engines on `wallet_trial`; keep a reserve for old plans (for example 500); count charged but unsettled checks as used.

### M6. Free credit limits are weaker than §6 says
- `signup_attempts` is written only by `signup-client.js` (email signup). Google sign-in never touches it, so "2 grants per IP" does not
  apply there. Fix: record the hashed IP in `provision-account.js`, where the grant happens.
- Subdomains of one domain count as different websites, and any existing company's domain can be typed in, which also blocks the real owner
  later. Fix: key on the registrable domain; give credit at once when the confirmed login email is on that domain, and cap the rest low.
- 40 grants a day at EUR 1.50 is EUR 1,800 a month, and one abuser can use up the day's grants so real signups get no first score.
  9 recorded signup attempts since July suggest a cap of 10 is plenty.

### M7. Charges nobody confirmed (§5, §6)
- `first-run.js` starts by itself when a login opens a brand with no runs. On a topped-up account (second brand, or top-up before the first
  run) it takes EUR 2.90 of paid money without a confirm. Fix: run it only while `first_topup_at` is null.
- The design does not say what happens when an admin presses Run on a wallet brand. Fix: admin runs are never charged.

### M8. Stripe details to write down (§8)
- `amount_subtotal` is before discounts. With any promotion code the check still passes and full credit is given. Fix: no promotion codes on
  the top-up session, currency must be `eur`, and compare `amount_total` minus tax with the pack.
- A refund arrives as a charge, without the session's metadata. Fix: set the same metadata on the payment intent. `amount_refunded` is
  cumulative, so the key must be per refund and the amount a difference, or two partial refunds take back too much.
- "Two event types" in §9 are not named. They should be `charge.dispute.created` and `checkout.session.async_payment_succeeded`; without
  the second, a payment that settles late is never credited. Say also what lifts `frozen_at` when a dispute is won.
- `customer_creation: always` makes a new Stripe customer per top-up. Fix: save the customer id on `wallets` and reuse it. Do not write it to
  `clients.stripe_customer_id`: `account_attach_brand` refuses a brand that has one.
- Running the branch before the duplicate check is right, and crediting by session id is safe.

### M9. Other paid AI calls (§12 covers only article drafts)

| Call | Bound today | Verdict |
|---|---|---|
| `generate-recommendations.js` (Haiku) | none: no plan gate, no count, client sends the texts | unbounded, PRE-EXISTING |
| `seo-audit-page.js` (Haiku, 3,000 tokens out) | none: no plan gate, no count; needs a crawled page | unbounded, PRE-EXISTING |
| `suggest-prompts.js`, `gsc-report.js` suggestions (gpt-4o-mini) | 40 a day per brand, shared, fails open | fine |
| `assistant.js` | daily cap per IP, fails open | fine |
| `seo-draft.js` | monthly cap, 0 for an unlisted plan | fine |
| `seo-crawl.js` | one a week, 0 pages for an unlisted plan | no AI call |
| `_competitor_filter.js` (Haiku per answered check) | one per check | small, but not in the cost table of §2 |
| `social-*` | admin only | fine |

Fix: a shared daily count per brand (for example 10) on the first two, same table as `suggest-prompts.js`.

### M10. The 27 free accounts lose something, and §10 does not say so
- They have a free check of 5 questions every month (25 of 27 are on cadence `monthly`). After the move they get 17 checks once and then nothing.
  §1 says current customers keep their plan and terms. He should confirm that this does not cover Free.
- The move must also set cadence `manual`; 25 rows would otherwise stay due in `schedule-collections.js`.
- 1 has no website (no automatic credit by §6, while §10 says EUR 5 each). 1 has 15 active prompts, above the new cap of 10.

## Low: errors of fact

| Section | Says | Found |
|---|---|---|
| §2 | ChatGPT averages 0.080 | That mixes 61 `gpt-4o-mini` rows (about 0.003) with 444 `gpt-5.5` rows (about 0.091). On gpt-5.5 the margin is 69% and 59%, not 72% and 64% |
| §2 and §7 | Google costs 0.088 and 0.046 | §7 itself says those are twice the real cost. Real cost is about 0.044 and 0.023 |
| §7 | 1.5 credits per AI Overview, 400 questions a month | Measured 1.8 to 1.95. Both engines use about 2.9, so about 345 |
| §7 and §11 test 6 | Correct the SerpApi price, old plans' budgets stay identical | Contradiction: `cost_eur` feeds the 15% budget gate, so halving it loosens old plans' budgets. Harmless, but the test will not hold |
| §6 | Worst case EUR 1.50 per fake account | True at average cost. With Grok at its 95th percentile it is EUR 2.85. See also H3 |
| §5 | All failed checks come back | 1,639 of 3,713 attempts on ChatGPT, Claude, Grok and Perplexity in 45 days were `quota_exceeded`. The quote should leave out every engine shown as paused, not only Google |

Confirmed: 75 of 75 clients have an account and all 38 viewers are members; 27 free clients; two separate inserts with a manual undo; today's
webhook would raise "package not provisioned" for a top-up; the killed-function event loss; the arithmetic in §13.

## Coverage of the brief

| Point | Result | Evidence |
|---|---|---|
| 1 Plan lists | fail | M1 |
| 2 Charge and give back | fail | H3, M3, M4 |
| 3 Account level | fail | H1, H2, M2 |
| 4 Webhook, refunds, affiliates | fail | H5, M8 |
| 5 Free credit and migration | fail | M5, M6, M10 |
| 6 Other paid calls | two unbounded, pre-existing | M9 |
| 7 Errors of fact | six | Low table |

## Not checked

- Stripe's live behaviour: whether `session.invoice` is filled when the completed event is sent, and the account's enabled payment methods and
  events. Needs one test-mode session.
- VAT, consumer withdrawal rights and terms. Accountant and lawyer, as in §12.
- The real SerpApi plan and renewal date (taken from the project notes, 1,000 credits). The design counts by "month"; use the renewal date.
- Whether a chosen question reliably forces a timeout (H3). Natural timeouts are measured; I did not try to cause one.
- Screens, accessibility and wording: nothing is built. No test, type check or build was run.
