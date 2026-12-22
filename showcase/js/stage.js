// One clock for every section. Scenes start when they come near the viewport
// and stop when they leave it, so only what you can see is ever drawn.
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const scenes = [];
export function scene(el, make) {
  const s = { el, make, near: false, live: false, api: null, t: 0 };
  scenes.push(s);
  nearIO.observe(el); liveIO.observe(el);
  return s;
}
const mark = (key) => (es) => es.forEach(e => { const s = scenes.find(s => s.el === e.target); if (s) s[key] = e.isIntersecting; });
const nearIO = new IntersectionObserver(mark('near'), { rootMargin: '80% 0px' });
const liveIO = new IntersectionObserver(mark('live'), { rootMargin: '2% 0px' });

function step(dt) {
  for (const s of scenes) {
    if (s.near && !s.api && !s.failed) {
      try { s.api = s.make(s.el); s.api.resize?.(); }
      catch (e) { s.failed = true; s.el.classList.add('no-gl'); console.error(e); }
    }
    if (s.live && s.api) { s.t += dt; s.api.frame(s.t, dt); }
  }
}
addEventListener('resize', () => scenes.forEach(s => s.api?.resize?.()));

let last = 0;
function loop(now) {
  const dt = Math.min((now - last) / 1000 || 0, 1 / 20); last = now;
  if (!document.hidden) step(dt);
  requestAnimationFrame(loop);
}
if (window.__manual) window.__step = step; else document.fonts.ready.then(() => requestAnimationFrame(loop));

export const dpr = (max = 2) => Math.min(window.devicePixelRatio || 1, max);
