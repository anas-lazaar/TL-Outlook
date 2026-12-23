(() => {
  const root = document.querySelector('.sieve');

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
  function set(text, w) {
    let x = 0; const out = [];
    [...text].forEach((ch, i) => {
      const [l, r] = at(ch, w);
      if (i) x += gap(text[i - 1], ch, w);
      out.push([ch, x - l]); x += r - l;
    });
    return { out, width: x };
  }

  /* As tall as the band allows, then as wide as the typeface can stretch. */
  function solve(text, size, room) {
    let lo = 50, hi = 150;
    if (set(text, 150).width * size <= room) return { size, w: 150 };
    if (set(text, 50).width * size >= room) return { size: room / set(text, 50).width, w: 50 };
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; set(text, m).width * size > room ? hi = m : lo = m; }
    return { size, w: lo };
  }

  function place(el, text, { x, y, size, room }) {     /* y is the baseline */
    const s = solve(text, size, room), line = set(text, s.w);
    if (el.dataset.text !== text) {
      el.dataset.text = text;
      el.innerHTML = `<span class="said">${text}</span>` + [...text].map(c => `<span aria-hidden="true">${c}</span>`).join('');
    }
    el.style.fontSize = s.size + 'px';
    el.style.fontVariationSettings = `"wdth" ${s.w.toFixed(2)}`;
    const spans = el.querySelectorAll('span[aria-hidden]');
    const base = .5 + (.795 - .24) / 2;                        /* ascent .795, descent .24, line-height 1 */
    line.out.forEach(([, gx], i) => { spans[i].style.transform = `translate(${(x + gx * s.size).toFixed(2)}px,${(y - base * s.size).toFixed(2)}px)`; });
    return s;
  }

  const euro = n => '€' + Math.round(n).toLocaleString('en-GB');
  function layout(invoice = 4000, rate = .27) {
    const phone = matchMedia('(max-width:700px)').matches, W = root.clientWidth, u = W / (phone ? 390 : 1600);
    const H = root.clientHeight, top = H * (1 - rate), bottom = H * rate, tax = Math.round(invoice * rate);
    const keep = root.querySelector('[data-num=keep]'), due = root.querySelector('[data-num=tax]');
    const P = phone
      ? { x: 20, room: 350, keep: { y: 542, size: 400 }, tax: { y: 62, size: 72 } }
      : { x: 48, room: 1504, keep: { y: 603, size: 676 }, tax: { y: 181, size: 214, room: 1084 } };
    const a = place(keep, euro(invoice - tax), { x: P.x * u, y: P.keep.y * u, size: P.keep.size * u, room: P.room * u });
    const b = place(due, euro(tax), { x: P.x * u, y: P.tax.y * u, size: P.tax.size * u, room: (P.tax.room || P.room) * u });
    window.__sieve = { a, b };
  }

  Promise.all([document.fonts.load('800 100px "Anybody"', '€0,'), document.fonts.ready]).then(() => { layout(); document.documentElement.dataset.ready = ''; });
  addEventListener('resize', () => layout());
})();
