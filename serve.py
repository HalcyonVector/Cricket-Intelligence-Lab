#!/usr/bin/env python3
"""Local app server for Cricket Intelligence Lab.

Live data + player profiles backed by Cricbuzz. Cricbuzz is a Next.js app whose
pages inline their data as JSON inside the streaming payload
(self.__next_f.push([...])), so a plain `requests` GET + JSON extraction yields
clean, structured data - no headless browser, no API key, no Akamai.

    GET /api/live                       -> matches in progress
    GET /api/schedule                   -> upcoming fixtures
    GET /api/results                    -> recently completed matches
    GET /api/match?id=<cricbuzz match id> -> detail for one match
    GET /api/player?name=Virat Kohli    -> profile: bio, rankings, batting/bowling stats
        /api/player?url=<cricbuzz profile url>   (exact, skips name lookup)
        /api/player?id=<cricbuzz id>
    GET /api/photo?name=Virat Kohli     -> 302 to that player's headshot
    GET /api/_debug                     -> parser diagnostics

SETUP (once):
    pip install requests
    # optional, only improves player name->profile lookup if Cricbuzz search misses:
    pip install googlesearch-python

RUN:
    python serve.py            # then open http://127.0.0.1:5000
"""

from __future__ import annotations

import json
import os
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from live.career import get_career, get_player_venues, get_teams
from live.commentary import get_commentary, get_facts
from live.config import CB_LIVE, PORT, WEB, _cdn_header
from live.fetch import cached, get_face
from live.matches import _fetch_matches, _fmt_match, _state, get_live, get_match, get_results, get_schedule
from live.players import get_player


