// Varal: bed linen on a washing line. Verlet cloth, real shadows, and the
// headline is printed on the sheet, so it moves with it.
import * as THREE from '../vendor/three.module.min.js';
import { reduced, clamp, lerp, smooth, damp, rng, $, $$, dpr } from './stage.js';

const DYES = {
  tomato: { cloth: '#e23a1e', ink: '#fff6ea' },
  butter: { cloth: '#f7c83a', ink: '#1d3a8a' },
  salt: { cloth: '#fbf8f1', ink: '#e23a1e' },
  indigo: { cloth: '#23408f', ink: '#ffd9cc' },
};

class Sheet {
  constructor(w, h, nx, ny, x, y, z, pegs) {
    Object.assign(this, { w, h, nx, ny, x, y, z });
    const n = this.n = (nx + 1) * (ny + 1);
    this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.pin = new Float32Array(n);
    this.geo = new THREE.PlaneGeometry(w, h, nx, ny); this.geo.translate(x, y - h / 2, z);
    this.p.set(this.geo.attributes.position.array);
    const r = rng(7 + nx);
    for (let i = 0; i < n; i++) this.p[i * 3 + 2] += (r() - .5) * .02 + Math.sin(this.p[i * 3] * 2.2) * .05;
    this.o.set(this.p);
    const c = [], add = (a, b, s) => { const d = [0, 1, 2].map(k => this.geo.attributes.position.array[a * 3 + k] - this.geo.attributes.position.array[b * 3 + k]); c.push([a, b, Math.hypot(...d), s]); };
    const at = (i, j) => j * (nx + 1) + i;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      if (i < nx) add(at(i, j), at(i + 1, j), 1); if (j < ny) add(at(i, j), at(i, j + 1), 1);
      if (i < nx && j < ny) { add(at(i, j), at(i + 1, j + 1), .35); add(at(i + 1, j), at(i, j + 1), .35); }
      if (i < nx - 1) add(at(i, j), at(i + 2, j), .10); if (j < ny - 1) add(at(i, j), at(i, j + 2), .10);
    }
    this.ca = new Uint16Array(c.map(v => v[0])); this.cb = new Uint16Array(c.map(v => v[1]));
    this.cl = new Float32Array(c.map(v => v[2])); this.cs = new Float32Array(c.map(v => v[3]));
    this.pegs = pegs.map(f => { const i = Math.round(f * nx); return { i, on: true, home: x - w / 2 + w * i / nx }; });
    this.geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
  }
  hang() { this.pegs.forEach(p => { p.on = true; p.back = 1; }); }
  step(dt, t, wind, line, wall) {
    const { p, o, n, nx, ny } = this, N = this.geo.attributes.normal.array, g = -9.8 * dt * dt * .62;
    for (let i = 0; i < n; i++) {
      const k = i * 3, x = p[k], y = p[k + 1], z = p[k + 2];
      let vx = (x - o[k]) * .988, vy = (y - o[k + 1]) * .988, vz = (z - o[k + 2]) * .988;
      const s = Math.hypot(vx, vy, vz); if (s > .09) { vx *= .09 / s; vy *= .09 / s; vz *= .09 / s; }
      const W = wind(x, y, t), rx = W[0] - vx / dt, ry = W[1] - vy / dt, rz = W[2] - vz / dt;
      const d = (N[k] * rx + N[k + 1] * ry + N[k + 2] * rz) * 1.35 * dt * dt;
      o[k] = x; o[k + 1] = y; o[k + 2] = z;
      p[k] = x + vx + N[k] * d; p[k + 1] = y + vy + g + N[k + 1] * d; p[k + 2] = z + vz + N[k + 2] * d;
    }
    const { ca, cb, cl, cs, pin } = this;
    pin.fill(1);
    for (const q of this.pegs) if (q.on) {
      const i = q.i, k = i * 3, ty = line(q.home, t), f = q.back ? .12 : 1;
      p[k] = lerp(p[k], q.home, f); p[k + 1] = lerp(p[k + 1], ty, f); p[k + 2] = lerp(p[k + 2], this.z, f);
      if (q.back && Math.hypot(p[k] - q.home, p[k + 1] - ty) < .02) q.back = 0;
      pin[i] = 0;
    }
    const G = this.grab;
    if (G) for (const m of G.list) { const k = m.i * 3; p[k] = lerp(p[k], G.x + m.dx, m.f); p[k + 1] = lerp(p[k + 1], G.y + m.dy, m.f); p[k + 2] = lerp(p[k + 2], G.z + m.dz, m.f); }
    for (let it = 0; it < 7; it++) for (let c = 0; c < ca.length; c++) {
      const a = ca[c] * 3, b = cb[c] * 3, wa = pin[ca[c]], wb = pin[cb[c]], w = wa + wb; if (!w) continue;
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const f = (L - cl[c]) / L * cs[c] / w, fa = f * wa, fb = f * wb;
      p[a] += dx * fa; p[a + 1] += dy * fa; p[a + 2] += dz * fa; p[b] -= dx * fb; p[b + 1] -= dy * fb; p[b + 2] -= dz * fb;
    }
    for (let i = 0; i < n; i++) { const k = i * 3 + 2; if (p[k] < wall) { p[k] = wall; o[k] = lerp(o[k], p[k], .5); } }
  }
  commit() { this.geo.attributes.position.array.set(this.p); this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); }
}

