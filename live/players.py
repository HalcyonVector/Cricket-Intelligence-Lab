"""Player profiles from Cricbuzz."""

from __future__ import annotations

import json
import os
import re
import urllib.parse

from live.config import CACHE, CB_PROFILE
from live.fetch import _decode_next_stream, _http_get, _object_after, cached


# ---------- player profiles ----------
def _stats_table(block):
    if not isinstance(block, dict):
        return {}
    fmts = (block.get("headers") or [])[1:]
    out = {f: {} for f in fmts}
    for row in block.get("values") or []:
        vals = row.get("values") if isinstance(row, dict) else None
        if not vals:
            continue
        metric = vals[0]
        for i, f in enumerate(fmts, start=1):
            if i < len(vals):
                out[f][metric] = vals[i]
    return out


def _parse_player(html):
    s = _decode_next_stream(html)
    pd = {}
    raw = _object_after(s, '"playerData":')
    if raw:
        try:
            pd = json.loads(raw)
        except Exception:
            pd = {}
    bat = _object_after(s, '"playerBattingStats":')
    bowl = _object_after(s, '"playerBowlingStats":')
    try:
        bat = json.loads(bat) if bat else {}
    except Exception:
        bat = {}
    try:
        bowl = json.loads(bowl) if bowl else {}
    except Exception:
        bowl = {}
    img = pd.get("image") or ""
    if img.startswith("http://"):
        img = "https://" + img[len("http://") :]
    if not img and pd.get("faceImageId"):
        img = f"https://static.cricbuzz.com/a/img/v1/152x152/i1/c{pd['faceImageId']}/x.jpg"
    return {
        "id": pd.get("id"),
        "name": pd.get("name") or pd.get("fullName") or "",
        "country": pd.get("intlTeam") or "",
        "role": pd.get("role") or "",
        "battingStyle": pd.get("bat") or "",
        "bowlingStyle": pd.get("bowl") or "",
        "dob": pd.get("DoBFormat") or pd.get("DoB") or "",
        "image": img,
        "rankings": pd.get("rankings") or {},
        "batting": _stats_table(bat),
        "bowling": _stats_table(bowl),
    }


def cricbuzz_profile_candidates(name):
    """Find cricbuzz /profiles/<id>/<slug> links for a name via DuckDuckGo HTML
    (scrapeable, no key; Cricbuzz has no public search page and Google blocks scraping)."""
    q = urllib.parse.quote(f"{name} cricbuzz profile")
    cands = []
    for url in (f"https://html.duckduckgo.com/html/?q={q}", f"https://lite.duckduckgo.com/lite/?q={q}"):
        try:
            dec = urllib.parse.unquote(_http_get(url))
        except Exception:
            continue
        for mm in re.finditer(r"cricbuzz\.com/profiles/(\d+)/([a-z0-9-]+)", dec):
            cands.append((mm.group(1), mm.group(2)))
        if cands:
            break
    if not cands:  # last resort
        try:
            from googlesearch import search

            for r in search(f"{name} cricbuzz profile", num_results=5):
                mm = re.search(r"/profiles/(\d+)/([a-z0-9-]+)", r)
                if mm:
                    cands.append((mm.group(1), mm.group(2)))
        except Exception:
            pass
    return cands


def resolve_profile(name):
    """Best-effort name -> (cricbuzz_id, profile_url), cached to disk."""
    pf = os.path.join(CACHE, "profiles.json")
    try:
        db = json.load(open(pf))
    except Exception:
        db = {}
    key = name.lower().strip()
    if key in db:
        v = db[key]
        return (v.get("cid"), v.get("url")) if v else (None, None)
    cands = cricbuzz_profile_candidates(name)
    if not cands:
        db[key] = None
    tokens = [t for t in re.split(r"\s+", name.lower()) if t]
    if cands:

        def score(c):
            slug = c[1].lower()
            return (sum(t in slug for t in tokens), -len(slug))

        cid, slug = sorted(set(cands), key=score, reverse=True)[0]
        url = f"https://www.cricbuzz.com/profiles/{cid}/{slug}"
        db[key] = {"cid": cid, "url": url}
    try:
        json.dump(db, open(pf, "w"))
    except Exception:
        pass
    return (db[key]["cid"], db[key]["url"]) if db.get(key) else (None, None)


def get_player(name=None, url=None, cid=None):
    if not url:
        if cid:
            url = CB_PROFILE.format(cid=cid)
        elif name:
            _, url = resolve_profile(name)
    if not url:
        return None
    return cached("pl:" + url, 3600, lambda: _parse_player(_http_get(url)))
