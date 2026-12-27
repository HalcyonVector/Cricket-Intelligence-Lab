"""Team Elo, venue and team detail, recent matches and the latest week."""

from __future__ import annotations

from collections import defaultdict

from .extras_common import BAT, BOWLER_WKT, CV, LEGAL, RECENT_MATCHES, _rows
from .trends import ELO_K, ELO_MIN_MATCHES, ELO_START

# Franchises that were renamed keep one rating (Elo is about the side, not the name).
TEAM_RENAMES = {
    "Royal Challengers Bangalore": "Royal Challengers Bengaluru",
    "Delhi Daredevils": "Delhi Capitals",
    "Kings XI Punjab": "Punjab Kings",
    "Rising Pune Supergiants": "Rising Pune Supergiant",
}


def team_elo(conn, k=ELO_K):
    """Elo ratings for every team in this competition, updated match by match in date order.

    A win scores 1, a tie or draw 0.5, a no result is skipped. Expected score for A against B is
    1 / (1 + 10^((Rb - Ra) / 400)), and each side moves by k * (score - expected). Also returns how
    often the pre-match favourite won, counting only matches where both sides already had
    ELO_MIN_MATCHES rated games (so early, unsettled ratings don't flatter the number)."""
    r, n, hist, pre = {}, defaultdict(int), defaultdict(dict), {}
    right = total = 0
    brier = 0.0
    for m in _rows(
        conn,
        """SELECT m.match_id id, m.match_date d, m.team_a a, m.team_b b, m.winner w, m.result_type rt
            FROM dim_match m JOIN sm ON sm.match_id=m.match_id
            WHERE m.team_a IS NOT NULL AND m.team_b IS NOT NULL ORDER BY m.match_date, m.match_id""",
    ):
        a, b, rt = TEAM_RENAMES.get(m["a"], m["a"]), TEAM_RENAMES.get(m["b"], m["b"]), m["rt"]
        m["w"] = TEAM_RENAMES.get(m["w"], m["w"])
        if rt == "no result":
            continue
        ra, rb = r.get(a, ELO_START), r.get(b, ELO_START)
        pre[m["id"]] = [round(ra), round(rb)]
        ea = 1 / (1 + 10 ** ((rb - ra) / 400))
        sa = 1.0 if m["w"] == a else 0.0 if m["w"] == b else 0.5
        if rt == "win" and m["w"] in (a, b) and n[a] >= ELO_MIN_MATCHES and n[b] >= ELO_MIN_MATCHES and ra != rb:
            total += 1
            right += (ea > 0.5) == (sa == 1.0)
            brier += (ea - sa) ** 2
        r[a], r[b] = ra + k * (sa - ea), rb + k * ((1 - sa) - (1 - ea))
        n[a] += 1
        n[b] += 1
        yr = int(m["d"][:4])
        hist[a][yr], hist[b][yr] = round(r[a]), round(r[b])
    teams = {t: {"r": round(v), "n": n[t], "hist": sorted([y, x] for y, x in hist[t].items())} for t, v in r.items()}
    return {"k": k, "teams": teams, "acc": [right, total], "brier": round(brier / total, 4) if total else None}, pre


