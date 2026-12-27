"""Per-year player tables and the season trend."""

from __future__ import annotations

from collections import defaultdict

from .extras_common import BAT, BOWLER_WKT, LEGAL, _rows


def per_year(conn, P, src="sd"):
    """Batting and bowling aggregates per player per calendar year (drives the time filter,
    bowler form charts and milestone tracking in the dashboard)."""
    inns = defaultdict(lambda: [0, 0, 0])  # (pid, yr) -> [innings, 50s, 100s]
    for r in _rows(
        conn,
        f"""SELECT batter_id pid, yr, SUM(runs_batter) s FROM {src} WHERE {BAT}
            GROUP BY batter_id, match_id, innings_no""",
    ):
        if r["pid"] and r["yr"]:
            a = inns[(r["pid"], r["yr"])]
            s = r["s"] or 0
            a[0] += 1
            a[1] += 50 <= s < 100
            a[2] += s >= 100
    outs = {
        (r["pid"], r["yr"]): r["o"]
        for r in _rows(
            conn,
            f"""SELECT player_out_id pid, yr, COUNT(*) o
            FROM {src} WHERE player_out_id IS NOT NULL GROUP BY player_out_id, yr""",
        )
    }
    yb = []
    for r in _rows(
        conn,
        f"""SELECT batter_id pid, yr, COUNT(*) balls, SUM(runs_batter) runs,
            SUM(runs_batter=4) f, SUM(runs_batter=6) s, SUM(runs_batter=0) d
            FROM {src} WHERE {BAT} GROUP BY batter_id, yr""",
    ):
        if not r["pid"] or not r["yr"] or not str(r["yr"]).isdigit():
            continue
        k = (r["pid"], r["yr"])
        i = inns.get(k, [0, 0, 0])
        yb.append(
            [
                P(r["pid"]),
                int(r["yr"]),
                r["balls"],
                r["runs"] or 0,
                outs.get(k, 0),
                i[0],
                i[1],
                i[2],
                r["f"] or 0,
                r["s"] or 0,
                r["d"] or 0,
            ]
        )
    yw = []
    for r in _rows(
        conn,
        f"""SELECT bowler_id pid, yr, SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) balls,
            SUM(runs_bowler) runs, SUM(CASE WHEN {BOWLER_WKT} THEN 1 ELSE 0 END) w,
            SUM(CASE WHEN runs_bowler=0 AND {LEGAL} THEN 1 ELSE 0 END) d,
            SUM(runs_batter IN (4,6)) b
            FROM {src} GROUP BY bowler_id, yr""",
    ):
        # a season of nothing but wides or no-balls has no legal balls, yet its runs still count
        if not r["pid"] or not r["yr"] or not str(r["yr"]).isdigit() or not (r["balls"] or r["runs"]):
            continue
        yw.append([P(r["pid"]), int(r["yr"]), r["balls"], r["runs"] or 0, r["w"] or 0, r["d"] or 0, r["b"] or 0])
    return yb, yw


TREND_COLS = [
    "yr",
    "matches",
    "balls",
    "runs",
    "fours",
    "sixes",
    "dots",
    "wkts",
    "inn1_runs",
    "inn1_n",
    "decided",
    "bat2_won",
    "toss_won",
    "pp_runs",
    "pp_balls",
    "mid_runs",
    "mid_balls",
    "death_runs",
    "death_balls",
]


def season_trend(conn):
    """One row per season for the whole competition (the Trends page): scoring rate, boundary and
    dot-ball share, first-innings totals, how often the side batting second won, the toss, and
    runs per phase. Balls are legal deliveries; runs include extras (the team's total)."""
    rows = {}
    for r in _rows(
        conn,
        f"""SELECT yr, COUNT(DISTINCT match_id) m, SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) b,
            SUM(runs_batter+runs_extras) r, SUM(runs_batter=4) f, SUM(runs_batter=6) s,
            SUM(CASE WHEN {LEGAL} AND runs_batter+runs_extras=0 THEN 1 ELSE 0 END) d,
            SUM(player_out_id IS NOT NULL) w,
            SUM(CASE WHEN phase='powerplay' THEN runs_batter+runs_extras ELSE 0 END) ppr,
            SUM(CASE WHEN phase='powerplay' AND {LEGAL} THEN 1 ELSE 0 END) ppb,
            SUM(CASE WHEN phase='middle' THEN runs_batter+runs_extras ELSE 0 END) mr,
            SUM(CASE WHEN phase='middle' AND {LEGAL} THEN 1 ELSE 0 END) mb,
            SUM(CASE WHEN phase='death' THEN runs_batter+runs_extras ELSE 0 END) dr,
            SUM(CASE WHEN phase='death' AND {LEGAL} THEN 1 ELSE 0 END) db
            FROM sd GROUP BY yr""",
    ):
        if r["yr"] and str(r["yr"]).isdigit():
            rows[int(r["yr"])] = [
                int(r["yr"]),
                r["m"],
                r["b"] or 0,
                r["r"] or 0,
                r["f"] or 0,
                r["s"] or 0,
                r["d"] or 0,
                r["w"] or 0,
                0,
                0,
                0,
                0,
                0,
                r["ppr"] or 0,
                r["ppb"] or 0,
                r["mr"] or 0,
                r["mb"] or 0,
                r["dr"] or 0,
                r["db"] or 0,
            ]
    for r in _rows(
        conn,
        """SELECT substr(m.match_date,1,4) yr, SUM(i.runs) r, COUNT(*) n
            FROM fact_innings i JOIN sm ON sm.match_id=i.match_id JOIN dim_match m ON m.match_id=i.match_id
            WHERE i.innings_no=1 AND m.result_type<>'no result' GROUP BY yr""",
    ):
        if r["yr"] and int(r["yr"]) in rows:
            rows[int(r["yr"])][8:10] = [r["r"] or 0, r["n"]]
    for r in _rows(
        conn,
        """SELECT substr(m.match_date,1,4) yr, COUNT(*) n,
            SUM(m.winner<>bf.batting_team) b2, SUM(m.winner=m.toss_winner) tw
            FROM dim_match m JOIN sm ON sm.match_id=m.match_id JOIN bf ON bf.match_id=m.match_id
            WHERE m.result_type='win' AND m.winner IS NOT NULL GROUP BY yr""",
    ):
        if r["yr"] and int(r["yr"]) in rows:
            rows[int(r["yr"])][10:13] = [r["n"], r["b2"] or 0, r["tw"] or 0]
    return [rows[y] for y in sorted(rows)]


ELO_K, ELO_START, ELO_MIN_MATCHES = 32, 1500, 10
