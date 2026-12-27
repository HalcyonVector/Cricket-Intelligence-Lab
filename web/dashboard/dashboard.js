const IDX = window.CIL_INDEX || { cohorts: [] };
/* Live API base. Unset (local / Render) = same origin. On GitHub Pages, config.js sets it to the
   Render URL, or to '' when there is no live server, which hides photo lookups and shows a note. */
const API_BASE = (typeof window.CIL_API === "string" ? window.CIL_API : "").replace(/\/$/, "");
const HAS_API =
  location.protocol.indexOf("http") === 0 &&
  !(typeof window.CIL_API === "string" && !window.CIL_API);
const COH = {}; // lazily loaded cohort bundles, keyed by cohort key
/* Outlier flags need an established sample (3x the rate qualifier), else associate tail-enders
   on 60 balls fill the list. Mirrors FLAG_SAMPLE_MULT in pipeline.py; harmless on new bundles. */
function _gateOutliers(d) {
  const m = d.meta || {},
    gate = (grp, pool, min) =>
      Object.values(grp || {}).forEach((o) =>
        (o.points || []).forEach((p) => {
          if (p.flag && ((pool[p.pid] || {}).balls || 0) < 3 * (min || 0)) p.flag = false;
        }),
      );
  gate(d.outliers, d.players || {}, m.rate_min_bat);
  gate(d.bowl_outliers, d.bowlers || {}, m.rate_min_bowl);
}
/* The build stores record rows and outlier points as arrays without names (smaller files);
   rebuild the full objects here so every view sees the same shape as before. */
function _expandCohort(d) {
  if (!d || !d.compact) return;
  const P = d.players || {},
    B = d.bowlers || {},
    nm = (pid) => (P[pid] || B[pid] || {}).name || pid;
  for (const k in d.records || {})
    d.records[k] = d.records[k].map((r) =>
      Array.isArray(r) ? { pid: r[0], name: nm(r[0]), value: r[1] } : r,
    );
  for (const grp of ["outliers", "bowl_outliers"])
    for (const k in d[grp] || {}) {
      const o = d[grp][k];
      o.points = (o.points || []).map((p) =>
        Array.isArray(p)
          ? { pid: p[0], name: nm(p[0]), x: p[1], y: p[2], z: p[3], flag: !!p[4] }
          : p,
      );
    }
  delete d.compact;
}
window.__cohortLoaded = (k, d) => {
  _expandCohort(d);
  _gateOutliers(d);
  COH[k] = d;
};
/* The core bundle carries only what the Overview reads; cohorts/r/<key>.js has the rest of each
   player's fields and the bowling outliers. It is merged in place before any other view draws,
   and fetched in the background once the Overview has painted. Bundles without "rest" are whole. */
const REST = {};
window.__restLoaded = (k, r) => {
  const c = COH[k];
  if (!c) return;
  ["players", "bowlers"].forEach((g) => {
    const src = r[g] || {},
      dst = c[g] || {};
    for (const id in src) if (dst[id]) Object.assign(dst[id], src[id]);
  });
  if (r.bowl_outliers || r.outliers) {
    if (r.bowl_outliers) c.bowl_outliers = r.bowl_outliers;
    if (r.outliers) c.outliers = Object.assign(c.outliers || {}, r.outliers);
    c.compact = 1;
    _expandCohort(c);
    _gateOutliers(c);
  }
  for (const b in _boardCache) if (b.startsWith(k + "|")) delete _boardCache[b]; // boards ranked before the merge
  delete c.rest;
  const x = typeof _X !== "undefined" && _X[k];
  if (x) x._flt = null;
};
const needRest = (k) => !!(COH[k] && COH[k].rest && REST[k] !== true);
function ensureRest(key, cb) {
  if (!needRest(key)) return cb();
  if (Array.isArray(REST[key])) {
    REST[key].push(cb);
    return;
  }
  const q = (REST[key] = [cb]),
    s = document.createElement("script");
  s.src = "cohorts/r/" + encodeURIComponent(key) + ".js";
  const done = () => {
    REST[key] = true;
    const c = COH[key];
    if (c) delete c.rest;
    q.forEach((f) => f());
  };
  s.onload = done;
  s.onerror = done;
  document.head.appendChild(s);
}

const ARCH_COLOR = {
  Anchor: "#E8A93A",
  Accumulator: "#E86CA0",
  Aggressor: "#9B86E0",
  Finisher: "#4FA3C7",
  Rotator: "#9A8CA6",
};
const CRED_NOTE =
  "Rate-stat boards rank by the value shown. A format-aware minimum-ball qualifier (noted above) is applied first, so two-ball wonders are excluded while the order matches the displayed number.";
const HOME_NOTE =
  "Boards here rank by a confidence-adjusted score: a player with fewer balls in a given situation is pulled toward the field average. Trending research shows that score next to the raw value. Trait cards and the full lists show the raw value, so their order can differ from it. Rate stats also need a minimum number of balls to qualify.";
const SHRINK_TIP =
  "Ranked by a confidence-adjusted score, not the raw number shown. A player with fewer balls in this situation gets pulled toward the field average, so a small sample can rank below a bigger sample with a higher raw number - this keeps small-sample flukes from topping the list.";
const infoIcon = (t) =>
  `<span class="infoi" title="${esc(t)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><line x1="12" y1="11" x2="12" y2="16.5"/><circle cx="12" cy="7.7" r="0.6" fill="currentColor" stroke="none"/></svg></span>`;
const FMT_COLOR = { t20: "#9B86E0", odi: "#E8A93A", test: "#C9A978" };
const METRICS = [
  ["avg", "Average"],
  ["sr", "Strike Rate"],
  ["boundary_pct", "Boundary %"],
  ["dot_pct", "Dot %"],
  ["rps", "Runs/Scoring Shot"],
  ["boundary_dep", "Boundary Dependency %"],
  ["consistency", "Consistency"],
  ["conversion", "Conversion %"],
  ["runs", "Runs"],
  ["balls", "Balls Faced"],
  ["sixes", "Sixes"],
  ["fifties", "50s"],
  ["hundreds", "100s"],
  ["highest", "Highest"],
  ["innings", "Innings"],
  ["death_sr", "Death-overs SR"],
  ["strike_rot", "Strike Rotation %"],
  ["singles_pct", "Singles %"],
  ["accel_index", "Acceleration Index"],
  ["pressure_sr", "Pressure SR (chase)"],
  ["clutch_index", "Clutch Index"],
  ["win_sr_ratio", "Win-SR Ratio"],
  ["era_index", "Era-Adjusted Index"],
  ["collapse_resist", "Collapse Resistance"],
  ["partner_dep", "Partnership Dependence"],
];
function mval(p, k) {
  if (k === "death_sr") return p.phases && p.phases.death ? p.phases.death.sr : null;
  return p[k];
}

