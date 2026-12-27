"""Read and write the player extras the dashboard loads, in two parts.

    web/dashboard/playermeta.js       photos only; small, loaded on every visit
    web/dashboard/playerids/<h>.js    ESPNcricinfo IDs, split by the first character of the player
                                      ID; a profile loads only the one file it needs

Scripts work on the merged form: {player id: {"cricinfo_id", "photo", "photo_page", "photo_src"}}.
"""

from __future__ import annotations

import glob
import json
import os

DASH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "dashboard")
PHOTO_FIELDS = ("photo", "photo_page", "photo_src")


def _dump(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False)


def load(dash=DASH):
    """Every known player, merged from both parts."""
    meta = {}
    for f in sorted(glob.glob(os.path.join(dash, "playerids", "*.js"))):
        t = open(f, encoding="utf-8").read()
        ids, _ = json.JSONDecoder().raw_decode(t, t.index("{"))
        for pid, ci in ids.items():
            meta[pid] = {"cricinfo_id": ci}
    path = os.path.join(dash, "playermeta.js")
    if os.path.exists(path):
        t = open(path, encoding="utf-8").read()
        photos, _ = json.JSONDecoder().raw_decode(t, t.index("{"))
        for pid, m in photos.items():
            meta.setdefault(pid, {}).update(m)
    return meta


def save_photos(meta, dash=DASH):
    out = {pid: {k: m[k] for k in PHOTO_FIELDS if m.get(k)} for pid, m in sorted(meta.items()) if m.get("photo")}
    with open(os.path.join(dash, "playermeta.js"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("window.CIL_PLAYERMETA=" + _dump(out) + ";\n")
    return len(out)


def save_ids(meta, dash=DASH):
    parts = {c: {} for c in "0123456789abcdef"}
    for pid, m in sorted(meta.items()):
        if m.get("cricinfo_id"):
            parts[pid[0]][pid] = str(m["cricinfo_id"])
    os.makedirs(os.path.join(dash, "playerids"), exist_ok=True)
    for c, ids in parts.items():
        with open(os.path.join(dash, "playerids", c + ".js"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(f'window.__playerIds("{c}",' + _dump(ids) + ");\n")
    return sum(map(len, parts.values()))
