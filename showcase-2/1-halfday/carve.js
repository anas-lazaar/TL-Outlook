// Carving: one solid per letter pair.
//
// Two parallel lights send a point at height h to
//     u = x + k·h   (sun, from the left)      v = x − k·h   (lamp, from the right)
// and both send it to the same row of the table, z + m·h. So a solid that keeps only the points
// with (u, row) inside letter A and (v, row) inside letter B casts A under one light and B under
// the other. In (u, v, row) space that solid is simply "slice of A × slice of B", row by row.
//
// Letters are outlines, so instead of sampling voxels we cut at every corner height of both
// outlines. Between two cuts each slice is a set of trapezoids, and their product is an exact
// six-sided piece. No grid, and no steps in the edge.
//
// Everything slow is a generator that stops every millisecond or two, so the page can spread a
// word over a few frames and never miss one.

import GLYPHS from './glyphs.js';
import KNOWN from './first-bites.js';   // the opening pair, worked out ahead so the page starts fast

export const ALLOWED = /[^A-Z0-9]/g;
const EPS = 1e-4;

/* ---------- letters ---------- */

const edgeCache = new Map();
function edgesOf(ch) {
  if (edgeCache.has(ch)) return edgeCache.get(ch);
  const [width, polys] = GLYPHS[ch];
  const edges = [];
  for (const p of polys) {
    const n = p.length / 2, dir = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dx = p[j * 2] - p[i * 2], dy = p[j * 2 + 1] - p[i * 2 + 1], l = Math.hypot(dx, dy) || 1;
      dir.push([dy / l, -dx / l]);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x0 = p[i * 2], y0 = p[i * 2 + 1], x1 = p[j * 2], y1 = p[j * 2 + 1];
      if (Math.abs(y1 - y0) < EPS) continue;
      const d = dir[i], before = dir[(i + n - 1) % n], after = dir[j];
      const soft = (a) => (a[0] * d[0] + a[1] * d[1] > 0.86 ? [a[0] + d[0], a[1] + d[1]] : d);
      const e = { x0, y0, x1, y1, n0: soft(before), n1: soft(after) };
      edges.push(y0 < y1 ? e : { x0: x1, y0: y1, x1: x0, y1: y0, n0: e.n1, n1: e.n0 });
    }
  }
  const ys = [...new Set(polys.flatMap((p) => p.filter((_, i) => i % 2)))].sort((a, b) => a - b);
  const g = { width, edges, ys };
  edgeCache.set(ch, g);
  return g;
}

// Filled intervals of a letter between two rows. Each end knows its x and outline normal at both rows.
function slice(g, ya, yb, x0, sx) {
  const mid = (ya + yb) / 2, hits = [];
  for (const e of g.edges) {
    if (e.y0 > mid || e.y1 < mid) continue;
    const at = (y) => (y - e.y0) / (e.y1 - e.y0);
    const pt = (t) => x0 + sx * (e.x0 + (e.x1 - e.x0) * t);
    const nm = (t) => { const a = e.n0[0] + (e.n1[0] - e.n0[0]) * t, b = e.n0[1] + (e.n1[1] - e.n0[1]) * t, l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
    const ta = at(ya), tb = at(yb);
    hits.push({ a: pt(ta), b: pt(tb), na: nm(ta), nb: nm(tb), m: pt(at(mid)) });
  }
  hits.sort((p, q) => p.m - q.m);
  const out = [];
  for (let i = 0; i + 1 < hits.length; i += 2) out.push([hits[i], hits[i + 1]]);
  return out;
}

/* ---------- distance maps, used only for shading (soft edges and contact shade) ---------- */

export const finish = (g) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };

