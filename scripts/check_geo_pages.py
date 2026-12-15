"""Per page data check and batch gate for the city and industry pages (GBG-GEO-17 and GBG-GEO-18).

Run before every push that touches an `ai-visibility-for-*.html` page or scripts/geo-runs. Exit 1 fails.

What it checks (J5, gate rule 5):
  1. Every ai-visibility-for-*.html page has one scripts/geo-runs/<slug>.json and the other way round.
  2. Required fields. A city page needs run_date, engines_queried, engines, prompt_count, prompts (as many as
     prompt_count), brands, mention_rule, results, finding, limitation. An industry page cites third party
     research and has no BrandGEO run, so it needs data_basis, finding, limitation and a missing_fields list
     that names every field it leaves out (the check fails on a field that is absent but not listed).
  3. The results array of each page differs from every sibling (sha256 of the normalised array).
  4. Body text similarity (TF-IDF cosine, standard library) between any two of the pages is under 0.75.
  5. A page that carries <section id="data-run"> carries exactly what gen_geo_data_run.render() makes from its
     json, with a <dl>, a <time datetime>, a <details> block and no ranking claim.
  6. No em or en dash in any json.
  7. The batch gate (scripts/batch-gate.json): a geo slug on disk that no batch lists fails, and a batch
     registered after batch N-1 fails unless batch N-1 has gsc_read_file, read_on (28 days or more after it
     went live), verdict "go" and approved_by (decision w: CST-GSC fills them).

Usage (from the repo root):
  python scripts/check_geo_pages.py            all checks on the working tree
  python scripts/check_geo_pages.py --self-test  also prove the gate refuses a fake 38th slug
"""
import argparse
import datetime as dt
import hashlib
import json
import math
import os
import re
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen_geo_data_run as G  # noqa: E402

ROOT = os.path.dirname(HERE)
WEB = os.path.join(ROOT, "brandgeo", "web")
RUNS = os.path.join(HERE, "geo-runs")
GATE = os.path.join(HERE, "batch-gate.json")
SIM_MAX = 0.75
DASH = re.compile("[" + chr(0x2013) + chr(0x2014) + "]")
CITY_REQ = ["slug", "kind", "page", "place", "run_date", "run_record", "engines_queried", "engines", "answers_recorded",
            "usable_answers", "prompt_count", "prompt_design", "prompts", "brands", "mention_rule", "results",
            "finding", "limitation", "missing_fields"]
INDUSTRY_REQ = ["slug", "kind", "page", "place", "data_basis", "data_basis_note", "finding", "limitation", "missing_fields"]
INDUSTRY_OPTIONAL = ["run_date", "engines_queried", "prompt_count", "prompts", "brands", "mention_rule", "results"]
RANK_CLAIM = re.compile(r"\b(rank higher|ranking factor|guarantee[sd]?|get cited|improve your rank|boost your rank)\b", re.I)


def pages_on_disk(web=WEB):
    return sorted(f[:-5] for f in os.listdir(web) if f.startswith("ai-visibility-for-") and f.endswith(".html"))


def load_runs(runs=RUNS):
    out = {}
    for f in sorted(os.listdir(runs)):
        if f.endswith(".json"):
            with open(os.path.join(runs, f), encoding="utf-8") as fh:
                out[f[:-5]] = json.load(fh)
    return out


