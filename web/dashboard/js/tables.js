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
