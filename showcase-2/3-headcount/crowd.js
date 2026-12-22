// The crowd: where each person is, where they are going, and how they get there. Fixed steps, typed arrays.
import { seeded } from './people.js';
import { match } from './shapes.js';

export const STEP = 1 / 60;
const R = .46, CELL = .9;

export class Crowd {
  constructor(hall, town) {
    const M = this.M = hall.N + 1; this.hall = hall; this.town = town; this.you = hall.N; const f = () => new Float32Array(M);
    Object.assign(this, { x: f(), z: f(), vx: f(), vz: f(), h: f(), tx: f(), tz: f(), th: f(), top: f(), wait: f(), phase: f(), amp: f(), run: f(), dens: f(), pose: f(), near: new Uint8Array(M), jump: false });
    this.busy = 0; this.t = 0; const r = seeded(9); this.rnd = f(); for (let i = 0; i < M; i++) { this.rnd[i] = r(); this.phase[i] = r() * 6.28; }
    this.gw = Math.ceil((hall.W + 12) / CELL); this.gd = Math.ceil((hall.D + 12) / CELL); this.head = new Int32Array(this.gw * this.gd); this.next = new Int32Array(M);
    this.x[this.you] = this.tx[this.you] = hall.door[0]; this.z[this.you] = this.tz[this.you] = hall.door[1]; this.h[this.you] = this.th[this.you] = -Math.PI / 2;
  }
  // stand at these places at once
  place(slots, face) { const ids = Array.from({ length: this.hall.N }, (_, i) => i); for (const i of ids) { const j = Math.floor(this.rnd[i] * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } slots.forEach((s, k) => { const i = ids[k]; this.x[i] = this.tx[i] = s[0]; this.z[i] = this.tz[i] = s[1]; this.h[i] = this.th[i] = face(i); }); this.crowding(); }
  // send everyone to the places of a chart; the word spreads from (ax, az)
  send(chart, ax, az) {
    const self = this, N = this.hall.N, go = (i, s) => { this.tx[i] = s[0] + (this.rnd[i] - .5) * .07; this.tz[i] = s[1] + (this.rnd[(i * 7) % N] - .5) * .07; this.th[i] = s[2] + (this.rnd[(i * 13) % N] - .5) * .6; };
    if (chart.rings) { const H = this.town.houses, cx = new Float32Array(H.length), cz = new Float32Array(H.length); H.forEach((m, h) => { for (const i of m) { cx[h] += this.x[i] / m.length; cz[h] += this.z[i] / m.length; } });
      for (let g = 0; g < chart.n.length; g++) { const rs = chart.rings.filter((q) => q.g === g), sizes = [...new Set(rs.map((q) => H[q.h].length))]; if (sizes.length > 1) sizes.forEach((s) => { const l = rs.filter((q) => H[q.h].length === s); match(l.map((q) => q.h), cx, cz, l.map((q) => [q.x, q.z, q]), ring); }); else match(rs.map((q) => q.h), cx, cz, rs.map((q) => [q.x, q.z, q]), ring); } }
    else { const lists = chart.n.map(() => []); for (let i = 0; i < N; i++) lists[chart.group[i]].push(i); lists.forEach((l, g) => match(l, this.x, this.z, chart.slots[g], go)); }
    function ring(h, s) { const q = s[2], m = self.town.houses[h]; if (m.length === 1) { go(m[0], [q.x, q.z, 0]); return; } const by = [...m].sort((a, b) => Math.atan2(self.x[a] - q.x, self.z[a] - q.z) - Math.atan2(self.x[b] - q.x, self.z[b] - q.z)); by.forEach((i, k) => { const a = q.a + k / m.length * 6.28318; self.tx[i] = q.x + Math.sin(a) * q.r; self.tz[i] = q.z + Math.cos(a) * q.r; self.th[i] = a + Math.PI + (self.rnd[i] - .5) * .3; }); }
    for (let i = 0; i < N; i++) this.start(i, Math.hypot(this.x[i] - ax, this.z[i] - az) / this.hall.W * .5 + this.rnd[i] * .2, 2.05);
  }
  start(i, wait, time) { const d = Math.hypot(this.tx[i] - this.x[i], this.tz[i] - this.z[i]); this.wait[i] = wait; this.top[i] = Math.min(16, Math.max(1.5 + this.rnd[i] * .5, d / time * (.96 + this.rnd[i] * .16))); this.busy = 1; }
  walkYou(s) { const i = this.you; this.tx[i] = s[0]; this.tz[i] = s[1]; this.th[i] = s[2]; this.start(i, .1, 2.6); this.top[i] = Math.min(12, Math.max(this.top[i], 4)); }
  finish() { for (let i = 0; i < this.M; i++) { this.x[i] = this.tx[i]; this.z[i] = this.tz[i]; this.h[i] = this.th[i]; this.vx[i] = this.vz[i] = this.amp[i] = this.run[i] = this.wait[i] = 0; } this.busy = 0; this.crowding(); }
  grid() { const { head, next, gw, gd, x, z, M } = this, ox = this.hall.W / 2 + 6, oz = this.hall.D / 2 + 6; head.fill(-1); for (let i = 0; i < M; i++) { const a = Math.max(0, Math.min(gw - 1, ((x[i] + ox) / CELL) | 0)), b = Math.max(0, Math.min(gd - 1, ((z[i] + oz) / CELL) | 0)), c = b * gw + a; next[i] = head[c]; head[c] = i; } }
  crowding() { this.grid(); const { head, next, gw, x, z, M, dens } = this, ox = this.hall.W / 2 + 6, oz = this.hall.D / 2 + 6; for (let i = 0; i < M; i++) { const a = ((x[i] + ox) / CELL) | 0, b = ((z[i] + oz) / CELL) | 0; let n = 0; for (let q = b - 1; q <= b + 1; q++) for (let p = a - 1; p <= a + 1; p++) for (let j = head[q * gw + p] ?? -1; j >= 0; j = next[j]) if (j !== i) { const d = (x[j] - x[i]) ** 2 + (z[j] - z[i]) ** 2; if (d < 1.1) n++; } dens[i] = Math.min(1, n / 8); } }
  step() {
    const h = STEP, { x, z, vx, vz, tx, tz, wait, top, amp, run, phase, dens, head, next, gw, gd, M } = this, ox = this.hall.W / 2 + 6, oz = this.hall.D / 2 + 6; this.t += h; if (!this.busy) return;
    this.grid(); let busy = 0;
    for (let i = 0; i < M; i++) {
      if (wait[i] > 0) { wait[i] -= h; busy = 1; if (vx[i] === 0 && vz[i] === 0) continue; }
      const dx = tx[i] - x[i], dz = tz[i] - z[i], d = Math.hypot(dx, dz), sp0 = Math.hypot(vx[i], vz[i]); let th = this.th[i];
      if (d < .02 && sp0 < .05) { x[i] = tx[i]; z[i] = tz[i]; vx[i] = vz[i] = 0; amp[i] *= .85; run[i] *= .85; let e = th - this.h[i]; e -= Math.round(e / 6.28318) * 6.28318; if (Math.abs(e) > .01 || amp[i] > .01) { this.h[i] += e * .12; busy = 1; } else amp[i] = 0; continue; }
      busy = 1; const far = d > 1.2, want = wait[i] > 0 ? 0 : Math.min(top[i], Math.sqrt(2 * 13 * d) * .85, d * 7 + .1); let ax = d > 1e-4 ? dx / d * want : 0, az = d > 1e-4 ? dz / d * want : 0, n = 0, px = 0, pz = 0;
      const a = ((x[i] + ox) / CELL) | 0, b = ((z[i] + oz) / CELL) | 0;
      for (let q = Math.max(0, b - 1); q <= Math.min(gd - 1, b + 1); q++) for (let p = Math.max(0, a - 1); p <= Math.min(gw - 1, a + 1); p++) for (let j = head[q * gw + p]; j >= 0; j = next[j]) { if (j === i) continue; const ex = x[i] - x[j], ez = z[i] - z[j], e2 = ex * ex + ez * ez; if (e2 < 1.1) n++; if (e2 < R * R && e2 > 1e-6) { const e = Math.sqrt(e2), w = (R - e) / R / e; px += ex * w; pz += ez * w; } }
      const soft = far ? 2.6 : Math.max(0, d - .15) * 3; ax += px * soft; az += pz * soft; const k = 1 - Math.exp(-h * (far ? 6 : 12)); vx[i] += (ax - vx[i]) * k; vz[i] += (az - vz[i]) * k;
      x[i] += vx[i] * h; z[i] += vz[i] * h; const sp = Math.hypot(vx[i], vz[i]); dens[i] += (Math.min(1, n / 8) - dens[i]) * .1;
      // one full cycle is two steps, and the feet cover the ground they cross
      const stride = .55 + .42 * sp; phase[i] += sp * h / stride * 6.28318 * .5 * 2 / 2; const A = Math.min(1, sp / 1.3); amp[i] += (A * Math.min(1, .5 + stride / 5) - amp[i]) * .25; run[i] += (Math.min(1, Math.max(0, (sp - 2) / 3.5)) - run[i]) * .15;
      if (sp > .35) th = Math.atan2(vx[i], vz[i]); let e = th - this.h[i]; e -= Math.round(e / 6.28318) * 6.28318; this.h[i] += e * .14;
    }
    this.busy = busy;
  }
}
