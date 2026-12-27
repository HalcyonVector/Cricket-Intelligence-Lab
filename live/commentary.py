"""Ball-by-ball commentary and match facts."""

from __future__ import annotations

import json
import os
import re
import threading

from live.config import CACHE, CB_COMMENTARY, CB_FACTS, CB_FULLCOMM
from live.fetch import _decode_next_stream, _http_get, cached


def _all_objects(s):
    """Yield every balanced {...} object substring in s (all nesting depths),
    respecting JSON string escaping. Lets us find commentary entries regardless
    of their key order or how deeply Cricbuzz nests them."""
    stack = []
    in_str = False
    esc = False
    for i, c in enumerate(s):
        if in_str:
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
        else:
            if c == '"':
                in_str = True
            elif c == "{":
                stack.append(i)
            elif c == "}" and stack:
                st = stack.pop()
                yield s[st : i + 1]


def _apply_formats(txt, fmts):
    """Cricbuzz full-commentary embeds tokens (e.g. B0$) replaced by commentaryFormats."""
    if not txt or not isinstance(fmts, dict):
        return txt
    for info in fmts.values():
        if not isinstance(info, dict):
            continue
        ids = info.get("formatId") or []
        vals = info.get("formatValue") or []
        for i, tok in enumerate(ids):
            if tok:
                txt = txt.replace(tok, vals[i] if i < len(vals) else "")
    return txt


def _commentary_entries(s):
    """Parse commentary from a decoded next-stream. Handles both the live page
    (flat {"matchId":...commText...} objects, latest ~20 balls) and the full
    commentary page (nested commentary[].commentaryList[] {"commText":...} entries
    for the whole innings)."""
    ents, seen = [], set()
    for o in _all_objects(s):
        if o.count('"commText"') == 1:  # innermost commentary entry (not the container)
            try:
                d = json.loads(o)
            except Exception:
                continue
            if "commText" not in d:
                continue
            txt = _apply_formats(d.get("commText") or "", d.get("commentaryFormats"))
            t = txt.strip()
            if not t or re.match(r"^\$\w+$", t):
                continue
            ts = d.get("timestamp") or 0
            key = (ts, d.get("ballNbr"), t[:48])
            if key in seen:
                continue
            seen.add(key)
            ev = [e for e in (d.get("event") or []) if str(e).lower() not in ("all", "none")]
            osp = d.get("overSeparator")
            ov = None
            if isinstance(osp, dict):
                bt = osp.get("batTeamObj") or {}
                ov = {
                    "over": osp.get("overNumber"),
                    "runs": osp.get("overRuns"),
                    "score": bt.get("teamScore"),
                    "team": bt.get("teamName"),
                }
            bm = d.get("ballMetric")
            ents.append(
                {
                    "ts": ts,
                    "inn": d.get("inningsId"),
                    "ball": bm if isinstance(bm, (int, float)) else None,
                    "text": txt,
                    "events": ev,
                    "over": ov,
                }
            )
    ents.sort(key=lambda x: x["ts"], reverse=True)
    return ents


def _parse_commentary(html):
    return _commentary_entries(_decode_next_stream(html))


def _parse_facts(html):
    s = _decode_next_stream(html)
    out, seen = [], set()
    for lab, val in re.findall(r'"font-bold","children":"([^"]+)"\}\],\["\$","div",null,\{"children":"([^"]*)"', s):
        if val and lab not in seen:
            seen.add(lab)
            out.append({"label": lab, "value": val})
    return out


# Cricbuzz only server-renders the latest ~2 overs and loads older commentary via
# internal Next.js server actions (no stable GET endpoint). So we ACCUMULATE: each
# poll merges the newest balls into a per-match store on disk, building the whole
# innings over the course of the match. Keyed by (timestamp, ballNbr, text) so
# repeated polls don't duplicate.
_comm_store: dict = {}
_comm_lock = threading.Lock()


def _comm_path(mid):
    return os.path.join(CACHE, f"comm_{mid}.json")


def _comm_load(mid):
    if mid in _comm_store:
        return _comm_store[mid]
    d = {}
    try:
        with open(_comm_path(mid), encoding="utf-8") as f:
            for e in json.load(f):
                d[_comm_key(e)] = e
    except Exception:
        pass
    _comm_store[mid] = d
    return d


def _comm_save(mid, d):
    try:
        with open(_comm_path(mid), "w", encoding="utf-8") as f:
            json.dump(list(d.values()), f)
    except Exception:
        pass


def _comm_key(e):
    return f"{e.get('ts')}|{e.get('inn')}|{(e.get('text') or '')[:48]}"


def get_commentary(mid, slug=None):
    slg = slug or "x"

    # poll the live + full pages at most every 20s, merge whatever they expose now
    def fetch_now():
        ents = []
        for url in (CB_COMMENTARY.format(mid=mid, slug=slg), CB_FULLCOMM.format(mid=mid, slug=slg)):
            try:
                ents += _parse_commentary(_http_get(url))
            except Exception:
                pass
        return ents

    page = cached(f"commpage:{mid}", 20, fetch_now)
    with _comm_lock:
        store = _comm_load(mid)
        changed = False
        for e in page:
            k = _comm_key(e)
            if k not in store:
                store[k] = e
                changed = True
        if changed:
            _comm_save(mid, store)
        ents = sorted(store.values(), key=lambda x: x.get("ts") or 0, reverse=True)
    return {"commentary": ents, "full": len(ents) > 25, "accumulated": len(ents)}


def get_facts(mid, slug=None):
    return cached(
        f"facts:{mid}:{slug or ''}",
        300,
        lambda: {"facts": _parse_facts(_http_get(CB_FACTS.format(mid=mid, slug=slug or "x")))},
    )
