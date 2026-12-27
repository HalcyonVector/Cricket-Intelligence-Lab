/* Matchups view: under "full members only" swap in the full-member pair list. */
const _matchupsView = matchupsView;
matchupsView = function (app) {
  const c = cur();
  if (c.meta.intl)
    setTimeout(() => {
      const h = app.querySelector(".sub");
      if (h && !app.querySelector(".covnote")) h.insertAdjacentHTML("afterend", covNote(c, "afg"));
    }, 0);
  if (!(state.fm && meta(c.meta.key).intl)) return _matchupsView(app);
  const intro = $(
    `<div><h1>Matchups</h1><p class="sub">Any batter vs any bowler, <b>matches between full members only</b>. <span id="mucount" class="dim">Loading…</span></p></div>`,
  );
  app.appendChild(intro);
  getMatchups(c, (st) => {
    if (state.view !== "matchups" || cur() !== c || !intro.parentNode) return;
    const all = st.rows || c.matchups_top;
    intro.querySelector("#mucount").textContent =
      `${all.length.toLocaleString()} pairs with ${st.min}+ balls.`;
    const b = $(filterBanner());
    intro.after(b);
    _wireClear(b);
    _matchupsBody(intro.parentNode, c, all, st.min || 12);
  });
};

/* ===================== home: last 30 days + milestones ===================== */
const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many || one + "s"}`;
const oversOf = (balls) =>
  balls == null ? "" : `${Math.floor(balls / 6)}${balls % 6 ? "." + (balls % 6) : ""} ov`;
const _homeView = homeView;

/* ---------- Overview, livelier: photos, a big headline number, an at-a-glance strip ---------- */
function photoOf(pid, name) {
  const m = (window.CIL_PLAYERMETA || {})[pid] || {};
  return playerImg(name, "", pid) || faceURL(m.photo) || "";
}
/* a steady colour for teams without one of their own, picked from the name */
const _FACE_PAL = [
  "#E8A93A",
  "#D9895B",
  "#7E9BE8",
  "#C9A978",
  "#E86CA0",
  "#9B86E0",
  "#7E9BE8",
  "#4FA3C7",
  "#B48AD8",
  "#E86CA0",
];
const faceCol = (team) =>
  !team
    ? null
    : teamColor(team) ||
      _FACE_PAL[
        [...String(team)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % _FACE_PAL.length
      ];
const faceHTML = (pid, name, cls, team) =>
  `<span class="face ${cls || ""}"${faceCol(team) ? ` style="--fc:${faceCol(team)}"` : ""}>${(() => {
    const u = photoOf(pid, name);
    return u
      ? `<img src="${esc(u)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()"/>`
      : "";
  })()}<i>${esc(initials(name))}</i></span>`;
const GLANCE_IC = {
  matches: '<path d="M4 20V10l8-6 8 6v10"/><path d="M9 20v-6h6v6"/>',
  runs: '<path d="M4 18 18 4"/><path d="m15 4 3 0 0 3"/><path d="M5 13l6 6"/>',
  sixes:
    '<circle cx="12" cy="12" r="8"/><path d="M8.5 6.5c2.2 2 3.3 3.8 3.3 5.5s-1.1 3.5-3.3 5.5M15.5 6.5c-2.2 2-3.3 3.8-3.3 5.5s1.1 3.5 3.3 5.5"/>',
  wkts: '<path d="M7 21V5M12 21V5M17 21V5"/><path d="M6 4.5h12"/>',
};
function glanceStrip(c, x) {
  const T = (x && x.trend) || [],
    C = (x && x.trend_cols) || [];
  if (!T.length) return null;
  const col = (k) => C.indexOf(k),
    sum = (k) => T.reduce((a, r) => a + (r[col(k)] || 0), 0);
  const last = T[T.length - 1],
    yr = last[col("yr")];
  const rr = last[col("balls")] ? ((6 * last[col("runs")]) / last[col("balls")]).toFixed(2) : null;
  const tiles = [
    [
      "matches",
      "Matches",
      sum("matches").toLocaleString(),
      `${c.meta.coverage_from ? String(c.meta.coverage_from).slice(0, 4) : ""}–${yr}`,
      "#E8A93A",
    ],
    [
      "runs",
      "Runs scored",
      sum("runs").toLocaleString(),
      rr ? `${rr} an over in ${yr}` : "",
      "#E86CA0",
    ],
    [
      "sixes",
      "Sixes hit",
      sum("sixes").toLocaleString(),
      `${last[col("sixes")].toLocaleString()} in ${yr}`,
      "#E8A93A",
    ],
    [
      "wkts",
      "Wickets",
      sum("wkts").toLocaleString(),
      `${last[col("wkts")].toLocaleString()} in ${yr}`,
      "#9B86E0",
    ],
  ];
  return $(
    `<div class="glance">${tiles
      .map(
        ([k, l, v, sub, colr]) => `<a class="gl-t" style="--gc:${colr}" ${goAttr("view", "trends")}>
    <span class="gl-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLANCE_IC[k]}</svg></span>
    <span class="gl-l">${l}</span><span class="gl-v kpi-like">${v}</span><span class="gl-s">${esc(sub)}</span></a>`,
      )
      .join("")}</div>`,
  );
}
