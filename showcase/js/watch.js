// Pell Three: a hand-wound watch modelled part by part. Scroll position is the
// only timeline, so the watch opens and closes in both directions.
// Train: 80:10, 75:10, 80:8. Centre wheel once an hour, fourth wheel once a
// minute, escape wheel (15 teeth) ten times a minute, five beats a second.
import * as THREE from '../vendor/three.module.min.js';
import { reduced, clamp, lerp, smooth, damp, rng, $, $$, dpr } from './stage.js';

const TAU = Math.PI * 2;
const AX = { centre: [0, 0], third: [.677, -.593], fourth: [0, -1.05], escape: [-.682, -1.298], fork: [-1.115, -.88], balance: [-1.17, -.06], barrel: [.45, .77] };
//               closed z, open z
const LAYER = { glass: [.40, 7.3], second: [.285, 5.0], minute: [.33, 5.9], hour: [.29, 5.45], dial: [.20, 3.9], plate: [.06, 2.35], barrel: [-.12, 1.15], centre: [-.10, .72], third: [-.17, .30], fourth: [-.23, -.10], escape: [-.17, -.55], fork: [-.20, -.95], balance: [-.30, -1.65], bridges: [-.40, -2.9], cock: [-.46, -3.5], body: [0, -5.3], back: [-.56, -7.1] };
const ORDER = Object.keys(LAYER);

const circle = (r, n = 96) => Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.cos(i / n * TAU) * r, Math.sin(i / n * TAU) * r));
const hole = (x, y, r) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, TAU, true); return p; };
const ext = (shape, d, bevel = .008, cs = 24) => { const g = new THREE.ExtrudeGeometry(shape, { depth: d - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: cs }); g.translate(0, 0, -d / 2 + bevel); return g; };

