"""Write sitemap.xml lastmod values from scripts/content-dates.json (GBG-GEO-03).

For every page in the scope of content-dates.json: <lastmod> becomes its `modified` date and the
<changefreq> and <priority> lines are dropped (Google ignores both). Entries outside the scope are
left byte for byte as they are. On 15 Dec 2026 the scope is one article URL; see sync_dates.py.

Usage (from the repo root):
  python scripts/sync_sitemap.py          write brandgeo/web/sitemap.xml
  python scripts/sync_sitemap.py --dry    report, write nothing
"""
import argparse
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sync_dates import WEB, in_scope, load  # noqa: E402

SITEMAP = os.path.join(WEB, "sitemap.xml")
URL_RE = re.compile(r"(?P<indent>[ \t]*)<url>\s*<loc>https://getbrandgeo\.com(?P<path>/[^<]*)</loc>.*?</url>", re.S)


def rewrite(text, d):
    changed = []

    def one(m):
        path = m.group("path")
        e = d.get("pages", {}).get(path)
        if not in_scope(d, path) or not e:
            return m.group(0)
        ind = m.group("indent")
        new = (f"{ind}<url>\n{ind}  <loc>https://getbrandgeo.com{path}</loc>\n"
               f"{ind}  <lastmod>{e['modified']}</lastmod>\n{ind}</url>")
        if new != m.group(0):
            changed.append(path)
        return new

    return URL_RE.sub(one, text), changed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    raw = open(SITEMAP, "rb").read()
    crlf = b"\r\n" in raw
    text = raw.decode("utf-8").replace("\r\n", "\n")
    new, changed = rewrite(text, load())
    for p in changed:
        print(f"{'would rewrite' if a.dry else 'rewrote'} {p}")
    print(f"{len(changed)} sitemap entr{'y' if len(changed) == 1 else 'ies'} changed")
    if changed and not a.dry:
        out = new.replace("\n", "\r\n") if crlf else new
        with open(SITEMAP, "wb") as fh:
            fh.write(out.encode("utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
