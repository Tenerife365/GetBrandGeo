# Draft: How to Keep a Before-and-After Log of AI Answers You Can Trust in January

- Queue key: `draft-answers-log`
- Publish on: 2026-12-05 (queue row `ready from 2026-12-05`)
- Type: practical guide, no new data
- Written on 2026-11-13 by the laptop content session (lot 1, December), second-verified
  the same day (`CST Ops\_runs\2026-11-13_lot1_verif_brandgeo.md`), corrected and converted
  to this format on the desktop on 2026-11-13. Body: about 666 words, shorter than the
  research series by design (a How To planning series).
- Revised on 2026-11-30 by content-specialist-session (writer-localizer) after the freshness
  check `_content-specialist\freshness\getbrandgeo-2026-11-30.md`. Every change is listed
  under "Revision 2026-11-30" below the entry.
- Slug and date: the routine replaces every `bg-NNN` and `BG-NNN` with the next slug and
  sets `date` and `date_label` to the publish day. Nothing else is to be rewritten.

## Sources, read 2026-11-13

| # | URL | Used for |
|---|---|---|
| 1 | https://getbrandgeo.com/bg-015.html | Consistency across engines and over time as a KPI. Re-read 2026-11-30 (freshness E8): table rows "Cross-engine consistency", "Consistency over time" |
| 2 | https://getbrandgeo.com/bg-119.html | States date, engines, model names and limits. Re-read 2026-11-30 (E8): "all collected on November 6, 2026"; model names listed; "This is one day of answers." |
| 3 | https://getbrandgeo.com/ | Added 2026-11-30 (freshness E3): CTA wording, "Free check: Gemini and Perplexity.", "No credit card required". SUPERSEDED 2026-11-30: the free check covers Gemini only (Founder "Doar gemini"; Free plan card "Gemini visibility"); only "No credit card required" is still used from the hero |

## Check before publishing

None needed beyond the routine's own validation: every source is a page on getbrandgeo.com.
Every internal link (`/bg-NNN.html`) points to a page that exists in brandgeo/web on 2026-11-13, re-checked 2026-11-30 (freshness E8).

## Entry

