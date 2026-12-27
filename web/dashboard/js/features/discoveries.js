/* ---------- Discovery: a large pool of finds, a fresh pick on every load ---------- */
const _up = (a, b) => (b ? Math.round((100 * a) / b - 100) : 0);
const _ORD = ["", "second", "third", "fourth", "fifth"];
const _n = (v) => (typeof v === "number" ? v.toLocaleString() : v);
/* internationals go back further than the ball-by-ball data does, so claims about them say from when */
const sinceLabel = (m) =>
  m.intl && m.coverage_from
    ? `${compLabel(m)} since ${String(m.coverage_from).slice(0, 4)}`
    : compLabel(m);
function discoveries(c) {
  const m = c.meta,
    lab0 = compLabel(m),
    lab = sinceLabel(m),
    P = c.players || {},
    BW = c.bowlers || {},
    lim = m.format !== "test",
    R = c.records || {};
  const top = (k, f, d, need) => (_board(c, k, f, d, need) || [])[0];
  const rec = (k) => (R[k] || []).find((r) => !_isId(r.name));
  const out = [],
    add = (x, kind, o) => {
      if (x && x.name && !_isId(x.name)) out.push({ pid: x.pid, name: x.name, kind, ...o });
    };
  const bq = Object.entries(P).filter(([id, p]) => p.qualified && !_isId(p.name));
  const wq = Object.entries(BW).filter(([id, b]) => b.qualified && !_isId(b.name));
  const best = (rows, f) => rows.reduce((a, r) => (a == null || f(r) > f(a) ? r : a), null);
  const bc = (p) => _conf(p.balls || 0, 2000, 700),
    wc = (b) => _conf(b.balls || 0, 2500, 900);
  let x, p, b;

  /* batting traits */
  if ((x = top("bat", "collapse_resist", "desc", "collapse_balls")) && x.value > 105) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "collapse_resist",
      tag: "Collapse-proof",
      head: `${x.name} barely flinches in a collapse`,
      num: `+${x.value - 100}%`,
      unit: "strike rate at 3+ down, vs their own norm",
      body: `Once the innings is 3 or more wickets down, ${x.name} scores at <b>${p.collapse_sr}</b> per 100 balls${p.collapse_avg == null ? "" : ` and averages <b>${p.collapse_avg}</b>`}, ${x.value - 100}% quicker than their usual rate. Nobody in ${lab} holds up better.`,
      conf: _conf(p.collapse_balls || 0, 800, 300),
    });
  }
  if (
    (x = top("bat", "pressure_sr", "desc")) &&
    (p = P[x.pid] || {}) &&
    x.value > (p.sr || 0) * 1.05
  )
    add(x, "bat", {
      field: "pressure_sr",
      tag: "Under pressure",
      head: `${x.name} speeds up when the chase gets steep`,
      num: `${Math.round(x.value)}`,
      unit: "strike rate chasing a steep asking rate",
      body: `When the required rate climbs well above par, ${x.name} strikes at <b>${x.value}</b>, ${_up(x.value, p.sr)}% faster than their overall ${p.sr}. The best pressure strike rate in ${lab}.`,
      conf: _conf(p.pressure_balls || 0, 1500, 500),
    });
  if ((x = top("bat", "era_index", "desc")) && x.value > 105) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "era_index",
      tag: "Era-adjusted",
      head: `${x.name} towers over their era`,
      num: `+${x.value - 100}%`,
      unit: "above the typical batter of the time",
      body: `Measured against batters of the same seasons, ${x.name} is <b>${x.value - 100}%</b> more productive: ${_n(p.runs)} runs at an average of ${p.avg} and a strike rate of ${p.sr}.`,
      conf: _conf(p.balls || 0, 3000, 1000),
    });
  }
  if ((x = top("bat", "win_sr_ratio", "desc")) && x.value > 103) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "win_sr_ratio",
      tag: "Match-winner",
      head: `${x.name} shows up on the days that are won`,
      num: `+${x.value - 100}%`,
      unit: "strike rate in wins",
      body: `In matches their side wins, ${x.name} strikes <b>${x.value - 100}% faster</b> than their overall ${p.sr}. The biggest winning-day gear change in ${lab}.`,
      conf: bc(p),
    });
  }
  if ((x = top("bat", "clutch_index", "desc")) && x.value > 105) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "clutch_index",
      tag: "Knockouts",
      head: `${x.name} lifts in knockout games`,
      num: `+${x.value - 100}%`,
      unit: "strike rate in knockouts",
      body: `In finals, semi-finals and other knockouts, ${x.name} scores <b>${x.value - 100}% faster</b> than their overall strike rate of ${p.sr}. Nobody in ${lab} rises to the big occasion more.`,
      conf: "Medium",
    });
  }
  if ((x = top("bat", "partner_dep", "asc")) && (p = P[x.pid] || {}).top_partner)
    add(x, "bat", {
      field: "partner_dep",
      tag: "Self-reliant",
      head: `${x.name} doesn't need a favourite partner`,
      num: `${p.n_partners}`,
      unit: "different batting partners",
      body: `Runs are spread across <b>${p.n_partners}</b> partners; even the most frequent, ${esc(p.top_partner)}, shared only ${p.top_partner_share}% of them. The least partner-dependent batter in ${lab}.`,
      conf: "High",
    });
  if (lim && (x = top("bat", "accel_index", "desc")) && x.value > 1.2) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "accel_index",
      tag: "Accelerator",
      head: `${x.name} has the biggest top gear`,
      num: `${x.value}x`,
      unit: "death-overs vs powerplay strike rate",
      body: `${x.name} scores <b>${x.value} times</b> as fast at the death as in the powerplay. Nobody in ${lab} shifts gears harder.`,
      conf: bc(p),
    });
  }
  if ((x = top("bat", "strike_rot", "desc"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "strike_rot",
      tag: "Strike rotator",
      head: `${x.name} never lets the scoreboard stall`,
      num: `${x.value}%`,
      unit: "of balls turned into 1s, 2s or 3s",
      body: `${x.name} runs on <b>${x.value}%</b> of the balls they face and leaves only ${p.dot_pct}% as dot balls. The busiest batter between the boundaries in ${lab}.`,
      conf: bc(p),
    });
  }
  if ((x = top("bat", "conversion", "desc")) && (p = P[x.pid] || {}).hundreds >= 3)
    add(x, "bat", {
      field: "conversion",
      tag: "Converter",
      head: `${x.name} turns starts into hundreds`,
      num: `${x.value}%`,
      unit: "of fifty-plus scores go on to 100",
      body: `Of ${p.fifties + p.hundreds} fifty-plus scores, <b>${p.hundreds}</b> became hundreds (highest ${p.highest}). The best conversion rate in ${lab}.`,
      conf: _conf(p.innings || 0, 60, 25),
    });
  if ((x = top("bat", "boundary_pct", "desc"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "boundary_pct",
      tag: "Boundary hitter",
      head: `${x.name} lives at the boundary rope`,
      num: `${x.value}%`,
      unit: "of balls hit for four or six",
      body: `One ball in ${Math.round(100 / x.value)} faced by ${x.name} goes to the rope, ${_n(p.sixes)} of them for six. ${p.boundary_dep}% of their runs come in boundaries.`,
      conf: bc(p),
    });
  }
  if ((x = top("bat", "dot_pct", "asc"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "dot_pct",
      tag: "Dot-ball dodger",
      head: `${x.name} almost never plays out a dot`,
      num: `${x.value}%`,
      unit: "dot balls faced",
      body: `Only <b>${x.value}%</b> of the balls ${x.name} faces go unscored, the lowest share among regular batters in ${lab}. That keeps a strike rate of ${p.sr} ticking without relying on boundaries.`,
      conf: bc(p),
    });
  }
  if ((x = top("bat", "consistency", "desc"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "consistency",
      tag: "Mr Reliable",
      head: `${x.name} is the steadiest scorer in ${lab}`,
      num: `${x.value}`,
      unit: "consistency score (out of 100)",
      body: `${x.name}'s innings vary less than anyone's: <b>${p.innings} innings</b> averaging ${p.avg}, with ${p.fifties} fifties and ${p.hundreds} hundreds.`,
      conf: _conf(p.innings || 0, 60, 25),
    });
  }

  /* batting records */
  if ((x = rec("most_runs"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "avg",
      tag: "Run machine",
      head: `${x.name} has scored more runs than anyone`,
      num: _n(x.value),
      unit: `runs in ${lab0}`,
      body: `<b>${_n(x.value)} runs</b> from ${p.innings || "?"} innings at an average of ${p.avg} and a strike rate of ${p.sr}, the most in ${lab}.`,
      conf: "High",
    });
  }
  if ((x = rec("most_sixes"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "boundary_pct",
      tag: "Six machine",
      head: `${x.name} has cleared the rope more than anyone`,
      num: _n(x.value),
      unit: "sixes",
      body: `<b>${_n(x.value)} sixes</b>, the most in ${lab}: one every ${p.balls ? Math.round(p.balls / x.value) : "?"} balls faced.`,
      conf: "High",
    });
  }
  if ((x = rec("most_hundreds")) && x.value >= 2) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "conversion",
      tag: "Centurion",
      head: `${x.name} has the most hundreds`,
      num: `${x.value}`,
      unit: "hundreds",
      body: `<b>${x.value} hundreds</b> in ${lab}, more than anyone else, with a highest score of ${p.highest}.`,
      conf: "High",
    });
  }
  if ((x = rec("most_fifties"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "avg",
      tag: "Fifty king",
      head: `${x.name} passes fifty more often than anyone`,
      num: `${x.value}`,
      unit: "fifties",
      body: `<b>${x.value} fifties</b> and ${p.hundreds} hundreds in ${p.innings} innings: a fifty-plus score every ${p.innings ? (p.innings / (x.value + (p.hundreds || 0))).toFixed(1) : "?"} innings.`,
      conf: "High",
    });
  }
  if ((x = rec("highest_avg"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "avg",
      tag: "Best average",
      head: `${x.name} is the hardest batter to get out`,
      num: `${x.value}`,
      unit: "batting average",
      body: `An average of <b>${x.value}</b> across ${p.innings} innings, the highest among qualified batters in ${lab}.`,
      conf: _conf(p.innings || 0, 60, 25),
    });
  }
  if ((x = rec("highest_sr"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "sr",
      tag: "Fastest scorer",
      head: `${x.name} scores faster than anyone`,
      num: `${x.value}`,
      unit: "strike rate",
      body: `A strike rate of <b>${x.value}</b> over ${_n(p.balls)} balls, the quickest among qualified batters in ${lab}.`,
      conf: bc(p),
    });
  }
  if ((x = rec("best_chase_avg"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "avg",
      tag: "Chase master",
      head: `${x.name} is the one you want in a chase`,
      num: `${x.value}`,
      unit: "average batting second",
      body: `Batting second, ${x.name} averages <b>${x.value}</b>, against ${p.avg} overall. The best chasing average in ${lab}.`,
      conf: (p.innings || 0) >= 25 ? "Medium" : "Low",
    });
  }
  if (lim && (x = rec("best_death_sr"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      field: "sr",
      tag: "Finisher",
      head: `${x.name} is the deadliest finisher`,
      num: `${x.value}`,
      unit: "strike rate at the death",
      body: `In the final overs ${x.name} strikes at <b>${x.value}</b>, the best death-overs rate in ${lab}.`,
      conf: "Medium",
    });
  }
  if ((b = best(bq, ([id, p]) => p.highest || 0))) {
    const [id, p] = b;
    add({ pid: id, name: p.name }, "bat", {
      field: "avg",
      tag: "Highest score",
      head: `${p.name} made the highest score: ${p.highest}`,
      num: `${p.highest}`,
      unit: "highest score",
      body: `${p.name}'s best of <b>${p.highest}</b> is the top score by any regular batter in ${lab}. Career: ${_n(p.runs)} runs at ${p.avg}.`,
      conf: "High",
    });
  }
  if (
    (b = best(
      bq.filter(([id, p]) => p.balls >= (lim ? 500 : 2000)),
      ([id, p]) => p.sixes / p.balls,
    ))
  ) {
    const [id, p] = b,
      every = (p.balls / p.sixes).toFixed(1);
    add({ pid: id, name: p.name }, "bat", {
      field: "boundary_pct",
      tag: "Six rate",
      head: `${p.name} hits a six more often than anyone`,
      num: every,
      unit: "balls per six",
      body: `${p.name} clears the rope every <b>${every} balls</b>: ${_n(p.sixes)} sixes from ${_n(p.balls)} balls faced in ${lab}.`,
      conf: bc(p),
    });
  }
  const elite = bq.filter(
    ([id, p]) => p.pct && p.pct.avg >= 90 && p.pct.sr >= 90 && p.balls >= (lim ? 600 : 2500),
  );
  if (elite.length) {
    const [id, p] = best(elite, ([, p]) => p.pct.avg + p.pct.sr);
    add({ pid: id, name: p.name }, "bat", {
      field: "sr",
      tag: "Complete batter",
      head: `${p.name} does both: scores big and scores fast`,
      num: `${elite.length}`,
      unit: `batters in the top 10% for both average and strike rate`,
      body: `${p.name} averages <b>${p.avg}</b> at a strike rate of <b>${p.sr}</b>, top-10% for both in ${lab}. Only ${elite.length} regular batters manage that.`,
      conf: bc(p),
    });
  }

  /* bowling traits and records */
  if ((x = top("bowl", "bowl_sr", "asc"))) {
    b = BW[x.pid] || {};
    add(x, "bowl", {
      field: "bowl_sr",
      tag: "Strike bowler",
      head: `${x.name} strikes faster than anyone`,
      num: `${x.value}`,
      unit: "balls per wicket",
      body: `A wicket every <b>${x.value} balls</b>: ${b.wickets} in all at an average of ${b.bowl_avg}. The sharpest strike rate among frontline bowlers in ${lab}.`,
      conf: wc(b),
    });
  }
  if ((x = top("bowl", "economy", "asc"))) {
    b = BW[x.pid] || {};
    add(x, "bowl", {
      field: "economy",
      tag: "Economist",
      head: `${x.name} is the hardest to score off`,
      num: `${x.value}`,
      unit: "runs an over",
      body: `${x.name} concedes just <b>${x.value} an over</b>, with ${b.dot_pct}% dot balls and ${b.wickets} wickets. The tightest frontline bowler in ${lab}.`,
      conf: wc(b),
    });
  }
  if ((x = top("bowl", "dot_pct", "desc"))) {
    b = BW[x.pid] || {};
    add(x, "bowl", {
      field: "dot_pct",
      tag: "Dot machine",
      head: `${x.name} builds pressure one dot at a time`,
      num: `${x.value}%`,
      unit: "of deliveries are dot balls",
      body: `<b>${x.value}%</b> of ${x.name}'s deliveries go unscored, at an economy of ${b.economy}. Nobody in ${lab} strangles an innings more.`,
      conf: wc(b),
    });
  }
  if ((x = top("bowl", "era_index", "desc")) && x.value > 110) {
    b = BW[x.pid] || {};
    add(x, "bowl", {
      field: "era_index",
      tag: "Era-adjusted",
      head: `${x.name} outbowls their era`,
      num: `+${x.value - 100}%`,
      unit: "better than the typical bowler of the time",
      body: `Against bowlers of the same seasons, ${x.name} comes out <b>${x.value - 100}%</b> better: ${b.wickets} wickets at ${b.bowl_avg}, conceding ${b.economy} an over.`,
      conf: wc(b),
    });
  }
  if ((x = top("bowl", "bowl_avg", "asc"))) {
    b = BW[x.pid] || {};
    add(x, "bowl", {
      field: "bowl_sr",
      tag: "Best average",
      head: `${x.name}'s wickets come cheapest`,
      num: `${x.value}`,
      unit: "runs per wicket",
      body: `Just <b>${x.value} runs</b> for each of ${x.name}'s ${b.wickets} wickets, the best bowling average among frontline bowlers in ${lab}.`,
      conf: wc(b),
    });
  }
  if ((x = top("bowl", "bnd_pct", "asc"))) {
    b = BW[x.pid] || {};
    add(x, "bowl", {
      field: "economy",
      tag: "Boundary-proof",
      head: `${x.name} is the hardest bowler to hit to the rope`,
      num: `${x.value}%`,
      unit: "of balls go for four or six",
      body: `Only <b>${x.value}%</b> of ${x.name}'s deliveries reach the boundary, the lowest share among frontline bowlers in ${lab}.`,
      conf: wc(b),
    });
  }
  if ((x = rec("most_wickets"))) {
    b = BW[x.pid] || {};
    add(x, "bowl", {
      field: "bowl_sr",
      tag: "Wicket machine",
      head: `${x.name} has taken more wickets than anyone`,
      num: _n(x.value),
      unit: `wickets in ${lab0}`,
      body: `<b>${_n(x.value)} wickets</b> at an average of ${b.bowl_avg} and an economy of ${b.economy}, the most in ${lab}.`,
      conf: "High",
    });
  }
  if (lim) {
    const ph = (k, min) =>
      wq.filter(([id, b]) => b.phases && b.phases[k] && b.phases[k].balls >= min);
    const lo = (rows, k, f) =>
      rows.slice().sort((a, b) => a[1].phases[k][f] - b[1].phases[k][f])[0];
    if ((b = lo(ph("death", 240), "death", "economy"))) {
      const [id, w] = b,
        d = w.phases.death;
      add({ pid: id, name: w.name }, "bowl", {
        field: "economy",
        tag: "Death bowler",
        head: `${w.name} holds their nerve at the death`,
        num: `${d.economy}`,
        unit: "runs an over at the death",
        body: `In the final overs, when batters swing at everything, ${w.name} concedes only <b>${d.economy} an over</b> with ${d.dot_pct}% dots and ${d.wickets} wickets. The best death economy in ${lab}.`,
        conf: _conf(d.balls, 900, 360),
      });
    }
    if (
      (b = ph("powerplay", 120).sort(
        (a, b) => b[1].phases.powerplay.wickets - a[1].phases.powerplay.wickets,
      )[0])
    ) {
      const [id, w] = b,
        d = w.phases.powerplay;
      add({ pid: id, name: w.name }, "bowl", {
        field: "bowl_sr",
        tag: "New-ball threat",
        head: `${w.name} owns the powerplay`,
        num: `${d.wickets}`,
        unit: "powerplay wickets",
        body: `<b>${d.wickets} wickets</b> inside the fielding restrictions, more than anyone in ${lab}, at ${d.economy} an over.`,
        conf: _conf(d.balls, 900, 360),
      });
    }
    if ((b = lo(ph("powerplay", 300), "powerplay", "economy"))) {
      const [id, w] = b,
        d = w.phases.powerplay;
      add({ pid: id, name: w.name }, "bowl", {
        field: "economy",
        tag: "Powerplay miser",
        head: `${w.name} gives nothing away with the new ball`,
        num: `${d.economy}`,
        unit: "runs an over in the powerplay",
        body: `With only two fielders out, ${w.name} still concedes just <b>${d.economy} an over</b> (${d.dot_pct}% dots). The tightest powerplay bowler in ${lab}.`,
        conf: _conf(d.balls, 900, 360),
      });
    }
    if ((b = lo(ph("middle", 480), "middle", "economy"))) {
      const [id, w] = b,
        d = w.phases.middle;
      add({ pid: id, name: w.name }, "bowl", {
        field: "economy",
        tag: "Middle-overs squeeze",
        head: `${w.name} chokes the middle overs`,
        num: `${d.economy}`,
        unit: "runs an over in the middle overs",
        body: `Between the powerplay and the death, ${w.name} goes for only <b>${d.economy} an over</b> and has taken ${d.wickets} wickets there. Nobody in ${lab} is tighter in that phase.`,
        conf: _conf(d.balls, 1800, 700),
      });
    }
    if (
      (b = best(
        wq.filter(([id, w]) => w.phase_share && w.balls >= 600),
        ([id, w]) => w.phase_share.death || 0,
      ))
    ) {
      const [id, w] = b;
      add({ pid: id, name: w.name }, "bowl", {
        field: "economy",
        tag: "Death specialist",
        head: `${w.name} is the go-to bowler for the final overs`,
        num: `${w.phase_share.death}%`,
        unit: "of their overs bowled at the death",
        body: `<b>${w.phase_share.death}%</b> of ${w.name}'s deliveries come at the death, more than any other regular bowler in ${lab}. They concede ${w.phases && w.phases.death ? w.phases.death.economy : w.economy} an over there.`,
        conf: wc(w),
      });
    }
  }
  const ar = bq.filter(([id]) => BW[id] && BW[id].qualified).map(([id, p]) => [id, p, BW[id]]);
  if ((b = best(ar, ([id, p, w]) => (p.runs || 0) * (w.wickets || 0)))) {
    const [id, p, w] = b;
    add({ pid: id, name: p.name }, "bat", {
      field: "avg",
      tag: "All-rounder",
      head: `${p.name} is the leading all-rounder`,
      num: `${_n(p.runs)} + ${w.wickets}`,
      unit: "runs and wickets",
      body: `<b>${_n(p.runs)} runs</b> at ${p.avg} and <b>${w.wickets} wickets</b> at ${w.bowl_avg}: the best combined record with bat and ball in ${lab}.`,
      conf: "High",
    });
  }

  /* partnerships, spells and matchups: the top three of each */
  (c.partnerships || [])
    .filter((s) => !_isId(s.n1) && !_isId(s.n2))
    .slice(0, 3)
    .forEach((s, i) =>
      add({ pid: s.p1, name: s.n1 }, "bat", {
        field: "avg",
        tag: "Partnership",
        head: `${s.n1} and ${s.n2} put on ${s.runs} together`,
        num: `${s.runs}`,
        unit: `run stand from ${s.balls} balls`,
        body: `<b>${s.runs} runs</b> in ${s.balls} balls (${s.rr} per 100 balls), the ${_ORD[i] ? _ORD[i] + "-" : ""}biggest partnership in ${lab}.`,
        conf: "High",
      }),
    );
  const fast = (c.partnerships || [])
    .filter((s) => s.runs >= 100 && !_isId(s.n1) && !_isId(s.n2))
    .sort((a, b) => b.rr - a.rr)[0];
  if (fast)
    add({ pid: fast.p1, name: fast.n1 }, "bat", {
      field: "sr",
      tag: "Fastest big stand",
      head: `${fast.n1} and ${fast.n2} ran riot together`,
      num: `${fast.rr}`,
      unit: "runs per 100 balls in a 100+ stand",
      body: `${fast.n1} and ${fast.n2} added <b>${fast.runs} in ${fast.balls} balls</b>, the fastest hundred-plus partnership in ${lab}.`,
      conf: "High",
    });
  (c.spells || [])
    .filter((s) => !_isId(s.name))
    .slice(0, 3)
    .forEach((s, i) =>
      add(s, "bowl", {
        field: "bowl_sr",
        tag: "Best spell",
        head: `${s.name} took ${s.wkts} for ${s.runs}`,
        num: `${s.wkts}/${s.runs}`,
        unit: `in ${s.overs} overs`,
        body: `<b>${s.wkts} for ${s.runs}</b> in ${s.overs} overs (economy ${s.econ}), the ${_ORD[i] ? _ORD[i] + "-" : ""}best ${lim ? "spell" : "unbroken spell"} recorded in ${lab}.${lim ? "" : " A long rest between overs starts a new spell, so full innings figures can be higher."}`,
        conf: "High",
      }),
    );
  const MU = (c.matchups_top || []).filter(
    (r) => r.balls >= (lim ? 36 : 120) && !_isId(r.batter_name) && !_isId(r.bowler_name),
  );
  MU.slice()
    .sort((a, b) => b.dominance - a.dominance)
    .slice(0, 2)
    .forEach((r) =>
      add({ pid: r.batter, name: r.batter_name }, "bat", {
        field: "avg",
        tag: "Matchup",
        head: `${r.batter_name} has ${r.bowler_name}'s number`,
        num: `${r.sr}`,
        unit: `strike rate against ${r.bowler_name}`,
        body: `${r.batter_name} has taken <b>${r.runs} runs off ${r.balls} balls</b> from ${r.bowler_name}${r.outs ? `, falling only ${r.outs} time${r.outs > 1 ? "s" : ""}` : " without once getting out"}. One of the most one-sided rivalries in ${lab}.`,
        conf: _conf(r.balls, 150, 60),
      }),
    );
  MU.slice()
    .sort((a, b) => a.dominance - b.dominance)
    .slice(0, 2)
    .forEach((r) =>
      add({ pid: r.bowler, name: r.bowler_name }, "bowl", {
        field: "bowl_sr",
        tag: "Matchup",
        head: `${r.bowler_name} has ${r.batter_name}'s number`,
        num: `${r.outs}`,
        unit: `dismissals of ${r.batter_name}`,
        body: `${r.bowler_name} has dismissed ${r.batter_name} <b>${r.outs} times</b> in ${r.balls} balls, conceding just ${r.runs} (strike rate ${r.sr}). One of the most one-sided rivalries in ${lab}.`,
        conf: _conf(r.balls, 150, 60),
      }),
    );

  /* venues and teams */
  const V = (Array.isArray(c.venues) ? c.venues : []).filter((v) => v.matches >= 10 && v.avg_first);
  const vadd = (v, o) =>
    v && out.push({ kind: "venue", name: v.venue, go: ["venue", v.venue], ...o });
  if (V.length >= 3) {
    const hi = best(V, (v) => v.avg_first),
      lo = best(V, (v) => -v.avg_first),
      ch = best(V, (v) => v.chase_win_pct || 0),
      df = best(V, (v) => v.bat_first_win_pct || 0);
    vadd(hi, {
      tag: "Venue",
      head: `${hi.venue} is a batting paradise`,
      num: `${Math.round(hi.avg_first)}`,
      unit: "average first-innings score",
      body: `Teams batting first at ${hi.venue}${hi.city ? ` (${esc(hi.city)})` : ""} average <b>${hi.avg_first}</b> over ${hi.matches} matches, the highest of any regular ${lab0} venue.`,
      conf: _conf(hi.matches, 30, 15),
    });
    vadd(lo, {
      tag: "Venue",
      head: `${lo.venue} is where bowlers rule`,
      num: `${Math.round(lo.avg_first)}`,
      unit: "average first-innings score",
      body: `First-innings totals at ${lo.venue} average just <b>${lo.avg_first}</b> across ${lo.matches} matches, the lowest of any regular ${lab0} venue.`,
      conf: _conf(lo.matches, 30, 15),
    });
    if (ch.chase_win_pct > 50)
      vadd(ch, {
        tag: "Venue",
        head: `Win the toss at ${ch.venue}? Chase.`,
        num: `${Math.round(ch.chase_win_pct)}%`,
        unit: "of matches won by the chasing side",
        body: `Sides batting second have won <b>${ch.chase_win_pct}%</b> of ${ch.matches} matches at ${ch.venue}, the best chasing record of any regular ${lab0} venue.`,
        conf: _conf(ch.matches, 30, 15),
      });
    if (df.bat_first_win_pct > 50)
      vadd(df, {
        tag: "Venue",
        head: `At ${df.venue}, runs on the board win`,
        num: `${Math.round(df.bat_first_win_pct)}%`,
        unit: "of matches won batting first",
        body: `Teams setting a target have won <b>${df.bat_first_win_pct}%</b> of ${df.matches} matches at ${df.venue}, the best defending record of any regular ${lab0} venue.`,
        conf: _conf(df.matches, 30, 15),
      });
  }
  const TM = (Array.isArray(c.teams) ? c.teams : []).filter((t) => t.matches >= (m.intl ? 40 : 25));
  if (TM.length >= 3) {
    const t = best(TM, (t) => t.winpct),
      w = best(TM, (t) => -t.winpct),
      n = best(TM, (t) => t.matches);
    out.push({
      kind: "team",
      name: t.team,
      go: ["team", t.team],
      tag: "Team",
      head: `${t.team} win more often than anyone`,
      num: `${Math.round(t.winpct)}%`,
      unit: "of matches won",
      body: `<b>${t.wins} wins from ${t.matches}</b> matches, a ${t.winpct}% win rate, the best in ${lab}.`,
      conf: "High",
    });
    out.push({
      kind: "team",
      name: n.team,
      go: ["team", n.team],
      tag: "Team",
      head: `${n.team} have played the most ${lab0} cricket`,
      num: _n(n.matches),
      unit: "matches",
      body: `<b>${_n(n.matches)} matches</b> in the record, winning ${n.wins} of them (${n.winpct}%).`,
      conf: "High",
    });
    if (w !== t)
      out.push({
        kind: "team",
        name: w.team,
        go: ["team", w.team],
        tag: "Team",
        head: `${w.team} are still searching for a winning formula`,
        num: `${Math.round(w.winpct)}%`,
        unit: "of matches won",
        body: `Only <b>${w.wins} wins in ${w.matches}</b> matches (${w.winpct}%), the lowest win rate among regular ${lab0} sides.`,
        conf: "High",
      });
  }

  /* longer looks: careers, styles, pairs, duels and grounds */
  if ((x = rec("most_innings"))) {
    p = P[x.pid] || {};
    add(x, "bat", {
      head: `${x.name} has batted more often than anyone`,
      num: _n(x.value),
      unit: "innings",
      body: `<b>${_n(x.value)} innings</b> in ${lab}, for ${_n(p.runs)} runs at an average of ${p.avg} with a best of ${p.highest}.`,
      conf: "High",
    });
  }
  if (
    (b = best(
      bq.filter(([, p]) => !p.hundreds),
      ([, p]) => p.runs || 0,
    ))
  ) {
    const [id, p] = b;
    add({ pid: id, name: p.name }, "bat", {
      head: `${p.name} has the runs, but never a hundred`,
      num: _n(p.runs),
      unit: "runs without a hundred",
      body: `<b>${_n(p.runs)} runs</b> in ${p.innings} innings with ${p.fifties} fifties and a best of ${p.highest}. Nobody in ${lab} has more without reaching three figures.`,
      conf: "High",
    });
  }
  if (
    (b = best(
      bq.filter(([, p]) => p.top_partner && p.top_partner_runs && !_isId(p.top_partner)),
      ([, p]) => p.top_partner_runs,
    ))
  ) {
    const [id, p] = b;
    add({ pid: id, name: p.name }, "bat", {
      head: `${p.name} scores most with ${p.top_partner} at the other end`,
      num: _n(p.top_partner_runs),
      unit: "runs alongside one partner",
      body: `<b>${_n(p.top_partner_runs)}</b> of ${p.name}'s ${_n(p.runs)} runs (${p.top_partner_share}%) came with ${esc(p.top_partner)} batting too, the most anyone in ${lab} has made alongside one partner.`,
      conf: "High",
    });
  }
  const minBat = lim ? 600 : 2500,
    minBowl = lim ? 900 : 4000;
  if (
    (b = best(
      bq.filter(([, p]) => p.pct && p.balls >= minBat && p.pct.avg >= 90 && p.pct.sr <= 40),
      ([, p]) => p.avg,
    ))
  ) {
    const [id, p] = b;
    add({ pid: id, name: p.name }, "bat", {
      head: `${p.name} takes their time, and it works`,
      num: `${p.avg}`,
      unit: `average at a strike rate of ${p.sr}`,
      body: `Their strike rate of ${p.sr} is in the slower part of the field, but an average of <b>${p.avg}</b> is in the top 10% in ${lab}.`,
      conf: bc(p),
    });
  }
  if (
    (b = best(
      bq.filter(([, p]) => p.pct && p.balls >= minBat / 2 && p.pct.sr >= 90 && p.pct.avg <= 50),
      ([, p]) => p.sr,
    ))
  ) {
    const [id, p] = b;
    add({ pid: id, name: p.name }, "bat", {
      head: `${p.name} is all or nothing`,
      num: `${p.sr}`,
      unit: `strike rate, averaging ${p.avg}`,
      body: `A top-10% strike rate of <b>${p.sr}</b> comes with an average of just ${p.avg}, in the lower half of ${lab}.`,
      conf: bc(p),
    });
  }
  if (
    (b = best(
      wq.filter(
        ([, w]) => w.pct && w.balls >= minBowl && w.pct.economy <= 35 && w.pct.bowl_sr >= 70,
      ),
      ([, w]) => w.wickets,
    ))
  ) {
    const [id, w] = b;
    add({ pid: id, name: w.name }, "bowl", {
      head: `${w.name} goes for runs but gets the wickets`,
      num: `${w.bowl_sr}`,
      unit: `balls per wicket, at ${w.economy} an over`,
      body: `An economy of ${w.economy} is on the expensive side, yet a wicket every <b>${w.bowl_sr} balls</b> is among the best 30% in ${lab}: ${w.wickets} wickets so far.`,
      conf: wc(w),
    });
  }
  if (
    (b = best(
      wq.filter(
        ([, w]) => w.pct && w.balls >= minBowl && w.pct.economy >= 80 && w.pct.bowl_sr <= 35,
      ),
      ([, w]) => -w.economy,
    ))
  ) {
    const [id, w] = b;
    add({ pid: id, name: w.name }, "bowl", {
      head: `${w.name} dries up runs, not wickets`,
      num: `${w.economy}`,
      unit: "runs an over",
      body: `Conceding <b>${w.economy} an over</b> puts ${w.name} in the top 20% in ${lab}, but a wicket comes only every ${w.bowl_sr} balls. The job is keeping it tight.`,
      conf: wc(w),
    });
  }
  if ((b = best(wq, ([, w]) => w.balls || 0))) {
    const [id, w] = b;
    add({ pid: id, name: w.name }, "bowl", {
      head: `${w.name} has bowled more than anyone`,
      num: _n(Math.floor(w.balls / 6)),
      unit: "overs bowled",
      body: `<b>${_n(w.balls)} balls</b> in ${lab}, for ${_n(w.wickets)} wickets at ${w.bowl_avg} and ${w.economy} an over.`,
      conf: "High",
    });
  }
  if (lim)
    [
      ["death", "at the death", "takes more wickets at the death than anyone"],
      ["middle", "in the middle overs", "takes more middle-overs wickets than anyone"],
    ].forEach(([k, when, h]) => {
      const r = best(
        wq.filter(([, w]) => w.phases && w.phases[k] && w.phases[k].balls >= 120),
        ([, w]) => w.phases[k].wickets,
      );
      if (r) {
        const [id, w] = r,
          d = w.phases[k];
        add({ pid: id, name: w.name }, "bowl", {
          head: `${w.name} ${h}`,
          num: `${d.wickets}`,
          unit: `wickets ${when}`,
          body: `<b>${d.wickets}</b> of ${w.name}'s ${w.wickets} wickets came ${when}, the most in ${lab}, at ${d.economy} an over.`,
          conf: _conf(d.balls, 900, 360),
        });
      }
    });
  const PS = (c.partnerships || []).filter((s) => !_isId(s.n1) && !_isId(s.n2));
  if (PS.length >= 50) {
    const n = {};
    PS.forEach((s) =>
      [
        [s.p1, s.n1],
        [s.p2, s.n2],
      ].forEach(([id, nm]) => {
        (n[id] = n[id] || { pid: id, name: nm, k: 0 }).k++;
      }),
    );
    const s = best(Object.values(n), (r) => r.k);
    if (s.k >= 4)
      add(s, "bat", {
        head: `${s.name} is in the big partnerships`,
        num: `${s.k}`,
        unit: `of the ${PS.length} biggest stands`,
        body: `<b>${s.k}</b> of the ${PS.length} biggest partnerships in ${lab} had ${s.name} at one end, more than anyone else.`,
        conf: "High",
      });
  }
  if (MU.length) {
    const long = best(MU, (r) => r.balls),
      most = best(MU, (r) => r.outs);
    add({ pid: long.batter, name: long.batter_name }, "bat", {
      head: `${long.batter_name} and ${long.bowler_name} know each other well`,
      num: _n(long.balls),
      unit: "balls between them",
      body: `No batter has faced one bowler more in ${lab}: <b>${_n(long.runs)} runs</b> off ${_n(long.balls)} balls for ${long.outs} dismissal${long.outs === 1 ? "" : "s"}.`,
      conf: "High",
    });
    if (most.outs >= 5)
      add({ pid: most.bowler, name: most.bowler_name }, "bowl", {
        head: `${most.bowler_name} keeps getting ${most.batter_name} out`,
        num: `${most.outs}`,
        unit: "dismissals in one duel",
        body: `<b>${most.outs} dismissals</b> in ${_n(most.balls)} balls, the most among the long-running duels in ${lab}.`,
        conf: "High",
      });
  }
  if (V.length >= 3) {
    const busy = best(V, (v) => v.matches),
      even = best(
        V.filter((v) => v.matches >= 15 && v.chase_win_pct != null),
        (v) => -Math.abs(v.chase_win_pct - 50),
      ),
      drop = best(
        V.filter((v) => v.avg_second),
        (v) => v.avg_first - v.avg_second,
      );
    vadd(busy, {
      head: `${busy.venue} is the busiest ground`,
      num: _n(busy.matches),
      unit: "matches hosted",
      body: `<b>${_n(busy.matches)} matches</b> in ${lab}, more than any other ground, with first innings averaging ${busy.avg_first}.`,
      conf: "High",
    });
    vadd(even, {
      head: `${even && even.venue} gives neither side an edge`,
      num: even && `${Math.round(even.chase_win_pct)}%`,
      unit: "won batting second",
      body:
        even &&
        `Of the matches decided here, the side batting first has won <b>${even.bat_first_win_pct}%</b> and the side batting second <b>${even.chase_win_pct}%</b>, the closest split in ${lab}.`,
      conf: even && _conf(even.matches, 30, 15),
    });
    if (drop && drop.avg_first - drop.avg_second >= (lim ? 15 : 40))
      vadd(drop, {
        head: `${drop.venue} gets harder second time around`,
        num: `${Math.round(drop.avg_first - drop.avg_second)}`,
        unit: "fewer runs in the second innings",
        body: `The first innings averages <b>${drop.avg_first}</b> and the second <b>${drop.avg_second}</b> over ${drop.matches} matches, the biggest drop in ${lab}.${lim ? " Chases that end early are part of it." : ""}`,
        conf: _conf(drop.matches, 30, 15),
      });
  }

  /* finds from the outlier fits, batting styles, singles and the phase split */
  const fit = (o, k) => (o && o[k] && Array.isArray(o[k].points) ? o[k] : null);
  const AS = fit(c.outliers, "avg_vs_sr"),
    ES = fit(c.bowl_outliers, "econ_vs_sr");
  if (AS) {
    const pts = AS.points.filter(
      (q) => (P[q.pid] || {}).qualified && (P[q.pid].balls || 0) >= minBat && !_isId(q.name),
    );
    if ((b = best(pts, (q) => q.z)) && b.z >= 1.5) {
      const pp = P[b.pid],
        want = AS.intercept + AS.slope * b.x;
      add({ pid: b.pid, name: b.name }, "bat", {
        head: `${b.name} scores faster than their average says they should`,
        num: `${b.y}`,
        unit: `strike rate, where an average of ${b.x} usually means ${Math.round(want)}`,
        body: `Across regular batters in ${lab}, a higher average usually comes with a slower strike rate. ${b.name} averages ${b.x} and still strikes at <b>${b.y}</b>, about ${Math.round(b.y - want)} more than the trend for that average: the furthest above the line.`,
        conf: bc(pp),
      });
    }
  }
  if (ES) {
    const pts = ES.points.filter(
      (q) => (BW[q.pid] || {}).qualified && (BW[q.pid].balls || 0) >= minBowl && !_isId(q.name),
    );
    if ((b = best(pts, (q) => -q.z)) && b.z <= -1.5) {
      const ww = BW[b.pid],
        want = ES.intercept + ES.slope * b.x;
      add({ pid: b.pid, name: b.name }, "bowl", {
        head: `${b.name} takes wickets faster than their economy suggests`,
        num: `${b.y}`,
        unit: `balls per wicket, where ${b.x} an over usually means ${Math.round(want)}`,
        body: `Bowlers who concede ${b.x} an over in ${lab} usually need about ${Math.round(want)} balls for each wicket. ${b.name} needs <b>${b.y}</b>: ${ww.wickets} wickets, the furthest ahead of that trend.`,
        conf: wc(ww),
      });
    }
  }
  const AR = m.archetypes || {},
    nQ = bq.length,
    rare = Object.entries(AR)
      .filter(([, n]) => n >= 3)
      .sort((a, b) => a[1] - b[1])[0];
  if (
    rare &&
    nQ >= 40 &&
    rare[1] / nQ <= 0.1 &&
    (b = best(
      bq.filter(([, p]) => p.archetype === rare[0]),
      ([, p]) => p.runs || 0,
    ))
  ) {
    const [id, p] = b;
    add({ pid: id, name: p.name }, "bat", {
      head: `${p.name} leads the rarest kind of batter: the ${rare[0].toLowerCase()}`,
      num: `${rare[1]}`,
      unit: `of ${nQ} regular batters play this way`,
      body: `Only <b>${rare[1]} of ${nQ}</b> regular batters in ${lab} bat like a ${rare[0].toLowerCase()}, going by how they score. ${p.name} has the most runs of them: ${_n(p.runs)} at a strike rate of ${p.sr}.`,
      conf: bc(p),
    });
  }
  if (
    (b = best(
      bq.filter(([, p]) => p.balls >= minBat && p.singles_pct != null),
      ([, p]) => p.singles_pct,
    ))
  ) {
    const [id, p] = b;
    add({ pid: id, name: p.name }, "bat", {
      head: `${p.name} builds an innings one run at a time`,
      num: `${p.singles_pct}%`,
      unit: "of balls faced turned into a single",
      body: `<b>${p.singles_pct}%</b> of the balls ${p.name} faces end in a single, the highest share among regular batters in ${lab}, for ${_n(p.runs)} runs at a strike rate of ${p.sr}.`,
      conf: bc(p),
    });
  }
  if (
    lim &&
    (b = best(
      wq.filter(
        ([, w]) =>
          w.balls >= minBowl &&
          w.phase_share &&
          ["powerplay", "middle", "death"].every((k) => (w.phase_share[k] || 0) >= 15),
      ),
      ([, w]) => -Math.max(w.phase_share.powerplay, w.phase_share.middle, w.phase_share.death),
    ))
  ) {
    const [id, w] = b,
      sh = w.phase_share;
    add({ pid: id, name: w.name }, "bowl", {
      head: `${w.name} bowls in every phase`,
      num: `${Math.round(Math.max(sh.powerplay, sh.middle, sh.death))}%`,
      unit: "of their balls in their busiest phase",
      body: `${w.name}'s overs split <b>${Math.round(sh.powerplay)}% powerplay, ${Math.round(sh.middle)}% middle and ${Math.round(sh.death)}% death</b>, the most even spread of any regular bowler in ${lab}: ${w.wickets} wickets at ${w.economy} an over.`,
      conf: wc(w),
    });
  }
  return out;
}
