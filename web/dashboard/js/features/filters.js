function _index(rows, x) {
  const by = {};
  rows.forEach((r) => {
    const id = x.p[r[0]][0];
    (by[id] = by[id] || []).push(r);
  });
  return by;
}
/* The rows to use under the current filters: full-member subset when state.fm. */
function scopeRows(x) {
  if (!x) return null;
  if (state.fm && x.fm) {
    const f = x.fm;
    if (!f._byB) {
      f._byB = _index(f.yb, x);
      f._byW = _index(f.yw, x);
      f._bp = _index(f.bp, x);
      f._wp = _index(f.wp, x);
    }
    return { byB: f._byB, byW: f._byW, bp: f._bp, wp: f._wp, fm: true };
  }
  if (!x._bp) {
    x._bp = _index(x.bp || [], x);
    x._wp = _index(x.wp || [], x);
  }
  return { byB: x._byB, byW: x._byW, bp: x._bp, wp: x._wp, fm: false };
}
function _pctMap(entries, invert) {
  const xs = entries.filter((e) => e[1] != null && isFinite(e[1])).sort((a, b) => a[1] - b[1]),
    n = xs.length,
    out = {};
  if (n < 3) {
    xs.forEach((e) => (out[e[0]] = 50));
    return out;
  }
  xs.forEach((e, i) => {
    const p = ((i + 1) / n) * 100;
    out[e[0]] = +(invert ? 100 - p + 100 / n : p).toFixed(1);
  });
  return out;
}
const PH = ["powerplay", "middle", "death"],
  RPO_F = { t20: 8, odi: 5.5, test: 3.3 };
