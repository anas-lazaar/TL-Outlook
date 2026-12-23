(() => {
  const root = document.querySelector('.lido'), h1 = root.querySelector('h1'), header = root.querySelector('header');
  const through = root.querySelector('.through'), glasses = root.querySelector('.glasses'), depth = root.querySelector('.depth');
  const older = root.querySelector('.old'), newer = root.querySelector('.new'), stops = root.querySelectorAll('.button stop');
  const lift = root.querySelector('.lift'), tints = [...root.querySelectorAll('input')], small = matchMedia('(max-width:700px)');
  let unit = 1, copies = [];

  /* ---- the headline runs from margin to margin, measured on its ink and not on its box ---- */
  function fit() {
    const phone = small.matches, u = root.clientWidth / (phone ? 390 : 1600);
    const c = document.createElement('canvas').getContext('2d');
    c.font = '400 200px "Special Gothic Expanded One"';
    h1.style.fontSize = h1.style.letterSpacing = '';
    const size = parseFloat(getComputedStyle(h1).fontSize), G = c.measureText('G'), dot = c.measureText('.');
    const lead = -G.actualBoundingBoxLeft / 200 * size, tail = (dot.width - dot.actualBoundingBoxRight) / 200 * size;
    h1.style.left = ((phone ? 20 : 48) * u - lead) + 'px';
    if (phone) {                                                          /* the longest line fills the column */
      const line = h1.lastElementChild; line.style.display = 'inline-block';
      h1.style.fontSize = (350 * u / (line.getBoundingClientRect().width - lead - tail) * size) + 'px'; line.style.display = '';
    } else {
      h1.style.letterSpacing = '0px';
      h1.style.letterSpacing = -(h1.getBoundingClientRect().width - lead - tail - 1504 * u) / ([...h1.textContent].length - 1) + 'px';
    }
  }
  /* The words lie behind the glasses, so the lenses need them too. */
  function copy() {
    copies.forEach(c => c.remove());
    copies = [h1, header].map(el => { const c = el.cloneNode(true); c.inert = true; c.removeAttribute('id'); older.before(c); return c; });
  }

  /* ---- the shape of both lenses, anywhere on the page ---- */
  const lens = document.getElementById('lens').getAttribute('d').match(/[MCZ]|-?[\d.]+/g);
  const at = () => small.matches ? { k: .5 * unit, x: -4 * unit, y: 176 * unit, up: 600 * unit } : { k: unit, x: 0, y: 0, up: 836 * unit };
  function shape(dy) {
    const { k, x, y } = at(), one = flip => { let n = 0; return lens.map(t => isNaN(t) ? t : (n++ % 2 ? +t * k + y + dy : (flip ? 1600 - t : +t) * k + x).toFixed(2)).join(' '); };
    return `path("${one(false)} ${one(true)}")`;
  }

  /* ---- one moment: how far up the glasses are (1 is off, 0 is on), and how far the new colour has run down ---- */
  let off = 1, pour = 1, nudge = 0;
  function draw() {
    const { up } = at(), dy = -off * up + nudge * unit;
    through.style.clipPath = shape(dy); through.style.visibility = glasses.style.visibility = off === 1 ? 'hidden' : '';
    glasses.style.transform = depth.style.transform = `translateY(${dy}px)`;
    root.style.setProperty('--off', (.45 * Math.min(1, Math.max(0, off))).toFixed(3));
    drawPour(dy);
  }
  /* The colour runs down both lenses, a little ahead in the middle, like syrup on glass. Above its edge is the new tint, below it the old one. */
  function drawPour(dy) {
    if (pour >= 1) { newer.style.clipPath = ''; older.style.visibility = 'hidden'; stops.forEach(s => s.setAttribute('offset', 1)); return; }
    const { k, x, y } = at(), X = v => (v * k + x).toFixed(1), Y = v => (v * k + y + dy).toFixed(1);
    const sag = 58 * Math.sin(Math.PI * Math.min(1, pour * 1.1)), front = lag => 262 - lag + (900 - 262 + lag) * pour;
    const a = front(0), b = front(46);                                    /* the right lens follows a moment later */
    const edge = `L${X(-20)} ${Y(a - sag)}C${X(180)} ${Y(a + sag)} ${X(520)} ${Y(a + sag * 1.3)} ${X(800)} ${Y(a - sag)}L${X(800)} ${Y(b - sag)}C${X(1040)} ${Y(b + sag * 1.3)} ${X(1400)} ${Y(b + sag)} ${X(1620)} ${Y(b - sag)}`;
    newer.style.clipPath = `path("M${X(-20)} ${Y(-900)}${edge}L${X(1620)} ${Y(-900)}Z")`;
    older.style.clipPath = `path("M${X(-20)} ${Y(2000)}${edge}L${X(1620)} ${Y(2000)}Z")`; older.style.visibility = '';
    stops.forEach(s => s.setAttribute('offset', pour));
  }

  /* ---- the signature move: the glasses come down, touch, and settle ---- */
  const hands = clock.scene(), drop = clock.bezier(.3, 0, .15, 1), soft = clock.bezier(.4, 0, .3, 1);
  let on = false;
  async function wear(want, first) {
    hands.stop(); if (first) await hands.wait(650);
    on = want; lift.textContent = want ? 'Take them off' : 'Put them on';
    if (clock.calm) { off = want ? 0 : 1; nudge = 0; draw(); return; }
    const o = off, n = nudge;
    if (want) {
      await hands.run(660, p => { off = o * (1 - p); nudge = n + (11 - n) * p; draw(); }, drop);
      await hands.run(240, p => { nudge = 11 * (1 - p); draw(); }, soft);
    } else await hands.run(760, p => { off = o + (1 - o) * p; nudge = n * (1 - p); draw(); });
  }

  const paint = clock.scene(); let current = 'amber', next = null, rate = 1;
  function tint(name) {
    if (paint.busy) { next = name; rate = 3; return; }                    /* still running: finish quickly, then the next one */
    if (name === current) return;
    const was = current; current = name;
    root.style.setProperty('--was', `var(--${was})`); root.style.setProperty('--glass', `var(--${name})`);
    if (clock.calm || !on) { pour = 1; draw(); if (!on) wear(true); return; }   /* nobody can judge a tint without wearing it */
    let t = 0; rate = 1; pour = 0; draw();
    paint.each(dt => {
      t += dt * rate; pour = Math.min(1, soft(Math.min(1, t / 600))); if (t >= 600) pour = 1; draw(); if (t < 600) return;
      root.style.setProperty('--was', `var(--${name})`); queueMicrotask(() => { const n = next; next = null; if (n) tint(n); }); return false;
    });
  }

  /* ---- the picture follows the pointer, 12 units at most ---- */
  const air = clock.scene(); let goal = [0, 0], here = [0, 0];
  function look(x, y) {
    if (clock.calm) return; goal = [x, y];
    if (!air.busy) air.each(dt => {
      const f = 1 - Math.exp(-dt / 120); here = here.map((v, i) => v + (goal[i] - v) * f);
      const done = here.every((v, i) => Math.abs(v - goal[i]) < .02); if (done) here = [...goal];
      root.style.setProperty('--x', (here[0] * unit).toFixed(2) + 'px'); root.style.setProperty('--y', (here[1] * unit).toFixed(2) + 'px'); if (done) return false;
    });
  }
  root.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || small.matches) return; const r = root.getBoundingClientRect(); look(-((e.clientX - r.left) / r.width * 2 - 1) * 12, -Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1)) * 7); });
  root.addEventListener('pointerleave', () => look(0, 0));

  tints.forEach(i => i.addEventListener('change', () => tint(i.value)));
  lift.addEventListener('click', () => wear(!on));

  document.fonts.load('400 200px "Special Gothic Expanded One"').then(async () => {
    await Promise.all([...root.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
    const ask = clock.query.get('tint'); if (ask) { current = ask; root.style.setProperty('--glass', `var(--${ask})`); root.style.setProperty('--was', `var(--${ask})`); tints.find(i => i.value === ask).checked = true; }
    else tints[0].checked = true;
    const resize = () => { unit = root.clientWidth / (small.matches ? 390 : 1600); fit(); copy(); draw(); };
    if (clock.still || clock.calm) { on = true; off = 0; } else lift.textContent = 'Put them on';
    if (clock.query.has('off')) { on = false; off = 1; lift.textContent = 'Put them on'; }
    resize(); new ResizeObserver(resize).observe(root);
    if (!clock.still && !clock.calm) clock.seen(root, () => { if (!on) wear(true, true); });
    document.documentElement.dataset.ready = '';
  });
})();
