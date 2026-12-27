/* The order is dealt once per visit and kept in sessionStorage: a refresh or a trip back from a
   profile keeps the same list, the Overview moves one find along each time you come back to it,
   and a new visit deals a new order. In internationals the first find is about a full-member side,
   so the card isn't mostly associates. */
const FULL_MEMBERS = new Set([
  "India",
  "Australia",
  "England",
  "South Africa",
  "New Zealand",
  "Pakistan",
  "Sri Lanka",
  "West Indies",
  "Bangladesh",
  "Zimbabwe",
  "Afghanistan",
  "Ireland",
]);
let _picks = [],
  _away = false;
const _teamOf = (c, t) =>
  t.kind === "team"
    ? t.name
    : t.kind === "venue"
      ? null
      : (((t.kind === "bowl" ? c.bowlers : c.players) || {})[t.pid] || {}).team;
const _onOverview = () =>
  state.view === "home" &&
  !state.player &&
  !state.bowler &&
  !state.venue &&
  !state.team &&
  !state.match &&
  !state.since;
window.addEventListener("hashchange", () => {
  if (!_onOverview()) _away = true;
});
const _ordKey = (c) => "cil-disc:" + c.meta.key;
const _ordGet = (c) => {
  try {
    const o = JSON.parse(sessionStorage.getItem(_ordKey(c)) || "null");
    if (o && Array.isArray(o.order)) return o;
  } catch (e) {}
  return null;
};
const _ordSet = (c, o) => {
  try {
    sessionStorage.setItem(_ordKey(c), JSON.stringify(o));
  } catch (e) {}
};
function shufflePicks(c) {
  const all = discoveries(c).concat(seasonFinds(c, xNow())),
    good = all.filter((t) => t.conf !== "Low"),
    pool = good.length >= 6 ? good : all,
    seen = new Set();
  const fm = (t) => (c.meta.intl && t.kind !== "venue" && !FULL_MEMBERS.has(_teamOf(c, t)) ? 1 : 0);
  const list = pool.filter((t) => {
    const k = t.head;
    return !seen.has(k) && seen.add(k);
  });
  const byHead = new Map(list.map((t) => [t.head, t]));
  let o = _ordGet(c);
  if (!o) {
    const lead = list
      .slice()
      .sort((a, b) => fm(a) - fm(b) || Math.random() - 0.5)
      .slice(0, 1);
    const rest = list
      .filter((t) => t !== lead[0])
      .map((t) => [Math.random(), t])
      .sort((a, b) => a[0] - b[0])
      .map((r) => r[1]);
    o = { order: lead.concat(rest).map((t) => t.head), i: 0 };
    _away = false;
  } else {
    // finds that weren't there when the order was dealt (the season file arrives later) join somewhere after the current one
    const known = new Set(o.order);
    list.forEach((t) => {
      if (!known.has(t.head)) {
        const at = o.i + 1 + Math.floor(Math.random() * Math.max(1, o.order.length - o.i));
        o.order.splice(Math.min(at, o.order.length), 0, t.head);
      }
    });
    if (_away && _onOverview()) {
      o.i++;
      _away = false;
    }
  }
  const live = o.order.filter((h) => byHead.has(h));
  if (!live.length) {
    _picks = [];
    return _picks;
  }
  const n = live.length,
    at = ((o.i % n) + n) % n;
  o.i = at;
  o.order = live;
  _ordSet(c, o);
  _picks = live
    .slice(at)
    .concat(live.slice(0, at))
    .map((h) => byHead.get(h));
  _picks._at = at;
  _picks._n = n;
  return _picks;
}
function stepPick(c, by) {
  const o = _ordGet(c);
  if (!o) return null;
  o.i += by;
  _ordSet(c, o);
  _away = false;
  return shufflePicks(c)[0] || null;
}
discovery = (c) => shufflePicks(c)[0] || null;
const _openFind = (t) => {
  state.player = state.bowler = null;
  state.venue = state.team = state.match = null;
  if (t.go) {
    if (t.go[0] === "venue") {
      state.view = "venues";
      state.venue = t.go[1];
    } else {
      state.view = "teams";
      state.team = t.go[1];
    }
  } else if (t.kind === "bowl") state.bowler = t.pid;
  else state.player = t.pid;
  render();
};
/* ---------- the Discovery card: the find, the player and their numbers, and a small arrow to the next find ---------- */
function fillHero(hero, c, d) {
  const lab = compLabel(c.meta),
    bowl = d.kind === "bowl",
    person = d.kind === "bat" || bowl;
  const p = person ? ((bowl ? c.bowlers : c.players) || {})[d.pid] || {} : {},
    name = p.name || d.name || "";
  hero._disc = d;
  hero.classList.add("dhero-x");
  hero.style.setProperty("--tc", teamColor(_teamOf(c, d)) || "var(--fmt)");
  hero.tabIndex = 0;
  hero.setAttribute("role", "link");
  hero.setAttribute("aria-label", "Open " + d.head);
  hero.onclick = () => _openFind(hero._disc);
  hero.onkeydown = (e) => {
    if (e.target === hero && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      _openFind(hero._disc);
    }
  };
  const nav =
    (_picks._n || 0) > 1
      ? `<span class="dh-nav"><span class="dh-count" hidden></span><button type="button" class="dh-next" aria-label="Next discovery"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></span>`
      : "";
  const pic = person
    ? faceHTML(d.pid, name, "xl", p.team)
    : `<span class="face xl dh-place"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${
        d.kind === "venue"
          ? '<ellipse cx="12" cy="12" rx="9" ry="6"/><rect x="10.5" y="9" width="3" height="6" rx=".5"/>'
          : '<path d="M12 3l7 3v5c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>'
      }</svg></span>`;
  let detail = "";
  if (person) {
    const fig = (v, l) =>
      v == null
        ? ""
        : `<span class="dh-f"><b>${typeof v === "number" ? v.toLocaleString() : esc(v)}</b>${l}</span>`;
    const line = bowl
      ? [
          fig(p.wickets, "wkts"),
          fig(p.economy, "econ"),
          fig(p.bowl_avg, "avg"),
          fig(p.bowl_sr, "SR"),
          fig(p.dot_pct != null ? p.dot_pct + "%" : null, "dots"),
        ]
      : [
          fig(p.innings, "inns"),
          fig(p.runs, "runs"),
          fig(p.avg, "avg"),
          fig(p.sr, "SR"),
          fig(p.fifties != null ? `${p.fifties}/${p.hundreds}` : null, "50s/100s"),
        ];
    const who = [p.team, p.archetype].filter(Boolean).map(esc).join(" · ");
    if (line.join(""))
      detail = `<div class="dh-detail">${who ? `<span class="dh-who">${who}</span>` : ""}${line.join("")}</div>`;
  }
  hero.innerHTML = `<div class="dh-lbl">Discovery</div><div class="dh-head">${esc(d.head)}</div><div class="dh-body">${d.body}</div>
    <div class="dh-meta"><span class="conf conf-${d.conf.toLowerCase()}">Confidence · ${d.conf}</span><span class="dim">${lab}</span>${nav}</div>
    <div class="dh-side">${pic}<div class="dh-stat"><span class="dh-num kpi-like">${esc(d.num)}</span><span class="dh-unit">${esc(d.unit)}</span></div></div>${detail}`;
  const next = hero.querySelector(".dh-next");
  if (next)
    next.onclick = (e) => {
      e.stopPropagation();
      const d2 = stepPick(c, 1);
      if (!d2) return;
      fillHero(hero, c, d2);
      const b = hero.querySelector(".dh-next");
      if (b) b.focus();
    };
  heroCount(hero, c);
}
/* the count waits until every find is in: some need the season file, which arrives after the page */
const _noSeason = new Set();
const _findsReady = (c) => filtersOn() || _noSeason.has(c.meta.key) || !!(xNow() && xNow().yb);
function heroCount(hero, c) {
  const el = hero.querySelector(".dh-count"),
    btn = hero.querySelector(".dh-next");
  if (!el) return;
  const n = _picks._n || 0,
    at = (_picks._at || 0) + 1,
    ready = _findsReady(c);
  el.hidden = !ready;
  el.textContent = ready ? `${at} of ${n}` : "";
  if (btn)
    btn.setAttribute(
      "aria-label",
      ready ? `Next discovery, ${at === n ? 1 : at + 1} of ${n}` : "Next discovery",
    );
}
function heroDress(app, c) {
  const hero = app.querySelector(".dhero");
  if (!hero || hero.dataset.dressed) return;
  hero.dataset.dressed = "1";
  const d = hero._disc;
  if (!d) return; // the same discovery the hero's text shows
  fillHero(hero, c, d);
}
homeView = function (app) {
  _homeView(app);
  heroDress(app, cur());
  const c = cur(),
    key = c.meta.key,
    slot = $('<div class="grid bento homex" style="margin-top:13px"></div>');
  const first = app.firstElementChild;
  if (first && first.nextSibling) app.insertBefore(slot, first.nextSibling);
  else app.appendChild(slot);
  slot.before($(`<div style="margin-top:10px">${covNote(c, "site")}</div>`));
  app.prepend($(`<h1 class="sr-only">${esc(compLabel(c.meta))} overview</h1>`));
  ensureHome(key, (x) => {
    if (!x || dataKey() !== key) {
      slot.remove();
      if (!x) {
        _noSeason.add(key);
        const h = app.querySelector(".dhero");
        if (h && h._disc) heroCount(h, c);
      }
      return;
    }
    {
      const h = app.querySelector(".dhero");
      if (h && h._disc) {
        shufflePicks(c);
        heroCount(h, c);
      }
    }
    setTimeout(() => {
      if (dataKey() === key)
        ensureExtras(key, (full) => {
          // warm the full file for other views; its season rows complete the discovery pool
          if (!full) _noSeason.add(key);
          const h = app.querySelector(".dhero");
          if (h && h._disc && h.isConnected && dataKey() === key) {
            shufflePicks(c);
            heroCount(h, c);
          }
        });
    }, 2500);
    {
      const g = glanceStrip(c, x),
        hero = app.querySelector(".dhero");
      if (g && hero && !app.querySelector(".glance")) {
        hero.after(g);
        wireLinks(g);
      }
    }
    // "Full members only" also applies here: keep performances where both sides are full members
    const fmOn = !!(state.fm && x.fm),
      FM = new Set(fmOn ? x.fm.teams : []);
    const keep = (r) => !fmOn || (FM.has(r[4]) && FM.has(r[6]));
    const wk = x.week;
    const inns = wk ? wk.innings.filter(keep) : [],
      spells = wk ? wk.spells.filter(keep) : [];
    if (inns.length || spells.length) {
      const bi = inns[0],
        bs = spells[0];
      const tile = (
        k,
        big,
        small,
        who,
        sub,
        mid,
        wkCol,
        pi,
        tm,
      ) => `<a class="hx-tile" ${goAttr("match", mid)}>${pi != null ? faceHTML(pId(x, pi), who, "lg", tm) : ""}<div class="hx-k">${k}</div>
        <div class="hx-big" style="color:${wkCol ? "var(--wk)" : "var(--accent2)"}">${big}${small ? ` <small>${small}</small>` : ""}</div>
        <div class="hx-who">${esc(who)}</div><div class="hx-sub">${sub}</div></a>`;
      const rows = [
        ...inns.slice(1, 5).map((r) => ({ r, bat: 1 })),
        ...spells.slice(1, 5).map((r) => ({ r, bat: 0 })),
      ];
      slot.appendChild(
        $(`<div class="panel s6 hx-recent"><h2>Last 30 days <span class="r">${esc(wk.from)} to ${esc(wk.to)} · ${plural(wk.matches, "match", "matches")}${fmOn ? " · full members" : ""}</span></h2>
        <div class="hx-feat">
          ${bi ? tile("Top innings", bi[1], `(${bi[2]})`, pName(x, bi[0]), `vs ${esc(bi[4] || "")} · SR ${bi[2] ? ((100 * bi[1]) / bi[2]).toFixed(0) : "-"}`, bi[5], false, bi[0], bi[6]) : ""}
          ${bs ? tile("Best spell", `${bs[1]}/${bs[2]}`, "", pName(x, bs[0]), `vs ${esc(bs[4] || "")}${bs[7] != null ? " · " + oversOf(bs[7]) : ""}`, bs[5], true, bs[0], bs[6]) : ""}
        </div>
        ${rows
          .map(
            ({
              r,
              bat,
            }) => `<a class="hx-row" ${goAttr("match", r[5])}><span>${faceHTML(pId(x, r[0]), pName(x, r[0]), "sm", r[6])}<span class="hx-tag${bat ? "" : " wk"}">${bat ? "bat" : "bowl"}</span>${esc(pName(x, r[0]))} <span class="dim">vs ${esc(r[4] || "")}</span></span>
          <b>${bat ? `${r[1]} <span class="dim">(${r[2]})</span>` : `${r[1]}/${r[2]}`}</b></a>`,
          )
          .join("")}</div>`),
      );
    }
    if (fmOn) fmTrending(app, c, x);
    // milestone watch: active players (played in the last two seasons) close to a round number
    const lastY = +String(c.meta.coverage_to || "").slice(0, 4),
      RUN = 1000,
      WKS = c.meta.format === "test" ? 100 : 50;
    const active = (rows) => rows && rows.some((r) => r[1] >= lastY - 1);
    // the full extras file has per-year rows; the Overview slice lists who was active in the last two seasons
    const isAct = (id, w) =>
      x._byB ? active((w ? x._byW : x._byB)[id]) : (w ? x._aw : x._ab).has(id);
    const near = [];
    // totals: all matches, or only matches between full members when that filter is on
    const S = scopeRows(x),
      tot = (rows, i) => (rows || []).reduce((a, r) => a + r[i], 0);
    for (const id in c.players) {
      const p = c.players[id],
        have = fmOn ? tot(S.byB[id], 3) : p.runs;
      if (have < RUN * 0.75 || !isAct(id, 0)) continue;
      const next = (Math.floor(have / RUN) + 1) * RUN,
        need = next - have;
      if (need <= RUN * 0.2)
        near.push({ id, name: p.name, have, need, next, unit: "run", r: need / RUN });
    }
    for (const id in c.bowlers || {}) {
      const b = c.bowlers[id],
        have = fmOn ? tot(S.byW[id], 4) : b.wickets;
      if (have < WKS * 0.75 || !isAct(id, 1)) continue;
      const next = (Math.floor(have / WKS) + 1) * WKS,
        need = next - have;
      if (need <= WKS * 0.2)
        near.push({ id, name: b.name, have, need, next, unit: "wicket", r: need / WKS, bowler: 1 });
    }
    near.sort((a, b) => a.r - b.r);
    if (near.length)
      slot.appendChild(
        $(`<div class="panel s6 hx-mile"><h2>Milestone watch <span class="r">active in ${lastY - 1} or ${lastY}${fmOn ? " · vs full members" : ""}</span></h2>
      ${near
        .slice(0, 5)
        .map(
          (
            n,
          ) => `<div class="hx-ms">${faceHTML(n.id, n.name, "md", ((c.players || {})[n.id] || (c.bowlers || {})[n.id] || {}).team)}<div class="hx-msb"><div class="top">${pidLink(n.id, n.name, n.bowler)}<span class="dim"><b style="color:var(--ink)">${n.have.toLocaleString()}</b> / ${n.next.toLocaleString()} ${n.unit}s</span></div>
        <div class="hx-bar${n.bowler ? " wk" : ""}"><span style="width:${((100 * n.have) / n.next).toFixed(1)}%"></span></div>
        <div class="hx-go">${plural(n.need, n.unit)} to go</div></div></div>`,
        )
        .join("")}
      <div class="note" style="margin-top:8px">Counts are within ${esc(c.meta.label)}${fmOn ? ", matches between full members only" : ""}.</div></div>`),
      );
    if (!slot.children.length) slot.remove();
    else wireLinks(slot);
  });
};

