// A person, built from lofted rings. The same recipe makes a detailed one for close up and a light one for the crowd.
// info: x = part (0 trunk, 1/2 legs, 3/4 arms, 5 head), y = colour (0 jacket, 1 trousers, 2 skin, 3 hair, 4 shoe, 5 eye, 6 shirt), z = which people have it (0 all, 1 short hair, 2 long hair, 3 scarf, 4 hat, 5 long coat, 6 short coat, 7 a coat the shader makes longer, 8 long hair or scarf)
export function figure(detail) {
  const pos = [], nor = [], info = [], fine = detail > 1, n8 = fine ? 14 : 6, n4 = fine ? 9 : 4;
  const tri = (a, b, c, na, nb, nc, i) => { pos.push(...a, ...b, ...c); nor.push(...na, ...nb, ...nc); info.push(...i, ...i, ...i); };
  function loft(rings, n, i, capTop = true, capEnd = false, turn = 0) {           // ring: [y, rx, rz, cx, cz], from the top down
    const P = rings.map(([y, rx, rz, cx = 0, cz = 0]) => Array.from({ length: n }, (_, k) => { const a = k / n * 6.28318 + turn; return [cx + Math.sin(a) * rx, y, cz + Math.cos(a) * rz]; }));
    const N = rings.map(([y, rx, rz], j) => Array.from({ length: n }, (_, k) => { const a = k / n * 6.28318 + turn, u = rings[Math.max(0, j - 1)], d = rings[Math.min(rings.length - 1, j + 1)], slope = ((d[1] + d[2]) - (u[1] + u[2])) / 2 / Math.max(.001, u[0] - d[0]); const v = [Math.sin(a) / Math.max(rx, .01), slope / Math.max((rx + rz) / 2, .01), Math.cos(a) / Math.max(rz, .01)], l = Math.hypot(...v) || 1; return v.map((q) => q / l); }));
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < n; k++) { const m = (k + 1) % n; tri(P[j][k], P[j + 1][k], P[j + 1][m], N[j][k], N[j + 1][k], N[j + 1][m], i); tri(P[j][k], P[j + 1][m], P[j][m], N[j][k], N[j + 1][m], N[j][m], i); }
    const cap = (j, s) => { const [y, , , cx = 0, cz = 0] = rings[j], c = [cx, y, cz], u = [0, s, 0]; for (let k = 0; k < n; k++) { const m = (k + 1) % n; s > 0 ? tri(c, P[j][k], P[j][m], u, u, u, i) : tri(c, P[j][m], P[j][k], u, u, u, i); } };
    if (capTop) cap(0, 1); if (capEnd) cap(rings.length - 1, -1);
  }
  const ball = (cx, cy, cz, rx, ry, rz, n, m, i, a0 = 0, a1 = 1) => loft(Array.from({ length: m + 1 }, (_, j) => { const a = (a0 + (a1 - a0) * j / m) * Math.PI; return [cy + Math.cos(a) * ry, Math.sin(a) * rx + .0005, Math.sin(a) * rz + .0005, cx, cz]; }), n, i, false, false);
  const T = Math.PI / n4;
  // trunk
  const top = fine ? [[1.47, .062, .064], [1.445, .1, .078], [1.41, .15, .095], [1.36, .182, .112], [1.27, .188, .126], [1.12, .172, .128], [.98, .175, .128]] : [[1.46, .075, .07], [1.38, .188, .115], [1.0, .178, .125]];
  if (fine) { loft([...top, [.79, .208, .156]], n8, [0, 0, 6], true, true); loft([...top, [.8, .2, .148], [.56, .232, .172]], n8, [0, 0, 5], true, true); }
  else loft([...top, [.79, .21, .156]], n8, [0, 0, 7], detail > 0);
  // legs: thigh and shin meet at the knee, y = .46
  for (const s of [-1, 1]) { const p = s < 0 ? 1 : 2, x = s * .092; loft(fine ? [[.88, .095, .1, x], [.66, .083, .088, x], [.48, .066, .07, x], [.44, .064, .068, x], [.26, .058, .062, x], [.075, .052, .058, x]] : [[.86, .092, .096, x], [.46, .066, .07, x], [.07, .054, .06, x]], n4, [p, 1, 0], false, false, T);
    if (detail > 0) loft(fine ? [[.105, .05, .06, x, .01], [.06, .058, .115, x, .045], [.0, .06, .125, x, .05]] : [[.09, .06, .125, x, .045], [0, .064, .135, x, .05]], fine ? 10 : 4, [p, 4, 0], fine, false, T); }
  // arms: shoulder y = 1.36, elbow y = 1.1
  for (const s of [-1, 1]) { const p = s < 0 ? 3 : 4, x = s * .222; loft(fine ? [[1.413, .028, .032, s * .165], [1.395, .05, .052, s * .178], [1.35, .056, .059, s * .195], [1.24, .05, .055, s * .212], [1.1, .044, .049, x], [1.0, .042, .046, x], [.862, .037, .041, x], [.85, .041, .045, x], [.835, .041, .045, x]] : [[1.39, .05, .055, s * .19], [1.1, .049, .054, x], [.86, .043, .047, x]], fine ? 9 : 3, [p, 0, 0], true, false, T); if (detail > 0) fine ? ball(x, .815, 0, .036, .058, .044, 8, 5, [p, 2, 0]) : loft([[.87, .036, .042, x], [.76, .026, .032, x]], 3, [p, 2, 0], false); }
  // neck and head
  if (fine) loft([[1.52, .05, .052], [1.42, .056, .058]], 10, [5, 2, 0], false);
  ball(0, 1.61, .008, .083, .112, .096, fine ? 16 : 6, fine ? 11 : 3, [5, 2, 0]);
  if (detail === 1) { ball(0, 1.632, -.014, .099, .116, .11, 6, 2, [5, 3, 0], 0, .5); loft([[1.63, .1, .075, 0, -.045], [1.41, .11, .075, 0, -.05]], 6, [5, 3, 8], false); }
  if (fine) {
    const n = fine ? 16 : 6, m = fine ? 6 : 2;
    ball(0, 1.628, -.012, .094, .113, .106, n, m, [5, 3, 1], 0, .53);                                                             // short hair
    ball(0, 1.628, -.012, .096, .114, .108, n, m, [5, 3, 2], 0, .5); loft([[1.63, .097, .07, 0, -.045], [1.5, .1, .06, 0, -.06], [1.4, .085, .045, 0, -.07]], n, [5, 3, 2], false, true);   // long hair
    ball(0, 1.625, -.012, .1, .12, .112, n, m, [5, 3, 3], 0, .52); loft([[1.62, .101, .08, 0, -.035], [1.5, .1, .1, 0, -.01], [1.4, .15, .12, 0, 0]], n, [5, 3, 3], false);                  // scarf
    ball(0, 1.662, -.008, .094, .108, .106, n, m, [5, 3, 4], 0, .5); if (fine) { loft([[1.692, .098, .11, 0, -.008], [1.688, .102, .114, 0, -.008], [1.655, .102, .114, 0, -.008], [1.65, .096, .108, 0, -.008]], n, [5, 3, 4], false); ball(0, 1.6, -.03, .088, .09, .088, n, 4, [5, 5, 4], .42, .72); }                     // hat
  }
  if (fine) { for (const s of [-1, 1]) { ball(s * .032, 1.625, .098, .0095, .013, .007, 6, 4, [5, 5, 0]); ball(s * .084, 1.612, .0, .014, .026, .02, 6, 4, [5, 2, 0]); } ball(0, 1.598, .103, .0115, .021, .015, 7, 5, [5, 2, 0]); for (let k = -3; k <= 3; k++) ball(k * .0075, 1.5555 + k * k * .0009, .0985 - k * k * .0007, .0068, .0032, .004, 6, 3, [5, 5, 0]); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) ball(s * (.022 + k * .0065), 1.6485 + (k === 1 || k === 2 ? .0016 : 0), .1015 - k * .002, .0062, .003, .004, 6, 3, [5, 5, 0]); loft([[1.5, .066, .069, 0, .004], [1.502, .072, .075, 0, .004], [1.45, .088, .086, 0, .004]], 14, [0, 7, 0], false); }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), info: new Float32Array(info), triangles: pos.length / 9 };
}