export const SDF = 96, PAD = 0.26;
const sdfCache = new Map();
export const sdfOf = (ch) => finish(mapping(ch));
export function* mapping(ch) {
  if (sdfCache.has(ch)) return sdfCache.get(ch);
  const [width, polys] = GLYPHS[ch], data = new Float32Array(SDF * SDF);
  const list = [];
  for (const p of polys) for (let i = 0, n = p.length; i < n; i += 2) list.push(p[i], p[i + 1], p[(i + 2) % n], p[(i + 3) % n]);
  const seg = new Float64Array(list), S = seg.length;
  for (let r = 0; r < SDF; r++) {
    if (r % 12 === 11) yield;
    const y = -PAD + (r + 0.5) / SDF * (1 + 2 * PAD);
    for (let c = 0; c < SDF; c++) {
      const x = -PAD + (c + 0.5) / SDF * (width + 2 * PAD);
      let best = 9, inside = false;
      for (let i = 0; i < S; i += 4) {
        const ax = seg[i], ay = seg[i + 1], bx = seg[i + 2], by = seg[i + 3], ex = bx - ax, ey = by - ay, px = x - ax, py = y - ay;
        let t = (px * ex + py * ey) / (ex * ex + ey * ey || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = px - ex * t, dy = py - ey * t, d = dx * dx + dy * dy;
        if (d < best) best = d;
        if ((ay > y) !== (by > y) && x < ax + ex * (y - ay) / ey) inside = !inside;
      }
      data[r * SDF + c] = (inside ? 1 : -1) * Math.sqrt(best);
    }
  }
  const s = { data, width };
  sdfCache.set(ch, s);
  return s;
}

/* ---------- spacing ---------- */

// Each word gets its own proper letter spacing. A block may then hang a little higher or lower
// than its neighbour, which costs nothing and looks better than equal boxes.
function setWord(word, total, natural) {
  const n = word.length, gap = 0.085, w = [...word].map((c) => GLYPHS[c][0]);
  const sum = w.reduce((a, b) => a + b, 0);
  const sx = Math.min(natural * 1.5, Math.max(natural * 0.5, (total - gap * (n - 1)) / sum));
  const real = sx * sum + gap * (n - 1), out = [];
  let x = -real / 2;
  for (const width of w) { out.push({ x0: x, sx, w: width * sx }); x += width * sx + gap; }
  return { out, real };
}

export function layout(a, b, { k, lift, natural = 0.84 }) {
  const n = a.length;
  const total = n * Math.min(1.2, Math.max(0.86, 5 / n));
  const A = setWord(a, total, natural), B = setWord(b, total, natural);
  // Words with very different rhythms (WIMWIM / MIWMIW) would hang blocks at wild heights: pull them toward equal cells.
  const low = (q) => A.out.map((p, i) => (p.x0 + q.a[i] - (B.out[i].x0 + B.out[i].w + q.b[i])) / (2 * k));
  const eq = (W, i) => -W.real / 2 + W.real * (i + 0.5) / n - (W.out[i].x0 + W.out[i].w / 2);
  for (let t = 0; t <= 1.001; t += 0.25) {
    const q = { a: A.out.map((_, i) => eq(A, i) * t), b: B.out.map((_, i) => eq(B, i) * t) }, h = low(q);
    if ((Math.max(...h) - Math.min(...h)) * k < 0.75 || t > 0.99) {
      A.out.forEach((p, i) => (p.x0 += q.a[i])); B.out.forEach((p, i) => (p.x0 += q.b[i]));
      return { a, b, n, A: A.out, B: B.out, h0: lift - Math.min(...h), width: Math.max(A.real, B.real) };
    }
  }
}

/* ---------- the notches ---------- */

// The full solid would give the game away: you could read a letter off its side. But a light only
// needs *some* material along each ray, so big bites can come out of the block and neither shadow
// changes. We try random bites and keep the ones that leave every ray blocked and the block whole.
const G = 26;
function* bites(ga, gb, pa, pb, rnd, rounds = 3) {
  const inA = new Uint8Array(G * G), inB = new Uint8Array(G * G), fill = new Uint8Array(G * G * G);
  for (let y = 0; y < G; y++) {
    const m = (y + 0.5) / G;
    for (const [g, p, into] of [[ga, pa, inA], [gb, pb, inB]])
      for (const [l, r] of slice(g, m - 1e-4, m + 1e-4, 0, 1)) for (let i = 0; i < G; i++) { const x = (i + 0.5) / G * g.width; if (x > l.m && x < r.m) into[y * G + i] = 1; }
  }
  let full = 0;
  for (let y = 0; y < G; y++) for (let i = 0; i < G; i++) if (inA[y * G + i]) for (let j = 0; j < G; j++) if (inB[y * G + j]) { fill[(y * G + i) * G + j] = 1; full++; }
  const stack = new Int32Array(G * G * G), mark = new Uint8Array(G * G * G);
  const parts = (f) => {                                 // how many separate pieces
    mark.set(f); let n = 0;
    for (let s = 0; s < mark.length; s++) if (mark[s]) {
      n++; let top = 0; stack[top++] = s; mark[s] = 0;
      while (top) { const q = stack[--top], j = q % G, i = (q / G | 0) % G, y = q / (G * G) | 0;
        if (j && mark[q - 1]) { mark[q - 1] = 0; stack[top++] = q - 1; } if (j < G - 1 && mark[q + 1]) { mark[q + 1] = 0; stack[top++] = q + 1; }
        if (i && mark[q - G]) { mark[q - G] = 0; stack[top++] = q - G; } if (i < G - 1 && mark[q + G]) { mark[q + G] = 0; stack[top++] = q + G; }
        if (y && mark[q - G * G]) { mark[q - G * G] = 0; stack[top++] = q - G * G; } if (y < G - 1 && mark[q + G * G]) { mark[q + G * G] = 0; stack[top++] = q + G * G; } }
    }
    return n;
  };
  const whole = parts(fill), MIN = 4, trial = new Uint8Array(fill.length);
  const blocked = (f, i0, i1, j0, j1, y0, y1) => {
    // Each ray needs some depth of material, and neighbouring rays must be stopped by the same lump.
    // Without that second rule two bites can meet edge to edge, and the sway opens a crack of light.
    const Y0 = Math.max(0, y0 - 1), Y1 = Math.min(G, y1 + 1);
    const ok = (ins, oth, lo, hi, at) => {
      for (let y = Y0; y < Y1; y++) for (let i = Math.max(0, lo - 1); i < Math.min(G, hi + 1); i++) if (ins[y * G + i]) {
        let c = 0, o = 0, side = 0, above = 0; const s = i + 1 < G && ins[y * G + i + 1], t = y + 1 < G && ins[(y + 1) * G + i];
        let ot = 0;
        for (let j = 0; j < G; j++) { o += oth[y * G + j]; if (t) ot += oth[y * G + j] & oth[(y + 1) * G + j]; if (f[at(y, i, j)]) { c++; if (s && f[at(y, i + 1, j)]) side++; if (t && f[at(y + 1, i, j)]) above++; } }
        if (c < Math.min(o, MIN) || (s && side < Math.min(o, 2)) || (t && above < Math.min(ot, 2))) return false;
      }
      return true;
    };
    return ok(inA, inB, i0, i1, (y, i, j) => (y * G + i) * G + j) && ok(inB, inA, j0, j1, (y, j, i) => (y * G + i) * G + j);
  };
  const order = ['v0', 'v0', 'u1', 'v0', 'u1', 'v0', 'v1', 'u1', 'v0', 'u0', 'v0', 'u1', 'v0', 'v1', 'u1', 'v0'], start = fill.slice();
  let bestFill = null, bestOut = null, top = -1;
  for (let round = 0; round < rounds; round++) {
  const out = []; let left = full; fill.set(start);
  for (let k = 0; k < order.length; k++) for (let tries = 0; tries < 14; tries++) {
    if (tries % 3 === 2) yield;
    const side = order[k], tall = 4 + (rnd() * 8 | 0), wide = 5 + (rnd() * 10 | 0), deep = 7 + (rnd() * 13 | 0);
    const y0 = rnd() < 0.3 ? 0 : rnd() < 0.4 ? G - tall : (rnd() * (G - tall) | 0), y1 = y0 + tall;
    let c0 = (rnd() * (G + 8 - wide) | 0) - 4, c1 = c0 + wide; c0 = c0 < 3 ? 0 : c0; c1 = c1 > G - 3 ? G : c1;
    const [i0, i1, j0, j1] = side === 'v0' ? [c0, c1, 0, deep] : side === 'v1' ? [c0, c1, G - deep, G] : side === 'u1' ? [G - deep, G, c0, c1] : [0, deep, c0, c1];
    trial.set(fill); let gone = 0;
    for (let y = y0; y < y1; y++) for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) { const q = (y * G + i) * G + j; gone += trial[q]; trial[q] = 0; }
    if (gone < full * 0.018 || left - gone < full * 0.2 || !blocked(trial, i0, i1, j0, j1, y0, y1) || parts(trial) > whole) continue;
    fill.set(trial); left -= gone; yield;
    const U = (i) => (i <= 0 ? -1e3 : i >= G ? 1e3 : pa.x0 + pa.w * i / G), V = (j) => (j <= 0 ? -1e3 : j >= G ? 1e3 : pb.x0 + pb.w * j / G);
    out.push([U(i0), U(i1), V(j0), V(j1), y0 / G, y1 / G]);
    break;
  }
  // Score: how unevenly the two visible sides end. Strokes that stop at different depths can't be read.
  let score = 0; yield;
  for (const flip of [0, 1]) {
    let n = 0, sum = 0, sq = 0, step = 0;
    for (let y = 0; y < G; y++) { let last = -1; for (let i = 0; i < G; i++) { let d = -1;
      if (flip) { if (inB[y * G + i]) for (let k = G - 1; k >= 0; k--) if (fill[(y * G + k) * G + i]) { d = G - 1 - k; break; } } else if (inA[y * G + i]) for (let k = 0; k < G; k++) if (fill[(y * G + i) * G + k]) { d = k; break; }
      if (d >= 0) { n++; sum += d; sq += d * d; if (last >= 0 && Math.abs(d - last) > 2) step++; } last = d; } }
    score += (Math.sqrt(sq / n - (sum / n) ** 2) + step * .08) * (flip ? .7 : 1);
  }
  if (score > top) { top = score; bestFill = fill.slice(); bestOut = out; }
  }
  const out = bestOut; fill.set(bestFill); yield;
  // The cord is tied to the highest point close to the middle of what is left.
  let eye = null, best = -9;
  for (let y = 6; y < G - 6; y++) for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) if (fill[(y * G + i) * G + j]) {
    const u = (i + 0.5) / G, v = (j + 0.5) / G, x = (pa.w * (u - 0.5) + pb.w * (v - 0.5)) / 2;
    const s = (u * pa.w - v * pb.w) * 0.5 - Math.abs(x) * 1.7 - Math.abs((y + 0.5) / G - 0.52) * 0.9;
    if (s > best) { best = s; eye = { u: pa.x0 + pa.w * u, v: pb.x0 + pb.w * v, y: (y + 0.5) / G }; }
  }
  return { boxes: out, eye };
}

