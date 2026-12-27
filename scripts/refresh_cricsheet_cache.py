#!/usr/bin/env python3
"""Download Cricsheet's all_json.zip here and store it as the cricsheet-cache release asset.

The weekly build downloads Cricsheet itself, but Cricsheet's host sometimes answers GitHub's
runners with a bot-check page instead of the zip. When that happens the build uses this cached
copy, so run this from a machine Cricsheet serves normally (once a week is plenty), then re-run
the "Build data & deploy site" workflow if it already failed.

Cricsheet data is released under the Open Data Commons Attribution License; the release notes
credit it.

SETUP: pip install requests, and the GitHub CLI (gh) signed in to an account that can push here
RUN  : python scripts/refresh_cricsheet_cache.py
"""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile

URL = "https://cricsheet.org/downloads/all_json.zip"
TAG = "cricsheet-cache"
UA = "Cricket-Intelligence-Lab cache refresh (+https://github.com/HalcyonVector/Cricket-Intelligence-Lab)"
NOTES = (
    "Cricsheet's all_json.zip, mirrored for the weekly build when cricsheet.org refuses GitHub's "
    "runners. Data from Cricsheet (https://cricsheet.org), under the Open Data Commons "
    "Attribution License. Refreshed with scripts/refresh_cricsheet_cache.py."
)


def gh(*args: str, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(["gh", *args], check=check, capture_output=True, text=True)


def main() -> int:
    import requests

    out = os.path.join(tempfile.mkdtemp(prefix="cricsheet-"), "all_json.zip")
    print(f"Downloading {URL} ...")
    with requests.get(URL, headers={"User-Agent": UA}, stream=True, timeout=60) as r:
        r.raise_for_status()
        with open(out, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
    size = os.path.getsize(out)
    with open(out, "rb") as f:
        magic = f.read(2)
    if magic != b"PK" or size < 10_000_000:
        print(f"Cricsheet sent something other than the zip ({size} bytes); nothing uploaded.", file=sys.stderr)
        return 1
    print(f"Got a valid zip ({size / 1e6:.0f} MB).")
    if gh("release", "view", TAG, check=False).returncode != 0:
        gh("release", "create", TAG, "--title", "Cricsheet cache", "--latest=false", "--notes", NOTES)
        print(f"Created the {TAG} release.")
    gh("release", "upload", TAG, out, "--clobber")
    print(f"Uploaded to the {TAG} release. Re-run the weekly workflow if it already failed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
