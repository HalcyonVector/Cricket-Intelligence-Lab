/* ================= PLAYERS (paginated, all batters) ================= */
function playersView(app) {
  const c = cur(),
    m = c.meta;
  Object.entries(c.players).forEach(([id, p]) => {
    p._id = id;
  });
  app.appendChild(
    $(
      `<div><h1>Batters</h1><p class="sub">All ${m.n_batters.toLocaleString()} batters in coverage. Filter, sort any column, page through below. Click a row for the full report.</p></div>`,
    ),
  );
  const archs = [
    "All",
    ...[
      ...new Set(
        Object.values(c.players)
          .map((p) => p.archetype)
          .filter(Boolean),
      ),
    ],
  ];
  const panel = $(`<div class="panel">
    <div class="toolbar">
      <div class="field"><span class="flab">Search</span><div class="swrap2"><input id="pq" placeholder="player name…"/></div></div>
      <div class="field"><span class="flab">Archetype</span><div class="selwrap"><select id="parch">${archs.map((a) => `<option>${a}</option>`).join("")}</select></div></div>
      <div class="field"><span class="flab">Sample</span><div class="seg" id="pseg"><button data-v="all" class="on">All players</button><button data-v="rated">Rated (${m.rate_min_bat}+ balls)</button></div></div>
      <span class="count" id="pc"></span>
    </div><div id="pt"></div></div>`);
  app.appendChild(panel);
  const cols = [
    ["name", "Player", 0],
    ["archetype", "Archetype", 0],
    ["runs", "Runs", 1],
    ["innings", "Inn", 1],
    ["avg", "Avg", 1],
    ["sr", "SR", 1],
    ["strike_rot", "Rot%", 1],
    ["boundary_pct", "Bnd%", 1],
    ["dot_pct", "Dot%", 1],
    ["era_index", "Era", 1],
    ["fifties", "50s", 1],
    ["hundreds", "100s", 1],
    ["highest", "HS", 1],
  ];
  let q = "",
    arch = "All",
    rated = false;
  const curRows = () =>
    Object.values(c.players).filter(
      (p) =>
        (!rated || p.qualified) &&
        (arch === "All" || p.archetype === arch) &&
        (!q || p.name.toLowerCase().includes(q)),
    );
  const dt = dataTable({
    cols,
    rows: curRows(),
    sortKey: "runs",
    per: 25,
    getVal: (p, k) => (k === "name" ? p.name : k === "archetype" ? p.archetype || "zz" : p[k]),
    rowHTML: (p) =>
      `<tr class="cl" data-pid="${p._id}"><td>${esc(p.name)} ${p.qualified ? "" : '<span class="badge">low n</span>'}</td><td>${archPill(p.archetype)}</td><td class="n">${p.runs.toLocaleString()}</td><td class="n">${p.innings}</td><td class="n">${fmtN(p.avg)}</td><td class="n">${fmtN(p.sr)}</td><td class="n">${fmtN(p.strike_rot)}</td><td class="n">${fmtN(p.boundary_pct)}</td><td class="n">${fmtN(p.dot_pct)}</td><td class="n">${p.era_index == null ? "-" : p.era_index}</td><td class="n">${p.fifties}</td><td class="n">${p.hundreds}</td><td class="n">${p.highest}</td></tr>`,
    onRow: (p, tr) => {
      tr.onclick = () => {
        state.player = p._id;
        render();
      };
    },
    empty: "no players match these filters",
  });
  panel.querySelector("#pt").appendChild(dt.el);
  const refresh = () => {
    const r = curRows();
    panel.querySelector("#pc").textContent = `${r.length.toLocaleString()} shown`;
    dt.setRows(r);
  };
  refresh();
  panel.querySelector("#pq").oninput = (e) => {
    q = e.target.value.toLowerCase().trim();
    refresh();
  };
  panel.querySelector("#parch").onchange = (e) => {
    arch = e.target.value;
    refresh();
  };
  panel.querySelectorAll("#pseg button").forEach(
    (b) =>
      (b.onclick = () => {
        rated = b.dataset.v === "rated";
        panel.querySelectorAll("#pseg button").forEach((x) => x.classList.toggle("on", x === b));
        refresh();
      }),
  );
}

