/* Cricket Intelligence Lab — features layered on the core dashboard (index.html).
 *
 * Loaded after index.html's main script and before init(), so it can wrap existing views
 * (function declarations there are global and reassignable) and register new ones.
 *
 *   Time filter ("Since …")       per-year data from cohorts/x/<key>.js recomputes leaderboards
 *   Bowler profiles               form by year, splits, archetype, similar, matchups
 *   Bowl to…                      who should bowl to a given batter, by phase
 *   Venue / team / match pages    detail pages behind the Venues, Teams and Matches views
 *   Also played in + search       cross-competition index from players.js
 *   Home: last 30 days, milestones
 *   UI: metric explanations, distribution strips, sticky profile header, phone nav
 */

/* ===================== lazy data ===================== */
const _lazy = {};
function lazyScript(src, ready, cb) {
  if (ready()) {
    cb();
    return;
  }
  let s = _lazy[src];
  if (!s) {
    s = _lazy[src] = { waiters: [] };
    const el = document.createElement("script");
    el.src = src;
    const done = () => {
      const w = s.waiters;
      delete _lazy[src];
      w.forEach((f) => f());
    };
    el.onload = done;
    el.onerror = done;
    document.head.appendChild(el);
  }
  s.waiters.push(cb);
}
const _X = {};
window.__extrasLoaded = (k, d) => {
  // index per-year rows by player id once, so profiles and filters are O(1) lookups
  const byB = {},
    byW = {};
  d.yb.forEach((r) => {
    const id = d.p[r[0]][0];
    (byB[id] = byB[id] || []).push(r);
  });
  d.yw.forEach((r) => {
    const id = d.p[r[0]][0];
    (byW[id] = byW[id] || []).push(r);
  });
  d._byB = byB;
  d._byW = byW;
  d._missing = false;
  _X[k] = d;
};
function ensureExtras(key, cb) {
  lazyScript(
    "cohorts/x/" + key + ".js",
    () => !!_X[key],
    () => {
      if (!_X[key]) _X[key] = { _missing: true }; // not built yet (pre-rebuild data): degrade quietly
      cb(_X[key]._missing ? null : _X[key]);
    },
  );
}
/* The Overview's slice of the extras file (cohorts/h/<key>.js): season totals, the last 30 days and
   who was active recently. The full extras file follows in the background. */
const _H = {};
window.__homeLoaded = (k, d) => {
  d._ab = new Set(d.ab || []);
  d._aw = new Set(d.aw || []);
  _H[k] = d;
};
function ensureHome(key, cb) {
  const full = () => (_X[key] && !_X[key]._missing ? _X[key] : null);
  if (full() || _H[key]) return cb(full() || _H[key]);
  lazyScript(
    "cohorts/h/" + key + ".js",
    () => !!_H[key],
    () => {
      if (full() || _H[key]) cb(full() || _H[key]);
      else ensureExtras(key, cb); // older data without h/: use the full file
    },
  );
}
const _VS = {};
window.__vsLoaded = (k, d) => {
  _VS[k] = d;
};
function ensureVs(key, cb) {
  lazyScript(
    "cohorts/v/" + key + ".js",
    () => !!_VS[key],
    () => cb(_VS[key] || {}),
  );
}
const xNow = () => {
  const x = _X[dataKey()];
  return x && !x._missing ? x : null;
};
const pName = (x, i) => (x.p[i] || [])[1] || "?";
const pId = (x, i) => (x.p[i] || [])[0];
let PIX = null;
window.__playersLoaded = (d) => {
  PIX = d;
};
function ensurePlayers(cb) {
  lazyScript(
    "players.js",
    () => !!PIX,
    () => cb(PIX),
  );
}
function cohortLabel(k) {
  return (IDX.cohorts.find((c) => c.key === k) || {}).label || k;
}
const pidLink = (pid, name, bowler) =>
  `<a class="${bowler ? "blink" : "plink"}" data-pid="${esc(pid)}">${esc(name)}</a>`;
function wireLinks(root) {
  wirePlinks(root);
  root.querySelectorAll("a.blink[data-pid]").forEach((a) => {
    if (!a.hasAttribute("href"))
      a.setAttribute(
        "href",
        "#c=" + encodeURIComponent(state.cohort) + "&b=" + encodeURIComponent(a.dataset.pid),
      );
    a.onclick = (e) => {
      e.preventDefault();
      state.player = null;
      state.bowler = a.dataset.pid;
      render();
    };
  });
  root.querySelectorAll("[data-go]").forEach((el) => {
    el.onclick = (e) => {
      e.preventDefault();
      const [k, v] = el.dataset.go.split("=");
      state.player = state.bowler = null;
      state.venue = state.team = state.match = null;
      if (k === "venue") {
        state.view = "venues";
        state.venue = v;
      } else if (k === "team") {
        state.view = "teams";
        state.team = v;
      } else if (k === "match") {
        state.view = "matches";
        state.match = v;
      } else if (k === "view") {
        state.view = v;
      }
      render();
    };
  });
}
