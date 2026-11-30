# Draft: Seven Questions to Ask Before You Fund AI Visibility Work in 2027, Whatever You Choose

- Queue key: `draft-fund-questions`
- Publish on: 2026-12-07 (queue row `ready from 2026-12-07`)
- Type: practical guide, no new data
- Written on 2026-11-13 by the laptop content session (lot 1, December), second-verified
  the same day (`CST Ops\_runs\2026-11-13_lot1_verif_brandgeo.md`), corrected and converted
  to this format on the desktop on 2026-11-13. Body: about 792 words, shorter than the
  research series by design (a How To planning series).
- Revised on 2026-11-30 by content-specialist-session (writer-localizer) after the freshness
  check `_content-specialist\freshness\getbrandgeo-2026-11-30.md` and the lead's rulings
  (cross-project mention removed, free-plan detail replaced). Every change is listed under
  "Revision 2026-11-30" below the entry.
- Slug and date: the routine replaces every `bg-NNN` and `BG-NNN` with the next slug and
  sets `date` and `date_label` to the publish day. Nothing else is to be rewritten.

## Sources, read 2026-11-13

| # | URL | Used for |
|---|---|---|
| 1 | https://getbrandgeo.com/bg-084.html | Budget case: indicators are not revenue numbers. Re-read 2026-11-30 (freshness E8): "None of these three is a revenue number, and the pitch should say so directly" |
| 2 | https://getbrandgeo.com/bg-015.html | Direction over repeated runs. Re-read 2026-11-30 (E8) |
| 3 | https://developers.google.com/search/docs/appearance/ai-features | No special optimization for Google's AI features. Re-read 2026-11-30 (E1) |
| 4 | https://getbrandgeo.com/ | Re-read 2026-11-30 (freshness E3): "Free check: Gemini and Perplexity.", "No credit card required". SUPERSEDED 2026-11-30: the free check covers Gemini only (Founder "Doar gemini"; Free plan card "Gemini visibility"); only "No credit card required" is still used from the hero. Used for the free check wording in the body, faq 3 and the CTA. The 2026-11-13 free-plan detail is no longer used |

## Check before publishing

`curl -s -o /dev/null -L -A 'Mozilla/5.0 BrandGEO-source-check' -w '%{http_code}' <url>`
for each external source: https://developers.google.com/search/docs/appearance/ai-features. All returned 200 on 2026-11-13.
It and https://getbrandgeo.com/ returned content to the freshness check on 2026-11-30 (HTTP code not recorded there); run the curl above on publish day.
Every internal link (`/bg-NNN.html`) points to a page that exists in brandgeo/web on 2026-11-13, re-checked 2026-11-30 (freshness E8).

## Entry

