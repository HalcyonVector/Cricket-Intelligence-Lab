"""End-to-end smoke test: synthetic Cricsheet zip -> ingest -> full build -> every output file.

Small enough to run in CI in a few seconds, but it exercises the same code paths as the
weekly rebuild (cohort bundles, matchups, extras, career shards, players index).
"""

import json
import os
import random
import sys
import tempfile
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "packages", "etl"))
sys.path.insert(0, os.path.join(ROOT, "packages", "analytics"))

# three ICC full members + one associate, so the "full members only" scope is exercised
TEAMS = {t: [f"{t[:3]} P{i}" for i in range(11)] for t in ("India", "Australia", "England", "Nepal")}


def _pid(name):
    return format(abs(hash(("cil-test", name))) % (16**8), "08x")


def _innings(rng, bat, bowl, target=None):
    overs, runs, wk, striker, ns, nxt = [], 0, 0, 0, 1, 2
    for o in range(20):
        dels = []
        bowler = bowl[6 + o % 5]
        for _ in range(6):
            r = rng.choice([0, 0, 1, 1, 1, 2, 4, 6])
            d = {
                "batter": bat[striker],
                "bowler": bowler,
                "non_striker": bat[ns],
                "runs": {"batter": r, "extras": 0, "total": r},
            }
            if rng.random() < 0.05 and wk < 9:
                d["runs"] = {"batter": 0, "extras": 0, "total": 0}
                d["wickets"] = [{"kind": "bowled", "player_out": bat[striker]}]
                wk += 1
                striker = nxt
                nxt += 1
            else:
                runs += r
                if r % 2:
                    striker, ns = ns, striker
            dels.append(d)
            if target and runs >= target:
                break
        overs.append({"over": o, "deliveries": dels})
        striker, ns = ns, striker
        if target and runs >= target:
            break
    return {"overs": overs}, runs


# (kind of ball, runs block, extras block): one over bowled to check who is charged for what
CHARGES = [
    ("byes", {"batter": 0, "extras": 4, "total": 4}, {"byes": 4}),
    ("leg-byes", {"batter": 0, "extras": 1, "total": 1}, {"legbyes": 1}),
    ("wide", {"batter": 0, "extras": 2, "total": 2}, {"wides": 2}),
    ("no-ball hit", {"batter": 4, "extras": 1, "total": 5}, {"noballs": 1}),
    ("no-ball + leg-byes", {"batter": 0, "extras": 3, "total": 3}, {"legbyes": 2, "noballs": 1}),
    ("penalty", {"batter": 0, "extras": 5, "total": 5}, {"penalty": 5}),
    ("single", {"batter": 1, "extras": 0, "total": 1}, None),
    ("dot", {"batter": 0, "extras": 0, "total": 0}, None),
    ("two", {"batter": 2, "extras": 0, "total": 2}, None),
]


