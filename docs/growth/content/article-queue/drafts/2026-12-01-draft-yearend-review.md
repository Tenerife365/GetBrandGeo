# Draft: A Year-End AI Visibility Review: What to Gather Before You Plan 2027

- Queue key: `draft-yearend-review`
- Publish on: 2026-12-01 (queue row `ready from 2026-12-01`)
- Type: practical guide, no new data
- Written on 2026-11-13 by the laptop content session (lot 1, December), second-verified
  the same day (`CST Ops\_runs\2026-11-13_lot1_verif_brandgeo.md`), corrected and converted
  to this format on the desktop on 2026-11-13. Body: about 821 words, shorter than the
  research series by design (a How To planning series).
- Revised on 2026-11-30 by content-specialist-session (writer-localizer) after the freshness
  check `_content-specialist\freshness\getbrandgeo-2026-11-30.md`. Every change is listed
  under "Revision 2026-11-30" below the entry.
- Slug and date: the routine replaces every `bg-NNN` and `BG-NNN` with the next slug and
  sets `date` and `date_label` to the publish day. Nothing else is to be rewritten.

## Sources, read 2026-11-13

| # | URL | Used for |
|---|---|---|
| 1 | https://developers.google.com/search/docs/appearance/ai-features | No additional requirements for AI Overviews or AI Mode; indexed and snippet-eligible to be a supporting link; AI feature traffic counted under the Web search type. Re-read 2026-11-30 (freshness E1), lines still match |
| 2 | https://getbrandgeo.com/bg-070.html | Much AI influence produces no click. Re-read 2026-11-30 (E8): "A pixel needs a click to fire." |
| 3 | https://getbrandgeo.com/bg-103.html | Method for checking stated facts. Re-read 2026-11-30 (E8) |
| 4 | https://getbrandgeo.com/bg-084.html | Budget case without an ROI metric. Re-read 2026-11-30 (E8): "None of these three is a revenue number" |
| 5 | https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports | Added 2026-11-30 (freshness E2): separate Generative AI view, posted 3 June 2026, "This data is included in the overall performance report", rolled out to all websites as of 31 August 2026. Click data in that view: UNVERIFIED, not claimed |
| 6 | https://getbrandgeo.com/ | Added 2026-11-30 (freshness E3): CTA wording, "Free check: Gemini and Perplexity.", "No credit card required". SUPERSEDED 2026-11-30: the free check covers Gemini only (Founder "Doar gemini"; Free plan card "Gemini visibility"); only "No credit card required" is still used from the hero |

## Check before publishing

`curl -s -o /dev/null -L -A 'Mozilla/5.0 BrandGEO-source-check' -w '%{http_code}' <url>`
for each external source: https://developers.google.com/search/docs/appearance/ai-features. All returned 200 on 2026-11-13.
Added 2026-11-30: https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports. Both Google URLs and https://getbrandgeo.com/ returned content to the freshness check on 2026-11-30 (HTTP code not recorded there); run the curl above on publish day.
Every internal link (`/bg-NNN.html`) points to a page that exists in brandgeo/web on 2026-11-13, re-checked 2026-11-30 (freshness E8).

## Entry