function noiseTex(size, fn, repeat) {
  // Height function to tangent-space normal map.
  const h = new Float32Array(size * size), d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = fn(x / size, y / size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = h[y * size + (x + 1) % size] - h[y * size + (x + size - 1) % size], dy = h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x];
    const l = 1 / Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    d[i] = (-dx * l * .5 + .5) * 255; d[i + 1] = (-dy * l * .5 + .5) * 255; d[i + 2] = (l * .5 + .5) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function tileNoise(seed, cells) { // periodic value noise
  const r = rng(seed), g = Array.from({ length: cells * cells }, () => r());
  return (x, y) => { x *= cells; y *= cells; const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const at = (u, v) => g[((v % cells + cells) % cells) * cells + (u % cells + cells) % cells]; return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); };
}

function print(dye, w, h, tall) {
  const S = 2048 / Math.max(w, h), c = document.createElement('canvas'); c.width = Math.round(w * S); c.height = Math.round(h * S);
  const g = c.getContext('2d'), W = c.width, H = c.height, m = W * .038;
  g.fillStyle = dye.cloth; g.fillRect(0, 0, W, H);
  g.fillStyle = dye.ink;
  const lines = ['DRIED IN', 'ATLANTIC', 'WIND'], font = s => `900 ${s}px Shoulders, Impact, sans-serif`;
  g.textBaseline = 'alphabetic';
  let y = m * 1.12; const cap = .73;
  let sizeW = 0;
  if (!tall) { // three rows fill the sheet exactly; width follows
    g.font = font(1000); sizeW = (H - m * 2.3) / (cap * 3 + .21);
  }
  lines.forEach((t, i) => {
    g.font = font(1000); let s = 1000 * (W - 2 * m) / g.measureText(t).width;
    if (!tall || i === 2) s = sizeW; else sizeW = i ? Math.min(sizeW, s) : s;
    const ms = g.font = font(s); const full = g.measureText(t).width;
    y += s * cap; g.save(); g.translate(m, y); if (i < 2) g.scale((W - 2 * m) / full, 1); g.fillText(t, -s * .02, 0); g.restore();
    if (i === 2) {
      const x = m + full + s * .10, fs = tall ? s * .118 : s * .128; g.font = `700 ${fs}px Shoulders, sans-serif`;
      ['Bed linen from Ericeira,', 'washed once and hung', 'outside for a day.'].forEach((l, k) => g.fillText(l, x, y - s * cap + fs * .78 + k * fs * 1.12));
      const bh = s * .055, top = y - s * .19; for (let k = 0; k < 3; k++) g.fillRect(x, top + k * (bh * 1.36), W - m - x, bh);
    }
    y += s * .105;
  });
  if (tall) { // long sheet: stripes fill the drop
    let k = 0; while (y < H - m * 1.7) { const b = lerp(H * .042, H * .008, clamp(k / 7)); g.fillRect(m, y, W - 2 * m, Math.min(b, H - m * 1.3 - y)); y += b * 1.75; k++; }
  }
  // Hem and stitching
  g.globalAlpha = .16; g.fillStyle = '#000'; const e = W * .011; g.fillRect(0, 0, W, e); g.fillRect(0, H - e * 1.6, W, 2); g.fillRect(0, H - e, W, e * .25); g.fillRect(e, 0, 2, H); g.fillRect(W - e, 0, 2, H);
  g.globalAlpha = .5; g.strokeStyle = dye.ink; g.lineWidth = 1.6; g.setLineDash([9, 6]); g.strokeRect(e * .7, e * .7, W - e * 1.4, H - e * 1.4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function stripes(a, b, w, h) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, c.width, c.height); g.fillStyle = b;
  const s = c.width / 9; for (let i = 0; i < 9; i += 2) g.fillRect(i * s + s * .12, 0, s * .76, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function cloth(el) {
  const cv = $('canvas', el), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.NoToneMapping;
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 60);
  S.add(new THREE.HemisphereLight('#cfe6ff', '#6f86b8', 1.35));
  const sun = new THREE.DirectionalLight('#ffeccb', 3.1); sun.position.set(-6.2, 7.6, 9.5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3.2; sun.shadow.bias = -.0008; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 6.5, bottom: -6.5, near: 1, far: 30 }); S.add(sun);

  // Painted plaster wall with the cobalt band that coastal houses wear.
  const WALL = -1.15, nA = tileNoise(3, 6), nB = tileNoise(9, 19), nC = tileNoise(5, 61);
  const plaster = noiseTex(512, (x, y) => nA(x, y) * 5 + nB(x, y) * 2.4 + nC(x, y) * .9, [5, 3]);
  const wallMat = new THREE.MeshStandardMaterial({ roughness: .95, normalMap: plaster, normalScale: new THREE.Vector2(.6, .6) });
  const band = { value: -2.2 };
  wallMat.onBeforeCompile = s => {
    s.uniforms.uBand = band;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; uniform float uBand;
      float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `
      float n=vn(vP.xy*.8)*.5+vn(vP.xy*2.7+4.)*.3+vn(vP.xy*9.)*.2;
      float edge=uBand+(vn(vec2(vP.x*7.,1.))-.5)*.035+(vn(vec2(vP.x*31.,3.))-.5)*.02;
      vec3 up=mix(vec3(.36,.62,.86),vec3(.52,.76,.93),n), lo=mix(vec3(.028,.085,.36),vec3(.045,.125,.46),n);
      diffuseColor.rgb=mix(lo,up,smoothstep(-.012,.012,vP.y-edge));`);
  };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 22), wallMat); wall.position.z = WALL; wall.receiveShadow = true; S.add(wall);

  // Fig branch out of frame: only its shadow is seen.
  const leafS = new THREE.Shape(); leafS.moveTo(0, 0); leafS.bezierCurveTo(.16, .14, .17, .42, 0, .74); leafS.bezierCurveTo(-.17, .42, -.16, .14, 0, 0);
  const LN = 84, leaves = new THREE.InstancedMesh(new THREE.ShapeGeometry(leafS, 8), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), LN);
  leaves.castShadow = true; leaves.frustumCulled = false; S.add(leaves);
  const lr = rng(21), leaf = Array.from({ length: LN }, (_, i) => { const b = i % 7, f = lr(); return { b, f, side: lr() < .5 ? -1 : 1, s: .55 + lr() * .8, r: lr() * 6 }; });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3();
  let branch = [-6.2, 5.2];
  function sway(t) {
    leaf.forEach((l, i) => {
      const a = -.25 - l.b * .24 + Math.sin(t * .8 + l.b) * .035, d = .4 + l.f * 3.1;
      V.set(branch[0] + Math.cos(a) * d + Math.sin(l.r) * .12, branch[1] + Math.sin(a) * d - l.f * l.f * .5, 4 + Math.sin(l.r) * .3);
      E.set(Math.sin(t * 1.7 + l.r) * .4, Math.cos(t * 1.3 + l.r) * .4, a - Math.PI / 2 + l.side * (.75 + .2 * Math.sin(t * 2.1 + l.r))); Q.setFromEuler(E); SC.setScalar(l.s);
      leaves.setMatrixAt(i, M.compose(V, Q, SC));
    }); leaves.instanceMatrix.needsUpdate = true;
  }

  const wA = tileNoise(12, 4), wB = tileNoise(33, 9);
  const linen = noiseTex(512, (x, y) => {
    const cr = 1 - Math.abs(wA(x, y) * 2 - 1), cr2 = 1 - Math.abs(wB(x, y) * 2 - 1);
    return cr ** 9 * 1.5 + cr2 ** 5 * .9 + (Math.sin(x * Math.PI * 2 * 128) + Math.sin(y * Math.PI * 2 * 128)) * .10;
  }, [2, 1.25]);
  const U = { uB: { value: null }, uK: { value: 0 }, uL: { value: new THREE.Vector3() } };
  function linenMat(map, dyed) {
    const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: .92, normalMap: linen, normalScale: new THREE.Vector2(.55, .55) });
    m.customProgramCacheKey = () => dyed ? 'dyed' : 'plain'; // two shaders, same hook
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uB; uniform float uK; uniform vec3 uL;
        float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`);
      if (dyed) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { // new dye soaks up from the bottom hem
          float e=uK*1.5-.25+(vn(vMapUv*vec2(7.,3.))-.5)*.30+(vn(vMapUv*vec2(38.,20.))-.5)*.07;
          float k=smoothstep(.0,.012,e-vMapUv.y)*step(.001,uK);
          vec3 b=texture2D(uB,vMapUv).rgb; float wet=smoothstep(.10,.0,abs(e-vMapUv.y-.05))*step(.001,uK)*step(uK,.999);
          diffuseColor.rgb=mix(diffuseColor.rgb,b,k)*(1.-.35*wet);
        }`);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        float bk=max(dot(-normal,normalize(uL)),0.);
        outgoingLight+=diffuseColor.rgb*(bk*.85+.10);          // light through the weave
        outgoingLight+=diffuseColor.rgb*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.)*.35;
        #include <opaque_fragment>`);
    };
    return m;
  }

  const rope = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 1 })); rope.castShadow = true; S.add(rope);
  const pegGeo = new THREE.BoxGeometry(.075, .30, .055), pegMat = new THREE.MeshStandardMaterial({ color: '#d9a566', roughness: .7 }), wire = new THREE.TorusGeometry(.034, .010, 6, 14), wireMat = new THREE.MeshStandardMaterial({ color: '#8d949c', roughness: .35, metalness: .7 });
  let sheets = [], main, pegs = [], LINE = 1.75, visW = 9, visH = 5, tall = null, dye = 'tomato', gust = 1, hover = null, mouse = { x: 0, y: 0 };
  const line = (x, t) => LINE - .055 * Math.cos(x * .32) * -1 - .10 + .018 * Math.sin(t * 1.3 + x);
  const wind = (x, y, t) => {
    if (reduced) return [0, 0, 0];
    const f = t * 1.9 - x * .85, g = .45 + .55 * Math.sin(t * .47 + Math.sin(t * .21) * 2.), s = gust;
    return [(1.5 + 2.1 * g) * s, (.25 * Math.sin(f * .7)) * s, (.9 + 3.3 * g * Math.sin(f) + 1.7 * Math.sin(f * 1.7 + y * 1.5) + .9 * Math.sin(t * 5.1 - x * 2.6 + y)) * s];
  };

  function build() {
    sheets.forEach(s => { S.remove(s.mesh); s.geo.dispose(); }); pegs.forEach(p => S.remove(p.g)); pegs = []; sheets = [];
    const w = tall ? visW * .80 : Math.min(visW * .62, visH * 1.01), h = tall ? Math.min(visH * .56, w * 1.62) : w * .675;
    main = new Sheet(w, h, tall ? 26 : 46, tall ? 38 : 28, 0, LINE, 0, tall ? [0, .34, .67, 1] : [0, .2, .4, .6, .8, 1]);
    main.map = {}; main.mesh = new THREE.Mesh(main.geo, linenMat(main.map[dye] = print(DYES[dye], w, h, tall), true)); sheets.push(main);
    U.uK.value = 0; U.uB.value = main.map[dye];
    const sw = tall ? visW * .5 : Math.max(visW * .15, visH * .36), off = w / 2 + (tall ? visW * .06 : visW * .035);
    const L = new Sheet(sw, h * .62, 12, 15, -off - sw / 2, LINE, .02, [0, .5, 1]); L.mesh = new THREE.Mesh(L.geo, linenMat(stripes('#fbf6ea', '#2a52b4', sw, h * .62))); sheets.push(L);
    const rr = new Sheet(sw * 1.02, h * .84, 12, 20, off + sw / 2, LINE, .02, [0, .5, 1]); rr.mesh = new THREE.Mesh(rr.geo, linenMat(stripes('#f7c83a', '#f7c83a', sw, h * .8))); sheets.push(rr);
    for (const s of sheets) {
      s.mesh.castShadow = s.mesh.receiveShadow = true; s.mesh.frustumCulled = false; S.add(s.mesh);
      for (const q of s.pegs) {
        const g = new THREE.Group(), a = new THREE.Mesh(pegGeo, pegMat), b = new THREE.Mesh(pegGeo, pegMat), c = new THREE.Mesh(wire, wireMat);
        a.position.z = .035; b.position.z = -.035; a.rotation.x = .07; b.rotation.x = -.07; c.position.set(0, .03, 0); c.rotation.y = Math.PI / 2; [a, b, c].forEach(m => { m.castShadow = true; g.add(m); });
        g.userData = { q, s, v: 0 }; S.add(g); pegs.push({ g, q, s, vy: 0, vx: 0, y: 0, x: 0, r: (q.i % 3 - 1) * .05 });
      }
    }
    for (let i = 0; i < (reduced ? 260 : 150); i++) sheets.forEach(s => { s.step(1 / 90, i / 90 + 3, wind, line, WALL + .08); if (i % 4 === 0) s.commit(); });
    sheets.forEach(s => s.commit());
  }

  // Dye buttons
  let next = null;
  $$('[data-dye]', el).forEach(b => b.addEventListener('click', () => pick(b.dataset.dye)));
  function pick(d) {
    if (d === dye && !next) return; if (next) finish();
    next = d; U.uB.value = main.map[d] ??= print(DYES[d], main.w, main.h, tall); U.uK.value = .001;
    $$('[data-dye]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.dye === d));
    if (reduced) finish();
  }
  function finish() { dye = next; next = null; main.mesh.material.map = main.map[dye]; U.uK.value = 0; }

  // Pointer: drag cloth, click a peg to let go.
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3(), rehang = $('.rehang', el);
  const aim = e => { const b = cv.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ptr, cam); mouse.x = ptr.x; mouse.y = ptr.y; };
  const pegAt = () => { let best = null, bd = .22; for (const p of pegs) if (p.q.on) { const d = ray.ray.distanceToPoint(p.g.position); if (d < bd) { bd = d; best = p; } } return best; };
  cv.addEventListener('pointermove', e => {
    aim(e); const s = sheets.find(s => s.grab);
    if (s) { ray.ray.intersectPlane(plane, hit); Object.assign(s.grab, { x: hit.x, y: hit.y, z: Math.max(hit.z, WALL + .2) }); return; }
    if (e.pointerType === 'mouse') { hover = pegAt(); cv.style.cursor = hover ? 'pointer' : sheets.some(s => ray.intersectObject(s.mesh).length) ? 'grab' : ''; }
  });
  cv.addEventListener('pointerdown', e => {
    aim(e); const p = pegAt();
    if (p) { p.q.on = false; p.vy = 1.6; p.vx = (Math.random() - .5) * 1.4; p.free = true; rehang.hidden = false; return; }
    for (const s of sheets) {
      s.geo.computeBoundingSphere(); const h = ray.intersectObject(s.mesh)[0]; if (!h) continue;
      const c = h.point, list = [], rad = .5;
      for (let i = 0; i < s.n; i++) { const k = i * 3, dx = s.p[k] - c.x, dy = s.p[k + 1] - c.y, dz = s.p[k + 2] - c.z, d = Math.hypot(dx, dy, dz); if (d < rad) list.push({ i, dx: dx * .85, dy: dy * .85, dz, f: .7 * (1 - d / rad) ** 1.5 }); }
      const z = c.z + .75; plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, z)); ray.ray.intersectPlane(plane, hit);
      s.grab = { list, x: hit.x, y: hit.y, z }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; break;
    }
  });
  const drop = () => { sheets.forEach(s => s.grab = null); cv.style.cursor = ''; };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => cv.addEventListener(n, drop));
  rehang.addEventListener('click', () => { sheets.forEach(s => s.pegs.forEach(q => { if (!q.on) { q.on = true; q.back = 1; } })); pegs.forEach(p => { p.free = false; }); rehang.hidden = true; });
  $('.wind', el).addEventListener('input', e => { gust = +e.target.value; });

  function drawRope(t) {
    const pts = []; for (let i = 0; i <= 40; i++) { const x = lerp(-visW, visW, i / 40); pts.push(new THREE.Vector3(x, line(x, t) + .035, 0)); }
    rope.geometry.dispose(); rope.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .016, 6);
  }
  let acc = 0;
  const api = {
    resize() {
      const w = cv.clientWidth, h = cv.clientHeight, a = w / h; R.setPixelRatio(dpr(1.75)); R.setSize(w, h, false);
      cam.aspect = a; cam.updateProjectionMatrix(); const D = 11.2; visH = 2 * D * Math.tan(cam.fov * Math.PI / 360); visW = visH * a;
      const isTall = a < 1.05; LINE = visH * (isTall ? .345 : .352); band.value = -visH * (isTall ? .275 : .315) - .1;
      branch = [-visW * .62, visH * .92];
      if (isTall !== tall || Math.abs(visW - this.vw) > .12) { tall = isTall; this.vw = visW; build(); }
    },
    frame(t, dt) {
      if (next) { U.uK.value = Math.min(1, U.uK.value + dt / 1.5); if (U.uK.value >= 1) finish(); }
      if (!reduced || sheets.some(s => s.grab || s.pegs.some(q => !q.on || q.back))) {
        acc = Math.min(acc + dt, .05); while (acc >= 1 / 90) { acc -= 1 / 90; for (const s of sheets) s.step(1 / 90, t, wind, line, WALL + .08); }
        sheets.forEach(s => s.commit());
      }
      const T = reduced ? 0 : t; drawRope(T); sway(T);
      for (const p of pegs) {
        if (p.free) { p.vy -= 9.8 * dt; p.y += p.vy * dt; p.x += p.vx * dt; p.r += dt * 6 * Math.sign(p.vx || 1); }
        else { p.y = damp(p.y, 0, 8, dt); p.x = damp(p.x, 0, 8, dt); p.r = damp(p.r, (p.q.i % 3 - 1) * .05, 8, dt); }
        p.g.position.set(p.q.home + p.x, line(p.q.home, T) + .045 + p.y + (p === hover ? .04 : 0), p.s.z); p.g.rotation.z = p.r; p.g.visible = p.y > -7;
      }
      const mx = reduced ? 0 : mouse.x; api.cx = damp(api.cx || 0, mx * .34, 2.5, dt); api.cy = damp(api.cy || 0, mouse.y * .16 * !reduced, 2.5, dt);
      cam.position.set(api.cx, api.cy, 11.2); cam.lookAt(api.cx * .25, api.cy * .2, 0); cam.updateMatrixWorld();
      U.uL.value.copy(sun.position).normalize().transformDirection(cam.matrixWorldInverse);
      R.render(S, cam);
    }, pick, get main() { return main; },
  };
  return api;
}
