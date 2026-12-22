PASS WITH FINDINGS after the second pass (foot of this file). First pass, below: BLOCK. One request ran checks without paying (W1).

# Wallet build review, step A, 2026-12-18

Reviewed: `git diff f8242c3..dfac96c` on `feat/wallet-ledger`, against `docs/arch/wallet.md` and
`docs/qa/wallet-design-review-2026-12-18.md`. Nothing in the reviewed code was edited, applied or pushed. Production was read with SELECT only.

Paths: `F/` is `brandgeo-dashboard/netlify/functions/`, `S/` is `brandgeo-dashboard/src/`, `SQL` is `db/supabase-wallet-2026-12-18.sql`.
"Reproduced" means run with the real functions, PostgREST and Postgres on the local container, with production's read policies added.

With no wallet open, none of W1 to W13 can happen. They start with the first `wallet_open()`.

## Findings

| # | Severity | Where | What | Reproduced |
|---|---|---|---|---|
| W1 | High | `F/_enqueue.js:175`, `F/wallet-quote.js:32` | Asking for a price starts a real, free run when the brand is on an ordinary plan | yes |
| W2 | Medium | `F/first-run.js:150, 267` | An agency guest spends the agency's balance through the first run | yes |
| W3 | Medium | `SQL:303`, `S/pages/Prompts.tsx:293`, `F/delete-client.js:120` | Deleting a prompt or a brand during a paid run keeps the money, and the sweep reports all is well | yes (prompt) |
| W4 | Medium | `S/lib/collectionContext.tsx:258, 269, 374`, `F/enqueue-collection.js:113` | After a lost answer the customer is told to try again, and the retry is a second charge | server half yes |
| W5 | Medium | `SQL:202`, `F/_enqueue.js:291` | The shared Google pool check of design section 7 is not built | by reading |
| W6 | Medium | `F/_wallet.js:80 to 98` | The limit of 10 free suggestions and 10 free audits a day can be reset or raced | reset yes |
| W7 | Low now, must be fixed for step B | `SQL:101` | A credit to a wallet that was merged into an agency lands where nobody can use it | yes |
| W8 | Low | `SQL:69, 78, 284` | A guest reads the price, the charged account and the amounts from the run and job tables | yes |
| W9 | Low | `F/_wallet.js:48`, `F/wallet-quote.js:32` | Repeated engine ids: a wrong quote, and one database query per repeated id | yes (quote) |
| W10 | Low | `F/social-publish.js:27, 30, 31` | Hand written plan list, not updated | by reading |
| W11 | Low | `SQL:148` | `wallet_open` moves no brand of category `test`, and says so only with a 0 | yes |
| W12 | Low | `SQL:20, 464` | No lock timeout; the rollback is a sentence, not a script | by reading |
| W13 | Low | `S/components/WalletConfirm.tsx`, `S/components/WalletPanel.tsx` | Six accessibility points, below | contrast computed |
| P1 | PRE-EXISTING, live | not written here | A cost exposure older than this branch, reported privately because this repository is public. Fix it first | yes |

### W1. A price request that starts a free run

`runFromWallet` is entered only when the brand's plan is a wallet plan. `wallet-quote.js` checks that the ACCOUNT has a wallet, never that the
BRAND is on a wallet plan. For any other plan `enqueueClientCollection` ignores `wallet: { quote: true }` and goes down the ordinary path, which
inserts the run and its jobs. The quote has no cooldown, hourly, budget or platform check in front of it.

Sequence:
1. An account has a wallet, and one of its brands is on Growth. This is a supported case (design section 3). It also happens to a single brand when
   an admin or a subscription moves it from the wallet to a plan, because the wallet row stays.
2. A member sends `POST wallet-quote { client_id }`.
3. Result: 200 with `cents: null`, one new run, all prompts on all engines, `charged_cents = 0`. The hourly schedule starts the worker.
4. The monthly skip only sees finished answers, so ten requests in a row make ten full runs.

Measured: after one normal run, `enqueue-collection` answered `cooldown`. Two quotes then raised the runs from 1 to 3. The worker made the extra calls, nothing was charged, the
balance did not move.

The same hole exists in `enqueue-collection.js:85 to 129` if the plan changes between its own read and the one in `_enqueue.js`.

Fix: in `_enqueue.js`, when `wallet` is set and is not `uncharged`, return `skip('not_wallet_plan')` for a brand that is not on a wallet plan,
before step 5. Make `wallet-quote.js` answer 409 for it. Test: a Growth brand in an account with a wallet, quote, zero new rows.

### W2. A guest spends agency money

`first-run.js` checks `assertClientAccess`, which passes a guest, and never `walletAccess`. `walletRun()` then charges the account.