```python
ARTICLES_DAILY.append(dict(
    slug="bg-NNN", bid="BG-NNN", date="2026-12-01", date_label="December 1, 2026", read=4,
    tags=['How To', 'Planning', 'AI Visibility'],
    title='A Year-End AI Visibility Review: What to Gather Before You Plan 2027',
    h1='A Year-End <em>AI Visibility</em> Review Before You Plan 2027',
    h1_plain='A Year-End AI Visibility Review Before You Plan 2027',
    seo_title='Year-End AI Visibility Review for 2027 Planning',
    subtitle='Before you set a 2027 budget line for AI visibility, collect five things from this year. Here is the list, and what each one will and will not tell you.',
    meta_desc='Before an AI visibility line goes into your 2027 plan, gather five things: buyer questions, dated answers, stated facts, source pages and honest results.',
    og_desc='Five things to gather in early December, before AI visibility gets a line in the 2027 plan, and what each one will and will not tell you.',
    ld_desc="BrandGEO planning guide: five things a business should gather before setting a 2027 AI visibility budget line, based on Google's documentation on AI features and earlier BrandGEO articles on measurement.",
    keywords='ai visibility review, year end ai visibility audit, ai visibility budget 2027, what do ai engines say about my brand, geo planning 2027, ai search baseline',
    about=['AI Visibility', 'Budget Planning', 'Generative Engine Optimization'],
    findings=[('5', 'things to gather before the 2027 plan, none of which needs a tool'),
              ('1 named day', 'the date on your saved answers is what makes January comparable'),
              ('No extra markup', 'Google says AI Overviews and AI Mode need no special requirements beyond indexing and snippet eligibility'),
              ('Web search type', "where Google's documentation says Search Console includes traffic from its AI features")],
    faq=[('What should I gather before setting an AI visibility budget?',
          'Five things: the questions your buyers ask, what each engine said on a named day, the facts engines state about you, the pages those facts should come from, and an honest list of what changed this year and whether you know it caused anything.'),
         ('Does Google require special markup to appear in AI Overviews?',
          "No. Google's documentation says there are no additional requirements to appear in AI Overviews or AI Mode. A page needs to be indexed and eligible to show in Search with a snippet to be a supporting link."),
         ('Can a year-end review tell me revenue from AI answers?',
          'No. It can tell you what is being said about you today, how far that is from the truth, and which of your pages are responsible for the gap.')],
    related=[('/bg-070.html', 'BG-070', 'Why GEO Cannot Be Tracked With a Pixel, and What to Show Instead',
              'Why a review has to rest on more than visits.'),
             ('/bg-084.html', 'BG-084', 'A Board-Ready Case for a GEO Budget When There Is No ROI Metric to Show',
              'How to argue the budget without an ROI figure.'),
             ('/bg-103.html', 'BG-103', 'How to Check Whether ChatGPT, Gemini and Claude Describe Your Brand Accurately',
              'The method for checking each stated fact.')],
    cta_h='Start your December baseline',
    cta_p='Run the free Gemini check on your own domain. No credit card required.',
    og=dict(
        fname="og-bg-NNN.png",
        kicker="BG-NNN · How To",
        lines=[[('Year-End', 'w')], [('AI Visibility ', 'w'), ('Review', 'g')]],
        sub=['Five things to gather', 'before you plan 2027.'],
        stats=[('5', 'things to gather, no tool needed', 'BG-NNN'),
               ('1 day', 'named on each saved answer', 'BG-NNN'),
               ('0', "special requirements for Google's AI features", 'Google'),
               ('Web', 'the Search Console type that counts AI traffic', 'Google')],
        footer='Gather It Before the Budget Meeting',
    ),
    body="""  <p>Before an AI visibility line goes into your 2027 plan, gather five things from this year: the questions your buyers ask, what each engine said on a named day, the facts the engines state about you, the pages those facts should come from, and what you can honestly say about results. None of them needs a tool, and each needs a date written next to it.</p>

  <p>December is when budgets get argued over. If AI visibility is going to have a line in the 2027 plan, the argument is easier when you walk in with what you actually know, not with a feeling that "AI is becoming important". This guide lists five things to gather in early December, in the order that makes the later ones easier. None of them needs a tool. All of them need a date written next to them.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li>Google's documentation on AI features says there are no additional requirements to appear in AI Overviews or AI Mode, and that a page needs to be indexed and eligible to show in Search with a snippet to be a supporting link. Read on 30 November 2026.</li>
      <li>Google also says sites shown in AI features are included in overall search traffic in Search Console, under the Web search type. Search Console also has a separate Generative AI view for impressions (introduced 3 June 2026), and that data stays in the overall report.</li>
      <li><a href="/bg-070.html">Our earlier piece on tracking without a pixel</a> argues that much AI influence produces no click at all, which is why a review has to rest on more than visits.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue.</p>
  </div>

  <h2>1. The questions your buyers ask</h2>

  <p>Write down the questions a new customer would plausibly type into an AI assistant before choosing you. Not keywords: full sentences, the way a person asks a friend. Include the comparison questions ("X or Y for a team our size?") and the doubt questions ("is X reliable?"). Keep the list short enough to run again next quarter. A list you cannot repeat is a list you cannot compare.</p>

  <h2>2. What each engine said, on a named day</h2>

  <p>Run those questions now and save the answers as text, with the date, the engine and the model name if the product shows it. AI answers change from one run to the next, so a single run is a snapshot, not a verdict. The value of December's snapshot is that it becomes the baseline you compare January against. If you keep one thing from this guide, keep this.</p>

  <h2>3. The facts the engines state about you</h2>

  <p>Read each saved answer as an auditor would: what does it claim about your products, your locations, your hours, your policies? Mark each claim correct, out of date, or invented. This is a different question from "were we mentioned". A mention that gets your return policy wrong costs you something. Our piece on <a href="/bg-103.html">checking whether ChatGPT, Gemini and Claude describe your brand accurately</a> walks through the method.</p>

  <h2>4. The pages those facts should come from</h2>

  <p>For each wrong or missing claim, find the page on your own site that should have settled it. Often the page exists but is vague, buried, or contradicted by an older page. Google's documentation is plain that no special markup or AI-specific file is required, so the review is about whether your ordinary pages are clear, indexable and current, not about chasing a new technical trick.</p>

  <h2>5. What you can honestly say about results</h2>

  <p>List what changed this year that you can show: pages you rewrote, facts you corrected, questions where you now appear. Next to each, write whether you know it caused anything or just that it happened around the same time. Many teams will end up with a long "happened" column and a short "caused" column. That is normal, and it is the honest input for a budget conversation. The board-ready argument in <a href="/bg-084.html">our piece on making a GEO budget case without an ROI metric</a> depends on exactly this separation.</p>

  <h2>What this review cannot tell you</h2>

  <p>It cannot tell you revenue from AI answers. It cannot tell you that one engine is more important than another for your buyers unless your own customers have told you so. And because the answers vary, it cannot tell you a stable "rank". It can tell you what is being said about you today, how far that is from the truth, and which of your pages are responsible for the gap.</p>

  <h2>What to do with it</h2>

  <p>Bring the five items to the planning meeting as a one-page summary: the question list, the baseline date, the number of claims marked wrong or out of date (your own count, from your own answers), and the pages involved. Then the budget question becomes concrete: how much time or money does it take to fix those pages and re-run the same questions in a month?</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Write down your buyers' questions, save what each engine says on a named day, mark each fact as right or wrong, find the page behind each wrong one, and keep what happened apart from what you know it caused. That is the input for an honest 2027 budget line.</p>
  </div>""",
))
```

