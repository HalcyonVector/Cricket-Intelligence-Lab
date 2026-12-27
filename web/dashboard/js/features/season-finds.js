/* finds that need the season-by-season file, which loads after the page: they join the pool once it's here (any later visit to the Overview) */
function seasonFinds(c, x) {
  if (!x || !x.yb || filtersOn()) return [];
  const lab0 = compLabel(c.meta),
    P = c.players || {},
    BW = c.bowlers || {},
    lim = c.meta.format !== "test",
    out = [];
  const best = (rows, f) => rows.reduce((a, r) => (a == null || f(r) > f(a) ? r : a), null);
  const sum = (rows, i) => rows.reduce((a, r) => a + r[i], 0);
  const add = (i, kind, o) => {
    const name = pName(x, i);
    if (!_isId(name) && name !== "?") out.push({ pid: pId(x, i), name, kind, conf: "High", ...o });
  };
  let r;
  if ((r = best(x.yb, (r) => r[3]))) {
    const nm = pName(x, r[0]);
    add(r[0], "bat", {
      head: `${nm} owns the biggest year: ${r[1]}`,
      num: _n(r[3]),
      unit: `runs in ${r[1]}`,
      body: `<b>${_n(r[3])} runs</b> in ${r[5]} innings, with ${r[6]} fift${r[6] === 1 ? "y" : "ies"} and ${r[7]} hundred${r[7] === 1 ? "" : "s"}. The most by anyone in a calendar year of ${lab0} in this data.`,
    });
  }
  if ((r = best(x.yb, (r) => r[9])) && r[9] >= 10) {
    const nm = pName(x, r[0]);
    add(r[0], "bat", {
      head: `${nm} cleared the rope ${r[9]} times in ${r[1]}`,
      num: `${r[9]}`,
      unit: `sixes in ${r[1]}`,
      body: `<b>${r[9]} sixes</b> from ${_n(r[2])} balls, the most by anyone in a calendar year of ${lab0} in this data.`,
    });
  }
  if ((r = best(x.yw, (r) => r[4]))) {
    const nm = pName(x, r[0]);
    add(r[0], "bowl", {
      head: `${nm} had the best wicket-taking year`,
      num: `${r[4]}`,
      unit: `wickets in ${r[1]}`,
      body: `<b>${r[4]} wickets</b> in ${r[1]} at ${(r[3] / r[4]).toFixed(1)} runs each, the most by anyone in a calendar year of ${lab0} in this data.`,
    });
  }
  const span = (rows) =>
    Math.max(...rows.map((r) => r[1])) - Math.min(...rows.map((r) => r[1])) + 1;
  const idx = (rows) => rows[0][0];
  const B = Object.values(x._byB || {}).filter(
    (rows) => (P[pId(x, idx(rows))] || {}).qualified && sum(rows, 2) >= (lim ? 500 : 2000),
  );
  if ((r = best(B, span)) && span(r) >= 8) {
    const ys = r.map((q) => q[1]),
      a = Math.min(...ys),
      z = Math.max(...ys),
      nm = pName(x, idx(r));
    add(idx(r), "bat", {
      head: `${nm} has lasted longer than anyone`,
      num: `${z - a}`,
      unit: `years from first innings to latest`,
      body: `${nm} batted in ${lab0} from <b>${a} to ${z}</b>, making ${_n(sum(r, 3))} runs. The longest span of any regular batter in the data.`,
    });
  }
  // the latest two seasons against everything before them
  const last = +String(c.meta.coverage_to || "").slice(0, 4),
    part = (rows, now) => rows.filter((q) => q[1] >= last - 1 === now),
    min = lim ? 200 : 600;
  const up = B.map((rows) => {
    const n = part(rows, true),
      o = part(rows, false),
      nb = sum(n, 2),
      ob = sum(o, 2);
    return nb >= min && ob >= min
      ? { i: idx(rows), n: (100 * sum(n, 3)) / nb, o: (100 * sum(o, 3)) / ob, nb, runs: sum(n, 3) }
      : null;
  }).filter(Boolean);
  const u = best(up, (q) => q.n - q.o);
  if (u && u.n - u.o >= 8) {
    const nm = pName(x, u.i);
    add(u.i, "bat", {
      head: `${nm} has found another gear`,
      num: `+${Math.round(u.n - u.o)}`,
      unit: "on their earlier strike rate",
      conf: _conf(u.nb, 600, 200),
      body: `Since ${last - 1} they strike at <b>${u.n.toFixed(1)}</b>, up from ${u.o.toFixed(1)} before that, over ${_n(u.runs)} runs. The biggest jump among regular ${lab0} batters.`,
    });
  }
  const W = Object.values(x._byW || {})
    .filter((rows) => (BW[pId(x, idx(rows))] || {}).qualified)
    .map((rows) => {
      const n = part(rows, true),
        o = part(rows, false),
        nb = sum(n, 2),
        ob = sum(o, 2);
      return nb >= min * 1.5 && ob >= min * 1.5
        ? { i: idx(rows), n: (6 * sum(n, 3)) / nb, o: (6 * sum(o, 3)) / ob, nb, w: sum(n, 4) }
        : null;
    })
    .filter(Boolean);
  const t = best(W, (q) => q.o - q.n);
  if (t && t.o - t.n >= 0.4) {
    const nm = pName(x, t.i);
    add(t.i, "bowl", {
      head: `${nm} is harder to hit than before`,
      num: t.n.toFixed(2),
      unit: `runs an over since ${last - 1}`,
      conf: _conf(t.nb, 900, 300),
      body: `Down from ${t.o.toFixed(2)} an over in earlier years to <b>${t.n.toFixed(2)}</b>, with ${t.w} wickets in that time. The biggest improvement among regular ${lab0} bowlers.`,
    });
  }
  // year after year: the most seasons over a mark
  const cnt = (by, f) => {
    const n = {};
    for (const rows of Object.values(by || {}))
      for (const q of rows) if (f(q)) n[q[0]] = (n[q[0]] || 0) + 1;
    return n;
  };
  const top1 = (n) => {
    let k = null;
    for (const i in n) if (k == null || n[i] > n[k]) k = i;
    return k;
  };
  const runMark = lim ? 400 : 800,
    wkMark = lim ? 15 : 30;
  {
    const n = cnt(x._byB, (q) => q[3] >= runMark),
      i = top1(n);
    if (i != null && n[i] >= 4) {
      const nm = pName(x, +i);
      add(+i, "bat", {
        head: `${nm} delivers year after year`,
        num: `${n[i]}`,
        unit: `calendar years with ${runMark}+ runs`,
        body: `${nm} has passed <b>${runMark} runs in ${n[i]} different years</b> of ${lab0}, more than anyone in this data.`,
      });
    }
  }
  {
    const n = cnt(x._byW, (q) => q[4] >= wkMark),
      i = top1(n);
    if (i != null && n[i] >= 4) {
      const nm = pName(x, +i);
      add(+i, "bowl", {
        head: `${nm} takes wickets year after year`,
        num: `${n[i]}`,
        unit: `calendar years with ${wkMark}+ wickets`,
        body: `${nm} has taken <b>${wkMark} or more wickets in ${n[i]} different years</b> of ${lab0}, more than anyone in this data.`,
      });
    }
  }
  const yrs = [];
  for (const tm in x.teams || {})
    ((x.teams[tm] || {}).years || []).forEach((q) => {
      if (q[1] >= 8) yrs.push([tm, ...q]);
    });
  const ty = best(yrs, (q) => q[3] / q[2] + q[2] / 1e4);
  if (ty)
    out.push({
      kind: "team",
      name: ty[0],
      go: ["team", ty[0]],
      conf: "High",
      head: `${ty[0]} had the best year: ${ty[1]}`,
      num: `${ty[3]}/${ty[2]}`,
      unit: `won in ${ty[1]}`,
      body: `<b>${ty[3]} wins from ${ty[2]} matches</b> (${Math.round((100 * ty[3]) / ty[2])}%), the best year by any ${lab0} side that played at least eight in this data.`,
    });
  return out;
}
