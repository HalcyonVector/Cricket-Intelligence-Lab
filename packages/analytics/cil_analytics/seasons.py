"""The season review pages."""

from __future__ import annotations

import re as _re
from collections import defaultdict

from .extras_common import BAT, BOWLER_WKT, LEGAL, _rows

# International finals worth calling a season's champion: World Cups, the Champions Trophy, the World
# Test Championship and the Asia Cup. Qualifiers and regional events are left out.
MAJOR_EVENT = _re.compile(
    r"^(ICC )?(Men's |Women's )?(Cricket )?(T20 |Twenty20 )?(World Cup|World Twenty20|World T20|Champions Trophy|"
    r"World Test Championship)$|^(Men's |Women's )?(T20 |Twenty20 )?Asia Cup$|^Asian Cricket Council Women's Twenty20 Asia Cup$",
    _re.I,
)


def season_review(conn, P, intl=False):
    """Per season (calendar year): the final(s) that decide a champion, and the season's best
    innings and best spell. For internationals only the major events' finals count (MAJOR_EVENT).
    Leaders, sixes and standings come from yb/yw/teams in the browser."""
    out = defaultdict(dict)
    for m in _rows(
        conn,
        """SELECT m.match_id id, m.match_date d, m.team_a a, m.team_b b, m.winner w, m.result_type rt, m.venue v, m.league ev
            FROM dim_match m JOIN sm ON sm.match_id=m.match_id WHERE LOWER(m.stage)='final' ORDER BY m.match_date""",
    ):
        if intl and not MAJOR_EVENT.match((m["ev"] or "").strip()):
            continue
        inns = _rows(
            conn,
            f"""SELECT innings_no i, MAX(batting_team) t, SUM(runs_batter+runs_extras) r,
                SUM(player_out_id IS NOT NULL) w, SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) b
                FROM sd WHERE match_id=? GROUP BY innings_no ORDER BY innings_no""",
            (m["id"],),
        )
        out[int(m["d"][:4])].setdefault("finals", []).append(
            {
                "id": m["id"],
                "date": m["d"],
                "teams": [m["a"], m["b"]],
                "winner": m["w"],
                "result": m["rt"],
                "venue": m["v"],
                "event": m["ev"] if intl else None,
                "inns": [[r["t"], r["r"] or 0, r["w"] or 0, r["b"] or 0] for r in inns],
            }
        )
    best_i, best_s = {}, {}
    for r in _rows(
        conn,
        f"""SELECT s.yr yr, s.batter_id pid, s.match_id mid, MAX(s.batting_team) t, MAX(s.bowling_team) vs,
            SUM(s.runs_batter) r, COUNT(*) b FROM sd s WHERE {BAT.replace("extra_type", "s.extra_type")} AND s.batter_id IS NOT NULL
            GROUP BY s.yr, s.batter_id, s.match_id, s.innings_no""",
    ):
        if not r["yr"] or not str(r["yr"]).isdigit():
            continue
        k = int(r["yr"])
        cur = best_i.get(k)
        if cur is None or (r["r"], -r["b"]) > (cur["r"], -cur["b"]):
            best_i[k] = r
    for r in _rows(
        conn,
        f"""SELECT s.yr yr, s.bowler_id pid, s.match_id mid, MAX(s.bowling_team) t, MAX(s.batting_team) vs,
            SUM(CASE WHEN {BOWLER_WKT.replace("wicket_kind", "s.wicket_kind")} THEN 1 ELSE 0 END) w,
            SUM(s.runs_bowler) r, SUM(CASE WHEN {LEGAL.replace("extra_type", "s.extra_type")} THEN 1 ELSE 0 END) b
            FROM sd s WHERE s.bowler_id IS NOT NULL GROUP BY s.yr, s.bowler_id, s.match_id, s.innings_no""",
    ):
        if not r["yr"] or not str(r["yr"]).isdigit() or not r["w"]:
            continue
        k = int(r["yr"])
        cur = best_s.get(k)
        if cur is None or (r["w"], -r["r"]) > (cur["w"], -cur["r"]):
            best_s[k] = r
    for k, r in best_i.items():
        out[k]["bi"] = [P(r["pid"]), r["r"], r["b"], r["t"], r["vs"], r["mid"]]
    for k, r in best_s.items():
        out[k]["bs"] = [P(r["pid"]), r["w"], r["r"], r["b"], r["t"], r["vs"], r["mid"]]
    season_extras(conn, P, out)
    return {str(k): v for k, v in sorted(out.items())}


