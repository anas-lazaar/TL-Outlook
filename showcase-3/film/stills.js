/* Three stills for each section: the whole section, two phone screens, and a crop at 200%.   node stills.js [section] */
const { chromium } = require('playwright'), path = require('path');
const WIDE = { width: 1600, height: 1000 }, PHONE = { width: 390, height: 844 }, films = require('./films.json');
const sets = {                                                            /* query for the whole section, corner of the crop, two phone screens, paper */
  sieve: { q: '?still', crop: [0, 428], phone: ['?still', '?still&rate=42'], paper: '#c9f7df', type: 'png' },
  clearing: { q: '?still', crop: [516, 182], phone: ['?manual', '?still'], paper: '#ff9fcb', type: 'png' },           /* before and after */
  lido: { q: '?still', crop: [400, 262], phone: ['?still', '?still&tint=rose'], paper: '#f2a93b', type: 'jpeg' },
  smallprint: { q: '?still', crop: [722, 357], phone: ['?still', '?still&clause=17.4'], paper: '#b4cbd3', type: 'png' },
  casa: { q: '?still&dusk', crop: [766, 274], phone: ['?still', '?still&dusk'], paper: '#f0a871', type: 'jpeg' }
};
(async () => {
  const browser = await chromium.launch();
  const open = async (url, viewport, deviceScaleFactor) => { const p = await browser.newPage({ viewport, deviceScaleFactor }); await p.goto('file://' + path.join(__dirname, '..', url)); await p.waitForSelector('html[data-ready]'); await p.waitForTimeout(600); return p; };
  const sheet = async (html, viewport, file, type) => { const p = await browser.newPage({ viewport }); await p.setContent(`<style>*{margin:0}body{background:#fff}img{display:block}</style>${html}`); await p.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); await p.screenshot({ path: file, type, ...(type === 'jpeg' ? { quality: 95 } : {}) }); };
  const data = b => 'data:image/png;base64,' + b.toString('base64');
  for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(sets)) {
    const s = sets[name], url = films[name].url.split('?')[0], file = kind => path.join(__dirname, '../x', `${films[name].out}-${kind}.${s.type === 'jpeg' ? 'jpg' : 'png'}`);
    const wide = await open(url + s.q, WIDE, 2);
    await sheet(`<img src="${data(await wide.screenshot())}" width="1600">`, WIDE, file('full'), s.type);
    const [x, y] = s.crop; await sheet(`<img src="${data(await wide.screenshot({ clip: { x, y, width: 800, height: 500 } }))}" width="1600">`, WIDE, file('detail'), s.type);
    const pair = await Promise.all(s.phone.map(async q => (await open(url + q, PHONE, 4)).screenshot()));
    await sheet(`<body style="background:${s.paper};display:flex;gap:48px;align-items:center;justify-content:center;height:2000px">${pair.map(b => `<img src="${data(b)}" width="716" style="border-radius:44px">`).join('')}`, { width: 1600, height: 2000 }, file('phone'), s.type);
    console.log(name, 'done');
  }
  await browser.close();
})();