def venue_detail(conn, P, top_n=6):
    """Per ground: first-innings average by year, toss effect, and its best performers."""
    out = {}
    for r in _rows(
        conn,
        f"""SELECT {CV} v, substr(m.match_date,1,4) yr, AVG(i.runs) ar, COUNT(*) n
            FROM fact_innings i JOIN sm ON sm.match_id=i.match_id JOIN dim_match m ON m.match_id=i.match_id
            WHERE m.venue IS NOT NULL AND i.innings_no=1 GROUP BY v, yr""",
    ):
        if r["v"] and r["yr"]:
            out.setdefault(r["v"], {"trend": [], "toss": {}, "bat": [], "bowl": []})["trend"].append(
                [int(r["yr"]), round(r["ar"], 1), r["n"]]
            )
    for r in _rows(
        conn,
        f"""SELECT {CV} v, m.toss_decision td, COUNT(*) n,
            SUM(CASE WHEN m.winner=m.toss_winner THEN 1 ELSE 0 END) w
            FROM dim_match m JOIN sm ON sm.match_id=m.match_id
            WHERE m.venue IS NOT NULL AND m.winner IS NOT NULL AND m.toss_decision IS NOT NULL GROUP BY v, td""",
    ):
        if r["v"] in out and r["td"]:
            out[r["v"]]["toss"][r["td"]] = [r["n"], r["w"] or 0]
    bat = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT {CV} v, s.batter_id pid, SUM(s.runs_batter) runs, COUNT(*) balls
            FROM sd s JOIN dim_match m ON m.match_id=s.match_id WHERE {BAT.replace("extra_type", "s.extra_type")}
            AND m.venue IS NOT NULL GROUP BY v, s.batter_id""",
    ):
        if r["v"] in out and r["pid"]:
            bat[r["v"]].append(r)
    for v, rs in bat.items():
        out[v]["bat"] = [[P(r["pid"]), r["runs"], r["balls"]] for r in sorted(rs, key=lambda x: -x["runs"])[:top_n]]
    bowl = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT {CV} v, s.bowler_id pid,
            SUM(CASE WHEN {BOWLER_WKT.replace("wicket_kind", "s.wicket_kind")} THEN 1 ELSE 0 END) w,
            SUM(s.runs_bowler) runs, SUM(CASE WHEN {LEGAL.replace("extra_type", "s.extra_type")} THEN 1 ELSE 0 END) balls
            FROM sd s JOIN dim_match m ON m.match_id=s.match_id WHERE m.venue IS NOT NULL GROUP BY v, s.bowler_id""",
    ):
        if r["v"] in out and r["pid"] and r["w"]:
            bowl[r["v"]].append(r)
    for v, rs in bowl.items():
        out[v]["bowl"] = [
            [P(r["pid"]), r["w"], r["runs"], r["balls"]] for r in sorted(rs, key=lambda x: (-x["w"], x["runs"]))[:top_n]
        ]
    for v in out:
        out[v]["trend"].sort()
    return out


def team_detail(conn, P, top_n=8):
    """Per team: results by year, head-to-head vs each opponent, and its leading players."""
    out = {}
    for r in _rows(
        conn,
        """SELECT team, opp, substr(match_date,1,4) yr, winner FROM (
            SELECT m.team_a team, m.team_b opp, m.match_date, m.winner FROM dim_match m JOIN sm ON sm.match_id=m.match_id
            UNION ALL
            SELECT m.team_b, m.team_a, m.match_date, m.winner FROM dim_match m JOIN sm ON sm.match_id=m.match_id)
            WHERE team IS NOT NULL AND opp IS NOT NULL""",
    ):
        t = out.setdefault(r["team"], {"years": {}, "h2h": {}, "bat": [], "bowl": []})
        won = 1 if r["winner"] == r["team"] else 0
        lost = 1 if (r["winner"] and r["winner"] == r["opp"]) else 0
        if r["yr"]:
            y = t["years"].setdefault(int(r["yr"]), [0, 0, 0])
            y[0] += 1
            y[1] += won
            y[2] += lost
        h = t["h2h"].setdefault(r["opp"], [0, 0, 0])
        h[0] += 1
        h[1] += won
        h[2] += lost
    bat = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT batting_team t, batter_id pid, SUM(runs_batter) runs, COUNT(*) balls
            FROM sd WHERE {BAT} AND batting_team IS NOT NULL GROUP BY batting_team, batter_id""",
    ):
        if r["t"] in out and r["pid"]:
            bat[r["t"]].append(r)
    for t, rs in bat.items():
        out[t]["bat"] = [[P(r["pid"]), r["runs"], r["balls"]] for r in sorted(rs, key=lambda x: -x["runs"])[:top_n]]
    bowl = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT bowling_team t, bowler_id pid, SUM(CASE WHEN {BOWLER_WKT} THEN 1 ELSE 0 END) w,
            SUM(runs_bowler) runs, SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) balls
            FROM sd WHERE bowling_team IS NOT NULL GROUP BY bowling_team, bowler_id""",
    ):
        if r["t"] in out and r["pid"] and r["w"]:
            bowl[r["t"]].append(r)
    for t, rs in bowl.items():
        out[t]["bowl"] = [
            [P(r["pid"]), r["w"], r["runs"], r["balls"]] for r in sorted(rs, key=lambda x: (-x["w"], x["runs"]))[:top_n]
        ]
    # every meeting between two sides: [date, match id, W/L/T/N for this team, its score, the opponent's score]
    score = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    for r in _rows(
        conn,
        """SELECT match_id, batting_team t, SUM(runs_batter+runs_extras) runs,
            SUM(CASE WHEN wicket_kind IS NOT NULL AND wicket_kind NOT IN ('retired hurt','retired not out') THEN 1 ELSE 0 END) w
            FROM sd WHERE batting_team IS NOT NULL GROUP BY match_id, innings_no, batting_team""",
    ):
        s = score[r["match_id"]][r["t"]]
        s[0] += r["runs"]
        s[1] += r["w"]  # Tests: both innings added up
    fmt_s = lambda s: f"{s[0]}/{s[1]}" if s[1] < 10 else str(s[0])
    meet = defaultdict(lambda: defaultdict(list))
    for r in _rows(
        conn,
        """SELECT m.match_id, m.match_date, m.team_a, m.team_b, m.winner, m.result_type
            FROM dim_match m JOIN sm ON sm.match_id=m.match_id WHERE m.team_a IS NOT NULL AND m.team_b IS NOT NULL""",
    ):
        sc = score.get(r["match_id"], {})
        for a, b in ((r["team_a"], r["team_b"]), (r["team_b"], r["team_a"])):
            code = "W" if r["winner"] == a else "L" if r["winner"] == b else "T" if r["result_type"] == "tie" else "N"
            meet[a][b].append(
                [r["match_date"], r["match_id"], code, fmt_s(sc[a]) if a in sc else "", fmt_s(sc[b]) if b in sc else ""]
            )
    # the leading players in each matchup
    vbat = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT batting_team t, bowling_team o, batter_id pid, SUM(runs_batter) runs, COUNT(*) balls
            FROM sd WHERE {BAT} AND batting_team IS NOT NULL AND bowling_team IS NOT NULL GROUP BY 1, 2, 3""",
    ):
        if r["pid"]:
            vbat[(r["t"], r["o"])].append(r)
    vbowl = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT bowling_team t, batting_team o, bowler_id pid, SUM(CASE WHEN {BOWLER_WKT} THEN 1 ELSE 0 END) w,
            SUM(runs_bowler) runs FROM sd WHERE bowling_team IS NOT NULL AND batting_team IS NOT NULL GROUP BY 1, 2, 3""",
    ):
        if r["pid"] and r["w"]:
            vbowl[(r["t"], r["o"])].append(r)
    for name, t in out.items():
        t["years"] = sorted([y] + v for y, v in t["years"].items())
        t["h2h"] = sorted(([o] + v for o, v in t["h2h"].items()), key=lambda x: -x[1])
        t["vs"] = {
            o: {
                "m": sorted(ms, reverse=True),
                "bat": [
                    [P(r["pid"]), r["runs"], r["balls"]] for r in sorted(vbat[(name, o)], key=lambda x: -x["runs"])[:3]
                ],
                "bowl": [
                    [P(r["pid"]), r["w"], r["runs"]]
                    for r in sorted(vbowl[(name, o)], key=lambda x: (-x["w"], x["runs"]))[:3]
                ],
            }
            for o, ms in meet[name].items()
        }
    return out


