// The sports hall, its light, and 5,000 people drawn in one go.
import * as THREE from './vendor/three/three.module.js';
import { figure } from './figure.js';
import { seeded } from './people.js';

const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, v3 = (h) => new THREE.Vector3(...lin(h));
export const JACKETS = ['#c8372d', '#e8663c', '#1d5fbf', '#22335f', '#f2efe6', '#0f7f74', '#d9608a', '#7b3f98', '#5a6472', '#8a4b2a', '#58a4d8', '#2f6b34'];
export const YOU = '#ffd400';
const SKIN = ['#f3cfb3', '#e8b994', '#d19a6f', '#b07a50', '#8a5a38', '#6a4229', '#50311f'], HAIR = ['#1b1512', '#2c1d15', '#4a2e1c', '#7a4c28', '#b98a4e', '#8d8781', '#d8d4cd', '#6b2f1c'], CLOTH = ['#a43d52', '#2e6a78', '#e6dfd2', '#4c4f7c', '#7d9a5c'], LEGS = ['#26304a', '#1d2029', '#3e4a63', '#6b5a47', '#50565f', '#33403a'];

const LIGHT = /* glsl */`
uniform vec3 sun; uniform float night, time; uniform vec4 hall;                 // hall: half width, half depth, lamp spacing x, z
float bars(vec3 p, float soft) { float w = abs(fract((p.z + sun.z / -sun.x * (p.x + hall.x)) / 11.) - .5) * 11.; float s = .12 + soft * (p.x + hall.x) * .012; return smoothstep(4.35 + s, 4.35 - s, w) * smoothstep(1., 5., p.x + hall.x + p.y * 2.); }
vec3 lamps(vec3 p) { vec2 c = (fract(p.xz / hall.zw + .5) - .5) * hall.zw; float d = dot(c, c) / (hall.z * hall.w); return vec3(1., .78, .48) * (.26 + 1.25 * exp(-d * 9.)); }
vec3 finish(vec3 c) { c = c * (1. + c * .18) / (1. + c * .42); return pow(clamp(c * 1.12, 0., 1.), vec3(1. / 2.2)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
`;
// close up, jackets get a zip, pockets, a hem and cuffs
const DETAIL = /* glsl */`float q = floor(vQ.w + .5); if (q == 1.) { float zip = smoothstep(.007, .0045, abs(vQ.x)) * step(0., vQ.z); vC2 = mix(vC2, vec3(.72, .7, .64), zip * .85); vC2 *= 1. - .3 * smoothstep(.016, .009, abs(vQ.x)) * (1. - zip) * step(0., vQ.z); vC2 *= 1. - .34 * smoothstep(.006, .003, abs(vQ.y - .86)); vC2 *= 1. - .3 * smoothstep(.006, .003, abs(vQ.y - 1.02 - abs(vQ.x) * .5)) * smoothstep(.05, .06, abs(vQ.x)) * smoothstep(.14, .13, abs(vQ.x)) * step(0., vQ.z); } if (q == 2.) vC2 *= 1. - .3 * smoothstep(.006, .003, abs(vQ.y - .9)); vC2 *= q > .5 && q < 3.5 ? .95 + .1 * noise(vQ.xy * 60.) : 1.;`;
const POSE = /* glsl */`
attribute vec3 info; attribute vec4 d0, d1, s0;
vec3 rx(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 ry(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
bool has(float z, float v) { float hair = floor(v / 10.), coat = mod(v, 10.); return z < .5 || (z > 6.5 && z < 7.5) || (z > 7.5 && hair > 1.5 && hair < 3.5) || (z < 4.5 ? abs(z - hair) < .5 : z < 6.5 && abs(z - coat) < .5); }
void pose(inout vec3 p, inout vec3 n, float t) {
  float ph = d0.w, a = d1.x, run = d1.y, seed = s0.z, part = info.x; if (info.z > 6.5 && info.z < 7.5 && p.y < .85 && mod(s0.w, 10.) < 5.5) { p.y = .56; p.xz *= 1.12; } p.x *= s0.y; p.z *= mix(1., s0.y, .7);
  float quiet = 1. - min(1., a * 3.), yawn = max(0., d1.w), wave = max(0., -d1.w);
  if (part > .5 && part < 2.5) { float s = part < 1.5 ? 0. : 3.14159, th = sin(ph + s) * mix(.42, .85, run) * a, bend = (max(0., cos(ph + s)) * mix(.7, 1.7, run) + run * .25) * a; if (p.y < .46) { p -= vec3(0, .46, 0); p = rx(p, bend); n = rx(n, bend); p += vec3(0, .46, 0); } p -= vec3(0, .88, 0); p = rx(p, -th); n = rx(n, -th); p += vec3(0, .88, 0); }
  else if (part > 2.5 && part < 4.5) { float s = part < 3.5 ? 3.14159 : 0., side = part < 3.5 ? -1. : 1., th = sin(ph + s) * mix(.4, .8, run) * a, el = mix(.12, 1.55, run) * max(a, .15);
    if (side > 0.) { el = mix(el, 2.35, yawn); th = mix(th, .95, yawn); el = mix(el, .55 + .35 * sin(t * 9.), wave); th = mix(th, 2.75, wave); } else { th += (sin(seed * 40.) > .55 ? .32 : 0.) * quiet; el += (sin(seed * 40.) > .55 ? 1.1 : 0.) * quiet; }
    if (p.y < 1.1) { p -= vec3(0, 1.1, 0); p = rx(p, -el); n = rx(n, -el); p += vec3(0, 1.1, 0); } p -= vec3(0, 1.36, 0); p = rx(p, -th); n = rx(n, -th); p += vec3(0, 1.36, 0); }
  else if (part > 4.5) { float look = (sin(t * .43 + seed * 50.) + sin(t * .29 + seed * 91.)) * .38 * quiet, nod = sin(t * .37 + seed * 23.) * .1 * quiet - yawn * .42; p -= vec3(0, 1.47, 0); p = ry(rx(p, nod), look); n = ry(rx(n, nod), look); p += vec3(0, 1.47, 0); }
  if (part < .5 || part > 2.5) { float lean = run * a * .2 + a * .03; p -= vec3(0, .9, 0); p = rx(p, lean); n = rx(n, lean); p += vec3(0, .9, 0); }
  float sway = sin(t * .61 + seed * 60.) * .02 * quiet; p.x += sway * p.y; p.z += sin(t * .47 + seed * 33.) * .012 * quiet * p.y;
  p.y += (abs(cos(ph)) - .5) * mix(.035, .12, run) * a; p *= s0.x; p = ry(p, d0.z); n = ry(n, d0.z); p.xz += d0.xy;
}
`;

