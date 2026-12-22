PASS WITH FINDINGS (re-check of 9a321e5; the first review of 3bb2875 was BLOCK)

# First-run auto seed: independent review, 2026-12-18

Commit `3bb2875` on `feat/first-run-auto-seed`, reviewed against its parent.
Read-only on code. Nothing pushed, migration not applied. All paths below are
under `brandgeo-dashboard/` unless they start with `db/`.

The server side is sound on access, spend and double seeding. The block is for
two defects: the hero shows the wrong state on its own main path (F1), and a
guessed company name can be stored as the customer's name and then counted in
the score (F2). F3 should ship in the same round, because it is an untrue
sentence shown to customers. F1 to F3 are small fixes.

## 1. Criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1a | Auth and tenancy | Pass | `first-run.js:108-122`: `requireAuth`, `parseClientId`, then `assertClientAccess` before any client read. No token 401, other client 403 (test 1). Admins get `not_eligible`. |
| 1b | SSRF through the website | Pass | `first-run.js:199-205` uses `safeFetch`: https only, literal IPs refused, every DNS answer must be public, every redirect hop re-checked. The DNS rebinding gap is already documented in `_logo_detect.js`. |
| 1c | Prompt injection | Pass | Homepage text is cut to 500 characters, sent as data, and the output passes `validatePrompts`. It can only affect the owner's own questions. See F2 for the name field. |
| 1d | Unbounded paid calls | Pass | After a run exists the function never seeds or queues again (`:132-139`). Before that: one claim per 10 minutes, so at most one small model call per 10 minutes. Viewers have no write policy on `clients`, per the migration header. |
| 1e | Double seeding | Pass | Compare and swap on `first_run_at` (`:158-162`), test 5. |
| 1f | Prompt cap bypass | Pass | The service role does skip `enforce_prompt_cap`, but only for an account with no prompts, and 5 is the lowest plan cap. |
| 2 | Columns and statuses exist | Pass | See section 2. |
| 3 | 26 s limit | **Fail** | F4. |
| 4 | `runCollection` callers unchanged | Pass | The POST body, block reasons and `finally` are the same; `existing` is null on that path. |
| 4b | Client switch and remount | **Fail** | F1. |
| 5 | Hero state and copy | **Fail** | F1, F3, F8. |
| 6 | `scheduled` trigger | Pass | See section 4. |
| | Tests and types | Pass | `first_run.test.js` 15 of 15; `tsc --noEmit` exit 0. |
| | Dashes and secrets in added lines | Pass | 0 and 0; the dash pattern fired on a positive control. |

## 2. Columns, checked in production (information_schema only)

Present: `clients` id, name, category, brand_website, brand_aliases;
`collection_runs` id, client_id, total_jobs, trigger, force, created_by;
`collection_jobs` id, run_id, status; `prompts` client_id, text, category,
is_active, position; `prospect_audits` id, domain, generated_prompts,
brand_name. `prompts.location_id` is NOT NULL and is filled by the
`enforce_prompt_location` trigger through `ensure_primary_client_location`.

`clients.first_run_at` is absent, as expected before the migration. Without it
the function answers `unavailable` and the page falls back to the old state.

Statuses: `claim_collection_jobs` moves `pending` to `running`, the worker
writes `done`, `failed` or back to `pending`. The function's
`pending` and `running` filter is right.

## 3. Findings

### F1. MAJOR. Coming back to the Overview mid-run says "Run the first collection"

`src/lib/collectionContext.tsx:201-203` and `:341-343`,
`src/lib/useFirstRun.ts:65-68`, `src/pages/Dashboard.tsx:301-316`.

`followRun` calls `execute`, which returns at once when any run is already
being watched, and `followRun` drops that answer. The hook reads the return as
"the run ended" and sets `done`.

Path, using the hero's own link:
1. New account lands, the run starts, the provider polls it.
2. The customer clicks "Edit these questions" and then goes back to Overview.
3. Dashboard mounts again. No rows yet, so it asks; the server answers
   `running`; `followRun` returns immediately because the first poll is alive.
