# Draft: Reading Your Holiday Analytics for AI Referrals: What a Visit Shows and What It Hides

- Queue key: `draft-holiday-referrals`
- Publish on: 2026-12-04 (queue row `ready from 2026-12-04`)
- Type: practical guide, no new data
- Written on 2026-11-13 by the laptop content session (lot 1, December), second-verified
  the same day (`CST Ops\_runs\2026-11-13_lot1_verif_brandgeo.md`), corrected and converted
  to this format on the desktop on 2026-11-13. Body: about 734 words, shorter than the
  research series by design (a How To planning series).
- Revised on 2026-11-30 by content-specialist-session (writer-localizer) after the freshness
  check `_content-specialist\freshness\getbrandgeo-2026-11-30.md`. Every change is listed
  under "Revision 2026-11-30" below the entry.
- Slug and date: the routine replaces every `bg-NNN` and `BG-NNN` with the next slug and
  sets `date` and `date_label` to the publish day. Nothing else is to be rewritten.

## Sources, read 2026-11-13

| # | URL | Used for |
|---|---|---|
| 1 | https://getbrandgeo.com/bg-070.html | A pixel needs a click; last-click credits the last page. Re-read 2026-11-30 (freshness E8): "A pixel needs a click to fire."; "attribute to whatever page the buyer visited last" |
| 2 | https://getbrandgeo.com/bg-015.html | Some AI visits arrive without a referrer. Re-read 2026-11-30 (E8): "roughly 70% of AI referral traffic arrives with no referrer header at all." |
| 3 | https://developers.google.com/search/docs/appearance/ai-features | AI feature traffic counted under the Web search type. Re-read 2026-11-30 (E1) |
| 4 | https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports | Added 2026-11-30 (freshness E2): separate Generative AI view, posted 3 June 2026, "This data is included in the overall performance report", rolled out to all websites as of 31 August 2026. Click data in that view: UNVERIFIED, not claimed |
| 5 | https://getbrandgeo.com/ | Added 2026-11-30 (freshness E3): CTA wording, "Free check: Gemini and Perplexity.", "No credit card required". SUPERSEDED 2026-11-30: the free check covers Gemini only (Founder "Doar gemini"; Free plan card "Gemini visibility"); only "No credit card required" is still used from the hero |

## Check before publishing

`curl -s -o /dev/null -L -A 'Mozilla/5.0 BrandGEO-source-check' -w '%{http_code}' <url>`
for each external source: https://developers.google.com/search/docs/appearance/ai-features. All returned 200 on 2026-11-13.
Added 2026-11-30: https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports. Both Google URLs and https://getbrandgeo.com/ returned content to the freshness check on 2026-11-30 (HTTP code not recorded there); run the curl above on publish day.
Every internal link (`/bg-NNN.html`) points to a page that exists in brandgeo/web on 2026-11-13, re-checked 2026-11-30 (freshness E8).

## Entry

