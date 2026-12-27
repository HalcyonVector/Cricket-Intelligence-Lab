/* ===================== matches ===================== */
function resultText(mt) {
  return mt.winner
    ? `${mt.winner} won`
    : mt.result
      ? mt.result.replace(/^\w/, (ch) => ch.toUpperCase())
      : "No result";
}
function matchesView(app) {
  const c = cur();
  app.appendChild(
    $(
      `<div><h1>Matches</h1><p class="sub">The latest ${esc(c.meta.label)} matches in the data. Open one for the scorecard summary, run progression and runs per over.</p></div>`,
    ),
  );
  const box = $(
    '<div class="loadbox"><div class="spinner"></div><div>Loading matches…</div></div>',
  );
  app.appendChild(box);
  ensureExtras(c.meta.key, (x) => {
    box.className = "";
    box.innerHTML = "";
    if (!x || !x.recent || !x.recent.length) {
      box.innerHTML =
        '<div class="cov">Match pages arrive with the next weekly data rebuild.</div>';
      return;
    }
    const q = $(
      `<div class="panel"><div class="toolbar"><div class="field"><span class="flab">Filter</span><div class="swrap2"><input id="mq" placeholder="team or venue…"/></div></div></div><div id="ml"></div></div>`,
    );
    box.appendChild(q);
    const list = q.querySelector("#ml");
    const draw = (f) => {
      list.innerHTML =
        x.recent
          .filter(
            (mt) => !f || (mt.teams.join(" ") + " " + (mt.venue || "")).toLowerCase().includes(f),
          )
          .map(
            (mt) =>
              `<a class="mrow" ${goAttr("match", mt.id)}><span class="dim num">${esc(mt.date)}</span><span><b>${esc(mt.teams[0])}</b> <span class="dim">vs</span> <b>${esc(mt.teams[1])}</b>${mt.stage ? ` <span class="badge">${esc(mt.stage)}</span>` : ""}<div class="dim" style="font-size:12px">${esc(mt.venue || "")}</div></span><span class="mres">${esc(resultText(mt))}<div class="dim num" style="font-size:12px">${mt.inns.map((i) => `${i.runs}/${i.wkts}`).join(" · ")}</div></span></a>`,
          )
          .join("") || '<span class="note">No matches match.</span>';
      wireLinks(list);
    };
    draw("");
    q.querySelector("#mq").oninput = (e) => draw(e.target.value.toLowerCase().trim());
  });
}
