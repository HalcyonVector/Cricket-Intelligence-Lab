/* ===================== global search across competitions ===================== */
const _setupSearch = setupSearch;
setupSearch = function () {
  _setupSearch();
  const inp = document.getElementById("search"),
    res = document.getElementById("searchAc");
  if (!inp) return;
  inp.addEventListener("focus", () => ensurePlayers(() => {}), { once: true });
  const orig = inp.oninput;
  inp.oninput = () => {
    orig && orig();
    const q = inp.value.toLowerCase().trim();
    if (q.length < 3) return;
    ensurePlayers((ix) => {
      if (!ix || inp.value.toLowerCase().trim() !== q) return;
      const here = (cur() && cur().players) || {},
        out = [];
      for (const pid in ix.p) {
        const e = ix.p[pid];
        if (here[pid] || !e[0].toLowerCase().includes(q)) continue;
        const best = e[1].slice().sort((a, b) => b[1] + b[2] * 25 - (a[1] + a[2] * 25))[0];
        if (!best) continue;
        out.push([e[0], pid, ix.k[best[0]], best[1] + best[2] * 25, best[2] > 0 && !best[1], best]);
        if (out.length > 40) break;
      }
      out.sort((a, b) => b[3] - a[3]);
      if (!out.length) return;
      res.querySelectorAll(".muted, .sr-x").forEach((m) => m.remove()); // a repeated query must not append twice
      res.insertAdjacentHTML(
        "beforeend",
        out
          .slice(0, 6)
          .map(
            (o) =>
              `<div class="sr sr-x" data-pid="${esc(o[1])}" data-k="${esc(o[2])}" data-b="${o[4] ? 1 : 0}"><span class="srt">Other</span>${esc(o[0])} <span class="dim">· ${esc(cohortLabel(o[2]))} · ${esc([o[5][1] ? o[5][1].toLocaleString() + " runs" : "", o[5][2] ? o[5][2] + (o[5][2] === 1 ? " wkt" : " wkts") : ""].filter(Boolean).join(", "))}</span></div>`,
          )
          .join(""),
      );
      res.style.display = "block";
      res.querySelectorAll(".sr-x").forEach(
        (d) =>
          (d.onclick = () => {
            res.style.display = "none";
            inp.value = "";
            state.cohort = d.dataset.k;
            state.player = d.dataset.b === "1" ? null : d.dataset.pid;
            state.bowler = d.dataset.b === "1" ? d.dataset.pid : null;
            state.venue = state.team = state.match = null;
            render();
          }),
      );
    });
  };
};
const _buildPaletteIndex = buildPaletteIndex;
buildPaletteIndex = function () {
  const items = _buildPaletteIndex();
  items.push(
    { t: "view", k: "bowlto", label: "Who should bowl to…", sub: "Analyze" },
    { t: "view", k: "matches", label: "Matches", sub: "Analyze" },
  );
  return items;
};

/* ===================== records: category filter ===================== */
const REC_CAT = {
  batting: [
    "Most Runs",
    "Most Hundreds",
    "Most Fifties",
    "Most Sixes",
    "Most Innings",
    "Highest Average",
    "Highest Strike Rate",
    "Most Consistent",
    "Best Conversion %",
    "Best Chase Average",
    "Best Death-overs SR",
    "Top Partnerships",
  ],
  bowling: [
    "Most Wickets",
    "Best Economy",
    "Best Bowling SR",
    "Highest Dot % (bowl)",
    "Best Era-Adjusted (bowl)",
    "Best Bowling Spells",
    "Bowling outliers",
  ],
  advanced: [
    "Best Era-Adjusted Index",
    "Best Strike Rotation %",
    "Best Acceleration Index",
    "Best Pressure SR (chase)",
    "Best Clutch Index",
    "Best Collapse Resistance",
    "Most Self-Reliant (partners)",
    "Batting outliers",
  ],
};
const _recordsView = recordsView;
recordsView = function (app) {
  _recordsView(app);
  const grid = [...app.querySelectorAll(".grid.bento")].find((g) => g.querySelector(".panel h2"));
  if (!grid) return;
  const cards = [...grid.children].map((el) => {
    const h = el.querySelector("h2");
    const t = h
      ? [...h.childNodes]
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent)
          .join("")
          .trim()
      : "";
    const cat = Object.keys(REC_CAT).find((k) => REC_CAT[k].includes(t)) || "advanced";
    return { el, cat };
  });
  const count = (k) => (k === "all" ? cards.length : cards.filter((c) => c.cat === k).length);
  const chips = $(
    `<div class="recchips" role="group" aria-label="Record type">${[
      ["batting", "Batting"],
      ["bowling", "Bowling"],
      ["advanced", "Advanced"],
      ["all", "All"],
    ]
      .filter(([k]) => count(k))
      .map(([k, l]) => `<button data-k="${k}">${l} <span class="dim">${count(k)}</span></button>`)
      .join("")}</div>`,
  );
  grid.before(chips);
  const apply = (k) => {
    state.recCat = k;
    chips.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("on", b.dataset.k === k);
      b.setAttribute("aria-pressed", b.dataset.k === k);
    });
    cards.forEach((c) => {
      c.el.style.display = k === "all" || c.cat === k ? "" : "none";
    });
  };
  apply(count(state.recCat || "batting") ? state.recCat || "batting" : "all");
  chips.querySelectorAll("button").forEach((b) => (b.onclick = () => apply(b.dataset.k)));
};

/* ===================== compare: mark the better value in each row ===================== */
const LOWER_BETTER = new Set(["dot %", "economy", "bowl sr"]);
function decorateCompare(root) {
  root.querySelectorAll("table").forEach((t) => {
    const th = t.querySelector("thead th");
    if (
      !th ||
      th.textContent.trim().toLowerCase().indexOf("metric") !== 0 ||
      t.dataset.cmp === String(t.rows.length)
    )
      return;
    t.dataset.cmp = String(t.rows.length);
    t.querySelectorAll("tbody tr").forEach((tr) => {
      const cells = [...tr.cells].slice(1),
        vals = cells.map((td) => parseFloat(td.textContent.replace(/,/g, "")));
      cells.forEach((td) => td.classList.remove("best"));
      if (cells.length < 2 || vals.some((v) => !isFinite(v))) return;
      const low = LOWER_BETTER.has(tr.cells[0].textContent.trim().toLowerCase()),
        best = low ? Math.min(...vals) : Math.max(...vals);
      if (vals.filter((v) => v === best).length === vals.length) return;
      cells.forEach((td, i) => {
        if (vals[i] === best) td.classList.add("best");
      });
    });
  });
}