def results_hash(d):
    norm = json.dumps(d.get("results", []), sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()[:16]


def body_text(slug, web=WEB):
    with open(os.path.join(web, slug + ".html"), encoding="utf-8") as fh:
        t = fh.read().replace("\r\n", "\n")
    a, b = t.find("<h1"), t.find("<footer")
    t = t[a if a >= 0 else 0:b if b >= 0 else len(t)]
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", t, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    import html as _h
    return _h.unescape(t)


def similarity_max(texts):
    """Pairwise TF-IDF cosine. Returns (max_value, (slug_a, slug_b))."""
    toks = {k: Counter(re.findall(r"[a-z][a-z'\-]{2,}", v.lower())) for k, v in texts.items()}
    n = len(toks)
    df = Counter(w for c in toks.values() for w in c)
    vec, norm = {}, {}
    for k, c in toks.items():
        v = {w: (1 + math.log(f)) * (math.log((1 + n) / (1 + df[w])) + 1) for w, f in c.items()}
        vec[k] = v
        norm[k] = math.sqrt(sum(x * x for x in v.values())) or 1.0
    best, pair = 0.0, None
    keys = sorted(vec)
    for i, a in enumerate(keys):
        for b in keys[i + 1:]:
            small, large = (vec[a], vec[b]) if len(vec[a]) < len(vec[b]) else (vec[b], vec[a])
            dot = sum(x * large.get(w, 0.0) for w, x in small.items())
            s = dot / (norm[a] * norm[b])
            if s > best:
                best, pair = s, (a, b)
    return best, pair


def check_fields(slug, d):
    f = []
    if d.get("slug") != slug:
        f.append(f"{slug}: json slug is {d.get('slug')!r}")
    kind = d.get("kind")
    if kind not in ("city", "industry"):
        return f + [f"{slug}: kind must be city or industry, got {kind!r}"]
    req = CITY_REQ if kind == "city" else INDUSTRY_REQ
    for k in req:
        if k not in d or d[k] in (None, "", []) and k != "missing_fields":
            f.append(f"{slug}: required field {k} is missing or empty")
    if f:
        return f
    if d["page"] != f"/{slug}.html":
        f.append(f"{slug}: page is {d['page']!r}")
    if kind == "city":
        try:
            dt.date.fromisoformat(d["run_date"])
        except ValueError:
            f.append(f"{slug}: run_date {d['run_date']!r} is not an ISO date")
        if len(d["prompts"]) != d["prompt_count"] or len(set(d["prompts"])) != len(d["prompts"]):
            f.append(f"{slug}: prompt_count {d['prompt_count']} does not match {len(d['prompts'])} distinct prompts")
        if d["engines_queried"] != [e["engine"] for e in d["engines"]]:
            f.append(f"{slug}: engines_queried does not match the engines list")
        if sum(e["answers_recorded"] for e in d["engines"]) != d["answers_recorded"] or sum(e["usable_answers"] for e in d["engines"]) != d["usable_answers"]:
            f.append(f"{slug}: answer totals do not equal the per engine sums")
        for r in d["results"]:
            for k in ("category", "top_names", "engine_agreement"):
                if not r.get(k):
                    f.append(f"{slug}: a results row lacks {k}")
        b = d["brands"]
        if not isinstance(b.get("distinct_names_extracted"), int) or b["distinct_names_extracted"] < 1:
            f.append(f"{slug}: brands.distinct_names_extracted must be a positive integer")
        if "single run" not in d["limitation"].lower():
            f.append(f"{slug}: limitation must say single run")
        if d["missing_fields"]:
            f.append(f"{slug}: a city page lists missing fields {d['missing_fields']}")
    else:
        if d["data_basis"] != "cited_third_party_research":
            f.append(f"{slug}: industry data_basis must be cited_third_party_research")
        for k in INDUSTRY_OPTIONAL:
            if k not in d and k not in d["missing_fields"]:
                f.append(f"{slug}: field {k} is absent but not listed in missing_fields")
            if k in d and k in d["missing_fields"]:
                f.append(f"{slug}: field {k} is present and also listed in missing_fields")
        for k in ("run_date", "engines_queried", "prompts"):
            if k in d:
                f.append(f"{slug}: an industry page has no BrandGEO run, so {k} must not be present")
    return f


def gate_failures(slugs, gate, today=None):
    """slugs: the geo slugs on disk. gate: the parsed batch-gate.json. Returns a list of failure strings."""
    fails = []
    batches = gate.get("batches", [])
    known = {s for b in batches for s in b.get("slugs", [])}
    for s in sorted(set(slugs) - known):
        fails.append(f"gate: {s} is on disk but no batch in batch-gate.json lists it; a new geo slug needs a registered batch after a filled gate on the previous batch")
    for i, b in enumerate(batches):
        if i == 0:
            continue
        prev = batches[i - 1]
        miss = []
        if not (prev.get("gsc_read_file") or "").strip():
            miss.append("gsc_read_file")
        ro = prev.get("read_on")
        live = prev.get("went_live_on")
        try:
            rod = dt.date.fromisoformat(ro) if ro else None
        except ValueError:
            rod = None
        if rod is None:
            miss.append("read_on")
        else:
            try:
                if live and (rod - dt.date.fromisoformat(live)).days < 28:
                    miss.append("read_on (under 28 days after went_live_on)")
            except ValueError:
                miss.append("went_live_on")
            if today and rod > today:
                miss.append("read_on (in the future)")
        if prev.get("verdict") != "go":
            miss.append("verdict (must be go)")
        if not (prev.get("approved_by") or "").strip():
            miss.append("approved_by")
        if miss:
            fails.append(f"gate: batch {b.get('id', i)} is registered but batch {prev.get('id', i - 1)} has not passed its gate: {', '.join(miss)}")
    return fails


def check_data_run(slug, d, web=WEB):
    """Pages that carry the section must carry render(json)."""
    with open(os.path.join(web, slug + ".html"), encoding="utf-8") as fh:
        t = fh.read().replace("\r\n", "\n")
    m = G.SECTION_RE.search(t)
    if not m:
        return None, []
    f = []
    sec = m.group(0)
    if d.get("kind") != "city":
        return True, [f"{slug}: data-run section on a page with no run record"]
    if sec != G.render(d):
        f.append(f"{slug}: data-run section differs from what gen_geo_data_run.py renders from the json")
    for needle, what in (("<dl ", "a <dl>"), ('<time datetime="', "a <time datetime>"), ("<details>", "a <details> block")):
        if needle not in sec:
            f.append(f"{slug}: data-run section lacks {what}")
    if RANK_CLAIM.search(sec):
        f.append(f"{slug}: data-run section reads like a ranking claim: {RANK_CLAIM.search(sec).group(0)!r}")
    return True, f


def check_hub(slugs, web=WEB):
    """The data hub lists exactly the geo pages on disk, each link resolves to a file, and it equals its generator."""
    import gen_data_hub as H
    path = os.path.join(web, H.NAME)
    if not os.path.exists(path):
        return ["hub: " + H.NAME + " is missing"], []
    with open(path, encoding="utf-8") as fh:
        t = fh.read().replace("\r\n", "\n")
    f, info = [], []
    links = set(re.findall(r'href="/(ai-visibility-for-[a-z\-]+)\.html"', t))
    if links != set(slugs):
        f.append(f"hub: links differ from the pages on disk: missing {sorted(set(slugs) - links)[:3]}, extra {sorted(links - set(slugs))[:3]}")
    for l in sorted(links):
        if not os.path.exists(os.path.join(web, l + ".html")):
            f.append(f"hub: {l}.html does not exist")
    info.append(f"INFO: hub lists {len(links)} geo page links, all resolving to files in the web folder" if not f else "")
    if t != H.render().replace("\r\n", "\n"):
        f.append("hub: page differs from what gen_data_hub.py renders from the json")
    for needle in ("<time datetime=", "<table"):
        if needle not in t:
            f.append(f"hub: lacks {needle}")
    for name, why in (("ai-visibility-index-2026-07.html", "the Index page"), ("index.html", "the home footer")):
        with open(os.path.join(web, name), encoding="utf-8") as fh:
            if 'href="/' + H.NAME + '"' not in fh.read():
                f.append(f"hub: {why} does not link to it")
    with open(os.path.join(web, "blog.html"), encoding="utf-8") as fh:
        if H.NAME in fh.read():
            f.append("hub: blog.html links to it (held until the structural window)")
    back = [s for s in slugs if H.NAME in open(os.path.join(web, s + ".html"), encoding="utf-8").read()]
    info.append(f"INFO: {len(back)} of {len(slugs)} geo pages link back to the hub (the 37 pages get no back link until the structural window)")
    return f, [i for i in info if i]


def self_test():
    """The gate must refuse a fake 38th slug and accept it only behind a filled gate."""
    base = {"batches": [{"id": 0, "slugs": ["ai-visibility-for-a"], "went_live_on": "2026-07-25",
                         "gsc_read_file": None, "read_on": None, "verdict": None, "approved_by": None}]}
    fake = "ai-visibility-for-fake38"
    out, ok = [], True

    def expect(name, fails, want_fail):
        nonlocal ok
        good = bool(fails) == want_fail
        ok = ok and good
        out.append(f"{'PASS' if good else 'FAIL'}: self-test {name}: {'refused' if fails else 'accepted'}"
                   + (f" ({fails[0][:110]})" if fails else ""))

    expect("existing slugs only", gate_failures(["ai-visibility-for-a"], base), False)
    expect("38th slug, not registered", gate_failures(["ai-visibility-for-a", fake], base), True)
    reg = json.loads(json.dumps(base))
    reg["batches"].append({"id": 1, "slugs": [fake]})
    expect("38th slug registered, batch 0 gate empty", gate_failures(["ai-visibility-for-a", fake], reg), True)
    fill = json.loads(json.dumps(reg))
    fill["batches"][0].update(gsc_read_file="_gsc-specialist/properties/getbrandgeo/read.md", read_on="2026-08-30", verdict="go", approved_by="CST-GSC")
    expect("38th slug registered, gate filled and 28 days read", gate_failures(["ai-visibility-for-a", fake], fill), False)
    hold = json.loads(json.dumps(fill))
    hold["batches"][0]["verdict"] = "hold"
    expect("gate filled but verdict hold", gate_failures(["ai-visibility-for-a", fake], hold), True)
    early = json.loads(json.dumps(fill))
    early["batches"][0]["read_on"] = "2026-08-04"
    expect("gate filled but read 10 days after live", gate_failures(["ai-visibility-for-a", fake], early), True)
    return ok, out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--web", default=WEB)
    ap.add_argument("--runs", default=RUNS)
    ap.add_argument("--gate", default=GATE)
    a = ap.parse_args()
    fails, lines, gate_note = [], [], "gate not present"
    slugs = pages_on_disk(a.web)
    runs = load_runs(a.runs)
    for s in sorted(set(slugs) - set(runs)):
        fails.append(f"{s}: page has no geo-runs json")
    for s in sorted(set(runs) - set(slugs)):
        fails.append(f"{s}: json has no page")
    for s in sorted(set(slugs) & set(runs)):
        fails += check_fields(s, runs[s])
    n_city = sum(1 for d in runs.values() if d.get("kind") == "city")
    n_ind = sum(1 for d in runs.values() if d.get("kind") == "industry")
    lines.append(f"INFO: {len(slugs)} pages, {len(runs)} json files ({n_city} city, {n_ind} industry)")
    # dashes
    for s in runs:
        with open(os.path.join(a.runs, s + ".json"), encoding="utf-8") as fh:
            if DASH.search(fh.read()):
                fails.append(f"{s}: em or en dash in the json")
    # sibling results hash
    seen = {}
    for s, d in sorted(runs.items()):
        if "results" not in d:
            continue
        h = results_hash(d)
        if h in seen:
            fails.append(f"{s}: results array equals the one on {seen[h]}")
        seen[h] = s
    lines.append(f"INFO: {len(seen)} distinct results arrays across {sum(1 for d in runs.values() if 'results' in d)} pages with results")
    # similarity
    texts = {s: body_text(s, a.web) for s in slugs}
    best, pair = similarity_max(texts)
    lines.append(f"INFO: max body similarity (TF-IDF cosine) {best:.3f} between {pair[0]} and {pair[1]} (limit {SIM_MAX})")
    if best >= SIM_MAX:
        fails.append(f"similarity: {pair[0]} and {pair[1]} reach {best:.3f}, limit {SIM_MAX}")
    # data-run sections
    with_sec = []
    for s in sorted(set(slugs) & set(runs)):
        has, f = check_data_run(s, runs[s], a.web)
        if has:
            with_sec.append(s)
        fails += f
    lines.append(f"INFO: data-run section rendered on {len(with_sec)} page(s): {', '.join(with_sec) or 'none'}")
    hf, hi = check_hub(slugs, a.web)
    fails += hf
    lines += hi
    # gate
    if os.path.exists(a.gate):
        with open(a.gate, encoding="utf-8") as fh:
            gate = json.load(fh)
        gf = gate_failures(slugs, gate, dt.date.today())
        fails += gf
        gate_note = "gate clear"
        on_batch = sum(len(b.get("slugs", [])) for b in gate.get("batches", []))
        lines.append(f"INFO: batch-gate.json lists {on_batch} slug(s) in {len(gate.get('batches', []))} batch(es); {'gate clear' if not gf else str(len(gf)) + ' gate failure(s)'}")
    else:
        fails.append(f"gate: {a.gate} is missing; the batch gate cannot be skipped")
    if a.self_test:
        ok, out = self_test()
        lines += out
        if not ok:
            fails.append("self-test of the gate failed")
    for l in lines:
        print(l)
    for f in fails:
        print("FAIL: " + f)
    if not fails:
        print(f"PASS: {len(slugs)} pages, fields complete, results differ between pages, similarity {best:.3f} under {SIM_MAX}, {gate_note}")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