def test_bowlers_are_not_charged_byes():
    """Team 23 runs off the over; the bowler concedes 11 (2 wide, 5, 1, 1, 2) in 6 legal balls,
    four of them dots. Byes, leg-byes and penalty runs belong to the team total only."""
    import sqlite3

    from cil_analytics import extras, pipeline
    from cil_etl.ingest_zip import ingest_zip

    with tempfile.TemporaryDirectory() as d:
        zp, db = os.path.join(d, "a.zip"), os.path.join(d, "a.db")
        names = ["Bat One", "Bat Two", "Bowl One"]
        dels = []
        for _k, runs, ex in CHARGES:
            x = {"batter": "Bat One", "bowler": "Bowl One", "non_striker": "Bat Two", "runs": runs}
            if ex:
                x["extras"] = ex
            dels.append(x)
        dels[-2]["wickets"] = [{"kind": "bowled", "player_out": "Bat One"}]
        m = {
            "info": {
                "match_type": "T20",
                "gender": "male",
                "team_type": "international",
                "dates": ["2024-05-01"],
                "teams": ["A", "B"],
                "venue": "Ground",
                "city": "City",
                "outcome": {"winner": "A"},
                "registry": {"people": {n: _pid(n) for n in names}},
            },
            "innings": [{"team": "A", "overs": [{"over": 0, "deliveries": dels}]}],
        }
        with zipfile.ZipFile(zp, "w") as z:
            z.writestr("1.json", json.dumps(m))
        assert ingest_zip(zp, db)["matches"] == 1
        con = sqlite3.connect(db)
        con.row_factory = sqlite3.Row
        con.execute("""CREATE TEMP TABLE sd AS SELECT d.*, substr(m.match_date,1,4) yr, m.venue venue, m.city city
                       FROM fact_delivery d JOIN dim_match m ON m.match_id=d.match_id""")
        con.execute("CREATE TEMP TABLE sm AS SELECT DISTINCT match_id FROM sd")
        pid = _pid("Bowl One")
        P = extras._Ix({})
        b = pipeline.bowling_table(con)[pid]
        assert (b["balls"], b["runs"], b["wickets"], b["economy"]) == (6, 11, 1, 11.0)
        assert b["dot_pct"] == round(100 * 4 / 6, 1)
        s = pipeline.top_spells(con, {}, min_balls=1)[0]
        assert (s["balls"], s["runs"], s["wkts"]) == (6, 11, 1)
        # the same figures wherever the dashboard shows a bowler
        assert extras.per_year(con, P)[1][0][2:6] == [6, 11, 1, 4]
        assert extras.phase_tables(con, P, "sd")[1][0][2:] == [6, 11, 1, 4]
        assert extras.innings_log(con, 1)[1][pid] == [[2024, 6, 11, 1]]
        inn = extras.recent_matches(con, P)[0]["inns"][0]
        assert inn["bowl"][0][1:] == [6, 11, 1] and inn["runs"] == 23, "team total keeps every run"
        team = extras.team_detail(con, P)["B"]
        assert team["bowl"][0][1:] == [1, 11, 6] and team["vs"]["A"]["bowl"][0][1:] == [1, 11]
        assert extras.venue_detail(con, P)["Ground"]["bowl"][0][1:] == [1, 11, 6]
        sp = extras.this_week(con, P)["spells"][0]
        assert (sp[1], sp[2], sp[7]) == (1, 11, 6)
        assert extras.season_review(con, P)["2024"]["bs"][1:4] == [1, 11, 6]
        # a season of nothing but a wide keeps its runs, so seasons still add up to the career
        con.execute(
            """INSERT INTO sd(bowler_id, batter_id, match_id, innings_no, yr, runs_batter, runs_extras, extra_type, runs_bowler)
                       VALUES (?,?,'1',1,'2023',0,3,'wides',3)""",
            (pid, _pid("Bat One")),
        )
        rows = extras.per_year(con, P)[1]
        assert sum(r[3] for r in rows) == pipeline.bowling_table(con)[pid]["runs"] == 14
        con.close()


def make_zip(path, n=24):
    rng = random.Random(7)
    names = list(TEAMS)
    with zipfile.ZipFile(path, "w") as z:
        for i in range(n):
            a, b = rng.sample(names, 2)
            i1, r1 = _innings(rng, TEAMS[a], TEAMS[b])
            i2, r2 = _innings(rng, TEAMS[b], TEAMS[a], target=r1 + 1)
            i1["team"], i2["team"] = a, b
            reg = {p: _pid(p) for t in (a, b) for p in TEAMS[t]}
            m = {
                "meta": {"data_version": "1.1.0"},
                "info": {
                    "match_type": "T20",
                    "gender": "male",
                    "team_type": "international",
                    "dates": [f"{2019 + i % 6}-0{1 + i % 9}-1{i % 9}"],
                    "teams": [a, b],
                    "venue": f"Ground {i % 3}, City {i % 3}",
                    "city": f"City {i % 3}",
                    "toss": {"winner": a, "decision": "bat"},
                    "outcome": {"winner": b if r2 > r1 else a},
                    "registry": {"people": reg},
                },
                "innings": [i1, i2],
            }
            z.writestr(f"{1000 + i}.json", json.dumps(m))


