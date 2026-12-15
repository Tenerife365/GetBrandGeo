"""Outbound and affiliate link lint for getbrandgeo.com (GBG-GEO-08). Run before every push.

An outbound <a href> that looks like an affiliate or paid link fails unless
  1. its rel carries both "sponsored" and "noopener", and
  2. the words "affiliate link" sit in the same sentence as the link.

Looks like an affiliate link: a query parameter named ref, via, tag, or one whose name starts with
aff or partner; a host of a known affiliate network; or a /r/ path on a third-party host.
Own inbound /r/ links (relative, or on getbrandgeo.com) need no "sponsored".

Usage (from the repo root):
  python scripts/check_outbound_links.py               scan brandgeo/web
  python scripts/check_outbound_links.py PATH [PATH]   scan the given files or folders instead
Exit 1 when any link fails.
"""
import html as _html
import os
import re
import sys
from urllib.parse import parse_qsl, urlsplit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
OWN_HOSTS = {"getbrandgeo.com", "www.getbrandgeo.com", "app.getbrandgeo.com"}
NETWORK_HOSTS = (
    "awin1.com", "shareasale.com", "anrdoezrs.net", "jdoqocy.com", "tkqlhce.com", "dpbolvw.net",
    "kqzyfj.com", "linksynergy.com", "click.linksynergy.com", "go.skimresources.com", "skimlinks.com",
    "impact.com", "sjv.io", "pxf.io", "prf.hn", "partnerstack.com", "partnerlinks.io", "amzn.to",
    "pntra.com", "pjtra.com", "avantlink.com", "refersion.com", "tapfiliate.com", "go.klibon.com",
)
A_RE = re.compile(r"<a\b([^>]*)>(.*?)</a>", re.S | re.I)
ATTR_RE = re.compile(r'([a-zA-Z_:-]+)\s*=\s*("([^"]*)"|\'([^\']*)\')')
SKIP_FILES = {"article-builder.html"}


def attrs(s):
    return {m.group(1).lower(): (m.group(3) if m.group(3) is not None else m.group(4)) for m in ATTR_RE.finditer(s)}


def host_of(u):
    try:
        return (urlsplit(u).hostname or "").lower()
    except ValueError:
        return ""


def affiliate_reason(href):
    if not href.lower().startswith(("http://", "https://")):
        return None
    h = host_of(href)
    if h in OWN_HOSTS:
        return None
    for n in NETWORK_HOSTS:
        if h == n or h.endswith("." + n):
            return f"network host {h}"
    parts = urlsplit(href)
    if re.match(r"^/r/", parts.path or ""):
        return "a /r/ redirect on a third-party host"
    for k, _v in parse_qsl(parts.query, keep_blank_values=True):
        kl = k.lower()
        if kl in ("ref", "via", "tag") or kl.startswith("aff") or kl.startswith("partner"):
            return f"query parameter {k}="
    return None


def text_of(fragment):
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", fragment, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", _html.unescape(t))


def sentence_with_link(page, start, end):
    """The sentence (plain text) that holds the link at page[start:end]."""
    lo = max(0, start - 1500)
    hi = min(len(page), end + 1500)
    before = text_of(page[lo:start])
    inside = text_of(page[start:end])
    after = text_of(page[end:hi])
    b = re.split(r"(?<=[.!?])\s+", before)[-1]
    a = re.split(r"(?<=[.!?])\s", after, maxsplit=1)[0]
    return (b + " " + inside + " " + a).strip()


def scan_file(path):
    page = open(path, encoding="utf-8", errors="replace").read()
    out = []
    for m in A_RE.finditer(page):
        at = attrs(m.group(1))
        href = at.get("href", "")
        why = affiliate_reason(href)
        if not why:
            continue
        rel = set((at.get("rel") or "").lower().split())
        problems = []
        if "sponsored" not in rel:
            problems.append('rel lacks "sponsored"')
        if "noopener" not in rel:
            problems.append('rel lacks "noopener"')
        if "affiliate link" not in sentence_with_link(page, m.start(), m.end()).lower():
            problems.append('no "affiliate link" in the same sentence')
        line = page.count("\n", 0, m.start()) + 1
        out.append((path, line, href, why, problems))
    return out


def files(args):
    targets = args or [WEB]
    for t in targets:
        if os.path.isfile(t):
            yield t
            continue
        for dp, _dn, fn in os.walk(t):
            for f in fn:
                if f.endswith(".html") and f not in SKIP_FILES:
                    yield os.path.join(dp, f)


def main():
    n_files = n_aff = 0
    fails = []
    for f in files(sys.argv[1:]):
        n_files += 1
        for path, line, href, why, problems in scan_file(f):
            n_aff += 1
            rel = os.path.relpath(path, ROOT)
            if problems:
                fails.append(f"FAIL {rel}:{line} {href} ({why}): " + "; ".join(problems))
            else:
                print(f"PASS {rel}:{line} {href} ({why}): sponsored, noopener, disclosed")
    for x in fails:
        print(x)
    print(f"# {n_files} files, {n_aff} affiliate-style outbound links, {len(fails)} failing")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
