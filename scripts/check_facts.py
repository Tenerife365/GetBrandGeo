"""Check the home page engine fact against planConfig.ts (GBG-GEO-04).

Reads PLAN_ENGINES from brandgeo-dashboard/src/lib/planConfig.ts (read only), compares it with
scripts/facts.json, checks that every sentence in facts.json states the engine counts that
planConfig gives, and checks that brandgeo/web/index.html carries those sentences verbatim
(JSON-LD Organization, WebSite and SoftwareApplication descriptions, meta and og descriptions,
the hero definition line). Exit 1 on any mismatch.

Usage (from the repo root): python scripts/check_facts.py
"""
import html as _html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLANCONFIG = os.path.join(ROOT, "brandgeo-dashboard", "src", "lib", "planConfig.ts")
FACTS = os.path.join(ROOT, "scripts", "facts.json")
PAGE = os.path.join(ROOT, "brandgeo", "web", "index.html")
WORDS = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine"}


def read(p):
    with open(p, encoding="utf-8") as fh:
        return fh.read()


def plan_engines_from_ts(ts):
    m = re.search(r"export const PLAN_ENGINES[^=]*=\s*\{(.*?)\n\}", ts, re.S)
    if not m:
        raise SystemExit("FAIL: PLAN_ENGINES block not found in planConfig.ts")
    body = re.sub(r"//[^\n]*", "", m.group(1))
    out = {}
    for plan, lst in re.findall(r"(\w+)\s*:\s*\[([^\]]*)\]", body):
        out[plan] = re.findall(r"'([a-z_]+)'", lst)
    return out


def ld_descriptions(page):
    descs = {}
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
        data = json.loads(block)
        nodes = data.get("@graph", [data]) if isinstance(data, dict) else data
        for n in nodes:
            t = n.get("@type")
            for want in ("Organization", "WebSite", "SoftwareApplication"):
                if t == want or (isinstance(t, list) and want in t):
                    descs.setdefault(want, []).append(n.get("description"))
    return descs


def main():
    fails = []
    ts = plan_engines_from_ts(read(PLANCONFIG))
    facts = json.loads(read(FACTS))
    for plan, engines in facts["plan_engines"].items():
        if ts.get(plan) != engines:
            fails.append(f"plan {plan}: facts.json {engines} but planConfig.ts {ts.get(plan)}")
    for plan in ("free", "radar", "essentials", "growth", "growth_pro", "managed"):
        if plan not in facts["plan_engines"]:
            fails.append(f"plan {plan} missing from facts.json")
    g, gp = len(ts.get("growth", [])), len(ts.get("growth_pro", []))
    top = max(len(ts.get(p, [])) for p in ("free", "radar", "essentials", "growth", "growth_pro", "managed"))
    need = [f"{WORDS[g]} engines on Growth", f"{WORDS[gp]} ", "Growth PRO and above"]
    for key in ("sentence", "hero", "short"):
        s = facts[key]
        # The hero line names the ceiling only ("up to seven AI engines", checked below); the plan
        # split stands in the pricing cards right under it since the agency page of 2026-12-24.
        for n in need if key != "hero" else ["up to %s AI engines" % WORDS[top]]:
            if n not in s:
                fails.append(f"facts.json {key} lacks '{n}' (planConfig: Growth {g}, Growth PRO {gp})")
        m = re.search(r"up to (\w+) AI engines", s)
        if m and m.group(1) != WORDS[top]:
            fails.append(f"facts.json {key} says 'up to {m.group(1)}' but the largest live plan has {top}")
        if "\u2013" in s or "\u2014" in s:
            fails.append(f"facts.json {key} carries a dash character")
    labels = facts["engine_labels"]
    for e in ts.get("growth", []):
        if labels.get(e) and labels[e] not in facts["sentence"]:
            fails.append(f"sentence does not name Growth engine {labels[e]}")
    for e in set(ts.get("growth_pro", [])) - set(ts.get("growth", [])):
        if labels.get(e) and labels[e] not in facts["sentence"]:
            fails.append(f"sentence does not name Growth PRO engine {labels[e]}")

    page = read(PAGE)
    descs = ld_descriptions(page)
    for t in ("Organization", "WebSite", "SoftwareApplication"):
        got = descs.get(t, [])
        if len(got) != 1:
            fails.append(f"index.html: expected one {t} node, found {len(got)}")
        elif got[0] != facts["sentence"]:
            fails.append(f"index.html: {t} description differs from facts.json sentence")
    for attr, name in (("name", "description"), ("property", "og:description")):
        m = re.search(r'<meta %s="%s" content="([^"]*)"' % (attr, re.escape(name)), page)
        if not m or _html.unescape(m.group(1)) != facts["short"]:
            fails.append(f"index.html: meta {name} differs from facts.json short")
    m = re.search(r'<p class="quick-answer">(.*?)</p>', page, re.S)
    if not m or _html.unescape(m.group(1)).strip() != facts["hero"]:
        fails.append("index.html: p.quick-answer differs from facts.json hero")

    if fails:
        for f in fails:
            print("FAIL: " + f)
        return 1
    print(f"PASS: planConfig.ts PLAN_ENGINES equals facts.json for 6 plans (Growth {g}, Growth PRO {gp}); "
          "index.html carries the sentence in 3 JSON-LD descriptions, the short form in meta and og, the hero line")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
