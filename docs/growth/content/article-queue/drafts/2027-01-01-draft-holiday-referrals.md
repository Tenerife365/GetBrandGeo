# Draft: Reading Your Holiday Analytics for AI Referrals (January 2027 refresh)

- Queue key: `draft-holiday-referrals`
- Publish on: 2027-01-01 (queue row `ready from 2027-01-01`)
- Type: practical guide, no new data
- Refreshed on 2026-12-28 by content-specialist-session (writer-localizer) from
  `drafts/2026-12-04-draft-holiday-referrals.md`, which is unchanged.
- Slug and date: the routine replaces every `bg-NNN` and `BG-NNN` with the next slug and
  sets `date` and `date_label` to the publish day. Nothing else is to be rewritten.

## Sources, read 2026-12-28

| # | URL | Used for |
|---|---|---|
| 1 | https://getbrandgeo.com/bg-070.html | "A pixel needs a click to fire."; a pixel attributes the click to "whatever page the buyer visited last" |
| 2 | https://getbrandgeo.com/bg-015.html | Some AI referral traffic arrives with no referrer header |
| 3 | https://getbrandgeo.com/bg-084.html | Related link, title and topic |
| 4 | https://support.google.com/analytics/answer/9756891 | AI Assistant channel excludes AI Overviews and AI Mode; Organic Search includes them |
| 5 | https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports | Posted June 3, 2026: separate impressions report, data stays in the overall report; "As of August 31, 2026" rolled out to all websites |
| 6 | https://getbrandgeo.com/ | Hero: "Free check on Gemini. 5 questions, result in about 60 seconds. No account, no card." FAQ: "It asks Gemini 5 buyer questions about one domain, once." and "The results of the other questions and the PDF need your email address." |

## Check before publishing

`curl -s -o /dev/null -L -A 'Mozilla/5.0 BrandGEO-source-check' -w '%{http_code}' <url>`
for: https://support.google.com/analytics/answer/9756891, https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports. All returned 200 on 2026-12-28.
Every internal link (`/bg-NNN.html`, `/blog.html`) returned 200 on getbrandgeo.com on 2026-12-28.

## Entry

