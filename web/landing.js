/* Landing page: after the 3D opening (landing-3d.js), an old ground scoreboard, then four broadcast-style
   graphics that build as the page scrolls: runs per over across the season, how chases go by target,
   the season's leaders as name cards, and the points table replayed match by match.
   Data: dashboard/landing/<key>.js (scripts/landing_data.py). Under reduced motion every object shows its final state. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const nf = (n) => Math.round(n).toLocaleString("en-US");
  const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
  const esc = (s) =>
    String(s).replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const L = (window.CIL_LAND = window.CIL_LAND || {});
  const IDX = L._index;
  const DASH = "dashboard/index.html";
  const player = (d, p) => `${DASH}#c=${d.cohort}&p=${p[0]}`;
  const view = (d, v) => `${DASH}#c=${d.cohort}${v ? "&v=" + v : ""}`;

  /* ---- plates: lift the old one off the hook, hang the new one ---- */
  let lit = false;
  const held = new Map();
  function hang(el, text, wait = 0) {
    if (!lit) {
      held.set(el, [text, wait]);
      return;
    }
    const chars = el.classList.contains("name") ? [text] : [...text];
    while (el.children.length > chars.length) el.lastElementChild.remove();
    while (el.children.length < chars.length) {
      const s = document.createElement("span");
      s.className = "plate";
      s.innerHTML = "<i></i>";
      el.append(s);
    }
    chars.forEach((ch, i) => {
      const p = el.children[i],
        face = p.firstElementChild;
      p.classList.toggle("sep", /^[,.]$/.test(ch));
      p.classList.toggle("wide", chars.length === 1 && ch.length > 1);
      if (face.textContent === ch) return;
      if (still.matches) {
        face.textContent = ch;
        return;
      }
      setTimeout(
        () => {
          const put = () => {
            face.textContent = ch;
            p.classList.remove("lift");
            p.classList.add("drop");
          };
          p.classList.remove("drop");
          if (face.textContent) {
            p.classList.add("lift");
            p.addEventListener("animationend", put, { once: true });
          } else put();
        },
        wait + i * 70,
      );
    });
  }
  const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : nf(n));

  let data = null,
    cycle = null,
    paused = false,
    pick = 0;

  /* ---- the board ---- */
  function board() {
    if (IDX) {
      hang($("b-players"), nf(IDX.players), 200);
      $("b-players-sr").textContent = nf(IDX.players);
      hang($("b-matches"), nf(IDX.matches), 700);
      $("b-matches-sr").textContent = nf(IDX.matches);
      hang($("b-balls"), short(IDX.balls), 1000);
      $("b-balls-sr").textContent = (IDX.balls / 1e6).toFixed(1) + " million";
      $("n-matches").textContent = $("hero-matches").textContent = nf(IDX.matches);
    }
    const idx = window.CIL_INDEX,
      n = idx && idx.cohorts ? idx.cohorts.length : 49;
    hang($("b-comps"), String(n), 1250);
    $("b-comps-sr").textContent = n;
  }
  function batsman(wait) {
    if (!data) return;
    const top = [...data.players].sort((a, b) => b[4] - a[4]).slice(0, 5),
      p = top[pick % top.length];
    $("bat-rank").textContent =
      pick % top.length ? `No. ${(pick % top.length) + 1} run scorer` : "Top run scorer";
    hang($("bat-name"), p[1], wait);
    hang($("bat-runs"), nf(p[4]), wait + 150);
    hang($("bat-balls"), nf(p[5]), wait + 250);
    hang($("bat-sixes"), nf(p[7]), wait + 350);
    $("bat-sr").textContent =
      `${p[1]}, ${data.teams[p[2]] || ""}: ${nf(p[4])} runs off ${nf(p[5])} balls with ${p[7]} sixes.`;
  }
  function run() {
    clearInterval(cycle);
    if (still.matches || paused) return;
    cycle = setInterval(() => {
      if (!document.hidden) {
        pick++;
        batsman(0);
      }
    }, 5000);
  }
  $("bat-pause").addEventListener("click", (e) => {
    paused = !paused;
    e.currentTarget.setAttribute("aria-pressed", paused);
    e.currentTarget.setAttribute("aria-label", paused ? "Play the board" : "Pause the board");
    run();
  });
  const bat = document.querySelector(".batting");
  bat.addEventListener("mouseenter", () => clearInterval(cycle));
  bat.addEventListener("mouseleave", run);
  bat.addEventListener("focusin", () => clearInterval(cycle));
  bat.addEventListener("focusout", run);

  /* ---- scroll: each section pins and its object plays as you scroll through it ---- */
  const scrubs = [];
  const pinned = () => !still.matches && innerHeight >= 600 && innerWidth > 820;
  function progress(el) {
    const r = el.getBoundingClientRect(),
      vh = innerHeight,
      top = 64;
    if (still.matches) return 1;
    if (!pinned() || el.classList.contains("loose")) {
      const o = el.querySelector(".mh,.chase,.leaders,.tgrid") || el,
        q = o.getBoundingClientRect();
      return Math.max(0, Math.min(1, (vh * 0.85 - q.top) / (q.height * 0.9 + vh * 0.25)));
    }
    return Math.max(0, Math.min(1, (top - r.top) / Math.max(1, r.height - (vh - top))));
  }
  const band = (p, a, b) => Math.max(0, Math.min(1, (p - a) / (b - a)));
  /* a pinned section whose content cannot fit the window scrolls in normal flow instead of being cut off */
  function fit() {
    document.querySelectorAll(".scrub").forEach((el) => {
      el.classList.remove("loose");
      if (!pinned()) return;
      const pin = el.querySelector(".sec-pin"),
        box = pin && pin.firstElementChild;
      if (box && box.scrollHeight > pin.clientHeight + 1) el.classList.add("loose");
    });
  }
  function frame() {
    document.documentElement.classList.toggle("short", innerHeight < 600 || innerWidth <= 820);
    scrubs.forEach((s) => {
      if (!data) return;
      const p = progress(s.el);
      if (p !== s.p) {
        s.p = p;
        s.draw(p);
      }
    });
    tint();
  }
  let ticking = false;
  addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          frame();
        });
      }
    },
    { passive: true },
  );
  addEventListener("resize", () => {
    scrubs.forEach((s) => (s.p = -1));
    frame();
    fit();
    frame();
  });

  /* the evening falls as you scroll: the page colour blends from one section's tone to the next */
  const hex = (c) => {
    c = c.trim();
    if (c.startsWith("#")) {
      const n = parseInt(c.slice(1), 16);
      return [n >> 16, (n >> 8) & 255, n & 255];
    }
    const m = c.match(/\d+(\.\d+)?/g);
    return m ? m.slice(0, 3).map(Number) : [26, 18, 34];
  };
  const tones = () =>
    [...document.querySelectorAll("[data-tone]")].map((el) => ({
      el,
      c: hex(
        getComputedStyle(el).getPropertyValue("--band-bg") || getComputedStyle(el).backgroundColor,
      ),
    }));
  let toneList = null;
  function tint() {
    if (!toneList) toneList = tones();
    const y = innerHeight * 0.55;
    let c = toneList[0].c;
    for (let i = 0; i < toneList.length; i++) {
      const r = toneList[i].el.getBoundingClientRect();
      if (r.top <= y) {
        c = toneList[i].c;
        const nx = toneList[i + 1];
        if (nx) {
          const t = nx.el.getBoundingClientRect().top,
            w = innerHeight * 0.5;
          const u = Math.max(0, Math.min(1, 1 - (t - y) / w));
          c = c.map((v, k) => v + (nx.c[k] - v) * u);
        }
      }
    }
    document.body.style.backgroundColor = `rgb(${c.map(Math.round).join(",")})`;
  }
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
    toneList = null;
    tint();
  });
  new MutationObserver(() => {
    toneList = null;
    tint();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });

  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const slab = () => {};
  const phaseOf = (o) => (o < 6 ? "pp" : o < 15 ? "mid" : "death");
  const PH = [
    ["pp", "Powerplay", 0, 6],
    ["mid", "Middle overs", 6, 15],
    ["death", "Death overs", 15, 20],
  ];

  /* ---- how an innings is scored: a season Manhattan, a season five years back as ghost bars ---- */
  let mh = null;
  function innings() {
    const bo = data.byover,
      now = bo.now,
      then = bo.then || [],
      max = Math.ceil(Math.max(...now.map((r) => r[1]), ...then.map((r) => r[1]), 1) / 2) * 2;
    const wmax = Math.max(...now.map((r) => r[2]), 0.01);
    const thenOf = (o) => then.find((r) => r[0] === o) || [o, 0, 0];
    $("mh").innerHTML = now
      .map(
        ([o, r]) =>
          `<div class="col ${phaseOf(o) === "pp" ? "" : phaseOf(o)}" style="--h1:${((r / max) * 100).toFixed(1)}%;--h0:${((thenOf(o)[1] / max) * 100).toFixed(1)}%">${then.length ? '<i class="ghost"></i>' : ""}<i class="bar"></i><span class="val">${r.toFixed(1)}</span><span class="ov">${o + 1}</span></div>`,
      )
      .join("");
    $("wk").innerHTML = now
      .map(([o, , w]) => `<span><i style="--h:${((w / wmax) * 100).toFixed(1)}%"></i></span>`)
      .join("");
    const avg = (rows, a, b) => {
      const x = rows.filter((r) => r[0] >= a && r[0] < b);
      return x.length ? x.reduce((t, r) => t + r[1], 0) / x.length : 0;
    };
    const wks = (rows, a, b) =>
      rows.filter((r) => r[0] >= a && r[0] < b).reduce((t, r) => t + r[2], 0);
    $("phases").innerHTML = PH.map(
      ([k, name, a, b]) =>
        `<div class="phase ${k}"><b>${name}</b><div><strong data-n="${avg(now, a, b).toFixed(2)}">0.0</strong><span>${then.length ? `an over, ${f1(avg(then, a, b))} in ${bo.thenSeason}` : "an over"}; ${f1(wks(now, a, b))} wickets</span></div></div>`,
    ).join("");
    $("in-sub").textContent =
      `Average runs in each over of an innings, ${data.label} ${data.season}, across ${data.matches} matches.`;
    $("k-now").textContent = `${data.season}, runs per over`;
    $("k-then").parentNode.hidden = !then.length;
    $("k-then").textContent = `${bo.thenSeason || ""}`;
    const pp = avg(now, 0, 6),
      de = avg(now, 15, 20),
      ppT = avg(then, 0, 6),
      deT = avg(then, 15, 20);
    $("in-read").textContent = then.length
      ? `The powerplay goes at ${f1(pp)} an over, against ${f1(ppT)} in ${bo.thenSeason}; the last five overs at ${f1(de)}, against ${f1(deT)}.`
      : `The powerplay goes at ${f1(pp)} an over and the last five overs at ${f1(de)}.`;
    $("in-sr").textContent = now
      .map(([o, r, w]) => `Over ${o + 1}: ${r.toFixed(1)} runs, ${w.toFixed(2)} wickets`)
      .join("; ");
    $("in-go").href = view(data, "trends");
    mh = {
      cols: [...$("mh").children],
      wk: [...$("wk").querySelectorAll("i")],
      ph: [...$("phases").children],
    };
  }
  function drawInnings(p) {
    if (!mh) return;
    slab($("innings"), p);
    mh.cols.forEach((c, o) => {
      const t = band(p, o * 0.032, 0.12 + o * 0.032);
      c.style.setProperty("--s", ease(t).toFixed(3));
      c.style.setProperty("--v", band(t, 0.7, 1));
    });
    mh.wk.forEach((w, o) =>
      w.style.setProperty("--s", ease(band(p, 0.06 + o * 0.032, 0.16 + o * 0.032)).toFixed(3)),
    );
    mh.ph.forEach((el, i) => {
      const end = [6, 15, 20][i],
        t = ease(band(p, end * 0.032, end * 0.032 + 0.1));
      const st = el.querySelector("strong");
      st.textContent = f1(+st.dataset.n * t);
    });
  }
  scrubs.push({ el: $("innings"), p: -1, draw: drawInnings });

  /* ---- the chase: defended or chased, by the size of the target ---- */
  let ch = null;
  function chase() {
    const rows = data.chase.bands.filter((b) => b[2] > 0),
      all = rows.reduce((a, b) => a + b[2], 0),
      won = rows.reduce((a, b) => a + b[3], 0);
    $("bands").innerHTML = rows
      .map(([lo, hi, n, w]) => {
        const c = (w / n) * 100;
        return `<div class="band"><div class="lbl">${hi > 900 ? `${lo} or more` : lo === 0 ? `Under ${hi}` : `${lo} to ${hi - 1}`}<span>target set</span></div>
        <div class="split" role="img" aria-label="${n - w} defended, ${w} chased down"><span class="def" style="--d:${100 - c}%">${n - w ? n - w : ""}</span><span class="chs" style="--c:${c}%">${w ? w : ""}</span></div>
        <div class="n">${n} ${n === 1 ? "match" : "matches"}</div></div>`;
      })
      .join("");
    $("ch-big").dataset.n = all ? Math.round((won / all) * 100) : 0;
    const big = rows.filter((b) => b[0] >= 180),
      bn = big.reduce((a, b) => a + b[2], 0),
      bw = big.reduce((a, b) => a + b[3], 0);
    $("ch-read").textContent =
      `of ${all} results in ${data.label} ${data.season} went to the side batting second${bn ? `; against 180 or more they won ${bw} of ${bn}` : ""}.`;
    $("ch-go").href = view(data, "season");
    ch = { bands: [...$("bands").children] };
  }
  function drawChase(p) {
    if (!ch) return;
    slab($("chase"), p);
    ch.bands.forEach((b, i) => {
      const t = band(p, i * 0.1, 0.22 + i * 0.1);
      b.querySelector(".split").style.setProperty("--s", ease(t).toFixed(3));
    });
    const n = +$("ch-big").dataset.n;
    $("ch-big").innerHTML = `${Math.round(n * ease(band(p, 0, 0.6)))}<small>%</small>`;
  }
  scrubs.push({ el: $("chase"), p: -1, draw: drawChase });

  /* ---- season leaders: name cards, figures tick up ---- */
  let ld = null;
  function leaders() {
    const runs = [...data.players].sort((a, b) => b[4] - a[4]).slice(0, 5),
      six = data.players.slice(0, 5),
      wk = data.bowlers.rows;
    const card = (href, name, sub, v, max) =>
      `<li class="card" style="--max:${max}"><span class="pos"></span><div class="who">${href ? `<a href="${href}">${esc(name)}</a>` : `<a>${esc(name)}</a>`}<span>${esc(sub)}</span></div><b class="num" data-n="${v}">0</b><i class="u" data-u="${(v / max).toFixed(3)}"></i></li>`;
    $("ld-run").innerHTML = runs
      .map((p) =>
        card(
          player(data, p),
          p[1],
          `${data.teams[p[2]] || ""}, strike rate ${f1((p[4] / p[5]) * 100)}`,
          p[4],
          runs[0][4],
        ),
      )
      .join("");
    $("ld-wk").innerHTML = wk
      .map((r) =>
        card(
          `${DASH}#c=${data.cohort}&p=${r[0]}&b=${r[0]}`,
          r[1],
          `economy ${f1((r[4] / r[3]) * 6)}, ${r[5]} bowled`,
          r[2],
          wk[0][2],
        ),
      )
      .join("");
    $("ld-six").innerHTML = six
      .map((p) =>
        card(player(data, p), p[1], `${data.teams[p[2]] || ""}, ${nf(p[4])} runs`, p[7], six[0][7]),
      )
      .join("");
    document
      .querySelectorAll("#leaders-g ol")
      .forEach((ol) =>
        [...ol.children].forEach((li, i) => (li.querySelector(".pos").textContent = i + 1)),
      );
    $("ld-sub").textContent = `${data.label} ${data.season}, through ${data.through}.`;
    $("ld-go").href = view(data, "records");
    ld = {
      cards: [0, 1, 2, 3, 4].flatMap((i) =>
        ["ld-run", "ld-wk", "ld-six"].map((id) => $(id).children[i]).filter(Boolean),
      ),
    };
  }
  function drawLeaders(p) {
    if (!ld) return;
    slab($("leaders"), p);
    ld.cards.forEach((c, i) => {
      const t = band(p, i * 0.045, 0.2 + i * 0.045);
      c.querySelector(".u").style.setProperty(
        "--u",
        (+c.querySelector(".u").dataset.u * ease(band(t, 0.4, 1))).toFixed(3),
      );
      const n = c.querySelector(".num");
      n.textContent = nf(+n.dataset.n * ease(band(t, 0.3, 1)));
    });
  }
  scrubs.push({ el: $("leaders"), p: -1, draw: drawLeaders });

  /* ---- the points table replays the season, match by match ---- */
  let rowsT = [];
  function table() {
    const list = $("tlist");
    list.innerHTML = "";
    rowsT = data.teams.map((name, i) => {
      const el = document.createElement("li");
      el.innerHTML = `<span class="pos"></span><span class="tn">${esc(name)}</span><span class="pl"></span><span class="w"></span><span class="l"></span><span class="pts"></span><span class="form"></span>`;
      list.append(el);
      return { i, name, el };
    });
    list.style.setProperty("--row-h", rowsT.length > 12 ? "28px" : "");
    list.style.height = `calc(${rowsT.length} * var(--row-h))`;
    const fin = standings(data.results.length),
      top = fin[0];
    const six = [...data.table].sort((a, b) => b[6] - a[6])[0];
    $("tm-read").textContent =
      `Scroll to play ${data.label} ${data.season} back one result at a time. ${top.name} finished top with ${top.pts} points from ${top.p} games; ${data.teams[six[0]]} hit the most sixes, ${six[6]}.`;
    $("tm-go").href = view(data, "teams");
  }
  function standings(k) {
    const s = data.teams.map((name, i) => ({ i, name, p: 0, w: 0, l: 0, nr: 0, pts: 0, form: [] }));
    data.results.slice(0, k).forEach(([a, b, w]) =>
      [a, b].forEach((t) => {
        if (t < 0) return;
        const x = s[t];
        x.p++;
        if (w < 0) {
          x.nr++;
          x.pts++;
          x.form.push("n");
        } else if (w === t) {
          x.w++;
          x.pts += 2;
          x.form.push("w");
        } else {
          x.l++;
          x.form.push("l");
        }
      }),
    );
    return s.sort((a, b) => b.pts - a.pts || b.w - a.w || a.name.localeCompare(b.name));
  }
  function drawTable(p) {
    slab($("teams"), p);
    const n = data.results.length,
      k = Math.round(band(p, 0.08, 0.92) * n),
      s = standings(k);
    s.forEach((t, rank) => {
      const r = rowsT[t.i].el;
      r.style.transform = `translateY(calc(${rank} * var(--row-h)))`;
      r.querySelector(".pos").textContent = rank + 1;
      r.querySelector(".pl").textContent = t.p;
      r.querySelector(".w").textContent = t.w;
      r.querySelector(".l").textContent = t.l;
      r.querySelector(".pts").textContent = t.pts;
      r.querySelector(".form").innerHTML = t.form
        .slice(-5)
        .map(
          (f) =>
            `<i class="f-${f}" title="${f === "w" ? "Won" : f === "l" ? "Lost" : "No result"}"></i>`,
        )
        .join("");
      r.classList.toggle("lead", rank === 0 && k > 0);
    });
    $("t-at").textContent = k ? `After match ${k} of ${n}` : "Before the first ball";
    $("t-sr").textContent = s.map((t, i) => `${i + 1}. ${t.name}, ${t.pts} points`).join("; ");
  }
  scrubs.push({ el: $("teams"), p: -1, draw: drawTable });

  /* ---- the opening scene's closing figure, for the 3D module ---- */
  function scene() {
    const b = data.bowlers.rows[0];
    $("sc-big").dataset.n = data.bowled;
    $("sc-l1").textContent = `batters bowled in ${data.label} ${data.season}`;
    $("sc-l2").textContent = b
      ? `${b[1]} took ${b[2]} wickets, the season’s most, ${b[5]} of them bowled.`
      : "";
    $("sc-end").removeAttribute("aria-hidden");
    window.dispatchEvent(new CustomEvent("cil:season"));
  }

  /* ---- load a season ---- */
  const sel = $("season");
  if (IDX)
    [...sel.options].forEach((o) => {
      const c = IDX.comps.find((c) => c.key === o.value);
      if (c) o.textContent = `${c.label} ${c.season}`;
      else o.remove();
    });
  function load(k) {
    const go = () => {
      data = L[k];
      if (!data) return;
      pick = 0;
      batsman(first ? 0 : 1500);
      first = true;
      scene();
      innings();
      chase();
      leaders();
      table();
      scrubs.forEach((x) => (x.p = -1));
      frame();
      fit();
      frame();
      run();
    };
    if (L[k]) return go();
    const s = document.createElement("script");
    s.src = `dashboard/landing/${k}.js`;
    s.onload = go;
    document.head.append(s);
  }
  let first = null;
  sel.addEventListener("change", () => load(sel.value));
  still.addEventListener?.("change", () => {
    scrubs.forEach((x) => (x.p = -1));
    frame();
    run();
  });
  /* the ground clock tells the time where you are */
  function tick() {
    const d = new Date(),
      m = d.getMinutes(),
      h = (d.getHours() % 12) + m / 60;
    $("clock-h").style.transform = `rotate(${h * 30}deg)`;
    $("clock-m").style.transform = `rotate(${m * 6}deg)`;
  }
  tick();
  setInterval(tick, 30000);
  /* the board lights up when the opening scene's camera arrives at it (or at once, with no 3D scene) */
  const light = () => {
    if (lit) return;
    lit = true;
    held.clear();
    board();
    pick = 0;
    if (data) {
      batsman(300);
      run();
    }
  };
  addEventListener("cil:board", light);
  addEventListener("DOMContentLoaded", () => {
    if (!document.documentElement.classList.contains("gl")) light();
  });
  board();
  const q = new URLSearchParams(location.search).get("c");
  if (q && [...sel.options].some((o) => o.value === q)) sel.value = q;
  load(sel.value);
})();
