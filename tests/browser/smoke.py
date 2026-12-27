"""Browser smoke test: open every main view in headless Chromium and fail on JavaScript errors,
blank panels, stuck spinners, broken values ("undefined", "NaN") or pages drawn before all their
data had arrived.

Runs serve.py against the data in web/dashboard/ (python scripts/fetch_data.py first), so
it checks the real dashboard with real bundles. The deploy runs it on the exact files it is
about to publish, so a page with an empty panel never goes live. A panel with nothing to show
must say why (any text will do). Not collected by pytest (needs a browser):

    pip install playwright requests && python -m playwright install chromium
    python tests/browser/smoke.py

Set SMOKE_CHANNEL=chrome to use an installed Chrome instead of Playwright's Chromium.
"""

import os
import socket
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PORT = int(os.environ.get("SMOKE_PORT", "5077"))
BASE = f"http://127.0.0.1:{PORT}"

# (name, path, CSS/text selector that must appear)
PAGES = (
    [
        ("landing", "/", "text=Open the dashboard"),
        ("overview", "/dashboard/index.html#c=t20i_men", ".homex .hx-tile"),
        ("batters", "/dashboard/index.html#c=t20i_men&v=players", "#pt tbody tr"),
        ("batters, time window", "/dashboard/index.html#c=t20i_men&v=players&since=2023", ".sinceban"),
        ("bowlers, full members", "/dashboard/index.html#c=t20i_men&v=bowlers&fm=1", "#bt tbody tr"),
        ("batter profile", "/dashboard/index.html#c=t20i_men&p=ba607b88", "#cilink[href]"),
        ("bowler profile", "/dashboard/index.html#c=t20i_men&v=bowlers&b=249d60c9", "text=Form by year"),
        ("bowler profile, direct link", "/dashboard/index.html#c=t20i_men&b=249d60c9", "text=Form by year"),
        ("compare", "/dashboard/index.html#c=t20i_men&v=compare", "text=Side by side"),
        ("matchups", "/dashboard/index.html#c=t20i_men&v=matchups", "#mb"),
        ("bowl to", "/dashboard/index.html#c=t20i_men&v=bowlto", "#btq"),
        ("matches", "/dashboard/index.html#c=t20i_men&v=matches", ".mrow"),
        ("teams", "/dashboard/index.html#c=t20i_men&v=teams", ".rowlinks tbody tr"),
        ("team page", "/dashboard/index.html#c=t20i_men&v=teams&tm=India", "text=Head to head"),
        ("venues", "/dashboard/index.html#c=t20i_men&v=venues", ".rowlinks tbody tr"),
        ("records", "/dashboard/index.html#c=t20i_men&v=records", ".recchips"),
        ("research", "/dashboard/index.html#c=t20i_men&v=research", "#rsc svg"),
        ("trends", "/dashboard/index.html#c=t20i_men&v=trends", "text=Trends"),
        ("season review", "/dashboard/index.html#c=t20i_men&v=season", ".seasonpick"),
        ("rivalries", "/dashboard/index.html#c=t20i_men&v=rivalry", ".riv-pick"),
        ("network", "/dashboard/index.html#c=t20i_men&v=network", ".netn"),
        ("league", "/dashboard/index.html#c=indian_premier_league", ".homex .hx-tile"),
        ("overview, full members", "/dashboard/index.html#c=t20i_men&fm=1", ".fmnote"),
        ("records, full members", "/dashboard/index.html#c=t20i_men&v=records&fm=1", ".recchips"),
        ("profile, full members", "/dashboard/index.html#c=t20i_men&p=ba607b88&fm=1", "text=Phase profile"),
        ("test cohort", "/dashboard/index.html#c=test_men&v=players", "#pt tbody tr"),
        ("rankings", "/dashboard/index.html#c=t20i_men&v=rankings", ".panel"),
    ]
    + [
        # other formats, women's cricket, and a competition with no knockouts or collapse stats
        (f"overview, {k}", f"/dashboard/index.html#c={k}", ".dcard")
        for k in ("odi_men", "test_men", "t20i_women", "test_women", "the_hundred", "county_championship")
    ]
    + [
        (f"{v}, {k}", f"/dashboard/index.html#c={k}&v={v}", ".panel")
        for k in ("indian_premier_league", "test_men")
        for v in ("season", "trends", "records")
    ]
)

# Blocks that must hold something besides their heading: text, a chart, a picture or a control.
BLANK_JS = """() => {
  const app = document.querySelector('#app'); if (!app) return [];
  const out = [], HEAD = 'h1,h2,h3,h4,.sechead,.trh,.tru,.dic,.dt';
  for (const el of app.querySelectorAll('.panel,.trcol,.dcard,.ccard,.glance > *')) {
    if (!el.getClientRects().length) continue;
    const body = el.cloneNode(true), head = el.querySelector(HEAD);
    if (!el.matches('.ccard')) body.querySelectorAll(HEAD).forEach(h => h.remove());
    if (body.textContent.trim() || body.querySelector('svg,img,canvas,input,select,button')) continue;
    out.push('blank panel: ' + (head ? head.textContent.trim().slice(0, 60) : el.className));
  }
  // charts drawn without a single mark
  for (const s of app.querySelectorAll('.panel svg')) {
    if (s.getClientRects().length && s.getBoundingClientRect().width > 150 && !s.querySelector('path,circle,rect,polyline,polygon,line'))
      out.push('empty chart: ' + ((s.closest('.panel').querySelector(HEAD) || {}).textContent || '?').trim().slice(0, 60));
  }
  if (app.querySelector('.loadbox')) out.push('still loading');
  const bad = app.innerText.match(/.{0,30}(\\bundefined\\b|\\bNaN\\b|\\[object Object\\]).{0,20}/);
  if (bad) out.push('broken value: ' + bad[0].trim());
  return out;
}"""


