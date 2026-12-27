"""Lazy per-cohort extras: everything the dashboard needs beyond the main bundle.

Written to web/dashboard/cohorts/x/<key>.js and loaded on demand, so the main cohort
bundle (and first paint) doesn't grow. Runs inside build() right after build_cohort(),
while the temp scope tables (sd = this cohort's deliveries, sm = its matches) still exist.

Contents (all compact arrays, keyed by player index into `p`):
  yb    per-year batting   [pi, year, balls, runs, outs, inns, 50s, 100s, 4s, 6s, dots]
  yw    per-year bowling   [pi, year, balls, runs, wkts, dots, 4s+6s conceded]
  venues  per ground: first-innings average by year, toss decision effect, top batters/bowlers
  teams   per team: results by year, head-to-head vs every opponent, top batters/bowlers
  recent  the latest matches with over-by-over runs/wickets and top performers
  week    standout innings / spells from the last 30 days of data
  trend   one row per season for the whole competition (columns in trend_cols)
  seasons per season: the final, best innings and best spell (Season review page)
  elo     Elo rating per team (current, matches, end-of-season history) and how often the favourite won
"""

from __future__ import annotations

import json
from collections import defaultdict

from .extras_common import BAT, BOWLER_WKT, LEGAL, _Ix, _rows
from .scope_tables import phase_tables
from .seasons import season_review
from .team_history import recent_matches, team_detail, team_elo, this_week, venue_detail
from .trends import TREND_COLS, per_year, season_trend


def build_extras(conn, names, intl=False, fmt="t20", rpo=8.0):
    P = _Ix(names)
    yb, yw = per_year(conn, P)
    bp, wp = phase_tables(conn, P, "sd")
    data = {
        "yb": yb,
        "yw": yw,
        "bp": bp,
        "wp": wp,
        "venues": venue_detail(conn, P),
        "teams": team_detail(conn, P),
        "recent": recent_matches(conn, P),
        "week": this_week(conn, P),
        "trend": season_trend(conn),
        "trend_cols": TREND_COLS,
    }
    data["seasons"] = season_review(conn, P, intl=intl)
    data["elo"], pre = team_elo(conn)
    for mt in data["recent"]:  # pre-match ratings on the match pages
        if mt.get("id") in pre:
            mt["elo"] = pre[mt["id"]]
    data["p"] = P.p
    return data


INNINGS_MIN = 10  # players with fewer innings in a competition get no rolling-form chart


def innings_log(conn, min_inns=INNINGS_MIN):
    """Every innings in this competition, in match order, for the rolling-form chart on profiles.

    bat:  {pid: [[year, runs, balls, out], ...]}   batting rule as everywhere else (no wides)
    bowl: {pid: [[year, balls, runs, wkts], ...]}  legal balls, runs conceded, bowler's wickets
    Only players with at least `min_inns` innings, so the files stay small."""
    order = """JOIN dim_match m ON m.match_id=s.match_id"""
    outs = {
        (r["pid"], r["mid"], r["inn"])
        for r in _rows(
            conn,
            """SELECT player_out_id pid, match_id mid,
            innings_no inn FROM sd WHERE player_out_id IS NOT NULL""",
        )
    }
    bat = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT s.batter_id pid, s.match_id mid, s.innings_no inn, s.yr yr,
            SUM(s.runs_batter) r, COUNT(*) b FROM sd s {order}
            WHERE {BAT.replace("extra_type", "s.extra_type")} AND s.batter_id IS NOT NULL
            GROUP BY s.batter_id, s.match_id, s.innings_no ORDER BY m.match_date, s.match_id, s.innings_no""",
    ):
        if r["yr"] and str(r["yr"]).isdigit():
            bat[r["pid"]].append([int(r["yr"]), r["r"] or 0, r["b"], int((r["pid"], r["mid"], r["inn"]) in outs)])
    bowl = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT s.bowler_id pid, s.yr yr,
            SUM(CASE WHEN {LEGAL.replace("extra_type", "s.extra_type")} THEN 1 ELSE 0 END) b,
            SUM(s.runs_bowler) r,
            SUM(CASE WHEN {BOWLER_WKT.replace("wicket_kind", "s.wicket_kind")} THEN 1 ELSE 0 END) w
            FROM sd s {order} WHERE s.bowler_id IS NOT NULL
            GROUP BY s.bowler_id, s.match_id, s.innings_no ORDER BY m.match_date, s.match_id, s.innings_no""",
    ):
        if r["yr"] and str(r["yr"]).isdigit():
            bowl[r["pid"]].append([int(r["yr"]), r["b"] or 0, r["r"] or 0, r["w"] or 0])
    keep = lambda d: {k: v for k, v in d.items() if len(v) >= min_inns}
    return keep(bat), keep(bowl)


def player_teams(conn):
    """Each player's team in their most recent match in this competition (batting side for batters,
    fielding side for bowlers). Drives the team colours on profiles."""
    bat = {
        r["pid"]: r["t"]
        for r in _rows(
            conn,
            """SELECT s.batter_id pid, s.batting_team t, MAX(m.match_date || s.match_id) k
            FROM sd s JOIN dim_match m ON m.match_id=s.match_id WHERE s.batter_id IS NOT NULL GROUP BY s.batter_id""",
        )
    }
    bowl = {
        r["pid"]: r["t"]
        for r in _rows(
            conn,
            """SELECT s.bowler_id pid, s.bowling_team t, MAX(m.match_date || s.match_id) k
            FROM sd s JOIN dim_match m ON m.match_id=s.match_id WHERE s.bowler_id IS NOT NULL GROUP BY s.bowler_id""",
        )
    }
    return bat, bowl


def write_extras(path, key, data, write):
    write(path, f"window.__extrasLoaded({json.dumps(key)},{json.dumps(data, separators=(',', ':'))});")