def test_full_build():
    from cil_analytics.pipeline import build
    from cil_etl.ingest_zip import ingest_zip

    with tempfile.TemporaryDirectory() as d:
        zp, db = os.path.join(d, "all.zip"), os.path.join(d, "cil.db")
        make_zip(zp)
        info = ingest_zip(zp, db)
        assert info["matches"] == 24
        dash = os.path.join(d, "dashboard")
        cohorts = os.path.join(dash, "cohorts")
        idx = build(db, os.path.join(d, "data"), cohorts)
        keys = [c["key"] for c in idx["cohorts"]]
        assert "t20i_men" in keys
        load = lambda p: (lambda t: json.JSONDecoder().raw_decode(t, t.index("{"))[0])(open(p, encoding="utf-8").read())
        b = load(os.path.join(cohorts, "t20i_men.js"))
        assert b["players"] and b["bowlers"]
        assert "_matchups_all" not in b
        assert any(v.get("archetype") for v in b["bowlers"].values()), "bowler archetypes missing"
        assert not any("context" in v for v in b["bowlers"].values()), "detail fields should not be in the core bundle"
        # the core carries only the Overview's fields; cohorts/r/ holds the rest, with no overlap
        from cil_analytics.pipeline import OVERVIEW_BOARDS, OVERVIEW_FIELDS, OVERVIEW_PCT

        assert b.get("rest") == 1 and "bowl_outliers" not in b
        for g, keep in OVERVIEW_FIELDS.items():
            allowed = set(keep) | set(OVERVIEW_BOARDS[g])
            assert all(set(v) <= allowed for v in b[g].values()), f"{g}: core has a non-Overview field"
        rest = load(os.path.join(cohorts, "r", "t20i_men.js"))
        assert "bowl_outliers" in rest and any("consistency" in v for v in rest["players"].values())
        for g in ("players", "bowlers"):
            for pid, extra in rest[g].items():
                assert pid in b[g] and not (set(extra) & set(b[g][pid])) - {"pct"}
                if "pct" in extra:  # the core keeps the Overview's percentiles, the rest file all of them
                    assert set(b[g][pid].get("pct") or {}) <= set(OVERVIEW_PCT) and set(
                        b[g][pid].get("pct") or {}
                    ) <= set(extra["pct"])
        assert set(b["outliers"]) == {"avg_vs_sr"} and set(rest["outliers"]) == {
            "boundary_vs_dot",
            "avg_vs_consistency",
        }
        det = load(os.path.join(cohorts, "d", "t20i_men.js"))
        assert any("context" in v for v in det["bowlers"].values()), "bowler context splits missing"
        assert any("phases" in v for v in det["players"].values()), "player phases missing from detail"
        assert any(v.get("venues") for v in det["players"].values()), "per-competition venues missing"
        x = load(os.path.join(cohorts, "x", "t20i_men.js"))
        for k in ("yb", "yw", "venues", "teams", "recent", "week", "p"):
            assert k in x, k
        assert x["yb"] and x["recent"] and x["teams"]
        assert {r[1] for r in x["yb"]} >= {2019, 2024}
        assert x["trend"] and x["trend_cols"][0] == "yr"
        # cohorts/h/ is the Overview's slice of the extras file: same totals and week, the names
        # the week's rows point at, and players active in the last two seasons
        h = load(os.path.join(cohorts, "h", "t20i_men.js"))
        assert h["trend"] == x["trend"] and h["week"] == x["week"]
        for r in h["week"]["innings"] + h["week"]["spells"]:
            assert h["p"][str(r[0])] == x["p"][r[0]]
        last = max(r[1] for r in x["yb"])
        assert set(h["ab"]) == {x["p"][r[0]][0] for r in x["yb"] if r[1] >= last - 1} and h["ab"]
        assert set(h["aw"]) == {x["p"][r[0]][0] for r in x["yw"] if r[1] >= last - 1} and h["aw"]
        assert sum(r[1] for r in x["trend"]) == b["meta"]["matches"], "trend seasons should cover every match"
        fdir = os.path.join(cohorts, "f", "t20i_men")
        assert len(os.listdir(fdir)) == 16, "innings log is sharded like careers/"
        assert x["elo"]["teams"] and x["elo"]["acc"][0] <= x["elo"]["acc"][1]
        assert x["seasons"] and all(k.isdigit() for k in x["seasons"]), "season review data"
        assert any("bi" in v and "bs" in v for v in x["seasons"].values())
        rv = os.path.join(dash, "rivals")
        assert (
            os.path.exists(os.path.join(rv, "names.js")) and len([f for f in os.listdir(rv) if f != "names.js"]) == 16
        ), "rivalry shards"
        assert all("elo" in mt for mt in x["recent"] if mt["result"] != "no result"), "pre-match ratings on match pages"
        assert not any("matchups" in v for v in det["players"].values()), "matchups ship only in cohorts/matchups/"
        dsh = os.path.join(cohorts, "d", "t20i_men")
        assert len(os.listdir(dsh)) == 16
        merged = {}
        for f in os.listdir(dsh):
            merged.update(load(os.path.join(dsh, f))["players"])
        assert merged == det["players"], "detail shards hold exactly the detail file"
        # full-members-only bundle: same competition, only matches between full members
        f = load(os.path.join(cohorts, "t20i_men__fm.js"))
        assert f["meta"].get("fm") is True and f["meta"]["base_key"] == "t20i_men"
        assert f["meta"]["matches"] < b["meta"]["matches"], "Nepal's matches should be excluded"
        assert all(t["team"] != "Nepal" for t in f.get("teams", []))
        for pid, p in f["players"].items():
            assert p["runs"] <= b["players"][pid]["runs"]
        assert "t20i_men__fm" not in keys, "full-member bundles stay out of the competition index"
        for sub in ("d", "matchups", "x"):
            assert os.path.exists(os.path.join(cohorts, sub, "t20i_men__fm.js")), sub
        assert x["bp"] and x["wp"]
        assert os.path.exists(os.path.join(cohorts, "matchups", "t20i_men.js"))
        assert len(os.listdir(os.path.join(dash, "careers"))) == 16
        players = json.loads(
            open(os.path.join(dash, "players.js"), encoding="utf-8").read()[len("window.__playersLoaded(") : -2]
        )
        assert players["k"] == keys and players["p"]
        assert os.path.exists(os.path.join(dash, "winprob.js"))  # too few matches to train here, but always written
        check_browser_files_round_trip(os.path.join(d, "data", "t20i_men.json"), b, det, rest)


