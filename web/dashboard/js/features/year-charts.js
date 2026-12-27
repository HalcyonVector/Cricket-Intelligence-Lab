const goAttr = (k, v) => `data-go="${k}=${esc(v)}" href="#"`;

/* ===================== small chart helpers ===================== */
/* Year-by-year chart. defs: {key:{lab, unit, bar, lowerBetter}}; peak ignores tiny-sample years. */
function yearChartSVG(years, defs, metric, minBalls) {
  const M = defs[metric] || defs[Object.keys(defs)[0]];
  const W = CW(720),
    H = 210,
    pad = 36,
    n = years.length,
    val = (y) => (y[metric] == null ? null : +y[metric]);
  const vals = years.map(val).filter((v) => v != null);
  const mx = Math.max(...vals, 1),
    gap = (W - 2 * pad) / Math.max(n, 1),
    bw = Math.min(34, gap * 0.66);
  const elig = years.filter((y) => val(y) != null && (M.bar || (y.balls || 0) >= (minBalls || 60)));
  const pool = elig.length ? elig : years.filter((y) => val(y) != null);
  const peak = pool.reduce(
    (a, b) => ((M.lowerBetter ? val(b) < val(a) : val(b) > val(a)) ? b : a),
    pool[0] || years[0],
  );
  const cy = (v) => H - pad - (v / mx) * (H - 2 * pad - 14),
    cx = (i) => pad + i * gap + gap / 2;
  const lab = (y, i) =>
    n <= 24
      ? `<text x="${cx(i).toFixed(1)}" y="${H - pad + 13}" text-anchor="middle" fill="#978BA0" font-size="8.5">'${String(y.year).slice(2)}</text>`
      : "";
  let marks;
  if (M.bar) {
    marks = years
      .map((y, i) => {
        const v = val(y) || 0,
          x = cx(i) - bw / 2,
          h = (v / mx) * (H - 2 * pad - 14),
          pk = y === peak;
        return `<g><rect x="${x.toFixed(1)}" y="${(H - pad - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" fill="${pk ? "var(--accent)" : "var(--dim)"}" fill-opacity="${pk ? 1 : 0.5}"><title>${esc(y.tip || "")}</title></rect>${lab(y, i)}</g>`;
      })
      .join("");
  } else {
    const pts = years
      .map((y, i) => (val(y) == null ? null : `${cx(i).toFixed(1)},${cy(val(y)).toFixed(1)}`))
      .filter(Boolean)
      .join(" ");
    marks =
      `<polyline points="${pts}" fill="none" stroke="var(--dim)" stroke-width="2" stroke-opacity=".7"/>` +
      years
        .map((y, i) => {
          if (val(y) == null) return lab(y, i);
          const pk = y === peak,
            small = (y.balls || 0) < (minBalls || 60);
          return `<g><circle cx="${cx(i).toFixed(1)}" cy="${cy(val(y)).toFixed(1)}" r="${pk ? 5 : 3.6}" fill="${pk ? "var(--accent)" : small ? "var(--panel)" : "var(--dim)"}" stroke="${pk ? "var(--accent)" : "var(--dim)"}" stroke-width="${small ? 1.2 : 0}"><title>${esc(y.tip || "")}${small ? " (small sample)" : ""}</title></circle>${lab(y, i)}</g>`;
        })
        .join("");
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block" role="img" aria-label="${esc(M.lab)} per year">${axisTicksSVG(null, cy, null, [0, mx], [pad, pad, W - pad, H - pad], { ny: 3 })}<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/>${marks}${peak ? `<text x="${pad}" y="18" fill="#BCAFC0" font-size="10">${M.lowerBetter ? "Best" : "Peak"} ${peak.year}: ${fmtN(val(peak))} ${M.unit}</text>` : ""}</svg>`;
}
function metricSeg(defs, metric) {
  return `<div class="seg" role="group" aria-label="Metric">${Object.entries(defs)
    .map(
      ([k, m]) =>
        `<button data-m="${k}" class="${k === metric ? "on" : ""}" aria-pressed="${k === metric}">${m.lab}</button>`,
    )
    .join("")}</div>`;
}
/* One row of a distribution: every rated player's value as a faint tick, this player highlighted. */
function distStrip(values, v, label, lowerBetter, fmt) {
  const vs = values.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b);
  if (vs.length < 5 || v == null) return "";
  const lo = vs[Math.floor(vs.length * 0.01)],
    hi = vs[Math.ceil(vs.length * 0.99) - 1];
  const W = 520,
    H = 30,
    pad = 6,
    X = (t) => pad + ((Math.min(hi, Math.max(lo, t)) - lo) / (hi - lo || 1)) * (W - 2 * pad);
  const below = vs.filter((x) => x < v).length,
    pct = Math.round(
      (100 * (lowerBetter ? vs.length - below - 1 : below)) / Math.max(1, vs.length - 1),
    );
  const ticks = vs
    .map(
      (t) =>
        `<line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="9" y2="23" stroke="#E8A93A" stroke-opacity=".16"/>`,
    )
    .join("");
  const med = vs[Math.floor(vs.length / 2)];
  return `<div class="dist"><div class="dist-h"><span>${label}</span><span class="num">${fmt ? fmt(v) : fmtN(v)} <span class="dim">· better than ${Math.max(0, Math.min(100, pct))}%</span></span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="none" role="img" aria-label="${esc(label)}: ${fmtN(v)}, better than ${pct}% of rated players">${ticks}
    <line x1="${X(med).toFixed(1)}" x2="${X(med).toFixed(1)}" y1="5" y2="27" stroke="#BCAFC0" stroke-dasharray="2 2" stroke-opacity=".6"><title>median ${fmtN(med)}</title></line>
    <rect x="${(X(v) - 2.5).toFixed(1)}" y="3" width="5" height="24" rx="2" fill="#4FA3C7"/></svg>
    <div class="dist-f"><span>${fmtN(lowerBetter ? hi : lo)}</span><span>${lowerBetter ? "better →" : "← lower · higher →"}</span><span>${fmtN(lowerBetter ? lo : hi)}</span></div></div>`;
}

