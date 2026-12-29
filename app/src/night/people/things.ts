// What people carry: a phone, and bags with their two handles. Small solid shapes in the same 28 bytes a point as the people,
// each hung on a bone of its own, so it is placed by whoever holds it (folk.ts).
import type { Mover } from './move';
const { abs, cos, sin, sqrt, hypot, max, min } = Math;
type V = [number, number, number];
export interface Solid { v: Uint8Array; i: Uint16Array }
/** the two bones past the skeleton: what hangs from a hand, and the phone in one */
export const HUNG = 0, HELD = 56, /** a second thing in the other hand: the spoon */ ALSO = 59;

/** one flat piece: its corners, and if it is a piece of something round, the colour and the way out at each of them */
interface Face { p: V[]; c: V; kind?: number; ao?: number; cs?: V[]; ns?: V[]; /** a corner that goes with another bone than the rest */ bs?: number[] }
function solid(bone: number, faces: Face[]): Solid {
  const n = faces.reduce((a, f) => a + f.p.length, 0), buf = new ArrayBuffer(n * 28), d = new DataView(buf), I: number[] = []; let k = 0;
  for (const f of faces) {
    const [a, b, c] = f.p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(m[0], m[1], m[2]) || 1, at = k;
    for (let e = 0; e < f.p.length; e++) { const p = f.p[e], c = f.cs?.[e] ?? f.c, o = k++ * 28; for (let q = 0; q < 3; q++) { d.setInt16(o + q * 2, p[q] / 2.2 * 32767, true); d.setInt8(o + 8 + q, (f.ns ? f.ns[e][q] : m[q] / l) * 127); d.setUint8(o + 16 + q, 255 * sqrt(c[q])); } d.setInt16(o + 6, 32000 * (f.ao ?? 1), true); d.setInt8(o + 11, f.kind ?? 3); d.setUint8(o + 20, f.bs?.[e] ?? bone); d.setUint8(o + 24, 255); }
    for (let q = 2; q < f.p.length; q++) I.push(at, at + q - 1, at + q);
  }
  return { v: new Uint8Array(buf), i: new Uint16Array(I) };
}
/** x across the palm, y along the fingers, z out of the palm: the lit side */
export function phone(): Solid {
  const x = 0.036, y = 0.075, z = 0.0045, dark: V = [0.012, 0.012, 0.015], P = (a: number, b: number, c: number): V => [a * x, b * y, c * z], q = (p: V[]) => ({ p, c: dark });
  const lit = (y0: number, y1: number, x0: number, x1: number, c: V) => ({ p: [[x0 * x, y0 * y, z * 1.12], [x1 * x, y0 * y, z * 1.12], [x1 * x, y1 * y, z * 1.12], [x0 * x, y1 * y, z * 1.12]] as V[], c, kind: 10 });
  return solid(HELD, [q([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)]), q([P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)]), q([P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1)]), q([P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)]), q([P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)]), q([P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)]),
    lit(-0.92, -0.62, -0.88, 0.88, [0.30, 0.42, 0.62]), lit(-0.62, 0.20, -0.88, 0.88, [0.52, 0.66, 0.86]), lit(0.20, 0.72, -0.88, 0.88, [0.36, 0.50, 0.74]), lit(0.72, 0.93, -0.88, 0.88, [0.62, 0.74, 0.92])]);
}
/** round things, turned: each step is [radius, height, colour, how much light gets in]. Open at the top unless the last radius is 0 */
type Turn = [number, number, V, number?];
const turned = (steps: Turn[], n: number, kind = 3) => { const F: { p: V[]; c: V; ao?: number; kind?: number }[] = [], at = (r: number, z: number, i: number): V => [r * cos(i / n * Math.PI * 2), r * sin(i / n * Math.PI * 2), z]; for (let k = 0; k + 1 < steps.length; k++) { const [a, y, , ] = steps[k], [b, z, c, ao] = steps[k + 1]; for (let i = 0; i < n; i++) { const p = a < 1e-6 ? [at(0, y, 0), at(b, z, i + 1), at(b, z, i)] : b < 1e-6 ? [at(a, y, i), at(a, y, i + 1), at(0, z, 0)] : [at(a, y, i), at(a, y, i + 1), at(b, z, i + 1), at(b, z, i)]; F.push({ p, c, ao: ao ?? 1, kind }); } } return F; };
/** a tall glass, 0.120 high, origin half way up, round to the eye when somebody holds it out to you: the colour runs from the bottom of the drink to the top of it, and ice shows through the side as paler patches */
function tumbler(stack: [number, V][], top: V, ice: number, /** how high its rim stands over the middle of the usual glass */ H = 0.060, /** beer has a light of its own: up to this height, and its foam */ glow = -1): Solid {
  const n = 28, rim: V = [0.50, 0.54, 0.56], R = (z: number) => 0.0270 + (z + 0.060) * 0.0417, F: Face[] = [], up: V = [0, 0, 1], level = stack[stack.length - 1][0];
  const rings: [number, number, V][] = [[R(-0.060), -0.060, rim], [R(-0.053), -0.053, rim]]; for (const [z, c] of stack) rings.push([R(z), z, c]); rings.push([R(level + 0.001), level + 0.001, rim], [R(H), H, rim]);
  const at = (r: number, z: number, i: number): V => [r * cos(i / n * Math.PI * 2), r * sin(i / n * Math.PI * 2), z], out = (i: number, g = 1): V => [g * cos(i / n * Math.PI * 2), g * sin(i / n * Math.PI * 2), 0], wave = (x: number) => { const q = sin(x * 91.7) * 43758.5; return q - Math.floor(q); };
  // the light of the street stands in the side of it as one long streak; the ice in it is lumps, not rings
  const tone = (c: V, z: number, i: number): V => { const a = i % n, s = (a === 20 || a === 21 ? 0.16 : a === 5 ? 0.07 : 0) * (glow > 0 ? 0.35 : 1), lump = z > -0.05 && z < level ? ice * max(0, wave(Math.floor(a / 3) + Math.floor((z + 0.06) / 0.018) * 13) - 0.45) : 0; return c.map((v, q) => min(1, v + (top[q] * 0.9 - v) * lump + s)) as V; };
  for (let k = 0; k + 1 < rings.length; k++) { const [a, y, c] = rings[k], [b, z, e] = rings[k + 1]; for (let i = 0; i < n; i++) F.push({ p: [at(a, y, i), at(a, y, i + 1), at(b, z, i + 1), at(b, z, i)], c, kind: y > -0.052 && z < glow ? 10 : undefined, cs: [tone(c, y, i), tone(c, y, i + 1), tone(e, z, i + 1), tone(e, z, i)], ns: [out(i), out(i + 1), out(i + 1), out(i)] }); }
  for (let i = 0; i < n; i++) { const r = R(H), w = r - 0.0018, f = R(level) - 0.0018; F.push({ p: [at(0, -0.060, 0), at(R(-0.060), -0.060, i + 1), at(R(-0.060), -0.060, i)], c: rim, ao: 0.6 }, { p: [at(r, H, i), at(r, H, i + 1), at(w, H, i + 1), at(w, H, i)], c: [0.80, 0.84, 0.86], ns: [up, up, up, up] }, { p: [at(w, H, i), at(w, H, i + 1), at(f, level, i + 1), at(f, level, i)], c: rim, ao: 0.8, ns: [out(i, -1), out(i + 1, -1), out(i + 1, -1), out(i, -1)] }, { p: [at(f, level, i), at(f, level, i + 1), at(0, level, 0)], c: top, ao: 0.9, kind: glow > 0 ? 10 : undefined }); }
  return solid(HELD, F);
}
/** iced Thai tea: the orange, the milk on top, and ice */
export const glass = (): Solid => tumbler([[-0.050, [0.42, 0.13, 0.03]], [-0.032, [0.46, 0.15, 0.03]], [-0.014, [0.54, 0.18, 0.04]], [0.004, [0.60, 0.22, 0.05]], [0.018, [0.64, 0.26, 0.07]], [0.028, [0.74, 0.44, 0.22]], [0.040, [0.80, 0.58, 0.38]]], [0.86, 0.62, 0.40], 0.75);
/** the beer of the two at your table, without its glass: that is one of the club's own, which it draws wherever their hands take it (rooms/club.ts beerGlass, club.gl.ts). The bottom goes with the glass, the top with a bone of its own, so it can be filled, drunk from and tilted: see fill() */
const FOOT = -0.060, LOW = -0.040, RIM = 0.088, WIDE = 0.03, HEAD_ = 0.01, side = (z: number) => 0.0270 + (z - FOOT) * 0.0417 - 0.0022;
export function beer(): Solid {
  const n = 28, F: Face[] = [], up: V = [0, 0, 1], at = (r: number, z: number, i: number): V => [r * cos(i / n * Math.PI * 2), r * sin(i / n * Math.PI * 2), z], out = (i: number): V => [cos(i / n * Math.PI * 2), sin(i / n * Math.PI * 2), 0];
  const deep: V = [0.125, 0.055, 0.006], gold: V = [0.180, 0.086, 0.010], foam: V = [0.250, 0.172, 0.062], pale: V = [0.330, 0.245, 0.100];
  for (let i = 0; i < n; i++) {
    const ring = (r0: number, z0: number, r1: number, z1: number): V[] => [at(r0, z0, i), at(r0, z0, i + 1), at(r1, z1, i + 1), at(r1, z1, i)], ns = [out(i), out(i + 1), out(i + 1), out(i)];
    F.push({ p: ring(side(LOW), LOW, WIDE, 0), c: gold, cs: [deep, deep, gold, gold], ns, kind: 10, bs: [HELD, HELD, ALSO, ALSO] }, { p: ring(WIDE, 0, WIDE * 1.004, HEAD_), c: foam, cs: [foam, foam, pale, pale], ns, kind: 10, bs: [ALSO, ALSO, ALSO, ALSO] }, { p: [at(WIDE * 1.004, HEAD_, i), at(WIDE * 1.004, HEAD_, i + 1), at(0, HEAD_, 0)], c: pale, ns: [up, up, up], kind: 10, bs: [ALSO, ALSO, ALSO] });
  }
  return solid(HELD, F);
}
/** the top of the beer in a glass that is at `at` (three rows, z out of its mouth): `full` 0..1 to a finger under the rim, `foam` metres of it. It stays level however the glass is held */
export function fill(at: ArrayLike<number>, full: number, foam: number, D: Float32Array, o: number) {
  const z = LOW + (RIM - 0.018 - LOW) * max(0, min(1, full)), r = side(z), s = r / WIDE * min(1, full / 0.02), up = max(0.3, at[10]); let a = -at[8] / up, b = -at[9] / up; const most = min(z - LOW, RIM - 0.002 - foam - z) / r, l = hypot(a, b); if (l > most) { a *= most / l; b *= most / l; }
  for (let i = 0; i < 12; i += 4) { const x = at[i], y = at[i + 1], w = at[i + 2]; D[o + i] = s * (x + a * w); D[o + i + 1] = s * (y + b * w); D[o + i + 2] = w * max(0.02, foam / HEAD_); D[o + i + 3] = at[i + 3] + w * z; }
}
/** coffee, with no ice in it: dark at the bottom, milk stirred in, a pale top */
export const coffee = (): Solid => tumbler([[-0.050, [0.075, 0.030, 0.014]], [-0.030, [0.10, 0.042, 0.020]], [-0.008, [0.155, 0.070, 0.034]], [0.012, [0.215, 0.105, 0.052]], [0.026, [0.30, 0.165, 0.090]], [0.034, [0.52, 0.36, 0.23]], [0.040, [0.62, 0.46, 0.31]]], [0.60, 0.43, 0.28], 0);
/** a noodle bowl: origin under its foot. White, a blue line round it, broth inside with something green on it */
export function bowl(): Solid {
  const w: V = [0.74, 0.73, 0.70], blue: V = [0.07, 0.15, 0.42], soup: V = [0.44, 0.22, 0.07], leaf: V = [0.13, 0.34, 0.09], F = turned([[0, 0, w], [0.030, 0, w, 0.5], [0.031, 0.008, w, 0.7], [0.047, 0.020, w, 0.85], [0.058, 0.036, w], [0.0605, 0.041, blue], [0.0640, 0.055, w], [0.0615, 0.055, w], [0.0570, 0.043, w, 0.75], [0, 0.043, soup, 0.85]], 14);
  for (const [x, y, a] of [[0.018, 0.012, 0.4], [-0.022, 0.016, 1.7], [0.004, -0.026, 2.6], [-0.014, -0.012, 0.9]]) { const c = cos(a) * 0.012, q = sin(a) * 0.012; F.push({ p: [[x - c, y - q, 0.0445], [x + q * 0.4, y - c * 0.4, 0.0445], [x + c, y + q, 0.0445], [x - q * 0.4, y + c * 0.4, 0.0445]], c: leaf, ao: 1, kind: 3 }); } return solid(HELD, F);
}
/** the short steel soup spoon: origin where it is pinched, y towards its bowl */
export function spoon(): Solid {
  const st: V = [0.93, 0.94, 0.96], dark: V = [0.66, 0.68, 0.71], F: { p: V[]; c: V; ao?: number }[] = [], L: [number, number, number, number][] = [[-0.050, 0.0045, 0.004, 0], [0, 0.0035, 0.001, 0], [0.050, 0.0040, -0.003, 0], [0.060, 0.0120, -0.004, 0.004], [0.074, 0.0185, -0.004, 0.009], [0.088, 0.0165, -0.004, 0.008], [0.100, 0.0050, -0.004, 0.001]];
  for (let i = 0; i + 1 < L.length; i++) { const [a, wa, za, da] = L[i], [b, wb, zb, db] = L[i + 1]; for (const g of [-1, 1]) { const q: V[] = [[0, a, za - da], [g * wa, a, za], [g * wb, b, zb], [0, b, zb - db]], up = g > 0 ? q : [...q].reverse(); F.push({ p: up, c: da + db > 0 ? dark : st, ao: 1 }); F.push({ p: [...up].reverse().map(([x, y, z]) => [x, y, z - 0.0012] as V), c: st, ao: 0.8 }); } }
  return solid(ALSO, F);
}
/** hangs from its own middle: 0 is where the fingers close on the handles. `soft` is a thin plastic one, the other is paper */
export function sack(c: V, band: V, soft: boolean): Solid {
  const w = soft ? 0.125 : 0.135, t = soft ? 0.050 : 0.055, top = soft ? -0.135 : -0.115, low = top - (soft ? 0.27 : 0.30), F: { p: V[]; c: V; ao?: number }[] = [], S = soft ? 10 : 4;
  // the outline seen from above, and how it fills towards the bottom
  const ring = (z: number, gx: number, gy: number): V[] => soft ? Array.from({ length: S }, (_, i) => { const a = i / S * Math.PI * 2, x = Math.sign(cos(a)) * abs(cos(a)) ** 0.7, y = Math.sign(sin(a)) * abs(sin(a)) ** 0.7; return [y * t * gx, x * w * gy, z + (i % 2 ? 0.004 : -0.003)] as V; }) : [[t * gx, -w * gy, z], [t * gx, w * gy, z], [-t * gx, w * gy, z], [-t * gx, -w * gy, z]] as V[];
  const L = soft ? [ring(top, 0.42, 0.84), ring(top - 0.05, 0.72, 0.92), ring(top - 0.13, 1.0, 1.0), ring(low + 0.045, 1.16, 1.04), ring(low + 0.008, 0.92, 0.90)] : [ring(top, 0.86, 1), ring(top - 0.11, 0.96, 1), ring(top - 0.19, 1, 1), ring(low, 1, 1)];
  for (let r = 0; r + 1 < L.length; r++) for (let i = 0; i < S; i++) { const j = (i + 1) % S, col = r === (soft ? 2 : 1) ? band : c; F.push({ p: [L[r][i], L[r + 1][i], L[r + 1][j], L[r][j]], c: col, ao: 1 - 0.08 * r }); }
  F.push({ p: [...L[L.length - 1]], c, ao: 0.5 }); F.push({ p: [...L[1]].reverse(), c: [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3], ao: 0.3 });
  // two handles, one each side: both run up to the fingers, with the night showing between them
  const hw = soft ? 0.013 : 0.004, foot = w * (soft ? 0.66 : 0.46);
  for (const s of [-1, 1]) { const x = s * t * (soft ? 0.36 : 0.86), pts: V[] = soft ? [[x, -foot, top + 0.004], [x * 0.7, -foot * 0.72, top * 0.62], [x * 0.25, -0.022, -0.012], [x * 0.2, 0, 0.004], [x * 0.25, 0.022, -0.012], [x * 0.7, foot * 0.72, top * 0.62], [x, foot, top + 0.004]] : [[x, -foot, top - 0.01], [x * 0.75, -foot * 0.92, top * 0.55], [x * 0.3, -foot * 0.45, -0.010], [x * 0.2, 0, 0.004], [x * 0.3, foot * 0.45, -0.010], [x * 0.75, foot * 0.92, top * 0.55], [x, foot, top - 0.01]];
    for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dy, dz) || 1, wa = hw * (soft ? 0.55 + 0.75 * min(1, abs(a[2]) / 0.12) : 1), wb = hw * (soft ? 0.55 + 0.75 * min(1, abs(b[2]) / 0.12) : 1), ny = -dz / l, nz = dy / l; const q: V[] = [[a[0], a[1] - ny * wa, a[2] - nz * wa], [b[0], b[1] - ny * wb, b[2] - nz * wb], [b[0], b[1] + ny * wb, b[2] + nz * wb], [a[0], a[1] + ny * wa, a[2] + nz * wa]]; F.push({ p: q, c, ao: 0.9 }); }
  }
  return solid(HUNG, F);
}
export const SACKS: [V, V, boolean][] = [[[0.62, 0.62, 0.60], [0.55, 0.05, 0.05], true], [[0.40, 0.27, 0.15], [0.40, 0.27, 0.15], false], [[0.05, 0.05, 0.055], [0.60, 0.42, 0.12], false], [[0.60, 0.30, 0.38], [0.60, 0.30, 0.38], true]];

