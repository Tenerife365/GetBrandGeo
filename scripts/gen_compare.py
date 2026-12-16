"""Comparison block for the brandgeo-vs-*.html pages (GBG-GEO-12).

scripts/comparisons.json holds, per page, fact rows: what we state about a competitor, the link to the
competitor's own page, the read date, and the visible compare-table cells that carry the same fact.
This script
  - writes <section id="how-checked"> (between HOW_CHECKED markers) at the top of the page's .wrap:
    "Checked on <time>", the fixed method paragraph, and a table Fact / What we state / Source / Read on;
  - rewrites the mapped cells of the visible compare tables from the same rows, so the table and the
    block cannot disagree;
  - writes the one-line description after each comparison link in brandgeo/web/llms-full.txt.

Usage (from the repo root):
  python scripts/gen_compare.py           write the four pages and llms-full.txt
  python scripts/gen_compare.py --dry     report what would change, write nothing
check_date_parity.py calls render_page() and fails when a page differs from what is rendered here.
Then run python scripts/comparison_recheck.py to list rows older than 30 days.
"""
import argparse
import datetime as dt
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
DATA = os.path.join(ROOT, "scripts", "comparisons.json")
START = "<!-- HOW_CHECKED_START -->"
END = "<!-- HOW_CHECKED_END -->"
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]
TABLE_RE = re.compile(r'<table class="compare-table">.*?</table>', re.S)
TD_RE = re.compile(r"(<td\b[^>]*>)(.*?)(</td>)", re.S)


def load():
    with open(DATA, encoding="utf-8") as fh:
        return json.load(fh)


def label(iso):
    y, m, d = (int(x) for x in iso.split("-"))
    return f"{MONTHS[m - 1]} {d}, {y}"


def esc(s):
    return html.escape(s, quote=False)


def read_page(slug):
    with open(os.path.join(WEB, slug), "rb") as fh:
        raw = fh.read().decode("utf-8")
    return raw.replace("\r\n", "\n"), "\r\n" in raw


def plain(cell_inner):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", cell_inner))).strip()


def set_cell(table, row_label, col, text):
    """Replace the inner HTML of td number col in the row whose first td reads row_label."""
    for m in re.finditer(r"<tr>.*?</tr>", table, re.S):
        row = m.group(0)
        tds = list(TD_RE.finditer(row))
        if not tds or plain(tds[0].group(2)) != row_label:
            continue
        if col >= len(tds):
            raise SystemExit(f"row {row_label!r}: no td {col}")
        t = tds[col]
        new_row = row[:t.start(2)] + esc(text) + row[t.end(2):]
        return table[:m.start()] + new_row + table[m.end():]
    raise SystemExit(f"row label {row_label!r} not found")


def source_cell(keys, sources):
    parts = []
    for k in keys:
        s = sources[k]
        a = f'<a href="{s["url"]}" target="_blank" rel="noopener nofollow">{esc(s["label"])}</a>'
        if s.get("archive"):
            d, u = s["archive"]
            a += f' (<a href="{u}" target="_blank" rel="noopener nofollow">archive copy of {label(d)}</a>)'
        parts.append(a)
    return "; ".join(parts)


def block(data, page):
    chk = data["checked_on"]
    rows = []
    for r in page["rows"]:
        rows.append(
            "        <tr><td>%s</td><td>%s</td><td>%s</td><td><time datetime=\"%s\">%s</time></td></tr>"
            % (esc(r["fact"]), esc(r["state"]), source_cell(r["src"], data["sources"]), r.get("read_on", chk), label(r.get("read_on", chk))))
    return "\n".join([
        START,
        '  <section id="how-checked">',
        '  <div class="section-label">&#9679; How we checked</div>',
        '  <p class="lede">Checked on <time datetime="%s">%s</time>. %s</p>' % (chk, label(chk), esc(data["method"])),
        '  <div class="compare-wrap">',
        '    <table class="compare-table">',
        '      <tr><th scope="col">Fact</th><th scope="col">What we state</th><th scope="col">Source</th><th scope="col">Read on</th></tr>',
        *rows,
        "    </table>",
        "  </div>",
        "  </section>",
        END,
    ])


def render_page(slug, data=None):
    data = data or load()
    page = data["pages"][slug]
    text, crlf = read_page(slug)
    text = re.sub(re.escape(START) + r".*?" + re.escape(END) + r"\n\n", "", text, flags=re.S)
    # visible table cells first, on the page without the block
    tables = list(TABLE_RE.finditer(text))
    edits = {}
    for r in page["rows"]:
        for c in r["cells"]:
            if c["t"] >= len(tables):
                raise SystemExit(f"{slug}: no table {c['t']}")
            edits.setdefault(c["t"], []).append(c)
    out = text
    for t in sorted(edits, reverse=True):
        m = tables[t]
        tbl = m.group(0)
        for c in edits[t]:
            tbl = set_cell(tbl, c["label"], c["col"], c["text"])
        out = out[:m.start()] + tbl + out[m.end():]
    anchor = '<div class="wrap">\n'
    i = out.find(anchor)
    if i < 0:
        raise SystemExit(f"{slug}: no .wrap")
    i += len(anchor)
    out = out[:i] + block(data, page) + "\n\n" + out[i:]
    return out.replace("\n", "\r\n") if crlf else out


def llms_text(data):
    path = os.path.join(WEB, "llms-full.txt")
    with open(path, "rb") as fh:
        raw = fh.read().decode("utf-8")
    crlf = "\r\n" in raw
    text = raw.replace("\r\n", "\n")
    for slug, page in data["pages"].items():
        pat = re.compile(r"^(- \[[^\]]+\]\(https://getbrandgeo\.com/" + re.escape(slug) + r"\))(:[^\n]*)?$", re.M)
        if not pat.search(text):
            raise SystemExit(f"llms-full.txt: no line for {slug}")
        text = pat.sub(lambda m: m.group(1) + ": " + page["llms"], text, count=1)
    return text.replace("\n", "\r\n") if crlf else text, path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    data = load()
    for slug in data["pages"]:
        new = render_page(slug, data)
        path = os.path.join(WEB, slug)
        with open(path, "rb") as fh:
            old = fh.read().decode("utf-8")
        print(f"{slug}: {'changed' if new != old else 'unchanged'}")
        if new != old and not a.dry:
            with open(path, "wb") as fh:
                fh.write(new.encode("utf-8"))
    new, path = llms_text(data)
    with open(path, "rb") as fh:
        old = fh.read().decode("utf-8")
    print(f"llms-full.txt: {'changed' if new != old else 'unchanged'}")
    if new != old and not a.dry:
        with open(path, "wb") as fh:
            fh.write(new.encode("utf-8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