4. Phase is `done` with no measurement, so the page shows "Not measured yet ...
   Run the first collection to see your score" while the run is in progress.

It lasts until the first rows land and a reload fires. The same code path hits
an agency login that opens a second empty brand while the first is running: the
second brand's run is queued and paid for, but never followed, and its page
does not reload when that run finishes.

Fix: have `followRun` say whether it followed the run. If the watched run is the
same run, wait for it to end. If it is another run, stay in `checking` and try
again when `collecting` turns false. Add a test for both.

### F2. MAJOR. A guessed company name is stored as the customer's own

`netlify/functions/first-run.js:91-97` and `:180-187`.

When the homepage cannot be read, the model still returns a `brand_name` from
the domain alone, and it goes into `clients.brand_aliases`. `deriveBrand` also
adds the first word of that name. Reproduced with the repository's own fakes:
account "Apex Tools", homepage unread, model answer "Zenith Hardware Group".
Stored aliases: Apex Tools, apextools, Zenith Hardware Group, Zenith.

From then on an answer that names the other firm counts as a mention of the
customer, starting with the first score. Nobody is told. The comment calls it
"the site's own spelling of its name", which is not true on this path.

Fix: take a name only when the homepage was read and the name agrees with the
site's declared name or with the domain root. Never add the bare first word
here. Apply the same check to the name taken from the audit row.

### F3. MEDIUM. "We picked these questions from your website" is sometimes false

`src/pages/Dashboard.tsx:319-325`.

The line shows whenever the phase ends in `done`, and these cases end there:
- The customer wrote the prompts, started the first collection, and reloaded
  before the first rows. The server answers `running` for any run.
