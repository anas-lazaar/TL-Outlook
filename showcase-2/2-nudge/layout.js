// Where every part sits before the press. The page and the recorder both read this file,
// so what you see and what was simulated can never drift apart.
// Units are stage pixels. Text sits on `y` as its baseline.

export const TEXT = {
  line1: 'Press once.', line2: 'The rest happens.',
  links: ['Product', 'Pricing', 'Guides', 'Contact'],
};

export const wide = {
  name: 'wide', W: 1600, H: 900, g: 2500, depth: 13,
  nav: { line: 84, logo: [100, 51, 26], links: { x: 1038, y: 49, size: 18, gap: 36, weight: 500 }, sw: { x: 1434, y: 29, w: 50, h: 28 } },
  fan: { x: 1546, y: 43, r: 20, drop: 236 },
  head: { x: 100, y1: 296, y2: 386, size: 82, weight: 700, track: -3.3, ball: 8.6 },
  sub: { x: 100, y: 418, w: 652, h: 40, size: 27, lines: ['Nudge sends the invoice, files it and tells your team.'], pivot: 96 },
  btn: { x: 100, y: 488, w: 204, h: 58, size: 19 },
  panel: { x: 860, y: 112, w: 640, h: 646 },
  shelf: { x: 1030, y: 338, w: 450, h: 6 },
  card: { x: 1284, y: 226, w: 182, h: 112, to: 1070 },
  prop: { x: 1056, y: 182, w: 7, h: 156 },
  stamp: { x: 1146, y: 126, w: 192, h: 56, travel: 44 },
  bar: { x: 1062, y: 428, w: 408, h: 24, part: .64, n: 32, r: 10 },
  folder: { x: 884, y: 580, w: 250, h: 166, sink: 34, cord: 894 },
  list: { x: 1180, y: 600, row: 48, size: 20 }, title: [916, 134, 20], part: [1470, 470, 16],
  team: { y: 744, xs: [128, 192, 256], r: 26, bell: { x: 372, y: 690, l: 56 }, label: [100, 812, 16] },
  pipe: { mouth: [492, 716], path: [[492, 716], [560, 716], [560, 196], [752.5, 196], [752.5, 300]], r: 14 },
  end: { y: 446 }, small: { x: 100, y: 850, size: 16, lines: ['Nudge is an invented product. No invoice was sent.'] },
};

export const tall = {
  name: 'tall', W: 390, H: 844, g: 1900, depth: 10,
  nav: { line: 86, logo: [20, 36, 23], links: { x: 20, y: 68, size: 16, gap: 27, weight: 500 }, sw: { x: 332, y: 51, w: 40, h: 24 } },
  fan: { x: 366, y: 28, r: 15, drop: 396 },
  head: { x: 20, y1: 152, y2: 196, size: 41, weight: 700, track: -1.65, ball: 5.6 },
  sub: { x: 20, y: 208, w: 330, h: 46, size: 16.5, lines: ['Nudge sends the invoice, files it and tells', 'your team.'], pivot: 62 },
  btn: { x: 20, y: 272, w: 176, h: 48, size: 17 },
  panel: { x: 14, y: 330, w: 330, h: 326 },
  shelf: { x: 96, y: 462, w: 238, h: 5 },
  card: { x: 216, y: 392, w: 118, h: 70, to: 116 },
  prop: { x: 106, y: 370, w: 5, h: 92 },
  stamp: { x: 160, y: 338, w: 118, h: 32, travel: 22 },
  bar: { x: 116, y: 502, w: 216, h: 17, part: .64, n: 26, r: 6.6 },
  folder: { x: 22, y: 550, w: 134, h: 98, sink: 14, cord: 9 },
  list: { x: 164, y: 562, row: 32, size: 16 },
  team: { y: 716, xs: [40, 86, 132], r: 19, bell: { x: 208, y: 678, l: 40 }, label: null },
  pipe: { mouth: [276, 700], path: [[276, 700], [372, 700], [372, 118], [343.6, 118], [343.6, 160]], r: 9 },
  end: { y: 234 }, small: { x: 20, y: 790, size: 16, lines: ['Nudge is an invented product.', 'No invoice was sent.'] },
};
