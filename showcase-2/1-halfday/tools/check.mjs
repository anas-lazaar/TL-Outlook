// Opens the section in a real browser and checks what the brief asks for.   node tools/check.mjs [group]
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createHash } from 'node:crypto';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), only = process.argv[2];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const server = http.createServer((q, a) => { const f = path.join(ROOT, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); a.end(d); }); });
await new Promise((r) => server.listen(0, r));
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']; let failed = 0;
const say = (ok, what, more = '') => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${what}${more !== '' ? '  (' + more + ')' : ''}`); };
const browser = await chromium.launch({ args: GL });
async function open({ hour = 11, size = [1024, 640], manual = true, ctx = {}, init } = {}) {
  const c = await browser.newContext({ viewport: { width: size[0], height: size[1] }, ...ctx }), p = await c.newPage(); p.bad = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GL Driver|GPU stall/.test(m.text())) p.bad.push(m.text()); }); p.on('pageerror', (e) => p.bad.push(e.message)); p.on('requestfailed', (r) => p.bad.push('failed ' + r.url())); p.on('response', (r) => { if (r.status() >= 400) p.bad.push(r.status() + ' ' + r.url()); });
  await p.addInitScript((m) => { window.__manual = m; }, manual); if (init) await p.addInitScript(init);
  await p.goto(`http://localhost:${server.address().port}/?hour=${hour}`); await p.waitForFunction('window.__step && document.fonts.status === "loaded"'); return p;
}
const run = (p, s) => p.evaluate((s) => { window.__blind = true; for (let i = 0; i < s * 60; i++) window.__step(1 / 60); window.__blind = false; window.__step(1 / 60); return window.__section.api.state(); }, s);
const spot = (p, s) => p.locator(s).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
const near = (a, b, d = .06) => Math.abs(a - b) < d;

