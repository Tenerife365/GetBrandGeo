"""Write brandgeo/web/ai-visibility-data.html (GBG-GEO-18).

A plain index of the 37 city and industry pages. Every cell is read from scripts/geo-runs/<slug>.json
(run date, engines, prompt count, brand names extracted, one line finding), so the hub cannot say
anything the run records do not. The oldest and newest run dates are printed in the short answer.

The page shell (head icons, style, nav, footer) comes from gen_entity_pages.py, so the CSP and the look are
the same as about.html and methodology.html; no inline script is added.

NOT linked from blog.html, and the 37 pages get no back link: a template wide change waits for the
structural window (plan rule 4, decision u). Linked from the Index page and the home footer only.

Usage (from the repo root):  python scripts/gen_data_hub.py
Then: python scripts/sync_dates.py --seed ai-visibility-data.html (first time only), python scripts/sync_dates.py,
python scripts/sync_sitemap.py, python scripts/check_geo_pages.py, python scripts/check_date_parity.py.
"""
import html
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen_entity_pages as E  # noqa: E402

ROOT = os.path.dirname(HERE)
WEB = os.path.join(ROOT, "brandgeo", "web")
RUNS = os.path.join(HERE, "geo-runs")
URL = "https://getbrandgeo.com/ai-visibility-data.html"
NAME = "ai-visibility-data.html"


def esc(s):
    return html.escape(str(s), quote=True)


def load_runs():
    out = []
    for f in sorted(os.listdir(RUNS)):
        if f.endswith(".json"):
            with open(os.path.join(RUNS, f), encoding="utf-8") as fh:
                out.append(json.load(fh))
    return out


def date_span(cities):
    ds = sorted(d["run_date"] for d in cities)
    return ds[0], ds[-1], sum(1 for x in ds if x == ds[0]), sum(1 for x in ds if x == ds[-1])


def render():
    runs = load_runs()
    cities = sorted((d for d in runs if d["kind"] == "city"), key=lambda d: d["place"].lower())
    inds = sorted((d for d in runs if d["kind"] == "industry"), key=lambda d: d["place"].lower())
    old, new, n_old, n_new = date_span(cities)
    title = f"AI Visibility Data: Run Dates and Findings for {len(cities) + len(inds)} City and Industry Studies"
    desc = (f"The run date, engines, prompt count, brands measured and one line finding for each of BrandGEO's "
            f"{len(cities)} city studies, plus the sources behind {len(inds)} industry pages. Oldest run: {old}.")
    ld = {
        "@context": "https://schema.org",
        "@graph": [{
            "@type": "CollectionPage",
            "@id": URL + "#webpage",
            "url": URL,
            "name": title,
            "description": desc,
            "inLanguage": "en",
            "datePublished": E.DATE,
            "dateModified": E.DATE,
            "about": E.ORG,
            "publisher": E.ORG,
            "isPartOf": E.SITE,
        }],
    }
    crow = []
    for d in cities:
        crow.append(
            f'      <tr><td><a href="{esc(d["page"])}">{esc(d["place"])}</a></td>'
            f'<td><time datetime="{esc(d["run_date"])}">{esc(d["run_date"])}</time></td>'
            f'<td>{len(d["engines_queried"])}</td><td>{d["prompt_count"]}</td>'
            f'<td>{d["brands"]["distinct_names_extracted"]}</td>'
            f'<td>{esc(d["finding"])}</td></tr>')
    irow = []
    for d in inds:
        irow.append(
            f'      <tr><td><a href="{esc(d["page"])}">{esc(d["place"])}</a></td>'
            f'<td>{esc(d["finding"])}</td></tr>')
    body = f'''  <section class="answer-box" aria-labelledby="short-answer">
    <h2 id="short-answer">The short answer</h2>
    <p>The {len(cities)} city studies are single collection runs made by BrandGEO. The oldest run is dated <time datetime="{old}">{old}</time> ({n_old} studies) and the newest <time datetime="{new}">{new}</time> ({n_new} studies), so every figure here is a snapshot of one day and says nothing about today. The {len(inds)} industry pages cite named third party research and have no BrandGEO run. None of these pages is a method for ranking in AI answers.</p>
  </section>

  <div class="section-label">&#9679; City studies</div>
  <h2 class="section-title">{len(cities)} cities, one run each</h2>
  <p class="lede">Each row comes from the run record of that page: BrandGEO sent the buyer questions counted in the Prompts column to the number of engines in the Engines column and read every answer. Brand names is the number of distinct business or product names the automatic extraction found in the usable answers, before hand cleaning. The finding is the strongest agreement between engines on that page, taken from its own table.</p>
  <div class="compare-wrap">
    <table class="compare-table">
      <tr><th scope="col">City</th><th scope="col">Run date</th><th scope="col">Engines</th><th scope="col">Prompts</th><th scope="col">Brand names</th><th scope="col">One line finding</th></tr>
{chr(10).join(crow)}
    </table>
  </div>

  <div class="section-label">&#9679; Industry pages</div>
  <h2 class="section-title">{len(inds)} industries, sources cited</h2>
  <p class="lede">These pages have no run date, engine list or prompt set of their own. Each one reports the third party research it names, with that source's own date and method.</p>
  <div class="compare-wrap">
    <table class="compare-table">
      <tr><th scope="col">Industry</th><th scope="col">What the page covers</th></tr>
{chr(10).join(irow)}
    </table>
  </div>

  <div class="section-label">&#9679; Method and limits</div>
  <h2 class="section-title">How to read these numbers</h2>
  <p class="lede">A brand counts as named when an engine's answer to a prompt includes its name. Engine agreement is how many engines named the same brand for the same prompt. One run is one answer per engine and prompt, so agreement can change from one day to the next. How BrandGEO chooses prompts and what each plan checks is on the <a href="/methodology.html">methodology page</a>; the first study and its limits are in the <a href="/ai-visibility-index-2026-07.html#method">AI Visibility Index, Issue #1</a>.</p>

  <div class="section-label">&#9679; Keep reading</div>
  <div class="link-grid">
    <a class="link-card" href="/methodology.html"><h3>Methodology</h3><p>How prompts are chosen and which engines each plan checks.</p></a>
    <a class="link-card" href="/ai-visibility-index-2026-07.html"><h3>AI Visibility Index</h3><p>The monthly report, with its method block.</p></a>
    <a class="link-card" href="/about.html"><h3>About BrandGEO Global</h3><p>Who runs BrandGEO and where it is based.</p></a>
    <a class="link-card" href="/blog.html"><h3>Research library</h3><p>Articles and studies with their data and limits.</p></a>
  </div>
'''
    return E.page(title, desc, URL, ld, "AI visibility data",
                  "AI visibility data: run dates and findings for every city and industry study",
                  f"One place to see when each study was run, what was asked, and what it found. Oldest run date: {old}.", body)


def main():
    out = render().replace("\n", "\r\n")
    with open(os.path.join(WEB, NAME), "wb") as fh:
        fh.write(out.encode("utf-8"))
    print("wrote", NAME, len(out), "bytes")


if __name__ == "__main__":
    main()
