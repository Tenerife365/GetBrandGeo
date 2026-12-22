# Review: wallet step B, Stripe top-ups

**Verdict: GO to deploy closed (`WALLET_TOPUPS` unset). Fix M1 and M2 before top-ups open.** M1 is best fixed in the migration file now, because it is not applied yet.

Commit `de8f908`, branch `feat/wallet-topup`, 2026-12-18. Reviewed by bg-verify. No reviewed file was changed.

- No high finding. Nothing found changes a paying subscriber's plan, invoice, refund or commission.
- No way found to credit money twice, to lose it, or to credit it to a stranger.
- M1 and M2 need an open wallet that was topped up. None exists today.

Paths are relative to `brandgeo-dashboard/netlify/functions/` unless they start with `db/` or `src/`. "SQL" is `db/supabase-wallet-topup-2026-12-18.sql`.

## Findings

### M1. MEDIUM: disputes and refunds skip the account lock, so the stop on a wallet can end up wrong

Where: SQL 82 (`wallet_refund_topup`), SQL 117 to 125 (`wallet_dispute`). `wallet_credit_topup`, `wallet_enqueue_run` and `account_attach_brand` take the advisory lock `account:<id>`. These two do not.

Reproduced on the real Postgres:

| Case | Result as committed | With the fix below |
|---|---|---|
| Two disputes of one account won at the same moment, no artificial delay | wallet stays stopped with no dispute open: 4 of 12 in one run, 6 of 12 in another | 0 of 12 |
| One dispute is won while a second one opens (overlap forced) | wallet runs while the second dispute is open | stays stopped |
| A dispute opens while the brand joins an agency (overlap forced) | the stop lands on the old, empty wallet. The agency spends the disputed money | agency wallet is stopped |
| A refund while the brand joins an agency, no artificial delay | Postgres deadlock, 3 of 8. The attach was the one refused | 0 of 8 |

The first case hurts a customer: he has paid, the bank sided with us, and he cannot run a check. Nothing repairs it, and the admin notice says "The wallet works again, unless another dispute is open."
The cause: the "no other dispute is open" check cannot see the other transaction before it commits.
The deadlock loses no money: one side is rolled back, and Stripe or the admin tries again.

Smallest fix, in both functions: read the top-up without `for update`, take the lock, then read it again `for update`.

```sql
loop
  v_holder := public.wallet_holder(v_t.account_id);
  perform pg_advisory_xact_lock(hashtextextended('account:' || v_holder::text, 0));
  exit when public.wallet_holder(v_t.account_id) = v_holder;
end loop;
```

I tried this in a throwaway database. The last column is its result. Add the four cases to `wallet_topup.test.js`.
`wallet_credit_topup` has a small form of the same flaw: SQL 47 reads the holder before it has the lock. The money still lands right, but `first` and the returned account can be the old ones.

### M2. MEDIUM: a partner can be paid twice for one top-up

Where: `_wallet_stripe.js:102-107`, called again for every repeat at line 65.

`commission()` runs on every sighting of a session: webhook, return from Stripe, and the daily job for 4 days. Its key is the invoice id when there is one, else the session id. If the first sighting has `invoice: null` and a later one has the id, the keys differ. The type also changes from `sale` to `recurring`, so the second duplicate check misses it too.

Reproduced with the repo's in-memory database: one EUR 50 top-up gave two conversions and two commissions of EUR 10.

Not proven: that Stripe really sends a null invoice first. Its reference only says "ID of the invoice created by the Checkout Session, if it exists", and I found no promise for one-time payments. The fix costs nothing, so do not depend on it.

Smallest fix: always use `stripe_session:${session.id}` as the key and `session.id` as `external_id`. `invoice.paid` is skipped for a wallet, and the refund path finds the conversion by payment or invoice id, so nothing else needs the invoice key.

### L1. LOW: a refund found only by the daily job leaves the commission standing

Where: `wallet-reconcile.js:29`. It calls `refundCharge` and never the partner side. Reproduced: balance taken back, commission still `pending`.
Fix: when `taken_back > 0`, also call `handleStripeEvent(db, 'charge.refunded', charge, log)`. Calling it twice is safe (checked).

### L2. LOW: a refund that fails at the bank is never given back

