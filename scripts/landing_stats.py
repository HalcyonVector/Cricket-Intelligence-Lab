"""Season-by-season scoring for every competition, for the landing page.

Writes web/dashboard/landing-stats.js as window.CIL_STATS: for each competition in the dashboard's
index, one row per calendar year with matches, runs per over, sixes per match, fours per match and
the share of legal balls that were dots. Years with fewer than MIN_MATCHES matches are left out, so
a thin season does not draw a spike.

    py -3 scripts/landing_stats.py [--db cil.db]

build_all.py runs it after the cohort bundles, so the figures move with the weekly rebuild.
"""
import argparse, json, os, re, sqlite3, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MIN_MATCHES = 15
SQL = """
SELECT m.team_type, m.league, m.format, m.gender, substr(m.match_date, 1, 4) AS yr,
       COUNT(DISTINCT m.match_id) AS n,
       SUM(d.runs_batter + d.runs_extras) AS runs,
       SUM(CASE WHEN COALESCE(d.extra_type, '') NOT IN ('wides', 'noballs') THEN 1 ELSE 0 END) AS legal,
       SUM(d.runs_batter = 6) AS sixes,
       SUM(d.runs_batter = 4) AS fours,
       SUM(CASE WHEN d.runs_batter = 0 AND d.runs_extras = 0 AND COALESCE(d.extra_type, '') = '' THEN 1 ELSE 0 END) AS dots
FROM fact_delivery d JOIN dim_match m USING (match_id)
GROUP BY 1, 2, 3, 4, 5
"""


def slug(s):
    return re.sub(r"[^a-z0-9]+", "_", (s or "").lower()).strip("_")[:46]


def load_index(path):
    s = open(path, encoding="utf8").read()
    return json.loads(s[s.index("{"): s.rstrip().rstrip(";").rindex("}") + 1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=os.path.join(ROOT, "cil.db"))
    ap.add_argument("--index", default=os.path.join(ROOT, "web", "dashboard", "index.js"))
    ap.add_argument("--out", default=os.path.join(ROOT, "web", "dashboard", "landing-stats.js"))
    a = ap.parse_args()
    t0 = time.time()
    cohorts = load_index(a.index)["cohorts"]
    rows = sqlite3.connect(a.db).execute(SQL).fetchall()

    def key_of(team_type, league, fmt, gender):
        if team_type == "international":
            return {"t20": "t20i", "odi": "odi", "test": "test"}[fmt] + ("_men" if gender == "male" else "_women")
        k = slug(league)
        return ("w_" + k)[:46] if gender == "female" else k

    acc = {}
    for team_type, league, fmt, gender, yr, n, runs, legal, sixes, fours, dots in rows:
        if not yr or (team_type != "international" and not league):
            continue
        k = key_of(team_type, league, fmt, gender)
        a_ = acc.setdefault(k, {}).setdefault((fmt, yr), [0, 0, 0, 0, 0, 0])
        for i, v in enumerate((n, runs, legal, sixes, fours, dots)):
            a_[i] += v or 0

    series = []
    for c in cohorts:
        by = acc.get(c["key"], {})
        pts = []
        for (fmt, yr), (n, runs, legal, sixes, fours, dots) in sorted(by.items(), key=lambda x: x[0][1]):
            if fmt != c["format"] or n < MIN_MATCHES or not legal:
                continue
            pts.append([int(yr), n, round(6 * runs / legal, 2), round(sixes / n, 1), round(fours / n, 1), round(100 * dots / legal, 1)])
        if len(pts) >= 2:
            series.append({"k": c["key"], "l": c["label"], "f": c["format"], "g": c["gender"], "i": bool(c.get("intl")), "s": pts})

    out = {"generated": time.strftime("%Y-%m-%d"), "min_matches": MIN_MATCHES,
           "cols": ["year", "matches", "runs_per_over", "sixes_per_match", "fours_per_match", "dot_pct"], "series": series}
    tmp = a.out + ".tmp"
    with open(tmp, "w", encoding="utf8", newline="\n") as f:
        f.write("window.CIL_STATS=" + json.dumps(out, separators=(",", ":")) + ";\n")
    os.replace(tmp, a.out)
    print(f"landing stats: {len(series)} competitions, {sum(len(s['s']) for s in series)} seasons -> "
          f"{os.path.relpath(a.out, ROOT)} ({os.path.getsize(a.out):,} bytes, {time.time() - t0:.0f}s)")


if __name__ == "__main__":
    main()
