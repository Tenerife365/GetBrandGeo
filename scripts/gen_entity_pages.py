"""Write brandgeo/web/about.html, methodology.html (GBG-GEO-16) and research-changelog.html (GBG-GEO-24).

DRAFT for the Founder's read: the entity text (who runs BrandGEO, the relation to other
similarly named sites) is his to sign before any push.

Everything is copied from a source in the repo, nothing is invented:
  - engines, prompts and cadence per plan: scripts/plans.json (itself checked against
    brandgeo-dashboard/src/lib/planConfig.ts by scripts/check_plans.py);
  - the one engine sentence: scripts/facts.json (checked by scripts/check_facts.py);
  - operator, place, founding year and founder: llms.txt line 7, terms.html and the home JSON-LD;
  - the unrelated sites: the home Organization disambiguatingDescription;
  - how prompts are chosen, the 30 day rule for Google AI Mode and AI Overviews: faq.html and
    what-is-brandgeo.html;
  - study counts: the Index page method block and the two public Zenodo records.
Left out on purpose (open decisions): score weights and the Accuracy definition (FAQ and BG-026
disagree), history retention, brandgeo.org.

The page shell (head icons, style, nav, footer) is copied from what-is-brandgeo.html so the CSP and
the look stay identical; no inline script is added.

Usage (from the repo root):  python scripts/gen_entity_pages.py
Then: python scripts/sync_dates.py --seed about.html methodology.html (first time only),
python scripts/sync_sitemap.py, python scripts/check_date_parity.py.
"""
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
SHELL = os.path.join(WEB, "what-is-brandgeo.html")
PLANS = json.load(open(os.path.join(ROOT, "scripts", "plans.json"), encoding="utf-8"))
FACTS = json.load(open(os.path.join(ROOT, "scripts", "facts.json"), encoding="utf-8"))

DATE = "2026-12-15"
DATE_LABEL = "15 December 2026"
ORG = {"@id": "https://getbrandgeo.com/#organization"}
SITE = {"@id": "https://getbrandgeo.com/#website"}
OG = "https://getbrandgeo.com/images/og/og-what-is-brandgeo.png"
ZEN_PREPRINT = "https://doi.org/10.5281/zenodo.21395598"
ZEN_PROTOCOL = "https://doi.org/10.5281/zenodo.22279050"


def esc(s):
    return html.escape(s, quote=True)


def shell_parts():
    t = open(SHELL, encoding="utf-8", newline="").read().replace("\r\n", "\n")
    head_icons = t[t.index('  <link rel="icon" href="favicon.svg"'):t.index("  <title>")]
    fonts = t[t.index('  <link rel="preconnect" href="https://fonts.googleapis.com">'):t.index('  <script type="application/ld+json">')]
    style = t[t.index("  <style>"):t.index("</style>") + len("</style>")]
    ga = '  <script src="ga4-init.js?v=20260729d"></script>\n'
    nav = t[t.index("<nav>"):t.index("</nav>") + len("</nav>")]
    footer = t[t.index("<footer>"):t.index("</footer>") + len("</footer>")]
    return head_icons, fonts, style, ga, nav, footer


def head(title, desc, url, ld):
    icons, fonts, style, ga, _, _ = shell_parts()
    return (
        '<!DOCTYPE html>\n<html lang="en" data-theme="dark">\n<head>\n'
        '  <meta charset="UTF-8">\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
        + icons
        + f"  <title>{esc(title)}</title>\n"
        f'  <meta name="description" content="{esc(desc)}">\n'
        f'  <link rel="canonical" href="{url}">\n'
        f'  <meta property="og:title" content="{esc(title)}">\n'
        f'  <meta property="og:description" content="{esc(desc)}">\n'
        '  <meta property="og:type" content="website">\n'
        '  <meta property="og:site_name" content="BrandGEO">\n'
        f'  <meta property="og:url" content="{url}">\n'
        f'  <meta property="og:image" content="{OG}">\n'
        '  <meta name="twitter:card" content="summary_large_image">\n'
        '  <meta name="twitter:site" content="@GetBrandGEO">\n'
        f'  <meta name="twitter:image" content="{OG}">\n'
        + fonts
        + '  <script type="application/ld+json">\n'
        + "\n".join("  " + l for l in json.dumps(ld, indent=2, ensure_ascii=False).split("\n"))
        + "\n  </script>\n"
        + style + "\n" + ga + "</head>\n<body>\n\n"
    )


