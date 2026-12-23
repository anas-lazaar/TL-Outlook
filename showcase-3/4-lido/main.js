(() => {
  const root = document.querySelector('.lido');
  const h1 = root.querySelector('h1');

  /* The headline runs from margin to margin, measured on its ink and not on its box. */
  function fit() {
    const phone = matchMedia('(max-width:700px)').matches, u = root.clientWidth / (phone ? 390 : 1600);
    const c = document.createElement('canvas').getContext('2d');
    c.font = '400 200px "Special Gothic Expanded One"';
    const size = parseFloat(getComputedStyle(h1).fontSize), G = c.measureText('G'), dot = c.measureText('.');
    const lead = -G.actualBoundingBoxLeft / 200 * size, tail = (dot.width - dot.actualBoundingBoxRight) / 200 * size;
    h1.style.left = ((phone ? 20 : 48) * u - lead) + 'px';
    if (phone) {                                                  /* the longest line fills the column */
      h1.style.letterSpacing = ''; h1.style.fontSize = '';
      const line = h1.lastElementChild; line.style.display = 'inline-block';
      h1.style.fontSize = (350 * u / (line.getBoundingClientRect().width - lead - tail) * size) + 'px'; line.style.display = ''; return;
    }
    h1.style.fontSize = '';
    h1.style.letterSpacing = '0px';
    const free = [...h1.textContent].length;
    const over = h1.getBoundingClientRect().width - lead - tail - 1504 * u;
    h1.style.letterSpacing = (-over / (free - 1)) + 'px';
  }
  document.fonts.load('400 200px "Special Gothic Expanded One"').then(async () => {
    fit(); await root.querySelector('.glare').decode().catch(() => {});
    document.documentElement.dataset.ready = '';
  });
  addEventListener('resize', fit);
})();
