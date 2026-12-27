"""Scorecards and squads."""

from __future__ import annotations

import json
import re

from live.fetch import _balanced_objects, _decode_next_stream


def _scan_array(s, j):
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
            if c == "[":
                depth += 1
            elif c == "]":
                depth -= 1
                if depth == 0:
                    return s[j : k + 1]
        k += 1
    return None


def _parse_scorecard(html):
    s = _decode_next_stream(html)
    keyn = lambda kv: int(kv[0].split("_")[1]) if "_" in kv[0] else 0
    inns = []
    for raw in _balanced_objects(s, '{"matchId":'):
        try:
            d = json.loads(raw)
        except Exception:
            continue
        if "batTeamDetails" not in d:
            continue
        bt = d.get("batTeamDetails") or {}
        bw = d.get("bowlTeamDetails") or {}
        sd = d.get("scoreDetails") or {}
        ex = d.get("extrasData") or {}
        wk = d.get("wicketsData") or {}
        bats = [
            {
                "name": b.get("batName"),
                "capt": b.get("isCaptain"),
                "keeper": b.get("isKeeper"),
                "out": b.get("outDesc") or "",
                "runs": b.get("runs"),
                "balls": b.get("balls"),
                "fours": b.get("fours"),
                "sixes": b.get("sixes"),
                "sr": b.get("strikeRate"),
            }
            for k, b in sorted((bt.get("batsmenData") or {}).items(), key=keyn)
        ]
        bowls = [
            {
                "name": b.get("bowlName"),
                "overs": b.get("overs"),
                "maidens": b.get("maidens"),
                "runs": b.get("runs"),
                "wickets": b.get("wickets"),
                "econ": b.get("economy"),
            }
            for k, b in sorted((bw.get("bowlersData") or {}).items(), key=keyn)
        ]
        fow = [
            {"name": w.get("batName"), "over": w.get("wktOver"), "runs": w.get("wktRuns"), "nbr": w.get("wktNbr")}
            for k, w in sorted((wk or {}).items(), key=keyn)
        ]
        inns.append(
            {
                "battingTeam": bt.get("batTeamName") or "",
                "bowlingTeam": bw.get("bowlTeamName") or "",
                "runs": sd.get("runs"),
                "wickets": sd.get("wickets"),
                "overs": sd.get("overs"),
                "runRate": sd.get("runRate"),
                "extras": ex.get("total"),
                "batsmen": bats,
                "bowlers": bowls,
                "fow": fow,
            }
        )
    return inns


def _parse_squads(html):
    s = _decode_next_stream(html)
    teams = {}
    for mm in re.finditer(r'"playing XI":', s):
        j = s.find("[", mm.end())
        arr = _scan_array(s, j) if j >= 0 else None
        if not arr:
            continue
        try:
            players = json.loads(arr)
        except Exception:
            continue
        for pl in players:
            tn = pl.get("teamName") or "?"
            img = ""
            pid = pl.get("id")
            if pid:
                img = f"https://i.cricketcb.com/stats/img/faceImages/{pid}.jpg"
            teams.setdefault(tn, []).append(
                {
                    "name": pl.get("fullName") or pl.get("name"),
                    "role": pl.get("role") or "",
                    "capt": bool(pl.get("captain")),
                    "keeper": bool(pl.get("keeper")),
                    "img": img,
                }
            )
    return [{"team": k, "players": v} for k, v in teams.items()]