function filteredCohort(c, x, since, fm) {
  const m = c.meta,
    S = scopeRows(x),
    players = {},
    bowlers = {},
    nm = (id) => (x.p.find((p) => p[0] === id) || [])[1] || id;
  for (const id in S.byB) {
    const a = _agg(S.byB[id], since);
    if (!a[2]) continue;
    const base = c.players[id] || { name: nm(id), phases: {}, context: {} };
    const [balls, runs, outs, inns, f50, h100, fours, sixes, dots] = [
      a[2],
      a[3] || 0,
      a[4] || 0,
      a[5] || 0,
      a[6] || 0,
      a[7] || 0,
      a[8] || 0,
      a[9] || 0,
      a[10] || 0,
    ];
    players[id] = Object.assign({}, base, {
      balls,
      runs,
      outs,
      innings: inns,
      fifties: f50,
      hundreds: h100,
      sixes,
      avg: outs ? +(runs / outs).toFixed(1) : runs,
      sr: +((100 * runs) / balls).toFixed(1),
      boundary_pct: +((100 * (fours + sixes)) / balls).toFixed(1),
      dot_pct: +((100 * dots) / balls).toFixed(1),
      highest: "-",
      strike_rot: null,
      era_index: null,
      consistency: null,
      conversion: null,
      qualified: balls >= m.rate_min_bat,
      pct: null,
      archetype: null,
      _filtered: true,
    });
    if (fm) {
      // phase splits for the full-member scope (all seasons)
      const ph = {};
      (S.bp[id] || []).forEach((r) => {
        if (r[2] >= 12)
          ph[PH[r[1]]] = {
            balls: r[2],
            runs: r[3],
            outs: r[4],
            sr: +((100 * r[3]) / r[2]).toFixed(1),
            avg: r[4] ? +(r[3] / r[4]).toFixed(1) : r[3],
          };
      });
      players[id]._ph = ph;
    }
  }
  for (const id in S.byW) {
    const a = _agg(S.byW[id], since);
    if (!a[2]) continue;
    const base = c.bowlers[id] || { name: nm(id), phases: {} };
    const [balls, runs, w, dots, bnd] = [a[2], a[3] || 0, a[4] || 0, a[5] || 0, a[6] || 0];
    const b = (bowlers[id] = Object.assign({}, base, {
      balls,
      runs,
      wickets: w,
      economy: +((6 * runs) / balls).toFixed(2),
      bowl_avg: w ? +(runs / w).toFixed(1) : null,
      bowl_sr: w ? +(balls / w).toFixed(1) : null,
      dot_pct: +((100 * dots) / balls).toFixed(1),
      bnd_pct: +((100 * bnd) / balls).toFixed(1),
      era_index: null,
      qualified: balls >= m.rate_min_bowl,
      pct: null,
      archetype: null,
      _filtered: true,
    }));
    if (fm) {
      // phase economy for the full-member scope drives Bowl-to and the archetype
      const ph = {};
      (S.wp[id] || []).forEach((r) => {
        if (r[2] >= 18)
          ph[PH[r[1]]] = {
            balls: r[2],
            economy: +((6 * r[3]) / r[2]).toFixed(2),
            wickets: r[4],
            dot_pct: +((100 * r[5]) / r[2]).toFixed(1),
          };
      });
      b.phases = ph;
      const tot = (S.wp[id] || []).reduce((s, r) => s + r[2], 0) || 1,
        share = {};
      (S.wp[id] || []).forEach((r) => {
        share[PH[r[1]]] = +((100 * r[2]) / tot).toFixed(1);
      });
      b.phase_share = share;
    }
  }
  // percentiles + archetypes over the filtered, rate-qualified pool (same rules as pipeline.py)
  const qb = Object.entries(players).filter(([, p]) => p.qualified),
    qw = Object.entries(bowlers).filter(([, b]) => b.qualified);
  const bm = [
      ["avg", 0],
      ["sr", 0],
      ["boundary_pct", 0],
      ["dot_pct", 1],
    ],
    wm = [
      ["economy", 1],
      ["bowl_sr", 1],
      ["dot_pct", 0],
    ];
  bm.forEach(([k, inv]) => {
    const pc = _pctMap(
      qb.map(([id, p]) => [id, p[k]]),
      inv,
    );
    qb.forEach(([id, p]) => {
      (p.pct = p.pct || {})[k] = pc[id];
    });
  });
  wm.forEach(([k, inv]) => {
    const pc = _pctMap(
      qw.map(([id, b]) => [id, b[k]]),
      inv,
    );
    qw.forEach(([id, b]) => {
      if (pc[id] != null) (b.pct = b.pct || {})[k] = pc[id];
    });
  });
  const rpo = RPO_F[m.format] || 6,
    arch = {};
  qb.forEach(([id, p]) => {
    const pc = p.pct,
      dsr = ((p._ph || p.phases || {}).death || {}).sr || 0;
    p.archetype =
      pc.sr >= 70 && pc.boundary_pct >= 65
        ? "Aggressor"
        : pc.avg >= 70 && pc.sr < 50
          ? "Anchor"
          : pc.sr >= 75 && dsr >= rpo * 18
            ? "Finisher"
            : pc.avg >= 60 && pc.sr >= 55
              ? "Accumulator"
              : "Rotator";
    arch[p.archetype] = (arch[p.archetype] || 0) + 1;
  });
  qw.forEach(([id, b]) => {
    const pc = b.pct || {},
      sh = b.phase_share || {},
      lim = m.format !== "test";
    b.archetype =
      lim && (sh.death || 0) >= 30 && (pc.economy || 0) >= 45
        ? "Death specialist"
        : lim && (sh.powerplay || 0) >= 45 && (pc.economy || 0) >= 45
          ? "Powerplay specialist"
          : (pc.bowl_sr || 0) >= 70
            ? "Strike bowler"
            : (pc.economy || 0) >= 70
              ? "Holder"
              : "Workhorse";
  });
  const top = (src, k, asc, qual) =>
    Object.entries(src)
      .filter(([, p]) => p[k] != null && (!qual || p.qualified))
      .sort((a, b) => (asc ? a[1][k] - b[1][k] : b[1][k] - a[1][k]))
      .slice(0, 500)
      .map(([pid, p]) => ({ pid, name: p.name, value: p[k] }));
  const records = {
    most_runs: top(players, "runs"),
    most_sixes: top(players, "sixes"),
    most_hundreds: top(players, "hundreds"),
    most_fifties: top(players, "fifties"),
    most_innings: top(players, "innings"),
    most_wickets: top(bowlers, "wickets"),
    highest_avg: top(players, "avg", 0, 1),
    highest_sr: top(players, "sr", 0, 1),
    best_economy: top(bowlers, "economy", 1, 1),
    best_bowl_sr: top(bowlers, "bowl_sr", 1, 1),
    best_dot_pct_bowl: top(bowlers, "dot_pct", 0, 1),
  };
  return Object.assign({}, c, {
    players,
    bowlers,
    records,
    partnerships: null,
    spells: null,
    outliers: null,
    bowl_outliers: null,
    meta: Object.assign({}, m, {
      n_batters: Object.keys(players).length,
      n_bowlers: Object.keys(bowlers).length,
      n_qual_bat: qb.length,
      n_qual_bowl: qw.length,
      archetypes: arch,
    }),
  });
}
/* The filtered cohort for the current filters (memoised per filter combination). */
function getFiltered() {
  const key = dataKey(),
    x = _X[key],
    fk = filterKey();
  if (!x._flt || x._flt.k !== fk)
    x._flt = { k: fk, c: filteredCohort(COH[key], x, state.since || 0, state.fm && fmAvailable()) };
  return x._flt.c;
}
function filterBanner() {
  const m = meta(state.cohort),
    bits = [];
  if (state.fm && fmAvailable()) bits.push("matches between ICC full members only");
  if (state.since) bits.push(`${state.since}–${String(m.coverage_to || "").slice(0, 4)}`);
  return `<div class="cov sinceban"><b>Showing ${bits.join(", ")}.</b> Totals, rates, percentiles and archetypes are recomputed for this selection; advanced metrics, similar players and matchup lists on profiles stay unfiltered. <button type="button" class="clrsince">Clear filters</button></div>`;
}
function _wireClear(b) {
  b.querySelector(".clrsince").onclick = (e) => {
    e.preventDefault();
    state.since = 0;
    state.fm = false;
    render();
  };
}