```python
ARTICLES_DAILY.append(dict(
    slug="bg-NNN", bid="BG-NNN", date="2026-12-04", date_label="December 4, 2026", read=4,
    tags=['How To', 'Analytics', 'AI Referrals'],
    title='Reading Your Holiday Analytics for AI Referrals: What a Visit Shows and What It Hides',
    h1='Reading Holiday Analytics for <em>AI Referrals</em>',
    h1_plain='Reading Holiday Analytics for AI Referrals',
    seo_title='Reading Holiday Analytics for AI Referrals',
    subtitle='After the sales weekend, your analytics may show visits from AI products. Here is what those visits can support, what they cannot, and how to report them honestly.',
    meta_desc='AI referral visits in holiday analytics show some clicks from AI products. What that line can support in a year-end report, and what it leaves out.',
    og_desc='Visits from AI products in your December analytics: what the line can support, what it leaves out, and how to report it next to repeated-run results.',
    ld_desc="BrandGEO guide to reading AI referral traffic in holiday analytics: what it shows, what it misses (influence without a click, visits without a referrer, Google's AI features inside ordinary search), and how to report it.",
    keywords='ai referral traffic analytics, chatgpt referral traffic, ai traffic in google analytics, holiday analytics ai, ai visits no referrer, report ai traffic year end',
    about=['AI Visibility', 'Web Analytics', 'Attribution'],
    findings=[('Some clicks', 'what an AI referral line shows: people who clicked a link inside an AI product'),
              ('No referrer', 'some AI referral visits arrive without one, so a standard analytics setup cannot label them as AI traffic'),
              ('Web search type', "where Google's documentation says Search Console includes Google's AI feature traffic, with a separate Generative AI view for impressions since June 2026"),
              ('1 question', 'on your order or enquiry form gives a customer-reported number')],
    faq=[('Does an AI referral line show all traffic from AI assistants?',
          'No. Some AI referral visits arrive with no referrer header, so a standard analytics setup cannot label them as AI traffic. An answer that persuades someone without a click leaves no trace in the line at all.'),
         ('Does Search Console show traffic from AI Overviews separately?',
          "Partly. Google's documentation says traffic from its AI features is included in overall Search Console traffic under the Web search type, and since June 2026 Search Console also has a separate Generative AI view for impressions."),
         ('How should I report AI referrals at year end?',
          'Side by side with your repeated-run results and a short plain note on what is not known: visits without a referrer, influence without a click, and the effect of the season on all sources.')],
    related=[('/bg-070.html', 'BG-070', 'Why GEO Cannot Be Tracked With a Pixel, and What to Show Instead',
              'The argument behind influence without a click.'),
             ('/bg-015.html', 'BG-015', 'Beyond "Are We Mentioned?": The AI Visibility KPIs That Actually Matter',
              'The KPIs to report next to visits.'),
             ('/bg-084.html', 'BG-084', 'A Board-Ready Case for a GEO Budget When There Is No ROI Metric to Show',
              'Putting it in a budget case.')],
    cta_h='Add a check of the answers',
    cta_p='Run the free Gemini check on your own domain. No credit card required.',
    og=dict(
        fname="og-bg-NNN.png",
        kicker="BG-NNN · How To",
        lines=[[('Holiday Analytics', 'w')], [('and ', 'w'), ('AI Referrals', 'g')]],
        sub=['What the referral line can support,', 'and what it quietly leaves out.'],
        stats=[('Clicks', 'what a referral line counts', 'BG-NNN'),
               ('Unseen', 'AI referral visits with no referrer header', 'BG-015'),
               ('Web', "where Search Console counts Google's AI traffic", 'Google'),
               ('1', 'form question, asked of customers', 'BG-NNN')],
        footer='Report It Side by Side',
    ),
    body="""  <p>An AI referral line in your holiday analytics shows that some people clicked a link inside an AI product, and which of your pages they landed on, so report it as a count with the date range next to it. It cannot show who was influenced without clicking, AI visits that arrived with no referrer header, or whether Google's AI features sent anyone, so put it side by side with your repeated-run results and a plain note on what is not known.</p>

  <p>Early December is when the sales weekend's analytics land on someone's desk. If you look at traffic sources, you may see visits listed as coming from an AI product. It is tempting to read that as "AI sent us customers" and to put it in the year-end deck. This guide explains what such a line can support, and what it quietly leaves out.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li><a href="/bg-070.html">BrandGEO's earlier article on tracking without a pixel</a> argues that a pixel needs a click to fire, so answers that persuade without a click go unseen. Read on 30 November 2026.</li>
      <li>The same article notes that when a click does happen, last-click attribution credits the last page the buyer opened, which is often not the page that persuaded them.</li>
      <li>Google's documentation says traffic from its AI features is included in overall Search Console traffic under the Web search type. Search Console also has a separate Generative AI view for impressions (introduced 3 June 2026), and that data stays in the overall report.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue.</p>
  </div>

  <h2>What a referral line can tell you</h2>

  <p>It tells you that some people clicked a link inside an AI product and arrived at your site. That is real, and it is worth reporting as a count with the date range next to it. It also tells you which of your pages those people landed on, which is useful for a different reason: it shows what the engines are pointing at, and whether that page is ready for a new visitor.</p>

  <h2>What it cannot tell you</h2>

  <ul>
  <li><strong>How many people were influenced without clicking.</strong> Someone can read a shortlist in an assistant, then type your name into a search box or go to your site directly. Nothing in the AI referral line records that the answer played a part.</li>
  <li><strong>Whether the referral came from the page that mattered.</strong> The landing page is where they arrived, not necessarily what convinced them.</li>
  <li><strong>Whether all AI visits are in the line.</strong> Some AI referral visits arrive with no referrer header, so a standard analytics setup cannot label them as AI traffic (<a href="/bg-015.html">BG-015</a>). Check how your analytics tool groups sources before you trust the label, and write down the definition you used.</li>
  <li><strong>Whether Google's AI features sent anyone.</strong> They are included in ordinary search reporting, and Search Console has a separate Generative AI view for impressions.</li>
  </ul>

  <h2>Holiday traffic needs its own caution</h2>

  <p>A sales weekend distorts everything: ads, email, price comparison sites and gift guides all send traffic at once. A small number of AI referrals inside a very large number of visits is hard to interpret, and a jump in December against a quiet October compares two different seasons. Compare like with like, such as the same weekend of the previous year, if you have it, and say in the report that the season affects all sources.</p>

  <h2>A reporting layout that holds up</h2>

  <p>Put three things side by side on one slide or page:</p>

  <ol>
  <li><strong>Referral count and landing pages</strong> from AI products, with the date range and the source definition.</li>
  <li><strong>The repeated-run results</strong> for your fixed question list: were you named, was the description accurate, compared with the last run.</li>
  <li><strong>A short note on what is not known</strong>, written plainly: visits without a referrer, influence without a click, season effects.</li>
  </ol>

  <p>This avoids the two common mistakes: reporting just the clicks and concluding AI barely matters, or reporting a rise and concluding AI drove the weekend.</p>

  <h2>One extra question that costs almost nothing</h2>

  <p>If you take orders or enquiries by form or phone, add a single optional question: how did you hear about us, with "an AI assistant" as one of the options. It will undercount, since people forget or choose the more familiar answer, but it gives you a number that comes from customers rather than from a tracking guess.</p>

  <h2>What to do next</h2>

  <p>Check the pages AI visitors landed on. If they land on the home page, make sure it answers the opening questions a stranger would have. If they land on an old offer page, fix or retire it. Then repeat your question list in January and compare.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Report AI referrals as a dated count with landing pages, next to your repeated-run results and a plain note on what the line cannot show. Do not read a December jump against a quiet October as proof that AI drove the season.</p>
  </div>""",
))
```

