"""Move the home page <style> block into one cached, hashed CSS file, and back.

GBG-GEO-02 (X01, T01). The home page carried about 62 KB of inline CSS before its H1.
This script moves that block, unchanged, into brandgeo/web/assets/home.<sha8>.css and
puts one blocking stylesheet link in its place. The CSP allows style-src 'self'.

Usage (from the repo root):
  python scripts/extract_inline_css.py            extract (index.html must hold exactly one <style> block)
  python scripts/extract_inline_css.py --check    verify the link, the file and its hash; exit 1 on a mismatch
  python scripts/extract_inline_css.py --inline   rollback: put the CSS back inline and delete the file

The hash is sha256 of the CSS with LF line endings (what git serves), first 8 hex characters.
A change to the CSS means a new file name, so browsers never keep a stale copy.
"""
import argparse
import hashlib
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
PAGE = os.path.join(WEB, "index.html")
ASSETS = os.path.join(WEB, "assets")
STYLE_RE = re.compile(rb"<style>(.*?)</style>", re.S)
LINK_RE = re.compile(rb'<link rel="stylesheet" href="/assets/(home\.([0-9a-f]{8})\.css)">')


def lf(b):
    return b.replace(b"\r\n", b"\n")


def sha8(css):
    return hashlib.sha256(lf(css)).hexdigest()[:8]


def read(p):
    with open(p, "rb") as fh:
        return fh.read()


def write(p, b):
    with open(p, "wb") as fh:
        fh.write(b)


def extract():
    html = read(PAGE)
    if LINK_RE.search(html):
        sys.exit("index.html already links a home CSS file; run --inline first to re-extract")
    blocks = STYLE_RE.findall(html)
    if len(blocks) != 1:
        sys.exit(f"expected exactly one <style> block in index.html, found {len(blocks)}")
    css = blocks[0]
    h = sha8(css)
    name = f"home.{h}.css"
    os.makedirs(ASSETS, exist_ok=True)
    for old in os.listdir(ASSETS):
        if re.fullmatch(r"home\.[0-9a-f]{8}\.css", old) and old != name:
            os.remove(os.path.join(ASSETS, old))
    write(os.path.join(ASSETS, name), css)
    link = f'<link rel="stylesheet" href="/assets/{name}">'.encode()
    html = STYLE_RE.sub(lambda m: link, html, count=1)
    write(PAGE, html)
    print(f"extracted {len(lf(css))} bytes (LF) to assets/{name}")


def check():
    html = read(PAGE)
    links = LINK_RE.findall(html)
    if len(links) != 1:
        print(f"FAIL: expected one home CSS link, found {len(links)}")
        return 1
    name, h = links[0][0].decode(), links[0][1].decode()
    p = os.path.join(ASSETS, name)
    if not os.path.isfile(p):
        print(f"FAIL: assets/{name} does not exist")
        return 1
    real = sha8(read(p))
    if real != h:
        print(f"FAIL: assets/{name} hashes to {real}")
        return 1
    n = len(STYLE_RE.findall(html))
    print(f"PASS: one link to assets/{name}, hash matches, {n} inline <style> block(s) left")
    return 0


def inline():
    html = read(PAGE)
    m = LINK_RE.search(html)
    if not m:
        sys.exit("no home CSS link found in index.html")
    name = m.group(1).decode()
    p = os.path.join(ASSETS, name)
    css = read(p)
    html = html[:m.start()] + b"<style>" + css + b"</style>" + html[m.end():]
    write(PAGE, html)
    os.remove(p)
    print(f"put {len(lf(css))} bytes back inline; removed assets/{name}")


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--check", action="store_true")
    g.add_argument("--inline", action="store_true")
    a = ap.parse_args()
    if a.check:
        return check()
    if a.inline:
        inline()
        return 0
    extract()
    return check()


if __name__ == "__main__":
    raise SystemExit(main())
