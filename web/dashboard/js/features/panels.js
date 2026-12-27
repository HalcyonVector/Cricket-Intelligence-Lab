/* Matchup rows for the current filters: the full-member set comes from the extras file. */
function getMatchups(c, cb) {
  if (state.fm && meta(c.meta.key).intl) {
    ensureExtras(c.meta.key, (x) => {
      if (x && x.fm) {
        if (!x.fm._mu)
          x.fm._mu = x.fm.mu.map((r) => ({
            batter: x.p[r[0]][0],
            batter_name: x.p[r[0]][1],
            bowler: x.p[r[1]][0],
            bowler_name: x.p[r[1]][1],
            balls: r[2],
            runs: r[3],
            outs: r[4],
            sr: r[2] ? Math.round((1000 * r[3]) / r[2]) / 10 : null,
            avg: r[4] ? Math.round((10 * r[3]) / r[4]) / 10 : null,
            dominance: r[5],
          }));
        cb({ rows: x.fm._mu, min: c.meta.format === "test" ? 18 : 12, fm: true });
      } else ensureMatchups(c.meta.key, cb);
    });
  } else ensureMatchups(c.meta.key, cb);
}

/* ===================== profile helpers ===================== */
function alsoPlayedStrip(pid, asBowler) {
  const el = $('<div class="xstrip" aria-live="polite"></div>');
  ensurePlayers((ix) => {
    const e = ix && ix.p[pid];
    if (!e) return;
    const others = e[1].filter((r) => ix.k[r[0]] !== state.cohort);
    if (!others.length) return;
    el.innerHTML =
      `<span class="dim">Also played in</span>` +
      others
        .slice(0, 14)
        .map((r) => {
          const k = ix.k[r[0]],
            bits = [r[1] ? r[1].toLocaleString() + " runs" : "", r[2] ? r[2] + " wkts" : ""]
              .filter(Boolean)
              .join(" · ");
          const asB = asBowler ? r[2] > 0 : !r[1] && r[2] > 0;
          return `<a class="xchip" href="#c=${encodeURIComponent(k)}&${asB ? "b" : "p"}=${encodeURIComponent(pid)}" data-k="${esc(k)}" data-b="${asB ? 1 : 0}">${esc(cohortLabel(k))}<span class="dim">${bits}</span></a>`;
        })
        .join("") +
      (others.length > 14 ? `<span class="dim">+${others.length - 14} more</span>` : "");
    el.querySelectorAll(".xchip").forEach(
      (a) =>
        (a.onclick = (ev) => {
          if (ev.ctrlKey || ev.metaKey || ev.button) return;
          ev.preventDefault();
          state.cohort = a.dataset.k;
          state.view = state.view || "home";
          state.player = a.dataset.b === "1" ? null : pid;
          state.bowler = a.dataset.b === "1" ? pid : null;
          render();
        }),
    );
  });
  return el;
}
/* Career across competitions: one table with every competition the player appears in.
   Internationals of the player's own gender first (T20I, ODI, Test), then leagues by runs + wickets. */