def check_browser_files_round_trip(full_path, core, det, rest):
    """The browser gets one bundle in pieces: the compact Overview core, cohorts/r/ (the rest of
    each player's fields), cohorts/d/ (profile detail). Put back together the way the dashboard does,
    they must equal the full bundle the build wrote (minus fields deliberately not shipped)."""
    from cil_analytics.pipeline import BROWSER_DROP

    full = json.load(open(full_path, encoding="utf-8"))
    for g in ("players", "bowlers"):
        drop = set(BROWSER_DROP.get(g, ()))
        got = {pid: {**v, **rest[g].get(pid, {}), **det.get(g, {}).get(pid, {})} for pid, v in core[g].items()}
        want = {pid: {k: x for k, x in v.items() if k not in drop} for pid, v in full[g].items()}
        assert got == want, f"{g} don't round-trip"
    # compact records [pid, value] and outlier points [pid, x, y, z, flag] expand to the originals
    for k, rows in full["records"].items():
        assert core["records"][k] == [[r["pid"], r["value"]] for r in rows], k
    merged = {"outliers": {**core["outliers"], **rest.get("outliers", {})}, "bowl_outliers": rest["bowl_outliers"]}
    for grp in ("outliers", "bowl_outliers"):
        src = merged
        for k, o in full[grp].items():
            pts = [[p["pid"], p["x"], p["y"], p["z"], 1 if p["flag"] else 0] for p in o["points"]]
            assert src[grp][k]["points"] == pts, f"{grp} {k}"
    names = {**{p: v["name"] for p, v in full["players"].items()}, **{p: v["name"] for p, v in full["bowlers"].items()}}
    assert all(r["name"] == names[r["pid"]] for rows in full["records"].values() for r in rows), (
        "the browser rebuilds record names from players/bowlers, so they must agree"
    )


