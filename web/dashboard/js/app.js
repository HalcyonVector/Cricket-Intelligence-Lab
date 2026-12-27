function init() {
  if (!IDX.cohorts.length) {
    document.getElementById("app").innerHTML =
      '<div class="cov" style="margin-top:30px">No data found. Run <b>scripts/build_all.py</b> to generate cohort bundles, then open this file.</div>';
    return;
  }
  const groups = [
    ["Men's Internationals", (c) => c.intl && c.gender === "male"],
    ["Women's Internationals", (c) => c.intl && c.gender === "female"],
    ["Men's Domestic & Franchise", (c) => !c.intl && c.gender === "male"],
    ["Women's Domestic & Franchise", (c) => !c.intl && c.gender === "female"],
  ];
  const ditems = [];
  groups.forEach(([lab, f]) =>
    IDX.cohorts.filter(f).forEach((c) => ditems.push({ v: c.key, label: c.label, group: lab })),
  );
  window._scopeDrop = dropdown(ditems, state.cohort, (v) => {
    state.cohort = v;
    state.player = null;
    state.bowler = null;
    state.venue = state.team = state.match = null;
    render();
  });
  document.getElementById("scopeHost").appendChild(window._scopeDrop);
  window.MODES = [
    [
      "DISCOVER",
      [
        ["home", "Overview"],
        ["season", "Season review"],
      ],
    ],
    [
      "ANALYZE",
      [
        ["players", "Batters"],
        ["bowlers", "Bowlers"],
        ["teams", "Teams"],
        ["compare", "Compare"],
        ["matchups", "Matchups"],
        ["rivalry", "Rivalries"],
        ["bowlto", "Bowl to…"],
        ["matches", "Matches"],
        ["network", "Network"],
        ["venues", "Venues"],
      ],
    ],
    [
      "RESEARCH",
      [
        ["trends", "Trends"],
        ["research", "Research Lab"],
        ["records", "Records"],
      ].concat(window.CIL_RANKINGS ? [["rankings", "ICC Rankings"]] : []),
    ],
    [
      "LIVE",
      [
        ["live", "Live Scores"],
        ["schedule", "Schedule"],
      ],
    ],
  ];
  window.VIEW_MODE = {};
  window.MODES.forEach(([mo, subs]) => subs.forEach(([v]) => (window.VIEW_MODE[v] = mo)));
  const MODE_IC = {
    DISCOVER: '<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
    ANALYZE: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
    RESEARCH: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    LIVE: '<circle cx="12" cy="12" r="2"/><path d="M8 8a5.7 5.7 0 0 0 0 8M16 16a5.7 5.7 0 0 0 0-8M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 18.8a9.6 9.6 0 0 0 0-13.6"/>',
  };
  document.getElementById("modebar").innerHTML = window.MODES.map(
    ([mo]) =>
      `<button class="modebtn" data-m="${mo}"><span class="mb-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MODE_IC[mo] || ""}</svg></span><span class="mb-l">${mo.charAt(0) + mo.slice(1).toLowerCase()}</span></button>`,
  ).join("");
  document.querySelectorAll(".modebtn").forEach(
    (b) =>
      (b.onclick = () => {
        const subs = window.MODES.find((x) => x[0] === b.dataset.m)[1];
        state.view = subs[0][0];
        state.player = null;
        state.bowler = null;
        state.venue = state.team = state.match = null;
        render();
      }),
  );
  document.getElementById("home").onclick = () => {
    state.view = "home";
    state.player = null;
    state.bowler = null;
    state.venue = state.team = state.match = null;
    render();
  };
  document.getElementById("srcnote").textContent = `${IDX.cohorts.length} competitions`;
  if (IDX.generated) {
    // when the weekly build last ran; older than 10 days means a build is failing
    const g = new Date(IDX.generated),
      days = Math.floor((Date.now() - g) / 864e5),
      sn = document.getElementById("srcnote");
    sn.textContent += ` · data updated ${g.toISOString().slice(0, 10)}`;
    if (days > 10) {
      sn.classList.add("stale");
      sn.title = `The weekly data build hasn't run for ${days} days`;
    }
  }
  setupPalette();
  setupSearch();
  if (location.hash.length > 1) hashToState();
  window.addEventListener("hashchange", () => {
    if (_hashLock) {
      _hashLock = false;
      return;
    }
    hashToState();
    render();
  });
  render();
}

