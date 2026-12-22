// Where people stand. For every question: one place per person, plus one spare place per group for the visitor.
import { count, groupOf, GROUPS, BINS, FIRST, HOMES, clock, seeded } from './people.js';

export const HALLS = {
  wide: { name: 'wide', N: 5000, W: 100, D: 56, top: -26, base: 14.5, gap: .6, paint: 2.1, ask: [24.6, 4.6], door: [48.6, 9], number: [94, 40, 1] },
  tall: { name: 'tall', N: 2000, W: 36, D: 58, top: -27.5, base: 16.5, gap: .58, paint: 1.75, ask: [25.6, 2.6], door: [16.9, 21], number: [33, 40, 2.7] },
};

// Outlines for the four ways to work, in a box one unit high, y down. Holes are cut with destination-out.
const PICS = [
  { w: .74, draw(c) {                                   // a person walking, mid-step
      c.beginPath(); c.arc(.42, .125, .125, 0, 7); c.fill(); limb(c, [[.40, .33], [.37, .60]], .24); limb(c, [[.40, .62], [.52, .78], [.56, .93]], .145); limb(c, [[.35, .62], [.27, .80], [.10, .93]], .145);
      limb(c, [[.44, .33], [.57, .46], [.67, .52]], .1); limb(c, [[.34, .33], [.20, .45], [.13, .57]], .1); limb(c, [[.56, .93], [.66, .93]], .12); } },
  { w: 1.66, draw(c) {                                  // a bike
      for (const x of [.36, 1.30]) { c.lineWidth = .125; c.beginPath(); c.arc(x, .655, .275, 0, 7); c.stroke(); }
      limb(c, [[.36, .655], [.60, .22]], .105); limb(c, [[.60, .30], [1.10, .27]], .105); limb(c, [[.36, .655], [.78, .67], [1.12, .30]], .105); limb(c, [[.78, .67], [.57, .16]], .105); limb(c, [[1.30, .655], [1.07, .1], [1.28, .07]], .105); limb(c, [[.44, .13], [.70, .13]], .125); } },
  { w: 1.72, draw(c) {                                  // a bus
      box(c, .02, .06, 1.68, .76, .1); for (const x of [.42, 1.30]) { c.beginPath(); c.arc(x, .82, .165, 0, 7); c.fill(); }
      c.globalCompositeOperation = 'destination-out'; for (const x of [.13, .46, .79, 1.12]) box(c, x, .18, .24, .25, .03); box(c, 1.45, .18, .16, .46, .03); for (const x of [.42, 1.30]) { c.lineWidth = .05; c.beginPath(); c.arc(x, .82, .195, 3.0, 6.42); c.stroke(); } c.globalCompositeOperation = 'source-over'; } },
  { w: 2.0, draw(c) {                                   // a car
      c.beginPath(); c.moveTo(.05, .74); c.lineTo(.05, .52); c.quadraticCurveTo(.06, .42, .2, .4); c.lineTo(.42, .37); c.lineTo(.64, .12); c.quadraticCurveTo(.69, .06, .79, .06); c.lineTo(1.24, .06); c.quadraticCurveTo(1.34, .06, 1.4, .13); c.lineTo(1.62, .37); c.lineTo(1.82, .43); c.quadraticCurveTo(1.96, .47, 1.96, .6); c.lineTo(1.96, .74); c.quadraticCurveTo(1.96, .8, 1.88, .8); c.lineTo(.12, .8); c.quadraticCurveTo(.05, .8, .05, .74); c.fill();
      for (const x of [.48, 1.52]) { c.beginPath(); c.arc(x, .79, .19, 0, 7); c.fill(); } c.globalCompositeOperation = 'destination-out'; poly(c, [[.60, .37], [.77, .18], [.94, .18], [.94, .37]]); poly(c, [[1.06, .37], [1.06, .18], [1.25, .18], [1.42, .37]]); for (const x of [.48, 1.52]) { c.lineWidth = .05; c.beginPath(); c.arc(x, .79, .22, 3.05, 6.37); c.stroke(); } c.globalCompositeOperation = 'source-over'; } },
];
const limb = (c, p, w) => { c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.stroke(); };
const box = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const poly = (c, p) => { c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.fill(); };

