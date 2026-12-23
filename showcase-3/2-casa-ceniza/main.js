(() => {
  const root = document.querySelector('.casa');
  const word = root.querySelector('h1');
  const glyphs = [...word.children];

  /* Ink edges of each letter in em (Familjen Grotesk 500), and the gap wanted between neighbours. */
  function setWord() {
    const cs = getComputedStyle(word), size = parseFloat(cs.fontSize);
    const phone = matchMedia('(max-width:700px)').matches, flat = word.classList.contains('flat'), u = root.clientWidth / (phone ? 390 : 1600);
    const c = document.createElement('canvas').getContext('2d');
    c.font = `500 200px "Familjen Grotesk"`; c.letterSpacing = '0px';
    const m = [...'Nobody'].map(ch => { const t = c.measureText(ch); return [-t.actualBoundingBoxLeft / 200, t.actualBoundingBoxRight / 200]; });
    const want = (phone ? (flat ? 350 : 590) : 1504) * u, ink = m.reduce((s, [a, b]) => s + b - a, 0) * size;
    window.__word = { m, ink, size, want };
    const gaps = [1, 1, .74, .74, .8], unit = (want - ink) / gaps.reduce((a, b) => a + b);
    let x = (phone ? (flat ? 20 : 0) : 48) * u;
    glyphs.forEach((g, i) => { g.style.left = (x - m[i][0] * size) + 'px'; x += (m[i][1] - m[i][0]) * size + (gaps[i] || 0) * unit; });
    window.__word.unit = unit;
  }
  function setTime(dusk) {
    root.classList.toggle('is-dusk', dusk);
    root.querySelector('.by-day').hidden = dusk; root.querySelector('.by-night').hidden = !dusk;
  }
  if (new URLSearchParams(location.search).has('flat')) word.classList.add('flat');
  setTime(new URLSearchParams(location.search).has('dusk'));

  document.fonts.load('500 200px "Familjen Grotesk"', 'Nobody').then(async () => {
    setWord(); await Promise.all([...root.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
    document.documentElement.dataset.ready = '';
  });
  addEventListener('resize', setWord);
})();
