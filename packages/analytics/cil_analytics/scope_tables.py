"""Phase tables, matchups and clutch figures for one scope."""

from __future__ import annotations

from .extras_common import BAT, BOWLER_WKT, FULL_MEMBERS, LEGAL, PHASES, _rows


def full_member_scope(conn):
    """sdfm = this cohort's deliveries from matches where BOTH teams are ICC full members."""
    ph = ",".join("?" * len(FULL_MEMBERS))
    conn.execute("DROP TABLE IF EXISTS sdfm")
    conn.execute(
        f"""CREATE TEMP TABLE sdfm AS SELECT s.* FROM sd s JOIN dim_match m ON m.match_id=s.match_id
        WHERE m.team_a IN ({ph}) AND m.team_b IN ({ph})""",
        FULL_MEMBERS + FULL_MEMBERS,
    )
    return conn.execute("SELECT COUNT(DISTINCT match_id) FROM sdfm").fetchone()[0]


def phase_tables(conn, P, src):
    """Per-player phase totals (all seasons) for the scope table: batting [pi, phase, balls, runs, outs],
    bowling [pi, phase, balls, runs, wkts, dots]."""
    bp, wp = [], []
    for r in _rows(
        conn,
        f"""SELECT batter_id pid, phase ph, SUM(CASE WHEN {BAT} THEN 1 ELSE 0 END) b,
            SUM(runs_batter) r, SUM(CASE WHEN player_out_id=batter_id THEN 1 ELSE 0 END) o FROM {src} WHERE phase IN ('powerplay','middle','death')
            GROUP BY batter_id, phase""",
    ):
        if r["pid"] and r["b"]:
            bp.append([P(r["pid"]), PHASES.index(r["ph"]), r["b"], r["r"] or 0, r["o"] or 0])
    for r in _rows(
        conn,
        f"""SELECT bowler_id pid, phase ph, SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) b,
            SUM(runs_bowler) r, SUM(CASE WHEN {BOWLER_WKT} THEN 1 ELSE 0 END) w,
            SUM(CASE WHEN runs_bowler=0 AND {LEGAL} THEN 1 ELSE 0 END) d
            FROM {src} WHERE phase IN ('powerplay','middle','death') GROUP BY bowler_id, phase""",
    ):
        if r["pid"] and r["b"]:
            wp.append([P(r["pid"]), PHASES.index(r["ph"]), r["b"], r["r"] or 0, r["w"] or 0, r["d"] or 0])
    return bp, wp


def matchups_scope(conn, P, src, rpo, minballs):
    """Batter-vs-bowler pairs in the scope table with the same dominance score as the main bundle."""
    import math

    out = []
    for r in _rows(
        conn,
        f"""SELECT batter_id b, bowler_id w, SUM(CASE WHEN {BAT} THEN 1 ELSE 0 END) balls,
            SUM(runs_batter) runs, SUM(CASE WHEN player_out_id=batter_id THEN 1 ELSE 0 END) outs FROM {src}
            GROUP BY batter_id, bowler_id HAVING balls>=?""",
        (minballs,),
    ):
        if not r["b"] or not r["w"] or not r["balls"]:
            continue
        edge = r["runs"] / r["balls"] - rpo / 6
        dis = r["outs"] / r["balls"]
        raw = 1 / (1 + math.exp(-(2.2 * edge - 26 * dis)))
        out.append(
            [
                P(r["b"]),
                P(r["w"]),
                r["balls"],
                r["runs"] or 0,
                r["outs"] or 0,
                round((r["balls"] * raw + 6) / (r["balls"] + 12), 2),
            ]
        )
    return out


def clutch_collapse(conn, P, src, fmt):
    """Per batter in the scope: [pi, balls, runs, knockout balls, knockout runs, balls after a
    collapse, runs after a collapse]. Lets the dashboard recompute clutch index and collapse
    resistance for the full-member scope (pipeline.py computes them for all matches)."""
    k = {"t20": 3, "odi": 4, "test": 4}.get(fmt, 3)
    conn.execute("DROP TABLE IF EXISTS fpx")
    conn.execute(f"""CREATE TEMP TABLE fpx AS
        WITH wk AS (SELECT match_id, innings_no, (over_no*6+ball_in_over) AS ord,
            ROW_NUMBER() OVER (PARTITION BY match_id, innings_no ORDER BY over_no, ball_in_over) rn
            FROM {src} WHERE wicket_kind IS NOT NULL)
        SELECT match_id, innings_no, ord AS fall_ord FROM wk WHERE rn={k}""")
    conn.execute("CREATE INDEX ix_fpx ON fpx(match_id, innings_no)")
    col = {
        r["pid"]: r
        for r in _rows(
            conn,
            f"""SELECT s.batter_id pid, COUNT(*) b, SUM(s.runs_batter) r
            FROM {src} s JOIN fpx ON fpx.match_id=s.match_id AND fpx.innings_no=s.innings_no
            WHERE (s.over_no*6+s.ball_in_over) > fpx.fall_ord AND {BAT.replace("extra_type", "s.extra_type")}
            GROUP BY s.batter_id""",
        )
    }
    out = []
    for r in _rows(
        conn,
        f"""SELECT batter_id pid, COUNT(*) b, SUM(runs_batter) r,
            SUM(CASE WHEN is_knockout=1 THEN 1 ELSE 0 END) kb, SUM(CASE WHEN is_knockout=1 THEN runs_batter ELSE 0 END) kr
            FROM {src} WHERE {BAT} GROUP BY batter_id""",
    ):
        if not r["pid"] or not r["b"]:
            continue
        c = col.get(r["pid"]) or {"b": 0, "r": 0}
        out.append([P(r["pid"]), r["b"], r["r"] or 0, r["kb"] or 0, r["kr"] or 0, c["b"] or 0, c["r"] or 0])
    return out
