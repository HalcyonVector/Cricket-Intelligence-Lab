# Scripts

Run everything from the **project root** (the folder with `serve.py`).

## Data
| Script | What it does |
|--------|--------------|
| `fetch_data.py` | Downloads the latest built data (the `data-latest` release, about 25 MB) into `web/dashboard/`. Run this after cloning. |
| `build_all.py` | Rebuilds everything from a Cricsheet zip: `python scripts/build_all.py --zip all_json.zip` (needs `pip install orjson numpy`). |
| `verify_build.py` | Integrity check that `build_all.py` runs at the end. For the full cross-check use `python tests/data_consistency.py`. |

## Extra data not in Cricsheet's ball-by-ball files
These are optional. Without them the dashboard still works; the ICC Rankings tab, country badges, ESPNcricinfo links and some photos just don't appear.

### Afghanistan matches (one-off)
Cricsheet withholds every match involving Afghanistan. `build_afghanistan_supplement.py` rebuilds them into `afghanistan_supplement.zip`: Cricsheet's own files from the Internet Archive (March 2023) and a public mirror of its ODI files, then ESPNcricinfo ball-by-ball commentary (read with [cricdata](https://github.com/arnavbonigala/cricdata)) converted to Cricsheet's format, up to the `CUTOFF` date in the script. A match is kept only if its deliveries add up to ESPNcricinfo's innings totals. Downloads are cached in `.afg_cache/`, so a rerun only fetches what's missing.
```
pip install cricdata
python scripts/build_afghanistan_supplement.py
python scripts/build_all.py --zip all_json.zip --supplement afghanistan_supplement.zip
gh release upload supplement-afghanistan afghanistan_supplement.zip --clobber   # the weekly build downloads it from here
```
The `afghanistan.yml` workflow does this monthly with `--update`, which starts from the current release and only fetches newer matches. The zip also lists the matches it skipped (`skipped.txt`), and the next run retries any that failed for a reason that can pass later, such as a feed error. The run fails, instead of quietly adding nothing, when Statsguru's match list comes back short, every ESPN request fails, or no fetched match converts. Single skipped matches show as warnings on the run page. ESPN's paged feed sometimes repeats a ball across two pages, so repeated balls are dropped before the totals check.

### ESPNcricinfo links
```
pip install requests
python scripts/enrich_players_cricinfo.py
```
Uses Cricsheet's people register (`cricsheet.org/register/people.csv`), keyed on the same player IDs as the match data, so matching is exact. Writes `web/dashboard/playerids/`, 16 small files a profile loads one of.

### Player photos
```
pip install requests
python scripts/build_photo_wikidata.py
```
Adds Wikimedia Commons photos (matched through Wikidata's ESPNcricinfo ID, then the freely licensed lead image of the player's English Wikipedia article) to players without a Cricbuzz headshot, with a credit link on the profile. Run it after `enrich_players_cricinfo.py`, which provides the ESPNcricinfo IDs. `build_player_images.py` and `build_photo_byid.py` build the Cricbuzz headshot map (`playerimg.js`).

### Photos for players nobody else covers
```
python scripts/fetch_photos_cricapi.py
```
Searches CricketData.org for the most-played players who still have no photo and uses its headshot when the name matches exactly one player. Needs a free API key in `.env` (`CRICAPI_KEY=...`, git-ignored); the free plan allows 100 searches a day, so run it once a day. It remembers every lookup in `scripts/cricapi_lookups.json`.

### ICC rankings
icc-cricket.com renders its tables with JavaScript, so this script uses a headless browser:
```
pip install playwright
python -m playwright install chromium
python scripts/fetch_icc_rankings.py            # live
python scripts/fetch_icc_rankings.py --debug    # also saves the rendered HTML of pages that parse empty
```
Covers men's and women's Test/ODI/T20I batting, bowling, all-rounder and team tables, and writes `web/dashboard/rankings.js`. The weekly GitHub Action runs it too; if ICC changes its markup, the run uploads the `--debug` pages as an artifact so the selectors can be updated.

## Live scores
`serve.py` (project root) serves the site locally plus `/api/live`, `/api/schedule`, `/api/results`, `/api/match` and `/api/commentary`, read from Cricbuzz's pages (no API key, no headless browser):
```
pip install requests
python serve.py        # http://127.0.0.1:5000
```
The public site uses the same code as a Vercel serverless function (`api/index.py`).
