// Nudge: an ordinary page that turns out to be a machine.
// The chain was simulated once (tools/record.mjs) and is played back here, forwards or backwards.
// Words and cards are real page elements moved with transforms. Cords, marbles and air are on one canvas.
import { wide, tall, TEXT } from './layout.js';
import TYPE from './type.js';
import RUN_WIDE from './run-wide.js';
import RUN_TALL from './run-tall.js';
import { COPY } from './copy.js';
import { makeSound } from './sound.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DEG = 180 / Math.PI, POST = .55, REWIND = 4;   // seconds after the ball lands; speed of "Put it back"

const unpacked = new Map();
function unpack(run) {
  if (unpacked.has(run)) return unpacked.get(run);
  const out = {};
  for (const [id, { s, q, d }] of Object.entries(run.tracks)) out[id] = { s, e: s + d[0].length - 1, v: d.map((l, i) => { const a = new Float32Array(l.length); let p = 0; for (let k = 0; k < l.length; k++) a[k] = (p += l[k]) / q[i]; return a; }) };
  unpacked.set(run, out); return out;
}

const FACES = [
  { skin: '#d8d8d8', hair: '#2b2b2b', cut: 'M4 24C3 6 18 1 27 3c13 1 20 9 17 23-3-6-7-9-13-10-9 0-17 1-27 8Z' },
  { skin: '#8f8f8f', hair: '#161616', cut: 'M5 22C2 9 12-2 25 2 38-2 48 10 43 23c-2-5-5-7-9-8-6 2-13 2-20 0-4 1-7 3-9 7Z' },
  { skin: '#ececec', hair: '#777', cut: 'M5 34C-1 12 11 1 25 2c15 0 25 12 18 33-1-9-3-14-8-19-7 2-14 1-21-1-5 5-8 11-9 19Z' },
];

