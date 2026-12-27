/* ===================== CAREER TIMELINE + VENUES (static, lazy-loaded careers/<shard>.js) ===================== */
/* careers/<0-f>.js: 16 shards keyed by the first hex char of the player id, so a
   profile pulls ~700 KB (~130 KB gzipped) instead of the whole 11 MB set. */
window.CIL_CAREER = window.CIL_CAREER || {};
window.CIL_VENUES = window.CIL_VENUES || {};
const _carShards = {};
window.__careerShard = (k, d) => {
  Object.assign(CIL_CAREER, d.c || {});
  Object.assign(CIL_VENUES, d.v || {});
};
function ensureCareers(pid, cb) {
  const k = /^[0-9a-f]/i.test(pid || "") ? pid[0].toLowerCase() : "0";
  let sh = _carShards[k];
  if (sh && sh.done) {
    cb();
    return;
  }
  if (!sh) {
    sh = _carShards[k] = { done: false, waiters: [] };
    const s = document.createElement("script");
    s.src = "careers/" + k + ".js";
    const done = () => {
      sh.done = true;
      sh.waiters.forEach((f) => f());
      sh.waiters = [];
    };
    s.onload = done;
    s.onerror = done;
    document.head.appendChild(s);
  }
  sh.waiters.push(cb);
}
/* Year-by-year form, all formats in the dataset. metric: runs (bars) | avg | sr (line). */
const CAREER_METRICS = {
  runs: { lab: "Runs", unit: "runs", bar: true },
  avg: { lab: "Average", unit: "avg" },
  sr: { lab: "Strike rate", unit: "SR" },
};
function careerSVG(years, metric) {
  metric = CAREER_METRICS[metric] ? metric : "runs";
  const M = CAREER_METRICS[metric];
  const W = CW(720),
    H = 210,
    pad = 36,
    n = years.length,
    val = (y) => +(y[metric] || 0);
  const mx = Math.max(...years.map(val), 1),
    gap = (W - 2 * pad) / n,
    bw = Math.min(34, gap * 0.66);
  // peak ignores tiny-sample years for rate stats (a 9-ball year at SR 200 isn't a peak)
  const elig = metric === "runs" ? years : years.filter((y) => (y.balls || 0) >= 60);
  const pool = elig.length ? elig : years,
    peak = pool.reduce((a, b) => (val(b) > val(a) ? b : a), pool[0]);
  const cy = (v) => H - pad - (v / mx) * (H - 2 * pad - 14),
    cx = (i) => pad + i * gap + gap / 2;
  const tip = (y) =>
    `${y.year}: ${y.runs} runs in ${y.inns} inns · avg ${y.avg} · SR ${y.sr} · ${y.balls} balls`;
  const lab = (y, i) =>
    n <= 24
      ? `<text x="${cx(i).toFixed(1)}" y="${H - pad + 13}" text-anchor="middle" fill="#978BA0" font-size="8.5">'${String(y.year).slice(2)}</text>`
      : "";
  let marks;
  if (M.bar) {
    marks = years
      .map((y, i) => {
        const x = cx(i) - bw / 2,
          h = (val(y) / mx) * (H - 2 * pad - 14),
          pk = y.year === peak.year;
        return `<g><rect x="${x.toFixed(1)}" y="${(H - pad - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" fill="${pk ? "#4FA3C7" : "#E8A93A"}" fill-opacity="${pk ? 1 : 0.8}"><title>${tip(y)}</title></rect>${lab(y, i)}</g>`;
      })
      .join("");
  } else {
    const pts = years.map((y, i) => `${cx(i).toFixed(1)},${cy(val(y)).toFixed(1)}`).join(" ");
    marks =
      `<polyline points="${pts}" fill="none" stroke="#E8A93A" stroke-width="2" stroke-opacity=".8"/>` +
      years
        .map((y, i) => {
          const pk = y.year === peak.year,
            small = (y.balls || 0) < 60;
          return `<g><circle cx="${cx(i).toFixed(1)}" cy="${cy(val(y)).toFixed(1)}" r="${pk ? 5 : 3.6}" fill="${pk ? "#4FA3C7" : small ? "#2A1F36" : "#E8A93A"}" stroke="#E8A93A" stroke-width="${small ? 1.2 : 0}"><title>${tip(y)}${small ? " (small sample)" : ""}</title></circle>${lab(y, i)}</g>`;
        })
        .join("");
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block" role="img" aria-label="${M.lab} per year, peak ${peak.year}">${axisTicksSVG(null, cy, null, [0, mx], [pad, pad, W - pad, H - pad], { ny: 3 })}<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/>${marks}<text x="${pad}" y="18" fill="#BCAFC0" font-size="10">Peak ${peak.year}: ${val(peak)} ${M.unit}</text></svg>`;
}
function mountCareer(app, pid) {
  const w = app.firstElementChild;
  if (!w) return;
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.style.marginTop = "13px";
  panel.innerHTML = '<h2>Career timeline <span class="r">loading…</span></h2>';
  if (w.children.length > 1) w.insertBefore(panel, w.children[1]);
  else w.appendChild(panel);
  ensureCareers(pid, () => {
    const years = (window.CIL_CAREER || {})[pid];
    if (!years || !years.length) {
      panel.remove();
      return;
    }
    let metric = state.careerMetric || "runs";
    const draw = () => {
      panel.innerHTML =
        `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px"><h2 style="margin:0">Form by year <span class="r">all formats · gold = peak</span></h2>
        <div class="seg" role="group" aria-label="Career metric">${Object.entries(CAREER_METRICS)
          .map(
            ([k, m]) =>
              `<button data-m="${k}" class="${k === metric ? "on" : ""}" aria-pressed="${k === metric}">${m.lab}</button>`,
          )
          .join("")}</div></div>` + careerSVG(years, metric);
      panel.querySelectorAll(".seg button").forEach(
        (b) =>
          (b.onclick = () => {
            metric = state.careerMetric = b.dataset.m;
            draw();
          }),
      );
    };
    draw();
  });
}
function mountVenues(app, pid) {
  const w = app.firstElementChild;
  if (!w) return;
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.style.marginTop = "13px";
  panel.innerHTML = '<h2>By venue <span class="r">loading…</span></h2>';
  w.appendChild(panel);
  ensureCareers(pid, () => {
    const venues = (window.CIL_VENUES || {})[pid];
    if (!venues || !venues.length) {
      panel.remove();
      return;
    }
    const mx = Math.max(...venues.map((v) => v.runs || 0), 1);
    panel.innerHTML =
      '<h2>By venue <span class="r">top grounds by runs</span></h2>' +
      venues
        .map(
          (v) =>
            `<div class="minibar norank"><span title="${esc(v.venue)}${v.city ? ", " + esc(v.city) : ""}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v.venue)}</span><div class="bar"><span style="width:${((v.runs / mx) * 100).toFixed(1)}%"></span></div><span class="num" title="${v.inns} inns · ${v.balls} balls · avg ${v.avg} · SR ${v.sr}">${v.runs}</span></div>`,
        )
        .join("");
  });
}
/* Offline + installable (served over http only; file:// can't register a service worker). */
if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0)
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
