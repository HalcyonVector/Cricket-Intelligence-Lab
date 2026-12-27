/* Form chart follows the selected competition (per-year cohort data); all-format career is a toggle. */
const BAT_DEFS = {
  runs: { lab: "Runs", unit: "runs", bar: true },
  avg: { lab: "Average", unit: "avg" },
  sr: { lab: "Strike rate", unit: "SR" },
};
mountCareer = function (app, pid) {
  const w = app.firstElementChild;
  if (!w) return;
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.style.marginTop = "13px";
  panel.innerHTML = '<h2>Form by year <span class="r">loading…</span></h2>';
  const anchor = w.querySelector(".xstrip");
  const at = [...w.children].indexOf(anchor);
  w.insertBefore(panel, w.children[Math.max(1, at + 1)] || null);
  panel.after(rollingFormPanel(pid, false));
  let scope = state.formScope || "comp",
    metric = state.careerMetric || "runs";
  const draw = () => {
    const x = xNow();
    const fromComp = () =>
      ((x && scopeRows(x).byB[pid]) || [])
        .map((r) => ({
          year: r[1],
          balls: r[2],
          runs: r[3],
          inns: r[5],
          avg: r[4] ? +(r[3] / r[4]).toFixed(1) : r[3],
          sr: +((100 * r[3]) / r[2]).toFixed(1),
        }))
        .sort((a, b) => a.year - b.year);
    let years = scope === "comp" ? fromComp() : (window.CIL_CAREER || {})[pid] || [];
    if (scope === "comp" && !years.length) {
      scope = "all";
      years = (window.CIL_CAREER || {})[pid] || [];
    }
    if (!years.length) {
      panel.remove();
      return;
    }
    years.forEach(
      (y) =>
        (y.tip = `${y.year}: ${y.runs} runs in ${y.inns} inns · avg ${y.avg} · SR ${y.sr} · ${y.balls} balls`),
    );
    panel.innerHTML =
      `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Form by year <span class="r">gold = peak</span></h2>
      <div class="row" style="gap:8px;flex-wrap:wrap">${x ? `<div class="seg" role="group" aria-label="Scope"><button data-s="comp" class="${scope === "comp" ? "on" : ""}">${esc(cur().meta.label)}</button><button data-s="all" class="${scope === "all" ? "on" : ""}">All competitions</button></div>` : ""}${metricSeg(BAT_DEFS, metric)}</div></div>` +
      yearChartSVG(years, BAT_DEFS, metric, 60);
    panel.querySelectorAll("[data-m]").forEach(
      (b) =>
        (b.onclick = () => {
          metric = state.careerMetric = b.dataset.m;
          draw();
        }),
    );
    panel.querySelectorAll("[data-s]").forEach(
      (b) =>
        (b.onclick = () => {
          scope = state.formScope = b.dataset.s;
          draw();
        }),
    );
  };
  let n = 0;
  const go = () => {
    if (++n === 2) draw();
  };
  ensureCareers(pid, go);
  ensureExtras(dataKey(), go);
};

/* By venue: this competition by default (detail file), all competitions on demand (career shards).
   Older data has only the all-competitions list, which is then labelled as such. */
mountVenues = function (app, pid) {
  const w = app.firstElementChild;
  if (!w) return;
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.style.marginTop = "13px";
  panel.innerHTML = '<h2>By venue <span class="r">loading…</span></h2>';
  w.appendChild(panel);
  ensureCareers(pid, () => {
    const c = cur(),
      comp = ((c.players || {})[pid] || {}).venues || [],
      all = (window.CIL_VENUES || {})[pid] || [];
    if (!comp.length && !all.length) {
      panel.remove();
      return;
    }
    let scope = state.venueScope === "all" || !comp.length ? "all" : "comp";
    const draw = () => {
      const vs = scope === "comp" ? comp : all,
        mx = Math.max(...vs.map((v) => v.runs || 0), 1);
      const label = scope === "comp" ? esc(c.meta.label) : "all competitions in the data";
      panel.innerHTML =
        `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px"><h2 style="margin:0">By venue <span class="r">runs at each ground · ${label}</span></h2>
        ${comp.length && all.length ? `<div class="seg" role="group" aria-label="Venue scope"><button data-s="comp" class="${scope === "comp" ? "on" : ""}">${esc(c.meta.label)}</button><button data-s="all" class="${scope === "all" ? "on" : ""}">All competitions</button></div>` : ""}</div>` +
        vs
          .map(
            (v) =>
              `<div class="minibar norank"><span title="${esc(v.venue)}${v.city ? ", " + esc(v.city) : ""}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v.venue)}</span><div class="bar"><span style="width:${((v.runs / mx) * 100).toFixed(1)}%"></span></div><span class="num" title="${v.inns} inns · ${v.balls} balls · avg ${v.avg} · SR ${v.sr}">${v.runs}</span></div>`,
          )
          .join("");
      panel.querySelectorAll("[data-s]").forEach(
        (b) =>
          (b.onclick = () => {
            scope = state.venueScope = b.dataset.s;
            draw();
          }),
      );
    };
    draw();
  });
};