```python
ARTICLES_DAILY.append(dict(
    slug="bg-NNN", bid="BG-NNN", date="2027-01-01", date_label="January 1, 2027", read=4,
    tags=['How To', 'Analytics', 'AI Referrals'],
    title='AI Referrals in Holiday Analytics: What a Visit Shows',
    h1='Reading Holiday Analytics for <em>AI Referrals</em>',
    h1_plain='Reading Holiday Analytics for AI Referrals',
    seo_title='Reading Holiday Analytics for AI Referrals',
    subtitle='The holiday season is over and your analytics may show visits from AI products. Here is what those visits can support, what they cannot, and how to carry the reading into 2027.',
    meta_desc='AI referral visits in your holiday analytics show some clicks from AI products. What that line supports in a season review, and what it leaves out.',
    og_desc='Visits from AI products in your holiday analytics: what the line can support, what it leaves out, and how to report it next to repeated-run results.',
    ld_desc="BrandGEO guide to reading AI referral traffic after the holiday season: what it shows, what it misses (influence without a click, visits without a referrer, Google's AI features counted as organic search), and how to report it.",
    keywords='ai referral traffic analytics, chatgpt referral traffic, ga4 ai assistant channel, holiday analytics ai, ai visits no referrer, report ai traffic 2027',
    about=['AI Visibility', 'Web Analytics', 'Attribution'],
    findings=[('Some clicks', 'what an AI referral line shows: people who clicked a link inside an AI product'),
              ('No referrer', 'some AI referral visits arrive without one, so a standard analytics setup cannot label them as AI traffic'),
              ('Organic Search', "where Google Analytics puts visits from Google's AI Overviews and AI Mode, according to its help page"),
              ('1 question', 'on your order or enquiry form gives a customer-reported number')],
    faq=[('Does an AI referral line show all traffic from AI assistants?',
          'No. Some AI referral visits arrive with no referrer header, so a standard analytics setup cannot label them as AI traffic. An answer that persuades someone without a click leaves no trace in the line at all.'),
         ('Are visits from AI Overviews in the AI Assistant channel of Google Analytics?',
          "No. Google's help page says the AI Assistant channel excludes AI Overviews and AI Mode, and that the Organic Search channel includes them."),
         ('How should I report AI referrals for the holiday season?',
          'Side by side with your repeated-run results and a short plain note on what is not known: visits without a referrer, influence without a click, and the effect of the season on all sources.')],
    related=[('/bg-070.html', 'BG-070', 'Why GEO Cannot Be Tracked With a Pixel, and What to Show Instead',
              'The argument behind influence without a click.'),
             ('/bg-015.html', 'BG-015', 'Beyond "Are We Mentioned?": The AI Visibility KPIs That Actually Matter',
              'The KPIs to report next to visits.'),
             ('/bg-084.html', 'BG-084', 'A Board-Ready Case for a GEO Budget When There Is No ROI Metric to Show',
              'Putting it in a budget case.')],
    cta_h='Add a check of the answers',
    cta_p="Free check on Gemini: 5 questions about one domain, result in about 60 seconds. No account, no card.",
    og=dict(
        fname="og-bg-NNN.png",
        kicker="BG-NNN · How To",
        lines=[[('Holiday Analytics', 'w')], [('and ', 'w'), ('AI Referrals', 'g')]],
        sub=['What the referral line can support,', 'and what it leaves out.'],
        stats=[('Clicks', 'what a referral line counts', 'BG-NNN'),
               ('Unseen', 'AI referral visits with no referrer header', 'BG-015'),
               ('Organic', 'where Analytics counts AI Overviews visits', 'Google'),
               ('1', 'form question, asked of customers', 'BG-NNN')],
        footer='Report It Side by Side',
    ),
    body="""  <p>An AI referral line in your holiday analytics shows that some people clicked a link inside an AI product, and which of your pages they landed on, so report it as a count with the date range next to it. It cannot show who was influenced without clicking or which AI visits arrived with no referrer header, so put it side by side with your repeated-run results and a plain note on what is not known.</p>

  <p>The holiday season is over, and its numbers are now being read for 2027 plans. If you look at traffic sources, you may see visits listed as coming from an AI product. It is tempting to read that as "AI sent us customers" and to put it in the season review. This guide explains what such a line can support, and what it leaves out.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li><a href="/bg-070.html">BrandGEO's article on tracking without a pixel</a> argues that a pixel needs a click to fire, so answers that persuade without a click go unseen. It also notes that when a click does happen, a pixel credits the page the buyer visited last, usually not the one that persuaded them.</li>
      <li><a href="https://support.google.com/analytics/answer/9756891">Google's Analytics help page on default channel groups</a> describes an AI Assistant channel for sources such as ChatGPT and Gemini. It says that channel excludes Google's AI Overviews and AI Mode, which are part of Organic Search.</li>
      <li><a href="https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports">Google announced on June 3, 2026</a> a separate Search Console report for impressions in its generative AI features, and a note on that page says it reached all websites by August 31, 2026. The data stays in the overall performance report.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue. Pages were read on December 28, 2026.</p>
  </div>

  <h2>What a referral line can tell you</h2>

  <p>It tells you that some people clicked a link inside an AI product and arrived at your site. That is real, and it is worth reporting as a count with the date range next to it. It also tells you which of your pages those people landed on, which is useful for a different reason: it shows what the engines are pointing at, and whether that page is ready for a new visitor.</p>

  <h2>What it cannot tell you</h2>

  <ul>
  <li><strong>How many people were influenced without clicking.</strong> Someone can read a shortlist in an assistant, then type your name into a search box or go to your site directly. Nothing in the AI referral line records that the answer played a part.</li>
  <li><strong>Whether the referral came from the page that mattered.</strong> The landing page is where they arrived, not necessarily what convinced them.</li>
  <li><strong>Whether all AI visits are in the line.</strong> Some AI referral visits arrive with no referrer header, so a standard analytics setup cannot label them as AI traffic (<a href="/bg-015.html">BG-015</a>). Check how your analytics tool groups sources before you trust the label, and write down the definition you used.</li>
  <li><strong>Whether Google's AI features sent anyone.</strong> In Google Analytics those visits sit inside Organic Search, so the AI Assistant channel does not count them.</li>
  </ul>

  <h2>Holiday traffic needs its own caution</h2>

  <p>A holiday sale distorts traffic: ads, email, price comparison sites and gift guides can all send visitors at once. A small number of AI referrals inside a very large number of visits is hard to interpret, and December set against January compares two different seasons. Compare like with like, such as the same weeks a year earlier, if you have them and the channel was defined the same way then. Say in the report that the season affects all sources.</p>

  <h2>A reporting layout that holds up</h2>

  <p>Put three things side by side on one slide or page:</p>

  <ol>
  <li><strong>Referral count and landing pages</strong> from AI products, with the date range and the source definition.</li>
  <li><strong>The repeated-run results</strong> for your fixed question list: were you named, was the description accurate, compared with the run before.</li>
  <li><strong>A short note on what is not known</strong>, written plainly: visits without a referrer, influence without a click, season effects.</li>
  </ol>

  <p>This avoids two common mistakes: reporting just the clicks and concluding AI barely matters, or reporting a rise and concluding AI drove the season.</p>

  <h2>One extra question that costs almost nothing</h2>

  <p>If you take orders or enquiries by form or phone, add a single optional question for 2027: how did you hear about us, with "an AI assistant" as one of the options. It will undercount, since people forget or choose the more familiar answer, but it gives you a number that comes from customers rather than from a tracking guess.</p>

  <h2>What to do next</h2>

  <p>Check the pages AI visitors landed on. If they land on the home page, make sure it answers the opening questions a stranger would have. If they land on a holiday offer that has ended, update or retire it. Then run your question list now, and repeat it on a date you set today.</p>

  <p>You can read more in <a href="/blog.html">our research articles</a>, or run the <a href="/#free-audit">free Gemini check</a> to see an answer about your own domain.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Report AI referrals as a dated count with landing pages, next to your repeated-run results and a plain note on what the line cannot show. Do not read a change between December and January as proof of anything about AI.</p>
  </div>""",
))
```

## Changes from the December draft

- Timing moved to after the season: season review and 2027 in place of December and year end.
- Removed the Search Console "Web search type" claim: the old Google URL now redirects (301) to a new guide without that sentence. Replaced with the Google Analytics channel definitions.
- Title shortened to fit 60 characters. CTA matches today's homepage. Links added to /blog.html and /#free-audit.
