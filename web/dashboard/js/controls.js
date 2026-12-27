function dropdown(items, value, onpick) {
  const el = document.createElement("div");
  el.className = "drop";
  const cur = items.find((x) => String(x.v) === String(value)) || items[0] || { label: "-" };
  el.innerHTML = `<button class="drop-btn" type="button"><span class="drop-cur">${esc(cur.label)}</span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m6 9 6 6 6-6"/></svg></button><div class="drop-menu" style="display:none"></div>`;
  const btn = el.querySelector(".drop-btn"),
    menu = el.querySelector(".drop-menu");
  let html = "",
    lastG = null;
  items.forEach((x) => {
    if (x.group && x.group !== lastG) {
      html += `<div class="drop-g">${esc(x.group)}</div>`;
      lastG = x.group;
    }
    html += `<div class="drop-o${String(x.v) === String(value) ? " on" : ""}" data-v="${esc(String(x.v))}">${esc(x.label)}</div>`;
  });
  menu.innerHTML = html;
  function close() {
    menu.style.display = "none";
    el.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
  }
  function open() {
    menu.style.display = "block";
    el.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
    const on = menu.querySelector(".drop-o.on");
    if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
  }
  btn.setAttribute("aria-haspopup", "listbox");
  btn.setAttribute("aria-expanded", "false");
  menu.setAttribute("role", "listbox");
  menu.querySelectorAll(".drop-o").forEach((o) => {
    o.setAttribute("role", "option");
    o.tabIndex = -1;
  });
  el.addEventListener("keydown", (e) => {
    const os = [...menu.querySelectorAll(".drop-o")],
      isOpen = menu.style.display === "block";
    if (e.key === "Escape" && isOpen) {
      close();
      btn.focus();
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) open();
      let i = os.indexOf(document.activeElement);
      if (i < 0) i = os.findIndex((o) => o.classList.contains("on"));
      i = Math.max(0, Math.min(os.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
      os[i].focus();
      return;
    }
    if (
      (e.key === "Enter" || e.key === " ") &&
      document.activeElement.classList.contains("drop-o")
    ) {
      e.preventDefault();
      document.activeElement.click();
      btn.focus();
    }
  });
  btn.onclick = (e) => {
    e.stopPropagation();
    menu.style.display === "block" ? close() : open();
  };
  menu.querySelectorAll(".drop-o").forEach(
    (o) =>
      (o.onclick = () => {
        close();
        el.setValue(o.dataset.v);
        onpick(o.dataset.v);
      }),
  );
  document.addEventListener("click", (e) => {
    if (!el.contains(e.target)) close();
  });
  el.setValue = (v) => {
    const c = items.find((x) => String(x.v) === String(v));
    if (c) el.querySelector(".drop-cur").textContent = c.label;
    menu
      .querySelectorAll(".drop-o")
      .forEach((o) => o.classList.toggle("on", o.dataset.v === String(v)));
  };
  return el;
}
function buildPaletteIndex() {
  const items = [];
  (window.MODES || []).forEach(([mode, subs]) =>
    subs.forEach(([v, lab]) => items.push({ t: "view", k: v, label: lab, sub: mode })),
  );
  items.push({ t: "view", k: "home", label: "Home", sub: "Discover" });
  IDX.cohorts.forEach((c) => items.push({ t: "cohort", k: c.key, label: c.label, sub: "Dataset" }));
  const C = COH[dataKey()];
  if (C && C.players)
    for (const id in C.players) {
      const pl = C.players[id];
      if (pl.name && !_isId(pl.name))
        items.push({
          t: "player",
          k: id,
          label: pl.name,
          sub: [pl.team, pl.archetype].filter(Boolean).join(" · ") || "Player",
        });
    }
  if (C && C.bowlers)
    for (const id in C.bowlers) {
      const bl = C.bowlers[id];
      if (bl.name && !_isId(bl.name))
        items.push({
          t: "bowler",
          k: id,
          label: bl.name,
          sub: bl.team ? `Bowler · ${bl.team}` : "Bowler",
        });
    }
  return items;
}
function setupPalette() {
  const ov = document.createElement("div");
  ov.className = "cmdk-ov";
  ov.innerHTML = `<div class="cmdk"><input type="text" placeholder="Jump to a player, dataset, or view…" spellcheck="false"/><div class="cmdk-list"></div><div class="cmdk-hint"><span><b>↑↓</b> navigate</span><span><b>↵</b> open</span><span><b>esc</b> close</span><span style="margin-left:auto">players from current dataset</span></div></div>`;
  document.body.appendChild(ov);
  const inp = ov.querySelector("input"),
    list = ov.querySelector(".cmdk-list");
  let items = [],
    filt = [],
    sel = 0;
  const scrollSel = () => {
    const sx = list.querySelector(".cmdk-item.sel");
    if (sx && sx.scrollIntoView) sx.scrollIntoView({ block: "nearest" });
  };
  function open() {
    items = buildPaletteIndex();
    inp.value = "";
    sel = 0;
    ov.classList.add("on");
    filter();
    setTimeout(() => inp.focus(), 0);
  }
  function close() {
    ov.classList.remove("on");
  }
  function filter() {
    const q = inp.value.toLowerCase().trim();
    filt = !q
      ? items.filter((i) => i.t !== "player").slice(0, 40)
      : items.filter((i) => i.label.toLowerCase().includes(q)).slice(0, 50);
    sel = 0;
    draw();
  }
  function draw() {
    list.innerHTML =
      filt
        .map(
          (i, n) =>
            `<div class="cmdk-item${n === sel ? " sel" : ""}" data-n="${n}"><span class="ci-l">${esc(i.label)}</span><span class="ci-t">${esc(i.sub || i.t)}</span></div>`,
        )
        .join("") || '<div class="cmdk-item"><span class="ci-l note">No matches</span></div>';
    list.querySelectorAll(".cmdk-item[data-n]").forEach((el) => {
      el.onmousemove = () => {
        sel = +el.dataset.n;
        mark();
      };
      el.onclick = () => activate(filt[+el.dataset.n]);
    });
    scrollSel();
  }
  function mark() {
    list.querySelectorAll(".cmdk-item").forEach((el, n) => el.classList.toggle("sel", n === sel));
  }
  function activate(it) {
    if (!it) return;
    close();
    if (it.t === "player") {
      state.player = it.k;
      state.bowler = null;
    } else if (it.t === "bowler") {
      state.bowler = it.k;
      state.player = null;
    } else if (it.t === "cohort") {
      state.cohort = it.k;
      state.player = null;
      state.bowler = null;
      state.venue = state.team = state.match = null;
    } else if (it.t === "view") {
      state.view = it.k;
      state.player = null;
      state.bowler = null;
      state.venue = state.team = state.match = null;
    }
    render();
  }
  inp.oninput = filter;
  ov.onclick = (e) => {
    if (e.target === ov) close();
  };
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      ov.classList.contains("on") ? close() : open();
      return;
    }
    if (!ov.classList.contains("on")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      sel = Math.min(sel + 1, filt.length - 1);
      mark();
      scrollSel();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      sel = Math.max(sel - 1, 0);
      mark();
      scrollSel();
    } else if (e.key === "Enter") {
      e.preventDefault();
      activate(filt[sel]);
    }
  });
}
