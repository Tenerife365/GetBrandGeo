# Draft: Seasonal Facts That Go Stale: Checking What AI Still Says About Your Ended Offers and Holiday Hours

- Queue key: `draft-stale-facts`
- Publish on: 2026-12-06 (queue row `ready from 2026-12-06`)
- Type: practical guide, no new data
- Written on 2026-11-13 by the laptop content session (lot 1, December), second-verified
  the same day (`CST Ops\_runs\2026-11-13_lot1_verif_brandgeo.md`), corrected and converted
  to this format on the desktop on 2026-11-13. Body: about 701 words, shorter than the
  research series by design (a How To planning series).
- Revised on 2026-11-30 by content-specialist-session (writer-localizer) after the freshness
  check `_content-specialist\freshness\getbrandgeo-2026-11-30.md`. Every change is listed
  under "Revision 2026-11-30" below the entry.
- Slug and date: the routine replaces every `bg-NNN` and `BG-NNN` with the next slug and
  sets `date` and `date_label` to the publish day. Nothing else is to be rewritten.

## Sources, read 2026-11-13

| # | URL | Used for |
|---|---|---|
| 1 | https://getbrandgeo.com/bg-115.html | Which year engines say recommendations are for. Re-read 2026-11-30 (freshness E8): "When Claude put a year on its list, it was 2025 in 19 of 20 answers." |
| 2 | https://getbrandgeo.com/bg-105.html | Method for correct, stale or fabricated brand facts. Re-read 2026-11-30 (E8): "Each answer is scored as correct, stale (true at a documented past date, not true now)", then "fabricated", "hedged", "absent" |
| 3 | https://developers.google.com/search/docs/appearance/ai-features | No special requirements to appear in Google's AI features. Re-read 2026-11-30 (E1): "no additional requirements ... nor other special optimizations necessary" |
| 4 | https://getbrandgeo.com/ | Added 2026-11-30 (freshness E3): CTA wording, "Free check: Gemini and Perplexity.", "No credit card required". SUPERSEDED 2026-11-30: the free check covers Gemini only (Founder "Doar gemini"; Free plan card "Gemini visibility"); only "No credit card required" is still used from the hero |

## Check before publishing

`curl -s -o /dev/null -L -A 'Mozilla/5.0 BrandGEO-source-check' -w '%{http_code}' <url>`
for each external source: https://developers.google.com/search/docs/appearance/ai-features. All returned 200 on 2026-11-13.
It and https://getbrandgeo.com/ returned content to the freshness check on 2026-11-30 (HTTP code not recorded there); run the curl above on publish day.
Every internal link (`/bg-NNN.html`) points to a page that exists in brandgeo/web on 2026-11-13, re-checked 2026-11-30 (freshness E8).

## Entry

