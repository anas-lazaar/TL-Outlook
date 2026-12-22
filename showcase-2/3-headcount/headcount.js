// Headcount: 5,000 people in a sports hall. Ask, and they walk to their answer.
import { makeTown, groupOf, clock, BINS, FIRST } from './people.js';
import { HALLS, chart, numberShape } from './shapes.js';
import { Crowd, STEP } from './crowd.js';
import { makeScene, YOU } from './scene.js';
import { COPY } from './copy.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const QS = ['bed', 'work', 'home', 'door'];
const PAL = { bed: ['#fdf0dc', '#f9d3b4', '#f2b08e', '#e78873', '#d5636a', '#b84970', '#953a78', '#6f347d', '#4e307a', '#35296c', '#221f55', '#13153a'], work: ['#ee6a2c', '#1c54cf', '#f7f4ea', '#8a1f4b'], home: ['#f7f4ea', '#f2a48b', '#de5a6b', '#93307a', '#3b2367'], door: ['#1c54cf', '#ee6a2c'] };

export function mount(el, options = {}) {
  const calm = options.calm ?? matchMedia('(prefers-reduced-motion: reduce)').matches; el.classList.add('hc');
  let hall = null, town = null, crowd = null, scene = null, charts = {}, spot = null, q = null, asked = 0, told = false, you = {}, youTold = true, kept = null, follow = -1, near = 0, rise = 0, anchor = { x: 0, z: 0 }, time = 0, left = 0, night = 0, visible = false, ready = false, gone = false, dirty = true, W = 0, H = 0, ratio = 1, slow = 0, tint = 1, from8 = null, to8 = null, oldWords = [], lastPick = 11, starting = false, asleep = false, notice = '';

  const $ = (tag, cls, parent, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent.append(e); return e; }, button = (cls, parent, text, fn) => { const b = $('button', cls, parent, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  el.innerHTML = ''; let canvas = $('canvas', '', el); canvas.setAttribute('aria-hidden', 'true');
  const ui = {}; ui.head = $('div', 'hc-head', el); ui.h1 = $('h1', '', ui.head); $('p', '', ui.head, COPY.sub); ui.cta = button('hc-cta', el, COPY.cta, () => { notice = COPY.ctaSaid; words(); setTimeout(() => { notice = ''; words(); }, 5000); });
  ui.tag = $('div', 'hc-tag', el); ui.tag.hidden = true; ui.mat = $('div', 'hc-mat', el); ui.say = $('div', 'hc-say', ui.mat); ui.title = $('h2', '', ui.say); ui.note = $('p', '', ui.say); ui.say.setAttribute('aria-live', 'polite'); ui.you = $('div', 'hc-you', ui.mat); ui.you.setAttribute('role', 'group'); ui.you.setAttribute('aria-label', COPY.you);
  ui.row = $('div', 'hc-row', ui.mat); ui.ask = {}; for (const k of QS) ui.ask[k] = button('ask', ui.row, COPY.questions[k], () => ask(k)); $('span', 'gap', ui.row); ui.follow = button('quiet', ui.row, COPY.follow, () => { lastPick = (lastPick * 1597 + 51) % hall.N; go(lastPick); }); ui.up = button('quiet', ui.row, COPY.up, () => go(-1)); ui.foot = $('div', 'hc-foot', ui.mat); ui.key = $('div', 'hc-key', ui.foot); ui.keep = button('quiet', ui.foot, COPY.keep, () => keep(q)); ui.own = button('quiet', ui.foot, COPY.back, () => keep(null)); ui.small = $('p', '', ui.foot);

  /* ---------- setting up ---------- */

  function pickHall() { const h = W < 900 || W / Math.max(1, H) < 1 ? HALLS.tall : HALLS.wide; if (h === hall) return; hall = h; town = makeTown(h.N); charts = {}; you = {}; q = null; follow = -1; near = 0; kept = null; ui.h1.textContent = COPY.heading(h.N); ui.small.textContent = COPY.small(h.N); asleep = false; if (scene) { scene.dispose(); scene = null; ready = false; starting = false; } }
  const theChart = (k) => (charts[k] ||= chart(hall, town, k));

  async function start() {
    if (starting || gone) return; starting = true; const mine = hall; await Promise.all([document.fonts.load('900 100px Overpass', '5,0'), document.fonts.load('800 100px Overpass', 'aZ')]).catch(() => {}); if (gone || mine !== hall) return;
    try { if (options.noGL) throw 0; scene = makeScene(canvas, hall, hall.name === 'tall'); } catch { el.classList.add('still'); canvas.hidden = true; ready = false; words(); return; }
    if (asleep) { asleep = false; for (const k of QS) { const c = theChart(k); scene.words4(k, c.labels, c.lines, COPY.questions[k]); scene.words[k].wipe.value = k === q ? 1.1 : 0; } oldWords = []; if (kept) { for (let i = 0; i < hall.N; i++) scene.put(scene.all.cj.array, i, PAL[kept][groupOf[kept](town, i)]); tint = 1; recolour = true; } fit(); scene.warm(); ready = true; dirty = true; words(); return; }
    crowd = new Crowd(hall, town); const shape = numberShape(hall, hall.N.toLocaleString('en-GB')); crowd.place(shape.pts, (i) => (crowd.rnd[i] - .5) * 1.5 + (crowd.rnd[(i * 3) % hall.N] > .9 ? 2.4 : 0));
    spot = findSpot(); for (const k of QS) { const c = theChart(k); scene.words4(k, c.labels, c.lines, COPY.questions[k]); } fit(); scene.warm(); rise = calm ? 1 : 0; time = 0; ready = true; if (calm) crowd.phase.fill(0); dirty = true; words();
  }

  // Somewhere in the crowd to stand at the start: nobody too close, plenty of people ahead.
  function findSpot() {
    const yaw = .62, dx = -Math.sin(yaw), dz = -Math.cos(yaw), { x, z } = crowd; let best = null, score = -1; let s = 5; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), side = hall.name === 'tall' ? 10 : 26;
    for (let k = 0; k < 700; k++) { const px = (rnd() - .3) * side * 2, pz = (hall.top + hall.base) / 2 + (rnd() - .2) * 26; let n = 0, ok = true; for (let i = 0; i < hall.N && ok; i++) { const ex = x[i] - px, ez = z[i] - pz, a = ex * dx + ez * dz, b = Math.abs(ex * dz - ez * dx); if (a > -.4 && a < 1.7 && b < .55 + a * .2) ok = false; else if (a > 1.7 && a < 9 && b < a * .8) n += 1 / a; } if (ok && n > score) { score = n; best = [px, pz]; } }
    best ||= [0, 0]; return { x: best[0] + dx * 5, z: best[1] + dz * 5, y: 1.5, dist: 5, pitch: .012, yaw, fov: 46 };
  }

  /* ---------- what the visitor does ---------- */

  function ask(k) {
    if (k === q) return; notice = ''; if (scene && q) { oldWords.push(q); } q = k; told = false; asked = time; if (rise < 1 && !calm) rise = Math.max(rise, .0001), skip = true;
    if (crowd) { const c = theChart(k), b = ui.ask[k].getBoundingClientRect(), r = el.getBoundingClientRect(), ax = clamp(((b.left + b.width / 2 - r.left) / W - .5) * hall.W, -hall.W / 2, hall.W / 2); crowd.send(c, ax, hall.D / 2); const s = you[k] !== undefined ? c.spare[you[k]] : [hall.door[0], hall.door[1], -Math.PI / 2]; crowd.walkYou(s); youTold = you[k] === undefined; if (youTold && calm) crowd.pose[crowd.you] = 0; }
    if (calm || !crowd) { crowd?.finish(); told = true; youTold = true; if (scene) for (const w of QS) scene.words[w].wipe.value = w === k ? 1.1 : 0; oldWords = []; night = k === 'bed' ? 1 : 0; }
    dirty = true; words(true); if (scene) fit();
  }
  let skip = false;
  function answer(g) { you[q] = g; if (crowd) { crowd.walkYou(theChart(q).spare[g]); youTold = false; if (calm) { crowd.finish(); youTold = true; } } else youTold = true; dirty = true; words(); }
  function keep(k) { kept = k; if (scene) { from8 = Uint8Array.from(scene.all.cj.array); to8 = Uint8Array.from(scene.own8); if (k) for (let i = 0; i < hall.N; i++) scene.put(to8, i, PAL[k][groupOf[k](town, i)]); tint = calm ? 1 : 0; if (calm) { scene.all.cj.array.set(to8); recolour = true; } } dirty = true; words(); }
  let recolour = false;
  function go(i) { follow = i; if (i >= 0 && near === 0) { anchor.x = crowd.x[i]; anchor.z = crowd.z[i]; } if (calm) near = i >= 0 ? 1 : 0; dirty = true; words(); }

  // Press on anyone: find the person whose body is closest to the finger.
  let down = null; const listen = () => { canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; }); canvas.addEventListener('pointerup', (e) => { if (!down || !ready || rise < 1 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) return; const i = who(e, e.pointerType === 'touch' ? 26 : 16); if (i >= 0) go(i); });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && ready && rise >= 1) canvas.style.cursor = who(e, 12) >= 0 ? 'pointer' : ''; }); }; listen();
  // Far away: give the graphics card its memory back, but remember the crowd and the question.
  function sleep() { if (!scene || gone) return; scene.dispose(); scene = null; ready = false; starting = false; asleep = true; const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; listen(); }
  function who(e, reach) { const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; let best = -1, d = reach; for (let i = 0; i <= hall.N; i++) { const p = onScreen(crowd.x[i], 1.05, crowd.z[i]); if (!p) continue; const q2 = Math.hypot(p[0] - mx, (p[1] - my) * .7); if (q2 < d) { d = q2; best = i; } } return best; }
  function onScreen(x, y, z) { const m = scene.cam.matrixWorldInverse.elements, p = scene.cam.projectionMatrix.elements, a = m[0] * x + m[4] * y + m[8] * z + m[12], b = m[1] * x + m[5] * y + m[9] * z + m[13], c = m[2] * x + m[6] * y + m[10] * z + m[14]; if (c > -.1) return null; return [((p[0] * a + p[8] * c) / -c * .5 + .5) * W, (.5 - (p[5] * b + p[9] * c) / -c * .5) * H]; }

  /* ---------- the words ---------- */

  let chipsFor = '';
  function words(refit) {
    const c = q && theChart(q), mine = q ? you[q] : undefined; el.classList.toggle('bed', q === 'bed'); el.classList.toggle('dark', q === 'bed' && !!scene); el.classList.toggle('down', follow >= 0);
    const brief = !!q && hall.name === 'tall'; el.classList.toggle('brief', brief); for (const k of QS) { ui.ask[k].hidden = k === q && !brief; ui.ask[k].textContent = brief ? COPY.short[k] : COPY.questions[k]; ui.ask[k].setAttribute('aria-label', COPY.questions[k]); ui.ask[k].setAttribute('aria-pressed', String(k === q)); } ui.keep.hidden = !q || !told || kept === q; ui.own.hidden = !kept; ui.follow.hidden = !crowd; ui.follow.textContent = follow >= 0 ? COPY.another : COPY.follow; ui.up.hidden = follow < 0;
    let best = 0; c?.n.forEach((v, g) => { if (v > c.n[best]) best = g; }); const few = hall.N * .03, others = mine === undefined ? 0 : c.n[mine];
    ui.title.textContent = notice || (!q ? '' : !told ? COPY.questions[q] : mine !== undefined ? (youTold ? (others < few ? COPY.quiet : COPY.joined(others)) : COPY.going) : COPY.found[q](c.n[best], best, (g) => clock(FIRST + g * 30)));
    ui.note.textContent = notice || !q ? '' : !told ? COPY.walking : COPY.total(hall.N + (mine !== undefined ? 1 : 0), mine !== undefined); ui.say.hidden = !q && !notice; ui.you.hidden = !q;
    if (q && chipsFor !== q) { chipsFor = q; ui.you.innerHTML = ''; $('strong', '', ui.you, COPY.you); (q === 'bed' ? Array.from({ length: BINS }, (_, g) => clock(FIRST + g * 30)) : COPY.answers[q]).forEach((t, g) => { const b = button('', ui.you, t, () => answer(g)); b.dataset.g = g; if (q === 'bed') b.setAttribute('aria-label', `${clock(FIRST + g * 30)} to ${clock(FIRST + g * 30 + 30)}`); }); } for (const b of ui.you.querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.g === mine));
    ui.key.innerHTML = ''; if (kept) { $('span', '', ui.key, COPY.jackets[kept] + ':'); if (kept === 'bed') { $('span', '', ui.key, COPY.early); const s = $('span', 'run', ui.key); PAL.bed.forEach((h) => { $('i', '', s).style.background = h; }); $('span', '', ui.key, COPY.late); } else COPY.answers[kept].forEach((t, g) => { const s = $('span', '', ui.key); $('i', '', s).style.background = PAL[kept][g]; s.append(t); }); } ui.key.hidden = !kept; el.classList.toggle('manykeys', !!kept && kept !== 'bed');
    if (scene) fit(); void refit; dirty = true;
  }
  const describe = (i) => COPY.person({ name: town.name[i], age: town.age[i], work: town.work[i], size: town.size[i], knows: town.knows[i] === 0, by: clock(FIRST + (groupOf.bed(town, i) + 1) * 30) });

  /* ---------- camera ---------- */

  let ceil = null, ceilTo = null, shiftFollow = 0;
  function fit() {
    W = el.clientWidth; H = el.clientHeight; const tall = hall.name === 'tall', top = ui.head.offsetTop + ui.head.offsetHeight + (tall ? 4 : 2), bottom = ui.mat.offsetHeight + (tall ? 8 : 6), pitch = tall ? .9 : .84, fov = 17, HD = hall.D / 2, tan = Math.tan(fov * Math.PI / 360), asp = W / H;
    const proj = (y, z, dist) => { const up = y * Math.cos(pitch) - z * Math.sin(pitch), depth = dist - (y * Math.sin(pitch) + z * Math.cos(pitch)); return [up / depth / tan, 1 / depth / tan / asp]; };
    let lo = 40, hi = 900; for (let k = 0; k < 40; k++) { const d = (lo + hi) / 2, a = proj(2.7, -HD - 1.6, d)[0], b = proj(0, HD, d)[0], w = proj(0, HD * .5, d)[1] * (hall.W / 2 + (tall ? .8 : 1.6)); if ((a - b) * H / 2 <= H - top - bottom && w <= 1) hi = d; else lo = d; }
    const a = proj(2.7, -HD - 1.6, hi)[0], b = proj(0, HD, hi)[0], ya = 1 - 2 * top / H, yb = -1 + 2 * bottom / H, slack = (ya - yb) - (a - b), shift = b - (yb + slack * .5); ceilTo = { x: 0, y: 0, z: 0, dist: hi, pitch, yaw: 0, fov, shift }; if (!ceil || calm) ceil = { ...ceilTo }; shiftFollow = -(ya + yb) / 2 * (tall ? .9 : 1); dirty = true;
  }
  const blend = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), dist: Math.exp(mix(Math.log(a.dist * Math.tan(a.fov * .00873)), Math.log(b.dist * Math.tan(b.fov * .00873)), t)) / Math.tan(mix(a.fov, b.fov, t) * .00873), pitch: mix(a.pitch, b.pitch, t), yaw: mix(a.yaw, b.yaw, t), fov: mix(a.fov, b.fov, t), shift: mix(a.shift || 0, b.shift || 0, t) });
  function camera(dt) {
    const k = calm ? 1 : 1 - Math.exp(-dt * 4); for (const n of ['dist', 'shift']) ceil[n] = mix(ceil[n], ceilTo[n], k); let v = ceil;
    if (rise < 1) { const s = ease(rise); v = blend({ ...spot, yaw: spot.yaw + Math.sin(time * .4) * .05, shift: 0 }, ceil, s); v.pitch = mix(spot.pitch, ceil.pitch, ease(rise * 1.18)); }
    if (follow >= 0) { const i = follow, a = calm ? 1 : 1 - Math.exp(-dt * 7); anchor.x = mix(anchor.x, crowd.x[i], a); anchor.z = mix(anchor.z, crowd.z[i], a); }
    if (near > 0) v = blend(v, { x: anchor.x, y: 1.05, z: anchor.z, dist: hall.name === 'tall' ? 13 : 11, pitch: .56, yaw: .16, fov: 32, shift: shiftFollow }, ease(near));
    scene.look(v, v.shift);
  }

  /* ---------- one frame ---------- */

  function frame(t, dt) {
    if (gone || !visible || !ready) return; if (calm && !dirty) return; dt = Math.min(dt, .1); if (!calm) time += dt; dirty = false;
    if (!calm) {
      if (rise < 1 && (time > 1.9 || skip)) rise = Math.min(1, rise + dt / (skip ? 1.6 : 3)); near = clamp(near + (follow >= 0 ? dt : -dt) / 1.7, 0, 1);
      left = Math.min(left + dt, STEP * 4); while (left >= STEP - 1e-9) { crowd.step(); left -= STEP; }
      night = clamp(night + (q === 'bed' ? dt : -dt) / 1.8, 0, 1); if (q) scene.words[q].wipe.value = clamp((time - asked - .15) / 1.3, 0, 1.1); for (const k of [...oldWords]) { const w = scene.words[k].wipe; if (k === q) oldWords.splice(oldWords.indexOf(k), 1); else if ((w.value -= dt * 3) <= 0) { w.value = 0; oldWords.splice(oldWords.indexOf(k), 1); } }
      if (q && !told && time - asked > 1 && (arrived() > .93 || !crowd.busy)) { told = true; words(); } const me = crowd.you; if (!youTold && Math.hypot(crowd.x[me] - crowd.tx[me], crowd.z[me] - crowd.tz[me]) < .4) { youTold = true; words(); }
      // late sleepers yawn, and the visitor waves until they have answered
      const late = q === 'bed' && night > .5, g = late && theChart('bed').group; for (let i = 0; i < hall.N; i++) { let p = 0; if (late && g[i] >= 7) { const c = (time * .16 + crowd.rnd[i] * 9.7) % 1; p = c < .3 ? Math.sin(c / .3 * Math.PI) ** .7 * (1 - Math.min(1, crowd.amp[i] * 3)) : 0; } crowd.pose[i] = p; }
      const wave = q && told && you[q] === undefined && crowd.amp[me] < .1 ? 1 : 0; crowd.pose[me] = mix(crowd.pose[me], -wave, 1 - Math.exp(-dt * 6)); if (Math.abs(crowd.pose[me]) < .01) crowd.pose[me] = 0;
      if (tint < 1) { tint = Math.min(1, tint + dt / 1.2); const a = scene.all.cj.array; for (let i = 0; i < hall.N; i++) { const s = ease(tint * 1.7 - (crowd.x[i] / hall.W + .5) * .7); for (let k = i * 4; k < i * 4 + 3; k++) a[k] = mix(from8[k], to8[k], s); } recolour = true; }
    }
    for (const k of QS) { const w = scene.words[k], on = w.wipe.value > 0; w.m.visible = on; if (w.lm) w.lm.visible = on; } scene.U.focus.value.set(follow >= 0 ? crowd.x[follow] : anchor.x, follow >= 0 ? crowd.z[follow] : anchor.z, ease(near)); scene.lineShow.value = mix(1, .42, q ? scene.words[q].wipe.value / 1.1 : 0);
    scene.U.time.value = time; scene.U.night.value = ease(night); const s = ease(night), l = scene.low; scene.U.sun.value.copy(l); void s; camera(dt); scene.draw(crowd, recolour); recolour = false; tag();
    if (!window.__manual && !calm) { slow = dt > .021 ? slow + 1 : Math.max(0, slow - .5); if (slow > 45 && ratio > .7) { ratio = Math.max(.7, ratio * .82); slow = 0; scene.size(W, H, ratio); } }
  }
  function arrived() { let n = 0; for (let i = 0; i < hall.N; i++) if (Math.abs(crowd.x[i] - crowd.tx[i]) + Math.abs(crowd.z[i] - crowd.tz[i]) < .8) n++; return n / hall.N; }
  let tagText = '';
  function tag() {
    const me = crowd.you, i = follow >= 0 ? follow : you[q] !== undefined && rise >= 1 ? me : -1; if (i < 0 || (near < .55 && follow >= 0)) { ui.tag.hidden = true; return; }
    const text = i === me ? COPY.me : describe(i); if (tagText !== text) { ui.tag.textContent = tagText = text; ui.tag.classList.toggle('me', i === me); } const p = onScreen(crowd.x[i], 1.98 * scene.all.s0.array[i * 4], crowd.z[i]); if (!p) { ui.tag.hidden = true; return; } ui.tag.hidden = false; const w = ui.tag.offsetWidth, h = ui.tag.offsetHeight, x = clamp(p[0] - w / 2, 10, W - w - 10), y = Math.max(8, p[1] - h - 12); ui.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; ui.tag.style.setProperty('--tip', clamp(p[0] - x, 14, w - 14).toFixed(0) + 'px');
  }

  function resize() { W = el.clientWidth; H = el.clientHeight; pickHall(); if (visible && !starting) start(); if (scene) { ratio = Math.min(devicePixelRatio || 1, hall.name === 'tall' ? 2.2 : 1.75); scene.size(W, H, ratio); ceil = null; fit(); } dirty = true; words(); }
  const nearIO = new IntersectionObserver(([e]) => { if (e.isIntersecting) { start(); if (scene) resize(); } }, { rootMargin: '100% 0px' }), io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }); nearIO.observe(el); io.observe(el);
  const ro = new ResizeObserver(() => { if (el.clientWidth !== W || el.clientHeight !== H) resize(); }); resize(); ro.observe(el);
  const began = start; start = async function () { const was = starting; await began(); if (!was && scene) resize(); };
  void YOU;
  return { resize, frame, api: { sleep, wake: () => start(), ask, answer, keep, follow: go, describe,
    state: () => ({ ready, q, told, kept, follow, rise, near, you: { ...you }, N: hall.N, hall: hall.name, busy: crowd?.busy, arrived: ready ? arrived() : 0, triangles: scene?.renderer.info.render.triangles, calls: scene?.renderer.info.render.calls }), get crowd() { return crowd; }, get town() { return town; }, chart: (k) => theChart(k), get scene() { return scene; },
    dispose() { gone = true; nearIO.disconnect(); io.disconnect(); ro.disconnect(); scene?.dispose(); el.innerHTML = ''; } } };
}
