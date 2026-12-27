"""Batting, bowling, percentile, partnership and spell tables for one cohort."""

from __future__ import annotations

from collections import defaultdict

import numpy as np

from .scopes import BAT, LEGAL, _rows


def batting_table(conn, extra="", params=()):
    sql = f"""SELECT batter_id pid, COUNT(*) balls, SUM(runs_batter) runs,
        SUM(CASE WHEN runs_batter IN (4,6) THEN 1 ELSE 0 END) boundaries,
        SUM(CASE WHEN runs_batter=6 THEN 1 ELSE 0 END) sixes,
        SUM(CASE WHEN runs_batter=0 THEN 1 ELSE 0 END) dots,
        SUM(CASE WHEN runs_batter>0 THEN 1 ELSE 0 END) scoring,
        SUM(CASE WHEN runs_batter=1 THEN 1 ELSE 0 END) ones,
        SUM(CASE WHEN runs_batter IN (1,2,3) THEN 1 ELSE 0 END) rot,
        SUM(CASE WHEN runs_batter IN (4,6) THEN runs_batter ELSE 0 END) bnd_runs
        FROM sd WHERE {BAT} {extra} GROUP BY batter_id"""
    return {r["pid"]: r for r in _rows(conn, sql, params) if r["pid"] and r["balls"]}


def dismissals(conn, extra="", params=()):
    sql = f"""SELECT player_out_id pid, COUNT(*) outs FROM sd
        WHERE player_out_id IS NOT NULL {extra} GROUP BY player_out_id"""
    return {r["pid"]: r["outs"] for r in _rows(conn, sql, params) if r["pid"]}


