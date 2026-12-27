"""Folders, cache lifetimes and Cricbuzz addresses used by the live API."""

from __future__ import annotations

import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
# Serverless hosts (Vercel) only allow writes under /tmp
CACHE = os.environ.get("CIL_CACHE_DIR") or (
    "/tmp/cil-cache" if os.environ.get("VERCEL") else os.path.join(ROOT, ".cache")
)
os.makedirs(CACHE, exist_ok=True)

# CDN cache lifetimes (seconds) for API responses. Browsers ignore s-maxage; a CDN in front
# (Vercel's edge) serves repeats without running Python, which keeps free-tier CPU tiny.
API_CDN = {
    "/api/live": 30,
    "/api/match": 20,
    "/api/commentary": 15,
    "/api/facts": 300,
    "/api/schedule": 600,
    "/api/results": 300,
    "/api/player": 86400,
    "/api/photo": 86400,
}


def _cdn_header(path):
    ttl = API_CDN.get(path)
    return f"public, max-age=0, s-maxage={ttl}, stale-while-revalidate={ttl * 4}" if ttl else None


PORT = int(os.environ.get("PORT", "5000"))

CB_LIVE = "https://www.cricbuzz.com/cricket-match/live-scores"
CB_SCHEDULE = "https://www.cricbuzz.com/cricket-schedule/upcoming-series/international"
CB_RESULTS = "https://www.cricbuzz.com/cricket-match/live-scores/recent-matches"
CB_SEARCH = "https://www.cricbuzz.com/search?q={q}"
CB_PROFILE = "https://www.cricbuzz.com/profiles/{cid}/x"
CB_MATCH = "https://www.cricbuzz.com/live-cricket-scores/{mid}"
CB_SCORECARD = "https://www.cricbuzz.com/live-cricket-scorecard/{mid}/{slug}"
CB_SQUADS_URL = "https://www.cricbuzz.com/cricket-match-squads/{mid}/{slug}"
CB_COMMENTARY = "https://www.cricbuzz.com/live-cricket-scores/{mid}/{slug}"
CB_FULLCOMM = "https://www.cricbuzz.com/live-cricket-full-commentary/{mid}/{slug}"
CB_FACTS = "https://www.cricbuzz.com/cricket-match-facts/{mid}/{slug}"
DB = os.path.join(ROOT, "cil.db")  # ball-by-ball SQLite, present after scripts/build_all.py
_BUILD_LOCK = os.path.join(ROOT, ".build.lock")


def _db_ready():
    """True only when cil.db exists and no build is mid-swap (scripts/build_all.py holds .build.lock)."""
    return os.path.isfile(DB) and not os.path.exists(_BUILD_LOCK)


HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
}

LIVE_STATES = {"in progress", "innings break", "toss", "rain", "delay", "lunch", "tea", "stumps", "drinks", "live"}
UPCOMING_STATES = {"preview", "upcoming"}
