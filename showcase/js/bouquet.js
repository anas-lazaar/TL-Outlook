// Bunch: pricing you can see. One stem on the slider is one flower on screen.
// Every flower is cut from flat shapes on a 2D canvas; nothing is an image.
import { reduced, clamp, lerp, smooth, damp, rng, $, $$, dpr } from './stage.js';

const TAU = Math.PI * 2, GOLD = 2.399963;
const PRICE = 3;
// name, ground, giant price, text, flowers: [kind, colours, one, many], leaf colours
const MONTHS = [
  ['January', '#1d3f8f', '#f6b6cc', '#fff', [['anemone', ['#fdf6f0', '#e6d8dc', '#1b1a3a'], 'anemone', 'anemones'], ['ruffle', ['#ff8fb0', '#f5638e', '#ffc4d4'], 'ranunculus', 'ranunculus'], ['balls', ['#ffd23f', '#f2b01e'], 'mimosa', 'mimosa']], ['#7fb7a2', '#4d8f82']],
  ['February', '#ffc2cf', '#d3122f', '#5a0716', [['tulip', ['#e2203a', '#b50f2b', '#ff5a5f'], 'tulip', 'tulips'], ['ruffle', ['#fff3ea', '#ffd9cf', '#ffb3a6'], 'ranunculus', 'ranunculus'], ['balls', ['#ffcf33', '#eea81a'], 'mimosa', 'mimosa']], ['#2f8a5b', '#1b6a48']],
  ['March', '#ffd02e', '#e8431c', '#3b2a00', [['daffodil', ['#fffaf0', '#f3e3c2', '#ff7a1a'], 'daffodil', 'daffodils'], ['spike', ['#3f51c9', '#6f80f0'], 'hyacinth', 'hyacinths'], ['tulip', ['#ff6b4a', '#e2452b', '#ff9a78'], 'tulip', 'tulips']], ['#2f8f4e', '#1d6e3c']],
  ['April', '#3f9fe4', '#ffffff', '#04203a', [['tulip', ['#ff7fb0', '#e85592', '#ffb0cd'], 'tulip', 'tulips'], ['ruffle', ['#ff8a2b', '#f2650f', '#ffb765'], 'ranunculus', 'ranunculus'], ['daffodil', ['#ffe14d', '#f5c21f', '#ff8a1f'], 'daffodil', 'daffodils']], ['#1f8a57', '#116a44']],
  ['May', '#0f5a3c', '#ffb3c7', '#fff', [['ruffle', ['#ff9fba', '#f4749b', '#ffd3de'], 'peony', 'peonies'], ['ruffle', ['#fff5ee', '#ffdcd6', '#ffc0bb'], 'white peony', 'white peonies'], ['spike', ['#a98bf0', '#cdb8ff'], 'lupin', 'lupins']], ['#7ac07d', '#4a9c62']],
  ['June', '#a8dcf0', '#ef3a24', '#0c2f45', [['anemone', ['#f04a2c', '#cf2f17', '#23150f'], 'poppy', 'poppies'], ['daisy', ['#ffffff', '#e8eef5', '#ffc928'], 'daisy', 'daisies'], ['thistle', ['#2f5be0', '#1a3fb5'], 'cornflower', 'cornflowers']], ['#2f8a50', '#1c6b3d']],
  ['July', '#ff6a45', '#5a0b34', '#3a0a02', [['daisy', ['#d61f7c', '#a90f5e', '#ffd23f'], 'cosmos', 'cosmos'], ['thistle', ['#5a4be0', '#3b2cb8'], 'cornflower', 'cornflowers'], ['daisy', ['#fff6ee', '#ffd8c9', '#ffb61f'], 'white cosmos', 'white cosmos']], ['#0f6a4c', '#0a4f3a']],
  ['August', '#1f63d8', '#ffd43a', '#fff', [['sun', ['#ffc91f', '#f59a0b', '#4a2410'], 'sunflower', 'sunflowers'], ['daisy', ['#ffffff', '#dbe6ff', '#ffb61f'], 'cosmos', 'cosmos'], ['balls', ['#ffe05a', '#f2bd22'], 'craspedia', 'craspedias']], ['#46b36e', '#2a8f55']],
  ['September', '#5c1238', '#ff8a6b', '#fff', [['dahlia', ['#ff7a5c', '#ee5238', '#ffb199'], 'dahlia', 'dahlias'], ['daisy', ['#f79ac0', '#e0709f', '#ffcf3a'], 'cosmos', 'cosmos'], ['dahlia', ['#ffe9d2', '#fbc9a4', '#fff6ea'], 'pale dahlia', 'pale dahlias']], ['#6fae7a', '#458a5c']],
  ['October', '#f08a24', '#6d1126', '#3a0812', [['dahlia', ['#9c1534', '#74081f', '#cf2c4e'], 'dahlia', 'dahlias'], ['ruffle', ['#ffe9c9', '#ffd096', '#fff6e4'], 'chrysanthemum', 'chrysanthemums'], ['thistle', ['#7a4fd0', '#5832a8'], 'thistle', 'thistles']], ['#2f6e4a', '#1d5237']],
  ['November', '#8a2413', '#ffc14d', '#fff', [['dahlia', ['#ffb52e', '#f08f12', '#ffd982'], 'chrysanthemum', 'chrysanthemums'], ['thistle', ['#6f8cf0', '#4a66d0'], 'sea holly', 'sea hollies'], ['balls', ['#ff6a3c', '#d9431c'], 'rosehip', 'rosehips']], ['#8fb07a', '#648a58']],
  ['December', '#0c4a38', '#ffb8a8', '#fff', [['lily', ['#ea2b36', '#bb1024', '#ff7a6b'], 'amaryllis', 'amaryllis'], ['anemone', ['#f7f4e4', '#d5dfb8', '#7c9a3c'], 'hellebore', 'hellebores'], ['balls', ['#ff4436', '#c71d1a'], 'ilex', 'ilex']], ['#5fae86', '#3a8565']],
];

