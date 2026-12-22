// Blob: every letter is a soft body. A lattice of points inside the glyph is
// held together by shape matching, the outline is skinned to it, and a shader
// turns the flat result into thick, lit, see-through jelly.
import { reduced, clamp, lerp, smooth, rng, $, dpr } from './stage.js';

const FLAVOURS = [[1.0, .10, .20], [1.0, .46, .02], [.20, .74, .16], [.50, .16, .86], [1.0, .16, .56], [.04, .50, .95]];
const FONT = '400 200px Bagel, "Arial Rounded MT Bold", sans-serif';
const glyphs = {};

// Glyph to mesh: fill with hex points, triangulate a grid clipped to the shape.
function glyph(ch) {
  if (glyphs[ch]) return glyphs[ch];
  const c = document.createElement('canvas'), S = 300; c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true });
  g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(ch, S / 2, 225);
  const d = g.getImageData(0, 0, S, S).data, on = (x, y) => x >= 0 && y >= 0 && x < S && y < S && d[((y | 0) * S + (x | 0)) * 4 + 3] > 110;
  let x0 = S, x1 = 0, y0 = S, y1 = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (on(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0) return glyphs[ch] = null;
  const st = 17, rad = 9.5, pts = [];
  for (let y = y0 + rad, r = 0; y <= y1 - rad * .4; y += st * .866, r++) for (let x = x0 + rad + (r % 2) * st / 2; x <= x1 - rad * .4; x += st) {
    // nudge towards the inside so circles sit within the outline
    let px = x, py = y; for (let k = 0; k < 6; k++) { let nx = 0, ny = 0, m = 0; for (let a = 0; a < 12; a++) { const ca = Math.cos(a * .5236), sa = Math.sin(a * .5236); if (!on(px + ca * rad, py + sa * rad)) { nx -= ca; ny -= sa; m++; } } if (!m) break; px += nx / m * 2.2; py += ny / m * 2.2; }
    if (on(px, py) && pts.every(q => (q[0] - px) ** 2 + (q[1] - py) ** 2 > (st * .62) ** 2)) pts.push([px, py]);
  }
  return glyphs[ch] = { pts, rad, st, x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, c };
}

