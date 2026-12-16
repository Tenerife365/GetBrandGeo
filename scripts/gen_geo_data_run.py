"""Render the `<section id="data-run">` data module of a city page from scripts/geo-runs/<slug>.json (GBG-GEO-17).

The json is the source of truth. This file renders it and, with --apply, writes it into the page.
check_geo_pages.py compares the page's section with render() byte for byte, so a hand edit of the section
or a changed json fails the check until the page is regenerated.

On 15 Dec 2026 the module is applied to ONE page only (ai-visibility-for-atlanta.html). The other 36 pages
wait for the structural window (plan rule 4, decision u: CST-GSC core update status).

Usage (from the repo root):
  python scripts/gen_geo_data_run.py --apply ai-visibility-for-atlanta     insert or replace the section
  python scripts/gen_geo_data_run.py --print ai-visibility-for-atlanta     print the section
The page's visible Updated line, JSON-LD dateModified and the sitemap lastmod are NOT written here: they
follow scripts/content-dates.json (sync_dates.py, sync_sitemap.py).
"""
import argparse
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
RUNS = os.path.join(ROOT, "scripts", "geo-runs")

CSS = """  /* DATA RUN (GBG-GEO-17) */
  .data-run { margin: 16px 0 8px; display: grid; grid-template-columns: minmax(120px, 200px) 1fr; gap: 10px 20px; font-size: 0.92rem; line-height: 1.6; }
  .data-run dt { color: var(--t2); font-weight: 700; }
  .data-run dd { margin: 0; color: var(--t); }
  .data-run ul, .data-run ol { margin: 6px 0 0 18px; padding: 0; }
  .data-run details { margin-top: 6px; }
  .data-run summary { cursor: pointer; color: var(--ac2); }
  @media (max-width: 640px) { .data-run { grid-template-columns: 1fr; } }
"""

SECTION_RE = re.compile(r'^  <section id="data-run"[^>]*>.*?</section>\n', re.S | re.M)


def esc(s):
    return html.escape(str(s), quote=True)


def load(slug):
    with open(os.path.join(RUNS, slug + ".json"), encoding="utf-8") as fh:
        return json.load(fh)


def render(d):
    """The section for a city page, LF line endings, ending with a newline."""
    n_eng = len(d["engines_queried"])
    prompts = "\n".join(f"            <li>{esc(p)}</li>" for p in d["prompts"])
    results = "\n".join(
        f"          <li>{esc(r['category'])}: {esc(r['top_names'])} ({esc(r['engine_agreement'])})</li>" for r in d["results"])
    b = d["brands"]
    return f'''  <section id="data-run" aria-labelledby="data-run-h">
    <h2 id="data-run-h">The data behind this page</h2>
    <dl class="data-run">
      <dt>Run date</dt>
      <dd><time datetime="{esc(d['run_date'])}">{esc(d['run_date'])}</time>, one collection pass. The Updated date at the top means this record was added to the page, not that the run was repeated.</dd>
      <dt>Engines queried</dt>
      <dd>{esc(', '.join(d['engines_queried']))}. {d['answers_recorded']} answers recorded, {d['usable_answers']} usable.</dd>
      <dt>Prompts</dt>
      <dd>{d['prompt_count']} prompts, each sent to {n_eng} engines. {esc(d['prompt_design'])}
        <details>
          <summary>Show the prompt wording</summary>
          <ol>
{prompts}
          </ol>
        </details>
      </dd>
      <dt>Brands measured</dt>
      <dd>{esc(b['basis'])} {b['distinct_names_extracted']} distinct names were extracted from the usable answers. {esc(b['extraction_note'])}</dd>
      <dt>How a mention is counted</dt>
      <dd>{esc(d['mention_rule'])}</dd>
      <dt>This page's results</dt>
      <dd>
        <ul>
{results}
        </ul>
      </dd>
      <dt>Limitation</dt>
      <dd>{esc(d['limitation'])}</dd>
    </dl>
  </section>
'''


def page_path(slug):
    return os.path.join(WEB, slug + ".html")


def read_lf(path):
    with open(path, "rb") as fh:
        raw = fh.read().decode("utf-8")
    return raw.replace("\r\n", "\n"), "\r\n" in raw


def apply(slug):
    d = load(slug)
    if d["kind"] != "city":
        sys.exit(f"{slug}: only city pages carry a run record")
    path = page_path(slug)
    text, crlf = read_lf(path)
    sec = render(d)
    if SECTION_RE.search(text):
        text = SECTION_RE.sub(lambda m: sec, text, count=1)
    else:
        m = re.search(r"  <h2>What this means", text)
        if not m:
            sys.exit(f"{slug}: no anchor h2 'What this means' found")
        text = text[:m.start()] + sec + "\n" + text[m.start():]
    if ".data-run {" not in text:
        i = text.index("\n  </style>") + 1
        text = text[:i] + CSS + text[i:]
    out = text.replace("\n", "\r\n") if crlf else text
    with open(path, "wb") as fh:
        fh.write(out.encode("utf-8"))
    print(f"wrote data-run section into {slug}.html")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply")
    ap.add_argument("--print", dest="show")
    a = ap.parse_args()
    if a.apply:
        apply(a.apply)
    elif a.show:
        sys.stdout.write(render(load(a.show)))
    else:
        ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