Sequence: the agency adds a `wallet_trial` brand with no runs; the guest opens it; the app calls first-run. Measured: the same guest got 403 from the
quote, then first-run answered `started` and the balance went from 500 to 210 cents. Limit: 10 checks, once per brand.

This is H2 of the design review, built in two of three places. Fix: for `wallet_trial`, call `walletAccess` and answer `not_eligible` when it refuses.

### W3. Money that is never given back and never noticed

`collection_jobs.prompt_id`, `run_id` and `client_id` are all `ON DELETE CASCADE`. `wallet_settle_job` and `wallet_sweep` work from the job row.

Sequence: balance 290; run of 10 checks, charged 290; an admin deletes both prompts while the jobs wait (customers can only archive); the worker finds
no jobs. Measured: 0 answers, balance 0, no give-back line, sweep `{settled: 0, balances_wrong: 0, unsettled_over_6h: 0}`.

Two variants, read and not run: deleting one brand of an account with several, and `walletRefusal`, which lets the last brand go when the paid balance is 0
because it is all in a run that has not finished.

Fix, in the migration: a BEFORE DELETE trigger on `collection_jobs` for rows with `charged_cents > 0 and settled_at is null` that posts the give-back.
`walletRefusal` should also refuse while such a job exists. Add to the sweep: every `checks` line equals the sum of `charged_cents` of its run's jobs.

### W4. A lost answer can become a second charge

What works: the same `request_key`, sent six times at once, is one charge. The browser resends once by itself.

What does not:
1. Both attempts are lost (connection down for a few seconds), or the first answer is a 200 whose body is cut. The second case is not resent at all
   (line 258 looks at status only).
2. The reason becomes `request_failed`. The text is "Something went wrong starting the run. Check your connection and try again."
3. The next press makes a new quote with a new key (line 374). The first run is already charged and running: two runs, two charges.

On the server, the replay lookup sits inside `wallet_enqueue_run`, after the rate and platform limits and after the paused engines check. Measured: a run
was charged 58 cents, the hourly ceiling then closed, and the same key got 429 `hourly_ceiling`. The customer is told nothing ran.

Fix: (a) in `enqueue-collection.js`, look up `request_key` for this client before any limit and return that run; (b) in the browser, resend on an unreadable body too, keep the
unconfirmed key for that brand, and send it again before asking for a new price; (c) for a paid run of unknown outcome, say to check the balance first.

### W5. The Google pool has no guard

Design section 7 and M5: before charging, count the credits left, keep 500 for old plans, count unfinished checks. None of it is in the SQL or the functions, and
`_cost.js` still has the old pool figures. Trial accounts are safe, they have no Google engine.

Sequence, once top-ups exist: one `wallet` brand with 200 prompts on both Google engines is one click and about 580 of the month's 1,000 credits. Two
clicks empty it, and Google stops for every customer on an old plan. Not a blocker for step A. Blocker for opening top-ups.

### W6. The daily limits on free AI work

- Audits are counted in `seo_pages.audit`. Production's policy `seo_pages_update` lets a viewer write that column. Measured: limit reached, the viewer sets
  `audit = null` on his own rows, limit not reached.
- Both limits read the count first and write it after the AI call, so 50 requests at the same moment all pass. Suggestions are counted only when saved.
- Each call costs little (Haiku), so this is a leak, not a hole. Fix: a count table only the server writes, incremented before the call, as `suggest-prompts.js` does.

### W7. Credit to a merged wallet

`wallet_settle_job` follows `merged_into`. `wallet_post` and `wallet_adjust` do not. Measured: a brand joins an agency, then a 1,500 cent top-up arrives for the old account. The old
wallet has 1,500 and 0 members, the agency gets nothing, and the brand stays `wallet_trial`. In step B this is a checkout opened before the move and
paid after it. Fix: follow `merged_into` inside `wallet_post`, so every caller gets it, and have the caller apply the plan to the account returned.

### W8. Amounts visible to a guest

`collection_runs_select` and `collection_jobs_select` use `has_client_access`, which includes guests. Measured as a guest: wallets 0 rows, but `unit_price_cents`,
`charged_account_id` and `charged_cents` are readable. The design says a guest sees no amounts. Balance and ledger are closed. No agency exists today.
Fix: move the three columns to a table only the server reads, or accept it in writing.

### W9. Repeated engine ids

`['gemini','gemini']` is quoted as 2 checks, EUR 0.58, and the charge is then refused as `bad_jobs` (503, nothing charged). `pausedEngines` makes one query per
entry, so a list of thousands is thousands of queries. Fix: remove repeats before the quote.

### W10. Plan list missed

`social-publish.js` has its own rank and cap maps without the two wallet ids. An unknown plan gets 0, and `planConfig.ts` also gives the wallet 0, so nothing breaks. But `_plans.js:107`
tells the customer "every feature". Add the two ids as 0 and settle the wording. No other missed list in `src`, functions or database functions.

