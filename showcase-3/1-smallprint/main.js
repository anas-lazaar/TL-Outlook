(() => {
  const root = document.querySelector('.smallprint');
  const paper = root.querySelector('.paper');
  const contract = root.querySelector('.contract');
  const ink = root.querySelector('.ink');
  const rule = root.querySelector('.rule');
  const FLAGS = { '9.1': 'f91', '14.2': 'f142', '17.4': 'f174' };

  /* A number stays with the words it belongs to. */
  const glue = [
    [/(\w+) \((\d+%?)\)( days’| days| months| working days)?/g, (m, a, b, c) => `${a}\u00a0(${b})${c ? c.replace(/^ /, '\u00a0') : ''}`],
    [/clause (\d)/gi, (m, d) => m.replace(' ', '\u00a0')],
    [/(\d+) (January|December) (\d{4})/g, '$1\u00a0$2\u00a0$3'],
    [/ (of|a|or|it|if|on|in|is|to|by) /g, ' $1 '],
  ];
  const walk = document.createTreeWalker(contract, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) for (const [a, b] of glue) n.data = n.data.replace(a, b);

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

  function lines(mark) {
    const box = paper.getBoundingClientRect(), pad = parseFloat(getComputedStyle(paper).paddingLeft), base = { left: box.left + pad, top: box.top }, out = [];
    for (const r of mark.getClientRects()) {
      const x0 = r.left - base.left, x1 = r.right - base.left, mid = (r.top + r.bottom) / 2 - base.top;
      const last = out[out.length - 1];
      if (last && Math.abs(last.mid - mid) < 4) last.x1 = x1; else out.push({ x0, x1, mid });
    }
    return out;
  }

  let clause = '14.2';
  function layout() {
    const phone = matchMedia('(max-width:700px)').matches;
    const u = root.clientWidth / (phone ? 390 : 1600);
    contract.style.transform = ink.style.transform = 'none';
    const mark = document.getElementById(FLAGS[clause]);
    root.querySelectorAll('mark').forEach(m => m.classList.toggle('on', m === mark));
    root.querySelectorAll('.note').forEach(n => { n.hidden = n.dataset.note !== clause; });

    const L_ = lines(mark), k = (phone ? 32.6 / 44 : 48.6 / 44) * u;
    const dy = (phone ? 0 : 1) * u;
    ink.innerHTML = L_.map((l, i) => {
      const h = 44 * k, y = l.mid - h / 2 + dy, a = l.x0 + (i ? 2 : 4.5) * k, b = l.x1 - 3.5 * k;
      return `<path d="M${(a - 5 * k).toFixed(2)} ${(y + h).toFixed(2)} ${shift(L[i % 3], a, y, k)} L${(b + 9 * k).toFixed(2)} ${y.toFixed(2)} ${shift(R[(i + 1) % 3], b, y, k)} Z"/>`;
    }).join('');

    const ruleY = parseFloat(getComputedStyle(root).getPropertyValue('--rule-y')) * u;
    const target = phone ? L_[L_.length - 1] : L_[Math.min(1, L_.length - 1)];
    const move = `translateY(${(ruleY - paper.offsetTop - target.mid - dy).toFixed(2)}px)`;
    contract.style.transform = ink.style.transform = move;

    if (phone) {                                                  /* no half line under the headline or above the button */
      const range = document.createRange(), box = paper.getBoundingClientRect(); range.selectNodeContents(contract);
      const all = [...range.getClientRects()].filter(r => r.height < 60 * u);
      const first = Math.min(...all.map(r => r.top).filter(t => t >= box.top)), last = Math.max(...all.map(r => r.bottom).filter(b => b <= box.bottom - 4 * u));
      paper.style.clipPath = `inset(${(first - box.top - 2 * u).toFixed(2)}px 0 ${(box.bottom - last - 2 * u).toFixed(2)}px)`;
    } else {
      paper.style.clipPath = '';
      const box = root.getBoundingClientRect();
      const note = root.querySelector('.note:not([hidden]) span').getBoundingClientRect();
      const range = document.createRange(); range.selectNodeContents(root.querySelector('.note:not([hidden]) span'));
      const from = range.getBoundingClientRect().right - box.left + 22 * u;
      const to = paper.offsetLeft + target.x0 - 6 * k;
      rule.style.left = from + 'px'; rule.style.width = (to - from) + 'px';
    }
  }

  const q = new URLSearchParams(location.search).get('clause');
  if (q && FLAGS[q]) clause = q;
  document.fonts.ready.then(() => { layout(); document.documentElement.dataset.ready = ''; });
  addEventListener('resize', layout);
})();