export function makeScene(canvas, hall, small) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 900), M = hall.N + 1, HW = hall.W / 2, HD = hall.D / 2, low = new THREE.Vector3(-.80, .42, .43).normalize();
  const U = { sun: { value: low.clone() }, night: { value: 0 }, time: { value: 0 }, hall: { value: new THREE.Vector4(HW, HD, hall.W / 5, hall.D / 3) }, eye: { value: new THREE.Vector3() }, focus: { value: new THREE.Vector3() }, lod: { value: 0 } };
  const own = []; const keep = (x) => (own.push(x), x);

  /* ---------- the people ---------- */
  const r = seeded(31), IB = (n, item, type = Float32Array, norm = false) => { const a = new THREE.InstancedBufferAttribute(new type(n * item), item, norm); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const all = { d0: IB(M, 4), d1: IB(M, 4), s0: IB(M, 4), cj: IB(M, 4, Uint8Array, true), ct: IB(M, 4, Uint8Array, true), cs: IB(M, 4, Uint8Array, true), ch: IB(M, 4, Uint8Array, true) }, own8 = new Uint8Array(M * 4);
  const put = (a, i, hex) => { const c = new THREE.Color(hex); a[i * 4] = Math.sqrt(c.r) * 255; a[i * 4 + 1] = Math.sqrt(c.g) * 255; a[i * 4 + 2] = Math.sqrt(c.b) * 255; a[i * 4 + 3] = 255; };     // stored as square roots, to keep the darks
  for (let i = 0; i < M; i++) { const you = i === hall.N, hair = 1 + Math.floor(r() * r() * 1.02 * 4.6), h = Math.min(4, hair), coat = r() < .4 ? 5 : 6; all.s0.array.set([(.94 + r() * .15) * (you ? 1.06 : 1), [.92, 1.03, 1.2][Math.floor(r() * 3)], r(), h * 10 + (you ? 5 : coat)], i * 4);
    put(all.cj.array, i, you ? YOU : JACKETS[Math.floor(r() * JACKETS.length)]); put(all.ct.array, i, LEGS[Math.floor(r() * LEGS.length)]); const k = Math.floor(r() * SKIN.length); put(all.cs.array, i, SKIN[k]); put(all.ch.array, i, h > 2 ? CLOTH[Math.floor(r() * CLOTH.length)] : HAIR[Math.floor(r() * (k > 3 ? 3 : HAIR.length))]); }
  own8.set(all.cj.array);
  const vs = (near) => /* glsl */`${LIGHT}${POSE}
    attribute vec4 cj, ct, cs, ch; uniform vec3 eye, focus; uniform float lod; varying vec3 vC, vN, vP; varying float vO; varying vec4 vQ;
    void main() { vec3 p = position, n = normal; vec2 e = d0.xy - eye.xz; float close = step(dot(e, e), lod * lod);
      if (!has(info.z, s0.w) || ${near ? 'false' : 'close > .5'}) { gl_Position = vec4(2., 2., 2., 1.); return; }
      float y = p.y; pose(p, n, time); vec4 c = info.y < .5 ? cj : info.y < 1.5 ? ct : info.y < 2.5 ? cs : info.y < 3.5 ? ch : info.y < 4.5 ? vec4(.2, .19, .2, 1) : info.y < 5.5 ? vec4(.2, .13, .12, 1) : info.y < 6.5 ? vec4(.86, .84, .8, 1) : fract(s0.z * 7.) < .5 ? cj * .86 : vec4(.88, .86, .82, 1.); vQ = vec4(position, info.x < .5 && info.y < .5 ? 1. : info.x > 2.5 && info.x < 4.5 && info.y < .5 ? 2. : info.y > .5 && info.y < 1.5 ? 3. : info.y > 2.5 && info.y < 3.5 ? 4. : 0.);
      vC = c.rgb * c.rgb; if (distance(d0.xy, focus.xy) > .25) { float g = dot(vC, vec3(.3, .5, .2)); vC = mix(vC, mix(vec3(g), vC, .55) * .72, focus.z); } vN = n; vP = p; vO = mix(1., smoothstep(-.1, 1.5, y), .25 + .65 * d1.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
  const fs = (near) => /* glsl */`${LIGHT} uniform vec3 eye; varying vec3 vC, vN, vP; varying float vO; varying vec4 vQ;
    void main() { vec3 vC2 = vC; ${near ? DETAIL : ''} vec3 n = normalize(vN), v = normalize(eye - vP); float day = 1. - night, l = bars(vP, 1.), d = max(0., dot(n, sun) * .85 + .15), rim = pow(1. - max(0., dot(n, v)), 3.);
      vec3 amb = mix(vec3(.30, .36, .42), vec3(.62, .66, .66), n.y * .5 + .5), c = vC2 * (amb * vO + vec3(1.55, 1.28, .92) * d * l * mix(.35, 1., vO)) + rim * l * vec3(.5, .4, .26) * vO * (.25 + vC);
      vec3 k = vC2 * (vec3(.075, .1, .19) + lamps(vP) * (.3 + .7 * max(0., n.y * .75 + .25)) * mix(.3, 1., vO)); c += vec3(1., .82, .55) * (1. - exp(-.022 * max(0., distance(eye, vP) - 2.))) * smoothstep(9., 2., eye.y) * (.25 + .5 * l); gl_FragColor = vec4(finish(mix(k, c, day)), 1.); }`;
  const inst = (geo, attrs, count, mat, order) => { const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(geo.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(geo.normal, 3)); g.setAttribute('info', new THREE.BufferAttribute(geo.info, 3)); for (const k in attrs) g.setAttribute(k, attrs[k]); g.instanceCount = count; const m = new THREE.Mesh(g, keep(mat)); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const far = inst(figure(1), all, M, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs(false), fragmentShader: fs(false) }), 5);
  const NEAR = 260, nearA = {}; for (const k in all) nearA[k] = IB(NEAR, 4, all[k].array.constructor, all[k].normalized); const near = inst(figure(2), nearA, 0, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs(true), fragmentShader: fs(true) }), 4);
  // shadows are the same people pressed flat onto the floor, counted once per pixel
  const shade = inst(figure(0), { d0: all.d0, d1: all.d1, s0: all.s0 }, M, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendEquation: THREE.AddEquation, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    vertexShader: `${LIGHT}${POSE} varying vec3 vP; void main() { vec3 p = position, n = normal; if (!has(info.z, s0.w)) { gl_Position = vec4(2., 2., 2., 1.); return; } pose(p, n, time); vec3 s = mix(sun, normalize(vec3(sun.x * .25, 1., sun.z * .25)), night); p.xz -= s.xz / s.y * p.y; p.y = .012; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `${LIGHT} varying vec3 vP; void main() { float a = mix(bars(vP, 1.) * .62 + .1, .5, night); gl_FragColor = vec4(mix(vec3(1.), mix(vec3(.42, .55, .66), vec3(.45, .5, .62), night), a), 1.); }` }), 2);

  /* ---------- the floor, its paint and the walls ---------- */
  const plane = (w, d, x, y, z, mat, order = 0) => { const g = keep(new THREE.PlaneGeometry(w, d)); g.rotateX(-Math.PI / 2); g.translate(x, y, z); const m = new THREE.Mesh(g, keep(mat)); m.renderOrder = order; scene.add(m); return m; };
  const worldV = 'varying vec3 vP; varying vec2 vU; varying vec4 vC; attribute vec4 tint; void main() { vP = position; vU = uv; vC = tint; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
  const lightFloor = /* glsl */`
    uniform vec3 eye; varying vec3 vP; varying vec2 vU; varying vec4 vC;
    vec3 lay(vec3 base, float gloss) { float day = 1. - night; vec3 v = normalize(vP - eye), rf = reflect(v, vec3(0, 1, 0)); float fr = .03 + .5 * pow(1. - max(0., -v.y), 4.); vec3 sky = vec3(0);
      if (rf.x < -.001) { float t = (vP.x + hall.x + 1.5) / -rf.x; vec3 q = vP + rf * t; float w = smoothstep(4.9, 3.9, abs(fract(q.z / 11.) - .5) * 11.) * smoothstep(1.2, 3., q.y) * smoothstep(13., 9., q.y); sky = vec3(1.5, 1.35, 1.1) * w; } sky += vec3(.5, .5, .46) * (1. - night) * .4;
      vec3 c = base * (vec3(.52, .58, .60) + vec3(1.28, 1.06, .78) * .72 * bars(vP, 1.)) + sky * fr * gloss; vec3 k = base * (vec3(.05, .075, .15) + lamps(vP) * .72) + fr * gloss * lamps(vP) * .25; return finish(mix(k, c, day)); }`;
  const basics = (g) => { g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4)); return g; };
  const floorMat = keep(new THREE.ShaderMaterial({ uniforms: { ...U, mint: { value: v3('#6ab491') }, mat: { value: v3('#152544') }, edge: { value: new THREE.Vector2(HW + 1.6, HD + .4) } }, vertexShader: worldV, fragmentShader: `${LIGHT}${lightFloor} uniform vec3 mint, mat; uniform vec2 edge;
    void main() { float board = floor(vP.z / .32), k = hash(vec2(board, floor(vP.x / 2.4 + hash(vec2(board, 3.)) * 7.))); vec3 c = mint * (.965 + .05 * k + .05 * (noise(vP.xz * .16) - .5)); float o = step(edge.y, vP.z); c = mix(c, mat * (.94 + .12 * noise(vP.xz * 3.)), o); gl_FragColor = vec4(lay(c, 1. - o), 1.); }` }));
  const fl = new THREE.Mesh(basics(keep(new THREE.PlaneGeometry(420, 260))), floorMat); fl.geometry.rotateX(-Math.PI / 2); scene.add(fl);

  // court lines, as flat strips
  const paint = { p: [], c: [] }, quad = (a, b, c, d, col) => { for (const q of [a, b, c, a, c, d]) { paint.p.push(q[0], .004, q[1]); paint.c.push(...col); } }, W = [...lin('#ffffff'), .8], O = [...lin('#ef7d32'), .85], V = [...lin('#1f3a78'), .75];
  const seg = (x0, z0, x1, z1, w, col) => { const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l * w / 2, nz = (x1 - x0) / l * w / 2; quad([x0 + nx, z0 + nz], [x1 + nx, z1 + nz], [x1 - nx, z1 - nz], [x0 - nx, z0 - nz], col); };
  const rect = (x0, z0, x1, z1, w, col) => { seg(x0 - w / 2, z0, x1 + w / 2, z0, w, col); seg(x0 - w / 2, z1, x1 + w / 2, z1, w, col); seg(x0, z0, x0, z1, w, col); seg(x1, z0, x1, z1, w, col); };
  const arc = (x, z, rad, a0, a1, w, col, n = 72) => { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, A = (t, q) => [x + Math.cos(t) * q, z + Math.sin(t) * q]; quad(A(a, rad - w / 2), A(b, rad - w / 2), A(b, rad + w / 2), A(a, rad + w / 2), col); } };
  { const X = HW - 1.4, Z0 = -HD + 1.2, Z1 = hall.base + .6 + (hall.name === 'tall' ? 0 : 0), mz = (Z0 + Z1) / 2, w = .13; rect(-X, Z0, X, Z1, w * 1.3, W); if (hall.name === 'wide') { seg(0, Z0, 0, Z1, w, W); arc(0, mz, 6, 0, 6.2832, w, W); for (const s of [-1, 1]) { arc(s * X, mz, 12, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2, w, O); arc(s * X, mz, 15, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2, w * .8, V); for (const c of [-1, 1]) { const cx = s * 25; rect(cx - 14, mz + c * 10.4 - 8, cx + 14, mz + c * 10.4 + 8, w * .8, V); seg(cx, mz + c * 10.4 - 8, cx, mz + c * 10.4 + 8, w * .8, V); } } rect(-9, Z0 + 3, 9, Z1 - 3, w, O); } else { seg(-X, mz, X, mz, w, W); arc(0, mz, 4.5, 0, 6.2832, w, W); for (const s of [-1, 1]) { arc(0, s > 0 ? Z1 : Z0, 9, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2 : Math.PI, w, O); rect(-6, mz + s * 11 - 7, 6, mz + s * 11 + 7, w * .8, V); } } }
  const flat = (order, frag, extra = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...extra }, vertexShader: worldV, transparent: true, depthWrite: false, fragmentShader: `${LIGHT}${lightFloor} ${frag}` });
  const strip = (P, C, order, mat) => { const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(C), 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.frustumCulled = false; scene.add(m); return m; };
  const WEAR = 'float wear = smoothstep(.12, .42, noise(vP.xz * 5.) * .6 + noise(vP.xz * 17.) * .5);'; const lineMat = keep(flat(1, `uniform float show; void main() { ${WEAR} gl_FragColor = vec4(lay(vC.rgb, .4), vC.a * mix(.62, 1., wear) * show); }`, { show: { value: 1 } }));
  strip(paint.p, paint.c, 1, lineMat).material.side = THREE.DoubleSide;

  // walls: wood below, pale plaster above, tall windows on the left
  const wallV = 'varying vec3 vP; varying vec2 vU; void main() { vP = position; vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
  const wall = (w, h, place, side) => { const g = keep(new THREE.PlaneGeometry(w, h)); g.translate(0, h / 2, 0); place(g); const m = new THREE.Mesh(g, keep(new THREE.ShaderMaterial({ uniforms: { ...U, side: { value: side } }, vertexShader: wallV, side: THREE.DoubleSide, fragmentShader: `${LIGHT} uniform float side; varying vec3 vP; varying vec2 vU;
    void main() { float u = side > .5 ? vP.z : vP.x, y = vP.y; vec3 wood = mix(vec3(.50, .27, .11), vec3(.62, .36, .16), hash(vec2(floor(u / .6), floor(y / 1.3)))); wood *= .8 + .2 * smoothstep(0., .03, abs(fract(u / .6) - .5) * .6 - .27 + .3); vec3 plaster = vec3(.86, .84, .78); vec3 c = mix(wood, plaster, step(2.6, y)); c = mix(c, vec3(.93, .47, .17), step(2.6, y) * step(y, 2.85)); float shadow = mix(.72, 1., smoothstep(0., 1.2, y));
      vec3 day = c * shadow * vec3(.86, .88, .86), dark = c * (vec3(.05, .07, .14) + vec3(1., .74, .42) * .22 * exp(-pow((y - 5.) * .28, 2.)) * (.6 + .4 * cos(u / hall.z * 6.283)));
      if (side > .5 && side < 1.5) { float w = abs(fract(u / 11.) - .5) * 11., v = step(w, 4.35) * step(3.2, y) * step(y, 15.); float bar = max(smoothstep(.09, .05, abs(fract(u / 2.17) - .5) * 2.17), smoothstep(.09, .05, abs(fract((y - 3.2) / 2.4) - .5) * 2.4)); bar = mix(bar, .16, smoothstep(.08, .4, fwidth(vP.z) + fwidth(vP.y))); vec3 glass = mix(vec3(1.5, 1.32, 1.02), vec3(1.15, 1.28, 1.42), smoothstep(5., 15., y)); day = mix(day, mix(glass, vec3(.42, .38, .33), bar), v); dark = mix(dark, mix(vec3(.012, .022, .06), vec3(.03), bar), v); }
      if (side < .5) { float l = bars(vec3(vP.x, vP.y, vP.z + .1), 1.); day *= 1. + vec3(.55, .42, .22) * l * smoothstep(9., 2., y); float b = step(abs(fract(vP.x / 18.) - .5) * 18., 3.) * step(.35, y) * step(y, 2.6); float rung = smoothstep(.06, .03, abs(fract(y / .3) - .5) * .3) + smoothstep(.07, .04, abs(fract(vP.x / 1.5) - .5) * 1.5); day = mix(day, vec3(.72, .5, .28) * .8, b * min(1., rung)); }
      gl_FragColor = vec4(finish(mix(dark, day, 1. - night)), 1.); }` }))); scene.add(m); return m; };
  wall(420, 70, (g) => g.translate(0, 0, -HD - 1.6), 0); wall(200, 70, (g) => { g.rotateY(Math.PI / 2); g.translate(-HW - 3.4, 0, 0); }, 1); wall(200, 70, (g) => { g.rotateY(-Math.PI / 2); g.translate(HW + 3.4, 0, 0); }, 2);

  { const g = keep(new THREE.PlaneGeometry(420, 260)); g.rotateX(Math.PI / 2); g.translate(0, 16, 0); const m = new THREE.Mesh(g, keep(new THREE.ShaderMaterial({ uniforms: U, vertexShader: wallV, fragmentShader: `${LIGHT} varying vec3 vP; void main() { float b = smoothstep(.35, .3, abs(fract(vP.z / 7.) - .5) * 7.), s = smoothstep(.12, .08, abs(fract(vP.x / 2.5) - .5) * 2.5), l = smoothstep(.55, .45, abs(fract(vP.x / hall.z) - .5) * hall.z) * smoothstep(1.6, 1.5, abs(fract(vP.z / hall.w) - .5) * hall.w); vec3 c = mix(vec3(.70, .70, .66), vec3(.56, .56, .54), s * .5); c = mix(c, vec3(.45, .30, .17), b); gl_FragColor = vec4(finish(mix(mix(c * vec3(.06, .08, .14), vec3(1.6, 1.3, .9), l), mix(c, vec3(.95), l), 1. - night)), 1.); }` }))); scene.add(m); }

  /* ---------- painted words ---------- */
  const TW = small ? 2048 : 4096, sheet = document.createElement('canvas'); sheet.width = TW; sheet.height = small ? 1536 : 2048; const sc = sheet.getContext('2d'); sc.fillStyle = '#000'; sc.fillRect(0, 0, TW, sheet.height); sc.fillStyle = '#fff'; sc.textBaseline = 'alphabetic';
  const tex = keep(new THREE.CanvasTexture(sheet)); tex.format = THREE.RedFormat; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.colorSpace = THREE.NoColorSpace; tex.flipY = true;
  let cx = 6, cy = 6, rowH = 0; const words = {}, INK = [...lin('#14224a'), .96], cache = new Map();
  function word(text, px) { const key = text + px; if (cache.has(key)) return cache.get(key); sc.font = `800 ${px}px Overpass`; const m = sc.measureText(text), w = Math.ceil(m.width) + 8, h = Math.ceil(px * 1.12); if (cx + w > TW) { cx = 6; cy += rowH + 6; rowH = 0; } sc.fillText(text, cx + 4, cy + px * .82); const u = { x: cx, y: cy, w, h, px }; cx += w + 6; rowH = Math.max(rowH, h); cache.set(key, u); return u; }
  const SQ = .8, big = (t) => { sc.font = '800 100px Overpass'; return Math.floor(Math.min(small ? 170 : 250, (TW - 30) / sc.measureText(t).width * 100)); };      // narrower, because the camera looks across the floor
  function words4(q, labels, lines, ask) {
    const P = [], C = [], T = []; const add = (text, x, z, size, align, a) => { const u = word(text, size > 2.3 ? big(text) : small ? 74 : 96), k = size / (u.px * .72), w = u.w * k * SQ, up = u.px * .82 * k, dn = u.h * k - up, l = align === 'right' ? x - w : x - w / 2, uv = [u.x / TW, 1 - u.y / sheet.height, (u.x + u.w) / TW, 1 - (u.y + u.h) / sheet.height]; for (const [a0, b0] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { P.push(l + a0 * w, .008, z - up + b0 * (up + dn)); T.push(uv[a0 * 2], uv[1 + b0 * 2]); C.push(INK[0], INK[1], INK[2], a); } };
    for (const l of labels) add(l.text, l.x, l.z, l.size, l.align, l.faint ? .7 : .96); if (ask) { const u = word(ask, big(ask)), k = 1 / (u.px * .72), size = Math.min(hall.ask[1], (hall.W - (small ? 1.6 : 8)) / (u.w * k * SQ)); add(ask, 0, hall.ask[0], size, '', .96); }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2)); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(C), 4));
    const wipe = { value: 0 }, m = new THREE.Mesh(g, keep(flat(1, `uniform sampler2D map; uniform float wipe; void main() { ${WEAR} float a = smoothstep(.3, .62, texture2D(map, vU).r) * smoothstep(0., .06, wipe * 1.12 - (vP.x / hall.x * .5 + .5) - noise(vP.xz * 1.4) * .05); gl_FragColor = vec4(lay(mix(vC.rgb, vec3(.95), night), .3), a * vC.a * mix(.7, 1., wear)); }`, { map: { value: tex }, wipe }))); m.renderOrder = 1; m.frustumCulled = false; m.visible = false; scene.add(m);
    const lp = [], lc = [], save = [paint.p, paint.c]; paint.p = lp; paint.c = lc; for (const [a, b, c, d, e] of lines) seg(a, b, c, d, e ? .1 : .22, [...lin('#14224a'), e || .95]); [paint.p, paint.c] = save; let lm = null; if (lp.length) { lm = strip(lp, lc, 1, keep(flat(1, `uniform float wipe; void main() { ${WEAR} gl_FragColor = vec4(lay(mix(vC.rgb, vec3(.95), night), .3), vC.a * mix(.7, 1., wear) * smoothstep(0., .04, wipe * 1.05 - (vP.x / hall.x * .5 + .5))); }`, { wipe }))); lm.material.side = THREE.DoubleSide; lm.visible = false; }
    words[q] = { m, lm, wipe }; tex.needsUpdate = true;
  }

  /* ---------- camera and frame ---------- */
  const T = new THREE.Vector3(); let H = 1, WW = 1;
  function look(c, shift = 0) { const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch); T.set(c.x, c.y, c.z); cam.position.set(c.x + Math.sin(c.yaw) * cp * c.dist, c.y + sp * c.dist, c.z + Math.cos(c.yaw) * cp * c.dist); cam.up.set(0, 1, 0); cam.lookAt(T); cam.fov = c.fov; cam.near = Math.max(.08, c.dist * .02); cam.far = c.dist + 400; cam.updateProjectionMatrix(); cam.projectionMatrix.elements[9] += shift; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld(); U.eye.value.copy(cam.position); }
  const nearIds = new Int32Array(NEAR);
  function draw(crowd, colours) {
    const { d0, d1 } = all, a = d0.array, b = d1.array, { x, z, h, phase, amp, run, dens, pose } = crowd; for (let i = 0, k = 0; i < M; i++, k += 4) { a[k] = x[i]; a[k + 1] = z[i]; a[k + 2] = h[i]; a[k + 3] = phase[i]; b[k] = amp[i]; b[k + 1] = run[i]; b[k + 2] = dens[i]; b[k + 3] = pose[i]; } d0.needsUpdate = d1.needsUpdate = true; if (colours) all.cj.needsUpdate = true;
    // the closest people get the detailed figure
    const e = cam.position; let n = 0, R = e.y < 16 ? 13 : 0; if (R) { for (;;) { n = 0; const r2 = R * R; let over = false; for (let i = 0; i < M; i++) { const dx = x[i] - e.x, dz = z[i] - e.z; if (dx * dx + dz * dz <= r2) { if (n === NEAR) { over = true; break; } nearIds[n++] = i; } } if (!over) break; R *= .86; } }
    U.lod.value = R || -1; if (!R) U.lod.value = 0; near.geometry.instanceCount = n; near.visible = n > 0; if (n) for (const k in all) { const s = all[k].array, t = nearA[k].array; for (let j = 0; j < n; j++) { const i = nearIds[j] * 4; t[j * 4] = s[i]; t[j * 4 + 1] = s[i + 1]; t[j * 4 + 2] = s[i + 2]; t[j * 4 + 3] = s[i + 3]; } nearA[k].needsUpdate = true; }
    renderer.info.reset(); renderer.clear(); renderer.render(scene, cam);
  }
  return { cam, U, all, own8, put, words, words4, look, draw, renderer, low, lineShow: lineMat.uniforms.show,
    size(w, h, ratio) { WW = w; H = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.aspect = w / h; void H; },
    warm() { renderer.compile(scene, cam); renderer.initTexture(tex); },
    dispose() { own.forEach((o) => o.dispose?.()); renderer.dispose(); renderer.forceContextLoss?.(); } };
}
