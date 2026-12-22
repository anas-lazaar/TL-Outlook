// Slip: a lump of clay on a wheel. Shape it with one finger, glaze it, fire it. The page says what you made.
import { Clay, ROWS, SHRINK, nameOf } from './clay.js';
import { makeScene } from './scene.js';
import { COPY } from './copy.js';

const STEP = 1 / 60, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export function mount(el, options = {}) {
  const calm = options.calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches; el.classList.add('sl');
  const clay = new Clay(); let scene = null, starting = false, ready = false, gone = false, visible = false, dirty = true, W = 0, H = 0, left = 0, slow = 0, mode = 'shape', name = '', touched = false, size = null, scale = 1, glaze = 'blue', poured = 0, auto = 0, fire = 0, fired = false, cool = 0, over = 0, hold = null, keyRow = 0, keyWait = 0, press = 0, drag = null, soaked = 0, notice = '', saidAt = 0, lastSay = '';

  const $ = (tag, cls, parent, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent.append(e); return e; }, button = (cls, parent, text, fn) => { const b = $('button', cls, parent, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  el.innerHTML = ''; let canvas = $('canvas', '', el), asleep = false; const pad = $('div', 'sl-pad', el), ui = {}; canvas.setAttribute('aria-hidden', 'true'); pad.tabIndex = 0; pad.setAttribute('role', 'application'); pad.setAttribute('aria-label', COPY.clayLabel);
  ui.text = $('div', 'sl-text', el); ui.h1 = $('h1', '', ui.text, COPY.heading); ui.say = $('p', 'sl-say', ui.text); ui.size = $('p', 'sl-size', ui.text); ui.hint = $('p', 'sl-hint', ui.text); ui.live = $('p', 'sl-hide', el); ui.live.setAttribute('aria-live', 'polite');
  ui.buy = $('div', 'sl-buy', ui.text); ui.book = button('sl-main', ui.buy, '', () => { notice = 'booked'; words(); }); ui.save = button('sl-second', ui.buy, COPY.save, () => save()); ui.again = button('sl-second', ui.buy, COPY.again, () => again());
  ui.rail = $('div', 'sl-rail', el); ui.steps = $('ol', 'sl-steps', ui.rail); ui.steps.setAttribute('aria-label', COPY.stepsLabel); ui.step = {}; for (const [k, t] of Object.entries(COPY.steps)) { const li = $('li', '', ui.steps); ui.step[k] = button('sl-step', li, t, () => go(k)); }
  ui.pots = $('div', 'sl-pots', ui.rail); ui.pots.setAttribute('role', 'group'); ui.pots.setAttribute('aria-label', COPY.glazesLabel); ui.pot = {}; for (const [k, t] of COPY.glazes) { const b = button('sl-pot ' + k, ui.pots, '', () => pickGlaze(k)); $('i', '', b); $('span', '', b, t); ui.pot[k] = b; } ui.pour = button('sl-second', ui.pots, COPY.pour, () => { auto = 3.2; if (calm) { while (auto > 0) glazing(STEP); for (let i = 0; i < 160; i++) clay.flow(STEP); auto = 0; words(); } dirty = true; }); ui.small = $('p', 'sl-small', ui.rail, COPY.small);

  /* ---------- words ---------- */
  const kind = () => clay.fallen ? 'fell' : name || 'mug', ml = () => Math.round(size.capacity);
  function words() {
    if (!size) return; const k = kind(), done = mode === 'done', say = mode === 'kiln' ? COPY.kiln : clay.fallen ? COPY.fell : touched ? COPY.say[k](ml()) : ''; el.dataset.mode = clay.fallen ? 'fell' : mode; el.dataset.name = k;
    ui.h1.classList.toggle('sl-hide', !!say); ui.say.textContent = say; ui.say.hidden = !say; ui.size.textContent = clay.fallen || mode === 'kiln' ? '' : COPY.size(size); ui.size.hidden = !say || !ui.size.textContent;
    ui.hint.textContent = done ? (notice === 'booked' ? COPY.booked : notice === 'saved' ? COPY.saved : COPY.line[k]) : clay.fallen || mode === 'kiln' ? '' : mode === 'glaze' ? COPY.hint.glaze : COPY.hint.shape; ui.hint.hidden = !ui.hint.textContent;
    el.dataset.end = done ? 'yes' : 'no'; ui.buy.hidden = !(done || clay.fallen); ui.book.hidden = ui.save.hidden = !done; if (!scene && done) ui.save.hidden = ui.again.hidden = true; ui.again.className = clay.fallen ? 'sl-main' : 'sl-second'; if (done) ui.book.textContent = COPY.book[k];
    ui.pots.hidden = mode !== 'glaze'; for (const [g, b] of Object.entries(ui.pot)) b.setAttribute('aria-pressed', String(g === glaze)); const at = done || mode === 'kiln' ? 'fire' : mode; for (const [s, b] of Object.entries(ui.step)) { if (s === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); b.disabled = !!clay.fallen || mode === 'kiln' || done; }
    if (scene) scene.word.set(!touched && !done ? COPY.word.clay : COPY.word[k], calm || asleep); if (say !== lastSay) { lastSay = say; saidAt = .9; }
  }
  function measure() { size = clay.measure(scale); if (!clay.fallen) { const n = nameOf(clay.measure(), name); name = n; } }

  /* ---------- the three steps ---------- */
  function go(k) {
    if (mode === 'kiln' || mode === 'done' || clay.fallen) return; if (k === 'shape' && mode !== 'shape') { mode = 'shape'; clay.out.fill(0); clay.ins.fill(0); clay.glazed = 0; auto = 0; clay.skinDirty = true; } if (k === 'glaze' && mode === 'shape') { mode = 'glaze'; clay.rise = 1; touched = true; drag = hold = null; }
    if (k === 'fire') { mode = 'kiln'; clay.rise = 1; touched = true; fire = 0; drag = hold = null; auto = 0; if (calm) { for (let i = 0; i < 200; i++) clay.flow(STEP); bake(); fire = 9; finish(); } } measure(); dirty = true; words();
  }
  function pickGlaze(k) { glaze = k; scene?.glaze(k); dirty = true; words(); }
  function bake() { fired = true; scale = SHRINK; clay.wob = 0; clay.jerk = 0; measure(); if (scene) { scene.U.uFired.value = 1; scene.U.uScale.value = scale; scene.U.uWetFloor.value = 0; } }
  function finish() { mode = 'done'; clay.spin = calm ? 0 : .55; notice = ''; measure(); words(); }
  function again() { clay.reset(); if (calm) still(); mode = 'shape'; name = ''; touched = false; scale = 1; fired = false; poured = 0; auto = 0; fire = 0; cool = 0; notice = ''; hold = drag = null; over = 0; soaked = 0; if (scene) { const u = scene.U; u.uFired.value = 0; u.uScale.value = 1; u.uWetFloor.value = 1; u.uDoor.value = u.uHeat.value = u.uGlow.value = u.uDry.value = 0; } measure(); dirty = true; words(); pad.focus({ preventScroll: true }); }
  // A finished pot, for people who asked for no movement and for browsers without WebGL.
  function sample() { still(); for (const [f, R, Y] of [[.9, 4.4, 12.4], [.45, 4.9, 5.6]]) { const j = Math.round(f * (ROWS - 1)); for (let i = 0; i < 70; i++) { clay.pull(j, R, Y, STEP, 0); clay.step(STEP); } } clay.dent.fill(0); for (let j = 0; j < ROWS; j++) for (let k = 0; k < 256; k++) clay.dent[j * 256 + k] = .016 * Math.sin((j / ROWS * 19 + k / 256) * 6.2832); clay.dented = true; clay.wob = 0; clay.turn = .6; for (let i = 0; i < 170; i++) { for (let q = 0; q < 24; q++) clay.pour(ROWS - 2, q / 24 * 6.2832, STEP * .5, i > 120); clay.flow(STEP); } for (let i = 0; i < 160; i++) clay.flow(STEP); touched = true; measure(); bake(); fire = 9; finish(); }
  function still() { clay.rise = .999; clay.step(.01); clay.spin = 0; }

  /* ---------- the finger ---------- */
  const where = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const hit = (e, slack) => ready && mode !== 'kiln' && mode !== 'done' && !clay.fallen ? scene.pick(...where(e), slack) : null;
  pad.addEventListener('touchstart', (e) => { if (e.touches.length === 1 && hit(e.touches[0], .9)) e.preventDefault(); }, { passive: false });
  pad.addEventListener('pointerdown', (e) => {
    if (e.button || drag) return; const h = hit(e, e.pointerType === 'touch' ? .9 : .4); if (!h) return; try { pad.setPointerCapture(e.pointerId); } catch {} const [x, y] = where(e); if (clay.rise < 1) clay.rise = Math.max(clay.rise, .999);
    drag = { id: e.pointerId, x0: x, y0: y, x, y, row: h.row, mouth: h.mouth, side: Math.abs(h.x) > .9 ? Math.sign(h.x) : 0, r0: clay.r[h.row], h0: clay.y[h.row], angle: h.angle, moved: false, long: 0, hit: h }; el.classList.add('held'); dirty = true; });
  pad.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { const [x, y] = where(e); drag.x = x; drag.y = y; if (Math.hypot(x - drag.x0, y - drag.y0) > 5) drag.moved = true; if (mode === 'glaze') { const h = hit(e, .9); if (h) drag.hit = h; else drag.hit = null; } } else if (e.pointerType === 'mouse') pad.style.cursor = hit(e, .4) ? 'grab' : ''; });
  const drop = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; el.classList.remove('held'); dirty = true; }; pad.addEventListener('pointerup', drop); pad.addEventListener('pointercancel', drop); pad.addEventListener('lostpointercapture', drop);

  /* ---------- keys: up and down choose a height, left and right push or pull ---------- */
  pad.addEventListener('keydown', (e) => {
    const k = e.key; if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k) || mode === 'kiln' || mode === 'done' || clay.fallen || !ready) return; e.preventDefault(); if (clay.rise < 1) clay.rise = .999; if (!keyRow) keyRow = Math.round(ROWS * .8); keyWait = 2.5; dirty = true;
    if (k === ' ') { if (mode === 'glaze') press = .22; else { hold = { press: .22 }; touched = true; } return; } if ((k === 'ArrowUp' || k === 'ArrowDown') && !e.shiftKey) { keyRow = clamp(keyRow + (k === 'ArrowUp' ? 8 : -8), 8, ROWS - 1); return; } if (mode === 'glaze') return;
    const base = hold && hold.row === keyRow ? hold : { row: keyRow, R: clay.r[keyRow], Y: clay.y[keyRow] }; if (k === 'ArrowLeft') base.R = Math.min(base.R, clay.r[keyRow]) - .45; if (k === 'ArrowRight') base.R = Math.max(base.R, clay.r[keyRow]) + .45; if (k === 'ArrowUp') base.Y += .5; if (k === 'ArrowDown') base.Y -= .5; base.left = .28; hold = base; touched = true; });

  /* ---------- one step ---------- */
  const FRONT = -Math.PI / 2 + .5;
  function shaping(dt) {
    const U = scene?.U; let f = null;
    if (drag && mode === 'shape') { const px = scene.perPixel() , dx = (drag.x - drag.x0) * px, dy = (drag.y0 - drag.y) * px; if (!drag.side && Math.abs(dx) > .35) drag.side = Math.sign(dx);
      if (drag.moved) { touched = true; drag.sx = (drag.sx || 0) + (dx - (drag.sx || 0)) * .28; drag.sy = (drag.sy || 0) + (dy - (drag.sy || 0)) * .28; clay.pull(drag.row, drag.r0 + drag.side * drag.sx, drag.h0 + drag.sy, dt, drag.angle); } else { drag.long += dt; if (drag.long > .12) { if (drag.mouth || clay.y[ROWS - 1] < 7) { clay.press(dt); touched = true; } else clay.touch(drag.row, drag.angle, dt, .05); } }
      f = [drag.row, drag.angle]; }
    else if (hold) { if (hold.press !== undefined) { clay.press(dt); hold.press -= dt; if (hold.press <= 0) hold = null; } else { clay.pull(hold.row, hold.R, hold.Y, dt, FRONT); f = [hold.row, FRONT]; hold.left -= dt; if (hold.left <= 0) hold = null; } }
    if (!f && keyWait > 0) f = [keyRow, FRONT]; if (U && f) { const r = clay.r[f[0]] + clay.t[f[0]] / 2 + .5; U.uFinger.value.set(Math.cos(f[1]) * r, clay.y[f[0]], -Math.sin(f[1]) * r); }
    over += ((f ? 1 : 0) - over) * (1 - Math.exp(-dt * 12)); if (calm && f) for (let q = 0; q < 24; q++) clay.touch(f[0], f[1] + q / 24 * Math.PI * 2, dt, .04);
  }
  let stream = 0; const land = [0, 0, 0];
  function glazing(dt) {
    let h = null; if (drag && drag.hit) h = drag.hit; else if (auto > 0) { const n = 1 - auto / 3.2, inside = n > .72; auto -= dt; const j = ROWS - 2, r = clay.r[j] + (inside ? -.5 : clay.t[j] * .5); h = { row: j, mouth: inside, angle: -1.15, x: Math.cos(1.15) * r, y: clay.y[j], z: Math.sin(1.15) * r }; } else if (press > 0) { press -= dt; const j = keyRow || ROWS - 2, r = clay.r[j] + clay.t[j] / 2; h = { row: j, mouth: false, angle: -1.15, x: Math.cos(1.15) * r, y: clay.y[j], z: Math.sin(1.15) * r }; }
    clay.spin += ((h ? 3.4 : 2.0) * (calm ? 0 : 1) - clay.spin) * (1 - Math.exp(-dt * 3)); if (h) { if (calm) for (let q = 0; q < 24; q++) clay.pour(h.row, h.angle + q / 24 * Math.PI * 2, dt * .5, h.mouth); else clay.pour(h.row, h.angle, dt * (auto > 0 ? 2.8 : 1.7), h.mouth); poured += dt; land[0] = h.x; land[1] = h.y; land[2] = h.z; } stream += ((h ? 1 : 0) - stream) * (1 - Math.exp(-dt * 14)); clay.flow(dt);
    const U = scene?.U; if (U) { U.uOn.value = stream; U.uB.value.set(land[0], land[1] + .05, land[2] + .25); U.uA.value.set(land[0] + .3, land[1] + 30, land[2] - 1); U.uTime.value += dt; }
  }
  function kiln(dt) {
    const before = fire, U = scene?.U; fire += dt; clay.flow(dt); clay.spin *= Math.exp(-dt * 2); if (before < 2.2 && fire >= 2.2) bake(); if (U) { U.uDoor.value = sm(0, .85, fire) * (1 - sm(4, 5.3, fire)); U.uHeat.value = sm(.8, 2.3, fire) * (1 - .86 * sm(2.9, 4.1, fire)) * (1 - sm(4.2, 5.2, fire)); U.uGlow.value = fired ? .55 * (1 - sm(4, 6.2, fire)) : 0; U.uOn.value = 0; stream = 0; } if (fire >= 5.1) finish();
  }
  function step(dt) {
    if (mode === 'shape' && clay.fallen === null) { shaping(dt); } else over *= Math.exp(-dt * 8); if (keyWait > 0) keyWait -= dt; if (mode === 'glaze') glazing(dt); if (mode === 'kiln') kiln(dt); else if (mode === 'done') { fire += dt; if (scene) { scene.U.uDoor.value = sm(0, .85, fire) * (1 - sm(4, 5.3, fire)); scene.U.uGlow.value = calm ? 0 : .55 * (1 - sm(4, 6.2, fire)); scene.U.uHeat.value = 0; } clay.spin = calm ? 0 : .55; }
    if (mode === 'glaze') soaked = Math.min(1, soaked + dt * .5); if (scene) scene.U.uDry.value = mode === 'shape' ? 0 : fired ? 1 : soaked * .72; if (calm && !clay.fallen) clay.spin = 0; const was = clay.fallen; clay.step(dt); if (calm && !fired && !clay.fallen) { clay.wob = 0; } if (!was && clay.fallen) { drag = hold = null; el.classList.remove('held'); if (calm) for (let i = 0; i < 260; i++) clay.falling(STEP); measure(); words(); }
    scene?.word.step(dt); if (saidAt > 0) { saidAt -= dt; if (saidAt <= 0) ui.live.textContent = lastSay + (ui.size.hidden ? '' : ' ' + ui.size.textContent); }
  }

  /* ---------- the page's clock ---------- */
  let lens = false, bottom = 0, space = 1;
  function camera(k) { if (!scene) return; let h = size.height / scale, w = size.width / scale; if (clay.fallen) { w = 0; h = 0; for (let i = 0; i < clay.pos.length; i += 32) { w = Math.max(w, clay.pos[i] * 2 + 1); h = Math.max(h, clay.pos[i + 1]); } } if (scale < 1) { h *= scale; w *= scale; } const tall = W / H < .8, room = tall ? clamp((ui.text.offsetTop) / H, .45, .9) : 1, b = tall ? (1 - room) / 2 : .02; bottom += (b - bottom) * k; space += (room - space) * k; scene.frameFor(Math.max(h, 4), w, .5 + bottom, k, space); }
  function frame(time, dt) {
    if (gone || !visible) return; if (!ready) { if (!starting) start(); return; } if (calm && !dirty && !drag && !hold && press <= 0 && keyWait <= 0) return; left = Math.min(left + Math.min(dt, .1), .1); let n = 0; while (left >= STEP - 1e-6) { left -= STEP; step(STEP); n++; } if (n) { const nm = name; measure(); if (nm !== name || n) words(); }
    const quick = drag && mode === 'shape' ? 1 : 1.9; camera(lens ? 1 - Math.exp(-dt * quick) : 1); lens = true; scene.U.uPress.value = over; scene.draw({ wordTop: 1 - 2 * (W / H < .8 ? .03 : .05) }); dirty = false;
    if (!window.__manual && dt < .2) { slow = dt > 1 / 45 ? slow + 1 : Math.max(0, slow - .5); if (slow > 50) { slow = 0; scene.slower(); } }
  }
  function resize() { const r = el.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height)); if (scene) { scene.size(W, H, Math.min(devicePixelRatio || 1, 2)); dirty = true; lens = false; } }
  async function start() {
    starting = true; await document.fonts.load('800 100px Unbounded', 'MUG').catch(() => {}); if (gone) return; try { if (options.noGL) throw 0; scene = makeScene(canvas, clay, { font: 'Unbounded' }); } catch { el.classList.add('still'); canvas.hidden = pad.hidden = true; sample(); return; }
    scene.glaze(glaze); if (asleep) { const u = scene.U; u.uFired.value = fired ? 1 : 0; u.uScale.value = scale; u.uWetFloor.value = fired ? 0 : 1; clay.skinDirty = clay.dented = true; } else if (calm) sample(); measure(); resize(); ready = true; words(); asleep = false; dirty = true;
  }
  async function picture() {
    const w = 1600, h = 2000, was = [scene.view.frame, scene.view.look, scene.view.up, scene.view.low, U0()]; scene.view.low = 0; scene.size(w, h, 1); { const s = size; scene.frameFor(Math.max(4, s.height), s.width, .5, 1, .86); } scene.view.look -= scene.view.frame * .02; scene.U.uDoor.value = 0; scene.draw({ wordTop: .90 }); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(scene.renderer.domElement, 0, 0, w, h); const k = kind(), cap = COPY.word[k]; g.fillStyle = '#16301f'; g.font = '700 58px Unbounded'; g.textBaseline = 'alphabetic'; g.fillText(COPY.picture(k === 'none' ? 'No idea' : cap[0] + cap.slice(1).toLowerCase(), ml()), 76, h - 92); g.font = '600 30px Unbounded'; g.textAlign = 'right'; g.fillText('Slip', w - 76, h - 92); scene.view.low = was[3]; [scene.view.frame, scene.view.look, scene.view.up] = was; scene.U.uDoor.value = was[4]; resize(); lens = true; dirty = true; return c; }
  const U0 = () => scene.U.uDoor.value;
  async function save() { const c = await picture(), a = document.createElement('a'); a.download = `slip-${kind() === 'none' ? 'pot' : COPY.word[kind()].toLowerCase().replace(' ', '-')}.png`; a.href = c.toDataURL('image/png'); a.click(); notice = 'saved'; words(); }
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { dirty = true; if (!starting) start(); } }, { rootMargin: '30%' }); io.observe(el); const ro = new ResizeObserver(resize); ro.observe(el); resize(); measure(); words();

  // Far away: give the graphics card its memory back, but keep the pot.
  function sleep() { if (!scene || gone || mode === 'kiln') return; scene.dispose(); scene = null; ready = false; starting = false; asleep = true; drag = hold = null; const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; }
  return { resize, frame, api: { sleep, wake: () => { if (!starting) start(); }, go, glaze: pickGlaze, pour: () => ui.pour.click(), again, picture, clay, get scene() { return scene; }, pull: (row, R, Y, s = 1) => { touched = true; if (clay.rise < 1) { clay.rise = .999; clay.step(STEP); } const j = Math.round(row * (ROWS - 1)), r0 = clay.r[j], y0 = clay.y[j]; for (let i = 0; i < s * 60 && !clay.fallen; i++) { const u = Math.min(1, i / (s * 45)); clay.pull(j, r0 + (R - r0) * u, y0 + (Y - y0) * u, STEP, FRONT); clay.step(STEP); measure(); } words(); dirty = true; }, state: () => ({ ready, mode, name: kind(), fired, scale, touched, word: scene?.word.next, ...size, fallen: !!clay.fallen, coverage: clay.coverage(), glaze, fire }), dispose() { gone = true; ready = false; io.disconnect(); ro.disconnect(); scene?.dispose(); el.innerHTML = ''; el.classList.remove('sl', 'held', 'still'); } } };
}
