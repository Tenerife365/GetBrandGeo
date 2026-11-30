# Client logo detection and override, 2026-11-30

Constantin's report: many clients show no logo in the dashboard although their
company has one. This records why, measured, and what changed.

Client ids only. The repo is public, so no client domain appears here.

## 1. Why logos were missing (measured 2026-11-30)

**How it worked.** `src/components/BrandLogo.tsx` (sidebar workspace pill,
brand switcher, Account header) tried `https://logo.clearbit.com/<domain>`,
then on error Google's favicon service
(`google.com/s2/favicons?sz=128&domain_url=...`), then initials.
`netlify/functions/social-image.js` used Clearbit as its logo fallback too.

**Population, read-only SQL on `clients`:** 74 rows. 37 are internal research
workspaces with no website (they show initials by design). 37 are clients; 1
of them (id 127) has an empty website. That leaves **36 clients with a
website**, all tested below.

**Each source tried for all 36 domains** (Node fetch, browser user agent,
probe script kept outside the repo):

| Source | Usable for |
|---|---|
| logo.clearbit.com | **0 of 36**: the host no longer resolves (ENOTFOUND on every domain) |
| Google favicon, HTTP 200 | 30 of 36 |
| Google favicon, HTTP 404 (16 px grey globe) | 6 of 36: ids 1, 53, 69, 72, 74, 91 |
| DuckDuckGo icon service, HTTP 200 | 22 of 36 (cold cache; 69 turned 200 on a later run) |
| `<link rel="apple-touch-icon">` on the home page | 26 of 36 |
| `<link rel="icon">` on the home page | 30 of 36 (many only 16 to 48 px) |
| schema.org `logo` in JSON-LD | 23 of 36 |
| og:image | 24 of 36, but it is a social banner (1200x630), not a logo |
| /favicon.ico | 21 of 36 |

**Cause.** Clearbit's logo API is gone, so every client fell through to
Google. For the 6 sites Google has no icon for, Google answers 404 with a 16
px globe, and Chrome paints that body (checked in the dashboard preview:
`onload`, `naturalWidth` 16, no `onerror`). So **6 of 36 clients (17%) showed
a grey globe instead of their logo**, and none of the 36 ever showed a
Clearbit logo. All 6 have a logo on their own site:

| Client id | What their site has | Found after the fix by |
|---|---|---|
| 72 | apple-touch-icon 300 px | apple-touch-icon |
| 53 | JSON-LD logo (SVG), no icon links | schema-logo |
| 74 | no icon links at all; header `<img>` named logo | header-logo |
| 69 | home page refuses TLS from our server; DuckDuckGo now has its icon | duckduckgo-favicon |
| 1 | its WAF answers 403 to every server-side request (apex and www), a browser loads fine | **not found: needs the manual override** |
| 91 | empty icon link; its only logo image is a 7.4 MB PNG | **not found (refused as too heavy): needs the manual override** |

## 2. The new automatic lookup

`netlify/functions/_logo_detect.js`, run server side by
`netlify/functions/client-logo.js`, stores the result in
`clients.logo_url`. Order, square brand marks first because the tile is small
and square:

1. apple-touch-icon in the page (largest, at least 64 px)
2. `<link rel="icon">` of at least 64 px, or SVG
3. `/apple-touch-icon.png` at the site root
4. Google favicon, only on HTTP 200 and at least 64 px
5. JSON-LD Organization logo
6. header `<img>` whose src, class, id or alt says logo (footer, partner,
   client, award, payment and sponsor images skipped)
7. smaller declared icons, then `/favicon.ico` (at least 16 px)
8. Google again at 24 px, then DuckDuckGo, only on HTTP 200

og:image is never used. An image declared over 5 MB is refused (it would load
on every page). Only the first 64 KB of each image is read, enough for its
dimensions. Home page: apex, then www.

