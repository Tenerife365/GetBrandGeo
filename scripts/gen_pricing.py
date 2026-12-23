"""Write the home pricing table and the SoftwareApplication Offers from scripts/plans.json (GBG-GEO-05).

The table sits inside #pricing, after the plan cards, between the markers
<!-- PRICING_TABLE_START --> and <!-- PRICING_TABLE_END -->. Every number is in the raw HTML,
not behind the monthly or yearly toggle. The Offer array in the home JSON-LD is rewritten from the
same file, so every Offer price equals a visible table cell. No aggregateRating, no review, no
Product wrapper, no priceValidUntil.

Usage (from the repo root):
  python scripts/gen_pricing.py           write brandgeo/web/index.html
  python scripts/gen_pricing.py --dry     print what would change, write nothing
Then run python scripts/check_plans.py.
"""
import argparse
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLANS = os.path.join(ROOT, "scripts", "plans.json")
PAGE = os.path.join(ROOT, "brandgeo", "web", "index.html")
START = "<!-- PRICING_TABLE_START -->"
END = "<!-- PRICING_TABLE_END -->"
ANCHOR = '    <div class="trust-strip">'
OFFERS_RE = re.compile(r'(\n        "offers": \[\n)(.*?)(\n        \])', re.S)


def load():
    with open(PLANS, encoding="utf-8") as fh:
        return json.load(fh)


def public(d):
    """The plans a new customer can see. Radar closed to new customers in December 2026."""
    return [p for p in d["plans"] if p.get("public", True)]


def fmt_eur(n):
    return f"{n:,}"


def engine_cell(plans, i, labels):
    p = plans[i]
    eng = p["engines"]
    if len(eng) <= 3 or i == 0:
        return f"{len(eng)}: " + ", ".join(labels[e] for e in eng)
    prev = plans[i - 1]
    if eng == prev["engines"]:
        return f"{len(eng)}: same as {prev['name']}"
    added = [labels[e] for e in eng if e not in prev["engines"]]
    return f"{len(eng)}: {prev['name']} plus " + ", ".join(added)


def price_cell(p):
    if p.get("price_custom"):
        return "Custom offer"
    s = p.get("price_prefix", "") + fmt_eur(p["price_month"])
    if p.get("price_note"):
        s += f" ({p['price_note']})"
    return s


def table_html(d):
    labels = d["engine_labels"]
    plans = public(d)
    radar = next((p for p in plans if p["id"] == "radar"), None)
    cap = (f"BrandGEO plans, monthly prices in {d['currency']}. Engines, prompts and check cadence were checked "
           f"against the product's plan configuration on {d['checked_on_text']}.")
    if radar and radar.get("price_list_month"):
        cap += (f" Radar shows its launch price for the first 100 customers; the list price is "
                f"{d['currency']} {radar['price_list_month']} per month.")
    cap += " Google AI Mode and Google AI Overviews are asked once every 30 days on the plans that include them."
    rows = []
    for i, p in enumerate(plans):
        cells = [price_cell(p), engine_cell(plans, i, labels), str(p["prompts"]), p["cadence"].capitalize(), p["best_for"]]
        rows.append("          <tr><th scope=\"row\">" + html.escape(p["name"], quote=False) + "</th>"
                    + "".join("<td>" + html.escape(c, quote=False) + "</td>" for c in cells) + "</tr>")
    return "\n".join([
        f"    {START}",
        "    <div class=\"pricing-table-wrap\">",
        "      <table class=\"pricing-table\">",
        "        <caption>" + html.escape(cap, quote=False) + "</caption>",
        "        <thead>",
        "          <tr><th scope=\"col\">Plan</th><th scope=\"col\">Price per month (" + d["currency"] + ")</th>"
        "<th scope=\"col\">AI engines</th><th scope=\"col\">Prompts</th><th scope=\"col\">Check cadence</th>"
        "<th scope=\"col\">Best for</th></tr>",
        "        </thead>",
        "        <tbody>",
        *rows,
        "        </tbody>",
        "      </table>",
        "    </div>",
        f"    {END}",
    ])


def offers_lines(d):
    out = []
    for p in public(d):
        if p.get("price_custom"):
            continue  # no published price, so no Offer
        o = {"@type": "Offer", "name": "BrandGEO " + p["name"], "url": "https://getbrandgeo.com/#pricing",
             "price": str(p["price_month"]), "priceCurrency": d["currency"]}
        if p["price_month"] > 0:
            o["priceSpecification"] = {"@type": "UnitPriceSpecification", "price": str(p["price_month"]),
                                       "priceCurrency": d["currency"], "unitText": "MONTH"}
        out.append("          " + json.dumps(o, ensure_ascii=False))
    return ",\n".join(out)


def render(page_lf, d):
    """Return the page (LF line endings) with the table and Offers written."""
    tbl = table_html(d)
    if START in page_lf:
        a = page_lf.index(START)
        a = page_lf.rindex("\n", 0, a) + 1
        b = page_lf.index(END) + len(END)
        page_lf = page_lf[:a] + tbl + page_lf[b:]
    else:
        sec = page_lf.index('id="pricing"')
        at = page_lf.index(ANCHOR, sec)
        page_lf = page_lf[:at] + tbl + "\n\n" + page_lf[at:]
    m = OFFERS_RE.search(page_lf)
    if not m:
        sys.exit("offers array not found in the home JSON-LD")
    page_lf = page_lf[:m.start(2)] + offers_lines(d) + page_lf[m.end(2):]
    return page_lf


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    raw = open(PAGE, "rb").read()
    crlf = b"\r\n" in raw
    page = raw.decode("utf-8").replace("\r\n", "\n")
    new = render(page, load())
    if new == page:
        print("index.html already matches plans.json")
        return 0
    if a.dry:
        print("index.html would change")
        return 0
    out = new.replace("\n", "\r\n") if crlf else new
    with open(PAGE, "wb") as fh:
        fh.write(out.encode("utf-8"))
    print("wrote the pricing table and Offers into index.html")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
