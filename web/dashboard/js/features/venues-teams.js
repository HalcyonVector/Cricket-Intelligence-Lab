const _matchCardHTML = matchCardHTML;
matchCardHTML = function (m, clickable) {
  const html = _matchCardHTML(m, clickable),
    line = window.CIL_WINPROB ? liveWinLine(m, window.CIL_WINPROB) : "";
  return line ? html.replace(/<\/div>\s*$/, line + "</div>") : html;
};
ensureWinProb(() => {}); // tiny file: load early so live cards can use it

/* ===================== venue & team pages ===================== */
function rowsClickable(panel, attr) {
  // dataTable redraws rows on sort/page, so delegate from the panel and read the first cell
  panel.addEventListener("click", (e) => {
    const tr = e.target.closest("tbody tr");
    if (!tr || e.target.closest("a")) return;
    const td = tr.querySelector("td");
    if (!td) return;
    state[attr] = td.textContent.trim();
    render();
  });
  panel.classList.add("rowlinks");
}
const _venuesView = venuesView;
venuesView = function (app) {
  _venuesView(app);
  const p = app.querySelector(".panel");
  if (p) rowsClickable(p, "venue");
  const s = app.querySelector(".sub");
  if (s) s.insertAdjacentHTML("beforeend", " Click a ground for its page.");
};
const _teamsView = teamsView;
teamsView = function (app) {
  _teamsView(app);
  const hook = () => {
    const p = app.querySelector(".panel");
    if (p && !p.classList.contains("rowlinks")) rowsClickable(p, "team");
  };
  hook();
  setTimeout(hook, 1500);
  const s = app.querySelector(".sub");
  if (s) s.insertAdjacentHTML("beforeend", " Click a team for its page and head-to-heads.");
};