let state = { cohort: (IDX.cohorts[0] || {}).key, view: "home", player: null, bowler: null };
let _hashLock = false;
let _liveTimers = [];
function regTimer(id) {
  _liveTimers.push(id);
  return id;
}
function clearLiveTimers() {
  _liveTimers.forEach(clearInterval);
  _liveTimers = [];
}
function stateToHash() {
  const q = new URLSearchParams();
  if (state.cohort) q.set("c", state.cohort);
  if (state.view && state.view !== "home") q.set("v", state.view);
  if (state.player) q.set("p", state.player);
  if (state.bowler) q.set("b", state.bowler);
  if (state.netPlayer && state.view === "network") q.set("n", state.netPlayer);
  if (state.venue) q.set("vn", state.venue);
  if (state.team) q.set("tm", state.team);
  if (state.match) q.set("mt", state.match);
  if (state.since) q.set("since", state.since);
  if (state.fm) q.set("fm", "1");
  const h = "#" + q.toString();
  if (location.hash !== h) {
    _hashLock = true;
    location.hash = h;
  }
}
function hashToState() {
  const q = new URLSearchParams(location.hash.replace(/^#/, ""));
  const c = q.get("c");
  if (c && IDX.cohorts.some((x) => x.key === c)) state.cohort = c;
  state.view = q.get("v") || "home";
  state.player = q.get("p") || null;
  state.bowler = q.get("b") || null;
  state.netPlayer = q.get("n") || null;
  state.venue = q.get("vn") || null;
  state.team = q.get("tm") || null;
  state.match = q.get("mt") || null;
  state.since = +q.get("since") || 0;
  state.fm = q.get("fm") === "1";
}
const meta = (k) => IDX.cohorts.find((c) => c.key === k) || {};
/* "Full members only" swaps in <key>__fm: the same competition built from matches between full
   members only, so every board, chart and page changes together. Missing file -> normal data. */
const FM_MISSING = {};
function dataKey() {
  const k = state.cohort;
  return state.fm && meta(k).intl && !FM_MISSING[k] ? k + "__fm" : k;
}
const cur = () => COH[dataKey()];
/* Charts are drawn at phone width on phones, so their text doesn't shrink to nothing. */
const CW = (w) =>
  window.innerWidth < 640 ? Math.min(w, Math.max(340, Math.round(window.innerWidth * 1.05))) : w;
const $ = (h) => {
  const t = document.createElement("template");
  t.innerHTML = h.trim();
  return t.content.firstChild;
};
const esc = (s) =>
  String(s == null ? "" : s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const fmtN = (v) =>
  v == null
    ? "-"
    : typeof v === "number"
      ? Number.isInteger(v)
        ? v.toLocaleString()
        : v.toFixed(1)
      : v;
const tip = document.getElementById("tip");
const showTip = (h, x, y) => {
  tip.innerHTML = h;
  tip.style.display = "block";
  tip.style.left = x + 14 + "px";
  tip.style.top = y + 14 + "px";
};
const hideTip = () => (tip.style.display = "none");
function _isId(n) {
  return /^[0-9a-f]{6,}$/i.test((n || "").trim());
}
function initials(name) {
  return (
    (name || "?")
      .replace(/[^A-Za-z ]/g, "")
      .split(/\s+/)
      .filter(Boolean)
      .map((x) => x[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}
function _imgKeys(name) {
  const t = (name || "")
    .toLowerCase()
    .replace(/[^a-z ]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (!t.length) return [];
  return [t.join(""), t[t.length - 1] + "|" + t[0][0]];
}
/* Cricbuzz headshots load through /api/face, which drops Cricbuzz's logo (sent in place of a missing photo) so the initials show */
function faceURL(u) {
  const m = /^https:\/\/static\.cricbuzz\.com(\/a\/img\/v1\/i1\/c(\d+)\/[a-z0-9-]+\.jpg)/.exec(
    u || "",
  );
  if (!m) return u || "";
  if (m[2] === "182026" || m[2] === "582022") return "";
  return HAS_API ? API_BASE + "/api/face?u=" + encodeURIComponent(m[1]) : u;
}
function playerImg(name, metaName, pid) {
  return faceURL(_playerImg(name, metaName, pid));
}
function _playerImg(name, metaName, pid) {
  const M = window.CIL_PLAYERIMG || {},
    B = window.CIL_IMGBLOCK || {},
    BY = window.CIL_PLAYERIMG_BYID || {};
  if (pid != null && pid !== "") {
    const k = BY[pid];
    return k && M[k] ? M[k] : "";
  }
  for (const n of [metaName, name]) {
    if (!n) continue;
    const ks = _imgKeys(n);
    for (let i = 0; i < ks.length; i++) {
      if (i === 1 && B[ks[0]]) continue;
      if (M[ks[i]]) return M[ks[i]];
    }
  }
  return "";
}
function avatarHTML(name, url) {
  return `<div class="avatar">${url ? `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()"/>` : ""}<span class="avini">${esc(initials(name))}</span></div>`;
}
function archPill(a) {
  return a
    ? `<span class="arch" style="background:${ARCH_COLOR[a] || "#888"}22;color:${ARCH_COLOR[a] || "#aaa"}">${a}</span>`
    : '<span class="badge">unrated</span>';
}
function pctColor(p) {
  return p >= 66 ? "var(--pos)" : p <= 33 ? "var(--neg)" : "var(--accent2)";
}
function gLabel(m) {
  return m.gender === "female" ? "Women's" : m.gender === "male" ? "Men's" : "";
}
/* How to name the competition in a sentence: "Men's T20" for internationals, the league's own name otherwise. */
function _fmtName(f) {
  return f === "test" ? "Test" : (f || "").toUpperCase();
}
function compLabel(m) {
  return m.intl
    ? `${gLabel(m)} ${_fmtName(m.format)}`
    : m.label || `${gLabel(m)} ${_fmtName(m.format)}`;
}

function loadCohort(key, cb) {
  if (COH[key]) return cb(COH[key]);
  const s = document.createElement("script");
  s.src = "cohorts/" + encodeURIComponent(key) + ".js";
  s.onload = () => cb(COH[key] || null);
  s.onerror = () => cb(null);
  document.head.appendChild(s);
}
/* Profile-only fields (phase/context splits, matchups, similar players) live in cohorts/d/<key>.js.
   The Overview paints from the core bundle; this loads in the background and is merged in place.
   Older single-file bundles already carry these fields, so a missing detail file is fine. */
const DETAIL = {};
window.__detailLoaded = (key, d) => {
  const c = COH[key];
  if (!c) return;
  ["players", "bowlers"].forEach((g) => {
    const src = d[g] || {},
      dst = c[g] || {};
    for (const id in src) if (dst[id]) Object.assign(dst[id], src[id]);
  });
  const x = typeof _X !== "undefined" && _X[key];
  if (x) x._flt = null;
  if (_muStore[key]) {
    _muStore[key]._attached = null;
    _attachMatchups(key);
  }
};
/* A single profile needs only its own player's detail: cohorts/d/<key>/<shard>.js (1/16th of the
   file, by the first hex digit of the id). Older data without shards falls back to the whole file. */
const DSHARD = {};
const _shardOf = (pid) => {
  const c = String(pid || "0")[0].toLowerCase();
  return /[0-9a-f]/.test(c) ? c : "0";
};
window.__detailShard = (key, sh, d) => {
  window.__detailLoaded(key, d);
  (DSHARD[key] = DSHARD[key] || {})[sh] = true;
};
function ensureDetailShard(key, pid, cb) {
  const sh = _shardOf(pid),
    st = (DSHARD[key] = DSHARD[key] || {});
  if (st[sh] === true || DETAIL[key] === true) return cb();
  if (Array.isArray(st[sh])) {
    st[sh].push(cb);
    return;
  }
  const q = (st[sh] = [cb]),
    s = document.createElement("script");
  s.src = "cohorts/d/" + encodeURIComponent(key) + "/" + sh + ".js";
  s.onload = () => {
    if (st[sh] !== true) st[sh] = true;
    q.forEach((f) => f());
  };
  s.onerror = () => {
    st[sh] = undefined;
    ensureDetail(key, () => q.forEach((f) => f()));
  };
  document.head.appendChild(s);
}
function ensureDetail(key, cb) {
  const st = DETAIL[key];
  if (st === true) return cb();
  if (st) {
    st.push(cb);
    return;
  }
  const q = (DETAIL[key] = [cb]);
  const s = document.createElement("script");
  s.src = "cohorts/d/" + encodeURIComponent(key) + ".js";
  const done = () => {
    DETAIL[key] = true;
    q.forEach((f) => f());
  };
  s.onload = done;
  s.onerror = done;
  document.head.appendChild(s);
}
const _needsDetail = () =>
  ["compare", "network", "research", "bowlto"].includes(state.view) &&
  !state.player &&
  !state.bowler;
const _profileId = () => state.player || state.bowler || null;

function dropdown(items, value, onpick) {
  const el = document.createElement("div");
  el.className = "drop";
  const cur = items.find((x) => String(x.v) === String(value)) || items[0] || { label: "-" };
  el.innerHTML = `<button class="drop-btn" type="button"><span class="drop-cur">${esc(cur.label)}</span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m6 9 6 6 6-6"/></svg></button><div class="drop-menu" style="display:none"></div>`;
  const btn = el.querySelector(".drop-btn"),
    menu = el.querySelector(".drop-menu");
  let html = "",
    lastG = null;
  items.forEach((x) => {
    if (x.group && x.group !== lastG) {
      html += `<div class="drop-g">${esc(x.group)}</div>`;
      lastG = x.group;
    }
    html += `<div class="drop-o${String(x.v) === String(value) ? " on" : ""}" data-v="${esc(String(x.v))}">${esc(x.label)}</div>`;
  });
  menu.innerHTML = html;
  function close() {
    menu.style.display = "none";
    el.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
  }
  function open() {
    menu.style.display = "block";
    el.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
    const on = menu.querySelector(".drop-o.on");
    if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
  }
  btn.setAttribute("aria-haspopup", "listbox");
  btn.setAttribute("aria-expanded", "false");
  menu.setAttribute("role", "listbox");
  menu.querySelectorAll(".drop-o").forEach((o) => {
    o.setAttribute("role", "option");
    o.tabIndex = -1;
  });
  el.addEventListener("keydown", (e) => {
    const os = [...menu.querySelectorAll(".drop-o")],
      isOpen = menu.style.display === "block";
    if (e.key === "Escape" && isOpen) {
      close();
      btn.focus();
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) open();
      let i = os.indexOf(document.activeElement);
      if (i < 0) i = os.findIndex((o) => o.classList.contains("on"));
      i = Math.max(0, Math.min(os.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
      os[i].focus();
      return;
    }
    if (
      (e.key === "Enter" || e.key === " ") &&
      document.activeElement.classList.contains("drop-o")
    ) {
      e.preventDefault();
      document.activeElement.click();
      btn.focus();
    }
  });
  btn.onclick = (e) => {
    e.stopPropagation();
    menu.style.display === "block" ? close() : open();
  };
  menu.querySelectorAll(".drop-o").forEach(
    (o) =>
      (o.onclick = () => {
        close();
        el.setValue(o.dataset.v);
        onpick(o.dataset.v);
      }),
  );
  document.addEventListener("click", (e) => {
    if (!el.contains(e.target)) close();
  });
  el.setValue = (v) => {
    const c = items.find((x) => String(x.v) === String(v));
    if (c) el.querySelector(".drop-cur").textContent = c.label;
    menu
      .querySelectorAll(".drop-o")
      .forEach((o) => o.classList.toggle("on", o.dataset.v === String(v)));
  };
  return el;
}
function buildPaletteIndex() {
  const items = [];
  (window.MODES || []).forEach(([mode, subs]) =>
    subs.forEach(([v, lab]) => items.push({ t: "view", k: v, label: lab, sub: mode })),
  );
  items.push({ t: "view", k: "home", label: "Home", sub: "Discover" });
  IDX.cohorts.forEach((c) => items.push({ t: "cohort", k: c.key, label: c.label, sub: "Dataset" }));
  const C = COH[dataKey()];
  if (C && C.players)
    for (const id in C.players) {
      const pl = C.players[id];
      if (pl.name && !_isId(pl.name))
        items.push({
          t: "player",
          k: id,
          label: pl.name,
          sub: [pl.team, pl.archetype].filter(Boolean).join(" · ") || "Player",
        });
    }
  if (C && C.bowlers)
    for (const id in C.bowlers) {
      const bl = C.bowlers[id];
      if (bl.name && !_isId(bl.name))
        items.push({
          t: "bowler",
          k: id,
          label: bl.name,
          sub: bl.team ? `Bowler · ${bl.team}` : "Bowler",
        });
    }
  return items;
}
function setupPalette() {
  const ov = document.createElement("div");
  ov.className = "cmdk-ov";
  ov.innerHTML = `<div class="cmdk"><input type="text" placeholder="Jump to a player, dataset, or view…" spellcheck="false"/><div class="cmdk-list"></div><div class="cmdk-hint"><span><b>↑↓</b> navigate</span><span><b>↵</b> open</span><span><b>esc</b> close</span><span style="margin-left:auto">players from current dataset</span></div></div>`;
  document.body.appendChild(ov);
  const inp = ov.querySelector("input"),
    list = ov.querySelector(".cmdk-list");
  let items = [],
    filt = [],
    sel = 0;
  const scrollSel = () => {
    const sx = list.querySelector(".cmdk-item.sel");
    if (sx && sx.scrollIntoView) sx.scrollIntoView({ block: "nearest" });
  };
  function open() {
    items = buildPaletteIndex();
    inp.value = "";
    sel = 0;
    ov.classList.add("on");
    filter();
    setTimeout(() => inp.focus(), 0);
  }
  function close() {
    ov.classList.remove("on");
  }
  function filter() {
    const q = inp.value.toLowerCase().trim();
    filt = !q
      ? items.filter((i) => i.t !== "player").slice(0, 40)
      : items.filter((i) => i.label.toLowerCase().includes(q)).slice(0, 50);
    sel = 0;
    draw();
  }
  function draw() {
    list.innerHTML =
      filt
        .map(
          (i, n) =>
            `<div class="cmdk-item${n === sel ? " sel" : ""}" data-n="${n}"><span class="ci-l">${esc(i.label)}</span><span class="ci-t">${esc(i.sub || i.t)}</span></div>`,
        )
        .join("") || '<div class="cmdk-item"><span class="ci-l note">No matches</span></div>';
    list.querySelectorAll(".cmdk-item[data-n]").forEach((el) => {
      el.onmousemove = () => {
        sel = +el.dataset.n;
        mark();
      };
      el.onclick = () => activate(filt[+el.dataset.n]);
    });
    scrollSel();
  }
  function mark() {
    list.querySelectorAll(".cmdk-item").forEach((el, n) => el.classList.toggle("sel", n === sel));
  }
  function activate(it) {
    if (!it) return;
    close();
    if (it.t === "player") {
      state.player = it.k;
      state.bowler = null;
    } else if (it.t === "bowler") {
      state.bowler = it.k;
      state.player = null;
    } else if (it.t === "cohort") {
      state.cohort = it.k;
      state.player = null;
      state.bowler = null;
      state.venue = state.team = state.match = null;
    } else if (it.t === "view") {
      state.view = it.k;
      state.player = null;
      state.bowler = null;
      state.venue = state.team = state.match = null;
    }
    render();
  }
  inp.oninput = filter;
  ov.onclick = (e) => {
    if (e.target === ov) close();
  };
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      ov.classList.contains("on") ? close() : open();
      return;
    }
    if (!ov.classList.contains("on")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      sel = Math.min(sel + 1, filt.length - 1);
      mark();
      scrollSel();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      sel = Math.max(sel - 1, 0);
      mark();
      scrollSel();
    } else if (e.key === "Enter") {
      e.preventDefault();
      activate(filt[sel]);
    }
  });
}
function init() {
  if (!IDX.cohorts.length) {
    document.getElementById("app").innerHTML =
      '<div class="cov" style="margin-top:30px">No data found. Run <b>scripts/build_all.py</b> to generate cohort bundles, then open this file.</div>';
    return;
  }
  const groups = [
    ["Men's Internationals", (c) => c.intl && c.gender === "male"],
    ["Women's Internationals", (c) => c.intl && c.gender === "female"],
    ["Men's Domestic & Franchise", (c) => !c.intl && c.gender === "male"],
    ["Women's Domestic & Franchise", (c) => !c.intl && c.gender === "female"],
  ];
  const ditems = [];
  groups.forEach(([lab, f]) =>
    IDX.cohorts.filter(f).forEach((c) => ditems.push({ v: c.key, label: c.label, group: lab })),
  );
  window._scopeDrop = dropdown(ditems, state.cohort, (v) => {
    state.cohort = v;
    state.player = null;
    state.bowler = null;
    state.venue = state.team = state.match = null;
    render();
  });
  document.getElementById("scopeHost").appendChild(window._scopeDrop);
  window.MODES = [
    [
      "DISCOVER",
      [
        ["home", "Overview"],
        ["season", "Season review"],
      ],
    ],
    [
      "ANALYZE",
      [
        ["players", "Batters"],
        ["bowlers", "Bowlers"],
        ["teams", "Teams"],
        ["compare", "Compare"],
        ["matchups", "Matchups"],
        ["rivalry", "Rivalries"],
        ["bowlto", "Bowl to…"],
        ["matches", "Matches"],
        ["network", "Network"],
        ["venues", "Venues"],
      ],
    ],
    [
      "RESEARCH",
      [
        ["trends", "Trends"],
        ["research", "Research Lab"],
        ["records", "Records"],
      ].concat(window.CIL_RANKINGS ? [["rankings", "ICC Rankings"]] : []),
    ],
    [
      "LIVE",
      [
        ["live", "Live Scores"],
        ["schedule", "Schedule"],
      ],
    ],
  ];
  window.VIEW_MODE = {};
  window.MODES.forEach(([mo, subs]) => subs.forEach(([v]) => (window.VIEW_MODE[v] = mo)));
  const MODE_IC = {
    DISCOVER: '<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
    ANALYZE: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
    RESEARCH: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    LIVE: '<circle cx="12" cy="12" r="2"/><path d="M8 8a5.7 5.7 0 0 0 0 8M16 16a5.7 5.7 0 0 0 0-8M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 18.8a9.6 9.6 0 0 0 0-13.6"/>',
  };
  document.getElementById("modebar").innerHTML = window.MODES.map(
    ([mo]) =>
      `<button class="modebtn" data-m="${mo}"><span class="mb-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${MODE_IC[mo] || ""}</svg></span><span class="mb-l">${mo.charAt(0) + mo.slice(1).toLowerCase()}</span></button>`,
  ).join("");
  document.querySelectorAll(".modebtn").forEach(
    (b) =>
      (b.onclick = () => {
        const subs = window.MODES.find((x) => x[0] === b.dataset.m)[1];
        state.view = subs[0][0];
        state.player = null;
        state.bowler = null;
        state.venue = state.team = state.match = null;
        render();
      }),
  );
  document.getElementById("home").onclick = () => {
    state.view = "home";
    state.player = null;
    state.bowler = null;
    state.venue = state.team = state.match = null;
    render();
  };
  document.getElementById("srcnote").textContent = `${IDX.cohorts.length} competitions`;
  if (IDX.generated) {
    // when the weekly build last ran; older than 10 days means a build is failing
    const g = new Date(IDX.generated),
      days = Math.floor((Date.now() - g) / 864e5),
      sn = document.getElementById("srcnote");
    sn.textContent += ` · data updated ${g.toISOString().slice(0, 10)}`;
    if (days > 10) {
      sn.classList.add("stale");
      sn.title = `The weekly data build hasn't run for ${days} days`;
    }
  }
  setupPalette();
  setupSearch();
  if (location.hash.length > 1) hashToState();
  window.addEventListener("hashchange", () => {
    if (_hashLock) {
      _hashLock = false;
      return;
    }
    hashToState();
    render();
  });
  render();
}

function _navFade(nav) {
  const more = nav.scrollWidth - nav.clientWidth;
  nav.classList.toggle("fade-r", more > 2 && nav.scrollLeft < more - 2);
  nav.classList.toggle("fade-l", more > 2 && nav.scrollLeft > 2);
  if (!nav._fadeHooked) {
    nav._fadeHooked = 1;
    nav.addEventListener("scroll", () => _navFade(nav), { passive: true });
  }
}
function render() {
  stateToHash();
  const cm = (window.VIEW_MODE && window.VIEW_MODE[state.view]) || "DISCOVER";
  const subs =
    ((window.MODES || []).find((x) => x[0] === cm) || (window.MODES || [["", []]])[0])[1] || [];
  const nav = document.getElementById("nav");
  nav.innerHTML = subs.map(([v, lab]) => `<button data-v="${v}">${esc(lab)}</button>`).join("");
  nav.querySelectorAll("button").forEach(
    (b) =>
      (b.onclick = () => {
        state.view = b.dataset.v;
        state.player = null;
        state.bowler = null;
        state.venue = state.team = state.match = null;
        render();
      }),
  );
  nav.style.display = subs.length > 1 ? "flex" : "none";
  requestAnimationFrame(() => {
    const a = nav.querySelector("button.active");
    if (a && nav.scrollWidth > nav.clientWidth) {
      const ar = a.getBoundingClientRect(),
        nr = nav.getBoundingClientRect();
      nav.scrollLeft += ar.left - nr.left - (nr.width - ar.width) / 2;
    }
    _navFade(nav);
  });
  document.querySelectorAll(".modebtn").forEach((b) => {
    b.classList.toggle("on", b.dataset.m === cm);
    b.setAttribute("aria-pressed", b.dataset.m === cm);
  });
  nav.querySelectorAll("button").forEach((b) => {
    const on = b.dataset.v === state.view;
    b.classList.toggle("active", on);
    if (on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  const dm = meta(state.cohort) || {},
    ds = document.getElementById("dsline");
  if (ds) {
    const y0 = String(dm.coverage_from || "").slice(0, 4),
      y1 = String(dm.coverage_to || "").slice(0, 4);
    document.body.dataset.fmt = dm.format || "";
    ds.innerHTML = `${dm.format ? `<span class="fmtb">${esc(String(dm.format).toUpperCase())}</span>` : ""}<span class="dsb">${((dm.deliveries || 0) / 1e6).toFixed(1)}M balls</span><span class="dot">•</span><span>${(dm.matches || 0).toLocaleString()} matches</span>${y0 && y1 ? `<span class="dot">•</span><span><span class="cvw">Coverage </span>${y0}–${y1}</span>` : ""}`;
  }
  if (window._scopeDrop) window._scopeDrop.setValue(state.cohort);
  const app = document.getElementById("app");
  const dk = dataKey();
  if (!COH[dk]) {
    app.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading ' +
      esc(meta(state.cohort).label || "") +
      (dk !== state.cohort ? " (full members)" : "") +
      "…</div></div>";
    loadCohort(dk, (d) => {
      if (!d && dk !== state.cohort) {
        FM_MISSING[state.cohort] = 1;
        render();
        return;
      } // not built yet: fall back
      if (!d) {
        app.innerHTML = '<div class="cov">Could not load this cohort bundle.</div>';
        return;
      }
      render();
    });
    return;
  }
  if (needRest(dk)) {
    if (state.view !== "home" || state.since || state.player || state.bowler) {
      // a linked profile keeps view 'home'
      const key = dk;
      app.innerHTML =
        '<div class="loadbox"><div class="spinner"></div><div>Loading ' +
        esc(meta(state.cohort).label || "") +
        "…</div></div>";
      ensureRest(key, () => {
        if (dataKey() === key) render();
      });
      return;
    }
    const key = dk;
    setTimeout(() => ensureRest(key, () => {}), 1200); // ready before the next click
  }
  if ((state.player || state.view === "compare") && !_MU_TRIED[dk]) {
    const key = dk;
    _MU_TRIED[key] = 1;
    app.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading matchups…</div></div>';
    ensureMatchups(key, () => {
      if (dataKey() === key) render();
    });
    return;
  }
  if (_profileId() && DETAIL[dk] !== true && (DSHARD[dk] || {})[_shardOf(_profileId())] !== true) {
    const key = dk,
      pid = _profileId();
    app.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading player details…</div></div>';
    ensureDetailShard(key, pid, () => {
      if (dataKey() === key && _profileId() === pid) render();
    });
    return;
  }
  if (_needsDetail() && DETAIL[dk] !== true) {
    const key = dk;
    app.innerHTML =
      '<div class="loadbox"><div class="spinner"></div><div>Loading player details…</div></div>';
    ensureDetail(key, () => {
      if (dataKey() === key) render();
    });
    return;
  }
  paint(app);
}
let _lastViewKey = "";
function paint(app) {
  const vk = dataKey() + "|" + state.view + "|" + state.player + "|" + state.bowler;
  if (
    _lastViewKey &&
    vk !== _lastViewKey &&
    document.activeElement &&
    document.activeElement !== document.body &&
    !document.activeElement.closest("header")
  )
    requestAnimationFrame(() => app.focus({ preventScroll: true }));
  _lastViewKey = vk;
  clearLiveTimers();
  app.innerHTML = "";
  if (state.player) {
    app.appendChild(playerView(state.player));
    try {
      mountCareer(app, state.player);
    } catch (e) {}
    try {
      mountVenues(app, state.player);
    } catch (e) {}
  } else if (state.bowler) {
    app.appendChild(bowlerProfile(state.bowler));
  } else if (window.detailView && detailView(app)) {
  } else
    (
      ({
        ...(window.EXTRA_VIEWS || {}),
        home: homeView,
        players: playersView,
        bowlers: bowlersView,
        compare: compareView,
        matchups: matchupsView,
        research: researchView,
        records: recordsView,
        venues: venuesView,
        rankings: rankingsView,
        live: liveView,
        schedule: scheduleView,
        network: networkView,
        teams: teamsView,
        ...(window.EXTRA_VIEWS || {}),
      })[state.view] || homeView
    )(app);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function coverageBanner() {
  const m = cur().meta;
  return `<div class="cov"><b>Ball-by-ball coverage: ${m.coverage_from} → ${m.coverage_to}</b> · ${(m.matches || 0).toLocaleString()} matches, ${(m.deliveries || 0).toLocaleString()} deliveries. Career numbers count only deliveries inside this window - these are records within the data, not all-time records.</div>`;
}

/* ---------- generic pagination ---------- */
function paginate(rows, renderRows, opts) {
  opts = opts || {};
  const per = opts.per || 20;
  let page = opts.page || 0;
  const wrap = $("<div></div>");
  const body = $("<div></div>");
  const pgbar = $('<div class="pg"></div>');
  wrap.appendChild(body);
  wrap.appendChild(pgbar);
  function draw() {
    const total = rows.length,
      pages = Math.max(1, Math.ceil(total / per));
    page = Math.min(page, pages - 1);
    body.innerHTML = "";
    body.appendChild(renderRows(rows.slice(page * per, page * per + per), page * per));
    const win = [];
    const a = Math.max(0, page - 2),
      b = Math.min(pages - 1, page + 2);
    if (a > 0) win.push(0);
    if (a > 1) win.push("…");
    for (let i = a; i <= b; i++) win.push(i);
    if (b < pages - 2) win.push("…");
    if (b < pages - 1) win.push(pages - 1);
    pgbar.innerHTML = `<span class="info">${total.toLocaleString()} rows · page ${page + 1}/${pages}</span><div class="pages"></div>`;
    const pc = pgbar.querySelector(".pages");
    const mk = (lab, pg, dis, cur) => {
      const btn = document.createElement("button");
      btn.textContent = lab;
      btn.disabled = dis;
      if (cur) btn.className = "cur";
      if (!dis && pg != null)
        btn.onclick = () => {
          page = pg;
          draw();
          window.scrollTo({
            top: wrap.getBoundingClientRect().top + window.scrollY - 90,
            behavior: "smooth",
          });
        };
      return btn;
    };
    pc.appendChild(mk("‹", page - 1, page === 0));
    win.forEach((w) => {
      if (w === "…") {
        const s = document.createElement("span");
        s.textContent = "…";
        s.style.color = "var(--dim)";
        s.style.padding = "0 4px";
        pc.appendChild(s);
      } else pc.appendChild(mk(w + 1, w, false, w === page));
    });
    pc.appendChild(mk("›", page + 1, page >= pages - 1));
  }
  draw();
  return wrap;
}

/* ---------- aligned sortable + paginated table (single <table>) ---------- */
function dataTable(opts) {
  let sk = opts.sortKey,
    desc = opts.sortDesc !== false,
    page = 0;
  const per = opts.per || 25;
  const getv = opts.getVal || ((r, k) => r[k]);
  const wrap = $('<div class="tablewrap"></div>');
  const tbl = document.createElement("table");
  const pgbar = $('<div class="pg"></div>');
  wrap.appendChild(tbl);
  wrap.appendChild(pgbar);
  let rows = opts.rows.slice();
  function sortRows() {
    const r = rows.slice();
    r.sort((a, b) => {
      let x = getv(a, sk),
        y = getv(b, sk);
      if (typeof x === "string" || typeof y === "string") {
        x = String(getv(a, sk) ?? "");
        y = String(getv(b, sk) ?? "");
        return desc ? y.localeCompare(x) : x.localeCompare(y);
      }
      x = x == null ? -Infinity : x;
      y = y == null ? -Infinity : y;
      return desc ? y - x : x - y;
    });
    return r;
  }
  function draw() {
    const r = sortRows();
    const pages = Math.max(1, Math.ceil(r.length / per));
    page = Math.min(page, pages - 1);
    const head =
      "<thead><tr>" +
      opts.cols
        .map(
          (c) =>
            `<th class="${c[2] ? "n" : ""}" data-k="${c[0]}">${c[1]}${c[0] === sk ? (desc ? " ▾" : " ▴") : ""}</th>`,
        )
        .join("") +
      "</tr></thead>";
    const slice = r.slice(page * per, page * per + per);
    const body =
      "<tbody>" +
      (slice.length
        ? slice.map((row, i) => opts.rowHTML(row, page * per + i)).join("")
        : `<tr><td colspan="${opts.cols.length}" class="note" style="padding:18px">${opts.empty || "nothing here"}</td></tr>`) +
      "</tbody>";
    tbl.innerHTML = head + body;
    tbl.querySelectorAll("th").forEach(
      (th) =>
        (th.onclick = () => {
          const k = th.dataset.k;
          if (k === sk) desc = !desc;
          else {
            sk = k;
            desc = (opts.cols.find((c) => c[0] === k) || [])[2] === 1;
          }
          page = 0;
          draw();
        }),
    );
    if (opts.onRow) {
      const trs = tbl.querySelectorAll("tbody tr");
      slice.forEach((row, i) => {
        if (trs[i]) opts.onRow(row, trs[i]);
      });
    }
    if (opts.afterDraw) opts.afterDraw(tbl);
    const win = [];
    const a = Math.max(0, page - 2),
      b = Math.min(pages - 1, page + 2);
    if (a > 0) win.push(0);
    if (a > 1) win.push("…");
    for (let i = a; i <= b; i++) win.push(i);
    if (b < pages - 2) win.push("…");
    if (b < pages - 1) win.push(pages - 1);
    pgbar.innerHTML = `<span class="info">${r.length.toLocaleString()} rows · page ${page + 1}/${pages}</span><div class="pages"></div>`;
    const pc = pgbar.querySelector(".pages");
    const mk = (lab, pg, dis, cu) => {
      const btn = document.createElement("button");
      btn.textContent = lab;
      btn.disabled = dis;
      if (cu) btn.className = "cur";
      if (!dis && pg != null)
        btn.onclick = () => {
          page = pg;
          draw();
          wrap.scrollIntoView({ behavior: "smooth", block: "start" });
        };
      return btn;
    };
    pc.appendChild(mk("‹", page - 1, page === 0));
    win.forEach((wv) => {
      if (wv === "…") {
        const sp = document.createElement("span");
        sp.textContent = "…";
        sp.style.cssText = "color:var(--dim);padding:0 4px";
        pc.appendChild(sp);
      } else pc.appendChild(mk(wv + 1, wv, false, wv === page));
    });
    pc.appendChild(mk("›", page + 1, page >= pages - 1));
  }
  draw();
  return {
    el: wrap,
    setRows(nr) {
      rows = nr.slice();
      page = 0;
      draw();
    },
  };
}

/* ================= HOME ================= */
/* rank a metric among the top ~130 players by volume so marquee names surface */
const _boardCache = {};
function _credRef(fmt, kind) {
  fmt = (fmt || "").toLowerCase();
  if (kind === "bowl") return fmt === "test" ? 3000 : fmt === "odi" ? 1800 : 900;
  return fmt === "test" ? 5000 : fmt === "odi" ? 3500 : 1800;
}
function cred(p, fmt, kind) {
  const b = (p && p.balls) || 0,
    ref = _credRef(fmt, kind);
  return b / (b + ref);
}
function _board(c, kind, field, dir, need) {
  const fmt = c.meta.format;
  const ck = `${dataKey()}|${kind}|${field}|${dir}`;
  if (_boardCache[ck]) return _boardCache[ck];
  const src = kind === "bowl" ? c.bowlers || {} : c.players || {};
  const volKey = kind === "bowl" ? "wickets" : "runs";
  let pool = Object.entries(src)
    .filter(
      ([id, p]) =>
        p.qualified && !_isId(p.name) && p[field] != null && (!need || (p[need] || 0) > 0),
    )
    .sort((a, b) => (b[1][volKey] || 0) - (a[1][volKey] || 0))
    .slice(0, 160);
  const vals = pool.map(([id, p]) => p[field]);
  const mean = vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
  const rows = pool.map(([id, p]) => {
    const cr = cred(p, fmt, kind);
    return { pid: id, name: p.name, value: p[field], adj: mean + (p[field] - mean) * cr * cr };
  });
  rows.sort((a, b) => (dir === "asc" ? a.adj - b.adj : b.adj - a.adj));
  return (_boardCache[ck] = rows);
}
function icn(k) {
  const P = {
    bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
    shield: '<path d="M12 3l7 3v5c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>',
    gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l3.4-4"/>',
    trendup: '<path d="M3 16l6-6 4 4 8-8"/><path d="M17 6h4v4"/>',
    chev: '<path d="M6 16l6-6 6 6"/><path d="M6 11l6-6 6 6"/>',
    flag: '<path d="M6 21V4h11l-2 4 2 4H6"/>',
    user: '<circle cx="12" cy="8" r="3.3"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    rotate:
      '<path d="M4 10a8 8 0 0 1 14-3"/><path d="M18 3v4h-4"/><path d="M20 14a8 8 0 0 1-14 3"/><path d="M6 21v-4h4"/>',
    dot: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
    award: '<circle cx="12" cy="9" r="5"/><path d="M9 13l-2 8 5-3 5 3-2-8"/>',
  };
  return `<svg class="dic-svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${P[k] || ""}</svg>`;
}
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

/* ================= PLAYERS (paginated, all batters) ================= */
function playersView(app) {
  const c = cur(),
    m = c.meta;
  Object.entries(c.players).forEach(([id, p]) => {
    p._id = id;
  });
  app.appendChild(
    $(
      `<div><h1>Batters</h1><p class="sub">All ${m.n_batters.toLocaleString()} batters in coverage. Filter, sort any column, page through below. Click a row for the full report.</p></div>`,
    ),
  );
  const archs = [
    "All",
    ...[
      ...new Set(
        Object.values(c.players)
          .map((p) => p.archetype)
          .filter(Boolean),
      ),
    ],
  ];
  const panel = $(`<div class="panel">
    <div class="toolbar">
      <div class="field"><span class="flab">Search</span><div class="swrap2"><input id="pq" placeholder="player name…"/></div></div>
      <div class="field"><span class="flab">Archetype</span><div class="selwrap"><select id="parch">${archs.map((a) => `<option>${a}</option>`).join("")}</select></div></div>
      <div class="field"><span class="flab">Sample</span><div class="seg" id="pseg"><button data-v="all" class="on">All players</button><button data-v="rated">Rated (${m.rate_min_bat}+ balls)</button></div></div>
      <span class="count" id="pc"></span>
    </div><div id="pt"></div></div>`);
  app.appendChild(panel);
  const cols = [
    ["name", "Player", 0],
    ["archetype", "Archetype", 0],
    ["runs", "Runs", 1],
    ["innings", "Inn", 1],
    ["avg", "Avg", 1],
    ["sr", "SR", 1],
    ["strike_rot", "Rot%", 1],
    ["boundary_pct", "Bnd%", 1],
    ["dot_pct", "Dot%", 1],
    ["era_index", "Era", 1],
    ["fifties", "50s", 1],
    ["hundreds", "100s", 1],
    ["highest", "HS", 1],
  ];
  let q = "",
    arch = "All",
    rated = false;
  const curRows = () =>
    Object.values(c.players).filter(
      (p) =>
        (!rated || p.qualified) &&
        (arch === "All" || p.archetype === arch) &&
        (!q || p.name.toLowerCase().includes(q)),
    );
  const dt = dataTable({
    cols,
    rows: curRows(),
    sortKey: "runs",
    per: 25,
    getVal: (p, k) => (k === "name" ? p.name : k === "archetype" ? p.archetype || "zz" : p[k]),
    rowHTML: (p) =>
      `<tr class="cl" data-pid="${p._id}"><td>${esc(p.name)} ${p.qualified ? "" : '<span class="badge">low n</span>'}</td><td>${archPill(p.archetype)}</td><td class="n">${p.runs.toLocaleString()}</td><td class="n">${p.innings}</td><td class="n">${fmtN(p.avg)}</td><td class="n">${fmtN(p.sr)}</td><td class="n">${fmtN(p.strike_rot)}</td><td class="n">${fmtN(p.boundary_pct)}</td><td class="n">${fmtN(p.dot_pct)}</td><td class="n">${p.era_index == null ? "-" : p.era_index}</td><td class="n">${p.fifties}</td><td class="n">${p.hundreds}</td><td class="n">${p.highest}</td></tr>`,
    onRow: (p, tr) => {
      tr.onclick = () => {
        state.player = p._id;
        render();
      };
    },
    empty: "no players match these filters",
  });
  panel.querySelector("#pt").appendChild(dt.el);
  const refresh = () => {
    const r = curRows();
    panel.querySelector("#pc").textContent = `${r.length.toLocaleString()} shown`;
    dt.setRows(r);
  };
  refresh();
  panel.querySelector("#pq").oninput = (e) => {
    q = e.target.value.toLowerCase().trim();
    refresh();
  };
  panel.querySelector("#parch").onchange = (e) => {
    arch = e.target.value;
    refresh();
  };
  panel.querySelectorAll("#pseg button").forEach(
    (b) =>
      (b.onclick = () => {
        rated = b.dataset.v === "rated";
        panel.querySelectorAll("#pseg button").forEach((x) => x.classList.toggle("on", x === b));
        refresh();
      }),
  );
}

/* ================= BOWLING ================= */
function bowlersView(app) {
  const c = cur(),
    m = c.meta,
    B = c.bowlers || {};
  Object.entries(B).forEach(([id, b]) => {
    b._id = id;
  });
  app.appendChild(
    $(
      `<div><h1>Bowlers</h1><p class="sub">All ${(m.n_bowlers || Object.keys(B).length).toLocaleString()} bowlers in coverage. Sort any column, page below. Click a row for the full report.</p></div>`,
    ),
  );
  const panel = $(`<div class="panel"><div class="toolbar">
    <div class="field"><span class="flab">Search</span><div class="swrap2"><input id="bq" placeholder="bowler name…"/></div></div>
    <div class="field"><span class="flab">Sample</span><div class="seg" id="bseg"><button data-v="all" class="on">All bowlers</button><button data-v="rated">Rated (${m.rate_min_bowl}+ balls)</button></div></div>
    <span class="count" id="bc"></span>
  </div><div id="bt"></div></div>`);
  app.appendChild(panel);
  const cols = [
    ["name", "Bowler", 0],
    ["wickets", "Wkts", 1],
    ["balls", "Balls", 1],
    ["economy", "Econ", 1],
    ["bowl_avg", "Avg", 1],
    ["bowl_sr", "SR", 1],
    ["dot_pct", "Dot%", 1],
    ["bnd_pct", "Bnd%", 1],
    ["era_index", "Era", 1],
  ];
  let q = "",
    rated = false;
  const rowsOf = () =>
    Object.values(B).filter(
      (b) =>
        b.name &&
        !_isId(b.name) &&
        (!rated || b.qualified) &&
        (!q || b.name.toLowerCase().includes(q)),
    );
  const dt = dataTable({
    cols,
    rows: rowsOf(),
    sortKey: "wickets",
    per: 25,
    getVal: (b, k) => (k === "name" ? b.name : b[k]),
    rowHTML: (b) =>
      `<tr class="cl" data-pid="${b._id}"><td>${esc(b.name)} ${b.qualified ? "" : '<span class="badge">low n</span>'}</td><td class="n">${b.wickets}</td><td class="n dim">${b.balls.toLocaleString()}</td><td class="n"><b>${fmtN(b.economy)}</b></td><td class="n">${fmtN(b.bowl_avg)}</td><td class="n">${fmtN(b.bowl_sr)}</td><td class="n">${fmtN(b.dot_pct)}</td><td class="n">${fmtN(b.bnd_pct)}</td><td class="n">${b.era_index == null ? "-" : b.era_index}</td></tr>`,
    onRow: (b, tr) => {
      tr.onclick = () => {
        state.player = null;
        state.bowler = b._id;
        render();
      };
    },
    empty: "no bowlers match these filters",
  });
  panel.querySelector("#bt").appendChild(dt.el);
  const refresh = () => {
    const r = rowsOf();
    panel.querySelector("#bc").textContent = `${r.length.toLocaleString()} shown`;
    dt.setRows(r);
  };
  refresh();
  panel.querySelector("#bq").oninput = (e) => {
    q = e.target.value.toLowerCase().trim();
    refresh();
  };
  panel.querySelectorAll("#bseg button").forEach(
    (x) =>
      (x.onclick = () => {
        rated = x.dataset.v === "rated";
        panel.querySelectorAll("#bseg button").forEach((y) => y.classList.toggle("on", y === x));
        refresh();
      }),
  );
}
function bowlerProfile(id) {
  const c = cur(),
    b = (c.bowlers || {})[id];
  if (!b) {
    state.bowler = null;
    return $("<div>not found</div>");
  }
  const w = $(`<div></div>`);
  const meta = (window.CIL_PLAYERMETA || {})[id] || {};
  const isHttp = location.protocol.indexOf("http") === 0;
  /* Cricbuzz headshots first; Wikimedia Commons (via Wikidata, credited) fills the gaps. */
  const photo = playerImg(b.name, "", id) || meta.photo || "";
  const credit =
    photo && photo === meta.photo && meta.photo_page
      ? `<a class="pcredit" href="${meta.photo_page}" target="_blank" rel="noopener">Photo: Wikimedia Commons</a>`
      : "";
  w.appendChild(
    $(
      `<div class="row" style="margin-top:20px;align-items:center"><button class="pill" id="bback">← back</button>${avatarHTML(b.name, photo)}<div><div class="row" style="gap:9px"><h1 style="margin:0">${esc(b.name)}</h1><span class="badge">Bowler</span>${b.qualified ? "" : '<span class="badge">below rate qualifier</span>'}</div><div class="dim" style="margin-top:2px">${esc(c.meta.label)}${credit ? ` · ${credit}` : ""}</div></div></div>`,
    ),
  );
  const tiles = [
    ["Wickets", b.wickets],
    ["Economy", b.economy],
    ["Average", b.bowl_avg],
    ["Strike Rate", b.bowl_sr],
    ["Balls", b.balls],
    ["Runs", b.runs],
    ["Dot %", b.dot_pct],
    ["Boundary %", b.bnd_pct],
  ];
  const g = $(`<div class="grid bento" style="margin-top:14px"></div>`);
  g.innerHTML = tiles
    .map(
      (t) =>
        `<div class="s3"><div class="panel kpi"><div class="l">${t[0]}</div><div class="n">${fmtN(t[1])}</div></div></div>`,
    )
    .join("");
  w.appendChild(g);
  const g2 = $(`<div class="grid bento" style="margin-top:13px"></div>`);
  if (b.pct) {
    const pcOrder = [
      ["economy", "Economy"],
      ["bowl_sr", "Strike Rate"],
      ["dot_pct", "Dot %"],
      ["era_index", "Era Index"],
    ];
    g2.appendChild(
      $(
        `<div class="panel s6 pcol"><h2>Percentile ranks <span class="r">vs ${c.meta.n_qual_bowl} rated bowlers</span></h2><div class="pmid">${pcOrder
          .filter((o) => b.pct[o[0]] != null)
          .map(
            (o) =>
              `<div class="pctrow"><span class="k">${o[1]}</span><span class="bar"><span style="width:${Math.max(2, b.pct[o[0]])}%;background:${pctColor(b.pct[o[0]])}"></span></span><span class="v num">${b.pct[o[0]].toFixed(0)}</span></div>`,
          )
          .join(
            "",
          )}</div><div class="note" style="margin-top:6px">Higher = better (economy & strike rate already inverted).</div></div>`,
      ),
    );
  } else {
    g2.appendChild(
      $(
        `<div class="panel s6"><h2>Percentile ranks</h2><span class="note">Below the rate qualifier (${c.meta.rate_min_bowl}+ balls), so percentiles aren't computed. Raw totals above are complete.</span></div>`,
      ),
    );
  }
  const phs =
    c.meta.format === "test"
      ? []
      : ["powerplay", "middle", "death"].filter((x) => b.phases && b.phases[x]);
  const phLab = { powerplay: "Powerplay", middle: "Middle", death: "Death" };
  g2.appendChild(
    $(
      `<div class="panel s6 pcol"><h2>Phase economy</h2><div class="pmid">${
        phs.length
          ? `<table class="sc"><thead><tr><th>Phase</th><th class="n">Balls</th><th class="n">Wkts</th><th class="n">Econ</th><th class="n">Dot%</th></tr></thead><tbody>${phs
              .map((x) => {
                const v = b.phases[x];
                return `<tr><td>${phLab[x]}</td><td class="n dim">${v.balls}</td><td class="n">${v.wickets}</td><td class="n"><b>${fmtN(v.economy)}</b></td><td class="n">${fmtN(v.dot_pct)}</td></tr>`;
              })
              .join("")}</tbody></table>`
          : `<span class="note">${c.meta.format === "test" ? "Tests aren't split into powerplay, middle and death overs." : "n/a"}</span>`
      }</div></div>`,
    ),
  );
  w.appendChild(g2);
  w.querySelector("#bback").onclick = () => {
    state.bowler = null;
    render();
  };
  return w;
}
/* ESPNcricinfo IDs, in 16 small files by the first character of the player ID; cb gets the ID or nothing. */
const _CI = {},
  _CIQ = {};
window.__playerIds = (h, ids) => {
  _CI[h] = ids;
};
function cricinfoId(pid, cb) {
  const h = String(pid)[0],
    done = () => cb((_CI[h] || {})[pid]);
  if (_CI[h]) return done();
  if (_CIQ[h]) {
    _CIQ[h].push(done);
    return;
  }
  const q = (_CIQ[h] = [done]),
    s = document.createElement("script"),
    end = () => {
      delete _CIQ[h];
      q.forEach((f) => f());
    };
  s.src = "playerids/" + encodeURIComponent(h) + ".js";
  s.onload = end;
  s.onerror = end;
  document.head.appendChild(s);
}
/* ================= PLAYER DETAIL ================= */
function playerView(pid) {
  const c = cur(),
    p = c.players[pid];
  if (!p) {
    state.player = null;
    state.bowler = null;
    state.venue = state.team = state.match = null;
    return $("<div>not found</div>");
  }
  const w = $(`<div></div>`);
  const meta = (window.CIL_PLAYERMETA || {})[pid] || {};
  const isHttp = location.protocol.indexOf("http") === 0;
  /* Cricbuzz headshots first; Wikimedia Commons (via Wikidata, credited) fills the gaps. */
  const photo = playerImg(p.name, "", pid) || meta.photo || "";
  const credit =
    photo && photo === meta.photo && meta.photo_page
      ? `<a class="pcredit" href="${meta.photo_page}" target="_blank" rel="noopener">Photo: Wikimedia Commons</a>`
      : "";
  const ciLink = `<a class="pill" id="cilink" target="_blank" rel="noopener" hidden>ESPNcricinfo ↗</a>`;
  w.appendChild(
    $(
      `<div class="row" style="margin-top:20px;align-items:center"><button class="pill" id="back">← back</button>${avatarHTML(p.name, photo)}<div><div class="row" style="gap:9px"><h1 style="margin:0">${esc(p.name)}</h1>${archPill(p.archetype)}${p.qualified ? "" : '<span class="badge">below rate qualifier</span>'}${meta.country ? `<span class="badge">${esc(meta.country)}</span>` : ""}${ciLink}</div><div class="dim" style="margin-top:2px">${esc(c.meta.label)}${credit ? ` · ${credit}` : ""}</div></div></div>`,
    ),
  );
  cricinfoId(pid, (ci) => {
    const a = w.querySelector("#cilink");
    if (ci) {
      a.href = `https://www.espncricinfo.com/ci/content/player/${encodeURIComponent(ci)}.html`;
      a.hidden = false;
    } else a.remove();
  });
  const tiles = [
    ["Runs", p.runs],
    ["Average", p.avg],
    ["Strike Rate", p.sr],
    ["Innings", p.innings],
    ["50/100", `${p.fifties}/${p.hundreds}`],
    ["Highest", p.highest],
    ["Boundary %", p.boundary_pct],
    ["Sixes", p.sixes],
  ];
  const g = $(`<div class="grid bento" style="margin-top:14px"></div>`);
  g.innerHTML = tiles
    .map(
      (t) =>
        `<div class="s3"><div class="panel kpi"><div class="l">${t[0]}</div><div class="n">${fmtN(t[1])}</div></div></div>`,
    )
    .join("");
  w.appendChild(g);
  const g2 = $(`<div class="grid bento" style="margin-top:13px"></div>`);
  const axes = [
    ["avg", "Avg"],
    ["sr", "SR"],
    ["boundary_pct", "Bnd%"],
    ["dot_pct", "Dot%"],
    ["consistency", "Cons"],
    ["conversion", "Conv"],
  ];
  if (p.pct) {
    g2.appendChild(
      $(
        `<div class="panel s5 pcol"><h2>Percentile profile <span class="r">vs ${c.meta.n_qual_bat} rated batters</span></h2><div class="pmid">${radar([p], axes, ["#E8A93A"])}</div></div>`,
      ),
    );
    const pcOrder = [
      ["avg", "Average"],
      ["sr", "Strike Rate"],
      ["boundary_pct", "Boundary %"],
      ["dot_pct", "Dot % (inv)"],
      ["consistency", "Consistency"],
      ["conversion", "Conversion"],
      ["rps", "Runs/Scoring"],
    ];
    g2.appendChild(
      $(
        `<div class="panel s7 pcol"><h2>Percentile ranks</h2><div class="pmid">${pcOrder
          .filter((o) => p.pct[o[0]] != null)
          .map(
            (o) =>
              `<div class="pctrow"><span class="k">${o[1]}</span><span class="bar"><span style="width:${Math.max(2, p.pct[o[0]])}%;background:${pctColor(p.pct[o[0]])}"></span></span><span class="v num">${p.pct[o[0]].toFixed(0)}</span></div>`,
          )
          .join("")}</div></div>`,
      ),
    );
  } else {
    g2.appendChild(
      $(
        `<div class="panel s12"><h2>Percentile profile</h2><span class="note">This player is below the rate qualifier (${c.meta.rate_min_bat}+ balls), so percentile ranks and archetype aren't computed. Raw totals above are complete.</span></div>`,
      ),
    );
  }
  w.appendChild(g2);
  const g3 = $(`<div class="grid bento" style="margin-top:13px"></div>`);
  const phs =
    c.meta.format === "test"
      ? []
      : ["powerplay", "middle", "death"].filter((x) => p.phases && p.phases[x]);
  const maxSR = Math.max(...phs.map((x) => p.phases[x].sr), 1);
  const phLab = { powerplay: "Powerplay", middle: "Middle", death: "Death" };
  g3.appendChild(
    $(
      `<div class="panel s4"><h2>Phase profile</h2>${
        phs.length
          ? `<table class="sc"><thead><tr><th>Phase</th><th class="n">Runs</th><th class="n">Balls</th><th class="n">Avg</th><th class="n">SR</th><th class="n">Bnd%</th></tr></thead><tbody>${phs
              .map((x) => {
                const v = p.phases[x];
                return `<tr><td>${phLab[x] || x}</td><td class="n">${v.runs}</td><td class="n dim">${v.balls}</td><td class="n">${v.avg}</td><td class="n"><b>${v.sr}</b></td><td class="n">${v.boundary_pct}</td></tr>`;
              })
              .join("")}</tbody></table><div style="margin-top:9px">${phs
              .map((x) => {
                const v = p.phases[x];
                return `<div style="margin:7px 0"><div class="row" style="justify-content:space-between;font-size:11px"><span class="muted">${phLab[x] || x}</span><span class="num">${v.sr} SR</span></div><div class="bar"><span style="width:${(v.sr / maxSR) * 100}%"></span></div></div>`;
              })
              .join("")}</div>`
          : `<span class="note">${c.meta.format === "test" ? "Tests aren't split into powerplay, middle and death overs." : "n/a"}</span>`
      }</div>`,
    ),
  );
  const ctx = p.context || {};
  g3.appendChild(
    $(
      `<div class="panel s4"><h2>Context splits</h2><div class="tscroll"><table><thead><tr><th>Split</th><th class="n">Avg</th><th class="n">SR</th><th class="n">Balls</th></tr></thead><tbody>${
        Object.entries(ctx)
          .map(
            ([k, v]) =>
              `<tr><td style="text-transform:capitalize">${k}</td><td class="n">${v.avg}</td><td class="n">${v.sr}</td><td class="n dim">${v.balls}</td></tr>`,
          )
          .join("") || '<tr><td class="note">n/a</td></tr>'
      }</tbody></table></div></div>`,
    ),
  );
  const sims = (p.similar || [])
    .map(
      (s) =>
        `<div class="ledrow"><a class="plink" data-pid="${s.pid}">${esc(s.name)}</a><span class="num muted">${(s.score * 100).toFixed(0)}%</span></div>`,
    )
    .join("");
  g3.appendChild(
    $(
      `<div class="panel s4"><h2>Most similar</h2>${sims || '<span class="note">n/a (needs rate qualifier)</span>'}<div class="note" style="margin-top:6px">Closest batting numbers overall, each measured against the rest of the competition</div></div>`,
    ),
  );
  w.appendChild(g3);
  // advanced / derived metrics
  const advDefs = [
    ["era_index", "Era-Adjusted Index", "100 = par for the player's era; higher beats their time"],
    ["strike_rot", "Strike Rotation %", "share of balls turned into 1s/2s/3s"],
    ["singles_pct", "Singles %", "share of balls scoring a single"],
    ["accel_index", "Acceleration Index", "death-overs SR ÷ powerplay SR"],
    ["pressure_sr", "Pressure SR", "strike rate chasing at an elevated required rate"],
    ["clutch_index", "Clutch Index", "knockout SR vs overall SR (×100)"],
    ["win_sr_ratio", "Win-SR Ratio", "SR in wins vs overall (×100)"],
    [
      "collapse_resist",
      "Collapse Resistance",
      "SR with 3+/4+ wickets already down, vs overall (×100)",
    ],
    [
      "partner_dep",
      "Partnership Dependence",
      "run concentration across partners - lower = more self-reliant",
    ],
  ];
  const advHave = advDefs.filter((d) => p[d[0]] != null);
  if (advHave.length) {
    const ga = $(`<div class="grid bento" style="margin-top:13px"></div>`);
    ga.appendChild(
      $(`<div class="panel s12"><h2>Advanced &amp; derived metrics <span class="r">from ball-by-ball</span></h2>
      <div class="grid bento">${advHave.map((d) => `<div class="s3"><div class="panel kpi" style="padding:12px" title="${d[2]}"><div class="l">${d[1]}</div><div class="n" style="font-size:24px">${fmtN(p[d[0]])}</div>${p.pct && p.pct[d[0]] != null ? `<div class="bar" style="margin-top:7px"><span style="width:${Math.max(2, p.pct[d[0]])}%;background:${pctColor(p.pct[d[0]])}"></span></div>` : ""}</div></div>`).join("")}</div>
      ${p.top_partner ? `<div class="note" style="margin-top:9px">Most productive partner: <b style="color:var(--ink)">${esc(p.top_partner)}</b> · ${p.top_partner_runs} runs together (${p.top_partner_share}% of this player's runs) across ${p.n_partners} partners.</div>` : ""}
      <div class="note" style="margin-top:6px">Era-adjusted index normalises scoring against each season's run-rate baseline; collapse resistance & partnership dependence are reconstructed from wicket and non-striker sequences - all from Cricsheet ball-by-ball alone.</div></div>`),
    );
    w.appendChild(ga);
  }
  const mus = p.matchups || [];
  const best = mus
    .slice()
    .sort((a, b) => b.dominance - a.dominance)
    .slice(0, 6);
  const worst = mus
    .slice()
    .sort((a, b) => a.dominance - b.dominance)
    .slice(0, 6);
  const muTbl = (arr, t) =>
    `<div class="panel s6"><h2>${t}</h2><div class="tscroll"><table><thead><tr><th>Bowler</th><th class="n">B</th><th class="n">R</th><th class="n">W</th><th class="n">SR</th><th class="n">Dom</th></tr></thead><tbody>${arr.map((mu) => `<tr><td>${esc(mu.bowler_name)}</td><td class="n">${mu.balls}</td><td class="n">${mu.runs}</td><td class="n">${mu.outs}</td><td class="n">${mu.sr}</td><td class="n"><b style="color:${mu.dominance >= 0.55 ? "var(--pos)" : mu.dominance <= 0.45 ? "var(--neg)" : "var(--ink)"}">${mu.dominance}</b></td></tr>`).join("") || '<tr><td class="note">n/a</td></tr>'}</tbody></table></div></div>`;
  const g4 = $(`<div class="grid bento" style="margin-top:13px"></div>`);
  g4.appendChild($(muTbl(best, "Dominates")));
  g4.appendChild($(muTbl(worst, "Struggles against")));
  w.appendChild(g4);
  w.querySelector("#back").onclick = () => {
    state.player = null;
    state.bowler = null;
    state.venue = state.team = state.match = null;
    render();
  };
  wirePlinks(w);
  return w;
}

/* ================= COMPARE ================= */
function compareView(app) {
  const c = cur(),
    players = Object.entries(c.players)
      .filter(([id, p]) => p.qualified)
      .sort((a, b) => b[1].runs - a[1].runs);
  app.appendChild(
    $(
      `<div><h1>Compare</h1><p class="sub">Up to 4 rated players · search to add · radar = percentile ranks.</p></div>`,
    ),
  );
  const names = players.map(([id, p]) => p.name),
    nameToId = {};
  players.forEach(([id, p]) => {
    if (!(p.name in nameToId)) nameToId[p.name] = id;
  });
  const prefer = ["V Kohli", "RG Sharma", "JC Buttler", "DA Warner", "KS Williamson", "SPD Smith"];
  let picked = [];
  prefer.forEach((nm) => {
    if (picked.length < 2 && nameToId[nm] && !picked.includes(nameToId[nm]))
      picked.push(nameToId[nm]);
  });
  for (let i = 0; picked.length < 2 && i < players.length; i++) {
    if (!picked.includes(players[i][0])) picked.push(players[i][0]);
  }
  while (picked.length < 4) picked.push(null);
  const nameOf = (i) => (c.players[i] ? c.players[i].name : "");
  const picker = $(
    `<div class="panel"><div class="row" style="gap:10px;flex-wrap:wrap">${[0, 1, 2, 3].map((s) => `<div class="swrap2 ac" data-s="${s}" style="position:relative;flex:1;min-width:150px"><input class="cmpq" placeholder="Search player ${s + 1}…" autocomplete="off" value="${esc(picked[s] ? nameOf(picked[s]) : "")}"/><div class="aclist" style="display:none"></div></div>`).join("")}</div></div>`,
  );
  app.appendChild(picker);
  const out = $(`<div style="margin-top:13px"></div>`);
  app.appendChild(out);
  const cols = ["#E8A93A", "#E86CA0", "#4FA3C7", "#9B86E0"];
  function draw() {
    const ids = picked.filter(Boolean);
    if (!ids.length) {
      out.innerHTML = '<p class="note">Select players.</p>';
      return;
    }
    const sn = (i) => esc(c.players[i].name.split(" ").slice(-1)[0] || c.players[i].name);
    const hdr = ids.map((i, x) => `<th class="n" style="color:${cols[x]}">${sn(i)}</th>`).join("");
    const axes = [
      ["avg", "Avg"],
      ["sr", "SR"],
      ["boundary_pct", "Bnd%"],
      ["dot_pct", "Dot%"],
      ["consistency", "Cons"],
      ["conversion", "Conv"],
    ];
    const sbs = [
      ["runs", "Runs"],
      ["avg", "Average"],
      ["sr", "Strike Rate"],
      ["boundary_pct", "Boundary %"],
      ["dot_pct", "Dot %"],
      ["consistency", "Consistency"],
      ["conversion", "Conversion %"],
      ["hundreds", "100s"],
    ]
      .map(
        (mm) =>
          `<tr><td>${mm[1]}</td>${ids.map((i) => `<td class="n">${fmtN(c.players[i][mm[0]])}</td>`).join("")}</tr>`,
      )
      .join("");
    const phaseOrder = [
      ["powerplay", "Powerplay"],
      ["middle", "Middle"],
      ["death", "Death"],
    ];
    const phRows =
      c.meta.format === "test"
        ? ""
        : phaseOrder
            .filter(([k]) => ids.some((i) => c.players[i].phases && c.players[i].phases[k]))
            .map(
              ([k, lab]) =>
                `<tr><td>${lab}</td>${ids
                  .map((i) => {
                    const v = c.players[i].phases && c.players[i].phases[k];
                    return `<td class="n">${v ? `<b>${v.sr}</b> <span class="dim">${v.avg}</span>` : "-"}</td>`;
                  })
                  .join("")}</tr>`,
            )
            .join("");
    const ctxOrder = [
      ["chase", "Chasing"],
      ["defend", "Defending"],
      ["win", "In wins"],
      ["loss", "In losses"],
    ];
    const ctxRows = ctxOrder
      .filter(([k]) => ids.some((i) => c.players[i].context && c.players[i].context[k]))
      .map(
        ([k, lab]) =>
          `<tr><td>${lab}</td>${ids
            .map((i) => {
              const v = c.players[i].context && c.players[i].context[k];
              return `<td class="n">${v ? `<b>${v.sr}</b> <span class="dim">${v.avg}</span>` : "-"}</td>`;
            })
            .join("")}</tr>`,
      )
      .join("");
    let muPanel = "";
    if (ids.length >= 2) {
      const maps = ids.map((i) => {
        const m = {};
        (c.players[i].matchups || []).forEach((x) => (m[x.bowler_name] = x));
        return m;
      });
      let common = Object.keys(maps[0] || {}).filter((bn) => maps.every((m) => m[bn]));
      common.sort(
        (a, b) =>
          maps.reduce((t, m) => t + (m[b].balls || 0), 0) -
          maps.reduce((t, m) => t + (m[a].balls || 0), 0),
      );
      common = common.slice(0, 10);
      muPanel = `<div class="panel s12"><h2>Shared matchups <span class="r">bowlers all selected have faced</span></h2>${
        common.length
          ? `<div class="tscroll"><table><thead><tr><th>Bowler</th>${hdr}</tr></thead><tbody>${common
              .map(
                (bn) =>
                  `<tr><td>${esc(bn)}</td>${ids
                    .map((i, x) => {
                      const mu = maps[x][bn];
                      return `<td class="n">${mu.runs}/${mu.outs} <span class="dim">(${mu.balls}b)</span> · <b>${mu.sr}</b></td>`;
                    })
                    .join("")}</tr>`,
              )
              .join(
                "",
              )}</tbody></table></div><div class="note" style="margin-top:6px">Runs/outs (balls) · strike rate, vs bowlers every selected player has faced.</div>`
          : '<span class="note">No common bowlers among the selected players in this dataset.</span>'
      }</div>`;
    }
    out.innerHTML = `<div class="grid bento">
      <div class="panel s5 pcol"><h2>Percentile radar</h2><div class="pmid">${radar(
        ids.map((i) => c.players[i]),
        axes,
        cols,
      )}</div></div>
      <div class="panel s7"><h2>Side by side</h2><div class="tscroll"><table><thead><tr><th>Metric</th>${hdr}</tr></thead><tbody>${sbs}</tbody></table></div></div>
      ${phRows ? `<div class="panel s6"><h2>By phase <span class="r">SR · avg</span></h2><div class="tscroll"><table><thead><tr><th>Phase</th>${hdr}</tr></thead><tbody>${phRows}</tbody></table></div></div>` : ""}
      ${ctxRows ? `<div class="panel s6"><h2>By context <span class="r">SR · avg</span></h2><div class="tscroll"><table><thead><tr><th>Situation</th>${hdr}</tr></thead><tbody>${ctxRows}</tbody></table></div></div>` : ""}
      ${muPanel}
    </div>`;
  }
  picker.querySelectorAll(".ac").forEach((slot) => {
    const s = +slot.dataset.s,
      inp = slot.querySelector(".cmpq");
    autocomplete(inp, names, (nm) => {
      picked[s] = nm && nameToId[nm] ? nameToId[nm] : null;
      draw();
    });
  });
  draw();
}
function radar(players, axes, cols) {
  const N = axes.length,
    cx = 150,
    cy = 145,
    R = 108,
    ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
  let svg = `<svg viewBox="0 0 300 290" width="100%" style="max-width:330px">`;
  for (let g = 1; g <= 4; g++) {
    let pts = "";
    for (let i = 0; i < N; i++) {
      const r = (R * g) / 4;
      pts += `${cx + r * Math.cos(ang(i))},${cy + r * Math.sin(ang(i))} `;
    }
    svg += `<polygon points="${pts}" fill="none" stroke="#26282E"/>`;
  }
  for (let i = 0; i < N; i++) {
    svg += `<line x1="${cx}" y1="${cy}" x2="${cx + R * Math.cos(ang(i))}" y2="${cy + R * Math.sin(ang(i))}" stroke="#26282E"/><text x="${cx + (R + 15) * Math.cos(ang(i))}" y="${cy + (R + 15) * Math.sin(ang(i))}" fill="#BCAFC0" font-size="9.5" text-anchor="middle">${axes[i][1]}</text>`;
  }
  players.forEach((p, pi) => {
    let pts = "";
    for (let i = 0; i < N; i++) {
      const v = (p.pct && p.pct[axes[i][0]] != null ? p.pct[axes[i][0]] : 50) / 100;
      pts += `${cx + R * v * Math.cos(ang(i))},${cy + R * v * Math.sin(ang(i))} `;
    }
    svg += `<polygon points="${pts}" fill="${cols[pi]}22" stroke="${cols[pi]}" stroke-width="2"/>`;
  });
  return (
    svg +
    `</svg><div class="legend">${players.map((p, i) => `<span><span class="sw" style="background:${cols[i]}"></span>${esc(p.name)}</span>`).join("")}</div>`
  );
}

/* ================= MATCHUPS ================= */
/* cohorts/matchups/<key>.js holds every batter-vs-bowler pair above the ball floor
   (the main bundle only has the top 400). Loaded lazily the first time Matchups opens. */
const _muStore = {};
window.__matchupsLoaded = (key, d) => {
  _MU_TRIED[key] = 1;
  _muStore[key] = {
    min: d.min_balls,
    rows: d.rows.map((r) => {
      const b = d.bat[r[0]],
        w = d.bowl[r[1]];
      return {
        batter: b[0],
        batter_name: b[1],
        bowler: w[0],
        bowler_name: w[1],
        balls: r[2],
        runs: r[3],
        outs: r[4],
        sr: r[2] ? Math.round((1000 * r[3]) / r[2]) / 10 : null,
        avg: r[4] ? Math.round((10 * r[3]) / r[4]) / 10 : null,
        dominance: r[5],
      };
    }),
  };
  _attachMatchups(key);
};
/* Give each batter their complete matchup list (the bundle only carries their 8 most-faced
   bowlers), so profile "Dominates / Struggles against" and Compare "Shared matchups" are complete. */
function _attachMatchups(key) {
  const st = _muStore[key],
    c = COH[key];
  if (!st || !st.rows || !c || st._attached === c.players) return;
  const by = {};
  st.rows.forEach((r) => {
    (by[r.batter] = by[r.batter] || []).push(r);
  });
  for (const id in by) {
    const p = c.players[id];
    if (p) p.matchups = by[id].sort((a, b) => b.balls - a.balls);
  }
  st._attached = c.players;
}
const _MU_TRIED = {};
function ensureMatchups(key, cb) {
  const st = _muStore[key];
  if (st && st.rows) {
    cb(st);
    return;
  }
  if (st && st.waiting) {
    st.waiting.push(cb);
    return;
  }
  const w = (_muStore[key] = { waiting: [cb] });
  const s = document.createElement("script");
  s.src = "cohorts/matchups/" + key + ".js";
  const done = () => {
    const r = _muStore[key].rows ? _muStore[key] : { rows: null };
    w.waiting.forEach((f) => f(r));
    if (!r.rows) delete _muStore[key];
  };
  s.onload = done;
  s.onerror = done;
  document.head.appendChild(s);
}
function matchupsView(app) {
  const c = cur();
  const intro = $(
    `<div><h1>Matchups</h1><p class="sub">Search any batter vs any bowler, or browse the biggest head-to-heads. <span id="mucount" class="dim">Loading every pair…</span></p></div>`,
  );
  app.appendChild(intro);
  ensureMatchups(c.meta.key, (st) => {
    if (state.view !== "matchups" || cur() !== c) return;
    const host = intro.parentNode;
    if (!host) return;
    const all = st.rows || c.matchups_top;
    intro.querySelector("#mucount").textContent = st.rows
      ? `${all.length.toLocaleString()} pairs with ${st.min}+ balls.`
      : "Showing the 400 biggest pairs.";
    _matchupsBody(host, c, all, st.min || 12);
  });
}
function _matchupsBody(app, c, all, minBalls) {
  const bat = [...new Set(all.map((m) => m.batter_name))].sort();
  const bowl = [...new Set(all.map((m) => m.bowler_name))].sort();
  const box = $(`<div class="panel"><div class="row">
    <div class="ac"><input id="mb" placeholder="Batter…" autocomplete="off" style="width:200px"/><div class="aclist" style="display:none"></div></div>
    <span class="dim">vs</span>
    <div class="ac"><input id="mw" placeholder="Bowler…" autocomplete="off" style="width:200px"/><div class="aclist" style="display:none"></div></div>
    <button id="clr" class="pill">clear</button></div><div id="mres" style="margin-top:12px"></div></div>`);
  app.appendChild(box);
  let selB = "",
    selW = "";
  function detail() {
    const res = box.querySelector("#mres");
    if (!selB && !selW) {
      res.innerHTML = '<span class="note">Pick a batter and/or bowler.</span>';
      return;
    }
    let rows = all.filter(
      (m) => (!selB || m.batter_name === selB) && (!selW || m.bowler_name === selW),
    );
    if (!rows.length) {
      res.innerHTML = `<span class="note">No meeting with at least ${minBalls} balls${selB && selW ? ` between ${esc(selB)} and ${esc(selW)}` : ""} in ${esc(c.meta.label)}.</span>`;
      return;
    }
    if (selB && selW && rows.length) {
      const m = rows[0];
      res.innerHTML = `<div class="grid bento"><div class="panel s12"><div class="row" style="justify-content:space-between"><h1 style="margin:0;font-size:20px">${esc(m.batter_name)} <span class="dim">vs</span> ${esc(m.bowler_name)}</h1><span class="arch" style="background:${m.dominance >= 0.55 ? "#33D17A22" : m.dominance <= 0.45 ? "#FF6B7E22" : "#8884"};color:${m.dominance >= 0.55 ? "var(--pos)" : m.dominance <= 0.45 ? "var(--neg)" : "var(--ink)"}">dominance ${m.dominance}</span></div>
        <div class="grid bento" style="margin-top:10px">${[
          ["Balls", m.balls],
          ["Runs", m.runs],
          ["Dismissals", m.outs],
          ["Strike Rate", m.sr],
          ["Average", m.avg],
        ]
          .map(
            (t) =>
              `<div class="s4"><div class="kpi"><div class="l">${t[0]}</div><div class="n">${fmtN(t[1])}</div></div></div>`,
          )
          .join("")}</div></div></div>`;
      return;
    }
    rows.sort((a, b) => b.balls - a.balls);
    res.innerHTML = "";
    res.appendChild(matchTable(rows));
    wirePlinks(res);
  }
  autocomplete(box.querySelector("#mb"), bat, (v) => {
    selB = v;
    detail();
  });
  autocomplete(box.querySelector("#mw"), bowl, (v) => {
    selW = v;
    detail();
  });
  box.querySelector("#clr").onclick = () => {
    selB = selW = "";
    box.querySelector("#mb").value = "";
    box.querySelector("#mw").value = "";
    detail();
  };
  detail();
  const br = $(
    `<div class="panel" style="margin-top:13px"><h2>Biggest head-to-heads <span class="r">by balls faced</span></h2><div id="brt" class="tscroll"></div></div>`,
  );
  br.querySelector("#brt").appendChild(matchTable(c.matchups_top.slice()));
  app.appendChild(br);
  wirePlinks(br);
}
function matchTable(rows) {
  return paginate(
    rows,
    (slice) => {
      const t = $(
        `<table><thead><tr><th>Batter</th><th>Bowler</th><th class="n">B</th><th class="n">R</th><th class="n">W</th><th class="n">SR</th><th class="n">Dom</th></tr></thead><tbody></tbody></table>`,
      );
      t.querySelector("tbody").innerHTML = slice
        .map(
          (m) =>
            `<tr><td><a class="plink" data-pid="${m.batter}">${esc(m.batter_name)}</a></td><td>${esc(m.bowler_name)}</td><td class="n">${m.balls}</td><td class="n">${m.runs}</td><td class="n">${m.outs}</td><td class="n">${m.sr}</td><td class="n"><b style="color:${m.dominance >= 0.55 ? "var(--pos)" : m.dominance <= 0.45 ? "var(--neg)" : "var(--ink)"}">${m.dominance}</b></td></tr>`,
        )
        .join("");
      setTimeout(() => wirePlinks(t), 0);
      return t;
    },
    { per: 20 },
  );
}

/* ================= RESEARCH LAB ================= */
function researchView(app) {
  const c = cur();
  app.appendChild(
    $(
      `<div><h1>Research Lab</h1><p class="sub">Plot any metric against any other. Defaults to <b>established</b> batters so players with only a few innings don't dominate - switch <b>Tier</b> to Fringe to study them separately. Players far from the trend line are flagged as outliers (looser threshold for the smaller Established pool).</p></div>`,
    ),
  );
  const opts = METRICS.map((m) => `<option value="${m[0]}">${m[1]}</option>`).join("");
  const archs = [
    ...new Set(
      Object.values(c.players)
        .map((p) => p.archetype)
        .filter(Boolean),
    ),
  ];
  const ctrl = $(`<div class="panel"><div class="ctrl">
    <label>X axis<select id="rx">${opts}</select></label>
    <label>Y axis<select id="ry">${opts}</select></label>
    <label>Min balls<input id="rmin" type="number" value="${c.meta.rate_min_bat}" style="width:90px"/></label>
    <label>Archetype<select id="rarch"><option value="">All</option>${archs.map((a) => `<option>${a}</option>`).join("")}</select></label>
    <label>Tier<select id="rtier"><option value="established">Established</option><option value="fringe">Fringe / associate</option><option value="all">All players</option></select></label>
    <label>Color<select id="rcol"><option value="arch">By archetype</option><option value="flag">Outliers only</option></select></label>
  </div><div class="grid bento"><div class="panel s8" id="rsc" style="background:var(--panel)"></div><div class="panel s4"><h2>Flagged outliers <span class="r" id="rflagn"></span></h2><div id="rflag"></div><div id="rflagpg" class="pgmini" style="margin-top:10px;justify-content:center"></div></div></div></div>`);
  app.appendChild(ctrl);
  ctrl.querySelector("#rx").value = "avg";
  ctrl.querySelector("#ry").value = "sr";
  function draw() {
    const xk = ctrl.querySelector("#rx").value,
      yk = ctrl.querySelector("#ry").value;
    const minb = +ctrl.querySelector("#rmin").value || 0,
      fa = ctrl.querySelector("#rarch").value,
      col = ctrl.querySelector("#rcol").value;
    const tier = ctrl.querySelector("#rtier").value,
      fmt = c.meta.format,
      CT = 0.45;
    let pts = Object.entries(c.players)
      .filter(
        ([id, p]) =>
          p.balls >= minb &&
          !_isId(p.name) &&
          (!fa || p.archetype === fa) &&
          (tier === "all" || cred(p, fmt, "bat") >= CT === (tier === "established")),
      )
      .map(([id, p]) => ({
        pid: id,
        name: p.name,
        arch: p.archetype,
        x: mval(p, xk),
        y: mval(p, yk),
      }))
      .filter((p) => p.x != null && p.y != null);
    const xs = pts.map((p) => p.x),
      ys = pts.map((p) => p.y),
      n = pts.length;
    let slope = 0,
      inter = ys.reduce((a, b) => a + b, 0) / (n || 1);
    if (n >= 6) {
      const mx = xs.reduce((a, b) => a + b, 0) / n,
        my = ys.reduce((a, b) => a + b, 0) / n;
      let sxy = 0,
        sxx = 0;
      for (let i = 0; i < n; i++) {
        sxy += (xs[i] - mx) * (ys[i] - my);
        sxx += (xs[i] - mx) ** 2;
      }
      slope = sxx ? sxy / sxx : 0;
      inter = my - slope * mx;
    }
    const resid = pts.map((p) => p.y - (slope * p.x + inter));
    const rm = resid.reduce((a, b) => a + b, 0) / (n || 1);
    const rsd = Math.sqrt(resid.reduce((a, b) => a + (b - rm) ** 2, 0) / (n || 1)) || 1;
    const FZ = tier === "established" ? 1.5 : 2.4;
    pts.forEach((p, i) => {
      p.z = +((resid[i] - rm) / rsd).toFixed(2);
      p.flag = Math.abs(p.z) > FZ;
    });
    ctrl.querySelector("#rsc").innerHTML =
      `<h2>${METRICS.find((m) => m[0] === xk)[1]} vs ${METRICS.find((m) => m[0] === yk)[1]} <span class="r">${n} players</span></h2>`;
    ctrl
      .querySelector("#rsc")
      .appendChild(
        scatter(
          pts,
          slope,
          inter,
          col,
          METRICS.find((m) => m[0] === xk)[1],
          METRICS.find((m) => m[0] === yk)[1],
        ),
      );
    const fl = pts.filter((p) => p.flag).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    const rflag = ctrl.querySelector("#rflag"),
      rpg = ctrl.querySelector("#rflagpg"),
      rcount = ctrl.querySelector("#rflagn");
    const fper = 14,
      fpages = Math.max(1, Math.ceil(fl.length / fper));
    let fpage = 0;
    rcount.textContent = fl.length ? `${fl.length} total` : "";
    function renderFlags() {
      const off = fpage * fper;
      rflag.innerHTML = fl.length
        ? fl
            .slice(off, off + fper)
            .map(
              (p, i) =>
                `<div class="flagchip"><span class="row" style="gap:9px"><span class="rank">${off + i + 1}</span><a class="plink" data-pid="${p.pid}">${esc(p.name)}</a></span><span class="num ${p.z > 0 ? "pos" : "neg"}">${p.z > 0 ? "+" : ""}${p.z}σ</span></div>`,
            )
            .join("")
        : '<span class="note">No outliers at this threshold.</span>';
      rpg.innerHTML =
        fpages > 1
          ? `<button class="pv">‹</button><span class="lab">${fpage + 1} / ${fpages}</span><button class="nx">›</button>`
          : "";
      const pv = rpg.querySelector(".pv"),
        nx = rpg.querySelector(".nx");
      if (pv) {
        pv.disabled = fpage === 0;
        pv.onclick = () => {
          if (fpage > 0) {
            fpage--;
            renderFlags();
          }
        };
      }
      if (nx) {
        nx.disabled = fpage >= fpages - 1;
        nx.onclick = () => {
          if (fpage < fpages - 1) {
            fpage++;
            renderFlags();
          }
        };
      }
      wirePlinks(rflag);
    }
    renderFlags();
  }
  ctrl.querySelectorAll("select,input").forEach((e) => (e.oninput = draw));
  draw();
}
/* Axis ticks: "nice" round values + labels, so charts show real numbers, not just arrows. */
function niceTicks(lo, hi, n) {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / Math.max(1, n),
    p = Math.pow(10, Math.floor(Math.log10(raw))),
    f = raw / p;
  const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p,
    out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step)
    out.push(+v.toFixed(6));
  return out;
}
function _tickFmt(v) {
  return Math.abs(v) >= 1000
    ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + "k"
    : (Math.round(v * 10) / 10).toString();
}
function axisTicksSVG(sx, sy, xr, yr, box, o) {
  o = o || {};
  const [x0, y0, x1, y1] = box,
    fs = o.fs || 9,
    col = "#A898AC",
    grid = o.grid !== false;
  let s = "";
  if (xr)
    niceTicks(xr[0], xr[1], o.nx || 5).forEach((v) => {
      const x = sx(v);
      s +=
        (grid
          ? `<line x1="${x.toFixed(1)}" y1="${y0}" x2="${x.toFixed(1)}" y2="${y1}" stroke="#241A2E"/>`
          : "") +
        `<text x="${x.toFixed(1)}" y="${y1 + 12}" text-anchor="middle" fill="${col}" font-size="${fs}">${_tickFmt(v)}</text>`;
    });
  if (yr)
    niceTicks(yr[0], yr[1], o.ny || 4).forEach((v) => {
      const y = sy(v);
      s +=
        (grid
          ? `<line x1="${x0}" y1="${y.toFixed(1)}" x2="${x1}" y2="${y.toFixed(1)}" stroke="#241A2E"/>`
          : "") +
        `<text x="${x0 - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="${col}" font-size="${fs}">${_tickFmt(v)}</text>`;
    });
  return s;
}
function scatter(pts, slope, inter, colmode, xl, yl) {
  const W = CW(640),
    H = 400,
    pad = 46;
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y);
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(...ys),
    ymax = Math.max(...ys);
  const sx = (x) => pad + ((x - xmin) / (xmax - xmin || 1)) * (W - 2 * pad),
    sy = (y) => H - pad - ((y - ymin) / (ymax - ymin || 1)) * (H - 2 * pad);
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(yl)} against ${esc(xl)}, ${pts.length} players">`;
  svg += axisTicksSVG(sx, sy, [xmin, xmax], [ymin, ymax], [pad, pad, W - pad, H - pad], { fs: 10 });
  svg += `<line x1="${sx(xmin)}" y1="${sy(slope * xmin + inter)}" x2="${sx(xmax)}" y2="${sy(slope * xmax + inter)}" stroke="#E8A93A" stroke-dasharray="5 4" opacity=".7"/>`;
  pts.forEach((p) => {
    const fill =
      colmode === "flag" ? (p.flag ? "#9B86E0" : "#3A2E45") : ARCH_COLOR[p.arch] || "#E8A93A";
    svg += `<circle class="scatter-pt" cx="${sx(p.x)}" cy="${sy(p.y)}" r="${p.flag ? 5.5 : 3.6}" fill="${fill}" opacity="${p.flag ? 1 : 0.72}" data-n="${esc(p.name).replace(/"/g, "")}" data-x="${p.x}" data-y="${p.y}" data-z="${p.z}" data-pid="${p.pid}"/>`;
  });
  svg += `<text x="${W / 2}" y="${H - 6}" fill="#BCAFC0" font-size="11" text-anchor="middle">${xl}</text><text x="11" y="${H / 2}" fill="#BCAFC0" font-size="11" text-anchor="middle" transform="rotate(-90 11 ${H / 2})">${yl}</text></svg>`;
  const el = $(`<div>${svg}</div>`);
  el.querySelectorAll(".scatter-pt").forEach((ci) => {
    ci.onmousemove = (e) =>
      showTip(
        `<b>${ci.dataset.n}</b><br>${xl}: ${ci.dataset.x}<br>${yl}: ${ci.dataset.y}<br>resid ${ci.dataset.z}σ`,
        e.clientX,
        e.clientY,
      );
    ci.onmouseleave = hideTip;
    ci.onclick = () => {
      state.player = ci.dataset.pid;
      render();
    };
  });
  return el;
}

/* ================= RECORDS (15/page paginated cards) ================= */
function _shrinkRows(c, rows, kind, asc) {
  // rank by the value actually shown; the minimum-ball qualifier (applied upstream) keeps out tiny samples
  return rows.slice().sort((a, b) => (asc ? a.value - b.value : b.value - a.value));
}
function wireBlinks(root) {
  root.querySelectorAll(".blink").forEach((a) => {
    if (a.dataset.pid)
      a.onclick = () => {
        state.player = null;
        state.bowler = a.dataset.pid;
        render();
      };
  });
}
function recCard(title, sub, rows, rowHTML, wire) {
  const per = 15,
    card = $(
      `<div class="panel s4"><h2>${title}${sub ? ` <span class="r">${sub}</span>` : ""}</h2><div class="body"></div><div class="pgmini"><button class="pv">‹</button><span class="lab"></span><button class="nx">›</button></div></div>`,
    );
  let page = 0;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const body = card.querySelector(".body"),
    lb = card.querySelector(".lab"),
    pv = card.querySelector(".pv"),
    nx = card.querySelector(".nx");
  function d() {
    const off = page * per;
    body.innerHTML = rows
      .slice(off, off + per)
      .map((x, i) => rowHTML(x, off + i))
      .join("");
    lb.textContent = `${page + 1} / ${pages}`;
    pv.disabled = page === 0;
    nx.disabled = page >= pages - 1;
    if (wire) wire(body);
  }
  pv.onclick = () => {
    if (page > 0) {
      page--;
      d();
    }
  };
  nx.onclick = () => {
    if (page < pages - 1) {
      page++;
      d();
    }
  };
  d();
  return card;
}
function recordsView(app) {
  const c = cur(),
    r = c.records,
    m = c.meta;
  app.appendChild(
    $(
      `<div><h1>Records &amp; Leaderboards</h1><p class="sub">Top 15 shown, page through the rest at the bottom of each card. Counting stats include everyone; rate stats use the ${m.rate_min_bat}+ ball qualifier.</p></div>`,
    ),
  );
  app.appendChild($(`<div class="methnote">${CRED_NOTE}</div>`));
  app.appendChild($(coverageBanner()));
  const lab = {
    most_runs: "Most Runs",
    most_hundreds: "Most Hundreds",
    most_fifties: "Most Fifties",
    most_sixes: "Most Sixes",
    most_innings: "Most Innings",
    most_wickets: "Most Wickets",
    highest_avg: "Highest Average",
    highest_sr: "Highest Strike Rate",
    best_consistency: "Most Consistent",
    best_conversion: "Best Conversion %",
    best_chase_avg: "Best Chase Average",
    best_death_sr: "Best Death-overs SR",
    highest_era_index: "Best Era-Adjusted Index",
    best_strike_rotation: "Best Strike Rotation %",
    best_acceleration: "Best Acceleration Index",
    best_pressure_sr: "Best Pressure SR (chase)",
    best_clutch: "Best Clutch Index",
    best_economy: "Best Economy",
    best_bowl_sr: "Best Bowling SR",
    best_dot_pct_bowl: "Highest Dot % (bowl)",
    best_era_index_bowl: "Best Era-Adjusted (bowl)",
    best_collapse_resist: "Best Collapse Resistance",
    most_self_reliant: "Most Self-Reliant (partners)",
  };
  const RATE_BAT = new Set([
    "highest_avg",
    "highest_sr",
    "best_consistency",
    "best_conversion",
    "best_chase_avg",
    "best_death_sr",
    "highest_era_index",
    "best_strike_rotation",
    "best_acceleration",
    "best_pressure_sr",
    "best_clutch",
    "best_collapse_resist",
    "most_self_reliant",
  ]);
  const RATE_BOWL = new Set([
    "best_economy",
    "best_bowl_sr",
    "best_dot_pct_bowl",
    "best_era_index_bowl",
  ]);
  const ASC = new Set(["best_economy", "best_bowl_sr", "most_self_reliant"]);
  const floorB = 2 * (m.rate_min_bat || 60),
    floorW = 2 * (m.rate_min_bowl || 60);
  function filterRows(k, rows) {
    if (RATE_BAT.has(k))
      return rows.filter((x) => {
        const p = c.players[x.pid];
        return p && p.balls >= floorB;
      });
    if (RATE_BOWL.has(k))
      return rows.filter((x) => {
        const p = c.bowlers[x.pid];
        return p && p.balls >= floorW;
      });
    return rows;
  }
  const g = $(`<div class="grid bento"></div>`);
  Object.keys(lab)
    .filter((k) => r[k] && filterRows(k, r[k]).length)
    .forEach((k) => {
      const card = $(
        `<div class="panel s4"><h2>${lab[k]}</h2><div class="body"></div><div class="pgmini"><button class="pv">‹</button><span class="lab"></span><button class="nx">›</button></div></div>`,
      );
      let rows = filterRows(k, r[k]);
      if (RATE_BAT.has(k) || RATE_BOWL.has(k))
        rows = _shrinkRows(c, rows, RATE_BOWL.has(k) ? "bowl" : "bat", ASC.has(k));
      let page = 0;
      const per = 15;
      const pages = Math.ceil(rows.length / per);
      const body = card.querySelector(".body"),
        lb = card.querySelector(".lab"),
        pv = card.querySelector(".pv"),
        nx = card.querySelector(".nx");
      function d() {
        const off = page * per;
        body.innerHTML = rows
          .slice(off, off + per)
          .map((x, i) => {
            const rk = off + i + 1;
            return `<div class="ledrow"><span class="row" style="gap:8px"><span class="rank ${rk <= 3 ? "r" + rk : ""}">${rk}</span><a class="plink" data-pid="${x.pid}">${esc(x.name)}</a></span><b class="num">${fmtN(x.value)}</b></div>`;
          })
          .join("");
        lb.textContent = `${page + 1} / ${pages}`;
        pv.disabled = page === 0;
        nx.disabled = page >= pages - 1;
        wirePlinks(body);
      }
      pv.onclick = () => {
        if (page > 0) {
          page--;
          d();
        }
      };
      nx.onclick = () => {
        if (page < pages - 1) {
          page++;
          d();
        }
      };
      d();
      g.appendChild(card);
    });
  if (c.partnerships && c.partnerships.length)
    g.appendChild(
      recCard(
        "Top Partnerships",
        "biggest stands",
        c.partnerships,
        (x, i) =>
          `<div class="ledrow"><span class="row" style="gap:7px;min-width:0;flex:1"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0"><a class="plink" data-pid="${x.p1}">${esc(x.n1)}</a> <span class="muted">&</span> <a class="plink" data-pid="${x.p2}">${esc(x.n2)}</a></span></span><b class="num" title="${x.balls}b · ${x.rr} rr">${x.runs}</b></div>`,
        wirePlinks,
      ),
    );
  if (c.spells && c.spells.length)
    g.appendChild(
      recCard(
        "Best Bowling Spells",
        "wickets, then economy",
        c.spells,
        (x, i) =>
          `<div class="ledrow"><span class="row" style="gap:8px"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><a class="blink" data-pid="${x.pid}">${esc(x.name)}</a></span><b class="num" title="${x.overs}ov · ${x.econ} econ">${x.wkts}/${x.runs}</b></div>`,
        wireBlinks,
      ),
    );
  {
    const fl = ((c.outliers && c.outliers.avg_vs_sr && c.outliers.avg_vs_sr.points) || [])
      .filter((p) => p.flag)
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    if (fl.length)
      g.appendChild(
        recCard(
          "Batting outliers",
          "average ↔ strike rate",
          fl,
          (p, i) =>
            `<div class="ledrow"><span class="row" style="gap:8px"><span class="rank">${i + 1}</span><a class="plink" data-pid="${p.pid}">${esc(p.name)}</a></span><span class="num ${p.z > 0 ? "pos" : "neg"}">${p.z > 0 ? "+" : ""}${p.z}σ</span></div>`,
          wirePlinks,
        ),
      );
  }
  {
    const fl = (
      (c.bowl_outliers && c.bowl_outliers.econ_vs_sr && c.bowl_outliers.econ_vs_sr.points) ||
      []
    )
      .filter((p) => p.flag)
      .sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    if (fl.length)
      g.appendChild(
        recCard(
          "Bowling outliers",
          "economy ↔ strike rate",
          fl,
          (p, i) =>
            `<div class="ledrow"><span class="row" style="gap:8px"><span class="rank">${i + 1}</span><a class="blink" data-pid="${p.pid}">${esc(p.name)}</a></span><span class="num ${p.z > 0 ? "neg" : "pos"}">${p.z > 0 ? "+" : ""}${p.z}σ</span></div>`,
          wireBlinks,
        ),
      );
  }
  app.appendChild(g);
}

/* ================= VENUES (paginated) ================= */
function venuesView(app) {
  const c = cur();
  app.appendChild(
    $(
      `<div><h1>Venues</h1><p class="sub">${c.venues.length} grounds · scoring &amp; result tendencies. Search, sort any column, page through below.</p></div>`,
    ),
  );
  const panel = $(`<div class="panel">
    <div class="toolbar"><div class="field"><span class="flab">Search</span><div class="swrap2"><input id="vq" placeholder="venue or city…"/></div></div><span class="count" id="vc"></span></div>
    <div id="vt"></div></div>`);
  app.appendChild(panel);
  const cols = [
    ["venue", "Venue", 0],
    ["city", "City", 0],
    ["matches", "Matches", 1],
    ["avg_first", "Avg 1st", 1],
    ["avg_second", "Avg 2nd", 1],
    ["bat_first_win_pct", "Bat-first win%", 1],
    ["chase_win_pct", "Chase win%", 1],
  ];
  let q = "";
  const dt = dataTable({
    cols,
    rows: c.venues.slice(),
    sortKey: "matches",
    per: 25,
    getVal: (v, k) => v[k],
    rowHTML: (v) =>
      `<tr><td>${esc(v.venue)}</td><td class="muted">${esc(v.city || "-")}</td><td class="n">${v.matches}</td><td class="n">${fmtN(v.avg_first)}</td><td class="n">${fmtN(v.avg_second)}</td><td class="n">${fmtN(v.bat_first_win_pct)}</td><td class="n">${fmtN(v.chase_win_pct)}</td></tr>`,
    empty: "no venue data",
  });
  panel.querySelector("#vt").appendChild(dt.el);
  const refresh = () => {
    const r = c.venues.filter(
      (v) => !q || ((v.venue || "") + " " + (v.city || "")).toLowerCase().includes(q),
    );
    panel.querySelector("#vc").textContent = `${r.length} shown`;
    dt.setRows(r);
  };
  refresh();
  panel.querySelector("#vq").oninput = (e) => {
    q = e.target.value.toLowerCase().trim();
    refresh();
  };
}

/* ================= ICC RANKINGS (optional, from fetch script) ================= */
function rankingsView(app) {
  const R = window.CIL_RANKINGS || { tables: [] };
  app.appendChild(
    $(
      `<div><h1>ICC Rankings</h1><p class="sub">The official rankings from <a href="https://www.icc-cricket.com/rankings" target="_blank" rel="noopener">icc-cricket.com</a>, refreshed about once a week.</p></div>`,
    ),
  );
  const tabs = R.tables || [];
  if (!tabs.length) {
    app.appendChild(
      $('<div class="cov">No rankings loaded. Run the fetch script, then reload.</div>'),
    );
    return;
  }
  const ritems = [];
  tabs.forEach((t, i) => {
    const title = String(t.title);
    const g = /teams/i.test(title) ? "Teams" : /^\s*women/i.test(title) ? "Women's" : "Men's";
    ritems.push({ v: String(i), label: title, group: g });
  });
  const bar = $(
    `<div class="row" style="gap:11px;align-items:center;margin:2px 0 16px;position:relative;z-index:40"><span class="dsctx-k">Category</span></div>`,
  );
  const out = $("<div></div>");
  const asOf = (t) => t.as_of || R.generated,
    day = (s) => {
      const d = new Date(s);
      return isNaN(d)
        ? ""
        : d.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          });
    };
  function show(i) {
    const t = tabs[i],
      rows = (t.rows || []).slice(0, 25),
      on = day(asOf(t)),
      age = Math.floor((Date.now() - new Date(asOf(t))) / 864e5);
    out.innerHTML = "";
    out.appendChild(
      $(
        `<div class="panel"><h2>${esc(t.title)} <span class="r">top ${rows.length}${on ? ` · as of ${on}` : ""}</span></h2>${age > 10 ? `<div class="note" style="margin-bottom:9px">This table is ${age} days old because the last refresh didn't go through, so the ICC's site may show newer ratings.</div>` : ""}<table class="rtbl"><thead><tr><th style="width:54px">#</th><th>${t.kind === "team" ? "Team" : "Player"}</th>${t.kind === "team" ? "" : "<th>Team</th>"}<th class="n">Rating</th></tr></thead><tbody>${rows.map((r) => `<tr><td><span class="rank ${r.rank <= 3 ? "r" + r.rank : ""}">${r.rank}</span></td><td>${esc(r.player || r.team || "")}</td>${t.kind === "team" ? "" : `<td class="muted">${esc(r.team || "")}</td>`}<td class="n">${esc(String(r.rating ?? r.points ?? ""))}</td></tr>`).join("")}</tbody></table></div>`,
      ),
    );
  }
  bar.appendChild(dropdown(ritems, "0", (v) => show(+v)));
  app.appendChild(bar);
  app.appendChild(out);
  show(0);
}

/* ================= LIVE SCORES / SCHEDULE (server /api, or snapshot global) ================= */
async function loadFeed(kind, box) {
  const g = kind === "live" ? window.CIL_LIVE : window.CIL_SCHEDULE;
  if (g) return g;
  if (!HAS_API) return null;
  // The free live server sleeps when idle and takes ~30-60 s to wake (often answering 502/503
  // meanwhile), so say so after a few seconds and retry instead of showing an empty page.
  const slow = setTimeout(() => {
    if (box && box.classList.contains("loadbox"))
      box.innerHTML =
        '<div class="spinner"></div><div>Waking up the live server… <div class="dim" style="margin-top:4px">Free hosting sleeps when nobody is using it. This can take up to a minute.</div></div>';
  }, 4000);
  try {
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(API_BASE + "/api/" + kind, { cache: "no-store" });
        if (r.ok) return await r.json();
        if (r.status < 500) break;
      } catch (e) {}
      await new Promise((res) => setTimeout(res, 5000 * (i + 1)));
    }
  } finally {
    clearTimeout(slow);
  }
  return null;
}
function setupHint(what) {
  if (location.protocol.indexOf("http") === 0 && !HAS_API)
    return `<div class="cov">No ${what} on this copy of the site: it's the static version, without the live server. Every historical stat works; live scores need <span class="num">serve.py</span> running.</div>`;
  if (location.protocol.indexOf("http") === 0)
    return `<div class="cov">Couldn't reach the live server for ${what}. It may be waking up or Cricbuzz may be rate-limiting; try again in a minute.</div>`;
  return `<div class="cov">No ${what} available yet. Start the live app server:
    <div style="margin-top:7px"><span class="num">pip install requests</span></div>
    <div><span class="num">python serve.py</span> &nbsp;then open &nbsp;<span class="num">http://127.0.0.1:5000</span></div>
    <div style="margin-top:6px">(You're currently opening the file directly, so live endpoints aren't reachable.)</div></div>`;
}
function matchCardHTML(m, clickable) {
  return `<div class="panel s6 mcard${clickable ? " cl" : ""}"${clickable && m.id ? ` data-mid="${esc(String(m.id))}" data-slug="${esc(m.slug || "")}"` : ""}>
    <h2>${esc(m.series || m.format || "Match")} <span class="r">${esc(m.status || "")}</span></h2>
    <div style="font-weight:700;margin-bottom:9px">${esc(m.title || "")}</div>
    ${(m.teams || []).map((t) => `<div class="ledrow"><span>${esc(t.name || "")}</span><b class="num">${esc(t.score || "-")}</b></div>`).join("")}
    ${m.venue ? `<div class="dim" style="margin-top:8px;font-size:12px">${esc(m.venue)}</div>` : ""}
    ${m.note ? `<div class="note" style="margin-top:7px">${esc(m.note)}</div>` : ""}
    ${clickable ? '<div class="dim" style="margin-top:9px;font-size:11px">click for match detail →</div>' : ""}</div>`;
}
function renderLiveList(box) {
  const httpMode = location.protocol.indexOf("http") === 0;
  box.className = "loadbox";
  box.innerHTML = '<div class="spinner"></div><div>Fetching live matches…</div>';
  loadFeed("live", box).then((L) => {
    box.className = "";
    box.innerHTML = "";
    if (!L) {
      box.innerHTML = setupHint("live data");
      return;
    }
    const ms = L.matches || [];
    if (!ms.length) {
      box.innerHTML = `<div class="cov">No matches are live right now${L.generated ? ` (checked ${esc(String(L.generated).slice(0, 16).replace("T", " "))} UTC)` : ""}.</div>`;
      return;
    }
    const g = $(`<div class="grid bento"></div>`);
    ms.forEach((m) => g.appendChild($(matchCardHTML(m, httpMode))));
    box.appendChild(g);
    if (httpMode)
      g.querySelectorAll(".mcard.cl").forEach(
        (c) => (c.onclick = () => showMatchDetail(box, c.dataset.mid, c.dataset.slug)),
      );
  });
}
function inningsHTML(inn) {
  const bat = (inn.batsmen || [])
    .map(
      (b) =>
        `<tr><td>${esc(b.name || "")}${b.capt ? ' <span class="dim">(c)</span>' : ""}${b.keeper ? ' <span class="dim">(wk)</span>' : ""}<div class="dim" style="font-size:11px">${esc(b.out || "")}</div></td><td class="n">${b.runs ?? ""}</td><td class="n">${b.balls ?? ""}</td><td class="n">${b.fours ?? 0}</td><td class="n">${b.sixes ?? 0}</td><td class="n">${b.sr ?? ""}</td></tr>`,
    )
    .join("");
  const bowl = (inn.bowlers || [])
    .map(
      (b) =>
        `<tr><td>${esc(b.name || "")}</td><td class="n">${b.overs ?? ""}</td><td class="n">${b.maidens ?? 0}</td><td class="n">${b.runs ?? ""}</td><td class="n">${b.wickets ?? 0}</td><td class="n">${b.econ ?? ""}</td></tr>`,
    )
    .join("");
  const fow = (inn.fow || [])
    .map((w) => `${w.runs}-${w.nbr} <span class="dim">(${esc(w.name || "")}, ${w.over})</span>`)
    .join(" · ");
  return `<div class="panel" style="margin-top:13px"><h2>${esc(inn.battingTeam || "Innings")} <span class="r">${inn.runs ?? 0}/${inn.wickets ?? 0} (${inn.overs ?? 0} ov)${inn.runRate ? ` · RR ${inn.runRate}` : ""}</span></h2>
    <table class="sc"><thead><tr><th>Batter</th><th class="n">R</th><th class="n">B</th><th class="n">4s</th><th class="n">6s</th><th class="n">SR</th></tr></thead><tbody>${bat}</tbody></table>
    <div class="dim" style="font-size:12px;margin:8px 0 0">Extras ${inn.extras ?? 0}${fow ? ` &nbsp;·&nbsp; FoW: ${fow}` : ""}</div>
    <div class="sechead" style="margin:14px 0 7px">Bowling</div>
    <table class="sc"><thead><tr><th>Bowler</th><th class="n">O</th><th class="n">M</th><th class="n">R</th><th class="n">W</th><th class="n">Econ</th></tr></thead><tbody>${bowl}</tbody></table></div>`;
}
function squadsHTML(squads) {
  if (!squads || !squads.length) return "";
  return `<div class="panel" style="margin-top:13px"><h2>Playing XI</h2><div class="grid" style="grid-template-columns:1fr 1fr;gap:20px;margin-top:6px">${squads.map((sq) => `<div><div class="trh" style="margin-bottom:8px">${esc(sq.team)}</div>${(sq.players || []).map((p) => `<div class="xirow"><a class="plink" data-name="${esc(p.name || "")}">${esc(p.name || "")}</a><span class="dim">${p.capt ? "(c) " : ""}${p.keeper ? "(wk) " : ""}${esc(p.role || "")}</span></div>`).join("")}</div>`).join("")}</div></div>`;
}
/* What happened off one ball, from Cricbuzz's commentary line: '4', '6', 'W', '•', '1', 'wd', 'nb', '1lb'... */
function ballOutcome(c) {
  const ev = (c.events || []).map(String),
    t = String(c.text || "").replace(/<[^>]+>/g, "");
  if (ev.some((e) => /wicket|out/i.test(e)) || /,\s*out\b/i.test(t)) return "W";
  if (ev.includes("six") || /,\s*SIX/i.test(t)) return "6";
  if (ev.includes("four") || /,\s*FOUR/i.test(t)) return "4";
  let m = /,\s*(\d+)?\s*(wides?|no ball|leg byes?|byes?)/i.exec(t);
  if (m) {
    const n = m[1] || "",
      k = m[2].toLowerCase();
    return k.startsWith("wide")
      ? n && n !== "1"
        ? n + "wd"
        : "wd"
      : k.startsWith("no")
        ? "nb"
        : (n || "1") + (k.startsWith("leg") ? "lb" : "b");
  }
  m = /,\s*(\d+)\s*runs?/i.exec(t);
  if (m) return m[1];
  if (/,\s*no run/i.test(t)) return "•";
  return null;
}
const ballChip = (o) =>
  `<span class="bchip ${o === "W" ? "bw" : o === "6" ? "b6" : o === "4" ? "b4" : o === "•" ? "b0" : /[a-z]/.test(o) ? "bx" : ""}">${esc(o)}</span>`;
/* The latest few overs as rows of ball chips, newest first. */
function recentOversHTML(list) {
  const overs = [],
    seen = {};
  for (const c of list) {
    if (c.ball == null || isNaN(parseFloat(c.ball))) continue;
    const o = ballOutcome(c);
    if (!o) continue;
    const k = (c.inn || "") + ":" + Math.floor(parseFloat(c.ball));
    if (!seen[k]) {
      if (overs.length >= 3) break;
      seen[k] = { no: Math.floor(parseFloat(c.ball)) + 1, balls: [] };
      overs.push(seen[k]);
    }
    seen[k].balls.unshift(o);
  }
  if (!overs.length) return "";
  const runs = (b) =>
    b.reduce(
      (a, o) =>
        a +
        (o === "W" || o === "•"
          ? 0
          : /^\d+$/.test(o)
            ? +o
            : /^(\d+)/.test(o)
              ? +o.match(/^(\d+)/)[1]
              : 1),
      0,
    );
  return `<div class="panel recentov"><h2>Recent overs</h2>${overs.map((ov) => `<div class="rov"><span class="rov-n">Over ${ov.no}</span><span class="rov-b">${ov.balls.map(ballChip).join("")}</span><span class="rov-r num">${runs(ov.balls)}</span></div>`).join("")}</div>`;
}
function commentaryHTML(d) {
  const list = (d && d.commentary) || [];
  const full = !!(d && d.full);
  if (!list.length) return '<div class="cov">No commentary available.</div>';
  const note = full
    ? '<div class="dim" style="text-align:center;font-size:11px;margin-bottom:6px">Full ball-by-ball - built up live while the app watches the match</div>'
    : '<div class="dim" style="text-align:center;font-size:11px;margin-bottom:6px">Latest overs - commentary fills in as the match progresses (keep the app open)</div>';
  const cls = (ev) => {
    ev = ev || [];
    return ev.includes("six")
      ? "ev6"
      : ev.includes("four")
        ? "ev4"
        : ev.some((e) => /wicket|out/.test(e))
          ? "evw"
          : "";
  };
  return `${recentOversHTML(list)}<div class="panel" style="margin-top:13px">${note}<div class="comm">${list
    .map((c) => {
      const ov = c.over
        ? `<div class="comm-over"><span>Over ${esc(String(c.over.over ?? ""))}</span><span class="num">${esc(c.over.team || "")} ${esc(c.over.score || "")}</span></div>`
        : "";
      const bo = c.ball != null ? ballOutcome(c) : null;
      const bn =
        c.ball != null
          ? `<div class="comm-bn">${esc(String(c.ball))}${bo ? ballChip(bo) : ""}</div>`
          : '<div class="comm-bn"></div>';
      return `${ov}<div class="comm-row ${cls(c.events)}">${bn}<div class="comm-tx">${c.text || ""}</div></div>`;
    })
    .join("")}</div></div>`;
}
function factsHTML(list) {
  if (!list || !list.length) return '<div class="cov">No match info available.</div>';
  return `<div class="panel" style="margin-top:13px"><h2>Match Info</h2><div class="facts" style="margin-top:6px">${list.map((f) => `<div class="fact-row"><span class="fact-k">${esc(f.label)}</span><span class="fact-v">${esc(f.value)}</span></div>`).join("")}</div></div>`;
}
function showMatchDetail(box, mid, slug) {
  const enc = encodeURIComponent,
    q = "id=" + enc(mid) + (slug ? "&slug=" + enc(slug) : "");
  box.className = "loadbox";
  box.innerHTML = '<div class="spinner"></div><div>Loading match…</div>';
  fetch(API_BASE + "/api/match?" + q, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((m) => {
      box.className = "";
      if (!m) {
        box.innerHTML = '<div class="cov">Could not load this match.</div>';
        return;
      }
      box.innerHTML = "";
      const mw = $('<div class="mdetail"></div>');
      box.appendChild(mw);
      const topbar = $(
        `<div class="row" style="gap:9px;align-items:center;margin-bottom:10px"><button class="pill" id="mback">← back</button><span class="dim" id="mstate"></span></div>`,
      );
      mw.appendChild(topbar);
      const summ = $('<div class="panel"></div>');
      mw.appendChild(summ);
      function fillSummary() {
        topbar.querySelector("#mstate").textContent = `${m.format || ""} · ${m.state || ""}`;
        summ.innerHTML = `<h2>${esc(m.series || "")} <span class="r">${esc(m.status || "")}</span></h2>
      <div style="font-weight:700;font-size:16px;margin:4px 0 12px">${esc(m.title || "")}</div>
      ${(m.teams || []).map((t) => `<div class="ledrow" style="font-size:14px"><span>${esc(t.name || "")}</span><b class="num">${esc(t.score || "-")}</b></div>`).join("")}
      ${m.venue ? `<div class="dim" style="margin-top:8px">${esc(m.venue)}${m.date ? ` · ${esc(m.date)} ${esc(m.time || "")}` : ""}</div>` : ""}`;
      }
      fillSummary();
      const tabs = [
        ["info", "Info"],
        ["comm", "Commentary"],
      ];
      if ((m.innings || []).length) tabs.push(["score", "Scorecard"]);
      if ((m.squads || []).length) tabs.push(["squads", "Playing XI"]);
      const tabbar = $(
        `<div class="mtabs">${tabs.map((t, i) => `<button class="mtab${i === 0 ? " on" : ""}" data-t="${t[0]}">${t[1]}</button>`).join("")}</div>`,
      );
      const content = $('<div class="mtab-body" style="margin-top:12px"></div>');
      mw.appendChild(tabbar);
      mw.appendChild(content);
      const cache = {};
      let innIdx = 0;
      function renderScore() {
        const inns = m.innings || [];
        const subs =
          inns.length > 1
            ? `<div class="rsel" style="margin-bottom:12px">${inns.map((x, i) => `<button class="pill innpill${i === innIdx ? " on" : ""}" data-i="${i}">${esc(x.battingTeam || "Innings " + (i + 1))}</button>`).join("")}</div>`
            : "";
        content.innerHTML = subs + inningsHTML(inns[innIdx] || {});
        content.querySelectorAll(".innpill").forEach(
          (b) =>
            (b.onclick = () => {
              innIdx = +b.dataset.i;
              renderScore();
            }),
        );
      }
      function wireXI() {
        content.querySelectorAll(".xirow .plink").forEach(
          (a) =>
            (a.onclick = () => {
              const inp = document.getElementById("search");
              if (inp) {
                inp.value = a.dataset.name;
                inp.oninput && inp.oninput();
              }
            }),
        );
      }
      function lazy(key, url, build) {
        content.innerHTML =
          '<div class="loadbox"><div class="spinner"></div><div>Loading…</div></div>';
        if (cache[key] != null) {
          content.innerHTML = cache[key];
          return;
        }
        fetch(url, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            cache[key] = build(d);
            content.innerHTML = cache[key];
          })
          .catch(() => {
            content.innerHTML = '<div class="cov">Could not load.</div>';
          });
      }
      let commTimer = null;
      function stopComm() {
        if (commTimer) {
          clearInterval(commTimer);
          commTimer = null;
        }
      }
      function loadComm(live) {
        if (!live) {
          content.innerHTML =
            '<div class="loadbox"><div class="spinner"></div><div>Loading…</div></div>';
        }
        fetch(API_BASE + "/api/commentary?" + q, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            content.innerHTML = commentaryHTML(d);
          })
          .catch(() => {
            if (!live) content.innerHTML = '<div class="cov">Could not load.</div>';
          });
      }
      function showTab(t) {
        stopComm();
        tabbar
          .querySelectorAll(".mtab")
          .forEach((b) => b.classList.toggle("on", b.dataset.t === t));
        if (t === "score") renderScore();
        else if (t === "squads") {
          content.innerHTML = squadsHTML(m.squads);
          wireXI();
        } else if (t === "comm") {
          loadComm(false);
          commTimer = regTimer(setInterval(() => loadComm(true), 20000));
        } else if (t === "info")
          lazy("info", API_BASE + "/api/facts?" + q, (d) => factsHTML(d && d.facts));
      }
      const liveish = /progress|innings break|rain|delay|drinks|tea|lunch|stumps|\blive\b/i.test(
        (m.state || "") + " " + (m.status || ""),
      );
      let scoreTimer = null;
      function stopScore() {
        if (scoreTimer) {
          clearInterval(scoreTimer);
          scoreTimer = null;
        }
      }
      function refreshScore() {
        fetch(API_BASE + "/api/match?" + q, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((nm) => {
            if (!nm) return;
            m.teams = nm.teams || m.teams;
            m.status = nm.status || m.status;
            m.state = nm.state || m.state;
            m.innings = nm.innings || m.innings;
            fillSummary();
          })
          .catch(() => {});
      }
      if (liveish) scoreTimer = regTimer(setInterval(refreshScore, 25000));
      tabbar.querySelectorAll(".mtab").forEach((b) => (b.onclick = () => showTab(b.dataset.t)));
      showTab(tabs[0][0]);
      box.querySelector("#mback").onclick = () => {
        stopComm();
        stopScore();
        renderLiveList(box);
      };
    })
    .catch(() => {
      box.className = "";
      box.innerHTML = '<div class="cov">Could not load this match.</div>';
    });
}
function liveView(app) {
  app.appendChild(
    $(
      `<div><h1>Live Scores</h1><p class="sub">Matches in progress - click any match for detail. Data via Cricbuzz.</p></div>`,
    ),
  );
  const box = $("<div></div>");
  app.appendChild(box);
  renderLiveList(box);
}
function prettyDate(d) {
  if (!d) return "Date TBC";
  const dt = new Date(d + "T00:00:00");
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
function scheduleView(app) {
  app.appendChild(
    $(
      `<div><h1>Upcoming Schedule</h1><p class="sub">Upcoming international &amp; domestic fixtures, via Cricbuzz.</p></div>`,
    ),
  );
  const box = $(
    '<div class="loadbox"><div class="spinner"></div><div>Fetching fixtures…</div></div>',
  );
  app.appendChild(box);
  loadFeed("schedule", box).then((S) => {
    box.classList.remove("loadbox");
    box.innerHTML = "";
    if (!S) {
      box.innerHTML = setupHint("schedule data");
      return;
    }
    const ms = S.matches || [];
    if (!ms.length) {
      box.innerHTML = '<div class="cov">No upcoming fixtures found.</div>';
      return;
    }
    const groups = {};
    const order = [];
    ms.forEach((m) => {
      const d = m.date || "";
      if (!groups[d]) {
        groups[d] = [];
        order.push(d);
      }
      groups[d].push(m);
    });
    order.sort();
    const wrap = $('<div class="schd"></div>');
    order.forEach((d) => {
      const sec = $(
        `<div class="schd-day"><div class="schd-date">${esc(prettyDate(d))} <span class="dim">· ${groups[d].length} match${groups[d].length > 1 ? "es" : ""}</span></div></div>`,
      );
      groups[d].forEach((m) =>
        sec.appendChild(
          $(`<div class="schd-row">
        <div class="schd-time num">${esc(m.time || "-")}</div>
        <div class="schd-main"><div class="schd-title">${esc(m.title || "")}</div><div class="schd-sub dim">${esc(m.series || "")}</div></div>
        <div class="schd-venue dim">${esc(m.venue || "")}</div></div>`),
        ),
      );
      wrap.appendChild(sec);
    });
    box.appendChild(wrap);
  });
}

/* ================= helpers ================= */
function wirePlinks(root) {
  root.querySelectorAll(".plink").forEach((a) => {
    if (a.dataset.pid) {
      a.onclick = () => {
        state.player = a.dataset.pid;
        render();
      };
      if (!a.hasAttribute("href"))
        a.setAttribute(
          "href",
          "#c=" + encodeURIComponent(state.cohort) + "&p=" + encodeURIComponent(a.dataset.pid),
        );
    }
  });
}
/* .plink anchors get a real deep-link href, so Tab/Enter reach them and middle/ctrl-click opens
   a new tab. A plain click is handled in-app by onclick; stop the default hash jump there. */
document.addEventListener(
  "click",
  (e) => {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const a = e.target.closest && e.target.closest("a.plink[data-pid]");
    if (a) e.preventDefault();
  },
  true,
);
function autocomplete(inp, items, onpick) {
  const list = inp.parentElement.querySelector(".aclist");
  const lid = "ac" + Math.random().toString(36).slice(2, 8);
  list.id = lid;
  list.setAttribute("role", "listbox");
  inp.setAttribute("role", "combobox");
  inp.setAttribute("aria-autocomplete", "list");
  inp.setAttribute("aria-controls", lid);
  inp.setAttribute("aria-expanded", "false");
  if (!inp.getAttribute("aria-label") && inp.placeholder)
    inp.setAttribute("aria-label", inp.placeholder.replace(/…$/, ""));
  let kb = -1;
  const show = (v) => {
    list.style.display = v ? "block" : "none";
    inp.setAttribute("aria-expanded", v ? "true" : "false");
    if (!v) {
      kb = -1;
      inp.removeAttribute("aria-activedescendant");
    }
  };
  const pick = (d) => {
    if (!d) return;
    inp.value = d.textContent;
    show(false);
    onpick(d.textContent);
  };
  inp.oninput = () => {
    const q = inp.value.toLowerCase().trim();
    if (!q) {
      show(false);
      onpick("");
      return;
    }
    const hits = items.filter((x) => x.toLowerCase().includes(q)).slice(0, 12);
    kb = -1;
    list.innerHTML =
      hits.map((x, i) => `<div role="option" id="${lid}-${i}">${esc(x)}</div>`).join("") ||
      '<div class="muted">no match</div>';
    show(true);
    list.querySelectorAll("div[role=option]").forEach((d) => (d.onclick = () => pick(d)));
  };
  inp.onkeydown = (e) => {
    const os = [...list.querySelectorAll("div[role=option]")];
    if (e.key === "Escape") {
      show(false);
      return;
    }
    if (!os.length || list.style.display === "none") return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      kb = (kb + (e.key === "ArrowDown" ? 1 : -1) + os.length) % os.length;
      os.forEach((o, i) => {
        o.classList.toggle("kb", i === kb);
        o.setAttribute("aria-selected", i === kb);
      });
      inp.setAttribute("aria-activedescendant", os[kb].id);
      os[kb].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(os[kb >= 0 ? kb : 0]);
    }
  };
  inp.onblur = () => setTimeout(() => show(false), 180);
}
function setupSearch() {
  const inp = document.getElementById("search"),
    res = document.getElementById("searchAc");
  if (!inp) return;
  const PAGES = [
    ["players", "Batters"],
    ["teams", "Teams"],
    ["compare", "Compare"],
    ["matchups", "Matchups"],
    ["network", "Network"],
    ["venues", "Venues"],
    ["records", "Records"],
    ["research", "Research Lab"],
    ["live", "Live Scores"],
    ["schedule", "Schedule"],
  ];
  inp.oninput = () => {
    const q = inp.value.toLowerCase().trim();
    if (!q) {
      res.style.display = "none";
      res.innerHTML = "";
      return;
    }
    const c = cur(),
      out = [];
    if (c && c.players)
      Object.entries(c.players)
        .filter(([id, p]) => p.name.toLowerCase().includes(q))
        .slice(0, 6)
        .forEach(([id, p]) => {
          const b = (c.bowlers || {})[id] || {},
            bits = [
              p.team,
              (p.runs || 0).toLocaleString() + " runs",
              b.wickets ? b.wickets + (b.wickets === 1 ? " wkt" : " wkts") : null,
            ].filter(Boolean);
          out.push(
            `<div class="sr" data-t="player" data-k="${id}"><span class="srt">Player</span>${esc(p.name)} <span class="dim">· ${esc(bits.join(" · "))}</span></div>`,
          );
        });
    ((window.CIL_INDEX && CIL_INDEX.cohorts) || [])
      .filter((x) => x.label.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((x) =>
        out.push(
          `<div class="sr" data-t="cohort" data-k="${x.key}"><span class="srt">Dataset</span>${esc(x.label)} <span class="dim">· ${(x.format || "").toUpperCase()}</span></div>`,
        ),
      );
    if (c && c.venues)
      c.venues
        .filter((v) => (v.venue || "").toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((v) =>
          out.push(
            `<div class="sr" data-t="page" data-k="venues"><span class="srt">Venue</span>${esc(v.venue)}${v.city ? ` <span class="dim">· ${esc(v.city)}</span>` : ""}</div>`,
          ),
        );
    PAGES.filter((pg) => pg[1].toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((pg) =>
        out.push(
          `<div class="sr" data-t="page" data-k="${pg[0]}"><span class="srt">Page</span>${pg[1]}</div>`,
        ),
      );
    res.innerHTML = out.join("") || '<div class="muted" style="padding:9px 12px">no matches</div>';
    res.style.display = "block";
    res.querySelectorAll(".sr").forEach(
      (d) =>
        (d.onclick = () => {
          const t = d.dataset.t,
            k = d.dataset.k;
          res.style.display = "none";
          inp.value = "";
          if (t === "player") state.player = k;
          else if (t === "cohort") {
            state.cohort = k;
            state.player = null;
            state.bowler = null;
            state.venue = state.team = state.match = null;
          } else if (t === "page") {
            state.view = k;
            state.player = null;
            state.bowler = null;
            state.venue = state.team = state.match = null;
          }
          render();
        }),
    );
  };
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".ac")) res.style.display = "none";
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      inp.focus();
    }
  });
}

/* ===================== v2 INTELLIGENCE HOMEPAGE (overrides earlier homeView) ===================== */
function _conf(n, hi, mid) {
  return n >= hi ? "High" : n >= mid ? "Medium" : "Low";
}
function discovery(c) {
  const m = c.meta,
    P = c.players || {},
    lab = compLabel(m);
  const B = (k, f, d, need) => _board(c, k, f, d, need) || [];
  const T = [];
  let x, p;
  if ((x = B("bat", "collapse_resist", "desc", "collapse_balls")[0]) && x.value > 105) {
    p = P[x.pid] || {};
    T.push({
      pid: x.pid,
      head: `${x.name} barely flinches in a collapse`,
      body: `Keeps a strike rate <b>${x.value - 100}% above their own norm</b> once the innings is 3+ wickets down - the most collapse-proof batter in ${lab}.`,
      conf: _conf(p.collapse_balls || 0, 800, 300),
    });
  }
  if ((x = B("bat", "pressure_sr", "desc")[0]) && x.value > 105) {
    p = P[x.pid] || {};
    T.push({
      pid: x.pid,
      head: `${x.name} speeds up when it matters most`,
      body: `Scores <b>${x.value - 100}% faster under pressure</b> than in routine passages - the highest pressure strike rate in ${lab}.`,
      conf: _conf(p.pressure_balls || 0, 1500, 500),
    });
  }
  if ((x = B("bat", "era_index", "desc")[0]) && x.value > 105) {
    p = P[x.pid] || {};
    T.push({
      pid: x.pid,
      head: `${x.name} towers over their era`,
      body: `Outperforms the typical ${lab} batter of the same period by <b>${x.value - 100}%</b> on an era-adjusted basis.`,
      conf: _conf(p.balls || 0, 3000, 1000),
    });
  }
  if ((x = B("bat", "win_sr_ratio", "desc")[0]) && x.value > 103)
    T.push({
      pid: x.pid,
      head: `${x.name} shows up on the big day`,
      body: `Lifts strike rate <b>${x.value - 100}% in wins</b> versus the rest - the biggest winning-day gear-change in ${lab}.`,
      conf: "Medium",
    });
  if ((x = B("bat", "clutch_index", "desc")[0]) && x.value > 105)
    T.push({
      pid: x.pid,
      head: `${x.name} is the clutch leader of ${lab}`,
      body: `A clutch index of <b>${x.value}</b> - runs keep flowing precisely as wickets tumble at the other end.`,
      conf: "High",
    });
  if ((x = B("bat", "partner_dep", "asc")[0])) {
    p = P[x.pid] || {};
    if (p.top_partner)
      T.push({
        pid: x.pid,
        head: `${x.name} carries the innings alone`,
        body: `The least partner-dependent batter in ${lab} - only <b>${p.top_partner_share}%</b> of runs came in stands with ${esc(p.top_partner)}.`,
        conf: "High",
      });
  }
  if ((x = B("bowl", "bowl_sr", "asc")[0]))
    T.push({
      pid: x.pid,
      head: `${x.name} strikes faster than anyone`,
      body: `Takes a wicket every <b>${x.value} balls</b> - the sharpest strike rate among frontline bowlers in ${lab}.`,
      conf: "High",
    });
  const good = T.filter((t) => t.conf !== "Low");
  const pool = good.length ? good : T;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
function scatterSVG(c) {
  const o = c.outliers && c.outliers.avg_vs_sr;
  if (!o || !o.points || !o.points.length) return '<div class="note">No data.</div>';
  const pts = o.points.filter((p) => !_isId(p.name)),
    W = CW(560),
    H = 300,
    pad = 42;
  if (!pts.length) return '<div class="note">No data.</div>';
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y);
  const xmin = Math.min(...xs),
    xmax = Math.max(...xs),
    ymin = Math.min(...ys),
    ymax = Math.max(...ys);
  const X = (v) => pad + ((v - xmin) / (xmax - xmin || 1)) * (W - 2 * pad),
    Y = (v) => H - pad - ((v - ymin) / (ymax - ymin || 1)) * (H - 2 * pad);
  const dots = pts
    .map((p) => {
      const fl = p.flag;
      return `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${fl ? 4.4 : 2.3}" fill="${fl ? "var(--wk)" : "#E8A93A"}" fill-opacity="${fl ? 0.95 : 0.38}" ${p.pid ? `class="spt" data-pid="${p.pid}"` : ""}><title>${esc(p.name)} - avg ${p.x}, SR ${p.y}</title></circle>`;
    })
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">
    ${axisTicksSVG(X, Y, [xmin, xmax], [ymin, ymax], [pad, pad, W - pad, H - pad])}
    <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/><line x1="${pad}" y1="${pad}" x2="${pad}" y2="${H - pad}" stroke="#3D3048"/>
    <text x="${W / 2}" y="${H - 4}" text-anchor="middle" fill="#978BA0" font-size="10">Average →</text>
    <text x="10" y="${H / 2}" transform="rotate(-90 10 ${H / 2})" text-anchor="middle" fill="#978BA0" font-size="10">Strike rate →</text>
    ${dots}</svg>`;
}
function galaxySVG(c) {
  const ps = Object.entries(c.players || {})
    .filter(([id, p]) => p.qualified && p.pct && p.pct.sr != null && p.pct.avg != null)
    .sort((a, b) => (b[1].runs || 0) - (a[1].runs || 0))
    .slice(0, 220);
  if (!ps.length) return '<div class="note">No data.</div>';
  const W = CW(560),
    H = 320,
    pad = 36;
  const X = (v) => pad + (v / 100) * (W - 2 * pad),
    Y = (v) => H - pad - (v / 100) * (H - 2 * pad);
  const dots = ps
    .map(
      ([id, p]) =>
        `<circle cx="${X(p.pct.sr).toFixed(1)}" cy="${Y(p.pct.avg).toFixed(1)}" r="3.5" fill="${ARCH_COLOR[p.archetype] || "#9AA0A8"}" fill-opacity="0.78" class="spt" data-pid="${id}"><title>${esc(p.name)} - ${p.archetype || ""} (avg %ile ${p.pct.avg}, SR %ile ${p.pct.sr})</title></circle>`,
    )
    .join("");
  const leg = Object.keys(ARCH_COLOR)
    .map((k) => `<span><span class="sw" style="background:${ARCH_COLOR[k]}"></span>${k}</span>`)
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">
    ${axisTicksSVG(X, Y, [0, 100], [0, 100], [pad, pad, W - pad, H - pad], { nx: 4, ny: 4 })}
    <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/><line x1="${pad}" y1="${pad}" x2="${pad}" y2="${H - pad}" stroke="#3D3048"/>
    <text x="${W / 2}" y="${H - 4}" text-anchor="middle" fill="#978BA0" font-size="10">Strike-rate percentile →</text>
    <text x="10" y="${H / 2}" transform="rotate(-90 10 ${H / 2})" text-anchor="middle" fill="#978BA0" font-size="10">Average percentile →</text>
    ${dots}</svg><div class="legend" style="margin-top:8px">${leg}</div>`;
}
function wireSpt(root) {
  root.querySelectorAll(".spt").forEach((e) => {
    const id = e.getAttribute("data-pid");
    if (id) {
      e.style.cursor = "pointer";
      e.onclick = () => {
        state.player = id;
        render();
      };
    }
  });
}
function homeView(app) {
  const c = cur(),
    m = c.meta,
    r = c.records || {},
    lab = compLabel(m);
  const d = discovery(c);
  const hero = $(`<div class="dhero">
    
    <div class="dh-lbl">Discovery</div>
    ${
      d
        ? `<div class="dh-head">${esc(d.head)}</div><div class="dh-body">${d.body}</div>
       <div class="dh-meta"><span class="conf conf-${d.conf.toLowerCase()}">Confidence · ${d.conf}</span><span class="dim">${lab}</span></div>`
        : `<div class="dh-head">Select a competition to surface a discovery.</div>`
    }</div>`);
  if (d && d.pid) {
    const go = () => {
      state.player = d.pid;
      render();
    };
    hero.onclick = go;
    hero.tabIndex = 0;
    hero.setAttribute("role", "link");
    hero.setAttribute("aria-label", "Open " + (d.head || "this player"));
    hero.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    };
  }
  if (d) {
    hero._disc = d;
  }
  app.appendChild(hero);
  const cols = [
    {
      ic: icn("bolt"),
      t: "Most clutch",
      u: "knockout SR vs overall, ×100",
      b: ["bat", "clutch_index", "desc"],
      none: "No batter has faced enough balls in knockout matches here.",
    },
    {
      ic: icn("shield"),
      t: "Collapse-proof",
      u: "SR after a collapse vs overall, ×100",
      b: ["bat", "collapse_resist", "desc", "collapse_balls"],
      none: "Not calculated for this competition.",
    },
    {
      ic: icn("target"),
      t: "Strike bowlers",
      u: "balls per wicket",
      b: ["bowl", "bowl_sr", "asc"],
    },
  ];
  const trend = $(
    `<div class="panel" style="margin-top:14px"><div class="sechead" style="margin:0 0 12px">Trending research ${infoIcon(SHRINK_TIP)}</div><div class="trend"></div></div>`,
  );
  trend.querySelector(".trend").innerHTML = cols
    .map((col) => {
      const rows = _board(c, col.b[0], col.b[1], col.b[2], col.b[3]).slice(0, 5);
      const dp = Math.min(
          2,
          Math.max(0, ...rows.map((v) => (String(v.value).split(".")[1] || "").length)),
        ),
        f = (v) => (+v).toFixed(dp);
      return `<div class="trcol"><div class="trh">${col.ic} ${col.t}</div>${col.u ? `<div class="tru">${col.u}</div>` : ""}${rows.length ? `<div class="trrow trhead" aria-hidden="true"><span class="rank"></span><span class="plink"></span><span class="num">Score</span><span class="raw">Raw</span></div>` : ""}${rows.map((x, i) => `<div class="trrow"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><a class="plink" data-pid="${x.pid}">${esc(x.name)}</a><b class="num" title="Confidence-adjusted score">${f(x.adj)}</b><span class="raw num" title="Raw value">${f(x.value)}</span></div>`).join("") || `<div class="note">${col.none || "No data for this competition."}</div>`}</div>`;
    })
    .join("");
  app.appendChild(trend);
  const viz = $(`<div class="grid bento" style="margin-top:14px"></div>`);
  viz.appendChild(
    $(
      `<div class="panel s6"><h2>Outlier map <span class="r">average against strike rate, outliers in pink</span></h2>${scatterSVG(c)}</div>`,
    ),
  );
  viz.appendChild(
    $(
      `<div class="panel s6"><h2>Archetype galaxy <span class="r">every qualified batter, by percentile</span></h2>${galaxySVG(c)}</div>`,
    ),
  );
  app.appendChild(viz);
  app.appendChild($(`<div class="methnote">${HOME_NOTE}</div>`));
  const avail = DISCOVER.filter((x) => _board(c, x.kind, x.f, x.dir, x.need).length);
  const dwrap = $(
    `<div><div class="sechead">Explore by trait ${infoIcon(SHRINK_TIP)}</div><div class="disc"></div><div id="ddpanel"></div></div>`,
  );
  dwrap.querySelector(".disc").innerHTML = avail
    .map((x, i) => {
      const top = _board(c, x.kind, x.f, x.dir, x.need)[0] || {};
      return `<div class="dcard" data-i="${i}" title="${esc(x.d || "")}"><div class="dic">${x.ic}</div><div class="dt">${x.t}</div><div class="dtop"><span>${esc(top.name || "")}</span> <b class="num">${top.value ?? ""}</b></div></div>`;
    })
    .join("");
  app.appendChild(dwrap);
  const dd = dwrap.querySelector("#ddpanel");
  dwrap.querySelectorAll(".dcard").forEach(
    (card) =>
      (card.onclick = () => {
        const x = avail[+card.dataset.i],
          rows = _board(c, x.kind, x.f, x.dir, x.need).slice(0, 20),
          mx = Math.max(...rows.map((v) => Math.abs(v.value) || 0), 1);
        dwrap.querySelectorAll(".dcard").forEach((z) => z.classList.toggle("on", z === card));
        const dp = Math.min(
            2,
            Math.max(0, ...rows.map((v) => (String(v.value).split(".")[1] || "").length)),
          ),
          fx = (v) => (+v).toFixed(dp);
        const ad = rows.map((v) => v.adj),
          lo = Math.min(...ad),
          hi = Math.max(...ad),
          asc = x.dir === "asc",
          w = (v) => 12 + 88 * (hi === lo ? 1 : (asc ? hi - v.adj : v.adj - lo) / (hi - lo));
        dd.innerHTML = `<div class="panel" style="margin-top:12px"><h2>${x.ic} ${x.t} <span class="r">${x.d}, ${lab}</span></h2><div class="minibar ddhead" aria-hidden="true"><span class="rank"></span><span></span><span></span><span class="num">Score</span><span class="raw">Raw</span></div>${rows.map((v, i) => `<div class="minibar ddrow"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span><a class="plink" data-pid="${v.pid}">${esc(v.name)}</a><div class="bar"><span style="width:${w(v).toFixed(1)}%"></span></div><span class="num" title="Confidence-adjusted score">${fx(v.adj)}</span><span class="raw num" title="Raw value">${fx(v.value)}</span></div>`).join("")}<p class="note" style="margin-top:10px">Bars show the confidence-adjusted score, relative to the rest of this list.</p></div>`;
        wirePlinks(dd);
        if (dd.scrollIntoView) dd.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }),
  );
  // key competitions as cards; the rest live in the header dropdown
  const KEY = [
    "t20i_men",
    "odi_men",
    "test_men",
    "t20i_women",
    "odi_women",
    "test_women",
    "indian_premier_league",
    "big_bash_league",
    "caribbean_premier_league",
    "the_hundred",
    "sa20",
    "vitality_blast",
    "county_championship",
    "bangladesh_premier_league",
    "major_league_cricket",
  ];
  const byKey = {};
  IDX.cohorts.forEach((x) => (byKey[x.key] = x));
  let keyCohorts = KEY.map((k) => byKey[k]).filter(Boolean);
  if (keyCohorts.length < 10) keyCohorts = IDX.cohorts.slice(0, 12);
  const rest = IDX.cohorts.length - keyCohorts.length;
  const sw = $(
    `<div><div class="sechead">Competitions <span class="dim">· ${keyCohorts.length} shown${rest > 0 ? ` · ${rest} more in the selector above` : ""}</span></div><div class="cohort-cards"></div></div>`,
  );
  sw.querySelector(".cohort-cards").innerHTML = keyCohorts
    .map(
      (mm) =>
        `<div class="ccard${mm.key === state.cohort ? " on" : ""}" data-k="${mm.key}"><span class="fmtpill" style="background:${FMT_COLOR[mm.format] || "#888"}22;color:${FMT_COLOR[mm.format] || "#aaa"}">${(mm.format || "").toUpperCase()}</span><div class="t">${esc(mm.label)}</div><div class="m">${(mm.n_batters || 0).toLocaleString()} batters · ${(mm.matches || 0).toLocaleString()} matches${mm.coverage_from ? ` · ${String(mm.coverage_from).slice(0, 4)}–${String(mm.coverage_to).slice(0, 4)}` : ""}</div></div>`,
    )
    .join("");
  sw.querySelectorAll(".ccard").forEach(
    (z) =>
      (z.onclick = () => {
        state.cohort = z.dataset.k;
        state.player = null;
        state.bowler = null;
        state.venue = state.team = state.match = null;
        render();
      }),
  );
  app.appendChild(sw);
  wirePlinks(app);
  wireSpt(app);
}

