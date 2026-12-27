"""Which matches belong to which cohort, and the thresholds each format uses."""

from __future__ import annotations

import re

from .extras_common import FULL_MEMBERS

LEGAL = "(extra_type IS NULL OR extra_type NOT IN ('wides','noballs'))"
# Batting counts every delivery except wides: a no-ball is a ball faced and its runs off the bat
# count. (LEGAL, which also drops no-balls, is the bowler/over definition.)
BAT = "(extra_type IS NULL OR extra_type <> 'wides')"
RPO = {"t20": 8.0, "odi": 5.5, "test": 3.3}
# Light rate-stat floors (balls). Counting stats are NOT filtered.
RATE_MIN_BAT = {"t20": 60, "odi": 150, "test": 300}
RATE_MIN_BOWL = {"t20": 60, "odi": 120, "test": 300}
LIST_CAP = 500  # max rows per leaderboard (paginated 15/page in the UI)

FIXED = [
    {"key": "t20i_men", "label": "Men's T20 Internationals", "format": "t20", "gender": "male", "intl": True},
    {"key": "odi_men", "label": "Men's ODIs", "format": "odi", "gender": "male", "intl": True},
    {"key": "test_men", "label": "Men's Tests", "format": "test", "gender": "male", "intl": True},
    {"key": "t20i_women", "label": "Women's T20 Internationals", "format": "t20", "gender": "female", "intl": True},
    {"key": "odi_women", "label": "Women's ODIs", "format": "odi", "gender": "female", "intl": True},
    {"key": "test_women", "label": "Women's Tests", "format": "test", "gender": "female", "intl": True},
]
LEAGUE_MIN = {"male": 25, "female": 20}


def _rows(conn, sql, params=()):
    cur = conn.execute(sql, params)
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


def slug(s):
    return re.sub(r"[^a-z0-9]+", "_", (s or "").lower()).strip("_")[:46]


def discover_league_cohorts(conn):
    out = []
    for r in _rows(
        conn,
        """SELECT league, gender, format, COUNT(DISTINCT match_id) c
                            FROM dim_match
                            WHERE team_type='club' AND league IS NOT NULL
                            GROUP BY league, gender ORDER BY c DESC""",
    ):
        # one row per (league,gender,format); collapse to dominant format below
        out.append(r)
    # collapse to (league,gender): keep dominant format, sum matches
    agg = {}
    for r in out:
        k = (r["league"], r["gender"])
        a = agg.setdefault(k, {"matches": 0, "fmt": r["format"], "fmtc": 0})
        a["matches"] += r["c"]
        if r["c"] > a["fmtc"]:
            a["fmtc"] = r["c"]
            a["fmt"] = r["format"]
    specs = []
    for (league, gender), a in sorted(agg.items(), key=lambda x: -x[1]["matches"]):
        if a["matches"] < LEAGUE_MIN.get(gender, 25):
            continue
        g = "Women's " if gender == "female" else ""
        label = league if (gender == "male" or league.lower().startswith("women")) else f"{g}{league}"
        specs.append(
            {
                "key": slug(("w_" if gender == "female" else "") + league),
                "label": label,
                "format": a["fmt"],
                "gender": gender,
                "league_like": league,
                "intl": False,
            }
        )
    return specs


def make_scope(conn, spec):
    conn.execute("DROP TABLE IF EXISTS sd")
    where, params = ["m.format=?"], [spec["format"]]
    if spec.get("gender"):
        where.append("m.gender=?")
        params.append(spec["gender"])
    if spec.get("intl"):
        where.append("m.team_type='international'")
    if spec.get("fm"):
        ph = ",".join("?" * len(FULL_MEMBERS))
        where.append(f"m.team_a IN ({ph}) AND m.team_b IN ({ph})")
        params.extend(FULL_MEMBERS + FULL_MEMBERS)
    if spec.get("league_like"):
        where.append("m.team_type='club'")
        where.append("m.league=?")
        params.append(spec["league_like"])
    conn.execute(
        f"""CREATE TEMP TABLE sd AS SELECT d.*, substr(m.match_date,1,4) AS yr,
        m.venue AS venue, m.city AS city FROM fact_delivery d
        JOIN dim_match m ON m.match_id=d.match_id WHERE {" AND ".join(where)}""",
        params,
    )
    conn.execute("CREATE INDEX ix_sd_bat ON sd(batter_id)")
    conn.execute("CREATE INDEX ix_sd_bowl ON sd(bowler_id)")
    conn.execute("DROP TABLE IF EXISTS sm")
    conn.execute("CREATE TEMP TABLE sm AS SELECT DISTINCT match_id FROM sd")
    conn.execute("CREATE INDEX ix_sm ON sm(match_id)")
    conn.execute("DROP TABLE IF EXISTS bf")
    conn.execute("""CREATE TEMP TABLE bf AS SELECT i.match_id, i.batting_team
        FROM fact_innings i JOIN sm ON sm.match_id=i.match_id WHERE i.innings_no=1""")
    conn.execute("CREATE INDEX ix_bf ON bf(match_id)")
    n = conn.execute("SELECT COUNT(*) FROM sd").fetchone()[0]
    cov = conn.execute("""SELECT MIN(match_date), MAX(match_date), COUNT(*)
        FROM dim_match m JOIN sm ON sm.match_id=m.match_id""").fetchone()
    return n, cov