### W11 to W12

- W11: if the internal account of step A has category `test`, `wallet_open` returns `brands_moved: 0` and the test cannot start. `category` also stays `free` after a top-up, so
  the admin list shows a paying account under Free (`S/components/Layout.tsx:102`).
- W12: add `set local lock_timeout = '3s'` after `begin`. Without it, one long read on `collection_jobs` makes the ALTER wait, and every query behind it waits too. Save the three old
  function bodies to a file before applying. They must be restored before the tables are dropped.

### W13. Accessibility

| Point | Where | Fix |
|---|---|---|
| Green amounts on white: 4.30 to 1, below 4.5 (light theme). Use `text-pos-ink` | `WalletPanel.tsx:60` | token |
| A click on the dialog's text moves focus to the page: Escape stops working and Tab can leave the dialog | `WalletConfirm.tsx:34, 36` | `tabIndex={-1}` on the panel, or listen on `document` |
| Opening it reads only the title and the focused button. "You need EUR X more" is never read | `WalletConfirm.tsx:36` | `aria-describedby` |
| Focus starts on the button that pays: Enter pressed twice on Run can pay without reading | `WalletConfirm.tsx:57` | start on Cancel or on the title |
| A negative balance says "Enough for -4 checks" | `WalletPanel.tsx:50` | floor at 0 |
| In the history a row has two amounts and nothing says the second is the balance | `WalletPanel.tsx:61` | hidden label |

Other text passes, dark and light: dialog 5.36 and 5.43 at the lowest, main button 5.70 and 7.10, panel 5.66 and 6.03. Buttons are 44 px high on
phones. Names, roles, Tab loop, focus return and heading order are right. Judged from code, not in a browser.

## Answers

**1. Money.** Unpaid: W1. Charged twice: W4 only; same key, ten at once, retries and worker crashes are safe. Charged with no answer: W3. Given back twice: no, proven with many settlers
at once. Another account's balance: cannot be read; spent only by W2. Stop only ends the watching; the run goes on and unanswered checks come back. After a worker crash the give-back waits for the sweep, so the cron must exist before any
wallet opens. It also needs a row in `ops.watch_expectations`, or the watchdog reports `job_unwatched`.

**2. Nothing changes for existing customers**, with these small exceptions:
- the tooltip of a locked engine card loses "plan and above" (`AIVisibility.tsx:2320`);
- starting a run, suggestions and page audits now read the plan first, and answer "try again" if that read fails;
- every page audit now stores the times of its runs.

Gates, engines, cooldown, schedule and admin runs are the same for the 8 plans (test and reading).

| Order | Result |
|---|---|
| Code live, migration not applied | Safe. No wallet table is read for an ordinary plan; `delete-client` accepts the missing table; `wallet-quote` answers 503 and no screen calls it |
| Migration applied, old code live | Safe while no wallet is opened. Opened now, the old code treats the plan as Essentials and runs it free. Same if the site is rolled back later |

**3. Migration.** Safe to run as it is, once W3 and W7 are added.
- Live bodies of the attach, detach, reconcile, lock, cleanup and member functions equal the repository's, comments apart (compared by hash). Each of the three replaced texts occurs exactly once in production.
- Columns, foreign keys, check constraints and the key name `clients_account_id_fkey` match what the code and `base.sql` assume.
- Tables are small (2,727 jobs, 246 runs, 75 accounts), so the locks last milliseconds, apart from W12.
- Default privileges do grant EXECUTE to `anon` and `authenticated`. The revoke block covers every new function, in the same transaction. Test 14 passes.

**4. Plan lists.** One missed: W10.

**5. Accessibility.** W13.

## Design review findings: built or not

| Finding | State |
|---|---|
| H1 attach | built. Gap: W3, W7 |
| H2 guests | half built: W2, W8 |
| H3 cost ceiling, 500 characters | built |
| H4 revoke | built |
| H5, M8 Stripe and affiliates | step B |
| M1 plan lists | built, except W10 |
| M2 which plan | function built; webhook and grant end are step B |
| M3 settle rules, M4 no overview | built |
| M5 Google pool | half built: W5 |
| M6, M10 free credit, moving accounts | step C |
| M7 unconfirmed charges | built |
| M9 daily limits | built, but W6 |

Also not built: the alert when an engine's 7 day average cost passes half the price (design section 2).

## Checks run

| Check | Result |
|---|---|
| `tests/wallet_plans.test.js` | 5 passed |
| `tests/db/wallet.test.js` | 17 passed |
| `tests/db/wallet_flow.test.js` | 3 passed |
| All `tests/*.test.js` | only the three known failures |
| `tsc --noEmit`, Vite build | clean |
| `check_plans.py`, `check_facts.py` | PASS |
| Secrets in the diff | none; only local test values |