```python
ARTICLES_DAILY.append(dict(
    slug="bg-NNN", bid="BG-NNN", date="2026-12-06", date_label="December 6, 2026", read=4,
    tags=['How To', 'Brand Facts', 'AI Answers'],
    title='Seasonal Facts That Go Stale: Checking What AI Still Says About Your Ended Offers and Holiday Hours',
    h1='Seasonal Facts That Go Stale in <em>AI Answers</em>',
    h1_plain='Seasonal Facts That Go Stale in AI Answers',
    seo_title='Seasonal Facts That Go Stale in AI Answers',
    subtitle='Offers end, cutoffs pass and hours change in December. A short audit shows which seasonal facts AI answers may still repeat, and which of your pages to update.',
    meta_desc='Ended sales, holiday hours, shipping cutoffs: a five-step December audit of what AI answers still say about outdated facts, and how to fix the source.',
    og_desc='A small audit for early December: what AI answers still say about offers, hours and cutoffs that have expired, and how to close them out at the source.',
    ld_desc='BrandGEO five-step audit of seasonal facts in AI answers: list expiring facts, ask customer questions, sort the answers, fix the source pages and listings, and set reminders before each expiry date.',
    keywords='ai answers outdated information, chatgpt wrong opening hours, stale facts ai search, expired offer ai answer, holiday hours ai assistant, fix outdated ai answers',
    about=['AI Visibility', 'Brand Accuracy', 'Holiday Season'],
    findings=[('5', 'steps: list, ask, sort, fix the source, set reminders'),
              ('5', 'ways to sort an answer: correct, stated as live but ended, vague, invented, silent'),
              ('Ended but live', 'the costly case: a customer arrives expecting something you no longer offer'),
              ('No extra markup', 'Google says no special requirements apply, so the fix starts with an ordinary page')],
    faq=[('Why does ChatGPT still show my old holiday hours?',
          'The answer may have learned the fact from a page or listing that still states it. Find each place the fact is published, including partner listings and directory entries, and update them, then re-ask the question a few days later.'),
         ('Should I delete an expired offer page?',
          'No. Keep the page and add a plain sentence at the top saying what the offer was and the date it ended.'),
         ('Can I make an AI engine forget an old fact?',
          'No. You cannot edit an answer. You can make the true statement easy to find and the old one clearly closed, and record the date of each change.')],
    related=[('/bg-115.html', 'BG-115', 'Which Year AI Engines Say Their Local Recommendations Are For',
              'Which year engines say their recommendations are for.'),
             ('/bg-105.html', 'BG-105', 'The Brand Fact Error Rate, We Published the Method Before the Data',
              'Scoring facts as correct, stale or fabricated.'),
             ('/bg-103.html', 'BG-103', 'How to Check Whether ChatGPT, Gemini and Claude Describe Your Brand Accurately',
              "Checking a brand's key facts.")],
    cta_h='Find your stale facts',
    cta_p='Run the free Gemini check on your own domain. No credit card required.',
    og=dict(
        fname="og-bg-NNN.png",
        kicker="BG-NNN · How To",
        lines=[[('Seasonal Facts', 'w')], [('That Go ', 'w'), ('Stale', 'g')]],
        sub=['What AI answers still say about offers,', 'hours and cutoffs that have ended.'],
        stats=[('5', 'steps in the audit', 'BG-NNN'),
               ('5', 'ways to sort an answer', 'BG-NNN'),
               ('1', 'sentence to close an ended offer', 'BG-NNN'),
               ('0', 'special requirements, per Google', 'Google')],
        footer='Fix the Source, Not the Symptom',
    ),
    body="""  <p>To check what AI answers still say about your ended offers and holiday hours, list each fact with an expiry date and everywhere it is published, then ask the questions a customer would ask, in a fresh conversation, and save the full text with the date. Sort each answer as correct and current, stated as live but ended, vague, invented or silent, fix the source pages and listings, and set a reminder before each expiry date.</p>

  <p>Businesses have facts with an expiry date: a sale that ended on 30 November, a shipping cutoff for the holidays, opening hours that change for a week, a bundle sold just this season. The page you wrote is easy to update. The places an answer might have learned the fact from are harder to see. This guide is a small audit for early December on one question: what do AI answers still say about things that are no longer true?</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li>BrandGEO has published on <a href="/bg-115.html">the year engines say their local recommendations are for</a>, and on <a href="/bg-105.html">a method for scoring how correct, stale or fabricated the facts about a brand are</a>.</li>
      <li>Google's documentation says there are no special requirements to appear in its AI features beyond being indexed and eligible to show with a snippet, so the fix for a stale fact usually starts with an ordinary page.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue.</p>
  </div>

  <h2>Step 1: list your expiring facts</h2>

  <p>Make a table with four columns: the fact, the page that states it, the date it stops being true, and where else it is published. Typical rows: a percentage-off campaign, a free-shipping threshold, a last-order date, holiday opening hours, a gift bundle, a price valid "until". Include partner listings and directory entries in the last column. Those are often the copies that go unupdated.</p>

  <h2>Step 2: ask the questions a customer would ask</h2>

  <p>For each row, write one question that a customer would put to an assistant, using the words a customer would use. "Is [your business] open on 24 December?" "Is the [campaign name] still on at [your business]?" "How late can I order from [your business] for Christmas delivery?" Ask each in a fresh conversation, on the engines your customers are likely to use, and save the full text with the date.</p>

  <h2>Step 3: sort what you read</h2>

  <ul>
  <li><strong>Correct and current.</strong> Nothing to do. Record it as your baseline.</li>
  <li><strong>Stated as live, but ended.</strong> The costly case. A customer may arrive expecting something you no longer offer.</li>
  <li><strong>Vague.</strong> The engine hedges, says to check the website, or gives general advice. It signals that no clear page was found.</li>
  <li><strong>Invented.</strong> Hours you did not have, an offer you did not make. Note the exact wording.</li>
  <li><strong>Silent.</strong> The engine does not mention you for the question. Log it as a gap, separate from the stale facts.</li>
  </ul>

  <h2>Step 4: fix the source, not the symptom</h2>

  <p>You cannot edit an answer. You can make the true statement easy to find and the old one clearly closed. For ended offers, keep the page and add a plain sentence at the top: what it was, and the date it ended. For hours and cutoffs, put the current rule in a sentence near the top of the relevant page, not just in a banner or an image. Update partner and directory listings by hand. Then write the date of each change in your log.</p>

  <h2>Step 5: set the reminder before the season ends, not after</h2>

  <p>The audit is easiest on the day an offer expires. Put each expiry date in a shared calendar with a short task: update the page, check the listings, re-ask the question in a few days. For next year, build the "ended" sentence into the offer page when you create it.</p>

  <h2>What this audit cannot do</h2>

  <p>It cannot make an engine forget something, and it cannot tell you how many customers saw an old answer. It can show you which stale facts are visible when you ask, and give you a list of pages to fix with dates beside them. Re-run the same questions in a few days and in January and write down whether the answers changed.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>List each fact with an expiry date and everywhere it is published, ask the questions a customer would ask, sort what you read, and close ended offers on the page itself with the date. Put next year's expiry dates in a calendar now.</p>
  </div>""",
))
```