```python
ARTICLES_DAILY.append(dict(
    slug="bg-NNN", bid="BG-NNN", date="2026-12-07", date_label="December 7, 2026", read=4,
    tags=['How To', 'Planning', 'Buying Guide'],
    title='Seven Questions to Ask Before You Fund AI Visibility Work in 2027, Whatever You Choose',
    h1='Seven Questions Before You Fund <em>AI Visibility</em> in 2027',
    h1_plain='Seven Questions Before You Fund AI Visibility in 2027',
    seo_title='Seven Questions Before You Fund AI Visibility',
    subtitle='Do it by hand, hire someone, or use a tool. These seven questions work for any of the three, and they help you see what you are really buying.',
    meta_desc='Do it by hand, hire someone or use a tool: seven questions that show what you buy with AI visibility work in 2027, from what is counted to bad results.',
    og_desc='What is counted, which engines, how many runs, can you see the answers, accuracy, promises, follow-through: seven questions for any AI visibility option.',
    ld_desc="BrandGEO planning guide with seven questions to ask before funding AI visibility work in 2027, whichever option is chosen, with a disclosure of BrandGEO's own commercial interest.",
    keywords='questions to ask ai visibility tool, choose ai visibility service, geo agency questions, ai brand monitoring buying guide, fund ai visibility 2027, ai visibility vendor checklist',
    about=['AI Visibility', 'Buying Guide', 'Budget Planning'],
    findings=[('7', 'questions that work for doing it by hand, hiring help or using a tool'),
              ('3 columns', 'to take into the planning meeting: by hand, hire help, use a tool'),
              ('Not stated', 'the answer to write where no one knows yet; the gaps are the useful part'),
              ('No secret switch', 'Google says its own AI features need no special optimization beyond indexing and snippet eligibility')],
    faq=[('What should I ask before paying for AI visibility work?',
          'What exactly is counted, which engines and who chose them, how many times each question is run, whether you can see the actual answers, whether accuracy is checked, what is promised in words, and what you will do if the results come back bad.'),
         ('Can anyone guarantee a position in AI answers?',
          "Be careful with promises of position, share or revenue. For Google's own AI features, Google says no special optimization is needed beyond being indexed and eligible to show with a snippet, which is a fair reminder that no one can honestly promise a secret switch."),
         ('Does BrandGEO answer these questions about itself?',
          'Partly: our free plan covers Gemini visibility. Ask to see the answers behind any score, ours included.')],
    related=[('/bg-084.html', 'BG-084', 'A Board-Ready Case for a GEO Budget When There Is No ROI Metric to Show',
              'Making the budget case once you have chosen.'),
             ('/bg-015.html', 'BG-015', 'Beyond "Are We Mentioned?": The AI Visibility KPIs That Actually Matter',
              'The measures worth asking about.'),
             ('/bg-081.html', 'BG-081', 'A 10-Minute Way to Check If Your Competitors Outrank You in AI Answers',
              'A check you can run by hand before you buy.')],
    cta_h='Try it before you decide',
    cta_p='Run the free Gemini check on your own domain. No credit card required.',
    og=dict(
        fname="og-bg-NNN.png",
        kicker="BG-NNN · How To",
        lines=[[('Seven Questions', 'w')], [('Before You ', 'w'), ('Fund It', 'g')]],
        sub=['For doing it by hand, hiring help,', 'or buying a tool, ours included.'],
        stats=[('7', 'questions for any option', 'BG-NNN'),
               ('3', 'columns for the planning meeting', 'BG-NNN'),
               ('Not stated', 'the honest answer where no one knows', 'BG-NNN'),
               ('0', 'special requirements, per Google', 'Google')],
        footer='Ask Before You Sign',
    ),
    body="""  <p>Before you fund AI visibility work in 2027, whether by hand, with hired help or with a tool, ask seven questions: what exactly is counted, which engines and who chose them, how many times each question is run, and whether you can see the actual answers. Then ask whether accuracy is checked as well as mentions, what is promised in words, and what you will do differently if the results come back bad.</p>

  <p>Full disclosure up front: we make BrandGEO, an AI visibility product, so we have a commercial interest in your choice. So this guide is written to be useful if you decide to do the work by hand, hire a person or agency, or buy a tool, ours or someone else's. It does not mention any price, because the right amount depends on your situation and we would not guess it.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li>Google's documentation says no special optimization is needed to appear in its AI features beyond being indexed and eligible to show with a snippet. For Google's own AI features, that is a useful test for any service that claims a special way in. Read on 30 November 2026.</li>
      <li>BrandGEO's earlier articles argue that AI visibility is measured as direction over repeated runs, not as a single score (<a href="/bg-015.html">BG-015</a>), and that a budget case should say plainly that the indicators are not revenue numbers (<a href="/bg-084.html">BG-084</a>).</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue.</p>
  </div>

  <h2>1. What exactly is being counted?</h2>

  <p>Ask for the unit: a question asked, an answer collected, an engine covered, a report delivered. Two offers that look similar can count different things, and the cheaper-looking one may count something you do not need. Write the unit next to each option before you compare anything else.</p>

  <h2>2. Which engines, and who chose them?</h2>

  <p>Your buyers may use one assistant far more than another. Ask which engines are covered, how the list is updated when a new one matters, and whether you can add one. If the answer is "all of them", ask which ones, by name.</p>

  <h2>3. How many times is each question run?</h2>

  <p>Answers vary from run to run. A service that runs each question once and reports a position is reporting a snapshot. Ask what is done about the variation: repeated runs, a stated range, or nothing. This affects how far you can trust any dashboard.</p>

  <h2>4. Can you see the actual answers?</h2>

  <p>If all you get is a score, you cannot check it, and you cannot find the wrong statement that needs fixing. Ask whether the full text of each answer is available, with date and engine. If you are doing it by hand, this is the log you are keeping anyway.</p>

  <h2>5. What does it say about accuracy, not just mentions?</h2>

  <p>Being named is one thing. Being described correctly is another. Ask whether the work includes checking what is said about you against what is true, and what happens when something is wrong: who tells you, and who fixes the page.</p>

  <h2>6. What does it promise, in words?</h2>

  <p>Read the sentence about outcomes. Be careful with promises of position, share or revenue. Given how AI answers behave, a defensible promise sounds like "we will measure and report on these questions at this interval and tell you what is wrong". Google's statement covers its own features, and it is a fair reminder that no one can honestly promise a secret switch.</p>

  <h2>7. What will you do differently if the answer comes back bad?</h2>

  <p>This one is for you, not the seller. If the results show you are rarely named, or described incorrectly, do you have someone who will update the pages and re-run the questions? A report that is not acted on is an expensive one. If you do not have that person, the budget line should include their time before it includes any tool.</p>

  <h2>The same questions, asked of us</h2>

  <p>Our free plan covers Gemini visibility, which answers question 2 for that plan. Question 4 applies to us as much as to anyone: ask to see the answers behind any score, ours included.</p>

  <h2>Using the questions</h2>

  <p>Take three columns into your planning meeting: do it by hand, hire help, use a tool. Fill in the seven rows for each, with "not stated" where the answer is not known. The gaps are the useful part: they show what you would have to find out before signing anything.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>Put three options side by side, by hand, hire help, use a tool, and answer the same seven questions for each, writing not stated where no one knows. Fund the person who will act on bad results before you fund any tool.</p>
  </div>""",
))
```