// Draw mesh: a coarse grid over the glyph box, skinned to nearby points.
const GRID = 9;
class Body {
  constructor(ch, x, y, size, col, rot = 0) {
    const G = glyph(ch), k = size / 200; Object.assign(this, { ch, G, k, col, born: 0 });
    const n = this.n = G.pts.length, cx = (G.x0 + G.x1) / 2, cy = (G.y0 + G.y1) / 2; this.r = G.rad * k;
    this.rx = new Float32Array(n); this.ry = new Float32Array(n); this.x = new Float32Array(n); this.y = new Float32Array(n); this.ox = new Float32Array(n); this.oy = new Float32Array(n);
    let mx = 0, my = 0; G.pts.forEach(([a, b], i) => { this.rx[i] = (a - cx) * k; this.ry[i] = (b - cy) * k; mx += this.rx[i]; my += this.ry[i]; }); mx /= n; my /= n;
    this.off = [mx, my]; const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < n; i++) { this.rx[i] -= mx; this.ry[i] -= my; this.x[i] = this.ox[i] = x + this.rx[i] * c - this.ry[i] * s; this.y[i] = this.oy[i] = y + this.rx[i] * s + this.ry[i] * c; }
    this.links = []; const L = (G.st * 1.45 * k) ** 2; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = (this.rx[i] - this.rx[j]) ** 2 + (this.ry[i] - this.ry[j]) ** 2; if (d < L) this.links.push(i, j, Math.sqrt(d)); }
    // skin weights
    const pad = 10, N = GRID; this.gv = []; for (let v = 0; v <= N; v++) for (let u = 0; u <= N; u++) {
      const px = lerp(G.x0 - pad, G.x1 + pad, u / N), py = lerp(G.y0 - pad, G.y1 + pad, v / N), gx = (px - cx) * k - mx, gy = (py - cy) * k - my;
      const near = [...Array(n).keys()].map(i => [i, Math.hypot(this.rx[i] - gx, this.ry[i] - gy)]).sort((a, b) => a[1] - b[1]).slice(0, 5); let s = 0; const w = near.map(([i, d]) => { const q = 1 / (d * d + (8 * k) ** 2); s += q; return [i, q]; }); w.forEach(q => q[1] /= s);
      this.gv.push({ u: px / 300, v: py / 300, gx, gy, w });
    }
    this.a = rot; this.cx = x; this.cy = y; this.p = new Float32Array((N + 1) ** 2 * 2);
  }
  match(stiff, right = 0) { // best rotation, plus a share of the best stretch
    const { n, x, y, rx, ry } = this; let cx = 0, cy = 0; for (let i = 0; i < n; i++) { cx += x[i]; cy += y[i]; } cx /= n; cy /= n; this.cx = cx; this.cy = cy;
    let a = 0, b = 0, c = 0, d = 0, qa = 0, qb = 0, qd = 0; for (let i = 0; i < n; i++) { const px = x[i] - cx, py = y[i] - cy; a += px * rx[i]; b += px * ry[i]; c += py * rx[i]; d += py * ry[i]; qa += rx[i] * rx[i]; qb += rx[i] * ry[i]; qd += ry[i] * ry[i]; }
    const th = Math.atan2(c - b, a + d) * (1 - right), C = Math.cos(th), S = Math.sin(th), det = qa * qd - qb * qb || 1; this.a = th;
    let A = (a * qd - b * qb) / det, B = (b * qa - a * qb) / det, D = (c * qd - d * qb) / det, E = (d * qa - c * qb) / det; const ar = A * E - B * D, f = ar > .1 ? 1 / Math.sqrt(ar) : 1, be = ar > .1 ? (this.big ? .55 : .25) : 0; A = lerp(C, A * f, be); B = lerp(-S, B * f, be); D = lerp(S, D * f, be); E = lerp(C, E * f, be);
    for (let i = 0; i < n; i++) { x[i] += (cx + A * rx[i] + B * ry[i] - x[i]) * stiff; y[i] += (cy + D * rx[i] + E * ry[i] - y[i]) * stiff; }
  }
  skin() {
    const C = Math.cos(this.a), S = Math.sin(this.a); this.gv.forEach((g, j) => { let X = 0, Y = 0; for (const [i, w] of g.w) { const dx = g.gx - this.rx[i], dy = g.gy - this.ry[i]; X += w * (this.x[i] + C * dx - S * dy); Y += w * (this.y[i] + S * dx + C * dy); } this.p[j * 2] = X; this.p[j * 2 + 1] = Y; });
  }
}

const VS = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;
const MESH_VS = `#version 300 es
in vec2 p; in vec2 t; uniform vec2 R; out vec2 v; void main(){ v=t; vec2 q=p/R*2.-1.; gl_Position=vec4(q.x,-q.y,0.,1.); }`;
const MESH_FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D T; uniform vec3 C;
void main(){ float a=smoothstep(.36,.62,texture(T,v).a); if(a<.004) discard; o=vec4(C*a,a); }`;
const BLUR = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D T; uniform vec2 D; uniform float L;
void main(){ vec4 s=vec4(0); float w=0.; for(int i=-8;i<=8;i++){ float k=exp(-float(i*i)/26.); s+=textureLod(T,v+D*float(i),L)*k; w+=k; } o=s/w; }`;
const LIT = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
uniform sampler2D T,A,B; uniform vec2 R; uniform float uFloor,uT,uK; uniform vec3 uBg;
float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float H(vec2 p){ // rounded thickness out of two blur sizes, cut to the crisp mask
  float a=texture(A,p).a, b=texture(B,p).a; float h=smoothstep(.46,1.02,a)*.62+smoothstep(.30,.98,b)*.55; return sqrt(clamp(h,0.,1.4)); }
