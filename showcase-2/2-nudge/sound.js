// Clicks, rolls and a bell, made in code from the recorded hits.
export function makeSound() {
  let ac = null, out = null, on = false;
  const start = () => { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createDynamicsCompressor(); const g = ac.createGain(); g.gain.value = .5; out.connect(g).connect(ac.destination); } ac.resume(); };
  const tone = (f, len, v, type = 'sine', pan = 0, slide = 1) => { const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(.0004, t + len); p.pan.value = pan; o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + len + .02); };
  let noise = null;
  const hiss = (len, v, f, q, pan = 0, to = f) => { const t = ac.currentTime; if (!noise) { noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; } }
    const n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); n.buffer = noise; n.loop = true; b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0004, t + len); p.pan.value = pan; n.connect(b).connect(g).connect(p).connect(out); n.start(t); n.stop(t + len); };
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
  const kinds = {
    press: (v, p) => { hiss(.05, .5, 900, 1.2, p); tone(150, .09, .5, 'triangle', p); },
    knock: (v, p) => { tone(210, .09, .5 * v, 'triangle', p, .7); hiss(.03, .4 * v, 1800, 1, p); },
    flick: (v, p) => tone(700, .12, .3, 'triangle', p, 1.7),
    key: (v, p, i = 0) => { tone(330 * 2 ** (SCALE[i % SCALE.length] / 12), .5, .3, 'sine', p); tone(1320 * 2 ** (SCALE[i % SCALE.length] / 12), .12, .07, 'sine', p); },
    boing: (v, p) => { tone(150, .35, .4, 'triangle', p, 2.4); },
    clack: (v, p) => { hiss(.035, .8 * v, 2400, 2, p); tone(480, .06, .3, 'square', p, .8); },
    switch: (v, p) => { hiss(.02, .8, 3200, 2, p); setTimeout(() => ac && hiss(.025, .6, 2100, 2, p), 40); },
    whirr: (v, p) => hiss(1.9, .16, 380, 1.6, p, 760),
    swish: (v, p) => hiss(.25, .3, 1500, .8, p, 500),
    tick: (v, p) => hiss(.02, .5 * v, 2800, 3, p),
    stamp: (v, p) => { tone(82, .28, 1, 'sine', p, .5); hiss(.07, .8, 500, .8, p); },
    marble: (v, p) => tone(1500 + v * 1700, .07, .13 * v, 'sine', p),
    thud: (v, p) => { tone(95, .2, .7 * v, 'sine', p, .55); hiss(.06, .3 * v, 420, 1, p); },
    blind: (v, p) => hiss(1, .26, 700, .8, 0, 220),
    bell: (v, p) => [1, 2.76, 5.4].forEach((m, i) => tone(1180 * m, 1.6 - i * .4, .32 / (i + 1), 'sine', p)),
    ding: (v, p) => tone(1580, .8, .22, 'sine', p),
    pop: (v, p) => tone(320, .09, .4 * v, 'sine', p, 2.2),
    end: (v, p) => { tone(660, .5, .22, 'sine', p); setTimeout(() => ac && tone(990, .7, .2, 'sine', p), 110); },
  };
  return { get on() { return on; }, toggle() { on = !on; if (on) start(); return on; }, play([, kind, v, x, i]) { if (on && ac && kinds[kind]) kinds[kind](v, x * 1.4 - .7, i); }, stop() { ac?.close(); ac = null; on = false; } };
}