/* ---------- the solid ---------- */

function* build(ga, gb, pa, pb, boxes) {
  // Rows where anything changes: a corner of either letter, a notch, or a letter edge crossing a notch wall.
  const ys = [...ga.ys, ...gb.ys];
  for (const [u0, u1, v0, v1, y0, y1] of boxes) {
    ys.push(y0, y1);
    for (const [g, p, walls] of [[ga, pa, [u0, u1]], [gb, pb, [v0, v1]]]) for (const w of walls) if (Math.abs(w) < 1e2) for (const e of g.edges) {
      const a = p.x0 + p.sx * e.x0, b = p.x0 + p.sx * e.x1; if ((a - w) * (b - w) < 0) { const y = e.y0 + (e.y1 - e.y0) * (w - a) / (b - a); if (y > y0 && y < y1) ys.push(y); }
    }
  }
  const rows = ys.sort((a, b) => a - b).filter((y, i, l) => !i || y - l[i - 1] > EPS); rows[0] = 0; rows[rows.length - 1] = 1;
  const pos = [], nor = [], idx = [];   // pos: u, v, row    nor: outline normal (across, up), kind: 0 A, 1 B, +2 notch
  const quad = (p, n, kind) => {
    const o = pos.length / 3;
    for (let i = 0; i < 4; i++) { pos.push(p[i][0], p[i][1], p[i][2]); nor.push(n[i][0], n[i][1], kind); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const flip = (n, s) => (n[0] * s >= 0 ? n : [-n[0], -n[1]]);
  const cuts = (spans, walls) => {
    const l = spans.flat().map((e) => ({ ...e, edge: true }));
    for (const w of walls) if (Math.abs(w) < 1e2 && !l.some((e) => Math.abs(e.m - w) < EPS)) l.push({ a: w, b: w, m: w });
    return l.sort((p, q) => p.m - q.m);
  };
  const within = (spans, m) => spans.some((r) => r[0].m < m && m < r[1].m);
  let prev = null;
  const caps = (y, P, Q) => {
    const ends = (l) => l.sort((p, q) => p - q).filter((v, i, s) => !i || v - s[i - 1] > EPS);
    const us = ends([...(P ? P.U.map((e) => e.b) : []), ...(Q ? Q.U.map((e) => e.a) : [])]), vs = ends([...(P ? P.V.map((e) => e.b) : []), ...(Q ? Q.V.map((e) => e.a) : [])]);
    const find = (l, key, m) => { for (let i = 0; i + 1 < l.length; i++) if (l[i][key] < m && m < l[i + 1][key]) return i; return -1; };
    const at = (R, key, mu, mv) => { if (!R) return [false, false, false]; const i = find(R.U, key, mu), j = find(R.V, key, mv); return [i >= 0 && j >= 0 && R.fill[i][j], i >= 0 && R.inU[i], j >= 0 && R.inV[j]]; };
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
      const mu = (us[i] + us[i + 1]) / 2, mv = (vs[j] + vs[j + 1]) / 2, p = at(P, 'b', mu, mv), q = at(Q, 'a', mu, mv);
      if (p[0] === q[0]) continue;
      const n = [0, p[0] ? 1 : -1], o = p[0] ? q : p, kind = !o[1] ? 0 : !o[2] ? 1 : 2;
      quad([[us[i], vs[j], y], [us[i + 1], vs[j], y], [us[i + 1], vs[j + 1], y], [us[i], vs[j + 1], y]], [n, n, n, n], kind);
    }
  };
  for (let r = 0; r + 1 < rows.length; r++) {
    if (r % 8 === 7) yield;
    const y0 = rows[r], y1 = rows[r + 1], my = (y0 + y1) / 2, here = boxes.filter((b) => b[4] < my && my < b[5]);
    const A = slice(ga, y0, y1, pa.x0, pa.sx), B = slice(gb, y0, y1, pb.x0, pb.sx);
    const U = cuts(A, here.flatMap((b) => [b[0], b[1]])), V = cuts(B, here.flatMap((b) => [b[2], b[3]]));
    const mids = (l) => l.slice(1).map((e, i) => (e.m + l[i].m) / 2), mu = mids(U), mv = mids(V), inU = mu.map((m) => within(A, m)), inV = mv.map((m) => within(B, m));
    const fill = mu.map((u, i) => mv.map((v, j) => inU[i] && inV[j] && !here.some((b) => b[0] < u && u < b[1] && b[2] < v && v < b[3])));
    // The promise, checked exactly: every bit of A has material somewhere along its ray, and so has every bit of B.
    if (inU.some((on, i) => on && !fill[i].some(Boolean)) || inV.some((on, j) => on && !fill.some((f) => f[j]))) return null;
    const R = { U, V, fill, inU, inV }; caps(y0, prev, R);
    const walls = (L, O, get, isA) => {
      for (let i = 0; i < L.length; i++) for (let j = 0; j + 1 < O.length;) {
        const f0 = i > 0 && get(i - 1, j), f1 = i < L.length - 1 && get(i, j); if (f0 === f1) { j++; continue; }
        let k = j + 1; while (k + 1 < O.length && (i > 0 && get(i - 1, k)) === f0 && (i < L.length - 1 && get(i, k)) === f1) k++;
        const e = L[i], s = f0 ? 1 : -1, real = e.edge, p = real ? flip(e.na, s) : [s, 0], q = real ? flip(e.nb, s) : [s, 0], a = O[j], b = O[k], kind = (isA ? 0 : 1) + (real ? 0 : 2);
        const P = (x, o, y) => (isA ? [x, o, y] : [o, x, y]);
        quad([P(e.a, a.a, y0), P(e.a, b.a, y0), P(e.b, b.b, y1), P(e.b, a.b, y1)], [p, p, q, q], kind);
        j = k;
      }
    };
    walls(U, V, (i, j) => fill[i][j], true); walls(V, U, (j, i) => fill[i][j], false);
    prev = R;
  }
  caps(1, prev, null);
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
}

const made = new Map();                                 // blocks worked out while the visitor types
export const solid = (...pair) => finish(carving(...pair));
export function* carving(ca, cb, pa, pb, seed = 1) {
  const key = [ca, cb, seed, pa.x0.toFixed(4), pb.x0.toFixed(4), pa.sx.toFixed(4), pb.sx.toFixed(4)].join();
  if (made.has(key)) return made.get(key);
  const ga = edgesOf(ca), gb = edgesOf(cb);
  let s = (ca.charCodeAt(0) * 131 + cb.charCodeAt(0) * 7919 + seed * 104729) | 0;
  const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const known = KNOWN[ca + cb + seed], cut = known && Math.abs(known.at[0] - pa.x0) + Math.abs(known.at[1] - pb.x0) < .002 ? { boxes: [...known.boxes], eye: known.eye } : yield* bites(ga, gb, pa, pb, rnd);
  yield;
  for (;;) { const out = yield* build(ga, gb, pa, pb, cut.boxes); if (!out) { cut.boxes.pop(); yield; continue; }
    const s = { ...out, eye: cut.eye, boxes: cut.boxes };
    if (made.size > 30) made.delete(made.keys().next().value);
    made.set(key, s); return s;
  }
}
