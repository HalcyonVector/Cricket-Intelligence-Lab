/* ===================== SIMILARITY NETWORK ===================== */
function nearestPeers(c, pid, K) {
  const fmt = c.meta.format,
    P = c.players || {},
    f = P[pid];
  if (!f || !f.pct) return [];
  const KEYS = [
    "avg",
    "sr",
    "boundary_pct",
    "dot_pct",
    "strike_rot",
    "conversion",
    "consistency",
    "accel_index",
    "pressure_sr",
    "clutch_index",
    "collapse_resist",
    "partner_dep",
  ];
  const gv = (p) => KEYS.map((k) => (p.pct && p.pct[k] != null ? p.pct[k] : 50)),
    fv = gv(f);
  const _f = (fmt || "").toLowerCase(),
    minb = _f === "test" ? 2500 : _f === "odi" ? 1500 : 500,
    out = [];
  for (const id in P) {
    if (id === pid) continue;
    const p = P[id];
    if (!p.qualified || !p.pct || _isId(p.name) || (p.balls || 0) < minb) continue;
    const v = gv(p);
    let s = 0;
    for (let i = 0; i < KEYS.length; i++) {
      const dd = fv[i] - v[i];
      s += dd * dd;
    }
    out.push({ pid: id, name: p.name, dist: Math.sqrt(s) });
  }
  out.sort((a, b) => a.dist - b.dist);
  return out
    .slice(0, K || 7)
    .map((o) => ({ pid: o.pid, name: o.name, score: Math.exp(-o.dist / 180) }));
}
function _egoNet(c, pid) {
  const P = c.players || {},
    focal = P[pid];
  if (!focal) return '<div class="note">No data for this player.</div>';
  if (!focal.pct)
    return '<div class="note">Similarity uses batting profile; this player has no batting percentile data (likely a specialist bowler).</div>';
  const sims = nearestPeers(c, pid, 8);
  if (!sims.length) return '<div class="note">No credible peers found in this cohort.</div>';
  const W = 720,
    H = 470,
    cx = W / 2,
    cy = H / 2,
    R = 162;
  const scs = sims.map((s) => s.score),
    smin = Math.min(...scs),
    smax = Math.max(...scs);
  let edges = "",
    nodes = "";
  sims.forEach((s, i) => {
    const a = (i / sims.length) * 2 * Math.PI - Math.PI / 2,
      x = cx + R * Math.cos(a),
      y = cy + R * Math.sin(a);
    const t = (s.score - smin) / (smax - smin || 1),
      wdt = (1.2 + t * 3).toFixed(1);
    edges += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#E8A93A" stroke-opacity="${(0.25 + t * 0.5).toFixed(2)}" stroke-width="${wdt}"/>`;
    const col = ARCH_COLOR[(P[s.pid] || {}).archetype] || "#E8A93A";
    nodes += `<g class="netn" data-pid="${s.pid}" style="cursor:pointer"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" fill="${col}" fill-opacity=".9"/><text x="${x.toFixed(1)}" y="${(y + 30).toFixed(1)}" text-anchor="middle" fill="#ECEDEE" font-size="10.5" font-weight="600">${esc(s.name)}</text><text x="${x.toFixed(1)}" y="${(y + 42).toFixed(1)}" text-anchor="middle" fill="#A898AC" font-size="9.5">${Math.round(s.score * 100)}% similar</text></g>`;
  });
  const fcol = ARCH_COLOR[focal.archetype] || "#E8A93A";
  nodes += `<g><circle cx="${cx}" cy="${cy}" r="30" fill="${fcol}"/><circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="#fff" stroke-opacity=".5"/><text x="${cx}" y="${cy + 50}" text-anchor="middle" fill="#fff" font-size="13" font-weight="760">${esc(focal.name)}</text></g>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${edges}${nodes}</svg>`;
}
function teamsView(app) {
  const c = cur(),
    m = c.meta;
  app.appendChild(
    $(
      `<div><h1>Teams</h1><p class="sub">Win-loss record by team for ${gLabel(m)} ${(m.format || "").toUpperCase()}, from ball-by-ball match results.</p></div>`,
    ),
  );
  const render = (ts) => {
    if (!ts || !ts.length) {
      app.appendChild(
        $(
          '<div class="cov">No team records yet - run <span class="num">scripts/build_all.py</span> to generate them.</div>',
        ),
      );
      return;
    }
    const cols = [
      ["team", "Team", 0],
      ["matches", "Matches", 1],
      ["wins", "Wins", 1],
      ["winpct", "Win %", 1],
    ];
    const dt = dataTable({
      cols,
      rows: ts.slice(),
      sortKey: "matches",
      per: 30,
      getVal: (v, k) => v[k],
      rowHTML: (v) =>
        `<tr><td>${esc(v.team)}</td><td class="n">${v.matches}</td><td class="n">${v.wins}</td><td class="n">${v.winpct}%</td></tr>`,
      empty: "no teams",
    });
    const panel = $('<div class="panel"></div>');
    panel.appendChild(dt.el);
    app.appendChild(panel);
  };
  if (c.teams && c.teams.length) {
    render(c.teams);
    return;
  } // static (after rebuild)
  if (location.protocol.indexOf("http") !== 0) {
    render([]);
    return;
  } // file:// and not rebuilt
  const box = $(
    '<div class="loadbox"><div class="spinner"></div><div>Computing team records…</div></div>',
  );
  app.appendChild(box);
  const qs = new URLSearchParams({ fmt: m.format || "" });
  if (m.intl) {
    qs.set("intl", "1");
    if (m.gender) qs.set("gender", m.gender);
    qs.set(
      "xleagues",
      IDX.cohorts
        .filter((x) => !x.intl)
        .map((x) => x.label)
        .filter(Boolean)
        .join("|"),
    );
  } else {
    qs.set("league", m.label || "");
  }
  fetch(API_BASE + "/api/teams?" + qs.toString(), { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      box.remove();
      render((d && d.teams) || []);
    })
    .catch(() => {
      box.remove();
      render([]);
    });
}
function networkView(app) {
  const c = cur(),
    P = c.players || {};
  const bats = Object.entries(P)
    .filter(([id, p]) => p.qualified && p.pct)
    .sort((a, b) => (b[1].runs || 0) - (a[1].runs || 0));
  if (!bats.length) {
    app.appendChild($("<div><h1>Similarity Network</h1></div>"));
    app.appendChild($('<div class="cov">No batting profile data in this cohort.</div>'));
    return;
  }
  if (!state.netPlayer || !P[state.netPlayer] || !P[state.netPlayer].pct)
    state.netPlayer = bats[0][0];
  app.appendChild(
    $(
      `<div><h1>Similarity Network</h1><p class="sub">Each batter linked to their nearest statistical peers across 12 percentile metrics - only players with enough innings to judge are included. Search a batter or click a node to re-centre.</p></div>`,
    ),
  );
  const names = bats.map(([id, p]) => p.name),
    nameToId = {};
  bats.forEach(([id, p]) => {
    if (!(p.name in nameToId)) nameToId[p.name] = id;
  });
  const bar = $(
    `<div class="swrap2 ac" style="position:relative;z-index:40;max-width:360px;margin:2px 0 14px"><input id="netq" placeholder="Search any batter…" autocomplete="off" style="background:transparent;border:none;outline:none;color:var(--ink);padding:9px 4px;font-size:13px;width:100%"/><div class="aclist" style="display:none"></div></div>`,
  );
  app.appendChild(bar);
  const panel = $(`<div class="panel">${_egoNet(c, state.netPlayer)}</div>`);
  app.appendChild(panel);
  autocomplete(bar.querySelector("#netq"), names, (nm) => {
    if (nm && nameToId[nm]) {
      state.netPlayer = nameToId[nm];
      render();
    }
  });
  panel.querySelectorAll(".netn").forEach(
    (g) =>
      (g.onclick = () => {
        state.netPlayer = g.getAttribute("data-pid");
        render();
      }),
  );
}
