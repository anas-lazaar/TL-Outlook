// Five inks and a pair of scissors. Shapes are cut once, with slightly uneven edges, and kept as paths.
export const INK = { navy: '#1b2a57', tomato: '#e14b32', butter: '#f5c14e', mint: '#8ccdb2', paper: '#f8f1e1' };
const TAU = Math.PI * 2; let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const setSeed = (n) => { seed = n; };
export function mixed(a, b, t) { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(INK[a] || a), y = p(INK[b] || b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }

// Straight-ish shapes: every edge wanders a little, corners stay corners.
export function cut(pts, wander = 1.2, step = 46) { const p = new Path2D(), n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, m = Math.max(1, Math.round(l / step)); if (!i) p.moveTo(a[0], a[1]); for (let k = 1; k <= m; k++) { const u = k / m, w = k < m ? (rnd() - .5) * 2 * wander : 0; p.lineTo(a[0] + dx * u - dy / l * w, a[1] + dy * u + dx / l * w); } } p.closePath(); return p; }
// Round shapes: a curve through the points, each a little off.
export function curve(pts, wander = 0, closed = true) { const q = pts.map(([x, y]) => [x + (rnd() - .5) * 2 * wander, y + (rnd() - .5) * 2 * wander]), p = new Path2D(), n = q.length, at = (i) => closed ? q[(i + n) % n] : q[Math.min(n - 1, Math.max(0, i))]; p.moveTo(q[0][0], q[0][1]); for (let i = 0; i < (closed ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } if (closed) p.closePath(); return p; }
export function oval(x, y, rx, ry = rx, wander = .012, n = 14) { const o = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + .2, k = 1 + (rnd() - .5) * 2 * wander; o.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); } return curve(o); }
export const box = (x, y, w, h, wander = 1, lean = 0) => cut([[x + lean, y], [x + w + lean * .6, y + lean * .1], [x + w, y + h], [x, y + h]], wander);
export const join = (...ps) => { const p = new Path2D(); for (const q of ps) p.addPath(q); return p; };

export class Pen {
  constructor(ctx) { this.g = ctx; this.t = 0; this.k = 1; this.pat = {}; const S = 192; seed = 77; for (const [name, ink] of Object.entries(INK)) { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), d = x.createImageData(S, S), v = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)), f = new Float32Array(S * S); for (let i = 0; i < S * S; i++) f[i] = rnd(); for (let i = 0; i < S * S; i++) { const X = i % S, Y = (i / S) | 0; let s = 0; for (const [a, b, w] of [[0, 0, .34], [1, 0, .2], [0, 1, .2], [1, 1, .14], [2, 1, .12]]) s += f[((Y + b) % S) * S + (X + a) % S] * w; d.data[i * 4] = v[0]; d.data[i * 4 + 1] = v[1]; d.data[i * 4 + 2] = v[2]; d.data[i * 4 + 3] = s > .5 ? 255 : s > .46 ? 120 : 0; } x.putImageData(d, 0, 0); this.pat[name] = ctx.createPattern(c, 'repeat'); } }
  start(m, scale, t, dpr) { this.g.setTransform(...m); this.k = scale; this.t = t; this.dpr = dpr; }
  // All movement repeats after 15 seconds, and one round takes 30, so a round ends exactly where it began.
  wave(n, phase = 0) { return Math.sin(TAU * (n * this.t / 15 + phase)); }
  cycle(n, phase = 0) { const u = n * this.t / 15 + phase; return u - Math.floor(u); }
  small(size) { return size * this.k < 1.1 * this.dpr; }
  fill(path, ink, a = 1) { const g = this.g; g.globalAlpha = a; g.fillStyle = INK[ink] || ink; g.fill(path); g.globalAlpha = 1; }
  over(path, ink, a = 1) { const g = this.g; g.globalCompositeOperation = 'multiply'; this.fill(path, ink, a); g.globalCompositeOperation = 'source-over'; }
  // Crayon: a grain that stays still on the screen, like the paper it is printed on.
  crayon(path, ink, a = 1, over = false) { const g = this.g, p = this.pat[ink], m = g.getTransform().inverse(); p.setTransform(m.scale(this.dpr * .8)); if (over) g.globalCompositeOperation = 'multiply'; g.globalAlpha = a; g.fillStyle = p; g.fill(path); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  line(path, ink, w, a = 1) { if (w * this.k < .28 * this.dpr) return; const g = this.g; g.globalAlpha = a; g.strokeStyle = INK[ink] || ink; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(path); g.globalAlpha = 1; }
  at(x, y, turn, size, fn) { const g = this.g, k = this.k; g.save(); g.translate(x, y); if (turn) g.rotate(turn); if (size !== 1) { g.scale(size, size); this.k = k * size; } fn(); this.k = k; g.restore(); }
  clip(path, fn) { const g = this.g; g.save(); g.clip(path); fn(); g.restore(); }
  waves(y, x0, x1, high, long, shift, bottom, ink, a = 1) { const p = new Path2D(); p.moveTo(x0, bottom); p.lineTo(x0, y); const n = Math.ceil((x1 - x0) / long) + 2, off = ((shift % 1) + 1) % 1 * long; for (let i = -1; i < n; i++) { const x = x0 + i * long + off; p.quadraticCurveTo(x + long * .5, y + high, x + long, y - high * .35); } p.lineTo(x1 + long, bottom); p.closePath(); this.fill(p, ink, a); return p; }
}
