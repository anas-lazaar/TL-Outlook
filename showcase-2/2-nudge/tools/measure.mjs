// node tools/measure.mjs   Measures each letter in Geist and writes type.js. Run it again if a text, size or the font changes.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { wide, tall, TEXT } from '../layout.js';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const font = fs.readFileSync(path.join(ROOT, 'fonts/geist-latin-wght-normal.woff2')).toString('base64');
const b = await chromium.launch(), p = await b.newPage();
await p.setContent(`<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${font});font-weight:100 900}</style><canvas></canvas><p style="font:700 20px G">x</p>`); await p.evaluate(() => document.fonts.ready);
const out = {};
for (const L of [wide, tall]) out[L.name] = await p.evaluate(([L, T]) => {
  const c = document.querySelector('canvas').getContext('2d'), r = (v) => +v.toFixed(2);
  const run = (s, x, size, weight, track) => { c.font = `${weight} ${size}px G`; c.letterSpacing = track + 'px';
    return [...s].map((ch, i) => { const pre = c.measureText(s.slice(0, i + 1)).width - c.measureText(ch).width, m = c.measureText(ch); return [ch, r(x + pre), r(-m.actualBoundingBoxLeft), r(m.actualBoundingBoxRight), r(m.actualBoundingBoxAscent), r(m.actualBoundingBoxDescent)]; }); };
  const h = L.head, n = L.nav.links; let x = n.x; const links = [];
  for (const t of T.links) { c.font = `${n.weight} ${n.size}px G`; c.letterSpacing = '0px'; const w = c.measureText(t).width; links.push([t, r(x), r(w)]); x += w + n.gap; }
  return { line1: run(T.line1, h.x, h.size, h.weight, h.track), line2: run(T.line2, h.x, h.size, h.weight, h.track), links };
}, [L, TEXT]);
await b.close();
fs.writeFileSync(path.join(ROOT, 'type.js'), '// Made by tools/measure.mjs: [letter, x, left, right, height above the line, depth below it]\nexport default ' + JSON.stringify(out) + ';\n');
for (const k in out) console.log(k, out[k].line2.at(-1), out[k].links.map((l) => l.slice(1)).join(' | '));
