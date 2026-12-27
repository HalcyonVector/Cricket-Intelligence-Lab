/* ===================== bowler profile ===================== */
const BOWL_ARCH_COLOR = {
  "Strike bowler": "#9B86E0",
  Holder: "#E8A93A",
  "Powerplay specialist": "#E86CA0",
  "Death specialist": "#4FA3C7",
  Workhorse: "#9A8CA6",
};
const BOWL_DEFS = {
  wkts: { lab: "Wickets", unit: "wkts", bar: true },
  econ: { lab: "Economy", unit: "econ", lowerBetter: true },
  sr: { lab: "Strike rate", unit: "balls/wkt", lowerBetter: true },
};
const _bowlerProfile = bowlerProfile;
bowlerProfile = function (id) {
  let w;
  let useSince =
    (state.since || state.fm) && _X[dataKey()] && !_X[dataKey()]._missing && filtersOn();
  const outsideB = useSince && !getFiltered().bowlers[id];
  if (outsideB) useSince = false;
  if (useSince)
    withSince(() => {
      w = _bowlerProfile(id);
    }, document.createElement("div"));
  else w = _bowlerProfile(id);
  if ((state.since || state.fm) && !_X[dataKey()]) ensureExtras(dataKey(), () => render());
  const xf = _X[dataKey()],
    c = useSince && xf && xf._flt ? xf._flt.c : cur(),
    b = (c.bowlers || {})[id];
  if (!b || !w || !w.firstElementChild) return w;
  stickyHeader(w);
  teamCard(w, b);
  w.classList.add("prof-bowl");
  const hdr = w.querySelector(".phead h1");
  if (hdr && b.archetype)
    hdr.after(
      $(
        `<span class="arch" style="background:${BOWL_ARCH_COLOR[b.archetype] || "#888"}22;color:${BOWL_ARCH_COLOR[b.archetype] || "#aaa"}" title="${esc(GLOSSARY[b.archetype.toLowerCase()] || "")}">${esc(b.archetype)}</span>`,
      ),
    );
  if (useSince) {
    const bn = $(filterBanner());
    w.insertBefore(bn, w.children[1] || null);
    _wireClear(bn);
  }
  if (outsideB)
    w.insertBefore(
      $(
        '<div class="cov">No balls bowled in the current filter selection, so this profile shows all their matches.</div>',
      ),
      w.children[1] || null,
    );
  w.insertBefore(alsoPlayedStrip(id, true), w.children[1] || null);
  w.appendChild(careerAcrossPanel(id));
  {
    const note = $(`<div>${covNote(c, "profile")}</div>`);
    w.insertBefore(note, w.children[2] || null);
    ensureExtras(c.meta.key, (x) => {
      if (startedBeforeCoverage(c, x, id, true))
        note.insertAdjacentHTML("beforeend", covNote(c, "early"));
    });
  }

  // form by year (this competition)
  const form = $(
    '<div class="panel" style="margin-top:13px"><h2>Form by year <span class="r">loading…</span></h2></div>',
  );
  w.insertBefore(form, w.children[2] || null);
  form.after(rollingFormPanel(id, true));
  let metric = state.bowlMetric || "wkts";
  ensureExtras(dataKey(), (x) => {
    const rows = (x && scopeRows(x).byW[id]) || [];
    if (!rows.length) {
      form.remove();
      return;
    }
    const years = rows
      .filter((r) => r[2])
      .map((r) => ({
        year: r[1],
        balls: r[2],
        runs: r[3],
        wkts: r[4],
        econ: +((6 * r[3]) / r[2]).toFixed(2),
        sr: r[4] ? +(r[2] / r[4]).toFixed(1) : null,
      }))
      .sort((a, b) => a.year - b.year);
    years.forEach(
      (y) =>
        (y.tip = `${y.year}: ${y.wkts} wkts · econ ${y.econ} · SR ${y.sr == null ? "-" : y.sr} · ${y.balls} balls`),
    );
    const draw = () => {
      form.innerHTML =
        `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:8px"><h2 style="margin:0">Form by year <span class="r">${esc(c.meta.label)} · gold = best</span></h2>${metricSeg(BOWL_DEFS, metric)}</div>` +
        yearChartSVG(years, BOWL_DEFS, metric, 60);
      form.querySelectorAll("[data-m]").forEach(
        (bt) =>
          (bt.onclick = () => {
            metric = state.bowlMetric = bt.dataset.m;
            draw();
          }),
      );
    };
    draw();
  });

  const g = $('<div class="grid bento" style="margin-top:13px"></div>');
  const CL = {
    won: "In wins",
    lost: "In defeats",
    defending: "Defending a total",
    first: "Bowling first",
    knockout: "Knockouts",
  };
  const ctx = b.context || {};
  g.appendChild(
    $(
      `<div class="panel s4"><h2>Context splits</h2><div class="tscroll"><table><thead><tr><th>Split</th><th class="n">Econ</th><th class="n">Wkts</th><th class="n">SR</th><th class="n">Balls</th></tr></thead><tbody>${
        Object.keys(CL)
          .filter((k) => ctx[k])
          .map((k) => {
            const v = ctx[k];
            return `<tr><td>${CL[k]}</td><td class="n">${v.econ}</td><td class="n">${v.wkts}</td><td class="n">${fmtN(v.sr)}</td><td class="n dim">${v.balls}</td></tr>`;
          })
          .join("") || '<tr><td class="note" colspan="5">n/a (needs 24+ balls per split)</td></tr>'
      }</tbody></table></div></div>`,
    ),
  );
  const sh = b.phase_share || {};
  const shRows = ["powerplay", "middle", "death"]
    .filter((k) => sh[k])
    .map(
      (k) =>
        `<div class="minibar norank"><span style="text-transform:capitalize">${k}</span><div class="bar"><span style="width:${sh[k]}%"></span></div><span class="num">${sh[k]}%</span></div>`,
    )
    .join("");
  g.appendChild(
    $(
      `<div class="panel s4"><h2>When they bowl <span class="r">share of balls</span></h2>${shRows || '<span class="note">Phase data applies to limited-overs cohorts.</span>'}${b.archetype ? `<div class="note" style="margin-top:8px"><b style="color:var(--ink)">${esc(b.archetype)}:</b> ${esc(GLOSSARY[b.archetype.toLowerCase()] || "")}</div>` : ""}</div>`,
    ),
  );
  const sims = (b.similar || [])
    .map(
      (s) =>
        `<div class="ledrow">${pidLink(s.pid, s.name, true)}<span class="num muted">${(s.score * 100).toFixed(0)}%</span></div>`,
    )
    .join("");
  g.appendChild(
    $(
      `<div class="panel s4"><h2>Most similar</h2>${sims || '<span class="note">n/a (needs rate qualifier)</span>'}<div class="note" style="margin-top:6px">Closest economy, strike rate, dot % and boundary %, each measured against the rest of the competition</div></div>`,
    ),
  );
  w.appendChild(g);

  if (b.qualified) {
    const B = c.bowlers;
    w.appendChild(
      $(`<div class="grid bento" style="margin-top:13px"><div class="panel s12"><h2>Where they stand <span class="r">every rated bowler in ${esc(c.meta.label)}</span></h2><div class="distgrid">
      ${distStrip(_poolVals(B, "economy"), b.economy, "Economy", true)}${distStrip(_poolVals(B, "bowl_sr"), b.bowl_sr, "Strike rate (balls/wkt)", true)}
      ${distStrip(_poolVals(B, "dot_pct"), b.dot_pct, "Dot %")}${distStrip(_poolVals(B, "bnd_pct"), b.bnd_pct, "Boundary % conceded", true)}</div></div></div>`),
    );
  }
  // matchups from the bowler's side (full pair list)
  const mu = $('<div class="grid bento" style="margin-top:13px"></div>');
  w.appendChild(mu);
  getMatchups(c, (st) => {
    const rows = (st.rows || c.matchups_top || []).filter((m) => m.bowler === id);
    if (!rows.length) return;
    const tbl = (arr, t) =>
      `<div class="panel s6"><h2>${t}</h2><div class="tscroll"><table><thead><tr><th>Batter</th><th class="n">B</th><th class="n">R</th><th class="n">W</th><th class="n">SR</th><th class="n">Dom</th></tr></thead><tbody>${arr.map((m) => `<tr><td>${pidLink(m.batter, m.batter_name)}</td><td class="n">${m.balls}</td><td class="n">${m.runs}</td><td class="n">${m.outs}</td><td class="n">${fmtN(m.sr)}</td><td class="n"><b>${m.dominance}</b></td></tr>`).join("")}</tbody></table></div></div>`;
    mu.appendChild(
      $(
        tbl(
          rows
            .slice()
            .sort((a, b) => a.dominance - b.dominance)
            .slice(0, 6),
          "Dominates",
        ),
      ),
    );
    mu.appendChild(
      $(
        tbl(
          rows
            .slice()
            .sort((a, b) => b.dominance - a.dominance)
            .slice(0, 6),
          "Struggles against",
        ),
      ),
    );
    wireLinks(mu);
  });
  wireLinks(w);
  return w;
};

