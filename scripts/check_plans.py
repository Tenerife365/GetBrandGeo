"""Check the home pricing table and Offers against plans.json and planConfig.ts (GBG-GEO-05).

Fails (exit 1) when:
  - plans.json engines, prompts, cadence or names differ from PLAN_ENGINES, PLAN_PROMPTS,
    PLAN_REFRESH_CADENCE or PLAN_LABELS in brandgeo-dashboard/src/lib/planConfig.ts (read only);
  - a plans.json price differs from the price on the matching home pricing card (monthly and yearly);
  - the yearly "Save N%" label does not equal the saving the yearly card prices give;
  - index.html holds a table or Offer array other than what gen_pricing.py writes;
  - a visible table cell lacks an Offer price, or the JSON-LD carries aggregateRating, Review,
    Product or priceValidUntil.

Usage (from the repo root): python scripts/check_plans.py
"""
import html as _html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_pricing as G  # noqa: E402

TS = os.path.join(G.ROOT, "brandgeo-dashboard", "src", "lib", "planConfig.ts")


def ts_block(ts, name):
    m = re.search(r"export const " + name + r"[^=]*=\s*\{(.*?)\n\}", ts, re.S)
    if not m:
        raise SystemExit(f"FAIL: {name} not found in planConfig.ts")
    return re.sub(r"//[^\n]*", "", m.group(1))


def main():
    fails = []
    ts = open(TS, encoding="utf-8").read()
    eng = {k: re.findall(r"'([a-z_]+)'", v) for k, v in re.findall(r"(\w+)\s*:\s*\[([^\]]*)\]", ts_block(ts, "PLAN_ENGINES"))}
    prm = {k: int(v) for k, v in re.findall(r"(\w+)\s*:\s*(\d+)", ts_block(ts, "PLAN_PROMPTS"))}
    cad = dict(re.findall(r"(\w+)\s*:\s*'(\w+)'", ts_block(ts, "PLAN_REFRESH_CADENCE")))
    lab = dict(re.findall(r"(\w+)\s*:\s*'([^']+)'", ts_block(ts, "PLAN_LABELS")))
    d = G.load()
    for p in d["plans"]:
        i = p["id"]
        if eng.get(i) != p["engines"]:
            fails.append(f"{i}: engines {p['engines']} but planConfig {eng.get(i)}")
        if prm.get(i) != p["prompts"]:
            fails.append(f"{i}: prompts {p['prompts']} but planConfig {prm.get(i)}")
        if cad.get(i) != p["cadence"]:
            fails.append(f"{i}: cadence {p['cadence']} but planConfig {cad.get(i)}")
        if lab.get(i) != p["name"]:
            fails.append(f"{i}: name {p['name']} but planConfig label {lab.get(i)}")

    raw = open(G.PAGE, "rb").read().decode("utf-8").replace("\r\n", "\n")
    shown = G.public(d)
    for p in d["plans"]:
        if p not in shown and ("BrandGEO " + p["name"] in raw or 'data-checkout="%s"' % p["id"] in raw):
            fails.append(f"{p['id']}: not public in plans.json but index.html still offers it")
    # prices on the cards
    for p in shown:
        m = re.search(r'<div class="plan-name">BrandGEO ' + re.escape(p["name"]) + r'</div>(.*?)<div class="plan-sub-row">', raw, re.S)
        if not m:
            fails.append(f"{p['id']}: no pricing card named BrandGEO {p['name']}")
            continue
        block = m.group(1)
        if p.get("price_custom"):
            if "plan-price-custom" not in block or "&#x20AC;" in block:
                fails.append(f"{p['id']}: plans.json says custom price but the card shows a figure")
            continue
        mm = re.search(r'class="plan-price(?: billing-monthly)?"[^>]*>&#x20AC;([\d,]+)', block)
        if not mm or int(mm.group(1).replace(",", "")) != p["price_month"]:
            fails.append(f"{p['id']}: card monthly {mm.group(1) if mm else None} but plans.json {p['price_month']}")
        my = re.search(r'class="plan-price billing-yearly"[^>]*>&#x20AC;([\d,]+)', block)
        cy = int(my.group(1).replace(",", "")) if my else None
        if cy != p.get("price_year"):
            fails.append(f"{p['id']}: card yearly {cy} but plans.json {p.get('price_year')}")
        if p.get("price_list_month"):
            ml = re.search(r"List &#x20AC;(\d+)/mo", block)
            if not ml or int(ml.group(1)) != p["price_list_month"]:
                fails.append(f"{p['id']}: card list price {ml.group(1) if ml else None} but plans.json {p['price_list_month']}")
    # yearly saving label
    lbl = re.search(r'<span class="savings-pill">Save (\d+)%</span>', raw)
    for p in d["plans"]:
        if p.get("price_year"):
            pct = round((12 * p["price_month"] - p["price_year"]) * 100 / (12 * p["price_month"]))
            if not lbl or int(lbl.group(1)) != pct:
                fails.append(f"{p['id']}: yearly saving is {pct}% but the toggle says {lbl.group(1) if lbl else None}%")
    # table and offers equal the generator output
    if G.render(raw, d) != raw:
        fails.append("index.html table or Offers differ from gen_pricing.py output (run python scripts/gen_pricing.py)")
    sec = re.search(r'id="pricing"(.*?)(?=<section\b|<footer\b|$)', raw, re.S)
    tbls = re.findall(r"<table\b.*?</table>", sec.group(1), re.S) if sec else []
    if len(tbls) != 1:
        fails.append(f"#pricing holds {len(tbls)} tables, want 1")
    else:
        body = re.findall(r"<tbody>(.*?)</tbody>", tbls[0], re.S)
        rows = len(re.findall(r"<tr\b", body[0])) if body else 0
        if rows != len(shown):
            fails.append(f"table has {rows} body rows, want {len(shown)}")
        cells = set(x.replace(",", "") for x in re.findall(r"\d[\d,]*", _html.unescape(re.sub(r"<[^>]+>", " ", tbls[0]))))
        ld = "".join(re.findall(r'<script type="application/ld\+json">(.*?)</script>', raw, re.S))
        prices = set(re.findall(r'"price": "(\d+)"', ld))
        if not prices or not prices <= cells:
            fails.append(f"Offer prices {sorted(prices)} not all in table cells")
        for bad in ("aggregateRating", '"Review"', '"Product"', "priceValidUntil"):
            if bad in ld:
                fails.append(f"home JSON-LD carries {bad}")
    if fails:
        for f in fails:
            print("FAIL: " + f)
        return 1
    print(f"PASS: plans.json equals planConfig.ts for {len(d['plans'])} plans (engines, prompts, cadence, labels); "
          "card prices equal plans.json; Save label equals the yearly prices; table and Offers equal gen_pricing.py output")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
