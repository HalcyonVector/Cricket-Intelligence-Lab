/* ===================== data coverage notes (what Cricsheet does and doesn't include) ===================== */
const CS_MISSING = "https://cricsheet.org/missing/";
const CS_AFG = "https://cricsheet.org/article/explanation-for-withholding-of-afghanistani-matches/";
const AFG_TO = (() => {
  // the supplement's cutoff, written by scripts/build_afghanistan_supplement.py
  const d = window.CIL_REBUILT_TO ? new Date(window.CIL_REBUILT_TO + "T00:00:00Z") : null;
  return d
    ? d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Dec 2026";
})();
const covLink = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const COV_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';
/* One short line; `kind` picks which gaps matter where it's shown. */
function covNote(c, kind) {
  const m = c.meta,
    intl = !!m.intl,
    female = m.gender === "female";
  const bits = [];
  if (kind === "site") {
    bits.push(
      `Ball-by-ball data from ${covLink("https://cricsheet.org", "Cricsheet")}: men's internationals from 2001, women's from 2003, leagues from their first covered season.`,
    );
    bits.push(
      `Cricsheet withholds Afghanistan's matches (${covLink(CS_AFG, "a protest over Afghan women’s cricket")}); they're added back here from archived Cricsheet files and ESPNcricinfo's ball-by-ball commentary, up to ${AFG_TO}. Some games are ${covLink(CS_MISSING, "missing")}, so totals can be lower than official career figures.`,
    );
  } else if (kind === "profile") {
    bits.push(
      intl
        ? `Totals cover ${esc(m.label)} in Cricsheet's data, plus Afghanistan's matches rebuilt from archived Cricsheet files and ESPNcricinfo (to ${AFG_TO}). Games Cricsheet is ${covLink(CS_MISSING, "missing")} aren't included, so they can be below official figures.`
        : `Totals cover the ${esc(m.label)} seasons in Cricsheet's data; a few matches are ${covLink(CS_MISSING, "missing")}.`,
    );
  } else if (kind === "early") {
    bits.push(
      `This career started before ball-by-ball coverage (${female ? "2003" : "2001"} for internationals), so earlier matches aren't included.`,
    );
  } else if (kind === "afg") {
    bits.push(
      `Cricsheet ${covLink(CS_AFG, "withholds")} Afghanistan's matches; they're added back from archived Cricsheet files and ESPNcricinfo's ball-by-ball commentary, up to ${AFG_TO}.`,
    );
  }
  const txt = bits.join(" "),
    long = txt.replace(/<[^>]+>/g, "").length > 150; // long notes show one line, click for the rest
  return `<div class="covnote${long ? " long" : ""}">${COV_ICON}<span>${txt}</span></div>`;
}
/* Started before coverage = their first season in the data is the cohort's first (Tests/ODIs only;
   T20Is and leagues began inside the coverage window). */
function startedBeforeCoverage(c, x, pid, bowler) {
  if (!x || !c.meta.intl || c.meta.format === "t20") return false;
  const rows = (bowler ? x._byW : x._byB)[pid];
  if (!rows || !rows.length) return false;
  const first = Math.min(...rows.map((r) => r[1])),
    start = +String(c.meta.coverage_from || "").slice(0, 4);
  return first <= start + 1;
}
const _coverageBanner = coverageBanner;
coverageBanner = function () {
  return `<div>${_coverageBanner()}${covNote(cur(), "site")}</div>`;
}; // callers keep only the first element