Where: SQL 85 to 88, and no `refund.failed` event in `handleWalletEvent`. Stripe documents that refunds can fail and the money returns to us. Reproduced at the database: after a full refund, a lower total changes nothing. The customer stays at 0 and on the trial plan, and the daily job reports all well.
Fix: handle `refund.failed` with one admin notice. The correction by hand exists (`wallet_adjust`), but it does not reopen the paid features.

### L3. LOW: two promises of the design are not in the code

- Section 8 of the design says a lost webhook is caught daily. Lost dispute events are not: `wallet-reconcile.js` looks at sessions and refunds only. Without the three new events switched on, a dispute never stops a wallet.
- Section 3 says checkout refuses an account with no wallet brand, and that a top-up moves the account's `free` brands. `wallet-checkout.js:72-75` checks only that a wallet exists, and SQL 62 passes `false` for free brands. Reproduced: after paying EUR 15, a brand on `free` stays on `free` and a brand on `growth` stays on `growth`. The money is credited but that account cannot spend it. The panel is hidden there, so it takes a direct call by the owner, or a plan change while the payment page is open.

Fix: refuse in `create` when no brand of the account is on a wallet plan, and pass `true` at SQL 62 or correct the document.

### L4. LOW: a won dispute also lifts a stop that a person set

Where: SQL 122. Reproduced: `frozen_at` set by hand, then `won`, and the wallet runs. Fix: clear it only if this top-up had `disputed_at` set before.

### L5. LOW: a Stripe read that is refused delays the stop

Where: `_wallet_stripe.js:130`. If `disputes.retrieve` is refused, for example by a restricted key without dispute rights, every delivery answers 500 until Stripe gives up after 3 days, and the wallet is never stopped. Fix: confirm the right on the live key before opening, or fall back to the status in the event.

### L6. LOW: the return page blames the bank for everything

Where: `src/components/WalletTopUp.tsx:48-53`. A wrong brand selected (404), a lost login (401), a server error and a payment we could not match all end in "still being confirmed by your bank". Reading only. Fix: show that text only for `reason: 'not_paid_yet'`. Otherwise say the payment is safe and give the support address.

### L7. LOW: the pay form can stay locked after the browser's Back button

Where: `src/components/WalletTopUp.tsx:60-62`. `busy` stays true when leaving for Stripe. A browser that restores the page from memory brings it back disabled until a reload. Reading only. Fix: a `pageshow` listener that clears `busy` when `event.persisted`.
On a failed start the focused button was disabled, so keyboard focus may be lost. Put it back on the button.

### L8. LOW: an admin's test leaves the admin's email on the customer's Stripe record

Where: `wallet-checkout.js:26-28, 87`. Stripe fills in the email saved on the customer and does not let the buyer edit it. Do the first real EUR 15 on an internal account, never on a customer's.

### Note. "Keep SEPA direct debit off" is a Dashboard-wide switch

It also affects the subscription checkout if that uses the same payment method configuration. A separate configuration passed as `payment_method_configuration` would keep them apart.

## Checked and found sound

**1. Existing customers.** I sent the same 10 signed non wallet events, each twice, through the old and the new `stripe-webhook.js` and compared answers, tables called and the final client row.
- Same: subscription checkout, package checkout, `subscription.updated`, `invoice.paid`, `charge.refunded` and an unknown type.
- Different as intended: `subscription.deleted` asks one extra question and still ends on `free` and `monthly`. A dispute that is not about a wallet reads `wallet_topups` and is ignored with 200.
- If the push came before the migration, a cancelled subscription still ends on `free`, but dispute events would answer 500. The stated order, migration first, matters.

**2. Money and concurrency.**
- Ten credits of one payment at once: one credit.
- 31 mixed credits, refunds, runs and sweeps at once on one wallet: no error, right total, balance equal to the ledger.
- Attach, refund and credit at once: M1's deadlocks, no wrong balance.
- `wallet_enqueue_run` against a refund and a sweep: no deadlock in 6 rounds.
- A refund or credit while the brand's row is locked and its jobs are deleted can deadlock. Reproduced with forced overlap. It rolls back, the webhook answers 500, and Stripe sends it again.

**3. Refunds.** The running total works in any order. Rounding leaves nothing over. A refund before its payment, and an old event arriving late, are both right.