**After, same 36 domains, live run:** **34 of 36 found** (was 30 via Google,
0 via Clearbit). By source: apple-touch-icon 26, site icon 2, Google 2,
schema logo 2, header logo 1, DuckDuckGo 1. Not found: ids 1 and 91 (table
above). Time per client 0.9 to 7.6 s, inside the 26 s function timeout.

**Browser ladder** (`src/lib/brandLogo.ts`, `BrandLogo.tsx`): stored
`logo_url`, then Google, then DuckDuckGo, then initials. Clearbit is removed.
A service image under 24 px counts as a miss, which skips Google's globe.
`referrerPolicy="no-referrer"` so hotlink rules on a client's site do not
block the tile.

**social-image.js** now falls back to the stored logo, then Google, instead
of Clearbit.

## 3. The manual override (Account, "Brand logo" card)

`src/components/BrandLogoSettings.tsx`: Re-detect from website, Upload image,
Use link. Admins also get "Find missing logos for all clients", which runs
`detect_missing` in rounds until every never-checked client is done.

On the first visit to Account for a brand that was never checked, the card
runs one quiet detect. A logo set by hand is never replaced by that or by the
admin batch; only an explicit Re-detect replaces it.

### Decisions and why

| Decision | Choice | Why |
|---|---|---|
| Who may change it | Anyone who can open the brand: admin for any client, the brand's own viewer, an agency login with access (server checks `requireAuth({ clientId })`) | The logo is cosmetic, seen only by people who already have access to that brand, and Re-detect undoes any change. Admin only would route every fix through Constantin. |
| Viewer limits | One detect a minute per brand for non-admins (429) | Each detect makes up to about a dozen outbound requests to a site a customer typed. |
| Batch | `detect_missing` admin only | It touches every client. |
| Where the image lives | `clients.logo_url` (URL), `logo_source` (auto, manual, upload), `logo_checked_at`; uploads in a new public Supabase bucket `client-logos`, path `<client_id>/<time>-<rand>.<ext>` | One column read with the client row the app already loads, no extra query per tile. Public bucket because the tile is an `<img>` with no token. No storage policy, so only the function (service key) writes; the old upload is deleted when replaced. |
| Upload types | PNG, JPEG, WebP; magic bytes must match the declared type | SVG is refused for uploads: a stored SVG can carry script when opened directly. A linked SVG is allowed, because it is rendered only inside `<img>`, where script never runs. |
| Upload size | at most 512 KB (also the bucket's own limit), 32 to 4096 px | A logo tile is at most 64 px on screen; 512 KB covers any sensible logo. |
| Pasted link | https only, at most 1000 characters, no IP literal or internal host, every DNS answer public, redirects re-checked; must load and be an image of at least 32 px (SVG any size), at most 5 MB | The server fetches it to check it, so it gets the same SSRF guard as detection. |
| Rehosting found logos | Not done: the found URL is stored, not copied | Fewer moving parts. Revisit if a client site starts blocking hotlinks. |

## 4. Checks

- `tests/client_logo.test.js`: 27 checks (ladder, URL guard, image header
  parsing, candidate parsing, detection order, private DNS and redirect
  refusal, size caps, every handler action and permission).
- `tsc` exit 0, 81 of 81 node test files, `npm run build` exit 0, entry
  chunk 606.80 kB (605.95 kB before).
- Demo mode in the dashboard preview: the card renders on Account; a pasted
  link shows in the card and the page header; an uploaded PNG shows; an SVG
  upload is refused with its message. Demo has no backend, so changes stay on
  the page and the card says so.
- Not checked by anyone: signed in against production, an agency login, a
  phone, a screen reader, the batch against production.

## 5. Order to go live

1. Apply `db/supabase-client-logo-2026-11-30.sql` and read it back (its
   footer lists the reads). Before the push, because `clientContext` selects
   the new columns and would fail without them.
2. Push the dashboard with `BATCH_PUSH=1` (one Netlify build).
3. As admin, Account, "Find missing logos for all clients".
4. Ids 1 and 91: upload or link their logo by hand.
