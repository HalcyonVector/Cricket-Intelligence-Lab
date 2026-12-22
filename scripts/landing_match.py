"""Export one finished match, ball by ball, for the landing page's scorebook scene.

The landing page draws every delivery of the 2016 men's World T20 final (England v West
Indies, Eden Gardens, 3 April 2016) in scorer's notation and regroups the same marks as
you scroll. The match is over, so the output is committed rather than rebuilt weekly.

    py -3 scripts/landing_match.py [--db cil.db] [--match 951373]

Writes web/landing-match.js (window.CIL_MATCH = {...}). Each ball is
[innings, over, ball_in_over, batter, bowler, bat_runs, extra_runs, extra, out]
where extra is "" / "wd" / "nb" / "b" / "lb" / "pen" and out is "" or the dismissed
player's index in `players`.
"""
from __future__ import annotations

import argparse
import json
import os
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTRA = {None: "", "wides": "wd", "noballs": "nb", "byes": "b", "legbyes": "lb", "penalty": "pen"}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=os.path.join(ROOT, "cil.db"))
    ap.add_argument("--match", default="951373")
    ap.add_argument("--out", default=os.path.join(ROOT, "web", "landing-match.js"))
    a = ap.parse_args()

    c = sqlite3.connect(a.db)
    m = c.execute("SELECT match_date, venue, team_a, team_b, winner, league, stage FROM dim_match WHERE match_id=?",
                  (a.match,)).fetchone()
    if not m:
        raise SystemExit(f"match {a.match} not in {a.db}")
    rows = c.execute(
        """SELECT d.innings_no, d.over_no, d.ball_in_over, d.batting_team,
                  b.name, w.name, d.runs_batter, d.runs_extras, d.extra_type, d.wicket_kind, o.name
           FROM fact_delivery d
           JOIN dim_player b ON b.player_id = d.batter_id
           JOIN dim_player w ON w.player_id = d.bowler_id
           LEFT JOIN dim_player o ON o.player_id = d.player_out_id
           WHERE d.match_id = ? ORDER BY d.innings_no, d.over_no, d.ball_in_over""", (a.match,)).fetchall()

    players: list[str] = []
    def pid(name: str) -> int:
        if name not in players:
            players.append(name)
        return players.index(name)

    teams, balls = {}, []
    for inn, ov, bi, team, bat, bowl, rb, rx, xt, wk, out in rows:
        teams[inn] = team
        dismissed = "" if not wk or wk in ("retired hurt", "retired not out") else pid(out)
        balls.append([inn, ov, bi, pid(bat), pid(bowl), rb, rx, EXTRA.get(xt, ""), dismissed])

    body = {
        "id": a.match, "date": m[0], "venue": m[1], "event": m[5], "stage": m[6], "winner": m[4],
        "innings": [teams[k] for k in sorted(teams)], "players": players, "balls": balls,
        "source": "Cricsheet ball-by-ball (ODbL)",
    }
    with open(a.out, "w", encoding="utf-8", newline="\n") as f:
        f.write("window.CIL_MATCH=" + json.dumps(body, separators=(",", ":")) + ";\n")
    print(f"wrote {a.out}: {len(balls)} balls, {len(players)} players")


if __name__ == "__main__":
    main()
