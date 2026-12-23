(() => {
  const root = document.querySelector('.smallprint');
  const paper = root.querySelector('.paper');
  const contract = root.querySelector('.contract');
  const ink = root.querySelector('.ink');
  const rule = root.querySelector('.rule');
  const notes = [...root.querySelectorAll('.note')];
  const marks = [...root.querySelectorAll('mark')];                   /* 9.1, 14.2 and 17.4 */
  const slots = marks.map(m => m.nextElementSibling);                 /* phone: the clause opens here for the note */
  const small = matchMedia('(max-width:700px)');

  /* A number stays with the words it belongs to. */
  const glue = [
    [/(\w+) \((\d+%?)\)( days’| days| months| working days)?/g, (m, a, b, c) => `${a}\u00a0(${b})${c ? c.replace(/^ /, '\u00a0') : ''}`],
    [/clause (\d)/gi, m => m.replace(' ', '\u00a0')],
    [/(\d+) (January|December) (\d{4})/g, '$1\u00a0$2\u00a0$3'],
  ];
  const walk = document.createTreeWalker(contract, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) for (const [a, b] of glue) n.data = n.data.replace(a, b);
  for (const d of contract.querySelectorAll('dd')) d.lastChild.data = d.lastChild.data.replace(/ (\S+) (\S+)$/, '\u00a0$1\u00a0$2');   /* no clause ends on a stray word */

  /* Marker ends, drawn by hand on a 10 × 44 cell. Long edges stay straight. */
  const L = [
    'C-3 40 -6 38 -5.4 33 C-4.6 27 -8 24 -7.4 17 C-7 11 -9.6 7 -8 0',
    'C-5 41 -8.6 37 -8 30 C-7.4 24 -10 20 -9 13 C-8.4 8 -10.6 4 -9.4 0',
    'C-4 41 -4.8 35 -6 30 C-7.6 24 -6 18 -7.6 12 C-8.6 7 -8 3 -6.8 0',
  ];
  const R = [
    'C10.6 4 8.4 9 9.6 15 C10.8 21 7.4 26 8 32 C8.4 37 6 41 5 44',
    'C8 5 9.8 9 8.6 16 C7.8 22 9.4 27 7.4 33 C6.2 38 7 42 4.6 44',
    'C11.4 5 9.6 10 10.4 16 C11 22 8.6 27 9 33 C9.2 38 7.4 41 6.4 44',
  ];
  const shift = (d, x, y, k) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (m, a, b) => `${(x + a * k).toFixed(2)} ${(y + b * k).toFixed(2)}`);

  /* ---- where everything sits ---- */
  let at = Math.max(0, marks.findIndex(m => m.dataset.clause === (clock.query.get('clause') || '14.2')));
  const flags = marks.map(() => ({ drawn: 0, lines: [], y: 0 }));
  const SLOT = 80;
  let unit = 1, y = 0, cut = [0, 0], reach = 0;                       /* reach: how far the rule has run, 0 to 1 */

  function measure() {
    const phone = small.matches;
    unit = root.clientWidth / (phone ? 390 : 1600);
    paper.style.setProperty('--y', '0px'); marks.forEach((m, i) => open(i, 0));
    const box = paper.getBoundingClientRect(), pad = parseFloat(getComputedStyle(paper).paddingLeft);
    const ruleY = parseFloat(getComputedStyle(root).getPropertyValue('--rule-y')) * unit - paper.offsetTop;
    const range = document.createRange(); range.selectNodeContents(contract);
    const rows = phone ? [...range.getClientRects()].filter(r => r.height < 60 * unit).map(r => [r.top - box.top, r.bottom - box.top]) : [];

    marks.forEach((mark, i) => {
      const f = flags[i], out = [];
      for (const r of mark.getClientRects()) {
        const x0 = r.left - box.left - pad, x1 = r.right - box.left - pad, mid = (r.top + r.bottom) / 2 - box.top, end = out[out.length - 1];
        if (end && Math.abs(end.mid - mid) < 4) end.x1 = x1; else out.push({ x0, x1, mid });
      }
      f.lines = out;
      f.length = out.reduce((s, l) => s + l.x1 - l.x0, 0);
      const target = phone ? out[out.length - 1] : out[Math.min(1, out.length - 1)];
      f.y = ruleY - target.mid - (phone ? 0 : unit);
      /* on the phone no line is cut in half: not under the headline, not above the button */
      const H = box.height, edge = target.mid + 20 * unit, insets = gap => {
        const all = rows.map(r => r.map(v => v + f.y + (r[0] > edge ? gap : 0)));
        return [Math.min(...all.map(r => r[0]).filter(t => t >= 0)) - 2 * unit, H - Math.max(...all.map(r => r[1]).filter(b => b <= H - 4 * unit)) - 2 * unit];
      };
      f.cut = phone ? insets(SLOT * unit) : [0, 0]; f.shut = phone ? insets(0) : [0, 0];
      /* the rule runs from the yellow to the end of the note */
      const note = notes.find(n => n.dataset.note === mark.dataset.clause), was = note.hidden;
      note.hidden = false; range.selectNodeContents(note.querySelector('span'));
      f.from = range.getBoundingClientRect().right - root.getBoundingClientRect().left + 22 * unit; note.hidden = was;
      f.to = paper.offsetLeft + target.x0 - 6 * (48.6 / 44) * unit;
    });
  }

  /* ---- drawing ---- */
  function move(to, insets) {
    y = to; cut = insets;
    paper.style.setProperty('--y', to.toFixed(2) + 'px');
    paper.style.clipPath = small.matches ? `inset(${insets[0].toFixed(2)}px 0 ${insets[1].toFixed(2)}px)` : '';
  }
  const blend = (a, b, p) => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p];
  function open(i, p) {                                               /* what follows the gap moves down, with its yellow */
    slots[i].style.height = small.matches ? p * SLOT * unit + 'px' : '';
    [...ink.children].forEach((g, j) => { if (j > i) g.style.transform = small.matches ? `translateY(${p * SLOT * unit}px)` : ''; });
  }
  let ruleFrom = 0;
  function drawRule(from, p) {
    ruleFrom = from; reach = p;
    const f = flags[at];
    if (small.matches) { rule.style.left = rule.style.width = ''; rule.style.transform = `scaleY(${p})`; return; }
    rule.style.left = from + 'px'; rule.style.width = Math.max(0, f.to - from) + 'px'; rule.style.transform = `scaleX(${p})`;
  }

  /* One sentence, one marker: each line is a stroke, and the hand lifts between two strokes. */
  const stroke = clock.bezier(.4, .1, .45, 1), LIFT = .05;
  function drawInk(i, p) {
    const f = flags[i], phone = small.matches, k = (phone ? 32.6 / 44 : 48.6 / 44) * unit, dy = phone ? 0 : unit;
    f.drawn = p;
    const n = f.lines.length, share = 1 - LIFT * (n - 1); let t = 0, done = 0;
    const paths = f.lines.map((l, j) => {
      const w = l.x1 - l.x0, span = share * w / f.length, q = p >= 1 ? 1 : stroke(Math.min(1, Math.max(0, (p - t) / span)));
      t += span + LIFT; done += w * q;
      if (q <= 0) return '';
      const h = 44 * k, top = l.mid - h / 2 + dy, a = l.x0 + (j ? 2 : 4.5) * k, b = Math.max(a, l.x0 + w * q - 3.5 * k);
      return `<path d="M${(a - 5 * k).toFixed(2)} ${(top + h).toFixed(2)} ${shift(L[j % 3], a, top, k)} L${(b + 9 * k).toFixed(2)} ${top.toFixed(2)} ${shift(R[(j + 1) % 3], b, top, k)} Z"/>`;
    });
    ink.children[i].innerHTML = paths.join('');
    /* the letters turn black where the marker has been */
    marks[i].style.setProperty('--ink-to', (done / f.length * 100).toFixed(2) + '%');
    marks[i].classList.toggle('drawing', p > 0 && p < 1); marks[i].classList.toggle('on', p >= 1);
  }
  const showNote = i => notes.forEach(n => { n.hidden = i < 0 || n.dataset.note !== marks[i].dataset.clause; });

  function rest() {                                                   /* the finished picture, no motion */
    marks.forEach((m, i) => { m.tabIndex = i === at ? 0 : -1; if (i === at || clock.calm) flags[i].drawn = 1; drawInk(i, flags[i].drawn >= 1 ? 1 : 0); });
    slots.forEach((e, i) => open(i, 0)); open(at, 1);
    move(flags[at].y, flags[at].cut); drawRule(flags[at].from, 1); showNote(at);
  }

  /* ---- the signature move ---- */
  let film = clock.scene(), auto = true, resting = false;
  async function show(i, { first = false } = {}) {
    const old = flags[at];
    film.stop();
    if (old.drawn > 0 && old.drawn < 1) drawInk(at, 1);
    marks.forEach((m, j) => { m.tabIndex = j === i ? 0 : -1; });
    if (clock.calm) { at = i; rest(); return; }

    const s = film, f = flags[i], was = at, gap = reach, from = ruleFrom || f.from, y0 = y, cut0 = cut;
    showNote(-1);
    at = i;
    if (!first) {
      if (small.matches && reach) reach = 0, rule.style.transform = 'scaleY(0)';
      const far = Math.min(1, Math.abs(f.y - y0) / (1000 * unit));
      if (far > .002) await s.run(700 + 400 * far, p => {                  /* the contract comes to the rule */
        move(y0 + (f.y - y0) * p, blend(cut0, f.shut, p)); if (small.matches) open(was, gap * (1 - p));
        if (!small.matches && reach) drawRule(from + (f.from - from) * p, 1);
      });
    }
    if (f.drawn < 1) await s.run(900, p => drawInk(i, p), clock.linear);
    if (reach < 1) await s.run(300, p => { drawRule(f.from, p); if (small.matches) { open(i, p); move(f.y, blend(f.shut, f.cut, p)); } });
    showNote(i);
    await s.wait(5000, () => auto && !resting);
    show((i + 1) % marks.length);
  }
  function choose(i, focus) {                                          /* the reader takes over */
    auto = false;
    if (i < 0 || i >= marks.length) return;
    if (i !== at) show(i);
    if (focus) marks[i].focus({ preventScroll: true });
  }

  /* ---- use ---- */
  marks.forEach((m, i) => {
    const go = focus => i === at ? choose((at + 1) % marks.length, focus) : choose(i, focus);   /* the yellow sentence itself leads to the next one */
    m.addEventListener('click', e => { e.stopPropagation(); if (getSelection().isCollapsed) go(!matchMedia('(hover:none)').matches); });
    m.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(true); } });
  });
  paper.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') resting = true; });
  paper.addEventListener('pointerleave', () => { resting = paper.contains(document.activeElement); });
  paper.addEventListener('focusin', () => { resting = true; });
  paper.addEventListener('focusout', () => { resting = false; });
  paper.addEventListener('click', () => { if (matchMedia('(hover:none)').matches) choose((at + 1) % marks.length); });   /* a tap goes to the next one */
  addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const page = document.scrollingElement, fits = page.scrollHeight <= innerHeight + 2;
    if (!fits && !resting) return;                                     /* otherwise the keys scroll the page, as usual */
    e.preventDefault(); choose(at + step, paper.contains(document.activeElement));
  });

  document.fonts.ready.then(() => {
    ink.innerHTML = '<g></g>'.repeat(marks.length);
    measure();
    if (clock.still || clock.calm) rest();
    else {
      showNote(-1); move(flags[at].y, flags[at].shut); drawRule(flags[at].from, 0); marks.forEach((m, i) => drawInk(i, 0));
      clock.seen(root, () => film.wait(450).then(() => show(at, { first: true })));
    }
    let width = root.clientWidth;
    new ResizeObserver(() => {
      if (root.clientWidth === width) return; width = root.clientWidth;
      const running = !clock.still && !clock.calm && auto; film.stop(); measure(); flags[at].drawn = 1; rest();
      if (running) film.wait(5000, () => auto && !resting).then(() => show((at + 1) % marks.length));
    }).observe(root);
    document.documentElement.dataset.ready = '';
  });
})();