/* ================= BOWLING ================= */
function bowlersView(app) {
  const c = cur(),
    m = c.meta,
    B = c.bowlers || {};
  Object.entries(B).forEach(([id, b]) => {
    b._id = id;
  });
  app.appendChild(
    $(
      `<div><h1>Bowlers</h1><p class="sub">All ${(m.n_bowlers || Object.keys(B).length).toLocaleString()} bowlers in coverage. Sort any column, page below. Click a row for the full report.</p></div>`,
    ),
  );
  const panel = $(`<div class="panel"><div class="toolbar">
    <div class="field"><span class="flab">Search</span><div class="swrap2"><input id="bq" placeholder="bowler name…"/></div></div>
    <div class="field"><span class="flab">Sample</span><div class="seg" id="bseg"><button data-v="all" class="on">All bowlers</button><button data-v="rated">Rated (${m.rate_min_bowl}+ balls)</button></div></div>
    <span class="count" id="bc"></span>
  </div><div id="bt"></div></div>`);
  app.appendChild(panel);
  const cols = [
    ["name", "Bowler", 0],
    ["wickets", "Wkts", 1],
    ["balls", "Balls", 1],
    ["economy", "Econ", 1],
    ["bowl_avg", "Avg", 1],
    ["bowl_sr", "SR", 1],
    ["dot_pct", "Dot%", 1],
    ["bnd_pct", "Bnd%", 1],
    ["era_index", "Era", 1],
  ];
  let q = "",
    rated = false;
  const rowsOf = () =>
    Object.values(B).filter(
      (b) =>
        b.name &&
        !_isId(b.name) &&
        (!rated || b.qualified) &&
        (!q || b.name.toLowerCase().includes(q)),
    );
  const dt = dataTable({
    cols,
    rows: rowsOf(),
    sortKey: "wickets",
    per: 25,
    getVal: (b, k) => (k === "name" ? b.name : b[k]),
    rowHTML: (b) =>
      `<tr class="cl" data-pid="${b._id}"><td>${esc(b.name)} ${b.qualified ? "" : '<span class="badge">low n</span>'}</td><td class="n">${b.wickets}</td><td class="n dim">${b.balls.toLocaleString()}</td><td class="n"><b>${fmtN(b.economy)}</b></td><td class="n">${fmtN(b.bowl_avg)}</td><td class="n">${fmtN(b.bowl_sr)}</td><td class="n">${fmtN(b.dot_pct)}</td><td class="n">${fmtN(b.bnd_pct)}</td><td class="n">${b.era_index == null ? "-" : b.era_index}</td></tr>`,
    onRow: (b, tr) => {
      tr.onclick = () => {
        state.player = null;
        state.bowler = b._id;
        render();
      };
    },
    empty: "no bowlers match these filters",
  });
  panel.querySelector("#bt").appendChild(dt.el);
  const refresh = () => {
    const r = rowsOf();
    panel.querySelector("#bc").textContent = `${r.length.toLocaleString()} shown`;
    dt.setRows(r);
  };
  refresh();
  panel.querySelector("#bq").oninput = (e) => {
    q = e.target.value.toLowerCase().trim();
    refresh();
  };
  panel.querySelectorAll("#bseg button").forEach(
    (x) =>
      (x.onclick = () => {
        rated = x.dataset.v === "rated";
        panel.querySelectorAll("#bseg button").forEach((y) => y.classList.toggle("on", y === x));
        refresh();
      }),
  );
}
function bowlerProfile(id) {
  const c = cur(),
    b = (c.bowlers || {})[id];
  if (!b) {
    state.bowler = null;
    return $("<div>not found</div>");
  }
  const w = $(`<div></div>`);
  const meta = (window.CIL_PLAYERMETA || {})[id] || {};
  /* Cricbuzz headshots first; Wikimedia Commons (via Wikidata, credited) fills the gaps. */
  const photo = playerImg(b.name, "", id) || meta.photo || "";
  const credit =
    photo && photo === meta.photo && meta.photo_page
      ? `<a class="pcredit" href="${meta.photo_page}" target="_blank" rel="noopener">Photo: Wikimedia Commons</a>`
      : "";
  w.appendChild(
    $(
      `<div class="row" style="margin-top:20px;align-items:center"><button class="pill" id="bback">← back</button>${avatarHTML(b.name, photo)}<div><div class="row" style="gap:9px"><h1 style="margin:0">${esc(b.name)}</h1><span class="badge">Bowler</span>${b.qualified ? "" : '<span class="badge">below rate qualifier</span>'}</div><div class="dim" style="margin-top:2px">${esc(c.meta.label)}${credit ? ` · ${credit}` : ""}</div></div></div>`,
    ),
  );
  const tiles = [
    ["Wickets", b.wickets],
    ["Economy", b.economy],
    ["Average", b.bowl_avg],
    ["Strike Rate", b.bowl_sr],
    ["Balls", b.balls],
    ["Runs", b.runs],
    ["Dot %", b.dot_pct],
    ["Boundary %", b.bnd_pct],
  ];
  const g = $(`<div class="grid bento" style="margin-top:14px"></div>`);
  g.innerHTML = tiles
    .map(
      (t) =>
        `<div class="s3"><div class="panel kpi"><div class="l">${t[0]}</div><div class="n">${fmtN(t[1])}</div></div></div>`,
    )
    .join("");
  w.appendChild(g);
  const g2 = $(`<div class="grid bento" style="margin-top:13px"></div>`);
  if (b.pct) {
    const pcOrder = [
      ["economy", "Economy"],
      ["bowl_sr", "Strike Rate"],
      ["dot_pct", "Dot %"],
      ["era_index", "Era Index"],
    ];
    g2.appendChild(
      $(
        `<div class="panel s6 pcol"><h2>Percentile ranks <span class="r">vs ${c.meta.n_qual_bowl} rated bowlers</span></h2><div class="pmid">${pcOrder
          .filter((o) => b.pct[o[0]] != null)
          .map(
            (o) =>
              `<div class="pctrow"><span class="k">${o[1]}</span><span class="bar"><span style="width:${Math.max(2, b.pct[o[0]])}%;background:${pctColor(b.pct[o[0]])}"></span></span><span class="v num">${b.pct[o[0]].toFixed(0)}</span></div>`,
          )
          .join(
            "",
          )}</div><div class="note" style="margin-top:6px">Higher = better (economy & strike rate already inverted).</div></div>`,
      ),
    );
  } else {
    g2.appendChild(
      $(
        `<div class="panel s6"><h2>Percentile ranks</h2><span class="note">Below the rate qualifier (${c.meta.rate_min_bowl}+ balls), so percentiles aren't computed. Raw totals above are complete.</span></div>`,
      ),
    );
  }
  const phs =
    c.meta.format === "test"
      ? []
      : ["powerplay", "middle", "death"].filter((x) => b.phases && b.phases[x]);
  const phLab = { powerplay: "Powerplay", middle: "Middle", death: "Death" };
  g2.appendChild(
    $(
      `<div class="panel s6 pcol"><h2>Phase economy</h2><div class="pmid">${
        phs.length
          ? `<table class="sc"><thead><tr><th>Phase</th><th class="n">Balls</th><th class="n">Wkts</th><th class="n">Econ</th><th class="n">Dot%</th></tr></thead><tbody>${phs
              .map((x) => {
                const v = b.phases[x];
                return `<tr><td>${phLab[x]}</td><td class="n dim">${v.balls}</td><td class="n">${v.wickets}</td><td class="n"><b>${fmtN(v.economy)}</b></td><td class="n">${fmtN(v.dot_pct)}</td></tr>`;
              })
              .join("")}</tbody></table>`
          : `<span class="note">${c.meta.format === "test" ? "Tests aren't split into powerplay, middle and death overs." : "n/a"}</span>`
      }</div></div>`,
    ),
  );
  w.appendChild(g2);
  w.querySelector("#bback").onclick = () => {
    state.bowler = null;
    render();
  };
  return w;
}
/* ESPNcricinfo IDs, in 16 small files by the first character of the player ID; cb gets the ID or nothing. */
const _CI = {},
  _CIQ = {};