const groups = {
  async clock() {
    for (const [hour, want, words] of [[11, 10.5, 'See today’s bread'], [21.2, 20, 'Book a table'], [2, 20, 'Book a table'], [16.5, 16.5, 'Closed for an hour. We’re moving the light.']]) {
      const p = await open({ hour }), s = await run(p, 4), shown = await p.locator('.hd-end').innerText(); say(near(s.t, want) && shown.includes(words), `clock ${hour}: light rests at ${want}`, s.t.toFixed(2)); say(!p.bad.length, `clock ${hour}: no errors or failed requests`, p.bad.join('; ')); await p.context().close();
    }
  },
  async mouse() {
    const p = await open(); await run(p, 4); const a = await spot(p, '.hd-light'); await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(1024 * .5, 60, { steps: 6 }); const mid = await run(p, .6); await p.mouse.move(1024 * .762, 60, { steps: 6 }); await run(p, .4); await p.mouse.up(); const s = await run(p, 1.2);
    say(mid.t > 13 && mid.t < 16.5, 'mouse: dragging moves the time', mid.t.toFixed(2)); say(near(s.t, 20), 'mouse: letting go near the lamp angle locks DRINK', s.t.toFixed(2));
    await p.click('#hd-day'); await p.keyboard.type('sé'); await p.click('#hd-night'); await p.keyboard.type('night'); await p.click('.hd-carve'); say((await p.locator('.hd-legend').innerText()) === 'Both words need the same number of letters.', 'uneven words: the page says what to fix');
    say(await p.inputValue('#hd-day') === 'S', 'accents and small letters are cleaned as you type', await p.inputValue('#hd-day'));
    await p.click('#hd-day'); await p.keyboard.type('salt'); await p.click('#hd-night'); await p.keyboard.type('soup'); await p.waitForTimeout(400); const t0 = Date.now(); await p.click('.hd-carve'); let n = 0; await p.evaluate(() => { window.__blind = true; }); while (await p.evaluate(() => { window.__step(1 / 60); return window.__section.api.state().busy; }) && n < 200) n++;
    say(n / 60 < 1.5, 'carving takes under 1.5 seconds', (n / 60).toFixed(2) + 's of motion'); say((await p.locator('.hd-line').innerText()) === 'One set of blocks. SALT from the left, SOUP from the right.', 'the line names the visitor’s words');
    const e = await run(p, 5); say(near(e.t, 10.5), 'after carving at night, the light crosses over to the other word', e.t.toFixed(2)); say(!p.bad.length, 'mouse: no errors', p.bad.join('; ')); await p.context().close();
  },
  async keys() {
    const p = await open(); await run(p, 4); await p.keyboard.press('Tab'); say(await p.evaluate(() => document.activeElement.className === 'hd-light'), 'keyboard: the light is the first stop'); const ring = await p.locator('.hd-light').evaluate((e) => getComputedStyle(e, '::before').outlineStyle); say(ring === 'solid', 'keyboard: the focus ring shows', ring);
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); let s = await run(p, 1); say(near(s.t, 11), 'keyboard: arrows move the light', s.t.toFixed(2)); await p.keyboard.press('End'); s = await run(p, 3); say(near(s.t, 20), 'keyboard: End goes to DRINK'); say(/^20:00\. The bar is open\.$/.test(await p.locator('.hd-light').getAttribute('aria-valuetext')), 'screen reader text follows the light');
    await p.keyboard.press('Tab'); await p.keyboard.type('warm'); await p.keyboard.press('Tab'); await p.keyboard.type('cold'); await p.keyboard.press('Enter'); s = await run(p, 6); say(s.words.join() === 'WARM,COLD', 'keyboard: type, Tab, type, Enter carves', s.words.join());
    await p.locator('.hd-act').focus(); await p.keyboard.press('Enter'); say(await p.locator('.hd-slip').isVisible(), 'keyboard: the menu opens'); await p.keyboard.press('Escape'); say(!(await p.locator('.hd-slip').isVisible()), 'keyboard: Escape closes it'); say(!p.bad.length, 'keyboard: no errors', p.bad.join('; ')); await p.context().close();
  },
  async phone() {
    const p = await open({ size: [390, 844], ctx: { hasTouch: true, isMobile: true, deviceScaleFactor: 1 } }); await run(p, 4); say(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: no sideways scroll at 390'); await p.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div style="height:1500px"></div>'));
    const cdp = await p.context().newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); const [x, y] = await spot(p, '.hd-light');
    await touch('touchStart', x, y); for (let i = 1; i <= 10; i++) await touch('touchMove', x + (390 * .765 - x) * i / 10, y + i * 3); await run(p, .5); await touch('touchEnd'); let s = await run(p, 1.2); say(near(s.t, 20), 'touch: a drag on the sun moves the light', s.t.toFixed(2)); say(await p.evaluate(() => scrollY === 0), 'touch: and does not scroll the page');
    await touch('touchStart', 200, 420); for (let i = 1; i <= 12; i++) { await touch('touchMove', 200, 420 - i * 25); await p.waitForTimeout(16); } await touch('touchEnd'); await p.waitForTimeout(500); const sy = await p.evaluate(() => scrollY); say(sy > 100, 'touch: a swipe on the blocks scrolls the page', sy + 'px'); say(near((await p.evaluate(() => window.__section.api.state())).t, 20), 'touch: and leaves the light alone');
    await p.evaluate(() => scrollTo(0, 1200)); await p.waitForTimeout(300); await p.evaluate(() => window.__section.api.go('day')); await run(p, 2); s = await p.evaluate(() => window.__section.api.state()); say(!s.visible && near(s.t, 20), 'off screen: all work stops', s.t.toFixed(2)); say(!p.bad.length, 'phone: no errors', p.bad.join('; ')); await p.context().close();
  },
  async calm() {
    const p = await open({ ctx: { reducedMotion: 'reduce' } }); await run(p, .1); const a = createHash('md5').update(await p.screenshot()).digest('hex'), s = await run(p, 2), b = createHash('md5').update(await p.screenshot()).digest('hex'); say(near(s.t, 10.5) && a === b, 'reduced motion: BREAD at once, and nothing moves'); await p.locator('.hd-light').focus(); await p.keyboard.press('End'); say(near((await run(p, .05)).t, 20), 'reduced motion: the light can still be moved'); await p.context().close();
    const q = await open({ hour: 21, init: () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/.test(t) ? null : g.call(this, t, ...r); }; } }); await q.waitForTimeout(300); const bg = await q.locator('.hd-stage').evaluate((e) => getComputedStyle(e).backgroundImage); say(/night\.webp/.test(bg) && await q.locator('h1').isVisible() && await q.locator('.hd-act').isVisible(), 'no WebGL: a still picture with the same words'); await q.context().close();
  },
  async live() {
    const p = await open({ manual: false, size: [800, 520] }); await p.waitForTimeout(5000); const s = await p.evaluate(() => window.__section.api.state()); say(s.t > 6.5, 'runs on its own clock', s.t.toFixed(2)); const ok = await p.evaluate(async () => { const a = window.__section.api; for (let i = 0; i < 6; i++) { a.sleep(); a.wake(); await new Promise((r) => setTimeout(r, 120)); } window.dispatchEvent(new Event('resize')); return !!document.querySelector('canvas').getContext('webgl2'); }); await p.setViewportSize({ width: 420, height: 700 }); await p.waitForTimeout(800); say(ok && !p.bad.length, 'put to sleep and woken six times, then resized', p.bad.join('; ')); await p.context().close();
  },
  async words() {
    const p = await open({ size: [1440, 810] }); const worst = { bar: 99, label: 99 }; const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); }, rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
    await run(p, 4); await p.addStyleTag({ content: '.hd-bar>*,.hd-time{opacity:0}' }); await p.evaluate(() => { window.__px = (l) => { const c = document.querySelector('canvas'), g = c.getContext('webgl2'), k = c.width / innerWidth, o = new Uint8Array(4), out = []; window.__step(0); for (const [x, y] of l) { g.readPixels(x * k | 0, c.height - (y * k | 0), 1, 1, g.RGBA, g.UNSIGNED_BYTE, o); out.push([...o].slice(0, 3)); } return out; }; });
    for (let t = 6; t <= 24; t += .5) {
      const r = await p.evaluate((t) => { window.__section.api.set(t); window.__step(0); const tag = getComputedStyle(document.querySelector('.hd-time')), pts = [[60, 740], [240, 775], [640, 718], [1250, 720], [1380, 720]]; return { px: window.__px(pts), tag: [tag.backgroundColor, tag.color], cream: getComputedStyle(document.querySelector('h1')).color, act: [getComputedStyle(document.querySelector('.hd-act')).backgroundColor, getComputedStyle(document.querySelector('.hd-act')).color] }; }, t);
      r.px.forEach((q) => { worst.bar = Math.min(worst.bar, ratio(q, rgb(r.cream))); }); worst.label = Math.min(worst.label, ratio(...r.tag.map(rgb))); worst.act = Math.min(worst.act ?? 99, ratio(...r.act.map(rgb)));
    }
    say(worst.bar >= 4.5, 'contrast of the words on the table front, all day', worst.bar.toFixed(1)); say(worst.act >= 4.5, 'contrast of the button, all day', worst.act.toFixed(1)); say(worst.label >= 4.5, 'contrast of the label by the light, all day', worst.label.toFixed(1));
    say(await p.evaluate(() => [...document.querySelectorAll('.halfday *')].every((e) => !e.childNodes.length || parseFloat(getComputedStyle(e).fontSize) >= 16)), 'no text under 16px'); await p.context().close();
    const shot = async () => { const q = await open({ size: [640, 480] }); await run(q, 2.2); const d = createHash('md5').update(await q.screenshot()).digest('hex'); const cost = await q.evaluate(() => { window.__blind = true; const t = performance.now(); for (let i = 0; i < 300; i++) window.__step(1 / 60); return (performance.now() - t) / 300; }); await q.context().close(); return [d, cost]; }; const [a, ms] = await shot(), [b] = await shot(); say(a === b, 'same input, same frame'); console.log(`info  script time per frame, without the graphics card: ${ms.toFixed(2)} ms`);
  },
};
await Promise.all(Object.entries(groups).filter(([k]) => !only || only.split(',').includes(k)).map(([k, f]) => f().catch((e) => say(false, k, e.message.split('\n')[0]))));
await browser.close(); server.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
