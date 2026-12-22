/* Cricket Intelligence Lab landing page: one continuous shot over one season's sixes.
   Every ball is a real six. In the opening the season replays match by match: each six leaves the bat
   and drops onto a stack for the over it was hit in, so by the end the stacks are that competition's
   sixes by over. Scrolling moves one camera and lets the same balls settle into what each part of the
   dashboard does with them: one player, two players, every team, a ranking.
   The drawing is in landing-gl.js; the data is web/dashboard/landing/<competition>.js, from
   scripts/landing_data.py. The structure follows FootIQ's landing page (same author). */
(() => {
  const $ = id => document.getElementById(id);
  const land = $("land"), stage = $("land-stage"), canvas = $("land-canvas");
  if (!land) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let gl = null; try { gl = window.landingGL && window.landingGL(canvas); } catch (e) { console.warn("CIL: no 3D drawing", e); }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const unit = t => Math.max(0, Math.min(1, t)), lerp = (a, b, t) => a + (b - a) * t, lerpC = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const ease = t => t * t * t * (t * (t * 6 - 15) + 10), out = t => 1 - Math.pow(1 - t, 3);
  const nf = n => n.toLocaleString("en");
  const noise = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const ord = n => n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th");

  // colours come from the page's tokens, so light and dark stay in step
  let PINK, GOLD, DUSK, IVORY, DEEP, HAZE, TURF, TURF_LIT, SAND;
  function colours() {
    const css = getComputedStyle(document.documentElement);
    const rgb = name => { const h = css.getPropertyValue(`--gl-${name}`).trim(); return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
    PINK = rgb("ball"); GOLD = rgb("gold"); DUSK = rgb("dim"); IVORY = rgb("ivory"); DEEP = rgb("sky"); HAZE = rgb("haze");
    TURF = rgb("turf"); TURF_LIT = rgb("turf-lit"); SAND = rgb("sand");
  }
  colours();

  // ── the sixes ─────────────────────────────────────────────────────────────
  const R = 0.34, TOWER_X = 34, OVER_GAP = 2.05;                                          // a ball is drawn ten times life size, or it could not be seen
  let data = null, balls = [], forms = [], labels = [], who = [];
  const overY = o => (9.5 - o) * OVER_GAP;                                                // over 1 on the left as the camera looks down the pitch
  // the k-th ball of a tower with `ring` balls to a layer, each layer turned into the gaps of the one below
  const tower = (k, r, ring) => { const layer = Math.floor(k / ring), ang = (k % ring + (layer % 2) * 0.5) * 2 * Math.PI / ring, rad = r / Math.sin(Math.PI / ring); return [Math.cos(ang) * rad, Math.sin(ang) * rad, r + layer * r * (ring > 3 ? 1.74 : 1.66)]; };
  const topOf = (n, r, ring) => (Math.ceil(n / ring) - 1) * r * (ring > 3 ? 1.74 : 1.66) + r * 2;
  const playerUrl = id => `dashboard/index.html#c=${encodeURIComponent(data.cohort)}&p=${encodeURIComponent(id)}`;
  const form = () => ({ p: balls.map(b => [b.x, b.y, b.z]), r: balls.map(() => R), c: balls.map(() => PINK), a: balls.map(() => 1), order: balls.map((_, i) => noise(i)), labels: [], who: null });

  function compose() {
    const P = data.players, mine = P.map(() => []); balls.forEach((b, i) => mine[b.who].push(i));
    const [A, B] = [0, 1].map(k => ({ k, id: P[k][0], name: P[k][1], team: data.teams[P[k][2]] || "", line: P[k], mine: mine[k] }));
    const dim = f => balls.forEach((_, i) => { f.c[i] = DUSK; f.r[i] = R * 0.9; });
    forms = [form()];
    // the opening: the over numbers under the stacks
    const perOver = Array(20).fill(0); balls.forEach(b => perOver[b.over]++);
    const peak = perOver.indexOf(Math.max(...perOver));
    [0, 5, 10, 15, 19].forEach(o => forms[0].labels.push({ at: [TOWER_X - 1.8, overY(o), 0], text: `${o + 1}`, under: true, minor: true }));
    forms[0].labels.push({ at: [TOWER_X, overY(peak), topOf(perOver[peak], R, 4) + 0.5], text: `<b>${nf(perOver[peak])}</b>in the ${ord(peak + 1)} over`, stack: true, final: true });
    forms[0].labels.push({ at: [TOWER_X - 1.8, overY(-1.6), 0], text: "over", under: true, minor: true });

    // Player pages: the season's biggest hitter stays lit
    const solo = form(); dim(solo); A.mine.forEach((i, n) => { solo.c[i] = GOLD; solo.r[i] = R * 1.12; solo.order[i] = n / A.mine.length * 0.4; });
    forms.push(solo);

    // Compare: two players' sixes leave their overs and stack up beside each other
    const duo = form(), r2 = 0.62, at = [[TOWER_X - 4, 3.2], [TOWER_X - 4, -3.2]]; dim(duo);
    balls.forEach((_, i) => { duo.a[i] = 0.55; duo.r[i] = R * 0.8; });
    [A, B].forEach((p, s) => {
      p.mine.forEach((i, n) => { const t = tower(n, r2, 4); duo.p[i] = [at[s][0] + t[0], at[s][1] + t[1], t[2]]; duo.r[i] = r2; duo.a[i] = 1; duo.c[i] = s ? IVORY : GOLD; duo.order[i] = n / p.mine.length; });
      duo.labels.push({ at: [at[s][0], at[s][1], topOf(p.mine.length, r2, 4) + 0.7], text: `<b>${p.mine.length}</b>${esc(p.name)}`, big: true });
    });
    forms.push(duo);

    // Teams: every six of the season, one column a team
    const byTeam = new Map(); balls.forEach((b, i) => { (byTeam.get(b.team) || byTeam.set(b.team, []).get(b.team)).push(i); });
    const ranked = [...byTeam].sort((x, y) => y[1].length - x[1].length), n = ranked.length, all = form(), r3 = 0.42 * Math.min(1, 12 / n), gap = 40 / n;
    ranked.forEach(([team, list], c) => {
      const off = (c - (n - 1) / 2) * gap, cx = TOWER_X - 6 - off * off / 70, cy = -off;
      list.forEach((i, k) => { const t = tower(k, r3, 6); all.p[i] = [cx + t[0], cy + t[1], t[2]]; all.r[i] = r3; all.c[i] = c ? PINK : GOLD; all.order[i] = 0.7 * k / list.length + 0.3 * c / n; });
      all.labels.push({ at: [cx, cy, topOf(list.length, r3, 6) + 0.5], text: c === 0 || c === n - 1 ? `<b>${list.length}</b><span${c ? ' class="wide-only"' : ''}>${esc(data.teams[team])}</span>` : `<b>${list.length}</b>`, minor: c > 0 && c < n - 1, stack: true });
    });
    forms.push(all);

    // Records: the same sixes as a ranking, one row a player, lying on the outfield
    const rank = form(); balls.forEach((_, i) => { rank.a[i] = 0; rank.p[i] = [balls[i].x, balls[i].y, -0.6]; rank.r[i] = 0.2; });
    const rows = [0, 1, 2, 3, 4, 5, 6, 7].filter(k => P[k]).map(k => ({ k, name: P[k][1], mine: mine[k] })), longest = rows[0].mine.length, r5 = Math.min(0.42, 13 / longest), left = 5;
    rows.forEach((p, row) => {
      const x = TOWER_X - 2 - row * 2.6; p.mine.forEach((i, k) => { rank.a[i] = 1; rank.p[i] = [x, left - (k + 0.5) * r5 * 2, r5]; rank.r[i] = r5; rank.c[i] = row ? IVORY : GOLD; rank.order[i] = k / longest * 0.8 + row * 0.025; });
      rank.labels.push({ at: [x, left - p.mine.length * r5 * 2 - 1.0, r5], text: `${esc(p.name)} <b>${p.mine.length}</b>`, side: true });
    });
    forms.push(rank);

    // what the captions say, worked out from the same file
    const say = (k, html) => { const el = document.querySelector(`[data-say="${k}"]`); if (el) el.innerHTML = html; };
    const link = p => `<a href="${esc(playerUrl(p.id))}" target="_blank" rel="noopener">${esc(p.name)}</a>`;
    const sr = l => l[5] ? (100 * l[4] / l[5]).toFixed(1) : "-", avg = l => l[8] ? (l[4] / l[8]).toFixed(1) : `${l[4]}*`;
    const comp = `${esc(data.label)} ${data.season}`;
    say("player", `The gold balls are the ${A.mine.length} sixes ${link(A)} hit in the ${comp}, more than anyone else: ${nf(A.line[4])} runs off ${nf(A.line[5])} balls, a strike rate of ${sr(A.line)}.`);
    say("compare", `${link(A)} and ${link(B)}, the two biggest hitters of the ${comp}:`);
    say("duel", [["Runs", 4], ["Balls", 5], ["Strike rate", "sr"], ["Average", "avg"], ["Fours", 6], ["Sixes", 7]].map(([l, c]) => {
      const v = p => c === "sr" ? sr(p.line) : c === "avg" ? avg(p.line) : nf(p.line[c]);
      return `<div><dt>${l}</dt><dd>${v(A)}</dd><dd>${v(B)}</dd></div>`;
    }).join(""));
    const lead = ranked[0][1].length - (ranked[1] ? ranked[1][1].length : 0);
    say("team", `One column a team, one ball a six. ${esc(data.teams[ranked[0][0]])} hit ${ranked[0][1].length}, ${lead ? `${lead} more than` : "level with"} ${esc(data.teams[ranked[1][0]])}.`);
    say("rank", `Sixes in the ${comp}, one ball each. ${esc(A.name)} finished on ${A.mine.length}, ${A.mine.length > B.mine.length ? `${A.mine.length - B.mine.length} ahead of` : "level with"} ${esc(B.name)}.`);
    say("over", `The stacks are the ${nf(balls.length)} sixes of the ${comp}, by the over they were hit in. The ${ord(peak + 1)} over had the most, ${nf(perOver[peak])}.`);
    makeLabels();
  }

  // ── the opening replay: where a ball is at a given point of the season ───
  const BAT = [-8.6, 0.3, 1.1], FLY = 1.25, BACK = 0.8;                                    // seconds in the air
  let clock = 0, playing = false, secPerMatch = 0.5;
  function flight(b, t) {                                                                 // t: 0 off the bat, 1 on its stack
    const k = t * (1 - 0.18 * (t - 1)), z = lerp(BAT[2], b.z, k) + 4 * b.lift * k * (1 - k);
    return [lerp(BAT[0], b.x, k), lerp(BAT[1], b.y, k) + Math.sin(Math.PI * t) * b.curl, z];
  }
  function live(b, o) {
    const s = (clock - b.at) * secPerMatch; o.a = 1; o.r = R; o.fly = false; o.roll = 0;
    if (s < 0) { o.x = b.x; o.y = b.y; o.z = b.z; o.a = 0; return; }
    if (s < FLY) { const p = flight(b, s / FLY); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.fly = true; o.t = s / FLY; o.roll = s * 18; return; }
    const g = s - FLY, settle = out(unit(g / 0.25));                                       // lands and settles into its place on the stack
    o.x = b.x; o.y = b.y; o.z = b.z + (1 - settle) * 0.25 * Math.sin(g * 20) ; o.roll = FLY * 18 + g * 2;
  }

  // the stumps at both ends, and the bails
  const STUMPS = (() => {
    const out = [];
    for (const x of [-10.06, 10.06]) {
      for (const y of [-0.11, 0, 0.11]) out.push([[x, y, 0], [x, y, 0.71], 0.035]);
      out.push([[x, -0.12, 0.72], [x, -0.005, 0.72], 0.02], [[x, 0.005, 0.72], [x, 0.12, 0.72], 0.02]);
    }
    return out;
  })();

  // ── the camera ────────────────────────────────────────────────────────────
  // where it looks, from which side (az), how high (el), and how much of the world must fit (w by h metres)
  const KEYS = [
    { t: [TOWER_X - 5, 0, 5.5], az: 0.06, el: 0.13, w: 50, h: 19, pool: [TOWER_X - 6, 0, 40], lines: 1, blur: 0.5, spin: 0.10, tall: { w: 46, drop: -0.04 } },
    { t: [TOWER_X, -1, 5.5], az: -0.1, el: 0.2, w: 44, h: 20, side: 0.04, pool: [TOWER_X, 0, 34], lines: 0.7, blur: 0.4, spin: 0.16, tall: { w: 42 } },
    { t: [TOWER_X - 4, 0, 11.5], az: 0.14, el: 0.12, w: 22, h: 29, pool: [TOWER_X - 4, 0, 26], lines: 0.4, blur: 1.4, spin: 0.38 },
    { t: [TOWER_X - 9, 0, 11], az: -0.08, el: 0.14, w: 48, h: 28, side: 0.06, pool: [TOWER_X - 8, 0, 42], lines: 0.3, blur: 0.9, spin: -0.3, tall: { w: 60, drop: 0.12 } },
    { t: [TOWER_X - 11, -10, 0], az: -0.04, el: 0.78, w: 40, h: 24, side: 0.06, pool: [TOWER_X - 10, -8, 34], lines: 0.2, blur: 0.6, spin: -0.12, tall: { t: [TOWER_X - 11, -14, 0], el: 1.05, w: 58, drop: 0.12 } },
  ];
  const LAST = KEYS.length - 1, hold = u => ease(unit((u - 0.16) / 0.68));                // rest, travel, rest
  let W = 0, H = 0, tall = false, cam = null, pointer = [0, 0], sway = [0, 0], began = 0;
  function aim(s, now) {
    const i = Math.min(LAST - 1, Math.floor(s)), u = s - i, on = n => tall ? { ...KEYS[n], ...KEYS[n].tall } : KEYS[n], A = on(i), Z = on(i + 1), t = hold(u), k = {};
    for (const n in { side: 0, drop: 0, ...A }) if (n !== "tall") k[n] = Array.isArray(A[n]) ? lerpC(A[n], Z[n], t) : lerp(A[n] || 0, Z[n] || 0, t);
    const near = Math.round(s), drift = (s - near) * KEYS[near].spin * (1 - 2 * Math.abs(s - near)) * 2;                  // the shot never quite stops while the page moves
    const start = calm.matches ? 1 : out(unit((now - began) / 2600)), opening = 1 - unit(s), idle = calm.matches || !playing ? 0 : 1;
    const az = k.az + drift + sway[0] * 0.05 + idle * Math.sin(now / 9000) * 0.035 + (1 - start) * 0.5 * opening;
    const el = Math.max(0.05, k.el + sway[1] * 0.02 + idle * Math.sin(now / 7300) * 0.008 + (1 - start) * 0.3 * opening);
    const f = Math.min(W * 1.5, H * 1.55), far = unit(s), room = tall ? [W * 0.96, H * 0.50] : [W * lerp(0.6, 0.66, far), H * 0.74];
    const dist = f * Math.max(k.w / room[0] * (tall ? 0.92 : 1), k.h / room[1]) * (1 + (1 - start) * 0.25 * opening + Math.sin(Math.PI * u) * 0.10);
    const ce = Math.cos(el), fwd = [Math.cos(az) * ce, Math.sin(az) * ce, -Math.sin(el)], eye = k.t.map((v, n) => v - fwd[n] * dist); eye[2] = Math.max(0.7, eye[2]);
    const right = [Math.sin(az), -Math.cos(az), 0], up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
    const shift = tall ? [0, 0.41 - k.drop] : [lerp(0.28, 0.27, far) + k.side, lerp(-0.26, 0.0, far)];
    cam = { eye, fwd, right, up, f, w: W, h: H, shift, deep: DEEP, haze: HAZE, turf: TURF, turfLit: TURF_LIT, sand: SAND, pool: k.pool, lines: k.lines, focus: dist, aperture: k.blur * 0.42 * (1 + 0.8 * Math.sin(Math.PI * u)) };
  }
  const project = p => {
    const d = [p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]], dot = v => d[0] * v[0] + d[1] * v[1] + d[2] * v[2], z = dot(cam.fwd); if (z < 1) return null;
    return [W * (0.5 + cam.shift[0] / 2) + dot(cam.right) * cam.f / z, H * (0.5 - cam.shift[1] / 2) - dot(cam.up) * cam.f / z, z, cam.f / z];
  };

  // ── one frame ─────────────────────────────────────────────────────────────
  const CAP = 2200, CORDS = 2400, list = [], o = { x: 0, y: 0, z: 0, r: 0, a: 0 }; let bd = null, cd = null;
  let s = 0, want = 0, last = 0, raf = 0, dpr = 1, slow = 0, hot = -1, onScreen = true;
  function draw() {
    const B = gl.BALL_STRIDE, C = gl.CORD_STRIDE, i = Math.min(forms.length - 2, Math.floor(s)), u = s - i, A = forms[i], Z = forms[i + 1], span = unit((u - 0.12) / 0.76); let cords = 0; list.length = 0;
    const cord = (a, b, c, alpha, thick) => { if (cords < CORDS) cd.set([a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], alpha, thick], cords++ * C); };
    for (let n = 0; n < balls.length; n++) {
      const b = balls[n], t = ease(unit((span - Z.order[n] * 0.52) / 0.48)), q = b.now;
      let from = A.p[n], fr = A.r[n], fa = A.a[n], roll = 0; q.fly = false;
      if (i === 0) { live(b, o); from = [o.x, o.y, o.z]; fr = o.r; fa = o.a * A.a[n]; roll = o.roll; q.fly = o.fly && t < 0.02; q.t = o.t; }
      const to = Z.p[n], gap = Math.hypot(to[0] - from[0], to[1] - from[1]), arc = Math.sin(Math.PI * t), side = (b.seed - 0.5) * gap * 0.34 * arc;
      q.x = lerp(from[0], to[0], t) + side * 0.5; q.y = lerp(from[1], to[1], t) + side; q.z = lerp(from[2], to[2], t) + (gap > 0.6 ? arc * Math.min(9, gap * (0.12 + 0.2 * b.seed)) : 0);
      q.r = lerp(fr, Z.r[n], t); q.a = lerp(fa, Z.a[n], t); q.c = t <= 0 ? A.c[n] : t >= 1 ? Z.c[n] : lerpC(A.c[n], Z.c[n], t); q.roll = b.seed * 40 + roll + t * gap * 0.35;
      if (i === 0 && fa < 0.01 && t <= 0) continue;                                       // not hit yet
      if (q.a < 0.01 || q.r < 0.03) continue;
      q.d = (q.x - cam.eye[0]) * cam.fwd[0] + (q.y - cam.eye[1]) * cam.fwd[1] + (q.z - cam.eye[2]) * cam.fwd[2]; list.push(q);
      // a six in the air leaves a thin, fading line behind it
      if (q.fly) for (let m = 0; m < 10; m++) { const t1 = q.t - m * 0.03, t0 = t1 - 0.03; if (t0 < 0) break; cord(flight(b, t0), flight(b, t1), PINK, 0.55 * (1 - m / 10), 0.09 * (1 - m / 11)); }
    }
    if (hot >= 0 && balls[hot] && s < 0.5) { const b = balls[hot]; for (let m = 0; m < 24; m++) cord(flight(b, m / 24), flight(b, (m + 1) / 24), GOLD, 0.9, 0.09); }
    for (const [a, b, th] of STUMPS) cord(a, b, IVORY, 1, th);
    list.sort((a, b) => b.d - a.d); const count = Math.min(CAP, list.length);
    for (let n = 0; n < count; n++) { const q = list[n]; bd.set([q.x, q.y, q.z, q.r, q.c[0], q.c[1], q.c[2], q.a, q.ax[0], q.ax[1], q.ax[2], q.roll], n * B); }
    gl.draw(cam, bd, count, cd, cords);
  }

  // ── words over the picture ────────────────────────────────────────────────
  const copies = [...stage.querySelectorAll(".shot")], layer = $("land-labels"), bar = $("land-bar");
  function makeLabels() {
    layer.innerHTML = ""; labels = [];
    forms.forEach((f, k) => f.labels.forEach(l => { const el = document.createElement("span"); el.className = `land-label${["big", "side", "minor", "stack", "under"].filter(c => l[c]).map(c => ` ${c}`).join("")}`; el.innerHTML = l.text; layer.append(el); labels.push({ ...l, el, k }); }));
  }
  function words() {
    const done = clock >= data.matches;
    labels.forEach(l => {
      const show = unit(1 - Math.max(0, Math.abs(s - l.k) - 0.10) / 0.12) * (l.final && !done ? 0 : 1), q = show > 0.01 ? project(l.at) : null;
      l.el.style.opacity = q ? show.toFixed(3) : 0; l.el.style.visibility = q ? "visible" : "hidden";
      if (q) l.el.style.transform = `translate(${q[0].toFixed(1)}px,${(q[1] + (1 - show) * 8).toFixed(1)}px)`;
    });
    copies.forEach((el, k) => {                                                            // hidden ones stay in the tab order: focusing one brings its shot up
      const d = s - k, past = Math.max(0, Math.abs(d) - 0.17), show = unit(1 - past / 0.17); el.style.opacity = show.toFixed(3);
      el.style.transform = `translate3d(0,${(-Math.sign(d) * past * 240).toFixed(1)}px,0)`; el.style.pointerEvents = show > 0.5 ? "" : "none";
    });
    stage.style.setProperty("--far", unit(s * 2 - 0.4).toFixed(3));
    const b = unit(1 - s * 4); bar.style.opacity = b; bar.style.visibility = b ? "" : "hidden";
  }
  const unstyle = () => [...copies, bar].forEach(el => el.removeAttribute("style"));

  // ── time: the replay, the smoothed scroll, and when to stop drawing ───────
  const countEl = $("land-count"), matchEl = $("land-match"), playBtn = $("land-play"), range = $("land-range");
  function setClock(m) {
    clock = m; const shown = balls.reduce((n, b) => n + (b.at + FLY / secPerMatch <= clock ? 1 : 0), 0), now = Math.min(data.matches, Math.max(1, Math.ceil(clock)));
    const text = `${now}`, n = nf(shown);
    if (matchEl.textContent !== text) matchEl.textContent = text;
    if (countEl.textContent !== n) countEl.textContent = n;
    range.value = Math.min(clock, data.matches); range.setAttribute("aria-valuetext", `match ${now} of ${data.matches}, ${shown} sixes`); range.style.setProperty("--done", `${100 * Math.min(1, clock / data.matches)}%`);
  }
  function play(on) {
    if (on && clock >= data.matches) setClock(0); playing = on; hover(-1); bar.classList.toggle("on", on);
    playBtn.setAttribute("aria-label", on ? "Pause the replay" : clock < data.matches ? "Resume the replay" : "Replay the season"); kick();
  }
  function tick(t) {
    raf = 0; const dt = Math.min(0.05, (t - last) / 1000 || 0.016), smooth = t - last < 200; last = t; if (!began) began = t;
    if (calm.matches) s = Math.round(want); else { s += (want - s) * (1 - Math.exp(-dt * 7)); if (Math.abs(want - s) < 0.0004) s = want; }
    const lean = calm.matches ? [0, 0] : pointer; for (const n of [0, 1]) sway[n] += (lean[n] - sway[n]) * (1 - Math.exp(-dt * 3));
    if (playing && s < 0.9) { const next = clock + dt / secPerMatch; setClock(Math.min(next, data.matches + FLY / secPerMatch + 0.5)); if (next >= data.matches + FLY / secPerMatch + 0.5) play(false); }
    if (pinned && forms.length && W) { aim(s, t); draw(); words(); }
    // a machine that cannot keep up gets fewer pixels rather than fewer frames
    if (smooth) slow = lerp(slow, dt > 0.024 ? 1 : 0, 0.03); if (slow > 0.55 && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.8); slow = 0; fit(); }
    if (playing || s !== want || Math.hypot(sway[0] - lean[0], sway[1] - lean[1]) > 0.004 || t - began < 2700) kick();
  }
  function kick() { if (!raf && onScreen && pinned && data) raf = requestAnimationFrame(tick); }

  // ── size and scroll ───────────────────────────────────────────────────────
  const STEP = 1.25;                                                                      // screens of scrolling from one form to the next
  let pinned = false;
  function fit() { W = stage.clientWidth; H = stage.clientHeight; const w = Math.round(W * dpr), h = Math.round(H * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
  function layout() {
    land.style.setProperty("--bar", `${document.querySelector(".nav")?.offsetHeight || 64}px`); land.style.setProperty("--run", 1 + LAST * STEP + 0.35);
    pinned = !!gl && innerHeight >= 480; land.classList.toggle("flow", !pinned); tall = innerWidth <= 820;
    dpr = Math.min(tall ? 2 : 1.75, devicePixelRatio || 1); if (pinned) { fit(); measure(); } else unstyle();
  }
  function measure() {
    if (!pinned) return;
    want = Math.max(0, Math.min(LAST, stage.offsetTop / (stage.clientHeight * STEP))); onScreen = stage.getBoundingClientRect().bottom > 0; kick();
  }
  addEventListener("scroll", measure, { passive: true });
  let wait = 0; addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(layout, 60); });
  calm.addEventListener("change", () => { layout(); play(!calm.matches); });
  new MutationObserver(() => { colours(); if (data) { compose(); kick(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  if (gl) {
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); cancelAnimationFrame(raf); raf = 1; });
    canvas.addEventListener("webglcontextrestored", () => { gl.rebuild(); raf = 0; kick(); });
  }
  stage.addEventListener("focusin", e => {
    const k = copies.findIndex(c => c.contains(e.target)); if (!pinned || k < 0 || !e.target.matches(":focus-visible") || Math.round(want) === k) return;
    scrollTo({ top: land.getBoundingClientRect().top + scrollY - stage.getBoundingClientRect().top + k * STEP * stage.clientHeight, behavior: "instant" });
  });

  // ── pointing at a ball ────────────────────────────────────────────────────
  const tip = $("land-tip"); let picked = -1;
  function nearest(x, y, reach) {
    let best = -1, deep = 1e9; const k = Math.round(s); if (Math.abs(s - k) > 0.12) return -1;
    balls.forEach((b, n) => { const q = b.now; if (q.a < 0.5 || q.fly) return; const p = project([q.x, q.y, q.z]); if (!p) return; const rad = Math.max(reach, q.r * p[3] + 2); if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < rad * rad && p[2] < deep) { deep = p[2]; best = n; } });
    return best;
  }
  function hover(n, say) {
    if (n === hot && !say) return; hot = n; canvas.style.cursor = n >= 0 ? "pointer" : ""; if (n < 0 || !cam) { tip.hidden = true; kick(); return; }
    const b = balls[n], p = who[b.who], q = project([b.now.x, b.now.y, b.now.z]);
    tip.innerHTML = `<a href="${esc(playerUrl(p[0]))}" target="_blank" rel="noopener">${esc(p[1])}</a><span>${esc(data.teams[b.team])}</span><span>${ord(b.over + 1)} over, match ${b.match + 1} of ${data.matches}</span>`;
    tip.hidden = false; const r = tip.getBoundingClientRect(), x = q ? q[0] : W / 2, y = q ? q[1] : H / 2;
    tip.style.transform = `translate(${Math.round(Math.max(8, Math.min(W - r.width - 8, x + 18 + r.width > W ? x - 18 - r.width : x + 18)))}px,${Math.round(Math.max(8, Math.min(H - r.height - 8, y - r.height / 2)))}px)`;
    if (say) $("land-status").textContent = tip.innerText.replace(/\n+/g, ", "); kick();
  }
  const spot = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const open = () => { const a = tip.querySelector("a"); if (a) window.open(a.href, "_blank", "noopener"); };
  stage.addEventListener("pointermove", e => {
    if (e.pointerType === "touch" || !cam) return; const [x, y] = spot(e); pointer = [x / W * 2 - 1, y / H * 2 - 1];
    if (e.target === canvas) hover(nearest(x, y, 6)); kick();
  });
  stage.addEventListener("pointerleave", () => { pointer = [0, 0]; hover(-1); kick(); });
  canvas.addEventListener("click", e => { if (!cam || !balls.length) return; const n = nearest(...spot(e), e.pointerType === "touch" ? 22 : 6); if (n >= 0 && n === hot && e.pointerType !== "touch") open(); else hover(n, n >= 0); });
  canvas.addEventListener("keydown", e => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!balls.length) return;
    if (step) { e.preventDefault(); if (playing) play(false); picked = (picked + step + balls.length) % balls.length; hover(picked, true); } else if (e.key === "Enter" && hot >= 0) open(); else if (e.key === "Escape") hover(-1);
  });
  playBtn.addEventListener("click", () => play(!playing));
  range.addEventListener("input", () => { if (playing) play(false); setClock(+range.value); hover(-1); kick(); });

  // ── data ──────────────────────────────────────────────────────────────────
  function take(d) {
    data = d; who = d.players; range.max = d.matches; secPerMatch = Math.max(0.3, Math.min(0.7, 36 / d.matches));
    $("land-season").textContent = `The ${d.season} season, ${d.matches} matches`;
    const per = Array(20).fill(0), firstOf = Array(d.matches).fill(0);
    balls = d.sixes.map((x, i) => {
      const [m, over, p, team] = x, k = per[over]++, t = tower(k, R, 4), ang = noise(i + 7) * 6.28, z = noise(i + 3) * 2 - 1, flat = Math.sqrt(1 - z * z);
      const at = m + (over + noise(i + 11)) / 21;
      const bx = TOWER_X + t[0], by = overY(over) + t[1], bz = t[2], far = Math.hypot(bx - BAT[0], by - BAT[1]);
      return { x: bx, y: by, z: bz, over, match: m, at, who: p, team, seed: noise(i + 19), lift: 3 + far * 0.1 + noise(i + 5) * 3, curl: (noise(i + 31) - 0.5) * far * 0.12,
        now: { x: bx, y: by, z: bz, r: R, a: 1, c: PINK, roll: 0, ax: [Math.cos(ang) * flat, Math.sin(ang) * flat, z] } };
    });
    if (gl) { bd = new Float32Array(CAP * gl.BALL_STRIDE); cd = new Float32Array(CORDS * gl.CORD_STRIDE); }
    compose(); picked = -1; setClock(0); playBtn.disabled = range.disabled = false; began = 0; land.classList.add("ready"); play(!calm.matches);
    if (calm.matches) setClock(d.matches + 10);
  }
  const select = $("land-league"), status = $("land-status");
  window.CIL_LAND = window.CIL_LAND || {};
  function load(key) {
    select.value = key;
    if (window.CIL_LAND[key]) { take(window.CIL_LAND[key]); status.textContent = ""; return; }
    status.textContent = "Loading the sixes…";
    const sc = document.createElement("script"); sc.src = `dashboard/landing/${key}.js`;
    sc.onload = () => { if (select.value === key && window.CIL_LAND[key]) { take(window.CIL_LAND[key]); status.textContent = ""; } };
    sc.onerror = () => { status.innerHTML = 'The sixes did not load. <button class="btn-text" type="button">Try again</button>'; status.querySelector("button").onclick = () => load(key); };
    document.head.append(sc);
  }
  select.addEventListener("change", () => { const u = new URL(location.href); u.searchParams.set("c", select.value); history.replaceState(null, "", u); load(select.value); });

  layout();
  const asked = new URLSearchParams(location.search).get("c");
  load([...select.options].some(x => x.value === asked) ? asked : "ipl");
})();