## Revision 2026-11-30

Basis: freshness check `C:\Users\const\Constantin Daniel Goane\_content-specialist\freshness\getbrandgeo-2026-11-30.md` (section 2026-12-01, fixes 1 to 11) and the lead's rulings of 2026-11-30. `title`, `date` and `date_label` are unchanged by ruling; the freshness proposal for a shorter `title` (52 characters, over 49) is not applied.

1. Added after h1_plain: (none) > `seo_title='Year-End AI Visibility Review for 2027 Planning'` (47 characters, hand count). Reason: hub rule of 30 Nov, seo_title required, at most 49; value from freshness fix 1.
2. findings, 4th row: "where Search Console counts traffic from Google's AI features, not as its own line" > "where Google's documentation says Search Console includes traffic from its AI features". Reason: freshness fix 3, "not as its own line" overtaken by the Generative AI view (E2).
3. Body callout, bullet 2: "under the Web search type, so that traffic is not split out for you." > "under the Web search type. Search Console also has a separate Generative AI view for impressions (introduced 3 June 2026), and that data stays in the overall report." Reason: freshness fix 4 (E2). No claim about click data.
4. Body callout, bullet 1: "Read on 13 November 2026." > "Read on 30 November 2026." Reason: freshness fix 5, the Google lines were re-read on 30 Nov and still match (E1); allowed under QA line 15 as a re-read source date.
5. og_desc: "Five things to gather in the first week of December" > "Five things to gather in early December". Reason: freshness fix 6, superlative list word "first".
6. Body intro: "five things to gather in the first week of December" > "five things to gather in early December". Reason: freshness fix 6.
7. cta_p: "Run the free audit on your own domain to see how AI engines describe it today, then save it as the first dated entry in your review. No card needed." > "Run the free check on your own domain (Gemini and Perplexity). No credit card required." Reason: lead ruling (exact cta_p for every draft), which supersedes freshness fix 7; homepage E3 "Free check: Gemini and Perplexity.", "No credit card required". cta_h "Start your December baseline" kept: it promises no more than the check.
8. Section 2: "If you only keep one thing from this guide, keep this." > "If you keep one thing from this guide, keep this." Reason: freshness fix 8, "only".
9. Section 4: "For every wrong or missing claim" > "For each wrong or missing claim". Reason: freshness fix 9, "every".
10. Section 5: "Most teams will end up" > "Many teams will end up". Reason: freshness fix 10, "most".
11. Short version callout: "mark every fact as right or wrong" > "mark each fact as right or wrong". Reason: freshness fix 11, "every".
12. og stats, 2nd row: "named on every saved answer" > "named on each saved answer". Reason: lead ruling, superlative scan of the whole entry; hit not listed in the freshness file.
13. Section 5: "whether you know it caused anything or only that it happened around the same time" > "whether you know it caused anything or just that it happened around the same time". Reason: lead ruling, superlative scan; hit not listed in the freshness file.
14. Sources table and Check before publishing: added rows 5 (Google Search Central blog, 3 June 2026 post) and 6 (getbrandgeo.com homepage), and re-read notes for rows 1 to 4. Reason: the new Search Console sentence and the CTA need a dated source (QA line 2).

