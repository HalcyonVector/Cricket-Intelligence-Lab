function recordsView(app) {
  const c = cur(),
    r = c.records,
    m = c.meta;
  app.appendChild(
    $(
      `<div><h1>Records &amp; Leaderboards</h1><p class="sub">Top 15 shown, page through the rest at the bottom of each card. Counting stats include everyone; rate stats use the ${m.rate_min_bat}+ ball qualifier.</p></div>`,
    ),
  );
  app.appendChild($(`<div class="methnote">${CRED_NOTE}</div>`));
  app.appendChild($(coverageBanner()));
  const lab = {
    most_runs: "Most Runs",
    most_hundreds: "Most Hundreds",
    most_fifties: "Most Fifties",
    most_sixes: "Most Sixes",
    most_innings: "Most Innings",
    most_wickets: "Most Wickets",
    highest_avg: "Highest Average",
    highest_sr: "Highest Strike Rate",
    best_consistency: "Most Consistent",
    best_conversion: "Best Conversion %",
    best_chase_avg: "Best Chase Average",
    best_death_sr: "Best Death-overs SR",
    highest_era_index: "Best Era-Adjusted Index",
    best_strike_rotation: "Best Strike Rotation %",
    best_acceleration: "Best Acceleration Index",
    best_pressure_sr: "Best Pressure SR (chase)",
    best_clutch: "Best Clutch Index",
    best_economy: "Best Economy",
    best_bowl_sr: "Best Bowling SR",
    best_dot_pct_bowl: "Highest Dot % (bowl)",
    best_era_index_bowl: "Best Era-Adjusted (bowl)",
    best_collapse_resist: "Best Collapse Resistance",
    most_self_reliant: "Most Self-Reliant (partners)",
  };
  const RATE_BAT = new Set([
    "highest_avg",
    "highest_sr",
    "best_consistency",
    "best_conversion",
    "best_chase_avg",
    "best_death_sr",
    "highest_era_index",
    "best_strike_rotation",
    "best_acceleration",
    "best_pressure_sr",
    "best_clutch",
    "best_collapse_resist",
    "most_self_reliant",
  ]);
  const RATE_BOWL = new Set([
    "best_economy",
    "best_bowl_sr",
    "best_dot_pct_bowl",
    "best_era_index_bowl",
  ]);
  const ASC = new Set(["best_economy", "best_bowl_sr", "most_self_reliant"]);
  const floorB = 2 * (m.rate_min_bat || 60),
    floorW = 2 * (m.rate_min_bowl || 60);
  function filterRows(k, rows) {
    if (RATE_BAT.has(k))
      return rows.filter((x) => {
        const p = c.players[x.pid];
        return p && p.balls >= floorB;
      });
    if (RATE_BOWL.has(k))
      return rows.filter((x) => {
        const p = c.bowlers[x.pid];
        return p && p.balls >= floorW;
      });
    return rows;
  }
  const g = $(`<div class="grid bento"></div>`);
  Object.keys(lab)
    .filter((k) => r[k] && filterRows(k, r[k]).length)
    .forEach((k) => {
      const card = $(
        `<div class="panel s4"><h2>${lab[k]}</h2><div class="body"></div><div class="pgmini"><button class="pv">‹</button><span class="lab"></span><button class="nx">›</button></div></div>`,
      );
      let rows = filterRows(k, r[k]);
      if (RATE_BAT.has(k) || RATE_BOWL.has(k))
        rows = _shrinkRows(c, rows, RATE_BOWL.has(k) ? "bowl" : "bat", ASC.has(k));
      let page = 0;
      const per = 15;
      const pages = Math.ceil(rows.length / per);
      const body = card.querySelector(".body"),
        lb = card.querySelector(".lab"),
        pv = card.querySelector(".pv"),
        nx = card.querySelector(".nx");
      function d() {
        const off = page * per;
        body.innerHTML = rows
          .slice(off, off + per)
          .map((x, i) => {
            const rk = off + i + 1;
            return `<div class="ledrow"><span class="row" style="gap:8px"><span class="rank ${rk <= 3 ? "r" + rk : ""}">${rk}</span><a class="plink" data-pid="${x.pid}">${esc(x.name)}</a></span><b class="num">${fmtN(x.value)}</b></div>`;
          })
          .join("");
        lb.textContent = `${page + 1} / ${pages}`;
        pv.disabled = page === 0;
        nx.disabled = page >= pages - 1;
        wirePlinks(body);
      }
      pv.onclick = () => {
        if (page > 0) {
          page--;
          d();
        }
      };
      nx.onclick = () => {
        if (page < pages - 1) {
          page++;
          d();
        }
      };
      d();
      g.appendChild(card);
    });
  if (c.partnerships && c.partnerships.length)
    g.appendChild(
      recCard(
        "Top Partnerships",
        "biggest stands",
        c.partnerships,
        (x, i) =>
          `<div class="ledrow"><span class="row" style="gap:7px;min-width:0;flex:1"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0"><a class="plink" data-pid="${x.p1}">${esc(x.n1)}</a> <span class="muted">&</span> <a class="plink" data-pid="${x.p2}">${esc(x.n2)}</a></span></span><b class="num" title="${x.balls}b · ${x.rr} rr">${x.runs}</b></div>`,
        wirePlinks,
      ),
    );
  if (c.spells && c.spells.length)
    g.appendChild(
      recCard(
        "Best Bowling Spells",
        "wickets, then economy",
        c.spells,
        (x, i) =>
          `<div class="ledrow"><span class="row" style="gap:8px"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><a class="blink" data-pid="${x.pid}">${esc(x.name)}</a></span><b class="num" title="${x.overs}ov · ${x.econ} econ">${x.wkts}/${x.runs}</b></div>`,
        wireBlinks,
      ),
    );
  {
    const fl = ((c.outliers && c.outliers.avg_vs_sr && c.outliers.avg_vs_sr.points) || [])
      .filter((p) => p.flag)
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    if (fl.length)
      g.appendChild(
        recCard(
          "Batting outliers",
          "average ↔ strike rate",
          fl,
          (p, i) =>
            `<div class="ledrow"><span class="row" style="gap:8px"><span class="rank">${i + 1}</span><a class="plink" data-pid="${p.pid}">${esc(p.name)}</a></span><span class="num ${p.z > 0 ? "pos" : "neg"}">${p.z > 0 ? "+" : ""}${p.z}σ</span></div>`,
          wirePlinks,
        ),
      );
  }
  {
    const fl = (
      (c.bowl_outliers && c.bowl_outliers.econ_vs_sr && c.bowl_outliers.econ_vs_sr.points) ||
      []
    )
      .filter((p) => p.flag)
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    if (fl.length)
      g.appendChild(
        recCard(
          "Bowling outliers",
          "economy ↔ strike rate",
          fl,
          (p, i) =>
            `<div class="ledrow"><span class="row" style="gap:8px"><span class="rank">${i + 1}</span><a class="blink" data-pid="${p.pid}">${esc(p.name)}</a></span><span class="num ${p.z > 0 ? "neg" : "pos"}">${p.z > 0 ? "+" : ""}${p.z}σ</span></div>`,
          wireBlinks,
        ),
      );
  }
  app.appendChild(g);
}

