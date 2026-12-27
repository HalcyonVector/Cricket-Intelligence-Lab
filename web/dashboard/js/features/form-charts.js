/* ---------- Rolling form: the last N innings at every point of a player's career ---------- */
const ROLL_N = 10,
  _INN = {},
  _INN_CB = {};
window.__inningsLoaded = (key, sh, d) => {
  (_INN[key] = _INN[key] || {})[sh] = d;
};
function ensureInnings(key, pid, cb) {
  const sh = /^[0-9a-f]/.test((pid || "0")[0].toLowerCase()) ? pid[0].toLowerCase() : "0",
    id = key + "/" + sh;
  if (_INN[key] && _INN[key][sh]) return cb(_INN[key][sh]);
  if (_INN_CB[id]) {
    _INN_CB[id].push(cb);
    return;
  }
  const q = (_INN_CB[id] = [cb]),
    s = document.createElement("script");
  s.src = "cohorts/f/" + encodeURIComponent(key) + "/" + sh + ".js";
  const done = () => {
    const d = (_INN[key] || {})[sh] || null;
    delete _INN_CB[id];
    q.forEach((f) => f(d));
  };
  s.onload = done;
  s.onerror = done;
  document.head.appendChild(s);
}
const ROLL_BAT = {
  avg: {
    lab: "Average",
    f: (w) => {
      const o = w.reduce((a, r) => a + r[3], 0),
        r = w.reduce((a, x) => a + x[1], 0);
      return o ? r / o : r;
    },
    d: 1,
  },
  sr: {
    lab: "Strike rate",
    f: (w) => {
      const b = w.reduce((a, r) => a + r[2], 0);
      return b ? (100 * w.reduce((a, r) => a + r[1], 0)) / b : null;
    },
    d: 1,
  },
  rpi: { lab: "Runs per innings", f: (w) => w.reduce((a, r) => a + r[1], 0) / w.length, d: 1 },
};
const ROLL_BOWL = {
  econ: {
    lab: "Economy",
    f: (w) => {
      const b = w.reduce((a, r) => a + r[1], 0);
      return b ? (6 * w.reduce((a, r) => a + r[2], 0)) / b : null;
    },
    d: 2,
    low: true,
  },
  wpi: { lab: "Wickets per innings", f: (w) => w.reduce((a, r) => a + r[3], 0) / w.length, d: 2 },
  avg: {
    lab: "Average",
    f: (w) => {
      const k = w.reduce((a, r) => a + r[3], 0);
      return k ? w.reduce((a, r) => a + r[2], 0) / k : null;
    },
    d: 1,
    low: true,
  },
};
function rollingSVG(rows, def, n) {
  const W = CW(720),
    H = 210,
    padL = 40,
    padR = 12,
    padT = 12,
    padB = 26;
  const pts = [];
  for (let i = n - 1; i < rows.length; i++) {
    const v = def.f(rows.slice(i - n + 1, i + 1));
    if (v != null && isFinite(v)) pts.push([i + 1, v]);
  }
  if (pts.length < 2) return '<span class="note">Not enough innings yet.</span>';
  const all = def.f(rows),
    ys = pts.map((p) => p[1]).concat(all != null ? [all] : []);
  const lo = Math.min(...ys),
    hi = Math.max(...ys),
    sp = hi - lo || 1,
    y0 = Math.max(0, lo - sp * 0.1),
    y1 = hi + sp * 0.1;
  const X = (i) => padL + ((i - 1) / Math.max(1, rows.length - 1)) * (W - padL - padR),
    Y = (v) => H - padB - ((v - y0) / (y1 - y0 || 1)) * (H - padT - padB);
  let g = axisTicksSVG(null, Y, null, [y0, y1], [padL, padT, W - padR, H - padB]);
  let lastYr = null,
    lastX = -99;
  rows.forEach((r, i) => {
    if (r[0] !== lastYr) {
      const x = X(i + 1);
      g += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${padT}" y2="${H - padB}" stroke="#241A2E"/>`;
      if (x - lastX > 34) {
        g += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#A898AC" font-size="9">${r[0]}</text>`;
        lastX = x;
      }
      lastYr = r[0];
    }
  });
  if (all != null)
    g += `<line x1="${padL}" x2="${W - padR}" y1="${Y(all).toFixed(1)}" y2="${Y(all).toFixed(1)}" stroke="#5E5068" stroke-dasharray="4 4"><title>Whole career: ${all.toFixed(def.d)}</title></line>`;
  g += `<polyline points="${pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ")}" fill="none" stroke="#E8A93A" stroke-width="2"/>`;
  const best = pts.reduce((a, p) => ((def.low ? p[1] < a[1] : p[1] > a[1]) ? p : a), pts[0]),
    lastP = pts[pts.length - 1];
  g += `<circle cx="${X(best[0]).toFixed(1)}" cy="${Y(best[1]).toFixed(1)}" r="4" fill="#E8A93A"><title>Best ${n}-innings run: ${best[1].toFixed(def.d)} (innings ${best[0] - n + 1} to ${best[0]})</title></circle>`;
  g += `<circle cx="${X(lastP[0]).toFixed(1)}" cy="${Y(lastP[1]).toFixed(1)}" r="4" fill="#1D1426" stroke="#E8A93A" stroke-width="2"><title>Now: ${lastP[1].toFixed(def.d)}</title></circle>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(def.lab)} over the last ${n} innings, through the career">${g}</svg>`;
}
function rollingFormPanel(pid, bowler) {
  const panel = $(
    `<div class="panel" style="margin-top:13px"><h2>Rolling form <span class="r">loading…</span></h2></div>`,
  );
  const key = dataKey(),
    label = cur().meta.label;
  ensureInnings(key, pid, (d) => {
    const rows = d && (bowler ? d.w : d.b)[pid];
    if (!rows || rows.length < ROLL_N) {
      panel.remove();
      return;
    }
    const defs = bowler ? ROLL_BOWL : ROLL_BAT,
      n = ROLL_N;
    let metric = (bowler ? state.rollBowl : state.rollBat) || Object.keys(defs)[0];
    const last = rows.slice(-n),
      sum = (w, i) => w.reduce((a, r) => a + r[i], 0);
    const summary = bowler
      ? `Last ${n} innings: <b>${sum(last, 3)}</b> wickets at economy <b>${(defs.econ.f(last) || 0).toFixed(2)}</b> (career ${(defs.econ.f(rows) || 0).toFixed(2)} over ${rows.length} innings)`
      : `Last ${n} innings: <b>${sum(last, 1)}</b> runs, average <b>${defs.avg.f(last).toFixed(1)}</b>, strike rate <b>${(defs.sr.f(last) || 0).toFixed(1)}</b> (career ${defs.avg.f(rows).toFixed(1)} and ${(defs.sr.f(rows) || 0).toFixed(1)} over ${rows.length} innings)`;
    const draw = () => {
      panel.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Rolling form <span class="r">${esc(label)} · each point = the ${n} innings up to then · dashed = career</span></h2>
        <div class="seg" role="group" aria-label="Rolling metric">${Object.entries(defs)
          .map(
            ([k, v]) =>
              `<button data-m="${k}" class="${k === metric ? "on" : ""}">${v.lab}</button>`,
          )
          .join("")}</div></div>
        <div class="note" style="margin-bottom:6px">${summary}</div>${rollingSVG(rows, defs[metric], n)}`;
      panel.querySelectorAll("[data-m]").forEach(
        (b) =>
          (b.onclick = () => {
            metric = b.dataset.m;
            if (bowler) state.rollBowl = metric;
            else state.rollBat = metric;
            draw();
          }),
      );
    };
    draw();
  });
  return panel;
}
