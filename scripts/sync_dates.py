"""One date source for getbrandgeo.com pages (GBG-GEO-03).

scripts/content-dates.json holds, per page path, the published date, the modified date and a hash
of the page's main content. The visible "Published" and "Updated" <time> lines, the JSON-LD
datePublished and dateModified, article:modified_time and the sitemap lastmod all read it, so they
carry one value.

Date rule (C-Suite ruling -04 item q): `modified` moves only when the content hash moves. The hash
covers the main content region (from the H1 to the footer) with every <time> element and the article
meta line removed, and for generated articles it stops before the related research grid and the call
to action, so a template, style, nav,
footer, image or meta change never moves a date.

SCOPE. Only the paths listed under "scope" are governed. On 15 Dec 2026 that is ONE article URL:
the template-wide rollout waits on CST-GSC's core update status (decision u, structural window
-04 t). To roll out, add paths (or set "scope" to "all"), seed them, rebuild, and run
check_date_parity.py.

Usage (from the repo root):
  python scripts/sync_dates.py --seed bg-042.html [...]  add pages (a leading slash is optional): published from JSON-LD, modified from
                                                        JSON-LD dateModified, else the last git commit date
                                                        (a seed only: review it), hash from the page
  python scripts/sync_dates.py                          for every page in scope: if the content hash moved,
                                                        set modified to today (or --date) and store the hash
  python scripts/sync_dates.py --dry                    report what would move, write nothing
"""
import argparse
import datetime as dt
import hashlib
import html as _html
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
DATES = os.path.join(ROOT, "scripts", "content-dates.json")
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]


def load():
    with open(DATES, encoding="utf-8") as fh:
        return json.load(fh)


def save(d):
    with open(DATES, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(d, fh, indent=2, ensure_ascii=False)
        fh.write("\n")


def in_scope(d, path):
    s = d.get("scope", [])
    return s == "all" or path in s


def entry(path):
    """The dates entry for a path when it is in scope, else None. Safe when the json is missing."""
    if not os.path.exists(DATES):
        return None
    d = load()
    if not in_scope(d, path):
        return None
    return d.get("pages", {}).get(path)


def label(iso):
    y, m, dd = (int(x) for x in iso[:10].split("-"))
    return f"{MONTHS[m - 1]} {dd}, {y}"


def page_file(path):
    p = path.lstrip("/")
    if p == "" or p.endswith("/"):
        p += "index.html"
    return os.path.join(WEB, p)


def content_region(page):
    a = page.find("<h1")
    b = page.find("<footer")
    region = page[a if a >= 0 else 0:b if b >= 0 else len(page)]
    # Generated articles: the related research grid and the call to action follow this marker.
    cut = region.find('<div class="findings-label" style="margin:48px 0 16px;">')
    if cut >= 0:
        region = region[:cut]
    region = re.sub(r'<div class="article-meta">.*?\n  </div>', " ", region, flags=re.S)
    region = re.sub(r"<time\b[^>]*>.*?</time>", " ", region, flags=re.S | re.I)
    region = re.sub(r"<(script|style)\b.*?</\1>", " ", region, flags=re.S | re.I)
    region = re.sub(r"<!--.*?-->", " ", region, flags=re.S)
    text = re.sub(r"<[^>]+>", " ", region)
    return re.sub(r"\s+", " ", _html.unescape(text)).strip()


def content_hash(page):
    return hashlib.sha256(content_region(page).encode("utf-8")).hexdigest()[:16]


def read_page(path):
    with open(page_file(path), "rb") as fh:
        return fh.read().decode("utf-8").replace("\r\n", "\n")


def ld_dates(page):
    pub = mod = None
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
        try:
            data = json.loads(block)
        except ValueError:
            continue
        nodes = data.get("@graph", [data]) if isinstance(data, dict) else data
        for n in nodes:
            if isinstance(n, dict):
                pub = n.get("datePublished") or pub
                mod = n.get("dateModified") or mod
    return pub, mod


def git_date(path):
    rel = os.path.relpath(page_file(path), ROOT)
    r = subprocess.run(["git", "log", "-1", "--format=%cs", "--", rel], cwd=ROOT, capture_output=True, text=True)
    return r.stdout.strip() or None


def seed(d, paths):
    for path in paths:
        # Accept "bg-042.html" as well as "/bg-042.html". Git Bash rewrites a leading slash into a
        # Windows path; refuse that rather than guess.
        if ":" in path:
            sys.exit(f"{path}: looks like a rewritten Windows path; pass it without the leading slash")
        if not path.startswith("/"):
            path = "/" + path
        page = read_page(path)
        pub, mod = ld_dates(page)
        mod = mod or git_date(path)
        pub = pub or mod
        if not pub:
            sys.exit(f"{path}: no JSON-LD date and no git date; set it by hand")
        d.setdefault("pages", {})[path] = {"published": pub[:10], "modified": (mod or pub)[:10], "hash": content_hash(page)}
        if d.get("scope") != "all" and path not in d.setdefault("scope", []):
            d["scope"].append(path)
        print(f"seeded {path}: published {pub[:10]}, modified {(mod or pub)[:10]} (review this seed)")


def sync(d, today, dry):
    moved = 0
    paths = list(d.get("pages", {})) if d.get("scope") == "all" else d.get("scope", [])
    for path in paths:
        e = d["pages"].get(path)
        if not e:
            print(f"{path}: in scope but not seeded; run --seed {path}")
            continue
        h = content_hash(read_page(path))
        if h == e["hash"]:
            continue
        moved += 1
        print(f"{path}: content changed, modified {e['modified']} -> {today}")
        if not dry:
            e["modified"], e["hash"] = today, h
    print(f"{len(paths)} page(s) in scope, {moved} with a real content change")
    return moved


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", nargs="+")
    ap.add_argument("--date", default=dt.date.today().isoformat())
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    d = load() if os.path.exists(DATES) else {"scope": [], "pages": {}}
    if a.seed:
        seed(d, a.seed)
    else:
        sync(d, a.date, a.dry)
    if not a.dry:
        save(d)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