def season_extras(conn, P, out):
    """More of each season: the knockout matches, the highest and lowest totals, the biggest
    wins, the closest finishes, and every hundred and five-wicket haul."""
    inns = defaultdict(list)  # match -> [(innings, team, runs, wickets, legal balls)]
    for r in _rows(
        conn,
        f"""SELECT match_id m, innings_no i, MAX(batting_team) t, SUM(runs_batter+runs_extras) r,
            SUM(CASE WHEN wicket_kind IS NOT NULL AND wicket_kind NOT IN ('retired hurt','retired not out') THEN 1 ELSE 0 END) w,
            SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) b FROM sd GROUP BY match_id, innings_no ORDER BY match_id, innings_no""",
    ):
        inns[r["m"]].append([r["i"], r["t"], r["r"] or 0, r["w"] or 0, r["b"] or 0])
    fmt = (_rows(conn, "SELECT MAX(m.format) f FROM dim_match m JOIN sm ON sm.match_id=m.match_id") or [{"f": "t20"}])[
        0
    ]["f"]
    cap = {"t20": 120, "odi": 300}.get(fmt)
    tots, wins, close, ko = defaultdict(list), defaultdict(list), defaultdict(list), defaultdict(list)
    for m in _rows(
        conn,
        """SELECT m.match_id id, m.match_date d, m.team_a a, m.team_b b, m.winner w, m.result_type rt,
            m.stage st, m.is_knockout k FROM dim_match m JOIN sm ON sm.match_id=m.match_id""",
    ):
        if not m["d"] or not m["d"][:4].isdigit():
            continue
        y, I = int(m["d"][:4]), inns.get(m["id"], [])
        vs = lambda t: m["b"] if t == m["a"] else m["a"]
        for i in I:
            if cap and i[0] <= 2 and (i[4] >= cap * 0.5 or i[3] >= 10):  # completed-ish limited-overs innings
                tots[y].append([i[2], i[3], i[4], i[1], vs(i[1]), m["id"], m["d"]])
            elif not cap:
                tots[y].append([i[2], i[3], i[4], i[1], vs(i[1]), m["id"], m["d"]])
        if (m["st"] or m["k"]) and (m["st"] or "").lower() != "final":
            ko[y].append(
                [
                    m["d"],
                    m["id"],
                    m["st"] or "Knockout",
                    m["a"],
                    m["b"],
                    m["w"],
                    m["rt"],
                    [[i[1], i[2], i[3], i[4]] for i in I[:4]],
                ]
            )
        if cap and m["w"] and len(I) >= 2 and I[0][0] == 1 and I[1][0] == 2:
            if I[1][1] == m["w"]:  # chased it: by wickets, with balls to spare
                margin = ("wkts", 10 - I[1][3], cap - I[1][4])
                tight = margin[2] <= 2
            else:
                margin = ("runs", I[0][2] - I[1][2], 0)
                tight = margin[1] <= 3
            row = [m["d"], m["id"], m["w"], vs(m["w"]), margin[0], margin[1], margin[2]]
            wins[y].append(row)
            if tight:
                close[y].append(row)
    tons, fives = defaultdict(list), defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT yr, batter_id pid, match_id mid, MAX(batting_team) t, MAX(bowling_team) vs,
            SUM(runs_batter) r, COUNT(*) b FROM sd WHERE {BAT} AND batter_id IS NOT NULL
            GROUP BY yr, batter_id, match_id, innings_no HAVING SUM(runs_batter) >= 100""",
    ):
        if r["yr"] and str(r["yr"]).isdigit():
            tons[int(r["yr"])].append([P(r["pid"]), r["r"], r["b"], r["t"], r["vs"], r["mid"]])
    for r in _rows(
        conn,
        f"""SELECT yr, bowler_id pid, match_id mid, MAX(bowling_team) t, MAX(batting_team) vs,
            SUM(CASE WHEN {BOWLER_WKT} THEN 1 ELSE 0 END) w, SUM(runs_bowler) r,
            SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) b FROM sd WHERE bowler_id IS NOT NULL
            GROUP BY yr, bowler_id, match_id, innings_no HAVING SUM(CASE WHEN {BOWLER_WKT} THEN 1 ELSE 0 END) >= 5""",
    ):
        if r["yr"] and str(r["yr"]).isdigit():
            fives[int(r["yr"])].append([P(r["pid"]), r["w"], r["r"], r["b"], r["t"], r["vs"], r["mid"]])
    for y in set(tots) | set(ko) | set(wins) | set(tons) | set(fives):
        S = out[y]
        t = tots.get(y, [])
        S["hi"] = sorted(t, key=lambda r: -r[0])[:3]
        S["lo"] = sorted([r for r in t if r[1] >= 10], key=lambda r: r[0])[:3]
        w = wins.get(y, [])
        S["bigr"] = sorted([r for r in w if r[4] == "runs"], key=lambda r: -r[5])[:1]
        S["bigw"] = sorted([r for r in w if r[4] == "wkts"], key=lambda r: (-r[5], -r[6]))[:1]
        S["close"] = sorted(close.get(y, []), key=lambda r: r[5] if r[4] == "runs" else r[6])[:5]
        S["ko"] = sorted(ko.get(y, []))
        S["tons"] = sorted(tons.get(y, []), key=lambda r: (-r[1], r[2]))
        S["fives"] = sorted(fives.get(y, []), key=lambda r: (-r[1], r[2]))