## Revision 2026-11-30

Basis: freshness check `C:\Users\const\Constantin Daniel Goane\_content-specialist\freshness\getbrandgeo-2026-11-30.md` (section 2026-12-06, fixes 1 to 10) and the lead's rulings of 2026-11-30. `title`, `date` and `date_label` are unchanged by ruling. The freshness title proposal and its seo_title proposal are the same string (42 characters), used as the seo_title.

1. Added after h1_plain: (none) > `seo_title='Seasonal Facts That Go Stale in AI Answers'` (42 characters). Reason: hub rule of 30 Nov, seo_title required, at most 49; value from freshness fixes 1 and 2.
2. Body callout, bullet 1: "a method for scoring how correct, stale or invented the facts about a brand are" > "a method for scoring how correct, stale or fabricated the facts about a brand are". Reason: freshness fix 3, bg-105 uses "fabricated", not "invented" (E8).
3. related, bg-105 hook: "Scoring facts as correct, stale or invented." > "Scoring facts as correct, stale or fabricated." Reason: freshness fix 3.
4. Body intro: "Every business has facts with an expiry date" > "Businesses have facts with an expiry date". Reason: freshness fix 4, "every".
5. og_desc: "A small audit for the first week of December" > "A small audit for early December". Reason: freshness fix 5, "first".
6. Body intro: "a small audit for the first week of December" > "a small audit for early December". Reason: freshness fix 5.
7. Body (step 1): "the copies nobody updates" > "the copies that go unupdated". Reason: freshness fix 6, "nobody".
8. Body (step 3): "Hours you never had, an offer you never made." > "Hours you did not have, an offer you did not make." Reason: freshness fix 7, "never".
9. Body (step 4): "not only in a banner or an image" > "not just in a banner or an image". Reason: freshness fix 8, "only".
10. Short version callout: "List every fact with an expiry date" > "List each fact with an expiry date". Reason: freshness fix 9, "every".
11. cta_h: "Find your first stale facts" > "Find your stale facts". Reason: freshness fix 10, "first".
12. cta_p: "Run the free audit on your own domain to see what AI engines say about it right now, and start your list of facts to close out. No card needed." > "Run the free check on your own domain (Gemini and Perplexity). No credit card required." Reason: lead ruling (exact cta_p for every draft), which supersedes the freshness fix 10 cta_p; homepage E3.
13. Body intro: "a bundle sold only this season" > "a bundle sold just this season". Reason: lead ruling, superlative scan ("only"); hit not listed in the freshness file.
14. faq 1 answer: "Find every place the fact is published" > "Find each place the fact is published". Reason: lead ruling, superlative scan ("every"); hit not listed in the freshness file.
15. Sources table: row 2 wording "invented" > "fabricated" to match fix 2, re-read notes for rows 1 to 3, row 4 (getbrandgeo.com homepage) added. Reason: source correction and the CTA need a dated source (QA line 2).