def recent_matches(conn, P, n=RECENT_MATCHES):
    """The latest matches in scope: header, innings totals, over-by-over runs/wickets, top performers."""
    ms = _rows(
        conn,
        """SELECT m.match_id id, m.match_date d, m.venue v, m.city c, m.team_a a, m.team_b b,
            m.winner w, m.result_type rt, m.toss_winner tw, m.toss_decision td, m.stage st
            FROM dim_match m JOIN sm ON sm.match_id=m.match_id ORDER BY m.match_date DESC, m.match_id DESC LIMIT ?""",
        (n,),
    )
    if not ms:
        return []
    ids = [m["id"] for m in ms]
    ph = ",".join("?" * len(ids))
    overs = defaultdict(lambda: defaultdict(lambda: [0, 0]))  # (id, inn) -> over -> [runs, wkts]
    teams = {}
    for r in _rows(
        conn,
        f"""SELECT match_id id, innings_no inn, over_no o, batting_team t,
            SUM(runs_batter+runs_extras) r, SUM(wicket_kind IS NOT NULL) wk
            FROM sd WHERE match_id IN ({ph}) GROUP BY match_id, innings_no, over_no""",
        ids,
    ):
        overs[(r["id"], r["inn"])][r["o"]] = [r["r"] or 0, r["wk"] or 0]
        teams[(r["id"], r["inn"])] = r["t"]
    bats = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT match_id id, innings_no inn, batter_id pid, SUM(runs_batter) r,
            SUM(CASE WHEN {BAT} THEN 1 ELSE 0 END) b, MAX(player_out_id=batter_id) o
            FROM sd WHERE match_id IN ({ph}) GROUP BY match_id, innings_no, batter_id""",
        ids,
    ):
        if r["pid"]:
            bats[(r["id"], r["inn"])].append([P(r["pid"]), r["r"] or 0, r["b"] or 0, 1 if r["o"] else 0])
    bowls = defaultdict(list)
    for r in _rows(
        conn,
        f"""SELECT match_id id, innings_no inn, bowler_id pid,
            SUM(CASE WHEN {LEGAL} THEN 1 ELSE 0 END) b, SUM(runs_bowler) r,
            SUM(CASE WHEN {BOWLER_WKT} THEN 1 ELSE 0 END) w
            FROM sd WHERE match_id IN ({ph}) GROUP BY match_id, innings_no, bowler_id""",
        ids,
    ):
        if r["pid"]:
            bowls[(r["id"], r["inn"])].append([P(r["pid"]), r["b"] or 0, r["r"] or 0, r["w"] or 0])
    out = []
    for m in ms:
        inns = []
        for inn in sorted(k[1] for k in overs if k[0] == m["id"]):
            ov = overs[(m["id"], inn)]
            series = [ov.get(o, [0, 0]) for o in range(0, max(ov) + 1)]
            inns.append(
                {
                    "team": teams.get((m["id"], inn)),
                    "overs": series,
                    "runs": sum(x[0] for x in series),
                    "wkts": sum(x[1] for x in series),
                    "bat": sorted(bats[(m["id"], inn)], key=lambda x: (-x[1], x[2]))[:11],
                    "bowl": sorted(bowls[(m["id"], inn)], key=lambda x: (-x[3], x[2]))[:8],
                }
            )
        out.append(
            {
                "id": m["id"],
                "date": m["d"],
                "venue": m["v"],
                "city": m["c"],
                "teams": [m["a"], m["b"]],
                "winner": m["w"],
                "result": m["rt"],
                "toss": [m["tw"], m["td"]],
                "stage": m["st"],
                "inns": inns,
            }
        )
    return out


def this_week(conn, P, days=30, n=30):
    """Standout innings and spells from the last `days` days of data in this cohort."""
    last = conn.execute("SELECT MAX(m.match_date) FROM dim_match m JOIN sm ON sm.match_id=m.match_id").fetchone()[0]
    if not last:
        return None
    lo = conn.execute("SELECT date(?, ?)", (last, f"-{days} days")).fetchone()[0]
    rm = [
        r["match_id"]
        for r in _rows(
            conn,
            """SELECT m.match_id FROM dim_match m JOIN sm ON sm.match_id=m.match_id
            WHERE m.match_date>=?""",
            (lo,),
        )
    ]
    if not rm:
        return None
    ph = ",".join("?" * len(rm))
    inn = _rows(
        conn,
        f"""SELECT s.batter_id pid, s.match_id id, SUM(s.runs_batter) r,
            SUM(CASE WHEN {BAT.replace("extra_type", "s.extra_type")} THEN 1 ELSE 0 END) b,
            MAX(m.match_date) d, MAX(s.bowling_team) vs, MAX(s.batting_team) t
            FROM sd s JOIN dim_match m ON m.match_id=s.match_id WHERE s.match_id IN ({ph})
            GROUP BY s.batter_id, s.match_id, s.innings_no ORDER BY r DESC LIMIT ?""",
        rm + [n],
    )
    spl = _rows(
        conn,
        f"""SELECT s.bowler_id pid, s.match_id id, SUM(CASE WHEN {BOWLER_WKT.replace("wicket_kind", "s.wicket_kind")} THEN 1 ELSE 0 END) w,
            SUM(s.runs_bowler) r, MAX(m.match_date) d, MAX(s.batting_team) vs, MAX(s.bowling_team) t,
            SUM(CASE WHEN {LEGAL.replace("extra_type", "s.extra_type")} THEN 1 ELSE 0 END) b
            FROM sd s JOIN dim_match m ON m.match_id=s.match_id WHERE s.match_id IN ({ph})
            GROUP BY s.bowler_id, s.match_id, s.innings_no ORDER BY w DESC, r ASC LIMIT ?""",
        rm + [n],
    )
    return {
        "from": lo,
        "to": last,
        "matches": len(rm),
        # [player, runs, balls, date, opponent, match id, own team]
        "innings": [[P(r["pid"]), r["r"], r["b"], r["d"], r["vs"], r["id"], r["t"]] for r in inn if r["pid"]],
        # [player, wickets, runs, date, opponent, match id, own team, balls]
        "spells": [
            [P(r["pid"]), r["w"], r["r"], r["d"], r["vs"], r["id"], r["t"], r["b"]] for r in spl if r["pid"] and r["w"]
        ],
    }
