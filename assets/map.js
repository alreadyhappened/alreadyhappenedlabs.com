/* Front-page map. Write-ups and links live in assets/map.json:
   "text" is the write-up, "links" is a list of { "label": "...", "href": "..." }. */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const root = document.getElementById("map");
  if (!root) return;

  const BLUE = "#4a7fc1", PURPLE = "#8a5cb0";
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const svgBox = () => el("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" });

  // seeded random, so the drawing is the same on every visit
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // ---------------------------------------------------------------- 1. nested circles
  function circles() {
    const s = svgBox();
    const C = [
      { cx: 200, cy: 160, r: 140, stroke: BLUE, label: "Cognition", ly: 44, fill: BLUE },
      { cx: 200, cy: 206, r: 94, stroke: "#333", label: "Physical things", ly: 136, fill: "#333" },
      { cx: 200, cy: 248, r: 52, stroke: "#9a9a9a", label: "Living things", ly: 253, fill: "#9a9a9a" },
    ];
    C.forEach((c, i) => {
      el("circle", { cx: c.cx, cy: c.cy, r: c.r, fill: "none", stroke: c.stroke, "stroke-width": 1.4, class: "draw", style: `--len:${(2 * Math.PI * c.r).toFixed(0)};--d:${i * 0.35}s`, pathLength: 1 }, s);
      const t = el("text", { x: 200, y: c.ly, "text-anchor": "middle", fill: c.fill, class: "lbl fade", style: `--d:${0.6 + i * 0.35}s` }, s);
      t.textContent = c.label;
    });
    return s;
  }

  // ---------------------------------------------------------------- 2. patterns entering minds
  function ingress() {
    const s = svgBox();
    const defs = el("defs", {}, s);
    // the edge of the space of patterns: the big circle, reaching in from the left
    const R = 330, CX = -262, CY = 160;
    const view = el("clipPath", { id: "view-2" }, defs);
    el("rect", { x: 0, y: 0, width: 400, height: 320 }, view);
    el("circle", { cx: CX, cy: CY, r: R, fill: "none", stroke: BLUE, "stroke-width": 1.4, class: "draw", pathLength: 1, "clip-path": "url(#view-2)" }, s);

    // two minds: human (round) and digital (square), each split by a line
    const minds = [
      { kind: "human", x: 300, y: 100, r: 36 },
      { kind: "digital", x: 300, y: 222, r: 34 },
    ];
    minds.forEach((m, mi) => {
      const shape = (attrs) =>
        m.kind === "human"
          ? el("circle", { cx: m.x, cy: m.y, r: m.r, ...attrs })
          : el("rect", { x: m.x - m.r, y: m.y - m.r, width: m.r * 2, height: m.r * 2, rx: 6, ...attrs });

      // lines stream out of the big circle into the lower half of each mind
      for (let k = 0; k < 22; k++) {
        const a = (-0.42 + (mi ? 0.06 : -0.06)) + (mi ? 0.42 : 0) + rnd() * 0.36;   // angle on the big circle
        const sx = CX + R * Math.cos(a), sy = CY + R * Math.sin(a);
        const ex = m.x - m.r * (0.2 + rnd() * 0.5), ey = m.y + m.r * (0.15 + rnd() * 0.6);
        const c1x = sx + 40 + rnd() * 50, c1y = sy + (rnd() - 0.5) * 70;
        const c2x = ex - 60 - rnd() * 40, c2y = ey + (rnd() - 0.2) * 60;
        const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`;
        el("path", { d, class: "draw", fill: "none", stroke: PURPLE, "stroke-width": 0.7, opacity: 0.22, pathLength: 1, style: `--d:${(0.3 + rnd() * 0.6).toFixed(2)}s` }, s);
        el("path", { d, class: "stream", stroke: PURPLE, style: `--d:${(rnd() * 4.5).toFixed(2)}s;--o:${(0.45 + rnd() * 0.45).toFixed(2)}` }, s);
      }

      // lower half: unconscious, full of moving pattern
      const clip = el("clipPath", { id: `low-${mi}` }, defs);
      el("rect", { x: m.x - m.r - 2, y: m.y, width: m.r * 2 + 4, height: m.r + 2 }, clip);
      const inner = el("clipPath", { id: `in-${mi}` }, defs);
      inner.appendChild(shape({}));
      const g = el("g", { "clip-path": `url(#in-${mi})` }, s);
      const low = el("g", { "clip-path": `url(#low-${mi})` }, g);
      el("rect", { x: m.x - m.r, y: m.y, width: m.r * 2, height: m.r, fill: PURPLE, opacity: 0.07 }, low);
      for (let k = 0; k < 7; k++) {
        const y = m.y + 5 + k * (m.r / 7);
        let d = `M ${m.x - m.r - 20} ${y}`;
        for (let x = m.x - m.r - 20; x <= m.x + m.r + 20; x += 6) d += ` L ${x} ${(y + Math.sin(x / 7 + k) * 2.2).toFixed(1)}`;
        el("path", { d, class: "swirl", stroke: PURPLE, style: `--d:${(k * 0.4).toFixed(1)}s` }, low);
      }
      // upper half: conscious, clear, one thing surfacing
      el("circle", { cx: m.x, cy: m.y - m.r * 0.42, r: 3.2, fill: BLUE, class: "surface", style: `--d:${mi * 1.6}s` }, g);

      s.appendChild(shape({ fill: "none", stroke: "#333", "stroke-width": 1.4, class: "draw", pathLength: 1, style: `--d:${0.4 + mi * 0.3}s` }));
      el("line", { x1: m.x - m.r, x2: m.x + m.r, y1: m.y, y2: m.y, stroke: "#9a9a9a", "stroke-width": 1, "stroke-dasharray": "3 3", class: "fade", style: `--d:${0.9 + mi * 0.3}s` }, s);
    });
    return s;
  }

  // ---------------------------------------------------------------- 3. settling wave
  function settling() {
    const s = svgBox();
    const x0 = 40, x1 = 360, y0 = 160;
    el("line", { x1: x0, x2: x1 + 16, y1: y0, y2: y0, stroke: "#9a9a9a", "stroke-width": 1, "stroke-dasharray": "3 4", class: "fade" }, s);
    el("line", { x1: x0, x2: x0, y1: 60, y2: 262, stroke: "#333", "stroke-width": 1.2, class: "fade" }, s);
    let d = "";
    for (let x = x0; x <= x1; x += 1.5) {
      const t = (x - x0) / (x1 - x0);
      const y = y0 - 96 * Math.exp(-4.2 * t) * Math.cos(t * Math.PI * 2 * 5.4);
      d += `${x === x0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    const wave = el("path", { d, fill: "none", stroke: BLUE, "stroke-width": 1.8, "stroke-linejoin": "round", class: "draw slow", pathLength: 1 }, s);
    el("circle", { cx: x1, cy: y0, r: 5, fill: "#fff", stroke: BLUE, "stroke-width": 1.4, class: "fade", style: "--d:2.4s" }, s);
    const dot = el("circle", { r: 4, fill: BLUE, class: "runner" }, s);
    s._wave = wave; s._dot = dot;
    return s;
  }

  // ---------------------------------------------------------------- 4. fingerprint to ring
  function fingerprint() {
    const s = svgBox();
    const defs = el("defs", {}, s);
    const f = el("filter", { id: "glow", x: "-30%", y: "-30%", width: "160%", height: "160%" }, defs);
    el("feGaussianBlur", { stdDeviation: 5 }, f);
    const g = el("radialGradient", { id: "haze" }, defs);
    el("stop", { offset: "0.55", "stop-color": BLUE, "stop-opacity": 0 }, g);
    el("stop", { offset: "0.92", "stop-color": BLUE, "stop-opacity": 0.1 }, g);
    el("stop", { offset: "1", "stop-color": BLUE, "stop-opacity": 0 }, g);
    const cx = 200, cy = 160, n = 13;
    el("circle", { cx, cy, r: 3, fill: "#333", class: "fade" }, s);
    for (let i = 1; i <= n; i++) {
      const r = 6 + i * 8.6;
      const ph = i * 0.7;
      // a ridge: a slightly squashed, wavering loop, broken in a place or two
      const gapA = rnd() * Math.PI * 2, gapW = i % 3 === 0 ? 0.5 : 0.18;
      let d = "", pen = false;
      for (let k = 0; k <= 180; k++) {
        const a = (k / 180) * Math.PI * 2;
        const inGap = Math.abs(((a - gapA + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < gapW;
        if (inGap) { pen = false; continue; }
        const rr = r * (1 + 0.05 * Math.sin(3 * a + ph) + 0.03 * Math.sin(5 * a - ph));
        const x = cx + rr * 0.84 * Math.cos(a), y = cy + rr * 1.0 * Math.sin(a) - (r / 100) * 10 * Math.cos(a) ** 2;
        d += `${pen ? "L" : "M"} ${x.toFixed(1)} ${y.toFixed(1)} `;
        pen = true;
      }
      const t = i / n;
      el("path", {
        d, fill: "none", stroke: t > 0.6 ? BLUE : "#555", "stroke-width": 1, class: "ridge",
        style: `--d:${(0.15 + i * 0.16).toFixed(2)}s;--o:${(0.35 + 0.5 * t).toFixed(2)}`,
      }, s);
    }
    const R = 6 + (n + 1.6) * 8.6;
    el("ellipse", { cx, cy, rx: R * 0.92, ry: R * 1.06, fill: "url(#haze)", class: "fade", style: "--d:2.4s" }, s);
    el("ellipse", { cx, cy, rx: R * 0.86, ry: R, fill: "none", stroke: BLUE, "stroke-width": 5, opacity: 0.35, filter: "url(#glow)", class: "fade ring", style: "--d:2.4s" }, s);
    el("ellipse", { cx, cy, rx: R * 0.86, ry: R, fill: "none", stroke: BLUE, "stroke-width": 1.6, class: "draw ring", pathLength: 1, style: "--d:2.3s" }, s);
    return s;
  }

  // ---------------------------------------------------------------- build
  const visuals = [circles, ingress, settling, fingerprint];
  const stage = document.createElement("div");
  stage.className = "map-stage";
  const cols = visuals.map((make, i) => {
    const c = document.createElement("div");
    c.className = "map-col";
    c.dataset.i = i;
    c.tabIndex = 0;
    c.appendChild(make());
    stage.appendChild(c);
    return c;
  });
  const write = document.createElement("div");
  write.className = "map-write";
  root.append(stage, write);

  let D = { sections: [] };
  fetch(root.dataset.src || "assets/map.json").then((r) => r.json()).then((d) => (D = d)).catch(() => {});

  // ---------------------------------------------------------------- the wave's runner
  const waveSvg = cols[2].querySelector("svg");
  let runT = null;
  function run() {
    const p = waveSvg._wave, dot = waveSvg._dot, L = p.getTotalLength();
    const t0 = performance.now();
    cancelAnimationFrame(runT);
    dot.style.opacity = 1;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 3200), e = 1 - Math.pow(1 - k, 2);
      const q = p.getPointAtLength(L * e);
      dot.setAttribute("cx", q.x); dot.setAttribute("cy", q.y);
      if (k < 1) runT = requestAnimationFrame(step); else dot.style.opacity = 0;
    };
    runT = requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------- reveal on first view
  const show = () => { root.classList.add("in"); setTimeout(run, 400); };
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); show(); } }, { threshold: 0.3 });
    io.observe(root);
  } else show();

  // ---------------------------------------------------------------- hover / focus
  let active = -1;
  function activate(i) {
    if (i === active) return;
    active = i;
    root.classList.toggle("focus", i >= 0);
    cols.forEach((c, k) => c.classList.toggle("on", k === i));
    if (i < 0) { write.classList.remove("on"); return; }
    if (i === 2) run();
    const s = D.sections[i] || {};
    const links = (s.links || []).map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join("");
    write.innerHTML = (s.text ? s.text.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join("") : "") + (links ? `<div class="links">${links}</div>` : "");
    place(i);
    write.classList.toggle("on", !!(s.text || links));
  }
  function place(i) {
    const phone = window.matchMedia("(max-width: 800px)").matches;
    write.classList.toggle("below", phone);
    if (phone) { write.style.left = ""; write.style.top = ""; return; }
    const c = cols[i], m = root.getBoundingClientRect(), r = c.getBoundingClientRect();
    // beside the hovered drawing: to its right, or to its left for the last one
    const right = i < cols.length - 1;
    const x = right ? r.right - m.left : r.left - m.left - write.offsetWidth;
    write.style.left = x + "px";
    write.style.top = (r.top - m.top + r.height / 2 - write.offsetHeight / 2) + "px";
  }

  const fine = window.matchMedia("(hover: hover)").matches;
  if (fine) {
    cols.forEach((c, i) => c.addEventListener("mouseenter", () => activate(i)));
    root.addEventListener("mouseleave", () => activate(-1));
  } else {
    cols.forEach((c, i) => c.addEventListener("click", () => activate(active === i ? -1 : i)));
  }
  // keyboard focus opens a section too; a tap or click is handled above
  let pointing = false;
  root.addEventListener("pointerdown", () => { pointing = true; setTimeout(() => (pointing = false), 0); });
  cols.forEach((c, i) => c.addEventListener("focus", () => { if (!pointing) activate(i); }));
  root.addEventListener("focusout", (e) => { if (!root.contains(e.relatedTarget)) activate(-1); });
  window.addEventListener("resize", () => { if (active >= 0) place(active); });
})();
