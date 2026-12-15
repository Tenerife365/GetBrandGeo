"""Quick answer box check (GBG-GEO-19). Exit 1 on any failure.

For each page listed in PAGES (or given on the command line, paths relative to brandgeo/web):
  - the first <p after the first </h1> carries class "quick-answer";
  - it holds 40 to 60 words of plain text, with at most one link and no other markup;
  - it ends within 1,500 bytes after </h1>;
  - the page holds exactly one quick-answer paragraph (no second box).

Usage (from the repo root): python scripts/check_quick_answer.py [page.html ...]
"""
import html
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
PAGES = ["index.html", "faq.html", "ai-visibility-for-saas.html", "ai-visibility-for-healthcare.html"]
MIN_WORDS, MAX_WORDS, MAX_BYTES = 40, 60, 1500


def check(name):
    with open(os.path.join(WEB, name), "rb") as fh:
        raw = fh.read().decode("utf-8").replace("\r\n", "\n")
    fails = []
    i = raw.find("</h1>")
    if i < 0:
        return [f"{name}: no </h1>"], 0
    after = raw[i + 5:]
    m = re.search(r"<p\b([^>]*)>(.*?)</p>", after, re.S)
    if not m or after.find("<p") != m.start():
        return [f"{name}: cannot find the first <p after </h1>"], 0
    if not re.search(r'\bclass="quick-answer"', m.group(1)):
        fails.append(f"{name}: first <p after </h1> has no class quick-answer ({m.group(1).strip()!r})")
    inner = m.group(2)
    links = len(re.findall(r"<a\b", inner))
    other = re.sub(r"</?a\b[^>]*>", "", inner)
    if links > 1:
        fails.append(f"{name}: {links} links in the quick answer (max 1)")
    if "<" in other:
        fails.append(f"{name}: markup other than one link inside the quick answer")
    words = len(html.unescape(re.sub(r"<[^>]+>", "", inner)).split())
    if not MIN_WORDS <= words <= MAX_WORDS:
        fails.append(f"{name}: {words} words (need {MIN_WORDS} to {MAX_WORDS})")
    end = len(after[:m.end()].encode("utf-8"))
    if end > MAX_BYTES:
        fails.append(f"{name}: ends {end} bytes after </h1> (max {MAX_BYTES})")
    n = len(re.findall(r'<p\b[^>]*\bclass="quick-answer"', raw))
    if n != 1:
        fails.append(f"{name}: {n} quick-answer paragraphs (need exactly 1)")
    return fails, words


def main():
    fails = []
    for name in sys.argv[1:] or PAGES:
        f, words = check(name)
        fails += f
        if not f:
            print(f"ok   {name}: {words} words")
    for f in fails:
        print("FAIL", f)
    if fails:
        return 1
    print(f"PASS: {len(sys.argv[1:] or PAGES)} page(s), quick answer 40 to 60 words, first <p after </h1>, within {MAX_BYTES} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
