/* ================= COMPARE ================= */
function compareView(app) {
  const c = cur(),
    players = Object.entries(c.players)
      .filter(([id, p]) => p.qualified)
      .sort((a, b) => b[1].runs - a[1].runs);
  app.appendChild(
    $(
      `<div><h1>Compare</h1><p class="sub">Up to 4 rated players · search to add · radar = percentile ranks.</p></div>`,
    ),
  );
  const names = players.map(([id, p]) => p.name),
    nameToId = {};
  players.forEach(([id, p]) => {
    if (!(p.name in nameToId)) nameToId[p.name] = id;
  });
  const prefer = ["V Kohli", "RG Sharma", "JC Buttler", "DA Warner", "KS Williamson", "SPD Smith"];
  let picked = [];
  prefer.forEach((nm) => {
    if (picked.length < 2 && nameToId[nm] && !picked.includes(nameToId[nm]))
      picked.push(nameToId[nm]);
  });
  for (let i = 0; picked.length < 2 && i < players.length; i++) {
    if (!picked.includes(players[i][0])) picked.push(players[i][0]);
  }
  while (picked.length < 4) picked.push(null);
  const nameOf = (i) => (c.players[i] ? c.players[i].name : "");
  const picker = $(
    `<div class="panel"><div class="row" style="gap:10px;flex-wrap:wrap">${[0, 1, 2, 3].map((s) => `<div class="swrap2 ac" data-s="${s}" style="position:relative;flex:1;min-width:150px"><input class="cmpq" placeholder="Search player ${s + 1}…" autocomplete="off" value="${esc(picked[s] ? nameOf(picked[s]) : "")}"/><div class="aclist" style="display:none"></div></div>`).join("")}</div></div>`,
  );
  app.appendChild(picker);
  const out = $(`<div style="margin-top:13px"></div>`);
  app.appendChild(out);
  const cols = ["#E8A93A", "#E86CA0", "#4FA3C7", "#9B86E0"];
  function draw() {
    const ids = picked.filter(Boolean);
    if (!ids.length) {
      out.innerHTML = '<p class="note">Select players.</p>';
      return;
    }
    const sn = (i) => esc(c.players[i].name.split(" ").slice(-1)[0] || c.players[i].name);
    const hdr = ids.map((i, x) => `<th class="n" style="color:${cols[x]}">${sn(i)}</th>`).join("");
    const axes = [
      ["avg", "Avg"],
      ["sr", "SR"],
      ["boundary_pct", "Bnd%"],
      ["dot_pct", "Dot%"],
      ["consistency", "Cons"],
      ["conversion", "Conv"],
    ];
    const sbs = [
      ["runs", "Runs"],
      ["avg", "Average"],
      ["sr", "Strike Rate"],
      ["boundary_pct", "Boundary %"],
      ["dot_pct", "Dot %"],
      ["consistency", "Consistency"],
      ["conversion", "Conversion %"],
      ["hundreds", "100s"],
    ]
      .map(
        (mm) =>
          `<tr><td>${mm[1]}</td>${ids.map((i) => `<td class="n">${fmtN(c.players[i][mm[0]])}</td>`).join("")}</tr>`,
      )
      .join("");
    const phaseOrder = [
      ["powerplay", "Powerplay"],
      ["middle", "Middle"],
      ["death", "Death"],
    ];
    const phRows =
      c.meta.format === "test"
        ? ""
        : phaseOrder
            .filter(([k]) => ids.some((i) => c.players[i].phases && c.players[i].phases[k]))
            .map(
              ([k, lab]) =>
                `<tr><td>${lab}</td>${ids
                  .map((i) => {
                    const v = c.players[i].phases && c.players[i].phases[k];
                    return `<td class="n">${v ? `<b>${v.sr}</b> <span class="dim">${v.avg}</span>` : "-"}</td>`;
                  })
                  .join("")}</tr>`,
            )
            .join("");
    const ctxOrder = [
      ["chase", "Chasing"],
      ["defend", "Defending"],
      ["win", "In wins"],
      ["loss", "In losses"],
    ];
    const ctxRows = ctxOrder
      .filter(([k]) => ids.some((i) => c.players[i].context && c.players[i].context[k]))
      .map(
        ([k, lab]) =>
          `<tr><td>${lab}</td>${ids
            .map((i) => {
              const v = c.players[i].context && c.players[i].context[k];
              return `<td class="n">${v ? `<b>${v.sr}</b> <span class="dim">${v.avg}</span>` : "-"}</td>`;
            })
            .join("")}</tr>`,
      )
      .join("");
    let muPanel = "";
    if (ids.length >= 2) {
      const maps = ids.map((i) => {
        const m = {};
        (c.players[i].matchups || []).forEach((x) => (m[x.bowler_name] = x));
        return m;
      });
      let common = Object.keys(maps[0] || {}).filter((bn) => maps.every((m) => m[bn]));
      common.sort(
        (a, b) =>
          maps.reduce((t, m) => t + (m[b].balls || 0), 0) -
          maps.reduce((t, m) => t + (m[a].balls || 0), 0),
      );
      common = common.slice(0, 10);
      muPanel = `<div class="panel s12"><h2>Shared matchups <span class="r">bowlers all selected have faced</span></h2>${
        common.length
          ? `<div class="tscroll"><table><thead><tr><th>Bowler</th>${hdr}</tr></thead><tbody>${common
              .map(
                (bn) =>
                  `<tr><td>${esc(bn)}</td>${ids
                    .map((i, x) => {
                      const mu = maps[x][bn];
                      return `<td class="n">${mu.runs}/${mu.outs} <span class="dim">(${mu.balls}b)</span> · <b>${mu.sr}</b></td>`;
                    })
                    .join("")}</tr>`,
              )
              .join(
                "",
              )}</tbody></table></div><div class="note" style="margin-top:6px">Runs/outs (balls) · strike rate, vs bowlers every selected player has faced.</div>`
          : '<span class="note">No common bowlers among the selected players in this dataset.</span>'
      }</div>`;
    }
    out.innerHTML = `<div class="grid bento">
      <div class="panel s5 pcol"><h2>Percentile radar</h2><div class="pmid">${radar(
        ids.map((i) => c.players[i]),
        axes,
        cols,
      )}</div></div>
      <div class="panel s7"><h2>Side by side</h2><div class="tscroll"><table><thead><tr><th>Metric</th>${hdr}</tr></thead><tbody>${sbs}</tbody></table></div></div>
      ${phRows ? `<div class="panel s6"><h2>By phase <span class="r">SR · avg</span></h2><div class="tscroll"><table><thead><tr><th>Phase</th>${hdr}</tr></thead><tbody>${phRows}</tbody></table></div></div>` : ""}
      ${ctxRows ? `<div class="panel s6"><h2>By context <span class="r">SR · avg</span></h2><div class="tscroll"><table><thead><tr><th>Situation</th>${hdr}</tr></thead><tbody>${ctxRows}</tbody></table></div></div>` : ""}
      ${muPanel}
    </div>`;
  }
  picker.querySelectorAll(".ac").forEach((slot) => {
    const s = +slot.dataset.s,
      inp = slot.querySelector(".cmpq");
    autocomplete(inp, names, (nm) => {
      picked[s] = nm && nameToId[nm] ? nameToId[nm] : null;
      draw();
    });
  });
  draw();
}
function radar(players, axes, cols) {
  const N = axes.length,
    cx = 150,
    cy = 145,
    R = 108,
    ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
  let svg = `<svg viewBox="0 0 300 290" width="100%" style="max-width:330px">`;
  for (let g = 1; g <= 4; g++) {
    let pts = "";
    for (let i = 0; i < N; i++) {
      const r = (R * g) / 4;
      pts += `${cx + r * Math.cos(ang(i))},${cy + r * Math.sin(ang(i))} `;
    }
    svg += `<polygon points="${pts}" fill="none" stroke="#26282E"/>`;
  }
  for (let i = 0; i < N; i++) {
    svg += `<line x1="${cx}" y1="${cy}" x2="${cx + R * Math.cos(ang(i))}" y2="${cy + R * Math.sin(ang(i))}" stroke="#26282E"/><text x="${cx + (R + 15) * Math.cos(ang(i))}" y="${cy + (R + 15) * Math.sin(ang(i))}" fill="#BCAFC0" font-size="9.5" text-anchor="middle">${axes[i][1]}</text>`;
  }
  players.forEach((p, pi) => {
    let pts = "";
    for (let i = 0; i < N; i++) {
      const v = (p.pct && p.pct[axes[i][0]] != null ? p.pct[axes[i][0]] : 50) / 100;
      pts += `${cx + R * v * Math.cos(ang(i))},${cy + R * v * Math.sin(ang(i))} `;
    }
    svg += `<polygon points="${pts}" fill="${cols[pi]}22" stroke="${cols[pi]}" stroke-width="2"/>`;
  });
  return (
    svg +
    `</svg><div class="legend">${players.map((p, i) => `<span><span class="sw" style="background:${cols[i]}"></span>${esc(p.name)}</span>`).join("")}</div>`
  );
}

