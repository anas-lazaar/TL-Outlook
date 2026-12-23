(() => {
  const root = document.querySelector('.casa');
  const word = root.querySelector('h1');
  const glyphs = [...word.children];
  const small = matchMedia('(max-width:700px)');
  const now = { dusk: 0, lit: 0, open: 0, lag: 0 };
  const set = (name, v) => { now[name] = v; root.style.setProperty('--' + name, v.toFixed(4)); };

  /* Each letter is placed by its ink, so the word runs exactly from margin to margin. */
  function setWord() {
    const phone = small.matches, size = parseFloat(getComputedStyle(word).fontSize), u = root.clientWidth / (phone ? 390 : 1600);
    const c = document.createElement('canvas').getContext('2d');
    c.font = '500 200px "Familjen Grotesk"';
    const m = [...'Nobody'].map(ch => { const t = c.measureText(ch); return [-t.actualBoundingBoxLeft / 200, t.actualBoundingBoxRight / 200]; });
    const want = (phone ? 590 : 1504) * u, ink = m.reduce((s, [a, b]) => s + b - a, 0) * size;
    const gaps = [1, 1, .74, .74, .8], unit = (want - ink) / gaps.reduce((a, b) => a + b);
    let x = (phone ? 0 : 48) * u;
    glyphs.forEach((g, i) => { g.style.left = (x - m[i][0] * size) + 'px'; x += (m[i][1] - m[i][0]) * size + (gaps[i] || 0) * unit; });
  }

  /* ---- the signature move: day, dusk, one window, day ---- */
  const film = clock.scene(), slow = clock.bezier(.45, 0, .55, 1), soft = clock.bezier(.4, 0, .6, 1);
  const byDay = root.querySelector('.by-day'), byNight = root.querySelector('.by-night');
  const caption = night => { byDay.hidden = night; byNight.hidden = !night; };
  async function evening() {
    await film.wait(1400);
    await film.run(7000, p => set('dusk', p), slow);
    await film.wait(350);
    await film.run(450, p => set('lit', p), soft);
    caption(true);
    await film.wait(5200);
    await film.run(300, p => set('lit', 1 - p), soft);
    caption(false);
    await film.run(3000, p => set('dusk', 1 - p), slow);
    played = true;
  }
  let played = false;

  /* The word moves a little slower than the house when the page scrolls. */
  const drift = clock.scene(); let goal = 0;
  function scrolled(top) {
    if (clock.calm) return;
    goal = Math.min(1, Math.max(0, top / root.clientHeight * 1.4));
    if (!drift.busy) drift.each(dt => { const d = goal - now.lag; if (Math.abs(d) < .0005) { set('lag', goal); return false; } set('lag', now.lag + d * (1 - Math.exp(-dt / 70))); });
  }
  addEventListener('scroll', () => scrolled(-root.getBoundingClientRect().top), { passive: true });
  new IntersectionObserver(([e]) => {                                 /* also tells the scroll position inside a frame */
    if (e.isIntersecting) scrolled(e.intersectionRect.top - e.boundingClientRect.top);
    else if (played) { played = false; if (!clock.calm && !clock.still) clock.seen(root, evening); }
  }, { threshold: Array.from({ length: 101 }, (_, i) => i / 100) }).observe(root);

  /* ---- the dates ---- */
  const dates = root.querySelector('.dates'), months = root.querySelector('.months'), say = root.querySelector('.say');
  const main = root.querySelector('.act .button'), book = root.querySelector('.book');
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const nights = [];                                                  /* { y, m, d, week, full, el } in order */

  /* Sample bookings. The same month always gives the same nights, and weekends fill first. */
  function booked(y, m, count) {
    let seed = (y * 12 + m) * 2654435761 % 4294967296; const next = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const full = []; let left = 0;
    for (let d = 1; d <= count; d++) {
      const week = new Date(y, m, d).getDay();
      if (left > 0) left--; else if (next() < (week === 5 ? .62 : week === 6 ? .3 : .13)) left = 1 + Math.floor(next() * 3);
      full.push(left > 0);
    }
    return full;
  }
  function build() {
    const from = clock.query.get('month') ? new Date(clock.query.get('month') + '-01T12:00') : new Date(); let rows = 0;
    for (let k = 0; k < 2; k++) {
      const first = clock.query.get('month') ? new Date(from.getFullYear(), from.getMonth() + k, 1) : new Date(from.getFullYear(), from.getMonth() + 1 + k, 1);
      const y = first.getFullYear(), m = first.getMonth(), count = new Date(y, m + 1, 0).getDate(), full = booked(y, m, count), lead = (first.getDay() + 6) % 7;
      const box = document.createElement('section'); box.className = 'month'; box.style.setProperty('--first', lead + 1);
      const h = document.createElement('h2'); h.textContent = MONTH[m]; const ol = document.createElement('ol'); box.append(h, ol);
      for (let d = 1; d <= count; d++) {
        const week = new Date(y, m, d).getDay(), li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small');
        b.type = 'button'; b.className = 'night-of' + (full[d - 1] ? ' full' : ''); s.textContent = DAY[week][0]; b.append(s, String(d)); b.tabIndex = -1;
        b.setAttribute('aria-label', `${DAY[week]} ${d} ${MONTH[m]} ${y}, ${full[d - 1] ? 'full' : 'free'}`);
        li.append(b); ol.append(li); nights.push({ y, m, d, full: full[d - 1], el: b });
      }
      months.append(box); rows += Math.ceil((lead + count) / 7);
    }
    root.style.setProperty('--row', Math.min(42, Math.floor(424 / rows)));
  }
  build();

  let from = -1, to = -1, isOpen = false;
  const canLeave = i => from >= 0 && i > from && nights.slice(from, i).every(n => !n.full);
  const name = n => `${n.d} ${MONTH[n.m]}`;
  function paint(over = -1) {
    nights.forEach((n, i) => {
      const inside = from >= 0 && i >= from && i <= (to < 0 ? from : to);
      n.el.classList.toggle('stay', inside); n.el.setAttribute('aria-pressed', inside);
      n.el.classList.toggle('maybe', to < 0 && over > from && i > from && i <= over && canLeave(over));
      n.el.setAttribute('aria-disabled', n.full && !(to < 0 && canLeave(i)));
    });
    const a = nights[from], b = nights[to], count = to - from;
    say.textContent = from < 0 ? 'Choose your first night.' : to < 0 ? 'Choose the day you leave.' : `${count === 1 ? '1 night' : count + ' nights'}, ${a.m === b.m ? a.d : name(a)} to ${name(b)}.`;
    book.hidden = to < 0; if (to >= 0) book.textContent = `Book ${count === 1 ? '1 night' : count + ' nights'}`;
    main.classList.toggle('quiet', isOpen && to >= 0);
  }
  function pick(i) {
    if (to < 0 && canLeave(i)) to = i;
    else if (nights[i].full) return;
    else { from = i; to = -1; }
    paint();
  }
  const reach = i => { nights.forEach((n, j) => { n.el.tabIndex = j === i ? 0 : -1; }); };
  nights.forEach((n, i) => {
    n.el.addEventListener('click', () => { reach(i); pick(i); });
    n.el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') paint(i); });
    n.el.addEventListener('focus', () => { reach(i); paint(i); });
  });
  months.addEventListener('pointerleave', () => paint());
  months.addEventListener('keydown', e => {
    const i = nights.findIndex(n => n.el === document.activeElement); if (i < 0) return;
    const n = nights[i], split = nights.findIndex(x => x.m !== nights[0].m), last = nights.length - 1; let j;
    if (e.key === 'ArrowRight') j = i + 1; else if (e.key === 'ArrowLeft') j = i - 1;
    else if (small.matches && e.key === 'ArrowDown') j = i + 7; else if (small.matches && e.key === 'ArrowUp') j = i - 7;
    else if (e.key === 'ArrowDown' && i < split) j = Math.min(last, split + n.d - 1); else if (e.key === 'ArrowUp' && i >= split) j = Math.min(split - 1, n.d - 1);
    else if (e.key === 'Home') j = i < split ? 0 : split; else if (e.key === 'End') j = i < split ? split - 1 : last; else return;
    e.preventDefault(); if (nights[j]) nights[j].el.focus({ preventScroll: true });
  });

  const door = clock.scene();
  async function openDates(want, focus) {
    if (want === isOpen) return;
    isOpen = want; film.paused = want; door.stop();
    main.textContent = want ? 'Close dates' : 'Check dates'; main.setAttribute('aria-expanded', want);
    root.querySelector('.caption').hidden = want; dates.hidden = false;
    if (want) { paint(); reach(from >= 0 ? from : nights.findIndex(n => !n.full)); } else { book.hidden = true; main.classList.remove('quiet'); }
    if (focus && want) nights.find(n => n.el.tabIndex === 0).el.focus({ preventScroll: true });
    if (focus && !want) main.focus({ preventScroll: true });
    const start = now.open, end = want ? 1 : 0;
    if (clock.calm) set('open', end); else await door.run(want ? 800 : 700, p => set('open', start + (end - start) * p));
    if (!want) dates.hidden = true;
  }
  main.addEventListener('click', e => openDates(!isOpen, e.detail === 0));     /* detail 0: the keyboard */
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen) openDates(false, true); });

  document.fonts.load('500 200px "Familjen Grotesk"', 'Nobody').then(async () => {
    setWord(); await Promise.all([...root.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
    if (clock.query.has('dusk')) { set('dusk', 1); set('lit', 1); caption(true); }
    else if (!clock.still && !clock.calm) clock.seen(root, evening);
    if (clock.query.has('dates')) { set('open', 1); openDates(true); }
    document.documentElement.dataset.ready = '';
  });
  new ResizeObserver(setWord).observe(root);
})();
