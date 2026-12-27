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
