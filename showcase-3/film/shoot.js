/* Films one section, 60 pictures a second, from its own clock.
   node shoot.js sieve <work folder>      then: python3 cut.py sieve <work folder>
   Needs Playwright and ffmpeg. All times in films.json are in milliseconds, all places in units of the 1600 × 1000 section.
   path:  [start, x, y, how long, bend]   the tip of the cursor goes to x, y
   press: [down, up]                      the mouse button */
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const [name, work] = process.argv.slice(2), plan = require('./films.json')[name], FRAME = 1000 / 60;

const ease = p => p <= 0 ? 0 : p >= 1 ? 1 : p * p * p * (10 - 15 * p + 6 * p * p);
function cursor(t) {
  let at = null;
  for (const [start, x, y, ms, bend = 0] of plan.path) {
    if (t < start) break;
    if (!at) { at = [x, y]; continue; }
    const p = ease((t - start) / ms), dx = x - at[0], dy = y - at[1], far = Math.hypot(dx, dy) || 1, bow = Math.sin(Math.PI * p) * bend;
    at = [at[0] + dx * p - dy / far * bow, at[1] + dy * p + dx / far * bow];
  }
  return at;
}

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.__manual = true; });
  await page.goto('file://' + path.join(__dirname, '..', plan.url)); await page.waitForSelector('html[data-ready]'); await page.waitForTimeout(500);
  await page.evaluate(() => {                                              /* small CSS states wait for the clock too */
    const seen = new WeakSet();
    window.__hold = () => { for (const a of document.getAnimations()) if (!seen.has(a)) { a.pause(); a.currentTime = 0; seen.add(a); } };
  });
  const step = () => page.evaluate(async ms => { window.__step(ms); for (let i = 0; i < 6; i++) await null; window.__hold(); }, FRAME);
  for (let i = 0; i < Math.round(plan.skip / FRAME); i++) await step();

  const camera = await page.context().newCDPSession(page);
  const film = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'png', '-i', '-', '-vf', 'scale=1600:1000:flags=lanczos', '-c:v', 'ffv1', '-level', '3', '-pix_fmt', 'gbrp', '-threads', '2', path.join(work, name + '.mkv')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const track = []; let down = false, before = '';
  for (let f = 0, t = 0; t <= plan.ms; t = ++f * FRAME) {
    const [x, y] = cursor(t), inside = x >= 0 && x < 1600 && y >= 0 && y < 1000, now = x.toFixed(1) + ' ' + y.toFixed(1);
    if (now !== before) { await page.mouse.move(inside ? x : -5, inside ? y : -5); before = now; }
    const press = plan.press.some(([a, b]) => t >= a && t < b);
    if (press !== down) { await page.mouse[press ? 'down' : 'up'](); down = press; }
    await page.evaluate(() => window.__hold()); if (f) await step();
    track.push([+x.toFixed(3), +y.toFixed(3), +down]);
    const { data } = await camera.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    if (!film.stdin.write(Buffer.from(data, 'base64'))) await new Promise(done => film.stdin.once('drain', done));
  }
  film.stdin.end(); await new Promise(done => film.on('close', done));
  fs.writeFileSync(path.join(work, name + '.json'), JSON.stringify(track)); await browser.close();
  console.log(name, track.length, 'pictures,', errors.join('; ') || 'no errors');
})();
