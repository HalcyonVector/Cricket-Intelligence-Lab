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
