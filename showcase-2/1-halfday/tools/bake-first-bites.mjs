// node tools/bake-first-bites.mjs   (run again if the default words, spacing or carving rules change)
import { writeFileSync } from 'node:fs';
const out = new URL('../first-bites.js', import.meta.url);
writeFileSync(out, 'export default {};\n');
const { layout, solid } = await import('../carve.js');
const [a, b] = ['BREAD', 'DRINK'], l = layout(a, b, { k: 1, lift: .9 }), r = (v) => +v.toFixed(4), all = {};
for (let i = 0; i < l.n; i++) { const s = solid(a[i], b[i], l.A[i], l.B[i], i + 1); all[a[i] + b[i] + (i + 1)] = { at: [r(l.A[i].x0), r(l.B[i].x0)], eye: { u: r(s.eye.u), v: r(s.eye.v), y: r(s.eye.y) }, boxes: s.boxes.map((q) => q.map(r)) }; }
writeFileSync(out, '// Made by tools/bake-first-bites.mjs\nexport default ' + JSON.stringify(all) + ';\n');
