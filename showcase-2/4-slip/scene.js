// The picture: wall, word, wheel, tray, clay, glaze, kiln doors. One big window on the left lights all of it.
import * as THREE from './vendor/three/three.module.js';
import { ROWS, TURNS, FINE } from './clay.js';
const TOP = 28, PN = 160, CAP = 9, FLOOR = 10;

const LIGHT = /* glsl */`
precision highp float; precision highp int;
#define TAU 6.2831853
uniform sampler2D uProf; uniform float uTop, uScale, uTall; uniform vec3 uFinger; uniform float uPress, uHeat, uFired;
const vec3 L = vec3(-.79, .47, .40);
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
// What a shiny thing sees: the window, and a pale room around it.
vec3 room(vec3 d, float rough) {
  vec3 wall = vec3(.50, .58, .34), c = mix(wall * .62, vec3(.80, .80, .72), smoothstep(-.1, 1., d.y)); c = mix(c, vec3(.60, .61, .56), smoothstep(.1, -.7, d.y)); c *= mix(1., .42, smoothstep(-.1, .9, d.x)); c = mix(c, vec3(.20, .21, .17), smoothstep(.2, 1., d.z) * .75);
  float s = .03 + rough * .55; vec2 q = vec2(d.z, d.y) / max(-d.x, .02); vec2 a = smoothstep(vec2(.05, -.62) - s, vec2(.05, -.62) + s, q) * (1. - smoothstep(vec2(.80, 1.35) - s, vec2(.80, 1.35) + s, q)); float w = a.x * a.y * smoothstep(0., .12 + rough * .4, -d.x);
  float bar = (1. - smoothstep(.02, .035 + rough * .1, abs(q.x - .425))) + (1. - smoothstep(.02, .035 + rough * .1, abs(q.y - .36))); w *= 1. - .72 * min(1., bar) * (1. - smoothstep(.1, .34, rough));
  return c * .62 + vec3(1., .985, .93) * w * mix(5.6, 2.4, smoothstep(0., .6, rough));
}
vec3 soft(vec3 n) { float d = dot(n, L); float k = max(0., (d + .32) / 1.32); return vec3(1., .975, .91) * k * k * 1.9 + mix(vec3(.27, .29, .21), vec3(.44, .46, .42), n.y * .5 + .5) + vec3(.16, .19, .10) * max(0., n.x) * .8; }
float wide(float y) { float f = clamp(y / uTop, 0., .999) * ${PN}. - .5; int i = int(max(floor(f), 0.)); float a = texelFetch(uProf, ivec2(i, 0), 0).r, b = texelFetch(uProf, ivec2(min(i + 1, ${PN - 1}), 0), 0).r; return mix(a, b, clamp(f - float(i), 0., 1.)); }
float gap(vec3 q) { q /= uScale; float t = uTall / uScale, r = length(q.xz); return (q.y > t ? length(vec2(max(0., r - wide(t * .985)), q.y - t)) : r - wide(max(q.y, 0.))) * uScale; }
float shade(vec3 p) { float t = .25, res = 1.; for (int i = 0; i < 26; i++) { float d = gap(p + L * t); res = min(res, d / (t * .24 + .12)); t += clamp(d * .8, .35, 3.); if (res < -1. || t > 46.) break; } res = clamp(res, -1., 1.); return .25 * (1. + res) * (1. + res) * (2. - res); }
vec3 film(vec3 c) { c *= .92; c = c * (2.51 * c + .06) / (c * (2.30 * c + .62) + .13); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
vec3 heat(float h) { return vec3(1., .16 + .62 * h * h, .012 + .72 * h * h * h * h) * h; }
`;

