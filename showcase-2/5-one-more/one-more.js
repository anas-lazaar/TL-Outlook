// One More: a footer that never ends.
import { makeView, camera } from './view.js';
import { COPY } from './copy.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, ROUND = 30, FALL = 4.6;
// Where each part of the sentence starts: as soon as its world is the thing you look at.
const T = camera.total, EARLY = [.35, .7, .7, .7, .7, 1.2], START = EARLY.map((e, i) => camera.cum[i] - e);
const clauseAt = (z) => { const lap = Math.floor((z - START[0]) / T), u = z - lap * T; let i = 5; while (i > 0 && u < START[i]) i--; const a = START[i], b = i < 5 ? START[i + 1] : START[0] + T; return { n: lap * 6 + i, u: (u - a), len: b - a }; };

const GREY = 'rgb(106 106 118)', shade = (k) => `rgb(${[106, 106, 118].map((g, i) => Math.round(g + ([27, 42, 87][i] - g) * k)).join(' ')})`;

export function mount(el, options = {}) {
  // flat: this browser cannot draw, so it gets pictures
  const flat = !document.createElement('canvas').getContext?.('2d'), calm = flat || (options.calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches); el.classList.add('om'); el.innerHTML = '';
  const $ = (tag, cls, parent, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent.append(e); return e; };
  let z = .08, v = 0, clock = 0, W = 0, H = 0, visible = false, dirty = true, gone = false, ready = false, hold = null, drag = null, key = 0, space = false, looks = {}, sleepy = 0, shown = null, slow = 0, low = 0, talking = false, note = '', noteFor = 0, minute = '', far = 0;
  const ui = {}; ui.label = $('div', 'om-label', el); ui.pic = $('div', 'om-pic', el); const canvas = calm ? null : $('canvas', '', ui.pic); if (canvas) canvas.setAttribute('aria-hidden', 'true');
  ui.pad = $('div', 'om-pad', ui.pic); if (!calm) { ui.pad.tabIndex = 0; ui.pad.setAttribute('role', 'application'); ui.pad.setAttribute('aria-label', COPY.picture); } ui.cat = $('button', 'om-cat', ui.pic); ui.cat.type = 'button'; ui.cat.setAttribute('aria-label', COPY.cat); ui.cat.hidden = true;
  ui.plate = $('div', 'om-plate', ui.label); const h1 = $('h1', '', ui.plate); COPY.heading.forEach((t, i) => $('span', '', h1, t + (i ? '' : ' '))); $('p', '', ui.plate, COPY.sub); ui.hear = $('button', 'om-hear', ui.plate, COPY.hear); ui.hear.type = 'button'; ui.hour = $('p', 'om-hour', ui.plate); ui.hour.setAttribute('aria-live', 'polite');
  ui.foot = $('div', 'om-foot', el); ui.story = $('div', 'om-story', ui.foot); ui.story.setAttribute('aria-hidden', 'true'); ui.line = $('div', 'om-line', ui.story); ui.parts = calm ? [] : [0, 1, 2, 3].map(() => $('span', '', ui.line)); const whole = $('p', 'om-hide', ui.foot, [0, 1, 2, 3, 4, 5].map(COPY.clause).join(' ') + ' and so on.'); void whole;
  ui.nav = $('nav', 'om-nav', ui.foot); ui.nav.setAttribute('aria-label', COPY.nav); for (const t of COPY.links) { const a = $('a', '', ui.nav, t); a.href = '#' + t.toLowerCase().replace(' ', '-'); a.addEventListener('click', (e) => { e.preventDefault(); say(COPY.nowhere); }); } const top = $('a', '', ui.nav, COPY.top); top.href = '#'; top.addEventListener('click', (e) => { e.preventDefault(); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); }); ui.small = $('p', 'om-small', ui.nav, COPY.small); if (!calm) ui.hint = $('p', 'om-hint', ui.pic, COPY.hint);
  let view = null;

  /* ---------- words ---------- */
  const rounds = () => Math.floor((far + 1e-9) / T);
  function say(t) { note = t; noteFor = 4; status(); }
  function status() { const n = rounds(), t = note || (n >= 2 ? COPY.rounds(n) : COPY.hour(options.now?.() || new Date())); if (ui.hour.textContent !== t) ui.hour.textContent = t; sleepy = n >= 7 ? 1 : 0; }
  function story() {
    const q = clauseAt(z), last = q.n - 1; if (shown !== q.n) { shown = q.n; ui.parts.forEach((s, i) => { s.textContent = COPY.clause(last + i); s.style.color = GREY; }); shape(); }
    // Each part rests in the middle, then makes room for the next.
    const rest = Math.max(q.len - .34, q.len * .6), e = sm((q.u - rest) / (q.len - rest)), a = at[1], b = at[2]; ui.parts[1].style.color = shade(1 - e); ui.parts[2].style.color = shade(e); ui.line.style.transform = stacked ? `translateY(${-(a + (b - a) * e)}px)` : `translateX(${ui.story.clientWidth / 2 - (a + (b - a) * e)}px)`;
  }
  let at = [0, 0, 0, 0], stacked = false; function shape() { stacked = getComputedStyle(ui.line).display === 'block'; at = ui.parts.map((s) => stacked ? s.offsetTop : s.offsetLeft + s.offsetWidth / 2); }

  /* ---------- reading aloud ---------- */
  ui.hear.addEventListener('click', () => { const s = window.speechSynthesis; if (!s || !window.SpeechSynthesisUtterance) { say(COPY.noVoice); return; } if (talking) { talking = false; s.cancel(); ui.hear.textContent = COPY.hear; return; } talking = true; ui.hear.textContent = COPY.stop; const u = new SpeechSynthesisUtterance(Array.from({ length: 12 }, (_, i) => COPY.clause(i)).join(' ').replace(/,$/, '.')); u.lang = 'en-GB'; u.rate = .82; u.onend = u.onerror = () => { talking = false; ui.hear.textContent = COPY.hear; }; s.cancel(); s.speak(u); });

  /* ---------- hold, drag, keys, cat ---------- */
  const where = (e) => { const r = ui.pic.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const catAt = (x, y, slack) => { let best = null; for (const c of view.cats()) if (c.r > 5 && Math.hypot(c.x - x, c.y - y) < c.r + slack) best = c; return best; };
  const meow = (k) => { looks[k] = 3; dirty = true; };
  if (!calm) {
    ui.pad.addEventListener('pointerdown', (e) => { if (e.button || drag) return; const [x, y] = where(e); drag = { id: e.pointerId, x, y, z, t: performance.now(), moved: false, last: x, speed: 0 }; hold = 0; try { ui.pad.setPointerCapture(e.pointerId); } catch {} });
    ui.pad.addEventListener('pointermove', (e) => { const [x, y] = where(e); if (!drag || e.pointerId !== drag.id) { if (e.pointerType === 'mouse') ui.pad.style.cursor = catAt(x, y, 4) ? 'pointer' : ''; return; } if (!drag.moved && Math.abs(x - drag.x) > 8) { drag.moved = true; drag.x = x; drag.z = z; hold = null; el.classList.add('held'); } if (drag.moved) { const to = drag.z - (x - drag.x) / 230; drag.speed = (to - z); z = to; dirty = true; } });
    const up = (e) => { if (!drag || e.pointerId !== drag.id) return; if (!drag.moved && e.type === 'pointerup' && (hold || 0) < .3) { const c = catAt(drag.x, drag.y, e.pointerType === 'touch' ? 16 : 5); if (c) meow(c.k); } if (drag.moved) v = clamp(drag.speed * 30, -2.4, 2.4); drag = null; hold = null; el.classList.remove('held'); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) ui.pad.addEventListener(t, up);
    ui.pad.addEventListener('contextmenu', (e) => e.preventDefault());
    ui.pad.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { key = e.key === 'ArrowLeft' ? -1 : 1; e.preventDefault(); } if (e.key === ' ') { space = true; e.preventDefault(); } }); ui.pad.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) key = 0; if (e.key === ' ') space = false; }); ui.pad.addEventListener('blur', () => { key = 0; space = false; });
    ui.cat.addEventListener('click', () => { if (catNow) meow(catNow.k); });
  }
  let catNow = null;
  function followCat() { const L = ui.label.getBoundingClientRect(), r = ui.pic.getBoundingClientRect(), under = (c) => c.x + r.left < L.right && c.y + r.top < L.bottom && c.x + r.left > L.left && c.y + r.top > L.top; catNow = null; for (const c of view.cats()) if (c.r > 13 && c.x > 10 && c.x < W - 10 && c.y > 10 && c.y < H - 10 && !under(c)) { catNow = c; break; } ui.cat.hidden = !catNow && document.activeElement !== ui.cat; if (catNow) { const s = Math.min(Math.max(44, catNow.r * 2), H * .8); ui.cat.style.cssText = `width:${s}px;height:${s}px;transform:translate(${catNow.x - s / 2}px,${catNow.y - s / 2}px)`; } }

  /* ---------- the page's clock ---------- */
  function step(dt) {
    clock += dt; const calmly = T / ROUND; let want = calmly; if (hold !== null) { hold += dt; if (hold > .18) want = calmly * FALL; } if (space) want = calmly * FALL; if (key) want = key > 0 ? calmly * FALL : -calmly * FALL * 1.1; if (ui.hint && !ui.hint.hidden && (hold > .4 || space || key || drag?.moved)) ui.hint.hidden = true; if (!(drag && drag.moved)) { v += (want - v) * (1 - Math.exp(-dt * (Math.abs(want) > Math.abs(v) ? 5 : 2.4))); z += v * dt; } far = Math.max(far, z); for (const k in looks) { looks[k] -= dt; if (looks[k] <= 0) delete looks[k]; } if (noteFor > 0) { noteFor -= dt; if (noteFor <= 0) note = ''; }
  }
  const mood = (k) => ({ look: looks[k] ? (sleepy ? 0 : 1) : 0, sleep: sleepy && !(looks[k] > 1.4) ? 1 : 0, gaze: Math.sin(Math.PI * 2 * clock / 15 + k * 1.7) > .2 ? .7 : -.7 });
  function draw() { view.draw(z, clock, mood); story(); followCat(); }
  function frame(time, dt) {
    if (gone || !visible || !ready) return; if (calm) { if (dirty) stills(); status(); return; } step(Math.min(dt, .1)); status(); draw(); dirty = false;
    if (!window.__manual && dt < .2) { slow = dt > 1 / 45 ? slow + 1 : Math.max(0, slow - .5); if (slow > 60 && low < 3) { slow = 0; low++; resize(); } }
  }
  function resize() {
    const r = ui.pic.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height)); dirty = true; if (!ready || calm) return; const wide = innerWidth >= 900, k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (W * H))) * Math.pow(.8, low); view.size(W, H, k); view.place(wide ? .62 : .5, wide ? .47 : .5, Math.max(W / 1600, H / 1000)); shown = null; draw(); }
  function stills() { // no movement: six pictures in a row, the sentence under them
    dirty = false; if (flat) { if (!ui.six) { ui.six = $('ol', 'om-six', ui.pic); COPY.six.forEach((t, i) => { const li = $('li', '', ui.six), m = $('img', '', li); m.src = new URL(`stills/world-${i + 1}.jpg`, import.meta.url).href; m.alt = t; $('p', '', li, COPY.clause(i)); }); } return; }
    if (!ui.six) { ui.six = $('ol', 'om-six', ui.pic); ui.pics = [0, 1, 2, 3, 4, 5].map((i) => { const li = $('li', '', ui.six), c = $('canvas', '', li); c.setAttribute('role', 'img'); c.setAttribute('aria-label', COPY.six[i]); $('p', '', li, COPY.clause(i)); return { c, view: makeView(c) }; }); }
    ui.pics.forEach(({ c, view: one }, i) => { const w = c.parentElement.clientWidth, h = Math.round(w * (innerWidth > 1099 ? 1.42 : .9)), k = Math.min(2, devicePixelRatio || 1); c.style.height = h + 'px'; one.size(w, h, k); one.place(.56, .47, Math.max(w / 1600, h / 1000)); one.draw(camera.cum[i] + (i === 5 ? -.05 : .02), 3, () => ({ gaze: .7 })); }); }
  async function start() { await document.fonts.load('600 40px Literata', 'Wish you').catch(() => {}); if (gone) return; ready = true; if (!calm) view = makeView(canvas); resize(); status(); dirty = true; }
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) dirty = true; else if (talking) ui.hear.click(); }, { rootMargin: '15%' }); io.observe(el); const ro = new ResizeObserver(() => resize()); ro.observe(ui.pic); if (calm) el.classList.add('calm'); start();
  return { resize, frame, api: { state: () => ({ ready, z, v, round: rounds(), world: camera.where(z).i, clause: calm ? null : COPY.clause(clauseAt(z).n), clock, looks: { ...looks }, sleepy }), set: (q, t) => { z = q; far = Math.max(far, z); if (t !== undefined) clock = t; note = ''; noteFor = 0; status(); if (view) draw(); }, meow, camera, cats: () => view.cats(), get view() { return view; }, dispose() { gone = true; ready = false; if (talking) speechSynthesis.cancel(); io.disconnect(); ro.disconnect(); el.innerHTML = ''; el.classList.remove('om', 'calm', 'held'); } } };
}