## Revision 2026-11-30

Basis: freshness check `C:\Users\const\Constantin Daniel Goane\_content-specialist\freshness\getbrandgeo-2026-11-30.md` (section 2026-12-04, fixes 1 to 12) and the lead's rulings of 2026-11-30. `title`, `date` and `date_label` are unchanged by ruling.

1. Added after h1_plain: (none) > `seo_title='Reading Holiday Analytics for AI Referrals'` (42 characters). Reason: hub rule of 30 Nov, seo_title required, at most 49. By lead ruling, the title the freshness file proposes (fix 2, 42 characters, within 49) is used as the seo_title, in place of its fix 1 value "Reading AI Referrals in Your Holiday Analytics".
2. findings, 3rd row: "where Search Console puts Google's AI feature traffic, not as a separate line" > "where Google's documentation says Search Console includes Google's AI feature traffic, with a separate Generative AI view for impressions since June 2026". Reason: freshness fix 3 (E2).
3. Body callout, bullet 3: "under the Web search type, so it is not shown as a separate line there." > "under the Web search type. Search Console also has a separate Generative AI view for impressions (introduced 3 June 2026), and that data stays in the overall report." Reason: freshness fix 4 (E2). No claim about click data.
4. faq 2 answer: "No. Google's documentation says traffic from its AI features is included in overall Search Console traffic under the Web search type." > "Partly. Google's documentation says traffic from its AI features is included in overall Search Console traffic under the Web search type, and since June 2026 Search Console also has a separate Generative AI view for impressions." Question unchanged. Reason: freshness fix 5, the "No" was overtaken by E2.
5. Body ("What it cannot tell you", bullet 4): "They are folded into ordinary search reporting." > "They are included in ordinary search reporting, and Search Console has a separate Generative AI view for impressions." Reason: freshness fix 6 (E2).
6. Body callout, bullet 1: "argues that tracking scripts record a visit, so answers that persuade without a link go unseen" > "argues that a pixel needs a click to fire, so answers that persuade without a click go unseen". Reason: freshness fix 7, matches the bg-070 line "A pixel needs a click to fire." (E8).
7. Body callout, bullet 1: "Read on 13 November 2026." > "Read on 30 November 2026." Reason: freshness fix 8, bg-070 re-read on 30 Nov (E8); allowed under QA line 15 as a re-read source date.
8. Body intro: "The first week of December is when" > "Early December is when". Reason: freshness fix 9, "first".
9. og stats, 1st row: "the only thing a referral line counts" > "what a referral line counts". Reason: freshness fix 10, "only".
10. Body (layout section): "reporting only the clicks" > "reporting just the clicks". Reason: freshness fix 10, "only".
11. Body (holiday section): "the season affects every source" > "the season affects all sources"; faq 3: "the effect of the season on every source" > "the effect of the season on all sources". Reason: freshness fix 11, "every".
12. cta_p: "Your analytics shows who clicked. The free audit shows what AI engines say about your domain in the first place. No card needed." > "Run the free check on your own domain (Gemini and Perplexity). No credit card required." Reason: lead ruling (exact cta_p for every draft), which supersedes freshness fix 12; homepage E3.
13. cta_h: "Add the other half of the picture" > "Add a check of the answers". Reason: lead ruling, soften cta_h to match cta_p; "the other half of the picture" implies the check completes the picture across all engines.
14. Body ("What a referral line can tell you"): "ready for a first-time visitor" > "ready for a new visitor". Reason: lead ruling, superlative scan ("first"); hit not listed in the freshness file.
15. Body ("What to do next"): "answers the first questions a stranger would have" > "answers the opening questions a stranger would have". Reason: lead ruling, superlative scan ("first"); hit not listed in the freshness file.
16. Sources table and Check before publishing: row 1 wording aligned with fix 6, re-read notes for rows 1 to 3, rows 4 (Google Search Central blog, 3 June 2026 post) and 5 (getbrandgeo.com homepage) added. Reason: the new Search Console sentences and the CTA need a dated source (QA line 2).

