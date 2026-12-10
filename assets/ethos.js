(function () {
  var root = document.querySelector(".ethos");
  if (!root || !window.requestAnimationFrame) return;
  var stage = root.querySelector(".ethos-stage");
  var quotes = [].slice.call(root.querySelectorAll(".ethos-quotes blockquote"));
  var marks = quotes.map(function (q) { return root.querySelector('.hl[data-q="' + q.getAttribute("data-q") + '"]'); });
  var wide = window.matchMedia("(min-width: 1200px)");

  // each quote is revealed word by word
  quotes.forEach(function (q, n) {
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
    q.style.setProperty("--step", Math.min(40, 1400 / words.length).toFixed(1) + "ms");
    if (n % 2) q.classList.add("left");
  });

  root.classList.add("live");

  var active = -1;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function layout() {
    var top0 = stage.getBoundingClientRect().top;
    var tallest = 0;
    quotes.forEach(function (q, i) {
      q.style.top = "";
      if (wide.matches) {
        var r = marks[i].getBoundingClientRect();
        q.style.top = Math.max(0, (r.top + r.bottom) / 2 - top0 - q.offsetHeight / 2).toFixed(1) + "px";
      }
      tallest = Math.max(tallest, q.offsetHeight);
    });
    // on narrow screens leave room to read the last lines above the quote
    root.style.paddingBottom = wide.matches ? "" : (tallest + 64) + "px";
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
    active = i;
    if (i < 0) return;
    var q = quotes[i];
    clearTimeout(q.timer);
    q.classList.remove("out");
    q.classList.add("on");
    marks[i].classList.add("on");
  }

  // a quote comes out once its words pass the reading line; none at the top of the page
  function update() {
    var vh = window.innerHeight;
    var y = window.pageYOffset;
    var left = document.documentElement.scrollHeight - vh - y;
    var line = vh * (wide.matches ? 0.55 : 0.42);
    var end = vh * (wide.matches ? 0.9 : 0.6);
    line += (end - line) * clamp(1 - left / (vh * 0.35), 0, 1);
    var i = -1;
    if (y > vh * 0.08) marks.forEach(function (m, j) { if (m.getBoundingClientRect().top < line) i = j; });
    if (i !== active) show(i);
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
  if (wide.addEventListener) wide.addEventListener("change", layout);
  layout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
})();
