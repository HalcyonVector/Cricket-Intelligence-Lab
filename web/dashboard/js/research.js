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
