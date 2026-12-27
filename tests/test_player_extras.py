"""The player photos and ESPNcricinfo IDs, and the date kept on a ranking table carried over
from an earlier week."""

import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import fetch_icc_rankings as icc
import playermeta


def test_published_player_files_survive_a_save(tmp_path):
    meta = playermeta.load()
    assert len(meta) > 10000 and sum("photo" in m for m in meta.values()) > 500
    playermeta.save_photos(meta, tmp_path)
    playermeta.save_ids(meta, tmp_path)
    assert playermeta.load(tmp_path) == meta


def test_saving_photos_leaves_the_ids_alone(tmp_path):
    playermeta.save_ids({"ab12cd34": {"cricinfo_id": "1"}}, tmp_path)
    meta = playermeta.load(tmp_path)
    meta["ab12cd34"]["photo"] = "https://example.org/x.jpg"
    playermeta.save_photos(meta, tmp_path)
    assert playermeta.load(tmp_path) == {"ab12cd34": {"cricinfo_id": "1", "photo": "https://example.org/x.jpg"}}


def test_carried_over_ranking_keeps_its_own_date(tmp_path, monkeypatch):
    out = tmp_path / "rankings.js"
    table = lambda t: {"title": t, "kind": "player", "rows": [{"rank": 1, "player": "A", "rating": "900"}]}
    titles = [f"Table {i}" for i in range(icc.EXPECTED)]
    read = lambda: json.loads(out.read_text(encoding="utf-8")[len("window.CIL_RANKINGS=") : -1])
    out.write_text(
        "window.CIL_RANKINGS="
        + json.dumps({"generated": "2026-01-05T00:00:00Z", "tables": [table(t) for t in titles]})
        + ";",
        encoding="utf-8",
    )
    monkeypatch.setattr(icc, "OUT", str(out))
    monkeypatch.setattr(sys, "argv", ["fetch_icc_rankings.py"])
    monkeypatch.setattr(icc, "live", lambda debug=False: ([table(t) for t in titles[1:]], [titles[0]]))
    for _ in range(2):  # two weeks in a row: the date must stay the original one
        icc.main()
        got = read()
        dates = {t["title"]: t.get("as_of") for t in got["tables"]}
        assert got["generated"] > "2026-01-05T00:00:00Z"
        assert dates.pop(titles[0]) == "2026-01-05T00:00:00Z" and set(dates.values()) == {None}
