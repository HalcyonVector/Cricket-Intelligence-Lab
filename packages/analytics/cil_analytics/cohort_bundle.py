"""Everything the dashboard shows for one cohort, gathered into a single bundle."""

from __future__ import annotations

import math
from collections import defaultdict

import numpy as np

from .scopes import BAT, LEGAL, LIST_CAP, RATE_MIN_BAT, RATE_MIN_BOWL, RPO, _rows, make_scope
from .tables import (
    FLAG_SAMPLE_MULT,
    _bm,
    batting_table,
    bowling_table,
    dismissals,
    innings_scores,
    linfit,
    percentiles,
    top_partnerships,
    top_spells,
)


def build_cohort(conn, spec, names):
    n, cov = make_scope(conn, spec)
    if n == 0:
        return None
    fmt = spec["format"]
    rmin_b = RATE_MIN_BAT.get(fmt, 60)
    rmin_w = RATE_MIN_BOWL.get(fmt, 60)
    rpo = RPO.get(fmt, 6.0)

    oa, oo = batting_table(conn), dismissals(conn)
    phases = {p: batting_table(conn, "AND phase=?", (p,)) for p in ("powerplay", "middle", "death")}
    phout = {ph: {} for ph in ("powerplay", "middle", "death")}
    for r in _rows(
        conn,
        """SELECT player_out_id pid,
            SUM(CASE WHEN phase='powerplay' THEN 1 ELSE 0 END) pp,
            SUM(CASE WHEN phase='middle' THEN 1 ELSE 0 END) md,
            SUM(CASE WHEN phase='death' THEN 1 ELSE 0 END) de
            FROM sd WHERE player_out_id IS NOT NULL GROUP BY player_out_id""",
    ):
        if r["pid"]:
            phout["powerplay"][r["pid"]] = r["pp"]
            phout["middle"][r["pid"]] = r["md"]
            phout["death"][r["pid"]] = r["de"]
    CTXS = [
        ("win", "is_win=1"),
        ("loss", "is_win=0"),
        ("chase", "is_chase=1"),
        ("defend", "is_chase=0"),
        ("knockout", "is_knockout=1"),
    ]
    selb = ", ".join(
        f"SUM(CASE WHEN {cond} THEN 1 ELSE 0 END) {cn}_b, SUM(CASE WHEN {cond} THEN runs_batter ELSE 0 END) {cn}_r"
        for cn, cond in CTXS
    )
    ctx_bat = {
        r["pid"]: r
        for r in _rows(conn, f"SELECT batter_id pid, {selb} FROM sd WHERE {BAT} GROUP BY batter_id")
        if r["pid"]
    }
    selo = ", ".join(f"SUM(CASE WHEN {cond} THEN 1 ELSE 0 END) {cn}_o" for cn, cond in CTXS)
    ctx_out = {
        r["pid"]: r
        for r in _rows(
            conn, f"SELECT player_out_id pid, {selo} FROM sd WHERE player_out_id IS NOT NULL GROUP BY player_out_id"
        )
        if r["pid"]
    }
    inn = innings_scores(conn)

    allbat = list(oa.keys())  # everyone who faced a ball
    qbat = [p for p in allbat if oa[p]["balls"] >= rmin_b]  # rate-qualified
    bat = {}
    for p in allbat:
        m = _bm(oa[p], oo.get(p, 0))
        sc = inn.get(p, [])
        fifties = sum(1 for s in sc if 50 <= s < 100)
        hundreds = sum(1 for s in sc if s >= 100)
        starts = sum(1 for s in sc if s >= 50)
        m.update(
            innings=len(sc),
            fifties=fifties,
            hundreds=hundreds,
            highest=max(sc) if sc else 0,
            conversion=round(100 * hundreds / starts, 1) if starts else 0,
            consistency=round(max(0.0, 1 - (np.std(sc) / (np.mean(sc) + 1e-9))) * 100, 1) if len(sc) > 1 else 0,
            qualified=bool(oa[p]["balls"] >= rmin_b),
        )
        m["phases"] = {ph: _bm(phases[ph][p], phout[ph].get(p, 0)) for ph in phases if p in phases[ph]}
        m["context"] = {}
        cb = ctx_bat.get(p)
        co = ctx_out.get(p) or {}
        if cb:
            for cn, _cond in CTXS:
                balls = cb[cn + "_b"] or 0
                if balls >= 12:
                    runs = cb[cn + "_r"] or 0
                    outs = co.get(cn + "_o") or 0
                    m["context"][cn] = {
                        "avg": round(runs / outs, 1) if outs else float(runs),
                        "sr": round(100 * runs / balls, 1),
                        "balls": balls,
                        "runs": runs,
                    }
        m["name"] = names.get(p, p)
        bat[p] = m

    # percentiles + archetypes over rate-qualified only
    for metric, inv in [
        ("avg", 0),
        ("sr", 0),
        ("boundary_pct", 0),
        ("dot_pct", 1),
        ("consistency", 0),
        ("conversion", 0),
        ("rps", 0),
    ]:
        pc = percentiles({p: bat[p].get(metric) for p in qbat}, invert=bool(inv))
        for p in qbat:
            bat[p].setdefault("pct", {})[metric] = pc.get(p, 50.0)
    for p in qbat:
        pc = bat[p]["pct"]
        death_sr = bat[p]["phases"].get("death", {}).get("sr", 0)
        if pc["sr"] >= 70 and pc["boundary_pct"] >= 65:
            a = "Aggressor"
        elif pc["avg"] >= 70 and pc["sr"] < 50:
            a = "Anchor"
        elif pc["sr"] >= 75 and death_sr >= rpo * 18:
            a = "Finisher"
        elif pc["avg"] >= 60 and pc["sr"] >= 55:
            a = "Accumulator"
        else:
            a = "Rotator"
        bat[p]["archetype"] = a
    for p in allbat:
        bat[p].setdefault("archetype", None)

    # ---- advanced derived batting metrics ----
    rrr_min = rpo * 1.15
    pa = batting_table(
        conn,
        "AND is_chase=1 AND runs_required IS NOT NULL AND balls_remaining>0 "
        "AND (runs_required*6.0/balls_remaining) >= ?",
        (rrr_min,),
    )
    for p in allbat:
        m = bat[p]
        ph = m["phases"]  # both phases need a real sample, or a few powerplay balls blow the ratio up
        pp = ph.get("powerplay", {}).get("sr") if ph.get("powerplay", {}).get("balls", 0) >= 30 else None
        de = ph.get("death", {}).get("sr") if ph.get("death", {}).get("balls", 0) >= 30 else None
        m["accel_index"] = round(de / pp, 2) if (pp and de and pp > 0) else None
        if p in pa and pa[p]["balls"] >= 15:
            m["pressure_sr"] = round(100 * pa[p]["runs"] / pa[p]["balls"], 1)
            m["pressure_balls"] = pa[p]["balls"]
        else:
            m["pressure_sr"] = None
            m["pressure_balls"] = pa[p]["balls"] if p in pa else 0
        ko = m["context"].get("knockout")
        m["clutch_index"] = round(100 * ko["sr"] / m["sr"]) if (ko and ko.get("balls", 0) >= 15 and m["sr"]) else None
        wn = m["context"].get("win")
        m["win_sr_ratio"] = round(100 * wn["sr"] / m["sr"]) if (wn and wn.get("balls", 0) >= 15 and m["sr"]) else None

    # era-adjusted batting index: actual runs vs era-expected (per-year cohort run/ball baseline).
    # Skipped for very large (multi-day) cohorts to stay within compute budget.
    ERA_MAX = 1900000
    base, bbase = {}, {}
    if n <= ERA_MAX:
        for r in _rows(
            conn,
            f"SELECT yr, SUM(runs_batter) br, SUM(runs_bowler) tr, SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) balls, SUM(CASE WHEN {BAT} THEN 1 ELSE 0 END) bballs FROM sd GROUP BY yr",
        ):
            if r["yr"] and r["balls"]:
                base[r["yr"]] = r["br"] / r["bballs"]
                bbase[r["yr"]] = r["tr"] / r["balls"]
        py = defaultdict(lambda: [0.0, 0.0])
        for r in _rows(
            conn,
            f"SELECT batter_id pid, yr, SUM(runs_batter) runs, SUM(CASE WHEN {BAT} THEN 1 ELSE 0 END) balls FROM sd GROUP BY batter_id, yr",
        ):
            if r["pid"] and r["yr"] in base:
                py[r["pid"]][0] += r["runs"]
                py[r["pid"]][1] += r["balls"] * base[r["yr"]]
        for p in allbat:
            a, e = py.get(p, [0, 0])
            bat[p]["era_index"] = round(100 * a / e) if e > 0 else None
    else:
        for p in allbat:
            bat[p]["era_index"] = None

    # ---- collapse resistance: scoring once the innings is several wickets down ----
    KCOL = {"t20": 3, "odi": 4, "test": 4}.get(fmt, 3)
    if n <= ERA_MAX:
        # fall point of the K-th wicket per innings (window over wicket rows only = tiny)
        conn.execute("DROP TABLE IF EXISTS fp")
        conn.execute(f"""CREATE TEMP TABLE fp AS
            WITH wk AS (SELECT match_id, innings_no, (over_no*6+ball_in_over) AS ord,
                ROW_NUMBER() OVER (PARTITION BY match_id, innings_no ORDER BY over_no, ball_in_over) rn
                FROM sd WHERE wicket_kind IS NOT NULL)
            SELECT match_id, innings_no, ord AS fall_ord FROM wk WHERE rn={KCOL}""")
        conn.execute("CREATE INDEX ix_fp ON fp(match_id, innings_no)")
        col = {}
        for r in _rows(
            conn,
            f"""SELECT s.batter_id pid, COUNT(*) balls, SUM(s.runs_batter) runs,
                SUM(CASE WHEN s.player_out_id=s.batter_id THEN 1 ELSE 0 END) outs
              FROM sd s JOIN fp ON fp.match_id=s.match_id AND fp.innings_no=s.innings_no
              WHERE (s.over_no*6+s.ball_in_over) > fp.fall_ord AND {BAT}
              GROUP BY s.batter_id""",
        ):
            if r["pid"] and r["balls"]:
                col[r["pid"]] = r
        for p in allbat:
            cr = col.get(p)
            m = bat[p]
            if cr and cr["balls"] >= 15:
                csr = round(100 * cr["runs"] / cr["balls"], 1)
                m["collapse_sr"] = csr
                m["collapse_avg"] = round(cr["runs"] / cr["outs"], 1) if cr["outs"] else None
                m["collapse_balls"] = cr["balls"]
                m["collapse_resist"] = round(100 * csr / m["sr"]) if m["sr"] else None
            else:
                m["collapse_sr"] = None
                m["collapse_avg"] = None
                m["collapse_balls"] = cr["balls"] if cr else 0
                m["collapse_resist"] = None
    else:
        for p in allbat:
            bat[p].update(collapse_sr=None, collapse_avg=None, collapse_balls=0, collapse_resist=None)

    # ---- partnership dependence: concentration of runs across batting partners ----
    pruns = defaultdict(dict)
    for r in _rows(
        conn,
        f"SELECT batter_id b, non_striker_id w, SUM(runs_batter) r FROM sd "
        f"WHERE {BAT} AND non_striker_id IS NOT NULL GROUP BY batter_id, non_striker_id",
    ):
        if r["b"] and r["w"] and r["r"]:
            pruns[r["b"]][r["w"]] = r["r"]
    for p in allbat:
        pr = pruns.get(p, {})
        tot = sum(pr.values())
        m = bat[p]
        if tot >= 50 and pr:
            H = sum((v / tot) ** 2 for v in pr.values())
            tw = max(pr, key=pr.get)
            m["partner_dep"] = round(100 * H, 1)
            m["n_partners"] = len(pr)
            m["top_partner"] = names.get(tw, tw)
            m["top_partner_runs"] = pr[tw]
            m["top_partner_share"] = round(100 * pr[tw] / tot, 1)
        else:
            m["partner_dep"] = None
            m["n_partners"] = len(pr)
            m["top_partner"] = None

    # per-player venue record within THIS competition (profile "By venue"; detail file only)
    pv = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT batter_id pid, venue v, MAX(city) c, SUM(runs_batter) r,
            SUM(CASE WHEN {BAT} THEN 1 ELSE 0 END) b, COUNT(DISTINCT match_id||'-'||innings_no) i,
            SUM(CASE WHEN player_out_id=batter_id THEN 1 ELSE 0 END) o
            FROM sd WHERE venue IS NOT NULL AND venue<>'' GROUP BY batter_id, venue""",
    ):
        if r["pid"] in bat and r["b"]:
            pv[r["pid"]].append(r)
    for p, rows in pv.items():
        bat[p]["venues"] = [
            {
                "venue": r["v"],
                "city": r["c"] or "",
                "runs": r["r"] or 0,
                "balls": r["b"],
                "inns": r["i"],
                "avg": round((r["r"] or 0) / r["o"], 1) if r["o"] else (r["r"] or 0),
                "sr": round(100 * (r["r"] or 0) / r["b"], 1),
            }
            for r in sorted(rows, key=lambda x: -(x["r"] or 0))[:12]
        ]

    ball = bowling_table(conn)
    allbowl = list(ball.keys())
    qbowl = [p for p in allbowl if ball[p]["balls"] >= rmin_w]
    bowl = {
        p: {**ball[p], "name": names.get(p, p), "phases": {}, "qualified": bool(ball[p]["balls"] >= rmin_w)}
        for p in allbowl
    }
    for ph in ("powerplay", "middle", "death"):
        t = bowling_table(conn, "AND phase=?", (ph,))
        for p in allbowl:
            if p in t and t[p]["balls"] >= 18:
                bowl[p]["phases"][ph] = {k: t[p][k] for k in ("economy", "dot_pct", "wickets", "balls")}
    for metric, inv in [("economy", 1), ("bowl_sr", 1), ("dot_pct", 0)]:
        pc = percentiles({p: bowl[p][metric] for p in qbowl if bowl[p][metric] is not None}, invert=bool(inv))
        for p in pc:
            bowl[p].setdefault("pct", {})[metric] = pc[p]

    if bbase:
        pyb = defaultdict(lambda: [0.0, 0.0])
        for r in _rows(
            conn,
            f"SELECT bowler_id pid, yr, SUM(runs_bowler) runs, SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) balls FROM sd GROUP BY bowler_id, yr",
        ):
            if r["pid"] and r["yr"] in bbase:
                pyb[r["pid"]][0] += r["runs"]
                pyb[r["pid"]][1] += r["balls"] * bbase[r["yr"]]
        for p in allbowl:
            a, e = pyb.get(p, [0, 0])
            bowl[p]["era_index"] = round(100 * e / a) if a > 0 else None
    else:
        for p in allbowl:
            bowl[p]["era_index"] = None

    bowler_depth(conn, bowl, qbowl, fmt, names)

    minballs = 18 if fmt == "test" else 12
    mu = _rows(
        conn,
        f"""SELECT batter_id b, bowler_id w,
        SUM(CASE WHEN {BAT} THEN 1 ELSE 0 END) balls, SUM(runs_batter) runs,
        SUM(CASE WHEN player_out_id=batter_id THEN 1 ELSE 0 END) outs
        FROM sd GROUP BY batter_id,bowler_id HAVING balls>=?""",
        (minballs,),
    )
    per_bat, matchups = defaultdict(list), []
    for r in mu:
        if not r["b"] or not r["w"] or not r["balls"]:
            continue
        rr_edge = (r["runs"] / r["balls"]) - (rpo / 6)
        dis = r["outs"] / r["balls"]
        raw = 1 / (1 + math.exp(-(2.2 * rr_edge - 26 * dis)))
        dom = round((r["balls"] * raw + 12 * 0.5) / (r["balls"] + 12), 2)
        rec = {
            "batter": r["b"],
            "batter_name": names.get(r["b"], r["b"]),
            "bowler": r["w"],
            "bowler_name": names.get(r["w"], r["w"]),
            "balls": r["balls"],
            "runs": r["runs"],
            "outs": r["outs"],
            "sr": round(100 * r["runs"] / r["balls"], 1),
            "avg": round(r["runs"] / r["outs"], 1) if r["outs"] else None,
            "dominance": dom,
        }
        matchups.append(rec)
        per_bat[r["b"]].append(rec)
    for p in bat:
        bat[p]["matchups"] = sorted(per_bat.get(p, []), key=lambda x: x["balls"], reverse=True)[:8]

    # similarity over rate-qualified set
    feats = ["avg", "sr", "boundary_pct", "dot_pct", "consistency", "conversion"]
    ids = list(qbat)
    if len(ids) >= 4:
        X = np.array([[bat[p][f] for f in feats] for p in ids], float)
        Xs = (X - X.mean(0)) / (X.std(0) + 1e-9)
        Xn = Xs / (np.linalg.norm(Xs, axis=1, keepdims=True) + 1e-9)
        sim = Xn @ Xn.T
        for i, p in enumerate(ids):
            order = np.argsort(-sim[i])
            top = [int(j) for j in order if j != i][:6]
            bat[p]["similar"] = [
                {"pid": ids[j], "name": names.get(ids[j], ids[j]), "score": round(float(sim[i, j]), 3)} for j in top
            ]

    def pair(mx, my):
        return linfit(
            qbat,
            [bat[p][mx] for p in qbat],
            [bat[p][my] for p in qbat],
            [names.get(p, p) for p in qbat],
            can_flag=[oa[p]["balls"] >= FLAG_SAMPLE_MULT * rmin_b for p in qbat],
        )

    outliers = {
        "avg_vs_sr": {"x": "Average", "y": "Strike Rate", **pair("avg", "sr")},
        "boundary_vs_dot": {"x": "Boundary %", "y": "Dot %", **pair("boundary_pct", "dot_pct")},
        "avg_vs_consistency": {"x": "Average", "y": "Consistency %", **pair("avg", "consistency")},
    }

    qbs = [p for p in qbowl if bowl[p].get("bowl_sr") is not None]

    def bpair(mx, my):
        return linfit(
            qbs,
            [bowl[p][mx] for p in qbs],
            [bowl[p][my] for p in qbs],
            [names.get(p, p) for p in qbs],
            can_flag=[(bowl[p].get("balls") or 0) >= FLAG_SAMPLE_MULT * rmin_w for p in qbs],
        )

    bowl_outliers = {
        "econ_vs_sr": {"x": "Economy", "y": "Strike Rate", **bpair("economy", "bowl_sr")},
        "dot_vs_econ": {"x": "Dot %", "y": "Economy", **bpair("dot_pct", "economy")},
    }

    venues = []
    CV = "TRIM(CASE WHEN instr(m.venue,',')>0 THEN substr(m.venue,1,instr(m.venue,',')-1) ELSE m.venue END)"
    vcounts = _rows(
        conn,
        f"""SELECT {CV} v, MAX(m.city) city, COUNT(*) c
        FROM dim_match m JOIN sm ON sm.match_id=m.match_id
        WHERE m.venue IS NOT NULL GROUP BY {CV} HAVING c>=2 ORDER BY c DESC LIMIT 500""",
    )
    avg1, avg2 = {}, {}
    for r in _rows(
        conn,
        f"""SELECT {CV} v, i.innings_no inn, AVG(i.runs) ar
        FROM fact_innings i JOIN sm ON sm.match_id=i.match_id JOIN dim_match m ON m.match_id=i.match_id
        WHERE m.venue IS NOT NULL GROUP BY {CV}, i.innings_no""",
    ):
        (avg1 if r["inn"] == 1 else avg2 if r["inn"] == 2 else {})[r["v"]] = r["ar"]
    bfw, ntot = {}, {}
    for r in _rows(
        conn,
        f"""SELECT {CV} v,
            SUM(CASE WHEN m.winner=bf.batting_team THEN 1 ELSE 0 END) bfw, COUNT(*) n
        FROM dim_match m JOIN sm ON sm.match_id=m.match_id JOIN bf ON bf.match_id=m.match_id
        WHERE m.venue IS NOT NULL AND m.winner IS NOT NULL GROUP BY {CV}""",
    ):
        bfw[r["v"]] = r["bfw"] or 0
        ntot[r["v"]] = r["n"] or 0
    for v in vcounts:
        vn = v["v"]
        nn = ntot.get(vn, 0)
        bw = bfw.get(vn, 0)
        first = avg1.get(vn)
        second = avg2.get(vn)
        venues.append(
            {
                "venue": vn,
                "city": v["city"],
                "matches": v["c"],
                "avg_first": round(first, 1) if first else None,
                "avg_second": round(second, 1) if second else None,
                "bat_first_win_pct": round(100 * bw / nn, 1) if nn else None,
                "chase_win_pct": round(100 * (nn - bw) / nn, 1) if nn else None,
            }
        )

    for metric, inv in [
        ("strike_rot", 0),
        ("era_index", 0),
        ("pressure_sr", 0),
        ("accel_index", 0),
        ("clutch_index", 0),
        ("collapse_resist", 0),
        ("partner_dep", 1),
    ]:
        pc = percentiles({p: bat[p].get(metric) for p in qbat if bat[p].get(metric) is not None}, invert=bool(inv))
        for p in pc:
            bat[p].setdefault("pct", {})[metric] = pc[p]
    bep = percentiles({p: bowl[p].get("era_index") for p in qbowl if bowl[p].get("era_index") is not None})
    for p in bep:
        bowl[p].setdefault("pct", {})["era_index"] = bep[p]

    def top(metric, src=None, reverse=True, key=None, n=LIST_CAP, qualified_only=False):
        src = src if src is not None else bat
        kf = key or (lambda p: src[p].get(metric))
        pool = src.keys()
        if qualified_only:
            pool = [p for p in src if src[p].get("qualified")]
        rows = sorted([(p, kf(p)) for p in pool if kf(p) is not None], key=lambda x: x[1], reverse=reverse)
        return [
            {"pid": p, "name": src[p].get("name", p), "value": round(v, 1) if isinstance(v, float) else v}
            for p, v in rows[:n]
        ]

    records = {
        # counting stats: everyone
        "most_runs": top("runs"),
        "most_sixes": top("sixes"),
        "most_hundreds": top("hundreds"),
        "most_fifties": top("fifties"),
        "most_innings": top("innings"),
        "most_wickets": top("wickets", src=bowl),
        # rate stats: qualified only
        "highest_avg": top("avg", qualified_only=True),
        "highest_sr": top("sr", qualified_only=True),
        "best_consistency": top("consistency", qualified_only=True),
        "best_conversion": top("conversion", qualified_only=True),
        "best_chase_avg": top(
            "chase_avg", qualified_only=True, key=lambda p: bat[p]["context"].get("chase", {}).get("avg")
        ),
        "best_death_sr": top(
            "death_sr", qualified_only=True, key=lambda p: bat[p]["phases"].get("death", {}).get("sr")
        ),
        "best_economy": top("economy", src=bowl, reverse=False, qualified_only=True),
        "best_bowl_sr": top("bowl_sr", src=bowl, reverse=False, qualified_only=True),
        "best_dot_pct_bowl": top("dot_pct", src=bowl, qualified_only=True),
        # advanced / derived
        "highest_era_index": top("era_index", qualified_only=True),
        "best_strike_rotation": top("strike_rot", qualified_only=True),
        "best_acceleration": top("accel_index", qualified_only=True),
        "best_pressure_sr": top("pressure_sr", qualified_only=True),
        "best_clutch": top("clutch_index", qualified_only=True),
        "best_era_index_bowl": top("era_index", src=bowl, qualified_only=True),
        "best_collapse_resist": top("collapse_resist", qualified_only=True),
        "most_self_reliant": top("partner_dep", reverse=False, qualified_only=True),
    }

    arch_dist = defaultdict(int)
    for p in qbat:
        if bat[p].get("archetype"):
            arch_dist[bat[p]["archetype"]] += 1

    return {
        "meta": {
            "key": spec["key"],
            "label": spec["label"],
            "format": fmt,
            "gender": spec.get("gender"),
            "intl": bool(spec.get("intl")),
            "deliveries": n,
            "matches": cov[2],
            "coverage_from": cov[0],
            "coverage_to": cov[1],
            "rate_min_bat": rmin_b,
            "rate_min_bowl": rmin_w,
            "n_batters": len(allbat),
            "n_bowlers": len(allbowl),
            "n_qual_bat": len(qbat),
            "n_qual_bowl": len(qbowl),
            "archetypes": dict(arch_dist),
        },
        "players": bat,
        "bowlers": bowl,
        "matchups_top": sorted(matchups, key=lambda x: x["balls"], reverse=True)[:400],
        "_matchups_all": matchups,  # popped by build(); written to its own lazy file
        "outliers": outliers,
        "bowl_outliers": bowl_outliers,
        "venues": venues,
        "records": records,
        "partnerships": top_partnerships(conn, names),
        "spells": top_spells(conn, names),
        "teams": team_records(conn),
    }


BOWL_ARCH = ("Strike bowler", "Holder", "Powerplay specialist", "Death specialist", "Workhorse")


def bowler_depth(conn, bowl, qbowl, fmt, names):
    """Bring bowler profiles up to batter depth: context splits, archetype, similar bowlers.

    Context is from the bowling side: 'won' = batting side lost, 'defending' = bowling
    second (batting side chasing), 'bowling first' = batting side setting a total."""
    WK = (
        "wicket_kind IS NOT NULL AND wicket_kind NOT IN ('run out','retired hurt','retired out',"
        "'obstructing the field','timed out','handled the ball')"
    )
    CTX = [
        ("won", "is_win=0"),
        ("lost", "is_win=1"),
        ("defending", "is_chase=1"),
        ("first", "is_chase=0"),
        ("knockout", "is_knockout=1"),
    ]
    sel = ", ".join(
        f"SUM(CASE WHEN {c} AND {LEGAL} THEN 1 ELSE 0 END) {k}_b, "
        f"SUM(CASE WHEN {c} THEN runs_bowler ELSE 0 END) {k}_r, "
        f"SUM(CASE WHEN {c} AND {WK} THEN 1 ELSE 0 END) {k}_w"
        for k, c in CTX
    )
    for r in _rows(conn, f"SELECT bowler_id pid, {sel} FROM sd GROUP BY bowler_id"):
        b = bowl.get(r["pid"])
        if not b:
            continue
        ctx = {}
        for k, _c in CTX:
            balls = r[k + "_b"] or 0
            if balls >= 24:
                runs, w = r[k + "_r"] or 0, r[k + "_w"] or 0
                ctx[k] = {
                    "econ": round(6 * runs / balls, 2),
                    "wkts": w,
                    "balls": balls,
                    "sr": round(balls / w, 1) if w else None,
                }
        b["context"] = ctx
    # archetype from percentiles + where in the innings they bowl (limited-overs only)
    for p in qbowl:
        b = bowl[p]
        pc = b.get("pct", {})
        tot = b["balls"] or 1
        share = {ph: (b["phases"].get(ph, {}).get("balls", 0) / tot) for ph in ("powerplay", "middle", "death")}
        if fmt != "test" and share["death"] >= 0.30 and pc.get("economy", 0) >= 45:
            a = "Death specialist"
        elif fmt != "test" and share["powerplay"] >= 0.45 and pc.get("economy", 0) >= 45:
            a = "Powerplay specialist"
        elif pc.get("bowl_sr", 0) >= 70:
            a = "Strike bowler"
        elif pc.get("economy", 0) >= 70:
            a = "Holder"
        else:
            a = "Workhorse"
        b["archetype"] = a
        b["phase_share"] = {k: round(100 * v, 1) for k, v in share.items() if v}
    for p in bowl:
        bowl[p].setdefault("archetype", None)
    # most similar bowlers over the qualified set
    feats = ["economy", "bowl_sr", "dot_pct", "bnd_pct"]
    ids = [p for p in qbowl if all(bowl[p].get(f) is not None for f in feats)]
    if len(ids) >= 4:
        X = np.array([[bowl[p][f] for f in feats] for p in ids], float)
        Xs = (X - X.mean(0)) / (X.std(0) + 1e-9)
        Xn = Xs / (np.linalg.norm(Xs, axis=1, keepdims=True) + 1e-9)
        sim = Xn @ Xn.T
        for i, p in enumerate(ids):
            top = [int(j) for j in np.argsort(-sim[i]) if j != i][:6]
            bowl[p]["similar"] = [
                {"pid": ids[j], "name": names.get(ids[j], ids[j]), "score": round(float(sim[i, j]), 3)} for j in top
            ]


def team_records(conn):
    """Win/loss by team over the current cohort scope (sm), mirroring serve.py /api/teams."""
    rows = _rows(
        conn,
        """WITH m AS (SELECT d.team_a a, d.team_b b, d.winner w
            FROM dim_match d JOIN sm ON sm.match_id=d.match_id)
        SELECT team, COUNT(*) mp, SUM(win) wins FROM (
          SELECT a team, CASE WHEN w=a THEN 1 ELSE 0 END win FROM m WHERE a IS NOT NULL
          UNION ALL SELECT b team, CASE WHEN w=b THEN 1 ELSE 0 END win FROM m WHERE b IS NOT NULL
        ) GROUP BY team HAVING mp>=3 ORDER BY mp DESC""",
    )
    return [
        {
            "team": r["team"],
            "matches": r["mp"],
            "wins": r["wins"] or 0,
            "winpct": round(100 * (r["wins"] or 0) / r["mp"], 1) if r["mp"] else 0,
        }
        for r in rows
    ]