# ---------- HTTP ----------
class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype="application/json", cache="no-store"):
        b = body if isinstance(body, bytes) else json.dumps(body).encode()
        if code == 200 and cache == "no-store":
            cache = _cdn_header(urllib.parse.urlparse(self.path).path) or cache
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", cache)
        if len(b) > 1400 and "gzip" in (self.headers.get("Accept-Encoding") or ""):
            import gzip

            b = gzip.compress(b, compresslevel=5)
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _redirect(self, url):
        self.send_response(302)
        self.send_header("Location", url)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", _cdn_header("/api/photo"))
        self.end_headers()

    def log_message(self, *a):
        pass

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        path, qs = u.path, urllib.parse.parse_qs(u.query)
        g = lambda k: (qs.get(k) or [""])[0]
        try:
            if path == "/api/live":
                return self._send(200, get_live())
            if path == "/api/schedule":
                return self._send(200, get_schedule())
            if path == "/api/results":
                return self._send(200, get_results())
            if path == "/api/match":
                mid = g("id")
                d = get_match(mid, g("slug") or None) if mid else None
                return self._send(200 if d else 404, d or {"error": "match not found"})
            if path == "/api/commentary":
                mid = g("id")
                d = get_commentary(mid, g("slug") or None) if mid else None
                return self._send(200 if d else 404, d or {"error": "no commentary"})
            if path == "/api/facts":
                mid = g("id")
                d = get_facts(mid, g("slug") or None) if mid else None
                return self._send(200 if d else 404, d or {"error": "no facts"})
            if path == "/api/career":
                pid = g("pid")
                d = get_career(pid) if pid else None
                return self._send(200 if d else 404, d or {"error": "no career data (is cil.db present?)"})
            if path == "/api/venues_player":
                pid = g("pid")
                d = get_player_venues(pid) if pid else None
                return self._send(200 if d else 404, d or {"error": "no venue data (is cil.db present?)"})
            if path == "/api/teams":
                d = get_teams(
                    fmt=g("fmt") or None,
                    gender=g("gender") or None,
                    intl=g("intl") == "1",
                    league=g("league") or None,
                    xleagues=g("xleagues") or None,
                )
                return self._send(200 if d else 404, d or {"error": "no team data (is cil.db present?)"})
            if path == "/api/player":
                p = get_player(name=g("name"), url=g("url"), cid=g("id"))
                return self._send(200 if p else 404, p or {"error": "player not found"})
            if path == "/api/face":
                try:
                    f = get_face(g("u"))
                except Exception:
                    f = None
                if f:
                    return self._send(200, f[0], f[1], "public, max-age=604800, s-maxage=2592000")
                return self._send(404, {"error": "no photo"}, cache="public, max-age=3600, s-maxage=3600")
            if path == "/api/photo":
                p = None
                if g("url") or g("name") or g("id"):
                    try:
                        p = get_player(name=g("name"), url=g("url"), cid=g("id"))
                    except Exception:
                        p = None
                img = (p or {}).get("image")
                return self._redirect(img) if img else self._send(404, {"error": "no photo"})
            if path == "/api/_debug":
                live = cached("live", 25, lambda: _fetch_matches(CB_LIVE))
                from collections import Counter

                return self._send(
                    200,
                    {
                        "n_parsed": len(live),
                        "states": dict(Counter(_state(d) for d in live)),
                        "sample": _fmt_match(live[0]) if live else None,
                    },
                )
        except Exception as e:
            return self._send(500, {"error": repr(e), "hint": "pip install requests"})
        self._static(path)

    def _static(self, path):
        rel = path.lstrip("/") or "landing.html"
        fp = os.path.normpath(os.path.join(WEB, rel))
        if os.path.isdir(fp):
            fp = os.path.join(fp, "index.html")
        if not fp.startswith(WEB) or not os.path.isfile(fp):
            return self._send(404, {"error": "not found"})
        ext = fp.rsplit(".", 1)[-1].lower()
        ctype = _CTYPES.get(ext, "application/octet-stream")
        is_text = ctype.startswith("text") or ext in ("js", "json", "svg", "webmanifest")
        st = os.stat(fp)
        etag = f'"{st.st_mtime_ns:x}-{st.st_size:x}"'
        # Images only change with a new commit: cache a day. Everything else (bundles,
        # html) is revalidated each visit; the ETag makes that a tiny 304, not a re-download.
        cache = "public, max-age=86400" if ctype.startswith("image/") else "no-cache"
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", cache)
            self.end_headers()
            return
        gz = is_text and "gzip" in (self.headers.get("Accept-Encoding") or "")
        body = _static_bytes(fp, st, gz)
        self.send_response(200)
        self.send_header("Content-Type", ctype + ("; charset=utf-8" if is_text else ""))
        self.send_header("Cache-Control", cache)
        self.send_header("ETag", etag)
        if is_text:
            self.send_header("Vary", "Accept-Encoding")
        if gz:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


_CTYPES = {
    "html": "text/html",
    "js": "application/javascript",
    "css": "text/css",
    "json": "application/json",
    "svg": "image/svg+xml",
    "webp": "image/webp",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "ico": "image/x-icon",
    "webmanifest": "application/manifest+json",
}
_gz_cache: dict = {}
_gz_lock = threading.Lock()


def _static_bytes(fp, st, gz):
    """File bytes, gzip-compressed once per (file, mtime) and kept in memory.

    Cohort bundles are 1-11 MB of JSON and compress ~6-8x, so this cuts egress
    (Render free tier bandwidth) and load time by the same factor."""
    if not gz:
        with open(fp, "rb") as f:
            return f.read()
    key = (fp, st.st_mtime_ns, st.st_size)
    with _gz_lock:
        hit = _gz_cache.get(fp)
        if hit and hit[0] == key:
            return hit[1]
    import gzip

    with open(fp, "rb") as f:
        data = gzip.compress(f.read(), compresslevel=6, mtime=0)
    with _gz_lock:
        _gz_cache[fp] = (key, data)
    return data


def main():
    print(f"Cricket Intelligence Lab  ->  http://127.0.0.1:{PORT}")
    print("(Live / Schedule / Results / Match / Player profiles use Cricbuzz - no browser needed.)")
    ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()  # 0.0.0.0 so cloud hosts can reach it


if __name__ == "__main__":
    main()