vec3 bg(vec2 p){ // wall, floor and soft contact light
  float f=1.-uFloor; vec3 c=uBg; float y=p.y;
  c*=mix(.93,1.05,smoothstep(0.,1.,y)); 
  c=mix(c*vec3(1.03,.96,.95),c,smoothstep(f-.004,f+.004,y));
  return c; }
void main(){
  vec2 px=1./R; vec4 m=texture(T,v); float e=3.4;
  vec3 back=bg(v);
  // tinted light that falls through the jelly on to the wall and floor
  vec4 sh=texture(B,v+vec2(-.012,.030)*vec2(R.y/R.x,1.)); vec4 sh2=texture(A,v+vec2(-.006,.013)*vec2(R.y/R.x,1.));
  vec3 tint=sh.rgb/max(sh.a,.001);
  back=mix(back,back*mix(vec3(.55),tint*1.15+.12,.72),sh.a*.62);
  back+=tint*pow(smoothstep(.55,1.,sh2.a),3.)*.12;
  float hx=H(v+vec2(px.x*e,0.))-H(v-vec2(px.x*e,0.)), hy=H(v+vec2(0.,px.y*e))-H(v-vec2(0.,px.y*e));
  float gx=texture(A,v+vec2(px.x*e*3.,0.)).a-texture(A,v-vec2(px.x*e*3.,0.)).a, gy=texture(A,v+vec2(0.,px.y*e*3.)).a-texture(A,v-vec2(0.,px.y*e*3.)).a;
  float h=H(v);
  vec3 n=normalize(vec3(-vec2(hx*4.3+gx*1.55,hy*4.3+gy*1.55)*uK,1.));
  // refraction: look through the lens at whatever is behind
  vec2 rv=v-n.xy*vec2(R.y/R.x,1.)*.045*h;
  vec3 col=m.rgb/max(m.a,.001); vec4 far=texture(B,rv);
  vec3 thr=bg(rv); vec3 other=far.rgb/max(far.a,.001);
  thr=mix(thr,thr*(other+.25),far.a*.35);
  vec3 abso=exp(-(1.-col)*vec3(2.5,2.7,2.7)*(.20+h*.92));
  vec3 c=thr*abso*1.10;
  c+=col*col*(.22+.40*smoothstep(-.35,.95,-n.y+n.x*.25))*h;       // light gathers low, opposite the lamp
  c+=col*.30*pow(1.-n.z,1.5);
  vec3 L=normalize(vec3(-.45,.75,.62)), L2=normalize(vec3(.6,.35,.7)), V=vec3(0,0,1);
  float s1=pow(max(dot(n,normalize(L+V)),0.),90.), s2=pow(max(dot(n,normalize(L2+V)),0.),160.);
  float win=smoothstep(.86,.91,dot(n,normalize(vec3(-.42,.60,.70))));
  c+=vec3(1.)*(s1*1.0+s2*.45+win*.34);
  c+=vec3(1.,.97,.95)*pow(1.-n.z,4.)*.55*max(n.y+.25,0.);
  vec2 bb=floor(v*R/uK/26.); vec2 bo=vec2(hs(bb),hs(bb+9.)); 
  float bub=length(fract(v*R/uK/26.)-.25-.5*bo); c+=smoothstep(.055,.03,bub)*step(.90,hs(bb+3.))*.16*h;
  c=mix(back,c,smoothstep(.12,.7,m.a));
  c+=(hs(v*R+uT)-.5)*.012;
  o=vec4(c,1.);
}`;

export function jelly(el) {
  const cv = $('canvas', el), gl = cv.getContext('webgl2', { antialias: false, alpha: true }); if (!gl) throw new Error('No WebGL2');
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const prog = (a, b) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, a)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, b)); gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u, at: n => gl.getAttribLocation(p, n) }; };
  const pM = prog(MESH_VS, MESH_FS), pB = prog(VS, BLUR), pL = prog(VS, LIT);
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const vP = gl.createBuffer(), vT = gl.createBuffer(), ib = gl.createBuffer(), idx = []; for (let v = 0; v < GRID; v++) for (let u = 0; u < GRID; u++) { const a = v * (GRID + 1) + u; idx.push(a, a + 1, a + GRID + 1, a + 1, a + GRID + 2, a + GRID + 1); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const tex = {}; const texOf = ch => tex[ch] ??= (() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glyph(ch).c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; })();
  let fb = [];
  const deep = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); // 16-bit heights keep the highlights smooth
  const target = (w, h, mip) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); deep && !mip ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };

  let W = 1, H = 1, k = 1, floor = 1, size = 200, B = [], queue = [], drag = null, ptr = { x: -999, y: -999, vx: 0, vy: 0 }, acc = 0, hue = 0, started = false;
  const R = rng(3), WORD = 'BLOB', input = $('input', el), form = $('form', el), note = $('.note', el);
  const drop = (ch, x, s, col) => { ch = ch.toUpperCase(); if (!glyph(ch)) return; queue.push({ ch, x, s, col }); };
  function spawn(q) { const b = new Body(q.ch, q.x, q.y ?? -q.s * .55 - R() * 40, q.s, q.col, q.rot ?? (R() - .5) * .5); b.big = q.big; b.home = q.x; B.push(b); const small = B.filter(b => !b.big); if (small.length > (W < 700 ? 10 : 18)) B.splice(B.indexOf(small[0]), 1); }
  function word() {
    B = []; queue = []; let x = 0; const w = [...WORD].map(c => glyph(c).w / 200), tot = w.reduce((a, b) => a + b, 0) + .05 * (w.length - 1); const two = W < 820, row = i => two && i < 2 ? 1 : 0, wide = two ? Math.max(w[0] + w[1], w[2] + w[3]) + .06 : tot; size = Math.min(W * .88 / wide, H * (two ? .34 : .70));
    [...WORD].forEach((c, i) => { if (two && i === 2) x = 0; const cx = (W - wide * size) / 2 + (x + w[i] / 2) * size; x += w[i] + .05;
      const q = { ch: c, x: cx, s: size, col: FLAVOURS[[0, 1, 3, 2][i]], big: true, rot: 0, y: reduced ? floor - size * (.37 + row(i) * .74) : -size * (.5 + row(i) * 1.8 + [0, 1.5, .7, 2.1][i] * .55) }; spawn(q); });
  }
  const small = () => clamp(W * .125, 104, 200);
  input.addEventListener('beforeinput', e => { const s = (e.data || '').replace(/\s/g, ''); [...s].slice(0, 6).forEach((c, i) => { hue = (hue + 1) % 6; const b = input.getBoundingClientRect(), r = cv.getBoundingClientRect(); drop(c, clamp(b.left - r.left + 30 + (input.selectionStart || 0) * 10 % b.width + i * 20 + (R() - .5) * 60, 60, W - 60), small() * (.8 + R() * .45), FLAVOURS[hue]); }); });
  form.addEventListener('submit', e => { e.preventDefault(); const ok = /^\S+@\S+\.\S+$/.test(input.value); note.textContent = ok ? 'This is a demo, so nothing was sent. The letters are yours to keep.' : 'That address needs an @ and a dot, like ana@home.com.'; if (ok) { B.forEach(b => { for (let i = 0; i < b.n; i++) { b.oy[i] = b.y[i] + size * (.05 + .03 * R()); b.ox[i] = b.x[i] + (b.cx < W / 2 ? 1 : -1) * 2; } }); input.value = ''; } });

  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const inside = (x, y) => { let best = null, bd = 1e9; for (const b of B) for (let i = 0; i < b.n; i++) { const d = Math.hypot(b.x[i] - x, b.y[i] - y) - b.r; if (d < bd) { bd = d; best = b; } } return bd < 9 ? best : null; };
  cv.addEventListener('pointerdown', e => { const [x, y] = pos(e), b = inside(x, y); if (!b) return; const list = []; for (let i = 0; i < b.n; i++) { const d = Math.hypot(b.x[i] - x, b.y[i] - y), f = Math.exp(-((d / (b.r * 3.4)) ** 2)); if (f > .08) list.push([i, b.x[i] - x, b.y[i] - y, f]); } drag = { b, list, x, y }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', e => { const [x, y] = pos(e); ptr.vx = x - ptr.x; ptr.vy = y - ptr.y; ptr.x = x; ptr.y = y; if (drag) { drag.x = x; drag.y = y; } else if (e.pointerType === 'mouse') { const b = inside(x, y); cv.style.cursor = b ? 'grab' : ''; if (b && Math.abs(ptr.vx) + Math.abs(ptr.vy) < 200) for (let i = 0; i < b.n; i++) { const f = Math.exp(-((Math.hypot(b.x[i] - x, b.y[i] - y) / (b.r * 3)) ** 2)) * .10; b.ox[i] -= clamp(ptr.vx, -30, 30) * f; b.oy[i] -= clamp(ptr.vy, -30, 30) * f; } } });
  const up = () => { drag = null; cv.style.cursor = ''; }; ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => cv.addEventListener(n, up));

  const grid = new Map();
  function step(h) {
    const g = 2350 * h * h * clamp(el.clientHeight / 800, .7, 1.3);
    for (const b of B) for (let i = 0; i < b.n; i++) { let vx = (b.x[i] - b.ox[i]) * .9965, vy = (b.y[i] - b.oy[i]) * .9965; const s = Math.hypot(vx, vy), M = Math.min(26, b.r * 1.3); if (s > M) { vx *= M / s; vy *= M / s; } b.ox[i] = b.x[i]; b.oy[i] = b.y[i]; b.x[i] += vx; b.y[i] += vy + g; }
    // the name drifts back into place, upright, after being thrown about
    for (const b of B) if (b.big && !(drag && drag.b === b)) { const f = clamp((b.home - b.cx) * .0011, -.22, .22); for (let i = 0; i < b.n; i++) b.x[i] += f; }
    if (drag) for (const [i, dx, dy, f] of drag.list) { drag.b.x[i] += (drag.x + dx - drag.b.x[i]) * f * .34; drag.b.y[i] += (drag.y + dy - drag.b.y[i]) * f * .34; }
    for (let it = 0; it < 3; it++) {
      for (const b of B) { const L = b.links; for (let q = 0; q < L.length; q += 3) { const i = L[q], j = L[q + 1], dx = b.x[j] - b.x[i], dy = b.y[j] - b.y[i], d = Math.sqrt(dx * dx + dy * dy) || .01, f = (d - L[q + 2]) / d * .20; b.x[i] += dx * f; b.y[i] += dy * f; b.x[j] -= dx * f; b.y[j] -= dy * f; } b.match(b.big ? .085 : .40, b.big && !(drag && drag.b === b) ? .10 : 0); }
      // letters against letters
      const cell = 32; grid.clear(); B.forEach((b, bi) => { for (let i = 0; i < b.n; i++) { const key = (b.x[i] / cell | 0) * 4096 + (b.y[i] / cell | 0); let a = grid.get(key); if (!a) grid.set(key, a = []); a.push(bi, i); } });
      B.forEach((b, bi) => { for (let i = 0; i < b.n; i++) { const X = b.x[i] / cell | 0, Y = b.y[i] / cell | 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const a = grid.get((X + u) * 4096 + Y + v); if (!a) continue; for (let q = 0; q < a.length; q += 2) { if (a[q] <= bi) continue; const c = B[a[q]], j = a[q + 1], dx = c.x[j] - b.x[i], dy = c.y[j] - b.y[i], m = (b.r + c.r) * 1.13, d2 = dx * dx + dy * dy; if (d2 >= m * m || d2 < .001) continue; const d = Math.sqrt(d2), f = (m - d) / d * .5, wb = b.big === c.big ? 1 : b.big ? .5 : 1.5; b.x[i] -= dx * f * wb; b.y[i] -= dy * f * wb; c.x[j] += dx * f * (2 - wb); c.y[j] += dy * f * (2 - wb); } } } });
      for (const b of B) for (let i = 0; i < b.n; i++) { const r = b.r; if (b.y[i] > floor - r) { b.y[i] = floor - r; b.ox[i] = lerp(b.ox[i], b.x[i], .16); b.oy[i] = lerp(b.oy[i], b.y[i], .25); } if (b.x[i] < r) { b.x[i] = r; } else if (b.x[i] > W - r) { b.x[i] = W - r; } }
    }
  }
  const pass = (p, out) => { gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null); gl.viewport(0, 0, out ? out.w : cv.width, out ? out.h : cv.height); gl.useProgram(p.p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); const a = p.at('a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); };
  const bind = (n, t, u) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, n); };
  function draw(t) {
    const [m, a1, a2, b1, b2] = fb; gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, m.w, m.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(pM.p); gl.uniform2f(pM.u.R, W, H); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    for (const b of B) { b.skin(); b.tc ??= new Float32Array(b.gv.flatMap(g => [g.u, g.v])); gl.bindBuffer(gl.ARRAY_BUFFER, vP); gl.bufferData(gl.ARRAY_BUFFER, b.p, gl.DYNAMIC_DRAW); const p = pM.at('p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, vT); gl.bufferData(gl.ARRAY_BUFFER, b.tc, gl.DYNAMIC_DRAW); const q = pM.at('t'); gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0); bind(0, texOf(b.ch), pM.u.T); gl.uniform3fv(pM.u.C, b.col); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0); }
    gl.disable(gl.BLEND);
    const blur = (src, dst, dx, dy, lod = 0) => { pass(pB, dst); bind(0, src.t, pB.u.T); gl.uniform1f(pB.u.L, lod); gl.uniform2f(pB.u.D, dx, dy); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const s1 = size * .0068 / W, s2 = size * .017 / W, as = W / H; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.t); gl.generateMipmap(gl.TEXTURE_2D); blur(m, a1, s1, 0, Math.max(0, Math.log2(s1 * m.w))); blur(a1, a2, 0, s1 * as); blur(a2, b1, s2, 0); blur(b1, b2, 0, s2 * as);
    pass(pL, null); bind(0, m.t, pL.u.T); bind(1, a2.t, pL.u.A); bind(2, b2.t, pL.u.B); gl.uniform2f(pL.u.R, cv.width, cv.height); gl.uniform1f(pL.u.uFloor, floor / H); gl.uniform1f(pL.u.uT, reduced ? 0 : t % 10); gl.uniform1f(pL.u.uK, k * size / 260); gl.uniform3f(pL.u.uBg, 1, .80, .86); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const api = {
    resize() {
      cv.style.height = el.clientHeight - $('.links', el).offsetHeight + 'px'; const w = cv.clientWidth, h = cv.clientHeight; if (w === W && h === H && started) return; const wide = Math.abs(w - W) > 4; W = w; H = h; k = dpr(1.75); cv.width = W * k; cv.height = H * k; floor = H;
      fb.forEach(f => { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); }); const q = .5; fb = [target(cv.width, cv.height, true), ...[0, 0, 0, 0].map(() => target(Math.ceil(cv.width * q), Math.ceil(cv.height * q)))]; if (wide || !started) word(); started = true;
    },
    frame(t, dt) {
      while (queue.length && queue[0]) spawn(queue.shift());
      acc = Math.min(acc + dt, .04); while (acc >= 1 / 120) { acc -= 1 / 120; step(1 / 120); } draw(t);
    }, drop: (c, x) => drop(c, x, small(), FLAVOURS[hue = (hue + 1) % 6]), word, get B() { return B; },
  };
  return api;
}
