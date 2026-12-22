// The cat. The same one everywhere: tomato, paper bib, three stripes, one ear with a notch in it.
import { curve, cut, oval, setSeed, mixed } from './pen.js';
setSeed(11);
const dark = mixed('tomato', 'navy', .45);
const HEAD = curve([[-31, -6], [-27, -24], [-12, -31], [10, -31], [27, -24], [32, -5], [26, 14], [10, 23], [-10, 23], [-26, 14]], .6), EARL = cut([[-29, -17], [-31, -49], [-7, -30]], .7, 14), EARR = cut([[8, -30], [22, -42], [21, -36], [31, -48], [30, -16]], .7, 14), INL = cut([[-25, -24], [-26, -39], [-14, -30]], .4, 14), INR = cut([[15, -30], [27, -38], [26, -23]], .4, 14), MUZ = curve([[-14, 6], [-6, 1], [0, 3], [6, 1], [14, 6], [11, 18], [0, 22], [-11, 18]], .3), NOSE = cut([[-4, 2], [4, 2], [0, 7]], .2, 9);
const S1 = cut([[-3, -32], [3, -32], [1.4, -17], [-1.4, -17]], .4, 9), S2 = cut([[-13, -30], [-8, -31], [-6, -19], [-8, -19]], .4, 9), S3 = cut([[8, -31], [13, -30], [8, -19], [6, -19]], .4, 9), W = (a) => { const p = new Path2D(); for (const s of [-1, 1]) for (const d of [-1, 1]) { p.moveTo(s * 13, 11 + d * 2); p.quadraticCurveTo(s * 26, 9 + d * 4, s * 40, 9 + d * 8 + a); } return p; }, SHUT = (() => { const p = new Path2D(); for (const s of [-1, 1]) { p.moveTo(s * 7, -6); p.quadraticCurveTo(s * 13, -1, s * 20, -7); } return p; })(), MOUTH = (() => { const p = new Path2D(); p.moveTo(-7, 11); p.quadraticCurveTo(-3, 15, 0, 7.5); p.quadraticCurveTo(3, 15, 7, 11); return p; })();
const EYE = [oval(-13, -6, 7.4, 8, .02, 10), oval(13, -6, 7.4, 8, .02, 10)], BIG = [oval(-13.5, -7, 9.6, 10.6, .02, 10), oval(13.5, -7, 9.6, 10.6, .02, 10)];
// Sitting, seen from the side of its back; feet at y = 0, about 100 tall.
const SIT = curve([[-24, 0], [-33, -16], [-27, -42], [-15, -62], [10, -62], [23, -42], [31, -18], [27, 0]], .8), BIB = curve([[-10, -56], [8, -57], [14, -36], [6, -20], [-8, -22], [-15, -38]], .5), FOOT = [oval(-11, -4, 11, 6.5, .03, 9), oval(12, -4, 11, 6.5, .03, 9)], BACK = [cut([[-31, -24], [-17, -27], [-18, -22], [-32, -17]], .5, 9), cut([[-27, -40], [-15, -40], [-16, -35], [-29, -33]], .5, 9), cut([[30, -22], [18, -27], [18, -22], [31, -15]], .5, 9), cut([[25, -38], [15, -41], [16, -36], [27, -31]], .5, 9)];

// mood: look 0..1 (at you), sleep 0..1, gaze -1..1 when it minds its own business
export function head(P, { look = 0, sleep = 0, gaze = 0, turn = 0, down = 0 } = {}) {
  P.at(0, 0, turn * (1 - look), 1, () => {
    P.fill(EARL, 'tomato'); P.fill(EARR, 'tomato'); P.fill(HEAD, 'tomato'); if (P.small(6)) return; P.fill(INL, dark, .7); P.fill(INR, dark, .7); P.fill(S1, dark); P.fill(S2, dark); P.fill(S3, dark); P.fill(MUZ, 'paper'); P.fill(NOSE, 'navy'); P.crayon(HEAD, 'navy', .10, true);
    const blink = P.cycle(4, .13) > .975 && look < .5; if (sleep > .5 || blink) P.line(SHUT, 'navy', 2.6); else { const E = look > .4 ? BIG : EYE; for (let i = 0; i < 2; i++) { P.fill(E[i], look > .4 ? 'butter' : 'paper'); const s = i ? 1 : -1, r = 4 + 2.6 * look; const p = new Path2D(); p.ellipse(s * 13.2 + gaze * 3.2 * (1 - look), -6 - look + down * 2.6 * (1 - look), r * .8, r * 1.15, 0, 0, 7); P.fill(p, 'navy'); if (!P.small(2)) { const h = new Path2D(); h.arc(s * 13.2 + gaze * 3.2 * (1 - look) - 1.8, -9 - look + down * 2.6 * (1 - look), 1.5, 0, 7); P.fill(h, 'paper'); } } }
    P.line(MOUTH, 'navy', 1.9); P.line(W(P.wave(6) * .8), 'navy', 1.1, .8);
  });
}
export function sit(P, x, y, size, mood = {}, flip = 1) { // size: how tall
  P.at(x, y, 0, size / 100, () => { P.g.scale(flip, 1); const w = P.wave(9, .2) * (mood.sleep > .5 ? .2 : 1), tail = new Path2D(); tail.moveTo(22, -8); tail.bezierCurveTo(58, -2, 60 + w * 8, -30, 50 + w * 16, -52); P.line(tail, 'tomato', 11); if (!P.small(8)) { const tip = new Path2D(); tip.moveTo(54 + w * 12, -40); tip.lineTo(50 + w * 16, -52); P.line(tip, 'paper', 11); } P.fill(SIT, 'tomato'); if (!P.small(8)) { P.fill(BIB, 'paper'); for (const b of BACK) P.fill(b, dark); P.crayon(SIT, 'navy', .10, true); } for (const f of FOOT) P.fill(f, 'tomato'); P.at(-2, -76 + (mood.sleep > .5 ? 6 + P.wave(5) : 0), mood.sleep > .5 ? .16 : 0, .92, () => { P.g.scale(flip, 1); head(P, mood); }); });
}