const POT_V = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
#define TAU 6.2831853
uniform sampler2D uPos, uDent, uSkin; uniform float uTurn, uWob, uTallRaw, uFloor, uScale, uFallen; uniform float uFired;
out vec3 vP; out vec3 vN; out vec4 vU; out float vThick;
vec4 row(int k, int j) {
  if (uFallen < .5) return texelFetch(uPos, ivec2(0, j), 0);
  float f = float(k) / ${FINE / TURNS}.; int a = int(floor(f)); f -= float(a); vec4 p0 = texelFetch(uPos, ivec2((a + ${TURNS - 1}) % ${TURNS}, j), 0), p1 = texelFetch(uPos, ivec2(a % ${TURNS}, j), 0), p2 = texelFetch(uPos, ivec2((a + 1) % ${TURNS}, j), 0), p3 = texelFetch(uPos, ivec2((a + 2) % ${TURNS}, j), 0);
  return .5 * (2. * p1 + (p2 - p0) * f + (2. * p0 - 5. * p1 + 4. * p2 - p3) * f * f + (3. * p1 - p0 - 3. * p2 + p3) * f * f * f);
}
// s runs up the outside, over the rim and down the inside to the middle of the floor
vec3 surf(int k, int s) {
  k = (k + ${FINE}) % ${FINE}; s = clamp(s, 0, ${ROWS * 2 + CAP + FLOOR - 1}); float a = float(k) / ${FINE}. * TAU, rad, h; int j = s < ${ROWS} ? s : s < ${ROWS + CAP} ? ${ROWS - 1} : max(0, ${ROWS * 2 + CAP - 1} - s); vec4 p = row(k, j); vec2 n = vec2(cos(p.w), sin(p.w)), c = p.xy;
  float d = texelFetch(uDent, ivec2(k, j), 0).r * smoothstep(0., .1, float(j) / ${ROWS}.); vec2 g = texelFetch(uSkin, ivec2(k, j), 0).gb * vec2(.045, .03) * mix(1., .8, uFired);
  if (s < ${ROWS}) c += n * (p.z * .5 + d + g.x); else if (s < ${ROWS + CAP}) { float q = float(s - ${ROWS} + 1) / ${CAP + 1}. * 3.14159265; vec2 up = vec2(-n.y, n.x); c += (n * cos(q) + up * sin(q)) * (p.z * .5 + mix(d + g.x, -d * .5 + g.y, q / 3.14159265)); }
  else { c -= n * (p.z * .5 - d * .55 + g.y); float e = uFloor - c.y; c.y += log(1. + exp(clamp(e * 7., -30., 30.))) / 7.; c.x = max(c.x, .15); }
  if (s >= ${ROWS * 2 + CAP}) { float q = float(s - ${ROWS * 2 + CAP} + 1) / ${FLOOR}.; c.x *= 1. - q; c.y = uFloor + (c.y - uFloor) * (1. - q) * (1. - q); }
  float u = uWob * pow(max(0., c.y) / uTallRaw, 1.6) * 2.2; if (uFallen < .5) { c.x += u * cos(a - 1.) + u * .4 * cos(2. * a + c.y * .5); c.y += u * .35 * cos(a + .6); }
  a += uTurn; return vec3(cos(a) * c.x, c.y, -sin(a) * c.x) * uScale;
}
void main() {
  int k = int(position.x), s = int(position.y); vec3 p = surf(k, s), dk = surf(k + 1, s) - surf(k - 1, s), ds = surf(k, s + 1) - surf(k, s - 1); vec3 n = cross(dk, ds); if (dot(n, n) < 1e-9) n = vec3(0, 1, 0);
  vN = normalize(n); vP = p; int j = s < ${ROWS} ? s : s < ${ROWS + CAP} ? ${ROWS - 1} : max(0, ${ROWS * 2 + CAP - 1} - s); vU = vec4(position.x / ${FINE}., float(j) / ${ROWS - 1}., float(s) < ${ROWS}. ? 0. : float(s) < ${ROWS + CAP}. ? float(s - ${ROWS} + 1) / ${CAP + 1}. : 1., float(s) >= ${ROWS * 2 + CAP}. ? float(s - ${ROWS * 2 + CAP} + 1) / ${FLOOR}. : 0.); vThick = row(k % ${FINE}, j).z;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

const POT_F = LIGHT + /* glsl */`
uniform sampler2D uSkin; uniform vec3 uGlaze, uGlazeDeep, uGlazeThin, uRaw; uniform float uDry, uGlow, uFallen, uTallRaw, uFoot; in vec3 vP; in vec3 vN; in vec4 vU; in float vThick; out vec4 o;
vec3 bump(vec3 n, float h, float k) { vec3 dx = dFdx(vP), dy = dFdy(vP), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - k * g + 1e-9); }
void main() {
  vec3 V = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, V) < 0. && uFallen > .5) n = -n; float inside = smoothstep(.35, .8, vU.z); vec2 q = vec2(vU.x * 30., vU.y * uTallRaw + vU.z * 1.3);
  vec4 sk = texture(uSkin, vec2(vU.x + .5 / ${FINE}., (vU.y * ${ROWS - 1}. + .5) / ${ROWS}.)); float wet = clamp(sk.r * 1.378, 0., 1.35) * (1. - uDry), gl = mix(sk.g, sk.b, inside) * 2.318; if (vU.w > 0.) gl = max(gl, texture(uSkin, vec2(.5, .02)).b * 2.318);
  float px = length(fwidth(vP)), near = 1. - smoothstep(.02, .10, px), s = vU.x * 256.;
  float grit = noise(vec2(s * 2.6, q.y * 19.)) * .6 + noise(vec2(s * 1.1, q.y * 8.)) * .4, streak = fbm(vec2(vU.x * 9. + q.y * .11, q.y * 7.5)), rings = noise(vec2(vU.x * 3. + q.y * .4, q.y * 6.)) * .75 + noise(vec2(vU.x * 6., q.y * 21.)) * .25, patchy = fbm(vec2(sin(vU.x * TAU) * 1.7 + 3., cos(vU.x * TAU) * 1.7 + q.y * .28));
  // clay: dry is pale and dull, wet is dark with a thin clear skin of water
  vec3 dry = mix(vec3(.285, .092, .045), vec3(.36, .128, .066), patchy), damp = mix(vec3(.205, .036, .014), vec3(.285, .058, .023), streak * .5 + patchy * .5), baked = mix(vec3(.37, .115, .052), vec3(.44, .155, .078), patchy); float w = clamp(wet * (.72 + .5 * patchy), 0., 1.);
  vec3 col = mix(mix(dry, damp, smoothstep(.12, .72, w)), baked, uFired); col *= .95 + .09 * rings; { vec2 g = vec2(s * .8, q.y * 6.5), id = floor(g); float e = h21(id), d = length(fract(g) - .3 - .4 * vec2(h21(id + 5.), h21(id + 9.))); float dot1 = (1. - smoothstep(.06, .13, d)) * near; col *= 1. - .30 * dot1 * step(.80, e); col += .07 * dot1 * step(e, .05); }
  float cover = smoothstep(.035, .16, gl); vec3 m = bump(n, (rings * .026 + streak * .014) * mix(.45, 1., min(w, 1.)) + grit * .0045 * near * (1.2 - .8 * min(w, 1.)), 1. - .9 * cover);
  float hole = 1.; if (vU.z > .5) { float dep = max(0., uTallRaw - vP.y / uScale), mouth = max(1.2, wide(uTallRaw * .98)); hole = 1. / (1. + 1.5 * dep * dep / (mouth * mouth)); float lit = smoothstep(-.9, .55, dot(normalize(vP.xz + 1e-4), -L.xz) - dep / mouth * .55 + .25); hole *= mix(.42, 1., lit); hole = mix(hole, 1., uFallen * smoothstep(uFoot - .6, uFoot + .8, length(vP.xz) / uScale)); }
  float foot = 1. - .62 * exp(-max(0., vP.y) * 1.25) * (1. - step(.5, vU.z)); vec3 light = soft(m) * mix(vec3(1.), vec3(1.0, .72, .60), (1. - hole) * .55) * hole * foot;
  float touchy = uPress * exp(-dot(vP - uFinger, vP - uFinger) * .30); light *= 1. - .52 * touchy;
  vec3 c = col * light; vec3 R = reflect(-V, m); float fr = pow(1. - max(0., dot(m, V)), 5.), ns = max(hole, .25) * foot;
  float wr = mix(.62, .13, smoothstep(.3, 1.05, w)) + .10 * (streak - .5); c += room(R, wr) * (.034 + .55 * fr) * mix(.30, 1.5, w) * ns * (1. - uFired * .8); c += room(reflect(-V, normalize(m + (grit - .5) * .10)), .75) * .035 * (1. - cover) * ns;
  // glaze: a chalky skin before the kiln, deep glass after it
  float th = gl * (.86 + .28 * patchy); vec3 raw = mix(uRaw, uRaw * .86, smoothstep(.2, 1.6, th)) * (.93 + .1 * grit), rawC = raw * light * .98 + room(R, .8) * .02 * ns;
  float glass = 1. - exp(-th * 1.35); vec3 body = mix(uGlazeThin, uGlaze, smoothstep(.06, .40, glass)); body = mix(body, uGlazeDeep, smoothstep(.44, .86, glass)); vec3 gn = normalize(mix(n, m, .10)); vec3 GR = reflect(-V, gn); float gf = .045 + .75 * pow(1. - max(0., dot(gn, V)), 5.);
  vec3 lg = soft(gn) * hole * foot * (1. - .52 * touchy); vec3 firedC = body * lg * .92 + body * .10 * pow(max(0., dot(gn, L)), 2.) + room(GR, .035) * gf * mix(.55, 1., hole) + room(GR, .32) * .020 * ns;
  c = mix(c, mix(rawC, firedC, uFired), cover * mix(.97, smoothstep(.02, .3, gl), uFired)); c += heat(uGlow) * (.35 + .65 * (1. - max(0., dot(n, V)))) * uGlow * 1.2;
  o = vec4(film(c), 1.);
}`;

const FLAT_V = /* glsl */`out vec3 vP; out vec3 vN; out vec2 vUv; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const WALL_F = LIGHT + /* glsl */`
uniform sampler2D uWord; uniform vec4 uRect; uniform vec3 uInk; in vec3 vP; out vec4 o;
void main() { vec2 p = vP.xy; float plaster = fbm(p * .35) * .6 + fbm(p * 2.6) * .4; vec3 wall = vec3(.60, .70, .385) * (.95 + .1 * plaster); vec2 u = (p - uRect.xy) / uRect.zw; float ink = 0.; if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) ink = texture(uWord, u).r; ink = smoothstep(.40, .60, ink + (noise(p * 9.) - .5) * .10) * (.965 + .035 * noise(p * 22.));
  float fall = .76 + .40 * smoothstep(34., -34., p.x) + .10 * smoothstep(-6., 26., p.y); vec3 c = mix(wall, uInk, ink) * fall * 1.06; o = vec4(film(c), 1.); }`;
const BASE_F = LIGHT + /* glsl */`
uniform float uKind, uTurn, uWetFloor, uDropR; in vec3 vP; in vec3 vN; out vec4 o;
void main() {
  vec3 n = normalize(vN), V = normalize(cameraPosition - vP); if (dot(n, V) < 0.) n = -n; float r = length(vP.xz), sh = shade(vP + n * .06), c0 = max(0., gap(vP)), ao = 1. - .70 * exp(-c0 * .75); vec3 c, R = reflect(-V, n), sun = vec3(1., .975, .91) * pow(max(0., (dot(n, L) + .32) / 1.32), 2.) * 1.9, sky = soft(n) - sun, lit = sun * mix(.12, 1., sh) + sky * mix(.62, 1., sh) * ao;
  if (uKind < .5) { // wheel head: grey metal, wet slip smeared round it. After the kiln: a pale shelf.
    float a = atan(-vP.z, vP.x) - uTurn; vec2 s = vec2(cos(a), sin(a)) * r; float ring = noise(vec2(r * 22., 1.)) * .5 + noise(vec2(r * 7., 3.)) * .5, smear = fbm(vec2(a * 1.3 + r * .22, r * 1.15)) + fbm(s * .5 + 9.) * .4, top = step(.5, n.y);
    float slip = smoothstep(.62, .86, smear + .62 * exp(-pow(max(0., r - uDropR), 2.) * .30)) * top * uWetFloor * smoothstep(uDropR + 4.6, uDropR + 1.6, r); vec3 metal = mix(vec3(.70, .68, .60), vec3(.42, .33, .25), exp(-max(0., r - uDropR) * .55) * uWetFloor * .8) * (.92 + .12 * ring), rust = mix(vec3(.36, .098, .040), vec3(.54, .19, .085), smoothstep(.3, .9, smear)); vec3 base = mix(metal, rust, slip); vec3 m = normalize(n + vec3(noise(s * 3.) - .5, 0., noise(s * 3. + 5.) - .5) * mix(.03, .16, slip) * top);
    vec3 RR = reflect(-V, m); float hit = 1.; if (RR.y > 0.) { float t = .2, res = 1.; for (int i = 0; i < 18; i++) { float d = gap(vP + RR * t); res = min(res, d / (.25 + t * .10)); t += clamp(d, .25, 2.5); if (d < 0. || t > 22.) break; } hit = clamp(res, 0., 1.); }
    vec3 mir = mix(vec3(.20, .055, .022), room(RR, mix(.45, .14, slip)), hit); c = base * lit * .92 + mir * mix(.05, .09 + .5 * pow(1. - max(0., dot(m, V)), 5.), slip) * mix(.55, 1., sh) * ao; vec3 shelf = vec3(.80, .77, .68) * (.93 + .1 * fbm(s * 2.) + .05 * step(.8, h21(floor(s * 26.)))); c = mix(c, shelf * lit * .86, uFired);
  } else if (uKind < 1.5) { // white enamel tray, grey splashes, a dark worn edge
    float a = atan(vP.z, vP.x); vec2 s = vP.xz; float sp = 0.; for (int i = 0; i < 2; i++) { vec2 g = s * (i == 0 ? .42 : 1.05) + vec2(vP.y * .4), id = floor(g), f = fract(g); float k = h21(id + float(i) * 31.); vec2 at = .3 + .4 * vec2(h21(id + 3.), h21(id + 8.)); float rr = .05 + .26 * k * k, d = length((f - at) * vec2(1., .8 + .5 * k)) + (noise(g * 6.) - .5) * .06; sp = max(sp, (1. - smoothstep(rr - .02, rr + .02, d)) * step(.52, k)); }
    vec3 base = mix(vec3(.84, .85, .82), vec3(.46, .48, .48), sp * .8); float lip = smoothstep(.0, .10, vP.y + .74); base = mix(base, vec3(.16, .19, .19), lip); float drop = smoothstep(.74, .78, noise(s * 1.35 + 40.)) * uWetFloor * (1. - smoothstep(13., 15.6, r)) * smoothstep(-6., -2., s.x - s.y * .3); base = mix(base, vec3(.40, .13, .058), drop);
    float well = smoothstep(10., 13., r); lit *= mix(.55, 1., well); c = base * lit * .93 + room(R, .09) * (.045 + .6 * pow(1. - max(0., dot(n, V)), 5.)) * mix(.4, 1., sh);
  } else { float g = fbm(vP.xz * .5) * .5 + fbm(vP.xz * 3.) * .5; float d = r - 16.2, under = 1. - .55 * exp(-max(0., d) * .45); float fallen = 1. - .5 * smoothstep(8., 0., length(vP.xz - vec2(4., -2.)) - 16.); c = vec3(.66, .73, .48) * (.95 + .1 * g) * soft(vec3(0, 1, 0)) * under * fallen * .86; }
  o = vec4(film(c), 1.);
}`;
const POUR_V = /* glsl */`uniform vec3 uA, uB; uniform float uTime, uOn, uThin; out vec3 vP; out vec3 vN; out float vV; void main() { float v = position.y, a = position.x; float r = mix(.36, .20, smoothstep(0., .6, v)) * uThin * (1. + .16 * sin(v * 30. - uTime * 26.) * v) + .34 * smoothstep(.965, 1., v); vec3 c = mix(uA, uB, v); c.x += sin(v * 7. - uTime * 8.) * .06 * v; vN = vec3(cos(a), 0., sin(a)); vP = c + vN * r * uOn; vV = v; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const POUR_F = LIGHT + /* glsl */`uniform vec3 uRaw; in vec3 vP; in vec3 vN; in float vV; out vec4 o; void main() { vec3 n = normalize(vN), V = normalize(cameraPosition - vP); o = vec4(film(uRaw * soft(n) + room(reflect(-V, n), .12) * (.05 + .5 * pow(1. - max(0., dot(n, V)), 5.))), 1.); }`;
// Kiln doors: two walls of pale firebrick that meet in front of the camera and leave a gap.
const DOOR_F = LIGHT + /* glsl */`
uniform float uDoor, uAspect; in vec2 vUv; out vec4 o;
void main() {
  vec2 p = (vUv - .5) * vec2(uAspect, 1.); float side = sign(p.x), edge = mix(uAspect * .5 + .12, .011, uDoor), d = abs(p.x) - edge; float H = uHeat; vec3 hot = heat(H);
  if (d < 0.) { float g = exp(-abs(d) * 0.) * step(.6, uDoor); float core = smoothstep(.6, 1., uDoor); if (core <= 0.) discard; vec3 c = mix(vec3(.02), hot * 3.4, min(1., H * 1.6)); o = vec4(film(c), core); return; }
  vec2 q = vec2(d, p.y); float strip = smoothstep(.052, .050, d); vec2 b = vec2(d - .052, p.y + .5) * vec2(3.9, 9.); float line = floor(b.y); b.x += mod(line, 2.) * .5; vec2 f = fract(b), id = floor(b); float jx = min(f.x, 1. - f.x) / 3.9, jy = min(f.y, 1. - f.y) / 9., joint = min(jx, jy) + (noise(q * 90.) - .5) * .0016; float face = smoothstep(.0014, .0048, joint);
  float tone = h21(id + side * 7.), pit = noise(q * 210.) * .5 + fbm(q * 40.) * .5; vec3 brick = mix(vec3(.74, .66, .49), vec3(.84, .77, .61), tone) * (.86 + .22 * pit); brick *= mix(vec3(.62, .55, .44), vec3(1.), face); brick *= 1. - .18 * smoothstep(.70, .80, fbm(q * 9. + tone * 5.));
  vec3 steel = vec3(.23, .25, .24) * (.86 + .2 * noise(vec2(q.x * 420., q.y * 7.))); vec2 rv = vec2(d - .026, fract(p.y * 5.) - .5); float riv = length(rv * vec2(1., .2)); steel += .16 * smoothstep(.0085, .0065, riv) * (.4 + 1.2 * smoothstep(.006, -.006, rv.x * side + rv.y * -.2)); steel *= 1. - .5 * smoothstep(.0085, .0105, riv) * smoothstep(.0135, .0105, riv);
  float bar = 0.; { float by = abs(abs(p.y) - .27); bar = smoothstep(.0305, .029, by) * smoothstep(.62, .615, d) * step(.05, d); } vec3 c = mix(brick, steel, strip); vec3 strap = vec3(.23, .25, .24) * (.9 + .15 * noise(vec2(q.x * 9., q.y * 300.))); strap += .14 * smoothstep(.028, .022, abs(abs(p.y) - .27)) * smoothstep(-.02, .02, abs(p.y) - .27 + .012); c = mix(c * (1. - .35 * smoothstep(.046, .029, abs(abs(p.y) - .27 + .008)) * smoothstep(.64, .60, d) * (1. - strip)), strap, bar);
  float day = (.70 - .34 * smoothstep(-.9, .9, p.x)) * mix(1., .30, smoothstep(.05, .7, H) ); c *= day * vec3(1., .98, .93) * 1.25; c *= 1. - .5 * exp(-d * 60.) * (1. - H);
  float glow = exp(-d * 9.) * .85 + exp(-d * 46.) * 1.6; vec3 tint = mix(vec3(.60, .52, .42), brick, 1. - max(strip, bar)); c += hot * tint * glow * (.55 + .9 * (1. - face) * exp(-d * 14.)) * 1.5; c += hot * exp(-d * 130.) * 1.1;
  o = vec4(film(c), 1.);
}`;

export const GLAZES = { // linear light: full, deep, thin, and the dull powder before the kiln
  blue: [[.007, .034, .215], [.003, .009, .062], [.17, .19, .28], [.50, .52, .55]], tomato: [[.62, .038, .012], [.33, .010, .006], [.62, .24, .10], [.60, .50, .46]],
  milk: [[.82, .78, .67], [.88, .86, .78], [.66, .44, .28], [.68, .67, .63]], green: [[.012, .115, .050], [.004, .030, .016], [.30, .27, .10], [.52, .55, .50]] };

/* ---------- the word on the wall ---------- */
class Word {
  constructor(font) { this.font = font; this.c = document.createElement('canvas'); this.c.width = 2048; this.c.height = 768; this.g = this.c.getContext('2d'); this.now = ''; this.next = ''; this.t = 1; this.tall = .3; this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.NoColorSpace; this.tex.generateMipmaps = true; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.anisotropy = 4; this.box = {}; }
  lay(w) { if (this.box[w]) return this.box[w]; const g = this.g; g.font = `800 400px ${this.font}`; const L = [], gap = 26; let x = 0, H = 0; for (const ch of w) { if (ch === ' ') { x += 130; continue; } const m = g.measureText(ch), wd = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; L.push({ ch, x, w: wd, l: m.actualBoundingBoxLeft, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }); H = Math.max(H, m.actualBoundingBoxAscent); x += wd + gap; } x -= gap; for (const q of L) { q.x /= x; q.W = q.w / x; } return this.box[w] = { L, tall: H / x }; }
  set(w, still) { if (w === this.next) return; if (this.t < 1 && this.t > .45) this.now = this.next; else if (this.t >= 1) this.now = this.next; this.next = w; this.t = still || !this.now ? 1 : 0; this.dirty = true; }
  step(dt) { if (this.t < 1) { this.t = Math.min(1, this.t + dt / .85); this.dirty = true; } }
  draw() {
    if (!this.dirty || !this.next) return; this.dirty = false; const { g, c } = this, B = this.lay(this.next), A = this.now ? this.lay(this.now) : B, t = this.t, n = Math.max(A.L.length, B.L.length), sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, m = sm(t * 1.15); this.tall = A.tall + (B.tall - A.tall) * m;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.font = `800 400px ${this.font}`;
    const put = (q, x, w, s) => { if (s < .004 || w < .002) return; const H = c.height - 24, sx = w * (c.width - 24) / q.w, sy = s * H / (q.a + q.d); g.setTransform(sx, 0, 0, sy, 12 + x * (c.width - 24) + q.l * sx, c.height - 12 - q.d * sy); g.fillText(q.ch, 0, 0); };
    if (t >= 1) { for (const q of B.L) put(q, q.x, q.W, 1); } else for (let i = 0; i < n; i++) { const a = A.L[Math.min(i, A.L.length - 1)], b = B.L[Math.min(i, B.L.length - 1)], extraA = i >= A.L.length, extraB = i >= B.L.length, ax = extraA ? 1 : a.x, aw = extraA ? 0 : a.W, bx = extraB ? 1 : b.x, bw = extraB ? 0 : b.W, p = Math.min(1, Math.max(0, t * 1.7 - i / n * .7)), k = sm(p), x = ax + (bx - ax) * k, w = aw + (bw - aw) * k, same = !extraA && !extraB && a.ch === b.ch;
      const s = same ? 1 - .25 * Math.sin(Math.PI * p) : p < .42 ? 1 - sm(p / .42) * .97 : 1 - .97 * Math.exp(-(p - .42) * 9) * Math.cos((p - .42) * 11); put(extraB || (p < .42 && !extraA) ? a : b, x, w, extraB ? 1 - sm(p / .8) : Math.min(1.02, s) * (extraA && p < .42 ? 0 : 1)); }
    this.tex.needsUpdate = true;
  }
}

export function makeScene(canvas, clay, { font = 'Unbounded', maxPixels = 2.6e6 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(25, 1, 5, 200), F = THREE.FloatType, tex = (d, w, h, f, t, fil) => { const x = new THREE.DataTexture(d, w, h, f, t); x.minFilter = x.magFilter = fil || THREE.NearestFilter; x.wrapS = THREE.RepeatWrapping; x.needsUpdate = true; return x; };
  const prof = new Float32Array(PN), tPos = tex(clay.pos, TURNS, ROWS, THREE.RGBAFormat, F), tDent = tex(clay.dent, FINE, ROWS, THREE.RedFormat, F), tSkin = tex(clay.skin, FINE, ROWS, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter), tProf = tex(prof, PN, 1, THREE.RedFormat, F), word = new Word(font);
  const v = (x) => ({ value: x }), U = { uProf: v(tProf), uTop: v(TOP), uScale: v(1), uTall: v(10), uTallRaw: v(10), uFinger: v(new THREE.Vector3()), uPress: v(0), uHeat: v(0), uFired: v(0), uPos: v(tPos), uDent: v(tDent), uSkin: v(tSkin), uTurn: v(0), uWob: v(0), uFloor: v(1), uFallen: v(0), uDry: v(0), uGlow: v(0), uGlaze: v(new THREE.Vector3()), uGlazeDeep: v(new THREE.Vector3()), uGlazeThin: v(new THREE.Vector3()), uRaw: v(new THREE.Vector3()), uWord: v(word.tex), uRect: v(new THREE.Vector4()), uInk: v(new THREE.Vector3(.030, .085, .050)), uWetFloor: v(1), uDropR: v(5), uFoot: v(4), uA: v(new THREE.Vector3()), uB: v(new THREE.Vector3()), uTime: v(0), uOn: v(0), uThin: v(1), uDoor: v(0), uAspect: v(1) };
  const mat = (vs, fs, extra = {}, more = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...U, ...extra }, ...more });
  // clay mesh
  const S = ROWS * 2 + CAP + FLOOR, W = FINE + 1, P = new Float32Array(S * W * 3), I = new Uint32Array((S - 1) * FINE * 6); for (let s = 0, i = 0; s < S; s++) for (let k = 0; k < W; k++) { P[i++] = k; P[i++] = s; P[i++] = 0; } for (let s = 0, i = 0; s < S - 1; s++) for (let k = 0; k < FINE; k++) { const a = s * W + k, b = a + W; I[i++] = a; I[i++] = a + 1; I[i++] = b; I[i++] = a + 1; I[i++] = b + 1; I[i++] = b; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(new THREE.BufferAttribute(I, 1)); const pot = new THREE.Mesh(geo, mat(POT_V, POT_F, {}, { side: THREE.DoubleSide })); pot.frustumCulled = false; scene.add(pot);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), mat(FLAT_V, WALL_F)); wall.position.z = -28; scene.add(wall);
  const lathe = (pts, kind) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 128), mat(FLAT_V, BASE_F, { uKind: v(kind) }, { side: THREE.DoubleSide })); m.frustumCulled = false; scene.add(m); return m; };
  const wheel = lathe([[9.4, -1.5], [9.85, -1.4], [10, -1.1], [10, -.35], [9.9, -.1], [9.65, 0], [9.6, 0], [.001, 0]].reverse(), 0), tray = lathe([[.001, -3.3], [13.0, -3.3], [14.2, -3.05], [14.9, -2.3], [15.5, -1.1], [15.7, -.72], [16.05, -.62], [16.35, -.74], [16.4, -1.0]], 1), table = new THREE.Mesh(new THREE.PlaneGeometry(400, 90).rotateX(-Math.PI / 2), mat(FLAT_V, BASE_F, { uKind: v(2) })); table.position.set(0, -4, 17); scene.add(table);
  const pg = new THREE.CylinderGeometry(1, 1, 1, 14, 40, true), pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) pp.setXYZ(i, Math.atan2(pp.getZ(i), pp.getX(i)), .5 - pp.getY(i), 0); const pour = new THREE.Mesh(pg, mat(POUR_V, POUR_F, {}, { side: THREE.DoubleSide })); pour.frustumCulled = false; pour.visible = false; scene.add(pour);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat('out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', DOOR_F, {}, { transparent: true, depthTest: false, depthWrite: false })); door.frustumCulled = false; door.renderOrder = 9; door.visible = false; scene.add(door);

  const view = { w: 1, h: 1, low: 0, frame: 21, look: 4.6, up: .5 }, A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Vector3();
  const at = (sx, sy, z, out) => { out.set(sx, sy, .5).unproject(cam).sub(cam.position); const k = (z - cam.position.z) / out.z; return out.multiplyScalar(k).add(cam.position); };
  // How much of the world to show: the pot stays big, the tray stays in the picture.
  const want = (H, W, asp, room) => { const tall = asp < .8; return { frame: tall ? Math.max(20, H * 1.5 + 3.5, W * 1.28 / asp * room, 13.6 / asp * room) / room : Math.max(18.5, H * 1.62 + 2.5, W * 1.1 / asp), look: H * .5 }; };
  function lens(aspect) { const el = .24, d = view.frame / 2 / Math.tan(cam.fov * Math.PI / 360); cam.aspect = aspect; const y = view.look + view.frame * (.5 - view.up); cam.position.set(0, y + Math.sin(el) * d, Math.cos(el) * d); cam.lookAt(0, y, 0); cam.near = d * .3; cam.far = d + 120; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  function put(aspect, wordTop) { at(-1, 0, -28, A); at(1, 0, -28, B); const w = (B.x - A.x), sideM = .035, ww = w * (1 - sideM * 2); at(0, wordTop, -28, Q); const top = Q.y; at(0, wordTop - 1, -28, Q); const half = top - Q.y, hh = Math.min(half * (aspect < .8 ? .86 : .88), Math.max(half * (aspect < .8 ? .62 : .5), ww * word.tall * 1.25)); U.uRect.value.set(A.x + w * sideM, top - hh, ww, hh); }
  return {
    renderer, cam, view, word, U,
    size(w, h, dpr) { view.w = w; view.h = h; const k = Math.min(dpr, Math.sqrt(maxPixels / (w * h))) * Math.pow(.8, view.low); view.k = k; renderer.setPixelRatio(k); renderer.setSize(w, h, false); this.wake = true; },
    slower() { if (view.low < 3) { view.low++; this.size(view.w, view.h, view.k); } },
    frameFor(H, W, up, k, room = 1) { const g = want(H, W, view.w / view.h, room); view.frame += (g.frame - view.frame) * k; view.look += (g.look - view.look) * k; view.up = up; lens(view.w / view.h); },
    glaze(name) { const g = GLAZES[name]; U.uGlaze.value.fromArray(g[0]); U.uGlazeDeep.value.fromArray(g[1]); U.uGlazeThin.value.fromArray(g[2]); U.uRaw.value.fromArray(g[3]); },
    // Where a pointer meets the clay: walk along its line until it is inside the wall.
    pick(x, y, slack = 0) { return this.meet(x, y, 0) || (slack ? this.meet(x, y, slack) : null); },
    meet(x, y, slack) { A.set(x / view.w * 2 - 1, 1 - y / view.h * 2, .5).unproject(cam).sub(cam.position).normalize(); const s = U.uScale.value, r = clay.r, Y = clay.y, H = Y[ROWS - 1]; let last = null; for (let t = cam.position.length() - 30; t < cam.position.length() + 30; t += .12) { B.copy(cam.position).addScaledVector(A, t).multiplyScalar(1 / s); if (B.y < -.2 - slack || B.y > H + .3 + slack) { continue; } let j = 0; while (j < ROWS - 1 && Y[j] < B.y) j++; const R = Math.hypot(B.x, B.z), W = r[j] + clay.t[j] / 2; if (last && last.over && B.y < H && R < W) return { row: ROWS - 1, x: B.x, y: B.y, z: B.z, mouth: R < r[ROWS - 1] * .8, angle: Math.atan2(-B.z, B.x) }; if (R < W + slack) { if (B.y >= H - .05 && R < W) { last = { over: 1 }; continue; } return { row: j, x: B.x, y: B.y, z: B.z, mouth: false, angle: Math.atan2(-B.z, B.x) }; } } return null; },
    perPixel() { return view.frame / view.h; },
    draw(o) {
      clay.fill(); clay.profile(prof, TOP); if (clay.skinDirty) { clay.paint(); tSkin.needsUpdate = true; clay.skinDirty = false; } if (clay.dented) { tDent.needsUpdate = true; clay.dented = false; } tPos.needsUpdate = tProf.needsUpdate = true;
      const tall = clay.y[ROWS - 1]; let hi = tall; if (clay.fallen) { hi = 0; for (let i = 1; i < clay.pos.length; i += 4) hi = Math.max(hi, clay.pos[i]); } U.uTallRaw.value = clay.fallen ? hi : tall; U.uTall.value = hi * U.uScale.value; U.uTurn.value = clay.turn % (Math.PI * 2); U.uWob.value = clay.wob; U.uFloor.value = clay.floor; U.uFallen.value = clay.fallen ? 1 : 0; U.uFoot.value = clay.r[0]; U.uDropR.value = clay.r[0] + clay.t[0] / 2;
      U.uAspect.value = view.w / view.h; door.visible = U.uDoor.value > 0; pour.visible = U.uOn.value > .01; word.draw(); put(view.w / view.h, o.wordTop); renderer.render(scene, cam);
    },
    dispose() { geo.dispose(); pg.dispose(); for (const m of [pot, wall, wheel, tray, table, pour, door]) { m.geometry.dispose(); m.material.dispose(); } for (const t of [tPos, tDent, tSkin, tProf, word.tex]) t.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