**4. Who can call what.**
- No login: 401 on all three actions. Unsigned webhook: 400. Daily job without its key: refused.
- Guest and manager cannot pay. Another account's session: 404. Amounts come from the server.
- Metadata is written only by the server. No other function in the repo creates a session with the wallet mark.
- New functions and table: closed to `anon` and `authenticated`, open to `service_role`.
- `wallet_apply_plan` differs from step A by one line, `free` to `active` when the account has paid. It also applies on attach. It does not go back after a full refund, so that account stays listed as active.

**5. Endless 500.** Only when the database or Stripe refuses. A payment that does not match answers 200 with one notice. Stripe's own limit is three days.

**6. Stripe parameters.** Captured from the real library (17.7.0, version `2025-02-24.acacia`) against a local server, then compared with Stripe's public docs.
- `customer_update` with `address` and `name` on `auto` is what automatic tax and tax ids ask for with an existing customer.
- `payment_intent_data.metadata` reaches the payment, and Stripe copies it to the charge once. `invoice_data.metadata` reaches the invoice.
- Adaptive Pricing is safe: since 30 March 2025 the session stays in EUR and the buyer's currency is kept apart.
- Stripe's docs say Google Pay needs a shipping address with Stripe Tax, so it may not show.

**7. Google pool guard.** `total_searches_left` exists, and the account call is free. An unreadable pool leaves both engines out. Two runs at once can both pass, and the 500 kept aside covers that.

**8. Screen.** Text contrast, dark and light: lowest is 4.97 (`ink-3` on `surface-3`). Card border 3.49 and 3.65, selected border 4.45 and 5.70. Real radio buttons in a fieldset with a visible focus ring, a status line present from the start, and a label on every control. White on the main button is 4.23 in dark mode: PRE-EXISTING.

**Commands.** `wallet_topup` 7, `wallet_topup_flow` 8, `wallet` 20, `wallet_flow` 7, `wallet_rollback` 2, `affiliate_stripe` 21, `wallet_plans` 5, `agency_lifecycle_server` 25, plus `package_provisioning`, `refresh_cadence` and `wallet_client`: all pass. `tsc` is clean. `vite build` passes. Live key patterns in the diff: 0. Long dashes in added lines: 0.

## Not checked

- Stripe itself: no test or live call was made. Tax settings, the key's rights, the endpoint's version and events, and whether `invoice` is set on the first event are all open. One test-mode payment with a partner attached would settle M2.
- Production: constraints on `clients`, `terms_acceptances` and `admin_notifications` were read from the repo's SQL, not the live database.
- The top-up screen was read, not used in a browser. L6 and L7 come from reading.
- How long the daily job takes with many payments, against Netlify's time limit. It works through them one by one.
- Accountant and lawyer questions, and the pending copy review.

## After the review (2026-12-18, BG-Master)

M1, M2 and L1 to L8 are fixed, each in the way proposed here, with tests except L6 to L8. Two choices: a failed refund (L2) tells a person and
changes no balance, and the daily job also looks at disputes of the last 120 days (L3). The fixes were tested, not reviewed again.

## Second review, of the fixes in 54980d4 (2026-12-18, bg-verify)

GO to deploy closed, migration first. No double credit or double commission; 0 deadlocks in 8 rounds of mixed load. Found, and what was done:

| # | Finding | Done |
|---|---|---|
| 1 | MEDIUM: when the notice fails after the wallet was stopped, Stripe's retry returned early and nobody was told | The notice is checked on every event. Tested |
| 2 | LOW: a refund and the deletion of a brand can deadlock (6 of 16 forced tries) | Accepted: one side rolls back whole, Stripe or the admin tries again |
| 3 | LOW: a flaky test, a stopped wallet may refuse to join an agency | Both orders are checked. Passes 4 of 4 |
| 4 | LOW: winning a dispute lifted a stop that a person set before it | A dispute only lifts its own stop. Tested |
| 5 | LOW: a lost dispute kept a later, won one from lifting its stop | New column `dispute_lost_at`. Tested |
| 6 | LOW: the partner side of a refund could fail unseen | The daily job asks again for full refunds. No test of its own |
| 7 | LOW: the daily job did not report a dispute whose webhook was lost | `late_disputes`, makes the job fail. Tested |
