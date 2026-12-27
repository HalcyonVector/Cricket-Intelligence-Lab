"""Compute all marts from the SQLite store and export per-cohort bundles.

Cohorts:
  * 6 FIXED international cohorts keyed on team_type='international' + format + gender
    (Men's/Women's T20I, ODI, Test). T20I = Cricsheet T20 *and* IT20 internationals.
  * Auto-discovered CLUB league cohorts (IPL, BBL, PSL, County Championship, ...)
    keyed on team_type='club' + canonical league name.

Thresholds:
  * Counting-stat lists & the player table include EVERYONE (>=1 ball). The UI paginates.
  * Only rate-stat leaderboards (avg / SR / economy / etc.) apply a light, format-aware
    floor so 2-ball wonders don't top the charts. Percentiles & archetypes use that set.

Output per cohort:
  * web/data/<key>.json                 (full bundle, also served by the API)
  * web/dashboard/cohorts/<key>.js      (same bundle wrapped for lazy <script> loading)
  * web/dashboard/index.js              (cohort metadata only -> instant boot)
"""

from __future__ import annotations

import json
import os
import sqlite3
import time

from .bundle_files import (
    BOARD_POOL,
    BROWSER_DROP,
    OVERVIEW_BOARDS,
    OVERVIEW_FIELDS,
    OVERVIEW_PCT,
    _awrite,
    home_slice,
    split_bundle,
    split_rest,
)
from .career_profiles import global_profiles
from .cohort_bundle import build_cohort
from .extras import build_extras, innings_log, player_teams, write_extras
from .scopes import FIXED, RPO, _rows, discover_league_cohorts
from .site_files import (
    RIVAL_MIN_BALLS,
    write_career_shards,
    write_detail_shards,
    write_innings,
    write_matchups,
    write_players_index,
    write_rivalries,
)
from .tables import bowling_table, top_spells
from .winprob import train as train_winprob
from .winprob import write as write_winprob

__all__ = [
    "BOARD_POOL",
    "BROWSER_DROP",
    "OVERVIEW_BOARDS",
    "OVERVIEW_FIELDS",
    "OVERVIEW_PCT",
    "bowling_table",
    "build",
    "split_rest",
    "top_spells",
]