/* ===================== leaderboards / records under the time filter ===================== */
["playersView", "bowlersView", "recordsView"].forEach((n) => {
  const orig = window[n];
  window[n] = (app) => withSince(orig, app);
});

/* ===================== Bowl to… ===================== */
function bowlToView(app) {
  const c = cur(),
    m = c.meta,
    isTest = m.format === "test";
  app.appendChild(
    $(
      `<div><h1>Who should bowl to…</h1><p class="sub">Pick a batter. You get the bowlers with the best record against them, and the best options for a phase of the innings in ${esc(m.label)}.</p></div>`,
    ),
  );
  const names = Object.values(c.players)
    .filter((p) => p.balls >= 30)
    .map((p) => p.name)
    .sort();
  const byName = {};
  Object.entries(c.players).forEach(([id, p]) => {
    byName[p.name] = id;
  });
  const box = $(`<div class="panel"><div class="toolbar">
    <div class="field"><span class="flab">Batter</span><div class="ac"><input id="btq" placeholder="Batter…" autocomplete="off" style="width:240px"/><div class="aclist" style="display:none"></div></div></div>
    ${isTest ? "" : `<div class="field"><span class="flab">Phase</span><div class="seg" id="btph"><button data-p="" class="on">Any</button><button data-p="powerplay">Powerplay</button><button data-p="middle">Middle</button><button data-p="death">Death</button></div></div>`}
  </div><div id="btres" style="margin-top:12px"><span class="note">Start typing a batter's name.</span></div></div>`);
  app.appendChild(box);
  let pid = state.btPid && c.players[state.btPid] ? state.btPid : null,
    phase = "";
  const res = box.querySelector("#btres");
  function draw() {
    if (!pid) return;
    const p = c.players[pid];
    res.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading every matchup…</div></div>';
    getMatchups(c, (st) => {
      const all = (st.rows || c.matchups_top || []).filter((x) => x.batter === pid);
      const B = c.bowlers || {},
        ph = phase,
        bp = ph && ((p._ph && p._ph[ph]) || (p.phases && p.phases[ph]));
      const proven = all
        .slice()
        .sort((a, b) => a.dominance - b.dominance || b.balls - a.balls)
        .slice(0, 10);
      const hist = {};
      all.forEach((x) => {
        hist[x.bowler] = x;
      });
      const minB = isTest ? 300 : 60;
      const cand = Object.entries(B)
        .filter(([, b]) =>
          ph ? b.phases && b.phases[ph] && b.phases[ph].balls >= minB : b.qualified,
        )
        .map(([id, b]) => {
          const s = ph ? b.phases[ph] : b;
          const h = hist[id];
          // lower is better: economy in the phase, nudged by their head-to-head with this batter
          const score = s.economy * (h && h.balls >= 12 ? 0.6 + 0.8 * h.dominance : 1);
          return {
            id,
            name: b.name,
            econ: s.economy,
            dot: s.dot_pct,
            wkts: s.wickets,
            balls: s.balls,
            h,
            score,
          };
        })
        .sort((a, b) => a.score - b.score)
        .slice(0, 12);
      const head = bp
        ? `<div class="note" style="margin-bottom:10px">${esc(p.name)} in the ${ph}: SR <b style="color:var(--ink)">${bp.sr}</b>, avg ${bp.avg}, ${bp.balls} balls. Overall SR ${p.sr}.</div>`
        : `<div class="note" style="margin-bottom:10px">${esc(p.name)}: SR <b style="color:var(--ink)">${p.sr}</b>, avg ${p.avg}, dot ${p.dot_pct}%, ${p.balls.toLocaleString()} balls.</div>`;
      res.innerHTML =
        head +
        `<div class="grid bento">
        <div class="panel s6"><h2>Proven against ${esc(p.name)} <span class="r">lowest dominance first</span></h2>${proven.length ? `<div class="tscroll"><table><thead><tr><th>Bowler</th><th class="n">Balls</th><th class="n">Runs</th><th class="n">Outs</th><th class="n">SR</th><th class="n">Dom</th></tr></thead><tbody>${proven.map((x) => `<tr><td>${pidLink(x.bowler, x.bowler_name, true)}</td><td class="n">${x.balls}</td><td class="n">${x.runs}</td><td class="n">${x.outs}</td><td class="n">${fmtN(x.sr)}</td><td class="n"><b style="color:${x.dominance <= 0.45 ? "var(--pos)" : x.dominance >= 0.55 ? "var(--neg)" : "var(--ink)"}">${x.dominance}</b></td></tr>`).join("")}</tbody></table></div>` : `<span class="note">No bowler has bowled ${st.min || 12}+ balls to ${esc(p.name)} in this competition.</span>`}</div>
        <div class="panel s6"><h2>Best options ${ph ? "in the " + ph : "overall"} <span class="r">economy, adjusted by head-to-head</span></h2><div class="tscroll"><table><thead><tr><th>Bowler</th><th class="n">Econ</th><th class="n">Dot%</th><th class="n">Wkts</th><th class="n">vs him</th></tr></thead><tbody>${cand.map((x) => `<tr><td>${pidLink(x.id, x.name, true)}</td><td class="n"><b>${x.econ}</b></td><td class="n">${fmtN(x.dot)}</td><td class="n">${x.wkts}</td><td class="n">${x.h ? `<span title="${x.h.balls} balls, ${x.h.runs} runs, ${x.h.outs} outs">${x.h.runs}/${x.h.outs} (${x.h.balls}b)</span>` : '<span class="dim">-</span>'}</td></tr>`).join("")}</tbody></table></div>
        <div class="note" style="margin-top:6px">${ph ? `Bowlers with ${minB}+ balls in the ${ph}.` : `Rated bowlers (${m.rate_min_bowl}+ balls).`} A good head-to-head (12+ balls) moves a bowler up; a poor one moves them down.</div></div></div>`;
      wireLinks(res);
    });
  }
  autocomplete(box.querySelector("#btq"), names, (v) => {
    pid = byName[v] || null;
    state.btPid = pid;
    draw();
  });
  box.querySelectorAll("#btph button").forEach(
    (b) =>
      (b.onclick = () => {
        phase = b.dataset.p;
        box.querySelectorAll("#btph button").forEach((x) => x.classList.toggle("on", x === b));
        draw();
      }),
  );
  if (pid) {
    box.querySelector("#btq").value = c.players[pid].name;
    draw();
  }
}
