"""Cut a cohort bundle into the small files the browser loads."""

from __future__ import annotations

import os
import re


def _awrite(path, data):
    """Atomic write: temp file + fsync + os.replace, so a reader never sees a half-written file."""
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


# Profile-only fields: moved out of the first-load bundle into cohorts/d/<key>.js, which
# the dashboard fetches in the background (Overview paints from the core file alone).
DETAIL_FIELDS = {"players": ("phases", "similar", "context", "venues"), "bowlers": ("similar", "context")}
# Each batter's matchups were also shipped in the detail file, but every view that shows them loads
# the full cohorts/matchups/<key>.js and replaces them, so they're dropped from the browser files.
BROWSER_DROP = {"players": ("matchups",)}


# The fields the Overview reads (found by recording every field access while it renders, over
# many discovery shuffles and several competitions). Everything else in the core bundle moves to
# cohorts/r/<key>.js, which the browser merges in before any other view draws, and in the
# background once the Overview has painted. Keep these lists in step with homeView / discoveries.
OVERVIEW_FIELDS = {
    "players": (
        "archetype",
        "avg",
        "balls",
        "boundary_dep",
        "collapse_avg",
        "collapse_balls",
        "collapse_sr",
        "dot_pct",
        "fifties",
        "highest",
        "hundreds",
        "innings",
        "n_partners",
        "name",
        "pct",
        "pressure_balls",
        "qualified",
        "runs",
        "sixes",
        "sr",
        "team",
        "top_partner",
        "top_partner_share",
    ),
    "bowlers": (
        "archetype",
        "balls",
        "bowl_avg",
        "bowl_sr",
        "dot_pct",
        "economy",
        "name",
        "phase_share",
        "phases",
        "qualified",
        "team",
        "wickets",
    ),
}
# The Overview also ranks players by these (Trending research, Explore by trait, discoveries).
# _board() in web/dashboard/js/ ranks only the BOARD_POOL biggest run-scorers or wicket-takers that have
# the stat, so the core carries each value for those players alone. {field: field that must be > 0}
# tests/test_pipeline_smoke.py checks this list against the boards the JavaScript asks for.
OVERVIEW_BOARDS = {
    "players": {
        "clutch_index": None,
        "collapse_resist": "collapse_balls",
        "pressure_sr": None,
        "accel_index": None,
        "win_sr_ratio": None,
        "partner_dep": None,
        "era_index": None,
        "strike_rot": None,
        "conversion": None,
        "boundary_pct": None,
        "consistency": None,
    },
    "bowlers": {"era_index": None, "bnd_pct": None},
}
BOARD_POOL = 160
REST_TOP = ("bowl_outliers",)
# Of each batter's percentiles the Overview reads only these two (discovery cards, archetype
# galaxy); the full set goes in the rest file and replaces the short one when it merges.
OVERVIEW_PCT = ("avg", "sr")
# Of the batting outlier sets the Overview draws only this one; the others move to the rest file.
OVERVIEW_OUTLIERS = ("avg_vs_sr",)


def board_pool(recs, field, need, volume):
    """Ids of the players _board() ranks for a field, including any tied at the cut-off."""
    pool = [
        (rec.get(volume) or 0, pid)
        for pid, rec in recs.items()
        if rec.get("qualified")
        and rec.get(field) is not None
        and (not need or (rec.get(need) or 0) > 0)
        and not re.fullmatch(r"[0-9a-f]{6,}", (rec.get("name") or "").strip(), re.I)
    ]
    if len(pool) <= BOARD_POOL:
        return {pid for _, pid in pool}
    cut = sorted((v for v, _ in pool), reverse=True)[BOARD_POOL - 1]
    return {pid for v, pid in pool if v >= cut}