/* ================= VENUES (paginated) ================= */
function venuesView(app) {
  const c = cur();
  app.appendChild(
    $(
      `<div><h1>Venues</h1><p class="sub">${c.venues.length} grounds · scoring &amp; result tendencies. Search, sort any column, page through below.</p></div>`,
    ),
  );
  const panel = $(`<div class="panel">
    <div class="toolbar"><div class="field"><span class="flab">Search</span><div class="swrap2"><input id="vq" placeholder="venue or city…"/></div></div><span class="count" id="vc"></span></div>
    <div id="vt"></div></div>`);
  app.appendChild(panel);
  const cols = [
    ["venue", "Venue", 0],
    ["city", "City", 0],
    ["matches", "Matches", 1],
    ["avg_first", "Avg 1st", 1],
    ["avg_second", "Avg 2nd", 1],
    ["bat_first_win_pct", "Bat-first win%", 1],
    ["chase_win_pct", "Chase win%", 1],
  ];
  let q = "";
  const dt = dataTable({
    cols,
    rows: c.venues.slice(),
    sortKey: "matches",
    per: 25,
    getVal: (v, k) => v[k],
    rowHTML: (v) =>
      `<tr><td>${esc(v.venue)}</td><td class="muted">${esc(v.city || "-")}</td><td class="n">${v.matches}</td><td class="n">${fmtN(v.avg_first)}</td><td class="n">${fmtN(v.avg_second)}</td><td class="n">${fmtN(v.bat_first_win_pct)}</td><td class="n">${fmtN(v.chase_win_pct)}</td></tr>`,
    empty: "no venue data",
  });
  panel.querySelector("#vt").appendChild(dt.el);
  const refresh = () => {
    const r = c.venues.filter(
      (v) => !q || ((v.venue || "") + " " + (v.city || "")).toLowerCase().includes(q),
    );
    panel.querySelector("#vc").textContent = `${r.length} shown`;
    dt.setRows(r);
  };
  refresh();
  panel.querySelector("#vq").oninput = (e) => {
    q = e.target.value.toLowerCase().trim();
    refresh();
  };
}

