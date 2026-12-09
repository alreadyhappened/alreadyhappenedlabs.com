(function () {
  var root = document.querySelector(".ethos");
  if (!root || !window.requestAnimationFrame) return;
  var stage = root.querySelector(".ethos-stage");
  var win = root.querySelector(".ethos-window");
  var flow = root.querySelector(".ethos-flow");
  var side = root.querySelector(".ethos-quotes");
  var quotes = [].slice.call(side.querySelectorAll("blockquote"));
  var marks = quotes.map(function (q, i) { return root.querySelector('.hl[data-q="' + i + '"]'); });
  var narrow = window.matchMedia("(max-width: 900px)");

  // each quote is revealed word by word
  quotes.forEach(function (q) {
    var p = q.querySelector("p");
    var words = p.textContent.trim().split(/\s+/);
    p.textContent = "";
    words.forEach(function (w, i) {
      var s = document.createElement("span");
      s.className = "w";
      s.textContent = (i === 0 ? "“" : "") + w + (i === words.length - 1 ? "”" : "");
      s.style.setProperty("--i", i);
      p.appendChild(s);
      if (i < words.length - 1) p.appendChild(document.createTextNode(" "));
    });
    q.style.setProperty("--n", words.length);
    q.style.setProperty("--step", Math.min(45, 1500 / words.length).toFixed(1) + "ms");
    q.weight = 0.8 + words.length / 55;
  });

  root.classList.add("live");

  var bounds = [], offs = [], tops = [], total = 1, W = 0, H = 0, active = -1;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  function layout() {
    var vh = stage.clientHeight;
    var cs = getComputedStyle(stage);
    var inner = vh - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    var small = narrow.matches;
    var qmax = 0;
    quotes.forEach(function (q) { q.style.top = ""; qmax = Math.max(qmax, q.offsetHeight); });
    if (small) {
      W = inner - qmax - (parseFloat(cs.rowGap) || 0);
      side.style.height = qmax + "px";
    } else {
      W = inner;
      side.style.height = W + "px";
    }
    H = flow.offsetHeight;
    win.style.height = Math.min(H, W) + "px";
    var top0 = flow.getBoundingClientRect().top;
    tops = marks.map(function (m) { return m.getBoundingClientRect().top - top0; });
    var maxOff = Math.max(0, H - W);
    offs = tops.map(function (y) { return clamp(y - W * (small ? 0.25 : 0.35), 0, maxOff); });
    offs.push(maxOff);
    for (var i = 1; i < offs.length; i++) offs[i] = Math.max(offs[i], offs[i - 1]);
    var sum = quotes.reduce(function (a, q) { return a + q.weight; }, 0);
    total = sum * vh * (small ? 0.38 : 0.32);
    bounds = [];
    var acc = 0;
    quotes.forEach(function (q) { bounds.push(acc / sum); acc += q.weight; });
    bounds.push(1);
    root.style.height = (vh + total) + "px";
    update();
  }

  function show(i) {
    if (active > -1) {
      var old = quotes[active];
      old.classList.remove("on");
      old.classList.add("out");
      marks[active].classList.remove("on");
      clearTimeout(old.timer);
      old.timer = setTimeout(function () { old.classList.remove("out"); }, 800);
    }
    var q = quotes[i];
    clearTimeout(q.timer);
    q.classList.remove("out");
    q.classList.add("on");
    marks[i].classList.add("on");
    active = i;
  }

  function update() {
    var P = clamp(-root.getBoundingClientRect().top / total, 0, 1);
    var i = 0;
    while (i < quotes.length - 1 && P >= bounds[i + 1]) i++;
    var t = (P - bounds[i]) / (bounds[i + 1] - bounds[i]);
    var off = offs[i] + (offs[i + 1] - offs[i]) * smooth((t - 0.55) / 0.45);
    flow.style.transform = off > 0 ? "translateY(" + (-off).toFixed(1) + "px)" : "";
    win.style.setProperty("--mt", off > 1 ? "1.5rem" : "0px");
    win.style.setProperty("--mb", off < H - W - 1 ? "2.5rem" : "0px");
    if (i !== active) show(i);
    if (!narrow.matches) {
      var q = quotes[i];
      q.style.top = clamp(tops[i] - off, 0, Math.max(0, W - q.offsetHeight)).toFixed(1) + "px";
    }
  }

  function onFrame(fn) {
    var queued = false;
    return function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; fn(); });
    };
  }
  window.addEventListener("scroll", onFrame(update), { passive: true });
  window.addEventListener("resize", onFrame(layout));
  if (narrow.addEventListener) narrow.addEventListener("change", layout);
  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
})();
