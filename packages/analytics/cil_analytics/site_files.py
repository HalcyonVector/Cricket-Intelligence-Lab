"""Write the matchup, index, innings, rivalry and career files the site loads on demand."""

from __future__ import annotations

import json
import os
from collections import defaultdict

from .bundle_files import _awrite


def write_matchups(jsdir, key, matchups, meta):
    """cohorts/matchups/<key>.js: every batter-vs-bowler pair above the ball floor, compact.

    The main bundle only carries the top 400 pairs; the Matchups view lazy-loads this so
    any pair can be looked up. Rows are [batter_idx, bowler_idx, balls, runs, outs, dominance]
    into the bat/bowl name+id tables, which keeps T20I men's to a few hundred KB gzipped."""
    out = os.path.join(jsdir, "matchups")
    os.makedirs(out, exist_ok=True)
    bi, wi, bat, bowl, rows = {}, {}, [], [], []
    for m in sorted(matchups, key=lambda x: x["balls"], reverse=True):
        if m["batter"] not in bi:
            bi[m["batter"]] = len(bat)
            bat.append([m["batter"], m["batter_name"]])
        if m["bowler"] not in wi:
            wi[m["bowler"]] = len(bowl)
            bowl.append([m["bowler"], m["bowler_name"]])
        rows.append([bi[m["batter"]], wi[m["bowler"]], m["balls"], m["runs"], m["outs"], m["dominance"]])
    body = json.dumps(
        {"min_balls": 18 if meta.get("format") == "test" else 12, "bat": bat, "bowl": bowl, "rows": rows},
        separators=(",", ":"),
    )
    _awrite(os.path.join(out, f"{key}.js"), f"window.__matchupsLoaded({json.dumps(key)},{body});")


def write_players_index(dashdir, players_ix, names, keys):
    """players.js: every player -> the competitions they appear in (runs, wickets, and the balls,
    outs and innings behind them, so profiles can show averages and rates across competitions).

    Lazy-loaded by global search and the "Also played in" strip on profiles. Cohorts are
    referenced by position in `k` to keep it small. Skipped when the build reused cached
    cohorts (players_ix empty) so a partial build never ships a partial index."""
    if not players_ix:
        return
    pos = {k: i for i, k in enumerate(keys)}
    # each row: [competition position, runs, wickets, balls faced, outs, innings, balls bowled, runs conceded]
    p = {
        pid: [
            names.get(pid, pid),
            [[pos[k], *v] for k, v in sorted(cs.items(), key=lambda kv: pos.get(kv[0], 999)) if k in pos],
        ]
        for pid, cs in players_ix.items()
    }
    _awrite(
        os.path.join(dashdir, "players.js"),
        "window.__playersLoaded(" + json.dumps({"k": keys, "p": p}, separators=(",", ":")) + ");",
    )


CAREER_SHARDS = "0123456789abcdef"


def career_shard(pid):
    """Shard key for a player id: first hex char of the Cricsheet id (16 shards)."""
    c = (pid or "0")[0].lower()
    return c if c in CAREER_SHARDS else "0"


def write_detail_shards(jsdir, key, detail):
    """cohorts/d/<key>/<0-f>.js: the detail file split by player id (like careers/), so a single
    profile downloads about 1/16th of it. Views that need every player still load d/<key>.js."""
    out = os.path.join(jsdir, "d", key)
    os.makedirs(out, exist_ok=True)
    parts = {k: {g: {} for g in detail} for k in CAREER_SHARDS}
    for g, recs in detail.items():
        for pid, rec in recs.items():
            parts[career_shard(pid)][g][pid] = rec
    for k, d in parts.items():
        _awrite(
            os.path.join(out, f"{k}.js"),
            f"window.__detailShard({json.dumps(key)},{json.dumps(k)},{json.dumps(d, separators=(',', ':'))});\n",
        )


def write_innings(jsdir, key, bat, bowl):
    """cohorts/f/<key>/<0-f>.js: each player's innings in match order (rolling-form chart), split
    into 16 shards by player id like careers/, so a profile downloads about 1/16th of them."""
    out = os.path.join(jsdir, "f", key)
    os.makedirs(out, exist_ok=True)
    parts = {k: ({}, {}) for k in CAREER_SHARDS}
    for pid, rows in bat.items():
        parts[career_shard(pid)][0][pid] = rows
    for pid, rows in bowl.items():
        parts[career_shard(pid)][1][pid] = rows
    for k, (b, w) in parts.items():
        _awrite(
            os.path.join(out, f"{k}.js"),
            f"window.__inningsLoaded({json.dumps(key)},{json.dumps(k)},"
            f"{json.dumps({'b': b, 'w': w}, separators=(',', ':'))});\n",
        )