def tail():
    _, _, _, _, nav, footer = shell_parts()
    return nav, footer


def plan_rows():
    labels = PLANS["engine_labels"]
    rows = []
    for p in [x for x in PLANS["plans"] if x.get("public", True)]:
        eng = ", ".join(labels[e] for e in p["engines"])
        cad = "Monthly" if p["cadence"] == "monthly" else "Weekly"
        rows.append(f"      <tr><td>{esc(p['name'])}</td><td>{p['prompts']}</td><td>{esc(eng)}</td><td>{cad}</td></tr>")
    return "\n".join(rows)


def modified(url):
    """The date of the last real text change, from scripts/content-dates.json. DATE when none."""
    from sync_dates import MONTHS, entry
    mod = (entry("/" + url.rsplit("/", 1)[1]) or {}).get("modified") or DATE
    y, m, d = (int(x) for x in mod.split("-"))
    return mod, f"{d} {MONTHS[m - 1]} {y}"


def page(title, desc, url, ld, hero_badge, h1, intro, body):
    nav, footer = tail()
    mod, mod_label = modified(url)
    for node in ld["@graph"]:
        if node.get("dateModified") == DATE:
            node["dateModified"] = mod
    updated = f' Updated <time datetime="{mod}">{mod_label}</time>.' if mod != DATE else ""
    return (
        head(title, desc, url, ld)
        + nav + "\n\n<main>\n"
        + '<div class="page-hero">\n'
        + f'  <div class="hero-badge">{hero_badge}</div>\n  <h1>{h1}</h1>\n  <p>{intro}</p>\n'
        + f'  <p class="updated-note">Published <time datetime="{DATE}">{DATE_LABEL}</time>.{updated}</p>\n</div>\n\n'
        + '<div class="wrap">\n\n' + body + "\n</div>\n</main>\n\n" + footer + '\n\n<script src="site.js"></script>\n</body>\n</html>\n'
    )


