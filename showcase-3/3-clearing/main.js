(() => {
  const root = document.querySelector('.clearing'), room = root.querySelector('.room'), days = [...root.querySelectorAll('.day')];
  const names = days.map(d => d.querySelector('button')), sheet = room.querySelector('.words'), title = room.querySelector('h2'), lines = [...title.children], text = room.querySelector('p');
  const small = matchMedia('(max-width:700px)'), ABBR = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], THU = 3;
  const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const mix = (a, b, p) => a + (b - a) * p, clamp = v => Math.max(0, Math.min(1, v));

  /* All sizes are in units: 1/1600 of the width, or 1/390 on a phone. */
  const size = () => small.matches
    ? { wide: 390, head: 54, half: 43.9, gap: 5, side: 210, even: 180, inset: [10, 17], right: 14, type: 61, line: 55, lift: 7, small: 18, two: 48, most: 304 }
    : { wide: 1600, head: 91, half: 50.5, gap: 8, side: 0, even: 310.4, inset: [16, 36], right: 43, type: 112, line: 101, lift: 13, small: 21, two: 56, most: 900 };

  /* ---- the week ---- */
  const meetings = [], first = [];
  days.forEach((d, day) => d.querySelectorAll('li').forEach(el => {
    const id = meetings.length, label = document.createElement('span'), time = document.createElement('span');
    label.textContent = el.textContent; label.className = 'label'; time.className = 'time'; el.replaceChildren(label, time);
    meetings.push({ id, day, at: (el.dataset.t - 9) * 2, size: el.dataset.h * 2, colour: el.className, kind: el.dataset.kind, el, time });
    if (el.dataset.first) { const [d2, h] = el.dataset.first.split(' '); first.push({ id, day: ABBR.indexOf(d2), at: (h - 9) * 2 }); }
  }));
  const busy = meetings.map(({ el, time, ...m }) => m);
  const clockTime = at => `${9 + Math.floor(at / 2)}:${at % 2 ? '30' : '00'}`;
  names.forEach(b => { const go = document.createElement('span'), name = document.createElement('span'); name.textContent = b.textContent; go.textContent = 'Clear ' + b.dataset.day; go.className = 'go'; name.className = 'name'; b.replaceChildren(name, go); });

  /* ---- how wide the cleared day has to be, so that its sentence fits ---- */
  const pen = document.createElement('canvas').getContext('2d');
  const measure = (str, weight, px, track) => { pen.font = `${weight} 100px "Funnel Display"`; return (pen.measureText(str).width / 100 + str.length * track) * px; };
  function sentence(week, day, moved, stay) {
    const s = size(), here = week.filter(m => m.day === day).sort((a, b) => a.at - b.at), name = names[day].dataset.day;
    let from = 0, best = [0, 0]; for (const m of [...here, { at: 18, size: 0 }]) { if (m.at - from > best[1] - best[0]) best = [from, m.at]; from = m.at + m.size; }   /* the longest free stretch */
    const [a, b] = best, high = (b - a) * s.half, usual = b === 18 && a <= 1, foot = s.two + (small.matches ? 100 : 133);
    const words = stay ? [`Clearing moved ${COUNT[moved]}.`, `${stay === 1 ? 'One' : stay === 2 ? 'Two' : 'Three'} had nowhere to go.`] : [`Clearing moved ${COUNT[moved]} meeting${moved === 1 ? '' : 's'}.`, 'It cancelled none.'];
    const edge = s.inset[1] + s.right, longest = Math.max(measure(name, 600, s.type, -.036), measure('week', 600, s.type, -.036));
    const k = Math.min(1, (s.most - edge) / longest, usual ? 1 : (high - foot) / (s.line * (small.matches ? 5.3 : 5.9)));
    const line = s.line * k, top = small.matches && usual ? s.head + 6 * s.half - 3 * line : s.head + a * s.half;
    const under = top + 5 * line + (small.matches ? (usual ? 4 * s.half - 2 * line + 3 : 20) : 93 * k);
    return {
      day, name, moved, stay, words, k, top, under, button: under + (small.matches ? (usual ? 2 * s.half - 3 : s.two + 20) : 109),
      open: Math.max(longest * k + edge, ...words.map(w => measure(w, 500, s.small, -.005) + s.inset[1] + (small.matches ? 10 : 36)))
    };
  }
  /* widths of the five columns, where the middle of the picture is, and how far the names stand in */
  function frame(open, day) {
    const s = size(), even = open == null, w = days.map((_, d) => small.matches ? (d === day ? (even ? s.even : open) : s.side) : even ? s.even : d === day ? open : (s.wide - 6 * s.gap - open) / 4);
    let x = 0; const left = w.map(v => { const l = x; x += v + s.gap; return l; });
    const shift = small.matches ? s.wide / 2 - left[day] - w[day] / 2 : s.gap;
    const label = w.map((v, d) => small.matches && d < day ? v - measure(names[d].textContent.slice(0, 6), 500, s.small, -.005) - 8 : s.inset[d === day && !even ? 1 : 0]);
    const into = w.map((_, d) => s.inset[d === day && !even ? 1 : 0]), bleed = [day === 0 ? s.gap : 0, day === 4 ? s.gap : 0];   /* the first and last day run to the edge of the page */
    return { w, shift, label, into, bleed };
  }

  /* ---- drawing one moment ---- */
  let ghost = null, week = busy, goal = busy, plan = null, from = null, to = null, said = null, was = null, grow = () => 1, slide = () => 1, T = 0, unit = 1, resting = true;
  function draw() {
    const s = size(), g = grow(T), r = slide(T); unit = root.clientWidth / s.wide;
    const px = v => (resting ? Math.round(v * unit) : (v * unit).toFixed(2)) + 'px', put = (el, l, t, w, h) => { const x0 = l * unit, y0 = t * unit, x1 = (l + w) * unit, y1 = (t + h) * unit, f = resting ? Math.round : v => v; el.style.transform = `translate(${f(x0)}px,${f(y0)}px)`; el.style.width = f(x1) - f(x0) + 'px'; el.style.height = f(y1) - f(y0) + 'px'; };
    const w = from.w.map((v, i) => mix(v, to.w[i], g)); let x = mix(from.shift, to.shift, g); const left = w.map(v => { const l = x; x += v + s.gap; return l; });
    const across = (list, c) => { const i = Math.min(3, Math.floor(c)); return mix(list[i], list[i + 1], c - i); };
    names.forEach((b, d) => { b.parentNode.style.transform = `translate(${px(left[d] + mix(from.label[d], to.label[d], g))},0)`; });
    const a = was || said;
    const [bl, br] = [0, 1].map(e => mix(from.bleed[e], to.bleed[e], r)), into = from.into.map((v, d) => mix(v, to.into[d], g));
    const x0 = mix(left[a.day], left[said.day], r) - bl, moving = new Map(plan ? plan.moves.map(m => [m.id, m]) : []);
    put(room, x0, 0, mix(w[a.day], w[said.day], r) + bl + br, 1000);
    const now = [];
    for (const m of week) {
      const p = moving.has(m.id) ? planner.place(moving.get(m.id), T) : m; now.push([p, m.size]);
      put(meetings[m.id].el, across(left, p.day), s.head + p.at * s.half, across(w, p.day), m.size * s.half - s.gap); meetings[m.id].el.style.setProperty('--in', px(across(into, p.day)));
    }
    for (const [el, one] of [[sheet, said], [ghost, was]]) if (el) {        /* the words stand still in their column; a meeting on top hides them, and the thin gap next to it */
      el.style.transform = `translateX(${px(left[one.day] + into[one.day] - x0)})`;
      const taken = now.filter(([p]) => Math.abs(p.day - one.day) < .03).map(([p, n]) => [s.head + p.at * s.half - s.gap, s.head + (p.at + n) * s.half]).sort((p, q) => p[0] - q[0]);
      const l = -into[one.day] * unit, e = (w[one.day] - into[one.day]) * unit; let y = -9, clip = ''; for (const [p, q] of [...taken, [1100, 1100]]) { if (p > y) clip += `M${l} ${y * unit}H${e}V${p * unit}H${l}Z`; y = Math.max(y, q); }
      el.style.clipPath = plan || !from.w.every((v, d) => v === to.w[d]) ? `path("${clip}")` : '';
    }
  }
  /* sets the words of one cleared day */
  function set(one) {
    const s = size(), k = one.k, at = (el, v) => { el.style.top = Math.round(v * unit) + 'px'; };
    at(title, one.top - s.lift * k); title.style.fontSize = s.type * k * unit + 'px'; title.style.lineHeight = s.line * k * unit + 'px';
    at(text, one.under); at(room.querySelector('.words .button'), one.button);
  }
  function say(next) {
    unit = root.clientWidth / size().wide; said = next; set(next); lines[3].textContent = next.name;
    if (text.dataset.said !== next.words.join()) { text.dataset.said = next.words.join(); text.replaceChildren(next.words[0] + ' ', document.createElement('br'), next.words[1]); }
    names.forEach((b, d) => { b.parentNode.classList.toggle('now', d === next.day); b.setAttribute('aria-disabled', d === next.day); b.setAttribute('aria-label', d === next.day ? `${b.dataset.day}, clear` : `Clear ${b.dataset.day}`); });
  }
  function settle(after) {                                                /* the page itself follows: each meeting is now in the list of its day */
    week = after; plan = null; was = null; ghost?.remove(); ghost = null; from = to; resting = true;
    days.forEach((d, i) => week.filter(m => m.day === i).sort((a, b) => a.at - b.at).forEach((m, n) => {
      const { el, time } = meetings[m.id], ol = d.querySelector('ol'); time.textContent = `, ${clockTime(m.at)} to ${clockTime(m.at + m.size)}`;
      if (ol.children[n] !== el) ol.insertBefore(el, ol.children[n] || null);
    }));
    draw(); think();
  }

  /* ---- moving ---- */
  const film = clock.scene(); let rate = 1, next = null, playing = false;
  function play(p, ms) {
    plan = p; T = 0; rate = 1; playing = true; resting = false; film.stop();
    return new Promise(done => {
      if (clock.calm) { T = ms; done(); return; }
      draw(); film.each(dt => { T += dt * rate; draw(); if (T >= ms) { done(); return false; } });
    }).then(() => { playing = false; settle(p.week); if (next != null) { const n = next; next = null; n === 'all' ? opening() : clear(n); } });
  }
  function start() {                                                      /* the busy week, five equal days */
    week = busy; plan = null; was = null; const last = planner.follow(busy, order(), 385, 1.15);
    goal = last.week; say(sentence(goal, THU, 4, 0)); from = frame(null, THU); to = frame(said.open, THU); return last;
  }
  const order = () => ['Fri', 'Wed', 'Tue', 'Tue'].map((_, i) => first[[0, 1, 3, 2][i]]);
  /* the signature move: each meeting that leaves pushes the neighbours a step further apart */
  function opening(hold = 700) {
    const last = start(), begins = last.moves.map(m => m.start + hold);
    for (const m of last.moves) m.start += hold;
    grow = t => begins.reduce((s, b) => s + clock.ease(clamp((t - b - 60) / 950)), 0) / begins.length; slide = () => 1;
    return play(last, Math.max(...begins) + 1010 > last.ms + hold ? Math.max(...begins) + 1010 : last.ms + hold);
  }
  function clear(day) {
    if (playing) { if (day !== said.day || next != null) { next = day; rate = 3; } return; }   /* a click in the middle: hurry up, then do that one */
    if (day === said.day) return;
    const p = drain(day); was = said; from = to; ghost = sheet.cloneNode(true); ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.querySelector('h2').id = ''; room.append(ghost);
    goal = p.week; say(sentence(goal, day, p.moves.length, p.stay.length)); to = frame(said.open, day);
    const e = t => clock.ease(clamp(t / 1050)); grow = e; slide = e;
    play(p, Math.max(1050, p.ms));
  }

  /* While nothing moves, the page works out what each click would do, a few milliseconds at a time. */
  let ideas = [], timer = 0;
  function think() {
    clearTimeout(timer); ideas = days.map((_, d) => d === said.day ? null : { run: planner.clear(week, d) });
    if (window.__manual) return;
    const go = () => { const end = performance.now() + 6; for (const i of ideas) { if (!i || i.done) continue; while (performance.now() < end) { const r = i.run.next(); if (r.done) { i.done = r.value; break; } } if (performance.now() >= end) break; } if (ideas.some(i => i && !i.done)) timer = setTimeout(go, 24); };
    timer = setTimeout(go, 200);
  }
  function drain(day) { clearTimeout(timer); const i = ideas[day]; while (!i.done) { const r = i.run.next(); if (r.done) i.done = r.value; } return i.done; }

  /* ---- using it ---- */
  const under = e => { if (!to) return -1; const x = (e.clientX - root.getBoundingClientRect().left) / unit, s = size(); let l = to.shift; for (let d = 0; d < 5; d++) { if (x >= l && x <= l + to.w[d]) return d; l += to.w[d] + s.gap; } return -1; };
  const point = d => names.forEach((b, i) => b.parentNode.classList.toggle('hover', i === d && d !== said.day));
  root.addEventListener('click', e => {
    if (e.target.closest('.button')) { if (playing) { next = 'all'; rate = 3; } else opening(450); return; }
    const own = names.indexOf(e.target.closest('h3 button')), d = own >= 0 ? own : under(e); if (d >= 0 && (own >= 0 || !e.target.closest('.room p,.room h2'))) { clear(d); point(-1); }
  });
  root.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const d = playing ? -1 : under(e); point(d); root.classList.toggle('can', d >= 0 && d !== said.day); } });
  root.addEventListener('pointerleave', () => { point(-1); root.classList.remove('can'); });

  Promise.all([document.fonts.load('600 112px "Funnel Display"'), document.fonts.load('500 20px "Funnel Display"')]).then(() => {
    const last = start(), end = () => { from = to; settle(last.week); };
    if (clock.still || clock.calm) end(); else { grow = () => 0; slide = () => 1; resting = true; draw(); playing = true; clock.seen(root, () => { playing = false; opening(); }); }
    new ResizeObserver(() => {                                            /* the sizes are worked out again, in the middle of a move too */
      ghost?.remove(); ghost = null; if (was) was = sentence(week, was.day, was.moved, was.stay);
      say(sentence(goal, said.day, said.moved, said.stay)); to = frame(said.open, said.day);
      from = !playing ? to : was ? frame(was.open, was.day) : frame(null, THU);
      draw();
    }).observe(root);
    document.documentElement.dataset.ready = '';
  });
})();
