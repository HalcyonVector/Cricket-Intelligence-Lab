"""Every six of a season, for the landing page's ground scene.

For each competition in COMPS, takes its latest calendar year with at least MIN_MATCHES matches and
writes web/dashboard/landing/<key>.js: the season's matches in date order, every six (which match,
which over, who hit it), and the season batting line of everyone who hit one. index.js lists the
competitions with the site-wide totals the hero quotes.

    py -3 scripts/landing_data.py [--db cil.db]

build_all.py runs it after the cohort bundles, so the files move with the weekly rebuild. A copy is
kept in git as well, so the landing page never ships without them.
"""

import argparse
import json
import os
import sqlite3
import time
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MIN_MATCHES = 15
# key, label, which matches, the dashboard cohort its player links open in
COMPS = [
    ("ipl", "Indian Premier League", "m.league = 'Indian Premier League'", "indian_premier_league"),
    (
        "t20wc",
        "Men's T20 World Cup",
        "m.league IN ('ICC Men''s T20 World Cup', 'ICC World Twenty20', 'World T20')",
        "t20i_men",
    ),
    ("psl", "Pakistan Super League", "m.league = 'Pakistan Super League'", "pakistan_super_league"),
    ("cpl", "Caribbean Premier League", "m.league = 'Caribbean Premier League'", "caribbean_premier_league"),
    ("blast", "T20 Blast", "m.league = 'Vitality Blast' AND m.gender = 'male'", "vitality_blast"),
    ("mlc", "Major League Cricket", "m.league = 'Major League Cricket'", "major_league_cricket"),
    ("sa20", "SA20", "m.league = 'SA20'", "sa20"),
    ("wpl", "Women's Premier League", "m.league = 'Women''s Premier League'", "w_women_s_premier_league"),
    (
        "wt20wc",
        "Women's T20 World Cup",
        "m.league IN ('ICC Women''s T20 World Cup', 'Women''s World T20')",
        "t20i_women",
    ),
]