def about():
    url = "https://getbrandgeo.com/about.html"
    title = "About BrandGEO Global: Who Runs BrandGEO"
    desc = ("BrandGEO is run by BrandGEO Global, registered in Santa Cruz de Tenerife, Spain, founded in 2026. "
            "It is unrelated to brandgeo.co and brandgeo.app.")
    ld = {
        "@context": "https://schema.org",
        "@graph": [{
            "@type": "AboutPage",
            "@id": url + "#webpage",
            "url": url,
            "name": title,
            "description": desc,
            "inLanguage": "en",
            "datePublished": DATE,
            "dateModified": DATE,
            "about": ORG,
            "isPartOf": SITE,
        }],
    }
    body = f'''  <section class="answer-box" aria-labelledby="short-answer">
    <h2 id="short-answer">The short answer</h2>
    <p>BrandGEO (getbrandgeo.com) is run by BrandGEO Global, registered in Santa Cruz de Tenerife, Canary Islands, Spain, and founded in 2026. {esc(FACTS['sentence'])}</p>
  </section>

  <div class="section-label">&#9679; At a glance</div>
  <div class="compare-wrap">
    <table class="compare-table">
      <tr><th scope="col">&nbsp;</th><th scope="col">BrandGEO</th></tr>
      <tr><td>Operator</td><td>BrandGEO Global</td></tr>
      <tr><td>Registered in</td><td>Santa Cruz de Tenerife, Canary Islands, Spain (EU)</td></tr>
      <tr><td>Founded</td><td>2026, by Constantin Daniel, who is the author of the published research (ORCID <a href="https://orcid.org/0009-0008-4924-1987" target="_blank" rel="noopener">0009-0008-4924-1987</a>)</td></tr>
      <tr><td>Product</td><td>AI visibility monitoring: <a href="/what-is-brandgeo.html">what BrandGEO is and does</a></td></tr>
      <tr><td>Website and app</td><td><a href="/">getbrandgeo.com</a> and app.getbrandgeo.com</td></tr>
      <tr><td>Contact</td><td><a href="mailto:contact@getbrandgeo.com">contact@getbrandgeo.com</a> for press and general questions, <a href="mailto:support@getbrandgeo.com">support@getbrandgeo.com</a> for customers</td></tr>
      <tr><td>Terms</td><td>Contracts are with BrandGEO Global: <a href="/terms.html">Terms</a> and <a href="/privacy.html">Privacy Policy</a></td></tr>
    </table>
  </div>

  <div class="section-label">&#9679; Not to be confused with</div>
  <h2 class="section-title">Other sites with a similar name</h2>
  <p class="lede">The GEO in BrandGEO stands for Generative Engine Optimization: the work of getting a brand named in AI answers. It is not about maps, location data or geotargeting.</p>
  <p class="lede">BrandGEO at getbrandgeo.com is an independent, Spain-based company. It is unrelated to and shares no ownership, product or affiliation with any similarly named domain, including <strong>brandgeo.co</strong> and <strong>brandgeo.app</strong>, which are separate, unaffiliated products.</p>

  <div class="section-label">&#9679; What BrandGEO publishes</div>
  <h2 class="section-title">The research behind the product</h2>
  <p class="lede">BrandGEO publishes what it measures, with the method and the limits stated. The <a href="/blog.html">research library</a> holds the articles and the city and industry studies. The <a href="/ai-visibility-index-2026-07.html">AI Visibility Index</a> is the monthly report. Two records have permanent DOIs on Zenodo: the study <a href="{ZEN_PREPRINT}" target="_blank" rel="noopener">Cross-Engine Consensus in AI-Generated Brand Recommendations</a> and the pre-registered <a href="{ZEN_PROTOCOL}" target="_blank" rel="noopener">Brand Fact Error Rate study protocol</a>. How the measurements are made is described on the <a href="/methodology.html">methodology page</a>.</p>

  <div class="section-label">&#9679; Keep reading</div>
  <div class="link-grid">
    <a class="link-card" href="/what-is-brandgeo.html"><h3>What is BrandGEO?</h3><p>What it does, which engines it checks and what it costs.</p></a>
    <a class="link-card" href="/methodology.html"><h3>Methodology</h3><p>How prompts are chosen, which engines each plan checks, and how often.</p></a>
    <a class="link-card" href="/faq.html"><h3>FAQ</h3><p>Plans, billing and how the free check works.</p></a>
    <a class="link-card" href="/blog.html"><h3>Research library</h3><p>Articles and studies with their data and limits.</p></a>
  </div>
'''
    return page(title, desc, url, ld, "About BrandGEO", "About BrandGEO Global",
                "Who runs BrandGEO, where it is based, and how it relates to other sites with a similar name.", body)