window.__playerIds = (h, ids) => {
  _CI[h] = ids;
};
function cricinfoId(pid, cb) {
  const h = String(pid)[0],
    done = () => cb((_CI[h] || {})[pid]);
  if (_CI[h]) return done();
  if (_CIQ[h]) {
    _CIQ[h].push(done);
    return;
  }
  const q = (_CIQ[h] = [done]),
    s = document.createElement("script"),
    end = () => {
      delete _CIQ[h];
      q.forEach((f) => f());
    };
  s.src = "playerids/" + encodeURIComponent(h) + ".js";
  s.onload = end;
  s.onerror = end;
  document.head.appendChild(s);
}
/* ================= PLAYER DETAIL ================= */
function playerView(pid) {
  const c = cur(),
    p = c.players[pid];
  if (!p) {
    state.player = null;
    state.bowler = null;
    state.venue = state.team = state.match = null;
    return $("<div>not found</div>");
  }
  const w = $(`<div></div>`);
  const meta = (window.CIL_PLAYERMETA || {})[pid] || {};
  /* Cricbuzz headshots first; Wikimedia Commons (via Wikidata, credited) fills the gaps. */
  const photo = playerImg(p.name, "", pid) || meta.photo || "";
  const credit =
    photo && photo === meta.photo && meta.photo_page
      ? `<a class="pcredit" href="${meta.photo_page}" target="_blank" rel="noopener">Photo: Wikimedia Commons</a>`
      : "";
  const ciLink = `<a class="pill" id="cilink" target="_blank" rel="noopener" hidden>ESPNcricinfo ↗</a>`;
  w.appendChild(
    $(
      `<div class="row" style="margin-top:20px;align-items:center"><button class="pill" id="back">← back</button>${avatarHTML(p.name, photo)}<div><div class="row" style="gap:9px"><h1 style="margin:0">${esc(p.name)}</h1>${archPill(p.archetype)}${p.qualified ? "" : '<span class="badge">below rate qualifier</span>'}${meta.country ? `<span class="badge">${esc(meta.country)}</span>` : ""}${ciLink}</div><div class="dim" style="margin-top:2px">${esc(c.meta.label)}${credit ? ` · ${credit}` : ""}</div></div></div>`,
    ),
  );
  cricinfoId(pid, (ci) => {
    const a = w.querySelector("#cilink");
    if (ci) {
      a.href = `https://www.espncricinfo.com/ci/content/player/${encodeURIComponent(ci)}.html`;
      a.hidden = false;
    } else a.remove();
  });
  const tiles = [
    ["Runs", p.runs],
    ["Average", p.avg],
    ["Strike Rate", p.sr],
    ["Innings", p.innings],
    ["50/100", `${p.fifties}/${p.hundreds}`],
    ["Highest", p.highest],
    ["Boundary %", p.boundary_pct],
    ["Sixes", p.sixes],
  ];
  const g = $(`<div class="grid bento" style="margin-top:14px"></div>`);
  g.innerHTML = tiles
    .map(
      (t) =>
        `<div class="s3"><div class="panel kpi"><div class="l">${t[0]}</div><div class="n">${fmtN(t[1])}</div></div></div>`,
    )
    .join("");
  w.appendChild(g);
  const g2 = $(`<div class="grid bento" style="margin-top:13px"></div>`);
  const axes = [
    ["avg", "Avg"],
    ["sr", "SR"],
    ["boundary_pct", "Bnd%"],
    ["dot_pct", "Dot%"],
    ["consistency", "Cons"],
    ["conversion", "Conv"],
  ];
  if (p.pct) {
    g2.appendChild(
      $(
        `<div class="panel s5 pcol"><h2>Percentile profile <span class="r">vs ${c.meta.n_qual_bat} rated batters</span></h2><div class="pmid">${radar([p], axes, ["#E8A93A"])}</div></div>`,
      ),
    );
    const pcOrder = [
      ["avg", "Average"],
      ["sr", "Strike Rate"],
      ["boundary_pct", "Boundary %"],
      ["dot_pct", "Dot % (inv)"],
      ["consistency", "Consistency"],
      ["conversion", "Conversion"],
      ["rps", "Runs/Scoring"],
    ];
    g2.appendChild(
      $(
        `<div class="panel s7 pcol"><h2>Percentile ranks</h2><div class="pmid">${pcOrder
          .filter((o) => p.pct[o[0]] != null)
          .map(
            (o) =>
              `<div class="pctrow"><span class="k">${o[1]}</span><span class="bar"><span style="width:${Math.max(2, p.pct[o[0]])}%;background:${pctColor(p.pct[o[0]])}"></span></span><span class="v num">${p.pct[o[0]].toFixed(0)}</span></div>`,
          )
          .join("")}</div></div>`,
      ),
    );
  } else {
    g2.appendChild(
      $(
        `<div class="panel s12"><h2>Percentile profile</h2><span class="note">This player is below the rate qualifier (${c.meta.rate_min_bat}+ balls), so percentile ranks and archetype aren't computed. Raw totals above are complete.</span></div>`,
      ),
    );
  }
  w.appendChild(g2);
  const g3 = $(`<div class="grid bento" style="margin-top:13px"></div>`);
  const phs =
    c.meta.format === "test"
      ? []
      : ["powerplay", "middle", "death"].filter((x) => p.phases && p.phases[x]);
  const maxSR = Math.max(...phs.map((x) => p.phases[x].sr), 1);
  const phLab = { powerplay: "Powerplay", middle: "Middle", death: "Death" };
  g3.appendChild(
    $(
      `<div class="panel s4"><h2>Phase profile</h2>${
        phs.length
          ? `<table class="sc"><thead><tr><th>Phase</th><th class="n">Runs</th><th class="n">Balls</th><th class="n">Avg</th><th class="n">SR</th><th class="n">Bnd%</th></tr></thead><tbody>${phs
              .map((x) => {
                const v = p.phases[x];
                return `<tr><td>${phLab[x] || x}</td><td class="n">${v.runs}</td><td class="n dim">${v.balls}</td><td class="n">${v.avg}</td><td class="n"><b>${v.sr}</b></td><td class="n">${v.boundary_pct}</td></tr>`;
              })
              .join("")}</tbody></table><div style="margin-top:9px">${phs
              .map((x) => {
                const v = p.phases[x];
                return `<div style="margin:7px 0"><div class="row" style="justify-content:space-between;font-size:11px"><span class="muted">${phLab[x] || x}</span><span class="num">${v.sr} SR</span></div><div class="bar"><span style="width:${(v.sr / maxSR) * 100}%"></span></div></div>`;
              })
              .join("")}</div>`
          : `<span class="note">${c.meta.format === "test" ? "Tests aren't split into powerplay, middle and death overs." : "n/a"}</span>`
      }</div>`,
    ),
  );
  const ctx = p.context || {};
  g3.appendChild(
    $(
      `<div class="panel s4"><h2>Context splits</h2><div class="tscroll"><table><thead><tr><th>Split</th><th class="n">Avg</th><th class="n">SR</th><th class="n">Balls</th></tr></thead><tbody>${
        Object.entries(ctx)
          .map(
            ([k, v]) =>
              `<tr><td style="text-transform:capitalize">${k}</td><td class="n">${v.avg}</td><td class="n">${v.sr}</td><td class="n dim">${v.balls}</td></tr>`,
          )
          .join("") || '<tr><td class="note">n/a</td></tr>'
      }</tbody></table></div></div>`,
    ),
  );
  const sims = (p.similar || [])
    .map(
      (s) =>
        `<div class="ledrow"><a class="plink" data-pid="${s.pid}">${esc(s.name)}</a><span class="num muted">${(s.score * 100).toFixed(0)}%</span></div>`,
    )
    .join("");
  g3.appendChild(
    $(
      `<div class="panel s4"><h2>Most similar</h2>${sims || '<span class="note">n/a (needs rate qualifier)</span>'}<div class="note" style="margin-top:6px">Closest batting numbers overall, each measured against the rest of the competition</div></div>`,
    ),
  );
  w.appendChild(g3);
  // advanced / derived metrics
  const advDefs = [
    ["era_index", "Era-Adjusted Index", "100 = par for the player's era; higher beats their time"],
    ["strike_rot", "Strike Rotation %", "share of balls turned into 1s/2s/3s"],
    ["singles_pct", "Singles %", "share of balls scoring a single"],
    ["accel_index", "Acceleration Index", "death-overs SR ÷ powerplay SR"],
    ["pressure_sr", "Pressure SR", "strike rate chasing at an elevated required rate"],
    ["clutch_index", "Clutch Index", "knockout SR vs overall SR (×100)"],
    ["win_sr_ratio", "Win-SR Ratio", "SR in wins vs overall (×100)"],
    [
      "collapse_resist",
      "Collapse Resistance",
      "SR with 3+/4+ wickets already down, vs overall (×100)",
    ],
    [
      "partner_dep",
      "Partnership Dependence",
      "run concentration across partners - lower = more self-reliant",
    ],
  ];
  const advHave = advDefs.filter((d) => p[d[0]] != null);
  if (advHave.length) {
    const ga = $(`<div class="grid bento" style="margin-top:13px"></div>`);
    ga.appendChild(
      $(`<div class="panel s12"><h2>Advanced &amp; derived metrics <span class="r">from ball-by-ball</span></h2>
      <div class="grid bento">${advHave.map((d) => `<div class="s3"><div class="panel kpi" style="padding:12px" title="${d[2]}"><div class="l">${d[1]}</div><div class="n" style="font-size:24px">${fmtN(p[d[0]])}</div>${p.pct && p.pct[d[0]] != null ? `<div class="bar" style="margin-top:7px"><span style="width:${Math.max(2, p.pct[d[0]])}%;background:${pctColor(p.pct[d[0]])}"></span></div>` : ""}</div></div>`).join("")}</div>
      ${p.top_partner ? `<div class="note" style="margin-top:9px">Most productive partner: <b style="color:var(--ink)">${esc(p.top_partner)}</b> · ${p.top_partner_runs} runs together (${p.top_partner_share}% of this player's runs) across ${p.n_partners} partners.</div>` : ""}
      <div class="note" style="margin-top:6px">Era-adjusted index normalises scoring against each season's run-rate baseline; collapse resistance & partnership dependence are reconstructed from wicket and non-striker sequences - all from Cricsheet ball-by-ball alone.</div></div>`),
    );
    w.appendChild(ga);
  }
  const mus = p.matchups || [];
  const best = mus
    .slice()
    .sort((a, b) => b.dominance - a.dominance)
    .slice(0, 6);
  const worst = mus
    .slice()
    .sort((a, b) => a.dominance - b.dominance)
    .slice(0, 6);
  const muTbl = (arr, t) =>
    `<div class="panel s6"><h2>${t}</h2><div class="tscroll"><table><thead><tr><th>Bowler</th><th class="n">B</th><th class="n">R</th><th class="n">W</th><th class="n">SR</th><th class="n">Dom</th></tr></thead><tbody>${arr.map((mu) => `<tr><td>${esc(mu.bowler_name)}</td><td class="n">${mu.balls}</td><td class="n">${mu.runs}</td><td class="n">${mu.outs}</td><td class="n">${mu.sr}</td><td class="n"><b style="color:${mu.dominance >= 0.55 ? "var(--pos)" : mu.dominance <= 0.45 ? "var(--neg)" : "var(--ink)"}">${mu.dominance}</b></td></tr>`).join("") || '<tr><td class="note">n/a</td></tr>'}</tbody></table></div></div>`;
  const g4 = $(`<div class="grid bento" style="margin-top:13px"></div>`);
  g4.appendChild($(muTbl(best, "Dominates")));
  g4.appendChild($(muTbl(worst, "Struggles against")));
  w.appendChild(g4);
  w.querySelector("#back").onclick = () => {
    state.player = null;
    state.bowler = null;
    state.venue = state.team = state.match = null;
    render();
  };
  wirePlinks(w);
  return w;
}
