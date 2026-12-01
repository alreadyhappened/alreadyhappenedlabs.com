/* Front-page map. All words and numbers come from assets/map.json — edit that file, not this one. */
(function () {
  const SVGNS = "http://www.w3.org/2000/svg";
  const root = document.getElementById("map");
  if (!root) return;

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const txt = (parent, x, y, s, attrs = {}) => { const t = el("text", { x, y, ...attrs }, parent); t.textContent = s; return t; };

  fetch(root.dataset.src || "assets/map.json")
    .then((r) => r.json())
    .then(build)
    .catch(() => {});

  function build(D) {
    const N = D.nodes;
    const isGap = (id) => N[id] && N[id].gap;
    const studyLabel = (sid) => `${D.studies[sid].name} (${D.studies[sid].state})`;
    const studyHref = (sid) => `${D.studies_page}#${sid}`;
    const qsAt = (id) => D.questions.filter((q) => q.at === id);

    // ---------------------------------------------------------------- rows
    function rowFor(id, opts = {}) {
      const n = N[id];
      const row = document.createElement("div");
      row.id = id;
      row.dataset.id = id;
      if (n.gap) {
        row.className = `row gap gap-${n.gap}`;
        const bridges = (n.studies || []).map((sid) =>
          `<a class="bridge state-${D.studies[sid].state.replace(/\s+/g, "-")}" href="${studyHref(sid)}">${esc(studyLabel(sid))}</a>`).join("");
        row.innerHTML = `<div class="rail"></div><div class="body"><a class="title" href="#${id}">${esc(n.title)}</a>` +
          (bridges ? `<div class="bridges">${bridges}</div>` : "") + `</div>`;
        if (n.studies && n.studies.length) el("svg", { class: "bridge-lines", "aria-hidden": "true" }, row);
      } else {
        row.className = `row step status-${n.status}` + (opts.first ? " first" : "");
        const qs = qsAt(id).map((q) => `<li id="${q.id}">${esc(q.text)}</li>`).join("");
        row.innerHTML = `<div class="rail"><span class="marker"></span></div><div class="body">` +
          `<a class="title" href="#${id}">${esc(n.title)}</a>` + (qs ? `<ul class="qs">${qs}</ul>` : "") + `</div>`;
      }
      return row;
    }

    const route = document.createElement("div");
    route.className = "route";
    let startFresh = true, lastStep = null;
    for (const item of D.route) {
      if (typeof item === "string") {
        route.appendChild(rowFor(item, { first: startFresh && !isGap(item) }));
        startFresh = false;
        if (!isGap(item)) lastStep = item;
      } else if (item.region) {
        const r = document.createElement("div");
        r.className = "row region";
        r.innerHTML = `<div class="rail"></div><div class="body"><h2>${esc(item.region)}</h2></div>`;
        route.appendChild(r);
        startFresh = true;
      } else if (item.branch) {
        const b = document.createElement("div");
        b.className = `row branchrow status-${N[lastStep].status}`;
        b.innerHTML = `<div class="rail"></div><div class="body"><div class="branch">` +
          `<h2 class="branch-name">${esc(item.branch)}</h2><div class="subroute"></div><div class="fog-end" aria-hidden="true"></div></div></div>`;
        el("svg", { class: "branch-link", "aria-hidden": "true" }, b);
        const sub = b.querySelector(".subroute");
        item.items.forEach((id) => sub.appendChild(rowFor(id)));
        route.appendChild(b);
      }
    }

    // ---------------------------------------------------------------- key
    const key = document.createElement("aside");
    key.className = "key";
    key.innerHTML = ["evidence", "idea", "reasoning", "gap"].map((k) =>
      `<div class="key-item key-${k}"><span class="key-sample"><span class="key-line"></span><span class="marker"></span></span><span>${esc(D.key[k])}</span></div>`).join("");

    // ---------------------------------------------------------------- overview
    const overview = buildOverview(D);

    const bodyWrap = document.createElement("div");
    bodyWrap.className = "map-body";
    bodyWrap.append(route, key);

    // ---------------------------------------------------------------- panel
    const panel = document.createElement("div");
    panel.className = "map-panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.innerHTML = `<button class="close" type="button" aria-label="Close">×</button><div class="panel-inner"></div>`;

    root.append(overview, bodyWrap, panel);

    // ---------------------------------------------------------------- behaviour
    root.addEventListener("click", (e) => {
      const a = e.target.closest("a.title");
      if (a) { e.preventDefault(); open(a.getAttribute("href").slice(1), true); }
      const o = e.target.closest("[data-goto]");
      if (o) { const r = document.getElementById(o.dataset.goto); if (r) r.scrollIntoView({ behavior: "smooth", block: "center" }); }
    });
    panel.querySelector(".close").addEventListener("click", close);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) close(); });
    window.addEventListener("hashchange", fromHash);

    function open(id, setHash) {
      const n = N[id];
      if (!n) return;
      const inner = panel.querySelector(".panel-inner");
      let h = `<h3 class="${n.status === "reasoning" ? "reasoning" : ""}">${esc(n.title)}</h3>`;
      if (n.text) h += `<p>${esc(n.text)}</p>`;
      const qs = qsAt(id);
      if (qs.length) h += `<ul class="qs">${qs.map((q) => `<li>${esc(q.text)}</li>`).join("")}</ul>`;
      if (n.studies) h += `<div class="bridges">${n.studies.map((sid) => `<a class="bridge" href="${studyHref(sid)}">${esc(studyLabel(sid))}</a>`).join("")}</div>`;
      inner.innerHTML = h;
      (n.drawings || []).forEach((d) => inner.appendChild(drawing(D, d)));
      panel.hidden = false;
      panel.scrollTop = 0;
      document.querySelectorAll(".row.active").forEach((r) => r.classList.remove("active"));
      const row = document.getElementById(id);
      if (row) row.classList.add("active");
      if (setHash) history.replaceState(null, "", "#" + id);
    }
    function close() {
      panel.hidden = true;
      document.querySelectorAll(".row.active").forEach((r) => r.classList.remove("active"));
      history.replaceState(null, "", location.pathname + location.search);
    }
    function fromHash() {
      let id = decodeURIComponent(location.hash.slice(1));
      const q = D.questions.find((x) => x.id === id);
      if (q) id = q.at;
      if (N[id]) {
        open(id, false);
        const r = document.getElementById(id);
        if (r) r.scrollIntoView({ block: "center" });
      }
    }

    // bridges and branch link are drawn from the laid-out positions
    const redraw = () => { drawBridges(root); drawBranchLink(root); };
    redraw();
    window.addEventListener("resize", redraw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
    setTimeout(redraw, 400);
    fromHash();
  }

  // ---------------------------------------------------------------- bridges across gaps
  function drawBridges(root) {
    root.querySelectorAll(".row.gap").forEach((row) => {
      const svg = row.querySelector(":scope > svg.bridge-lines");
      if (!svg) return;
      const rb = row.getBoundingClientRect();
      const rail = row.querySelector(":scope > .rail").getBoundingClientRect();
      const rx = rail.left - rb.left + rail.width / 2, h = rb.height;
      svg.setAttribute("width", rb.width); svg.setAttribute("height", h);
      svg.setAttribute("viewBox", `0 0 ${rb.width} ${h}`);
      svg.innerHTML = "";
      row.querySelectorAll(":scope > .body .bridge").forEach((a) => {
        const b = a.getBoundingClientRect();
        const lx = b.left - rb.left - 6, ly = b.top - rb.top + b.height / 2;
        const d = `M ${rx} 0 C ${rx} ${ly * 0.7}, ${lx - 26} ${ly}, ${lx} ${ly} C ${lx - 26} ${ly}, ${rx} ${ly + (h - ly) * 0.3}, ${rx} ${h}`;
        el("path", { d, class: "bridge-path " + [...a.classList].filter((c) => c.startsWith("state-")).join(" ") }, svg);
      });
    });
  }

  function drawBranchLink(root) {
    const row = root.querySelector(".row.branchrow");
    if (!row) return;
    const svg = row.querySelector(":scope > svg.branch-link");
    const first = row.querySelector(".subroute .row .rail");
    if (!svg || !first) return;
    const rb = row.getBoundingClientRect();
    const rail = row.querySelector(":scope > .rail").getBoundingClientRect();
    const f = first.getBoundingClientRect();
    const x0 = rail.left - rb.left + rail.width / 2, x1 = f.left - rb.left + f.width / 2, y1 = f.top - rb.top;
    svg.setAttribute("width", rb.width); svg.setAttribute("height", rb.height);
    svg.setAttribute("viewBox", `0 0 ${rb.width} ${rb.height}`);
    svg.innerHTML = "";
    el("path", { d: `M ${x0} 0 C ${x0} ${y1 * 0.8}, ${x1} ${y1 * 0.2}, ${x1} ${y1}`, class: "branch-path" }, svg);
  }

  // ---------------------------------------------------------------- overview strip
  function buildOverview(D) {
    const N = D.nodes;
    const seq = [];           // main route in order, with region starts
    const regions = [];
    let branchAfter = null;
    D.route.forEach((it) => {
      if (typeof it === "string") seq.push(it);
      else if (it.region) regions.push({ name: it.region, start: seq.length });
      else if (it.branch) branchAfter = seq.length - 1;
    });
    regions.forEach((r, i) => (r.end = (regions[i + 1] ? regions[i + 1].start : seq.length) - 1));

    const step = 22, pad = 14, gapReg = 22;
    const xs = [];
    let x = pad;
    seq.forEach((id, i) => {
      if (i > 0 && regions.some((r) => r.start === i)) x += gapReg;
      xs.push(x);
      x += step;
    });
    const W = x - step + pad, H = 64, y = 18;
    const wrap = document.createElement("div");
    wrap.className = "overview";
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, wrap);

    const isGap = (id) => N[id].gap;
    const regionOf = (i) => regions.findIndex((r) => i >= r.start && i <= r.end);
    seq.forEach((id, i) => {
      if (isGap(id)) return;
      const st = N[id].status;
      const sameNext = i + 1 < seq.length && regionOf(i + 1) === regionOf(i);
      const samePrev = i > 0 && regionOf(i - 1) === regionOf(i);
      // half-segments either side of each step; none into a gap's centre
      if (samePrev) el("line", { x1: xs[i] - step / 2, y1: y, x2: xs[i], y2: y, class: `ov-line status-${st}` }, svg);
      if (sameNext) el("line", { x1: xs[i], y1: y, x2: xs[i] + step / 2, y2: y, class: `ov-line status-${st}` }, svg);
    });
    seq.forEach((id, i) => {
      const n = N[id];
      const g = el("g", { class: "ov-node", "data-goto": id }, svg);
      if (n.gap) {
        el("circle", { cx: xs[i], cy: y, r: 7, class: `ov-gap gap-${n.gap}` }, g);
      } else {
        el("circle", { cx: xs[i], cy: y, r: 3.4, class: `ov-mark status-${n.status}` }, g);
        el("circle", { cx: xs[i], cy: y, r: 9, fill: "transparent" }, g);
      }
    });
    if (branchAfter != null) {
      const bx = xs[branchAfter] + step / 2;
      el("path", { d: `M ${bx} ${y} C ${bx} ${y + 8}, ${bx + 8} ${y + 12}, ${bx + 16} ${y + 14}`, class: "ov-branch" }, svg);
      el("circle", { cx: bx + 22, cy: y + 15, r: 7, class: "ov-gap gap-later" }, svg);
    }
    regions.forEach((r) => {
      const t = txt(svg, xs[r.start] - 3, H - 8, r.name, { class: "ov-region", "data-goto": seq[r.start] });
    });
    return wrap;
  }

  // ---------------------------------------------------------------- drawings
  function drawing(D, name) {
    const spec = D.drawings[name];
    const fig = document.createElement("figure");
    fig.className = "drawing";
    let svg;
    if (spec.kind === "nested-venn") svg = venn(spec);
    else if (spec.kind === "lines") svg = lines(spec);
    else if (spec.kind === "tendency") svg = tendency(spec, D.drawings[name]);
    else if (spec.kind === "perspective") svg = perspective(spec, D.drawings[spec.from]);
    if (svg) fig.appendChild(svg);
    const cap = document.createElement("figcaption");
    cap.textContent = D.caption;
    fig.appendChild(cap);
    return fig;
  }

  function venn(spec) {
    const svg = el("svg", { viewBox: "0 0 360 300", role: "img" });
    const defs = el("defs", {}, svg);
    const m = el("marker", { id: "arrowhead", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
    el("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "#000" }, m);
    // each circle sits low inside the one around it
    const C = [{ cx: 180, cy: 150, r: 140 }, { cx: 180, cy: 196, r: 92 }, { cx: 180, cy: 238, r: 44 }];
    C.forEach((c, i) => el("circle", { ...c, class: "venn-c venn-" + i }, svg));
    txt(svg, 180, 38, spec.circles[0], { class: "d-label", "text-anchor": "middle" });
    txt(svg, 180, 128, spec.circles[1], { class: "d-label", "text-anchor": "middle" });
    txt(svg, 180, 243, spec.circles[2], { class: "d-label", "text-anchor": "middle" });
    // two arrows from the outer circle into Life
    el("path", { d: "M 70 92 C 70 190, 110 238, 138 238", class: "d-arrow", "marker-end": "url(#arrowhead)" }, svg);
    el("path", { d: "M 290 92 C 290 190, 250 238, 222 238", class: "d-arrow", "marker-end": "url(#arrowhead)" }, svg);
    return svg;
  }

  function frame(W, H, L, R, T, B) {
    return { W, H, L, R, T, B, pw: W - L - R, ph: H - T - B };
  }

  function xLabels(svg, f, labels, X) {
    labels.forEach((s, i) => {
      const t = txt(svg, X(i), f.H - f.B + 12, s, { class: "d-tick", "text-anchor": "end", transform: `rotate(-38 ${X(i)} ${f.H - f.B + 12})` });
    });
  }

  function lines(spec) {
    const f = frame(380, 270, 34, 92, 22, 88);
    const svg = el("svg", { viewBox: `0 0 ${f.W} ${f.H}`, role: "img" });
    const n = spec.x.length;
    const X = (i) => f.L + (f.pw * i) / (n - 1);
    const Y = (v) => f.T + f.ph * (1 - (v - spec.y[0]) / (spec.y[1] - spec.y[0]));
    // shading
    if (spec.shade) {
      const half = f.pw / (n - 1) / 2;
      let spans = [];
      if (spec.shade.at) spans = spec.shade.at.map((s) => [spec.x.indexOf(s), spec.x.indexOf(s)]);
      else spans = [[spec.x.indexOf(spec.shade.from), spec.x.indexOf(spec.shade.to)]];
      spans.forEach(([a, b]) => {
        const x0 = Math.max(f.L, X(a) - half), x1 = Math.min(f.L + f.pw, X(b) + half);
        el("rect", { x: x0, y: f.T, width: x1 - x0, height: f.ph, class: "d-shade" }, svg);
        txt(svg, (x0 + x1) / 2, f.T - 6, spec.shade.label, { class: "d-small", "text-anchor": "middle" });
      });
    }
    // axis ticks
    [spec.y[0], spec.y[1]].forEach((v) => txt(svg, f.L - 6, Y(v) + 3.5, String(v), { class: "d-tick", "text-anchor": "end" }));
    spec.series.forEach((s, k) => {
      const d = s.values.map((v, i) => `${i ? "L" : "M"} ${X(i)} ${Y(v)}`).join(" ");
      el("path", { d, class: "d-series d-series-" + k }, svg);
      s.values.forEach((v, i) => el("circle", { cx: X(i), cy: Y(v), r: 2.4, class: "d-dot d-dot-" + k }, svg));
      txt(svg, X(n - 1) + 8, Y(s.values[n - 1]) + 4, s.name, { class: "d-label d-label-" + k });
    });
    xLabels(svg, f, spec.x, X);
    return svg;
  }

  function tendencyAxes(svg, f, spec, Y) {
    el("line", { x1: f.L, x2: f.L + f.pw, y1: Y(0), y2: Y(0), class: "d-zero" }, svg);
    txt(svg, f.L + f.pw + 6, Y(0) + 4, spec.zero, { class: "d-small" });
    txt(svg, f.L + f.pw + 6, Y(1) + 4, spec.top, { class: "d-small" });
    txt(svg, f.L + f.pw + 6, Y(-1) + 4, spec.bottom, { class: "d-small" });
    txt(svg, f.L - 6, Y(1) + 3.5, "+1", { class: "d-tick", "text-anchor": "end" });
    txt(svg, f.L - 6, Y(-1) + 3.5, "−1", { class: "d-tick", "text-anchor": "end" });
  }

  function tendency(spec) {
    const f = frame(380, 260, 34, 70, 16, 86);
    const svg = el("svg", { viewBox: `0 0 ${f.W} ${f.H}`, role: "img" });
    const n = spec.x.length;
    const X = (i) => f.L + (f.pw * i) / (n - 1);
    const Y = (v) => f.T + f.ph * (1 - (v + 1) / 2);
    tendencyAxes(svg, f, spec, Y);
    el("path", { d: spec.values.map((v, i) => `${i ? "L" : "M"} ${X(i)} ${Y(v)}`).join(" "), class: "d-series d-series-0" }, svg);
    spec.values.forEach((v, i) => el("circle", { cx: X(i), cy: Y(v), r: 2.4, class: "d-dot d-dot-0" }, svg));
    xLabels(svg, f, spec.x, X);
    return svg;
  }

  function perspective(spec, base) {
    const wrap = document.createElement("div");
    wrap.className = "panels";
    spec.panels.forEach((p) => {
      const f = frame(380, 250, 34, 70, 30, 86);
      const svg = el("svg", { viewBox: `0 0 ${f.W} ${f.H}`, role: "img" });
      const n = base.x.length + (p.beyond ? 1 : 0);
      const X = (i) => f.L + (f.pw * i) / (n - 1);
      const Y = (v) => f.T + f.ph * (1 - (v + 1) / 2);
      txt(svg, f.L, 14, p.label, { class: "d-label" });
      tendencyAxes(svg, f, base, Y);
      const u = base.x.indexOf(p.until);
      const v = base.values;
      // dashed trend from Archaic through the point of view, carried across
      const slope = (v[u] - v[0]) / (u || 1);
      const last = n - 1;
      const clampV = (val) => Math.max(-1, Math.min(1, val));
      let endI = last, endV = v[0] + slope * last;
      if (endV < -1 || endV > 1) { endV = clampV(endV); endI = (endV - v[0]) / slope; }
      el("line", { x1: X(0), y1: Y(v[0]), x2: X(endI), y2: Y(endV), class: "d-trend" }, svg);
      // solid up to the point of view, dotted after it
      el("path", { d: v.slice(0, u + 1).map((val, i) => `${i ? "L" : "M"} ${X(i)} ${Y(val)}`).join(" "), class: "d-series d-series-0" }, svg);
      if (u < v.length - 1) el("path", { d: v.slice(u).map((val, i) => `${i ? "L" : "M"} ${X(u + i)} ${Y(val)}`).join(" "), class: "d-after" }, svg);
      if (p.beyond) {
        el("line", { x1: X(u), y1: Y(v[u]), x2: X(u + 1), y2: Y(v[u]), class: "d-after" }, svg);
        txt(svg, X(u + 1) + 5, Y(v[u]) + 4, p.beyond, { class: "d-label" });
      }
      v.slice(0, u + 1).forEach((val, i) => el("circle", { cx: X(i), cy: Y(val), r: 2.4, class: "d-dot d-dot-0" }, svg));
      xLabels(svg, f, base.x, X);
      wrap.appendChild(svg);
    });
    return wrap;
  }
})();