def split_rest(core):
    """Move the fields the Overview doesn't read out of the core bundle. Returns the rest file's
    payload: {players: {pid: {...}}, bowlers: {pid: {...}}, bowl_outliers: {...}}. Merging it back
    gives the core bundle exactly as before (tests/data_consistency.py checks this)."""
    rest = {}
    for group, keep in OVERVIEW_FIELDS.items():
        slim, extra = {}, {}
        recs = core.get(group) or {}
        volume = "wickets" if group == "bowlers" else "runs"
        boards = {f: board_pool(recs, f, need, volume) for f, need in OVERVIEW_BOARDS[group].items()}
        for pid, rec in recs.items():
            slim[pid] = {k: v for k, v in rec.items() if k in keep or pid in boards.get(k, ())}
            r = {k: v for k, v in rec.items() if k not in slim[pid]}
            if "pct" in keep and isinstance(rec.get("pct"), dict) and set(rec["pct"]) - set(OVERVIEW_PCT):
                slim[pid]["pct"] = {k: v for k, v in rec["pct"].items() if k in OVERVIEW_PCT}
                r["pct"] = rec["pct"]  # the full set; overwrites the short one on merge
            if r:
                extra[pid] = r
        core[group], rest[group] = slim, extra
    for k in REST_TOP:
        if k in core:
            rest[k] = core.pop(k)
    outl = core.get("outliers") or {}
    moved = {k: outl.pop(k) for k in list(outl) if k not in OVERVIEW_OUTLIERS}
    if moved:
        rest["outliers"] = moved  # merged into core["outliers"] by the browser
    core["rest"] = 1  # tells the browser to fetch cohorts/r/<key>.js before other views
    return rest


def home_slice(ex, coverage_to):
    """The small part of the extras file the Overview reads: season totals for the glance strip,
    the last 30 days, the names those rows point at, and who was active in the last two seasons
    (for the milestone watch). Written to cohorts/h/<key>.js so the Overview can skip the full
    extras file; the browser loads that one in the background."""
    wk = ex.get("week") or {}
    used = {r[0] for r in (wk.get("innings") or []) + (wk.get("spells") or [])}
    years = [r[1] for r in (ex.get("yb") or []) + (ex.get("yw") or [])]
    last = int(str(coverage_to)[:4]) if str(coverage_to or "")[:4].isdigit() else max(years or [0])
    act = lambda rows: sorted({ex["p"][r[0]][0] for r in rows if r[1] >= last - 1})
    return {
        "trend": ex.get("trend"),
        "trend_cols": ex.get("trend_cols"),
        "week": ex.get("week"),
        "p": {i: ex["p"][i] for i in sorted(used)},
        "ab": act(ex.get("yb") or []),
        "aw": act(ex.get("yw") or []),
    }


def split_bundle(b):
    """Return (core, detail): core is the bundle minus DETAIL_FIELDS, detail holds them by player id."""
    core, detail = dict(b), {}
    for group, fields in DETAIL_FIELDS.items():
        slim, extra = {}, {}
        drop = BROWSER_DROP.get(group, ())
        for pid, rec in (b.get(group) or {}).items():
            slim[pid] = {k: v for k, v in rec.items() if k not in fields and k not in drop}
            d = {k: rec[k] for k in fields if k in rec}
            if d:
                extra[pid] = d
        core[group], detail[group] = slim, extra
    compact_core(core)
    return core, detail


def compact_core(core):
    """Smaller browser file: record rows and outlier points drop the player name (the browser
    looks it up in players/bowlers) and become arrays. the dashboard's __cohortLoaded expands them
    back to {pid, name, value} and {pid, name, x, y, z, flag}."""
    core["records"] = {k: [[r["pid"], r["value"]] for r in rows] for k, rows in (core.get("records") or {}).items()}
    for grp in ("outliers", "bowl_outliers"):
        out = {}
        for k, o in (core.get(grp) or {}).items():
            o = dict(o)
            o["points"] = [[p["pid"], p["x"], p["y"], p["z"], 1 if p["flag"] else 0] for p in o.get("points", [])]
            out[k] = o
        core[grp] = out
    core["compact"] = 1
