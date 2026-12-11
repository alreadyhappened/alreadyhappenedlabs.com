// Working paper pages: highlight the section being read in the left-hand navigation,
// and open its subsections.
(() => {
  const nav = document.querySelector('.toc');
  if (!nav) return;
  const pairs = [...nav.querySelectorAll('a')]
    .map(a => [a, document.getElementById(decodeURIComponent(a.hash.slice(1)))])
    .filter(([, el]) => el);
  nav.classList.add('live');

  let current = null, queued = false;
  function update() {
    queued = false;
    const line = innerHeight * 0.3;
    let active = null;
    for (const [a, el] of pairs) {
      if (el.getBoundingClientRect().top <= line) active = a;
    }
    // at the very bottom the last heading may never reach the line
    const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    if (end && pairs.length) active = pairs[pairs.length - 1][0];
    if (active === current) return;
    current = active;
    const top = active && active.closest('.toc > ol > li');
    for (const [a] of pairs) {
      a.classList.toggle('on', a === active);
      a.classList.toggle('in', !!top && a.parentElement === top && a !== active);
      if (a === active) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
    for (const li of nav.querySelectorAll(':scope > ol > li')) li.classList.toggle('open', li === top);
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();
})();
