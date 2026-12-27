/* ---------- Rivalries: one batter against one bowler, across every competition ---------- */
const _RIV = {},
  _RIV_CB = {};
let _RIVN = null,
  _RIVN_CB = null;
window.__rivalsLoaded = (sh, d) => {
  _RIV[sh] = d;
};
window.__rivalNames = (d) => {
  _RIVN = d;
};
function ensureRivalNames(cb) {
  if (_RIVN) return cb(_RIVN);
  if (_RIVN_CB) {
    _RIVN_CB.push(cb);
    return;
  }
  _RIVN_CB = [cb];
  const s = document.createElement("script");
  s.src = "rivals/names.js";
  const done = () => {
    const q = _RIVN_CB;
    _RIVN_CB = null;
    q.forEach((f) => f(_RIVN));
  };
  s.onload = done;
  s.onerror = done;
  document.head.appendChild(s);
}
function ensureRivals(pid, cb) {
  const sh = _shardOf(pid);
  if (_RIV[sh]) return cb(_RIV[sh]);
  if (_RIV_CB[sh]) {
    _RIV_CB[sh].push(cb);
    return;
  }
  _RIV_CB[sh] = [cb];
  const s = document.createElement("script");
  s.src = "rivals/" + sh + ".js";
  const done = () => {
    const q = _RIV_CB[sh];
    delete _RIV_CB[sh];
    q.forEach((f) => f(_RIV[sh] || null));
  };
  s.onload = done;
  s.onerror = done;
  document.head.appendChild(s);
}
function rivalryView(app) {
  app.appendChild(
    $(
      `<div><h1>Rivalries</h1><p class="sub">One batter against one bowler across every competition they have met in: internationals and leagues together, season by season. Pairs with ${30}+ balls between them.</p></div>`,
    ),
  );
  const box = $(
    '<div class="loadbox"><div class="spinner"></div><div>Loading rivalries…</div></div>',
  );
  app.appendChild(box);
  ensureRivalNames((N) => {
    box.className = "";
    box.innerHTML = "";
    if (!N) {
      box.innerHTML = '<div class="cov">Rivalries arrive with the next weekly data rebuild.</div>';
      return;
    }
    const nm = (id) => N.n[id] || id;
    const allNames = Object.entries(N.n)
      .map(([id, n]) => [n, id])
      .sort((a, b) => a[0].localeCompare(b[0]));
    const byName = Object.fromEntries(allNames);
    if (!state.rivBat) {
      const c = cur(),
        top = Object.entries(c.players || {}).sort(
          (a, b) => (b[1].runs || 0) - (a[1].runs || 0),
        )[0];
      state.rivBat = top ? top[0] : allNames[0][1];
    }
    const pick =
      $(`<div class="panel riv-pick"><div class="field"><span class="flab">Batter</span><div class="swrap2 ac" style="position:relative"><input id="rvb" placeholder="batter name…" autocomplete="off" value="${esc(nm(state.rivBat))}"/><div class="aclist" style="display:none"></div></div></div>
      <span class="riv-vs">vs</span><div class="field"><span class="flab">Bowler</span><div class="swrap2 ac" style="position:relative"><input id="rvw" placeholder="bowler name…" autocomplete="off"/><div class="aclist" style="display:none"></div></div></div></div>`);
    const body = $('<div style="margin-top:13px"></div>');
    box.appendChild(pick);
    box.appendChild(body);
    const names = allNames.map((a) => a[0]);
    const draw = () =>
      ensureRivals(state.rivBat, (D) => {
        const mine = (D && D[state.rivBat]) || {};
        const opp = Object.entries(mine)
          .map(([bw, recs]) => ({
            bw,
            balls: recs.reduce((a, r) => a + r[2], 0),
            runs: recs.reduce((a, r) => a + r[3], 0),
            outs: recs.reduce((a, r) => a + r[4], 0),
            recs,
          }))
          .sort((a, b) => b.balls - a.balls);
        if (!opp.length) {
          body.innerHTML = `<div class="cov">${esc(nm(state.rivBat))} has no bowler they have faced for 30+ balls.</div>`;
          return;
        }
        if (!state.rivBowl || !mine[state.rivBowl]) state.rivBowl = opp[0].bw;
        pick.querySelector("#rvw").value = nm(state.rivBowl);
        const R = opp.find((o) => o.bw === state.rivBowl),
          bid = state.rivBat,
          wid = state.rivBowl;
        const sr = R.balls ? (100 * R.runs) / R.balls : 0,
          avg = R.outs ? R.runs / R.outs : null,
          bpd = R.outs ? R.balls / R.outs : null;
        // who is on top: runs per dismissal against a par of 30, scaled by strike rate against 100 (simple, format-mixed)
        // red-ball cricket (Tests, first-class) is judged on average; white-ball on average and strike rate
        const red = /Tests|Championship|Shield|Trophy/;
        const redShare = R.recs.reduce((a, r) => a + (red.test(N.c[r[0]]) ? r[2] : 0), 0) / R.balls;
        const parAvg = 30 + 10 * redShare,
          parSR = 130 - 75 * redShare;
        const batEdge = Math.max(
          0.08,
          Math.min(
            0.92,
            0.5 +
              (0.28 + 0.12 * redShare) * Math.tanh(((avg == null ? R.runs : avg) - parAvg) / 22) +
              (0.22 - 0.12 * redShare) * Math.tanh((sr - parSR) / 35),
          ),
        );
        const byComp = {};
        R.recs.forEach((r) => {
          const k = N.c[r[0]];
          const v = (byComp[k] = byComp[k] || [0, 0, 0, Infinity, 0]);
          v[0] += r[2];
          v[1] += r[3];
          v[2] += r[4];
          v[3] = Math.min(v[3], r[1]);
          v[4] = Math.max(v[4], r[1]);
        });
        const byYear = {};
        R.recs.forEach((r) => {
          const v = (byYear[r[1]] = byYear[r[1]] || [0, 0, 0]);
          v[0] += r[2];
          v[1] += r[3];
          v[2] += r[4];
        });
        const yrs = Object.keys(byYear)
            .map(Number)
            .sort((a, b) => a - b),
          maxR = Math.max(...yrs.map((y) => byYear[y][1]), 1);
        const W = CW(720),
          H = 190,
          pad = 34,
          bw = Math.min(46, ((W - 2 * pad) / Math.max(yrs.length, 1)) * 0.66);
        const X = (i) => pad + ((i + 0.5) * (W - 2 * pad)) / yrs.length,
          Y = (v) => H - pad - (v / maxR) * (H - 2 * pad - 10);
        const bars = yrs
          .map((y, i) => {
            const v = byYear[y];
            return `<g><rect x="${(X(i) - bw / 2).toFixed(1)}" y="${Y(v[1]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - pad - Y(v[1])).toFixed(1)}" rx="3" fill="#E8A93A" fill-opacity=".85"><title>${y}: ${v[1]} runs off ${v[0]} balls, out ${v[2]} time${v[2] === 1 ? "" : "s"}</title></rect>
        ${Array.from({ length: v[2] }, (_, k) => `<circle cx="${X(i).toFixed(1)}" cy="${(Y(v[1]) - 9 - k * 11).toFixed(1)}" r="4.2" fill="#9B86E0"/>`).join("")}
        <text x="${X(i).toFixed(1)}" y="${H - pad + 14}" text-anchor="middle" fill="#978BA0" font-size="9.5">'${String(y).slice(2)}</text></g>`;
          })
          .join("");
        const chart = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Runs and dismissals by season">${axisTicksSVG(null, Y, null, [0, maxR], [pad, pad, W - pad, H - pad])}${bars}</svg>`;
        const k = (l, v, s2) =>
          `<div class="s3"><div class="panel kpi"><div class="l">${l}</div><div class="n">${v}</div>${s2 ? `<div class="s">${s2}</div>` : ""}</div></div>`;
        body.innerHTML = `<div class="riv-hero"><div class="riv-side">${faceHTML(bid, nm(bid), "xl")}<div class="riv-nm">${pidLink(bid, nm(bid))}</div><div class="dim">batter</div></div>
          <div class="riv-mid"><div class="riv-vs2">vs</div><div class="riv-bar"><span style="width:${(100 * batEdge).toFixed(0)}%"></span></div>
          <div class="riv-edge">${batEdge > 0.58 ? esc(nm(bid)) + " has the upper hand" : batEdge < 0.42 ? esc(nm(wid)) + " has the upper hand" : "Evenly matched"}</div></div>
          <div class="riv-side">${faceHTML(wid, nm(wid), "xl")}<div class="riv-nm">${pidLink(wid, nm(wid), true)}</div><div class="dim">bowler</div></div></div>
        <div class="grid bento" style="margin-top:13px">${k("Balls", R.balls.toLocaleString(), `${Object.keys(byComp).length} competition${Object.keys(byComp).length === 1 ? "" : "s"}`)}${k("Runs", R.runs.toLocaleString(), `strike rate ${sr.toFixed(1)}`)}
          ${k("Dismissals", R.outs, bpd ? `one every ${bpd.toFixed(0)} balls` : "never dismissed")}${k("Average", avg == null ? "-" : avg.toFixed(1), "runs per dismissal")}</div>
        <div class="grid bento" style="margin-top:13px"><div class="panel s7"><h2>Season by season <span class="r">bars = runs · red dots = dismissals</span></h2>${chart}</div>
          <div class="panel s5"><h2>By competition</h2><div class="tscroll"><table><thead><tr><th>Competition</th><th class="n">Balls</th><th class="n">Runs</th><th class="n">Out</th><th class="n">SR</th></tr></thead><tbody>
          ${Object.entries(byComp)
            .sort((a, b) => b[1][0] - a[1][0])
            .map(
              ([cn, v]) =>
                `<tr><td>${esc(cn)} <span class="dim">${v[3] === v[4] ? v[3] : v[3] + "–" + v[4]}</span></td><td class="n">${v[0]}</td><td class="n"><b>${v[1]}</b></td><td class="n">${v[2]}</td><td class="n">${v[0] ? ((100 * v[1]) / v[0]).toFixed(1) : "-"}</td></tr>`,
            )
            .join("")}</tbody></table></div></div></div>
        <div class="panel" style="margin-top:13px"><h2>${esc(nm(bid))}'s biggest rivalries <span class="r">bowlers faced most, all competitions</span></h2><div class="riv-list">
          ${opp
            .slice(0, 12)
            .map(
              (o) =>
                `<button type="button" class="riv-chip${o.bw === wid ? " on" : ""}" data-bw="${esc(o.bw)}">${faceHTML(o.bw, nm(o.bw), "sm")}<span>${esc(nm(o.bw))}</span><span class="dim">${o.runs}/${o.outs} · ${o.balls}b</span></button>`,
            )
            .join("")}</div></div>`;
        body.querySelectorAll(".riv-chip").forEach(
          (b) =>
            (b.onclick = () => {
              state.rivBowl = b.dataset.bw;
              draw();
            }),
        );
        wireLinks(body);
      });
    autocomplete(pick.querySelector("#rvb"), names, (n) => {
      if (n && byName[n]) {
        state.rivBat = byName[n];
        state.rivBowl = null;
        draw();
      }
    });
    autocomplete(pick.querySelector("#rvw"), names, (n) => {
      if (n && byName[n]) {
        state.rivBowl = byName[n];
        draw();
      }
    });
    draw();
  });
}
window.EXTRA_VIEWS = {
  bowlto: (app) => withSince(bowlToView, app),
  matches: matchesView,
  trends: trendsView,
  season: seasonView,
  rivalry: rivalryView,
};