def build(db="cil.db", outdir="web/data", jsdir="web/dashboard/cohorts"):
    conn = sqlite3.connect(db)
    conn.execute("PRAGMA temp_store=MEMORY")
    names = {r["player_id"]: r["name"] for r in _rows(conn, "SELECT player_id,name FROM dim_player")}
    os.makedirs(outdir, exist_ok=True)
    os.makedirs(jsdir, exist_ok=True)
    specs = FIXED + discover_league_cohorts(conn)
    index = {"generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "cohorts": []}
    players_ix = {}  # pid -> {cohort key: [runs, wickets]} for global search + "also played in"

    def emit(spec, index_players=True):
        jpath = os.path.join(outdir, f"{spec['key']}.json")
        if os.path.exists(jpath):
            print(f"  {spec['key']}: exists, skip")
            return
        t = time.time()
        b = build_cohort(conn, spec, names)
        if not b or b["meta"]["n_batters"] < 4:
            print(f"  {spec['key']}: too small, skipped")
            return
        if spec.get("fm"):
            b["meta"].update(fm=True, base_key=spec["base_key"])
        bat_team, bowl_team = player_teams(conn)
        for pid, rec in b["players"].items():
            if bat_team.get(pid):
                rec["team"] = bat_team[pid]
        for pid, rec in b["bowlers"].items():
            if bowl_team.get(pid):
                rec["team"] = bowl_team[pid]
        write_matchups(jsdir, spec["key"], b.pop("_matchups_all", []), b["meta"])
        xdir = os.path.join(jsdir, "x")
        os.makedirs(xdir, exist_ok=True)
        ex = build_extras(conn, names, fmt=spec["format"], rpo=RPO.get(spec["format"], 6.0))
        # head-to-head meetings are only needed on a team's page: their own lazy file (player ids
        # still index into the extras file's "p" list)
        vs = {t: d.pop("vs") for t, d in (ex.get("teams") or {}).items() if "vs" in d}
        write_extras(os.path.join(xdir, f"{spec['key']}.js"), spec["key"], ex, _awrite)
        hdir = os.path.join(jsdir, "h")
        os.makedirs(hdir, exist_ok=True)
        _awrite(
            os.path.join(hdir, f"{spec['key']}.js"),
            f"window.__homeLoaded({json.dumps(spec['key'])},"
            f"{json.dumps(home_slice(ex, b['meta'].get('coverage_to')), separators=(',', ':'))});",
        )
        vdir = os.path.join(jsdir, "v")
        os.makedirs(vdir, exist_ok=True)
        _awrite(
            os.path.join(vdir, f"{spec['key']}.js"),
            f"window.__vsLoaded({json.dumps(spec['key'])},{json.dumps(vs, separators=(',', ':'))});",
        )
        write_innings(jsdir, spec["key"], *innings_log(conn))
        if index_players:
            # [runs, wickets, balls faced, outs, innings, balls bowled, runs conceded]
            for pid, pl in b["players"].items():
                players_ix.setdefault(pid, {})[spec["key"]] = [
                    pl.get("runs", 0),
                    0,
                    pl.get("balls", 0),
                    pl.get("outs", 0),
                    pl.get("innings", 0),
                    0,
                    0,
                ]
            for pid, bw in b["bowlers"].items():
                e = players_ix.setdefault(pid, {}).setdefault(spec["key"], [0, 0, 0, 0, 0, 0, 0])
                e[1], e[5], e[6] = bw.get("wickets", 0), bw.get("balls", 0), bw.get("runs", 0)
        payload = json.dumps(b, separators=(",", ":"))
        _awrite(jpath, payload)
        core, detail = split_bundle(b)
        rest = split_rest(core)
        _awrite(
            os.path.join(jsdir, f"{spec['key']}.js"),
            f"window.__cohortLoaded({json.dumps(spec['key'])},{json.dumps(core, separators=(',', ':'))});",
        )
        os.makedirs(os.path.join(jsdir, "r"), exist_ok=True)
        _awrite(
            os.path.join(jsdir, "r", f"{spec['key']}.js"),
            f"window.__restLoaded({json.dumps(spec['key'])},{json.dumps(rest, separators=(',', ':'))});",
        )
        os.makedirs(os.path.join(jsdir, "d"), exist_ok=True)
        _awrite(
            os.path.join(jsdir, "d", f"{spec['key']}.js"),
            f"window.__detailLoaded({json.dumps(spec['key'])},{json.dumps(detail, separators=(',', ':'))});",
        )
        write_detail_shards(jsdir, spec["key"], detail)
        _awrite(os.path.join(outdir, f"{spec['key']}.meta.json"), json.dumps({**b["meta"], "bytes": len(payload)}))
        print(
            f"  {spec['key']}: {b['meta']['n_batters']}bat/{b['meta']['n_bowlers']}bowl "
            f"({b['meta']['n_qual_bat']}q) {b['meta']['matches']}m "
            f"{b['meta']['coverage_from']}..{b['meta']['coverage_to']} {len(payload) // 1024}KB {time.time() - t:.1f}s"
        )

    for spec in specs:
        emit(spec)
        if spec.get("intl"):
            # "Full members only": the same competition built again from matches where both
            # sides are ICC full members, so every board, chart and page in the dashboard can
            # switch to it (<key>__fm files; not listed in the index or the players index).
            emit({**spec, "key": spec["key"] + "__fm", "base_key": spec["key"], "fm": True}, index_players=False)
    # (re)build the index from whatever cohort metas exist, in spec order
    index["cohorts"] = []
    for spec in specs:
        mp = os.path.join(outdir, f"{spec['key']}.meta.json")
        if os.path.exists(mp):
            index["cohorts"].append(json.load(open(mp)))
    _awrite(os.path.join(outdir, "index.json"), json.dumps(index, indent=2))
    _awrite(
        os.path.join(os.path.dirname(jsdir), "index.js"),
        "window.CIL_INDEX=" + json.dumps(index, separators=(",", ":")) + ";",
    )
    write_players_index(os.path.dirname(jsdir), players_ix, names, [c["key"] for c in index["cohorts"]])
    write_winprob(os.path.join(os.path.dirname(jsdir), "winprob.js"), train_winprob(conn), _awrite)
    career, venues = global_profiles(conn)
    write_career_shards(os.path.dirname(jsdir), career, venues)
    print(f"  careers/: {len(career)} batters with career, {len(venues)} with venues")
    print(
        f"  rivals/: {write_rivalries(conn, os.path.dirname(jsdir), names):,} batter-vs-bowler pairs with {RIVAL_MIN_BALLS}+ balls"
    )
    conn.close()
    return index