function careerAcrossPanel(pid) {
  const el = $('<div class="panel cxp" style="margin-top:13px;display:none"></div>');
  ensurePlayers((ix) => {
    const e = ix && ix.p[pid];
    if (!e || e[1].length < 2 || e[1][0].length < 8) {
      el.remove();
      return;
    }
    const meta = (k) => IDX.cohorts.find((c) => c.key === k) || {},
      FO = { t20: 0, odi: 1, test: 2 };
    const rows = e[1]
      .map((r) => ({
        k: ix.k[r[0]],
        runs: r[1],
        wk: r[2],
        balls: r[3],
        outs: r[4],
        inns: r[5],
        bb: r[6],
        rc: r[7],
      }))
      .filter((r) => !String(r.k).endsWith("__fm"));
    rows.forEach((r) => {
      const m = meta(r.k);
      r.intl = !!m.intl;
      r.fo = FO[m.format] ?? 3;
      r.fmt = m.format;
    });
    rows.sort(
      (a, b) =>
        b.intl - a.intl ||
        (a.intl && b.intl ? a.fo - b.fo : b.runs + 25 * b.wk - (a.runs + 25 * a.wk)),
    );
    const f = (v, d = 1) => (v == null || !isFinite(v) ? "-" : v.toFixed(d));
    const anyBowl = rows.some((r) => r.bb > 0),
      anyBat = rows.some((r) => r.balls > 0);
    const tr = (
      r,
    ) => `<tr class="${r.k === state.cohort ? "cx-on" : ""}"><td><a class="cx-k" data-k="${esc(r.k)}" href="#c=${encodeURIComponent(r.k)}&p=${encodeURIComponent(pid)}"><span class="fmtpill" style="background:${FMT_COLOR[r.fmt] || "#888"}22;color:${FMT_COLOR[r.fmt] || "#aaa"}">${esc((r.fmt || "").toUpperCase())}</span>${esc(cohortLabel(r.k))}</a></td>
      ${anyBat ? `<td class="n cb1">${r.inns || "-"}</td><td class="n cb1">${r.balls ? r.runs.toLocaleString() : "-"}</td><td class="n cb1">${r.outs ? f(r.runs / r.outs) : r.balls ? "-" : ""}</td><td class="n cb1">${r.balls ? f((100 * r.runs) / r.balls) : ""}</td>` : ""}
      ${anyBowl ? `<td class="n cb2">${r.bb ? r.wk : "-"}</td><td class="n cb2">${r.bb ? f((6 * r.rc) / r.bb, 2) : ""}</td><td class="n cb2">${r.wk ? f(r.rc / r.wk) : ""}</td>` : ""}</tr>`;
    /* On a phone the eight columns don't fit, so a Batting / Bowling switch shows one half at a time. */
    const both = anyBat && anyBowl,
      tot = rows.reduce((a, r) => [a[0] + r.runs, a[1] + r.wk], [0, 0]),
      bowlFirst = both && 25 * tot[1] > tot[0];
    el.innerHTML = `<h2>Across competitions <span class="r">every competition in the data, internationals first</span></h2>${both ? `<div class="seg cxseg" role="group" aria-label="Columns"><button data-cx="bat" class="${bowlFirst ? "" : "on"}">Batting</button><button data-cx="bowl" class="${bowlFirst ? "on" : ""}">Bowling</button></div>` : ""}<div class="tablewrap"><table class="cxt${both ? (bowlFirst ? " show-bowl" : " show-bat") : ""}"><thead><tr><th>Competition</th>
      ${anyBat ? '<th class="n cb1">Inns</th><th class="n cb1">Runs</th><th class="n cb1">Avg</th><th class="n cb1">SR</th>' : ""}${anyBowl ? '<th class="n cb2">Wkts</th><th class="n cb2">Econ</th><th class="n cb2">Bowl avg</th>' : ""}</tr></thead>
      <tbody>${rows.map(tr).join("")}</tbody></table></div>`;
    el.style.display = "";
    el.querySelectorAll(".cxseg button").forEach(
      (b) =>
        (b.onclick = () => {
          el.querySelectorAll(".cxseg button").forEach((x) => x.classList.toggle("on", x === b));
          const t = el.querySelector(".cxt");
          t.classList.toggle("show-bat", b.dataset.cx === "bat");
          t.classList.toggle("show-bowl", b.dataset.cx === "bowl");
        }),
    );
    el.querySelectorAll(".cx-k").forEach(
      (a) =>
        (a.onclick = (ev) => {
          if (ev.ctrlKey || ev.metaKey || ev.button) return;
          ev.preventDefault();
          const r = rows.find((x) => x.k === a.dataset.k),
            asB = !r.balls && r.bb > 0;
          state.cohort = r.k;
          state.player = asB ? null : pid;
          state.bowler = asB ? pid : null;
          render();
        }),
    );
  });
  return el;
}
function stickyHeader(w) {
  const h = w.firstElementChild;
  if (h) h.classList.add("phead");
}
function _poolVals(src, k) {
  return Object.values(src)
    .filter((p) => p.qualified)
    .map((p) => p[k]);
}

/* ===================== batter profile ===================== */
const _playerView = playerView;
playerView = function (pid) {
  let w;
  const run = () => {
    w = _playerView(pid);
  };
  let useF = (state.since || state.fm) && _X[dataKey()] && !_X[dataKey()]._missing && filtersOn();
  const outside = useF && !getFiltered().players[pid]; // no balls in this selection: show everything instead
  if (outside) useF = false;
  if (useF) withSince(() => run(), document.createElement("div"));
  else run();
  if ((state.since || state.fm) && !_X[dataKey()]) ensureExtras(dataKey(), () => render());
  const xf = _X[dataKey()],
    c = useF && xf && xf._flt ? xf._flt.c : cur(),
    p = c.players[pid];
  if (!p || !w || !w.firstElementChild) return w;
  stickyHeader(w);
  teamCard(w, p);
  w.classList.add("prof-bat");
  if (useF) {
    const b = $(filterBanner());
    w.insertBefore(b, w.children[1] || null);
    _wireClear(b);
  }
  if (outside)
    w.insertBefore(
      $(
        '<div class="cov">No balls faced in the current filter selection, so this profile shows all their matches.</div>',
      ),
      w.children[1] || null,
    );
  w.insertBefore(alsoPlayedStrip(pid, false), w.children[1] || null);
  w.appendChild(careerAcrossPanel(pid));
  {
    const note = $(`<div>${covNote(c, "profile")}</div>`);
    w.insertBefore(note, w.children[2] || null);
    ensureExtras(c.meta.key, (x) => {
      if (startedBeforeCoverage(c, x, pid, false))
        note.insertAdjacentHTML("beforeend", covNote(c, "early"));
    });
  }
  if (p.qualified) {
    const P = c.players,
      dp = $('<div class="grid bento" style="margin-top:13px"></div>');
    dp.appendChild(
      $(`<div class="panel s12"><h2>Where they stand <span class="r">every rated batter in ${esc(c.meta.label)}, gold = ${esc(p.name)}, dashed = median</span></h2><div class="distgrid">
      ${distStrip(_poolVals(P, "avg"), p.avg, "Average")}${distStrip(_poolVals(P, "sr"), p.sr, "Strike rate")}
      ${distStrip(_poolVals(P, "boundary_pct"), p.boundary_pct, "Boundary %")}${distStrip(_poolVals(P, "dot_pct"), p.dot_pct, "Dot %", true)}</div></div>`),
    );
    const after = [...w.children].find((el) => el.textContent.indexOf("Percentile ranks") >= 0);
    if (after) after.after(dp);
    else w.appendChild(dp);
  }
  return w;
};
