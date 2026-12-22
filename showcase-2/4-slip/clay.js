// The clay. Centimetres, grams, seconds. 500 g go on the wheel and 500 g stay there.
// The wall is a line of rows from the wheel to the rim. A row knows its radius, its length and how much clay it
// owns; its thickness is whatever that clay can cover. Widen it and it gets thinner and shorter. Raise it and it gets thinner.
export const ROWS = 160, TURNS = 64, FINE = 256, DENSITY = 1.9, WEIGHT = 500, SHRINK = .88, THIN = .3;
const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), VOLUME = WEIGHT / DENSITY;
const give0 = (g) => { let i = 0; while (i < g.length - 1 && g[i + 1] < .12) i++; return i; };
export function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export class Clay {
  constructor() { this.r = new Float64Array(ROWS); this.y = new Float64Array(ROWS); this.t = new Float64Array(ROWS); this.L = new Float64Array(ROWS); this.V = new Float64Array(ROWS); this.pos = new Float32Array(TURNS * ROWS * 4); this.dent = new Float32Array(FINE * ROWS); this.skin = new Uint8Array(FINE * ROWS * 4); this.out = new Float32Array(FINE * ROWS); this.ins = new Float32Array(FINE * ROWS); this.wet = new Float32Array(FINE * ROWS); this.reset(); }

  reset() {
    const { r, L, V } = this; this.floorV = 46; const wall = VOLUME - this.floorV; this.rise = 0; this.turn = 0; this.spin = 6.2; this.wob = 0; this.wobA = 0; this.jerk = 0; this.fallen = null; this.fallT = 0; this.thin = 0; this.thinnest = 1; this.dented = true; this.moist = 1; this.glazed = 0;
    for (let j = 0; j < ROWS; j++) { r[j] = 5.7 - .5 * j / ROWS; L[j] = 4.6 / ROWS; V[j] = wall / ROWS; } this.dent.fill(0); this.out.fill(0); this.ins.fill(0); this.wet.fill(1);
    const rnd = seeded(3); for (let j = 0; j < ROWS; j++) for (let k = 0; k < FINE; k++) this.dent[j * FINE + k] = .018 * Math.sin((j / ROWS * 21 + k / FINE) * TAU) * (.6 + .4 * Math.sin(j * .31 + 1)); this.drip = new Float32Array(FINE); for (let q = 0; q < 26; q++) { const c = rnd() * FINE, w = 2.2 + rnd() * 5, h = .35 + rnd() * .65; for (let k = 0; k < FINE; k++) { let d = Math.abs(k - c); d = Math.min(d, FINE - d); this.drip[k] = Math.max(this.drip[k], h * Math.exp(-d * d / w / w)); } }
    this.shape(); this.skinDirty = true;
  }

  // From radius and length: height and thickness.
  shape() {
    const { r, y, t, L, V } = this; let h = 0; y[0] = 0;
    for (let j = 0; j < ROWS - 1; j++) { const d = r[j + 1] - r[j], a = Math.abs(d); if (a > L[j] * .985) L[j] = a / .985; h += Math.sqrt(Math.max(L[j] * L[j] - d * d, 0)); y[j + 1] = h; t[j] = V[j] / (TAU * (r[j] + r[j + 1]) / 2 * L[j]); }
    L[ROWS - 1] = L[ROWS - 2]; const j = ROWS - 1; t[j] = t[j - 1]; const ri = Math.max(.4, r[0] - t[0] / 2); this.floor = this.floorV / (Math.PI * ri * ri);
  }
  // Clay creeps from thick to thin, and none is lost.
  settle(k) { const { V, t, r, L } = this; for (let pass = 0; pass < 2; pass++) for (let j = 0; j < ROWS - 2; j++) { const q = (t[j] - t[j + 1]) * k * TAU * r[j] * L[j] * .5; V[j] -= q; V[j + 1] += q; } }

  // The finger holds one row of clay and moves it to radius R and height Y.
  pull(row, R, Y, dt, angle, strength = 1) {
    if (this.fallen || this.rise < 1) return; const { r, L, y } = this, j0 = clamp(Math.round(row), 1, ROWS - 1), k = (1 - Math.exp(-dt * 8.5 * strength)) * clamp((this.thinnest - .27) / .15, .3, 1), y0 = y[j0], total = Math.max(1, y[ROWS - 1]);
    let dr = clamp((clamp(R, .9, 14) - r[j0]) * k, -.34, .34); const base = j0 / ROWS; this.jerk = Math.max(this.jerk, Math.min(1, Math.abs(dr) * 2.2));
    const old = Float64Array.from(r); for (let j = 0; j < ROWS; j++) { const d = (j - j0) / ROWS, lean = clamp((base - .55) / .35, 0, 1) * .9, top = d >= 0 ? lean / .9 : 0, w = d < 0 ? mix(Math.exp(-d * d / .034), (j / j0) ** 1.25, lean) : mix(.2 * base + (1 - .2 * base) * Math.exp(-d * d / .07), 1 + d * .6, top), foot = clamp(j / ROWS / .1, 0, 1); r[j] = Math.max(.85, r[j] + dr * w * (.24 + .76 * foot * foot * (3 - 2 * foot))); }
    for (let n = 0; n < 5; n++) { let p = r[0]; for (let j = 1; j < ROWS - 1; j++) { const v = r[j]; r[j] += .24 * (p + r[j + 1] - 2 * v) * Math.exp(-(((j - j0) / 44) ** 2)); p = v; } }
    for (let j = 0; j < ROWS; j++) { const s = r[j] / old[j]; if (s !== 1) L[j] *= s ** -.8; }
    // raising stretches what is below the finger, pressing down packs it together
    const want = clamp(Y, .8, 23), s = clamp(1 + (want - y0) / Math.max(1.2, y0) * k, .955, 1.045); if (y0 > .6) for (let j = 0; j < ROWS; j++) { const w = j < j0 ? 1 : Math.exp(-(((j - j0) / 16) ** 2)); L[j] *= 1 + (s - 1) * w; } this.jerk = Math.max(this.jerk, Math.min(1, Math.abs(s - 1) * 9));
    this.shape(); this.settle(.3); this.shape(); this.touch(j0, angle, dt, .024 + Math.min(.03, Math.abs(dr) * .25)); void total;
  }
  // Press the middle: the floor gets thinner and its clay goes into the wall.
  press(dt) { if (this.fallen || this.rise < 1) return; const min = .55 * Math.PI * (this.r[0] - this.t[0] / 2) ** 2, q = Math.min(26 * dt, Math.max(0, this.floorV - min)); this.floorV -= q; for (let j = 0; j < 50; j++) { this.V[j] += q / 50; this.L[j] *= 1 + q / 50 / this.V[j] * .6; } this.shape(); this.settle(.08); this.shape(); this.wetness = 1; }

  // A finger leaves a groove and a wet streak on the part of the wall that passes under it.
  touch(j0, angle, dt, depth) {
    const { dent, wet } = this, a0 = angle - this.turn, span = Math.max(1, Math.ceil(this.spin * dt / TAU * FINE)), c = ((a0 / TAU % 1) + 1) % 1 * FINE;
    for (let s = -3; s <= span + 3; s++) { const k = ((Math.round(c + s) % FINE) + FINE) % FINE; for (let d = -9; d <= 9; d++) { const j = j0 + d; if (j < 1 || j >= ROWS) continue; const i = j * FINE + k, g = Math.exp(-d * d / 9), ridge = Math.exp(-((Math.abs(d) - 5) ** 2) / 5); dent[i] += ((-depth * g + depth * .42 * ridge) - dent[i]) * .3 * Math.max(g, ridge * .7); wet[i] = Math.min(1.35, wet[i] + .35 * Math.exp(-d * d / 30)); } } this.dented = true; this.skinDirty = true;
  }

  // What is on the wheel now. Capacity is the real volume inside, up to the rim.
  measure(scale = 1) {
    const { r, y, t } = this; let W = 0, C = 0, belly = 0; const inner = (j) => { const a = Math.max(0, j - 1), b = Math.min(ROWS - 1, j + 1), dy = y[b] - y[a], l = Math.hypot(r[b] - r[a], dy) || 1; return [Math.max(0, r[j] - t[j] / 2 * dy / l), y[j] + t[j] / 2 * (r[b] - r[a]) / l]; };
    let [pr, py] = inner(0); for (let j = 0; j < ROWS; j++) { const o = r[j] + t[j] / 2; if (o > W) { W = o; belly = j; } const [ir, iy] = inner(j); const a = Math.max(py, this.floor), b = Math.max(iy, this.floor); C += Math.PI * (pr * pr + pr * ir + ir * ir) / 3 * (b - a); pr = ir; py = iy; }
    let neck = W, thin = 9; for (let j = belly; j < ROWS; j++) neck = Math.min(neck, r[j] + t[j] / 2); for (let j = 4; j < ROWS - 2; j++) thin = Math.min(thin, t[j]); const rim = r[ROWS - 1] + t[ROWS - 1] / 2, s3 = scale ** 3;
    return { height: (y[ROWS - 1] + t[ROWS - 1] / 2) * scale, width: 2 * W * scale, rim: 2 * rim * scale, neck: 2 * neck * scale, capacity: Math.max(0, C) * s3, thinnest: thin * scale, grams: this.weight() };
  }
  weight() { const { r, t, L } = this; let v = this.floorV; for (let j = 0; j < ROWS - 1; j++) v += Math.PI * (r[j] + r[j + 1]) * t[j] * L[j]; return v * DENSITY + this.V[ROWS - 1] * DENSITY; }

  step(dt, held) {
    this.turn += this.spin * dt; if (this.rise < 1) { this.rise = Math.min(1, this.rise + dt / 1.7); const e = this.rise, k = e * e * (3 - 2 * e), swell = Math.sin(e * Math.PI) * .22; for (let j = 0; j < ROWS; j++) { const u = j / ROWS; this.r[j] = (5.7 - .5 * u) * (1 - k) + (4.16 + .12 * Math.cos(u * 5.2)) * k - swell * Math.sin(u * 7 - e * 5); this.L[j] = (4.6 + (10.1 - 4.6) * k) / ROWS; } this.shape(); }
    this.jerk *= Math.exp(-dt * 5); const thin = this.fallen ? 9 : Math.min(...this.t.subarray(6, ROWS - 3)); this.wob += (this.jerk * .11 + clamp((.42 - thin) * 1.6, 0, .22) - this.wob) * (1 - Math.exp(-dt * 2.2)); this.thinnest = thin;
    if (!this.fallen && this.rise >= 1) { this.thin = thin < THIN ? this.thin + dt : 0; if (this.thin > .1) this.fall(); }
    if (this.fallen) this.falling(dt); else if (this.rise >= 1 && !this.glazed) { this.settle(.12); this.shape(); } const dry = Math.exp(-dt * .16); if (!this.glazed) { for (let i = 0; i < this.wet.length; i++) if (this.wet[i] > .55) this.wet[i] = .55 + (this.wet[i] - .55) * dry; } this.skinDirty = true; void held;
  }

  /* ---------- too thin ---------- */
  // The wall lets go: 64 strands of soft clay fold over the weakest row and lie down on the wheel.
  fall() {
    const M = 40, f = { M, x: new Float32Array(TURNS * M), h: new Float32Array(TURNS * M), px: new Float32Array(TURNS * M), ph: new Float32Array(TURNS * M), len: new Float32Array(M), push: new Float32Array(TURNS), size: new Float32Array(TURNS).fill(1), give: new Float32Array(M) }; let weak = 6; for (let j = 6; j < ROWS - 3; j++) if (this.t[j] < this.t[weak]) weak = j; weak = clamp(weak * .75, 10, ROWS * .55) / ROWS * M; const r = seeded(Math.round(this.turn * 100)), p1 = r() * TAU, p2 = r() * TAU, p3 = r() * TAU, wide = this.r[ROWS - 1] > this.r[0] * 1.02 ? .35 : 0;
    for (let i = 0; i < M; i++) { const j = i / (M - 1) * (ROWS - 1), a = Math.floor(j), b = Math.min(ROWS - 1, a + 1), u = j - a; for (let k = 0; k < TURNS; k++) { const q = k * M + i; f.x[q] = f.px[q] = this.r[a] * (1 - u) + this.r[b] * u; f.h[q] = f.ph[q] = this.y[a] * (1 - u) + this.y[b] * u; } f.give[i] = clamp((i - weak * .55) / (weak * .9), 0, 1); if (i) f.len[i] = Math.hypot(f.x[i] - f.x[i - 1], f.h[i] - f.h[i - 1]); }
    for (let k = 0; k < TURNS; k++) { const a = k / TURNS * TAU; f.push[k] = Math.max(.3, .95 + wide + .42 * Math.sin(2 * a + p1) + .3 * Math.sin(3 * a + p2) + .16 * Math.sin(5 * a + p3)); f.end = f.end || new Float32Array(TURNS); f.end[k] = .84 + .16 * Math.sin(2 * a + p2) + .13 * Math.sin(3 * a + p3) + .08 * Math.sin(7 * a + p1); } f.edge = Math.max(2, give0(f.give)); f.outer = 0; f.inner = 99; for (let i = 0; i <= f.edge; i++) { f.outer = Math.max(f.outer, f.x[i]); f.inner = Math.min(f.inner, f.x[i]); } this.fallen = f; this.fallT = 0; }
  falling(dt) {
    const f = this.fallen, { M, x, h, px, ph, len, push, give, size } = f; this.fallT += dt; this.spin = 6.2 * Math.exp(-this.fallT * 1.5); if (this.spin < .02) this.spin = 0; if (this.fallT > 5) return;
    { for (let k = 0; k < TURNS; k++) size[k] += (f.end[k] - size[k]) * Math.min(1, dt * 1.8); let reach = 0; for (let i = f.edge + 1; i < M; i++) reach += len[i]; if (reach > 11) { const q = 1 - dt * 1.5; for (let i = f.edge + 1; i < M; i++) len[i] *= q; } }
    const n = 2, s = Math.min(dt, .03) / n, damp = Math.exp(-s * 4.2); for (let q = 0; q < n; q++) {
      for (let k = 0; k < TURNS; k++) for (let i = 2; i < M; i++) { const a = k * M + i, g = give[i], vx = (x[a] - px[a]) * damp, vh = (h[a] - ph[a]) * damp; px[a] = x[a]; ph[a] = h[a]; const out = x[a] < f.outer + .4 + 1.7 * push[k] && h[a] > h[k * M + f.edge] ? 1 : 0; x[a] += (vx + push[k] * 170 * g * out * (.25 + .75 * i / M) * s * s) * (g > 0 ? 1 : 0); h[a] += (vh - 420 * g * s * s) * (g > 0 ? 1 : 0); }
      for (let it = 0; it < 9; it++) for (let k = 0; k < TURNS; k++) { const K = k * M; for (let i = 2; i < M; i++) { const a = K + i, b = a - 1, dx = x[a] - x[b], dh = h[a] - h[b], d = Math.hypot(dx, dh) || 1e-4, e = (d - len[i] * size[k]) / d, wb = give[i - 1] / (give[i] + give[i - 1] + 1e-3) * .5; x[a] -= dx * e * (1 - wb); h[a] -= dh * e * (1 - wb); x[b] += dx * e * wb; h[b] += dh * e * wb; if (i > 2) { const c = a - 2, mx = (x[a] + x[c]) / 2 - x[b], mh = (h[a] + h[c]) / 2 - h[b], w = .16; x[b] += mx * w * give[i - 1]; h[b] += mh * w * give[i - 1]; x[a] -= mx * w * .5; h[a] -= mh * w * .5; } if (h[a] < .34) { h[a] = .34; px[a] += (x[a] - px[a]) * .35; } if (x[a] < .5) x[a] = .5; if (i > f.edge + 1 && h[a] < h[K + f.edge]) { if (push[k] > 0) { if (x[a] < f.outer + .7) x[a] = px[a] = f.outer + .7; } else if (x[a] > f.inner - .8) x[a] = Math.max(.5, f.inner - .8); } } }
      for (let i = 2; i < M; i++) for (let k = 0; k < TURNS; k++) { const a = k * M + i, b = ((k + 1) % TURNS) * M + i, c = ((k + TURNS - 1) % TURNS) * M + i, w = .10 * give[i]; x[a] += ((x[b] + x[c]) / 2 - x[a]) * w; h[a] += ((h[b] + h[c]) / 2 - h[a]) * w; } }
  }

  /* ---------- glaze ---------- */
  pour(row, angle, dt, inside) { const c = (((angle - this.turn) / TAU % 1) + 1) % 1 * FINE, span = Math.ceil(this.spin * dt / TAU * FINE), j0 = clamp(Math.round(row), 3, ROWS - 1); this.glazed = 1; for (let s = -7; s <= span + 7; s++) { const e = s < 0 ? s : s > span ? s - span : 0, k = ((Math.round(c + s) % FINE) + FINE) % FINE; for (let d = -7; d <= 7; d++) { const j = clamp(j0 + d, 0, ROWS - 1), w = Math.exp(-(e * e) / 16 - d * d / 14) * dt; this.out[j * FINE + k] += 24 * w; if (inside || j0 > ROWS - 14) this.ins[j * FINE + k] += 17 * w; } if (j0 > ROWS * .82) for (let j = j0; j < ROWS; j++) { const w = Math.exp(-(e * e) / 16) * dt * 11, i = j * FINE + k; if (this.out[i] < .75) this.out[i] += w; if (j > ROWS - 16 && this.ins[i] < .75) this.ins[i] += w; } } }
  // It runs down, slower where it is thin, collects in the grooves and stops above the foot.
  flow(dt) {
    const { out, ins, dent, drip } = this, hold0 = .40; for (const g of [out, ins]) { const inner = g === ins; for (let j = 1; j < ROWS; j++) { const stop = j / ROWS, A = j * FINE, B = A - FINE; for (let k = 0; k < FINE; k++) { const v = g[A + k]; if (v < hold0) continue; const foot = inner ? 1 : clamp((stop - .10 + drip[k] * .055) / .05, 0, 1); if (foot <= 0) continue; const thick = Math.min(v, 2.2), groove = clamp(1 + dent[A + k] * 9, .35, 1.4), q = Math.min((v - hold0) * .85, (thick - hold0) * (thick - hold0 + .1) * (.85 + .95 * drip[k]) * groove * foot * dt * 70); g[A + k] -= q; g[B + k] += q; } } if (inner) for (let k = 0; k < FINE; k++) g[k] = Math.min(g[k], 1.1);
      for (let j = 0; j < ROWS; j += 1) { const A = j * FINE; let p = g[A + FINE - 1]; for (let k = 0; k < FINE; k++) { const v = g[A + k]; g[A + k] += .035 * (p + g[A + (k + 1) % FINE] - 2 * v); p = v; } } } this.skinDirty = true; }
  coverage() { let n = 0; for (let j = 24; j < ROWS; j += 4) for (let k = 0; k < FINE; k += 4) if (this.out[j * FINE + k] > .1) n++; return n / (Math.ceil((ROWS - 24) / 4) * FINE / 4); }

  /* ---------- for the picture ---------- */
  fill() {
    const { pos, r, y, t } = this;
    if (!this.fallen) { for (let j = 0; j < ROWS; j++) { const a = Math.max(0, j - 1), b = Math.min(ROWS - 1, j + 1), i = j * TURNS * 4; pos[i] = r[j]; pos[i + 1] = y[j]; pos[i + 2] = Math.min(t[j], r[j] * 1.7); pos[i + 3] = Math.atan2(-(r[b] - r[a]), y[b] - y[a]); } return; }
    const { M, x, h } = this.fallen;
    for (let k = 0; k < TURNS; k++) { for (let j = 0; j < ROWS; j++) { const u = j / (ROWS - 1) * (M - 1), a = Math.min(M - 2, Math.floor(u)), f = u - a, q = k * M, p0 = q + Math.max(a - 1, 0), p1 = q + a, p2 = p1 + 1, p3 = q + Math.min(a + 2, M - 1), f2 = f * f, f3 = f2 * f, w0 = -.5 * f + f2 - .5 * f3, w1 = 1 - 2.5 * f2 + 1.5 * f3, w2 = .5 * f + 2 * f2 - 1.5 * f3, w3 = -.5 * f2 + .5 * f3, i = (j * TURNS + k) * 4;
      const d0 = -.5 + 2 * f - 1.5 * f2, d1 = -5 * f + 4.5 * f2, d2 = .5 + 4 * f - 4.5 * f2, d3 = -f + 1.5 * f2, dx = x[p0] * d0 + x[p1] * d1 + x[p2] * d2 + x[p3] * d3, dh = h[p0] * d0 + h[p1] * d1 + h[p2] * d2 + h[p3] * d3; let an = Math.atan2(-dx, dh); if (an > 1.6) an -= TAU;
      pos[i] = x[p0] * w0 + x[p1] * w1 + x[p2] * w2 + x[p3] * w3; pos[i + 1] = h[p0] * w0 + h[p1] * w1 + h[p2] * w2 + h[p3] * w3; pos[i + 2] = Math.max(.34, Math.min(t[j], .8)); pos[i + 3] = an; } }
  }
  // Widest radius at each height, for the shadow.
  profile(out, top) { out.fill(0); const n = out.length, { pos } = this, K = this.fallen ? TURNS : 1; for (let j = 0; j < ROWS; j++) { let R = 0, Y = 0; for (let k = 0; k < K; k++) { const i = (j * TURNS + k) * 4; R += pos[i] + pos[i + 2] / 2; Y = Math.max(Y, pos[i + 1]); } R /= K; const b = Math.min(n - 1, Math.ceil(Y / top * n)), a = Math.max(0, b - Math.ceil(n / 60)); for (let q = a; q <= b; q++) out[q] = Math.max(out[q], R); } if (!out[0]) out[0] = pos[0]; }
  paint() { const s = this.skin, { wet, out, ins } = this; for (let i = 0, k = 0; i < wet.length; i++, k += 4) { s[k] = Math.min(255, wet[i] * 185); s[k + 1] = Math.min(255, out[i] * 110); s[k + 2] = Math.min(255, ins[i] * 110); s[k + 3] = 255; } }
}

