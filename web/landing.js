/* Landing page: an old ground scoreboard and four cricket objects that move as the page scrolls.
   The scorer hangs a plate for each figure, a pen inks the top hitter's sixes into a scorebook as you scroll,
   two batters' bars grow from the middle, the team table sorts itself and the honours board is lettered in.
   Data: dashboard/landing/<key>.js (scripts/landing_data.py). Under reduced motion every object shows its final state. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const nf = n => Math.round(n).toLocaleString("en-US");
  const f1 = n => (Math.round(n * 10) / 10).toFixed(1);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const L = window.CIL_LAND = window.CIL_LAND || {};
  const IDX = L._index;
  const DASH = "dashboard/index.html";
  const player = (d, p) => `${DASH}#c=${d.cohort}&p=${p[0]}`;
  const view = (d, v) => `${DASH}#c=${d.cohort}${v ? "&v=" + v : ""}`;

  /* ---- plates: lift the old one off the hook, hang the new one ---- */
  function hang(el, text, wait = 0) {
    const chars = el.classList.contains("name") ? [text] : [...text];
    while (el.children.length > chars.length) el.lastElementChild.remove();
    while (el.children.length < chars.length) { const s = document.createElement("span"); s.className = "plate"; s.innerHTML = "<i></i>"; el.append(s); }
    chars.forEach((ch, i) => {
      const p = el.children[i], face = p.firstElementChild;
      p.classList.toggle("sep", /^[,.]$/.test(ch));
      p.classList.toggle("wide", chars.length === 1 && ch.length > 1);
      if (face.textContent === ch) return;
      if (still.matches) { face.textContent = ch; return; }
      setTimeout(() => {
        const put = () => { face.textContent = ch; p.classList.remove("lift"); p.classList.add("drop"); };
        p.classList.remove("drop");
        if (face.textContent) { p.classList.add("lift"); p.addEventListener("animationend", put, { once: true }); } else put();
      }, wait + i * 70);
    });
  }
  const short = n => n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : nf(n);

  /* ---- reveal once an object scrolls into view ---- */
  const seen = new WeakMap();
  const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; const f = seen.get(e.target); if (f) { seen.delete(e.target); io.unobserve(e.target); f(); }
  }), { threshold: 0.3 }) : null;
  function whenSeen(el, f) { if (!io || still.matches) return f(); seen.set(el, f); io.observe(el); }

  let data = null, cycle = null, paused = false, pick = 0;

  /* ---- the board ---- */
  function board() {
    if (IDX) {
      hang($("b-players"), nf(IDX.players), 200); $("b-players-sr").textContent = nf(IDX.players);
      hang($("b-matches"), nf(IDX.matches), 700); $("b-matches-sr").textContent = nf(IDX.matches);
      hang($("b-balls"), short(IDX.balls), 1000); $("b-balls-sr").textContent = (IDX.balls / 1e6).toFixed(1) + " million";
      $("n-matches").textContent = nf(IDX.matches);
    }
    const idx = window.CIL_INDEX, n = idx && idx.cohorts ? idx.cohorts.length : 49;
    hang($("b-comps"), String(n), 1250); $("b-comps-sr").textContent = n;
  }
  function batsman(wait) {
    if (!data) return;
    const top = [...data.players].sort((a, b) => b[4] - a[4]).slice(0, 5), p = top[pick % top.length];
    $("bat-rank").textContent = pick % top.length ? `No. ${pick % top.length + 1} run scorer` : "Top run scorer";
    hang($("bat-name"), p[1], wait); hang($("bat-runs"), nf(p[4]), wait + 150); hang($("bat-balls"), nf(p[5]), wait + 250); hang($("bat-sixes"), nf(p[7]), wait + 350);
    $("bat-sr").textContent = `${p[1]}, ${data.teams[p[2]] || ""}: ${nf(p[4])} runs off ${nf(p[5])} balls with ${p[7]} sixes.`;
  }
  function run() {
    clearInterval(cycle);
    if (still.matches || paused) return;
    cycle = setInterval(() => { if (!document.hidden) { pick++; batsman(0); } }, 5000);
  }
  $("bat-pause").addEventListener("click", e => {
    paused = !paused; e.currentTarget.setAttribute("aria-pressed", paused); e.currentTarget.setAttribute("aria-label", paused ? "Play the board" : "Pause the board"); run();
  });
  const bat = document.querySelector(".batting");
  bat.addEventListener("mouseenter", () => clearInterval(cycle)); bat.addEventListener("mouseleave", run);
  bat.addEventListener("focusin", () => clearInterval(cycle)); bat.addEventListener("focusout", run);

  /* ---- the scorebook: the pen inks every six of the top hitter, scrubbed by scroll ---- */
  let marks = [], written = -1;
  function sheet() {
    const p = data.players[0], mine = data.sixes.filter(s => s[2] === 0);
    const games = [...new Set(mine.map(s => s[0]))].sort((a, b) => a - b);
    let h = "<thead><tr><th scope=\"col\">Match</th>";
    for (let o = 1; o <= 20; o++) h += `<th scope="col">${o}</th>`;
    h += "</tr></thead><tbody>";
    games.forEach(g => {
      h += `<tr><td>${g + 1}</td>`;
      for (let o = 0; o < 20; o++) {
        const n = mine.filter(s => s[0] === g && s[1] === o).length;
        h += `<td${n > 2 ? ' class="many"' : ""}>${"<span class=\"six\">6</span>".repeat(n)}</td>`;
      }
      h += "</tr>";
    });
    $("sheet-t").innerHTML = `<caption class="visually-hidden">${esc(p[1])}'s ${mine.length} sixes in ${esc(data.label)} ${data.season}, by match and over</caption>${h}</tbody>`;
    marks = [...$("sheet-t").querySelectorAll(".six")]; written = -1;
    $("sheet-name").textContent = `${p[1]}, ${data.teams[p[2]] || ""}`;
    $("pl-read").innerHTML = `The sheet is <a href="${player(data, p)}" target="_blank" rel="noopener">${esc(p[1])}</a>'s season: each 6 is one of his ${mine.length} sixes, written into the over he hit it, in ${games.length} of his ${p[3]} innings. ${nf(p[4])} runs off ${nf(p[5])} balls, a strike rate of ${f1(p[4] / p[5] * 100)}.`;
    if (data.key.startsWith("w")) $("pl-read").innerHTML = $("pl-read").innerHTML.replace(" his ", " her ").replace(" his ", " her ").replace(" he hit", " she hit");
    $("pl-go").href = player(data, p);
    ink();
  }
  function ink() {
    const el = $("sheet"), r = el.getBoundingClientRect(), vh = innerHeight;
    const k = still.matches ? marks.length : Math.round(Math.max(0, Math.min(1, (vh * 0.9 - r.top) / (r.height + vh * 0.35))) * marks.length);
    if (k === written) return;
    marks.forEach((m, i) => m.classList.toggle("on", i < k));
    written = k;
    $("sheet-tally").textContent = `${k} of ${marks.length} sixes`;
    const pen = $("pen");
    if (k > 0 && k < marks.length && !still.matches) {
      const m = marks[k - 1].getBoundingClientRect();
      pen.style.transform = `translate(${m.right - r.left + el.scrollLeft - 4}px,${m.top - r.top - 26}px)`; pen.classList.add("on");
    } else pen.classList.remove("on");
  }
  let ticking = false;
  addEventListener("scroll", () => { if (!ticking && marks.length) { ticking = true; requestAnimationFrame(() => { ticking = false; ink(); }); } }, { passive: true });
  addEventListener("resize", () => { written = -1; ink(); });

  /* ---- head to head: the top two run scorers ---- */
  function duel() {
    const [a, b] = [...data.players].sort((x, y) => y[4] - x[4]);
    const rows = [["Runs", p => p[4], nf], ["Balls faced", p => p[5], nf], ["Strike rate", p => p[4] / p[5] * 100, f1],
      ["Average", p => p[8] ? p[4] / p[8] : p[4], f1], ["Fours", p => p[6], nf], ["Sixes", p => p[7], nf]];
    const tm = p => esc(data.teams[p[2]] || "");
    $("duel").innerHTML = `<div class="duel-names"><div><a href="${player(data, a)}" target="_blank" rel="noopener">${esc(a[1])}</a><span>${tm(a)}</span></div><div><a href="${player(data, b)}" target="_blank" rel="noopener">${esc(b[1])}</a><span>${tm(b)}</span></div></div><dl>` +
      rows.map(([k, f, fmt]) => { const x = f(a), y = f(b), m = Math.max(x, y) || 1;
        return `<div class="duel-row"><dt>${k}</dt><dd><span class="v a" data-n="${x}" data-f="${fmt === f1 ? 1 : 0}">${fmt(x)}</span><span class="bar a" data-s="${x / m}"></span><span class="bar b" data-s="${y / m}"></span><span class="v b" data-n="${y}" data-f="${fmt === f1 ? 1 : 0}">${fmt(y)}</span></dd></div>`; }).join("") + "</dl>";
    $("cm-read").innerHTML = `The two leading run scorers of ${esc(data.label)} ${data.season}, ${nf(a[4])} and ${nf(b[4])} runs.`;
    $("cm-go").href = view(data, "compare"); $("hero-compare").href = view(data, "compare");
    whenSeen($("duel"), () => {
      $("duel").querySelectorAll(".bar").forEach(e => e.style.transform = `scaleX(${e.dataset.s})`);
      if (still.matches) return;
      const vs = [...$("duel").querySelectorAll(".v")], t0 = performance.now();
      const step = t => { const u = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - u, 3);
        vs.forEach(v => { const n = +v.dataset.n * e; v.textContent = v.dataset.f === "1" ? f1(n) : nf(n); }); if (u < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }

  /* ---- the team table: rows slide into order ---- */
  let teams = [], key = "won";
  const KEYS = { won: [t => t.won, "W", false], rr: [t => t.rr, "RR", false], sixes: [t => t.sixes, "6s", false], wkts: [t => t.wkts, "Wkts", true] };
  function table() {
    teams = data.table.map(r => ({ name: data.teams[r[0]], played: r[1], won: r[2], runs: r[3], balls: r[4], fours: r[5], sixes: r[6], wkts: r[7], rr: r[3] / r[4] * 6 }));
    teams.sort((a, b) => a.name.localeCompare(b.name));
    const tb = $("ttable");
    tb.innerHTML = `<caption class="visually-hidden">Teams in ${esc(data.label)} ${data.season}</caption><thead><tr><th scope="col"><span class="visually-hidden">Rank</span></th><th scope="col">Team</th><th scope="col">P</th><th scope="col">W</th><th scope="col">Runs</th><th scope="col">RR</th><th scope="col">6s</th><th scope="col">Wkts</th></tr></thead><tbody>` +
      teams.map((t, i) => `<tr data-i="${i}"><td></td><td>${esc(t.name)}<span class="tbar"></span></td><td>${t.played}</td><td data-k="won">${t.won}</td><td>${nf(t.runs)}</td><td data-k="rr">${t.rr.toFixed(2)}</td><td data-k="sixes">${t.sixes}</td><td data-k="wkts">${t.wkts}</td></tr>`).join("") + "</tbody>";
    [...tb.tBodies[0].rows].forEach((r, i) => teams[i].row = r);
    const best = [...teams].sort((a, b) => b.won - a.won || b.rr - a.rr)[0], six = [...teams].sort((a, b) => b.sixes - a.sixes)[0];
    $("tm-read").textContent = `${best.name} won ${best.won} of ${best.played}. ${six.name} hit the most sixes, ${six.sixes}.`;
    $("tm-go").href = view(data, "teams");
    whenSeen(tb, () => sortBy(key));
  }
  function sortBy(k) {
    key = k;
    document.querySelectorAll(".tsort button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === k));
    const [f, , asc] = KEYS[k], tb = $("ttable").tBodies[0];
    const before = new Map(teams.map(t => [t, t.row.getBoundingClientRect().top]));
    const order = [...teams].sort((a, b) => (asc ? f(a) - f(b) : f(b) - f(a)) || a.name.localeCompare(b.name));
    const top = Math.max(...order.map(f)), low = Math.min(...order.map(f));
    order.forEach((t, i) => {
      tb.append(t.row); t.row.cells[0].textContent = i + 1;
      [...t.row.cells].forEach(c => c.classList.toggle("k", c.dataset.k === k));
      const s = asc ? (low / (f(t) || 1)) : f(t) / (top || 1);
      t.row.querySelector(".tbar").style.transform = `scaleX(${Math.max(0.04, s)})`;
    });
    if (still.matches) return;
    order.forEach(t => { const d = before.get(t) - t.row.getBoundingClientRect().top; if (!d) return;
      t.row.style.transition = "none"; t.row.style.transform = `translateY(${d}px)`; });
    requestAnimationFrame(() => requestAnimationFrame(() => order.forEach(t => { t.row.style.transition = ""; t.row.style.transform = ""; })));
  }
  document.querySelectorAll(".tsort button").forEach(b => b.addEventListener("click", () => data && sortBy(b.dataset.k)));

  /* ---- the honours board ---- */
  function honours() {
    const list = data.players.slice(0, 10), el = $("honours");
    $("hon-h").textContent = "Most sixes";
    $("hon-sub").textContent = `${data.label} ${data.season}`;
    $("hon-list").innerHTML = list.map((p, i) => `<li style="transition-delay:${still.matches ? 0 : 0.25 + i * 0.12}s"><i>${i + 1}</i><b><a href="${player(data, p)}" target="_blank" rel="noopener">${esc(p[1])}</a></b><span>${esc(data.teams[p[2]] || "")}</span><em>${p[7]}</em></li>`).join("");
    const a = list[0], b = list[1];
    $("rc-read").textContent = `${a[1]} finished on ${a[7]}, ${a[7] - b[7]} ahead of ${b[1]}.`;
    $("rc-go").href = view(data, "records");
    el.classList.remove("on");
    whenSeen(el, () => el.classList.add("on"));
  }

  /* ---- load a season ---- */
  const sel = $("season");
  if (IDX) [...sel.options].forEach(o => { const c = IDX.comps.find(c => c.key === o.value); if (c) o.textContent = `${c.label} ${c.season}`; else o.remove(); });
  function load(k) {
    const go = () => { data = L[k]; if (!data) return; pick = 0; batsman(first ? 0 : 1500); first = true; sheet(); duel(); table(); honours(); run(); };
    if (L[k]) return go();
    const s = document.createElement("script"); s.src = `dashboard/landing/${k}.js`; s.onload = go; document.head.append(s);
  }
  let first = null;
  sel.addEventListener("change", () => { key = "won"; load(sel.value); });
  still.addEventListener?.("change", () => { written = -1; ink(); run(); });
  /* the ground clock tells the time where you are */
  function tick() {
    const d = new Date(), m = d.getMinutes(), h = d.getHours() % 12 + m / 60;
    $("clock-h").style.transform = `rotate(${h * 30}deg)`; $("clock-m").style.transform = `rotate(${m * 6}deg)`;
  }
  tick(); setInterval(tick, 30000);
  board();
  const q = new URLSearchParams(location.search).get("c");
  if (q && [...sel.options].some(o => o.value === q)) sel.value = q;
  load(sel.value);
})();
