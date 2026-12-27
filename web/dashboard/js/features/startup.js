/* ===================== wiring ===================== */
const _paint = paint;
paint = function (app) {
  if (!(state.view === "matches" && state.match)) INN_COL = INN_COL_DEFAULT.slice();
  _paint(app);
  if (state.fm && meta(state.cohort).intl && state.view !== "live" && state.view !== "schedule") {
    const c = cur(),
      ok = c && c.meta && c.meta.fm;
    app.insertBefore(
      $(
        `<div class="covnote fmnote">${COV_ICON}<span>${
          ok
            ? `<b>Full members only:</b> every number on this page counts only matches between the 12 ICC full members (${c.meta.matches.toLocaleString()} of ${(meta(state.cohort).matches || 0).toLocaleString()} matches).`
            : "Full-members data for this competition arrives with the next weekly data rebuild, so this page shows all matches."
        }</span></div>`,
      ),
      app.firstChild,
    );
  }
  window._syncSince && window._syncSince();
  decorateGlossary(app);
  decorateCompare(app);
};
{
  // late-arriving panels (career, matchups, extras) get explanations too
  let t = 0;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => {
      const a = document.getElementById("app");
      if (a) {
        decorateGlossary(a);
        decorateCompare(a);
      }
    }, 120);
  }).observe(document.getElementById("app"), { childList: true, subtree: true });
}
const _init = init;
init = function () {
  _init();
  mountSinceControl();
  window._syncSince && window._syncSince();
  // phones: search hides behind a button so the header stays two rows tall
  const cbar = document.querySelector("header .cbar"),
    hdr = document.querySelector("header");
  if (cbar && !cbar.querySelector(".hsearch-btn")) {
    const sb = document.createElement("button");
    sb.type = "button";
    sb.className = "hsearch-btn";
    sb.setAttribute("aria-label", "Search");
    sb.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>';
    sb.onclick = () => {
      const on = hdr.classList.toggle("searching");
      sb.setAttribute("aria-expanded", on);
      if (on) {
        const i = document.getElementById("search");
        i && i.focus();
      }
      setH();
    };
    cbar.appendChild(sb);
    const fb = document.createElement("button");
    fb.type = "button";
    fb.className = "hfilter-btn";
    fb.setAttribute("aria-label", "Filters");
    fb.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg><span class="fdot"></span>';
    fb.onclick = () => {
      const on = hdr.classList.toggle("filtering");
      fb.setAttribute("aria-expanded", on);
      if (on) {
        hdr.classList.remove("searching");
        sb.setAttribute("aria-expanded", false);
      }
      setH();
    };
    const sbClick = sb.onclick;
    sb.onclick = () => {
      hdr.classList.remove("filtering");
      fb.setAttribute("aria-expanded", false);
      sbClick();
    };
    cbar.insertBefore(fb, sb);
    fb.insertAdjacentHTML("beforeend", '<span class="fl">Filters</span>');
    // phones: search lives in the bottom tab bar as a fifth tab
    const mb = document.getElementById("modebar");
    if (mb && !mb.querySelector(".srchtab")) {
      const st = document.createElement("button");
      st.type = "button";
      st.className = "modebtn srchtab";
      st.setAttribute("aria-label", "Search");
      st.innerHTML =
        '<span class="mb-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg></span><span class="mb-l">Search</span>';
      st.onclick = () => {
        sb.onclick();
        if (hdr.classList.contains("searching")) window.scrollTo({ top: 0 });
      };
      mb.appendChild(st);
    }
  }
  const setH = () =>
    document.documentElement.style.setProperty(
      "--hdr",
      (document.querySelector("header") || {}).offsetHeight + "px",
    );
  setH();
  window.addEventListener("resize", setH);
};

/* Phones: the filter row (time window, full members) tucks away while scrolling down and comes
   back on the way up, so the sticky header doesn't take a fifth of the screen. */
(function () {
  let lastY = 0;
  window.addEventListener(
    "scroll",
    () => {
      const y = window.scrollY,
        hf = document.getElementById("sinceHost");
      if (!hf) return;
      const tuck = window.innerWidth < 640 && y > 160 && y > lastY + 4;
      if (tuck) hf.classList.add("tucked");
      else if (y < lastY - 4 || y <= 160) hf.classList.remove("tucked");
      lastY = y;
    },
    { passive: true },
  );
})();
// click a clamped coverage note to read all of it; links inside still work
document.addEventListener("click", (e) => {
  const n = e.target.closest(".covnote");
  if (!n || e.target.closest("a") || (window.innerWidth >= 640 && !n.classList.contains("long")))
    return;
  n.classList.toggle("open");
});

/* ---------- Motion: big numbers count up and charts draw themselves in when they come into view ----------
   Skipped entirely for people who ask their system for reduced motion. */