/* ===================== metric explanations ===================== */
const GLOSSARY = {
  "era index":
    "Runs compared with what an average batter would score on the same balls in the same seasons. 100 = par for their era; 120 = 20% better.",
  "era-adjusted index":
    "Runs compared with what an average batter would score on the same balls in the same seasons. 100 = par for their era; 120 = 20% better.",
  era: "Era-adjusted index: 100 = par for the seasons they played in; higher is better.",
  consistency:
    "How steady their innings scores are: 100 minus the spread of their scores relative to their average. Higher = fewer boom-or-bust innings.",
  conversion: "Of their 50+ scores, the share turned into hundreds.",
  "conversion %": "Of their 50+ scores, the share turned into hundreds.",
  "clutch index":
    "Strike rate in knockout matches compared with their overall strike rate (×100). Above 100 = they score faster when it matters.",
  "acceleration index":
    "Death-overs strike rate divided by powerplay strike rate. Above 1 = they speed up late.",
  "pressure sr":
    "Strike rate while chasing when the required rate is at least 15% above the format's normal scoring rate.",
  "collapse resistance":
    "Strike rate once 3+ (T20) or 4+ (ODI/Test) wickets are down, compared with their overall strike rate (×100).",
  "partnership dependence":
    "How concentrated their runs are with particular partners (Herfindahl index). Lower = scores with anyone.",
  "win-sr ratio": "Strike rate in matches their team won, compared with overall (×100).",
  "strike rotation %": "Share of balls turned into 1s, 2s or 3s.",
  "rot%": "Strike rotation: share of balls turned into 1s, 2s or 3s.",
  "runs/scoring": "Average runs per scoring shot (ignores dot balls).",
  "boundary %": "Share of balls faced that went for four or six.",
  "bnd%": "Share of balls that went for four or six.",
  "dot %": "Share of balls with no run scored.",
  "dot%": "Share of balls with no run scored.",
  "dot % (inv)":
    "Share of balls with no run scored. Percentile is inverted: fewer dots ranks higher.",
  dom: "Dominance (0 to 1): who wins the matchup. Above 0.55 = the batter is on top, below 0.45 = the bowler is, after pulling small samples toward 0.5.",
  dominance:
    "Who wins the matchup, 0 to 1. Above 0.55 = the batter is on top, below 0.45 = the bowler is, after pulling small samples toward 0.5.",
  "percentile ranks":
    "Where the player ranks among rated players in this competition: 90 = better than 90% of them.",
  "percentile profile": "The same percentiles drawn as a shape: bigger = better all round.",
  aggressor: "Archetype: top-30% strike rate and boundary rate.",
  anchor: "Archetype: high average (top 30%) at a below-median strike rate.",
  finisher: "Archetype: fast scorer who keeps it up at the death.",
  accumulator: "Archetype: above-average both in average and strike rate.",
  rotator: "Archetype: everyone else; keeps the score moving without standing out on one axis.",
  "strike bowler": "Takes wickets often: strike rate in the top 30% of rated bowlers.",
  holder: "Keeps runs down: economy in the top 30% of rated bowlers.",
  "powerplay specialist": "Bowls 45%+ of their balls in the powerplay with a decent economy.",
  "death specialist": "Bowls 30%+ of their balls at the death with a decent economy.",
  workhorse: "Bowls across the innings without a stand-out percentile.",
};
let _glPop = null;
function glPop(btn, text) {
  if (!_glPop) {
    _glPop = document.createElement("div");
    _glPop.className = "glpop";
    _glPop.setAttribute("role", "tooltip");
    document.body.appendChild(_glPop);
  }
  _glPop.textContent = text;
  _glPop.style.display = "block";
  const r = btn.getBoundingClientRect(),
    pw = Math.min(300, window.innerWidth - 20);
  _glPop.style.width = pw + "px";
  _glPop.style.left =
    Math.max(10, Math.min(window.innerWidth - pw - 10, r.left + r.width / 2 - pw / 2)) + "px";
  _glPop.style.top = r.bottom + 8 + window.scrollY + "px";
}
function glHide() {
  if (_glPop) _glPop.style.display = "none";
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".gl")) glHide();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") glHide();
});
function decorateGlossary(root) {
  root.querySelectorAll(".kpi .l, th, h2, .pctrow .k, .flab").forEach((el) => {
    if (el.querySelector(".gl") || el.closest(".gl")) return;
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join("")
      .trim()
      .toLowerCase();
    const def = GLOSSARY[own];
    if (!def) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gl";
    b.textContent = "?";
    b.setAttribute("aria-label", "What is " + own + "?");
    b.onmouseenter = () => glPop(b, def);
    b.onmouseleave = glHide;
    b.onfocus = () => glPop(b, def);
    b.onblur = glHide;
    b.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      _glPop && _glPop.style.display === "block" && _glPop.textContent === def
        ? glHide()
        : glPop(b, def);
    };
    const firstEl = [...el.childNodes].find(
      (n) =>
        n.nodeType === 1 &&
        n.classList &&
        (n.classList.contains("r") || n.classList.contains("gl")),
    );
    el.insertBefore(b, firstEl || null);
  });
}
