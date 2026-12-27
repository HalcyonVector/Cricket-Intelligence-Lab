"""Live, upcoming and finished matches."""

from __future__ import annotations

import json
import re
import time

from live.config import (
    CB_LIVE,
    CB_MATCH,
    CB_RESULTS,
    CB_SCHEDULE,
    CB_SCORECARD,
    CB_SQUADS_URL,
    LIVE_STATES,
    UPCOMING_STATES,
)
from live.fetch import _balanced_objects, _decode_next_stream, _http_get, _now, cached
from live.scorecard import _parse_scorecard, _parse_squads


def _matches_from_html(html):
    stream = _decode_next_stream(html)
    slugmap = {}
    for i, sl in re.findall(r"/live-cricket-scores/(\d+)/([a-z0-9-]+)", html):
        slugmap.setdefault(i, sl)
    seen = {}
    for raw in _balanced_objects(stream, '{"matchInfo":'):
        try:
            d = json.loads(raw)
        except Exception:
            continue
        mi = d.get("matchInfo") or {}
        mid = mi.get("matchId")
        if mid is not None:
            d["slug"] = slugmap.get(str(mid)) or ""
            seen[mid] = d
    return list(seen.values())


def _fetch_matches(url):
    return _matches_from_html(_http_get(url))


# ---------- match shaping ----------
def _innings_str(team_score):
    if not isinstance(team_score, dict):
        return ""
    parts = []
    for k in sorted(team_score.keys()):
        inn = team_score[k]
        if not isinstance(inn, dict):
            continue
        r, w, o = inn.get("runs"), inn.get("wickets"), inn.get("overs")
        if r is None:
            continue
        w = 0 if w is None else w
        seg = f"{r}/{w}"
        if o is not None:
            seg += f" ({o})"
        parts.append(seg)
    return " & ".join(parts)


def _team(mi, n):
    t = mi.get(f"team{n}") or {}
    return t.get("teamName") or t.get("teamSName") or ""


def _venue(mi):
    v = mi.get("venueInfo") or {}
    return ", ".join(x for x in (v.get("ground"), v.get("city")) if x)


def _epoch_dt(mi):
    ms = mi.get("startDate")
    try:
        ms = int(ms)
    except Exception:
        return "", ""
    off = 0
    tz = (mi.get("venueInfo") or {}).get("timezone") or ""
    m = re.match(r"^([+-])(\d{2}):?(\d{2})$", tz)
    if m:
        sign = 1 if m.group(1) == "+" else -1
        off = sign * (int(m.group(2)) * 3600 + int(m.group(3)) * 60)
    t = time.gmtime(ms / 1000 + off)
    return time.strftime("%Y-%m-%d", t), time.strftime("%H:%M", t)


def _fmt_match(d):
    mi = d.get("matchInfo") or {}
    ms = d.get("matchScore") or {}
    teams = [
        {"name": _team(mi, 1), "score": _innings_str(ms.get("team1Score"))},
        {"name": _team(mi, 2), "score": _innings_str(ms.get("team2Score"))},
    ]
    desc = mi.get("matchDesc") or ""
    title = " vs ".join(t["name"] for t in teams if t["name"])
    if desc:
        title = f"{title} - {desc}" if title else desc
    return {
        "id": mi.get("matchId"),
        "slug": d.get("slug") or "",
        "series": mi.get("seriesName") or "",
        "title": title,
        "status": mi.get("status") or mi.get("stateTitle") or mi.get("state") or "",
        "state": mi.get("state") or "",
        "format": mi.get("matchFormat") or "",
        "venue": _venue(mi),
        "teams": teams,
        "note": mi.get("shortStatus") or "",
    }


def _fmt_sched(d):
    mi = d.get("matchInfo") or {}
    f = _fmt_match(d)
    date, tm = _epoch_dt(mi)
    return {"date": date, "time": tm, "title": f["title"], "series": f["series"], "venue": _venue(mi)}


def _state(d):
    return str((d.get("matchInfo") or {}).get("state") or "").lower()


def get_live():
    ms = cached("live", 25, lambda: _fetch_matches(CB_LIVE))
    return {"generated": _now(), "matches": [_fmt_match(d) for d in ms if _state(d) in LIVE_STATES]}


def get_schedule():
    def build():
        seen = {}
        for url in (CB_SCHEDULE, CB_LIVE):
            try:
                for d in _fetch_matches(url):
                    mid = (d.get("matchInfo") or {}).get("matchId")
                    if mid is not None:
                        seen[mid] = d
            except Exception:
                pass
        return list(seen.values())

    ms = cached("schedule", 60, build)
    out = [_fmt_sched(d) for d in ms if _state(d) in UPCOMING_STATES]
    out.sort(key=lambda x: (x.get("date") or "9999", x.get("time") or ""))
    return {"generated": _now(), "matches": out}


def get_results():
    def build():
        for url in (CB_RESULTS, CB_LIVE):
            try:
                return _fetch_matches(url)
            except Exception:
                continue
        return []

    ms = cached("results", 120, build)
    return {"generated": _now(), "matches": [_fmt_match(d) for d in ms if _state(d) in ("complete", "abandon")]}


def get_match(mid, slug=None):
    """Detail for one match: summary + full scorecard (innings/batting/bowling) + playing XIs."""

    def build():
        m = None
        for url in (CB_LIVE, CB_RESULTS, CB_MATCH.format(mid=mid)):
            try:
                for d in _fetch_matches(url):
                    if str((d.get("matchInfo") or {}).get("matchId")) == str(mid):
                        m = _fmt_match(d)
                        mi = d.get("matchInfo") or {}
                        toss = mi.get("tossResults") or {}
                        if isinstance(toss, dict):
                            tw = toss.get("tossWinnerName") or ""
                            dec = toss.get("decision") or ""
                            m["toss"] = f"{tw} opt to {dec}".strip() if tw else ""
                        else:
                            m["toss"] = str(toss)
                        m["date"], m["time"] = _epoch_dt(mi)
                        break
                if m:
                    break
            except Exception:
                continue
        if not m:
            m = {"id": mid}
        sl = slug or m.get("slug") or "x"
        try:
            m["innings"] = _parse_scorecard(_http_get(CB_SCORECARD.format(mid=mid, slug=sl)))
        except Exception:
            m["innings"] = []
        try:
            m["squads"] = _parse_squads(_http_get(CB_SQUADS_URL.format(mid=mid, slug=sl)))
        except Exception:
            m["squads"] = []
        return m

    return cached(f"match:{mid}:{slug or ''}", 25, build)