(function () {
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) return;
  const NUM = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/;
  function countUp(el) {
    if (el.dataset.counted || el.children.length) return;
    el.dataset.counted = "1";
    const raw = el.textContent.trim(),
      m = NUM.exec(raw);
    if (!m) return;
    const target = parseFloat(m[2].replace(/,/g, ""));
    if (!isFinite(target) || Math.abs(target) < 2) return;
    const dec = (m[2].split(".")[1] || "").length,
      comma = m[2].includes(","),
      t0 = performance.now(),
      dur = 700;
    const fmt = (v) => {
      let s = v.toFixed(dec);
      if (comma)
        s = Number(s).toLocaleString("en-US", {
          minimumFractionDigits: dec,
          maximumFractionDigits: dec,
        });
      return m[1] + s + m[3];
    };
    const step = (now) => {
      const k = Math.max(0, Math.min(1, (now - t0) / dur)),
        e = 1 - Math.pow(1 - k, 3); // a frame can start before t0
      el.textContent = fmt(target * e);
      if (k < 1) requestAnimationFrame(step);
      else el.textContent = raw;
    };
    requestAnimationFrame(step);
  }
  function drawIn(svg) {
    if (svg.dataset.drawn) return;
    svg.dataset.drawn = "1";
    svg.querySelectorAll("polyline").forEach((pl) => {
      let len = 0;
      try {
        len = pl.getTotalLength();
      } catch (e) {
        return;
      }
      if (!len || len < 40) return;
      pl.style.strokeDasharray = len;
      pl.style.strokeDashoffset = len;
      pl.getBoundingClientRect();
      pl.style.transition = "stroke-dashoffset .9s cubic-bezier(.3,.7,.2,1)";
      pl.style.strokeDashoffset = 0;
      setTimeout(() => {
        pl.style.strokeDasharray = "";
        pl.style.strokeDashoffset = "";
        pl.style.transition = "";
      }, 1000);
    });
    const bars = [...svg.querySelectorAll("rect")].filter(
      (r) => +r.getAttribute("height") > 2 && +r.getAttribute("width") < 80,
    );
    if (bars.length >= 3)
      bars.forEach((r, i) => {
        r.classList.add("bar-grow");
        r.style.animationDelay = Math.min(i * 18, 360) + "ms";
      });
  }
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        if (e.target.tagName.toLowerCase() === "svg") drawIn(e.target);
        else countUp(e.target);
      }),
    { threshold: 0.25 },
  );
  const scan = (root) => {
    root.querySelectorAll(".kpi .n, .hx-big, .kpi-like").forEach((el) => {
      if (!el.dataset.counted) io.observe(el);
    });
    root.querySelectorAll('svg[role="img"]').forEach((svg) => {
      if (!svg.dataset.drawn) io.observe(svg);
    });
  };
  const app = document.getElementById("app");
  if (!app) return;
  let pend = 0;
  new MutationObserver(() => {
    if (pend) return;
    pend = requestAnimationFrame(() => {
      pend = 0;
      scan(app);
    });
  }).observe(app, { childList: true, subtree: true });
  scan(app);
})();

/* ---------- chart text: charts scale with their panel, so set their labels to 11-13px as shown on
   screen, then thin out rows of labels that would touch, evenly ---------- */
(function () {
  const app = document.getElementById("app");
  if (!app) return;
  function fit(svg) {
    const m = svg.getScreenCTM();
    if (!m || !m.a || svg.querySelector(".netn")) return;
    const T = [...svg.querySelectorAll("text")];
    if (!T.length) return;
    T.forEach((t) => {
      if (!t.dataset.fs)
        t.dataset.fs = t.getAttribute("font-size") || parseFloat(getComputedStyle(t).fontSize);
      const shown = t.dataset.fs * m.a;
      t.style.visibility = "";
      t.style.fontSize =
        +t.dataset.fs > 12 ? "" : (Math.max(11, Math.min(13, shown)) / m.a).toFixed(2) + "px";
    });
    const rows = {};
    T.forEach((t) => {
      if (!t.getAttribute("transform"))
        (rows[t.getAttribute("y")] = rows[t.getAttribute("y")] || []).push([
          t,
          t.getBoundingClientRect(),
        ]);
    });
    Object.values(rows).forEach((R) => {
      if (R.length < 3) return;
      R.sort((a, b) => a[1].left - b[1].left);
      const fits = (n) => {
        const K = R.filter((_, i) => i % n === 0);
        return K.every((k, i) => !i || k[1].left >= K[i - 1][1].right + 4);
      };
      let n = 1;
      while (n < R.length && !fits(n)) n++;
      R.forEach(([t], i) => {
        if (i % n) t.style.visibility = "hidden";
      });
    });
  }
  let pend = 0;
  const all = () => {
    if (!pend)
      pend = requestAnimationFrame(() => {
        pend = 0;
        app.querySelectorAll("svg[viewBox]").forEach(fit);
      });
  };
  new MutationObserver(all).observe(app, { childList: true, subtree: true });
  window.addEventListener("resize", all);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(all);
  all();
})();

/* ---------- keyboard access: anything that opens on click but isn't a link or button (cards, chips,
   rows, the discovery hero) gets a tab stop, and Enter or Space clicks it. Rows that already hold a
   link are left alone: the link is the keyboard route. Chart dots stay mouse-only. ---------- */
(function () {
  const NATIVE = /^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY|LABEL|OPTION)$/;
  const fix = () => {
    document.querySelectorAll("body *").forEach((e) => {
      if (
        !e.onclick ||
        e.dataset.kb ||
        NATIVE.test(e.tagName) ||
        e instanceof SVGElement ||
        e.hasAttribute("tabindex")
      )
        return;
      if (e.tagName === "TR" && e.querySelector("a[href]")) return;
      if (/(^|\s|-)(ov|overlay|backdrop)(\s|$)/.test(String(e.className))) return; // click-outside-to-close layers
      e.tabIndex = 0;
      e.dataset.kb = "1";
      if (!/^(TR|TH|TD|LI)$/.test(e.tagName) && !e.getAttribute("role"))
        e.setAttribute("role", "button");
    });
  };
  let queued = false;
  new MutationObserver(() => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        fix();
      });
    }
  }).observe(document.body, { childList: true, subtree: true });
  fix();
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if ((e.key === "Enter" || e.key === " ") && t && t.dataset && t.dataset.kb === "1") {
      e.preventDefault();
      t.click();
    }
  });
})();