/* ===================== SIMILARITY NETWORK ===================== */
function nearestPeers(c, pid, K) {
  const fmt = c.meta.format,
    P = c.players || {},
    f = P[pid];
  if (!f || !f.pct) return [];
  const KEYS = [
    "avg",
    "sr",
    "boundary_pct",
    "dot_pct",
    "strike_rot",
    "conversion",
    "consistency",
    "accel_index",
    "pressure_sr",
    "clutch_index",
    "collapse_resist",
    "partner_dep",
  ];
  const gv = (p) => KEYS.map((k) => (p.pct && p.pct[k] != null ? p.pct[k] : 50)),
    fv = gv(f);
  const _f = (fmt || "").toLowerCase(),
    minb = _f === "test" ? 2500 : _f === "odi" ? 1500 : 500,
    out = [];
  for (const id in P) {
    if (id === pid) continue;
    const p = P[id];
    if (!p.qualified || !p.pct || _isId(p.name) || (p.balls || 0) < minb) continue;
    const v = gv(p);
    let s = 0;
    for (let i = 0; i < KEYS.length; i++) {
      const dd = fv[i] - v[i];
      s += dd * dd;
    }
    out.push({ pid: id, name: p.name, dist: Math.sqrt(s) });
  }
  out.sort((a, b) => a.dist - b.dist);
  return out
    .slice(0, K || 7)
    .map((o) => ({ pid: o.pid, name: o.name, score: Math.exp(-o.dist / 180) }));
}
function _egoNet(c, pid) {
  const P = c.players || {},
    focal = P[pid];
  if (!focal) return '<div class="note">No data for this player.</div>';
  if (!focal.pct)
    return '<div class="note">Similarity uses batting profile; this player has no batting percentile data (likely a specialist bowler).</div>';
  const sims = nearestPeers(c, pid, 8);
  if (!sims.length) return '<div class="note">No credible peers found in this cohort.</div>';
  const W = 720,
    H = 470,
    cx = W / 2,
    cy = H / 2,
    R = 162;
  const scs = sims.map((s) => s.score),
    smin = Math.min(...scs),
    smax = Math.max(...scs);
  let edges = "",
    nodes = "";
  sims.forEach((s, i) => {
    const a = (i / sims.length) * 2 * Math.PI - Math.PI / 2,
      x = cx + R * Math.cos(a),
      y = cy + R * Math.sin(a);
    const t = (s.score - smin) / (smax - smin || 1),
      wdt = (1.2 + t * 3).toFixed(1);
    edges += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#E8A93A" stroke-opacity="${(0.25 + t * 0.5).toFixed(2)}" stroke-width="${wdt}"/>`;
    const col = ARCH_COLOR[(P[s.pid] || {}).archetype] || "#E8A93A";
    nodes += `<g class="netn" data-pid="${s.pid}" style="cursor:pointer"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" fill="${col}" fill-opacity=".9"/><text x="${x.toFixed(1)}" y="${(y + 30).toFixed(1)}" text-anchor="middle" fill="#ECEDEE" font-size="10.5" font-weight="600">${esc(s.name)}</text><text x="${x.toFixed(1)}" y="${(y + 42).toFixed(1)}" text-anchor="middle" fill="#A898AC" font-size="9.5">${Math.round(s.score * 100)}% similar</text></g>`;
  });
  const fcol = ARCH_COLOR[focal.archetype] || "#E8A93A";
  nodes += `<g><circle cx="${cx}" cy="${cy}" r="30" fill="${fcol}"/><circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="#fff" stroke-opacity=".5"/><text x="${cx}" y="${cy + 50}" text-anchor="middle" fill="#fff" font-size="13" font-weight="760">${esc(focal.name)}</text></g>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${edges}${nodes}</svg>`;
}
function teamsView(app) {
  const c = cur(),
    m = c.meta;
  app.appendChild(
    $(
      `<div><h1>Teams</h1><p class="sub">Win-loss record by team for ${gLabel(m)} ${(m.format || "").toUpperCase()}, from ball-by-ball match results.</p></div>`,
    ),
  );
  const render = (ts) => {
    if (!ts || !ts.length) {
      app.appendChild(
        $(
          '<div class="cov">No team records yet - run <span class="num">scripts/build_all.py</span> to generate them.</div>',
        ),
      );
      return;
    }
    const cols = [
      ["team", "Team", 0],
      ["matches", "Matches", 1],
      ["wins", "Wins", 1],
      ["winpct", "Win %", 1],
    ];
    const dt = dataTable({
      cols,
      rows: ts.slice(),
      sortKey: "matches",
      per: 30,
      getVal: (v, k) => v[k],
      rowHTML: (v) =>
        `<tr><td>${esc(v.team)}</td><td class="n">${v.matches}</td><td class="n">${v.wins}</td><td class="n">${v.winpct}%</td></tr>`,
      empty: "no teams",
    });
    const panel = $('<div class="panel"></div>');
    panel.appendChild(dt.el);
    app.appendChild(panel);
  };
  if (c.teams && c.teams.length) {
    render(c.teams);
    return;
  } // static (after rebuild)
  if (location.protocol.indexOf("http") !== 0) {
    render([]);
    return;
  } // file:// and not rebuilt
  const box = $(
    '<div class="loadbox"><div class="spinner"></div><div>Computing team records…</div></div>',
  );
  app.appendChild(box);
  const qs = new URLSearchParams({ fmt: m.format || "" });
  if (m.intl) {
    qs.set("intl", "1");
    if (m.gender) qs.set("gender", m.gender);
    qs.set(
      "xleagues",
      IDX.cohorts
        .filter((x) => !x.intl)
        .map((x) => x.label)
        .filter(Boolean)
        .join("|"),
    );
  } else {
    qs.set("league", m.label || "");
  }
  fetch(API_BASE + "/api/teams?" + qs.toString(), { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      box.remove();
      render((d && d.teams) || []);
    })
    .catch(() => {
      box.remove();
      render([]);
    });
}
function networkView(app) {
  const c = cur(),
    P = c.players || {};
  const bats = Object.entries(P)
    .filter(([id, p]) => p.qualified && p.pct)
    .sort((a, b) => (b[1].runs || 0) - (a[1].runs || 0));
  if (!bats.length) {
    app.appendChild($("<div><h1>Similarity Network</h1></div>"));
    app.appendChild($('<div class="cov">No batting profile data in this cohort.</div>'));
    return;
  }
  if (!state.netPlayer || !P[state.netPlayer] || !P[state.netPlayer].pct)
    state.netPlayer = bats[0][0];
  app.appendChild(
    $(
      `<div><h1>Similarity Network</h1><p class="sub">Each batter linked to their nearest statistical peers across 12 percentile metrics - only players with enough innings to judge are included. Search a batter or click a node to re-centre.</p></div>`,
    ),
  );
  const names = bats.map(([id, p]) => p.name),
    nameToId = {};
  bats.forEach(([id, p]) => {
    if (!(p.name in nameToId)) nameToId[p.name] = id;
  });
  const bar = $(
    `<div class="swrap2 ac" style="position:relative;z-index:40;max-width:360px;margin:2px 0 14px"><input id="netq" placeholder="Search any batter…" autocomplete="off" style="background:transparent;border:none;outline:none;color:var(--ink);padding:9px 4px;font-size:13px;width:100%"/><div class="aclist" style="display:none"></div></div>`,
  );
  app.appendChild(bar);
  const panel = $(`<div class="panel">${_egoNet(c, state.netPlayer)}</div>`);
  app.appendChild(panel);
  autocomplete(bar.querySelector("#netq"), names, (nm) => {
    if (nm && nameToId[nm]) {
      state.netPlayer = nameToId[nm];
      render();
    }
  });
  panel.querySelectorAll(".netn").forEach(
    (g) =>
      (g.onclick = () => {
        state.netPlayer = g.getAttribute("data-pid");
        render();
      }),
  );
}
/* ===================== CAREER TIMELINE + VENUES (static, lazy-loaded careers/<shard>.js) ===================== */
/* careers/<0-f>.js: 16 shards keyed by the first hex char of the player id, so a
   profile pulls ~700 KB (~130 KB gzipped) instead of the whole 11 MB set. */
