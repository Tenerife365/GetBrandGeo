"""Age check for the comparison fact rows (GBG-GEO-12).

Every row in scripts/comparisons.json has a read date. A comparison is only worth publishing while its
facts are current, so:
  - a row read more than 30 days ago is listed (WARN) and should be re-read on the competitor's own page;
  - a row read more than 45 days ago FAILS (exit 1), which fails the push through check_date_parity.py.
A completed re-check changes `read_on` (and `checked_on`), then run gen_compare.py. The visible
"Checked on" date is a real content change, so the sitemap lastmod of the page moves with it.

Usage (from the repo root):
  python scripts/comparison_recheck.py            list rows older than 30 days (exit 0)
  python scripts/comparison_recheck.py --check    also print the verdict; exit 1 at 45 days or more
  python scripts/comparison_recheck.py --today 2027-01-20   judge as of another date
"""
import argparse
import datetime as dt
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_compare as G  # noqa: E402

WARN_DAYS = 30
FAIL_DAYS = 45


def age_rows(today, data=None):
    data = data or G.load()
    out = []
    for slug, page in data["pages"].items():
        for r in page["rows"]:
            d = dt.date.fromisoformat(r.get("read_on", data["checked_on"]))
            out.append((slug, r["id"], d, (today - d).days))
    return out


def check(today, verify_pages=True):
    """Return (warns, fails) as lists of strings."""
    data = G.load()
    warns, fails = [], []
    for slug, rid, d, age in age_rows(today, data):
        if age > FAIL_DAYS:
            fails.append(f"{slug}: row {rid} read {d} is {age} days old (fail at more than {FAIL_DAYS}); re-read it and run gen_compare.py")
        elif age > WARN_DAYS:
            warns.append(f"{slug}: row {rid} read {d} is {age} days old (warn at more than {WARN_DAYS})")
    if verify_pages:
        smap = open(os.path.join(G.WEB, "sitemap.xml"), encoding="utf-8").read().replace("\r\n", "\n")
        for slug in data["pages"]:
            if G.render_page(slug, data) != open(os.path.join(G.WEB, slug), "rb").read().decode("utf-8"):
                fails.append(f"{slug}: page differs from gen_compare.py output (run python scripts/gen_compare.py)")
            m = re.search(r"<loc>https://getbrandgeo\.com/" + re.escape(slug) + r"</loc>\s*<lastmod>([^<]+)</lastmod>", smap)
            newest = max(r.get("read_on", data["checked_on"]) for r in data["pages"][slug]["rows"])
            if not m or m.group(1)[:10] < newest:
                fails.append(f"{slug}: sitemap lastmod {m.group(1) if m else None} is older than the newest read date {newest}")
    return warns, fails


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--today", default=None)
    a = ap.parse_args()
    today = dt.date.fromisoformat(a.today) if a.today else dt.date.today()
    old = [x for x in age_rows(today) if x[3] > WARN_DAYS]
    if not old:
        print(f"No comparison row is older than {WARN_DAYS} days as of {today}.")
    for slug, rid, d, age in sorted(old, key=lambda x: -x[3]):
        print(f"{slug}\t{rid}\tread {d}\t{age} days")
    if a.check:
        warns, fails = check(today)
        for w in warns:
            print("WARN: " + w)
        for f in fails:
            print("FAIL: " + f)
        if not fails:
            print("PASS: comparison rows within 45 days, pages equal gen_compare.py output, sitemap lastmod covers the read dates")
        return 1 if fails else 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
