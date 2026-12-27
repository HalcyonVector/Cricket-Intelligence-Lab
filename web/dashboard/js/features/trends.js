/* ---------- Trends: how the whole competition has changed, season by season ---------- */
const TR_MIN = 5; // seasons with fewer matches are drawn hollow and left out of the "then vs now" summary
function trendLineSVG(series, opt) {
  const W = CW(520),
    H = 210,
    padL = 40,
    padR = 12,
    padT = 12,
    padB = 26;
  const xs = series.flatMap((s) => s.pts.map((p) => p[0])),
    ys = series.flatMap((s) => s.pts.map((p) => p[1])).concat(opt.ref != null ? [opt.ref] : []);
  if (!xs.length) return '<span class="note">Not enough data.</span>';
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    lo = Math.min(...ys),
    hi = Math.max(...ys),
    sp = hi - lo || 1;
  const y0 = opt.zero ? 0 : lo - sp * 0.08,
    y1 = hi + sp * 0.08;
  const X = (x) => padL + ((x - x0) / (x1 - x0 || 1)) * (W - padL - padR),
    Y = (y) => H - padB - ((y - y0) / (y1 - y0 || 1)) * (H - padT - padB);
  let g = axisTicksSVG(null, Y, null, [y0, y1], [padL, padT, W - padR, H - padB]);
  const step = Math.max(1, Math.ceil((x1 - x0) / 7));
  for (let x = x0; x <= x1; x += step)
    g += `<text x="${X(x).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#A898AC" font-size="9">${x}</text>`;
  if (opt.ref != null)
    g += `<line x1="${padL}" x2="${W - padR}" y1="${Y(opt.ref).toFixed(1)}" y2="${Y(opt.ref).toFixed(1)}" stroke="#5E5068" stroke-dasharray="4 4"/>`;
  for (const s of series) {
    g += `<polyline points="${s.pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ")}" fill="none" stroke="${s.color}" stroke-width="2"/>`;
    g += s.pts
      .map(
        (p) =>
          `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3" fill="${p[2] ? s.color : "#1D1426"}" stroke="${s.color}" stroke-width="1.5"><title>${p[0]}: ${esc(s.name)} ${opt.fmt(p[1])}${p[2] ? "" : ` (only ${p[3]} matches)`}</title></circle>`,
      )
      .join("");
  }
  const leg =
    series.length > 1
      ? `<div class="trleg">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div>`
      : "";
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(opt.label)} by season">${g}</svg>${leg}`;
}
function trendsView(app) {
  const c = cur(),
    m = meta(state.cohort),
    test = m.format === "test";
  app.appendChild(
    $(
      `<div><h1>Trends</h1><p class="sub">How ${esc(c.meta.label)} has changed season by season. Every number covers the whole competition${state.fm && c.meta.fm ? " (full-member matches only)" : ""}, so the time window doesn't apply here. Hollow points are seasons with fewer than ${TR_MIN} matches.</p></div>`,
    ),
  );
  const box = $('<div class="loadbox"><div class="spinner"></div><div>Loading trends…</div></div>');
  app.appendChild(box);
  ensureExtras(dataKey(), (x) => {
    box.className = "";
    box.innerHTML = "";
    if (!x || !x.trend || !x.trend.length) {
      box.innerHTML = '<div class="cov">Trends arrive with the next weekly data rebuild.</div>';
      return;
    }
    const C = x.trend_cols,
      rows = x.trend.map((r) => Object.fromEntries(C.map((k, i) => [k, r[i]])));
    const ok = (r) => r.matches >= TR_MIN;
    const pt = (r, v) => (v == null || !isFinite(v) ? null : [r.yr, v, ok(r), r.matches]);
    const ser = (name, color, f) => ({
      name,
      color,
      pts: rows.map((r) => pt(r, f(r))).filter(Boolean),
    });
    const rr = (runs, balls) => (balls ? (runs * 6) / balls : null),
      pc = (a, b) => (b ? (100 * a) / b : null);
    const charts = [];
    charts.push([
      test ? "Runs per over" : "Run rate, overall and by phase",
      test
        ? [ser("Runs per over", "#E8A93A", (r) => rr(r.runs, r.balls))]
        : [
            ser("Overall", "#E8A93A", (r) => rr(r.runs, r.balls)),
            ser("Powerplay", "#E86CA0", (r) => rr(r.pp_runs, r.pp_balls)),
            ser("Middle", "#E8A93A", (r) => rr(r.mid_runs, r.mid_balls)),
            ser("Death", "#9B86E0", (r) => rr(r.death_runs, r.death_balls)),
          ],
      { fmt: (v) => v.toFixed(2), label: "Run rate" },
    ]);
    charts.push([
      "Average first-innings total",
      [ser("First innings", "#E8A93A", (r) => (r.inn1_n ? r.inn1_runs / r.inn1_n : null))],
      { fmt: (v) => v.toFixed(1), label: "First-innings total" },
    ]);
    charts.push([
      "Boundaries and dot balls (% of balls)",
      [
        ser("Boundary %", "#E8A93A", (r) => pc(r.fours + r.sixes, r.balls)),
        ser("Dot-ball %", "#E86CA0", (r) => pc(r.dots, r.balls)),
      ],
      { fmt: (v) => v.toFixed(1) + "%", label: "Boundary and dot-ball share" },
    ]);
    charts.push([
      test ? "Toss winner won (% of decided matches)" : "Who won (% of decided matches)",
      test
        ? [ser("Toss winner", "#E8A93A", (r) => pc(r.toss_won, r.decided))]
        : [
            ser("Batting second", "#E8A93A", (r) => pc(r.bat2_won, r.decided)),
            ser("Toss winner", "#E86CA0", (r) => pc(r.toss_won, r.decided)),
          ],
      { fmt: (v) => v.toFixed(0) + "%", ref: 50, label: "Win share" },
    ]);
    charts.push([
      "Runs per wicket",
      [ser("Runs per wicket", "#E8A93A", (r) => (r.wkts ? r.runs / r.wkts : null))],
      { fmt: (v) => v.toFixed(1), label: "Runs per wicket" },
    ]);
    charts.push([
      "Matches per season",
      [ser("Matches", "#978BA0", (r) => r.matches)],
      { fmt: (v) => String(Math.round(v)), zero: true, label: "Matches" },
    ]);
    // then vs now: the first three and the last three seasons with a full sample
    const full = rows.filter(ok),
      sum = (rs, k) => rs.reduce((a, r) => a + (r[k] || 0), 0);
    let hl = "";
    if (full.length >= 6) {
      const a = full.slice(0, 3),
        b = full.slice(-3),
        span = (rs) => `${rs[0].yr}–${rs[rs.length - 1].yr}`;
      const kp = (lab, f, fmt) =>
        `<div class="s3"><div class="panel kpi" style="padding:12px"><div class="l">${lab}</div><div class="n" style="font-size:20px">${fmt(f(b))}</div><div class="dim" style="font-size:12px">${fmt(f(a))} in ${span(a)}</div></div></div>`;
      hl =
        `<p class="sub" style="margin:4px 0 8px">${span(b)} compared with ${span(a)}:</p><div class="grid bento">` +
        kp(
          test ? "Runs per over" : "Run rate",
          (rs) => rr(sum(rs, "runs"), sum(rs, "balls")),
          (v) => v.toFixed(2),
        ) +
        kp(
          "First-innings total",
          (rs) => sum(rs, "inn1_runs") / Math.max(1, sum(rs, "inn1_n")),
          (v) => v.toFixed(1),
        ) +
        kp(
          "Boundary %",
          (rs) => pc(sum(rs, "fours") + sum(rs, "sixes"), sum(rs, "balls")),
          (v) => v.toFixed(1) + "%",
        ) +
        (test
          ? kp(
              "Runs per wicket",
              (rs) => sum(rs, "runs") / Math.max(1, sum(rs, "wkts")),
              (v) => v.toFixed(1),
            )
          : kp(
              "Batting second won",
              (rs) => pc(sum(rs, "bat2_won"), sum(rs, "decided")),
              (v) => v.toFixed(0) + "%",
            )) +
        "</div>";
    }
    box.appendChild(
      $(
        `<div>${hl}<div class="grid bento" style="margin-top:13px">${charts.map(([t, sr, o]) => `<div class="s6"><div class="panel"><h3 style="margin:0 0 8px;font-size:14px">${t}</h3>${trendLineSVG(sr, o)}</div></div>`).join("")}</div></div>`,
      ),
    );
    const th = [
      "Season",
      "Matches",
      test ? "Runs/over" : "Run rate",
      "1st inns",
      "Boundary %",
      "Dot %",
      "Runs/wkt",
      test ? "Toss won" : "Bat 2nd won",
    ];
    const f1 = (v) => (v == null ? "-" : v.toFixed(1));
    const tb = rows
      .slice()
      .reverse()
      .map(
        (r) =>
          `<tr${ok(r) ? "" : ' class="dim"'}><td class="num">${r.yr}</td><td class="num">${r.matches}</td><td class="num">${(rr(r.runs, r.balls) || 0).toFixed(2)}</td><td class="num">${r.inn1_n ? f1(r.inn1_runs / r.inn1_n) : "-"}</td><td class="num">${f1(pc(r.fours + r.sixes, r.balls))}</td><td class="num">${f1(pc(r.dots, r.balls))}</td><td class="num">${r.wkts ? f1(r.runs / r.wkts) : "-"}</td><td class="num">${r.decided ? Math.round(pc(test ? r.toss_won : r.bat2_won, r.decided)) + "%" : "-"}</td></tr>`,
      )
      .join("");
    box.appendChild(
      $(
        `<div class="panel" style="margin-top:13px"><h3 style="margin:0 0 8px;font-size:14px">Season by season</h3><div class="tscroll"><table><thead><tr>${th.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${tb}</tbody></table></div></div>`,
      ),
    );
  });
}