function venueDetail(app, x, name) {
  const c = cur(),
    v = (c.venues || []).find((r) => r.venue === name) || { venue: name },
    d = x && x.venues && x.venues[name];
  const back = $(
    '<div class="row" style="margin-top:20px"><button class="pill" id="vback">← venues</button></div>',
  );
  app.appendChild(back);
  back.querySelector("#vback").onclick = () => {
    state.venue = null;
    render();
  };
  app.appendChild(
    $(
      `<div style="margin-top:10px"><h1 style="margin:0">${esc(name)}</h1><p class="sub">${esc(v.city || "")}${v.city ? " · " : ""}${esc(c.meta.label)}</p></div>`,
    ),
  );
  const k = (l, val) =>
    `<div class="s3"><div class="panel kpi"><div class="l">${l}</div><div class="n">${val == null ? "-" : fmtN(val)}</div></div></div>`;
  const g = $('<div class="grid bento"></div>');
  g.innerHTML =
    k("Matches", v.matches) +
    k("Avg 1st innings", v.avg_first) +
    k("Avg 2nd innings", v.avg_second) +
    k("Chase win %", v.chase_win_pct);
  app.appendChild(g);
  if (!d) {
    app.appendChild(
      $(
        '<div class="cov" style="margin-top:13px">Ground trends, toss effect and top performers arrive with the next weekly data rebuild.</div>',
      ),
    );
    return;
  }
  const g2 = $('<div class="grid bento" style="margin-top:13px"></div>');
  const tr = d.trend.map((t) => ({
    year: t[0],
    avg: t[1],
    balls: 999,
    tip: `${t[0]}: first-innings average ${t[1]} over ${t[2]} match${t[2] > 1 ? "es" : ""}`,
  }));
  if (tr.length >= 2)
    g2.appendChild(
      $(
        `<div class="panel s8"><h2>First-innings average by year</h2>${yearChartSVG(tr, { avg: { lab: "Avg", unit: "runs" } }, "avg", 0)}</div>`,
      ),
    );
  const tz = d.toss || {},
    tl = (k2, l) =>
      tz[k2]
        ? `<div class="ledrow"><span>${l}</span><b class="num">${Math.round((100 * tz[k2][1]) / tz[k2][0])}% <span class="dim">won (${tz[k2][0]})</span></b></div>`
        : "";
  g2.appendChild(
    $(
      `<div class="panel ${tr.length >= 2 ? "s4" : "s12"}"><h2>Toss effect</h2>${tl("bat", "Won toss, batted") + tl("field", "Won toss, fielded") || '<span class="note">No toss data.</span>'}${v.bat_first_win_pct != null ? `<div class="ledrow"><span>Batting first wins</span><b class="num">${v.bat_first_win_pct}%</b></div>` : ""}</div>`,
    ),
  );
  g2.appendChild(
    $(
      `<div class="panel s6"><h2>Top batters here</h2>${d.bat.map((b) => `<div class="ledrow">${pidLink(pId(x, b[0]), pName(x, b[0]))}<span class="num">${b[1].toLocaleString()} <span class="dim">(${b[2]}b · SR ${((100 * b[1]) / b[2]).toFixed(1)})</span></span></div>`).join("")}</div>`,
    ),
  );
  g2.appendChild(
    $(
      `<div class="panel s6"><h2>Top bowlers here</h2>${d.bowl.map((b) => `<div class="ledrow">${pidLink(pId(x, b[0]), pName(x, b[0]), true)}<span class="num">${b[1]} wkts <span class="dim">(econ ${((6 * b[2]) / b[3]).toFixed(2)})</span></span></div>`).join("")}</div>`,
    ),
  );
  const rec = (x.recent || []).filter((mt) => (mt.venue || "").split(",")[0].trim() === name);
  if (rec.length)
    g2.appendChild(
      $(
        `<div class="panel s12"><h2>Recent matches here</h2>${rec.map((mt) => `<a class="mrow" ${goAttr("match", mt.id)}><span class="dim num">${esc(mt.date)}</span><span>${esc(mt.teams[0])} <span class="dim">vs</span> ${esc(mt.teams[1])}</span><span class="mres">${esc(resultText(mt))}</span></a>`).join("")}</div>`,
      ),
    );
  app.appendChild(g2);
  wireLinks(app);
}
/* ---------- Team ratings (Elo, built per competition in extras.py) ---------- */
const ELO_COLS = ["#E8A93A", "#4FA3C7", "#E86CA0", "#9B86E0", "#D9895B", "#9A8CA6"];
const eloWinPct = (ra, rb) => 100 / (1 + Math.pow(10, (rb - ra) / 400));
function eloPanel(x, c) {
  const E = x && x.elo;
  if (!E || !E.teams) return null;
  const latestYr = Math.max(
    ...Object.values(E.teams).map((t) => (t.hist[t.hist.length - 1] || [0])[0]),
  );
  // rank teams still playing (a match in the last three seasons) with a few games behind them
  const active = Object.entries(E.teams)
    .filter(([, t]) => t.n >= 10 && (t.hist[t.hist.length - 1] || [0])[0] >= latestYr - 2)
    .sort((a, b) => b[1].r - a[1].r);
  if (!active.length) return null;
  const top = active.slice(0, 6);
  const yrs = [...new Set(top.flatMap(([, t]) => t.hist.map((h) => h[0])))].sort((a, b) => a - b);
  const used = [];
  const series = top.map(([name, t], i) => {
    let col = teamColor(name);
    if (!col || used.some((u) => _colDist(u, col) < 70))
      col = ELO_COLS.find((c) => !used.some((u) => _colDist(u, c) < 70)) || ELO_COLS[i];
    used.push(col);
    return { name, color: col, pts: t.hist.map((h) => [h[0], h[1], true, 99]) };
  });
  const acc = E.acc && E.acc[1] ? Math.round((100 * E.acc[0]) / E.acc[1]) : null;
  const yearAgo = (t) => {
    const h = t.hist.filter((v) => v[0] <= latestYr - 1);
    return h.length ? h[h.length - 1][1] : null;
  };
  const rows = active
    .map(([name, t], i) => {
      const y = yearAgo(t),
        d = y == null ? null : t.r - y;
      return `<tr class="cl" data-team="${esc(name)}"><td class="n dim">${i + 1}</td><td>${esc(name)}</td><td class="n"><b>${t.r}</b></td><td class="n ${d > 0 ? "pos" : d < 0 ? "neg" : "dim"}">${d == null ? "-" : (d > 0 ? "+" : "") + d}</td><td class="n dim">${t.n}</td></tr>`;
    })
    .join("");
  const el =
    $(`<div class="grid bento" style="margin-bottom:13px"><div class="s7"><div class="panel"><h2>Team ratings <span class="r">Elo, end of each season · top ${top.length} now</span></h2>${yrs.length > 1 ? trendLineSVG(series, { fmt: (v) => String(Math.round(v)), label: "Elo rating", ref: 1500 }) : ""}
    <div class="note" style="margin-top:6px">Every team starts at 1500 and gains or loses points after each match, more for beating a stronger side. ${acc != null ? `The higher-rated side won <b>${acc}%</b> of ${E.acc[1].toLocaleString()} decided matches between established teams in ${esc(c.meta.label)}${acc < 56 ? ", so ratings barely predict results here" : ""}.` : ""}</div></div></div>
    <div class="s5"><div class="panel"><h2>Current ratings <span class="r">change = since a year ago</span></h2><div class="tscroll" style="max-height:330px"><table><thead><tr><th class="n">#</th><th>Team</th><th class="n">Rating</th><th class="n">Change</th><th class="n">Matches</th></tr></thead><tbody>${rows}</tbody></table></div></div></div></div>`);
  el.querySelectorAll("tr[data-team]").forEach(
    (tr) =>
      (tr.onclick = () => {
        state.team = tr.dataset.team;
        render();
      }),
  );
  return el;
}
const _teamsViewElo = teamsView;
teamsView = function (app) {
  _teamsViewElo(app);
  const slot = $("<div></div>"),
    h = app.querySelector(".sub");
  if (h) h.parentElement.after(slot);
  else app.prepend(slot);
  ensureExtras(dataKey(), (x) => {
    const p = eloPanel(x, cur());
    if (p) slot.appendChild(p);
  });
};
function teamDetail(app, x, name) {
  const c = cur(),
    t = (c.teams || []).find((r) => r.team === name) || { team: name },
    d = x && x.teams && x.teams[name];
  const back = $(
    '<div class="row" style="margin-top:20px"><button class="pill" id="tback">← teams</button></div>',
  );
  app.appendChild(back);
  back.querySelector("#tback").onclick = () => {
    state.team = null;
    render();
  };
  app.appendChild(
    $(
      `<div style="margin-top:10px"><h1 style="margin:0">${esc(name)}</h1><p class="sub">${esc(c.meta.label)}</p></div>`,
    ),
  );
  if (c.meta.intl) app.appendChild($(`<div style="margin-bottom:10px">${covNote(c, "afg")}</div>`));
  const lost = d ? d.years.reduce((s, y) => s + y[3], 0) : null;
  const k = (l, val) =>
    `<div class="s3"><div class="panel kpi"><div class="l">${l}</div><div class="n">${val == null ? "-" : fmtN(val)}</div></div></div>`;
  const g = $('<div class="grid bento"></div>');
  g.innerHTML = k("Matches", t.matches) + k("Won", t.wins) + k("Lost", lost) + k("Win %", t.winpct);
  app.appendChild(g);
  const et = x && x.elo && x.elo.teams && x.elo.teams[name];
  if (et && et.hist.length >= 2) {
    const peak = et.hist.reduce((a, h) => (h[1] > a[1] ? h : a), et.hist[0]);
    const rank = Object.values(x.elo.teams).filter((o) => o.r > et.r && o.n >= 10).length + 1;
    app.appendChild(
      $(
        `<div class="panel" style="margin-top:13px"><h2>Elo rating <span class="r">now ${et.r} (#${rank} in ${esc(c.meta.label)}) · peak ${peak[1]} in ${peak[0]} · dashed = 1500 start</span></h2>${trendLineSVG([{ name, color: teamColor(name) || "#E8A93A", pts: et.hist.map((h) => [h[0], h[1], true, 99]) }], { fmt: (v) => String(Math.round(v)), label: "Elo rating", ref: 1500 })}</div>`,
      ),
    );
  }
  if (!d) {
    app.appendChild(
      $(
        '<div class="cov" style="margin-top:13px">Results by year, head-to-heads and top players arrive with the next weekly data rebuild.</div>',
      ),
    );
    return;
  }
  const g2 = $('<div class="grid bento" style="margin-top:13px"></div>');
  const yrs = d.years.map((y) => ({
    year: y[0],
    pct: y[1] ? Math.round((100 * y[2]) / y[1]) : 0,
    balls: y[1] >= 3 ? 999 : 0,
    tip: `${y[0]}: won ${y[2]} of ${y[1]} (lost ${y[3]})`,
  }));
  if (yrs.length >= 2)
    g2.appendChild(
      $(
        `<div class="panel s12"><h2>Win % by year <span class="r">hollow = under 3 matches</span></h2>${yearChartSVG(yrs, { pct: { lab: "Win %", unit: "%" } }, "pct", 1)}</div>`,
      ),
    );
  // head to head + opponent picker
  const h2h = d.h2h;
  const sel =
    state.team2 && h2h.find((h) => h[0] === state.team2) ? state.team2 : (h2h[0] || [])[0];
  const pane = $(
    `<div class="panel s7"><h2>Head to head</h2><div class="tscroll"><table><thead><tr><th>Opponent</th><th class="n">P</th><th class="n">W</th><th class="n">L</th><th class="n">Win %</th></tr></thead><tbody>${h2h.map((h) => `<tr class="cl${h[0] === sel ? " on" : ""}" data-opp="${esc(h[0])}"><td>${esc(h[0])}</td><td class="n">${h[1]}</td><td class="n">${h[2]}</td><td class="n">${h[3]}</td><td class="n"><b>${h[1] ? Math.round((100 * h[2]) / h[1]) : 0}%</b></td></tr>`).join("")}</tbody></table></div></div>`,
  );
  g2.appendChild(pane);
  const vs = $('<div class="panel s5"></div>');
  g2.appendChild(vs);
  const drawVs = (opp) => {
    const h = h2h.find((r) => r[0] === opp);
    if (!h) {
      vs.innerHTML = "";
      return;
    }
    const V = _VS[dataKey()];
    if (!V) {
      vs.innerHTML = '<div class="loadbox"><div class="spinner"></div></div>';
      ensureVs(dataKey(), () => drawVs(opp));
      return;
    }
    const v = (V[name] || {})[opp],
      other = (V[opp] || {})[name];
    const recentIds = new Set((x.recent || []).map((mt) => String(mt.id)));
    const RES = { W: ["won", "pos"], L: ["lost", "neg"], T: ["tied", ""], N: ["no result", "dim"] };
    const mrow = (m) => {
      const [lab, cls] = RES[m[2]] || ["", ""],
        txt = `<span class="dim num">${esc(m[0])}</span><span class="mres"><b class="${cls}">${lab}</b>${m[3] ? ` <span class="num">${esc(m[3])}</span> v <span class="num">${esc(m[4])}</span>` : ""}</span>`;
      return recentIds.has(String(m[1]))
        ? `<a class="mrow" ${goAttr("match", m[1])}>${txt}</a>`
        : `<div class="mrow">${txt}</div>`;
    };
    const lead = (rows, bowl, tm) =>
      rows && rows.length
        ? rows
            .map(
              (r) =>
                `<div class="ledrow">${pidLink(pId(x, r[0]), pName(x, r[0]), bowl)}<span class="num">${bowl ? `${r[1]} <span class="dim">wkts</span>` : `${r[1].toLocaleString()} <span class="dim">(SR ${((100 * r[1]) / r[2]).toFixed(0)})</span>`}</span></div>`,
            )
            .join("")
        : '<span class="note">-</span>';
    const ms = v ? v.m : [];
    vs.innerHTML = `<h2>${esc(name)} <span class="dim">vs</span> ${esc(opp)}</h2><div class="row" style="gap:18px;margin:6px 0 12px"><div><div class="dim" style="font-size:11px">Played</div><b class="num" style="font-size:24px">${h[1]}</b></div><div><div class="dim" style="font-size:11px">${esc(name)}</div><b class="num pos" style="font-size:24px">${h[2]}</b></div><div><div class="dim" style="font-size:11px">${esc(opp)}</div><b class="num neg" style="font-size:24px">${h[3]}</b></div></div>
      <div class="bar" style="height:8px;margin-bottom:12px"><span style="width:${h[1] ? (100 * h[2]) / h[1] : 0}%;background:var(--pos)"></span></div>
      ${
        v
          ? `<div class="h2hlead"><div><div class="dim h2hk">Most runs for ${esc(name)}</div>${lead(v.bat, false)}</div><div><div class="dim h2hk">Most wickets for ${esc(name)}</div>${lead(v.bowl, true)}</div>
        ${other ? `<div><div class="dim h2hk">Most runs for ${esc(opp)}</div>${lead(other.bat, false)}</div><div><div class="dim h2hk">Most wickets for ${esc(opp)}</div>${lead(other.bowl, true)}</div>` : ""}</div>`
          : ""
      }
      ${ms.length ? `<div class="dim h2hk" style="margin-top:12px">Every meeting <span style="text-transform:none;letter-spacing:0">(${esc(name)}'s score first)</span></div><div class="h2hm">${ms.slice(0, 10).map(mrow).join("")}</div>${ms.length > 10 ? `<button class="pill h2hmore" style="margin-top:8px">Show all ${ms.length}</button>` : ""}` : '<span class="note">No meetings found.</span>'}
      <a class="pill" style="margin-top:10px;display:inline-block" ${goAttr("team", opp)}>${esc(opp)} page →</a>`;
    const more = vs.querySelector(".h2hmore");
    if (more)
      more.onclick = () => {
        vs.querySelector(".h2hm").innerHTML = ms.map(mrow).join("");
        more.remove();
        wireLinks(vs);
      };
    wireLinks(vs);
  };
  pane.querySelectorAll("tr[data-opp]").forEach(
    (tr) =>
      (tr.onclick = () => {
        state.team2 = tr.dataset.opp;
        pane.querySelectorAll("tr").forEach((r) => r.classList.toggle("on", r === tr));
        drawVs(tr.dataset.opp);
      }),
  );
  drawVs(sel);
  g2.appendChild(
    $(
      `<div class="panel s6"><h2>Top run-scorers for ${esc(name)}</h2>${d.bat.map((b) => `<div class="ledrow">${pidLink(pId(x, b[0]), pName(x, b[0]))}<span class="num">${b[1].toLocaleString()} <span class="dim">(SR ${((100 * b[1]) / b[2]).toFixed(1)})</span></span></div>`).join("")}</div>`,
    ),
  );
  g2.appendChild(
    $(
      `<div class="panel s6"><h2>Top wicket-takers for ${esc(name)}</h2>${d.bowl.map((b) => `<div class="ledrow">${pidLink(pId(x, b[0]), pName(x, b[0]), true)}<span class="num">${b[1]} <span class="dim">(econ ${((6 * b[2]) / b[3]).toFixed(2)})</span></span></div>`).join("")}</div>`,
    ),
  );
  app.appendChild(g2);
  wireLinks(app);
}
window.detailView = function (app) {
  const which =
    state.view === "venues" && state.venue
      ? "venue"
      : state.view === "teams" && state.team
        ? "team"
        : state.view === "matches" && state.match
          ? "match"
          : null;
  if (!which) return false;
  const key = dataKey(),
    draw = (x) => {
      if (which === "venue") venueDetail(app, x, state.venue);
      else if (which === "team") teamDetail(app, x, state.team);
      else if (x) matchDetail(app, x, state.match);
      else
        app.appendChild(
          $('<div class="cov">Match pages arrive with the next weekly data rebuild.</div>'),
        );
    };
  if (_X[key]) draw(xNow());
  else {
    const l = $('<div class="loadbox"><div class="spinner"></div><div>Loading…</div></div>');
    app.appendChild(l);
    ensureExtras(key, (x) => {
      if (dataKey() !== key) return;
      l.remove();
      draw(x);
    });
  }
  return true;
};