export function mount(el, options = {}) {
  const calm = options.calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches, sound = makeSound();
  el.classList.add('nudge');
  let L = null, run = null, tr = null, ui = {}, T = 0, mode = 'idle', scale = 1, vw = 0, vh = 0, visible = true, dirty = true, busyFor = 0, gone = false, heard = 0, ctx = null, cv = null, dpr = 1, bones = {}, loose = [], hold = null, home = null, clock = 0, tried = 0;

  /* ---------- the page ---------- */

  const make = (tag, cls, css = {}, html = '', parent = ui.stage) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k in css) e.style[k] = typeof css[k] === 'number' && k !== 'zIndex' && k !== 'fontWeight' && k !== 'opacity' && k !== 'lineHeight' ? css[k] + 'px' : css[k]; if (html) e.innerHTML = html; parent.append(e); return e; };
  const quiet = (e) => (e.setAttribute('aria-hidden', 'true'), e);

  function build() {
    const focus = el.contains(document.activeElement) ? document.activeElement.dataset.role : null;
    const type = TYPE[L.name], n = L.nav, h = L.head, U = L.name === 'wide' ? 1 : .62;
    el.innerHTML = ''; ui = {}; bones = {};
    ui.stage = document.createElement('div'); ui.stage.className = 'nd-stage'; el.append(ui.stage); Object.assign(ui.stage.style, { width: L.W + 'px', height: L.H + 'px' });
    make('h1', 'nd-read', {}, COPY.heading); ui.live = make('p', 'nd-read'); ui.live.setAttribute('role', 'status');
    // behind everything
    quiet(make('div', 'nd-paper'));
    ui.line = quiet(make('div', 'nd-line', { left: -2000, width: 6000, top: n.line }));
    make('div', 'nd-logo', { left: n.logo[0], top: n.logo[1] - n.logo[2] * .86, fontSize: n.logo[2] }, COPY.logo);
    const pan = L.panel; ui.panel = quiet(make('div', 'nd-panel', { left: pan.x, top: pan.y, width: pan.w, height: pan.h }));
    if (L.title) { const [x, y, z] = L.title; make('div', 'nd-job', { left: x, top: y, fontSize: z, fontWeight: 600, color: '#111' }, COPY.title); const q = L.part; make('div', 'nd-job', { right: L.W - q[0], top: q[1], fontSize: q[2] }, COPY.part); }
    // jobs
    ui.jobs = COPY.jobs.map((t, i) => { const y = L.list.y + i * L.list.row, s = L.list.size + 2; quiet(make('div', 'nd-box', { left: L.list.x, top: y, width: s, height: s })); return make('div', 'nd-job', { left: L.list.x + s + 10 * U + 2, top: y + (s - L.list.size) / 2, fontSize: L.list.size }, t); });
    // folder back, card, marbles, folder front
    const F = L.folder; ui.back = quiet(make('div', 'nd-back', { left: F.x, top: F.y + 14 * U, width: F.w, height: F.h - 14 * U })); ui.back.style.setProperty('--tab', 14 * U + 'px');
    const C = L.card, k = C.w / 200; ui.card = quiet(make('div', 'nd-card', { left: C.x, top: C.y, width: C.w, height: C.h }));
    make('b', '', { left: 16 * k, top: L.name === 'wide' ? 14 : 12, fontSize: Math.max(16, 20 * k) }, COPY.invoice[0], ui.card); make('span', '', { left: 16 * k, top: (L.name === 'wide' ? 42 : 38), fontSize: Math.max(16, 20 * k) }, COPY.invoice[1], ui.card);
    if (L.name === 'wide') ui.draft = make('em', '', { left: 13, bottom: 11, fontSize: 16, padding: '4px 10px' }, COPY.invoice[2], ui.card);
    ui.sent = make('strong', '', { right: 8 * U, bottom: 9 * U, fontSize: L.name === 'wide' ? 24 : 16, padding: `${5 * U}px ${9 * U}px` }, COPY.sent, ui.card);
    ui.shelf = quiet(make('div', 'nd-shelf', { left: L.shelf.x, top: L.shelf.y, width: L.shelf.w, height: L.shelf.h }));
    ui.prop = quiet(make('div', 'nd-prop', { left: L.prop.x, top: L.prop.y, width: L.prop.w, height: L.prop.h }));
    const b = L.bar; ui.bar = quiet(make('div', 'nd-bar', { left: b.x, top: b.y, width: b.w, height: b.h })); ui.fill = make('i', '', {}, '', ui.bar);
    ui.canvas = quiet(make('canvas')); 
    ui.front = quiet(make('div', 'nd-front', { left: F.x, top: F.y + F.h * .34, width: F.w, height: F.h * .66, fontSize: 16 + 4 * (U - .62) })); ui.files = make('span', '', { top: F.h * .33 - 9 }, COPY.files, ui.front); ui.filed = make('b', '', { top: F.h * .33 - 9 }, COPY.filed, ui.front);
    const S = L.stamp, sw = S.w, sh = S.h; ui.stamp = quiet(make('div', 'nd-stamp', { left: S.x - sw / 2, top: S.y, width: sw, height: sh },
      `<svg viewBox="0 0 ${sw} ${sh}" fill="#111"><path d="M${sw / 2 - sh * .3} ${sh * .27}a${sh * .3} ${sh * .27} 0 1 1 ${sh * .6} 0c0 ${sh * .16}-${sh * .14} ${sh * .2}-${sh * .14} ${sh * .42}h-${sh * .32}c0-${sh * .22}-${sh * .14}-${sh * .26}-${sh * .14}-${sh * .42}Z"/><rect x="0" y="${sh * .66}" width="${sw}" height="${sh * .34}" rx="${3 * U + 1}"/></svg>`));
    // nav
    ui.links = type.links.map(([t, x, w]) => { const a = make('a', 'nd-link', { left: x, top: n.links.y - n.links.size * .86, fontSize: n.links.size, fontWeight: n.links.weight, width: w, transformOrigin: `100% ${n.links.size * .5}px` }, t); a.href = '#nudge'; a.addEventListener('click', (e) => e.preventDefault()); return a; });
    ui.sw = quiet(make('div', 'nd-sw', { left: n.sw.x, top: n.sw.y, width: n.sw.w, height: n.sw.h })); ui.knob = make('i', '', { left: 3, top: 3, width: n.sw.h - 6, height: n.sw.h - 6 }, '', ui.sw);
    ui.fan = quiet(make('div', 'nd-fan', { left: L.fan.x - L.fan.r, top: L.fan.y - L.fan.r, width: L.fan.r * 2, height: L.fan.r * 2 }, '<svg viewBox="-20 -20 40 40"><g fill="#fff"><path id="p" d="M0 0C-3-6-2-14 5-15c5 0 6 6 2 10C5-2 2-1 0 0Z"/><path d="M0 0C6-3 14-2 15 5c0 5-6 6-10 2C2 5 1 2 0 0Z"/><path d="M0 0C3 6 2 14-5 15c-5 0-6-6-2-10C-5 2-2 1 0 0Z"/><path d="M0 0C-6 3-14 2-15-5c0-5 6-6 10-2C-2-5-1-2 0 0Z"/></g></svg>')); ui.blades = ui.fan.querySelector('g');
    // headline, one letter at a time so each can dip
    ui.keys = [];
    for (const [id, list, y] of [['a', type.line1, h.y1], ['b', type.line2, h.y2]]) list.forEach((c, i) => {
      if (c[0] === ' ') return;
      if (c[0] === '.') { if (id === 'a') quiet(make('div', 'nd-ball', { left: c[1] + (c[2] + c[3]) / 2 - h.ball, top: y - h.ball * 2, width: h.ball * 2, height: h.ball * 2 })); return; }
      ui.keys.push([id + i, quiet(make('div', 'nd-key', { left: c[1], top: y - h.size * .92, fontSize: h.size, fontWeight: h.weight, height: h.size }, c[0]))]);
    });
    const s = L.sub; ui.plank = make('div', 'nd-plank', { left: s.x, top: s.y, width: s.w, height: s.h, fontSize: s.size, lineHeight: s.h / s.lines.length + 'px', transformOrigin: `${s.pivot}px 100%` }, s.lines.join('\n'));
    ui.done = make('p', 'nd-done', { left: s.x, top: s.y, width: s.w, height: s.h, fontSize: s.size, lineHeight: s.h / s.lines.length + 'px', transformOrigin: '0 50%' }); { const d = COPY.done(run.length); ui.done.textContent = L.name === 'wide' ? d : d.replace('. ', '.\n'); }
    // team
    const m = L.team, bl = m.bell; ui.bell = quiet(make('div', 'nd-bell', { left: bl.x - bl.l * .46, top: bl.y, width: bl.l * .92, height: bl.l }, '<svg viewBox="0 0 46 50" fill="#111"><path d="M21 0h4v7h-4z"/><path d="M23 5C12 5 9 14 9 23c0 9-3 12-6 15v3h40v-3c-3-3-6-6-6-15C37 14 34 5 23 5Z"/><circle cx="23" cy="45" r="4.6"/></svg>'));
    if (m.label) make('div', 'nd-job', { left: m.label[0], top: m.label[1] - 16, fontSize: m.label[2] }, COPY.team);
    ui.ball = quiet(make('div', 'nd-ball', { left: run.home[0] - h.ball, top: run.home[1] - h.ball, width: h.ball * 2, height: h.ball * 2 }));
    const B = L.btn; ui.btn = make('button', 'nd-btn', { left: B.x, top: B.y, width: B.w, height: B.h, fontSize: B.size, transformOrigin: '50% 100%' }, COPY.press); ui.btn.dataset.role = 'btn'; ui.btn.type = 'button';
    ui.try = make('button', 'nd-try', { left: B.x + B.w + 14, top: B.y, width: L.name === 'wide' ? 150 : 126, height: B.h, fontSize: B.size, transformOrigin: '50% 100%' }, COPY.tryIt); ui.try.dataset.role = 'try'; ui.try.type = 'button';
    ui.say = make('p', 'nd-say', { left: B.x, top: B.y + B.h + 16 * U, fontSize: L.name === 'wide' ? 18 : 16 }); 
    const sm = L.small; make('p', 'nd-small', { left: sm.x, top: sm.y - sm.size, fontSize: sm.size }, sm.lines.join('\n'));
    ui.sound = make('button', 'nd-sound', L.name === 'wide' ? { right: 100, top: sm.y - sm.size - 9 } : { right: 14, top: sm.y - sm.size - 9 }, COPY.sound[+sound.on]); ui.sound.type = 'button'; ui.sound.dataset.role = 'sound';
    // the blind turns everything under it to its opposite; what is green or a face sits above it
    ui.blind = quiet(make('div', 'nd-invert', { left: -2000, width: 6000, top: -2000, height: 0 }));
    ui.ticks = COPY.jobs.map((_, i) => quiet(make('div', 'nd-tick', { left: L.list.x, top: L.list.y + i * L.list.row, width: L.list.size + 2, height: L.list.size + 2 }, '<svg viewBox="0 0 20 20" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10.5 8.6 14 15 6.6"/></svg>')));
    ui.faces = m.xs.map((x, i) => { const f = FACES[i], e = quiet(make('div', 'nd-face', { left: x - m.r, top: m.y - m.r, width: m.r * 2, height: m.r * 2 }, `<svg viewBox="0 0 48 48"><rect width="48" height="48" fill="#c9c9c9"/><path d="M6 50c1-9 9-12 18-12s17 3 18 12Z" fill="#555"/><g class="h"><ellipse cx="24" cy="25" rx="14.5" ry="16.5" fill="${f.skin}"/><path d="${f.cut}" fill="${f.hair}"/><g class="e" fill="#111"><circle cx="18" cy="27" r="1.9"/><circle cx="30" cy="27" r="1.9"/></g><path class="m" d="M20 35h8" stroke="#111" stroke-width="1.8" stroke-linecap="round" fill="none"/></g></svg>`)); return { e, head: e.querySelector('.h'), eyes: e.querySelector('.e'), mouth: e.querySelector('.m') }; });
    ui.hands = quiet(make('div', 'nd-hand', { left: pan.x, top: pan.y, width: pan.w, height: pan.h })); ui.hands.hidden = true;
    cv = ui.canvas; ctx = cv.getContext('2d');
    ui.btn.addEventListener('click', press); ui.try.addEventListener('click', () => { tried = 3; say(COPY.tried); dirty = true; });
    ui.sound.addEventListener('click', () => { sound.toggle(); ui.sound.textContent = COPY.sound[+sound.on]; });
    ui.hands.addEventListener('pointerdown', grab); 
    if (focus) el.querySelector(`[data-role=${focus}]`)?.focus({ preventScroll: true });
  }

  const say = (t) => { ui.say.textContent = t; ui.live.textContent = t; };

  /* ---------- what the visitor does ---------- */

  function press() {
    if (mode === 'idle') { mode = 'run'; T = 0; heard = 0; say(''); sound.play([0, 'press', 1, .1]); if (calm) { T = run.length + POST; settle(); } }
    else if (mode === 'end') { if (calm) { T = 0; mode = 'idle'; say(''); ui.live.textContent = ''; dirty = true; return; } say(''); mode = 'back'; hold = null; home = loose.map((m) => ({ x: m.x, y: m.y })); backFor = 0; heard = run.hits.length; }
    else { busyFor = 2.4; say(COPY.busy); }
    dirty = true;
  }
  let backFor = 0;
  function settle() { mode = 'end'; T = run.length + POST; loose = free(); ui.live.textContent = COPY.say.join(' ') + ' ' + COPY.done(run.length); dirty = true; }

  // Marbles that got away from the folder can be picked up and thrown once the run is over.
  function free() { const out = []; for (let i = 0; i < L.bar.n; i++) { const p = at('m' + i, run.frames - 1); if (p && p[2] && p[0] > L.folder.x + L.folder.w && p[0] < L.panel.x + L.panel.w && p[1] < L.panel.y + L.panel.h) out.push({ i, x: p[0], y: p[1], x0: p[0], y0: p[1], vx: 0, vy: 0 }); } return out; }
  const spot = (e) => { const r = ui.stage.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
  function grab(e) {
    if (mode !== 'end') return; const [x, y] = spot(e); let best = null, d = 44; for (const m of loose) { const q = Math.hypot(m.x - x, m.y - y); if (q < d) { d = q; best = m; } }
    if (!best) return; e.preventDefault(); ui.hands.setPointerCapture(e.pointerId); hold = { m: best, x, y, id: e.pointerId };
    const move = (q) => { if (hold && q.pointerId === hold.id) [hold.x, hold.y] = spot(q); }, up = () => { hold = null; for (const [n, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) ui.hands.removeEventListener(n, f); };
    ui.hands.addEventListener('pointermove', move); ui.hands.addEventListener('pointerup', up); ui.hands.addEventListener('pointercancel', up);
  }
  function play(h) {
    const R = L.bar.r, x0 = L.panel.x + R, x1 = L.panel.x + L.panel.w - R, y0 = L.panel.y + R, y1 = L.panel.y + L.panel.h - R, fx = L.folder.x + L.folder.w + R, fy = L.folder.y + L.folder.h * .3 + L.folder.sink; let live = false;
    for (const m of loose) {
      if (hold?.m === m) { m.vx = (hold.x - m.x) * 22; m.vy = (hold.y - m.y) * 22; m.x += m.vx * h; m.y += m.vy * h; live = true; } else { m.vy += L.g * h; m.x += m.vx * h; m.y += m.vy * h; }
      const hit = (v) => { if (Math.abs(v) > 90) sound.play([0, 'marble', clamp(Math.abs(v) / 1500, .1, 1), m.x / L.W]); };
      if (m.y > y1) { hit(m.vy); m.y = y1; m.vy *= -.52; m.vx *= 1 - 1.1 * h * 8; if (Math.abs(m.vy) < 40) m.vy = 0; }
      if (m.y < y0) { m.y = y0; m.vy *= -.5; } if (m.x > x1) { hit(m.vx); m.x = x1; m.vx *= -.6; } if (m.x < x0) { hit(m.vx); m.x = x0; m.vx *= -.6; }
      if (m.x < fx && m.y > fy) { if (m.x - fx < fy - m.y) { m.y = Math.min(m.y, fy); m.vy *= -.45; m.vx += 30; } else { hit(m.vx); m.x = fx; m.vx = Math.abs(m.vx) * .55; } }
      if (Math.abs(m.vx) + Math.abs(m.vy) > 3) live = true; else if (m.y >= y1 - .5) m.vx = m.vy = 0;
    }
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) { const a = loose[i], b = loose[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; if (d < 2 * R) { const nx = dx / d, ny = dy / d, p = (2 * R - d) / 2, v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p; if (v < 0) { a.vx += v * nx * .9; a.vy += v * ny * .9; b.vx -= v * nx * .9; b.vy -= v * ny * .9; live = true; } } }
    return live;
  }

  /* ---------- one frame of the machine ---------- */

  function at(id, f) { const k = tr[id]; if (!k) return null; const p = clamp(f - k.s, 0, k.e - k.s), i = Math.floor(p), r = p - i; return k.v.map((a) => (r && i + 1 < a.length ? mix(a[i], a[i + 1], r) : a[i])); }
  const slab = (n, dx, dy, c, kind) => { const l = []; for (let i = 1; i <= n; i++) l.push(`${(dx * i / n).toFixed(2)}px ${(dy * i / n).toFixed(2)}px 0 ${c}`); return kind ? l.join(',') : l.join(','); };
  function thick(e, id, rot, colour, text, keep = true, amount = 1) {      // depth appears when a part first moves
    const k = tr[id]; if (!k) return; const f = T * run.fps; let d = L.depth * amount * smooth(k.s - 1, k.s + 6, f); if (!keep) d *= 1 - smooth(k.e - 24, k.e, f);
    const prop = text ? 'textShadow' : 'boxShadow'; if (d < .15) { if (e.style[prop]) e.style[prop] = ''; return; }
    const c = Math.cos(-rot), s = Math.sin(-rot), x = d * .3, y = d * .95; e.style[prop] = slab(text ? 7 : 5, x * c - y * s, x * s + y * c, colour);
  }
  function draw() {
    const f = T * run.fps, m = run.marks, past = smooth(0, 1, clamp((T - run.length) / (POST * .8), 0, 1)), U = L.name === 'wide' ? 1 : .62;
    const btn = at('btn', f)?.[0] || 0, pop = past > 0 && past < 1 ? Math.sin(past * Math.PI) : 0;
    ui.btn.style.transform = `translateY(${(-16 * U * pop).toFixed(2)}px) rotate(${(btn * DEG).toFixed(2)}deg)`; thick(ui.btn, 'btn', btn, '#6d6d6d', false, false);
    const second = past > .5; if (ui.second !== second) { ui.second = second; ui.btn.textContent = second ? COPY.back : COPY.press; ui.try.hidden = !second; ui.done.hidden = !second; ui.plank.style.visibility = second ? 'hidden' : ''; }
    const flip = Math.abs(Math.cos(past * Math.PI)); ui.done.style.transform = `scaleY(${flip.toFixed(3)})`; ui.try.style.transform = `translateY(${(-16 * U * pop).toFixed(2)}px)`;
    const p = at('plank', f)?.[0] || 0; ui.plank.style.transform = `rotate(${(p * DEG).toFixed(2)}deg) scaleY(${past > 0 ? flip.toFixed(3) : 1})`; thick(ui.plank, 'plank', p, '#c8c8c8', false, false, .8); ui.plank.style.background = ui.plank.style.boxShadow ? '#f4f4f4' : '';
    for (const [id, e] of ui.keys) { const y = at(id, f)?.[0] || 0; e.style.transform = y ? `translateY(${y.toFixed(1)}px)` : ''; thick(e, id, 0, '#9a9a9a', true, false, .8); }
    ui.links.forEach((e, i) => { const a = at('l' + i, f)?.[0] || 0; e.style.transform = a ? `rotate(${(a * DEG).toFixed(2)}deg)` : ''; thick(e, 'l' + i, a, '#b9b9b9', true, true, .5); });
    const k = at('sw', f)?.[0] || 0; ui.knob.style.transform = `translateX(${(k * (L.nav.sw.w - L.nav.sw.h)).toFixed(2)}px)`; const g = Math.round(mix(212, 17, clamp(k, 0, 1))); ui.sw.style.background = `rgb(${g},${g},${g})`;
    const fan = at('fan', f) || [0, 0, 0, 0]; ui.fan.style.transform = `translateY(${fan[0].toFixed(1)}px) rotate(${(-6 * fan[1]).toFixed(1)}deg) scaleX(${(1 - .42 * fan[1]).toFixed(3)})`; ui.blades.setAttribute('transform', `rotate(${(fan[2] * DEG * .9).toFixed(1)}) scale(${(1 + .12 * fan[1]).toFixed(2)})`); thick(ui.fan, 'fan', 0, '#777', false, true, .7);
    const c = at('card', f) || [0, 0, 0]; ui.card.style.transform = `translate(${c[0].toFixed(1)}px,${c[1].toFixed(1)}px) rotate(${(c[2] * DEG).toFixed(2)}deg)`; thick(ui.card, 'card', c[2], '#cfcfcf', false, true, .7); ui.sent.hidden = !(T >= m.sent); if (ui.draft) ui.draft.hidden = T >= m.sent; 
    const st = at('prop', f) || [0, 0, 0]; ui.prop.style.transform = `translate(${st[0].toFixed(1)}px,${st[1].toFixed(1)}px) rotate(${(st[2] * DEG).toFixed(2)}deg)`; thick(ui.prop, 'prop', st[2], '#9d9d9d', false, true, .45);
    const sy = at('stamp', f)?.[0] || 0; ui.stamp.style.transform = `translateY(${sy.toFixed(1)}px)`; const sd = tr.stamp ? L.depth * .8 * smooth(tr.stamp.s - 1, tr.stamp.s + 6, f) : 0; ui.stamp.style.filter = sd > .2 ? [1, 2, 3].map((q) => `drop-shadow(${(sd * .1).toFixed(1)}px ${(sd / 3).toFixed(1)}px 0 #7c7c7c)`).join(' ') : '';
    const sh = at('shelf', f)?.[0] || 0; ui.shelf.style.transform = `rotate(${(sh * DEG).toFixed(2)}deg)`; thick(ui.shelf, 'shelf', sh, '#a9a9a9', false, true, .8);
    const b = at('bar', f) || [0, 1]; ui.bar.style.transform = `rotate(${(b[0] * DEG).toFixed(2)}deg)`; ui.fill.style.width = (L.bar.part * b[1] * 100).toFixed(1) + '%'; ui.fill.style.minWidth = b[1] > .01 ? L.bar.h + 'px' : '0'; ui.fill.style.visibility = b[1] > .01 ? '' : 'hidden'; thick(ui.bar, 'bar', b[0], '#bcbcbc', false, true, .8);
    const fo = at('fold', f) || [0, 0], sink = `translateY(${fo[0].toFixed(1)}px)`; ui.back.style.transform = sink; ui.front.style.transform = `${sink} scaleY(${(1 + .5 * fo[1]).toFixed(3)})`; ui.files.style.opacity = fo[1] < .5 ? 1 : 0; ui.filed.style.opacity = fo[1] < .5 ? 0 : 1; for (const e of [ui.files, ui.filed]) e.style.transform = `scaleY(${(1 / (1 + .5 * fo[1])).toFixed(3)})`; thick(ui.front, 'fold', 0, '#a2a2a2', false, true, .8);
    const by = L.nav.line + (at('blind', f)?.[0] || 0), dropped = by > L.nav.line + .5; ui.line.style.transform = ''; ui.blind.style.height = dropped ? (by >= L.H - 1 ? 5000 : by + 2000).toFixed(1) + 'px' : '0';
    const be = at('bell', f)?.[0] || 0; ui.bell.style.transform = `rotate(${(-be * DEG).toFixed(2)}deg)`;
    ui.faces.forEach((q, i) => { const [u, y] = at('f' + i, f) || [0, 0]; q.e.style.transform = y ? `translateY(${y.toFixed(1)}px)` : ''; q.head.setAttribute('transform', `translate(0 ${(-1.5 * u).toFixed(2)})`); q.eyes.setAttribute('transform', `translate(${(u * [2.2, 1.6, 1.2][i]).toFixed(2)} ${(-4.6 * u).toFixed(2)})`); q.mouth.setAttribute('d', u > .5 ? 'M20 33q4 5.5 8 0' : 'M20 35h8'); });
    const told = [m.sent, m.filed, m.told]; ui.ticks.forEach((e, i) => { const q = T - told[i], s = q < 0 ? 0 : q < .28 ? 1 + Math.sin(q / .28 * Math.PI) * .45 : 1; e.style.transform = `scale(${s.toFixed(3)})`; e.style.visibility = s ? '' : 'hidden'; ui.jobs[i].style.color = s ? '#111' : ''; ui.jobs[i].style.fontWeight = s ? (U < 1 ? 500 : 600) : ''; });
    const bl = at('ball', f) || [0, 0, 1], inPipe = T > m.pipe && T < m.out; ui.ball.style.transform = `translate(${bl[0].toFixed(2)}px,${bl[1].toFixed(2)}px)`; ui.ball.style.visibility = bl[2] > .5 && !inPipe ? '' : 'hidden';
    paint(f, by, dropped, fan, fo, bl, inPipe);
  }

  function paint(f, by, dropped, fan, fo, bl, inPipe) {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0); ctx.clearRect(0, 0, L.W, L.H); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const U = L.name === 'wide' ? 1 : .62, m = run.marks, line = (pts, w, c) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
    // the pipe is printed on the dark side of the blind
    if (dropped) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.W, by); ctx.clip(); const pp = L.pipe.path, r = L.pipe.r, tube = () => { ctx.beginPath(); ctx.moveTo(...pp[0]); for (let i = 1; i < pp.length - 1; i++) ctx.arcTo(...pp[i], ...pp[i + 1], r * 2.2); ctx.lineTo(...pp.at(-1)); }; ctx.lineCap = 'butt';
      tube(); ctx.lineWidth = r * 2; ctx.strokeStyle = '#8a8a8a'; ctx.stroke(); tube(); ctx.lineWidth = r * 2 - 3; ctx.strokeStyle = '#dedede'; ctx.stroke();
      const mouth = (x, y, v) => { ctx.fillStyle = '#8a8a8a'; v ? ctx.fillRect(x - r * 1.35, y - 5 * U, r * 2.7, 7 * U) : ctx.fillRect(x - 2 * U, y - r * 1.35, 7 * U, r * 2.7); }; mouth(pp[0][0], pp[0][1], false); mouth(pp.at(-1)[0], pp.at(-1)[1], true);
      if (inPipe) { const x = run.home[0] + bl[0], y = run.home[1] + bl[1]; ctx.fillStyle = '#8a8a8a'; ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, 7); ctx.fill(); ctx.fillStyle = '#dedede'; ctx.beginPath(); ctx.arc(x, y, r * 1.55 - 1.5, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, y, L.head.ball, 0, 7); ctx.fill(); }
      ctx.restore(); ctx.lineCap = 'round'; }
    // the fan's wire, and the air it moves
    if (fan[0] > .5) line([[L.fan.x, -10], [L.fan.x, L.fan.y + fan[0] - L.fan.r]], 2.4 * U, '#111');
    if (fan[3] > .02) { const x1 = L.fan.x - L.fan.r * 1.1, y0 = L.fan.y + fan[0]; for (let i = 0; i < 7; i++) { const q = (T * 1.9 + i * .37) % 1, y = y0 + (i - 3) * 15 * U, len = (60 + i * 17 % 50) * U, x = x1 - 20 * U - q * 250 * U; ctx.globalAlpha = fan[3] * Math.sin(q * Math.PI) * .8; ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x - len * .3, y - 5 * U, x - len * .6, y + 5 * U, x - len, y); ctx.lineWidth = 2.4 * U; ctx.strokeStyle = '#a8a8a8'; ctx.stroke(); } ctx.globalAlpha = 1; }
    // the cord from the folder up to the blind
    if (T > m.shut) { const F = L.folder, x = F.cord, y = F.y + 14 * U + fo[0], grow = smooth(m.shut, m.filed, T), top = L.nav.line, pull = fo[0] / F.sink; line([[x, y], [x, mix(y, top, grow)]], 3 * U + .6, '#111'); if (x < F.x) line([[x, y], [F.x + 12, y + 6]], 3 * U + .6, '#111'); if (!dropped && pull > 0) line([[x - 90 * U, top], [x, top + 12 * U * pull], [x + 90 * U, top]], 2, '#111'); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, y, 5 * U, 0, 7); ctx.fill(); }
    if (dropped && by < L.H) { ctx.fillStyle = '#111'; ctx.fillRect(-10, by, L.W + 20, 9 * U); }
    // marbles: green on both sides of the blind
    const R = L.bar.r, set = (a, b, c) => { for (let i = 0; i < L.bar.n; i++) { const p = at('m' + i, f); if (!p || p[2] < .5) continue; const live = loose.find((q) => q.i === i); let [x, y] = p; if (live && mode !== 'run') { const u = mode === 'back' ? smooth(0, .22, backFor) : 0; x = mix(live.x, p[0], u); y = mix(live.y, p[1], u); }
        ctx.fillStyle = b; ctx.beginPath(); ctx.arc(x + R * .16, y + R * .3, R, 0, 7); ctx.fill(); ctx.fillStyle = a; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x - R * .3, y - R * .38, R * .3, R * .2, -.6, 0, 7); ctx.fill(); } };
    const cut = dropped ? by : 0; if (tr.m0 && f >= tr.m0.s) {
      if (cut) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, L.W, cut); ctx.clip(); set('#ff59ae', '#ff93ca', '#610025'); ctx.restore(); }
      if (cut < L.H) { ctx.save(); ctx.beginPath(); ctx.rect(0, cut, L.W, L.H - cut); ctx.clip(); set('#00a651', '#006c35', '#9effda'); ctx.restore(); } }
  }

  /* ---------- the outside ---------- */

  function resize() {
    vw = el.clientWidth; const phone = vw < 700 || el.clientWidth / Math.max(1, innerHeight) < .95; L = phone ? tall : wide; el.style.height = '';
    if (phone) { scale = Math.min(vw / L.W, Math.max(1, innerHeight / L.H)); el.style.height = Math.max(L.H * scale, Math.min(innerHeight, L.H * scale * 1.15)) + 'px'; } else { scale = Math.min(vw / L.W, Math.max(el.clientHeight, 480) / L.H); }
    vh = el.clientHeight; const next = phone ? RUN_TALL : RUN_WIDE;
    if (next !== run) { const u = run ? T / (run.length + POST) : 0; run = next; tr = unpack(run); T = u * (run.length + POST); heard = run.hits.filter((q) => q[0] <= T).length; build(); ui.second = null; if (mode === 'end') loose = free(); }
    dpr = Math.min(devicePixelRatio || 1, 2); ui.stage.style.transform = `translate(${((vw - L.W * scale) / 2).toFixed(2)}px,${Math.max(0, (vh - L.H * scale) / 2).toFixed(2)}px) scale(${scale})`;
    cv.width = Math.round(L.W * scale * dpr); cv.height = Math.round(L.H * scale * dpr); cv.style.width = L.W + 'px'; cv.style.height = L.H + 'px'; dirty = true;
  }
  let left = 0;
  function frame(time, dt) {
    if (gone || !visible) return; dt = Math.min(dt, .1); clock += dt;
    if (busyFor > 0 && (busyFor -= dt) <= 0) say(''); if (tried > 0 && (tried -= dt) <= 0) say('');
    if (mode === 'run') { const was = T; T += dt; while (heard < run.hits.length && run.hits[heard][0] <= T) sound.play(run.hits[heard++]); [['sent', 0], ['filed', 1], ['told', 2]].forEach(([k, i]) => { if (was < run.marks[k] && T >= run.marks[k]) ui.live.textContent = COPY.say[i]; }); if (T >= run.length + POST) settle(); }
    else if (mode === 'back') { backFor += dt; if (backFor > .22) { T = Math.max(0, T - dt * REWIND); while (heard > 0 && run.hits[heard - 1][0] >= T) { const q = run.hits[--heard]; if (q[1] !== 'whirr' && q[1] !== 'blind') sound.play(q); } } if (T <= 0) { T = 0; mode = 'idle'; loose = []; busyFor = 0; say(''); ui.live.textContent = ''; } }
    else if (mode === 'end') { left += dt; let live = false; while (left >= 1 / 120) { live = play(1 / 120) || live; left -= 1 / 120; } if (!live && !dirty) { ui.hands.hidden = false; return; } }
    else if (!dirty) return;
    ui.hands.hidden = mode !== 'end' || !loose.length;
    dirty = false; draw();
  }
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }); io.observe(el);
  const ro = new ResizeObserver(() => { if (el.clientWidth !== vw || Math.abs(el.clientHeight - vh) > 1) resize(); }); 
  resize(); ro.observe(el); addEventListener('resize', resize); draw();
  if (calm) { mode = 'run'; settle(); draw(); }
  return { resize, frame, api: {
    press, seek(t) { T = clamp(t, 0, run.length + POST); mode = T >= run.length + POST ? 'end' : T > 0 ? 'run' : 'idle'; if (mode === 'end') settle(); else loose = []; heard = run.hits.filter((q) => q[0] <= T).length; draw(); },
    state: () => ({ mode, t: T, stage: L.name, length: run.length, marks: run.marks, loose: loose.map((m) => [m.x, m.y]) }),
    dispose() { gone = true; io.disconnect(); ro.disconnect(); removeEventListener('resize', resize); sound.stop(); el.innerHTML = ''; } } };
}
