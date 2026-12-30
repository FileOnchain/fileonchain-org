#!/usr/bin/env python3
"""Catch discoverability regressions before they ship.

Read-only and stdlib-only. Takes a snapshot of what crawlers see in a site
(built HTML folder, or a running local/preview server fetched with GET), stores
it as a baseline, and later compares a fresh snapshot against that baseline.

    # 1. Record the baseline from a known-good build and commit it
    python3 -I check_discoverability.py snapshot --dir dist \\
        --base-url https://example.com --out .discoverability/baseline.json

    # 2. In CI, after building the pull request
    python3 -I check_discoverability.py check --dir dist \\
        --baseline .discoverability/baseline.json

    # SSR sites: start the production server first, then point at it
    python3 -I check_discoverability.py check --server http://localhost:3000 \\
        --baseline .discoverability/baseline.json

Per page: status, title, meta description, robots meta (and X-Robots-Tag in
server mode), canonical, H1 count, JSON-LD validity and types, word count of
the HTML as served (what a crawler sees without running JavaScript).
Site level: robots.txt rules per user agent, sitemap URL set (sitemap indexes
and .gz followed locally), llms.txt and its local links, RSS/Atom/JSON feeds.

Exit codes: 0 no failing findings, 1 failing findings (errors, or warnings too
with --fail-on warn), 2 usage or input error. Intentional changes are accepted
by regenerating the baseline in the same pull request, so reviewers see them.
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlparse
from xml.etree import ElementTree

VERSION = 1
SKIP_FILES = {"404.html", "500.html", "200.html", "_offline.html"}
SKIP_DIRS = {"_next", "_astro", "_nuxt", "_app", "assets", "static", "node_modules", ".git"}
FEED_TYPES = {"application/rss+xml", "application/atom+xml", "application/feed+json"}
COMMON_FEEDS = ("/feed.xml", "/rss.xml", "/atom.xml", "/index.xml", "/feed.json", "/feed/")
SITEMAP_GUESSES = ("/sitemap.xml", "/sitemap-index.xml", "/sitemap_index.xml", "/sitemap-0.xml")
MAX_SITEMAP_FILES = 200
USER_AGENT = "discoverability-regression-check/1.0"
ROBOTS_META = ("robots", "googlebot", "bingbot")


def fail(message: str) -> None:
    """Stop with exit code 2, so CI can tell a broken setup from a regression."""
    print(f"error: {message}", file=sys.stderr)
    raise SystemExit(2)


def norm_url_path(path: str) -> str:
    """One spelling per URL: percent-encode non-ASCII the way a sitemap does."""
    return quote(unquote(path), safe="/:@!$&'()*+,;=~-._")


def header_directives(value: str) -> list[str]:
    """Directives of X-Robots-Tag that apply to general search crawlers.

    A value can be scoped to one crawler ("googlebot: noindex, nofollow"); the
    scope holds until the next one or the end of that header line. Scopes for other bots are ignored.
    """
    out = []
    for line in value.lower().splitlines():
        applies = True
        for part in line.split(","):
            part = part.strip()
            m = re.match(r"([a-z0-9_-]+)\s*:\s*(.*)", part)
            if m and not m[1].startswith(("max-", "unavailable_after")):
                applies, part = m[1] in ROBOTS_META, m[2].strip()
            if part and applies:
                out.append(part)
    return out


# --------------------------------------------------------------------------- HTML


class PageParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.title: str | None = None
        self.description: str | None = None
        self.robots: list[str] = []
        self.canonical: str | None = None
        self.h1 = 0
        self.jsonld_raw: list[str] = []
        self.feeds: list[str] = []
        self.words = 0
        self._in_title = False
        self._title_buf: list[str] = []
        self._in_jsonld = False
        self._jsonld_buf: list[str] = []
        self._skip_depth = 0
        self._svg_depth = 0

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "svg":
            self._svg_depth += 1
        if tag == "title" and self.title is None and not self._svg_depth:
            self._in_title = True
        elif tag == "meta":
            name = a.get("name", "").lower()
            if name == "description" and self.description is None:
                self.description = a.get("content", "").strip()
            elif name in ROBOTS_META:
                self.robots += [t.strip().lower() for t in a.get("content", "").split(",") if t.strip()]
        elif tag == "link":
            rels = a.get("rel", "").lower().split()
            if "canonical" in rels and self.canonical is None:
                self.canonical = a.get("href", "").strip()
            if "alternate" in rels and a.get("type", "").lower() in FEED_TYPES and a.get("href"):
                self.feeds.append(a["href"].strip())
        elif tag == "h1":
            self.h1 += 1
        elif tag == "script":
            if a.get("type", "").lower() == "application/ld+json":
                self._in_jsonld = True
                self._jsonld_buf = []
            else:
                self._skip_depth += 1
        elif tag in ("style", "template", "noscript"):
            self._skip_depth += 1

    def handle_endtag(self, tag):
        if tag == "svg" and self._svg_depth:
            self._svg_depth -= 1
        if tag == "title" and self._in_title:
            self._in_title = False
            self.title = " ".join("".join(self._title_buf).split())
        elif tag == "script":
            if self._in_jsonld:
                self._in_jsonld = False
                self.jsonld_raw.append("".join(self._jsonld_buf))
            elif self._skip_depth:
                self._skip_depth -= 1
        elif tag in ("style", "template", "noscript") and self._skip_depth:
            self._skip_depth -= 1

    def handle_data(self, data):
        if self._in_title:
            self._title_buf.append(data)
        elif self._in_jsonld:
            self._jsonld_buf.append(data)
        elif not self._skip_depth and not self._svg_depth:
            self.words += len(re.findall(r"\w+", data))


def jsonld_types(node, out: set[str]) -> None:
    if isinstance(node, list):
        for item in node:
            jsonld_types(item, out)
    elif isinstance(node, dict):
        t = node.get("@type")
        if isinstance(t, str):
            out.add(t)
        elif isinstance(t, list):
            out.update(x for x in t if isinstance(x, str))
        for value in node.values():
            if isinstance(value, (dict, list)):
                jsonld_types(value, out)


def page_record(status: int, body: bytes | None, headers: dict[str, str]) -> dict:
    rec: dict = {"status": status}
    if headers.get("location"):
        rec["location"] = headers["location"]
    xrt = headers.get("x-robots-tag", "")
    if body is None or status != 200:
        return rec
    parser = PageParser()
    try:
        parser.feed(body.decode("utf-8", errors="replace"))
        parser.close()
    except Exception as exc:  # malformed HTML should be reported, not crash the run
        rec["parseError"] = str(exc)[:200]
    robots = parser.robots + header_directives(xrt)
    types: set[str] = set()
    errors = []
    for i, raw in enumerate(parser.jsonld_raw):
        try:
            jsonld_types(json.loads(raw), types)
        except json.JSONDecodeError as exc:
            errors.append(f"block {i + 1}: {exc.msg} at line {exc.lineno} col {exc.colno}")
    rec.update(
        {
            "title": parser.title,
            "description": parser.description,
            "noindex": any(t in ("noindex", "none") for t in robots),
            "canonical": parser.canonical,
            "h1": parser.h1,
            "jsonldTypes": sorted(types),
            "jsonldErrors": errors,
            "words": parser.words,
            "feeds": sorted(set(parser.feeds)),
        }
    )
    return rec


# --------------------------------------------------------------------------- sources


def gunzip(data: bytes) -> bytes:
    try:
        return gzip.decompress(data)
    except (OSError, EOFError):
        return data  # not really gzip: the caller reports the parse error


def join_headers(headers) -> dict[str, str]:
    """Lowercase names; keep repeated headers (X-Robots-Tag may repeat), one per line."""
    out: dict[str, str] = {}
    for key, value in (headers.items() if headers else []):
        key = key.lower()
        out[key] = f"{out[key]}\n{value}" if key in out else value
    return out


class DirSource:
    kind = "dir"

    def __init__(self, root: str) -> None:
        self.root = Path(root).resolve()
        if not self.root.is_dir():
            fail(f"{root} is not a directory")

    def _file(self, path: str) -> Path | None:
        rel = unquote(urlparse(path).path).lstrip("/")
        candidates = [rel, rel + "index.html"] if rel.endswith("/") or not rel else [
            rel, rel + ".html", rel + "/index.html"]
        for cand in candidates:
            p = (self.root / cand).resolve()
            if self.root in p.parents or p == self.root:
                if p.is_file():
                    return p
        return None

    def get(self, path: str) -> tuple[int, bytes | None, dict]:
        f = self._file(path)
        if f is None:
            return 404, None, {}
        data = f.read_bytes()
        if f.suffix == ".gz":
            data = gunzip(data)
        return 200, data, {}

    def pages(self) -> list[str]:
        found = []
        for dirpath, dirnames, filenames in os.walk(self.root):
            dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith("."))
            for name in sorted(filenames):
                if not name.endswith(".html") or name in SKIP_FILES:
                    continue
                rel = Path(dirpath, name).relative_to(self.root).as_posix()
                if rel == "index.html":
                    found.append("/")
                elif rel.endswith("/index.html"):
                    found.append(norm_url_path("/" + rel[: -len("index.html")]))
                else:
                    found.append(norm_url_path("/" + rel[: -len(".html")]))
        return found


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ServerSource:
    kind = "server"

    def __init__(self, base: str, timeout: float) -> None:
        parsed = urlparse(base)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            fail(f"--server must be an http(s) URL, got {base}")
        self.base = f"{parsed.scheme}://{parsed.netloc}"
        self.timeout = timeout
        self.opener = urllib.request.build_opener(NoRedirect)

    def get(self, path: str) -> tuple[int, bytes | None, dict]:
        url = self.base + norm_url_path(urlparse(path).path)
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT}, method="GET")
        try:
            with self.opener.open(req, timeout=self.timeout) as resp:
                headers = join_headers(resp.headers)
                data = resp.read()
                return resp.status, data, headers
        except urllib.error.HTTPError as exc:
            headers = join_headers(exc.headers)
            return exc.code, None, headers
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            print(f"warning: GET {url} failed: {exc}", file=sys.stderr)
            return 0, None, {}

    def pages(self) -> list[str]:
        return []  # server mode discovers pages from the sitemap and the baseline


# --------------------------------------------------------------------------- site files


def parse_robots(text: str) -> dict:
    groups: dict[str, list[str]] = {}
    sitemaps: list[str] = []
    agents: list[str] = []
    last_was_agent = False
    for line in text.splitlines():
        line = line.split("#", 1)[0].strip()
        if ":" not in line:
            continue
        key, value = (s.strip() for s in line.split(":", 1))
        key = key.lower()
        if key == "user-agent":
            if not last_was_agent:
                agents = []
            agents.append(value.lower())
            groups.setdefault(value.lower(), [])
            last_was_agent = True
            continue
        last_was_agent = False
        if key == "sitemap":
            sitemaps.append(value)
        elif key in ("allow", "disallow") and agents:
            for agent in agents:
                groups[agent].append(f"{key.capitalize()}: {value}")
    return {"groups": {k: sorted(set(v)) for k, v in sorted(groups.items())}, "sitemaps": sitemaps}


def local_path(url: str, base_hosts: set[str]) -> str | None:
    p = urlparse(url)
    if not p.netloc:
        return url if url.startswith("/") else "/" + url
    if p.netloc.lower() in base_hosts:
        return norm_url_path(p.path or "/")
    return None


def read_sitemaps(source, start: list[str], hosts: set[str]) -> dict:
    queue = list(start)
    seen: set[str] = set()
    files, urls, errors = [], set(), []
    while queue and len(seen) < MAX_SITEMAP_FILES:
        path = queue.pop(0)
        if path in seen:
            continue
        seen.add(path)
        status, body, _ = source.get(path)
        if status != 200 or body is None:
            errors.append(f"{path}: status {status}")
            continue
        if body[:2] == b"\x1f\x8b":
            body = gunzip(body)
        try:
            root = ElementTree.fromstring(body)
        except ElementTree.ParseError as exc:
            errors.append(f"{path}: XML parse error {exc}")
            continue
        files.append(path)
        tag = root.tag.split("}")[-1]
        locs = [el.text.strip() for el in root.iter() if el.tag.split("}")[-1] == "loc" and el.text]
        if tag == "sitemapindex":
            for loc in locs:
                lp = local_path(loc, hosts)
                if lp:
                    queue.append(lp)
        else:
            for loc in locs:
                urls.add(local_path(loc, hosts) or loc)
    return {"files": files, "urls": sorted(urls), "errors": errors}


def read_feed(source, path: str) -> dict | None:
    status, body, _ = source.get(path)
    if status != 200 or body is None:
        return None
    text = body.lstrip()
    if text[:1] in (b"{", b"["):
        try:
            data = json.loads(body)
            return {"ok": True, "format": "json", "items": len(data.get("items", []))}
        except (json.JSONDecodeError, AttributeError) as exc:
            return {"ok": False, "format": "json", "error": str(exc)[:200]}
    try:
        root = ElementTree.fromstring(body)
    except ElementTree.ParseError as exc:
        return {"ok": False, "format": "xml", "error": str(exc)[:200]}
    name = root.tag.split("}")[-1]
    if name not in ("rss", "feed", "RDF"):
        return None  # an XML file that is not a feed (a sitemap at /index.xml, for example)
    items = sum(1 for el in root.iter() if el.tag.split("}")[-1] in ("item", "entry"))
    return {"ok": True, "format": name.lower(), "items": items}


def read_llms(source, hosts: set[str]) -> dict | None:
    status, body, _ = source.get("/llms.txt")
    if status != 200 or body is None:
        return None
    text = body.decode("utf-8", errors="replace")
    links = re.findall(r"\]\(([^)\s]+)\)", text)
    broken = []
    for link in links:
        lp = local_path(link, hosts)
        if lp is None or lp.startswith("//") or urlparse(link).scheme in ("mailto", "tel"):
            continue
        st, _, _ = source.get(lp)
        if st not in (200,):
            broken.append(f"{lp} ({st})")
    return {"h1": text.lstrip().startswith("# "), "links": len(links), "broken": broken}


# --------------------------------------------------------------------------- snapshot


def snapshot(source, base_url: str | None, baseline: dict | None, max_pages: int, include: str | None) -> dict:
    hosts = set()
    for u in (base_url, (baseline or {}).get("baseUrl")):
        if u:
            hosts.add(urlparse(u).netloc.lower())
    if isinstance(source, ServerSource):
        hosts.add(urlparse(source.base).netloc.lower())

    st, body, _ = source.get("/robots.txt")
    robots = parse_robots(body.decode("utf-8", errors="replace")) if st == 200 and body else None

    starts = []
    if robots:
        starts = [lp for lp in (local_path(s, hosts) for s in robots["sitemaps"]) if lp]
    if not starts:
        starts = [g for g in SITEMAP_GUESSES if source.get(g)[0] == 200][:1]
    sitemap = read_sitemaps(source, starts, hosts)

    paths = list(source.pages())
    paths += [u for u in sitemap["urls"] if u.startswith("/")]
    if baseline:
        paths += list(baseline.get("pages", {}).keys())
    known = set((baseline or {}).get("pages", {}))
    # Baseline pages first, so --max-pages never cuts a protected page for a new one.
    paths = sorted(set(paths), key=lambda p: (p not in known, p))
    if include:
        paths = [p for p in paths if re.search(include, p)]
    truncated = len(paths) > max_pages
    paths = paths[:max_pages]

    pages = {}
    feed_paths = set(COMMON_FEEDS)
    if baseline:
        feed_paths.update(baseline.get("feeds", {}).keys())
    for path in paths:
        status, body, headers = source.get(path)
        rec = page_record(status, body, headers)
        for href in rec.pop("feeds", []):
            lp = local_path(urljoin(path, href), hosts)
            if lp:
                feed_paths.add(lp)
        pages[path] = rec

    feeds = {}
    for fp in sorted(feed_paths):
        info = read_feed(source, fp)
        if info is not None:
            feeds[fp] = info

    return {
        "version": VERSION,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": source.kind,
        "baseUrl": base_url or (baseline or {}).get("baseUrl"),
        "truncated": truncated,
        "robots": robots,
        "sitemap": sitemap,
        "llms": read_llms(source, hosts),
        "feeds": feeds,
        "pages": pages,
    }


# --------------------------------------------------------------------------- compare


def indexable(rec: dict | None) -> bool:
    return bool(rec) and rec.get("status") == 200 and not rec.get("noindex")


def compare(base: dict, cur: dict, opts) -> list[dict]:
    findings: list[dict] = []

    def add(level, check, target, msg):
        findings.append({"level": level, "check": check, "target": target, "message": msg})

    # robots.txt
    b_rob, c_rob = base.get("robots"), cur.get("robots")
    if b_rob and not c_rob:
        add("error", "robots-missing", "/robots.txt", "robots.txt existed in the baseline and is gone")
    if c_rob:
        for agent, rules in c_rob["groups"].items():
            old = set((b_rob or {"groups": {}})["groups"].get(agent, []))
            for rule in rules:
                if not rule.startswith("Disallow:") or rule in old or rule == "Disallow:":
                    continue
                if rule == "Disallow: /":
                    add("error", "robots-blocks-all", f"/robots.txt [{agent}]", "new 'Disallow: /' blocks the whole site")
                else:
                    add("error", "robots-disallow-added", f"/robots.txt [{agent}]", f"new rule '{rule}'")
        if b_rob and b_rob.get("sitemaps") and not c_rob.get("sitemaps"):
            add("error", "robots-sitemap-line", "/robots.txt", "Sitemap line removed")

    # sitemap
    b_urls, c_urls = set(base["sitemap"]["urls"]), set(cur["sitemap"]["urls"])
    for err in cur["sitemap"]["errors"]:
        add("error", "sitemap-error", "sitemap", err)
    if b_urls:
        drop = (len(b_urls) - len(c_urls)) / len(b_urls)
        if drop > opts.sitemap_drop:
            add("error", "sitemap-drop", "sitemap",
                f"URL count fell from {len(b_urls)} to {len(c_urls)} ({drop:.0%}, limit {opts.sitemap_drop:.0%})")
        removed = sorted(b_urls - c_urls)
        if removed:
            sample = ", ".join(removed[:5]) + (" ..." if len(removed) > 5 else "")
            add("warn", "sitemap-removed", "sitemap", f"{len(removed)} URLs left the sitemap: {sample}")

    # pages
    bp, cp = base.get("pages", {}), cur.get("pages", {})
    if opts.include:
        bp = {p: rec for p, rec in bp.items() if re.search(opts.include, p)}
    unchecked = sorted(set(bp) - set(cp)) if cur.get("truncated") else []
    if unchecked:
        add("error", "pages-unchecked", "--max-pages",
            f"{len(unchecked)} baseline pages were not checked; raise --max-pages or narrow with --include")
    for path, b in sorted(bp.items()):
        c = cp.get(path)
        if c is None:
            if not cur.get("truncated"):
                add("error" if indexable(b) else "warn", "page-missing", path, "page in baseline not found in this build")
            continue
        if b.get("status") != c.get("status"):
            lvl = "error" if indexable(b) else "warn"
            extra = f" -> {c['location']}" if c.get("location") else ""
            add(lvl, "status-changed", path, f"status {b.get('status')} -> {c.get('status')}{extra}")
            continue
        if c.get("status") != 200:
            continue
        if indexable(b) and c.get("noindex"):
            add("error", "noindex-added", path, "page was indexable and now carries noindex")
        if b.get("canonical") != c.get("canonical"):
            # Adding a canonical where there was none is a change to review, not a loss.
            lvl = "warn" if not b.get("canonical") or not indexable(b) else "error"
            add(lvl, "canonical-changed", path, f"canonical {b.get('canonical')!r} -> {c.get('canonical')!r}")
        for field in ("title", "description"):
            if b.get(field) and not c.get(field):
                add("error", f"{field}-lost", path, f"{field} was present and is now missing or empty")
            elif b.get(field) and c.get(field) != b.get(field):
                add("info", f"{field}-changed", path, f"{b.get(field)!r} -> {c.get(field)!r}")
        if b.get("h1", 0) >= 1 and c.get("h1", 0) == 0:
            add("warn", "h1-lost", path, "H1 removed")
        lost_types = sorted(set(b.get("jsonldTypes", [])) - set(c.get("jsonldTypes", [])))
        if lost_types:
            add("warn", "jsonld-types-lost", path, f"JSON-LD types no longer present: {', '.join(lost_types)}")
        bw, cw = b.get("words", 0), c.get("words", 0)
        if bw >= opts.min_words and cw < opts.min_words:
            add("error", "content-without-js", path,
                f"server HTML text fell from {bw} to {cw} words (below {opts.min_words}); content may now need JavaScript")
        elif bw and cw < bw * (1 - opts.word_drop):
            add("warn", "content-shrunk", path, f"server HTML text fell from {bw} to {cw} words")

    # checks on the current build alone
    for path, c in sorted(cp.items()):
        for err in c.get("jsonldErrors", []):
            add("error", "jsonld-parse", path, err)
        if path not in bp and c.get("status") == 200:
            add("info", "page-new", path, "new page (not in baseline)")
    for url in sorted(c_urls):
        c = cp.get(url)
        if c is None:
            continue
        if c.get("status") != 200:
            add("error", "sitemap-bad-status", url, f"listed in sitemap but returns {c.get('status')}")
        elif c.get("noindex"):
            add("error", "sitemap-noindex", url, "listed in sitemap but carries noindex")

    # llms.txt
    b_llms, c_llms = base.get("llms"), cur.get("llms")
    if b_llms and not c_llms:
        add("error", "llms-missing", "/llms.txt", "llms.txt existed in the baseline and is gone")
    if c_llms:
        for link in c_llms["broken"]:
            add("error", "llms-broken-link", "/llms.txt", f"links to {link}")
        if not c_llms["h1"]:
            add("warn", "llms-format", "/llms.txt", "does not start with an H1 ('# Name')")

    # feeds
    b_feeds, c_feeds = base.get("feeds", {}), cur.get("feeds", {})
    for fp, b in sorted(b_feeds.items()):
        c = c_feeds.get(fp)
        if c is None:
            add("error", "feed-missing", fp, "feed existed in the baseline and is gone")
        elif b.get("ok") and not c.get("ok"):
            add("error", "feed-broken", fp, f"feed no longer parses: {c.get('error')}")
        elif b.get("items", 0) > 0 and c.get("items", 0) == 0:
            add("error", "feed-empty", fp, "feed had items and now has none")
    for fp, c in sorted(c_feeds.items()):
        if fp not in b_feeds and not c.get("ok"):
            add("error", "feed-broken", fp, f"feed does not parse: {c.get('error')}")

    return findings


# --------------------------------------------------------------------------- CLI


def make_source(args):
    if bool(args.dir) == bool(args.server):
        fail("give exactly one of --dir or --server")
    return DirSource(args.dir) if args.dir else ServerSource(args.server, args.timeout)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("snapshot", "check"):
        p = sub.add_parser(name)
        p.add_argument("--dir", help="built site folder (dist, out, build, public, _site)")
        p.add_argument("--server", help="running server to GET from, e.g. http://localhost:3000")
        p.add_argument("--base-url", help="production origin, e.g. https://example.com")
        p.add_argument("--max-pages", type=int, default=5000)
        p.add_argument("--include", help="regex: only snapshot paths matching it")
        p.add_argument("--timeout", type=float, default=15.0)
    s = sub.choices["snapshot"]
    s.add_argument("--out", help="write the baseline here (default: stdout)")
    c = sub.choices["check"]
    c.add_argument("--baseline", required=True)
    c.add_argument("--sitemap-drop", type=float, default=0.10, help="max fraction of sitemap URLs that may disappear")
    c.add_argument("--min-words", type=int, default=50, help="words of server HTML text a content page needs")
    c.add_argument("--word-drop", type=float, default=0.5, help="warn when page text shrinks by more than this")
    c.add_argument("--fail-on", choices=("error", "warn"), default="error")
    c.add_argument("--json", action="store_true", help="print findings as JSON")
    c.add_argument("--write-current", help="also save the fresh snapshot here (to refresh the baseline)")
    c.add_argument("--show-info", action="store_true", help="list info-level findings too")
    args = ap.parse_args(argv)

    if args.include:
        try:
            re.compile(args.include)
        except re.error as exc:
            fail(f"--include is not a valid regex: {exc}")
    source = make_source(args)
    if not (args.base_url or args.cmd == "check"):
        print("warning: no --base-url; sitemap and llms.txt links on the production origin will not be followed",
              file=sys.stderr)
    if args.cmd == "snapshot":
        snap = snapshot(source, args.base_url, None, args.max_pages, args.include)
        if snap["truncated"]:
            print(f"warning: stopped at --max-pages {args.max_pages}; the rest is not protected", file=sys.stderr)
        if not snap["pages"]:
            fail("no pages found: check the folder or server, and that the sitemap lists URLs on --base-url")
        text = json.dumps(snap, indent=2, sort_keys=True) + "\n"
        if args.out:
            Path(args.out).parent.mkdir(parents=True, exist_ok=True)
            Path(args.out).write_text(text)
            print(f"baseline: {len(snap['pages'])} pages, {len(snap['sitemap']['urls'])} sitemap URLs -> {args.out}",
                  file=sys.stderr)
        else:
            sys.stdout.write(text)
        return 0

    try:
        base = json.loads(Path(args.baseline).read_text())
    except (OSError, json.JSONDecodeError) as exc:
        print(f"error: cannot read baseline {args.baseline}: {exc}", file=sys.stderr)
        return 2
    if base.get("version") != VERSION:
        print(f"error: baseline version {base.get('version')} is not {VERSION}; regenerate it", file=sys.stderr)
        return 2
    cur = snapshot(source, args.base_url, base, args.max_pages, args.include)
    if args.write_current:
        Path(args.write_current).write_text(json.dumps(cur, indent=2, sort_keys=True) + "\n")
    findings = compare(base, cur, args)
    failing = {"error"} | ({"warn"} if args.fail_on == "warn" else set())
    n_fail = sum(1 for f in findings if f["level"] in failing)

    if args.json:
        print(json.dumps({"failing": n_fail, "findings": findings}, indent=2))
    else:
        order = {"error": 0, "warn": 1, "info": 2}
        shown = [f for f in findings if args.show_info or f["level"] != "info"]
        for f in sorted(shown, key=lambda f: (order[f["level"]], f["check"], f["target"])):
            print(f"{f['level'].upper():5} {f['check']:24} {f['target']}  {f['message']}")
        counts = {lvl: sum(1 for f in findings if f["level"] == lvl) for lvl in order}
        print(f"\n{len(cur['pages'])} pages checked, {len(cur['sitemap']['urls'])} sitemap URLs. "
              f"errors: {counts['error']}, warnings: {counts['warn']}, info: {counts['info']}. "
              f"{'FAIL' if n_fail else 'PASS'}")
    return 1 if n_fail else 0


if __name__ == "__main__":
    sys.exit(main())
