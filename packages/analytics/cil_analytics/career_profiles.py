"""All-format career profiles per player."""

from __future__ import annotations

from collections import defaultdict

from .scopes import _rows


def global_profiles(conn):
    """All-format per-batter career (runs by year) and top-14 venues, mirroring serve.py
    /api/career and /api/venues_player. Computed once over the whole DB, keyed by player id."""
    LB = "(d.extra_type IS NULL OR d.extra_type<>'wides')"
    career = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT d.batter_id pid, substr(m.match_date,1,4) yr,
            SUM(d.runs_batter) runs, SUM(CASE WHEN {LB} THEN 1 ELSE 0 END) balls,
            COUNT(DISTINCT d.match_id||'-'||d.innings_no) inns,
            SUM(CASE WHEN d.player_out_id=d.batter_id THEN 1 ELSE 0 END) outs
        FROM fact_delivery d JOIN dim_match m ON m.match_id=d.match_id
        WHERE m.match_date IS NOT NULL GROUP BY d.batter_id, yr""",
    ):
        if not r["pid"] or not r["yr"] or not str(r["yr"]).isdigit() or not r["balls"]:
            continue
        runs, balls, outs = r["runs"] or 0, r["balls"] or 0, r["outs"] or 0
        career[r["pid"]].append(
            {
                "year": int(r["yr"]),
                "runs": runs,
                "balls": balls,
                "inns": r["inns"] or 0,
                "avg": round(runs / outs, 1) if outs else runs,
                "sr": round(100 * runs / balls, 1) if balls else 0,
            }
        )
    vraw = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT d.batter_id pid, m.venue venue, m.city city,
            SUM(d.runs_batter) runs, SUM(CASE WHEN {LB} THEN 1 ELSE 0 END) balls,
            COUNT(DISTINCT d.match_id||'-'||d.innings_no) inns,
            SUM(CASE WHEN d.player_out_id=d.batter_id THEN 1 ELSE 0 END) outs
        FROM fact_delivery d JOIN dim_match m ON m.match_id=d.match_id
        WHERE m.venue IS NOT NULL AND m.venue<>'' GROUP BY d.batter_id, m.venue""",
    ):
        if not r["pid"] or not r["balls"]:
            continue
        runs, balls, outs = r["runs"] or 0, r["balls"] or 0, r["outs"] or 0
        vraw[r["pid"]].append(
            {
                "venue": r["venue"],
                "city": r["city"] or "",
                "runs": runs,
                "balls": balls,
                "inns": r["inns"] or 0,
                "avg": round(runs / outs, 1) if outs else runs,
                "sr": round(100 * runs / balls, 1) if balls else 0,
            }
        )
    venues = {pid: sorted(v, key=lambda x: -x["runs"])[:14] for pid, v in vraw.items()}
    # drop trivial samples (<24 balls faced) so the file stays lean and timelines are meaningful
    career = {pid: ys for pid, ys in career.items() if sum(y["balls"] for y in ys) >= 24}
    venues = {pid: vs for pid, vs in venues.items() if sum(v["balls"] for v in vs) >= 24}
    return career, venues