export function bouquet(el) {
  const cv = $('canvas', el), screen = cv.getContext('2d', { willReadFrequently: !!window.__manual });
  let g = screen; // swapped while a flower is drawn into its sprite
  const big = $('.price', el), range = $('#b-stems', el), out = $('.count', el), list = $('.list', el), months = $$('.months button', el);
  let W = 1, H = 1, k = 1, n = +range.value, m = new Date().getMonth(), C = [0, 0], RAD = 200, tie = [0, 0], tall = false, shown = 0, px = -1e4, py = -1e4;
  const F = [], bits = [], R = rng(11);

  // Paper grain
  const gr = document.createElement('canvas'); gr.width = gr.height = 256; { const q = gr.getContext('2d'), d = q.createImageData(256, 256), r = rng(5); for (let i = 0; i < d.data.length; i += 4) { const v = r() < .5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = r() * 20; } q.putImageData(d, 0, 0); }
  const grain = screen.createPattern(gr, 'repeat');

  const cut = (path, col, d = 3) => { g.save(); const t = g.getTransform(); g.fillStyle = 'rgba(10,6,20,.20)'; g.setTransform(t.a, t.b, t.c, t.d, t.e + d * .5 * k, t.f + d * k); g.fill(path); g.restore(); g.fillStyle = col; g.fill(path); };
  const P = {}, mk = (id, f) => P[id] ??= (() => { const p = new Path2D(); f(p); return p; })();
  const disc = r => mk('d' + r, p => p.arc(0, 0, r, 0, TAU));
  // Petals point up from the origin, length 1
  const petal = (id, w, tip = .5) => mk('p' + id, p => { p.moveTo(0, .04); p.bezierCurveTo(-w * .7, -.10, -w * 1.15, -.62, -w * tip, -.93); p.quadraticCurveTo(0, -1.09, w * tip, -.93); p.bezierCurveTo(w * 1.15, -.62, w * .7, -.10, 0, .04); });
  const point = mk('pt', p => { p.moveTo(0, .04); p.bezierCurveTo(-.30, -.22, -.34, -.66, 0, -1.06); p.bezierCurveTo(.34, -.66, .30, -.22, 0, .04); });
  const half = (id, w, tip = .5) => mk('h' + id, p => { p.moveTo(0, .04); p.bezierCurveTo(w * .7, -.10, w * 1.15, -.62, w * tip, -.93); p.quadraticCurveTo(w * .2, -1.05, 0, -1.03); p.closePath(); });
  const ringOf = (n, path, len, b, off, draw) => { for (let i = 0; i < n; i++) { const e = smooth(i / n * .35, i / n * .35 + .65, b); if (e <= .01) continue; g.save(); g.rotate(i / n * TAU + off); g.scale(len * (.35 + .65 * e), len * e); draw(path, i); g.restore(); } };

  const KIND = {
    anemone(c, b, s) { const p = petal('an', .60, .46), h = half('an', .60, .46); ringOf(5, p, 1, b, s, (q, i) => { cut(q, c[0]); g.fillStyle = c[1]; g.globalAlpha = .55; g.fill(h); g.globalAlpha = 1; }); ringOf(4, p, .74, smooth(.25, 1, b), s + .5, q => { cut(q, c[0]); g.fillStyle = c[1]; g.globalAlpha = .4; g.fill(h); g.globalAlpha = 1; }); const e = smooth(.5, 1, b); g.save(); g.scale(e, e); g.fillStyle = c[2]; for (let i = 0; i < 26; i++) { g.save(); g.rotate(i / 26 * TAU); g.fillRect(-.008, -.33, .016, .3); g.beginPath(); g.arc(0, -.34 + (i % 2) * .05, .026, 0, TAU); g.fill(); g.restore(); } cut(disc(.17), c[2]); g.restore(); },
    daisy(c, b, s) { const p = petal('da', .27, .62), h = half('da', .27, .62); ringOf(9, p, 1, b, s, q => { cut(q, c[0]); g.fillStyle = c[1]; g.fill(h); }); const e = smooth(.4, 1, b); g.save(); g.scale(e, e); cut(disc(.23), c[2]); g.fillStyle = 'rgba(120,50,0,.35)'; for (let i = 0; i < 18; i++) { const r = .19 * Math.sqrt(i / 18), a = i * GOLD; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, .017, 0, TAU); g.fill(); } g.restore(); },
    sun(c, b, s) { ringOf(17, point, 1.12, b, s, q => cut(q, c[1])); ringOf(17, point, .98, smooth(.15, 1, b), s + .18, q => cut(q, c[0])); const e = smooth(.3, 1, b); g.save(); g.scale(e, e); cut(disc(.45), c[2]); g.fillStyle = '#8a4a1c'; for (let i = 0; i < 70; i++) { const r = .41 * Math.sqrt((i + .5) / 70), a = i * GOLD; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, .013 + .012 * r / .41, 0, TAU); g.fill(); } g.restore(); },
    dahlia(c, b, s) { const L = [[15, 1, c[1]], [15, .84, c[0]], [12, .67, c[1]], [11, .52, c[0]], [8, .36, c[2]], [5, .22, c[0]]]; L.forEach(([n, l, col], i) => ringOf(n, point, l, smooth(i * .09, .55 + i * .09, b), s + i * .21, q => cut(q, col, 2.2))); },
    ruffle(c, b, s) { const L = [[1, 7], [.80, 7], [.61, 6], [.43, 5], [.26, 4]]; L.forEach(([r, n], i) => { const e = smooth(i * .1, .6 + i * .1, b); if (e < .01) return; const q = mk('r' + i, p => { for (let j = 0; j <= 90; j++) { const a = j / 90 * TAU, w = r * (.90 + .10 * Math.abs(Math.cos(a * n / 2))); p[j ? 'lineTo' : 'moveTo'](Math.cos(a) * w, Math.sin(a) * w); } p.closePath(); }), arc = mk('ra' + i, p => { for (let j = 0; j < n; j++) { const a = j / n * TAU; p.moveTo(Math.cos(a) * r * .97, Math.sin(a) * r * .97); p.quadraticCurveTo(Math.cos(a + .25) * r * .78, Math.sin(a + .25) * r * .78, Math.cos(a + .75) * r * .82, Math.sin(a + .75) * r * .82); } }); g.save(); g.rotate(s + i * .8 + (1 - e) * 1.2); g.scale(e, e); cut(q, [c[0], c[1], c[0], c[2], c[1]][i], 2.8); g.strokeStyle = 'rgba(60,0,20,.13)'; g.lineWidth = .022; g.stroke(arc); g.restore(); }); },
    daffodil(c, b, s) { const p = petal('df', .36, .30), h = half('df', .36, .30); ringOf(6, p, 1, b, s, q => { cut(q, c[0]); g.fillStyle = c[1]; g.fill(h); }); const e = smooth(.35, 1, b); g.save(); g.scale(e, e); const f = mk('tr', p => { for (let j = 0; j <= 72; j++) { const a = j / 72 * TAU, w = .39 + .035 * Math.cos(a * 9); p[j ? 'lineTo' : 'moveTo'](Math.cos(a) * w, Math.sin(a) * w); } }); cut(f, c[2], 4); g.fillStyle = 'rgba(120,30,0,.35)'; g.fill(disc(.25)); cut(disc(.09), '#ffe48a', 1); g.restore(); },
    lily(c, b, s) { for (const [o, l, e] of [[0, 1.06, b], [TAU / 6, .98, smooth(.15, 1, b)]]) ringOf(3, point, l, e, s + o, q => { g.scale(1.25, 1); cut(q, o ? c[0] : c[1]); g.strokeStyle = c[2]; g.lineWidth = .035; g.beginPath(); g.moveTo(0, -.15); g.lineTo(0, -.8); g.stroke(); }); const e = smooth(.5, 1, b); g.strokeStyle = '#f7ffd9'; g.lineWidth = .028; for (let i = 0; i < 6; i++) { const a = s + i * .32 - .8; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.sin(a) * .25, -.2, Math.sin(a) * .52 * e, -.48 * e); g.stroke(); g.save(); g.translate(Math.sin(a) * .52 * e, -.48 * e); g.scale(e, e); cut(disc(.052), '#ffd23f', 1); g.restore(); } },
    tulip(c, b, s, tilt) { g.rotate(tilt * .7); g.scale(1.02, 1.02); const o = lerp(.55, 1, b); const side = mk('ts', p => { p.moveTo(0, .55); p.bezierCurveTo(-.62, .5, -.80, -.1, -.52, -.86); p.quadraticCurveTo(-.2, -.6, 0, -.1); p.closePath(); }), mid = mk('tm', p => { p.moveTo(0, .58); p.bezierCurveTo(-.55, .42, -.50, -.35, 0, -.92); p.bezierCurveTo(.50, -.35, .55, .42, 0, .58); }), back = mk('tb', p => { p.moveTo(0, .5); p.bezierCurveTo(-.5, .3, -.5, -.4, -.2, -.88); p.lineTo(0, -.6); p.lineTo(.2, -.88); p.bezierCurveTo(.5, -.4, .5, .3, 0, .5); }); g.scale(o, .6 + .4 * b); cut(back, c[1]); g.save(); g.rotate(-.16 * b); cut(side, c[1]); g.restore(); g.save(); g.scale(-1, 1); g.rotate(-.16 * b); cut(side, c[1]); g.restore(); cut(mid, c[0]); g.strokeStyle = c[2]; g.lineWidth = .04; g.beginPath(); g.moveTo(0, .35); g.lineTo(0, -.55); g.stroke(); },
    thistle(c, b, s, tilt) { g.rotate(tilt * .6); const sp = mk('th', p => { p.moveTo(-.05, 0); p.lineTo(-.13, -.86); p.lineTo(-.03, -.74); p.lineTo(0, -1.02); p.lineTo(.03, -.74); p.lineTo(.13, -.86); p.lineTo(.05, 0); p.closePath(); }); for (let j = 0; j < 2; j++) { const N = 13 - j * 3; for (let i = 0; i < N; i++) { const a = (i / (N - 1) - .5) * (2.9 - j * .7) * (.3 + .7 * b); g.save(); g.rotate(a); g.scale(1, (.95 - j * .22) * (.3 + .7 * b)); cut(sp, c[j], 2); g.restore(); } } cut(mk('cup', p => { p.ellipse(0, .14, .27, .34, 0, 0, TAU); }), '#2f6b4a', 2); },
    spike(c, b, s, tilt) { g.rotate(tilt * .55); g.scale(.8, 1.15); const N = 34; for (let i = 0; i < N; i++) { const f = i / N, y = .75 - f * 1.75, e = smooth(f * .5, f * .5 + .5, b); g.save(); g.translate(Math.sin(i * 2.4) * .40 * (1 - f * .72), y); g.rotate(i * 1.3); g.scale(e * (.27 - f * .13), e * (.27 - f * .13)); cut(mk('fl', p => { for (let j = 0; j < 5; j++) { const a = j / 5 * TAU; p.moveTo(0, 0); p.ellipse(Math.cos(a) * .55, Math.sin(a) * .55, .55, .36, a, 0, TAU); } }), c[i % 3 ? 0 : 1], 1.6); g.restore(); } },
    balls(c, b, s, tilt) { g.rotate(tilt * .5); g.strokeStyle = '#4f8f5c'; g.lineWidth = .035; const N = 13, pos = []; for (let i = 0; i < N; i++) { const a = -Math.PI / 2 + Math.sin(i * 2.4 + s) * 1.25, r = .35 + (i / N) * .72; pos.push([Math.cos(a) * r * .9, Math.sin(a) * r + .25]); } pos.forEach(([x, y]) => { g.beginPath(); g.moveTo(0, .6); g.quadraticCurveTo(x * .2, y * .4 + .2, x * b, lerp(.6, y, b)); g.stroke(); }); pos.forEach(([x, y], i) => { const e = smooth(i / N * .4, i / N * .4 + .6, b); g.save(); g.translate(x * b, lerp(.6, y, b)); g.scale(e, e); cut(disc(.17), c[i % 3 ? 0 : 1], 2); g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(-.05, -.06, .035, 0, TAU); g.fill(); g.restore(); }); },
  };
  const SIZE = { anemone: 1, daisy: .95, sun: 1.12, dahlia: 1.06, ruffle: .92, daffodil: 1, lily: 1.2, tulip: .86, thistle: .8, spike: .95, balls: .95 };
  const PICK = [0, 1, 0, 2, 0, 1, 0, 1, 2]; // main flower most often, first in the middle
  const kindAt = i => MONTHS[m][4][PICK[i % PICK.length]];
  const mix = (a, b, t) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), c = s => Math.round(lerp(x >> s & 255, y >> s & 255, t)); return `rgb(${c(16)},${c(8)},${c(0)})`; };

  function text() {
    const M = MONTHS[m], c = [0, 0, 0]; for (let i = 0; i < n; i++) c[PICK[i % PICK.length]]++;
    out.textContent = `${n} stems`; range.value = n; range.setAttribute('aria-valuetext', `${n} stems, €${n * PRICE}`); range.style.setProperty('--f', (n - 3) / 22);
    list.textContent = M[4].map((f, i) => c[i] && `${c[i]} ${c[i] === 1 ? f[2] : f[3]}`).filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1') + '.';
    months.forEach((b, i) => b.setAttribute('aria-pressed', i === m));
    el.style.setProperty('--ground', M[1]); el.style.setProperty('--price', M[2]); el.style.setProperty('--ink', M[3]);
    $('.vhprice', el).textContent = `€${n * PRICE}`;
  }
  function layout() {
    F.forEach((f, i) => {
      if (i < n) { const N = n + .5, r = RAD * Math.sqrt((i + .15) / N) * lerp(.80, 1, smooth(3, 14, n)), a = i * GOLD - 1.2; f.tx = Math.cos(a) * r * 1.08; f.ty = Math.sin(a) * r * .84 - r * .06; f.r = r / RAD; f.a = a; f.s = lerp(.50, .272, smooth(3, 25, n)) * RAD; f.want = 1; } else f.want = 0;
    });
  }
  function set(v) { const o = n; n = clamp(Math.round(v), 3, 25); while (F.length < n) { const i = F.length; F.push({ i, x: 0, y: 40, vx: 0, vy: 0, tx: 0, ty: 0, r: 0, a: 0, s: 60, g: 0, b: 0, want: 1, k: kindAt(i), leaf: MONTHS[m][5], spin: R() * TAU, ph: R() * 9, wait: 0 }); } if (n < o) for (let i = n; i < o; i++) shed(F[i], 5); let d = 0; for (let i = o; i < n; i++) if (F[i].g < .05) { F[i].wait = d++ * .045; F[i].k = kindAt(i); F[i].leaf = MONTHS[m][5]; } layout(); text(); }
  function shed(f, c) { if (reduced || !f || f.b < .3) return; for (let i = 0; i < c; i++) bits.push({ x: C[0] + f.x, y: C[1] + f.y, vx: (R() - .5) * 160, vy: -60 - R() * 120, a: R() * 6, w: (R() - .5) * 7, c: f.k[1][i % 2], s: f.s * (.3 + R() * .22), t: 0 }); }
  function month(i) { if (i === m) return; m = (i + 12) % 12; F.forEach((f, j) => { f.next = kindAt(j); f.nleaf = MONTHS[m][5]; f.wait = reduced ? 0 : (f.x / RAD + 1.2) * .20 + f.r * .08; shed(f, 1); }); text(); }

  range.addEventListener('input', () => set(+range.value));
  $('.less', el).addEventListener('click', () => set(n - 1)); $('.more', el).addEventListener('click', () => set(n + 1));
  months.forEach((b, i) => b.addEventListener('click', () => month(i)));
  el.addEventListener('pointermove', e => { const b = cv.getBoundingClientRect(); px = e.clientX - b.left; py = e.clientY - b.top; });
  el.addEventListener('pointerleave', () => { px = py = -1e4; });

  function stem(f, back) {
    if (f.g < .02) return; const hx = C[0] + f.x, hy = C[1] + f.y, tx = tie[0] + f.tx * .055, ty = tie[1];
    const w = Math.max(3.2, RAD * .019), ex = tie[0] - f.tx * .34, ey = tie[1] + RAD * (tall ? .34 : lerp(.62, .5, f.r));
    g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = 'rgba(10,6,20,.18)'; const path = () => { g.beginPath(); g.moveTo(lerp(tx, ex, f.g), lerp(ty, ey, f.g)); g.lineTo(tx, ty); g.quadraticCurveTo(lerp(tx, hx, .25), lerp(ty, hy, .55), hx, hy); };
    g.save(); g.translate(1.5, 3); path(); g.stroke(); g.restore(); g.strokeStyle = f.leaf[f.i % 2]; path(); g.stroke();
    // two long leaves per stem, cut like paper
    const q = t => { const u = 1 - t, cx = lerp(tx, hx, .25), cy = lerp(ty, hy, .55); return [u * u * tx + 2 * u * t * cx + t * t * hx, u * u * ty + 2 * u * t * cy + t * t * hy]; };
    for (const [t, sd] of [[.50, 1], [.70, -1]]) { const e = smooth(t, t + .3, f.g); if (e < .02) continue; const [x, y] = q(t), a = Math.atan2(hy - ty, hx - tx) + Math.PI / 2 + sd * (.75 + .06 * Math.sin(T * 1.4 + f.ph)); g.save(); g.translate(x, y); g.rotate(a); const L = RAD * .44 * e * (.8 + .3 * ((f.i * 7 % 5) / 5)); g.scale(L, L); cut(leafP, f.leaf[(f.i + (sd > 0)) % 2]); g.fillStyle = 'rgba(0,20,20,.13)'; g.fill(leafH); g.restore(); }
  }
  function sprite(f, s, tilt) {
    const c = document.createElement('canvas'), z = c.width = c.height = Math.ceil(2.7 * s * k); g = c.getContext('2d', { willReadFrequently: !!window.__manual });
    g.translate(z / 2, z / 2); g.scale(s * k, s * k); KIND[f.k[0]](f.k[1], 1, f.spin, tilt); g = screen; return { c, kind: f.k };
  }
  const leafP = mk('lf', p => { p.moveTo(0, 0); p.bezierCurveTo(-.24, -.2, -.24, -.62, 0, -1); p.bezierCurveTo(.24, -.62, .24, -.2, 0, 0); }), leafH = mk('lh', p => { p.moveTo(0, 0); p.lineTo(0, -1); p.bezierCurveTo(.24, -.62, .24, -.2, 0, 0); });

  function ribbon(t) {
    const s = RAD * .17, c = MONTHS[m][2], [x, y] = tie; g.save(); g.translate(x, y); g.scale(s, s); ribC = ribC ? mixc(ribC, c) : c; const sw = Math.sin(t * 1.6) * .06, col = `rgb(${rib.map(Math.round)})`;
    for (const d of [-1, 1]) { g.save(); g.scale(d, 1); g.rotate(sw * d); cut(mk('tail', p => { p.moveTo(.1, .1); p.bezierCurveTo(.5, .9, .3, 1.6, .75, 2.5); p.lineTo(1.0, 2.15); p.lineTo(1.3, 2.35); p.bezierCurveTo(.9, 1.5, 1.0, .8, .45, 0); p.closePath(); }), col); cut(mk('loop', p => { p.moveTo(0, 0); p.bezierCurveTo(.6, -1.1, 1.9, -1.1, 1.75, -.2); p.bezierCurveTo(1.65, .55, .7, .5, 0, 0); }), col); g.fillStyle = 'rgba(20,0,20,.2)'; g.fill(mk('in', p => { p.moveTo(.35, -.05); p.bezierCurveTo(.8, -.65, 1.45, -.65, 1.38, -.2); p.bezierCurveTo(1.3, .2, .8, .2, .35, -.05); })); g.restore(); }
    cut(mk('knot', p => { p.roundRect(-.36, -.34, .72, .68, .16); }), col); g.restore();
  }
  let rib = [255, 180, 180], ribC = null, T = 0; const mixc = (_, c) => { const v = parseInt(c.slice(1), 16), k = reduced ? 1 : .12; rib = [16, 8, 0].map((s, i) => lerp(rib[i], v >> s & 255, k)); return c; };

  const api = {
    resize() {
      const b = cv.getBoundingClientRect(); W = b.width; H = b.height; k = dpr(2); cv.width = W * k; cv.height = H * k; tall = W / H < 1.05;
      RAD = tall ? Math.min(W * .37, H * .15) : Math.min(H * .345, W * .215); C = tall ? [W * .5, H * .335] : [W * .765, H * .395]; tie = [C[0], C[1] + RAD * (tall ? 1.24 : 1.29)]; layout();
    },
    frame(t, dt) {
      T = reduced ? 0 : t; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
      const want = n * PRICE; shown = reduced ? want : damp(shown, want, 9, dt); const v = PRICE * Math.round(shown / PRICE); if (+big.dataset.v !== v) { big.dataset.v = v; big.textContent = '€' + v; }
      for (const f of F) {
        if (reduced) { f.x = f.tx; f.y = f.ty; f.g = f.b = f.want; f.cs = f.s; if (f.next) { f.k = f.next; f.leaf = f.nleaf; f.next = null; } continue; }
        if (f.wait > 0) { f.wait -= dt; } else if (f.next) { f.b = Math.max(0, f.b - dt * 5.2); if (f.b <= 0) { f.k = f.next; f.leaf = f.nleaf; f.next = null; f.spin += 1; } }
        else { f.g = clamp(f.g + (f.want ? dt * 1.75 : -dt * 2.6)); f.b = clamp(f.b + (f.want && f.g > .62 ? dt * 1.35 : f.want ? 0 : -dt * 5)); }
        const G = 1 - (1 - f.g) ** 3, w = Math.sin(t * 1.1 + f.ph + f.x * .004) * RAD * .013, X = lerp((tie[0] - C[0]), f.tx, G) + w * (1 + f.r), Y = lerp(tie[1] - C[1] - 10, f.ty, G) + Math.cos(t * .9 + f.ph) * RAD * .006;
        const dx = C[0] + f.x - px, dy = C[1] + f.y - py, d = Math.hypot(dx, dy) || 1, push = smooth(RAD * .8, 0, d) * RAD * .20;
        f.vx += ((X + dx / d * push - f.x) * 85 - f.vx * 9.5) * dt; f.vy += ((Y + dy / d * push - f.y) * 85 - f.vy * 9.5) * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.cs = damp(f.cs ?? f.s, f.s, 6, dt);
      }
      const order = F.filter(f => f.g > .01 || f.want).sort((a, b) => b.r - a.r);
      order.forEach(f => stem(f)); ribbon(T);
      for (const f of order) {
        if (f.g < .05) continue; const bud = Math.min(1, f.g * 1.6), pop = 1 + Math.sin(clamp(f.b) * Math.PI) * .10, s = f.cs * (SIZE[f.k[0]] || 1) * lerp(.30, 1, smooth(0, .8, f.b)) * pop * bud;
        g.save(); g.translate(C[0] + f.x, C[1] + f.y); const lean = clamp(f.vx * .0016, -.35, .35), rad = Math.atan2(f.ty, f.tx || .001);
        const sq = 1 - .20 * f.r; g.rotate(rad); g.scale(sq, 1); g.rotate(-rad); g.rotate(lean); g.scale(s, s);
        if (f.b < .98) { g.save(); g.globalAlpha = 1 - smooth(.5, .98, f.b); cut(mk('bud', p => p.ellipse(0, 0, .34, .46, 0, 0, TAU)), f.leaf[1]); g.restore(); }
        const tilt = clamp(f.tx / RAD, -1, 1) * 1.1;
        if (f.b >= 1) { // fully open: draw once, then reuse
          const key = f.k[1].join() + (f.s | 0) + (tilt * 20 | 0) + k;
          if (f.key !== key && Math.abs(f.cs - f.s) < 1.5) { f.key = key; f.sp = sprite(f, f.s * (SIZE[f.k[0]] || 1), tilt); }
          if (f.key && f.sp.kind === f.k) { g.rotate(.05 * Math.sin(T + f.ph)); g.drawImage(f.sp.c, -1.35, -1.35, 2.7, 2.7); g.restore(); continue; }
        }
        if (f.b > .01) KIND[f.k[0]](f.k[1], f.b, f.spin, tilt);
        g.restore();
      }
      for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; b.vy += 210 * dt; b.vx *= .985; b.vy *= .975; b.x += (b.vx + Math.sin(b.t * 4 + b.a) * 55) * dt; b.y += b.vy * dt; b.a += b.w * dt; if (b.y > H + 60) { bits.splice(i, 1); continue; } g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(b.s * Math.cos(b.t * 3 + b.w), b.s); cut(petal('an', .60, .46), b.c); g.restore(); }
      g.save(); g.globalCompositeOperation = 'source-atop'; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = grain; g.fillRect(0, 0, cv.width, cv.height); g.restore();
    }, set, month, get n() { return n; }, get m() { return m; },
  };
  text(); set(n); return api;
}