// Turn a drawing into a mask, then find the size at which exactly n people fit at their usual spacing.
function mask(w, h, draw) { const k = 420 / Math.max(w, h), cv = document.createElement('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k); const c = cv.getContext('2d', { willReadFrequently: true }); c.scale(k, k); draw(c); const d = c.getImageData(0, 0, cv.width, cv.height).data, W = cv.width, H = cv.height; return { w, h, in: (x, y) => { const i = Math.floor(x * k), j = Math.floor(y * k); return i >= 0 && j >= 0 && i < W && j < H && d[(j * W + i) * 4 + 3] > 127; } }; }
function pack(m, n, gap, cx, cz) {
  const row = gap * .866, fill = (s) => { const pts = [], w = m.w * s, h = m.h * s; for (let j = 0, z = row / 2; z < h; j++, z += row) for (let x = gap / 2 + (j % 2 ? gap / 2 : 0); x < w; x += gap) if (m.in(x / s, z / s)) pts.push([cx - w / 2 + x, cz - h / 2 + z]); return pts; };
  let lo = 1, hi = 90 / m.h; while (hi * m.w > 400) hi /= 2; for (let i = 0; i < 22; i++) { const s = (lo + hi) / 2; if (fill(s).length < n) lo = s; else hi = s; }
  const pts = fill(hi); while (pts.length > n) { pts.splice(Math.floor(pts.length * ((pts.length * .618) % 1)), 1); } return { pts, w: m.w * hi, h: m.h * hi };
}

export function numberShape(hall, text) {
  const [w, h, tall] = hall.number, size = 1, c0 = document.createElement('canvas').getContext('2d'); c0.font = `900 100px Overpass`; const m = c0.measureText(text), tw = (m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 100, up = m.actualBoundingBoxAscent / 100, dn = m.actualBoundingBoxDescent / 100;
  const shape = mask(tw, (up + dn) * tall, (c) => { c.scale(1, tall); c.font = `900 ${size}px Overpass`; c.lineWidth = .035; c.lineJoin = 'round'; c.save(); c.scale(.01, .01); c.font = '900 100px Overpass'; c.fillText(text, m.actualBoundingBoxLeft, up * 100); c.lineWidth = 2.5; c.strokeText(text, m.actualBoundingBoxLeft, up * 100); c.restore(); });
  let gap = hall.gap, p; do { p = pack(shape, hall.N, gap, 0, (hall.top + hall.base) / 2 + 3); gap *= .985; } while (p.w > w || p.h > h); return p;
}

export function chart(hall, town, q) {
  const N = hall.N, n = count(town, q), G = GROUPS[q], out = { q, n, group: new Uint8Array(N), slots: [], spare: [], labels: [], lines: [], rings: null }, r = seeded(77), W = hall.W, tall = hall.name === 'tall';
  for (let i = 0; i < N; i++) out.group[i] = groupOf[q](town, i);
  const L = (text, x, z, o = {}) => out.labels.push({ text, x, z, size: hall.paint, ...o }), zl = hall.base + hall.paint * .95;
  if (q === 'bed') {
    const pitch = (W - (tall ? 1.6 : 6)) / BINS, gap = tall ? .54 : hall.gap * .98, per = Math.floor((pitch * (tall ? .93 : .86)) / gap), row = gap * .866, x0 = -pitch * BINS / 2;
    for (let g = 0; g < G; g++) { const s = [], cx = x0 + pitch * (g + .5); for (let k = 0; k <= n[g]; k++) { const j = Math.floor(k / per); s.push([cx + ((k % per) - (per - 1) / 2 + (j % 2 ? .25 : -.25)) * gap, hall.base - .7 - j * row, 0]); } out.spare.push(s.pop()); out.slots.push(s); }
    for (let g = 0; g <= G; g++) { if (!tall || g % 2 === 1) L(clock(FIRST + g * 30), Math.max(-W / 2 + 2.6, Math.min(W / 2 - 2.6, x0 + pitch * g)), zl + .2); out.lines.push([x0 + pitch * g, hall.base - .1, x0 + pitch * g, hall.base + (tall && g % 2 === 0 ? .4 : .9)]); }
    out.lines.push([x0, hall.base - .1, x0 + pitch * BINS, hall.base - .1]); for (let k = 250; k < 1000; k += 250) { const z = hall.base - .7 - k / per * row; if (!tall && z > hall.top) { out.lines.push([x0, z, x0 + pitch * BINS, z, .5]); L(String(k), x0 + 1.4, z - .35, { size: 1.5, faint: 1 }); } }
  }
  if (q === 'work') {
    const names = ['Walk', 'Cycle', 'Bus', 'Car'], gap = hall.gap * .95, at = tall ? [[-10.4, -13], [6.6, -13], [-6.4, 1.4], [4.6, 15.8]] : [[-37.5, 14.4], [-5, -5.4], [31.5, -5.4], [11, 14.4]];
    PICS.forEach((p, g) => { const a = pack(mask(p.w, 1, p.draw), n[g] + 1, gap, 0, 0), [cx, foot] = at[g], dz = foot - a.h / 2; let best = 0; a.pts.forEach((s, i) => { if (s[1] > a.pts[best][1] + .01 || (Math.abs(s[1] - a.pts[best][1]) < .02 && Math.abs(s[0]) < Math.abs(a.pts[best][0]))) best = i; });
      const s = a.pts.map(([x, z]) => [x + cx, z + dz, 0]); out.spare.push(s.splice(best, 1)[0]); out.slots.push(s); L(names[g], cx, foot + hall.paint * .95 + .1); out.lines.push([cx - a.w / 2, foot + .15, cx + a.w / 2, foot + .15]); });
  }
  if (q === 'home') {
    // people of one home stand in a ring and face each other
    const cell = [0, .8, 1.36, 1.62, 1.72, 1.86, 2.0], rad = [0, 0, .34, .44, .5, .58, .66], k0 = tall ? .87 : .98, by = [[], [], [], [], []]; town.houses.forEach((h, i) => by[Math.min(h.length, HOMES) - 1].push(i));
    const area = by.map((l) => l.reduce((a, i) => { const s = town.houses[i].length; return a + (cell[s] * k0) ** 2 * .9; }, 0)), total = area.reduce((a, b) => a + b, 0), pad = tall ? .7 : 1.6, usable = W - 2.4 - pad * (HOMES - 1); let x = -W / 2 + 1.2; out.rings = [];
    by.forEach((list, g) => { const w = usable * area[g] / total, c = cell[g === 4 ? 5 : g + 1] * k0 * (g === 4 ? 1.03 : 1), per = Math.max(1, Math.floor(w / c)), dx = w / per, rowz = c * .88; list.forEach((h, k) => { const j = Math.floor(k / per), m = town.houses[h].length; out.rings.push({ h, g, x: x + dx * ((k % per) + .5 + (j % 2 ? .2 : -.2)), z: hall.base - 1 - j * rowz, r: rad[m] * k0 * (tall ? .98 : 1), a: r() * 6.28 }); });
      const j = Math.floor(list.length / per); out.spare.push([x + dx * ((list.length % per) + .5), hall.base - 1 - j * rowz, 0]); L(g === 0 ? 'Alone' : g === 4 ? (tall ? '5+' : '5 or more') : String(g + 1), x + w / 2, zl); out.lines.push([x, hall.base + .1, x + w, hall.base + .1]); x += w + pad; });
  }
  if (q === 'door') {
    const gap = hall.gap, row = gap * .866, depth = tall ? 30 : 25, mid = tall ? 4 : 12, rows = Math.floor(depth / row), area = (N + 2) / rows, usable = area * gap; let x = -(usable + mid) / 2;
    for (let g = 0; g < 2; g++) { const cols = Math.ceil((n[g] + 1) / rows), s = [], x0 = x, w = cols * gap; for (let k = 0; k <= n[g]; k++) { const c = Math.floor(k / rows), j = k % rows; s.push([g ? x0 + w - (c + .5 + (j % 2 ? .25 : -.25)) * gap : x0 + (c + .5 + (j % 2 ? .25 : -.25)) * gap, hall.base - .9 - j * row, g ? -Math.PI / 2 : Math.PI / 2]); } let b = 0; s.forEach((p, i) => { if (p[1] > s[b][1] + .01) b = i; }); const at = g ? s.findIndex((p) => p[1] > hall.base - 1 && p[0] < x0 + gap * 1.2) : -1; out.spare.push(s.splice(at >= 0 ? at : b, 1)[0]); out.slots.push(s);
      L(g ? 'Not yet' : 'Yes', x0 + w / 2, zl); out.lines.push([x0, hall.base + .1, x0 + w, hall.base + .1]); x += w + mid; }
    out.lines.push([(out.lines[0][2] + out.lines[1][0]) / 2, hall.top, (out.lines[0][2] + out.lines[1][0]) / 2, hall.base]);
  }
  return out;
}

// Send people to places so that few of them cross: split both sets in half along the same line, again and again.
export function match(people, px, pz, slots, put) {
  const go = (P, S) => { const n = P.length; if (!n) return; if (n === 1) { put(P[0], S[0]); return; } let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const s of S) { a = Math.min(a, s[0]); b = Math.max(b, s[0]); c = Math.min(c, s[1]); d = Math.max(d, s[1]); } const onX = b - a > d - c, p = onX ? px : pz, k = onX ? 0 : 1; P.sort((u, v) => p[u] - p[v]); S.sort((u, v) => u[k] - v[k]); const m = n >> 1; go(P.slice(0, m), S.slice(0, m)); go(P.slice(m), S.slice(m)); };
  go([...people], [...slots]);
}