def methodology():
    url = "https://getbrandgeo.com/methodology.html"
    title = "BrandGEO Methodology: How AI Visibility Is Measured"
    desc = ("How BrandGEO chooses prompts, which AI engines each plan checks, how often it runs them, "
            "and the sample size and limits of its published studies.")
    ld = {
        "@context": "https://schema.org",
        "@graph": [{
            "@type": "WebPage",
            "@id": url + "#webpage",
            "url": url,
            "name": title,
            "description": desc,
            "inLanguage": "en",
            "datePublished": DATE,
            "dateModified": DATE,
            "about": ORG,
            "publisher": ORG,
            "isPartOf": SITE,
        }],
    }
    body = f'''  <section class="answer-box" aria-labelledby="short-answer">
    <h2 id="short-answer">The short answer</h2>
    <p>BrandGEO sends the questions your buyers ask to AI engines, from the market you choose, and records every answer. Each answer is read for whether your brand is named, its place in a ranked list, the tone of the mention, the text around it and which competitors are named. The same questions are run again on a fixed cadence, so the results can be compared over time.</p>
  </section>

  <div class="section-label">&#9679; Prompts</div>
  <h2 class="section-title">How prompts are chosen</h2>
  <p class="lede">A prompt is a question a buyer types before choosing a supplier, for example &ldquo;best X in my city&rdquo;, &ldquo;X alternatives&rdquo; or &ldquo;which X for a small business&rdquo;. During onboarding, BrandGEO identifies the questions potential customers actually ask AI engines when looking for brands in the category. On the self-serve plans you configure your own prompts and markets. The number of prompts depends on the plan, from 5 on Free to 200 on Managed (table below).</p>

  <div class="section-label">&#9679; Engines and cadence</div>
  <h2 class="section-title">Which engines each plan checks, and how often</h2>
  <div class="compare-wrap">
    <table class="compare-table">
      <tr><th scope="col">Plan</th><th scope="col">Prompts</th><th scope="col">Engines</th><th scope="col">Cadence</th></tr>
{plan_rows()}
    </table>
  </div>
  <p class="lede" style="margin-top:12px">Every prompt is sent to every engine on the plan. Google AI Mode and Google AI Overviews, on the plans that include them, are run once every 30 days; the other engines follow the plan cadence. Plans and engine coverage were checked against the product configuration on {PLANS['checked_on_text']}. Prices are on the <a href="/#pricing">pricing section</a>.</p>

  <div class="section-label">&#9679; Studies</div>
  <h2 class="section-title">Sample sizes and limits of the published studies</h2>
  <div class="compare-wrap">
    <table class="compare-table">
      <tr><th scope="col">Study</th><th scope="col">Sample</th><th scope="col">Limits stated by the study</th></tr>
      <tr><td><a href="/ai-visibility-index-2026-07.html#method">AI Visibility Index, Issue #1</a></td><td>419 responses from 12 accounts, collected 6 to 13 July 2026; a seven-city program run once on 10 July 2026; four engines answered (Gemini, Claude, Perplexity, Meta AI)</td><td>One snapshot, not a trend. ChatGPT failed on every prompt in that run, so no ChatGPT answer is counted.</td></tr>
      <tr><td><a href="{ZEN_PREPRINT}" target="_blank" rel="noopener">Cross-Engine Consensus (preprint)</a></td><td>278 responses collected and 222 analysed, 56 buyer-intent prompts, seven cities</td><td>ChatGPT is excluded after an account-level quota failure that affected all 56 of its calls. Published under CC BY 4.0.</td></tr>
      <tr><td><a href="{ZEN_PROTOCOL}" target="_blank" rel="noopener">Brand Fact Error Rate (protocol)</a></td><td>Pre-registered protocol with a planned sample of 150 to 200 European B2B SaaS companies; it contains no results</td><td>Not a result. The protocol fixes the method before any data is collected.</td></tr>
    </table>
  </div>
  <p class="lede" style="margin-top:12px">A single run is a snapshot. The weekly cadence on paid plans is what builds a trend, and every published study says which engines answered and which did not. Changes to the research, engines and plans are dated in the <a href="/research-changelog.html">research changelog</a>.</p>

  <div class="section-label">&#9679; Keep reading</div>
  <div class="link-grid">
    <a class="link-card" href="/what-is-brandgeo.html"><h3>What is BrandGEO?</h3><p>What it does and what it costs.</p></a>
    <a class="link-card" href="/about.html"><h3>About BrandGEO Global</h3><p>Who runs BrandGEO and where it is based.</p></a>
    <a class="link-card" href="/ai-visibility-index-2026-07.html"><h3>AI Visibility Index</h3><p>The monthly report, with its method block.</p></a>
    <a class="link-card" href="/research-changelog.html"><h3>Research changelog</h3><p>Dated changes to the research, engines and plans, and whether a number moved.</p></a>
    <a class="link-card" href="/faq.html"><h3>FAQ</h3><p>Plans, billing and the free check.</p></a>
  </div>
'''
    return page(title, desc, url, ld, "Methodology", "How BrandGEO measures AI visibility",
                "How prompts are chosen, which engines each plan checks, how often the checks run, and the sample size and limits of the published studies.", body)

