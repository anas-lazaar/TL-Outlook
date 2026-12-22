// The camera is one number, z, that keeps growing: the logarithm of the zoom. Equal steps of z look like equal speed.
// Every world has one opening, and the next world sits in it: a place, a size and an angle.
// Follow the openings round and round and they close in on one single point. The camera never looks anywhere else,
// so there is no turn, no change of speed and no moment where one world becomes the next.
const TAU = Math.PI * 2, sm = (x) => x * x * (3 - 2 * x);
export function makeCamera(holes) { // holes: [{ x, y, size, turn }], size = how many times smaller the next world is
  const N = holes.length, cum = [0], tilt = [0]; for (const h of holes) { cum.push(cum[cum.length - 1] + Math.log(h.size)); tilt.push(tilt[tilt.length - 1] + h.turn); }
  const total = cum[N]; if (Math.abs(tilt[N]) > 1e-9) throw new Error('the turns must add up to nothing');
  const into = (h, [x, y]) => { const c = Math.cos(h.turn) / h.size, s = Math.sin(h.turn) / h.size; return [h.x + c * x - s * y, h.y + s * x + c * y]; };
  const point = Array.from({ length: N }, (_, i) => { let p = [0, 0]; for (let k = i + N * 4 - 1; k >= i; k--) p = into(holes[k % N], p); return p; });
  const wrap = (z) => ((z % total) + total) % total;
  function where(z) { z = wrap(z); let i = 0; while (i < N - 1 && z >= cum[i + 1]) i++; return { i, f: (z - cum[i]) / (cum[i + 1] - cum[i]) }; }
  // The picture of world i + n as a canvas matrix [a, b, c, d, e, f]. base = pixels per unit when a world is at home, (sx, sy) = where the point is.
  function matrix(z, n, base, sx, sy) { const { i, f } = where(z), k = ((i + n) % N + N) % N, lap = Math.floor((i + n) / N), scale = base * Math.exp(wrap(z) - cum[k] - lap * total), lean = tilt[i] + (tilt[i + 1] - tilt[i]) * sm(f), a = tilt[k] - lean, c = Math.cos(a) * scale, s = Math.sin(a) * scale, [px, py] = point[k]; return { k, scale, m: [c, s, -s, c, sx - c * px + s * py, sy - s * px - c * py] }; }
  return { N, cum, total, point, wrap, where, matrix, into };
}