/* ===================== time filter ===================== */
function sinceOptions() {
  const m = meta(state.cohort),
    y1 = +String(m.coverage_to || "").slice(0, 4),
    y0 = +String(m.coverage_from || "").slice(0, 4);
  if (!y1) return [];
  const opts = [
    [0, "All time"],
    [y1 - 1, `Last 2 seasons (${y1 - 1}+)`],
    [y1 - 3, `Last 4 seasons (${y1 - 3}+)`],
    [y1 - 5, `Since ${y1 - 5}`],
    [2015, "Since 2015"],
    [2010, "Since 2010"],
  ];
  const seen = new Set();
  return opts.filter(([y]) => (y === 0 || (y > y0 && y <= y1)) && !seen.has(y) && seen.add(y));
}
function _agg(rows, since) {
  const a = {};
  rows.forEach((r) => {
    if (r[1] < since) return;
    for (let i = 2; i < r.length; i++) a[i] = (a[i] || 0) + r[i];
  });
  return a;
}
/* Filters: time window (state.since) and, for international cohorts, full members only (state.fm).
 * Both rebuild the cohort's player/bowler tables in the browser from per-season rows, then
 * recompute percentiles and archetypes over the filtered, rate-qualified set. Advanced
 * metrics (era index, clutch, ...) and similarity stay all-time and are labelled as such. */
const fmAvailable = () => false; // full-members data is a whole bundle now (<key>__fm), not recomputed here
const filtersOn = () => !!(state.since || (state.fm && fmAvailable()));
const filterKey = () => `${state.since || 0}|${state.fm && fmAvailable() ? 1 : 0}`;
