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
