import * as THREE from './vendor/three/three.module.js';
import { layout, carving, mapping, finish, sdfOf, SDF, ALLOWED } from './carve.js';
import * as S from './shaders.js';
import { COPY, clockLabel, partOfDay } from './copy.js';

/* ---------- numbers you may want to touch ---------- */

// How far each light leans: sideways (mirrored for the second light) and toward the viewer (the same for both).
// Wide screens get a low light. Tall screens get a steeper one, which hangs the blocks closer over a wider word.
const WIDE = [1, .28], TALL = [.56, .80];
let K = WIDE[0], M = WIDE[1];
const BREAD_AT = 10.5, DRINK_AT = 20;
const PITCH = 52 * Math.PI / 180;
const STEP = 1 / 120;

// The light through the day, for a wide screen: sideways lean and forward lean, both per unit of height.
const LEAN = [[6, 1.95, .44], [8.2, 1.5, .37], [BREAD_AT, 1, .28], [13.5, .42, .56], [16.5, .02, .90], [18, -.42, .60], [DRINK_AT, -1, .28], [22, -1.5, .37], [24, -1.95, .44]];
// Where the light sits on its wire, as a share of the width.
const WIRE = [[6, .055], [BREAD_AT, .25], [16.5, .565], [17, .61], [DRINK_AT, .765], [24, .945]];

//         near      far       shade     front     coral     sun(rgb)          sky(rgb)          bounce            rim
const PALETTE = [
  [6,    '#F6C7A0','#E9A89A','#4B4BBE','#34349C','#FF7355',[.95,.60,.38],[.50,.42,.78],[.52,.22,.34],[.30,.16,.10]],
  [8.5,  '#FFD361','#F7BE4C','#1E30D0','#1B28A4','#FF6A4A',[1.10,.84,.50],[.56,.44,.98],[.58,.24,.40],[.24,.14,.06]],
  [13.5, '#FFD850','#F9C53F','#1628C8','#17239C','#FF6A4A',[1.16,.92,.56],[.56,.46,1.0],[.60,.25,.42],[.22,.14,.06]],
  [15.6, '#FFB650','#F49A44','#3A25B0','#281A86','#FF6A4A',[1.10,.62,.30],[.52,.34,.80],[.52,.20,.36],[.30,.14,.05]],
  [16.6, '#C08088','#9A6884','#43287C','#2A1A5C','#F4644A',[.42,.22,.24],[.42,.26,.60],[.32,.12,.26],[.14,.06,.08]],
  [17.4, '#8A4A5C','#5E3052','#250F3C','#1C0C32','#F0603F',[.60,.28,.14],[.25,.12,.30],[.20,.07,.14],[.35,.14,.05]],
  [19,   '#F39A38','#6E2B4C','#14040F','#160719','#FF6238',[1.34,.66,.22],[.19,.06,.16],[.24,.08,.08],[1.0,.42,.11]],
  [21.5, '#F39430','#5E2146','#110309','#140616','#FF6238',[1.34,.62,.19],[.17,.05,.15],[.23,.075,.075],[1.0,.40,.10]],
  [24,   '#D87A2A','#451538','#0E0208','#110413','#FF5E34',[1.10,.48,.14],[.14,.04,.13],[.18,.055,.06],[.9,.34,.09]],
];

/* ---------- small maths ---------- */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const jerk = (t) => t * t * t * (t * (6 * t - 15) + 10);
const lin = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const css = (c) => `rgb(${c.map((v) => Math.round(255 * Math.pow(clamp(v, 0, 1), 1 / 2.2))).join(' ')})`;
function random(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Smooth curve through points that never overshoots them.
function curve(pts, col) {
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (pts[i + 1][col] - pts[i][col]) / (pts[i + 1][0] - pts[i][0]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return (x) => {
    x = clamp(x, pts[0][0], pts[n - 1][0]); let i = 0; while (i < n - 2 && x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][col] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][col] + (t3 - t2) * h * m[i + 1];
  };
}
const leanX = curve(LEAN, 1), leanZ = curve(LEAN, 2), wireX = curve(WIRE, 1);
function hourAt(share) { let a = 6, b = 24; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (wireX(c) < share) a = c; else b = c; } return (a + b) / 2; }

const LIN = PALETTE.map((r) => [r[0], ...r.slice(1, 6).map(lin), ...r.slice(6)]);
function coloursAt(t) {
  let i = 0; while (i < LIN.length - 2 && t > LIN[i + 1][0]) i++;
  const f = smooth(LIN[i][0], LIN[i + 1][0], t);
  return LIN[i].slice(1).map((c, j) => c.map((v, q) => mix(v, LIN[i + 1][j + 1][q], f)));
}

/* ---------- plaster ---------- */