/** where the phone lies in hand `s`, from that hand's own bone (12 numbers, 3 rows) */
export function inHand(m: Mover, s: number, bone: Float32Array, at: number, out: Float32Array, o: number) {
  const r = m.rig, h = r.at[s ? 27 : 8], e = s ? 31 : 12, n = r.arm[s].n; let d = [r.off[e * 3], r.off[e * 3 + 1], r.off[e * 3 + 2]]; const l = hypot(d[0], d[1], d[2]), g = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]); d = d.map((v, i) => v - g * n[i]); const k = hypot(d[0], d[1], d[2]) || 1; d = d.map((v) => v / k);
  const x = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], up = 0.030 * m.rig.tall / 1.7, H = h * 3, c = [0, 1, 2].map((i) => r.head[H + i] + d[i] * l * 1.12 + n[i] * up), R = [x, d, n];
  for (let row = 0; row < 3; row++) { const b = at + h * 12 + row * 4; for (let q = 0; q < 3; q++) out[o + row * 4 + q] = bone[b] * R[q][0] + bone[b + 1] * R[q][1] + bone[b + 2] * R[q][2]; out[o + row * 4 + 3] = bone[b] * c[0] + bone[b + 1] * c[1] + bone[b + 2] * c[2] + bone[b + 3]; }
}
/** hanging at p, leaning forward and to their left */
export function hangs(p: ArrayLike<number>, fwd: number, left: number, out: Float32Array, o: number) {
  const cf = cos(fwd), sf = sin(fwd), cl = cos(left), sl = sin(left); // straight down goes to (sin left, -sin fwd, -cos)
  out[o] = cl; out[o + 1] = 0; out[o + 2] = -sl; out[o + 3] = p[0]; out[o + 4] = sf * sl; out[o + 5] = cf; out[o + 6] = sf * cl; out[o + 7] = p[1]; out[o + 8] = cf * sl; out[o + 9] = -sf; out[o + 10] = cl * cf; out[o + 11] = p[2];
}
export const settleTo = (v: number, to: number, dt: number) => v + (to - v) * min(1, max(0, dt) * 5);
