# Cricket Intelligence Lab: Ball-by-Ball Analysis of 49 Competitions

How good is a player really, once you account for who they played, when and in which phase of the innings? This project answers that from the ball-by-ball record: 23,000+ matches and 11.7 million deliveries across 49 men's and women's competitions (Tests, ODIs, T20Is and the major T20 leagues). Every delivery from [Cricsheet](https://cricsheet.org)'s open data is loaded into SQLite, cleaned, and turned into per-competition rankings, percentiles, phase and situation splits, batter-versus-bowler matchups, era-adjusted indices and win-probability models. A browser dashboard is the way to explore the results.

Built with Python, SQLite, NumPy and a plain HTML/JavaScript dashboard, rebuilt weekly by GitHub Actions from Cricsheet's open data.

> **What it's for:** look up any player and see where they rank within their competition and why, compare up to four side by side, find which bowlers have the best record against a given batter, and see how scoring, the toss and chasing have changed over time.

**Live demo:** [cricket-intelligence-lab.vercel.app](https://cricket-intelligence-lab.vercel.app/)

![Landing page: a 3D floodlit pitch at dusk seen from above the ground, under the headline "Every ball, counted" and the line "Stats for every batter and bowler from 23,943 matches"](docs/screenshots/landing.png)

![Dashboard overview for the Indian Premier League in the pink-dusk theme: a discovery naming CH Gayle the biggest six-hitter, then 1,243 matches, 401,738 runs, 15,779 sixes and 14,705 wickets, the last 30 days and the milestone watch](docs/screenshots/dashboard.png)

---

## Disclaimer

This is a personal learning project, not an official statistics source. Figures come from Cricsheet's ball-by-ball archive, plus Afghanistan's matches that Cricsheet withholds, rebuilt from archived Cricsheet files and ESPNcricinfo's commentary. Career totals can still be lower than official records (see Honest Limitations). Win probabilities are simple statistical models for exploration, not betting or selection advice. Player photos come from Cricbuzz's CDN (display only) and Wikimedia Commons (credited per file).

---

## Findings

From the data, using complete seasons up to 2025:

- **IPL scoring jumped in 2023.** The average first-innings total was **162.6** from 2008 to 2022 and **187.8** from 2023 to 2025. Totals of 200 or more went from **10%** of first innings (96 of 946) to **38%** (82 of 215). The jump lines up with the Impact Player rule, which lets teams bat deeper, and the run rate has kept rising since (8.05 an over in 2021, 9.64 in 2025).
- **IPL sixes have doubled.** **8.8** a match in 2011, **17.6** in 2025 and **19.3** in the 2026 season. The Caribbean Premier League went from **10.0** in 2013 to **17.1** in 2025. Men's T20Is moved less, from **8.1** in 2011 to **10.7** in 2025, while the mix of teams playing them changed a lot (see below). In the women's game the Big Bash went from **2.2** a match in 2016 to **6.1** in 2026, and the Women's Premier League is at **8.4**. Every season with 15 or more matches counts.
- **The IPL's jump came first in the powerplay.** From 2008 to 2022 teams scored **7.67** an over in the powerplay, **7.77** in the middle overs and **10.10** at the death. From 2023 to 2025 that became **9.26**, **8.87** and **11.16**: the powerplay gained the most (+1.59 an over), more than the death overs (+1.05).
- **Chasing stopped being the safe choice in the IPL.** Chasing sides won **55.3%** of decided matches before 2023 (515 of 932) and **49.5%** since (106 of 214). Bigger first-innings totals took away most of the old advantage.
- **Team ratings predict internationals, not the IPL.** With an Elo rating for every team, the higher-rated side won **64%** of decided men's T20Is (3,188 matches between established teams), **63%** of ODIs (2,816) and **64%** of Tests (686). In the IPL it won **51%** (1,112), barely better than a coin toss: auctions reshuffle squads every year, so last season's results say little about this one.
- **The toss barely matters.** Across every decided match in the data, the toss winner won **50.8%** of T20s (14,763 matches), **49.5%** of ODIs (5,258) and **52.5%** of Tests (2,154).
- **Most men's T20Is are no longer between the top teams.** Before 2019, **58%** of men's T20Is were between two ICC full members (535 of 927). After the ICC gave every member T20I status, that fell to **23%** (733 of 3,148). Raw leaderboards fill up with figures built against associate nations, which is why the dashboard has a "full members only" switch that rebuilds every view from full-member matches only.
- **A small counting rule moved career totals.** The first version counted a batter's balls the way a bowler's are counted, leaving out no-balls. Batters do get the runs and the ball off a no-ball, so their totals were too low. With that fixed, Alastair Cook's Test runs in the data are **12,472**, matching his official total, and a 650,000-check audit now guards every weekly build.
- **Byes were being charged to bowlers.** Bowling averages first counted every run scored off a bowler's deliveries, including byes and leg-byes, which cricket does not hold against them. That made Test averages more than a run too high. With it fixed, Stuart Broad's **604** Test wickets come at **27.68** (29.10 before) and Mitchell Starc's first **460** at **25.97** (27.34 before), both matching their official averages, and Broad's 2015 Trent Bridge spell reads 8 for 15 again instead of 8 for 26.
- **Afghanistan was missing from its own record.** Cricsheet stopped publishing Afghanistan's matches, so the team's numbers stopped growing. Restoring **389** matches (292 from Cricsheet's archived files, 97 rebuilt ball by ball from ESPNcricinfo and checked against the published totals) puts Afghanistan at **175** men's T20Is with **107** wins, and Rashid Khan at **204** T20I wickets.
- **Venue splits needed a competition filter.** A player's "by venue" table first mixed every competition they'd played, which made Rohit Sharma's T20I record at Wankhede include his IPL games there. Venue splits are now per competition.

---

## Features

### Players

- **Batter and bowler profiles:** headed by a card in the player's team colours, then percentiles within the competition, archetypes, phase splits (powerplay, middle, death), situation splits, by-venue records and the most similar players.
- **Form by season:** runs, average or strike rate (wickets, economy or strike rate for bowlers) per season, for one competition or all of them.
- **Rolling form:** average, strike rate or runs per innings over the last 10 innings at every point of a career (economy, wickets per innings or average for bowlers), against the career line, so slumps and hot streaks stand out.
- **Where they stand:** each key stat drawn against every rated player in the competition, so "96th percentile" shows how far ahead that really is.
- **Archetypes:** batters are tagged as one of five scoring styles; bowlers as Strike bowler, Holder, Powerplay specialist, Death specialist or Workhorse.
- **Across competitions:** one table with the player's innings, runs, average, strike rate, wickets, economy and bowling average in every competition they appear in, internationals first, each one click away.

### Analysis

- **Season review:** pick a season to see the champion (the final's winner, or for internationals the World Cup, Champions Trophy, World Test Championship or Asia Cup winner), the knockout path to the final, the top 10 run-scorers and wicket-takers, leaders for average, strike rate, fifty-plus scores, fours, economy, bowling strike rate and dot balls, the highest and lowest totals, the biggest wins and closest finishes, every hundred and five-wicket haul, and a results table. Seasons are calendar years.
- **Rivalries:** one batter against one bowler across every competition they have met in, internationals and leagues together: runs, dismissals, strike rate, a season-by-season chart, a split by competition and the batter's most-faced bowlers. Covers every pair with 30+ balls (about 93,000).
- **Trends:** how a whole competition has changed season by season: run rate overall and by phase, average first-innings total, boundary and dot-ball share, runs per wicket, and how often the side batting second and the toss winner won.
- **Time window:** all time, the last two seasons or since 2015. Leaderboards, records, percentiles, archetypes and profiles are recomputed for the window.
- **Full members only** (international competitions): every view switches to a version of the data built only from matches between the 12 ICC full members.
- **Matchups:** any batter against any bowler with at least 12 balls between them (18 in Tests): runs, dismissals, strike rate and a dominance score.
- **Who should bowl to...:** pick a batter and a phase and get the bowlers with the best record against them.
- **Records, outliers, a research scatter plot of any stat against another, a similarity network and a four-player comparison.**

### Teams, grounds and matches

- **Team ratings:** an Elo rating for every team, with the top six charted season by season, a current table with the change over the last year, and how often the higher-rated side has won.
- **Team pages:** rating history, win % by year, top run-scorers and wicket-takers, and a head-to-head against every opponent: the record, the leading players on both sides in that matchup, and every meeting with its scores.
- **Venue pages:** first-innings average by year, toss effect, top performers and recent matches.
- **Match pages:** the latest 40 matches per competition with run progression, runs per over, batting and bowling summaries, each side's rating before the match, a win-probability line, and the projected total after every over for both innings.
- **Live scores:** live scores, fixtures and ball-by-ball commentary from Cricbuzz, with a live win chance, a projected first-innings total and the chasing side's pace on T20 and ODI scorecards. Live commentary shows the recent overs as ball-by-ball chips (4s, 6s and wickets marked).

### Exploring the data

- A landing page that opens on a 3D floodlit pitch at dusk: scrolling bowls a pink ball down the pitch into middle stump, then counts the batters bowled that season. Below the ground scoreboard, four graphics in the style of a cricket broadcast build as you scroll: average runs and wickets in each of the 20 overs set against the same competition five seasons earlier, how often the side batting second won for each size of target, the season's leading run scorers, wicket takers and six-hitters as name cards, and the points table replayed one result at a time. A picker on the board switches every graphic between the latest IPL, men's and women's T20 World Cups, PSL, CPL, T20 Blast, MLC, SA20 and WPL seasons.
- Search across all competitions (Ctrl/Cmd-K), with each player's team, runs and wickets so namesakes are easy to tell apart, a shareable URL for every view, and a "?" explanation next to each advanced metric.
- Notes on every page that explain what Cricsheet's data doesn't cover.
- Works offline, installs as an app and has a bottom tab bar on phones.

---

## Data Source

| Source | What it provides | Licence |
|--------|------------------|---------|
| [Cricsheet](https://cricsheet.org) match files (`all_json.zip`) | Every delivery of every covered match: batter, bowler, runs, extras, wickets, teams, venue, toss and result | ODC-By |
| [Cricsheet people register](https://cricsheet.org/register/) | Player IDs mapped to ESPNcricinfo IDs, for countries, links and the Afghanistan matches below | ODC-By |
| [Wikidata](https://www.wikidata.org) and English Wikipedia | Freely licensed player photos, matched on ESPNcricinfo ID | Per file (Wikimedia Commons) |
| Afghanistan supplement (`scripts/build_afghanistan_supplement.py`) | 390 Afghanistan matches Cricsheet withholds, to 6 Dec 2026: 292 from archived Cricsheet files (Internet Archive copy, March 2023, and a public mirror of its ODI files), 98 rebuilt from ESPNcricinfo ball-by-ball commentary via [cricdata](https://github.com/arnavbonigala/cricdata) | Cricsheet files ODC-By; ESPNcricinfo data for non-commercial analysis |
| ICC rankings pages | Current men's and women's player and team rankings | Display only |
| Cricbuzz | Live scores, fixtures, commentary and headshots | Display only |

### Cleaning and method

- **Loading:** each match file is streamed into SQLite as one row per delivery, with the phase (powerplay, middle, death), the chase state (target, runs required, balls left) and the result attached to each ball.
- **Batting** counts every delivery except wides, so runs and balls off no-balls count. **Bowling balls** exclude wides and no-balls. **Runs conceded** are runs off the bat plus wides and no-balls; byes, leg-byes and penalty runs count for the team but not against the bowler.
- **Qualifiers:** counting stats include everyone. Rate stats, percentiles and archetypes need a format-aware minimum (60 balls in T20, 150/120 in ODIs, 300 in Tests), and outlier flags need three times that.
- **Era-adjusted index:** a batter's runs against what an average batter would have scored on the same balls in the same seasons (100 = par).
- **Dominance:** a batter-versus-bowler score from 0 to 1 combining scoring rate and dismissal rate, shrunk toward 0.5 for small samples.
- **Win probability:** two logistic models per format and gender (first innings: runs, balls, wickets; chase: runs needed, balls left, wickets), fitted on every end-of-over state. Held-out Brier scores are about 0.21 (first innings) and 0.12 (chase).
- **Projected total:** runs so far plus the average runs still to come from the same overs completed and wickets lost, across every completed first innings in that format, then scaled by how much the competition has outscored that average over its last three seasons (1.18 for the IPL, 0.95 for men's T20Is). On held-out matches from the last two seasons it is typically 18 runs out at the halfway mark of a men's T20 (19 without the scaling; for the IPL alone, 15 instead of 22) and 33 in a men's ODI.
- **Team ratings (Elo):** every team starts at 1500; after each match both move by 32 x (result - expected), where a win is 1, a tie or draw 0.5 and the expected score is 1 / (1 + 10^((opponent - team) / 400)). Renamed franchises (Delhi Daredevils to Delhi Capitals, for example) keep one rating.
- **Afghanistan supplement:** a one-off rebuild of the matches Cricsheet withholds. ESPNcricinfo commentary is converted to Cricsheet's format, players are matched to Cricsheet IDs through its people register (which lists ESPNcricinfo IDs), and a match is kept only if its deliveries add up to ESPNcricinfo's own innings totals (43 of 141 tried failed this or had no ball-by-ball). The weekly build merges it in, and any match Cricsheet publishes itself replaces the rebuilt copy.
- **Time window:** rebuilt in the browser from per-season totals. Advanced metrics and similarity stay all-time.

---

## Tech Stack

| Layer | Technology | Details |
|-------|-----------|---------|
| **Ingest** | Python, orjson | Streams Cricsheet's zip into SQLite one delivery at a time |
| **Storage** | SQLite | About 11.7 million delivery rows plus match and player tables |
| **Analytics** | Python, NumPy | Percentiles, splits, matchups, similarity, era indices, win-probability models |
| **Dashboard** | Plain HTML, CSS and JavaScript, three.js | No framework or build step; hand-drawn SVG charts; three.js draws the landing page's 3D pitch |
| **Live scores** | Python serverless function | `serve.py`'s API, run on Vercel |
| **Automation** | GitHub Actions | Weekly rebuild, data audit, tests and deploy |
| **Hosting** | GitHub Pages behind Vercel | Static site built to GitHub Pages and served at the Vercel address; data published as a GitHub release |

---

## Prerequisites

- **Python 3.11+:** [download here](https://www.python.org/downloads/)
- To rebuild the data: `pip install orjson numpy` and about 2 GB of free disk space.

No API keys or accounts are needed.

---

## Quick Start

```bash
git clone https://github.com/HalcyonVector/Cricket-Intelligence-Lab.git
cd Cricket-Intelligence-Lab
python scripts/fetch_data.py   # downloads the latest built data (about 25 MB)
python serve.py                # http://127.0.0.1:5000
```

The built data isn't committed to git. The weekly build publishes it as the [`data-latest` release](https://github.com/HalcyonVector/Cricket-Intelligence-Lab/releases/tag/data-latest) and `fetch_data.py` pulls it into `web/dashboard/`. You can also open `web/dashboard/index.html` directly; everything except live scores works.

### Rebuild the data yourself

```bash
pip install orjson numpy
# download all_json.zip from https://cricsheet.org/downloads/ into the project root
python scripts/build_all.py --zip all_json.zip
```

This loads every match into SQLite (`cil.db`), recomputes all the analysis, writes the data files and runs the integrity check.

### Other scripts

| Task | Command |
|------|---------|
| Run locally with live scores | `python serve.py` (set `PORT` to change from 5000) |
| ICC rankings | `python scripts/fetch_icc_rankings.py` (needs Playwright) |
| Player countries and links | `python scripts/enrich_players_cricinfo.py` |
| Player photos | `python scripts/build_photo_wikidata.py` (after the step above) |
| Afghanistan supplement | `python scripts/build_afghanistan_supplement.py` (needs `pip install cricdata`), then `python scripts/build_all.py --zip all_json.zip --supplement afghanistan_supplement.zip` |

If the dashboard says "No data found", run `python scripts/fetch_data.py` first.

---

## Project Structure

```
Cricket-Intelligence-Lab/
├── serve.py                       # Local server: static site + live-scores API
├── live/                          # Fetches and reads live scores, schedules and scorecards
├── requirements.txt               # Runtime deps for serve.py and the Vercel API
├── packages/
│   ├── etl/cil_etl/               # Cricsheet zip -> SQLite (ingest_zip.py, parse.py, store.py)
│   └── analytics/cil_analytics/
│       ├── pipeline.py            # Runs the analysis and writes the data files
│       ├── scopes.py, tables.py, cohort_bundle.py, career_profiles.py   # Per-competition tables, matchups, careers
│       ├── bundle_files.py, site_files.py   # The files the site loads
│       ├── extras.py, seasons.py, trends.py, team_history.py, scope_tables.py   # Per-season stats, venue/team/match detail, latest 30 days
│       └── winprob.py             # Win-probability models (T20/ODI, men/women)
├── scripts/
│   ├── build_all.py               # One command: zip -> SQLite -> data files -> verify
│   ├── verify_build.py            # Post-build integrity check
│   ├── fetch_data.py              # Download the latest built data
│   ├── fetch_icc_rankings.py      # ICC rankings (Playwright)
│   ├── enrich_players_cricinfo.py # ESPNcricinfo links -> playerids/
│   ├── build_photo_wikidata.py    # Wikimedia Commons photos -> playermeta.js
│   ├── landing_data.py            # Latest season per competition: runs per over, chases, leaders, results, team table -> web/dashboard/landing/
│   └── build_player_images.py, build_photo_byid.py   # Cricbuzz photo maps
├── web/
│   ├── landing.html, landing.js, css/   # Landing page: the scoreboard and the four season graphics
│   ├── landing-3d.js              # Landing page: the 3D pitch and the delivery, scrubbed by scroll
│   ├── og.png, favicon.svg, shots/
│   └── dashboard/
│       ├── index.html             # The dashboard page
│       ├── css/                   # Its styles
│       ├── js/                    # Its main scripts: views, tables and charts
│       ├── js/features/           # Time window, Bowl to, venue/team/match pages, search, glossary
│       ├── sw.js, manifest.webmanifest, config.js
│       ├── playermeta.js, playerimg.js, playerids/
│       ├── landing/               # The landing page's data: index.js and one file per competition
│       └── (generated, not in git) index.js, rankings.js, players.js, winprob.js,
│           cohorts/<key>.js, cohorts/<key>__fm.js (full members), d/, matchups/, x/, f/ (innings), careers/, rivals/
├── api/, vercel.json, vercel/     # Vercel: live-scores API (wraps serve.py) and the pass-through to GitHub Pages
├── tests/                         # Unit + pipeline tests, data_consistency.py, browser/smoke.py
└── docs/                          # Screenshots, ADR and the original design spec
```

---

## Architecture

```
all_json.zip ─► build_all.py ─► cil.db (SQLite) ─► pipeline.py + extras.py + winprob.py
   ─► data files per competition (+ full-members versions) ─► verify_build.py ─► data_consistency.py
   ─► data-latest release ─► GitHub Pages ─► dashboard in the browser
                                                   ▲
                    Cricbuzz ─► Vercel function ───┘ (live scores only)
```

| Piece | Where | Notes |
|-------|-------|-------|
| Dashboard and landing page | GitHub Pages, served through Vercel | Pages hosts the built files; `vercel.json` passes every non-API request at `cricket-intelligence-lab.vercel.app` through to them, so one address serves the site and the API |
| Weekly data build | GitHub Actions (`site.yml`) | Mondays 05:00 UTC: Cricsheet, data files, ICC rankings, audit, release, deploy |
| Afghanistan matches | GitHub Actions (`afghanistan.yml`) | 2nd of each month: adds new Afghanistan matches to the supplement release, then rebuilds the site |
| Code deploys | GitHub Actions (`site.yml`) | A push touching `web/` redeploys with the latest data, without a rebuild |
| Live scores API | Vercel (`api/index.py`) | Runs `serve.py`'s `/api/*`, CDN-cached (live 30 s, schedule 10 min) |

The heavy work happens once a week in the build. Each competition gets a small core file loaded on first view, holding only the fields the Overview reads; the rest of each player's numbers follow in a second file, fetched in the background once the Overview has painted or before any other view draws. The Overview also reads a small slice of the extras file (season totals, the last 30 days, who played recently: about 18 KB compressed for men's T20Is instead of about 500 KB), and the full extras file follows in the background. Then come profile detail, matchups, extras (seasons, venues, teams, matches, trends) and innings files loaded only when a page needs them. The profile detail and innings files are also split into 16 parts by player, so a single profile downloads about a sixteenth of them (about 2 MB compressed for a men's T20I profile instead of about 3.7 MB). Views that compare every player still load the whole detail file.

If the weekly build fails, the site keeps serving the last good data, the footer's "data updated" date turns red after 10 days, and the workflow opens a GitHub issue (closed again by the next successful build). The browser only re-ranks for a time window and does the win-probability maths.

To host your own copy: set **Settings > Pages > Source** to GitHub Actions, run **Build data & deploy site** with "Rebuild data" ticked, then (optionally) import the repo into Vercel and set the repository variable `LIVE_API_URL` to its URL.

---

## Testing and Validation

```bash
pip install pytest numpy orjson && python -m pytest -q tests
python tests/data_consistency.py
pip install playwright && python -m playwright install chromium && python tests/browser/smoke.py
```

- **Pipeline tests:** run a synthetic Cricsheet zip through ingest and the full build, then check every output file, including the full-members versions.
- **Data audit (about 650,000 checks across 49 competitions and their full-members versions):** season totals add up to career totals, phase balls never exceed total balls, matchup players exist, record holders match the leaderboards, venue runs never exceed competition runs, full-members figures never exceed all-match figures, season trends add up to the competition, every player's innings log adds up to their totals, and every rivalry pair is complete and consistent. The weekly build won't publish if any check fails.
- **Browser test:** opens 39 pages in headless Chromium against the real data and fails on any JavaScript error, blank panel, broken value, page that changes once all its data has loaded, or headline number that doesn't settle on its true value after counting up. It also runs on the exact files about to be published, and the site isn't updated if any page fails.

All three run in CI on every push.

---

## Honest Limitations

- **Coverage has gaps.** Ball-by-ball data starts in 2001 for men's internationals and 2003 for women's, and leagues from their first covered season. Some matches are [missing from Cricsheet's archive](https://cricsheet.org/missing/), and domestic competitions it doesn't cover (such as the Ranji Trophy) aren't here at all.
- **Afghanistan's matches are rebuilt, not from Cricsheet.** Cricsheet withholds them ([their explanation](https://cricsheet.org/article/explanation-for-withholding-of-afghanistani-matches/)), so a monthly job adds new ones from ESPNcricinfo up to the date Cricsheet's own data reaches; between runs the newest few can be missing. About 45 older or messy matches (mostly 2009 to 2016) are left out because their ball-by-ball doesn't match the official totals.
- **Correlation, not cause.** The findings above, like the 2023 jump in IPL totals, line up with rule changes but the data can't separate the rule from other changes such as pitches or batting depth.
- **The win-probability models and projected totals don't know the teams,** the pitch, the weather or rain rules. They only see the score, balls and wickets (plus a per-competition scoring factor for projections). The Elo ratings aren't fed into them yet.
- **Ratings are only as good as the schedule.** Elo can only compare teams that play each other, so associate nations that mostly play other associates can rate higher than their real strength (Uganda sits near the top of men's T20Is). The full-members switch avoids this.
- **Small samples.** Matchups need only 12 balls (18 in Tests). Dominance is shrunk toward neutral to help, but short histories are still noisy.
- **Photos are incomplete.** Headshots come from Cricbuzz (matched on the full name Wikidata gives for each ESPNcricinfo ID, since Cricsheet often has only initials), freely licensed Wikimedia photos and, for the most-played players neither covers, CricketData.org. Players with neither, mostly associate-nation players, show their initials in their team's colour.
- **Seasons are calendar years.** Leagues that run across New Year (the BBL, for example) have one season split over two years on the Season review page.
- **Live scores depend on Cricbuzz's pages,** which can change or rate-limit without notice.

---

## Suggested Future Features

- **Team-aware win probability** that adds the Elo gap between the sides to the score-based model.
- **Venue-aware projections:** scale projected totals for the ground as well as the competition.
- **Player ratings over time:** an Elo-style rating for batter-versus-bowler contests.
- **Custom stat definitions** built in the browser.

---

## Author

**Sagnik**

GitHub: [@HalcyonVector](https://github.com/HalcyonVector)

---

## License

**Data:** [Cricsheet](https://cricsheet.org), [Open Data Commons Attribution License](https://opendatacommons.org/licenses/by/1-0/) (ODC-By). If you reuse the data, attribute Cricsheet. Afghanistan matches rebuilt from ESPNcricinfo's commentary are ESPNcricinfo's data, included for non-commercial analysis.

**Code:** MIT License. See [LICENSE](LICENSE).