Superlative scan after the fixes (first, only, most, never, nobody, always, every, leading, unmatched, #1; whole words, case-insensitive): 0 hits inside the python block, by Grep (ripgrep), not by Python (no Python tool in this run). Banned words (manifest and routine union) and the 8 banned vendor names: 0 hits in the whole file. Dash scan (U+2012 to U+2015, U+2212, and the two HTML dash entities): 0 hits, with a positive control. seo_title length checked by regex. ast.parse: NOT RUN (no Python tool); quotes were checked by reading.
Not changed: title (85 characters, over the QA line 7 limit of 60; kept by lead ruling, page_title() uses seo_title), body word count about 734 (about 30 words added by the Search Console fixes), read=4, related.

## Revision 2026-11-30, lead (content session)
- meta_desc (184 to 147 characters, QA line 7): AI referral visits in your holiday analytics show some clicks from AI products. Here is what that line can support in a year-end report, what it leaves out, and a layout that holds up. > AI referral visits in holiday analytics show some clicks from AI products. What that line can support in a year-end report, and what it leaves out.
- og_desc (157 to 149 characters, QA line 7): Visits from AI products in your December analytics: what the line can support, what it quietly leaves out, and how to report it next to repeated-run results. > Visits from AI products in your December analytics: what the line can support, what it leaves out, and how to report it next to repeated-run results.

## Revision 2026-11-30, QA fixes

Basis: `qa.md` run 2026-11-30 14:18 UTC, lines 2, 3 and 4 FAIL. Line 16 is recorded as not applicable (draft written before 30 Nov, `qa-checklist.md` line 16); no H2 restructured and no external link added. BG-015 wording matched to `BrandGEO\brandgeo\web\bg-015.html` (read 2026-11-30, read only): "Of AI referral traffic arrives with no referrer header at all, invisible to a standard Google Analytics setup". No figure used (the 70% in bg-015 is not in this article's copy).

1. Body, new opening paragraph (QA line 4, answer first): (none; body opened with "Early December is when the sales weekend's analytics land on someone's desk.") > "<p>An AI referral line in your holiday analytics shows that some people clicked a link inside an AI product, and which of your pages they landed on, so report it as a count with the date range next to it. It cannot show who was influenced without clicking, AI visits that arrived with no referrer header, or whether Google's AI features sent anyone, so put it side by side with your repeated-run results and a plain note on what is not known.</p>" Built from the sections "What a referral line can tell you", "What it cannot tell you" and "A reporting layout that holds up"; no new fact. The former opening paragraph stays unchanged as the second paragraph.
2. findings, 2nd row (QA lines 2 and 3): "some products and browsers pass none, so those visits land in direct traffic" > "some AI referral visits arrive without one, so a standard analytics setup cannot label them as AI traffic".
3. faq 1 answer (QA lines 2 and 3): "No. Some products and browsers pass no referrer, so those visits land in direct traffic, and people influenced by an answer who search for you afterwards are filed under search or direct." > "No. Some AI referral visits arrive with no referrer header, so a standard analytics setup cannot label them as AI traffic. An answer that persuades someone without a click leaves no trace in the line at all." The second sentence rests on BG-070 ("A pixel needs a click to fire."), already a source of this draft; no channel named.
4. Body, "What it cannot tell you", bullet 1 (QA line 2): "Your analytics will file that under search or direct." > "Nothing in the AI referral line records that the answer played a part." No channel named.
5. Body, "What it cannot tell you", bullet 3 (QA lines 2 and 3): "Some products and browsers pass no referrer, so those visits land in direct traffic (<a href="/bg-015.html">BG-015</a> covers this)." > "Some AI referral visits arrive with no referrer header, so a standard analytics setup cannot label them as AI traffic (<a href="/bg-015.html">BG-015</a>)." Link target unchanged.
6. og stats, 2nd row (QA lines 2 and 3): "('Direct', 'where visits without a referrer land', 'BG-015')" > "('Unseen', 'AI referral visits with no referrer header', 'BG-015')". "Unseen" follows bg-015's "invisible".

## Revision 2026-11-30, lead (content session), Founder fact: free check is Gemini only
- cta_p: "Run the free check on your own domain (Gemini and Perplexity). No credit card required." > "Run the free Gemini check on your own domain. No credit card required." Source: Founder, 30 Nov 2026, relayed by the hub: "Doar gemini" (the free check covers Gemini only); the homepage Free plan card says "Gemini visibility"; the hero line "Free check: Gemini and Perplexity." is wrong and has its own fix packet.