/* "Full members only" on the Overview: rebuild Trending research from the full-member scope.
   Clutch index and collapse resistance come from fm.adv (computed in extras.py), strike
   bowlers from the filtered cohort. Trait cards below stay all-matches and say so. */
function fmTrending(app, c, x) {
  const trend = app.querySelector(".trend");
  if (!trend || !x.fm || !x.fm.adv) return;
  const minB = c.meta.rate_min_bat || 60,
    minK = c.meta.format === "test" ? 120 : 30;
  const nameOf = (i) => pName(x, i),
    idOf = (i) => pId(x, i);
  const ratio = (num, den) => Math.round((100 * num) / den);
  const clutch = x.fm.adv
    .filter((r) => r[1] >= minB && r[3] >= minK && r[2])
    .map((r) => ({ id: idOf(r[0]), name: nameOf(r[0]), v: ratio(r[4] / r[3], r[2] / r[1]) }));
  const coll = x.fm.adv
    .filter((r) => r[1] >= minB && r[5] >= minK && r[2])
    .map((r) => ({ id: idOf(r[0]), name: nameOf(r[0]), v: ratio(r[6] / r[5], r[2] / r[1]) }));
  const f = filteredCohort(c, x, state.since || 0, true);
  const sb = Object.entries(f.bowlers)
    .filter(([, b]) => b.balls >= 3 * (c.meta.rate_min_bowl || 60) && b.bowl_sr)
    .map(([id, b]) => ({ id, name: b.name, v: b.bowl_sr, bowler: 1 }));
  const top = (arr, asc) => arr.sort((p, q) => (asc ? p.v - q.v : q.v - p.v)).slice(0, 5);
  const cols = trend.querySelectorAll(".trcol");
  [[top(clutch)], [top(coll)], [top(sb, true)]].forEach(([rows], k) => {
    const col = cols[k];
    if (!col) return;
    col.querySelectorAll(".trrow").forEach((r) => r.remove());
    col.insertAdjacentHTML(
      "beforeend",
      rows
        .map(
          (r, i) =>
            `<div class="trrow"><span class="rank ${i < 3 ? "r" + (i + 1) : ""}">${i + 1}</span>${pidLink(r.id, r.name, r.bowler)}<b class="num">${r.v}</b></div>`,
        )
        .join("") || '<span class="note">Not enough full-member data.</span>',
    );
  });
  const head = trend.parentNode.querySelector(".sechead");
  if (head && !head.querySelector(".fmtag"))
    head.insertAdjacentHTML(
      "beforeend",
      ' <span class="dim fmtag">· matches between full members</span>',
    );
  const traits = [...app.querySelectorAll(".sechead")].find((h) =>
    /Explore by trait/.test(h.textContent),
  );
  if (traits && !traits.querySelector(".fmtag"))
    traits.insertAdjacentHTML("beforeend", ' <span class="dim fmtag">· all matches</span>');
  wireLinks(trend);
}