## Not checked

- The screens in a browser, or with a screen reader.
- Real engine calls and real Stripe. Whether a customer can force a timeout on purpose.
- The size of our cost for a timed out call. The ceiling trusts the meter, which books a flat EUR 0.02 for Grok.
- The rollback, run for real.
- Steps B and C, and the wording marked pending copy.
- That the three known failures also fail on the live version. Taken from the brief.

## What was done about it (2026-12-18, same branch)

| # | State |
|---|---|
| P1 | fixed in its own commit, so it can ship first |
| W1 | fixed: a wallet request on an ordinary plan is refused before anything is read or written |
| W2 | fixed: the first run asks `walletAccess` |
| W3 | fixed: a delete trigger on `collection_jobs` gives back, and `delete-client.js` refuses while a paid run is going |
| W4 | fixed: same key looked up before any limit, kept in the browser until an answer arrives |
| W5 | not built. Must exist before top-ups open (step B) |
| W6 | fixed: a count table only the server writes, counted before the AI call |
| W7 | fixed in `wallet_post` and `wallet_apply_plan` |
| W8 | accepted: a guest can work out price times checks, which is the public price. Balance and ledger stay closed |
| W9, W10 | fixed |
| W11 | `test` brands move too. The `free` category after a top-up is for step B |
| W12 | lock timeout added; the rollback is a script with its own test |
| W13 | all six fixed |

## Second pass (2026-12-18, `dfac96c..f313cf7`)

| Step | Verdict |
|---|---|
| P1 alone (`908c420`) | GO. Cherry-pick it onto the live version: pushing the commit by its id takes the wallet commits under it along |
| Migration | GO |
| Push | GO, with no wallet open. S1 and S2 are tests; fix them first if they must guard the next change |

W1, W2, W3, W4 (server), W6, W7, W9 to W13 are fixed: checked in the code, and the money ones run again. W5 waits for step B. W8 is accepted.

### Open

| # | Severity | What | Reproduced |
|---|---|---|---|
| P2 | PRE-EXISTING, live | A second old cost exposure, reported privately like P1. Not made by this branch and not closed by P1 | yes |
| S1 | Medium (test) | `wallet_rollback.test.js` fails every time (4 of 4). `order by 1` inside `jsonb_agg` is a constant, not a position, so the lists come in any order. The rollback itself is right: compared as sets, everything and the grants are equal | yes |
| S2 | Medium (test) | `wallet.test.js` fails 2 of 5 runs with a deadlock: its `settleAll` settles many jobs in one transaction while another check runs the sweep. Production settles one job per transaction | yes |
| S3 | Low | Deleting several waiting paid jobs in one transaction can deadlock with the worker or the sweep (job, wallet, next job against job, wallet). Postgres stops one side, here the delete. A second try works and the balance is right | yes |
| S4 | Low | The unconfirmed key lives only in memory. After a lost answer and a page reload, the next confirmed run has a new key, so a run that did start is paid for twice. `sessionStorage` closes it. A 401 or 403 on the resend also drops the key | by reading |
| S5 | Low | In production the answers of a deleted prompt go before its jobs, so an answered job that was not settled yet is given back in full (1,000 instead of 942). Only admins can delete, and the customer gains. `base.sql` has the opposite order, so the test does not show it | yes |
| S6 | Low | `wallet_job_deleted` finds the ledger line by `run_id`, which has no index. Use `idempotency_key = 'run:' || run_id`, which has one | by reading |

### Tried, held

- The trigger: prompt, run and brand cascades; an admin's delete from the browser role gives back; a customer's delete removes nothing; 20,000 ordinary jobs deleted in 0.25 s.
- 15 rounds of settles, two sweeps, three deletes and two charges at once on one wallet: no wrong balance, no double give-back, nothing above the charge, nothing left open.
- `wallet_merge` calls `wallet_post` before `merged_into` is set, so the transfer out still hits the old wallet. A chain of merges ends at the holder.
- The browser key: a late first request and a resend give one run. A key used again for another request can follow the earlier, smaller run, but never charges twice.
- P1: applied alone to `f8242c3`, its tests pass (24). No other function passes the caller's engine list on with repeats.
- `wallet_flow.test.js` 6 passed, `tsc` clean, full suite only the three known failures. The `ops.watch_expectations` row in the notes fits the live table.

Not checked in this pass: the dialog in a browser, and the S4 sequence run in one.

### After the second pass

P2 fixed in its own commit, with its own migration. S1, S2, S4 and S6 fixed. S3 and S5 accepted: only an admin deletes prompts, a stopped delete works on
the second try, and the customer never loses money. `base.sql` now has production's order for S5.
