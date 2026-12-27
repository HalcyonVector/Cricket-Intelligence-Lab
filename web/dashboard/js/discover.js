const DISCOVER = [
  {
    ic: icn("bolt"),
    t: "Most Clutch",
    d: "Runs when wickets fall",
    kind: "bat",
    f: "clutch_index",
    dir: "desc",
  },
  {
    ic: icn("shield"),
    t: "Collapse Survivors",
    d: "Hold up at 3+ down",
    kind: "bat",
    f: "collapse_resist",
    dir: "desc",
    need: "collapse_balls",
  },
  {
    ic: icn("gauge"),
    t: "Pressure Players",
    d: "Strike rate under pressure",
    kind: "bat",
    f: "pressure_sr",
    dir: "desc",
  },
  {
    ic: icn("chev"),
    t: "Accelerators",
    d: "Shift gears fastest",
    kind: "bat",
    f: "accel_index",
    dir: "desc",
  },
  {
    ic: icn("flag"),
    t: "Chase Masters",
    d: "Lift their game in wins",
    kind: "bat",
    f: "win_sr_ratio",
    dir: "desc",
  },
  {
    ic: icn("user"),
    t: "Self-Reliant",
    d: "Least partner-dependent",
    kind: "bat",
    f: "partner_dep",
    dir: "asc",
  },
  {
    ic: icn("trendup"),
    t: "Era Outperformers",
    d: "Beat their era most",
    kind: "bat",
    f: "era_index",
    dir: "desc",
  },
  {
    ic: icn("target"),
    t: "Strike Bowlers",
    d: "Wickets fastest",
    kind: "bowl",
    f: "bowl_sr",
    dir: "asc",
  },
  {
    ic: icn("lock"),
    t: "Economists",
    d: "Hardest to score off",
    kind: "bowl",
    f: "economy",
    dir: "asc",
  },
  {
    ic: icn("rotate"),
    t: "Strike Rotators",
    d: "Keep the scoreboard moving",
    kind: "bat",
    f: "strike_rot",
    dir: "desc",
  },
  {
    ic: icn("dot"),
    t: "Dot Machines",
    d: "Build dot-ball pressure",
    kind: "bowl",
    f: "dot_pct",
    dir: "desc",
  },
  {
    ic: icn("award"),
    t: "Era Bowlers",
    d: "Beat their bowling era",
    kind: "bowl",
    f: "era_index",
    dir: "desc",
  },
];
function insightOfDay(c) {
  const m = c.meta,
    lab = compLabel(m);
  const T = [
    {
      b: ["bat", "clutch_index", "desc"],
      tag: "CLUTCH",
      line: (x) =>
        `tops ${lab} for <b>clutch index</b> - keeps scoring while wickets tumble around them.`,
    },
    {
      b: ["bat", "pressure_sr", "desc"],
      tag: "UNDER PRESSURE",
      line: (x) =>
        `has the highest <b>strike rate under pressure</b> in ${lab}: <b>${x.value}</b>.`,
    },
    {
      b: ["bat", "collapse_resist", "desc", "collapse_balls"],
      tag: "COLLAPSE-PROOF",
      line: (x) =>
        `is the hardest to dislodge once the innings caves - <b>collapse-resistance ${x.value}</b> in ${lab}.`,
    },
    {
      b: ["bat", "win_sr_ratio", "desc"],
      tag: "BIG-GAME",
      line: (x) => `raises their strike rate most in wins - the top <b>win-SR ratio</b> in ${lab}.`,
    },
    {
      b: ["bat", "partner_dep", "asc"],
      tag: "SELF-MADE",
      line: (x) =>
        `is the <b>least partner-dependent</b> batter in ${lab} - carries the innings alone.`,
    },
    {
      b: ["bat", "era_index", "desc"],
      tag: "ERA-ADJUSTED",
      line: (x) => `<b>outperforms their era</b> by the widest margin in ${lab}.`,
    },
    {
      b: ["bowl", "bowl_sr", "asc"],
      tag: "STRIKE BOWLER",
      line: (x) =>
        `strikes fastest of any frontline bowler in ${lab} - a wicket every <b>${x.value}</b> balls.`,
    },
  ];
  const pool = T.map((t) => ({
    t,
    row: (_board(c, t.b[0], t.b[1], t.b[2], t.b[3]) || [])[0],
  })).filter((o) => o.row);
  if (!pool.length) return null;
  const p = pool[Math.floor(Math.random() * pool.length)];
  return { tag: p.t.tag, name: p.row.name, pid: p.row.pid, line: p.t.line(p.row) };
}
function donut(dist) {
  const entries = Object.entries(dist);
  const total = entries.reduce((s, e) => s + e[1], 0) || 1;
  let a = -Math.PI / 2,
    cx = 70,
    cy = 70,
    r = 54,
    ir = 32,
    svg = `<svg viewBox="0 0 140 140" width="140" height="140">`;
  entries.forEach(([k, v]) => {
    const ang = (v / total) * 2 * Math.PI,
      b = a + ang;
    const x1 = cx + r * Math.cos(a),
      y1 = cy + r * Math.sin(a),
      x2 = cx + r * Math.cos(b),
      y2 = cy + r * Math.sin(b);
    const xi1 = cx + ir * Math.cos(b),
      yi1 = cy + ir * Math.sin(b),
      xi2 = cx + ir * Math.cos(a),
      yi2 = cy + ir * Math.sin(a);
    const large = ang > Math.PI ? 1 : 0;
    svg += `<path d="M${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} L${xi1},${yi1} A${ir},${ir} 0 ${large} 0 ${xi2},${yi2} Z" fill="${ARCH_COLOR[k] || "#888"}"/>`;
    a = b;
  });
  svg += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="#ECEDEE" font-size="15" font-weight="700" font-family="var(--mono)">${total}</text><text x="${cx}" y="${cy + 12}" text-anchor="middle" fill="#BCAFC0" font-size="10">rated</text></svg>`;
  return `<div style="display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:4px">${svg}<div class="legend" style="justify-content:center">${entries.map(([k, v]) => `<span><span class="sw" style="background:${ARCH_COLOR[k] || "#888"}"></span>${k} ${v}</span>`).join("")}</div></div>`;
}
