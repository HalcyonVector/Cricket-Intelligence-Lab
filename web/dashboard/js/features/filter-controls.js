/* Run a view against the filtered cohort (swapped in only for the synchronous render). */
function withSince(fn, app) {
  if (!state.since && !state.fm) return fn(app);
  const key = dataKey(),
    x = _X[key];
  if (!x) {
    app.appendChild(
      $(
        '<div class="loadbox"><div class="spinner"></div><div>Loading season-by-season data…</div></div>',
      ),
    );
    ensureExtras(key, () => render());
    return;
  }
  if (x._missing) {
    app.appendChild(
      $(
        '<div class="cov">Filtering arrives with the next weekly data rebuild. Showing everything.</div>',
      ),
    );
    return fn(app);
  }
  if (!filtersOn()) return fn(app); // e.g. full-members toggle on a league cohort
  const orig = COH[key];
  COH[key] = getFiltered();
  try {
    fn(app);
  } finally {
    COH[key] = orig;
  }
  if (app.children.length) {
    const b = $(filterBanner());
    app.insertBefore(b, app.children[1] || null);
    _wireClear(b);
  }
}
const FILTER_VIEWS = ["players", "bowlers", "records", "bowlto", "matchups", "home"];
/* Light or dark: the scorebook or the night scoreboard. Follows the device until chosen, remembered on this device. */
const BG_OPTS = [
  ["dark", "Dusk"],
  ["light", "Afternoon"],
];
function curMode() {
  let v = "dark";
  try {
    v = localStorage.getItem("cil-mode") || "dark";
  } catch (e) {}
  return v === "light" ? "light" : "dark";
}
function setBg(v) {
  if (v !== "light") v = "dark";
  const root = document.documentElement;
  if (v === "light") root.dataset.mode = "light";
  else delete root.dataset.mode;
  try {
    if (v === "light") localStorage.setItem("cil-mode", "light");
    else localStorage.removeItem("cil-mode");
  } catch (e) {}
  document.querySelectorAll(".themedrop").forEach((t) => (t.dataset.cur = v));
  if (window._themeDrop && window._themeDrop.setValue) window._themeDrop.setValue(v);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.content = v === "light" ? "#c9bdab" : "#1a1222";
  });
  if (window._modeTimer) clearTimeout(window._modeTimer);
  window._modeTimer = setTimeout(() => {
    if (typeof render === "function" && window._modeRendered) render();
    window._modeRendered = true;
  }, 0);
}
function mountSinceControl() {
  const host = document.getElementById("scopeHost");
  if (!host || document.getElementById("sinceHost")) return;
  // Filters live together: time window (themed dropdown, not a native <select>) + full-members switch
  const wrap = document.createElement("div");
  wrap.id = "sinceHost";
  wrap.className = "hfilters";
  wrap.innerHTML = `<span class="hf-time" title="Time window for leaderboards, records and profiles"><svg class="hf-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><span class="hf-drop"></span></span>
    <button type="button" id="fmbtn" class="fmsw" role="switch" aria-checked="false" title="Only count matches where both teams are ICC full members"><span class="trk"><span class="knob"></span></span>Full members</button>
    <span class="themedrop" title="Theme"></span>`;
  host.after(wrap);
  const slot = wrap.querySelector(".hf-drop"),
    fmb = wrap.querySelector("#fmbtn");
  const tslot = wrap.querySelector(".themedrop");
  window._themeDrop = dropdown(
    BG_OPTS.map(([v, l]) => ({ v, label: l })),
    curMode(),
    (v) => setBg(v),
  );
  window._themeDrop.querySelector(".drop-btn").setAttribute("aria-label", "Colour mode");
  tslot.appendChild(window._themeDrop);
  setBg(curMode());
  fmb.onclick = () => {
    state.fm = !state.fm;
    render();
  };
  let drop = null,
    dropKey = "";
  window._syncSince = () => {
    const opts = sinceOptions();
    if (state.since && !opts.some((o) => o[0] === state.since)) state.since = 0;
    const key = JSON.stringify(opts);
    if (key !== dropKey) {
      // rebuild only when the competition's seasons change
      dropKey = key;
      slot.innerHTML = "";
      drop = dropdown(
        opts.map(([y, l]) => ({ v: String(y), label: l.replace(/ \(\d+\+\)$/, "") })),
        String(state.since || 0),
        (v) => {
          state.since = +v || 0;
          render();
        },
      );
      drop.querySelector(".drop-btn").setAttribute("aria-label", "Time window");
      slot.appendChild(drop);
    } else if (drop) drop.setValue(String(state.since || 0));
    const intl = !!meta(state.cohort).intl;
    fmb.style.display = intl ? "" : "none";
    fmb.hidden = !intl;
    fmb.classList.toggle("on", !!state.fm && intl);
    fmb.setAttribute("aria-checked", String(!!state.fm && intl));
    const on = [];
    if (state.since) {
      const o = opts.find((x) => x[0] === state.since);
      on.push(o ? o[1].replace(/ \(\d+\+\)$/, "") : "Since " + state.since);
    }
    if (state.fm && intl) on.push("Full members");
    const fbtn = document.querySelector(".hfilter-btn");
    if (fbtn) fbtn.classList.toggle("has-f", on.length > 0);
    const ds = document.getElementById("dsline");
    if (ds) {
      let fl = ds.querySelector(".flon");
      if (!fl) {
        fl = document.createElement("span");
        fl.className = "flon";
        ds.appendChild(fl);
      }
      fl.textContent = on.length ? on.join(" · ") : "";
      fl.style.display = on.length ? "" : "none";
    }
    const applies = FILTER_VIEWS.includes(state.view) || state.player || state.bowler;
    wrap.classList.toggle("idle", !applies);
    wrap.title = applies
      ? ""
      : "Filters apply to Batters, Bowlers, Records, Matchups, Bowl to… and player profiles";
  };
}
