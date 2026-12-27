"""Career, venue and team numbers from the local ball-by-ball database."""

from __future__ import annotations

from live.config import DB, _db_ready
from live.fetch import cached


def get_career(pid):
    """Per-year batting line for one player, queried live from cil.db (all formats in coverage)."""
    if not _db_ready():
        return None

    def build():
        import sqlite3

        con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
        con.row_factory = sqlite3.Row
        q = """SELECT substr(m.match_date,1,4) AS yr,
                 SUM(d.runs_batter) AS runs,
                 SUM(CASE WHEN d.extra_type IS NULL OR d.extra_type<>'wides' THEN 1 ELSE 0 END) AS balls,
                 COUNT(DISTINCT d.match_id || '-' || d.innings_no) AS inns,
                 SUM(CASE WHEN d.player_out_id=d.batter_id THEN 1 ELSE 0 END) AS outs
               FROM fact_delivery d JOIN dim_match m ON d.match_id=m.match_id
               WHERE d.batter_id=? AND m.match_date IS NOT NULL
               GROUP BY yr HAVING balls>0 ORDER BY yr"""
        try:
            rows = con.execute(q, (pid,)).fetchall()
        finally:
            con.close()
        years = []
        for r in rows:
            yr = r["yr"]
            if not yr or not str(yr).isdigit():
                continue
            runs, balls, outs, inns = (r["runs"] or 0), (r["balls"] or 0), (r["outs"] or 0), (r["inns"] or 0)
            years.append(
                {
                    "year": int(yr),
                    "runs": runs,
                    "balls": balls,
                    "inns": inns,
                    "avg": round(runs / outs, 1) if outs else runs,
                    "sr": round(100 * runs / balls, 1) if balls else 0,
                }
            )
        return {"pid": pid, "years": years}

    return cached("career:" + pid, 3600, build)


def get_player_venues(pid):
    """Per-venue batting line for one player, from cil.db (top venues by runs)."""
    if not _db_ready():
        return None

    def build():
        import sqlite3

        con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
        con.row_factory = sqlite3.Row
        q = """SELECT m.venue AS venue, m.city AS city,
                 SUM(d.runs_batter) AS runs,
                 SUM(CASE WHEN d.extra_type IS NULL OR d.extra_type<>'wides' THEN 1 ELSE 0 END) AS balls,
                 COUNT(DISTINCT d.match_id || '-' || d.innings_no) AS inns,
                 SUM(CASE WHEN d.player_out_id=d.batter_id THEN 1 ELSE 0 END) AS outs
               FROM fact_delivery d JOIN dim_match m ON d.match_id=m.match_id
               WHERE d.batter_id=? AND m.venue IS NOT NULL AND m.venue<>''
               GROUP BY m.venue HAVING balls>0 ORDER BY runs DESC LIMIT 14"""
        try:
            rows = con.execute(q, (pid,)).fetchall()
        finally:
            con.close()
        out = []
        for r in rows:
            runs, balls, outs, inns = (r["runs"] or 0), (r["balls"] or 0), (r["outs"] or 0), (r["inns"] or 0)
            out.append(
                {
                    "venue": r["venue"],
                    "city": r["city"] or "",
                    "runs": runs,
                    "balls": balls,
                    "inns": inns,
                    "avg": round(runs / outs, 1) if outs else runs,
                    "sr": round(100 * runs / balls, 1) if balls else 0,
                }
            )
        return {"pid": pid, "venues": out}

    return cached("pvenue:" + pid, 3600, build)


def get_teams(fmt=None, gender=None, intl=False, league=None, xleagues=None):
    """Team table for a cohort, from cil.db dim_match (matches, wins, win%).

    dim_match has no team_type column. International T20 is format='it20'
    (domestic T20 is 't20'); ODI/Test are shared between intl and domestic,
    so for intl ODI/Test we exclude the known domestic-competition leagues
    (passed by the dashboard as xleagues='League A|League B|...').
    Domestic cohorts filter directly by league name.
    """
    if not _db_ready():
        return None
    key = f"teams:{fmt}|{gender}|{intl}|{league}|{hash(xleagues or '')}"

    def build():
        import sqlite3

        con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
        con.row_factory = sqlite3.Row
        cols = {r[1] for r in con.execute("PRAGMA table_info(dim_match)")}
        has_tt = "team_type" in cols  # correct schema (rebuilt via scripts/build_all.py)
        where, args = [], []
        if has_tt:
            # Proper classification: fmt is normalized (t20/odi/test); intl vs club
            # comes straight from Cricsheet's team_type.
            if fmt:
                where.append("format=?")
                args.append(fmt)
            if gender:
                where.append("gender=?")
                args.append(gender)
            where.append("team_type=?")
            args.append("international" if intl else "club")
            if not intl and league:
                where.append("league=?")
                args.append(league)
        else:
            # Stale DB (no team_type): T20Is live under format 'it20' (associates only);
            # ODI/Test mix intl+domestic, so exclude known domestic leagues for intl.
            if intl:
                efmt = "it20" if fmt == "t20" else fmt
                if efmt:
                    where.append("format=?")
                    args.append(efmt)
                if gender:
                    where.append("gender=?")
                    args.append(gender)
                xs = [x for x in (xleagues or "").split("|") if x.strip()]
                if xs:
                    ph = ",".join("?" * len(xs))
                    where.append(f"(league IS NULL OR league NOT IN ({ph}))")
                    args.extend(xs)
            else:
                if fmt:
                    where.append("format=?")
                    args.append(fmt)
                if league:
                    where.append("league=?")
                    args.append(league)
        wsql = (" WHERE " + " AND ".join(where)) if where else ""
        q = f"""WITH m AS (SELECT team_a a, team_b b, winner w FROM dim_match{wsql})
                SELECT team, COUNT(*) mp, SUM(win) wins FROM (
                  SELECT a team, CASE WHEN w=a THEN 1 ELSE 0 END win FROM m WHERE a IS NOT NULL
                  UNION ALL
                  SELECT b team, CASE WHEN w=b THEN 1 ELSE 0 END win FROM m WHERE b IS NOT NULL
                ) GROUP BY team HAVING mp>=3 ORDER BY mp DESC"""
        try:
            rows = con.execute(q, args).fetchall()
        finally:
            con.close()
        teams = []
        for r in rows:
            mp, wins = r["mp"] or 0, r["wins"] or 0
            teams.append(
                {"team": r["team"], "matches": mp, "wins": wins, "winpct": round(100 * wins / mp, 1) if mp else 0}
            )
        return {"teams": teams}

    return cached(key, 1800, build)
