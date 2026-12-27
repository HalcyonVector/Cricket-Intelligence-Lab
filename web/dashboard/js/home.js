function discovery(c) {
  const m = c.meta,
    P = c.players || {},
    lab = compLabel(m);
  const B = (k, f, d, need) => _board(c, k, f, d, need) || [];
  const T = [];
  let x, p;
  if ((x = B("bat", "collapse_resist", "desc", "collapse_balls")[0]) && x.value > 105) {
    p = P[x.pid] || {};
    T.push({
      pid: x.pid,
      head: `${x.name} barely flinches in a collapse`,
      body: `Keeps a strike rate <b>${x.value - 100}% above their own norm</b> once the innings is 3+ wickets down - the most collapse-proof batter in ${lab}.`,
      conf: _conf(p.collapse_balls || 0, 800, 300),
    });
  }
  if ((x = B("bat", "pressure_sr", "desc")[0]) && x.value > 105) {
    p = P[x.pid] || {};
    T.push({
      pid: x.pid,
      head: `${x.name} speeds up when it matters most`,
      body: `Scores <b>${x.value - 100}% faster under pressure</b> than in routine passages - the highest pressure strike rate in ${lab}.`,
      conf: _conf(p.pressure_balls || 0, 1500, 500),
    });
  }
  if ((x = B("bat", "era_index", "desc")[0]) && x.value > 105) {
    p = P[x.pid] || {};
    T.push({
      pid: x.pid,
      head: `${x.name} towers over their era`,
      body: `Outperforms the typical ${lab} batter of the same period by <b>${x.value - 100}%</b> on an era-adjusted basis.`,
      conf: _conf(p.balls || 0, 3000, 1000),
    });
  }
  if ((x = B("bat", "win_sr_ratio", "desc")[0]) && x.value > 103)
    T.push({
      pid: x.pid,
      head: `${x.name} shows up on the big day`,
      body: `Lifts strike rate <b>${x.value - 100}% in wins</b> versus the rest - the biggest winning-day gear-change in ${lab}.`,
      conf: "Medium",
    });
  if ((x = B("bat", "clutch_index", "desc")[0]) && x.value > 105)
    T.push({
      pid: x.pid,
      head: `${x.name} is the clutch leader of ${lab}`,
      body: `A clutch index of <b>${x.value}</b> - runs keep flowing precisely as wickets tumble at the other end.`,
      conf: "High",
    });
  if ((x = B("bat", "partner_dep", "asc")[0])) {
    p = P[x.pid] || {};
    if (p.top_partner)
      T.push({
        pid: x.pid,
        head: `${x.name} carries the innings alone`,
        body: `The least partner-dependent batter in ${lab} - only <b>${p.top_partner_share}%</b> of runs came in stands with ${esc(p.top_partner)}.`,
        conf: "High",
      });
  }
  if ((x = B("bowl", "bowl_sr", "asc")[0]))
    T.push({
      pid: x.pid,
      head: `${x.name} strikes faster than anyone`,
      body: `Takes a wicket every <b>${x.value} balls</b> - the sharpest strike rate among frontline bowlers in ${lab}.`,
      conf: "High",
    });
  const good = T.filter((t) => t.conf !== "Low");
  const pool = good.length ? good : T;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
function scatterSVG(c) {
  const o = c.outliers && c.outliers.avg_vs_sr;
  if (!o || !o.points || !o.points.length) return '<div class="note">No data.</div>';
  const pts = o.points.filter((p) => !_isId(p.name)),
    W = CW(560),
    H = 300,
    pad = 42;
  if (!pts.length) return '<div class="note">No data.</div>';
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y);
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(...ys),
    ymax = Math.max(...ys);
  const X = (v) => pad + ((v - xmin) / (xmax - xmin || 1)) * (W - 2 * pad),
    Y = (v) => H - pad - ((v - ymin) / (ymax - ymin || 1)) * (H - 2 * pad);
  const dots = pts
    .map((p) => {
      const fl = p.flag;
      return `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${fl ? 4.4 : 2.3}" fill="${fl ? "var(--wk)" : "#E8A93A"}" fill-opacity="${fl ? 0.95 : 0.38}" ${p.pid ? `class="spt" data-pid="${p.pid}"` : ""}><title>${esc(p.name)} - avg ${p.x}, SR ${p.y}</title></circle>`;
    })
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">
    ${axisTicksSVG(X, Y, [xmin, xmax], [ymin, ymax], [pad, pad, W - pad, H - pad])}
    <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/><line x1="${pad}" y1="${pad}" x2="${pad}" y2="${H - pad}" stroke="#3D3048"/>
    <text x="${W / 2}" y="${H - 4}" text-anchor="middle" fill="#978BA0" font-size="10">Average →</text>
    <text x="10" y="${H / 2}" transform="rotate(-90 10 ${H / 2})" text-anchor="middle" fill="#978BA0" font-size="10">Strike rate →</text>
    ${dots}</svg>`;
}
function galaxySVG(c) {
  const ps = Object.entries(c.players || {})
    .filter(([id, p]) => p.qualified && p.pct && p.pct.sr != null && p.pct.avg != null)
    .sort((a, b) => (b[1].runs || 0) - (a[1].runs || 0))
    .slice(0, 220);
  if (!ps.length) return '<div class="note">No data.</div>';
  const W = CW(560),
    H = 320,
    pad = 36;
  const X = (v) => pad + (v / 100) * (W - 2 * pad),
    Y = (v) => H - pad - (v / 100) * (H - 2 * pad);
  const dots = ps
    .map(
      ([id, p]) =>
        `<circle cx="${X(p.pct.sr).toFixed(1)}" cy="${Y(p.pct.avg).toFixed(1)}" r="3.5" fill="${ARCH_COLOR[p.archetype] || "#9AA0A8"}" fill-opacity="0.78" class="spt" data-pid="${id}"><title>${esc(p.name)} - ${p.archetype || ""} (avg %ile ${p.pct.avg}, SR %ile ${p.pct.sr})</title></circle>`,
    )
    .join("");
  const leg = Object.keys(ARCH_COLOR)
    .map((k) => `<span><span class="sw" style="background:${ARCH_COLOR[k]}"></span>${k}</span>`)
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">
    ${axisTicksSVG(X, Y, [0, 100], [0, 100], [pad, pad, W - pad, H - pad], { nx: 4, ny: 4 })}
    <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/><line x1="${pad}" y1="${pad}" x2="${pad}" y2="${H - pad}" stroke="#3D3048"/>
    <text x="${W / 2}" y="${H - 4}" text-anchor="middle" fill="#978BA0" font-size="10">Strike-rate percentile →</text>
    <text x="10" y="${H / 2}" transform="rotate(-90 10 ${H / 2})" text-anchor="middle" fill="#978BA0" font-size="10">Average percentile →</text>
    ${dots}</svg><div class="legend" style="margin-top:8px">${leg}</div>`;
}
function wireSpt(root) {
  root.querySelectorAll(".spt").forEach((e) => {
    const id = e.getAttribute("data-pid");
    if (id) {
      e.style.cursor = "pointer";
      e.onclick = () => {
        state.player = id;
        render();
      };
    }
  });
}
function homeView(app) {
  const c = cur(),
    m = c.meta,
    lab = compLabel(m);
  const d = discovery(c);
  const hero = $(`<div class="dhero">
    
    <div class="dh-lbl">Discovery</div>
    ${
      d
        ? `<div class="dh-head">${esc(d.head)}</div><div class="dh-body">${d.body}</div>
       <div class="dh-meta"><span class="conf conf-${d.conf.toLowerCase()}">Confidence · ${d.conf}</span><span class="dim">${lab}</span></div>`
        : `<div class="dh-head">Select a competition to surface a discovery.</div>`
    }</div>`);
  if (d && d.pid) {
    const go = () => {
      state.player = d.pid;
      render();
    };
    hero.onclick = go;
    hero.tabIndex = 0;
    hero.setAttribute("role", "link");
    hero.setAttribute("aria-label", "Open " + (d.head || "this player"));
    hero.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    };
  }
  if (d) {
    hero._disc = d;
  }
  app.appendChild(hero);
  const cols = [
    {
      ic: icn("bolt"),
      t: "Most clutch",
      u: "knockout SR vs overall, ×100",
      b: ["bat", "clutch_index", "desc"],
      none: "No batter has faced enough balls in knockout matches here.",
    },
    {
      ic: icn("shield"),
      t: "Collapse-proof",
      u: "SR after a collapse vs overall, ×100",
      b: ["bat", "collapse_resist", "desc", "collapse_balls"],
      none: "Not calculated for this competition.",
    },
    {
      ic: icn("target"),
      t: "Strike bowlers",
      u: "balls per wicket",
      b: ["bowl", "bowl_sr", "asc"],
    },
  ];
  const trend = $(
    `<div class="panel" style="margin-top:14px"><div class="sechead" style="margin:0 0 12px">Trending research ${infoIcon(SHRINK_TIP)}</div><div class="trend"></div></div>`,
  );
  trend.querySelector(".trend").innerHTML = cols
    .map((col) => {
      const rows = _board(c, col.b[0], col.b[1], col.b[2], col.b[3]).slice(0, 5);
      const dp = Math.min(
          2,
          Math.max(0, ...rows.map((v) => (String(v.value).split(".")[1] || "").length)),
        ),
        f = (v) => (+v).toFixed(dp);
      return `<div class="trcol"><div class="trh">${col.ic} ${col.t}</div>${col.u ? `<div class="tru">${col.u}</div>` : ""}${rows.length ? `<div class="trrow trhead" aria-hidden="true"><span class="rank"></span><span class="plink"></span><span class="num">Score</span><span class="raw">Raw</span></div>` : ""}${rows.map((x, i) => `<div class="trrow"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><a class="plink" data-pid="${x.pid}">${esc(x.name)}</a><b class="num" title="Confidence-adjusted score">${f(x.adj)}</b><span class="raw num" title="Raw value">${f(x.value)}</span></div>`).join("") || `<div class="note">${col.none || "No data for this competition."}</div>`}</div>`;
    })
    .join("");
  app.appendChild(trend);
  const viz = $(`<div class="grid bento" style="margin-top:14px"></div>`);
  viz.appendChild(
    $(
      `<div class="panel s6"><h2>Outlier map <span class="r">average against strike rate, outliers in pink</span></h2>${scatterSVG(c)}</div>`,
    ),
  );
  viz.appendChild(
    $(
      `<div class="panel s6"><h2>Archetype galaxy <span class="r">every qualified batter, by percentile</span></h2>${galaxySVG(c)}</div>`,
    ),
  );
  app.appendChild(viz);
  app.appendChild($(`<div class="methnote">${HOME_NOTE}</div>`));
  const avail = DISCOVER.filter((x) => _board(c, x.kind, x.f, x.dir, x.need).length);
  const dwrap = $(
    `<div><div class="sechead">Explore by trait ${infoIcon(SHRINK_TIP)}</div><div class="disc"></div><div id="ddpanel"></div></div>`,
  );
  dwrap.querySelector(".disc").innerHTML = avail
    .map((x, i) => {
      const top = _board(c, x.kind, x.f, x.dir, x.need)[0] || {};
      return `<div class="dcard" data-i="${i}" title="${esc(x.d || "")}"><div class="dic">${x.ic}</div><div class="dt">${x.t}</div><div class="dtop"><span>${esc(top.name || "")}</span> <b class="num">${top.value ?? ""}</b></div></div>`;
    })
    .join("");
  app.appendChild(dwrap);
  const dd = dwrap.querySelector("#ddpanel");
  dwrap.querySelectorAll(".dcard").forEach(
    (card) =>
      (card.onclick = () => {
        const x = avail[+card.dataset.i],
          rows = _board(c, x.kind, x.f, x.dir, x.need).slice(0, 20);
        dwrap.querySelectorAll(".dcard").forEach((z) => z.classList.toggle("on", z === card));
        const dp = Math.min(
            2,
            Math.max(0, ...rows.map((v) => (String(v.value).split(".")[1] || "").length)),
          ),
          fx = (v) => (+v).toFixed(dp);
        const ad = rows.map((v) => v.adj),
          lo = Math.min(...ad),
          hi = Math.max(...ad),
          asc = x.dir === "asc",
          w = (v) => 12 + 88 * (hi === lo ? 1 : (asc ? hi - v.adj : v.adj - lo) / (hi - lo));
        dd.innerHTML = `<div class="panel" style="margin-top:12px"><h2>${x.ic} ${x.t} <span class="r">${x.d}, ${lab}</span></h2><div class="minibar ddhead" aria-hidden="true"><span class="rank"></span><span></span><span></span><span class="num">Score</span><span class="raw">Raw</span></div>${rows.map((v, i) => `<div class="minibar ddrow"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><a class="plink" data-pid="${v.pid}">${esc(v.name)}</a><div class="bar"><span style="width:${w(v).toFixed(1)}%"></span></div><span class="num" title="Confidence-adjusted score">${fx(v.adj)}</span><span class="raw num" title="Raw value">${fx(v.value)}</span></div>`).join("")}<p class="note" style="margin-top:10px">Bars show the confidence-adjusted score, relative to the rest of this list.</p></div>`;
        wirePlinks(dd);
        if (dd.scrollIntoView) dd.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }),
  );
  // key competitions as cards; the rest live in the header dropdown
  const KEY = [
    "t20i_men",
    "odi_men",
    "test_men",
    "t20i_women",
    "odi_women",
    "test_women",
    "indian_premier_league",
    "big_bash_league",
    "caribbean_premier_league",
    "the_hundred",
    "sa20",
    "vitality_blast",
    "county_championship",
    "bangladesh_premier_league",
    "major_league_cricket",
  ];
  const byKey = {};
  IDX.cohorts.forEach((x) => (byKey[x.key] = x));
  let keyCohorts = KEY.map((k) => byKey[k]).filter(Boolean);
  if (keyCohorts.length < 10) keyCohorts = IDX.cohorts.slice(0, 12);
  const rest = IDX.cohorts.length - keyCohorts.length;
  const sw = $(
    `<div><div class="sechead">Competitions <span class="dim">· ${keyCohorts.length} shown${rest > 0 ? ` · ${rest} more in the selector above` : ""}</span></div><div class="cohort-cards"></div></div>`,
  );
  sw.querySelector(".cohort-cards").innerHTML = keyCohorts
    .map(
      (mm) =>
        `<div class="ccard${mm.key === state.cohort ? " on" : ""}" data-k="${mm.key}"><span class="fmtpill" style="background:${FMT_COLOR[mm.format] || "#888"}22;color:${FMT_COLOR[mm.format] || "#aaa"}">${(mm.format || "").toUpperCase()}</span><div class="t">${esc(mm.label)}</div><div class="m">${(mm.n_batters || 0).toLocaleString()} batters · ${(mm.matches || 0).toLocaleString()} matches${mm.coverage_from ? ` · ${String(mm.coverage_from).slice(0, 4)}–${String(mm.coverage_to).slice(0, 4)}` : ""}</div></div>`,
    )
    .join("");
  sw.querySelectorAll(".ccard").forEach(
    (z) =>
      (z.onclick = () => {
        state.cohort = z.dataset.k;
        state.player = null;
        state.bowler = null;
        state.venue = state.team = state.match = null;
        render();
      }),
  );
  app.appendChild(sw);
  wirePlinks(app);
  wireSpt(app);
}