```python
ARTICLES_DAILY.append(dict(
    slug="bg-NNN", bid="BG-NNN", date="2026-12-05", date_label="December 5, 2026", read=3,
    tags=['How To', 'Measurement', 'AI Answers'],
    title='How to Keep a Before-and-After Log of AI Answers You Can Trust in January',
    h1='Keeping a Before-and-After Log of <em>AI Answers</em>',
    h1_plain='Keeping a Before-and-After Log of AI Answers',
    seo_title='Keeping a Before-and-After Log of AI Answers',
    subtitle='A good comparison needs notes written on the day. This is a simple log layout for AI answers, with the fields that make a December reading comparable to a January one.',
    meta_desc='A before-and-after comparison of AI answers needs a written before. The fields to log for each answer, the rules that keep it honest, how to read it.',
    og_desc='Nine fields per answer and four rules: a simple log that lets you say what an engine said in December and whether it changed by January.',
    ld_desc='BrandGEO guide to keeping a before-and-after log of AI answers: nine fields per answer, four rules for an honest comparison, and how to read December against January.',
    keywords='track ai answers over time, ai answers log template, before and after ai visibility, record chatgpt answers, ai visibility baseline spreadsheet, compare ai answers january',
    about=['AI Visibility', 'Measurement', 'Baseline'],
    findings=[('9', 'fields per answer, from date and model name to the claims made about you'),
              ('4', 'rules that keep the comparison honest'),
              ('1 row', 'per answer, with each run of the same question on its own row'),
              ('0 software', 'needed: a shared spreadsheet is a legitimate method')],
    faq=[('What should I record when I save an AI answer?',
          'The date and time, the engine and model name, the exact question, whether it was a fresh conversation, the full answer as text, whether you were named, each claim about you marked correct or not, the sources shown, and what you changed on your site before the run.'),
         ('Why run the same question more than once?',
          'Answers vary, so two or three runs on the same day are worth more than one. Record each as its own row.'),
         ('Can I quote a rate from a small log?',
          'No. A handful of questions on a handful of engines will not give a rate you can quote. It gives a documented story about specific questions, which is enough to decide what to fix next.')],
    related=[('/bg-015.html', 'BG-015', 'Beyond "Are We Mentioned?": The AI Visibility KPIs That Actually Matter',
              'Consistency over time as a measure.'),
             ('/bg-119.html', 'BG-119', 'AI Visibility in Austin: Three Engines Agree on Home Builders, Not on Lawyers',
              'How a published study states its date, engines and models.'),
             ('/bg-103.html', 'BG-103', 'How to Check Whether ChatGPT, Gemini and Claude Describe Your Brand Accurately',
              'Marking each claim right or wrong.')],
    cta_h='Fill in your baseline rows',
    cta_p='Run the free Gemini check on your own domain. No credit card required.',
    og=dict(
        fname="og-bg-NNN.png",
        kicker="BG-NNN · How To",
        lines=[[('Before and After', 'w')], [('Keep the ', 'w'), ('Log', 'g')]],
        sub=['The fields to write down for each', 'AI answer, and how to read them later.'],
        stats=[('9', 'fields per answer', 'BG-NNN'),
               ('4', 'rules for an honest log', 'BG-NNN'),
               ('1', 'row per answer, per run', 'BG-NNN'),
               ('0', 'software needed', 'BG-NNN')],
        footer='Write the Before Down',
    ),
    body="""  <p>To compare AI answers from December with January, keep a log with one row per answer and the same nine fields each time: date and time, engine and model name, the exact question, fresh conversation or not, the full answer as text, named or not, claims about you, sources shown, and notes on what you changed. Keep it honest with four rules: the same questions each time, more than one run per question, a separate change log with dates, and no cleaning up of the past.</p>

  <p>A common reason a before-and-after comparison fails is that the "before" was not written down properly. Someone asked an assistant a few questions in December, remembered the gist, and in January cannot say whether the answer changed. A log fixes that. It does not need software. It needs the same few fields filled in each time.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li><a href="/bg-015.html">BrandGEO's KPI article</a> points to consistency across engines and over time as a measure in its own right, which depends on each run being recorded the same way. Read on 30 November 2026.</li>
      <li><a href="/bg-119.html">BG-119</a> states the date, the engines and the model names used, and what the method cannot show. This log copies that habit at small scale.</li>
    </ul>
    <p>It is a planning guide built from public documentation and our earlier articles, with no new data of its own. It promises no position, traffic or revenue.</p>
  </div>

  <h2>The fields</h2>

  <p>One row per answer. Keep these columns:</p>

  <ul>
  <li><strong>Date and time.</strong> Answers change, so the day matters.</li>
  <li><strong>Engine and model name.</strong> If the product shows a model name, copy it. If it does not, write that it did not.</li>
  <li><strong>The exact question.</strong> Paste it. Do not paraphrase, because a reworded question is a different test.</li>
  <li><strong>Fresh conversation or not.</strong> Earlier turns in a chat shape later answers. Use a new conversation for each test, and note it.</li>
  <li><strong>The full answer, as text.</strong> Not a screenshot alone, because you will want to search it later. A screenshot as a backup is fine.</li>
  <li><strong>Named or not.</strong> Yes, no, or mentioned just in passing.</li>
  <li><strong>Claims about you.</strong> Each factual statement on its own line, marked correct, out of date, invented, or cannot tell.</li>
  <li><strong>Sources shown.</strong> If the engine lists links, record which, and whether any are your own pages.</li>
  <li><strong>Notes.</strong> What you changed on your site before this run, and when.</li>
  </ul>

  <h2>Rules that keep the log honest</h2>

  <p><strong>Same questions each time.</strong> Add new questions in a separate section so you do not mix them into the comparison set.</p>

  <p><strong>More than one run per question.</strong> Answers vary, so two or three runs on the same day are worth more than one. Record each as its own row.</p>

  <p><strong>Write the change log separately.</strong> Keep a second sheet listing each site change with its date: page rewritten, policy corrected, listing updated. That sheet is what lets you say "after X, the answer on date Y was Z", which is a claim you can defend, instead of "X worked", which you cannot.</p>

  <p><strong>Do not clean up the past.</strong> If a December answer was wrong and you are embarrassed, keep it. The wrong answer is the baseline.</p>

  <h2>How to read it in January</h2>

  <p>Put the December and January rows for the same question next to each other. Ask three things: did the engine name you, did it say true things, and did it point at your own pages. Where the answer changed and you changed a page, note the sequence. Where the answer changed and you changed nothing, note that too: it is a reminder that the answers move on their own.</p>

  <p>Resist the urge to count. A handful of questions on a handful of engines will not give a rate you can quote. What it gives you is a documented story about specific questions, and that is enough to decide what to fix next.</p>

  <h2>When a log is not enough</h2>

  <p>If your question list grows beyond what you can run by hand, or you need many runs to see a pattern, a tool starts to make sense. Until then, a shared spreadsheet is a legitimate method, and a good one to start from because it forces you to decide what you are measuring.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>One row per answer, the same fields each time, the same questions each time, more than one run per question, a separate sheet of site changes with dates, and no tidying of the past. In January, put the rows side by side.</p>
  </div>""",
))
```

## Revision 2026-11-30

Basis: freshness check `C:\Users\const\Constantin Daniel Goane\_content-specialist\freshness\getbrandgeo-2026-11-30.md` (section 2026-12-05, fixes 1 to 7) and the lead's rulings of 2026-11-30. `title`, `date` and `date_label` are unchanged by ruling.

