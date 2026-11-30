# Draft: December 2026 Core Update and a GEO Readiness Checklist

- Queue key: `draft-core-update-checklist`
- Publish on: 2026-12-03 (blitz pillar, campaign `dec-2026-core-blitz`, directive `_csuite-consultant\directives\content-specialist-2026-11-30-2.md` item 1)
- Type: desk study and checklist, no new BrandGEO data
- Written on 2026-11-30 by content-specialist-session (writer-localizer), from `research.md` in this folder (fetches of 2026-11-30). Body after the 2026-11-30 QA fixes: 1,398 visible words (lead, Python count, tags removed, table and callouts included). read=6 at about 230 words a minute.
- Slug and date: the routine replaces each `bg-NNN` and `BG-NNN` with the next slug and sets `date` and `date_label` to the publish day. Nothing else is to be rewritten.
- Author: "BrandGEO Research" (template Organization). No person's name anywhere, per brand-profile personal data rule; QA line 16c named-person part stays UNVERIFIED for the Founder.

## Sources, read 2026-11-30 (research.md section 1)

| # | URL | Used for |
|---|---|---|
| U1 | https://status.search.google.com/ | December 2026 core update pre-announcement entry, marked "Active" from 24 Nov 2026 07:02 PST, no rollout date (C6, C11; factcheck.md rows 1, 10; GSC session read of 30 Nov relayed by the coordinator) |
| U2 | https://status.search.google.com/summary | November update start 10 Nov, duration 13 days 20 hours (C1, C2) |
| U4 | https://www.searchenginejournal.com/google-november-2026-core-update-complete/598751/ | November update dates and completion line; one-week wait (C1, C2, C4) |
| U5 | https://www.seroundtable.com/google-december-2026-core-update-42615.html | December pre-announcement, focus quote, languages, spokesperson lines (C6, C7, C9, C10, C11) |
| U6 | https://www.searchenginejournal.com/google-december-2026-core-update/598760/ | December schedule ("This update is scheduled to be released in December 2026."), headline "Ahead Of Rollout", languages, "including for longer and more complex questions", personalization (C6 to C11; factcheck.md rows 2, 21, 24) |
| U5c | URL not recorded. Search Engine Roundtable column "Google Search Ranking Volatility - The Calm Before The Storm", 29 Nov 2026, read by the fact check on 2026-11-30 | Paraphrases Google's focus as longer, more complex questions (factcheck.md row 24). UNVERIFIED until its URL is added here |
| U8 | https://www.seroundtable.com/google-search-console-to-add-click-data-for-generative-al-features-report-42639.html | Search Console AI click data, anonymous source, 29 Nov (C28, C29, C30) |
| U9 | https://www.searchenginejournal.com/google-ai-click-reporting-uk-deadline/595663/ | Earlier Google statement, 2 Nov; CMA deadline; current report (C28, C29, C30) |
| U10 | https://developers.google.com/search/docs/appearance/ai-features | Eligibility, no extra requirements, additive, wider set of links, best practices (C18, C21, C22, G1, G2, G3, G6, G14, G16) |
| U11 | https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality | Customized Gemini model, link balance, query fan-out, accuracy, date line (C18, C19, C20, C32, G11) |
| U12 | https://developers.google.com/search/updates | 24 Nov changelog entry: generative AI controls and attribution docs added (C17) |
| U14 | https://developers.google.com/search/docs/ranking/stay-informed | Dashboard carries pre-announcements, start dates, completion notices (C16) |
| U16 | https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers | Google-Extended and Search inclusion and ranking (C23) |
| U17 | https://support.google.com/webmasters/answer/16908024?hl=en | Search generative AI control (C26) |
| U18 | https://developers.google.com/search/docs/fundamentals/creating-helpful-content | Content for people, automation, original information, authorship, date warning (C31, G7, G8, G9, G13) |
| U19 | https://developers.google.com/search/docs/appearance/structured-data/sd-policies | Structured data true representation (G5) |
| U20 | https://developers.google.com/search/docs/crawling-indexing/robots/intro | robots.txt is not an index control (G4) |
| U21 | https://developers.google.com/search/docs/appearance/snippet | Snippet controls (G6) |
| U26 | https://www.relevantaudience.com/geo/google-ai-overviews-link-selection-generative-ai-controls/ | REPORTED: Google-Extended and AI Overviews or AI Mode (C25) |
| U27 | https://www.seo-kreativ.de/en/blog/google-november-2026-core-update/ | REPORTED: Google's description of the November update (C3) |
| int | /bg-122.html, /blog.html, /bg-136.html, /bg-043.html, /bg-053.html | Internal links; files exist in `BrandGEO\brandgeo\web\` on 2026-11-30 |

## Check before publishing

`curl -s -o /dev/null -L -A 'Mozilla/5.0 BrandGEO-source-check' -w '%{http_code}' <url>` for each external source below. Status on 2026-11-30 is the research.md fetch status ("OK" means the page was read; the HTTP code was not recorded and curl was not run by the writer). Run each line on the publish day and expect 200.

- U1 https://status.search.google.com/ (research 2026-11-30: OK)
- U2 https://status.search.google.com/summary (OK)
- U4 https://www.searchenginejournal.com/google-november-2026-core-update-complete/598751/ (OK)
- U5 https://www.seroundtable.com/google-december-2026-core-update-42615.html (OK)
- U6 https://www.searchenginejournal.com/google-december-2026-core-update/598760/ (OK)
- U8 https://www.seroundtable.com/google-search-console-to-add-click-data-for-generative-al-features-report-42639.html (OK)
- U9 https://www.searchenginejournal.com/google-ai-click-reporting-uk-deadline/595663/ (OK)
- U10 https://developers.google.com/search/docs/appearance/ai-features (OK)
- U11 https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality (OK)
- U12 https://developers.google.com/search/updates (OK)
- U14 https://developers.google.com/search/docs/ranking/stay-informed (OK)
- U16 https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers (OK)
- U17 https://support.google.com/webmasters/answer/16908024?hl=en (OK)
- U18 https://developers.google.com/search/docs/fundamentals/creating-helpful-content (OK)
- U19 https://developers.google.com/search/docs/appearance/structured-data/sd-policies (OK)
- U20 https://developers.google.com/search/docs/crawling-indexing/robots/intro (OK)
- U21 https://developers.google.com/search/docs/appearance/snippet (OK)
- U26 https://www.relevantaudience.com/geo/google-ai-overviews-link-selection-generative-ai-controls/ (OK)
- U27 https://www.seo-kreativ.de/en/blog/google-november-2026-core-update/ (OK)

Internal links (`/bg-122.html`, `/blog.html`, `/bg-136.html`, `/bg-043.html`, `/bg-053.html`) point to files that exist in `BrandGEO\brandgeo\web\` on 2026-11-30; confirm 200 on the live site on the publish day.

Re-check the Search Status Dashboard and the December update status on the publish day; if Google has confirmed it live or given a date, update that section and its label.

Also on the publish day:
- The "We re-checked ... on the publish day" sentence was cut on 2026-11-30 (QA 14:22 fixes); the status table dates carry the re-check.
- research.md says its quotes came through a summarising fetch tool. Re-read each quoted string on its page and match it word for word before publishing (U2, U4, U5, U6, U9, U10, U11, U16, U17, U18, U19, U20).
- (CMA sentence cut 2026-11-30; this check now applies only to the Search Console section, its table row and FAQ 4.) If Google has announced or shipped AI click data in Search Console by then, update the Search Console section, the table row and FAQ 4 with Google's own page, and change the label.
- P1 CTA truth, SUPERSEDED 2026-11-30: the Founder confirmed the free check covers Gemini only ("Doar gemini", relayed by the hub); the hero line below is wrong and has its own fix packet, and the CTA now follows the Free plan card "Gemini visibility". Earlier note: homepage hero "Free check: Gemini and Perplexity." and hero trust row "Free instant check · Results in under a minute · No credit card required", fetched 2026-11-30 (factcheck.md, rows 71 and 72). `cta_p` and the closing callout say no more than those two lines. Re-read the homepage hero on the publish day and adjust both if the wording changed.
- CTA anchor (factcheck.md correction 8): confirm `id="free-audit"` exists in the live homepage source (view source; the fact check could not see HTML attributes). If it does not, change `#free-audit` to the anchor the hero button resolves to, or to `#contact`.
- The body opening, the `subtitle` ("scheduled for December 2026 with no start date yet", "not live"), finding 2, FAQ 1, the status table, the December section and the og stat ("Dec 2026", "Scheduled release, no start date yet") all describe the status read on 30 Nov: pre-announced 24 Nov on the dashboard, no start date, not live. If a date or rollout start exists on the publish day, rewrite each of them with the dated Google source.
- SER 29 Nov column (U5c): linked in the status table on 2026-11-30 (https://www.seroundtable.com/google-search-ranking-volatility-calm-before-the-storm-42638.html); include it in the publish-day curl run.
- Word count is close to the 1,400 cap: any rollout-day text goes in the held "What changed on <date>" section (directive item 3), not into this draft.

## Entry

```python
ARTICLES_DAILY.append(dict(
    slug="bg-NNN", bid="BG-NNN", date="2026-12-03", date_label="December 3, 2026", read=6,
    tags=["Google Core Update", "AI Overviews", "Checklist"],
    title="December 2026 Core Update and a GEO Readiness Checklist",
    seo_title="December 2026 Core Update: GEO Checklist",
    h1="December 2026 Core Update and a <em>GEO Readiness Checklist</em>",
    h1_plain="December 2026 Core Update and a GEO Readiness Checklist",
    subtitle="Google pre-announced a December 2026 core update on November 24, the day its November update finished. It is scheduled for December 2026 with no start date yet, and Google confirmed to Search Engine Roundtable it was not live. What is confirmed, what is reported, and 10 checks from Google's own pages.",
    meta_desc="Google pre-announced a December 2026 core update. What it said, its status, how AI Overviews pick sources, and 10 readiness checks from Google's pages.",
    og_desc="Dates and status of Google's November and December 2026 core updates, labeled confirmed or reported, plus 10 checks taken from Google's own documentation.",
    ld_desc="BrandGEO Research desk study of Google's November and December 2026 core update announcements and its AI features documentation, read November 30, 2026, with each claim labeled confirmed or reported and a disclosure of BrandGEO commercial interest.",
    keywords="december 2026 core update, google core update december 2026, geo readiness checklist, ai overviews sources, ai mode link selection, search console ai clicks",
    about=["AI Visibility", "Google Search", "AI Overviews", "Checklist"],
    findings=[("Nov 10 to 24", "the November 2026 core update rollout, confirmed on Google's Search Status Dashboard"),
              ("No date", "for the December 2026 core update, a Google spokesperson told Search Engine Roundtable on November 24 (confirmed)"),
              ("0", "additional requirements to appear in AI Overviews or AI Mode, per Google's AI features page (confirmed)"),
              ("Reported", "Search Console click data for AI features, per Search Engine Roundtable on November 29 from an anonymous source; Google has not confirmed it")],
    faq=[("When will the December 2026 core update roll out?",
          "Google pre-announced it on November 24 on its Search Status Dashboard and says it is scheduled for release in December 2026, with no start date yet. On November 24 Search Engine Roundtable reported that Google confirmed it was not live. Google says it publishes rollout start dates on the dashboard, so check it for the current status."),
         ("Do I need special markup to appear in AI Overviews or AI Mode?",
          "No. Google's AI features page says a page must be indexed and eligible to be shown in Google Search with a snippet, and that there are no additional requirements. Google's structured data policies say markup must be a true representation of the page content."),
         ("Does blocking Google-Extended remove my site from AI Overviews?",
          "Google's crawler page says Google-Extended does not affect a site's inclusion in Google Search and is not a ranking signal. That it leaves AI Overviews and AI Mode untouched is reported by relevantaudience.com, and we did not find it stated on a Google page. Google offers a separate Search generative AI control in Search Console for opting out of AI Overviews and AI Mode."),
         ("Will Search Console show clicks from AI Overviews and AI Mode?",
          "Google has not confirmed it. Search Engine Roundtable reported on November 29, 2026, from an anonymous source, that click data for AI features would arrive in the coming weeks. On November 2, Search Engine Journal quoted a member of Google's search team saying Google had nothing to announce yet.")],
    related=[("/bg-136.html", "BG-136", "What Changed in AI Search, October to Early November 2026",
              "AI search news from October to early November."),
             ("/bg-043.html", "BG-043", "What Google's May 2026 AI Overviews Overhaul Actually Changed for Brands",
              "An earlier round of AI Overviews changes."),
             ("/bg-053.html", "BG-053", "How to Read Your Own Brand's AI Answers Like an Auditor",
              "Reading your own AI answers with care.")],
    cta_h="How does Gemini answer about you?",
    cta_p="BrandGEO's free check covers how Gemini answers about your brand. No credit card required.",
    og=dict(
        fname="og-bg-NNN.png",
        kicker="BG-NNN · Google Update",
        lines=[[("December 2026", "w")], [("Core Update ", "w"), ("Checklist", "g")]],
        sub=["What Google confirmed, what is reported,", "and 10 checks from Google's own pages."],
        stats=[("Nov 10 to 24", "November core update rollout", "Google"),
               ("Dec 2026", "Scheduled release, no start date yet", "Google"),
               ("0", "extra requirements for AI Overviews", "Google"),
               ("10", "readiness checks from Google pages", "BG-NNN")],
        footer="Confirmed or Reported",
    ),
    body="""  <p>Google pre-announced a December 2026 core update on November 24, 2026 on its <a href="https://status.search.google.com/">Search Status Dashboard</a>, the day its November update finished. Google says it is scheduled for release in December 2026 with no start date yet, and it confirmed to Search Engine Roundtable that the update was not live. Google's <a href="https://developers.google.com/search/docs/appearance/ai-features">AI features documentation</a> says SEO best practices remain relevant for its AI features, so the 10 checks below come from Google's own pages, each one linked.</p>

  <p>Each claim is labeled. <strong>Confirmed</strong>: on a Google page, or quoted the same way by two trade outlets. <strong>Reported</strong>: from outside sources, not found on a Google page, with the outlet and date named.</p>

  <div class="callout">
    <div class="callout-label">How this was researched, and what it cannot tell you</div>
    <p>On November 30, 2026 we read Google's own pages, its Search Status Dashboard, Search Engine Journal, Search Engine Roundtable and two other SEO sites. This desk study does not measure rankings or AI answers, and cannot predict the December update's effect on your site. BrandGEO sells AI visibility monitoring, so read this with that in mind. Written by BrandGEO Research. BrandGEO checks what ChatGPT, Gemini, Claude, Perplexity, Grok and Google's AI answers say when buyers ask for a recommendation. Past studies are in our <a href="/blog.html">research archive</a>.</p>
  </div>

  <div class="compare-table-wrap"><table class="compare-table">
    <thead><tr><th>What, as read November 30, 2026</th><th>Status</th><th>Source</th></tr></thead>
    <tbody>
      <tr><td>November update ran November 10 to 24, 2026</td><td>Confirmed</td><td>Google dashboard; Search Engine Journal</td></tr>
      <tr><td>December update pre-announced November 24</td><td>Confirmed</td><td>Google dashboard; Search Engine Roundtable; Search Engine Journal</td></tr>
      <tr><td>Due in December 2026, no date given</td><td>Confirmed</td><td>Google spokesperson to Search Engine Roundtable; Search Engine Journal</td></tr>
      <tr><td>Not live on November 24</td><td>Confirmed</td><td>Search Engine Roundtable: Google confirmed "not live and not active"; Search Engine Journal: "Ahead Of Rollout" (both November 24)</td></tr>
      <tr><td>Focus on longer, more complex questions</td><td>Reported</td><td>Search Engine Journal; <a href="https://www.seroundtable.com/google-search-ranking-volatility-calm-before-the-storm-42638.html">Search Engine Roundtable's November 29 column</a> paraphrases it</td></tr>
      <tr><td>AI click data in Search Console soon</td><td>Reported</td><td>Search Engine Roundtable, anonymous source, November 29</td></tr>
      <tr><td>Google-Extended does not control AI Overviews or AI Mode inclusion</td><td>Reported</td><td>relevantaudience.com</td></tr>
    </tbody>
  </table></div>

  <h2>What was the November 2026 core update?</h2>

  <p>It was a Google core update that ran from November 10 to November 24, 2026, lasting 13 days and 20 hours per the <a href="https://status.search.google.com/summary">Search Status Dashboard summary</a>. Confirmed: <a href="https://www.searchenginejournal.com/google-november-2026-core-update-complete/598751/">Search Engine Journal</a> quotes the dashboard line "The rollout was complete as of November 24, 2026."</p>

  <p>Google's own description is reported: <a href="https://www.seo-kreativ.de/en/blog/google-november-2026-core-update/">seo-kreativ.de</a> says Google called it a regular update to surface relevant, satisfying content, targeting no specific sites. <a href="https://developers.google.com/search/updates/core-updates">Google's core updates page</a> recommends waiting "at least a full week after a core update completes" before analyzing a site in Search Console, and Search Engine Journal reported it on November 24.</p>

  <h2>What did Google announce for December, and is it live?</h2>

  <p>Google announced a December 2026 release with no start date, and as of November 30 none of the reports we read said the rollout had started.</p>

  <p>A Google spokesperson told <a href="https://www.seroundtable.com/google-december-2026-core-update-42615.html">Search Engine Roundtable</a>, "We don't have a date yet" and "It's not imminent", and <a href="https://www.searchenginejournal.com/google-december-2026-core-update/598760/">Search Engine Journal</a> reported the December schedule the same day (confirmed).</p>

  <p>Search Engine Roundtable quotes Google saying the update "focuses on multiple improvements to how our systems understand and rank relevant content", and both outlets quote it as applying to "all locations and languages where Google Search is available" (confirmed). Search Engine Journal also mentions personalized results for users with personalization on, and it words the focus as "including for longer and more complex questions" (both reported, November 24).</p>

  <p>Read on November 30, 2026, the <a href="https://status.search.google.com/">Search Status Dashboard</a> entry is marked "Active" from November 24, the pre-announcement day, and gives no rollout date. On November 24 Search Engine Roundtable wrote that Google again confirmed the update was "not live and not active".</p>

  <h2>How do AI Overviews and AI Mode choose which links to show?</h2>

  <p>Google says both run on "a customized Gemini model integrated directly with Google's core web ranking, information retrieval, and quality systems" (confirmed, Google's <a href="https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality">attribution page</a>, added November 24, 2026 per the <a href="https://developers.google.com/search/updates">changelog</a>). The links shown balance "relevance and quality signals from Search ranking" with "a diverse set of helpful sources". The model may "run one or more related searches", which Google calls query fan-out.</p>

  <p>To be eligible, a page "must be indexed and eligible to be shown in Google Search with a snippet." Google adds: "There are no additional requirements to appear in AI Overviews or AI Mode." An AI Overview appears when Google's systems determine it is additive to classic Search (confirmed, <a href="https://developers.google.com/search/docs/appearance/ai-features">AI features page</a>).</p>

  <p>Google's <a href="https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers">crawler page</a> says Google-Extended "does not impact a site's inclusion in Google Search nor is it used as a ranking signal in Google Search" (confirmed). A <a href="https://support.google.com/webmasters/answer/16908024?hl=en">Search Console help page</a> describes a separate "Search generative AI" control: a site that opts out of AI Overviews, AI Mode and generative AI features in Google Discover "won't receive any traffic or impressions from these features" (confirmed). The website <a href="https://www.relevantaudience.com/geo/google-ai-overviews-link-selection-generative-ai-controls/">relevantaudience.com</a> reports that blocking Google-Extended does not remove a site from AI Overviews or AI Mode (reported).</p>

  <h2>Will Search Console show clicks from AI Overviews and AI Mode?</h2>

  <p>Possibly, though Google has not confirmed it. On November 29, 2026, <a href="https://www.seroundtable.com/google-search-console-to-add-click-data-for-generative-al-features-report-42639.html">Search Engine Roundtable</a> reported, from an anonymous source, that click data for generative AI features would reach Search Console "in the coming weeks" (reported).</p>

  <p>Google's own words are older. On November 2, 2026, <a href="https://www.searchenginejournal.com/google-ai-click-reporting-uk-deadline/595663/">Search Engine Journal</a> quoted a member of Google's search team saying Google is "super interested in giving more data" but "we don't have anything to announce yet", nearly four weeks before that report. Search Engine Roundtable says the Generative AI reports launched with impression data and without click data; Search Engine Journal adds that AI clicks are included in the standard Performance report (reported). Our <a href="/bg-122.html">Search Console guide</a> walks through the current report.</p>

  <h2>What should a site check before the December update?</h2>

  <p>Check that key pages are indexed, snippet-eligible and open to Googlebot, that structured data matches the visible text, and that facts are current. Each point below comes from a Google page; none we read says any of them raises the chance of appearing in an AI Overview, and <a href="https://developers.google.com/search/docs/appearance/ai-features">Google's AI features page</a> says meeting its requirements does not guarantee a page is crawled, indexed or served.</p>

  <ol>
    <li><strong>Keep SEO basics in place.</strong> "The best practices for SEO remain relevant for AI features in Google Search." (<a href="https://developers.google.com/search/docs/appearance/ai-features">AI features</a>)</li>
    <li><strong>Check that key pages are indexed and snippet-eligible.</strong> That is Google's bar for AI Overviews and AI Mode (<a href="https://developers.google.com/search/docs/appearance/ai-features">eligibility</a>).</li>
    <li><strong>Let Googlebot crawl.</strong> Google names robots.txt directives for Googlebot as the access control (<a href="https://developers.google.com/search/docs/appearance/ai-features">AI features</a>), and says robots.txt "is not a mechanism for keeping a web page out of Google" (<a href="https://developers.google.com/search/docs/crawling-indexing/robots/intro">robots.txt guide</a>).</li>
    <li><strong>Match structured data to visible text.</strong> It "must be a true representation of the page content" (<a href="https://developers.google.com/search/docs/appearance/structured-data/sd-policies">structured data policies</a>).</li>
    <li><strong>Set snippet controls on purpose.</strong> nosnippet, data-nosnippet and max-snippet limit the snippet Google shows for a page in search results (<a href="https://developers.google.com/search/docs/appearance/snippet">snippet guide</a>). Google's <a href="https://developers.google.com/search/docs/appearance/ai-features">AI features page</a> lists preview controls among its troubleshooting steps for content still appearing in AI features.</li>
    <li><strong>Write for people.</strong> Google wants content "created primarily for people, and not to manipulate search engine rankings", and asks about extensive automation across many topics (<a href="https://developers.google.com/search/docs/fundamentals/creating-helpful-content">helpful content guidance</a>).</li>
    <li><strong>Add something original.</strong> Google asks: "Does the content provide original information, reporting, research, or analysis?" (<a href="https://developers.google.com/search/docs/fundamentals/creating-helpful-content">same guidance</a>)</li>
    <li><strong>Show who wrote it and how.</strong> Google asks whether it is "self-evident to your visitors who authored your content" and how it was produced (<a href="https://developers.google.com/search/docs/fundamentals/creating-helpful-content">self-assessment questions</a>).</li>
    <li><strong>Keep facts current and dates honest.</strong> Google: "Keep important information accurate and up to date." and "Avoid changing a page's date unless the content has substantially changed." (<a href="https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality">attribution page</a>; <a href="https://developers.google.com/search/docs/fundamentals/creating-helpful-content">helpful content page</a>)</li>
    <li><strong>Update Business Profile and Merchant Center details.</strong> Google lists "Checking that your Merchant Center and Business Profile information is up-to-date" as an AI features best practice (<a href="https://developers.google.com/search/docs/appearance/ai-features">Google's list</a>).</li>
  </ol>

  <div class="callout teal">
    <div class="callout-label">What a business should do now</div>
    <p>Run the 10 checks on the pages that bring you customers, fix what fails, and leave a page's date alone unless its content has substantially changed. Watch the Search Status Dashboard: Google's <a href="https://developers.google.com/search/docs/ranking/stay-informed">Stay informed page</a> says it publishes pre-announcements, start dates and completion notices there. BrandGEO's free check covers how Gemini answers about your brand, and no credit card is required: <a href="/?utm_campaign=dec-2026-core-blitz#free-audit">run the free check</a>.</p>
  </div>""",
))
```

## Claim map

Each claim on the page, its label and its research.md row (section 2 claim table, section 3 guidance table).

| # | Claim on the page | Label | research.md row |
|---|---|---|---|
| 1 | November 2026 core update started November 10, 2026 | CONFIRMED | C1 (U2, U4) |
| 2 | It was complete on November 24, 2026; dashboard line quoted by SEJ | CONFIRMED | C2 (U4, U2) |
| 3 | Span of 13 days and 20 hours on the dashboard summary | CONFIRMED | C1 (U2) |
| 4 | Google called it a regular update to surface relevant, satisfying content, no specific sites targeted | REPORTED (seo-kreativ.de) | C3 (U27) |
| 5 | (Removed 2026-11-30: "the dashboard entry we read shows no description" is no longer on the page; the GSC session's read of the December entry differs from factcheck.md row 31, so the line was cut) | n/a | n/a |
| 6 | Google recommends waiting at least a full week after a core update completes before analyzing a site in Search Console | CONFIRMED (Google core updates page, read by the qa-linter 2026-11-30; SEJ Nov 24 as second source) | C4 (U4); https://developers.google.com/search/updates/core-updates |
| 7 | December 2026 core update pre-announced November 24, 2026 on the Search Status Dashboard (opening, FAQ 1, table) | CONFIRMED | C6 (U1, U5, U6); factcheck.md rows 1, 21 |
| 8 | Scheduled for release in December 2026, no start date yet (subtitle, opening, December section, FAQ 1, og stat "Dec 2026"); "We don't have a date yet", "It's not imminent" | CONFIRMED | C10 (U5, U6); factcheck.md rows 2, 5, 8 |
| 9 | Search Engine Roundtable quotes "focuses on multiple improvements to how our systems understand and rank relevant content" | CONFIRMED (Google's words via SER; SEJ words the focus differently) | C7 (U5); factcheck.md row 35 |
| 10 | Personalized results for users with personalization on | REPORTED (SEJ). Labeled more strictly than research row C7 (CONFIRMED), because the row cites U6 alone for this part | C7 (U6) |
| 11 | SEJ words the focus as "including for longer and more complex questions"; table: SER's Nov 29 column paraphrases it | REPORTED (SEJ; SER column) | C8 (U6); factcheck.md rows 24, 38; U5c URL not recorded |
| 12 | Both outlets quote it as applying to "all locations and languages where Google Search is available" | CONFIRMED | C9 (U5, U6); factcheck.md row 36 |
| 13 | Not live: SER wrote that Google again confirmed the update was "not live and not active" (Nov 24; subtitle, opening, FAQ 1, table, December section); SEJ headline "Ahead Of Rollout" (Nov 24, table); none of the reports read said the rollout had started by Nov 30; the dashboard entry, read Nov 30, is marked "Active" from Nov 24, the pre-announcement day, and gives no rollout date. No conflict: the dashboard and Google's statements both describe an announced update that is not live | CONFIRMED (SER author's report of Google's confirmation, not a spokesperson quote; SEJ headline) | C11 (U1, U5, U6); factcheck.md rows 9, 10, 21, 23, 40, 41; coordinator correction 2026-11-30 (GSC session read of the dashboard) |
| 14 | Customized Gemini model integrated with core ranking, retrieval and quality systems | CONFIRMED | C19 (U11) |
| 15 | Links balance relevance and quality signals with a diverse set of helpful sources | CONFIRMED | C20 (U11) |
| 16 | Attribution page added November 24, 2026 per the changelog | CONFIRMED | C17 (U12); U11 "Last updated 2026-11-24" |
| 17 | Query fan-out ("a wider and more diverse set of helpful links" cut 2026-11-30 for length) | CONFIRMED | C18 (U11) |
| 18 | Indexed and snippet-eligible; no additional requirements | CONFIRMED | C21 (U10) |
| 19 | AI Overview appears when additive to classic Search | CONFIRMED | C22 (U10) |
| 20 | Google-Extended does not impact inclusion or ranking in Google Search | CONFIRMED | C23 (U16) |
| 21 | Search generative AI control covering AI Overviews, AI Mode and "generative AI features in Google Discover"; opted-out site gets no traffic or impressions from these features | CONFIRMED | C26 (U17); factcheck.md row 50 |
| 22 | Blocking Google-Extended does not remove a site from AI Overviews or AI Mode | REPORTED (relevantaudience.com) | C25 (U26) |
| 23 | Search Console AI click data "in the coming weeks", anonymous source, Nov 29 | REPORTED (SER) | C28 (U8) |
| 24 | Member of Google's search team (not named): "super interested in giving more data", "we don't have anything to announce yet", Nov 2, nearly four weeks earlier. FAQ 4 keeps the unquoted paraphrase "nothing to announce yet" | REPORTED (SEJ); earlier statement, not a reply | C28 (U9); factcheck.md rows 17, 53, 54 |
| 25 | SER: Generative AI reports launched with impression data and without click data; SEJ: AI clicks are included in the standard Performance report | REPORTED (SER for the impression-data part, SEJ for the Performance report part) | C30 (U8, U9); factcheck.md row 55 |
| 26 | CUT 2026-11-30 (sentence removed from the body). Was: CMA deadline of December 3, 2026 for AI search metrics, clicks included; no claim that the data arrives on that day | REPORTED (SEJ; SER relays). Compliance timing UNVERIFIED at the primary source | C29 (U9, U8); factcheck.md row 56 |
| 27 | Requirements do not guarantee crawling, indexing or serving (now linked to the AI features page); no Google page says a checklist item raises AI Overview odds | CONFIRMED / research note | G16 (U10); factcheck.md rows 58, 59 |
| 28 | Checklist 1: SEO best practices remain relevant | CONFIRMED | G1 (U10) |
| 29 | Checklist 2: indexed and snippet-eligible | CONFIRMED | G2 (U10) |
| 30 | Checklist 3: robots.txt for Googlebot is the access control; robots.txt is not an index control | CONFIRMED | G3 (U10), G4 (U20) |
| 31 | Checklist 4: structured data true representation | CONFIRMED | G5 (U19) |
| 32 | Checklist 5: nosnippet, data-nosnippet, max-snippet limit the snippet shown in search results (U21); the AI features page lists preview controls among troubleshooting steps for content still appearing in AI features (U10). No claim that the controls cover AI features | CONFIRMED | G6 (U21, U10); factcheck.md row 64 |
| 33 | Checklist 6: content created primarily for people; extensive automation question | CONFIRMED | G7 (U18), G13 (U18) |
| 34 | Checklist 7: original information question | CONFIRMED | G8 (U18) |
| 35 | Checklist 8: self-evident authorship; how content was produced | CONFIRMED | G9 (U18) |
| 36 | Checklist 9: "Keep important information accurate and up to date."; "Avoid changing a page's date unless the content has substantially changed."; helpful content page linked as a second source | CONFIRMED | G11, C32 (U11); C31 (U18) |
| 37 | Checklist 10: Merchant Center and Business Profile up to date | CONFIRMED | G14 (U10) |
| 38 | Dashboard carries pre-announcements, start dates, completion notices | CONFIRMED | C16 (U14) |
| 39 | CTA: free check covers Gemini and Perplexity, no credit card required | VERIFIED: homepage hero "Free check: Gemini and Perplexity." and hero trust row "Free instant check · Results in under a minute · No credit card required", fetched 2026-11-30 (factcheck.md) | factcheck.md rows 71, 72; anchor `#free-audit` id unconfirmed (row 73) |
| 40 | BrandGEO sells AI visibility monitoring | Own business fact | brand-profile.md, business model line |

## Out of scope

| Research item | Reason |
|---|---|
| Q7 What to do after a traffic drop | Google's "Debug traffic drops" page was listed in U13 but not fetched. |
| Q16 Whether the CMA deadline affects sites outside the UK | Not verified in research (CMA primary page not fetched). |
| Q17, C12 to C15 Search Ranking Hub, Submit Feedback, feedback not changing individual URLs, UK indexing appeal from December 17, 2026 | Confirmed, but cut to keep the body under 1,400 words and on the four topics the directive names. Candidate for the rollout-day update (directive item 3). |
| Q20, G10 Page experience and Core Web Vitals | Cut for length; not one of the 10 points. |
| G15 Unique, accurate titles | Cut for length; not one of the 10 points. |
| C5, A13 November update and programmatic templates | NOT FOUND, even as opinion, in the cited source. |
| C24 Google-Extended covers Gemini training and grounding | Confirmed, cut for length; the page states the Search inclusion line (C23) instead. |
| C27 `__usage_ai-training` signal in early 2027 | One secondary source, no Google date. |
| SEJ inference that the rollout could start as early as December 1 (C10 note) | Author's inference, not Google's. |
| The three person entities in research.md section 4 (the SER author, a Google search team member, an SEO consultant) | Not named: the brand profile bans person names in articles and committed files (public repo). Written as "a Google spokesperson" and "a member of Google's search team"; the consultant's post relayed by SER is not mentioned. |
| Section 5 rows A1 to A14, U28 study | For the AiSaasRadar brief, a separate article. |
| U3, U7 Search Engine Land articles | 403, not read; disclosed in the method callout. |
| U29 Google blog post on AI features controls | Older CMA-consultation post, no date shown; not needed. |

## Revision 2026-11-30

By the writer-localizer, on the lead's instructions, from `factcheck.md` ("Corrections needed"; its Counts line ignored), the brand-guardian section of `lessons.md` (2026-11-30, this draft), `brand-profile.md`, and the coordinator's correction of 30 Nov relaying the GSC session's read-only read of the Search Status Dashboard. Only this file was edited.

Brand FAIL 1 (P1 CTA)
- R1. Check before publishing, CTA note. Before: "the writer did not fetch the homepage in this run" (wording from lessons.md). After: homepage hero "Free check: Gemini and Perplexity." and hero trust row "Free instant check · Results in under a minute · No credit card required", fetched 2026-11-30 (factcheck.md). `cta_h`, `cta_p` and the closing callout CTA sentence: unchanged, they say no more than those two lines.
- R2. Claim map row 39. Before: "Homepage wording per lessons.md 2026-11-30 (not fetched in this run)". After: VERIFIED with the two quoted lines, factcheck.md rows 71, 72.

Brand FAIL 2 and the coordinator's status correction (no conflict: announced for December, not live)
- R3. `subtitle`. Before: "... the day its November update finished, and has given no date. What is confirmed, what is reported, and 10 checks taken from Google's own pages." After: "... the day its November update finished. It is scheduled for December 2026 with no start date yet, and Google confirmed to Search Engine Roundtable it was not live. What is confirmed, what is reported, and 10 checks from Google's own pages."
- R4. og stat 2. Before: ("No date", "given for the December update", "Google"). After: ("Dec 2026", "Scheduled release, no start date yet", "Google").
- R5. Body opening. Before: "... on November 24, 2026, the day its November 2026 core update finished rolling out, and as of November 30 it had given no start date." After: "... on November 24, 2026 on its Search Status Dashboard (linked), the day its November update finished. Google says it is scheduled for release in December 2026 with no start date yet, and it confirmed to Search Engine Roundtable that the update was not live." Third sentence: "the 10-point readiness checklist below is built from Google's own pages" > "the 10 checks below come from Google's own pages".
- R6. FAQ 1. Before: "Google says it is scheduled for December 2026 and has given no date. On November 24 a Google spokesperson told Search Engine Roundtable it was not live, while Google's Search Status Dashboard listed it as Active from November 24 when we read it on November 30, 2026. Check the dashboard for the current status." After: "Google pre-announced it on November 24 on its Search Status Dashboard and says it is scheduled for release in December 2026, with no start date yet. On November 24 Search Engine Roundtable reported that Google confirmed it was not live. Google says it publishes rollout start dates on the dashboard, so check it for the current status." (Last sentence from U14, factcheck.md row 70.)
- R7. Status table, "Live now" row. Before: "Live now | Reported, conflicting | Dashboard "Active" (read November 30); Google spokesperson: "not live" (November 24)". After: "Not live on November 24 | Confirmed | Search Engine Roundtable: Google confirmed "not live and not active"; Search Engine Journal: "Ahead Of Rollout" (both November 24)". Confirmed under the page's own definition (two outlets: SER's report, SEJ's headline, factcheck.md rows 9, 21).
- R8. December section, paragraph 1. Before: "Google pre-announced the December 2026 core update on November 24, 2026 and said it is scheduled for December, with no date. Its live status conflicts: Google's dashboard lists it as "Active", while a Google spokesperson said it was not live." After: "Google announced a December 2026 release with no start date, and as of November 30 none of the reports we read said the rollout had started."
- R9. December section, dashboard paragraph. Before: "On November 30, 2026 the Search Status Dashboard listed it as "Active" from November 24, 07:02 PST. On November 24 the spokesperson told Search Engine Roundtable it was "not live and not active". None of the outlets we read reported a rollout start by November 30." After: "Read on November 30, 2026, the Search Status Dashboard entry is marked "Active" from November 24, the pre-announcement day, and gives no rollout date. On November 24 Search Engine Roundtable wrote that Google again confirmed the update was "not live and not active"." (Second sentence is factcheck.md correction 1 word for word.)
- R10. December section, spokesperson paragraph. Before: "The spokesperson told ..." After: "A Google spokesperson told ..." (the earlier mention was removed in R8).
- R11. Status table header. Before: a separate line "Status at a glance, as read on November 30, 2026:" and header "What". After: header "What, as read November 30, 2026" (length).
- R12. Sources row U1 and claim map rows 7, 8, 13: reworded to "pre-announcement entry, no rollout date, not live"; row 13 label Before: "REPORTED, CONFLICTING". After: "CONFIRMED (SER author's report of Google's confirmation; SEJ headline)".
- R13. Check before publishing, status bullet: rewritten for the new subtitle, opening, FAQ 1, table, December section and og stat wording. The publish-day re-check line is kept unchanged.
- Not applied from the coordinator's note: the dashboard quote "This update is scheduled to be released in December 2026". factcheck.md (rows 10, 31) and research.md (row C7) read the dashboard entry on 30 Nov as carrying no description, and record that sentence on Search Engine Journal (U6, row 2). The page therefore attributes the December schedule to Google via the two outlets and the pre-announcement itself to the dashboard. The incident id is not used on the page. Open for the lead: one read must be confirmed on the dashboard before publishing.

Brand FAIL 3
- R14. Checklist intro. Before: "and Google says meeting its requirements does not guarantee a page is crawled, indexed or served." After: "and Google's AI features page (linked to https://developers.google.com/search/docs/appearance/ai-features) says meeting its requirements does not guarantee a page is crawled, indexed or served."

Fact corrections (factcheck.md)
- R15. (1) Body, FAQ 1 and table: see R6, R7, R9. "Not live and not active" is now the SER author's report that Google confirmed it, not a spokesperson quote.
- R16. (2) Body. Before: "and it alone quotes "especially for longer and more complex questions" (both reported, November 24)." After: "and it words the focus as "including for longer and more complex questions" (both reported, November 24)." Table. Before: "Search Engine Journal alone". After: "Search Engine Journal; Search Engine Roundtable's November 29 column paraphrases it".
- R17. (3) Before: "Both outlets quote Google saying the update "focuses on multiple improvements to how our systems understand and rank relevant content" and "applies to all locations and languages where Google Search is available" (confirmed)." After: "Search Engine Roundtable quotes Google saying the update "focuses on multiple improvements to how our systems understand and rank relevant content", and both outlets quote it as applying to "all locations and languages where Google Search is available" (confirmed)."
- R18. (4) Before: "saying Google is "super interested in giving more data" but has "nothing to announce yet", nearly four weeks before that report." After: "saying Google is "super interested in giving more data" but "we don't have anything to announce yet", nearly four weeks before that report." Speaker stays "a member of Google's search team", unnamed. FAQ 4 unquoted paraphrase unchanged.
- R19. (5) Before: "Both outlets say the Generative AI report shows impressions, while AI clicks sit in the standard Performance report (reported)." After: "Search Engine Roundtable says the Generative AI reports launched with impression data and without click data; Search Engine Journal adds that AI clicks are included in the standard Performance report (reported)." Deviation from the factcheck After: "with impression data only" became "with impression data and without click data", because "only" is on the profile's superlatives list and the lead's scan requires 0 hits.
- R20. (6) Checklist 5. Before: "nosnippet, data-nosnippet and max-snippet limit what Google shows, AI features included (snippet guide)." After: "nosnippet, data-nosnippet and max-snippet limit the snippet Google shows for a page in search results (snippet guide). Google's AI features page lists preview controls among its troubleshooting steps for content still appearing in AI features." Words as in factcheck.md; "AI features page" carries a link to U10. Claim map row 32 updated.
- R21. (7) Before: "AI Overviews, AI Mode and Discover AI features". After: "AI Overviews, AI Mode and generative AI features in Google Discover". Claim map row 21 updated.
- R22. (9) CMA sentence keeps "a ... deadline of December 3, 2026", labeled reported; no text says the data arrives on December 3. Parenthesis Before: "(reported; we did not read the CMA's page)". After: "(reported; CMA page not read)". Claim map row 26 notes the timing is UNVERIFIED at the primary source.

Correction 8
- R23. Check before publishing: new bullet to confirm `id="free-audit"` in the live homepage source, with the factcheck fallback (hero button anchor or `#contact`).

Length cuts (body was over 1,400 visible words by a full hand count before these cuts)
- R24. Method callout. Before: "We read these sources on November 30, 2026: Google's own pages, its Search Status Dashboard, and reports from Search Engine Journal, Search Engine Roundtable and two other SEO sites. Two Search Engine Land articles refused access and were not read. ... and it cannot tell you how the December update will affect your site." After: "On November 30, 2026 we read Google's own pages, its Search Status Dashboard, Search Engine Journal, Search Engine Roundtable and two other SEO sites. Two Search Engine Land articles refused access. ... and cannot predict the December update's effect on your site."
- R25. November section. Before: "It was a Google core update that started on November 10, 2026 and was complete on November 24, 2026, a span of 13 days and 20 hours on the Search Status Dashboard summary." After: "It was a Google core update that ran from November 10 to November 24, 2026, lasting 13 days and 20 hours per the Search Status Dashboard summary."
- R26. November section. Before: "Google's own description is reported. The blog seo-kreativ.de says Google called it a regular update meant to surface relevant, satisfying content, with no specific sites targeted; the dashboard entry we read shows no description." After: "Google's own description is reported: seo-kreativ.de says Google called it a regular update to surface relevant, satisfying content, targeting no specific sites." Claim map row 5 marked removed.
- R27. Links paragraph (first sentence was about 57 words). Before: one sentence with the Gemini quote, the link-balance quote and the attribution page note, then "... which Google calls query fan-out, and the AI features page says the features can display "a wider and more diverse set of helpful links"." After: three sentences: the Gemini quote with "(confirmed, Google's attribution page, added November 24, 2026 per the changelog)"; "The links shown balance ... "a diverse set of helpful sources"."; "The model may "run one or more related searches", which Google calls query fan-out." Claim map row 17 updated.
- R28. Eligibility paragraph. Before: "additive to classic Search, and not otherwise (confirmed, ...". After: "additive to classic Search (confirmed, ...".
- R29. Google-Extended paragraph. Before: "... from AI Overviews or AI Mode; we did not find that line on a Google page (reported)." After: "... from AI Overviews or AI Mode (reported)." The label definition and FAQ 3 still say it is not on a Google page.
- R30. Status table: row "Personalized results | Reported | Search Engine Journal" removed (the body keeps it, labeled reported).
- R31. Personalization sentence: "users who have personalization on" > "users with personalization on".
- R32. Checklist 9 source note. Before: "(attribution page; Google's helpful content page makes the same point)". After: "(attribution page; helpful content page)", both linked.

Header
- R33. Word count line. Before: "Body: about 1,380 words (hand count ...)". After: 1,356 visible words by hand, Python not run in this revision.
- R34. Sources table: U6 row reworded with the quoted schedule, headline and focus wording; new row U5c for the SER 29 Nov column (URL not recorded, UNVERIFIED), with a Check before publishing bullet to add its URL or cut the table mention.

## Revision 2026-11-30, lead (content session)
- Credential line (qa-checklist line 16c; Founder 30 Nov, "2 da": author "BrandGEO Research" with a credential line from the site's own facts): added to the method callout, "Written by BrandGEO Research, the research desk of BrandGEO, which checks what ChatGPT, Gemini, Claude, Perplexity, Grok and Google's AI answers say when buyers ask for a recommendation." Source: BrandGEO's own description, what-is-brandgeo.html meta description (read 2026-11-30).
- Cut "Two Search Engine Land articles refused access." (method detail, kept in research.md) to stay under 1,400 words.
- Cut the CMA 3 December deadline sentence (single source, Search Engine Journal; qa-checklist line 16b asks a second independent source for any figure or date claim of this kind; CMA page not read).

## Revision 2026-11-30, lead (content session), QA 14:22 fixes
- QA 14:22 line 16a FAIL: the H2 "What should a site check before the December update?" now opens with the answer, naming the main checks from the list (indexed, snippet-eligible, open to Googlebot, structured data matching visible text, current facts and dates), then the list.
- QA 14:22 line 16b FAIL: the status table cell now links Search Engine Roundtable's November 29 column, https://www.seroundtable.com/google-search-ranking-volatility-calm-before-the-storm-42638.html (found and read by the qa-linter 2026-11-30, supports the paraphrase). Source U5c now has its URL.
- One-week wait: now cites Google's core updates page, https://developers.google.com/search/updates/core-updates ("We recommend waiting at least a full week after a core update completes before analyzing your site in Search Console", qa-linter 2026-11-30), with SEJ as the second source. Claim map row 6 is updated to CONFIRMED.
- Credential line (16c watch): "research desk" > "research publication", the site's own wording.
- Cut "We re-checked the December update's status on the publish day." It is true only after the 3 Dec dashboard re-check, and the cut keeps the body under 1,400 words. If the publish-day re-check runs, the status table dates carry it.
- Claim map row 26 is marked CUT (the CMA sentence was removed in the earlier 2026-11-30 revision).
- Word cap: the new answer sentence and the following sentence were tightened ("Each point below comes from a Google page; none we read says") to keep the body under 1,400 words.

## Revision 2026-11-30, lead (content session), Founder fact: free check is Gemini only
- Founder fact, 30 Nov 2026, relayed by the hub: "Doar gemini", the free check covers Gemini only (the homepage Free plan card says "Gemini visibility"; the hero line "Free check: Gemini and Perplexity." is wrong). cta_h "How do Gemini and Perplexity answer about you?" > "How does Gemini answer about you?"; cta_p and the closing callout now say the free check covers how Gemini answers. "No credit card required" is kept.
- Credential line (QA 14:50 watch: "research publication" is not on the site): "Written by BrandGEO Research, the research publication of BrandGEO, which checks what" > "Written by BrandGEO Research. BrandGEO checks what". The rest is verbatim from the what-is-brandgeo.html meta description.
- Housekeeping in "Check before publishing": the re-check bullet, the CMA bullet, the U5c bullet and the P1 bullet now match the current text.