function _navFade(nav) {
  const more = nav.scrollWidth - nav.clientWidth;
  nav.classList.toggle("fade-r", more > 2 && nav.scrollLeft < more - 2);
  nav.classList.toggle("fade-l", more > 2 && nav.scrollLeft > 2);
  if (!nav._fadeHooked) {
    nav._fadeHooked = 1;
    nav.addEventListener("scroll", () => _navFade(nav), { passive: true });
  }
}
function render() {
  stateToHash();
  const cm = (window.VIEW_MODE && window.VIEW_MODE[state.view]) || "DISCOVER";
  const subs =
    ((window.MODES || []).find((x) => x[0] === cm) || (window.MODES || [["", []]])[0])[1] || [];
  const nav = document.getElementById("nav");
  nav.innerHTML = subs.map(([v, lab]) => `<button data-v="${v}">${esc(lab)}</button>`).join("");
  nav.querySelectorAll("button").forEach(
    (b) =>
      (b.onclick = () => {
        state.view = b.dataset.v;
        state.player = null;
        state.bowler = null;
        state.venue = state.team = state.match = null;
        render();
      }),
  );
  nav.style.display = subs.length > 1 ? "flex" : "none";
  requestAnimationFrame(() => {
    const a = nav.querySelector("button.active");
    if (a && nav.scrollWidth > nav.clientWidth) {
      const ar = a.getBoundingClientRect(),
        nr = nav.getBoundingClientRect();
      nav.scrollLeft += ar.left - nr.left - (nr.width - ar.width) / 2;
    }
    _navFade(nav);
  });
  document.querySelectorAll(".modebtn").forEach((b) => {
    b.classList.toggle("on", b.dataset.m === cm);
    b.setAttribute("aria-pressed", b.dataset.m === cm);
  });
  nav.querySelectorAll("button").forEach((b) => {
    const on = b.dataset.v === state.view;
    b.classList.toggle("active", on);
    if (on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  const dm = meta(state.cohort) || {},
    ds = document.getElementById("dsline");
  if (ds) {
    const y0 = String(dm.coverage_from || "").slice(0, 4),
      y1 = String(dm.coverage_to || "").slice(0, 4);
    document.body.dataset.fmt = dm.format || "";
    ds.innerHTML = `${dm.format ? `<span class="fmtb">${esc(String(dm.format).toUpperCase())}</span>` : ""}<span class="dsb">${((dm.deliveries || 0) / 1e6).toFixed(1)}M balls</span><span class="dot">•</span><span>${(dm.matches || 0).toLocaleString()} matches</span>${y0 && y1 ? `<span class="dot">•</span><span><span class="cvw">Coverage </span>${y0}–${y1}</span>` : ""}`;
  }
  if (window._scopeDrop) window._scopeDrop.setValue(state.cohort);
  const app = document.getElementById("app");
  const dk = dataKey();
  if (!COH[dk]) {
    app.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading ' +
      esc(meta(state.cohort).label || "") +
      (dk !== state.cohort ? " (full members)" : "") +
      "…</div></div>";
    loadCohort(dk, (d) => {
      if (!d && dk !== state.cohort) {
        FM_MISSING[state.cohort] = 1;
        render();
        return;
      } // not built yet: fall back
      if (!d) {
        app.innerHTML = '<div class="cov">Could not load this cohort bundle.</div>';
        return;
      }
      render();
    });
    return;
  }
  if (needRest(dk)) {
    if (state.view !== "home" || state.since || state.player || state.bowler) {
      // a linked profile keeps view 'home'
      const key = dk;
      app.innerHTML =
        '<div class="loadbox"><div class="spinner"></div><div>Loading ' +
        esc(meta(state.cohort).label || "") +
        "…</div></div>";
      ensureRest(key, () => {
        if (dataKey() === key) render();
      });
      return;
    }
    const key = dk;
    setTimeout(() => ensureRest(key, () => {}), 1200); // ready before the next click
  }
  if ((state.player || state.view === "compare") && !_MU_TRIED[dk]) {
    const key = dk;
    _MU_TRIED[key] = 1;
    app.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading matchups…</div></div>';
    ensureMatchups(key, () => {
      if (dataKey() === key) render();
    });
    return;
  }
  if (_profileId() && DETAIL[dk] !== true && (DSHARD[dk] || {})[_shardOf(_profileId())] !== true) {
    const key = dk,
      pid = _profileId();
    app.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading player details…</div></div>';
    ensureDetailShard(key, pid, () => {
      if (dataKey() === key && _profileId() === pid) render();
    });
    return;
  }
  if (_needsDetail() && DETAIL[dk] !== true) {
    const key = dk;
    app.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading player details…</div></div>';
    ensureDetail(key, () => {
      if (dataKey() === key) render();
    });
    return;
  }
  paint(app);
}
let _lastViewKey = "";
function paint(app) {
  const vk = dataKey() + "|" + state.view + "|" + state.player + "|" + state.bowler;
  if (
    _lastViewKey &&
    vk !== _lastViewKey &&
    document.activeElement &&
    document.activeElement !== document.body &&
    !document.activeElement.closest("header")
  )
    requestAnimationFrame(() => app.focus({ preventScroll: true }));
  _lastViewKey = vk;
  clearLiveTimers();
  app.innerHTML = "";
  if (state.player) {
    app.appendChild(playerView(state.player));
    try {
      mountCareer(app, state.player);
    } catch (e) {}
    try {
      mountVenues(app, state.player);
    } catch (e) {}
  } else if (state.bowler) {
    app.appendChild(bowlerProfile(state.bowler));
  } else if (window.detailView && detailView(app)) {
    // detailView (js/features/) has already drawn the page
  } else
    (
      ({
        ...(window.EXTRA_VIEWS || {}),
        home: homeView,
        players: playersView,
        bowlers: bowlersView,
        compare: compareView,
        matchups: matchupsView,
        research: researchView,
        records: recordsView,
        venues: venuesView,
        rankings: rankingsView,
        live: liveView,
        schedule: scheduleView,
        network: networkView,
        teams: teamsView,
        ...(window.EXTRA_VIEWS || {}),
      })[state.view] || homeView
    )(app);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