def innings_scores(conn):
    by = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT batter_id pid, SUM(runs_batter) score FROM sd
            WHERE {BAT} GROUP BY batter_id, match_id, innings_no""",
    ):
        if r["pid"]:
            by[r["pid"]].append(r["score"])
    return by


def _bm(a, outs):
    runs, balls = a["runs"], a["balls"]
    return {
        "balls": balls,
        "runs": runs,
        "outs": outs,
        "sr": round(100 * runs / balls, 1) if balls else 0,
        "avg": round(runs / outs, 1) if outs else (float(runs) if runs else 0.0),
        "boundary_pct": round(100 * a["boundaries"] / balls, 1) if balls else 0,
        "dot_pct": round(100 * a["dots"] / balls, 1) if balls else 0,
        "rps": round(runs / a["scoring"], 2) if a["scoring"] else 0,
        "boundary_dep": round(100 * a["bnd_runs"] / runs, 1) if runs else 0,
        "sixes": a["sixes"],
        "singles_pct": round(100 * a.get("ones", 0) / balls, 1) if balls else 0,
        "strike_rot": round(100 * a.get("rot", 0) / balls, 1) if balls else 0,
    }


def bowling_table(conn, extra="", params=()):
    """Bowling figures. runs_bowler (set at load) leaves out byes, leg-byes and penalty runs, which
    count for the team but not against the bowler; a ball with only those is a dot ball."""
    sql = f"""SELECT bowler_id pid,
        SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) balls, SUM(runs_bowler) runs,
        SUM(CASE WHEN wicket_kind IS NOT NULL AND wicket_kind NOT IN
            ('run out','retired hurt','retired out','obstructing the field','timed out',
             'handled the ball') THEN 1 ELSE 0 END) wickets,
        SUM(CASE WHEN runs_bowler=0 AND {LEGAL} THEN 1 ELSE 0 END) dots,
        SUM(CASE WHEN runs_batter IN (4,6) THEN 1 ELSE 0 END) bnd
        FROM sd WHERE 1=1 {extra} GROUP BY bowler_id"""
    out = {}
    for r in _rows(conn, sql, params):
        if not r["pid"] or not r["balls"]:
            continue
        b = r["balls"]
        out[r["pid"]] = {
            "balls": b,
            "runs": r["runs"],
            "wickets": r["wickets"],
            "economy": round(r["runs"] / (b / 6), 2) if b else 0,
            "bowl_avg": round(r["runs"] / r["wickets"], 1) if r["wickets"] else None,
            "bowl_sr": round(b / r["wickets"], 1) if r["wickets"] else None,
            "dot_pct": round(100 * r["dots"] / b, 1) if b else 0,
            "bnd_pct": round(100 * r["bnd"] / b, 1) if b else 0,
        }
    return out


def percentiles(values, invert=False):
    items = [(k, v) for k, v in values.items() if v is not None]
    if len(items) < 3:
        return {k: 50.0 for k, _ in items}
    xs = np.array([v for _, v in items], float)
    order = xs.argsort()
    ranks = np.empty_like(order, float)
    ranks[order] = np.arange(1, len(xs) + 1)
    pct = ranks / len(xs) * 100
    if invert:
        pct = 100 - pct + (100 / len(xs))
    return {items[i][0]: round(float(pct[i]), 1) for i in range(len(items))}


# A player must have faced/bowled this many times the rate qualifier before they can be
# flagged as an outlier; otherwise associate tail-enders on 60 balls dominate the list.
FLAG_SAMPLE_MULT = 3


def linfit(pids, x, y, names, z_thresh=2.5, can_flag=None):
    """Fit y~x and z-score the residuals. can_flag[i]=False keeps a point on the
    chart but never flags it (small samples are noisy, not interesting)."""
    x = np.array(x, float)
    y = np.array(y, float)
    if len(x) < 6:
        return {"slope": 0, "intercept": 0, "points": []}
    slope, intercept = np.polyfit(x, y, 1)
    resid = y - (slope * x + intercept)
    z = (resid - resid.mean()) / (resid.std() + 1e-9)
    pts = [
        {
            "pid": pids[i],
            "name": names[i],
            "x": round(float(x[i]), 2),
            "y": round(float(y[i]), 2),
            "z": round(float(z[i]), 2),
            "flag": bool(abs(z[i]) > z_thresh and (can_flag is None or can_flag[i])),
        }
        for i in range(len(x))
    ]
    return {"slope": round(float(slope), 4), "intercept": round(float(intercept), 4), "points": pts}


def top_partnerships(conn, names, limit=300):
    """Wicket-delimited partnership stands across the cohort, biggest first.
    A stand = runs (incl. extras) added while the same two batsmen are at the crease,
    ended by any dismissal. Walks deliveries in order (cheap single pass)."""
    rows = _rows(
        conn,
        """SELECT match_id, innings_no, over_no, ball_in_over,
        batter_id, non_striker_id, runs_batter, runs_extras, extra_type, player_out_id
        FROM sd ORDER BY match_id, innings_no, over_no, ball_in_over""",
    )
    stands, cur, last_mi = [], None, None

    def flush():
        nonlocal cur
        if cur and len(cur["bats"]) == 2:
            a, b = sorted(cur["bats"])
            stands.append((a, b, cur["runs"], cur["balls"]))
        cur = None

    for r in rows:
        mi = (r["match_id"], r["innings_no"])
        if mi != last_mi:
            flush()
            last_mi = mi
        if cur is None:
            cur = {"runs": 0, "balls": 0, "bats": set()}
        cur["runs"] += (r["runs_batter"] or 0) + (r["runs_extras"] or 0)
        if r["extra_type"] not in ("wides", "noballs"):
            cur["balls"] += 1
        if r["batter_id"]:
            cur["bats"].add(r["batter_id"])
        if r["non_striker_id"]:
            cur["bats"].add(r["non_striker_id"])
        if r["player_out_id"]:
            flush()
    flush()
    stands.sort(key=lambda s: s[2], reverse=True)
    out = []
    for a, b, runs, balls in stands[:limit]:
        out.append(
            {
                "p1": a,
                "p2": b,
                "n1": names.get(a, a),
                "n2": names.get(b, b),
                "runs": runs,
                "balls": balls,
                "rr": round(100 * runs / balls, 1) if balls else 0,
            }
        )
    return out


def top_spells(conn, names, limit=200, min_balls=12, gap=3):
    """Best bowling spells. A spell = a bowler's run of overs in one innings with only
    small gaps between them (they bowl ~every other over from one end); a rest of more
    than `gap` overs starts a new spell. Runs/balls follow bowling_table convention.
    Ranked by wickets, then economy."""
    wkt_bowler = ("bowled", "caught", "lbw", "stumped", "caught and bowled", "hit wicket")
    rows = _rows(
        conn,
        """SELECT match_id, innings_no, over_no, bowler_id,
        runs_bowler, extra_type, wicket_kind FROM sd
        ORDER BY match_id, innings_no, over_no, ball_in_over""",
    )
    ov = defaultdict(lambda: defaultdict(lambda: [0, 0, 0]))  # (m,inn,bowler) -> over -> [runs,balls,wkts]
    for r in rows:
        if not r["bowler_id"]:
            continue
        cell = ov[(r["match_id"], r["innings_no"], r["bowler_id"])][r["over_no"]]
        cell[0] += r["runs_bowler"] or 0
        if r["extra_type"] not in ("wides", "noballs"):
            cell[1] += 1
        if r["wicket_kind"] in wkt_bowler:
            cell[2] += 1
    spells = []
    for (mid, _inn, bowler), overs in ov.items():
        cur, prev = None, None
        for o in sorted(overs):
            if cur is None or o - prev > gap:
                if cur and cur["balls"] >= min_balls:
                    spells.append(cur)
                cur = {"bowler": bowler, "runs": 0, "balls": 0, "wkts": 0, "overs": 0, "match_id": mid}
            c = overs[o]
            cur["runs"] += c[0]
            cur["balls"] += c[1]
            cur["wkts"] += c[2]
            cur["overs"] += 1
            prev = o
        if cur and cur["balls"] >= min_balls:
            spells.append(cur)
    spells.sort(key=lambda s: (-s["wkts"], s["runs"] / max(s["balls"], 1)))
    out = []
    for s in spells[:limit]:
        out.append(
            {
                "pid": s["bowler"],
                "name": names.get(s["bowler"], s["bowler"]),
                "overs": s["overs"],
                "balls": s["balls"],
                "runs": s["runs"],
                "wkts": s["wkts"],
                "econ": round(6 * s["runs"] / s["balls"], 2) if s["balls"] else 0,
            }
        )
    return out