## Revision 2026-11-30

Basis: freshness check `C:\Users\const\Constantin Daniel Goane\_content-specialist\freshness\getbrandgeo-2026-11-30.md` (section 2026-12-07, fixes 1 to 11) and the lead's rulings of 2026-11-30 for draft 7. `title`, `date` and `date_label` are unchanged by ruling; the freshness proposal for a new `title` (53 characters, over 49) is not applied. Isolation note: the name of the other project removed in change 2 is written here as [other project], so this file does not name it either; the full original sentence is in the read-only repo draft `BrandGEO\docs\growth\content\article-queue\drafts\2026-12-07-draft-fund-questions.md`.

1. Added after h1_plain: (none) > `seo_title='Seven Questions Before You Fund AI Visibility'` (45 characters). Reason: hub rule of 30 Nov, seo_title required, at most 49; value from freshness fix 1.
2. Body intro: "we make BrandGEO, an AI visibility product, and it comes from the same team that runs [other project]. [Other project] also sells a one-off pack of AI visibility tests that BrandGEO runs, so we have a commercial interest in your choice." > "we make BrandGEO, an AI visibility product, so we have a commercial interest in your choice." Reason: lead ruling and freshness fix 3, a BrandGEO article may not name another project of ours (QA line 11). The disclosure of BrandGEO's own commercial interest stays, so ld_desc still holds.
3. Sources table, row 5 (the other project's plans page, read 2026-11-13) > deleted; its URL removed from "Check before publishing". Reason: lead ruling and freshness fix 3.
4. Body ("The same questions, asked of us"): "Our homepage answers part of them for our free plan: one project, five buyer prompts, Gemini visibility, a monthly refresh and a baseline score. That settles question 2 for that plan, and question 4 applies to us as much as to anyone" > "Our homepage says the free check covers Gemini and Perplexity, which answers question 2 for that check. Question 4 applies to us as much as to anyone". Reason: lead ruling and freshness fix 4; the free-plan detail was not confirmed on 30 Nov (E3), and blogs name no plan (profile P2).
5. faq 3 answer: "Partly, on its homepage: the free plan covers one project, five buyer prompts and Gemini visibility, refreshed monthly, with a baseline score. Ask to see the answers behind any score, ours included." > "Partly: our homepage says the free check covers Gemini and Perplexity. Ask to see the answers behind any score, ours included." Reason: lead ruling and freshness fix 5.
6. Sources table, row 4: "Free plan: 1 project, 5 buyer prompts, Gemini visibility, monthly refresh, baseline score (read 2026-11-13)" > the 30 Nov homepage lines. Reason: follows changes 4 and 5.
7. Body (question 2): "Your buyers may use one assistant far more than another, and that can differ by market and by age." > "Your buyers may use one assistant far more than another." Reason: lead ruling and freshness fix 6, unsupported clause.
8. Body (question 3): "This matters more than any dashboard design." > "This affects how far you can trust any dashboard." Reason: lead ruling (soften to a claim with no comparison) and freshness fix 7.
9. Body (question 7): "A report nobody acts on is the most expensive kind." > "A report that is not acted on is an expensive one." Reason: freshness fix 8, "nobody" and "most".
10. Body h2 (question 5): "What does it say about accuracy, not only mentions?" > "What does it say about accuracy, not just mentions?" Reason: freshness fix 9, "only".
11. Body (question 7): "If the first set of results shows you are rarely named" > "If the results show you are rarely named". Reason: freshness fix 10, "first".
12. cta_p: "If you want to see what a first set of results looks like for your own domain before you choose, the free audit costs nothing and needs no card." > "Run the free check on your own domain (Gemini and Perplexity). No credit card required." Reason: lead ruling (exact cta_p for every draft), which supersedes the freshness fix 10 cta_p; homepage E3. cta_h "Try it before you decide" kept: it promises no more than the check.
13. Body callout, bullet 1: "Read on 13 November 2026." > "Read on 30 November 2026." Reason: freshness fix 11, the Google line was re-read on 30 Nov (E1); allowed under QA line 15 as a re-read source date.
14. Body intro: "Full disclosure first:" > "Full disclosure up front:". Reason: lead ruling, superlative scan ("first"); hit not listed in the freshness file.
15. findings, 3rd row: "where nobody knows yet" > "where no one knows yet"; og stats, 3rd row: "the honest answer where nobody knows" > "the honest answer where no one knows"; short version callout: "writing not stated where nobody knows" > "writing not stated where no one knows". Reason: lead ruling, superlative scan ("nobody"); hits not listed in the freshness file.
16. related, bg-081 hook: "A check you can run by hand first." > "A check you can run by hand before you buy." Reason: lead ruling, superlative scan ("first"); hit not listed in the freshness file.

Superlative scan after the fixes (first, only, most, never, nobody, always, every, leading, unmatched, #1; whole words, case-insensitive): 0 hits inside the python block, by Grep (ripgrep), not by Python (no Python tool in this run). Banned words (manifest and routine union) and the 8 banned vendor names: 0 hits in the whole file. Name of the other project: 0 hits in the whole file. Dash scan (U+2012 to U+2015, U+2212, and the two HTML dash entities): 0 hits, with a positive control. seo_title length checked by regex. ast.parse: NOT RUN (no Python tool); quotes were checked by reading.
Watch: after change 2 the intro reads "...interest in your choice. So this guide is written..."; the second "So" was left as it was (no change beyond the ruling).
Not changed: title (86 characters, over the QA line 7 limit of 60; kept by lead ruling, page_title() uses seo_title), body word count about 792 (about 45 words removed), read=4, related titles.

## Revision 2026-11-30, lead (content session)
- meta_desc (187 to 151 characters, QA line 7): Do it by hand, hire someone or use a tool: seven questions that show what you are really buying with AI visibility work in 2027, from what is counted to what happens when results are bad. > Do it by hand, hire someone or use a tool: seven questions that show what you buy with AI visibility work in 2027, from what is counted to bad results.
- og_desc (166 to 153 characters, QA line 7): What is counted, which engines, how many runs, can you see the answers, accuracy, promises, and your own follow-through: seven questions for any AI visibility option. > What is counted, which engines, how many runs, can you see the answers, accuracy, promises, follow-through: seven questions for any AI visibility option.

## Revision 2026-11-30, QA fixes

Basis: `qa.md` run 2026-11-30 14:21 UTC, line 4 FAIL. Line 16 is recorded as not applicable (draft written before 30 Nov, `qa-checklist.md` line 16); no H2 restructured and no external link added.

1. Body, new opening paragraph (QA line 4, answer first), placed before the disclosure paragraph: (none; body opened with "Full disclosure up front: we make BrandGEO, an AI visibility product, ...") > "<p>Before you fund AI visibility work in 2027, whether by hand, with hired help or with a tool, ask seven questions: what exactly is counted, which engines and who chose them, how many times each question is run, and whether you can see the actual answers. Then ask whether accuracy is checked as well as mentions, what is promised in words, and what you will do differently if the results come back bad.</p>" Built from the seven question H2s and faq 1; no new fact. The disclosure paragraph stays unchanged as the second paragraph.

## Revision 2026-11-30, lead (content session), Founder fact: free check is Gemini only
- cta_p: "Run the free check on your own domain (Gemini and Perplexity). No credit card required." > "Run the free Gemini check on your own domain. No credit card required." Source: Founder, 30 Nov 2026, relayed by the hub: "Doar gemini" (the free check covers Gemini only); the homepage Free plan card says "Gemini visibility"; the hero line "Free check: Gemini and Perplexity." is wrong and has its own fix packet.
- faq 3 answer: "Partly: our homepage says the free check covers Gemini and Perplexity." > "Partly: our free plan covers Gemini visibility." Same source.
- Body ("The same questions, asked of us"): "Our homepage says the free check covers Gemini and Perplexity, which answers question 2 for that check." > "Our free plan covers Gemini visibility, which answers question 2 for that plan." Same source.