/* ================= MATCHUPS ================= */
/* cohorts/matchups/<key>.js holds every batter-vs-bowler pair above the ball floor
   (the main bundle only has the top 400). Loaded lazily the first time Matchups opens. */
const _muStore = {};
window.__matchupsLoaded = (key, d) => {
  _MU_TRIED[key] = 1;
  _muStore[key] = {
    min: d.min_balls,
    rows: d.rows.map((r) => {
      const b = d.bat[r[0]],
        w = d.bowl[r[1]];
      return {
        batter: b[0],
        batter_name: b[1],
        bowler: w[0],
        bowler_name: w[1],
        balls: r[2],
        runs: r[3],
        outs: r[4],
        sr: r[2] ? Math.round((1000 * r[3]) / r[2]) / 10 : null,
        avg: r[4] ? Math.round((10 * r[3]) / r[4]) / 10 : null,
        dominance: r[5],
      };
    }),
  };
  _attachMatchups(key);
};
/* Give each batter their complete matchup list (the bundle only carries their 8 most-faced
   bowlers), so profile "Dominates / Struggles against" and Compare "Shared matchups" are complete. */
function _attachMatchups(key) {
  const st = _muStore[key],
    c = COH[key];
  if (!st || !st.rows || !c || st._attached === c.players) return;
  const by = {};
  st.rows.forEach((r) => {
    (by[r.batter] = by[r.batter] || []).push(r);
  });
  for (const id in by) {
    const p = c.players[id];
    if (p) p.matchups = by[id].sort((a, b) => b.balls - a.balls);
  }
  st._attached = c.players;
}
const _MU_TRIED = {};
function ensureMatchups(key, cb) {
  const st = _muStore[key];
  if (st && st.rows) {
    cb(st);
    return;
  }
  if (st && st.waiting) {
    st.waiting.push(cb);
    return;
  }
  const w = (_muStore[key] = { waiting: [cb] });
  const s = document.createElement("script");
  s.src = "cohorts/matchups/" + key + ".js";
  const done = () => {
    const r = _muStore[key].rows ? _muStore[key] : { rows: null };
    w.waiting.forEach((f) => f(r));
    if (!r.rows) delete _muStore[key];
  };
  s.onload = done;
  s.onerror = done;
  document.head.appendChild(s);
}
function matchupsView(app) {
  const c = cur();
  const intro = $(
    `<div><h1>Matchups</h1><p class="sub">Search any batter vs any bowler, or browse the biggest head-to-heads. <span id="mucount" class="dim">Loading every pair…</span></p></div>`,
  );
  app.appendChild(intro);
  ensureMatchups(c.meta.key, (st) => {
    if (state.view !== "matchups" || cur() !== c) return;
    const host = intro.parentNode;
    if (!host) return;
    const all = st.rows || c.matchups_top;
    intro.querySelector("#mucount").textContent = st.rows
      ? `${all.length.toLocaleString()} pairs with ${st.min}+ balls.`
      : "Showing the 400 biggest pairs.";
    _matchupsBody(host, c, all, st.min || 12);
  });
}
function _matchupsBody(app, c, all, minBalls) {
  const bat = [...new Set(all.map((m) => m.batter_name))].sort();
  const bowl = [...new Set(all.map((m) => m.bowler_name))].sort();
  const box = $(`<div class="panel"><div class="row">
    <div class="ac"><input id="mb" placeholder="Batter…" autocomplete="off" style="width:200px"/><div class="aclist" style="display:none"></div></div>
    <span class="dim">vs</span>
    <div class="ac"><input id="mw" placeholder="Bowler…" autocomplete="off" style="width:200px"/><div class="aclist" style="display:none"></div></div>
    <button id="clr" class="pill">clear</button></div><div id="mres" style="margin-top:12px"></div></div>`);
  app.appendChild(box);
  let selB = "",
    selW = "";
  function detail() {
    const res = box.querySelector("#mres");
    if (!selB && !selW) {
      res.innerHTML = '<span class="note">Pick a batter and/or bowler.</span>';
      return;
    }
    let rows = all.filter(
      (m) => (!selB || m.batter_name === selB) && (!selW || m.bowler_name === selW),
    );
    if (!rows.length) {
      res.innerHTML = `<span class="note">No meeting with at least ${minBalls} balls${selB && selW ? ` between ${esc(selB)} and ${esc(selW)}` : ""} in ${esc(c.meta.label)}.</span>`;
      return;
    }
    if (selB && selW && rows.length) {
      const m = rows[0];
      res.innerHTML = `<div class="grid bento"><div class="panel s12"><div class="row" style="justify-content:space-between"><h1 style="margin:0;font-size:20px">${esc(m.batter_name)} <span class="dim">vs</span> ${esc(m.bowler_name)}</h1><span class="arch" style="background:${m.dominance >= 0.55 ? "#33D17A22" : m.dominance <= 0.45 ? "#FF6B7E22" : "#8884"};color:${m.dominance >= 0.55 ? "var(--pos)" : m.dominance <= 0.45 ? "var(--neg)" : "var(--ink)"}">dominance ${m.dominance}</span></div>
        <div class="grid bento" style="margin-top:10px">${[
          ["Balls", m.balls],
          ["Runs", m.runs],
          ["Dismissals", m.outs],
          ["Strike Rate", m.sr],
          ["Average", m.avg],
        ]
          .map(
            (t) =>
              `<div class="s4"><div class="kpi"><div class="l">${t[0]}</div><div class="n">${fmtN(t[1])}</div></div></div>`,
          )
          .join("")}</div></div></div>`;
      return;
    }
    rows.sort((a, b) => b.balls - a.balls);
    res.innerHTML = "";
    res.appendChild(matchTable(rows));
    wirePlinks(res);
  }
  autocomplete(box.querySelector("#mb"), bat, (v) => {
    selB = v;
    detail();
  });
  autocomplete(box.querySelector("#mw"), bowl, (v) => {
    selW = v;
    detail();
  });
  box.querySelector("#clr").onclick = () => {
    selB = selW = "";
    box.querySelector("#mb").value = "";
    box.querySelector("#mw").value = "";
    detail();
  };
  detail();
  const br = $(
    `<div class="panel" style="margin-top:13px"><h2>Biggest head-to-heads <span class="r">by balls faced</span></h2><div id="brt" class="tscroll"></div></div>`,
  );
  br.querySelector("#brt").appendChild(matchTable(c.matchups_top.slice()));
  app.appendChild(br);
  wirePlinks(br);
}
function matchTable(rows) {
  return paginate(
    rows,
    (slice) => {
      const t = $(
        `<table><thead><tr><th>Batter</th><th>Bowler</th><th class="n">B</th><th class="n">R</th><th class="n">W</th><th class="n">SR</th><th class="n">Dom</th></tr></thead><tbody></tbody></table>`,
      );
      t.querySelector("tbody").innerHTML = slice
        .map(
          (m) =>
            `<tr><td><a class="plink" data-pid="${m.batter}">${esc(m.batter_name)}</a></td><td>${esc(m.bowler_name)}</td><td class="n">${m.balls}</td><td class="n">${m.runs}</td><td class="n">${m.outs}</td><td class="n">${m.sr}</td><td class="n"><b style="color:${m.dominance >= 0.55 ? "var(--pos)" : m.dominance <= 0.45 ? "var(--neg)" : "var(--ink)"}">${m.dominance}</b></td></tr>`,
        )
        .join("");
      setTimeout(() => wirePlinks(t), 0);
      return t;
    },
    { per: 20 },
  );
}