def test_overview_boards_are_in_the_core():
    """Every board the Overview ranks must work from the core file alone. The list is read from the
    JavaScript, so a board added there without its field in the core fails here, not on the site."""
    import re

    from cil_analytics.pipeline import BOARD_POOL, OVERVIEW_BOARDS, OVERVIEW_FIELDS, split_rest

    dash = os.path.join(ROOT, "web", "dashboard")

    def scripts(folder):
        """A folder's files without spacing and with one quote style, so their layout doesn't matter."""
        text = ""
        for name in sorted(os.listdir(os.path.join(dash, folder))):
            if name.endswith(".js"):
                with open(os.path.join(dash, folder, name), encoding="utf-8") as f:
                    text += f.read()
        return re.sub(r"\s+", "", text).replace('"', "'")

    page, feat = scripts("js"), scripts("js/features")
    need = r"(?:,'(\w+)')?"
    asked = set(re.findall(r"kind:'(\w+)',f:'(\w+)',dir:'\w+'(?:,need:'(\w+)')?", page))
    asked |= set(re.findall(r"b:\['(\w+)','(\w+)','\w+'" + need + r"\]", page))
    asked |= set(re.findall(r"top\('(\w+)','(\w+)','\w+'" + need + r"\)", feat))
    assert len(asked) >= 15, "the board patterns no longer match the JavaScript"
    assert f".slice(0,{BOARD_POOL})" in page, "BOARD_POOL differs from _board() in web/dashboard/js"
    for kind, field, req in asked:
        g = "bowlers" if kind == "bowl" else "players"
        if field in OVERVIEW_FIELDS[g]:
            continue
        assert field in OVERVIEW_BOARDS[g], f"{kind} {field} is ranked on the Overview but not in the core"
        assert (OVERVIEW_BOARDS[g][field] or "") == req, f"{kind} {field}: different 'need' field"

    # the biggest run-scorers keep the value, ties at the cut-off included; the rest file has the others
    recs = {
        f"p{i}": {"name": f"Player {i}", "qualified": True, "runs": 1000 - i, "clutch_index": i} for i in range(200)
    }
    recs["p160"]["runs"] = recs["p159"]["runs"]
    core = {"players": recs, "bowlers": {}}
    rest = split_rest(core)
    has = {pid for pid, r in core["players"].items() if "clutch_index" in r}
    assert has == {f"p{i}" for i in range(161)}
    assert {pid for pid, r in rest["players"].items() if "clutch_index" in r} == set(recs) - has


def test_supplement_never_overrides_cricsheet():
    """A supplement match with an id Cricsheet already has is skipped; new ids are added."""
    import sqlite3

    from cil_etl.ingest_zip import ingest_zip

    with tempfile.TemporaryDirectory() as d:
        main, sup, db = (os.path.join(d, n) for n in ("all.zip", "sup.zip", "cil.db"))
        make_zip(main, n=4)
        with zipfile.ZipFile(main) as src:
            m = json.loads(src.read("1000.json"))
        with zipfile.ZipFile(sup, "w") as z:
            clash = json.loads(json.dumps(m))
            clash["info"]["venue"] = "Supplement Ground, Nowhere"
            z.writestr("1000.json", json.dumps(clash))  # same id as Cricsheet's: must lose
            new = json.loads(json.dumps(m))
            new["info"]["dates"] = ["2026-11-05"]
            z.writestr("2000.json", json.dumps(new))  # new id: must be added
            z.writestr("skipped.txt", "1555123\t2026-11-05\tnot fetched\n")  # bookkeeping, not a match
            z.writestr("README.txt", "not a match")
        ingest_zip(main, db, supplements=[sup])
        con = sqlite3.connect(db)
        ids = {r[0] for r in con.execute("SELECT match_id FROM dim_match")}
        assert ids == {"1000", "1001", "1002", "1003", "2000"}, ids
        assert con.execute("SELECT venue FROM dim_match WHERE match_id='1000'").fetchone()[0] == m["info"]["venue"]
        n2000 = con.execute("SELECT COUNT(*) FROM fact_delivery WHERE match_id='2000'").fetchone()[0]
        n1000 = con.execute("SELECT COUNT(*) FROM fact_delivery WHERE match_id='1000'").fetchone()[0]
        assert n2000 == n1000 > 0, "the supplement match brings its balls, and Cricsheet's aren't doubled"
        con.close()


if __name__ == "__main__":
    test_full_build()
    test_supplement_never_overrides_cricsheet()
    print("pipeline smoke test OK")