function plaster(size = 1024) {
  const r = random(41), h = new Float32Array(size * size), tone = new Float32Array(size * size), pits = new Float32Array(size * size);
  const layer = (into, cx, cy, amp, shape = (v) => v) => {
    const g = new Float32Array(cx * cy).map(() => r() * 2 - 1);
    for (let y = 0; y < size; y++) {
      const fy = y / size * cy, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ra = y0 * cx, rb = (y0 + 1) % cy * cx;
      for (let x = 0; x < size; x++) {
        const fx = x / size * cx, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cx;
        const a = g[ra + x0] + (g[ra + x1] - g[ra + x0]) * sx, b = g[rb + x0] + (g[rb + x1] - g[rb + x0]) * sx;
        into[y * size + x] += amp * shape(a + (b - a) * sy);
      }
    }
  };
  layer(h, 5, 5, 1.6); layer(h, 11, 13, .55); layer(h, 47, 43, .10); layer(h, 128, 128, .05); layer(h, 512, 512, .035);
  layer(tone, 4, 4, .55); layer(tone, 9, 13, .35); layer(tone, 40, 44, .12); layer(tone, 256, 256, .12);
  const at0 = (x, y) => ((y % size + size) % size) * size + (x % size + size) % size;
  // Trowel strokes: long shallow arcs with a small ridge along one side.
  for (let i = 0; i < 74; i++) {
    const R = 170 + r() * 420, wd = 26 + r() * 46, a0 = r() * 6.28, len = .5 + r() * .8, cx = r() * size, cy = r() * size, amp = (.10 + r() * .20) * (r() < .5 ? -1 : 1), n = R * len | 0;
    for (let k = 0; k < n; k++) { const f = k / n, a = a0 + f * len, e = Math.min(1, f * 5, (1 - f) * 5), c = Math.cos(a), s = Math.sin(a);
      for (let q = -wd; q <= wd; q += .8) { const p = q / wd, v = (p > .8 ? (1 - p) * 5 : (p + 1) / 1.8 * .8 + .2 * (p > .55 ? 1 : 0)) * e; h[at0(cx + c * (R + q) | 0, cy + s * (R + q) | 0)] += amp * v * .16; } }
  }
  // Pinholes, a few of them, round and shallow.
  for (let i = 0; i < 210; i++) { const x = r() * size | 0, y = r() * size | 0, R = .8 + Math.pow(r(), 3) * 3.6; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { const v = clamp(R + .5 - Math.hypot(a, b * 1.15), 0, 1); if (v) { const o = at0(x + a, y + b); pits[o] = Math.max(pits[o], v); } } }
  // Strokes are drawn a line at a time: smooth them once so no line shows.
  { const c = h.slice(); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = (c[y * size + x] * 2 + c[at0(x - 1, y)] + c[at0(x + 1, y)] + c[at0(x, y - 1)] + c[at0(x, y + 1)] + c[at0(x - 2, y)] + c[at0(x + 2, y)] + c[at0(x, y - 2)] + c[at0(x, y + 2)]) / 10; }
  const px = new Uint8Array(size * size * 4), at = (x, y) => h[((y + size) % size) * size + (x + size) % size] - .16 * pits[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = i * 4;
    px[o] = clamp(127.5 + (at(x + 1, y) - at(x - 1, y)) * 1500, 0, 255);
    px[o + 1] = clamp(127.5 + (at(x, y + 1) - at(x, y - 1)) * 1500, 0, 255);
    px[o + 2] = clamp(127.5 + tone[i] * 110, 0, 255);
    px[o + 3] = pits[i] * 255;
  }
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/* ---------- the section ---------- */

export function mount(el, options = {}) {
  const calm = options.calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = () => { const d = options.clock ? options.clock() : new Date(); return d.getHours() + d.getMinutes() / 60; };
  el.classList.add('halfday');
  el.innerHTML = COPY.markup;
  const $ = (s) => el.querySelector(s);
  const ui = { stage: $('.hd-stage'), canvas: $('canvas'), handle: $('.hd-light'), time: $('.hd-time'), bar: $('.hd-bar'), line: $('.hd-line'), legend: $('.hd-legend'), form: $('form'), a: $('#hd-day'), b: $('#hd-night'), act: $('.hd-act'), closed: $('.hd-closed'), slip: $('.hd-slip'), carveBtn: $('.hd-carve') };

  let W = 1, H = 1, view = null, visible = true, near = false, gone = false, handled = false, dirty = true;
  const light = { t: 6.3, v: 0, aim: 6.3, from: 6.3, to: 6.3, clock: 0, dur: 0, stiff: 16, damp: .78 };
  let plan = [], wait = 0, drag = null, words = ['BREAD', 'DRINK'];

  /* ----- light ----- */

  const home = () => { const h = now(); return h >= 17 || h < 6 ? DRINK_AT : h >= 16 ? 16.5 : BREAD_AT; };
  function go(to, dur = 2) {
    to = clamp(to, 6, 24);
    if (calm) { light.t = light.aim = light.to = to; light.v = 0; light.dur = 0; dirty = true; return; }
    Object.assign(light, { from: light.aim, to, dur, clock: 0, stiff: 16, damp: .74 });
  }
  function run(steps) { plan = steps; wait = 0; }
  if (calm) { light.t = light.aim = light.to = home() === 16.5 ? BREAD_AT : home(); }
  else if (home() === DRINK_AT) { light.t = light.aim = light.from = light.to = 23.7; run([[.45], [() => go(DRINK_AT, 1.6)]]); }
  else run([[.45], [() => go(home(), 1.6)]]);

  function step(h) {
    if (plan.length && !drag) {
      if (wait > 0) wait -= h;
      if (wait <= 0) { const [a] = plan[0]; if (typeof a === 'number') { wait = a; plan[0] = [() => {}]; } else { plan.shift(); a(); } }
    }
    if (light.dur > 0) {
      light.clock = Math.min(light.dur, light.clock + h);
      light.aim = mix(light.from, light.to, jerk(light.clock / light.dur));
      if (light.clock >= light.dur) light.dur = 0;
    }
    // The light is on a spring, so it settles into place instead of stopping dead.
    const w = light.stiff; light.v += ((light.aim - light.t) * w * w - 2 * light.damp * w * light.v) * h; light.t = clamp(light.t + light.v * h, 6, 24);
    view?.step(h);
  }

  /* ----- words on the page ----- */

  let shown = {};
  const say = (key, node, text) => { if (shown[key] !== text) { shown[key] = text; node.textContent = text; } };
  function talk() {
    const t = light.t, part = partOfDay(t), label = clockLabel(t);
    say('time', ui.time, !handled && !calm && Math.abs(light.v) < .4 && !plan.length && !light.dur ? COPY.hint(part) : label);
    if (shown.now !== label) {
      shown.now = label;
      ui.handle.setAttribute('aria-valuenow', (Math.round(t * 12) / 12).toFixed(2));
      ui.handle.setAttribute('aria-valuetext', `${label}. ${COPY.aria[part]}`);
    }
    if (shown.part !== part) {
      shown.part = part; el.dataset.part = part;
      ui.closed.hidden = part !== 'between'; ui.act.hidden = part === 'between';
      if (part !== 'between') ui.act.textContent = COPY.act[part];
      closeSlip();
    }
  }
  function closeSlip() { ui.slip.hidden = true; ui.act.setAttribute('aria-expanded', 'false'); }

  /* ----- hands ----- */

  const local = (e) => { const r = ui.stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const touched = () => { handled = true; plan = []; };
  ui.handle.addEventListener('pointerdown', (e) => {
    if (e.button) return; el.classList.add('by-hand');
    e.preventDefault(); ui.handle.focus({ preventScroll: true }); try { ui.handle.setPointerCapture(e.pointerId); } catch {}
    touched(); light.dur = 0; light.stiff = 34; light.damp = 1;
    drag = { id: e.pointerId, off: local(e)[0] - wireX(light.t) * W }; el.classList.add('is-held');
  });
  ui.handle.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    light.aim = clamp(hourAt((local(e)[0] - drag.off) / W), 6, 24);
    if (calm) { light.t = light.aim; dirty = true; }
  });
  const drop = (e) => {
    if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    drag = null; el.classList.remove('is-held');
    for (const at of [BREAD_AT, DRINK_AT]) if (Math.abs(light.aim - at) < .55) go(at, .45);   // a small catch at each right angle
  };
  ui.handle.addEventListener('pointerup', drop); ui.handle.addEventListener('pointercancel', drop); ui.handle.addEventListener('lostpointercapture', drop);
  el.addEventListener('keydown', () => el.classList.remove('by-hand'), true);
  ui.handle.addEventListener('keydown', (e) => {
    const by = { ArrowRight: .25, ArrowUp: .25, ArrowLeft: -.25, ArrowDown: -.25, PageUp: 1, PageDown: -1 }[e.key];
    const to = by !== undefined ? Math.round((light.to + by) * 4) / 4 : e.key === 'Home' ? BREAD_AT : e.key === 'End' ? DRINK_AT : null;
    if (to === null) return;
    e.preventDefault(); touched(); if (!light.dur) light.to = light.aim;
    go(by !== undefined ? Math.round((light.to + by) * 4) / 4 : to, by !== undefined ? .22 : 1.8);
  });

  let last = null;
  ui.stage.addEventListener('pointermove', (e) => {
    const [x, y] = local(e), t = window.__manual ? clock * 1000 : e.timeStamp;
    if (last && !drag) { const d = Math.max(8, Math.min(60, t - last[2])); view?.draught(x, y, (x - last[0]) / d, (y - last[1]) / d); }
    last = [x, y, t];
  });
  ui.stage.addEventListener('pointerleave', () => (last = null));

  for (const input of [ui.a, ui.b]) {
    input.addEventListener('input', () => {
      const at = input.selectionStart, clean = input.value.toUpperCase().replace(ALLOWED, '').slice(0, 6);
      if (clean !== input.value) { input.value = clean; try { input.setSelectionRange(at, at); } catch {} }
      clearTimeout(ahead); ahead = setTimeout(prepare, 60);
      calmLegend();
    });
    input.addEventListener('focus', () => input.select());
  }
  // Work out the blocks while they type, a few milliseconds at a time, so pressing the button is instant.
  let ahead = 0;
  function prepare() {
    const a = ui.a.value, b = ui.b.value; if (!a || a.length !== b.length || !view) return;
    const l = view.spacing(a, b), work = (function* () { for (let i = 0; i < l.n; i++) { yield* carving(a[i], b[i], l.A[i], l.B[i], i + 1); yield* mapping(a[i]); yield* mapping(b[i]); } })();
    const next = () => { if (gone || ui.a.value !== a || ui.b.value !== b ) return; const until = performance.now() + 6; let r; do r = work.next(); while (!r.done && performance.now() < until); if (!r.done) ahead = setTimeout(next, 8); }; next();
  }
  const calmLegend = () => { say('legend', ui.legend, COPY.legend); el.classList.remove('is-wrong'); for (const i of [ui.a, ui.b]) i.removeAttribute('aria-invalid'); };
  function carve(a, b, { show = true } = {}) {
    words = [a, b];
    say('line', ui.line, COPY.carved(a, b));
    view?.carve(a, b);
    if (calm || !show) { dirty = true; return; }
    // The cut happens under the light that is on, so its shadow is rewritten in place. Then the light
    // crosses over and shows that the other word works too.
    run([[2.25], [() => go(light.t < 14 ? DRINK_AT : BREAD_AT, 2.0)]]);
  }
  ui.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const a = ui.a.value, b = ui.b.value;
    const wrong = !a || !b ? COPY.empty : a.length !== b.length ? COPY.uneven : '';
    if (wrong) { say('legend', ui.legend, wrong); el.classList.add('is-wrong'); const f = !a ? ui.a : ui.b; f.setAttribute('aria-invalid', 'true'); f.focus(); return; }
    calmLegend(); handled = true; carve(a, b);
  });

  ui.act.addEventListener('click', () => {
    if (!ui.slip.hidden) return closeSlip();
    ui.slip.innerHTML = COPY.slip[partOfDay(light.t)] || ''; ui.slip.hidden = false; ui.act.setAttribute('aria-expanded', 'true');
  });
  ui.slip.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.at) { ui.slip.querySelector('.hd-slip-say').textContent = COPY.booked(b.dataset.at); for (const o of ui.slip.querySelectorAll('[data-at]')) o.setAttribute('aria-pressed', String(o === b)); }
    else { closeSlip(); ui.act.focus(); }
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ui.slip.hidden) { closeSlip(); ui.act.focus(); } });

  /* ----- life on the page ----- */

  function still(why) {                                  // no WebGL: a picture of the same scene
    el.classList.add('is-still'); el.dataset.why = why; const night = home() === DRINK_AT;
    light.t = light.aim = night ? DRINK_AT : BREAD_AT;
    ui.stage.style.backgroundImage = `url(${new URL(night ? './stills/night.webp' : './stills/day.webp', import.meta.url)})`;
    const c = coloursAt(light.t); paint(c); talk();
  }
  function paint(c) {
    // Buttons keep their own colour, so they stay easy to read when the table goes dim.
    const eve = smooth(15.5, 18, light.t); el.style.setProperty('--front', css(c[3])); el.style.setProperty('--paper', css([1, mix(.69, .33, eve), mix(.10, .045, eve)]));
    el.style.setProperty('--ink', light.t < 16.95 ? '#141a63' : '#ffe9cf');
  }
  function open() {
    if (view || gone || el.classList.contains('is-still')) return;
    try { view = scene(ui.canvas, { calm, words, light }); } catch (err) { console.warn('Halfday: showing a still picture.', err.message); return still('no-webgl'); }
    resize();
    ui.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    ui.canvas.addEventListener('webglcontextrestored', () => (dirty = true));
  }
  function close() { view?.dispose(); view = null; const c = ui.canvas.cloneNode(); ui.canvas.replaceWith(c); ui.canvas = c; }
  function resize() {
    const r = ui.stage.getBoundingClientRect(); if (!r.width) return;
    W = r.width; H = r.height; dirty = true;
    el.style.setProperty('--bar', ui.bar.offsetHeight + 'px');
    view?.fit(W, H, ui.bar.offsetHeight);
  }
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }, { rootMargin: '0px' });
  const soon = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) open(); }, { rootMargin: '80% 0px' });
  seen.observe(el); soon.observe(el);
  const ro = new ResizeObserver(resize); ro.observe(ui.stage); ro.observe(ui.bar);

  let left = 0, clock = 0, slow = 0;
  function frame(time, dt) {
    if (gone || !visible || !view) return;
    if (calm && !dirty && !view.busy()) return;
    dt = Math.min(dt, .1); left += dt; clock += dt;
    for (let i = 0; left >= STEP - 1e-9 && i < 14; i++) { step(STEP); left -= STEP; }
    if (left > STEP) left = 0;
    dirty = false;
    talk();
    const c = coloursAt(light.t); paint(c);
    const at = view.draw(light, c, clock);
    ui.handle.style.transform = `translate(${at.x.toFixed(2)}px,${at.y.toFixed(2)}px)`;
    ui.handle.style.setProperty('--r', at.r.toFixed(1) + 'px'); ui.handle.classList.toggle('is-left', at.left && !at.below); ui.handle.classList.toggle('is-below', at.below);
    if (!window.__manual) {                              // if frames run long, soften the picture, never the physics
      slow = mix(slow, dt, .05); if (slow > 1 / 42 && clock > 2) { if (view.coarser()) { slow = 1 / 60; } }
    }
  }

  ui.a.value = words[0]; ui.b.value = words[1]; calmLegend(); say('line', ui.line, COPY.sub); talk(); paint(coloursAt(light.t));
  open();
  return {
    resize, frame,
    api: {
      carve, go: (part, dur) => { touched(); go(part === 'night' ? DRINK_AT : part === 'day' ? BREAD_AT : part, dur); },
      set: (t) => { plan = []; Object.assign(light, { t, aim: t, to: t, from: t, v: 0, dur: 0 }); dirty = true; },
      tick: (s) => { for (let i = 0; i < s / STEP; i++) step(STEP); clock += s; },   // run the physics without drawing
      rest: () => view?.rest(), state: () => ({ t: light.t, words: [...words], part: partOfDay(light.t), busy: !!view?.busy(), visible, near }),
      read: () => view?.read(), dispose: () => { gone = true; seen.disconnect(); soon.disconnect(); ro.disconnect(); view?.dispose(); view = null; }, sleep: close, wake: open,
    },
  };
}