CHANGELOG = [
    # (iso date, shown date, what changed, did a published number change, [(label, href)])
    ("2026-12-27", "27 December 2026",
     "Fee article: the page description said property management fees were \u201cusually 8 to 12% of rent\u201d. The study recorded which figures were quoted, not which range came most often. It now gives the quoted figures, from 4% to 12.9%.",
     "One description was corrected. No study figure changed.",
     [("What fees AI engines quote", "/bg-110.html")]),
    ("2026-12-23", "23 December 2026",
     "Radar, the entry plan of August, was closed to new customers. Existing customers keep it.",
     "Plan tables no longer list it. No study figure changed.",
     [("Pricing", "/#pricing")]),
    ("2026-12-15", "15 December 2026",
     "Search-readiness work on this site: About and Methodology pages added, this changelog added, a visible Method block added to the AI Visibility Index, a dated \u201cHow we checked\u201d table added to the four comparison pages, and the pricing shown as one table.",
     "No. No measured study figure changed. Prices and plan limits are unchanged and now come from one file.",
     [("About", "/about.html"), ("Methodology", "/methodology.html"), ("Index method block", "/ai-visibility-index-2026-07.html#method")]),
    ("2026-12-01", "1 December 2026",
     "Audit fixes: the Terms were brought in line with the plans in the product, funding facts were corrected on five articles, and unsourced statistics were removed or given a source. Free check calls to action now name Gemini only.",
     "Yes, some stated facts were corrected (plan terms, funding figures, statistics). No study dataset is described as re-run.",
     [("Terms", "/terms.html")]),
    ("2026-11-30", "30 November 2026",
     "The public free check asks Gemini only, and was given the time Gemini needs to answer.",
     "No published study figure changed. The free check now reports one engine.",
     [("Home page", "/")]),
    ("2026-09-03", "3 September 2026",
     "The Brand Fact Error Rate protocol was pre-registered on Zenodo. It states the method and contains no results.",
     "No. There are no results to change.",
     [("Zenodo record", ZEN_PROTOCOL), ("BG-105", "/bg-105.html")]),
    ("2026-08-01", "1 August 2026",
     "Radar, an entry plan, was announced (added in the product on 31 July), and the free plan moved from ChatGPT to Gemini.",
     "Plan and price figures changed (a new plan). No study figure changed.",
     [("Newsroom", "/news/")]),
    ("2026-07-30", "30 July 2026",
     "Wording on seven city pages was corrected so that no 5/5 result is called the first or the strongest in the program. One count on the Boston page changed from two categories to one.",
     "Yes, one stated count (Boston). The commit changed page text only and collected no new data.",
     [("Boston", "/ai-visibility-for-boston.html")]),
    ("2026-07-29", "29 July 2026",
     "Grok and Google AI Overviews went live on Growth PRO and above, bringing the engines BrandGEO can monitor to seven.",
     "No published study figure changed. The engine count in product descriptions moved from five to seven.",
     [("Announcement", "/news/grok-google-ai-overviews-launch/")]),
    ("2026-07-25", "24 and 25 July 2026",
     "Twenty US city pages were added, ten on each day, bringing the city program to 27 city pages.",
     "No earlier page was re-measured. These are new studies.",
     [("Research library", "/blog.html")]),
    ("2026-07-16", "16 July 2026",
     "Meta AI was retired as a monitored engine and Google AI Mode became the fifth live engine. Separately, the Cross-Engine Consensus preprint was released on Zenodo.",
     "No. Index Issue #1 still reports the Meta AI answers it collected, as collected.",
     [("Preprint", ZEN_PREPRINT), ("Index Issue #1", "/ai-visibility-index-2026-07.html")]),
    ("2026-07-14", "14 July 2026",
     "AI Visibility Index Issue #1 was published: 419 responses from 12 accounts, collected 6 to 13 July 2026.",
     "Not applicable. First publication.",
     [("Index Issue #1", "/ai-visibility-index-2026-07.html")]),
]