def wait_port(port, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", port)) == 0:
                return
        time.sleep(0.3)
    raise SystemExit(f"server did not start on :{port}")


# Text of the page minus what changes by design on a redraw (the shuffled discovery at the top).
TEXT_JS = """() => { const a = document.querySelector('#app').cloneNode(true);
  a.querySelectorAll('.dhero, .find').forEach(e => e.remove());
  return [...a.querySelectorAll('*')].flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim())
    .map(n => n.textContent.trim())); }"""


def late_data(pg):
    """Redraw once every background file has arrived. A page that changes was drawn too early,
    from data that was still missing."""
    if not pg.evaluate("typeof COH !== 'undefined' && !!COH[dataKey()]"):
        return []
    before = pg.evaluate(TEXT_JS)
    pg.evaluate("() => new Promise(r => ensureRest(dataKey(), r))")
    pg.evaluate("() => { for (const k in _boardCache) delete _boardCache[k]; render(); }")
    pg.wait_for_function("!document.querySelector('#app .loadbox')", timeout=30000)
    pg.wait_for_timeout(700)
    after = pg.evaluate(TEXT_JS)
    if before == after:
        return []
    i = next((i for i, (x, y) in enumerate(zip(before, after)) if x != y), min(len(before), len(after)))
    return [f"changes once all data has loaded: {before[i : i + 3]} became {after[i : i + 3]}"]


# Pages whose big numbers count up. The other checks run with reduced motion, which skips that, so
# these are read once with motion on: what it settles on must be the number shown without it.
COUNTED = [
    ("batter profile", "/dashboard/index.html#c=t20i_men&p=ba607b88"),
    ("bowler profile", "/dashboard/index.html#c=t20i_men&v=bowlers&b=249d60c9"),
    ("team page", "/dashboard/index.html#c=t20i_men&v=teams&tm=India"),
    ("trends", "/dashboard/index.html#c=t20i_men&v=trends"),
    ("overview", "/dashboard/index.html#c=t20i_men"),
]


def counted_numbers(browser, path):
    """The tiles' numbers without motion, and after the count-up has finished."""
    out = []
    for motion in ("reduce", "no-preference"):
        pg = browser.new_page(viewport={"width": 1280, "height": 2400}, reduced_motion=motion)
        pg.goto(BASE + path, wait_until="domcontentloaded")
        pg.wait_for_selector("#app .kpi .n, #app .gl-v", timeout=30000)
        pg.wait_for_timeout(3000)
        out.append(
            pg.evaluate("[...document.querySelectorAll('#app .kpi .n, #app .gl-v')].map(e => e.textContent.trim())")
        )
        pg.close()
    return out


def check(browser, path, sel):
    """Open one page fresh (no cache) and return what is wrong with it."""
    pg, errs = browser.new_page(viewport={"width": 1280, "height": 900}, reduced_motion="reduce"), []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    try:
        pg.goto(BASE + path, wait_until="domcontentloaded")
        pg.wait_for_selector(sel, timeout=30000)
        pg.wait_for_timeout(500)  # let lazy files and late panels settle
        errs += pg.evaluate(BLANK_JS)
        errs += late_data(pg)
    except Exception as e:
        errs.append(f"expected {sel!r}: {str(e).splitlines()[0]}")
    pg.close()
    return errs


def main():
    env = dict(os.environ, PORT=str(PORT))
    srv = subprocess.Popen([sys.executable, "serve.py"], cwd=ROOT, env=env)
    failures = []
    try:
        wait_port(PORT)
        with sync_playwright() as p:
            b = p.chromium.launch(channel=os.environ.get("SMOKE_CHANNEL") or None)
            for name, path, sel in PAGES:
                errs = check(b, path, sel)
                if errs:  # once more, so a slow machine doesn't block a deploy; a real fault fails twice
                    errs = check(b, path, sel)
                print(("FAIL " if errs else "ok   ") + name + ("" if not errs else f"  -> {errs}"), flush=True)
                if errs:
                    failures.append(name)
            for name, path in COUNTED:
                still, moved = counted_numbers(b, path)
                ok = bool(still) and still == moved
                print(
                    ("ok   " if ok else "FAIL ")
                    + f"numbers after counting up, {name}"
                    + ("" if ok else f"  -> {still} became {moved}"),
                    flush=True,
                )
                if not ok:
                    failures.append(f"numbers, {name}")
            b.close()
    finally:
        srv.terminate()
    if failures:
        raise SystemExit(f"{len(failures)} page(s) failed: {', '.join(failures)}")
    print(f"all {len(PAGES)} pages rendered without errors or blank panels")


if __name__ == "__main__":
    main()