/* ---------- the scene ---------- */

function scene(canvas, { calm, words, light }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  if (!gl.capabilities.isWebGL2) throw new Error('WebGL 2 is missing');
  gl.getContext().getExtension('EXT_color_buffer_float') || gl.getContext().getExtension('EXT_color_buffer_half_float');
  gl.getContext().getExtension('OES_texture_float_linear');
  gl.autoClear = false;
  let dpr = Math.min(window.devicePixelRatio || 1, 2), W = 1, H = 1;
  const small = Math.min(screen.width, screen.height) < 600;
  const mapW = small ? 2048 : 4096, mapH = mapW / 2;
  const map = new THREE.WebGLRenderTarget(mapW, mapH, { format: THREE.RGFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true });

  const world = new THREE.Scene(), shade = new THREE.Scene(), cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = true;
  const V2 = () => ({ value: new THREE.Vector2() }), V3 = () => ({ value: new THREE.Vector3() }), V4 = () => ({ value: new THREE.Vector4() });
  const u = {
    uMap: { value: map.texture }, uBox: V4(), uMapPx: { value: new THREE.Vector2(mapW, mapH) }, uSoft: { value: .008 }, uLight: V2(), uShape: { value: new THREE.Vector3(K, M, 1) },
    uPlaster: { value: plaster() }, uNear: V3(), uFar: V3(), uShade: V3(), uBand: V3(), uCoral: V3(), uSun: V3(), uSky: V3(), uBounce: V3(), uRim: V3(),
    uPool: V2(), uPoolR: { value: 4 }, uNight: { value: 0 }, uMoth: V4(), uFlap: { value: 0 }, uEdge: { value: 0 }, uTopY: { value: 0 }, uGroup: V2(),
  };
  const mat = (vertexShader, fragmentShader, extra = {}, opt = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...u, ...extra }, ...opt });
  const add = (to, geo, m, order = 0) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; to?.add(o); return o; };
  const rnd = random(7);

  /* table: a slab with a rounded front edge. The words sit on its front face, which the light never reaches. */
  const slab = (() => {
    const R = .075, prof = [[-18, 0, 1, 0]]; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; prof.push([-R + R * Math.sin(a), -R + R * Math.cos(a), Math.cos(a), Math.sin(a)]); } prof.push([0, -30, 0, 1]);
    const p = [], n = [], ix = []; prof.forEach(([z, y, ny, nz], i) => { for (const x of [-16, 16]) { p.push(x, y, z); n.push(0, ny, nz); } if (i) { const o = i * 2; ix.push(o - 2, o, o - 1, o, o + 1, o - 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
  })();
  const slabZ = { value: 0 };
  const table = add(world, slab, mat(S.tableVert.replace('vP=position;', 'vP=position+vec3(0.,0.,uSlabZ);').replace('vec4(position,1.)', 'vec4(vP,1.)').replace('void main', 'uniform float uSlabZ; void main'), S.tableFrag, { uSlabZ: slabZ }), 0);

  /* wire, sun, halo */
  const wireGeo = new THREE.BufferGeometry(), WN = 72;
  { const ix = [], s = []; for (let i = 0; i <= WN; i++) { s.push(-1, 1); if (i) { const o = i * 2; ix.push(o - 2, o - 1, o, o - 1, o + 1, o); } } wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((WN + 1) * 6), 3)); wireGeo.setAttribute('side', new THREE.Float32BufferAttribute(s, 1)); wireGeo.setIndex(ix); }
  const wire = add(world, wireGeo, mat(S.wireVert, S.wireFrag, { uInk: V4() }, { blending: THREE.CustomBlending, depthTest: false, depthWrite: false }), 1);
  const disc = new THREE.PlaneGeometry(2, 2);
  const sunMat = mat(S.skyVert, S.sunFrag, { uAt: V4(), uDisc: V3(), uHalo: V3(), uR: { value: .12 }, uGlow: { value: 1 }, uShow: { value: 1 } }, { blending: THREE.CustomBlending, depthTest: false, depthWrite: false });
  add(world, disc, sunMat, 2);

  /* lamp: a pleated paper shade that waits on the wire all day */
  const lamp = new THREE.Group(); world.add(lamp);
  const lampU = { uOn: { value: 0 } };
  { const A = 160, B = 10, p = [], n = [], uv = [], ix = [];
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const v = j / B, a = i / A * Math.PI * 2, r = mix(1, .46, Math.pow(v, .92)) * (1 + .009 * Math.cos(a * 36)), s = .30 * Math.sin(a * 36);
      p.push(Math.cos(a) * r, v * .92, Math.sin(a) * r); const nx = Math.cos(a) + Math.sin(a) * s, nz = Math.sin(a) - Math.cos(a) * s; n.push(nx, .5, nz); uv.push(i / A, v);
      if (j && i) { const o = j * (A + 1) + i, q = o - A - 1; ix.push(q - 1, o - 1, q, q, o - 1, o); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = add(lamp, g, mat(S.lampVert, S.lampFrag, lampU, { side: THREE.DoubleSide }), 3); m.name = 'shade'; }
  const cordU = { uTint: V3(), uDark: V3(), uSide: { value: 0 } }, cordMat = mat(S.cordVert, S.cordFrag, cordU);
  const tube = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true); tube.translate(0, .5, 0);
  const lampCord = add(lamp, tube, cordMat, 3); lampCord.scale.set(.028, 40, .028); lampCord.position.y = .8;
  const capU = { uTint: V3(), uDark: V3(), uSide: { value: .6 } };
  const cap = add(lamp, new THREE.CylinderGeometry(.1, .15, .24, 20), mat(S.cordVert, S.brassFrag, capU), 3); cap.position.y = .86;

  /* moth */
  const mothU = { uShow: { value: 0 } };
  const mothGeo = (() => { const g = new THREE.BufferGeometry(), p = [], uv = [];
    const fan = (pts, s) => { for (let i = 1; i + 1 < pts.length; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { p.push(q[0] * s, 0, q[1]); uv.push(q[0], Math.hypot(...q)); } };
    for (const s of [-1, 1]) { fan([[0, .05], [.25, -.5], [.72, -.72], [.95, -.5], [.8, -.12], [.4, .08]], s); fan([[0, .05], [.4, .08], [.62, .32], [.5, .62], [.22, .55]], s); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g; })();
  const moth = add(world, mothGeo, mat(S.mothVert, S.mothFrag, mothU, { side: THREE.DoubleSide, transparent: true }), 5);

  /* crumbs and chips: one shape, many sizes */
  const chipGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, seen = {}; const r = random(3);
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); const f = seen[k] ??= .62 + r() * .6; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * .72, p.getZ(i) * f); }
    g.computeVertexNormals(); return g; })();
  const CR = 46, CH = 230, chips = [];
  const chipMesh = new THREE.InstancedMesh(chipGeo, mat(S.chipVert, S.chipFrag), CR + CH), chipShade = new THREE.InstancedMesh(chipGeo, mat(S.chipShadowVert, S.chipShadowFrag, { uFront: slabZ }), CR + CH);
  chipMesh.frustumCulled = chipShade.frustumCulled = false; chipMesh.renderOrder = 4; chipShade.renderOrder = .5; world.add(chipShade); world.add(chipMesh);
  chipShade.instanceMatrix = chipMesh.instanceMatrix;
  const tint = new Float32Array((CR + CH) * 3); chipGeo.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
  const crust = lin('#B8672A'), crumb = lin('#F3C98A'), coral = lin('#F4674A'), coralIn = lin('#FF9C82');
  for (let i = 0; i < CR + CH; i++) { const c = i < CR ? (rnd() < .4 ? crust : crumb) : (rnd() < .5 ? coral : coralIn), f = .8 + rnd() * .35; tint.set(c.map((v) => v * f), i * 3); chips.push({ on: i < CR, size: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: rnd() * 6, ry: rnd() * 6, rz: rnd() * 6, w: 0, age: 0 }); }

  /* blocks */
  const knotGeo = new THREE.SphereGeometry(1, 16, 10), knotMat = mat(S.cordVert, S.brassFrag, capU);
  const sdfTex = new Map();
  const mapOf = (c) => { if (!sdfTex.has(c)) { const s = sdfOf(c), h = new Uint16Array(s.data.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(s.data[i]); const t = new THREE.DataTexture(h, SDF, SDF, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; sdfTex.set(c, t); } return sdfTex.get(c); };
  let L = 1, set = null, old = null, cutAt = 0, cutting = false, viewNow = null, viewTo = null, seedUp = 1, making = null;

  function* build(a, b) {
    const lay = layout(a, b, { k: K, lift: plan(a, b).lift }), blocks = [], shape = { uH0: { value: lay.h0 }, uCut: V2() };
    for (let i = 0; i < lay.n; i++) {
      const A = lay.A[i], B = lay.B[i], s = yield* carving(a[i], b[i], A, B, i + 1), g = new THREE.BufferGeometry();
      g.setAttribute('cut', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('lie', new THREE.BufferAttribute(s.nor, 3)); g.setIndex(new THREE.BufferAttribute(s.idx, 1));
      g.setAttribute('position', g.attributes.cut);
      yield* mapping(a[i]); yield* mapping(b[i]);
      const uSway = { value: new THREE.Matrix4() };
      const own = { ...shape, uSway, uA: { value: mapOf(a[i]) }, uB: { value: mapOf(b[i]) }, uGa: { value: new THREE.Vector4(A.x0, A.sx, sdfOf(a[i]).width, i * 1.37) }, uGb: { value: new THREE.Vector4(B.x0, B.sx, sdfOf(b[i]).width, i) } };
      const mesh = add(null, g, mat(S.blockVert, S.blockFrag, own, { side: THREE.DoubleSide }), 4), cast = add(null, g, mat(S.shadowVert, S.shadowFrag, own, { side: THREE.DoubleSide }));
      const cord = add(null, tube, cordMat, 4), knot = add(null, knotGeo, knotMat, 4);
      blocks.push({ mesh, cast, cord, knot, eye: s.eye, uSway, uc: A.x0 + A.w / 2, vc: B.x0 + B.w / 2, hu: A.w / 2, hv: B.w / 2, ax: 0, az: 0, yaw: 0, vax: 0, vaz: 0, vy: 0, ph: rnd() * 6.28, ph2: rnd() * 6.28, seed: seedUp++ });
      yield true;                                      // one block done
    }
    return { lay, blocks, shape, a, b };
  }
  const hang = (s) => { for (const b of s.blocks) { world.add(b.mesh, b.cord, b.knot); shade.add(b.cast); } return s; };
  function drop(s) { for (const b of s.blocks) { b.mesh.geometry.dispose(); b.mesh.material.dispose(); b.cast.material.dispose(); world.remove(b.mesh, b.cord, b.knot); shade.remove(b.cast); } }
  const place = (s, c, y) => { const h = (c[0] - c[1]) / (2 * K) + s.lay.h0; return [(c[0] + c[1]) / 2, h, L * (.5 - y) - M * h]; };

  function carve(a, b) {
    if (calm) { drop(set); set = hang(finish(build(a, b))); viewTo = aim(); viewNow = { ...viewTo }; return; }
    making = build(a, b);                              // a few milliseconds per frame, so the page never stalls
  }
  function start(next) {
    if (old) drop(old);
    old = set; set = hang(next); cutAt = 1.08; cutting = true;
    set.blocks.forEach((q, i) => { const o = old.blocks[Math.min(i, old.blocks.length - 1)]; Object.assign(q, { ax: o.ax, az: o.az, yaw: o.yaw * .5, ph: o.ph, ph2: o.ph2 }); });
    set.shape.uCut.value.set(cutAt, 1); old.shape.uCut.value.set(cutAt, -1); viewTo = aim();
  }

  let nextChip = CR, chipDebt = 0;
  function spawn(y) {
    const s = old || set, b = s.blocks[Math.floor(rnd() * s.blocks.length)], c = chips[nextChip]; nextChip = CR + (nextChip - CR + 1) % CH;
    const p = place(s, [b.uc + (rnd() * 2 - 1) * b.hu * .8, b.vc + (rnd() * 2 - 1) * b.hv * .8], y);
    Object.assign(c, { on: true, x: p[0], y: p[1], z: p[2] + .03, vx: (rnd() - .5) * 1.1, vy: rnd() * .8, vz: .25 + rnd() * .9, size: .010 + Math.pow(rnd(), 3) * .036, w: 6 + rnd() * 14, age: 0 });
  }

  /* ----- physics, 120 steps a second ----- */

  let T = 0;
  function step(h) {
    T += h;
    for (const s of [set, old]) if (s) for (const b of s.blocks) {
      if (calm) break;
      // A long pendulum with a slow twist, plus air that never quite stops.
      const air = .036;
      b.vax += (-22 * (b.ax - air * .055 * Math.sin(T * 1.13 + b.ph)) - 3.3 * b.vax) * h; b.ax += b.vax * h;
      b.vaz += (-24 * (b.az - air * .05 * Math.sin(T * .91 + b.ph2)) - 3.3 * b.vaz) * h; b.az += b.vaz * h;
      b.vy += (-15 * (b.yaw - .008 * Math.sin(T * .7 + b.ph2)) - 3.4 * b.vy) * h; b.yaw += b.vy * h;
    }
    if (cutting) {
      cutAt -= h * 1.24;                                // under a second, top to bottom
      set.shape.uCut.value.x = old.shape.uCut.value.x = cutAt;
      if (cutAt < 1 && cutAt > 0) { chipDebt += h * 180; while (chipDebt > 1) { chipDebt--; spawn(cutAt); } }
      for (const b of set.blocks) { b.vax += (rnd() - .5) * .022; b.vy += (rnd() - .5) * .10; }
      if (cutAt < -.07) { cutting = false; drop(old); old = null; set.shape.uCut.value.y = 0; }
    }
    const front = slabZ.value;
    for (let i = CR; i < chips.length; i++) { const c = chips[i]; if (!c.on) continue; c.age += h; c.vy -= 9.8 * h; c.x += c.vx * h; c.y += c.vy * h; c.z += c.vz * h;
      const r = c.size * .6;
      if (c.y < r && c.z < front) { c.y = r; if (c.vy < -.5) { c.vy *= -.28; c.vx *= .6; c.vz *= .6; c.w *= .5; } else { c.vy = 0; const f = Math.exp(-7 * h); c.vx *= f; c.vz *= f; c.w *= f; } }
      if (Math.abs(c.w) > .02) { c.rx += c.w * h; c.rz += c.w * .7 * h; }
      if (c.y < -4 || c.age > 4.7) c.on = false; }
    if (viewNow && viewTo) { const f = 1 - Math.exp(-3.4 * h); for (const k in viewTo) viewNow[k] += (viewTo[k] - viewNow[k]) * f; }
  }

  /* ----- framing ----- */

  let bar = 100, tall = 0;
  const C = Math.cos(PITCH), N = Math.sin(PITCH), DIST = 90;
  const seenAt = (x, y, z) => { const d = DIST - (y * N + z * C); return [x / d, (y * C - z * N) / d]; };   // tangent space
  // Picks the letter height, the scale and the slab edge so the word is as wide as the screen allows.
  function plan(a, b) {
    const top = arcY(.5) + lampR() * .55, room = H - bar - top, f = C + N * M;
    for (let i = Math.round(mix(28, 21, tall)); ; i--) {
      const l = .9 + i * .05, lift = clamp((l * N + .03) / f, .55, 2.9), la = layout(a, b, { k: K, lift });
      const wide = la.width + K * la.h0 * mix(1, .8, tall) + .5, hi = Math.max(...la.A.map((p, i) => (p.x0 + p.w - la.B[i].x0) / (2 * K))) + la.h0;
      const ppt = W / wide * DIST, e = seenAt(0, 0, l / 2 + .2), t = seenAt(0, hi, -l * .32 - M * hi), need = (t[1] - e[1]) * ppt;
      if (need <= room || !i) return { l, lift, ppt: need <= room ? ppt : ppt * room / need, slack: Math.max(0, room - need) };
    }
  }
  function aim() {
    const p = plan(set.a, set.b), z = p.l / 2 + .2 + p.slack * mix(.5, .4, tall) / p.ppt * DIST / N;
    return { ppt: p.ppt, edge: seenAt(0, 0, z)[1], z, L: p.l, shift: K * set.lay.h0, width: set.lay.width };
  }
  const arcY = (s) => { const k = (s - .5) / .445; return H * (small ? .062 : .06) + 10 + k * k * Math.min(H * .085, W * .11); };
  const lampR = () => clamp(Math.min(W, H * 1.5) * .054, 32, 78), sunR = () => clamp(Math.min(W, H * 1.5) * .025, 18, 40);

  function fit(w, h, barH) {
    W = w; H = h; bar = barH; tall = 1 - smooth(.85, 1.55, W / H); K = mix(WIDE[0], TALL[0], tall); M = mix(WIDE[1], TALL[1], tall); u.uShape.value.set(K, M, L); gl.setPixelRatio(dpr); gl.setSize(W, H, false);
    if (!set) {
      set = hang(finish(build(...words)));
      if (!calm) { const r = random(19); for (const b of set.blocks) { b.ax = (r() - .5) * .10; b.az = (r() - .5) * .09; b.yaw = (r() - .5) * .9; b.vax = (r() - .5) * .2; } }
    }
    for (const s of [set, old]) if (s) s.shape.uH0.value = s.lay.h0 = layout(s.a, s.b, { k: K, lift: plan(s.a, s.b).lift }).h0;
    viewTo = aim(); viewNow = { ...viewTo }; L = viewNow.L; u.uShape.value.z = L;
    const pa = wireGeo.attributes.position, wpx = 2.2 * (small ? .8 : 1);
    for (let i = 0; i <= WN; i++) { const s = mix(-.02, 1.02, i / WN), x = s * W, y = arcY(s); for (const k of [0, 1]) pa.setXYZ(i * 2 + k, x / W * 2 - 1, 1 - (y + (k ? wpx : -wpx)) / H * 2, 0); } pa.needsUpdate = true;
    // crumbs: a handful behind the words and along the front edge, never inside a letter
    const r = random(23), half = set.lay.width / 2, back = -L * .56;
    for (let i = 0; i < CR; i++) { const left = r() < .5, c = chips[i], g = r() * r();
      if (i % 6 === 0) { c.x = (r() - .5) * half * 3; c.z = L / 2 + .035 + r() * .07; c.size = .007 + r() * .008; }
      else { c.x = (left ? -half - .25 : half + .45) + (r() - .5) * mix(.5, 2.2, g); c.z = back - .08 - g * 1.1 - r() * .3; c.size = .008 + Math.pow(r(), 3) * .034; }
      c.y = c.size * .4; }
  }

  /* ----- draw ----- */

  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v = new THREE.Vector3(), w = new THREE.Vector3(), P = new THREE.Vector3(), sc = new THREE.Vector3();
  const vec = (un, c) => un.value.set(c[0], c[1], c[2]);
  function sway(s) {
    const px1 = viewNow.ppt / DIST;                      // pixels per unit
    for (const b of s.blocks) {
      const c = place(s, [b.uc, b.vc], .5), m = b.uSway.value; P.set(c[0], c[1] + 4.6, c[2]);
      eu.set(b.az, b.yaw, b.ax, 'XZY'); m.makeRotationFromEuler(eu); v.copy(P).applyMatrix4(m); m.setPosition(P.x - v.x, P.y - v.y, P.z - v.z);
      b.at = c;
      const cutOff = s === old ? smooth(.72, .42, cutAt) * 9 : cutting ? smooth(1.08, .66, cutAt) * -9 + 9 : 0  /* new strings land before the old ones let go */;
      const e = place(s, [b.eye.u, b.eye.v], b.eye.y); v.set(e[0], e[1] - .02, e[2]).applyMatrix4(m); P.applyMatrix4(m);
      b.knot.position.copy(v); b.knot.scale.setScalar(Math.max(.036, 2.2 / px1)); b.cord.position.copy(v); b.cord.position.y += cutOff; b.knot.position.y += cutOff + .01;
      w.copy(P).sub(v).normalize(); b.cord.quaternion.setFromUnitVectors(sc.set(0, 1, 0), w); const cr = Math.max(.0105, .75 / px1); b.cord.scale.set(cr, 14, cr);
    }
  }
  function draw(light, c, clock) {
    if (making) {                                        // live: 8 ms of work, then draw. Filmed: one block per frame, so every take is the same
      const until = performance.now() + 8; let r;
      do r = making.next(); while (!r.done && !(window.__manual ? r.value : performance.now() > until));
      if (r.done) { making = null; start(r.value); }
    }
    L = u.uShape.value.z = viewNow.L;
    const t = light.t, lx = leanX(t) * K, lz = leanZ(t) + M - WIDE[1], night = smooth(16.9, 18.6, t);
    u.uLight.value.set(lx, lz); u.uNight.value = night; u.uSoft.value = mix(.0062, .0072, night) + .012 * (1 - smooth(6, 8, t)) + .040 * smooth(12.6, 16.4, t) * (1 - smooth(17, 19, t));
    [u.uNear, u.uFar, u.uShade, u.uBand, u.uCoral, u.uSun, u.uSky, u.uBounce, u.uRim].forEach((n, i) => vec(n, c[i]));
    for (const s of [set, old]) if (s) sway(s);

    // chips
    let live = 0;
    for (let i = 0; i < chips.length; i++) { const k = chips[i]; const f = k.on ? (i < CR ? 1 : 1 - smooth(3.4, 4.6, k.age)) : 0; if (f) live = i + 1; eu.set(k.rx, k.ry, k.rz); q.setFromEuler(eu); mx.compose(v.set(k.x, k.y, k.z), q, sc.setScalar(k.size * f)); chipMesh.setMatrixAt(i, mx); }
    chipMesh.instanceMatrix.needsUpdate = true; chipMesh.count = chipShade.count = live;

    // shadow map box: exactly what the blocks can reach
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const s of [set, old]) if (s) for (const b of s.blocks) for (const du of [-b.hu, b.hu]) for (const dv of [-b.hv, b.hv]) for (const y of [0, 1]) { const p = place(s, [b.uc + du, b.vc + dv], y); v.set(...p).applyMatrix4(b.uSway.value); const x = v.x + lx * v.y, z = v.z + lz * v.y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const e = .16; x0 -= e; x1 += e; z0 -= e; z1 += e; u.uBox.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
    const blind = window.__blind;                       // a filming script can skip the picture and keep the motion
    if (!blind) { gl.setRenderTarget(map); gl.setClearColor(0, 0); gl.clear(); gl.render(shade, cam); gl.setRenderTarget(null); }

    // camera: leans a little after the word, so both words sit in the middle
    const follow = clamp(lx / K, -1, 1) * mix(.52, .6, tall) * viewNow.shift; vn(follow);
    slabZ.value = viewNow.z; u.uEdge.value = viewNow.z;

    // light on its wire
    const s = wireX(t), px = s * W, py = arcY(s), inLamp = smooth(16.62, 17, t), sr = sunR(), lr = lampR();
    const sink = smooth(11, 14.6, t), low = 1 - smooth(6, 8, t), R = mix(sr, lr * .3, inLamp), reach = mix(R * 6.4, lr * 6.5, night);
    sunMat.uniforms.uAt.value.set(px / W * 2 - 1, 1 - (py - inLamp * lr * .12) / H * 2, reach / W * 2, reach / H * 2); sunMat.uniforms.uR.value = R / reach;
    vec(sunMat.uniforms.uDisc, [1, mix(mix(.98, .27, sink), .24, low), mix(mix(.84, .05, sink), .07, low)]); vec(sunMat.uniforms.uHalo, night > .01 ? [1, mix(.6, .56, night), mix(.3, .16, night)] : [1, mix(.93, .5, Math.max(sink, low)), mix(.62, .2, Math.max(sink, low))]);
    sunMat.uniforms.uGlow.value = mix(mix(1, .5, sink), .95, night); sunMat.uniforms.uShow.value = 1 - smooth(16.9, 17.3, t);
    const ink = light.t < 16.95 ? [.018, .022, .125] : [1, .74, .5]; wire.material.uniforms.uInk.value.set(...ink.map((x) => Math.pow(x, 1 / 2.2)), mix(.62, .34, night));

    const ls = wireX(Math.max(17, t)), lpx = ls * W, lpy = arcY(ls);
    // back from the screen to a point behind the blocks
    const X = (lpx - W / 2) / viewNow.ppt, Y = (H - lpy - bar) / viewNow.ppt + viewNow.edge, z = -2.7;
    const solveY = (Y * (DIST - z * C) + z * N) / (C + Y * N), depth = DIST - (solveY * N + z * C);
    lamp.position.set(X * depth + follow, solveY, z); const ws = lr / viewNow.ppt * depth; lamp.scale.setScalar(ws); lamp.position.y -= ws * .42; lampU.uOn.value = smooth(16.9, 17.9, t);
    vec(cordU.uTint, night > .5 ? [.42, .20, .10] : [.16, .10, .20]); vec(cordU.uDark, night > .5 ? [.03, .008, .02] : [.03, .02, .10]); vec(capU.uTint, [mix(.95, .8, night), mix(.62, .42, night), mix(.22, .12, night)]); vec(capU.uDark, [mix(.25, .10, night), mix(.10, .03, night), .03]);

    u.uPool.value.set(mix(-.5, follow * 1.15 + .9 * night, night), mix(-1, -.15, night)); u.uPoolR.value = mix(5.2, viewNow.width * mix(.74, .95, tall), night);

    // moth: circles the lamp, and its shadow crosses the word now and then
    const m = clock * 1.35, on = calm ? 0 : smooth(18.4, 19.4, t), wob = Math.sin(m * 2.7) * .22;
    const mr = ws * (1.7 + .35 * Math.sin(m * .61)); moth.position.set(lamp.position.x + Math.cos(m) * mr, lamp.position.y + ws * (.3 + .4 * Math.sin(m * 1.7)), lamp.position.z + Math.sin(m) * mr * .8 + ws * .5); moth.rotation.set(.3, -m + wob, .3 * Math.sin(m * 3.1)); moth.scale.setScalar(ws * .24); moth.visible = on > .01; mothU.uShow.value = on;
    const flap = .5 + .5 * Math.sin(clock * 27 + Math.sin(clock * 3)); u.uFlap.value = flap;
    const g = clock * .42; u.uMoth.value.set(follow * 1.9 + Math.sin(g) * viewNow.width * .62, -.05 * L + Math.sin(g * 2.3) * L * .75, g * 1.3 + Math.cos(g * 2.1) * .8, on * .62);

    if (!blind) { gl.setClearColor(0, 1); gl.clear(); gl.render(world, cam); }
    return { x: px, y: py, r: mix(sr, lr * .92, inLamp), left: px + R + 130 > W || (t > 12.6 && t < 16.8), below: W < 600 };
  }
  function vn(follow) {
    cam.position.set(follow, DIST * N, DIST * C); cam.up.set(0, 1, 0); cam.lookAt(follow, 0, 0); cam.updateMatrixWorld();
    const p = viewNow.ppt, nr = 70, fr = 140, e = cam.projectionMatrix.elements; e.fill(0);
    e[0] = 2 * p / W; e[5] = 2 * p / H; e[9] = -(2 * (bar - viewNow.edge * p) / H - 1); e[10] = -(fr + nr) / (fr - nr); e[11] = -1; e[14] = -2 * fr * nr / (fr - nr);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  return {
    fit, step, draw, carve,
    spacing: (a, b) => layout(a, b, { k: K, lift: plan(a, b).lift }),
    busy: () => cutting || !!making,
    rest() { for (const b of set.blocks) b.ax = b.az = b.yaw = b.vax = b.vaz = b.vy = 0; },
    coarser() { if (dpr <= .8) return false; dpr = Math.max(.75, dpr * .82); gl.setPixelRatio(dpr); gl.setSize(W, H, false); return true; },
    // A pointer passing by moves the air: the closer and faster, the bigger the swing.
    draught(x, y, vx, vy) {
      if (calm) return;
      for (const b of set.blocks) if (b.at) { v.set(...b.at).project(cam); const dx = x - (v.x * .5 + .5) * W, dy = y - (.5 - v.y * .5) * H, r = Math.max(70, W * .085), f = Math.exp(-(dx * dx + dy * dy) / (r * r)); if (f < .01) continue; const s = clamp(Math.hypot(vx, vy), 0, 3) || 0;
        b.vax += clamp(vx, -3, 3) * f * .014; b.vaz -= clamp(vy, -3, 3) * f * .010; b.vy += s * f * .05 * Math.sign(dy || 1) * Math.sign(vx || 1); }
    },
    // For tests: what the shadow map holds, in table units.
    read() { const px = new Uint16Array(mapW * mapH * 2); gl.readRenderTargetPixels(map, 0, 0, mapW, mapH, px); const bx = u.uBox.value; return { px, w: mapW, h: mapH, box: [bx.x, bx.y, bx.z, bx.w], lay: { A: set.lay.A, B: set.lay.B, h0: set.lay.h0 }, L, K, M, light: [u.uLight.value.x, u.uLight.value.y] }; },
    dispose() { for (const s of [set, old]) if (s) drop(s); world.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); map.dispose(); u.uPlaster.value.dispose(); sdfTex.forEach((t) => t.dispose()); gl.dispose(); gl.forceContextLoss(); },
  };
}
