# Draft: How to Keep a Before-and-After Log of AI Answers (January 2027 refresh)

- Queue key: `draft-answers-log`
- Publish on: 2027-01-02 (queue row `ready from 2027-01-02`)
- Type: practical guide, no new data
- Refreshed on 2026-12-28 by content-specialist-session (writer-localizer) from
  `drafts/2026-12-05-draft-answers-log.md`, which is unchanged.
- Slug and date: the routine replaces every `bg-NNN` and `BG-NNN` with the next slug and
  sets `date` and `date_label` to the publish day. Nothing else is to be rewritten.

## Sources, read 2026-12-28

| # | URL | Used for |
|---|---|---|
| 1 | https://getbrandgeo.com/bg-015.html | "Consistency across engines and consistency over time are measurements in their own right" |
| 2 | https://getbrandgeo.com/bg-119.html | Date, engines, model names; "This is one day of answers. It does not rank anyone"; current title |
| 3 | https://getbrandgeo.com/bg-103.html | Related link, title and topic |
| 4 | https://getbrandgeo.com/ | Hero: "Free check on Gemini. 5 questions, result in about 60 seconds. No account, no card." FAQ: "It asks Gemini 5 buyer questions about one domain, once." and "The results of the other questions and the PDF need your email address." |

## Check before publishing

`curl -s -o /dev/null -L -A 'Mozilla/5.0 BrandGEO-source-check' -w '%{http_code}' <url>`
for: https://getbrandgeo.com/bg-015.html, https://getbrandgeo.com/bg-119.html. All returned 200 on 2026-12-28.
Every internal link (`/bg-NNN.html`, `/blog.html`) returned 200 on getbrandgeo.com on 2026-12-28.

## Entry

```python
ARTICLES_DAILY.append(dict(
    slug="bg-NNN", bid="BG-NNN", date="2027-01-02", date_label="January 2, 2027", read=4,
    tags=['How To', 'Measurement', 'AI Answers'],
    title='A Before-and-After Log of AI Answers for 2027',
    h1='Keeping a Before-and-After Log of <em>AI Answers</em>',
    h1_plain='Keeping a Before-and-After Log of AI Answers',
    seo_title='Keeping a Before-and-After Log of AI Answers',
    subtitle='A good comparison needs notes written on the day. This is a simple log layout for AI answers, with the fields that make a January reading comparable to a later one.',
    meta_desc='A before-and-after comparison of AI answers needs a written before. The fields to log for each answer, the rules that keep it honest, how to read it.',
    og_desc='Nine fields per answer and four rules: a simple log that lets you say what an engine said in January and whether it changed later in 2027.',
    ld_desc='BrandGEO guide to keeping a before-and-after log of AI answers: nine fields per answer, four rules for an honest comparison, and how to read a January 2027 baseline against later runs.',
    keywords='track ai answers over time, ai answers log template, before and after ai visibility, record chatgpt answers, ai visibility baseline spreadsheet, ai visibility baseline 2027',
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
             ('/bg-119.html', 'BG-119', "AI Visibility in Austin: 18 Firms on All Three Engines' Lists, 12 of Them Home Builders",
              'How a published study states its date, engines and models.'),
             ('/bg-103.html', 'BG-103', 'How to Check Whether ChatGPT, Gemini and Claude Describe Your Brand Accurately',
              'Marking each claim right or wrong.')],
    cta_h='Fill in your baseline rows',
    cta_p="Free check on Gemini: 5 questions about one domain, result in about 60 seconds. No account, no card.",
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
    body="""  <p>To compare AI answers from January with answers later in 2027, keep a log with one row per answer and the same nine fields each time: date and time, engine and model name, the exact question, fresh conversation or not, the full answer as text, named or not, claims about you, sources shown, and notes on what you changed. Keep it honest with four rules: the same questions each time, more than one run per question, a separate change log with dates, and no cleaning up of the past.</p>

  <p>A common reason a before-and-after comparison fails is that the "before" was not written down properly. Someone asked an assistant a few questions during the holidays, remembered the gist, and a few weeks later cannot say whether the answer changed. If you saved answers in December with dates and full text, use them as your earlier reading. If you did not, start the baseline now.</p>

  <div class="callout">
    <div class="callout-label">What this guide rests on, and what it cannot tell you</div>
    <ul>
      <li><a href="/bg-015.html">BrandGEO's KPI article</a> treats consistency across engines and over time as a measurement in its own right. A log supports that when each run is recorded the same way.</li>
      <li><a href="/bg-119.html">BG-119</a> states the date, the engines and the model names used, and says that one day of answers does not rank anyone or explain a choice. This log copies that habit at small scale.</li>
    </ul>
    <p>It is a planning guide built from our earlier articles, with no new data of its own. It promises no position, traffic or revenue. Both articles were read on December 28, 2026.</p>
  </div>

  <h2>The fields</h2>

  <p>One row per answer. Keep these columns:</p>

  <ul>
  <li><strong>Date and time.</strong> Answers change, so the day matters.</li>
  <li><strong>Engine and model name.</strong> If the product shows a model name, copy it. If it does not, write that it did not.</li>
  <li><strong>The exact question.</strong> Paste it. Do not paraphrase, because a reworded question is a different test.</li>
  <li><strong>Fresh conversation or not.</strong> Start a new conversation for each test, so earlier messages are not part of the question, and note it.</li>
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

  <p><strong>Do not clean up the past.</strong> If an earlier answer was wrong and you are embarrassed, keep it. The wrong answer is the baseline.</p>

  <h2>How to read it later</h2>

  <p>Pick the date of the next run now. When it arrives, put the two sets of rows for the same question next to each other. Ask three things: did the engine name you, did it say true things, and did it point at your own pages. Where the answer changed and you changed a page, note the sequence. Where the answer changed and you changed nothing, note that too: it is a reminder that the answers move on their own.</p>

  <p>Resist the urge to count. A handful of questions on a handful of engines will not give a rate you can quote. What it gives you is a documented story about specific questions, and that is enough to decide what to fix next.</p>

  <h2>When a log is not enough</h2>

  <p>If your question list grows beyond what you can run by hand, or you need many runs to see a pattern, a tool starts to make sense. Until then, a shared spreadsheet is a legitimate method, and a good one to start from because it forces you to decide what you are measuring.</p>

  <p>For one automated answer to add to your notes, try the <a href="/#free-audit">free Gemini check</a>. It runs once, so log it as a single day. Related reading is in <a href="/blog.html">the BrandGEO research list</a>.</p>

  <div class="callout teal">
    <div class="callout-label">The short version</div>
    <p>One row per answer, the same fields each time, the same questions each time, more than one run per question, a separate sheet of site changes with dates, and no tidying of the past. At the next run, put the rows side by side.</p>
  </div>""",
))
```

## Changes from the December draft

- Baseline moved from December to January 2027; comparison is with a later run the reader dates.
- BG-119 related title updated to the live title. Title shortened to fit 60 characters.
- CTA matches today's homepage. Links added to /blog.html and /#free-audit.