def write_js(path, name, key, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf8", newline="\n") as f:
        f.write(
            "window.{}=window.{}||{{}};window.{}[{}]={};\n".format(
                name, name, name, json.dumps(key), json.dumps(obj, separators=(",", ":"))
            )
        )
    os.replace(tmp, path)


BOWLER_KINDS = {"bowled", "caught", "lbw", "stumped", "caught and bowled", "hit wicket"}


def by_over(c, where, yr):
    rows = c.execute(
        f"""SELECT d.over_no, SUM(d.runs_batter + d.runs_extras), SUM(d.player_out_id IS NOT NULL),
                                 COUNT(DISTINCT d.match_id || '-' || d.innings_no)
                          FROM fact_delivery d JOIN dim_match m USING (match_id)
                          WHERE m.format='t20' AND {where} AND substr(m.match_date,1,4)=? AND d.innings_no <= 2 AND d.over_no < 20
                          GROUP BY 1 ORDER BY 1""",
        (yr,),
    ).fetchall()
    return [[o, round(r / n, 2), round(w / n, 3)] for o, r, w, n in rows]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=os.path.join(ROOT, "cil.db"))
    ap.add_argument("--out", default=os.path.join(ROOT, "web", "dashboard", "landing"))
    a = ap.parse_args()
    t0 = time.time()
    os.makedirs(a.out, exist_ok=True)
    c = sqlite3.connect(a.db)
    names = dict(c.execute("SELECT player_id, name FROM dim_player"))
    listing = []
    for key, label, where, cohort in COMPS:
        years = c.execute(
            f"SELECT substr(match_date,1,4) y, COUNT(*) FROM dim_match m WHERE m.format='t20' AND {where} "
            "GROUP BY 1 HAVING COUNT(*) >= ? ORDER BY 1 DESC LIMIT 1",
            (MIN_MATCHES,),
        ).fetchone()
        if not years:
            print(f"  {key}: no season with {MIN_MATCHES}+ matches, skipped")
            continue
        yr = years[0]
        matches = c.execute(
            f"SELECT match_id, match_date, team_a, team_b, winner FROM dim_match m WHERE m.format='t20' AND {where} "
            "AND substr(match_date,1,4)=? ORDER BY match_date, match_id",
            (yr,),
        ).fetchall()
        order = {m[0]: i for i, m in enumerate(matches)}
        rows = c.execute(
            f"""SELECT d.match_id, d.innings_no, d.over_no, d.ball_in_over, d.batter_id, d.batting_team,
                                    d.runs_batter, COALESCE(d.extra_type,''), d.player_out_id, d.runs_extras, d.bowler_id, COALESCE(d.wicket_kind,'')
                             FROM fact_delivery d JOIN dim_match m USING (match_id)
                             WHERE m.format='t20' AND {where} AND substr(m.match_date,1,4)=?
                             ORDER BY m.match_date, d.match_id, d.innings_no, d.over_no, d.ball_in_over""",
            (yr,),
        ).fetchall()
        bat = defaultdict(lambda: [set(), 0, 0, 0, 0, 0])  # innings, runs, balls, fours, sixes, outs
        inn_of = defaultdict(lambda: defaultdict(lambda: [0, 0]))  # batter -> match -> runs, balls
        team_of = defaultdict(Counter)
        sixes = []
        side = defaultdict(lambda: [0, 0, 0, 0, 0])  # runs, legal balls, fours, sixes, wickets lost
        bowl = defaultdict(lambda: [0, 0, 0, 0])  # wickets, legal balls, runs conceded, bowled
        first = defaultdict(int)  # match -> first-innings total
        ov = defaultdict(lambda: [0, 0, set()])  # over -> runs, wickets, innings that reached it
        chaser = {}  # match -> team batting second
        for mid, inn, over, _ball, batter, team, runs, extra, out, xr, bowler, kind in rows:
            if inn > 2:
                continue  # super overs
            if over < 20:
                o = ov[over]
                o[0] += runs + (xr or 0)
                o[1] += bool(out)
                o[2].add((mid, inn))
            if inn == 1:
                first[mid] += runs + (xr or 0)
            else:
                chaser[mid] = team
            bw = bowl[bowler]
            bw[1] += extra not in ("wides", "noballs")
            bw[2] += runs + ((xr or 0) if extra in ("wides", "noballs") else 0)
            if kind in BOWLER_KINDS:
                bw[0] += 1
                bw[3] += kind == "bowled"
            t = side[team]
            t[0] += runs + (xr or 0)
            t[1] += extra not in ("wides", "noballs")
            t[2] += runs == 4
            t[3] += runs == 6
            t[4] += bool(out)
            s = bat[batter]
            s[0].add((mid, inn))
            s[1] += runs
            if extra != "wides":
                s[2] += 1
            ib = inn_of[batter][order[mid]]
            ib[0] += runs
            ib[1] += extra != "wides"
            s[3] += runs == 4
            s[4] += runs == 6
            if out:
                bat[out][5] += 1
            team_of[batter][team] += 1
            if runs == 6:
                sixes.append((order[mid], over, batter, team))
        teams = sorted({t for *_, t in sixes})
        hitters = sorted({b for _, _, b, _ in sixes}, key=lambda b: -bat[b][4])
        pidx = {b: i for i, b in enumerate(hitters)}
        players = [
            [
                b,
                names.get(b, b),
                teams.index(team_of[b].most_common(1)[0][0]) if team_of[b].most_common(1)[0][0] in teams else -1,
                len(bat[b][0]),
                bat[b][1],
                bat[b][2],
                bat[b][3],
                bat[b][4],
                bat[b][5],
            ]
            for b in hitters
        ]
        obj = {
            "key": key,
            "label": label,
            "cohort": cohort,
            "season": yr,
            "matches": len(matches),
            "through": matches[-1][1],
            "teams": teams,
            "overs": 20,
            "cols": ["id", "name", "team", "innings", "runs", "balls", "fours", "sixes", "outs"],
            "players": players,
            "sixes": [[m, o, pidx[b], teams.index(t)] for m, o, b, t in sixes],
            "tcols": ["team", "played", "won", "runs", "balls", "fours", "sixes", "wkts"],
            "results": [
                [
                    teams.index(m[2]) if m[2] in teams else -1,
                    teams.index(m[3]) if m[3] in teams else -1,
                    teams.index(m[4]) if m[4] in teams else -1,
                ]
                for m in matches
            ],
            "innings": [
                [pidx[b], [[g, r, bl] for g, (r, bl) in sorted(inn_of[b].items())]]
                for b in sorted(hitters, key=lambda b: -bat[b][1])[:4]
            ],
            "table": [
                [i, sum(t in (m[2], m[3]) for m in matches), sum(m[4] == t for m in matches)] + side[t]
                for i, t in enumerate(teams)
            ],
        }
        # how an innings is scored: runs and wickets per over, this season and a season five years earlier
        past = c.execute(
            f"SELECT substr(match_date,1,4) y FROM dim_match m WHERE m.format='t20' AND {where} AND substr(match_date,1,4) <= ? "
            "GROUP BY 1 HAVING COUNT(*) >= ? ORDER BY 1 DESC LIMIT 1",
            (str(int(yr) - 5), MIN_MATCHES),
        ).fetchone()
        obj["byover"] = {
            "cols": ["over", "runs per innings", "wickets per innings"],
            "now": [[o, round(ov[o][0] / len(ov[o][2]), 2), round(ov[o][1] / len(ov[o][2]), 3)] for o in sorted(ov)],
        }
        if past:
            obj["byover"]["then"] = by_over(c, where, past[0])
            obj["byover"]["thenSeason"] = past[0]
        # chasing: how often the side batting second won, by the size of the target
        bands = [(0, 140), (140, 160), (160, 180), (180, 200), (200, 999)]
        chase = []
        for lo, hi in bands:
            ms = [m for m in matches if m[0] in chaser and lo <= first[m[0]] < hi and m[4]]
            chase.append([lo, hi, len(ms), sum(m[4] == chaser[m[0]] for m in ms)])
        obj["chase"] = {"cols": ["from", "to", "matches", "chaser won"], "bands": chase}
        top_b = sorted((b for b in bowl if bowl[b][0]), key=lambda b: (-bowl[b][0], bowl[b][2]))[:5]
        obj["bowlers"] = {
            "cols": ["id", "name", "wickets", "balls", "runs", "bowled"],
            "rows": [[b, names.get(b, b)] + bowl[b] for b in top_b],
        }
        obj["bowled"] = sum(v[3] for v in bowl.values())
        obj["wickets"] = sum(v[0] for v in bowl.values())
        write_js(os.path.join(a.out, key + ".js"), "CIL_LAND", key, obj)
        listing.append({"key": key, "label": label, "season": yr, "matches": len(matches), "sixes": len(sixes)})
        print(f"  {key}: {yr}, {len(matches)} matches, {len(sixes)} sixes")

    n_players = c.execute(
        "SELECT COUNT(*) FROM (SELECT batter_id p FROM fact_delivery UNION SELECT bowler_id FROM fact_delivery)"
    ).fetchone()[0]
    n_matches = c.execute("SELECT COUNT(*) FROM dim_match").fetchone()[0]
    n_balls = c.execute("SELECT COUNT(*) FROM fact_delivery").fetchone()[0]
    write_js(
        os.path.join(a.out, "index.js"),
        "CIL_LAND",
        "_index",
        {
            "generated": time.strftime("%Y-%m-%d"),
            "players": n_players,
            "matches": n_matches,
            "balls": n_balls,
            "comps": listing,
        },
    )
    print(
        f"landing data: {len(listing)} competitions, {n_players:,} players -> {os.path.relpath(a.out, ROOT)} ({time.time() - t0:.0f}s)"
    )


if __name__ == "__main__":
    main()
