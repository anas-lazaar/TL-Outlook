/* One clock for all five sections.
   In a browser it runs by itself, and only while something moves.
   To film a page frame by frame, set window.__manual = true before it loads
   (or add ?manual to the address) and call window.__step(milliseconds) once per frame. */
(() => {
  const jobs = new Set();
  let raf = 0, last = 0;
  window.__manual ??= new URLSearchParams(location.search).has('manual');

  function tick(dt) { for (const job of [...jobs]) if (jobs.has(job)) job(dt); }
  function frame(t) {
    raf = 0;
    tick(last ? Math.min(t - last, 50) : 0);          /* after a pause, carry on instead of jumping ahead */
    last = jobs.size ? t : 0;
    wake();
  }
  function wake() { if (jobs.size && !raf && !window.__manual) raf = requestAnimationFrame(frame); }
  window.__step = dt => {
    for (const a of document.getAnimations()) { a.pause(); a.currentTime = (a.currentTime || 0) + dt; }   /* small CSS states too */
    tick(dt);
  };

  function bezier(x1, y1, x2, y2) {
    const at = (a, b, t) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let lo = 0, hi = 1, t = x;
      for (let i = 0; i < 30; i++) { const e = at(x1, x2, t) - x; if (Math.abs(e) < 1e-6) break; e > 0 ? hi = t : lo = t; t = (lo + hi) / 2; }
      return at(y1, y2, t);
    };
  }

  /* A scene is a set of moves that can be stopped together. */
  function scene() {
    const mine = new Map();
    const add = job => { const held = dt => { if (!me.paused) job(dt); }; mine.set(job, held); jobs.add(held); wake(); };
    const drop = job => { jobs.delete(mine.get(job)); mine.delete(job); };
    const me = {
      paused: false,
      /* calls draw(0…1), eased, for ms milliseconds */
      run(ms, draw, ease = clock.ease) {
        return new Promise(done => {
          let t = 0; draw(0);
          const job = dt => { t += dt; const p = Math.min(1, t / ms); if (p === 1) drop(job); draw(p === 1 ? 1 : ease(p), p); if (p === 1) done(); };
          add(job);
        });
      },
      /* waits; when a test is given, time only passes while it is true */
      wait(ms, passes) {
        return new Promise(done => { let t = 0; const job = dt => { if (!passes || passes()) t += dt; if (t >= ms) { drop(job); done(); } }; add(job); });
      },
      /* calls draw(dt) on every frame until draw returns false */
      each(draw) { const job = dt => { if (draw(dt) === false) drop(job); }; add(job); return () => drop(job); },
      stop() { [...mine.keys()].forEach(drop); },
      get busy() { return mine.size > 0; }
    };
    return me;
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const query = new URLSearchParams(location.search);
  window.clock = {
    scene, bezier,
    ease: bezier(.2, 0, 0, 1),
    linear: x => x,
    get calm() { return calm.matches || query.has('calm'); },
    still: query.has('still'),                         /* ?still shows the finished picture at once */
    query,
    /* runs start once, when enough of the section is on screen */
    seen(el, start, share = .45) {
      const io = new IntersectionObserver(list => { if (list.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { threshold: share });
      io.observe(el);
    }
  };
})();
