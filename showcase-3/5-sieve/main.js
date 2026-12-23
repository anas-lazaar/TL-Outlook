(() => {
  const root = document.querySelector('.sieve'), slider = root.querySelector('#rate'), percent = root.querySelector('output');
  const field = root.querySelector('#invoice'), copy = field.previousElementSibling, edge = root.querySelector('.edge'), said = root.querySelector('p.said');

  /* Left and right ink edges of each glyph in em, Anybody 800, at width 50, 75, 100, 125 and 150. */
  const INK = {
    '€': [[0.0067, 0.3791], [0.0155, 0.5253], [0.0243, 0.6716], [0.0331, 0.8179], [0.0418, 0.9641]],
    '0': [[0.0067, 0.3311], [0.0172, 0.4664], [0.0278, 0.6016], [0.0383, 0.7369], [0.0488, 0.8721]],
    '1': [[0.0067, 0.2888], [0.0182, 0.4319], [0.0296, 0.5750], [0.0403, 0.7181], [0.0479, 0.8612]],
    '2': [[0.0070, 0.3280], [0.0207, 0.4719], [0.0345, 0.6162], [0.0482, 0.7604], [0.0620, 0.9047]],
    '3': [[0.0067, 0.3238], [0.0192, 0.4719], [0.0316, 0.6200], [0.0441, 0.7680], [0.0565, 0.9161]],
    '4': [[0.0067, 0.3557], [0.0141, 0.4878], [0.0215, 0.6199], [0.0289, 0.7521], [0.0362, 0.8842]],
    '5': [[0.0067, 0.3241], [0.0168, 0.4652], [0.0268, 0.6063], [0.0369, 0.7474], [0.0469, 0.8885]],
    '6': [[0.0067, 0.3231], [0.0166, 0.4678], [0.0265, 0.6126], [0.0364, 0.7573], [0.0463, 0.9021]],
    '7': [[0.0075, 0.2865], [0.0099, 0.4298], [0.0124, 0.5730], [0.0153, 0.7167], [0.0183, 0.8604]],
    '8': [[0.0067, 0.3236], [0.0197, 0.4659], [0.0327, 0.6082], [0.0457, 0.7504], [0.0586, 0.8927]],
    '9': [[0.0067, 0.3231], [0.0206, 0.4723], [0.0346, 0.6215], [0.0485, 0.7707], [0.0624, 0.9199]],
    ',': [[0.0067, 0.1709], [0.0134, 0.2098], [0.0200, 0.2487], [0.0266, 0.2878], [0.0332, 0.3270]]
  };
  const CAP = .675;
  const at = (ch, w) => {
    const t = (w - 50) / 25, i = Math.min(3, Math.floor(t)), f = t - i, [a, b] = INK[ch].slice(i, i + 2);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };

  /* The space between two glyphs, in em. Set by eye, pair by pair. */
  function gap(a, b, w) {
    let g = .0125 + (w - 50) * .00062;
    if (a === '€') g *= b === '1' ? .8 : .8;
    if (b === ',') g *= .85;
    if (a === ',') g *= .7;
    if (a === '1' && b !== ',') g *= .9;
    return g;
  }
  /* While a number counts, narrow digits take as much space as the others, so nothing shakes. At rest each one gets its own. */
  const DIGITS = [...'0123456789'];
  function ink(ch, w, even) {
    const [l, r] = at(ch, w); if (!even || ch === '€' || ch === ',') return [l, r];
    const mean = DIGITS.reduce((s, d) => { const [a, b] = at(d, w); return s + b - a; }, 0) / 10, more = Math.max(0, mean - r + l) / 2 * even;
    return [l - more, r + more];
  }

  /* ---- a number: up to seven places from left to right ---- */
  function number(el) {
    el.innerHTML = '<span class="said"></span>' + '<span aria-hidden="true"></span>'.repeat(7);
    const read = el.firstChild, spans = [...el.querySelectorAll('[aria-hidden]')];
    const places = ['€', 4, 3, ',', 2, 1, 0].map((key, i) => ({ key, el: spans[i], ch: '' }));
    let used = [], shown = 0, was = 0, late = 0;                            /* late: how far the line still is from its new length, 1 to 0 */
    const line = (w, even) => {
      let x = 0, before = null;
      for (const p of used) { const [l, r] = ink(p.ch, w, even); if (before) x += gap(before, p.ch, w); p.x = x - l; x += r - l; before = p.ch; }
      return x;
    };
    return {
      value(n) {
        const d = [...String(n)].reverse(), old = used.length;
        used = places.filter(p => p.key === '€' || (p.key === ',' ? d.length > 3 : p.key < d.length));
        for (const p of places) p.el.style.visibility = used.includes(p) ? '' : 'hidden';
        for (const p of used) { const ch = typeof p.key === 'number' ? d[p.key] : p.key; if (ch !== p.ch) p.el.textContent = p.ch = ch; }
        if (old && old !== used.length && shown) { was = shown; late = 1; }
      },
      step(dt) { if (!late) return false; late = Math.max(0, late - dt / 260); return true; },
      say(text) { if (read.textContent !== text) read.textContent = text; },
      /* As tall as the band allows, then as wide as the typeface can stretch; y is the baseline.
         With one digit more or less the line keeps its length at first: the digits are squeezed or spread, then move to the new length. */
      draw(x, y, size, room, even) {
        size = Math.min(size, room / line(50, even));
        const best = Math.min(room, line(150, even) * size), k = late * late * (3 - 2 * late), long = best + (Math.min(room, was) - best) * k;
        let lo = 50, hi = 150; if (line(150, even) * size <= long) lo = 150; else for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; line(m, even) * size > long ? hi = m : lo = m; }
        const bare = line(lo, even) * size, tight = Math.min(1, long / bare), spread = Math.max(0, long - bare) / (used.length - 1); shown = long;
        el.style.fontSize = size.toFixed(3) + 'px'; el.style.fontVariationSettings = `"wdth" ${lo.toFixed(2)}`;
        const base = .5 + (.795 - .24) / 2;                               /* ascent .795, descent .24, line-height 1 */
        used.forEach((p, i) => { p.el.style.transform = `translate(${(x + p.x * size * tight + spread * i).toFixed(2)}px,${(y - base * size).toFixed(2)}px)${tight < .999 ? ` scaleX(${tight.toFixed(4)})` : ''}`; });
        return { size, w: lo };
      },
      rest() { late = 0; }
    };
  }
  const keep = number(root.querySelector('[data-num=keep]')), tax = number(root.querySelector('[data-num=tax]'));

  /* ---- one moment ---- */
  const small = matchMedia('(max-width:700px)');
  /* foot and top: the space kept free under the baseline and over the number. The lower band has two sets, for a rate of 15% and for 27% or more. */
  const WIDE = { base: 1600, tall: 1000, x: 48, keep: { room: 1504, foot: 127, top: 146.7 }, tax: { room: 1084, least: 150, full: 270, top: [22, 36.6], foot: [62, 89] } };
  const PHONE = { base: 390, tall: 844, x: 20, keep: { room: 350, foot: 74, top: 281 }, tax: { room: 350, least: 126.6, full: 227.9, top: [9, 18], foot: [93, 138] } };
  const goal = { pct: 27, sum: 4000 }, now = { rate: 0, sum: 4000, even: 0 };

  function draw() {
    const P = small.matches ? PHONE : WIDE, u = root.clientWidth / P.base, T = P.tax, mix = (a, t) => a[0] + (a[1] - a[0]) * t;
    const low = now.rate * P.tall, high = P.tall - low, s = Math.min(1, Math.max(0, (low - T.least) / (T.full - T.least))), rise = Math.min(1, low / T.least);
    root.style.setProperty('--rate', now.rate.toFixed(5)); root.style.setProperty('--s', s.toFixed(4));
    root.style.setProperty('--at', (Math.min(1, Math.max(0, ((first || !now.rate ? goal.pct / 100 : now.rate) - .15) / .35))).toFixed(4));

    /* The tax is counted, the rest is what is left, so the two always make the invoice. Round amounts are counted in tens. */
    const ten = goal.sum * goal.pct % 1000 === 0 ? 10 : 1, sum = Math.round(now.sum / ten) * ten, part = Math.round(now.sum * now.rate / ten) * ten;
    keep.value(sum - part); tax.value(part); if (rise < 1) tax.rest();   /* too small to see the digits stretch */

    const floor = high - P.keep.foot;
    window.__sieve = { keep: keep.draw(P.x * u, floor * u, (floor - P.keep.top) / CAP * u, P.keep.room * u, now.even), sum, part };
    const box = Math.max(low, T.least), foot = mix(T.foot, s), top = mix(T.top, s);
    window.__sieve.tax = tax.draw(P.x * u, (box - foot) * rise * u, Math.max(.01, (box - foot - top) * rise / CAP) * u, T.room * u, now.even);
  }

  const euro = n => '€' + n.toLocaleString('en-GB');
  function words() {                                                       /* what is read aloud: only the result, never the counting */
    const part = Math.round(goal.sum * goal.pct / 100), a = euro(goal.sum - part), b = euro(part);
    keep.say(a); tax.say(b); percent.textContent = goal.pct + '%'; slider.setAttribute('aria-valuetext', `${goal.pct}%, ${b} for tax, ${a} to spend`);
    return `${a} to spend, ${b} for tax`;
  }

  /* ---- one clock for the band, the count and the width of the digits ---- */
  const hall = clock.scene(); let first = null;
  function finish() { now.rate = goal.pct / 100; now.sum = goal.sum; now.even = 0; draw(); keep.rest(); tax.rest(); draw(); }
  function go() {
    words(); if (clock.calm) return finish(); if (hall.busy) return;
    hall.each(dt => {
      let far;
      if (first) {                                                         /* the signature move: 1.4 seconds */
        first.t += dt; const t = Math.max(0, Math.min(1, (first.t - 700) / 1400));
        now.rate = goal.pct / 100 * clock.ease(t); far = t < .72; if (t === 1) first = null; else if (!t) return;
      } else {
        const f = 1 - Math.exp(-dt / 75), r = goal.pct / 100;
        now.rate += (r - now.rate) * f; now.sum += (goal.sum - now.sum) * f;
        if (Math.abs(r - now.rate) < .0002) now.rate = r;
        if (Math.abs(goal.sum - now.sum) < .5) now.sum = goal.sum;
        far = now.rate !== r || now.sum !== goal.sum;
      }
      now.even = far ? Math.min(1, now.even + dt / 120) : Math.max(0, now.even - dt / 320);
      const a = keep.step(dt), b = tax.step(dt); draw();
      if (!first && !far && !now.even && !a && !b) return false;
    });
  }
  const rate = p => { p = Math.min(50, Math.max(15, Math.round(p))); if (p === goal.pct && !first) return; goal.pct = p; slider.value = p; first = null; go(); };

  slider.addEventListener('input', () => rate(+slider.value));
  edge.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); edge.setPointerCapture(e.pointerId); edge.classList.add('held'); });
  edge.addEventListener('pointermove', e => { if (!edge.classList.contains('held')) return; const r = root.getBoundingClientRect(); rate((r.bottom - e.clientY) / r.height * 100); });
  for (const t of ['pointerup', 'pointercancel']) edge.addEventListener(t, () => edge.classList.remove('held'));

  /* The amount in the sentence: thousands are grouped while you type, and the numbers follow as soon as it is a real amount. */
  const plain = () => field.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 5);
  const show = (text, left) => { field.value = text; copy.textContent = text || ' '; if (left != null) { let i = 0; while (left && i < text.length) if (/\d/.test(text[i++])) left--; field.setSelectionRange(i, i); } };
  field.addEventListener('input', () => {
    const left = field.value.slice(0, field.selectionStart).replace(/\D/g, '').replace(/^0+/, '').length, d = plain();
    show(d ? (+d).toLocaleString('en-GB') : '', left);
    if (+d >= 100) { goal.sum = +d; first = null; go(); }
  });
  field.addEventListener('focus', () => field.select());
  field.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') field.blur(); });
  field.addEventListener('blur', () => {                                   /* an empty field goes back, a small amount becomes 100 */
    const d = plain(); if (d && +d < 100) { goal.sum = 100; first = null; }
    show(goal.sum.toLocaleString('en-GB')); go(); said.textContent = words();
  });

  Promise.all([document.fonts.load('800 100px "Anybody"', '€0,'), document.fonts.ready]).then(() => {
    const q = clock.query; if (q.has('rate')) goal.pct = +q.get('rate'); if (q.has('invoice')) goal.sum = now.sum = +q.get('invoice');
    slider.value = goal.pct; show(goal.sum.toLocaleString('en-GB')); words();
    if (clock.still || clock.calm) finish(); else { draw(); clock.seen(root, () => { if (now.rate) return; first = { t: 0 }; go(); }); }
    new ResizeObserver(draw).observe(root);
    document.documentElement.dataset.ready = '';
  });
})();