window.CIL_CAREER = window.CIL_CAREER || {};
window.CIL_VENUES = window.CIL_VENUES || {};
const _carShards = {};
window.__careerShard = (k, d) => {
  Object.assign(CIL_CAREER, d.c || {});
  Object.assign(CIL_VENUES, d.v || {});
};
function ensureCareers(pid, cb) {
  const k = /^[0-9a-f]/i.test(pid || "") ? pid[0].toLowerCase() : "0";
  let sh = _carShards[k];
  if (sh && sh.done) {
    cb();
    return;
  }
  if (!sh) {
    sh = _carShards[k] = { done: false, waiters: [] };
    const s = document.createElement("script");
    s.src = "careers/" + k + ".js";
    const done = () => {
      sh.done = true;
      sh.waiters.forEach((f) => f());
      sh.waiters = [];
    };
    s.onload = done;
    s.onerror = done;
    document.head.appendChild(s);
  }
  sh.waiters.push(cb);
}
/* Year-by-year form, all formats in the dataset. metric: runs (bars) | avg | sr (line). */
const CAREER_METRICS = {
  runs: { lab: "Runs", unit: "runs", bar: true },
  avg: { lab: "Average", unit: "avg" },
  sr: { lab: "Strike rate", unit: "SR" },
};
function careerSVG(years, metric) {
  metric = CAREER_METRICS[metric] ? metric : "runs";
  const M = CAREER_METRICS[metric];
  const W = CW(720),
    H = 210,
    pad = 36,
    n = years.length,
    val = (y) => +(y[metric] || 0);
  const mx = Math.max(...years.map(val), 1),
    gap = (W - 2 * pad) / n,
    bw = Math.min(34, gap * 0.66);
  // peak ignores tiny-sample years for rate stats (a 9-ball year at SR 200 isn't a peak)
  const elig = metric === "runs" ? years : years.filter((y) => (y.balls || 0) >= 60);
  const pool = elig.length ? elig : years,
    peak = pool.reduce((a, b) => (val(b) > val(a) ? b : a), pool[0]);
  const cy = (v) => H - pad - (v / mx) * (H - 2 * pad - 14),
    cx = (i) => pad + i * gap + gap / 2;
  const tip = (y) =>
    `${y.year}: ${y.runs} runs in ${y.inns} inns · avg ${y.avg} · SR ${y.sr} · ${y.balls} balls`;
  const lab = (y, i) =>
    n <= 24
      ? `<text x="${cx(i).toFixed(1)}" y="${H - pad + 13}" text-anchor="middle" fill="#978BA0" font-size="8.5">'${String(y.year).slice(2)}</text>`
      : "";
  let marks;
  if (M.bar) {
    marks = years
      .map((y, i) => {
        const x = cx(i) - bw / 2,
          h = (val(y) / mx) * (H - 2 * pad - 14),
          pk = y.year === peak.year;
        return `<g><rect x="${x.toFixed(1)}" y="${(H - pad - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" fill="${pk ? "#4FA3C7" : "#E8A93A"}" fill-opacity="${pk ? 1 : 0.8}"><title>${tip(y)}</title></rect>${lab(y, i)}</g>`;
      })
      .join("");
  } else {
    const pts = years.map((y, i) => `${cx(i).toFixed(1)},${cy(val(y)).toFixed(1)}`).join(" ");
    marks =
      `<polyline points="${pts}" fill="none" stroke="#E8A93A" stroke-width="2" stroke-opacity=".8"/>` +
      years
        .map((y, i) => {
          const pk = y.year === peak.year,
            small = (y.balls || 0) < 60;
          return `<g><circle cx="${cx(i).toFixed(1)}" cy="${cy(val(y)).toFixed(1)}" r="${pk ? 5 : 3.6}" fill="${pk ? "#4FA3C7" : small ? "#2A1F36" : "#E8A93A"}" stroke="#E8A93A" stroke-width="${small ? 1.2 : 0}"><title>${tip(y)}${small ? " (small sample)" : ""}</title></circle>${lab(y, i)}</g>`;
        })
        .join("");
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block" role="img" aria-label="${M.lab} per year, peak ${peak.year}">${axisTicksSVG(null, cy, null, [0, mx], [pad, pad, W - pad, H - pad], { ny: 3 })}<line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="#3D3048"/>${marks}<text x="${pad}" y="18" fill="#BCAFC0" font-size="10">Peak ${peak.year}: ${val(peak)} ${M.unit}</text></svg>`;
}
function mountCareer(app, pid) {
  const w = app.firstElementChild;
  if (!w) return;
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.style.marginTop = "13px";
  panel.innerHTML = '<h2>Career timeline <span class="r">loading…</span></h2>';
  if (w.children.length > 1) w.insertBefore(panel, w.children[1]);
  else w.appendChild(panel);
  ensureCareers(pid, () => {
    const years = (window.CIL_CAREER || {})[pid];
    if (!years || !years.length) {
      panel.remove();
      return;
    }
    let metric = state.careerMetric || "runs";
    const draw = () => {
      panel.innerHTML =
        `<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px"><h2 style="margin:0">Form by year <span class="r">all formats · gold = peak</span></h2>
        <div class="seg" role="group" aria-label="Career metric">${Object.entries(CAREER_METRICS)
          .map(
            ([k, m]) =>
              `<button data-m="${k}" class="${k === metric ? "on" : ""}" aria-pressed="${k === metric}">${m.lab}</button>`,
          )
          .join("")}</div></div>` + careerSVG(years, metric);
      panel.querySelectorAll(".seg button").forEach(
        (b) =>
          (b.onclick = () => {
            metric = state.careerMetric = b.dataset.m;
            draw();
          }),
      );
    };
    draw();
  });
}
function mountVenues(app, pid) {
  const w = app.firstElementChild;
  if (!w) return;
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.style.marginTop = "13px";
  panel.innerHTML = '<h2>By venue <span class="r">loading…</span></h2>';
  w.appendChild(panel);
  ensureCareers(pid, () => {
    const venues = (window.CIL_VENUES || {})[pid];
    if (!venues || !venues.length) {
      panel.remove();
      return;
    }
    const mx = Math.max(...venues.map((v) => v.runs || 0), 1);
    panel.innerHTML =
      '<h2>By venue <span class="r">top grounds by runs</span></h2>' +
      venues
        .map(
          (v) =>
            `<div class="minibar norank"><span title="${esc(v.venue)}${v.city ? ", " + esc(v.city) : ""}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v.venue)}</span><div class="bar"><span style="width:${((v.runs / mx) * 100).toFixed(1)}%"></span></div><span class="num" title="${v.inns} inns · ${v.balls} balls · avg ${v.avg} · SR ${v.sr}">${v.runs}</span></div>`,
        )
        .join("");
  });
}
/* Offline + installable (served over http only; file:// can't register a service worker). */
if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0)
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