/* ================= ICC RANKINGS (optional, from fetch script) ================= */
function rankingsView(app) {
  const R = window.CIL_RANKINGS || { tables: [] };
  app.appendChild(
    $(
      `<div><h1>ICC Rankings</h1><p class="sub">The official rankings from <a href="https://www.icc-cricket.com/rankings" target="_blank" rel="noopener">icc-cricket.com</a>, refreshed about once a week.</p></div>`,
    ),
  );
  const tabs = R.tables || [];
  if (!tabs.length) {
    app.appendChild(
      $('<div class="cov">No rankings loaded. Run the fetch script, then reload.</div>'),
    );
    return;
  }
  const ritems = [];
  tabs.forEach((t, i) => {
    const title = String(t.title);
    const g = /teams/i.test(title) ? "Teams" : /^\s*women/i.test(title) ? "Women's" : "Men's";
    ritems.push({ v: String(i), label: title, group: g });
  });
  const bar = $(
    `<div class="row" style="gap:11px;align-items:center;margin:2px 0 16px;position:relative;z-index:40"><span class="dsctx-k">Category</span></div>`,
  );
  const out = $("<div></div>");
  const asOf = (t) => t.as_of || R.generated,
    day = (s) => {
      const d = new Date(s);
      return isNaN(d)
        ? ""
        : d.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          });
    };
  function show(i) {
    const t = tabs[i],
      rows = (t.rows || []).slice(0, 25),
      on = day(asOf(t)),
      age = Math.floor((Date.now() - new Date(asOf(t))) / 864e5);
    out.innerHTML = "";
    out.appendChild(
      $(
        `<div class="panel"><h2>${esc(t.title)} <span class="r">top ${rows.length}${on ? ` · as of ${on}` : ""}</span></h2>${age > 10 ? `<div class="note" style="margin-bottom:9px">This table is ${age} days old because the last refresh didn't go through, so the ICC's site may show newer ratings.</div>` : ""}<table class="rtbl"><thead><tr><th style="width:54px">#</th><th>${t.kind === "team" ? "Team" : "Player"}</th>${t.kind === "team" ? "" : "<th>Team</th>"}<th class="n">Rating</th></tr></thead><tbody>${rows.map((r) => `<tr><td><span class="rank ${r.rank <= 3 ? "r" + r.rank : ""}">${r.rank}</span></td><td>${esc(r.player || r.team || "")}</td>${t.kind === "team" ? "" : `<td class="muted">${esc(r.team || "")}</td>`}<td class="n">${esc(String(r.rating ?? r.points ?? ""))}</td></tr>`).join("")}</tbody></table></div>`,
      ),
    );
  }
  bar.appendChild(dropdown(ritems, "0", (v) => show(+v)));
  app.appendChild(bar);
  app.appendChild(out);
  show(0);
}
