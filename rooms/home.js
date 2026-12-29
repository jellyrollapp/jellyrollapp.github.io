// Front page: the filmed cards play only while the front page is open and they are in view
(() => {
  const home = document.getElementById('home'), films = [...home.querySelectorAll('.room video')], still = matchMedia('(prefers-reduced-motion: reduce)'), seen = new Set();
  const run = () => { for (const v of films) if (!home.hidden && !still.matches && !document.hidden && seen.has(v)) v.play().catch(() => {}); else v.pause(); };
  const watch = new IntersectionObserver(list => { for (const e of list) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); run(); });
  films.forEach(v => { v.muted = true; watch.observe(v); });
  // the first three cards arrive after these, and a snapping row would stay on these: begin at Pile until someone moves the row
  const row = home.querySelector('.lineup'); let moved = false; for (const e of ['pointerdown', 'wheel', 'keydown']) row.addEventListener(e, () => { moved = true; }, { passive: true });
  const begin = () => { if (!moved) row.scrollLeft = 0; }; begin(); new MutationObserver(begin).observe(document.getElementById('formats'), { childList: true });
  new MutationObserver(run).observe(home, { attributeFilter: ['hidden'] }); still.addEventListener('change', run); document.addEventListener('visibilitychange', run);
})();
