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
      { cx: 200, cy: 184, r: 94, stroke: "#333", label: "Physical things", ly: 120, fill: "#333" },
      { cx: 200, cy: 208, r: 52, stroke: "#9a9a9a", label: "Living things", ly: 213, fill: "#9a9a9a" },
    ];
    C.forEach((c, i) => {
      el("circle", { cx: c.cx, cy: c.cy, r: c.r, fill: "none", stroke: c.stroke, "stroke-width": 1.4, class: "draw", style: `--len:${(2 * Math.PI * c.r).toFixed(0)};--d:${i * 0.35}s`, pathLength: 1 }, s);
      const t = el("text", { x: 200, y: c.ly, "text-anchor": "middle", fill: c.fill, class: "lbl fade detail", style: `--d:${0.6 + i * 0.35}s` }, s);
      t.textContent = c.label;
    });
    return s;
  }

  // ---------------------------------------------------------------- 2. patterns entering minds
  // The same pattern enters two different minds. Human: split by a line (unconscious below,
  // conscious above). Digital: a pixel frame, where the pattern arrives and is rendered in pixels.
  const wavePattern = (cx, y, w) => {
    let d = "";
    for (let k = 0; k <= 48; k++) {
      const x = cx - w / 2 + (w * k) / 48;
      d += `${k ? "L" : "M"} ${x.toFixed(1)} ${(y - 6 * Math.sin((k / 48) * Math.PI * 4)).toFixed(1)} `;
    }
    return d;
  };
  function ingress() {
    const s = svgBox();
    const defs = el("defs", {}, s);

    // human mind
    const hx = 200, hy = 80, hr = 68;
    s.dataset.parts = "human digital";
    const hClip = el("clipPath", { id: "h-in" }, defs);
    el("circle", { cx: hx, cy: hy, r: hr - 1 }, hClip);
    const hLow = el("clipPath", { id: "h-low" }, defs);
    el("rect", { x: hx - hr, y: hy, width: hr * 2, height: hr }, hLow);
    const hg = el("g", { class: "part", "data-part": "human" }, s);
    // the pattern drifts down from above and sinks below the line
    el("path", { d: wavePattern(hx, hy - 110, 52), fill: "none", stroke: PURPLE, "stroke-width": 1.6, "stroke-linecap": "round", class: "detail h-fall" }, hg);
    const inside = el("g", { "clip-path": "url(#h-in)", class: "detail" }, hg);
    const low = el("g", { "clip-path": "url(#h-low)" }, inside);
    el("rect", { x: hx - hr, y: hy, width: hr * 2, height: hr, fill: PURPLE, "fill-opacity": 0.06, class: "fade", style: "--d:1.4s" }, low);
    for (let k = 0; k < 4; k++) {
      el("path", { d: wavePattern(hx, hy + 14 + k * 12, 150), fill: "none", stroke: PURPLE, "stroke-width": 0.9, opacity: 0.45, class: "swirl", style: `--d:${(k * 0.5).toFixed(1)}s` }, low);
    }
    // a little of it surfaces above the line
    el("path", { d: wavePattern(hx, hy - 22, 22), fill: "none", stroke: BLUE, "stroke-width": 1.4, "stroke-linecap": "round", class: "h-rise" }, inside);
    el("circle", { cx: hx, cy: hy, r: hr, fill: "none", stroke: "#333", "stroke-width": 1.4, class: "draw", pathLength: 1 }, hg);
    el("line", { x1: hx - hr, x2: hx + hr, y1: hy, y2: hy, stroke: "#9a9a9a", "stroke-width": 1, class: "draw", pathLength: 1, style: "--d:0.4s" }, hg);

    // digital mind
    const dx = 200, dy = 248, dh = 56;
    const dg = el("g", { class: "part", "data-part": "digital" }, s);
    // the same pattern drifts in
    el("path", { d: wavePattern(dx, dy - 92, 52), fill: "none", stroke: PURPLE, "stroke-width": 1.6, "stroke-linecap": "round", class: "detail d-fall" }, dg);
    // a grid of pixels inside
    const grid = el("g", { class: "detail fade", style: "--d:0.3s" }, dg);
    for (let gx = dx - dh + 10; gx < dx + dh; gx += 10)
      for (let gy = dy - dh + 10; gy < dy + dh; gy += 10)
        el("rect", { x: gx - 0.6, y: gy - 0.6, width: 1.2, height: 1.2, fill: "#9a9a9a" }, grid);
    // the pattern, rendered in pixels
    const px = el("g", { class: "detail d-pixels" }, dg);
    for (let k = 0; k < 9; k++) {
      const x = dx - 40 + k * 10, y = dy - Math.round((8 * Math.sin((k / 8) * Math.PI * 4)) / 10) * 10;
      el("rect", { x: x - 4, y: y - 4, width: 8, height: 8, fill: PURPLE, opacity: 0.75, class: "pix", style: `--d:${(1.6 + k * 0.08).toFixed(2)}s` }, px);
    }
    el("rect", { x: dx - dh, y: dy - dh, width: dh * 2, height: dh * 2, fill: "none", stroke: "#333", "stroke-width": 1.4, class: "draw", pathLength: 1 }, dg);
    // corner pixels: a selection frame
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) =>
      el("rect", { x: dx + a * dh - 3, y: dy + b * dh - 3, width: 6, height: 6, fill: "#fff", stroke: "#333", "stroke-width": 1.2 }, dg));
    return s;
  }

  // ---------------------------------------------------------------- 3. settling wave
  function settling() {
    const s = svgBox();
    const x0 = 40, x1 = 360, y0 = 160;
    el("line", { x1: x0, x2: x1 + 16, y1: y0, y2: y0, stroke: "#9a9a9a", "stroke-width": 1, "stroke-dasharray": "3 4", class: "fade" }, s);
    el("line", { x1: x0, x2: x0, y1: 60, y2: 262, stroke: "#333", "stroke-width": 1.4, class: "fade" }, s);
    let d = "";
    for (let x = x0; x <= x1; x += 1.5) {
      const t = (x - x0) / (x1 - x0);
      const y = y0 - 96 * Math.exp(-4.2 * t) * Math.cos(t * Math.PI * 2 * 5.4);
      d += `${x === x0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    const wave = el("path", { d, fill: "none", stroke: BLUE, "stroke-width": 1.8, "stroke-linejoin": "round", class: "draw slow detail", pathLength: 1 }, s);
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
      const r = 5 + i * 7.6;
      const ph = i * 0.7;
      // a ridge: a slightly squashed, wavering loop, broken in a place or two
      const gapA = rnd() * Math.PI * 2, gapW = i % 3 === 0 ? 0.5 : 0.18;
      let d = "", pen = false;
      for (let k = 0; k <= 180; k++) {
        const a = (k / 180) * Math.PI * 2;
        const inGap = Math.abs(((a - gapA + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < gapW;
        if (inGap) { pen = false; continue; }
        const rr = r * (1 + 0.05 * Math.sin(3 * a + ph) + 0.03 * Math.sin(5 * a - ph));
        const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
        d += `${pen ? "L" : "M"} ${x.toFixed(1)} ${y.toFixed(1)} `;
        pen = true;
      }
      const t = i / n;
      el("path", {
        d, fill: "none", stroke: t > 0.6 ? BLUE : "#555", "stroke-width": 1, class: "ridge detail",
        style: `--d:${(0.15 + i * 0.16).toFixed(2)}s;--o:${(0.35 + 0.5 * t).toFixed(2)}`,
      }, s);
    }
    const R = 5 + (n + 1.8) * 7.6;
    el("circle", { cx, cy, r: R * 1.08, fill: "url(#haze)", class: "fade detail", style: "--d:2.4s" }, s);
    el("circle", { cx, cy, r: R, fill: "none", stroke: BLUE, "stroke-width": 5, opacity: 0.35, filter: "url(#glow)", class: "fade ring detail", style: "--d:2.4s" }, s);
    el("circle", { cx, cy, r: R, fill: "none", stroke: BLUE, "stroke-width": 1.4, class: "draw ring", pathLength: 1, style: "--d:2.3s" }, s);
    return s;
  }

  // ---------------------------------------------------------------- build
  const visuals = [circles, ingress, settling, fingerprint];
  // each drawing is cropped to its own shape so all four share one height,
  // and its lines are re-weighted so they all read the same on screen
  const CROP = [[56, 16, 288, 288], [128, 8, 144, 303], [36, 56, 344, 210], [78, 38, 244, 244]];
  const REF = 260;
  const stage = document.createElement("div");
  stage.className = "map-stage";
  const cols = visuals.map((make, i) => {
    const c = document.createElement("div");
    c.className = "map-col";
    c.dataset.i = i;
    c.tabIndex = 0;
    const svg = make();
    const [x, y, w, h] = CROP[i];
    svg.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
    svg.style.aspectRatio = `${w} / ${h}`;
    svg.querySelectorAll("[stroke-width]").forEach((n) => n.setAttribute("stroke-width", (parseFloat(n.getAttribute("stroke-width")) * h / REF).toFixed(2)));
    c.appendChild(svg);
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
    dot.setAttribute("cx", -99);
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 3200), e = 1 - Math.pow(1 - k, 2);
      const q = p.getPointAtLength(L * e);
      dot.setAttribute("cx", q.x); dot.setAttribute("cy", q.y);
      if (k < 1) runT = requestAnimationFrame(step); else dot.style.opacity = 0;
    };
    runT = requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------- hover / focus
  let active = -1;
  function activate(i) {
    if (i === active) return;
    active = i;
    root.classList.toggle("focus", i >= 0);
    cols.forEach((c, k) => c.classList.toggle("on", k === i));
    if (i < 0) { write.classList.remove("on"); cancelAnimationFrame(runT); waveSvg._dot.style.opacity = 0; return; }
    if (i === 2) run(); else { cancelAnimationFrame(runT); waveSvg._dot.style.opacity = 0; }
    const s = D.sections[i] || {};
    const block = (x) => {
      const links = (x.links || []).map((l) => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join("");
      const body = (x.text ? x.text.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join("") : "") + (links ? `<div class="links">${links}</div>` : "");
      return body;
    };
    const parts = cols[i].querySelector("svg").dataset.parts;
    let any = false;
    if (parts) {
      write.innerHTML = parts.split(" ").map((k) => {
        const b = block(s[k] || {});
        if (b) any = true;
        return `<div class="part" data-part="${k}">${b}</div>`;
      }).join("");
    } else {
      write.innerHTML = block(s);
      any = !!write.innerHTML;
    }
    place(i);
    write.classList.toggle("on", any);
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
    const parts = write.querySelectorAll(".part");
    if (parts.length) {
      // each write-up sits level with its own drawing
      write.style.top = (r.top - m.top) + "px";
      write.style.height = r.height + "px";
      parts.forEach((p) => {
        const g = c.querySelector(`g[data-part="${p.dataset.part}"]`).getBoundingClientRect();
        // the first sits above its drawing's middle, the second below, so they never meet
        const mid = g.top + g.height / 2 - r.top;
        p.style.top = (p.dataset.part === parts[0].dataset.part ? mid - p.offsetHeight + 12 : mid - 12) + "px";
      });
    } else {
      write.style.height = "";
      write.style.top = (r.top - m.top + r.height / 2 - write.offsetHeight / 2) + "px";
    }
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
