#!/usr/bin/env python3
"""One-off: rebuild the Afghanistan matches Cricsheet withholds, as Cricsheet-format JSON.

Cricsheet removed every match involving Afghanistan's men's team (and the Afghanistan Premier
League) in November 2024. This collects them, newest data up to CUTOFF, into one zip that the
weekly build merges in (scripts/build_all.py --supplement). Any match Cricsheet publishes itself
always wins over the copy here.

Sources, in order of preference:
  1. Cricsheet's own files, from the Internet Archive copy of all_json.zip (March 2023).
  2. Cricsheet's own ODI files kept in a public GitHub mirror (to September 2024).
  3. ESPNcricinfo ball-by-ball commentary, read with the cricdata package
     (https://github.com/arnavbonigala/cricdata) and converted to Cricsheet's format.
     A match is kept only if its deliveries add up to ESPNcricinfo's own innings totals.

Players are given Cricsheet's identifiers through Cricsheet's people register (which lists each
player's ESPNcricinfo id), so they line up with the rest of the data.

    pip install cricdata
    python scripts/build_afghanistan_supplement.py            # writes afghanistan_supplement.zip
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CUTOFF = "2026-12-06"  # last day Cricsheet itself covered when this was built
AFG = 40  # ESPNcricinfo team id
UA = "CricketIntelligenceLab/1.0 (https://github.com/HalcyonVector/Cricket-Intelligence-Lab)"
WAYBACK = "https://web.archive.org/web/20230310104925id_/https://cricsheet.org/downloads/all_json.zip"
MIRROR = "https://raw.githubusercontent.com/Dankhan11/cricketPredictor/main/odis_json/{}.json"
MIRROR_TREE = "https://api.github.com/repos/Dankhan11/cricketPredictor/git/trees/main?recursive=1"
PEOPLE = "https://cricsheet.org/register/people.csv"
PBP = "https://site.web.api.espn.com/apis/site/v2/sports/cricket/8676/playbyplay"
SG = "https://stats.espncricinfo.com/ci/engine/team/{}.html?class={};orderby=default;template=results;type=team;view=results"
FORMATS = {1: ("Test", "test"), 2: ("ODI", "odi"), 3: ("T20", "t20i")}
KIND = {
    "caught": "caught",
    "bowled": "bowled",
    "lbw": "lbw",
    "leg before wicket": "lbw",
    "run out": "run out",
    "stumped": "stumped",
    "hit wicket": "hit wicket",
    "retired hurt": "retired hurt",
    "retired not out": "retired hurt",
    "retired not out (hurt)": "retired hurt",
    "retired hurt (not out)": "retired hurt",
    "retired out": "retired out",
    "obstructing the field": "obstructing the field",
    "handled the ball": "handled the ball",
    "hit the ball twice": "hit the ball twice",
    "timed out": "timed out",
}


def get(url, binary=False, tries=6):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=300) as r:
                b = r.read()
                return b if binary else b.decode("utf-8")
        except Exception:
            if k == tries - 1:
                raise
            time.sleep(3 * (k + 1))


def is_afg(info):
    ev = (info.get("event") or {}).get("name", "") if isinstance(info.get("event"), dict) else ""
    return "Afghanistan" in info.get("teams", []) or "Afghanistan Premier League" in ev


# ---------------------------------------------------------------- ESPNcricinfo
class Cricinfo:
    def __init__(self):
        from cricdata import CricinfoClient

        self.ci = CricinfoClient()
        self.s = self.ci._session

    def _json(self, url, params=None, tries=8):
        """ESPN's feed often answers 502 for a while; keep retrying. A 200 with no commentary
        means the match has no ball-by-ball. Anything else raises, so the match is retried next run."""
        for k in range(tries):
            try:
                r = self.s.get(url, params=params, timeout=30)
                if r.status_code == 200:
                    d = r.json()
                    return d if "commentary" in d else {"commentary": {"items": [], "pageCount": 0}}
                if r.status_code == 404:
                    return {"commentary": {"items": [], "pageCount": 0}}
            except Exception:
                pass
            time.sleep(min(2 * (k + 1), 15))
        raise RuntimeError(f"ESPN kept failing for {params}")

    def match_list(self):
        """Every Afghanistan Test, ODI and T20I from Statsguru: (match id, format class, date)."""
        out = []
        for cls in FORMATS:
            for k in range(5):  # Statsguru sometimes answers 403 for a minute or two
                try:
                    html = self.ci._statsguru._fetch_url(SG.format(AFG, cls))
                    break
                except Exception as e:
                    if k == 4:
                        raise RuntimeError(f"Statsguru kept failing: {e}") from e
                    time.sleep(30 * (k + 1))
            for row in re.findall(r'<tr class="data1">(.*?)</tr>', html, re.S):
                m = re.search(r"/ci/engine/match/(\d+)\.html", row)
                cells = [re.sub("<[^>]+>", "", c).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
                if m and len(cells) >= 2:
                    d = dt.datetime.strptime(cells[-2], "%d %b %Y").date().isoformat()
                    out.append((int(m.group(1)), cls, d, cells[0]))
        return out

    def slugs(self, mid):
        r = self.s.get(f"https://www.espncricinfo.com/ci/engine/match/{mid}.html", allow_redirects=True)
        m = re.search(r"/series/([a-z0-9-]+-\d+)/([a-z0-9-]+-\d+)/", str(r.url))
        if not m:
            raise RuntimeError(f"no slugs for {mid}")
        return m.group(1), m.group(2)

    def info(self, mid):
        for k in range(3):
            try:
                return self.ci.match_info(*self.slugs(mid))
            except Exception:
                time.sleep(2 * (k + 1))
        raise RuntimeError(f"no match info for {mid}")

    def balls(self, mid):
        first = self._json(PBP, {"event": mid, "page": 1})["commentary"]
        items = list(first["items"])
        for p in range(2, first.get("pageCount", 1) + 1):
            items += self._json(PBP, {"event": mid, "page": p})["commentary"]["items"]
        return items


def convert(mid, mi, items, fmt_cls, reg_by_ci, names):
    """ESPNcricinfo match info + commentary items -> a Cricsheet-format match dict (or a reason it failed)."""
    m = mi["match"]
    mt, _ = FORMATS[fmt_cls]
    teams = {t["team"]["id"]: t["team"]["longName"] for t in mi["match"]["teams"]}
    people = {}

    def person(ath):
        cid = str((ath or {}).get("id") or "")
        if not cid:
            return None
        ident, nm = reg_by_ci.get(cid, (None, None))
        if not ident:  # not in Cricsheet's register yet: a stable stand-in id
            ident, nm = f"ci{cid}", ath.get("displayName") or ath.get("name")
        people[nm] = ident
        return nm

    inns, seen = {}, set()
    for it in items:
        if not it.get("over") or not it.get("bowler") or not it.get("batsman"):
            continue
        if it.get("id") is not None:  # the paged feed sometimes repeats a ball across two pages
            if it["id"] in seen:
                continue
            seen.add(it["id"])
        n = (it.get("innings") or {}).get("number") or it.get("period")
        inns.setdefault(n, []).append(it)
    limited = mt != "Test"
    out_inns = []
    for n in sorted(inns):
        if limited and n > 2:  # super overs are left out
            continue
        rows = sorted(inns[n], key=lambda x: (x["over"]["number"], x["over"].get("unique", 0), x.get("sequence", 0)))
        tid = next(
            (
                r.get("team", {}).get("id") or r.get("batsman", {}).get("team", {}).get("id")
                for r in rows
                if r.get("team", {}).get("id") or r.get("batsman", {}).get("team", {}).get("id")
            ),
            None,
        )
        if tid is None:  # no batting side on the balls: it's the side not bowling
            bt = next(
                (
                    r.get("bowler", {}).get("team", {}).get("id")
                    for r in rows
                    if r.get("bowler", {}).get("team", {}).get("id")
                ),
                None,
            )
            tid = next((t for t in teams if bt is not None and int(t) != int(bt)), None)
        if tid is None:
            return None, f"innings {n}: no batting team"
        team_id = int(tid)
        overs, tot, wk = {}, 0, 0
        for it in rows:
            i = it["innings"]
            ex = {
                "wides": i.get("wides", 0),
                "noballs": i.get("noBalls", 0),
                "byes": i.get("byes", 0),
                "legbyes": i.get("legByes", 0),
            }
            ex = {k: v for k, v in ex.items() if v}
            total = int(it.get("scoreValue") if it.get("scoreValue") is not None else i.get("totalRuns", 0))
            extra = sum(ex.values())
            d = {
                "batter": person(it["batsman"]["athlete"]),
                "bowler": person(it["bowler"]["athlete"]),
                "non_striker": person((it.get("otherBatsman") or {}).get("athlete")),
                "runs": {"batter": max(total - extra, 0), "extras": extra, "total": total},
            }
            if not d["batter"] or not d["bowler"]:
                return None, f"innings {n}: a ball has no batter or bowler"
            if ex:
                d["extras"] = ex
            ds = it.get("dismissal") or {}
            if ds.get("dismissal"):
                kind = KIND.get((ds.get("type") or "").lower())
                if not kind:
                    return None, f"unknown dismissal '{ds.get('type')}'"
                fid = ((ds.get("fielder") or {}).get("athlete") or {}).get("id")
                bid = ((ds.get("bowler") or {}).get("athlete") or {}).get("id")
                if kind == "caught" and fid and fid == bid:
                    kind = "caught and bowled"
                w = {"player_out": person((ds.get("batsman") or {}).get("athlete")), "kind": kind}
                if fid and kind in ("caught", "run out", "stumped"):
                    w["fielders"] = [{"name": person(ds["fielder"]["athlete"])}]
                d["wickets"] = [w]
                wk += kind != "retired hurt"  # ESPNcricinfo's innings total doesn't count it as a wicket
            tot += total
            overs.setdefault(it["over"]["number"] - 1, []).append(d)
        last = rows[-1]["innings"]
        if tot != last.get("runs") or wk != last.get("wickets"):
            return (
                None,
                f"innings {n}: deliveries add to {tot}/{wk}, ESPNcricinfo says {last.get('runs')}/{last.get('wickets')}",
            )
        legal = sum(1 for ds in overs.values() for d in ds if not ({"wides", "noballs"} & set(d.get("extras", {}))))
        if limited and legal > (120 if mt == "T20" else 300):
            return None, f"innings {n}: {legal} legal balls"
        out_inns.append(
            {
                "team": teams.get(team_id, (rows[0].get("team") or {}).get("name")),
                "overs": [{"over": o, "deliveries": overs[o]} for o in sorted(overs)],
            }
        )
    if not out_inns:
        return None, "no ball-by-ball"

    title = m.get("title") or ""
    stage = next(
        (
            s
            for s in ("Final", "Semi Final", "Quarter Final", "Eliminator", "Qualifier")
            if s.lower().replace(" ", "") in title.lower().replace("-", "").replace(" ", "")
        ),
        None,
    )
    status = (m.get("statusText") or "").lower()
    outcome = {}
    if m.get("winnerTeamId") and m["winnerTeamId"] in teams:
        outcome["winner"] = teams[m["winnerTeamId"]]
    elif "tied" in status or "tie" in status:
        outcome["result"] = "tie"
    elif "draw" in status:
        outcome["result"] = "draw"
    else:
        outcome["result"] = "no result"
    toss = {}
    if m.get("tossWinnerTeamId") in teams:
        toss = {
            "winner": teams[m["tossWinnerTeamId"]],
            "decision": "bat" if m.get("tossWinnerChoice") == 1 else "field",
        }
    ser = m.get("series") or {}
    ground = m.get("ground") or {}
    d0 = (m.get("startDate") or "")[:10]
    d1 = (m.get("endDate") or d0)[:10]
    dates = [d0] if d0 == d1 or mt != "Test" else [d0, d1]
    info = {
        "balls_per_over": 6,
        "city": (ground.get("town") or {}).get("name"),
        "dates": dates,
        "event": {"name": ser.get("longName") or ser.get("name"), **({"stage": stage} if stage else {})},
        "gender": "male",
        "match_type": mt,
        "outcome": outcome,
        "overs": 20 if mt == "T20" else 50 if mt == "ODI" else None,
        "registry": {"people": people},
        "season": m.get("season"),
        "team_type": "international",
        "teams": [teams[t] for t in teams],
        "toss": toss,
        "venue": ground.get("longName") or ground.get("name"),
    }
    info = {k: v for k, v in info.items() if v is not None}
    meta = {
        "data_version": "1.1.0",
        "created": dt.date.today().isoformat(),
        "revision": 1,
        "source": "ESPNcricinfo ball-by-ball commentary via cricdata, converted by Cricket Intelligence Lab",
    }
    return {"meta": meta, "info": info, "innings": out_inns}, None


def fail(msg):
    print(f"::error::{msg}", flush=True)
    sys.exit(1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "afghanistan_supplement.zip"))
    ap.add_argument("--cache", default=os.path.join(ROOT, ".afg_cache"), help="downloads kept here between runs")
    ap.add_argument("--cutoff", default=CUTOFF, help="last match date to include (YYYY-MM-DD)")
    ap.add_argument("--update", metavar="ZIP", help="start from an existing supplement and only add newer matches")
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    files = {}  # match id -> (json bytes, source)
    since = None
    retry = set()  # matches skipped last time for a reason that may pass now
    if a.update:  # monthly refresh: keep everything already built
        zb = zipfile.ZipFile(a.update)
        for nm in zb.namelist():
            if nm == "skipped.txt":
                for line in zb.read(nm).decode("utf-8").splitlines():
                    mid, _, why = (line.split("\t") + ["", ""])[:3]
                    if mid and not why.startswith("no ball-by-ball"):
                        retry.add(mid)
            elif nm.endswith(".json"):
                raw = zb.read(nm)
                src = (
                    "espncricinfo"
                    if "ESPNcricinfo" in json.loads(raw).get("meta", {}).get("source", "")
                    else "cricsheet"
                )
                files[nm[:-5]] = (raw, src)
        last = max(json.loads(raw)["info"]["dates"][-1] for raw, _ in files.values())
        since = (dt.date.fromisoformat(last) - dt.timedelta(days=45)).isoformat()  # older gaps were tried already
        print(f"  {len(files)} matches already in the supplement (latest {last}); looking for newer ones")

    # 1. Cricsheet's own files from the March 2023 Internet Archive copy
    wb = None if a.update else os.path.join(a.cache, "all_json_2023.zip")
    if wb and not os.path.exists(wb):
        print("downloading the March 2023 Cricsheet archive from the Internet Archive...")
        open(wb, "wb").write(get(WAYBACK, binary=True))
    z = zipfile.ZipFile(wb) if wb else None
    for nm in z.namelist() if z else []:
        if nm.endswith(".json") and not nm.endswith("_info.json"):
            raw = z.read(nm)
            if is_afg(json.loads(raw)["info"]):
                files[nm.rsplit("/", 1)[-1][:-5]] = (raw, "cricsheet-archive")
    if not a.update:
        print(f"  {len(files)} matches from the Cricsheet archive")

    # 2. Cricsheet's own ODI files from the GitHub mirror
    tree = [] if a.update else json.loads(get(MIRROR_TREE))["tree"]
    ids = [p["path"].split("/")[-1][:-5] for p in tree if re.match(r"odis_json/\d+\.json$", p["path"])]
    mirror_n = 0
    for mid in ids:
        if mid in files or int(mid) < 1340000:
            continue
        cp = os.path.join(a.cache, f"mirror_{mid}.json")
        if not os.path.exists(cp):
            open(cp, "wb").write(get(MIRROR.format(mid), binary=True))
        raw = open(cp, "rb").read()
        if is_afg(json.loads(raw)["info"]):
            files[mid] = (raw, "cricsheet-mirror")
            mirror_n += 1
    if not a.update:
        print(f"  {mirror_n} more from the Cricsheet ODI mirror")

    # 3. ESPNcricinfo for every other Afghanistan international up to CUTOFF
    reg = {}
    pc = os.path.join(a.cache, "people.csv")
    if not os.path.exists(pc):  # Cricsheet sits behind Cloudflare: a browser-like request works
        import subprocess

        subprocess.run(["curl", "-fsSL", "-A", "Mozilla/5.0", "-o", pc, PEOPLE], check=True)
    for r in csv.DictReader(open(pc, encoding="utf-8")):
        for k in ("key_cricinfo", "key_cricinfo_2", "key_cricinfo_3"):
            if r.get(k):
                reg.setdefault(r[k], (r["identifier"], r["name"]))
    ci = Cricinfo()
    listed = ci.match_list()
    if len(listed) < 100:  # Afghanistan has played well over 300 internationals: a short list means Statsguru changed
        fail(f"Statsguru listed only {len(listed)} Afghanistan internationals; its page layout may have changed")
    todo = [
        (mid, cls, d, res)
        for mid, cls, d, res in listed
        if str(mid) not in files and d <= a.cutoff and (since is None or d >= since or str(mid) in retry)
    ]
    print(
        f"  {len(todo)} Afghanistan internationals to try from ESPNcricinfo"
        + (f" ({len(retry)} retried from last time)" if retry else ""),
        flush=True,
    )
    # fetch four matches at a time (ESPN's feed is slow and often fails), caching each success
    import threading
    from concurrent.futures import ThreadPoolExecutor, as_completed

    local = threading.local()

    def fetch(row):
        mid = row[0]
        cp = os.path.join(a.cache, f"espn_{mid}.json")
        if os.path.exists(cp):
            return mid, None
        if not hasattr(local, "ci"):
            local.ci = Cricinfo()
        try:
            items = local.ci.balls(mid)  # cheap check first: older matches have none
            mi = local.ci.info(mid) if items else None
        except Exception as e:
            return mid, f"fetch failed: {e}"
        if items:
            json.dump([mi, items], open(cp, "w", encoding="utf-8"), default=str)
            return mid, None
        return mid, "no ball-by-ball on ESPNcricinfo"

    errs = {}
    order = sorted(todo, key=lambda r: r[2], reverse=True)
    with ThreadPoolExecutor(4) as ex:
        futs = [ex.submit(fetch, r) for r in order]
        for k, f in enumerate(as_completed(futs), 1):
            mid, err = f.result()
            if err:
                errs[mid] = err
            if k % 10 == 0:
                print(f"    {k}/{len(todo)} fetched", flush=True)
    done, skipped = 0, []
    for mid, cls, d, _res in order:
        cp = os.path.join(a.cache, f"espn_{mid}.json")
        if mid in errs or not os.path.exists(cp):
            skipped.append((mid, d, errs.get(mid, "not fetched")))
            continue
        mi, items = json.load(open(cp, encoding="utf-8"))
        if not items:
            skipped.append((mid, d, "no ball-by-ball on ESPNcricinfo"))
            continue
        match, why = convert(mid, mi, items, cls, reg, None)
        if not match:
            skipped.append((mid, d, why))
            continue
        files[str(mid)] = (json.dumps(match, ensure_ascii=False).encode("utf-8"), "espncricinfo")
        done += 1
    print(f"  {done} converted from ESPNcricinfo, {len(skipped)} skipped")
    for s in skipped:
        print(f"    skipped {s[0]} ({s[1]}): {s[2]}")
    # Health checks, so a broken source fails the run instead of quietly adding nothing.
    fetch_failed = [s for s in skipped if s[2].startswith(("fetch failed", "not fetched"))]
    unavailable = [s for s in skipped if s[2].startswith("no ball-by-ball")]
    bad_convert = [s for s in skipped if s not in fetch_failed and s not in unavailable]
    if todo and len(fetch_failed) == len(todo):
        fail(f"all {len(todo)} ESPN requests failed; the feed may be down or have moved")
    if len(bad_convert) >= 2 and done == 0:
        fail(f"none of {len(bad_convert)} fetched matches converted; ESPN's feed format may have changed")
    for s in fetch_failed + bad_convert:  # shows as a warning on the run page; retried next month
        print(f"::warning::Afghanistan match {s[0]} ({s[1]}) skipped: {s[2]}")

    with zipfile.ZipFile(a.out, "w", zipfile.ZIP_DEFLATED) as zo:
        for mid, (raw, src) in sorted(files.items()):
            zo.writestr(f"{mid}.json", raw)
        src_n = {}
        for raw, src in files.values():
            src_n[src] = src_n.get(src, 0) + 1
        # skipped matches are remembered so the next monthly run retries them
        zo.writestr("skipped.txt", "".join(f"{m}\t{d}\t{w}\n" for m, d, w in skipped))
        zo.writestr(
            "README.txt",
            f"Afghanistan matches withheld by Cricsheet, rebuilt up to {a.cutoff}.\n"
            f"Sources: {json.dumps(src_n)}\nCricsheet data is under the Open Data Commons Attribution License.\n",
        )
    print(f"wrote {a.out}: {len(files)} matches")
    # the dashboard tags these matches as rebuilt from ESPNcricinfo
    ids = sorted(mid for mid, (raw, src) in files.items() if src == "espncricinfo")
    with open(os.path.join(ROOT, "web", "dashboard", "rebuilt.js"), "w", encoding="utf-8") as fh:
        fh.write(
            "window.CIL_REBUILT=" + json.dumps(ids, separators=(",", ":")) + ";\n"
            f"window.CIL_REBUILT_TO={json.dumps(a.cutoff)};\n"
        )
    print(f"wrote web/dashboard/rebuilt.js: {len(ids)} rebuilt match ids")


if __name__ == "__main__":
    main()
