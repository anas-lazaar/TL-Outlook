// Draws the worlds inside each other, from the outermost one that can still be seen down to the ones too small to see.
import { makeCamera } from './camera.js';
import { Pen, INK } from './pen.js';
import { WORLDS } from './worlds.js';
export const camera = makeCamera(WORLDS.map((w) => w.hole));
const holePath = WORLDS.map((w) => { const p = new Path2D(); w.hole.shape.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; });
export function makeView(canvas, font = 'Literata') {
  const ctx = canvas.getContext('2d', { alpha: false }), pen = new Pen(ctx); let W = 1, H = 1, dpr = 1, grain = null;
  const covers = (shape, m) => { const [a, b, c, d, e, f] = m, det = a * d - b * c, inv = (x, y) => [(d * (x - e) - c * (y - f)) / det, (a * (y - f) - b * (x - e)) / det]; const q = []; for (let i = 0; i < 6; i++) q.push([W * i / 5, 0], [W * i / 5, H], [0, H * i / 5], [W, H * i / 5]); return q.every(([sx, sy]) => { const [x, y] = inv(sx, sy); let hit = false; for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) { const [xa, ya] = shape[i], [xb, yb] = shape[j]; if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) hit = !hit; } return hit; }); };
  function paper() { const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), d = g.createImageData(S, S); let s = 9; const r = () => ((s = s * 16807 % 2147483647) / 2147483647), n = new Float32Array(S * S); for (let i = 0; i < S * S; i++) n[i] = r(); for (let i = 0; i < S * S; i++) { const x = i % S, y = (i / S) | 0, v = (n[i] + n[y * S + (x + 1) % S] + n[((y + 1) % S) * S + x]) / 3, k = 205 + v * 62 - (n[(i * 7) % (S * S)] > .996 ? 34 : 0); d.data[i * 4] = Math.min(255, k + 3); d.data[i * 4 + 1] = Math.min(255, k); d.data[i * 4 + 2] = Math.min(255, k - 6); d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0); grain = ctx.createPattern(c, 'repeat'); }
  const spots = { x: .5, y: .5, base: 1 };
  return { ctx, spots,
    size(w, h, k) { W = canvas.width = Math.round(w * k); H = canvas.height = Math.round(h * k); dpr = k; paper(); },
    place(x, y, base) { spots.x = x; spots.y = y; spots.base = base; },
    // z = the camera, t = seconds for the small movements, mood(k) = how the cat of world k feels
    draw(z, t, mood = () => ({})) {
      z = Math.round(camera.wrap(z) * 1e9) / 1e9; t = Math.round(((t % 15) + 15) % 15 * 1e6) / 1e6; // one round later is exactly the same picture
      const sx = spots.x * W, sy = spots.y * H, base = spots.base * dpr, list = []; for (let n = -2; n < 7; n++) { const q = camera.matrix(z, n, base, sx, sy); if (q.scale * 1600 < 1.5 * dpr) break; list.push(q); } let from = 0; for (let i = 1; i < list.length; i++) if (covers(WORLDS[(list[i].k + 5) % 6].hole.shape, list[i].m)) from = i;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = WORLDS[list[from].k].back; ctx.fillRect(0, 0, W, H);
      const go = (i) => { const q = list[i], w = WORLDS[q.k], m = mood(q.k), next = list[i + 1]; ctx.save(); pen.start(q.m, q.scale, t, dpr); w.draw(pen, m, font); ctx.restore(); if (next) { ctx.save(); ctx.setTransform(...next.m); ctx.clip(holePath[q.k]); go(i + 1); ctx.restore(); } ctx.save(); pen.start(q.m, q.scale, t, dpr); w.front(pen, m, font); ctx.restore(); }; go(from);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'multiply'; grain.setTransform(new DOMMatrix().scale(Math.max(1, dpr * .75))); ctx.fillStyle = grain; ctx.globalAlpha = .5; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; this.list = list.slice(from);
    },
    // Where the cat of each world is on the canvas, nearest world first
    cats() { return (this.list || []).map((q) => { const c = WORLDS[q.k].cat, [a, b, cc, d, e, f] = q.m, y = c.big ? c.y : c.y - c.size * .5; return { k: q.k, x: (a * c.x + cc * y + e) / dpr, y: (b * c.x + d * y + f) / dpr, r: c.size * .55 * q.scale / dpr }; }); } };
}
export { INK };
