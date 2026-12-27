/* ===================== win probability (models trained in packages/analytics/cil_analytics/winprob.py) ===================== */
function ensureWinProb(cb) {
  lazyScript(
    "winprob.js",
    () => !!window.CIL_WINPROB,
    () => cb(window.CIL_WINPROB || null),
  );
}
/* Must mirror features() in winprob.py exactly. */
function winFeatures(inn, runs, balls, wkts, T, target) {
  const frac = Math.min(balls, T) / T,
    wl = Math.min(wkts, 10) / 10;
  if (inn === 1) {
    const s = runs / (T * 1.25);
    return [1, s, frac, wl, s * (1 - frac), wl * (1 - frac), frac * frac];
  }
  const need = Math.max(target - runs, 0),
    left = Math.max(T - balls, 1),
    rrr = Math.min((need * 6) / left, 36) / 10;
  return [1, rrr, wl, left / T, Math.log1p(need) / 5, ((1 - wl) * left) / T, rrr * wl];
}
/* P(the side batting first wins) at a given state; null when no model fits. */
function winProbFirst(model, inn, runs, balls, wkts, target) {
  if (!model) return null;
  const T = model.T;
  if (inn === 2) {
    if (runs >= target) return 0;
    if (wkts >= 10 || balls >= T) return 1;
  }
  const z = winFeatures(inn, runs, balls, wkts, T, target).reduce(
    (a, x, i) => a + x * model["inn" + inn][i],
    0,
  );
  const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
  return inn === 1 ? p : 1 - p;
}
/* Projected first-innings total from the lookup table in winprob.js. Mirrors project() in winprob.py. */
function projectTotal(model, runs, balls, wkts, fac) {
  const tab = model && model.proj;
  if (!tab) return null;
  const T = model.T,
    overs = Math.floor(T / 6);
  if (balls >= T || wkts >= 10) return runs;
  const k = Math.min(Math.floor(balls / 6), overs - 1),
    w = Math.min(wkts, 9),
    f = (balls % 6) / 6;
  const nxt = k + 1 < overs ? tab[k + 1][w] : 0;
  return runs + (tab[k][w] + (nxt - tab[k][w]) * f) * (fac || 1);
}
/* How much this competition outscores the format average lately (1 = average). */
function projFactor(model, meta) {
  const F = (model && model.proj_fac) || {},
    base = String(meta.key || "").replace(/__fm$/, "");
  return (meta.intl ? F.intl : F[base]) || 1;
}
function projSVG(series, final, refLab, title, col) {
  col = col || INN_COL[0];
  const W = CW(720),
    H = 190,
    pad = 38,
    n = series.length,
    all = series.concat([final]);
  const lo = Math.min(...all),
    hi = Math.max(...all),
    sp = hi - lo || 1,
    y0 = lo - sp * 0.1,
    y1 = hi + sp * 0.1;
  const X = (i) => pad + (i / Math.max(n - 1, 1)) * (W - 2 * pad),
    Y = (v) => H - pad - ((v - y0) / (y1 - y0)) * (H - 2 * pad);
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Projected total through the first innings">${axisTicksSVG(null, Y, null, [y0, y1], [pad, pad, W - pad, H - pad])}
    <line x1="${pad}" x2="${W - pad}" y1="${Y(final).toFixed(1)}" y2="${Y(final).toFixed(1)}" stroke="#5E5068" stroke-dasharray="4 4"/><text x="${W - pad}" y="${(Y(final) - 5).toFixed(1)}" text-anchor="end" fill="#978BA0" font-size="9.5">${esc(refLab)}</text>
    <polyline points="${series.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}" fill="none" stroke="${col}" stroke-width="2.2"/>
    ${series.map((v, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.2" fill="${col}"><title>${i ? "After over " + i : "Before the first ball"}: projected ${Math.round(v)}</title></circle>`).join("")}
    <text x="${pad + 4}" y="${pad - 8}" fill="${col}" font-size="10.5">${esc(title)}</text></svg>`;
}
const wpModel = (wp, fmt, gender) =>
  wp &&
  wp.models &&
  wp.models[`${fmt === "odi" ? "odi" : "t20"}_${gender === "female" ? "female" : "male"}`];
function winProbSVG(series, teamA, teamB, split) {
  const W = CW(720),
    H = 210,
    pad = 38,
    n = series.length;
  const X = (i) => pad + (i / Math.max(n - 1, 1)) * (W - 2 * pad),
    Y = (v) => H - pad - v * (H - 2 * pad);
  const pts = series.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
  const area = `M${X(0)},${Y(0.5)} L${pts.join(" L")} L${X(n - 1)},${Y(0.5)} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1]
    .map(
      (v) =>
        `<text x="${pad - 6}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" fill="#978BA0" font-size="9">${Math.round(v * 100)}%</text>`,
    )
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Win probability through the match">${ticks}
    <line x1="${pad}" y1="${Y(0.5)}" x2="${W - pad}" y2="${Y(0.5)}" stroke="#3D3048" stroke-dasharray="4 4"/>
    ${split ? `<line x1="${X(split)}" y1="${pad}" x2="${X(split)}" y2="${H - pad}" stroke="#3D3048"/><text x="${X(split) + 4}" y="${pad + 10}" fill="#978BA0" font-size="9.5">innings break</text>` : ""}
    <path d="${area}" fill="${INN_COL[0]}" fill-opacity=".12"/>
    <polyline points="${pts.join(" ")}" fill="none" stroke="${INN_COL[0]}" stroke-width="2.2"/>
    <text x="${pad + 4}" y="${pad - 8}" fill="${INN_COL[0]}" font-size="10.5">${esc(teamA)} winning ↑</text>
    <text x="${pad + 4}" y="${H - pad + 24}" fill="${INN_COL[1]}" font-size="10.5">${esc(teamB)} winning ↓</text></svg>`;
}
/* Live cards: one-line estimate for T20/ODI scores like "155/6 (18.2)". */
function parseScore(sc) {
  const m = /(\d+)(?:\/(\d+))?\s*\((\d+)(?:\.(\d))?\)/.exec(sc || "");
  if (!m) return null;
  return { runs: +m[1], wkts: m[2] == null ? 10 : +m[2], balls: +m[3] * 6 + (+m[4] || 0) };
}
function liveWinLine(m, wp) {
  const f = String(m.format || "").toLowerCase(),
    fmt = f.includes("odi") ? "odi" : f.includes("t20") ? "t20" : null;
  if (!fmt || !(m.teams || []).length) return "";
  const model = wpModel(
    wp,
    fmt,
    /women/i.test((m.title || "") + " " + (m.series || "")) ? "female" : "male",
  );
  const a = m.teams[0],
    b = m.teams[1],
    sa = parseScore(a && a.score),
    sb = parseScore(b && b.score);
  let pA = null;
  if (sa && !sb) pA = winProbFirst(model, 1, sa.runs, sa.balls, sa.wkts);
  else if (sa && sb) pA = winProbFirst(model, 2, sb.runs, sb.balls, sb.wkts, sa.runs + 1);
  if (pA == null || /won|tied|abandon|no result/i.test(m.status || "")) return "";
  const fav = pA >= 0.5 ? a.name : b.name,
    pct = Math.round(100 * Math.max(pA, 1 - pA));
  const ser = ((m.series || "") + " " + (m.title || "")).toLowerCase();
  const lg = (window.CIL_INDEX ? CIL_INDEX.cohorts : []).find(
    (x) => !x.intl && x.label && ser.includes(x.label.toLowerCase()),
  );
  const fac = lg ? projFactor(model, lg) : 1;
  let projHTML = "";
  if (sa && !sb && sa.balls >= 30) {
    const proj = projectTotal(model, sa.runs, sa.balls, sa.wkts, fac);
    if (proj != null)
      projHTML = `<div class="wpline" title="Runs so far plus the average still to come from this many overs and wickets, across every completed first innings in the data${lg ? ", scaled for " + esc(lg.label) : ""}."><span>Projected</span><b>${esc(a.name)} about ${Math.round(proj)}</b></div>`;
  } else if (sa && sb && sb.balls >= 30) {
    const proj = projectTotal(model, sb.runs, sb.balls, sb.wkts, fac),
      tgt = sa.runs + 1;
    if (proj != null)
      projHTML = `<div class="wpline" title="Where the chase would end at this rate if it ran the full distance (runs so far plus the average still to come). Not the same as the win chance."><span>On this pace</span><b>${esc(b.name)} about ${Math.round(proj)} (need ${tgt})</b></div>`;
  }
  return (
    projHTML +
    `<div class="wpline" title="Estimated from runs, balls and wickets with a model trained on every ${fmt.toUpperCase()} in Cricsheet. It doesn't know the teams or conditions."><span>Win chance</span><div class="wpbar"><span style="width:${(100 * pA).toFixed(0)}%"></span></div><b>${esc(fav)} ${pct}%</b></div>`
  );
}