Superlative scan after the fixes (first, only, most, never, nobody, always, every, leading, unmatched, #1; whole words, case-insensitive, every string of the entry including faq, related and og): 0 hits inside the python block, by Grep (ripgrep, whole words, case-insensitive), not by Python (no Python tool in this run); the hits in this file are in the header and in this Revision section only. Banned words (manifest and routine union) and the 8 banned vendor names: 0 hits in the whole file. Dash scan (U+2012 to U+2015, U+2212, and the two HTML dash entities): 0 hits; positive control on a scratch file with U+2014 and U+2013 returned 2 hits. seo_title length 47 confirmed by the regex `seo_title='[^']{47}',`. ast.parse: NOT RUN (no Python tool); quotes were checked by reading.
Not changed: title (68 characters, over the QA line 7 limit of 60; kept by lead ruling, page_title() uses seo_title), body word count about 821, read=4, related, findings figures.

## Revision 2026-11-30, lead (content session)
- meta_desc (189 to 153 characters, QA line 7): Before an AI visibility line goes into your 2027 plan, gather five things from this year: buyer questions, dated answers, the facts engines state, the pages behind them, and honest results. > Before an AI visibility line goes into your 2027 plan, gather five things: buyer questions, dated answers, stated facts, source pages and honest results.

## Revision 2026-11-30, lead (content session), QA line 4
- Added an answer-first opening paragraph before "December is when budgets get argued over.": the five things are named in the first sentence (they are the five numbered H2s of the body), and the second sentence restates the draft's own "None of them needs a tool" and "All of them need a date written next to them". No new fact.

## Revision 2026-11-30, lead (content session), Founder fact: free check is Gemini only
- cta_p: "Run the free check on your own domain (Gemini and Perplexity). No credit card required." > "Run the free Gemini check on your own domain. No credit card required." Source: Founder, 30 Nov 2026, relayed by the hub: "Doar gemini" (the free check covers Gemini only); the homepage Free plan card says "Gemini visibility"; the hero line "Free check: Gemini and Perplexity." is wrong and has its own fix packet.
