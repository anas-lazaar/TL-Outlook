// node tools/record.mjs [path to node_modules holding matter-js]
// Simulates the chain once for each stage at 120 steps a second and writes run-wide.js and run-tall.js.
// Nothing here is on a timer except the waiting: every link is fired by a contact in the simulation.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { wide, tall } from '../layout.js'; import TYPE from '../type.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Matter = createRequire(path.resolve(process.argv[2] || 'node_modules', 'x.js'))('matter-js');
const { Engine, Bodies, Body, Composite } = Matter, DT = 1 / 120, RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function record(L) {
  let seed = 41; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const type = TYPE[L.name], g = L.g, U = L.name === 'wide' ? 1 : .56, tracks = {}, hits = [], marks = {};
  let t = 0, n = 0;
  const put = (id, ...v) => (tracks[id] ??= []).push(v);
  const hit = (kind, v = 1, x = L.W / 2) => hits.push([+t.toFixed(3), kind, +clamp(v, .05, 1).toFixed(2), +(x / L.W).toFixed(2)]);
  const mark = (k) => (marks[k] ??= +t.toFixed(3));

  /* matter-js world, used for the card, the stick and the marbles */
  const engine = Engine.create({ positionIterations: 12, velocityIterations: 10 }); engine.gravity.scale = 0;
  const pull = (b, f = 1) => { b.force.y += b.mass * g * f / 1e6; };           // matter works in milliseconds

  /* 1. the button tips, lifts the line under the headline, and that flicks the full stop */
  const B = { a: 0, w: 0 }, P = { a: 0, w: 0 }, pivot = L.sub.x + L.sub.pivot, dot = type.line2.at(-1), R = L.head.ball;
  const home = [dot[1] + (dot[2] + dot[3]) / 2, L.head.y2 - R], ball = { x: home[0], y: home[1], vx: 0, vy: 0, mode: 'rest', key: null, on: 1 };
  /* 2. letters as keys */
  const keys = [...type.line1.map((c, i) => ({ c, id: 'a' + i, base: L.head.y1 })), ...type.line2.map((c, i) => ({ c, id: 'b' + i, base: L.head.y2 }))].filter((k) => k.c[0] !== ' ' && k.c[0] !== '.');
  for (const k of keys) { k.x = k.c[1] + (k.c[2] + k.c[3]) / 2; k.top = k.base - k.c[4]; k.y = 0; k.v = 0; k.stiff = 900; k.damp = 17; }
  const first = keys.filter((k) => k.id[0] === 'a'), tail = keys.filter((k) => k.id[0] === 'b' && k.x > first.at(-1).x + 14 * U).slice(-3), path2 = [...first, ...tail];
  const flight = (to, lift) => {                                          // the throw that lands on `to` after rising `lift` above the higher end
    const top = Math.min(ball.y, to[1]) - lift, up = Math.sqrt(2 * g * (ball.y - top)), T = up / g + Math.sqrt(2 * (to[1] - top) / g);
    ball.vy = -up; ball.vx = (to[0] - ball.x) / T; ball.eta = t + T; ball.to = to; ball.mode = 'air';
  };
  /* 3. links hang from their right end once knocked loose */
  const links = type.links.map(([, x, w], i) => ({ i, x, w, hx: x + w, hy: L.nav.links.y - L.nav.links.size * .36, a: 0, v: 0, live: false, struck: false }));
  const half = L.nav.links.size * .5, sw = { k: 0, v: 0, on: false };
  /* 4. fan */
  const fan = { y: 0, v: 0, s: 0, sv: 0, tilt: 0, on: false, blow: 0 };
  /* 5. card, stick, stamp, shelf */
  const C = L.card, card = { x: C.x + C.w / 2, y: C.y + C.h / 2, r: 0, vx: 0, body: null }, stick = { a: 0, w: 0, live: false, t: 0, body: null, x: L.prop.x + L.prop.w / 2, y: L.prop.y + L.prop.h };
  const S = L.stamp, stamp = { y: 0, v: 0, live: false, hit: false };
  const shelf = { a: 0, w: 0, to: 0 }, sx = L.shelf.x + L.shelf.w, sy = L.shelf.y + L.shelf.h / 2;
  const wild = new Set([9, 15, 20, 26].filter((i) => i < L.bar.n));
  const plank = Bodies.rectangle(L.shelf.x + L.shelf.w / 2, sy, L.shelf.w, L.shelf.h, { isStatic: true, friction: 0, frictionStatic: 0 });
  /* 6. progress bar full of marbles */
  const bar = { a: 0, w: 0, cx: L.bar.x + L.bar.w / 2, cy: L.bar.y + L.bar.h / 2, fill: 1, live: false }, marbles = []; let debt = 0;
  /* 7, 8. folder and cord */
  const F = L.folder, fold = { y: 0, v: 0, c: 0, cv: 0, shut: false, go: false, n: 0 };
  const wall = (x, y, w, h, o = {}) => Bodies.rectangle(x + w / 2, y + h / 2, w, h, { isStatic: true, friction: .4, restitution: .15, ...o });
  const fl = F.x + 6 * U, fr = F.x + F.w - 6 * U, fb = F.y + F.h - 6 * U, T = 60;
  const deck = L.panel.y + L.panel.h, box = [wall(fl - T, F.y + 12 * U, T, F.h + 90), wall(fr, F.y + 12 * U, T, F.h + 90), wall(fl - T, fb, F.w + 2 * T, T)];
  const lane = [wall(L.panel.x - T, L.panel.y, T, F.y - L.panel.y + 8 * U)];   // the panel edge keeps the pour inside
  const floor = [wall(fr + 2, deck, L.panel.x + L.panel.w - fr, T, { friction: .3, restitution: .4 }), wall(L.panel.x + L.panel.w, L.panel.y, T, L.panel.h, { restitution: .4 })];
  Composite.add(engine.world, [plank, ...box, ...lane, ...floor]);
  const blind = { y: L.nav.line, v: 0, live: false, down: false };
  /* 9, 10. bell, faces, pipe */
  const bell = { a: 0, w: 0, rung: false, ...L.team.bell }, faces = L.team.xs.map(() => ({ u: 0, v: 0, y: 0, yv: 0 })), back = { t: null };
  const seg = [], pp = L.pipe.path; let plen = 0; for (let i = 1; i < pp.length; i++) { const l = Math.hypot(pp[i][0] - pp[i - 1][0], pp[i][1] - pp[i - 1][1]); seg.push([plen, l]); plen += l; }
  const along = (s) => { let i = 0; while (i < seg.length - 1 && s > seg[i][0] + seg[i][1]) i++; const f = clamp((s - seg[i][0]) / seg[i][1], 0, 1); return [pp[i][0] + (pp[i + 1][0] - pp[i][0]) * f, pp[i][1] + (pp[i + 1][1] - pp[i][1]) * f]; };
  const spring = (o, p, v, to, k, d) => { o[v] += (-k * (o[p] - to) - d * o[v]) * DT; o[p] += o[v] * DT; };

  let hop = 0, done = null, last = 0;
  const snap = () => {                                    // write a frame, 60 a second
      put('btn', B.a); put('plank', P.a); put('ball', ball.x - home[0], ball.y - home[1], ball.on);
      for (const k of keys) put(k.id, k.y); links.forEach((l, i) => put('l' + i, l.a)); put('sw', sw.k); put('fan', fan.y, fan.tilt, fan.s, fan.blow);
      const dc = fold.c * F.h * .12; put('card', card.x - C.x - C.w / 2, card.y - C.y - C.h / 2 + dc + fold.y, card.r);
      if (stick.body) { const h = L.prop.h / 2, a = stick.body.angle; put('prop', stick.body.position.x - Math.sin(a) * h - stick.x, stick.body.position.y + Math.cos(a) * h - stick.y + fold.y, a); } else put('prop', 0, 0, stick.a);
      put('stamp', stamp.y); put('shelf', shelf.a); put('bar', bar.a, bar.fill); put('fold', fold.y, fold.c); put('blind', blind.y - L.nav.line); put('bell', bell.a); faces.forEach((f, i) => put('f' + i, f.u, f.y));
      for (let i = 0; i < L.bar.n; i++) { const m = marbles[i]; m ? put('m' + i, m.position.x, m.position.y + (m.position.x < fr ? fold.y : 0), 1) : put('m' + i, 0, 0, 0); }
  };
  for (; t < 30 && !(done && t > done + .9); t = ++n * DT) {
    if (n % 2 === 0) snap();
    // ---- button and line
    spring(B, 'a', 'w', t < .34 ? -27 * RAD : 0, t < .34 ? 900 : 420, t < .34 ? 34 : 16);
    const lift = Math.max(0, Math.sin(-B.a) * L.btn.w / 2 + Math.cos(B.a) * L.btn.h - L.btn.h), gap = L.btn.y - (L.sub.y + L.sub.h), arm = L.btn.x + L.btn.w - pivot;
    if (lift > gap) { const to = -Math.asin((lift - gap) / arm) * 1.0; if (P.a > to) { if (!marks.plank) { mark('plank'); hit('knock', .6, pivot); } P.w = (to - P.a) / DT; P.a = to; } else spring(P, 'a', 'w', to, 200, 6); }
    else spring(P, 'a', 'w', 0, 260, 13);
    // ---- ball
    if (ball.mode === 'rest' && !marks.flick) { const tip = L.sub.y + Math.sin(P.a) * (home[0] - pivot); if (tip <= ball.y + R) { mark('flick'); hit('flick', 1, ball.x); flight([path2[0].x, path2[0].top - R], L.name === 'wide' ? 100 : 54); } }
    if (ball.mode === 'air') {
      ball.x += ball.vx * DT; ball.vy += g * DT; ball.y += ball.vy * DT;
      if (t >= ball.eta - DT / 2) {
        if (ball.next === 'nav') { ball.x = ball.to[0]; ball.y = ball.to[1]; links[0].live = true; links[0].v = -5.5; mark('nav'); hit('knock', 1, ball.x); ball.vy = -g * .95; ball.vx = (bell.x + 26 * U - ball.x) * .02; ball.mode = 'gone'; }
        else { const k = path2[hop]; [ball.x, ball.y] = ball.to; ball.key = k; if (!hop) mark('keys'); const lastKey = hop === path2.length - 1; k.v = (lastKey ? 620 : 250) * U; if (lastKey) { k.stiff = 420; k.damp = 1.5; } hits.push([+t.toFixed(3), 'key', .7, +(ball.x / L.W).toFixed(2), hop]);
          hop++; if (lastKey) ball.mode = 'ride'; else { const q = path2[hop]; flight([q.x, q.top - R], (hop === first.length ? 16 : 10) * U); } }
      }
    } else if (ball.mode === 'ride') { ball.y = ball.key.top + ball.key.y - R; if (ball.key.v < 0 && ball.key.y <= 1) { ball.key.stiff = 700; ball.key.damp = 16; mark('spring'); hit('boing', 1, ball.x); ball.next = 'nav'; flight([links[0].x + 7 * U, links[0].hy - half - R + 3], L.name === 'wide' ? 34 : 26); } }
    else if (ball.mode === 'gone') { ball.x += ball.vx * DT; ball.vy += g * DT * .2; ball.y += ball.vy * DT; if (ball.y < -60) { ball.on = 0; ball.mode = 'away'; mark('gone'); } }
    else if (ball.mode === 'back') { ball.vy += g * DT * .25; ball.y += ball.vy * DT; if (ball.y >= bell.y + bell.l * .55) { mark('bat'); hit('ding', .8, ball.x); bell.w -= 5; const m = L.pipe.mouth; ball.y = bell.y + bell.l * .55; flight([m[0] + 6 * U, m[1]], 22 * U); ball.next = 'pipe'; ball.mode = 'air2'; } }
    else if (ball.mode === 'air2') { ball.x += ball.vx * DT; ball.vy += g * DT; ball.y += ball.vy * DT; if (t >= ball.eta - DT / 2) { ball.mode = 'pipe'; ball.s = 0; mark('pipe'); hit('pop', 1, ball.x); } }
    else if (ball.mode === 'pipe') { ball.s += (plen / .95) * DT * clamp(.45 + (t - marks.pipe) * 2.4, 0, 1.25); [ball.x, ball.y] = along(ball.s); if (ball.s >= plen) { ball.mode = 'drop'; ball.x = home[0]; ball.vy = 260 * U; mark('out'); hit('pop', .8, ball.x); } }
    else if (ball.mode === 'drop') { ball.vy += g * DT; ball.y += ball.vy * DT; if (ball.y >= home[1]) { ball.y = home[1]; hit('tick', ball.vy / 1000, ball.x); mark('full'); ball.vy *= -.36; if (Math.abs(ball.vy) < 60 * U) { ball.mode = 'home'; ball.y = home[1]; done = t; mark('done'); hit('end', 1, ball.x); } } }
    for (const k of keys) { spring(k, 'y', 'v', 0, k.stiff, k.damp); if (Math.abs(k.y) < .02 && Math.abs(k.v) < .2) k.y = k.v = 0; }
    // ---- links swing round and strike the next
    links.forEach((l, i) => {
      if (!l.live) return; const w2 = 1.5 * g / l.w * .62; l.v += (-w2 * Math.cos(l.a) - (l.struck ? 2.6 : .15) * l.v) * DT; l.a += l.v * DT;
      if (!l.struck) { const tx = l.hx - Math.cos(l.a) * l.w, ty = l.hy - Math.sin(l.a) * l.w, q = links[i + 1], low = (q ? q.hy : L.nav.sw.y + L.nav.sw.h / 2) + (q ? half : L.nav.sw.h * .4), nx = q ? q.x : L.nav.sw.x;
        if (tx > nx + 2 && ty <= low + half * .8 || l.a < -176 * RAD) { l.struck = true; hit('clack', .8, nx); if (q) { q.live = true; q.v = -5.2; l.v *= -.28; } else { l.v *= -.3; sw.on = true; mark('switch'); hit('switch', 1, L.nav.sw.x); } } }
    });
    if (sw.on) { spring(sw, 'k', 'v', 1, 800, 34); if (sw.k > .9 && !fan.on) { fan.on = true; mark('fan'); hit('whirr', 1, L.fan.x); } }
    // ---- fan comes down on its wire and blows
    if (fan.on) { const off = card.gone; spring(fan, 'y', 'v', L.fan.drop, 70, 13); const near = fan.y > L.fan.drop * .82; spring(fan, 'tilt', 'tv', near ? 1 : 0, 90, 14); fan.sv += ((off ? 0 : 26) - fan.sv) * DT * (off ? 1.1 : 3); fan.s += fan.sv * DT; fan.blow = near && !off ? Math.min(1, fan.blow + DT * 3) : Math.max(0, fan.blow - DT * 3); if (fan.blow > 0) mark('wind'); }
    // ---- card slides until its edge meets the stick
    if (!card.slide && fan.blow > 0 && !card.gone) {
      const far = 1 - (C.x + C.w / 2 - card.x) / 700; card.vx -= (fan.blow * 1900 * far * U - 420 * U * Math.sign(-card.vx)) * DT; card.vx = Math.min(0, card.vx); card.x += card.vx * DT; card.r = Math.sin(t * 23) * .006 * Math.min(1, -card.vx / 200);
      if (card.x - C.w / 2 <= C.to) { card.x = C.to + C.w / 2; card.gone = true; card.r = 0; mark('bump'); hit('knock', .8, C.to); stick.live = true; stick.w = -2.1; card.vx = 0; }
    }
    // ---- the stick teeters, thinks about it, and goes
    if (stick.live && !stick.body) { stick.t += DT;
      if (stick.t < .92) { const e = Math.exp(-stick.t * .5); stick.a = -Math.sin(stick.t * 12.3) * .125 * e; stick.w = 0; if (Math.abs(Math.cos(stick.t * 12.3)) < .05 && t - last > .1) { last = t; hit('tick', .35, L.prop.x); } }
      else { stick.w += (.9 * Math.sin(stick.a) * g / L.prop.h - 6) * DT; stick.a += stick.w * DT; }
      if (stick.a < -24 * RAD && !stamp.live) { stamp.live = true; mark('slip'); }
      if (stick.a < -62 * RAD) { const h = L.prop.h / 2; stick.body = Bodies.rectangle(stick.x + Math.sin(stick.a) * h, stick.y - Math.cos(stick.a) * h, L.prop.w, L.prop.h, { angle: stick.a, density: .002, friction: .2, frictionAir: .001, collisionFilter: { group: -2 } }); Body.setVelocity(stick.body, { x: -90 * U / 60, y: 30 * U / 60 }); Composite.add(engine.world, stick.body); } }
    // ---- the stamp comes down
    if (stamp.live) { if (!stamp.hit) { stamp.v += g * 1.25 * DT; stamp.y += stamp.v * DT; }
      if (!stamp.hit && stamp.y >= S.travel) { stamp.y = S.travel; stamp.hit = true; mark('sent'); hit('stamp', 1, S.x); shelf.to = -13.5 * RAD; shelf.w = -1.6; stamp.v = 0; stamp.t = 0; }
      if (stamp.hit) { stamp.t += DT; if (stamp.t > .13) spring(stamp, 'y', 'v', -16 * U, 60, 13); } }
    // ---- which tips the shelf onto the bar, and lets the card go
    if (stamp.hit) {
      if (!card.slide) card.slide = { d: sx - card.x, v: 0, free: false, w: 0 };
      const q = card.slide, sinA = Math.sin(-shelf.a), cosA = Math.cos(shelf.a), up = C.h / 2 + L.shelf.h / 2;
      if (!q.free) { if (stick.a < -40 * RAD) q.v += g * sinA * .95 * DT; q.d += q.v * DT; card.x = sx - cosA * q.d - sinA * up; card.y = sy + sinA * q.d - cosA * up; card.r = shelf.a;
        if (q.d > L.shelf.w + C.w * .12) { q.free = true; q.vx = -q.v * cosA; q.vy = q.v * sinA; q.w = -1.5; q.end = [F.x + F.w * .49, F.y + F.h - C.h / 2 - 16 * U]; const h = q.end[1] - card.y, T1 = (-q.vy + Math.sqrt(q.vy * q.vy + 2 * g * h)) / g; q.vx = (q.end[0] - card.x) / T1; mark('slide'); hit('swish', .6, L.shelf.x); } }
      else if (!card.landed) { q.vy += g * DT; card.x += q.vx * DT; card.y += q.vy * DT; card.r += q.w * DT; if (card.y >= q.end[1]) { card.y = q.end[1]; card.landed = true; mark('landed'); hit('thud', .6, F.x + F.w / 2); q.vy = 0; } }
      else { q.w += (-420 * (card.r + 4 * RAD) - 22 * q.w) * DT; card.r += q.w * DT; }
      spring(shelf, 'a', 'w', shelf.to, 210, 17);
      Body.setPosition(plank, { x: sx + Math.cos(shelf.a + Math.PI) * L.shelf.w / 2, y: sy + Math.sin(shelf.a + Math.PI) * L.shelf.w / 2 }); Body.setAngle(plank, shelf.a);
      const end = sy + Math.sin(-shelf.a) * L.shelf.w; // its low left end
      if (!bar.live && end >= L.bar.y) { bar.live = true; mark('tip'); hit('knock', .9, L.bar.x); bar.w = -1.4; }
    }
    if (bar.live) { spring(bar, 'a', 'w', -15 * RAD, 120, 11);
      if (bar.a < -9 * RAD && marbles.length < L.bar.n) { debt += DT * 24; mark('pour'); if (debt >= 1) { debt--; const e = L.bar.w / 2 + L.bar.r * .6, m = Bodies.circle(bar.cx - Math.cos(bar.a) * e, bar.cy - Math.sin(bar.a) * e, L.bar.r, { friction: .08, frictionAir: .0008, restitution: .38, density: .0012 }); Body.setVelocity(m, { x: (-175 - rnd() * 70) * U / 60, y: (50 + rnd() * 20) * U / 60 }); m.born = t; m.wild = wild.has(marbles.length); Composite.add(engine.world, m); marbles.push(m); bar.fill = 1 - marbles.length / L.bar.n; } } }
    // ---- physics
    for (const b of [stick.body, ...marbles]) if (b && !b.held) pull(b);
    if (stick.body || marbles.length) Engine.update(engine, 1000 * DT);
    for (const m of marbles) if (m.wild && !m.out && m.position.y > F.y + F.h * .2) { m.out = true; m.collisionFilter.mask = 0; const to = fr + (45 + rnd() * 60) * U, rise = m.position.y - F.y + (34 + rnd() * 26) * U, up = Math.sqrt(2 * g * rise), T2 = 1.55 * up / g; Body.setVelocity(m, { x: (to - m.position.x) / T2 / 60, y: -up / 60 }); hit('marble', 1, m.position.x); }
    for (const m of marbles) if (m.out && m.collisionFilter.mask === 0 && m.position.x > fr + L.bar.r + 5) m.collisionFilter.mask = 0xffffffff;
    for (const m of marbles) if (!m.heard && m.position.y > F.y + F.h * .35) { m.heard = true; hit('marble', .4 + rnd() * .5, m.position.x); }
    // ---- folder: full, shuts, sinks
    const inside = marbles.filter((m) => m.position.x > fl && m.position.x < fr && m.position.y > F.y + 8 * U).length;
    if (!fold.shut && card.landed && t > marks.landed + .35 && inside >= L.bar.n - wild.size - 1 && marbles.length === L.bar.n && t - marbles.at(-1).born > .55) { fold.shut = true; mark('shut'); hit('thud', .8, F.x + F.w / 2); }
    if (fold.shut) { fold.cv += (-520 * (fold.c - 1) - 30 * fold.cv) * DT; fold.c += fold.cv * DT; if (t > marks.shut + .3 && !fold.go) { fold.go = true; mark('filed'); } }
    if (fold.go) { if (fold.y < F.sink) { fold.v += g * .13 * DT; fold.y += fold.v * DT; if (fold.y >= F.sink) { fold.y = F.sink; hit('thud', 1, F.x); fold.v = 0; mark('tug'); blind.live = true; blind.v = 60 * U; hit('blind', 1, L.W / 2); } } }
    // ---- blind
    if (blind.live && !blind.down) { blind.v += (g * .62 - blind.v * 1.15) * DT; const was = blind.y; blind.y += blind.v * DT;
      if (!bell.rung && blind.y >= bell.y - 14 * U) { bell.rung = true; mark('bell'); hit('bell', 1, bell.x); bell.w = -11; back.t = t + .62; }
      if (blind.y >= L.H) { blind.y = L.H; blind.v *= -.12; if (Math.abs(blind.v) < 30) { blind.down = true; } hit('thud', .7, L.W / 2); if (!blind.b) { blind.b = 1; mark('down'); } else blind.down = true; } }
    if (bell.rung) { bell.w += (-150 * bell.a - 1.5 * bell.w) * DT; bell.a += bell.w * DT; faces.forEach((f, i) => { const late = t - marks.bell - .1 - i * .075; if (late > 0) { spring(f, 'u', 'v', 1, 330, 20); if (!f.hop) { f.hop = 1; f.yv = -210 * U; if (i === faces.length - 1) mark('told'); } f.yv += g * .5 * DT; f.y = Math.min(0, f.y + f.yv * DT); if (f.y === 0 && f.yv > 0) f.yv = 0; } }); }
    if (back.t && t >= back.t - .30 && ball.mode === 'away') { ball.mode = 'back'; ball.on = 1; ball.x = bell.x + 20 * U; ball.y = -30; ball.vy = (bell.y + bell.l * .55 + 30) / .30 - g * .25 * .15; mark('back'); }

  }
  // pack: pixels in tenths, angles in thousandths, each track from its first move to its last, as differences
  const frames = tracks.btn.length, px = { ball: [10, 10, 1], sw: [500], fan: [10, 500, 200, 100], card: [10, 10, 2000], prop: [10, 10, 2000], stamp: [10], bar: [2000, 200], fold: [10, 500], blind: [10] };
  const out = {};
  for (const [id, rows] of Object.entries(tracks)) { const q = px[id] || (/^[ab]\d/.test(id) ? [10] : /^m\d/.test(id) ? [10, 10, 1] : /^f\d/.test(id) ? [500, 10] : [2000]);
    const I = rows.map((r) => r.map((v, i) => Math.round(v * q[i]))), same = (a, b) => a.every((v, i) => v === b[i]); let s = 0, e = I.length - 1;
    while (s < e && same(I[s + 1], I[0])) s++; while (e > s && same(I[e - 1], I.at(-1))) e--;
    if (s === e) continue;
    out[id] = { s, q, d: q.map((_, i) => { let p = 0; return I.slice(s, e + 1).map((r) => { const d = r[i] - p; p = r[i]; return d; }); }) }; }
  const run = { stage: L.name, fps: 60, frames, length: +(marks.done).toFixed(2), marks, hits, tracks: out, home, plen };
  fs.writeFileSync(path.join(ROOT, `run-${L.name}.js`), '// Made by tools/record.mjs\nexport default ' + JSON.stringify(run) + ';\n');
  return run;
}
for (const L of [wide, tall]) { const r = record(L); console.log(L.name, 'frames', r.frames, 'length', r.length, JSON.stringify(r.marks).replace(/"/g, ''), 'size', fs.statSync(path.join(ROOT, `run-${L.name}.js`)).size); }