- An onboarded or imported account is opened while its first run is going.
- F6 below (the customer's own prompt is run).
- The homepage could not be read, so the questions came from the domain name.

Fix: return a flag from the server (for example `seeded: true` only when this
function wrote the prompts and the homepage was read) and show the line on it.

### F4. MEDIUM. The homepage read is not bounded by the 18 s budget

`netlify/functions/first-run.js:86`, `:199-205`;
`netlify/functions/_logo_detect.js:37`, `:119-160`.

`timeoutMs` is per redirect hop, and each hop may add 3 s of DNS. With 5 hops
the worst case is 5 x (3 + 4) = 35 s. Measured with the real `safeFetch`, 1 s
DNS and 3.5 s per redirect: 22,571 ms for a 4,000 ms request, before auth, the
model call or the queue. Over 26 s Netlify kills the function after the claim:
nothing is saved, the customer waits 26 s on "Choosing the questions", and the
account is locked for 10 minutes.

Fix: race the whole homepage read against one deadline (about 5 s). The
`netlify.toml` comment "Its own work budget is 18 s" is only true after that.

### F5. MEDIUM. The hero invites edits that mislabel the answers

`src/components/overview/FirstRunHero.tsx:42`, `src/pages/Prompts.tsx:259`.

Queued jobs carry a copy of the question text. Editing a question updates the
same prompt row. So "Edit these questions", shown only while the run is going,
leads to answers for the old question stored under the new text. A later
unforced check skips that prompt for the rest of the month
(`_enqueue.js:199-211`), so the customer cannot correct it.

The edit behaviour is older than this change; the invitation is new. Fix: drop
the link while checking, and keep the one shown after the run.

### F6. LOW. A customer's own prompt is run without being asked

`netlify/functions/first-run.js:146` and `:164-166`.

The code assumes prompts plus a claim means "an earlier attempt saved these".
Reproduced: first attempt fails, the customer adds one prompt, opens the
Overview 10 minutes later, and the server queues a run of that one prompt. This
contradicts the comment at `:145`. Bounded to one run.

### F7. LOW. Smaller server gaps

- `first-run.js:63-66` reads the oldest audit even when it has no questions.
  Reproduced: an older empty row hides a newer row with five good ones, so the
  customer gets different questions from the free check. Add
  `.not('generated_prompts', 'is', null)`, as `getOrGenerateAuditPrompts` does.
- `first-run.js:44-48` misses other profile and mail hosts. Reproduced as
  `started`: behance.net, about.me, wordpress.com, t.me, gmail.com. The
  questions then describe the platform, not the customer.
- `first-run.js:181-185` writes aliases from a copy read before the model call.
  Reproduced: an alias edit saved meanwhile is overwritten. Re-read first.

### F8. LOW. Hero flashes and wording

- `useFirstRun.ts:79-85`: the first paint after the data loads is the old empty
  card, then the skeleton, then (if not eligible) the empty card again. This
  happens on every Overview visit for an account with no prompts and no
  results. Return `asking` while `wanted` is true and nothing was asked yet.
- After a failed attempt the claim is not released, so a reload inside 40 s
  shows "We are reading your website" for up to 40 s while nothing is running.

### F9. LOW. Accessibility

- The `asking` skeleton is `aria-hidden` with no status text, and the hero's
  `role="status"` is inserted already filled, which some screen readers do not
  announce. Keep one status region mounted and change its text.
- During the run two progress bars describe the same thing: the hero's and the
  one under Run live check.

The link is keyboard reachable and uses the shared button classes. Contrast
was not measured; the hero uses existing text tokens only.

## 4. The `scheduled` trigger

- `checkCollectionCooldown` and the AI Visibility allowance count manual runs
  only, so the first run does not use the monthly check. As intended.
- The admin Platform activity page counts it as a scheduled run and does not
  treat it as viewer activity (`platform-activity.js:234-240`). Cosmetic.
- The lead import only asks whether any run exists. Not affected.
- `schedule-collections.js` does not read runs. New accounts have
  `last_refresh_at` stamped at signup, so the cron does not double up.
- INFO: an unforced manual check skips everything already answered this month,
  so the saved manual check does nothing until a prompt is added or the month
  turns.

## 5. Regression surface

`runCollection` callers: Overview, AI Visibility, Onboard. `lastRunOutcome` and
`progress` feed `Layout.tsx`, so the shell now also reports the first run.
Worth a manual look: Overview as a new viewer, then Prompts and back during the
run; an agency login with two empty brands.

INFO: an account created by a Stripe checkout has no website, so it is
`not_eligible` and a paying customer still lands on the old empty state.

## 6. Not checked

- No browser, real signup, real model call, real Netlify timeout, screen
  reader or phone. F1 is a code trace, not a rendered run.
- Production rows. Only information_schema was read, so the number of existing
  accounts this would seed on their next visit is unknown.
- CHECK constraints: the read role does not list them. Values were compared
  with the code that already writes these tables.
- The full test suite and the build, by instruction. New strings are still
  marked `copy: pending bg-copy`.

## 7. Re-check of `9a321e5`

Same read-only limits. `first_run.test.js` 18 of 18, `tsc --noEmit` exit 0,
0 dashes in added lines. Sections 1 to 6 above describe `3bb2875`; the line
numbers below are for `9a321e5`.

Verdict: PASS WITH FINDINGS. No major item is open. R1 and R2 are worth fixing
before the push; both are small.

### F1 to F9

| # | Status | Where |
|---|---|---|
| F1 | Fixed | `src/lib/collectionContext.tsx:351-358`. The same run is joined, another run is waited for. Code trace; no test covers it. |
| F2 | Partly | `first-run.js:75-82`. The unrelated guess is refused and the bare first word is gone. See R1. |
| F3 | Fixed | `first-run.js:122-126,247`, `Dashboard.tsx:327-333`. The line shows only when this visit saw the questions chosen, and a guess has its own wording. |
| F4 | Fixed | `first-run.js:43,111,129-134`. One 5 s deadline, then at most 12 s for the model call. |
| F5 | Fixed | `FirstRunHero.tsx`: no edit link during the run. Editing from the Prompts page mid-run is the older behaviour. |
| F6 | Partly | `first-run.js:183-187`. See R3. |
| F7 | Fixed | Audit lookup `:87-92`, hosts `:47-56`, aliases re-read `:231-240`. |
| F8 | Partly | `useFirstRun.ts:89-91` and `giveUp` `:210`. Fixed for an account with no prompts. With prompts already saved (a reload or a return mid-run) the "Run the first collection" card still shows until the server answers. |
| F9 | Fixed | One status line, one progress bar. See R5. |

### New or still open

**R1. MEDIUM. A declared site name is stored without checking whose it is.**
`first-run.js:76,81`. `safeFetch` follows redirects to other domains, and the
declared name is accepted on its own. Reproduced: a personal domain whose page
declares "Linktree" ends with the alias Linktree. The same happens with
Instagram, YouTube and GitHub, and with "Blog" and "Shop", which would match
ordinary words in answers. Also accepted through the prefix rule at `:80`:
"Booking.com" for the root `book` and "Facebook" for the root `face`.
Fix: ignore the homepage when the final host is another domain or a platform
host; refuse generic one-word names; in the prefix rule require that whole
leading words of the name spell the root. False rejects look acceptable:
accents and hyphens are handled, and an abbreviation is stored only when the
site declares the name.

**R2. MEDIUM. The hero can stick on "Choosing the questions".**
`useFirstRun.ts:49,55,64,77,84`. Already in `3bb2875`; the first review missed
it. Two paths:
- A login with several brands opens an empty brand, switches to a brand that
  has results before the reply lands, then switches back. The reply was dropped
  because the page was not on that brand, the state is still `preparing`, and
  `askedFor` still holds that brand, so it is never asked again. Run live check
  is disabled too, and nothing follows the run. Refresh helps only once answers
  exist; if the server said `unavailable`, only a page reload does.
- `getSession()` at `:56`, or inside `followRun`, rejects. There is a `finally`
  but no `catch`, so the phase stays `asking`, `preparing` or `checking`.
Fix: clear `askedFor` when the client changes, and add a `catch` that shows
`idle`. The new initial `asking` value does not hang by itself.

**R3. LOW. The "ours" check has two edges.** `first-run.js:183-187,210`.
- `giveUp` moves the claim back by 40 s, so a prompt the customer adds within
  40 s of the failed claim reads as ours. Reproduced at 30 s: `started`.
  The new test starts at 45 s. Fix: when giving up before anything was saved,
  move the claim back by more than the 80 s window.
- If the queue step fails on the retry as well, the claim is then newer than
  the prompts, so the account is `not_eligible` for good. Reproduced. The
  customer can still start the run by hand.

**R4. LOW. The check depends on the server clock zone.** `prompts.created_at`
is `timestamp without time zone` in production, so it comes back with no zone
and `Date.parse` reads it as local time. Reproduced with no zone in the value:
`started` in UTC, `not_eligible` in Madrid and New York time. Netlify runs in UTC, so this works there and fails only
elsewhere. The fake database keeps the zone, so the test cannot see it.
Fix: add the Z when the value has none.

**R5. LOW. The status line moves the page.** `Dashboard.tsx:283-298`. It sits
inside the `space-y-4 md:space-y-6` list. On a plan with one engine it becomes
the first child, so the hero gains a top margin of 16 or 24 px for every
customer, not only new ones. By class reading, not rendered. Fix: move the line
above that container.

**R6. INFO. Stop while another run waits.** `collectionContext.tsx:352-357`.
If brand B waits behind brand A, Stop ends A and the watch of B starts at once,
so progress returns after a Stop. A page that was left keeps its wait and later
watches the run in the background. Both are harmless, and several waiters for
the same run join one watch.

### Checked with no defect

- `finally` order: `runningRef` is cleared before `watchRef` and `markEnded`,
  all in one synchronous block, so a waiter never meets `already_running`.
- `watched.runId` is read after the wait, so a run started by hand, whose id
  arrives late, is matched correctly.
- `setClaim` changes the claim only while it is still its own.
- The homepage read left running by `within` cannot reject unhandled and holds
  no lock.

Not checked: a browser, a real run, a screen reader, the build, the full suite.
