const INN_COL_DEFAULT = ["#E8A93A", "#4FA3C7", "#9B86E0", "#E86CA0"];
let INN_COL = INN_COL_DEFAULT.slice();
function wormSVG(inns) {
  const W = CW(720),
    H = 240,
    pad = 38,
    maxO = Math.max(...inns.map((i) => i.overs.length), 1);
  const cum = inns.map((i) => {
    let s = 0;
    return i.overs.map((o) => (s += o[0]));
  });
  const mx = Math.max(...cum.map((cs) => cs[cs.length - 1] || 0), 1);
  const X = (o) => pad + (o / maxO) * (W - 2 * pad),
    Y = (v) => H - pad - (v / mx) * (H - 2 * pad);
  const lines = inns
    .map((inn, k) => {
      const cs = cum[k];
      const pts = [`${X(0)},${Y(0)}`]
        .concat(cs.map((v, o) => `${X(o + 1).toFixed(1)},${Y(v).toFixed(1)}`))
        .join(" ");
      const wk = inn.overs
        .map((o, j) =>
          o[1]
            ? `<circle cx="${X(j + 1).toFixed(1)}" cy="${Y(cs[j]).toFixed(1)}" r="${2.5 + o[1]}" fill="${INN_COL[k % 4]}" fill-opacity=".9" stroke="#150E1B"><title>Over ${j + 1}: ${o[1]} wicket${o[1] > 1 ? "s" : ""}, ${cs[j]} runs</title></circle>`
            : "",
        )
        .join("");
      return `<polyline points="${pts}" fill="none" stroke="${INN_COL[k % 4]}" stroke-width="2.2"/>${wk}`;
    })
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Run progression by over">${axisTicksSVG(X, Y, [0, maxO], [0, mx], [pad, pad, W - pad, H - pad])}<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/>${lines}<text x="${W / 2}" y="${H - 4}" text-anchor="middle" fill="#978BA0" font-size="10">Overs →</text></svg>`;
}
function manhattanSVG(inns) {
  const W = CW(720),
    H = 200,
    pad = 38,
    maxO = Math.max(...inns.map((i) => i.overs.length), 1),
    n = inns.length;
  const mx = Math.max(...inns.flatMap((i) => i.overs.map((o) => o[0])), 1),
    gw = (W - 2 * pad) / maxO,
    bw = Math.max(1, (gw * 0.8) / n);
  const Y = (v) => H - pad - (v / mx) * (H - 2 * pad);
  const bars = inns
    .map((inn, k) =>
      inn.overs
        .map((o, j) => {
          const x = pad + j * gw + gw * 0.1 + k * bw,
            y = Y(o[0]);
          return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - pad - y).toFixed(1)}" fill="${INN_COL[k % 4]}" fill-opacity="${o[1] ? 1 : 0.6}"><title>${esc(inn.team || "")} over ${j + 1}: ${o[0]} runs${o[1] ? ", " + o[1] + " wkt" : ""}</title></rect>`;
        })
        .join(""),
    )
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Runs per over">${axisTicksSVG((o) => pad + o * gw, Y, maxO <= 50 ? [0, maxO] : null, [0, mx], [pad, pad, W - pad, H - pad], { nx: 5 })}<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/>${bars}</svg>`;
}
function matchDetail(app, x, id) {
  const mt = x.recent.find((r) => r.id === id);
  if (!mt) {
    app.appendChild($('<div class="cov">This match is no longer in the recent list.</div>'));
    return;
  }
  {
    const [ca, cb] = matchColors(mt.teams[0], mt.teams[1]),
      byTeam = { [mt.teams[0]]: ca, [mt.teams[1]]: cb };
    INN_COL = mt.inns.map((inn, k) => byTeam[inn.team] || INN_COL_DEFAULT[k % 4]);
    while (INN_COL.length < 4) INN_COL.push(INN_COL_DEFAULT[INN_COL.length]);
  }
  const back = $(
    '<div class="row" style="margin-top:20px;gap:10px;align-items:center"><button class="pill" id="mback">← matches</button></div>',
  );
  app.appendChild(back);
  back.querySelector("#mback").onclick = () => {
    state.match = null;
    render();
  };
  app.appendChild(
    $(
      `<div style="margin-top:10px"><h1 style="margin:0">${esc(mt.teams[0])} <span class="dim">vs</span> ${esc(mt.teams[1])}</h1><p class="sub">${esc(mt.date)} · <a ${goAttr("venue", (mt.venue || "").split(",")[0].trim())}>${esc(mt.venue || "")}</a>${mt.stage ? " · " + esc(mt.stage) : ""} · toss: ${esc(mt.toss[0] || "-")} chose to ${esc(mt.toss[1] || "-")}</p>${(window.CIL_REBUILT || []).includes(String(mt.id)) ? `<div class="covnote">${COV_ICON}<span>Rebuilt from ESPNcricinfo's ball-by-ball commentary: Cricsheet ${covLink(CS_AFG, "withholds")} Afghanistan's matches.</span></div>` : ""}</div>`,
    ),
  );
  const g = $('<div class="grid bento"></div>');
  g.appendChild(
    $(
      `<div class="panel s12"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:10px"><h2 style="margin:0;font-size:18px">${esc(resultText(mt))}</h2><div class="row" style="gap:16px;flex-wrap:wrap">${mt.inns.map((i, k) => `<span class="num"><span class="sw" style="background:${INN_COL[k % 4]};display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:6px"></span>${esc(i.team || "")} <b>${i.runs}/${i.wkts}</b> <span class="dim">(${i.overs.length} ov)</span></span>`).join("")}</div></div></div>`,
    ),
  );
  if (mt.elo) {
    const [ra, rb] = mt.elo,
      pa = eloWinPct(ra, rb),
      fav = pa >= 50 ? 0 : 1,
      won = mt.winner ? mt.winner === mt.teams[fav] : null;
    g.appendChild(
      $(
        `<div class="panel s12"><h2>Before the match <span class="r">Elo ratings</span></h2><div class="row" style="gap:18px;flex-wrap:wrap;align-items:center"><span><b>${esc(mt.teams[0])}</b> ${ra}</span><span><b>${esc(mt.teams[1])}</b> ${rb}</span><span class="dim">${esc(mt.teams[fav])} favoured, ${Math.round(Math.max(pa, 100 - pa))}% from ratings alone${won == null ? "" : won ? " · the favourite won" : " · an upset"}</span></div></div>`,
      ),
    );
  }
  const wpSlot = $('<div class="panel s12" style="display:none"></div>');
  g.appendChild(wpSlot);
  const projSlot = $('<div class="panel s12" style="display:none"></div>');
  g.appendChild(projSlot);
  ensureWinProb((wp) => {
    const c = cur(),
      model = wpModel(wp, c.meta.format, c.meta.gender);
    if (!model || c.meta.format === "test" || mt.inns.length < 2) return;
    const i1 = mt.inns[0],
      i2 = mt.inns[1],
      target = i1.runs + 1,
      series = [winProbFirst(model, 1, 0, 0, 0)];
    let r = 0,
      w = 0,
      b = 0;
    i1.overs.forEach((o) => {
      r += o[0];
      w += o[1];
      b = Math.min(b + 6, model.T);
      series.push(winProbFirst(model, 1, r, b, w));
    });
    const split = series.length - 1;
    r = 0;
    w = 0;
    b = 0;
    i2.overs.forEach((o) => {
      r += o[0];
      w += o[1];
      b = Math.min(b + 6, model.T);
      series.push(winProbFirst(model, 2, r, b, w, target));
    });
    const swing = series
      .slice(1)
      .map((v, k) => ({ k, d: Math.abs(v - series[k]) }))
      .sort((x, z) => z.d - x.d)[0];
    const at = swing
      ? swing.k < split
        ? `${esc(i1.team)} over ${swing.k + 1}`
        : `${esc(i2.team)} over ${swing.k - split + 1}`
      : "";
    wpSlot.innerHTML = `<h2>Win probability <span class="r">biggest swing: ${at}</span></h2>${winProbSVG(series, i1.team || "Batting first", i2.team || "Chasing", split)}
      <div class="note" style="margin-top:6px">From runs, balls and wickets after each over, using a model trained on every ${c.meta.format.toUpperCase()} in the data. It doesn't know the teams, the pitch or rain rules.</div>`;
    wpSlot.style.display = "";
    if (model.proj) {
      const fac = projFactor(model, c.meta),
        halfK = Math.floor(model.T / 12);
      let pr = 0,
        pw = 0,
        pb = 0;
      const ps = [projectTotal(model, 0, 0, 0, fac)];
      i1.overs.forEach((o) => {
        pr += o[0];
        pw += o[1];
        pb = Math.min(pb + 6, model.T);
        ps.push(projectTotal(model, pr, pb, pw, fac));
      });
      // the chase: where it would finish at this pace (above the target line = on course)
      pr = pw = pb = 0;
      const cs = [projectTotal(model, 0, 0, 0, fac)];
      i2.overs.forEach((o) => {
        pr += o[0];
        pw += o[1];
        pb = Math.min(pb + 6, model.T);
        cs.push(projectTotal(model, pr, pb, pw, fac));
      });
      const half = ps[Math.min(ps.length - 1, halfK)],
        ch = cs[Math.min(cs.length - 1, halfK)];
      const facNote =
        Math.abs(fac - 1) >= 0.02
          ? ` Scaled by ${fac.toFixed(2)} because ${esc(c.meta.label)} has scored ${fac > 1 ? "more" : "less"} than the average ${c.meta.format.toUpperCase()} over the last three seasons.`
          : "";
      const rec = model.proj_mae_recent && model.proj_mae_recent[1];
      projSlot.innerHTML = `<h2>Projected totals <span class="r">at the halfway mark: ${esc(i1.team || "Batting first")} ${Math.round(half)} (made ${i1.runs}) · ${esc(i2.team || "Chasing")} on pace for ${Math.round(ch)} (target ${target})</span></h2>
        <div class="grid bento"><div class="s6">${projSVG(ps, i1.runs, `final ${i1.runs}`, `${i1.team || "Batting first"} projected total`)}</div>
        <div class="s6">${projSVG(cs, target, `target ${target}`, `${i2.team || "Chasing"} pace (above the line = on course)`, INN_COL[1])}</div></div>
        <div class="note" style="margin-top:6px">After each over: runs so far plus the average runs still to come from the same overs and wickets, across every completed first innings in ${c.meta.format.toUpperCase()}s in the data.${facNote} On recent matches it is typically about ${rec || model.proj_mae_mid || "?"} runs out at the halfway mark. For the chase it shows where the innings would end at that rate if it ran the full distance, not whether they win.</div>`;
      projSlot.style.display = "";
    }
  });
  g.appendChild(
    $(
      `<div class="panel s12"><h2>Run progression <span class="r">dots = wickets</span></h2>${wormSVG(mt.inns)}</div>`,
    ),
  );
  g.appendChild(
    $(
      `<div class="panel s12"><h2>Runs per over <span class="r">solid = wicket in the over</span></h2>${manhattanSVG(mt.inns)}</div>`,
    ),
  );
  mt.inns.forEach((inn, k) => {
    g.appendChild(
      $(
        `<div class="panel s6"><h2><span style="color:${INN_COL[k % 4]}">●</span> ${esc(inn.team || "Innings " + (k + 1))} batting <span class="r">${inn.runs}/${inn.wkts}</span></h2><div class="tscroll"><table><thead><tr><th>Batter</th><th class="n">R</th><th class="n">B</th><th class="n">SR</th></tr></thead><tbody>${inn.bat.map((b) => `<tr><td>${pidLink(pId(x, b[0]), pName(x, b[0]))}${b[3] ? "" : ' <span class="dim">not out</span>'}</td><td class="n"><b>${b[1]}</b></td><td class="n dim">${b[2]}</td><td class="n">${b[2] ? ((100 * b[1]) / b[2]).toFixed(1) : "-"}</td></tr>`).join("")}</tbody></table></div></div>`,
      ),
    );
    g.appendChild(
      $(
        `<div class="panel s6"><h2>Bowling <span class="r">to ${esc(inn.team || "")}</span></h2><div class="tscroll"><table><thead><tr><th>Bowler</th><th class="n">O</th><th class="n">R</th><th class="n">W</th><th class="n">Econ</th></tr></thead><tbody>${inn.bowl.map((b) => `<tr><td>${pidLink(pId(x, b[0]), pName(x, b[0]), true)}</td><td class="n">${Math.floor(b[1] / 6)}${b[1] % 6 ? "." + (b[1] % 6) : ""}</td><td class="n">${b[2]}</td><td class="n"><b>${b[3]}</b></td><td class="n">${b[1] ? ((6 * b[2]) / b[1]).toFixed(2) : "-"}</td></tr>`).join("")}</tbody></table></div></div>`,
      ),
    );
  });
  g.appendChild(
    $(
      '<div class="panel s12"><span class="note">Top 11 batters and top 8 bowlers per innings, from Cricsheet ball-by-ball.</span></div>',
    ),
  );
  app.appendChild(g);
  wireLinks(app);
}
