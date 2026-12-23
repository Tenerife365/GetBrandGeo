"""Date parity check for getbrandgeo.com (GBG-GEO-03). Run before every push; exit 1 fails the push.

For every page in the scope of scripts/content-dates.json:
  - JSON-LD datePublished and dateModified equal the json values;
  - each of them appears as a visible <time datetime> value on the page;
  - article:modified_time, when present, equals dateModified;
  - the sitemap <lastmod> equals dateModified, with no changefreq or priority left;
  - the stored content hash equals the page's current hash (a content change without a date
    move means sync_dates.py was not run);
  - a generated article equals what build_articles.py renders now (a stale build fails).
For the whole sitemap: no lastmod after today.

Usage (from the repo root): python scripts/check_date_parity.py
"""
import datetime as dt
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sync_dates import WEB, content_hash, in_scope, ld_dates, load, read_page  # noqa: E402
from index_policy import stamp  # noqa: E402


def generated():
    try:
        from articles_content import ARTICLES
        from articles_content_daily import ARTICLES_DAILY
    except ImportError:
        return {}
    return {"/" + a["slug"] + ".html": a for a in ARTICLES + ARTICLES_DAILY}


def main():
    d = load()
    smap = open(os.path.join(WEB, "sitemap.xml"), encoding="utf-8").read().replace("\r\n", "\n")
    entries = {m.group(1): m.group(0) for m in re.finditer(r"<url>\s*<loc>https://getbrandgeo\.com(/[^<]*)</loc>.*?</url>", smap, re.S)}
    gen = generated()
    import build_articles as B
    fails, n = [], 0
    paths = list(d.get("pages", {})) if d.get("scope") == "all" else d.get("scope", [])
    for path in paths:
        n += 1
        e = d.get("pages", {}).get(path)
        if not e:
            fails.append(f"{path}: in scope but not seeded")
            continue
        page = read_page(path)
        pub, mod = ld_dates(page)
        if (pub or "")[:10] != e["published"] or (mod or "")[:10] != e["modified"]:
            fails.append(f"{path}: JSON-LD {pub} / {mod} but content-dates.json {e['published']} / {e['modified']}")
        times = [t[:10] for t in re.findall(r'<time\b[^>]*datetime="([^"]+)"', page)]
        for v in {e["published"], e["modified"]}:
            if v not in times:
                fails.append(f"{path}: {v} is not a visible <time datetime> (found {times})")
        amt = re.search(r'<meta property="article:modified_time" content="([^"]+)"', page)
        if amt and amt.group(1)[:10] != e["modified"]:
            fails.append(f"{path}: article:modified_time {amt.group(1)} but modified {e['modified']}")
        se = entries.get(path)
        if not se and '<meta name="robots" content="noindex' in page:
            pass  # kept out of the index on purpose, see scripts/index-policy.json
        elif not se:
            fails.append(f"{path}: not in sitemap.xml")
        else:
            lm = re.search(r"<lastmod>([^<]+)</lastmod>", se)
            if not lm or lm.group(1)[:10] != e["modified"]:
                fails.append(f"{path}: sitemap lastmod {lm.group(1) if lm else None} but modified {e['modified']}")
            if "<changefreq>" in se or "<priority>" in se:
                fails.append(f"{path}: sitemap entry still has changefreq or priority")
        if content_hash(page) != e["hash"]:
            fails.append(f"{path}: content changed but modified did not move (run python scripts/sync_dates.py)")
        if path in gen and stamp(path, B.render(gen[path])) != page:
            fails.append(f"{path}: page differs from build_articles.py output (rebuild)")
    today = dt.date.today().isoformat()
    future = [p for p, se in entries.items() if (re.search(r"<lastmod>([^<]+)</lastmod>", se) or [None, ""])[1][:10] > today]
    if future:
        fails.append(f"sitemap: {len(future)} lastmod value(s) after today: {future[:5]}")
    import comparison_recheck as R  # GBG-GEO-12: comparison rows warn at 30 days, fail at 45
    cwarns, cfails = R.check(dt.date.today())
    for w in cwarns:
        print("WARN: " + w)
    fails += cfails
    for f in fails:
        print("FAIL: " + f)
    if not fails:
        print(f"PASS: {n} page(s) in scope; visible <time>, JSON-LD, article:modified_time and sitemap lastmod carry one value; no unrecorded content change; no future lastmod; comparison rows within 45 days")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
