"""Apply scripts/index-policy.json: which pages of getbrandgeo.com stay out of the search index.

A page listed under "noindex" gets <meta name="robots" content="noindex, follow"> right after its viewport
tag and leaves sitemap.xml. Every other page is indexable: the tag this script wrote is taken out again, so
to bring a page back, delete its line from the JSON and run the script. The page stays online either way,
and links on it are still followed. New articles are not listed, so they are indexable from day one;
build_articles.py calls stamp(), so a rebuild of a listed article keeps the tag.

Usage (from the repo root):
  python scripts/index_policy.py           write the pages and brandgeo/web/sitemap.xml
  python scripts/index_policy.py --check   exit 1 when a page or the sitemap disagrees with the policy
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
POLICY = os.path.join(ROOT, "scripts", "index-policy.json")
SITEMAP = os.path.join(WEB, "sitemap.xml")
TAG = '<meta name="robots" content="noindex, follow">'
LINE_RE = re.compile(r"[ \t]*" + re.escape(TAG) + r"\r?\n")
ROBOTS_RE = re.compile(r'<meta name="robots" content="([^"]*)"')
VIEWPORT_RE = re.compile(r'([ \t]*)<meta name="viewport"[^>]*>(\r?\n)')
URL_RE = re.compile(r"[ \t]*<url>\s*<loc>https://getbrandgeo\.com(/[^<]*)</loc>.*?</url>\r?\n", re.S)
# Never in the sitemap: thank-you and welcome screens, site verification files, an internal tool.
UTILITY = re.compile(r"^/(thanks|welcome|article-builder|naver[0-9a-f]+|yandex_[0-9a-f]+)\.html$")


def load():
    with open(POLICY, encoding="utf-8") as fh:
        return set(json.load(fh)["noindex"])


def stamp(path, text, listed=None):
    """Return the page text with the tag present exactly when the policy lists the path (/bg-001.html)."""
    listed = load() if listed is None else listed
    text = LINE_RE.sub("", text)
    if path not in listed:
        return text
    m = VIEWPORT_RE.search(text)
    if not m:
        raise SystemExit(f"{path}: no viewport tag to place the robots tag after")
    return text[:m.end()] + m.group(1) + TAG + m.group(2) + text[m.end():]


def pages():
    for d, _, files in os.walk(WEB):
        for f in files:
            if f.endswith(".html"):
                rel = "/" + os.path.relpath(os.path.join(d, f), WEB).replace("\\", "/")
                yield re.sub(r"(^|/)index\.html$", r"\1", rel), os.path.join(d, f)


def main():
    check = "--check" in sys.argv[1:]
    listed, fails, wrote, seen = load(), [], 0, {}
    for path, fname in sorted(pages()):
        with open(fname, encoding="utf-8", newline="") as fh:
            old = fh.read()
        seen[path] = old
        new = stamp(path, old, listed)
        if new != old:
            if check:
                fails.append(f"{path}: robots tag does not match the policy")
            else:
                with open(fname, "w", encoding="utf-8", newline="") as fh:
                    fh.write(new)
                seen[path] = new
                wrote += 1
    for path in sorted(listed - set(seen)):
        fails.append(f"{path}: in the policy but not in brandgeo/web")

    with open(SITEMAP, encoding="utf-8", newline="") as fh:
        old = fh.read()
    new = URL_RE.sub(lambda m: "" if m.group(1) in listed or m.group(1) not in seen else m.group(0), old)
    if new != old:
        if check:
            fails.append("sitemap.xml holds pages that are listed as noindex or do not exist")
        else:
            with open(SITEMAP, "w", encoding="utf-8", newline="") as fh:
                fh.write(new)
    locs = re.findall(r"<loc>https://getbrandgeo\.com(/[^<]*)</loc>", new)
    if len(locs) != len(set(locs)):
        fails.append("sitemap.xml holds a page twice")
    for path, text in sorted(seen.items()):
        r = ROBOTS_RE.search(text)
        blocked = bool(r) and "noindex" in r.group(1)
        if not blocked and path not in locs and not UTILITY.match(path):
            fails.append(f"{path}: indexable but not in sitemap.xml")
        if blocked and path in locs:
            fails.append(f"{path}: noindex but in sitemap.xml")
    for f in fails:
        print("FAIL: " + f)
    if not fails:
        print(f"PASS: {len(listed)} pages carry noindex, follow; sitemap.xml lists the {len(locs)} indexable pages; {wrote} page(s) written")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