Superlative scan after the fixes (first, only, most, never, nobody, always, every, leading, unmatched, #1; whole words, case-insensitive): 0 hits inside the python block, by Grep (ripgrep), not by Python (no Python tool in this run). "everywhere" in the short version is not the listed word and was kept. Watch, not on the list: "The audit is easiest on the day an offer expires" (step 5) is a superlative form, kept. The sort category "Invented" (findings row 2 and step 3) is this article's own label for the reader's audit, not a quote of bg-105, so it stays. Banned words (manifest and routine union) and the 8 banned vendor names: 0 hits in the whole file. Dash scan (U+2012 to U+2015, U+2212, and the two HTML dash entities): 0 hits, with a positive control. seo_title length checked by regex. ast.parse: NOT RUN (no Python tool); quotes were checked by reading.
Not changed: title (99 characters, over the QA line 7 limit of 60; kept by lead ruling, page_title() uses seo_title), body word count about 701, read=4, findings.

## Revision 2026-11-30, lead (content session)
- meta_desc (171 to 150 characters, QA line 7): Ended sales, holiday hours, shipping cutoffs: a five-step December audit of what AI answers still say about facts that are no longer true, and how to fix the source pages. > Ended sales, holiday hours, shipping cutoffs: a five-step December audit of what AI answers still say about outdated facts, and how to fix the source.

## Revision 2026-11-30, QA fixes

Basis: `qa.md` run 2026-11-30 14:20 UTC, line 4 and line 10 FAIL. Line 16 is recorded as not applicable (draft written before 30 Nov, `qa-checklist.md` line 16); no H2 restructured and no external link added.

1. Body, new opening paragraph (QA line 4, answer first): (none; body opened with "Businesses have facts with an expiry date: a sale that ended on 30 November, ...") > "<p>To check what AI answers still say about your ended offers and holiday hours, list each fact with an expiry date and everywhere it is published, then ask the questions a customer would ask, in a fresh conversation, and save the full text with the date. Sort each answer as correct and current, stated as live but ended, vague, invented or silent, fix the source pages and listings, and set a reminder before each expiry date.</p>" Built from the five step H2s and the step 3 sort labels; no new fact. The former opening paragraph stays unchanged as the second paragraph.
2. Body, step 3, "Vague" bullet (QA line 10, "not X, but Y" shape): "That is not an error, but it is a sign no clear page was found." > "It signals that no clear page was found."

## Revision 2026-11-30, lead (content session)
- "Silent" bullet (QA line 10, "not X, but Y" shape and filler "worth noting"): "Not a stale fact, but worth noting." > "Log it as a gap, separate from the stale facts."

## Revision 2026-11-30, lead (content session), Founder fact: free check is Gemini only
- cta_p: "Run the free check on your own domain (Gemini and Perplexity). No credit card required." > "Run the free Gemini check on your own domain. No credit card required." Source: Founder, 30 Nov 2026, relayed by the hub: "Doar gemini" (the free check covers Gemini only); the homepage Free plan card says "Gemini visibility"; the hero line "Free check: Gemini and Perplexity." is wrong and has its own fix packet.
