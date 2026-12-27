/* ---------- Season review: one season of a competition on one page ---------- */
const TROPHY_IC =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/><path d="M12 14v4M8 21h8M9 18h6"/></svg>';
/* Season review, the rest: more leaderboards, the knockout path, the season's records and every
   hundred and five-wicket haul. yb rows: [p, yr, balls, runs, outs, inns, 50s, 100s, 4s, 6s, dots];
   yw rows: [p, yr, balls, runs, wkts, dots, boundaries]. */
function seasonMore(c, x, y, S, h) {
  const fmt = c.meta.format,
    minB = { t20: 100, odi: 250, test: 500 }[fmt] || 100,
    minW = { t20: 72, odi: 180, test: 360 }[fmt] || 72;
  const YB = x.yb.filter((r) => r[1] === y),
    YW = x.yw.filter((r) => r[1] === y);
  const mini = (title, rows, val, sub, bowler) =>
    `<div class="panel s4"><h2>${title}</h2>${
      rows.length
        ? rows
            .map((r, i) => {
              const id = h.idOf(r[0]),
                nm = h.nameOf(r[0]);
              return `<div class="sr-row sr-mini"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><span class="sr-who">${pidLink(id, nm, bowler)}<span class="dim">${sub(r)}</span></span><b class="num">${val(r)}</b></div>`;
            })
            .join("")
        : '<span class="note">Nobody qualifies.</span>'
    }</div>`;
  const top = (rows, f, n = 5) => rows.filter(f[0]).sort(f[1]).slice(0, n);
  const boards = [
    mini(
      "Best average",
      top(YB, [(r) => r[2] >= minB && r[4] > 0, (a, b) => b[3] / b[4] - a[3] / a[4]]),
      (r) => (r[3] / r[4]).toFixed(1),
      (r) => `${r[3]} runs, out ${r[4]}x`,
    ),
    mini(
      "Fastest scorers",
      top(YB, [(r) => r[2] >= minB, (a, b) => b[3] / b[2] - a[3] / a[2]]),
      (r) => ((100 * r[3]) / r[2]).toFixed(1),
      (r) => `${r[3]} off ${r[2]}`,
    ),
    mini(
      "Most fifty-plus scores",
      top(YB, [(r) => r[6] + r[7] > 0, (a, b) => b[6] + b[7] - (a[6] + a[7]) || b[3] - a[3]]),
      (r) => r[6] + r[7],
      (r) => `${r[7]} hundred${r[7] === 1 ? "" : "s"}, ${r[6]} fift${r[6] === 1 ? "y" : "ies"}`,
    ),
    mini(
      "Most fours",
      top(YB, [(r) => r[8] > 0, (a, b) => b[8] - a[8]]),
      (r) => r[8],
      (r) => `${r[3]} runs`,
    ),
    mini(
      "Best economy",
      top(YW, [(r) => r[2] >= minW, (a, b) => a[3] / a[2] - b[3] / b[2]]),
      (r) => ((6 * r[3]) / r[2]).toFixed(2),
      (r) => `${oversOf(r[2])}, ${r[4]} wkts`,
      true,
    ),
    mini(
      "Best strike rate with the ball",
      top(YW, [(r) => r[2] >= minW && r[4] >= 3, (a, b) => a[2] / a[4] - b[2] / b[4]]),
      (r) => (r[2] / r[4]).toFixed(1),
      (r) => `balls per wicket, ${r[4]} wkts`,
      true,
    ),
    mini(
      "Most dot balls",
      top(YW, [(r) => r[5] > 0, (a, b) => b[5] - a[5]]),
      (r) => r[5].toLocaleString(),
      (r) => `${Math.round((100 * r[5]) / r[2])}% of ${oversOf(r[2])}`,
      true,
    ),
  ];
  const lnk = (mid, txt) =>
    (x.recent || []).some((r) => String(r.id) === String(mid))
      ? `<a ${goAttr("match", mid)}>${txt}</a>`
      : txt;
  const score = (i) =>
    `${esc(i[0] || "")} <b class="num">${i[1]}${i[2] < 10 ? "/" + i[2] : ""}</b>`;
  const res = (w, t) => (w ? `<b>${esc(w)}</b> won` : /tie/i.test(t || "") ? "Tied" : "No result");
  const koRows = (S.ko || []).map(
    (k) =>
      `<div class="sr-krow"><span class="dim num">${esc(k[0])}</span><span class="sr-kst">${esc(k[2])}</span><span>${lnk(k[1], `${(k[7] || []).slice(0, 2).map(score).join(" v ")}`)}</span><span class="sr-kres">${res(k[5], k[6])}</span></div>`,
  );
  const allF = S.finals || [];
  allF.forEach((f) =>
    koRows.push(
      `<div class="sr-krow sr-kfin"><span class="dim num">${esc(f.date)}</span><span class="sr-kst">Final</span><span>${lnk(
        f.id,
        (f.inns || [])
          .slice(0, 2)
          .map((i) => score([i[0], i[1], i[2]]))
          .join(" v "),
      )}</span><span class="sr-kres">${res(f.winner, f.result)}</span></div>`,
    ),
  );
  const ko = koRows.length
    ? `<div class="panel s12"><h2>Knockout path <span class="r">every knockout match of ${y}</span></h2>${koRows.join("")}</div>`
    : "";
  const tot = (lab, rows) =>
    rows && rows.length
      ? `<div class="sr-rec"><div class="dim sr-rk">${lab}</div>${rows.map((r) => `<div>${lnk(r[5], `<b class="num">${r[0]}${r[1] < 10 ? "/" + r[1] : ""}</b> ${esc(r[3])} v ${esc(r[4])}`)} <span class="dim">${esc(r[6])}</span></div>`).join("")}</div>`
      : "";
  const win = (r) =>
    `${lnk(r[1], `<b>${esc(r[2])}</b> beat ${esc(r[3])}`)} <span class="dim">by ${r[4] === "runs" ? `${r[5]} run${r[5] === 1 ? "" : "s"}` : `${r[5]} wicket${r[5] === 1 ? "" : "s"}${r[6] ? `, ${r[6]} ball${r[6] === 1 ? "" : "s"} to spare` : " off the last ball"}`} · ${esc(r[0])}</span>`;
  const recs = [
    tot("Highest totals", S.hi),
    tot("Lowest all-out totals", S.lo),
    (S.bigr || []).length || (S.bigw || []).length
      ? `<div class="sr-rec"><div class="dim sr-rk">Biggest wins</div>${(S.bigr || [])
          .concat(S.bigw || [])
          .map((r) => `<div>${win(r)}</div>`)
          .join("")}</div>`
      : "",
    (S.close || []).length
      ? `<div class="sr-rec"><div class="dim sr-rk">Closest finishes</div>${S.close.map((r) => `<div>${win(r)}</div>`).join("")}</div>`
      : "",
  ].filter(Boolean);
  const recP = recs.length
    ? `<div class="panel s12"><h2>Records of the season</h2><div class="sr-recs">${recs.join("")}</div></div>`
    : "";
  const perf = (rows, bowl) =>
    rows
      .map((r) => {
        const id = h.idOf(r[0]),
          nm = h.nameOf(r[0]);
        return `<div class="sr-row sr-mini">${faceHTML(id, nm, "sm", h.teamOf(id))}<span class="sr-who">${pidLink(id, nm, bowl)}<span class="dim">${esc(bowl ? r[4] : r[3])} v ${esc(bowl ? r[5] : r[4])}</span></span><b class="num">${lnk(r[bowl ? 6 : 5], bowl ? `${r[1]}/${r[2]}` : `${r[1]} <small class="dim">(${r[2]})</small>`)}</b></div>`;
      })
      .join("");
  const tons = S.tons || [],
    fives = S.fives || [];
  const hf =
    tons.length || fives.length
      ? `<div class="panel s6"><h2>Hundreds <span class="r">${tons.length}</span></h2>${perf(tons.slice(0, 12), false) || '<span class="note">None this season.</span>'}${tons.length > 12 ? `<div class="note">+${tons.length - 12} more</div>` : ""}</div>
    <div class="panel s6"><h2>Five-wicket hauls <span class="r">${fives.length}</span></h2>${perf(fives.slice(0, 12), true) || '<span class="note">None this season.</span>'}${fives.length > 12 ? `<div class="note">+${fives.length - 12} more</div>` : ""}</div>`
      : "";
  return `<div class="grid bento" style="margin-top:13px">${boards.join("")}</div><div class="grid bento" style="margin-top:13px">${ko}${recP}${hf}</div>`;
}
function seasonView(app) {
  const c = cur(),
    key = dataKey();
  app.appendChild(
    $(
      `<div><h1>Season review</h1><p class="sub">One season of ${esc(c.meta.label)}: who won, who led the runs and wickets, the standout performances and how the season compared. Seasons are calendar years.</p></div>`,
    ),
  );
  const box = $(
    '<div class="loadbox"><div class="spinner"></div><div>Loading seasons…</div></div>',
  );
  app.appendChild(box);
  ensureExtras(key, (x) => {
    box.className = "";
    box.innerHTML = "";
    if (!x || !x.yb) {
      box.innerHTML =
        '<div class="cov">Season data arrives with the next weekly data rebuild.</div>';
      return;
    }
    const years = [...new Set(x.yb.map((r) => r[1]))].sort((a, b) => b - a);
    if (!years.length) {
      box.innerHTML = '<div class="cov">No seasons in this competition yet.</div>';
      return;
    }
    if (!years.includes(state.season)) state.season = years[0];
    const draw = () => {
      const y = state.season,
        S = (x.seasons || {})[String(y)] || {},
        nameOf = (i) => pName(x, i),
        idOf = (i) => pId(x, i);
      const teamOf = (id) => ((c.players || {})[id] || (c.bowlers || {})[id] || {}).team;
      // runs and wickets leaders from the per-season totals
      const bat = x.yb
        .filter((r) => r[1] === y)
        .sort((a, b) => b[3] - a[3])
        .slice(0, 10);
      const bowl = x.yw
        .filter((r) => r[1] === y)
        .sort((a, b) => b[4] - a[4] || a[3] - b[3])
        .slice(0, 10);
      const six = x.yb.filter((r) => r[1] === y).sort((a, b) => b[9] - a[9])[0];
      // standings from team results
      const stand = Object.entries(x.teams || {})
        .map(([t, d]) => {
          const r = (d.years || []).find((v) => v[0] === y);
          return r ? { t, p: r[1], w: r[2], l: r[3] } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.w - a.w || b.w / b.p - a.w / a.p);
      // the champion: the final's winner, or the team with most wins where there is no final
      const allF = S.finals || (S.final ? [S.final] : []),
        finals = allF.filter((f) => f.winner),
        F = finals[finals.length - 1];
      const tied = !F && allF.find((f) => !f.winner && /tie/i.test(f.result || ""));
      let hero = "";
      if (tied) {
        hero = `<div class="sr-hero" style="--tc:#E8A93A"><span class="sr-trophy">${TROPHY_IC}</span><div class="sr-k">${tied.event ? esc(tied.event) + " " + y : y + " final"}</div>
          <div class="sr-champ">${esc(tied.teams[0])} and ${esc(tied.teams[1])} tied the final</div>
          <div class="sr-how">${esc(tied.date)} · ${(tied.inns || []).length > 2 ? "the super over was tied as well, so the title went on a boundary count, which the data does not record" : "decided by a tie-break the data does not record"}.</div>
          <div class="sr-scores">${(tied.inns || []).map((i) => `<span class="sr-sc"><i style="background:${teamColor(i[0]) || "#978BA0"}"></i>${esc(i[0])} <b>${i[1]}/${i[2]}</b></span>`).join("")}</div></div>`;
      } else if (F) {
        const [i1, i2] = F.inns,
          win = F.winner,
          loser = F.teams.find((t) => t !== win) || "";
        let margin = "";
        if (i1 && i2)
          margin =
            i2[0] === win
              ? `by ${10 - i2[2]} wicket${10 - i2[2] === 1 ? "" : "s"}`
              : `by ${i1[1] - i2[1]} run${i1[1] - i2[1] === 1 ? "" : "s"}`;
        const sc = (F.inns || [])
          .map(
            (i) =>
              `<span class="sr-sc"><i style="background:${teamColor(i[0]) || "#978BA0"}"></i>${esc(i[0])} <b>${i[1]}/${i[2]}</b> <span class="dim">(${oversOf(i[3])})</span></span>`,
          )
          .join("");
        const link = (x.recent || []).some((r) => r.id === F.id) ? goAttr("match", F.id) : "";
        const others = finals
          .slice(0, -1)
          .map(
            (o) =>
              `${esc(o.event || "Final")}: <b>${esc(o.winner)}</b> beat ${esc(o.teams.find((t) => t !== o.winner) || "")}`,
          )
          .join(" · ");
        hero = `<a class="sr-hero" style="--tc:${teamColor(win) || "#E8A93A"}" ${link}><span class="sr-trophy">${TROPHY_IC}</span>
          <div class="sr-k">${F.event ? esc(F.event) + " " + y : y + " champions"}</div><div class="sr-champ">${esc(win)}</div>
          <div class="sr-how">Beat ${esc(loser)} ${margin} in the final · ${esc(F.date)}${F.venue ? " · " + esc(String(F.venue).split(",")[0]) : ""}</div><div class="sr-scores">${sc}</div>
          ${others ? `<div class="sr-how" style="margin-top:10px">Also won in ${y}: ${others}</div>` : ""}</a>`;
      } else if (stand.length) {
        const FMS = new Set([
          "Afghanistan",
          "Australia",
          "Bangladesh",
          "England",
          "India",
          "Ireland",
          "New Zealand",
          "Pakistan",
          "South Africa",
          "Sri Lanka",
          "West Indies",
          "Zimbabwe",
        ]);
        const pool = stand.filter(
          (s) => s.p >= 5 && (!c.meta.intl || FMS.has(String(s.t).replace(/ Women$/, ""))),
        );
        const top = (pool.length ? pool : stand)
          .slice()
          .sort((a, b) => b.w / b.p - a.w / a.p || b.w - a.w)[0];
        hero = `<div class="sr-hero" style="--tc:${teamColor(top.t) || "#E8A93A"}"><span class="sr-trophy">${TROPHY_IC}</span>
          <div class="sr-k">${y} · best record</div><div class="sr-champ">${esc(top.t)}</div>
          <div class="sr-how">Won ${top.w} of ${plural(top.p, "match", "matches")}${c.meta.intl ? ". No World Cup, Champions Trophy or Asia Cup final this year, so this is the full member with the best win rate (5+ matches)." : "."}</div></div>`;
      }
      const lead = (title, rows, val, sub, bowler) =>
        `<div class="panel s6"><h2>${title}</h2>${
          rows
            .map((r, i) => {
              const id = idOf(r[0]),
                nm = nameOf(r[0]);
              return `<div class="sr-row"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span>${faceHTML(id, nm, "md", teamOf(id))}<span class="sr-who">${pidLink(id, nm, bowler)}<span class="dim">${sub(r)}</span></span><b class="num">${val(r)}</b></div>`;
            })
            .join("") || '<span class="note">No data.</span>'
        }</div>`;
      const tile = (k, big, who, sub, pid, tm) =>
        `<div class="s3"><div class="panel sr-tile">${pid ? faceHTML(pid, who, "lg", tm) : ""}<div class="hx-k">${k}</div><div class="hx-big kpi-like">${big}</div><div class="hx-who">${esc(who)}</div><div class="hx-sub">${sub}</div></div></div>`;
      const T = x.trend || [],
        C = x.trend_cols || [],
        col = (k) => C.indexOf(k),
        tr = T.find((r) => r[col("yr")] === y);
      const rrAll = T.length
        ? (6 * T.reduce((a, r) => a + r[col("runs")], 0)) /
          T.reduce((a, r) => a + r[col("balls")], 0)
        : null;
      const rrY = tr && tr[col("balls")] ? (6 * tr[col("runs")]) / tr[col("balls")] : null;
      const tiles = [
        S.bi
          ? tile(
              "Best innings",
              `${S.bi[1]} <small>(${S.bi[2]})</small>`,
              nameOf(S.bi[0]),
              `${esc(S.bi[3] || "")} vs ${esc(S.bi[4] || "")}`,
              idOf(S.bi[0]),
              S.bi[3],
            )
          : "",
        S.bs
          ? tile(
              "Best spell",
              `${S.bs[1]}/${S.bs[2]}`,
              nameOf(S.bs[0]),
              `${esc(S.bs[4] ? "vs " + S.bs[5] : "")} · ${oversOf(S.bs[3])}`,
              idOf(S.bs[0]),
              S.bs[4],
            )
          : "",
        six && six[9]
          ? tile(
              "Most sixes",
              six[9],
              nameOf(six[0]),
              `${six[3].toLocaleString()} runs in ${six[5]} innings`,
              idOf(six[0]),
              teamOf(idOf(six[0])),
            )
          : "",
        rrY
          ? tile(
              "Scoring rate",
              rrY.toFixed(2),
              "runs an over",
              rrAll
                ? `${rrY >= rrAll ? "+" : ""}${(rrY - rrAll).toFixed(2)} on the all-time ${rrAll.toFixed(2)}`
                : "",
              null,
            )
          : "",
      ].join("");
      const stTable = stand.length
        ? `<div class="panel" style="margin-top:13px"><h2>Results table <span class="r">every match in ${y}, not only the league stage</span></h2><div class="tscroll"><table><thead><tr><th>#</th><th>Team</th><th class="n">P</th><th class="n">W</th><th class="n">L</th><th class="n">Win %</th></tr></thead><tbody>${stand.map((s, i) => `<tr><td class="dim">${i + 1}</td><td><span class="sr-dot" style="background:${faceCol(s.t)}"></span><a ${goAttr("team", s.t)}>${esc(s.t)}</a></td><td class="n">${s.p}</td><td class="n"><b>${s.w}</b></td><td class="n">${s.l}</td><td class="n">${Math.round((100 * s.w) / s.p)}%</td></tr>`).join("")}</tbody></table></div></div>`
        : "";
      body.innerHTML = `${hero}<div class="grid bento" style="margin-top:13px">${tiles}</div>
        <div class="grid bento" style="margin-top:13px">${lead(
          "Most runs",
          bat,
          (r) => r[3].toLocaleString(),
          (r) => `${r[5]} inns · SR ${r[2] ? ((100 * r[3]) / r[2]).toFixed(1) : "-"}`,
        )}
        ${lead(
          "Most wickets",
          bowl,
          (r) => r[4],
          (r) =>
            `${r[2] ? oversOf(r[2]) + " · " : ""}econ ${r[2] ? ((6 * r[3]) / r[2]).toFixed(2) : "-"}`,
          true,
        )}</div>
        ${seasonMore(c, x, y, S, { nameOf, idOf, teamOf })}${stTable}`;
      wireLinks(body);
    };
    const pick = $(
      `<div class="seasonpick">${years.map((v) => `<button type="button" data-y="${v}" class="${v === state.season ? "on" : ""}">${v}</button>`).join("")}</div>`,
    );
    const body = $("<div></div>");
    pick.querySelectorAll("button").forEach(
      (b) =>
        (b.onclick = () => {
          state.season = +b.dataset.y;
          pick.querySelectorAll("button").forEach((o) => o.classList.toggle("on", o === b));
          draw();
        }),
    );
    box.appendChild(pick);
    box.appendChild(body);
    draw();
  });
}