def changelog():
    url = "https://getbrandgeo.com/research-changelog.html"
    title = "BrandGEO Research Changelog: Dated Changes and Whether Numbers Moved"
    desc = ("A dated list of changes to BrandGEO's published research, engines and plans, and whether "
            "each one changed a published number.")
    ld = {
        "@context": "https://schema.org",
        "@graph": [{
            "@type": "WebPage",
            "@id": url + "#webpage",
            "url": url,
            "name": title,
            "description": desc,
            "inLanguage": "en",
            "datePublished": DATE,
            "dateModified": DATE,
            "about": ORG,
            "publisher": ORG,
            "isPartOf": SITE,
        }],
    }
    rows = []
    for _, shown, what, numbers, links in CHANGELOG:
        src = "; ".join('<a href="%s"%s>%s</a>' % (h, ' target="_blank" rel="noopener"' if h.startswith("http") else "", esc(l)) for l, h in links)
        rows.append(f"      <tr><td>{shown}</td><td>{esc(what)}</td><td>{esc(numbers)}</td><td>{src}</td></tr>")
    body = f'''  <section class="answer-box" aria-labelledby="short-answer">
    <h2 id="short-answer">The short answer</h2>
    <p>This page lists dated changes to BrandGEO's published research, engine coverage and plans, newest first, and says for each whether a published number changed. It lists only changes recorded in the site and product history. Everything is a snapshot of one run; see the <a href="/methodology.html">methodology</a> for sample sizes and limits.</p>
  </section>

  <div class="section-label">&#9679; Changes</div>
  <div class="compare-wrap">
    <table class="compare-table">
      <tr><th scope="col">Date</th><th scope="col">What changed</th><th scope="col">Did a published number change?</th><th scope="col">Where to read it</th></tr>
{chr(10).join(rows)}
    </table>
  </div>

  <div class="section-label">&#9679; Keep reading</div>
  <div class="link-grid">
    <a class="link-card" href="/methodology.html"><h3>Methodology</h3><p>How prompts are chosen, which engines each plan checks, and the limits of the studies.</p></a>
    <a class="link-card" href="/ai-visibility-index-2026-07.html"><h3>AI Visibility Index</h3><p>The monthly report, with its method block.</p></a>
    <a class="link-card" href="/blog.html"><h3>Research library</h3><p>Articles and studies with their data and limits.</p></a>
    <a class="link-card" href="/about.html"><h3>About BrandGEO Global</h3><p>Who runs BrandGEO and where it is based.</p></a>
  </div>
'''
    return page(title, desc, url, ld, "Research changelog", "Research changelog",
                "Dated changes to BrandGEO's research, engines and plans, and whether each one changed a published number.", body)


def main():
    for name, fn in (("about.html", about), ("methodology.html", methodology), ("research-changelog.html", changelog)):
        out = fn().replace("\n", "\r\n")
        with open(os.path.join(WEB, name), "wb") as fh:
            fh.write(out.encode("utf-8"))
        print("wrote", name, len(out), "bytes")


if __name__ == "__main__":
    main()