function gear(teeth, r, d, { spokes = 5, rim = .12, hub = .13, club = false, depth } = {}) {
  const h = depth ?? TAU * r / teeth * .62, pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = i / teeth * TAU, s = TAU / teeth, P = (f, R) => pts.push(new THREE.Vector2(Math.cos(a + f * s) * R, Math.sin(a + f * s) * R));
    if (club) { P(0, r - h); P(.22, r - h); P(.52, r - h * .35); P(.60, r); P(.80, r + h * .06); P(.86, r - h * .22); P(.72, r - h); }
    else { P(0, r - h); P(.22, r - h); P(.27, r - h * .3); P(.38, r); P(.5, r + h * .10); P(.62, r); P(.73, r - h * .3); P(.78, r - h); }
  }
  const s = new THREE.Shape(pts), R = r - h - rim;
  if (spokes) for (let i = 0; i < spokes; i++) {
    const w = .035, p = new THREE.Path(), a0 = i / spokes * TAU, a1 = (i + 1) / spokes * TAU, o = Math.asin(w / R), q = Math.asin(Math.min(.8, w / hub));
    p.absarc(0, 0, R, a0 + o, a1 - o, false); p.absarc(0, 0, hub, a1 - q, a0 + q, true); p.closePath(); s.holes.push(p);
  }
  return ext(s, d, Math.min(.008, d * .2), 20);
}
function hull(cs, clip = 1.86) { // convex hull of circles, trimmed to the movement's edge
  const P = cs.flatMap(([x, y, r]) => circle(r, 40).map(v => [v.x + x, v.y + y])).map(([x, y]) => { const l = Math.hypot(x, y); return l > clip ? [x * clip / l, y * clip / l] : [x, y]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const X = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = L => { const h = []; for (const p of L) { while (h.length > 1 && X(h.at(-2), h.at(-1), p) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  return new THREE.Shape([...half(P), ...half([...P].reverse())].map(p => new THREE.Vector2(...p)));
}
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// A flat spring as a ribbon; the inner end turns, the outer end is fixed.
class Spiral {
  constructor(r0, r1, turns, w, t, mat, seg = 420) {
    Object.assign(this, { r0, r1, turns, w, t, seg });
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((seg + 1) * 12), 3));
    const ix = []; for (let i = 0; i < seg; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); }
    g.setIndex(ix); this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = true; this.wind(0); g.computeVertexNormals(); this.mesh.frustumCulled = false;
  }
  wind(a, normals) {
    const p = this.geo.attributes.position.array; let j = 0;
    for (let i = 0; i <= this.seg; i++) {
      const s = i / this.seg, f = s * this.turns * TAU + a * (1 - s), r = lerp(this.r0, this.r1, s) * (1 + a * .035 * Math.sin(s * Math.PI)), c = Math.cos(f), n = Math.sin(f);
      for (const [dr, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const R = r + dr * this.t / 2; p[j++] = c * R; p[j++] = n * R; p[j++] = dz * this.w / 2; }
    }
    this.geo.attributes.position.needsUpdate = true; if (normals) this.geo.computeVertexNormals();
  }
}

export function watch(el) {
  const cv = $('canvas', el), pin = $('.pin', el), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.08; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, .5, 80);

  // Studio: salmon walls, three softboxes, black flags so metal has edges.
  { const E = new THREE.Scene(); E.background = new THREE.Color('#d99a7e').multiplyScalar(.42);
    const box = (x, y, z, w, h, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); E.add(m); };
    box(-7, 6, 7, 7, 4, '#fff4e6', 9); box(8, 3, 5, 2.2, 9, '#ffffff', 8); box(0, 9, -3, 12, 3, '#fff', 5); box(-9, -1, -4, 2, 8, '#ffd9c2', 5); box(3, -8, 5, 9, 2, '#ff9d74', 2.4);
    box(2.5, 5, 9, 3, 5, '#120806', 1); box(-4, -4, 9, 5, 3, '#120806', 1); box(-9.5, 5, 0, 2, 7, '#0a0504', 1); box(-1, 2, 13, 13, 6, '#ffe6d2', 1.15); box(-2.5, 3.5, 10, 1.1, 9, '#fffaf2', 7); box(6.5, 1, 9, 1.6, 9, '#0c0504', 1); box(-6, -7, 3, 6, 5, '#0c0504', 1); box(9, -4, -2, 5, 5, '#160a07', 1);
    const P = new THREE.PMREMGenerator(R); S.environment = P.fromScene(E, .018).texture; P.dispose(); }
  const key = new THREE.DirectionalLight('#fff0de', 2.1); key.position.set(-5, 7, 8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .02; key.shadow.radius = 3;
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 26 }); S.add(key);

  const std = (color, roughness, metalness = 1, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
  const perl = canvasTex(1024, 1024, (g, w) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, w); const n = 26, s = w / n; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i * s, y = j * s; const q = g.createConicGradient(i * .3 + j * .4, x, y); for (let k = 0; k <= 8; k++) q.addColorStop(k / 8, k % 2 ? '#5c5c5c' : '#b4b4b4'); g.fillStyle = q; g.beginPath(); g.arc(x, y, s * .66, 0, TAU); g.fill(); g.strokeStyle = 'rgba(40,40,40,.5)'; g.lineWidth = 1; g.stroke(); } }, false);
  const geneva = canvasTex(1024, 1024, (g, w) => { const n = 11, s = w / n; for (let i = 0; i < n; i++) { const q = g.createLinearGradient(i * s, 0, (i + 1) * s, 0); q.addColorStop(0, '#303030'); q.addColorStop(.5, '#9a9a9a'); q.addColorStop(.97, '#e8e8e8'); q.addColorStop(1, '#202020'); g.fillStyle = q; g.fillRect(i * s, 0, s, w); } g.globalAlpha = .10; for (let i = 0; i < 2600; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random(), 60 * Math.random()); } }, false);
  for (const t of [perl, geneva]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.27, .27); t.offset.set(.5, .5); } geneva.rotation = .5;
  const brass = std('#e8b356', .24), gilt = std('#ffd08a', .2), steel = std('#dfe2e6', .2), dark = std('#8b9097', .34), blue = std('#2347c4', .2), hollow = std('#1a0f0c', .8, 0),
    plateM = std('#e9d2b8', .32, 1, { bumpMap: perl, bumpScale: .22 }), bridgeM = std('#ece6e0', .55, 1, { bumpMap: geneva, bumpScale: .5, roughnessMap: geneva }),
    ruby = new THREE.MeshPhysicalMaterial({ color: '#e0093f', roughness: .06, metalness: 0, clearcoat: 1, emissive: '#8a0024', emissiveIntensity: .75 }),
    leather = std('#4a1f16', .72, 0), glassM = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .02, metalness: 0, transparent: true, opacity: .13, clearcoat: 1, envMapIntensity: 1.5, depthWrite: false });

  const W = new THREE.Group(); S.add(W);
  const L = Object.fromEntries(ORDER.map(k => { const g = new THREE.Group(); W.add(g); return [k, g]; }));
  const put = (g, geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  const cyl = (r, h, n = 40) => { const g = new THREE.CylinderGeometry(r, r, h, n); g.rotateX(Math.PI / 2); return g; };
  // Turned parts: doubled points keep each edge of the profile crisp.
  const turn = (pts, n = 140) => { const g = new THREE.LatheGeometry(pts.flatMap(p => [new THREE.Vector2(...p), new THREE.Vector2(...p)]), n); g.rotateX(Math.PI / 2); return g; };
  const ring = (a, b, h, v = .01, n = 120) => { const q = h / 2; return turn([[a, q - v], [a, -q + v], [a + v, -q], [b - v, -q], [b, -q + v], [b, q - v], [b - v, q], [a + v, q], [a, q - v]], n); };
  let parts = 0; const count = n => parts += n;
  const screwHead = (() => { const s = new THREE.Shape(circle(.072, 28)); const p = new THREE.Path([[-.066, -.012], [-.066, .012], [.066, .012], [.066, -.012]].map(v => new THREE.Vector2(...v))); s.holes.push(p); return ext(s, .05, .008); })();
  const screw = (g, x, y, z, a = 0) => { const m = put(g, screwHead, blue, x, y, z); m.rotation.z = a; put(g, cyl(.06, .02, 20), hollow, x, y, z + (z < 0 ? .01 : -.01), false); put(g, cyl(.034, .16, 14), blue, x, y, z + (z < 0 ? .10 : -.1)); count(1); };
  const jewelG = new THREE.TorusGeometry(.052, .030, 14, 32), chat = ring(.075, .108, .035, .006, 40);
  const jewel = (g, x, y, z) => { put(g, jewelG, ruby, x, y, z); put(g, chat, gilt, x, y, z); put(g, cyl(.022, .05, 14), steel, x, y, z); count(1); };

  // Glass and bezel
  { const b = turn([[1.93, -.10], [2.17, -.10], [2.17, -.04], [2.10, .04], [2.075, .055], [1.99, .10], [1.95, .10], [1.93, .08], [1.93, -.10]]); put(L.glass, b, steel);
    const d = []; for (let i = 0; i <= 14; i++) { const r = 1.94 * i / 14; d.push(new THREE.Vector2(r, .16 * (1 - (r / 1.94) ** 2.4) + .055)); } const g = new THREE.LatheGeometry(d, 96); g.rotateX(Math.PI / 2); put(L.glass, g, glassM, 0, 0, 0, false).renderOrder = 5; count(2); }

  // Dial: salmon, brushed from the centre, small seconds at six
  { const D = 2048, t = canvasTex(D, D, (g, w) => {
      const c = w / 2, u = w / 3.84, r = rng(4); g.fillStyle = '#dd8763'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 5200; i++) { const a = r() * TAU, k = .3 + r() * .7; g.strokeStyle = r() < .5 ? 'rgba(255,214,190,.10)' : 'rgba(120,48,26,.085)'; g.lineWidth = 1 + r() * 1.4; g.beginPath(); g.moveTo(c + Math.cos(a) * c * k * .2, c + Math.sin(a) * c * k * .2); g.lineTo(c + Math.cos(a) * c * 1.42, c + Math.sin(a) * c * 1.42); g.stroke(); }
      const sy = c + 1.05 * u, sr = .56 * u; g.save(); g.beginPath(); g.arc(c, sy, sr, 0, TAU); g.fillStyle = '#d07a56'; g.fill(); g.clip(); for (let k = 0; k < 70; k++) { g.strokeStyle = k % 2 ? 'rgba(90,32,16,.17)' : 'rgba(255,220,200,.2)'; g.lineWidth = 2; g.beginPath(); g.arc(c, sy, k * sr / 62, 0, TAU); g.stroke(); } g.restore();
      const ink = '#341410'; g.strokeStyle = g.fillStyle = ink; g.lineCap = 'butt';
      for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, k = i % 5 === 0; g.lineWidth = k ? 7 : 3.4; const r0 = (k ? 1.70 : 1.745) * u, r1 = 1.80 * u; g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); g.stroke(); }
      for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, k = i % 5 === 0; g.lineWidth = k ? 5 : 2.4; g.beginPath(); g.moveTo(c + Math.sin(a) * sr * (k ? .80 : .88), sy - Math.cos(a) * sr * (k ? .80 : .88)); g.lineTo(c + Math.sin(a) * sr * .95, sy - Math.cos(a) * sr * .95); g.stroke(); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `500 ${.115 * u}px Jost, sans-serif`; [['60', 0], ['15', 1], ['30', 2], ['45', 3]].forEach(([s, i]) => g.fillText(s, c + Math.sin(i * Math.PI / 2) * sr * .62, sy - Math.cos(i * Math.PI / 2) * sr * .62 + 4));
      g.font = `500 ${.27 * u}px Jost, sans-serif`; g.fillText('Pell', c, c - .82 * u); g.font = `400 ${.10 * u}px Jost, sans-serif`; g.fillText('Three', c, c - .62 * u);
    });
    const s = new THREE.Shape(circle(1.92)); s.holes.push(hole(0, 0, .05)); s.holes.push(hole(0, -1.05, .035)); const g = ext(s, .05, .006, 96);
    const uv = g.attributes.uv, ps = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / 3.84 + .5, ps.getY(i) / 3.84 + .5);
    put(L.dial, g, [std('#ffffff', .36, .62, { map: t }), brass]);
    const bat = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w * .8, h); s.lineTo(-w * .8, h); s.closePath(); return ext(s, .05, .014, 2); }, b1 = bat(.034, .17), b2 = bat(.034, .12);
    for (let i = 0; i < 12; i++) if (i !== 6) { const a = i / 12 * TAU, r = i % 3 ? 1.50 : 1.46, n = i === 0 ? [-.055, .055] : [0]; for (const o of n) { const m = put(L.dial, i % 3 ? b2 : b1, steel, Math.sin(a) * r + Math.cos(a) * o, Math.cos(a) * r - Math.sin(a) * o, .045); m.rotation.z = -a; count(1); } } count(1); }

  // Hands
  const hand = (len, w, tail, hubR) => { const s = new THREE.Shape(); s.moveTo(-w * .55, 0); s.lineTo(-w, len * .62); s.lineTo(0, len); s.lineTo(w, len * .62); s.lineTo(w * .55, 0); s.lineTo(w * .4, -tail); s.lineTo(-w * .4, -tail); s.closePath(); const g = new THREE.Group(); put(g, ext(s, .022, .008, 4), blue); put(g, ring(.0301, hubR, .034, .006, 32), blue); put(g, cyl(.03, .05, 20), steel); count(1); return g; };
  const hH = hand(.98, .058, .16, .10), hM = hand(1.52, .044, .2, .085), hS = hand(.46, .013, .14, .035); L.hour.add(hH); L.minute.add(hM); L.second.add(hS); hS.position.set(0, -1.05, 0);

  // Main plate
  { const s = new THREE.Shape(circle(1.88)); for (const k of ['centre', 'third', 'fourth', 'escape', 'fork', 'balance']) s.holes.push(hole(...AX[k], .098)); s.holes.push(hole(-1.42, .85, .17)); s.holes.push(hole(1.42, -.05, .13)); put(L.plate, ext(s, .11, .012, 60), plateM); put(L.plate, ring(1.80, 1.89, .15, .012), gilt); count(1);
    for (const k of ['third', 'fourth', 'escape', 'fork', 'balance', 'centre']) { jewel(L.plate, ...AX[k], .04); jewel(L.plate, ...AX[k], -.04); } for (const a of [.35, 1.95, 3.3, 5.1]) screw(L.plate, Math.cos(a) * 1.67, Math.sin(a) * 1.67, .06, a); }

  // Wheels
  const pinion = (teeth, r, h) => gear(teeth, r, h, { spokes: 0, depth: r * .42 });
  const wheel = (k, geo, mat, pin, ph, pz, arbor) => { const g = new THREE.Group(); g.position.set(...AX[k], 0); put(g, geo, mat); if (pin) put(g, pin, steel, 0, 0, pz); put(g, cyl(.026, arbor, 16), steel); put(g, cyl(.05, .07, 24), steel); L[k].add(g); count(2); return g; };
  const wC = wheel('centre', gear(80, .80, .045, { spokes: 5 }), gilt, pinion(12, .12, .16), .16, .07, .5);
  const wT = wheel('third', gear(75, .72, .04, { spokes: 5, rim: .09, hub: .11 }), gilt, pinion(10, .11, .14), .14, .07, .42);
  const wF = wheel('fourth', gear(80, .66, .036, { spokes: 5, rim: .08, hub: .10 }), gilt, pinion(10, .10, .14), .14, .07, .6);
  const wE = wheel('escape', gear(15, .42, .036, { spokes: 4, rim: .05, hub: .08, club: true, depth: .11 }), steel, pinion(8, .072, .14), .14, .07, .4);
  const barrel = new THREE.Group(); barrel.position.set(...AX.barrel, 0); L.barrel.add(barrel);
  put(barrel, gear(84, .80, .05, { spokes: 0 }), brass, 0, 0, -.10); put(barrel, ring(.66, .72, .22, .012), brass); put(barrel, cyl(.70, .02, 80), brass, 0, 0, -.10); put(barrel, cyl(.13, .30, 30), steel); put(barrel, cyl(.05, .42, 20), steel);
  const main = new Spiral(.15, .64, 8.5, .17, .012, blue, 640); main.mesh.position.z = -.005; barrel.add(main.mesh); count(4);

  // Pallet fork
  const fork = new THREE.Group(); fork.position.set(...AX.fork, 0); L.fork.add(fork);
  { const toE = Math.atan2(AX.escape[1] - AX.fork[1], AX.escape[0] - AX.fork[0]), toB = Math.atan2(AX.balance[1] - AX.fork[1], AX.balance[0] - AX.fork[0]);
    const inner = new THREE.Group(); fork.add(inner); inner.rotation.z = toB - Math.PI / 2;
    const s = new THREE.Shape(); [[-.035, 0], [-.022, .42], [-.075, .50], [-.06, .60], [-.02, .53], [.02, .53], [.06, .60], [.075, .50], [.022, .42], [.035, 0]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); put(inner, ext(s, .035, .006, 2), steel);
    const arm = new THREE.Shape(); arm.moveTo(-.42, -.18); arm.quadraticCurveTo(0, .10, .42, -.18); arm.lineTo(.37, -.25); arm.quadraticCurveTo(0, .0, -.37, -.25); arm.closePath(); const a = put(inner, ext(arm, .035, .006, 14), steel); const g = new THREE.Group(); inner.add(g); g.rotation.z = toE + Math.PI / 2 - (toB - Math.PI / 2); g.add(a);
    for (const x of [-.38, .38]) { const j = put(g, new THREE.BoxGeometry(.055, .15, .05), ruby, x, -.25, 0); j.rotation.z = x < 0 ? .5 : -.5; } put(inner, cyl(.05, .07, 24), steel); put(fork, cyl(.02, .34, 12), steel); count(4); }

  // Balance, hairspring
  const bal = new THREE.Group(); bal.position.set(...AX.balance, 0); L.balance.add(bal);
  const rim = new THREE.Group(); bal.add(rim);
  { put(rim, ring(.52, .60, .075, .014), gilt); const s = new THREE.Shape(); s.moveTo(-.54, -.035); s.quadraticCurveTo(0, -.09, .54, -.035); s.lineTo(.54, .035); s.quadraticCurveTo(0, .09, -.54, .035); s.closePath(); put(rim, ext(s, .04, .008, 12), gilt);
    const sg = new THREE.CylinderGeometry(.026, .026, .055, 14); for (let i = 0; i < 16; i++) { if (i % 8 === 0) continue; const a = i / 16 * TAU, m = put(rim, sg, i % 4 === 2 ? steel : gilt, Math.cos(a) * .625, Math.sin(a) * .625, 0); m.rotation.z = a - Math.PI / 2; count(1); }
    put(rim, cyl(.024, .52, 14), steel); put(rim, cyl(.10, .03, 30), steel, 0, 0, .10); put(rim, cyl(.018, .06, 10), ruby, 0, -.07, .12); count(3); }
  const hair = new Spiral(.07, .40, 9.5, .032, .0075, blue, 560); hair.mesh.position.z = -.13; bal.add(hair.mesh); put(bal, new THREE.BoxGeometry(.06, .05, .07), gilt, .40, 0, -.14); count(2);

  // Bridges and balance cock
  const slab = (g, cs, pivots, screws, z = 0) => { const s = hull(cs); for (const k of pivots) s.holes.push(hole(...AX[k], .108)); put(g, ext(s, .11, .022, 30), bridgeM, 0, 0, z); for (const k of pivots) { jewel(g, ...AX[k], z - .03); } screws.forEach(([x, y, a]) => screw(g, x, y, z - .058, a)); count(1); };
  slab(L.bridges, [[1.15, -.75, .34], [.677, -.593, .24], [0, -1.05, .26], [-.60, -1.30, .24], [.5, -1.5, .3]], ['third', 'fourth', 'escape'], [[1.32, -.62, .5], [.52, -1.62, 1.9], [-.42, -1.62, 2.6]]);
  slab(L.bridges, [[.45, .77, .56], [-.42, 1.45, .3], [1.45, .5, .34], [0, .06, .17]], ['centre'], [[1.50, .62, .2], [.62, 1.62, 1.2], [-.62, 1.52, 2.2]]);
  slab(L.cock, [[-1.17, -.06, .17], [-1.40, .72, .27]], ['balance'], [[-1.42, .80, .9]], 0);
  { const g = new THREE.Group(); g.position.set(...AX.barrel, -.075); L.bridges.add(g); put(g, gear(46, .44, .04, { spokes: 0 }), steel); put(g, ring(.12, .33, .012, .003), dark, 0, 0, -.022); screw(g, 0, 0, -.03, .7);
    const c = put(L.bridges, gear(28, .27, .04, { spokes: 0 }), steel, 1.155, .655, -.075); screw(L.bridges, 1.155, .655, -.10, 2); count(2); }

  // Case, lugs, crown, strap
  { const g = turn([[1.90, .02], [1.90, -.42], [2.04, -.46], [2.17, -.38], [2.215, -.33], [2.235, -.05], [2.22, .20], [2.19, .24], [2.17, .30], [1.95, .30], [1.95, .05], [1.90, .02]]); put(L.body, g, steel); count(1);
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const s = new THREE.Shape(); s.moveTo(0, .22); s.bezierCurveTo(.42, .22, .78, .02, .92, -.40); s.lineTo(.74, -.42); s.bezierCurveTo(.55, -.26, .3, -.24, 0, -.26); s.closePath(); const m = put(L.body, ext(s, .27, .035, 14), steel, sx * 1.06, sy * 1.74, 0); m.rotation.set(Math.PI / 2, sy > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 'ZYX'); m.rotation.set(0, 0, 0); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, sy, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(sy, 0, 0))); count(1); }
    const cr = put(L.body, (() => { const k = gear(32, .25, .26, { spokes: 0, depth: .024 }); k.rotateY(Math.PI / 2); return k; })(), steel, 2.42, 0, -.06); put(L.body, (() => { const k = new THREE.CylinderGeometry(.09, .09, .3, 20); k.rotateZ(Math.PI / 2); return k; })(), steel, 2.25, 0, -.06); count(1); L.crown = cr; }
  const straps = [1, -1].map(sy => {
    const g = new THREE.Group(), n = 40, bg = new THREE.BoxGeometry(1.84, 4.6, .17, 6, n, 2), p = bg.attributes.position;
    const bend = (x, v, z) => { const a = v * .30, r = 5.2; const taper = 1 - v * .045; return [x * taper, sy * (2.16 + Math.sin(a) * r * .62 + v * .1), -.30 - (1 - Math.cos(a)) * r * .75 + z * Math.cos(a)]; };
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = (p.getY(i) + 2.3), z = p.getZ(i) * (1 - .35 * Math.pow(Math.abs(x) / .92, 6)); p.setXYZ(i, ...bend(x, v, z)); } if (sy < 0) { const ix = bg.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; }
    bg.computeVertexNormals(); put(g, bg, leather);
    const st = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.014, .075, 3, 6), std('#e8b28f', .8, 0), 72), M = new THREE.Matrix4(), Q = new THREE.Quaternion(); for (let i = 0; i < 72; i++) { const v = .22 + (i >> 1) * .122, a = v * .30, b = bend((i % 2 ? 1 : -1) * .80, v, .085); Q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -sy * a); st.setMatrixAt(i, M.compose(new THREE.Vector3(...b), Q, new THREE.Vector3(1, 1, 1))); } g.add(st);
    W.add(g); return g;
  });
  put(L.back, ring(1.62, 2.02, .09, .02), steel); put(L.back, cyl(1.63, .02, 80), glassM, 0, 0, 0, false).renderOrder = 5; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; screw(L.back, Math.cos(a) * 1.82, Math.sin(a) * 1.82, -.05, a); } count(2);
  $$('[data-parts]', el).forEach(n => n.textContent = parts);

  // Scroll story. Each stop: progress, rotation x/y/z, open amount, looked-at layer, distance, screen offset.
  const T = new THREE.Vector3(), A = k => { const [x, y] = AX[k] || [0, 0]; return [x, y, LAYER[k][1]]; };
  const wide = [ // ... , clear: how far the other layers get out of the way
    [0.00, -.10, -.36, .05, 0, [0, 0, 0], 12.6, .25, .02, 0],
    [0.05, -.10, -.36, .05, 0, [0, 0, 0], 12.6, .25, .02, 0],
    [0.24, .20, -1.02, .10, 1, [0, -.05, .95], 22.6, 0, .0, 0],
    [0.33, .25, -.92, .10, 1, [0, -.05, .95], 21.9, 0, .0, 0],
    [0.41, .26, -.62, .04, 1, A('barrel'), 6.4, .21, 0, 1],
    [0.50, .20, -.40, .04, 1, A('barrel'), 5.7, .21, 0, 1],
    [0.57, .30, -.92, .02, 1, [.28, -.52, .33], 6.6, .20, 0, 2],
    [0.64, .26, -.78, .02, 1, [.25, -.56, .28], 6.2, .20, 0, 2],
    [0.71, .20, -3.72, -.06, 1, [-.90, -1.02, -.75], 4.7, .21, -.02, 2],
    [0.765, .18, -3.58, -.06, 1, [-.90, -1.02, -.75], 4.4, .21, -.02, 2],
    [0.82, .26, -3.74, .05, 1, [-1.17, -.10, -1.65], 4.3, .22, 0, 2],
    [0.875, .22, -3.52, .05, 1, [-1.17, -.10, -1.65], 4.0, .22, 0, 2],
    [0.96, -.12, -.30 - TAU, .04, 0, [0, 0, 0], 12.2, .24, 0, 0],
    [1.00, -.10, -.26 - TAU, .04, 0, [0, 0, 0], 12.0, .24, 0, 0],
  ];
  const tallK = wide.map(k => { const [p, x, y, z, o, a, d, , , c] = k; const e = p > .2 && p < .35;
    return e ? [p, -1.02 + (p > .3 ? .06 : 0), -.22, .12, o, a, 36, 0, .035, c] : [p, x, y, z, o, a, d * (o ? 1.72 : 1.5), p > .7 && p < .77 ? .14 : 0, o ? (p > .7 && p < .77 ? -.04 : -.10) : .17, c]; });
  const view = p => { const K = tall ? tallK : wide; let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], f = smooth(a[0], b[0], p); return a.map((v, j) => Array.isArray(v) ? v.map((q, n) => lerp(q, b[j][n], f)) : lerp(v, b[j], f)); };

  const caps = $$('.cap', el).map(n => ({ n, a: +n.dataset.in, b: +n.dataset.out })), tags = $$('.tags li', el).map(n => ({ n, k: n.dataset.k, up: n.dataset.up !== undefined })), path = $('.leads', el), meter = $('.meter', el);
  let tall = false, prog = null, cw = 1, ch = 1, phase = 0; const v3 = new THREE.Vector3();
  return {
    resize() { cw = cv.clientWidth; ch = cv.clientHeight; R.setPixelRatio(dpr(cw < 700 ? 2 : 1.75)); R.setSize(cw, ch, false); cam.aspect = cw / ch; tall = cam.aspect < 1.05; cam.updateProjectionMatrix(); },
    frame(t, dt) {
      const r = el.getBoundingClientRect(), want = this.force ?? clamp(-r.top / Math.max(1, r.height - ch));
      prog = prog == null || reduced ? want : damp(prog, want, 7, dt); const p = prog, k = view(p), open = k[4];
      // Real time, real ratios
      const now = this.clock ?? new Date(), sec = now.getSeconds() + now.getMilliseconds() / 1000, beat = reduced ? 0 : Math.floor(sec * 5), f = reduced ? 1 : clamp((sec * 5 - beat) / .28), step = beat + f * f * (3 - 2 * f);
      const s = step / 5, m = now.getMinutes() + s / 60, h = now.getHours() % 12 + m / 60;
      hS.rotation.z = -s / 60 * TAU; hM.rotation.z = -m / 60 * TAU; hH.rotation.z = -h / 12 * TAU;
      wC.rotation.z = -m / 60 * TAU; wT.rotation.z = m / 60 * TAU * 8; wF.rotation.z = -s / 60 * TAU; wE.rotation.z = (step / 30) * TAU; barrel.rotation.z = m / 60 * TAU / 7;
      const osc = reduced ? .6 : Math.cos((sec * 2.5 % 1) * TAU) * 1.9; rim.rotation.z = osc; hair.wind(osc, true); fork.rotation.z = reduced ? .13 : (beat % 2 ? 1 : -1) * lerp(-.13, .13, f);
      // Front layers leave first
      ORDER.forEach((n, i) => { const d = Math.abs(i - 8) / 8 * .30, e = smooth(.30 - d, 1 - d, open); L[n].position.z = lerp(LAYER[n][0], LAYER[n][1], e);
        const c = k[9], lift = i <= 5 ? 1 : i >= 13 ? -1 : 0; const u = lift ? Math.min(c, 1) : n === 'barrel' ? Math.max(0, c - 1) : 0; L[n].position.y = (lift || 1) * u * u * 8.5; L[n].visible = u < .97; });
      straps.forEach((g, i) => { const e = smooth(0, .34, open); g.position.y = (i ? -1 : 1) * e * 9; g.position.z = -e * 2; g.visible = e < .99 && !tall; }); // on a phone the strap would run behind the text
      W.rotation.set(k[1], k[2] + (reduced ? 0 : Math.sin(t * .5) * .02), k[3], 'XYZ'); W.position.set(0, 0, 0); W.updateMatrixWorld();
      T.set(...k[5]).applyMatrix4(W.matrixWorld); W.position.copy(T).negate();
      cam.position.set(0, 0, k[6]); cam.lookAt(0, 0, 0); cam.setViewOffset(cw, ch, -k[7] * cw, -k[8] * ch, cw, ch);
      R.render(S, cam);
      caps.forEach(c => { const o = smooth(c.a, c.a + .025, p) * (1 - smooth(c.b - .025, c.b, p)), a = c.a <= 0 ? 1 - smooth(c.b - .025, c.b, p) : c.b >= 1 ? smooth(c.a, c.a + .025, p) : o; c.n.style.opacity = a; c.n.style.visibility = a < .01 ? 'hidden' : 'visible'; c.n.style.transform = `translateY(${reduced ? 0 : (1 - a) * (p < (c.a + c.b) / 2 ? 26 : -26)}px)`; });
      const o = smooth(.20, .245, p) * (1 - smooth(.325, .36, p)); let d = '';
      tags.forEach((q, i) => { const g = L[q.k], [x, y] = AX[q.k] || [0, 0]; const top = q.up; v3.set(q.k === 'barrel' || q.k === 'balance' ? x : 0, q.k in AX ? y : 0, g.position.z);
        W.updateMatrixWorld(); g.updateMatrixWorld(); v3.applyMatrix4(W.matrixWorld).project(cam); const X = (v3.x * .5 + .5) * cw, Y = (-v3.y * .5 + .5) * ch;
        const ex = tall ? (top ? 18 : cw - 18) : X, ey = tall ? Y : top ? ch * .165 : ch * .85; q.n.style.transform = tall ? `translate(${ex}px,${ey}px) translate(${top ? 0 : -100}%,-50%)` : `translate(${ex}px,${ey}px) translate(-50%,${top ? -100 : 0}%)`; q.n.style.opacity = o;
        d += tall ? `M${top ? ex + q.n.offsetWidth + 6 : ex - q.n.offsetWidth - 6} ${ey}L${X} ${Y}` : `M${ex} ${ey + (top ? 7 : -7)}L${X} ${Y}`; });
      path.setAttribute('d', d); path.style.opacity = o; meter.style.transform = `scaleX(${p})`;
    },
    get parts() { return parts; },
  };
}
