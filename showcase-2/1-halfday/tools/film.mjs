// Films the section one exact frame at a time, with real mouse and keyboard events.
//   node tools/film.mjs wide out.mp4 [parts]      1920x1080
//   node tools/film.mjs tall out.mp4 [parts]      1080x1350
//   node tools/film.mjs wide sheet.png sheet 9-13   only those seconds
//   node tools/film.mjs wide sheet.png sheet      a contact sheet of 24 frames, for judging pacing
// Needs playwright and ffmpeg. "parts" copies of the page each film a stretch and are joined at the end.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [, , shape = 'wide', out = 'out.mp4', how = '3', span = ''] = process.argv;
const [W, H, SCALE] = shape === 'tall' ? [720, 900, 1.5] : [1920, 1080, 1], FPS = 60;   // tall is filmed closer in, so the small words can be read on a phone
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const server = http.createServer((q, a) => { const f = path.join(ROOT, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); a.end(d); }); });
await new Promise((r) => server.listen(0, r));

const ease = (t) => t < 0 ? 0 : t > 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
const LENGTH = 15.4, FRAMES = Math.round(LENGTH * FPS);

async function open() {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  p.on('pageerror', (e) => console.error('page error:', e.message));
  await p.addInitScript(() => { window.__manual = true; });
  await p.goto(`http://localhost:${server.address().port}/?hour=11`);
  await p.waitForFunction('window.__step && document.fonts.status === "loaded"');
  await p.evaluate(() => {
    const c = document.createElement('div'); c.id = 'film-hand'; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99;pointer-events:none;width:44px;height:52px;transform:translate(-200px,0)';
    c.innerHTML = '<svg viewBox="0 0 44 52" width="44" height="52" style="filter:drop-shadow(0 3px 3px rgb(0 0 0/.35))"><path d="M4 3v36.5l9.2-8.6 6 14.2 7.3-3.1-5.9-13.9h12.8z" fill="#111" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>'; document.body.append(c);
    document.head.insertAdjacentHTML('beforeend', '<style>*{cursor:none!important}</style>');
  });
  return { b, p };
}

// The performance. Everything is a function of the frame number, so each part can replay the start exactly.
async function play(p, from, to, shoot) {
  const box = async (s) => { const r = await p.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const a = await box('#hd-day'), n = await box('#hd-night'), c = await box('.hd-carve');
  const light = () => p.evaluate(() => { const r = document.querySelector('.hd-light').getBoundingClientRect(); return [r.x, r.y]; });
  let hand = [W * .62, H + 60], legs = [], grab = null;
  const move = (t0, t1, target, bow = 0) => legs.push({ t0, t1, target, bow });
  const at = (t) => Math.round(t * FPS), acts = new Map(), on = (t, f) => acts.set(at(t), f);
  move(2.55, 3.55, 'light', -.10);
  on(3.7, async () => { await p.mouse.down(); grab = [...hand]; });
  on(6.75, () => p.mouse.up());
  move(7.45, 8.2, a, .10);
  on(8.3, async () => { await p.mouse.down(); await p.mouse.up(); });
  [...'LOVE'].forEach((k, i) => on(8.5 + i * .13, () => p.keyboard.press(k)));
  move(9.05, 9.35, n);
  on(9.4, async () => { await p.mouse.down(); await p.mouse.up(); });
  [...'HATE'].forEach((k, i) => on(9.55 + i * .13, () => p.keyboard.press(k)));
  move(10.05, 10.4, c);
  on(10.5, async () => { await p.mouse.down(); await p.mouse.up(); });
  move(10.75, 11.7, [W * .80, H + 90], .05);
  for (let f = 0; f < to; f++) {
    const t = f / FPS; let went = false;
    for (const l of legs) if (t >= l.t0 && t <= l.t1) {
      l.from ??= [...hand]; const q = l.target === 'light' ? await light() : l.target, e = ease((t - l.t0) / (l.t1 - l.t0)), b = Math.sin(e * Math.PI) * l.bow * W;
      hand = [mix(l.from[0], q[0], e) + b, mix(l.from[1], q[1], e)]; went = true;
    }
    if (grab && t > 3.85 && t < 6.75) {               // carry the light along its wire, a little slower through dusk
      const e = ease((t - 3.85) / 2.62) , x = mix(grab[0], W * .765, e), r = await light();
      hand = [x, mix(grab[1], r[1], Math.min(1, e * 6))]; went = true;
    }
    if (went) await p.mouse.move(...hand);
    if (acts.has(f)) await acts.get(f)();
    const draw = f >= from && shoot.wants(f);
    await p.evaluate(([x, y, draw, dt]) => { window.__blind = !draw; window.__step(dt); document.getElementById('film-hand').style.transform = `translate(${x - 4}px,${y - 3}px)`; }, [hand[0], hand[1], draw, 1 / FPS]);
    if (draw) await shoot.take(f, await p.screenshot({ type: 'jpeg', quality: 97, animations: 'disabled', caret: 'hide' }));
  }
}

if (how === 'sheet') {
  const [s0, s1] = span ? span.split('-').map((v) => v * FPS) : [0, FRAMES], every = Math.floor((s1 - s0) / 24), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-')), { b, p } = await open(); let i = 0;
  await play(p, 0, s1, { wants: (f) => f >= s0 && (f - s0) % every === 0 && (f - s0) / every < 24, take: async (f, d) => fs.writeFileSync(path.join(dir, String(i++).padStart(3, '0') + '.jpg'), d) });
  await b.close(); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, '%03d.jpg'), '-vf', `scale=${shape === 'tall' ? 270 : 480}:-1,tile=${shape === 'tall' ? '8x3' : '4x6'}`, '-frames:v', '1', out]);
} else {
  const parts = +how, files = [];
  await Promise.all([...Array(parts)].map(async (_, i) => {
    const from = Math.round(FRAMES * i / parts), to = Math.round(FRAMES * (i + 1) / parts), file = `${out}.part${i}.mp4`; files[i] = file;
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-g', '60', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    const { b, p } = await open(); const done = new Promise((r) => ff.on('close', r));
    await play(p, from, to, { wants: () => true, take: async (f, d) => { if (!ff.stdin.write(d)) await new Promise((r) => ff.stdin.once('drain', r)); if ((f - from) % 60 === 0) console.log(`part ${i}: ${f - from}/${to - from}`); } });
    ff.stdin.end(); await done; await b.close();
  }));
  const list = `${out}.txt`; fs.writeFileSync(list, files.map((f) => `file '${path.resolve(f)}'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out]);
  for (const f of [...files, list]) fs.unlinkSync(f);
}
server.close();