// Every pot gets one name: the first line that fits. The slack keeps a name until the shape clearly changes.
export const NAMES = [
  ['egg', (m, k) => m.capacity < 130 * (1 + k) && m.capacity > 15 && m.height < 10 * (1 + k) && m.width < 11 * (1 + k)],
  ['plate', (m, k) => m.height < .36 * m.rim * (1 + k) && m.rim > 13 * (1 - k)],
  ['vase', (m, k) => m.height > 1.5 * m.width * (1 - k) || (m.height > .92 * m.width * (1 - k) && m.neck < .82 * m.width * (1 + k))],
  ['bowl', (m, k) => m.rim > 1.2 * m.height * (1 - k) && m.rim > .86 * m.width * (1 - k)],
  ['mug', (m, k) => m.height > .72 * m.width * (1 - k) && m.height < 1.52 * m.width * (1 + k) && m.rim > .75 * m.width * (1 - k)],
  ['none', () => true],
];
export const nameOf = (m, now) => { if (now && now !== 'none') { const mine = NAMES.find((n) => n[0] === now); if (mine[1](m, .035)) { const first = NAMES.find((n) => n[1](m, -.03))[0]; if (first === 'none' || NAMES.findIndex((n) => n[0] === first) > NAMES.indexOf(mine)) return now; const strict = NAMES.find((n) => n[1](m, 0))[0]; return strict === now ? now : first; } } return NAMES.find((n) => n[1](m, 0))[0]; };
