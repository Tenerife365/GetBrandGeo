# CLAUDE.md: BrandGEO

Short on purpose: it loads in every session. Keep it under 200 lines. History and
reference live in `docs/claude/` and are read by section, never whole.

- **App:** https://app.getbrandgeo.com (Netlify, from `brandgeo-dashboard/`)
- **Website:** https://getbrandgeo.com (static HTML on cPanel, from `brandgeo/web/`)
- **Repo root:** `C:\Users\const\Constantin Daniel Goane\BrandGEO`. Run every git command from here.
- **Supabase admin:** `constantin@talentwelove.com`, not workfully.com

## Where to look

| Need | File |
|---|---|
| What shipped, when, and why | `docs/claude/state-log.md`, newest first |
| Deploys, engines, content pipeline, backlog, closed claims | `docs/claude/ops-and-backlog.md` |
| Old sections 0 to 7: architecture, schema, guardrails, tasks, redesign | `docs/claude/reference-0-7.md` |
| Agent roster, waterfall, handoff packets | `docs/AGENT-OS.md`, `.claude/handoffs/` |
| What agents may do alone, push budget, scale notes | `docs/AUTONOMY.md` |
| Session rules in full | `rules/*.md` |

Find the entry first, then read only that slice:

```
rg -n "^### " docs/claude/state-log.md
rg -n "<topic>" docs/claude/
```

A reference elsewhere to "CLAUDE.md §N" (0 to 7) means `reference-0-7.md`, same number.
"CURRENT STATE" means `state-log.md`; the backlog is in `ops-and-backlog.md`.
Sections 8 and up were never committed and are lost. Where old text and code disagree,
the code and the newest state-log entry win.

## Before you start

1. `git log --oneline -10` and `git status --short`. Other sessions leave work here: touch only your own files.
2. `rg` the topic in `docs/claude/`. Entries marked "do not re-argue" are closed rulings.
3. Run `git log -- <files>` before building, in case it already exists.

## Push and deploy

- A push to `main` deploys. Push only on Constantin's own go for that push.
- Website: GitHub webhook to `brandgeo/web/deploy.php` on cPanel. It never deletes, so a file
  removed from git stays on the server. Result: `deploy-status.json`.
- Dashboard: only a push that touches `brandgeo-dashboard/` costs a Netlify build. At most 2 a day
  across all sessions, batched. The pre-push hook blocks it unless `BATCH_PUSH=1` is set, which is
  a deliberate human spend.
- Netlify "Canceled" on a push without dashboard changes is normal.
- A broken `brandgeo/web/.htaccess` also breaks `deploy.php`. Recovery is a manual restore in cPanel File Manager.
- Never push another session's held commit. Run git commands in one session at a time.

## Code guardrails (full text: `reference-0-7.md` §4)

- Every solution must scale to 1,000 clients: no hardcoded client names, no per-client branches.
- Filter every Supabase query by `client_id`. Service key in functions only, anon key plus RLS in the frontend.
- Functions that act for a user call `requireAuth(event)` first and return `auth.response` if set. Shared helpers start with `_`.
- No mock data in production paths. No `as any`. Shared types go in `src/types/index.ts`.
- Tailwind only, violet as the brand color, never teal.
- The plan ladder's source of truth is `src/lib/planConfig.ts`. `_cost.js` enforces entitlement and
  budget, `_plans.js` is a mirror: the three must match. The order of `PLAN_ORDER` drives every feature gate.
- **Do not touch without his own word:** `PLAN_ORDER`, `_plans.js`, `_cost.js`, `stripe-webhook.js`, `accept-terms.js`,
  `_terms_gate.js`, `expire-plan-grants.js`, `_affiliate_stripe.js`.
- Nothing deletes `ai_results` on a refresh since 2026-12-15 (`7085121`). History keeps the newest
  answer per prompt, engine and UTC day. Older text that says force refresh deletes rows is wrong.

## Standing rulings, do not re-argue

| Ruling | Entry in `state-log.md` |
|---|---|
| Claude stays on `claude-sonnet-4-6`; propose no change unless he raises it | 2026-10-31 |
| Customers archive prompts, they never delete them | 2026-11-10 |
| Supabase Email OTP expiration stays at 86400 s | 2026-11-14 |
| Agency accounts Q1 to Q12; a removed login is banned, not deleted | 2026-11-16 (fourth) |
| Agency pilot: separate limits per brand; Q11 (shared limits first) does not apply to the pilot | 2026-12-24 (fourth) |
| Dashboard wording F1 to F6 | 2026-11-16 |
| The homepage hero shows real, anonymised client data: never call it a sample, never name the client | 2026-08-07 |
| `index.html` keeps `id="free-audit"`; 90 plus pages link to it | 2026-08-02 |
| Articles come from the generator scripts, never from a hand-copied page (consent bug) | 2026-08-02 |
| Cold email from `getbrandgeo.com` was allowed on 2026-08-14 and used on 2026-08-16. Which domain sends at volume is still open: ask him first | 2026-08-16 |
| Viewer copy for a paused engine never names credits, quota, billing or errors | 2026-11-30 |
| Stripe CLI defaults to test mode; `--live` on every live command | 2026-08-02 |

This is not every ruling: search the log for your topic first.

## Open now (2026-12-18)

- Owed: one manual single-cell refresh on a client 2 prompt, then confirm no old row is gone. On 18 Dec it had
  346 rows with all 271 old ones kept, but only a scheduled run had happened.
- Google AI page (Search Console): live, its 500 error fixed in `b3592d3`. Only client 2 is connected. Open: the
  gsc-sync watch row, and `29f0946`, not on origin.
- Roadmap: item 1 (a new account gets its first score by itself) live and proven on a real signup 18 Dec.
  Item 2, the wallet: steps A (charging) and B (top-ups) are live and closed, no wallet open. Before opening one, read its entry in the state log.
  Top-ups open after the accountant, the lawyer and the list in `docs/arch/wallet.md`. Items 5 to 10 wait for his go.
- Waiting on CST-GSC: rolling out tickets 03, 13, 15 and 17; ticket 20; new city or industry pages (`scripts/batch-gate.json`).
- Ticket 21 (cache headers) not before 22 Dec. Comparison pages need a re-check by mid January.
- Founder decisions open: b, c, d, i, k, r, the industry pages, and re-running the July city data.

## Working with Constantin

- One session builds one scoped task. Parallel sessions need non-overlapping file scopes.
- Give him any manual step as the exact path, the exact command and the exact screen.
- End with what is done, what needs his action and what is pending. Never hide an action inside "done".
- Claim "live" only after reading it back from the live site.

## When you finish

An instruction elsewhere to "update CLAUDE.md" means the state log, as below.

1. Add the entry at the top of `docs/claude/state-log.md`, under its header.
2. Change this file only if a rule, a ruling or "Open now" changed. Replace lines, don't append history.
3. Never delete from the `docs/claude/` files: mark stale text as stale.
