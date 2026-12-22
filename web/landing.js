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

  /* ---- scroll: each section pins and its object plays as you scroll through it ---- */
  const scrubs = [];
  const pinned = () => !still.matches && innerHeight >= 600 && innerWidth > 820;
  function progress(el) {
    const r = el.getBoundingClientRect(), vh = innerHeight, top = 64;
    if (still.matches) return 1;
    if (!pinned()) { const o = el.querySelector(".book,.wormbox,.pitch,.honours") || el, q = o.getBoundingClientRect(); return Math.max(0, Math.min(1, (vh * 0.85 - q.top) / (q.height * 0.9 + vh * 0.25))); }
    return Math.max(0, Math.min(1, (top - r.top) / Math.max(1, r.height - (vh - top))));
  }
  const band = (p, a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)));
  function frame() {
    document.documentElement.classList.toggle("short", innerHeight < 600 || innerWidth <= 820);
    scrubs.forEach(s => { if (!data) return; const p = progress(s.el); if (p !== s.p) { s.p = p; s.draw(p); } });
    tint();
  }
  let ticking = false;
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; frame(); }); } }, { passive: true });
  addEventListener("resize", () => { scrubs.forEach(s => s.p = -1); frame(); });

  /* the evening falls as you scroll: the page colour blends from one section's tone to the next */
  const hex = c => { c = c.trim(); if (c.startsWith("#")) { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
    const m = c.match(/\d+(\.\d+)?/g); return m ? m.slice(0, 3).map(Number) : [26, 18, 34]; };
  const tones = () => [...document.querySelectorAll("[data-tone]")].map(el => ({ el, c: hex(getComputedStyle(el).getPropertyValue("--band-bg") || getComputedStyle(el).backgroundColor) }));
  let toneList = null;
  function tint() {
    if (!toneList) toneList = tones();
    const y = innerHeight * 0.55; let c = toneList[0].c;
    for (let i = 0; i < toneList.length; i++) {
      const r = toneList[i].el.getBoundingClientRect();
      if (r.top <= y) { c = toneList[i].c; const nx = toneList[i + 1];
        if (nx) { const t = nx.el.getBoundingClientRect().top, w = innerHeight * 0.5; const u = Math.max(0, Math.min(1, 1 - (t - y) / w)); c = c.map((v, k) => v + (nx.c[k] - v) * u); } }
    }
    document.body.style.backgroundColor = `rgb(${c.map(Math.round).join(",")})`;
  }
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { toneList = null; tint(); });
  new MutationObserver(() => { toneList = null; tint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });

  /* ---- the scorebook: the cover opens, then the pen inks every six of the top hitter ---- */
  let marks = [];
  function sheet() {
    const p = data.players[0], mine = data.sixes.filter(s => s[2] === 0), her = data.key.startsWith("w");
    const games = [...new Set(mine.map(s => s[0]))].sort((a, b) => a - b);
    let h = "<thead><tr><th scope=\"col\">Match</th>";
    for (let o = 1; o <= 20; o++) h += `<th scope="col">${o}</th>`;
    h += "</tr></thead><tbody>";
    games.forEach(g => {
      h += `<tr><td>${g + 1}</td>`;
      for (let o = 0; o < 20; o++) { const n = mine.filter(s => s[0] === g && s[1] === o).length; h += `<td${n > 2 ? ' class="many"' : ""}>${'<span class="six">6</span>'.repeat(n)}</td>`; }
      h += "</tr>";
    });
    $("sheet-t").innerHTML = `<caption class="visually-hidden">${esc(p[1])}'s ${mine.length} sixes in ${esc(data.label)} ${data.season}, by match and over</caption>${h}</tbody>`;
    marks = [...$("sheet-t").querySelectorAll(".six")];
    $("sheet-name").textContent = `${p[1]}, ${data.teams[p[2]] || ""}`;
    $("cover-name").textContent = p[1]; $("cover-season").textContent = `${data.label} ${data.season}`;
    $("pl-read").innerHTML = `The book is <a href="${player(data, p)}" target="_blank" rel="noopener">${esc(p[1])}</a>'s season. Each 6 is one of ${her ? "her" : "his"} ${mine.length} sixes, written into the over ${her ? "she" : "he"} hit it: ${nf(p[4])} runs off ${nf(p[5])} balls, a strike rate of ${f1(p[4] / p[5] * 100)}.`;
    $("pl-go").href = player(data, p);
  }
  function drawSheet(p) {
    const open = band(p, 0.02, 0.22);
    $("cover").style.transform = `rotateY(${-open * 176}deg)`;
    $("cover").style.visibility = open >= 1 ? "hidden" : "";
    const k = Math.round(band(p, 0.24, 0.9) * marks.length);
    marks.forEach((m, i) => m.classList.toggle("on", i < k));
    $("sheet-tally").textContent = `${k} of ${marks.length} sixes`;
    const pen = $("pen"), el = $("sheet");
    if (k > 0 && k < marks.length && !still.matches) {
      const r = el.getBoundingClientRect(), m = marks[k - 1].getBoundingClientRect();
      pen.style.transform = `translate(${m.right - r.left + el.scrollLeft - 4}px,${m.top - r.top - 26}px)`; pen.classList.add("on");
    } else pen.classList.remove("on");
  }
  scrubs.push({ el: $("players"), p: -1, draw: drawSheet });

  /* ---- the worm: two batters' season totals climb match by match ---- */
  let wormData = null;
  function worm() {
    const two = data.innings.slice(0, 2).map(([pi, inns]) => ({ p: data.players[pi], inns }));
    const W = 640, H = 340, L = 48, B = 30, T = 16, R = 16, n = data.matches;
    const max = Math.ceil(Math.max(...two.map(t => t.p[4])) / 200) * 200;
    const sx = m => L + (W - L - R) * m / Math.max(1, n - 1), sy = r => H - B - (H - B - T) * r / max;
    let g = "";
    for (let r = 0; r <= max; r += 200) g += `<line x1="${L}" x2="${W - R}" y1="${sy(r)}" y2="${sy(r)}" class="grid"/><text x="${L - 8}" y="${sy(r) + 4}" class="tick" text-anchor="end">${r}</text>`;
    [1, Math.round(n / 2), n].forEach(m => g += `<text x="${sx(m - 1)}" y="${H - 8}" class="tick" text-anchor="middle">${m === 1 ? "Match 1" : m}</text>`);
    $("worm").setAttribute("viewBox", `0 0 ${W} ${H}`);
    $("worm").innerHTML = g + two.map((t, i) => `<polyline class="line l${i}" points=""/><g class="head h${i}"><circle r="7"/><path d="M-5 -3.5 Q0 0 -5 3.5 M5 -3.5 Q0 0 5 3.5" class="seam"/></g><text class="lbl l${i}"></text>`).join("");
    wormData = { two, sx, sy, n };
    const [a, b] = two;
    $("cm-read").innerHTML = `The season's two leading run scorers, <a href="${player(data, a.p)}" target="_blank" rel="noopener">${esc(a.p[1])}</a> and <a href="${player(data, b.p)}" target="_blank" rel="noopener">${esc(b.p[1])}</a>, run for run through ${esc(data.label)} ${data.season}.`;
    $("duel").innerHTML = `<div class="duel-names"><div><b>${esc(a.p[1])}</b><span>${esc(data.teams[a.p[2]] || "")}</span></div><div><b>${esc(b.p[1])}</b><span>${esc(data.teams[b.p[2]] || "")}</span></div></div>` +
      ["Runs", "Balls", "Strike rate", "Innings"].map(k => `<div class="duel-row"><span class="v a"></span><span class="bar a"></span><span class="k">${k}</span><span class="bar b"></span><span class="v b"></span></div>`).join("");
    $("cm-go").href = view(data, "compare"); $("hero-compare").href = view(data, "compare");
  }
  function drawWorm(p) {
    if (!wormData) return;
    const { two, sx, sy, n } = wormData, upto = band(p, 0.05, 0.92) * (n - 1);
    const live = two.map((t, i) => {
      let r = 0, b = 0, k = 0; const pts = [[sx(0), sy(0)]];
      t.inns.forEach(([m, rr, bb]) => { if (m <= upto) { pts.push([sx(m), sy(r)]); r += rr; b += bb; k++; pts.push([sx(m), sy(r)]); } });
      pts.push([sx(upto), sy(r)]);
      const svg = $("worm");
      svg.querySelector(`.line.l${i}`).setAttribute("points", pts.map(q => q.map(v => v.toFixed(1)).join(",")).join(" "));
      svg.querySelector(`.head.h${i}`).setAttribute("transform", `translate(${sx(upto).toFixed(1)},${sy(r).toFixed(1)}) rotate(${(upto * 40) % 360})`);
      const lbl = svg.querySelector(`.lbl.l${i}`); lbl.textContent = `${t.p[1].split(" ").slice(-1)[0]} ${nf(r)}`;
      const late = sx(upto) > 400; lbl.setAttribute("text-anchor", late ? "end" : "start"); lbl.setAttribute("x", (sx(upto) + (late ? -14 : 12)).toFixed(1));
      return { r, b, k, y: sy(r), lbl };
    });
    const [p0, p1] = live, gap = 22, hi = p0.y <= p1.y ? p0 : p1, lo = hi === p0 ? p1 : p0;
    const mid = (hi.y + lo.y) / 2, ya = Math.min(hi.y - 10, mid - gap / 2), yb = Math.max(lo.y + 18, mid + gap / 2);
    hi.lbl.setAttribute("y", ya.toFixed(1)); lo.lbl.setAttribute("y", yb.toFixed(1));
    const rows = $("duel").querySelectorAll(".duel-row"), vals = [x => nf(x.r), x => nf(x.b), x => x.b ? f1(x.r / x.b * 100) : "0.0", x => nf(x.k)];
    const raw = [x => x.r, x => x.b, x => x.b ? x.r / x.b : 0, x => x.k];
    rows.forEach((row, j) => { const [x, y] = live, m = Math.max(raw[j](x), raw[j](y)) || 1;
      row.querySelector(".v.a").textContent = vals[j](x); row.querySelector(".v.b").textContent = vals[j](y);
      row.querySelector(".bar.a").style.transform = `scaleX(${raw[j](x) / m})`; row.querySelector(".bar.b").style.transform = `scaleX(${raw[j](y) / m})`; });
    $("worm-at").textContent = `After match ${Math.max(1, Math.floor(upto) + 1)} of ${n}`;
  }
  scrubs.push({ el: $("compare"), p: -1, draw: drawWorm });

  /* ---- the points table replays the season, match by match ---- */
  let rowsT = [];
  function table() {
    const list = $("tlist"); list.innerHTML = "";
    rowsT = data.teams.map((name, i) => {
      const el = document.createElement("li");
      el.innerHTML = `<span class="pos"></span><span class="tn">${esc(name)}</span><span class="pl"></span><span class="w"></span><span class="l"></span><span class="pts"></span><span class="form"></span>`;
      list.append(el); return { i, name, el };
    });
    list.style.setProperty("--row-h", rowsT.length > 12 ? "26px" : "");
    list.style.height = `calc(${rowsT.length} * var(--row-h))`;
    const fin = standings(data.results.length), top = fin[0], t = data.table.find(r => r[0] === top.i);
    const six = [...data.table].sort((a, b) => b[6] - a[6])[0];
    $("tm-read").textContent = `${top.name} finished top with ${top.pts} points from ${top.p} games. ${data.teams[six[0]]} hit the most sixes, ${six[6]}.`;
    $("tm-go").href = view(data, "teams");
  }
  function standings(k) {
    const s = data.teams.map((name, i) => ({ i, name, p: 0, w: 0, l: 0, nr: 0, pts: 0, form: [] }));
    data.results.slice(0, k).forEach(([a, b, w]) => [a, b].forEach(t => { if (t < 0) return; const x = s[t]; x.p++;
      if (w < 0) { x.nr++; x.pts++; x.form.push("n"); } else if (w === t) { x.w++; x.pts += 2; x.form.push("w"); } else { x.l++; x.form.push("l"); } }));
    return s.sort((a, b) => b.pts - a.pts || b.w - a.w || a.name.localeCompare(b.name));
  }
  function drawTable(p) {
    const n = data.results.length, k = Math.round(band(p, 0.04, 0.92) * n), s = standings(k);
    s.forEach((t, rank) => { const r = rowsT[t.i].el;
      r.style.transform = `translateY(calc(${rank} * var(--row-h)))`;
      r.querySelector(".pos").textContent = rank + 1; r.querySelector(".pl").textContent = t.p; r.querySelector(".w").textContent = t.w;
      r.querySelector(".l").textContent = t.l; r.querySelector(".pts").textContent = t.pts;
      r.querySelector(".form").innerHTML = t.form.slice(-5).map(f => `<i class="f-${f}" title="${f === "w" ? "Won" : f === "l" ? "Lost" : "No result"}"></i>`).join("");
      r.classList.toggle("lead", rank === 0 && k > 0); });
    $("t-at").textContent = k ? `After match ${k} of ${n}` : "Before the first ball";
    $("t-sr").textContent = s.map((t, i) => `${i + 1}. ${t.name}, ${t.pts} points`).join("; ");
  }
  scrubs.push({ el: $("teams"), p: -1, draw: drawTable });

  /* ---- the honours board: gold leaf, a letter at a time ---- */
  let letters = [];
  function honours() {
    const list = data.players.slice(0, 10);
    $("hon-sub").textContent = `${data.label} ${data.season}`;
    $("hon-list").innerHTML = list.map((p, i) => `<li><i>${i + 1}</i><b><a href="${player(data, p)}" target="_blank" rel="noopener" aria-label="${esc(p[1])}">${[...p[1]].map(c => `<span class="lt">${c === " " ? "&nbsp;" : esc(c)}</span>`).join("")}</a></b><span>${esc(data.teams[p[2]] || "")}</span><em>${p[7]}</em></li>`).join("");
    letters = [...$("hon-list").querySelectorAll(".lt")];
    const a = list[0], b = list[1];
    $("rc-read").textContent = `${a[1]} finished on ${a[7]}, ${a[7] - b[7]} ahead of ${b[1]}.`;
    $("rc-go").href = view(data, "records");
  }
  function drawHonours(p) {
    $("honours").style.setProperty("--rule", band(p, 0, 0.12));
    const k = Math.round(band(p, 0.1, 0.9) * letters.length);
    letters.forEach((l, i) => l.classList.toggle("on", i < k));
    $("hon-list").querySelectorAll("li").forEach(li => li.classList.toggle("done", [...li.querySelectorAll(".lt")].every(l => l.classList.contains("on"))));
  }
  scrubs.push({ el: $("records"), p: -1, draw: drawHonours });

  /* ---- load a season ---- */
  const sel = $("season");
  if (IDX) [...sel.options].forEach(o => { const c = IDX.comps.find(c => c.key === o.value); if (c) o.textContent = `${c.label} ${c.season}`; else o.remove(); });
  function load(k) {
    const go = () => { data = L[k]; if (!data) return; pick = 0; batsman(first ? 0 : 1500); first = true; sheet(); worm(); table(); honours(); scrubs.forEach(x => x.p = -1); frame(); run(); };
    if (L[k]) return go();
    const s = document.createElement("script"); s.src = `dashboard/landing/${k}.js`; s.onload = go; document.head.append(s);
  }
  let first = null;
  sel.addEventListener("change", () => load(sel.value));
  still.addEventListener?.("change", () => { scrubs.forEach(x => x.p = -1); frame(); run(); });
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
