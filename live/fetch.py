"""Fetch pages with a short cache and pull the JSON out of Cricbuzz's page payload."""

from __future__ import annotations

import json
import re
import threading
import time

from live.config import HEADERS

_mem: dict = {}
_lock = threading.Lock()


def _now():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def cached(key, ttl, fn):
    now = time.time()
    with _lock:
        v = _mem.get(key)
        if v and v[0] > now:
            return v[1]
    data = fn()
    with _lock:
        _mem[key] = (now + ttl, data)
    return data


# ---------- Cricbuzz Next.js payload extraction ----------
_session = None


def _http_get(url):
    # one pooled session per process: warm calls (and warm serverless instances) skip
    # re-loading TLS certificates and re-handshaking with Cricbuzz
    global _session
    if _session is None:
        import requests

        _session = requests.Session()
        _session.headers.update(HEADERS)
    r = _session.get(url, timeout=30, allow_redirects=True)
    r.raise_for_status()
    return r.text


# Cricbuzz answers a missing or briefly unavailable headshot with its own logo (a redirect to
# c582022, or the stored "no photo" id c182026) instead of an error. /api/face fetches the
# headshot without following redirects and answers 404 for anything that isn't the photo, so the
# page shows the player's initials instead of the logo. Only Cricbuzz headshot paths are accepted.
CB_FACE = re.compile(r"/a/img/v1/i1/c(\d+)/[a-z0-9-]+\.jpg")
CB_NOPHOTO = {"182026", "582022"}


def get_face(path):
    m = CB_FACE.fullmatch(path or "")
    if not m or m.group(1) in CB_NOPHOTO:
        return None
    global _session
    if _session is None:
        import requests

        _session = requests.Session()
        _session.headers.update(HEADERS)
    r = _session.get("https://static.cricbuzz.com" + path + "?d=high&p=gthumb", timeout=10, allow_redirects=False)
    ctype = r.headers.get("Content-Type", "")
    if r.status_code != 200 or not ctype.startswith("image/") or len(r.content) < 400:
        return None
    return r.content, ctype


_JSON = json.JSONDecoder()


def _decode_next_stream(html):
    """Concatenate + unescape every self.__next_f.push([_, "<chunk>"]) string.

    Each push(...) argument is a JSON array, so the C-accelerated raw_decode parses it
    in place (much cheaper than scanning character by character in Python)."""
    out, key, i = [], "self.__next_f.push(", 0
    while True:
        j = html.find(key, i)
        if j < 0:
            break
        k = j + len(key)
        try:
            a, end = _JSON.raw_decode(html, k)
            if isinstance(a, list) and len(a) > 1 and isinstance(a[1], str):
                out.append(a[1])
            i = end
        except ValueError:
            i = k
    return "".join(out)


def _scan_balanced(s, j):
    """From index j (which must point at '{'), return the balanced {...} substring."""
    depth, instr, esc, k = 0, False, False, j
    while k < len(s):
        c = s[k]
        if esc:
            esc = False
        elif c == "\\":
            esc = True
        elif c == '"':
            instr = not instr
        elif not instr:
            if c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    return s[j : k + 1]
        k += 1
    return None


def _balanced_objects(s, start_key):
    res = []
    for m in re.finditer(re.escape(start_key), s):
        obj = _scan_balanced(s, m.start())
        if obj:
            res.append(obj)
    return res


def _object_after(s, key):
    """The balanced object that is the VALUE following `key` (e.g. '\"playerData\":')."""
    i = s.find(key)
    if i < 0:
        return None
    j = s.find("{", i)
    return _scan_balanced(s, j) if j >= 0 else None