1. Added after h1_plain: (none) > `seo_title='Keeping a Before-and-After Log of AI Answers'` (44 characters). Reason: hub rule of 30 Nov, seo_title required, at most 49. By lead ruling, the title the freshness file proposes (fix 2, 44 characters, within 49) is used as the seo_title, in place of its fix 1 value "How to Keep a Before-and-After Log of AI Answers".
2. Body intro: "The most common reason a before-and-after comparison fails" > "A common reason a before-and-after comparison fails". Reason: freshness fix 3, "most".
3. Body (fields list): "mentioned only in passing" > "mentioned just in passing". Reason: freshness fix 4, "only".
4. "every time" > "each time" in 4 places: body intro ("filled in every time"), rules ("Same questions every time"), short version ("the same fields every time", "the same questions every time"). Reason: freshness fix 5, "every".
5. Body (rules): "listing every site change" > "listing each site change". Reason: freshness fix 5.
6. cta_h: "Fill in your first rows" > "Fill in your baseline rows". Reason: freshness fix 6, "first".
7. cta_p: "Run the free audit on your own domain for a first look at what AI engines say about you, and log it as your December baseline. No card needed." > "Run the free check on your own domain (Gemini and Perplexity). No credit card required." Reason: lead ruling (exact cta_p for every draft), which supersedes the freshness fix 6 cta_p; homepage E3.
8. Body callout, bullet 1: "Read on 13 November 2026." > "Read on 30 November 2026." Reason: freshness fix 7, bg-015 re-read on 30 Nov (E8); allowed under QA line 15. The freshness file says "both bullets", but bullet 2 (BG-119) carries no read date in the original, so none was added there.
9. meta_desc: "fails when the before was never written down. The fields to log for every answer" > "fails when the before was not written down. The fields to log for each answer". Reason: lead ruling, superlative scan ("never", "every"); hits not listed in the freshness file.
10. og sub, line 1: "The fields to write down for every" > "The fields to write down for each". Reason: lead ruling, superlative scan ("every"); hit not listed in the freshness file.
11. Body callout, bullet 1: "which only works if each run is recorded the same way" > "which depends on each run being recorded the same way". Reason: lead ruling, superlative scan ("only"); hit not listed in the freshness file.
12. Sources table: re-read notes for rows 1 and 2, row 3 (getbrandgeo.com homepage) added. Reason: the CTA needs a dated source (QA line 2).

Superlative scan after the fixes (first, only, most, never, nobody, always, every, leading, unmatched, #1; whole words, case-insensitive): 0 hits inside the python block, by Grep (ripgrep), not by Python (no Python tool in this run). Banned words (manifest and routine union) and the 8 banned vendor names: 0 hits in the whole file. Dash scan (U+2012 to U+2015, U+2212, and the two HTML dash entities): 0 hits, with a positive control. seo_title length checked by regex. ast.parse: NOT RUN (no Python tool); quotes were checked by reading.
Not changed: title (73 characters, over the QA line 7 limit of 60; kept by lead ruling, page_title() uses seo_title), body word count about 666, read=3, related, findings.

## Revision 2026-11-30, lead (content session)
- meta_desc (184 to 149 characters, QA line 7): A before-and-after comparison of AI answers fails when the before was not written down. The fields to log for each answer, the rules that keep it honest, and how to read it in January. > A before-and-after comparison of AI answers needs a written before. The fields to log for each answer, the rules that keep it honest, how to read it.

## Revision 2026-11-30, QA fixes

Basis: `qa.md` run 2026-11-30 14:19 UTC, line 4 FAIL. Line 16 is recorded as not applicable (draft written before 30 Nov, `qa-checklist.md` line 16); no H2 restructured and no external link added.

1. Body, new opening paragraph (QA line 4, answer first): (none; body opened with "A common reason a before-and-after comparison fails is that the "before" was not written down properly.") > "<p>To compare AI answers from December with January, keep a log with one row per answer and the same nine fields each time: date and time, engine and model name, the exact question, fresh conversation or not, the full answer as text, named or not, claims about you, sources shown, and notes on what you changed. Keep it honest with four rules: the same questions each time, more than one run per question, a separate change log with dates, and no cleaning up of the past.</p>" Built from the body's field list and its four rules; no new fact. The former opening paragraph stays unchanged as the second paragraph.

## Revision 2026-11-30, lead (content session), Founder fact: free check is Gemini only
- cta_p: "Run the free check on your own domain (Gemini and Perplexity). No credit card required." > "Run the free Gemini check on your own domain. No credit card required." Source: Founder, 30 Nov 2026, relayed by the hub: "Doar gemini" (the free check covers Gemini only); the homepage Free plan card says "Gemini visibility"; the hero line "Free check: Gemini and Perplexity." is wrong and has its own fix packet.