RIVAL_MIN_BALLS = 30  # a batter-vs-bowler pair needs this many balls across all competitions


def write_rivalries(conn, dashdir, names):
    """rivals/<0-f>.js: every batter-vs-bowler pair that has met for RIVAL_MIN_BALLS+ balls across
    all competitions, split by competition and season, sharded by the batter's id like careers/.
    rivals/names.js holds the competition labels and every name the shards refer to."""
    BAT = "(d.extra_type IS NULL OR d.extra_type <> 'wides')"
    WKT = (
        "d.wicket_kind IS NOT NULL AND d.wicket_kind NOT IN ('run out','retired hurt','retired out',"
        "'obstructing the field','timed out','handled the ball')"
    )
    rows = conn.execute(f"""SELECT d.batter_id, d.bowler_id, m.team_type, m.format, m.gender, m.league,
            substr(m.match_date,1,4), SUM(CASE WHEN {BAT} THEN 1 ELSE 0 END),
            SUM(CASE WHEN {BAT} THEN d.runs_batter ELSE 0 END),
            SUM(CASE WHEN d.player_out_id = d.batter_id AND {WKT} THEN 1 ELSE 0 END)
        FROM fact_delivery d JOIN dim_match m ON m.match_id = d.match_id
        WHERE d.batter_id IS NOT NULL AND d.bowler_id IS NOT NULL
        GROUP BY d.batter_id, d.bowler_id, m.team_type, m.format, m.gender, m.league, substr(m.match_date,1,4)""").fetchall()
    FMT = {"t20": "T20Is", "odi": "ODIs", "test": "Tests"}
    comps, cix = [], {}

    def comp(tt, fmt, gender, league):
        lab = (
            (("Women's " if gender == "female" else "Men's ") + FMT.get(fmt, (fmt or "").upper()))
            if tt == "international"
            else (league or "Other")
        )
        if lab not in cix:
            cix[lab] = len(comps)
            comps.append(lab)
        return cix[lab]

    pairs, total = defaultdict(list), defaultdict(int)
    for bat, bowl, tt, fmt, gender, league, yr, balls, runs, outs in rows:
        if not balls or not yr or not yr.isdigit():
            continue
        pairs[(bat, bowl)].append([comp(tt, fmt, gender, league), int(yr), balls, runs or 0, outs or 0])
        total[(bat, bowl)] += balls
    out = os.path.join(dashdir, "rivals")
    os.makedirs(out, exist_ok=True)
    parts, used = {k: {} for k in CAREER_SHARDS}, set()
    for (bat, bowl), recs in pairs.items():
        if total[(bat, bowl)] < RIVAL_MIN_BALLS:
            continue
        parts[career_shard(bat)].setdefault(bat, {})[bowl] = sorted(recs, key=lambda r: (r[1], r[0]))
        used.update((bat, bowl))
    for k, d in parts.items():
        _awrite(
            os.path.join(out, f"{k}.js"),
            f"window.__rivalsLoaded({json.dumps(k)},{json.dumps(d, separators=(',', ':'))});\n",
        )
    _awrite(
        os.path.join(out, "names.js"),
        "window.__rivalNames("
        + json.dumps({"c": comps, "n": {pid: names.get(pid, pid) for pid in sorted(used)}}, separators=(",", ":"))
        + ");\n",
    )
    return sum(len(v) for d in parts.values() for v in d.values())


def write_career_shards(dashdir, career, venues):
    """Write careers/<0-f>.js so a profile downloads ~1/16th of the career data.

    Each shard calls window.__careerShard(key, {c: {pid: years}, v: {pid: venues}})."""
    out = os.path.join(dashdir, "careers")
    os.makedirs(out, exist_ok=True)
    parts = {k: ({}, {}) for k in CAREER_SHARDS}
    for pid, yrs in career.items():
        parts[career_shard(pid)][0][pid] = yrs
    for pid, vs in venues.items():
        parts[career_shard(pid)][1][pid] = vs
    for k, (c, v) in parts.items():
        body = json.dumps({"c": c, "v": v}, separators=(",", ":"))
        _awrite(os.path.join(out, f"{k}.js"), f"window.__careerShard({json.dumps(k)},{body});\n")
    old = os.path.join(dashdir, "careers.js")  # pre-shard monolith
    if os.path.exists(old):
        os.remove(old)
