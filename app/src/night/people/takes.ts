// Movement taken from a clip instead of worked out, for the people you sit with. pipeline/people/take.py writes the files.
//
//   load(base)         fetch every file in FILES once (offline: they are kept with the rest of packs/people). Until one is there, that part is still.
//   sample(k, t, out)  the CHANNELS of clip k at t seconds, as body.ts wants them, a smooth line through 30 a second; a loop meets itself in place and speed.
//   under(m, c)        lays the clips that run all evening (breathing, talking) under whatever else the body does. Trunk, neck, head and
//                      shoulders only: the seat, the feet and the hands stay where the solver puts them.
//   whole(k, t, r, q)  the clip on a whole skeleton with no solver, in pose() form: to check a clip against where it came from, and for walks.
//
// WHERE THE NUMBERS COME FROM. Drinking, laughing, talking and listening are recordings of real people: the Carnegie Mellon motion
// capture library (mocap.cs.cmu.edu, made with funding from NSF EIA-0196217), free for research and commercial use, in Bruce Hahne's
// .bvh copy. Björn drinks and laughs as its person 13 does, Kaew as its person 14; persons 18 and 19 talk and listen. They stood, and
// drank from a bottle or a can, so the seat, the way to the glass and what the glass touches are ours. Their fingers were not recorded.
// `sit` is one breath from Quaternius' library (CC0), made by hand. The rest are averages measured on real people, and say whose.
import { C, CH, NAMES, type Rig } from './body';
import type { Mover } from './move';
const { sin, cos, min, max, sqrt, atan2, floor, asin, PI, exp } = Math, clamp = (v: number, a: number, b: number) => min(b, max(a, v));

// ---- the files ----
export const FILES = ['sit', 'sip_m', 'sip_f', 'laugh_m', 'laugh_f', 'tell', 'hear'] as const;
export type Name = (typeof FILES)[number] | (string & {});
/** the bones in a file, parents first */
const BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'], NB = BONES.length;
/** what sample() gives: trunk (pelvis yaw pitch list, chest yaw pitch list, round, head yaw pitch list, neck, each collarbone up and forward), then for each arm where the upper arm, the forearm, the fingers and the thumb side point, in the chest's space */
export const LIVE = 15, TRACK = LIVE + 24, HZ = 30;
const INTO = [C.pw, C.pp, C.pl, C.cw, C.cp, C.cl, C.round, C.hw, C.hp, C.hl, C.neck, C.clav, C.clav + 1, C.clav + 2, C.clav + 3];
export interface Take { n: number; loop: boolean; /** seconds */ long: number; /** hip joint to ankle of whoever moved, metres */ leg: number; /** every bone's turn, every frame, and the hips' travel in legs */ q: Float32Array; p: Float32Array; c: Float32Array; /** the middle of each channel over the clip */ mean: Float32Array; /** a stride: how long it was, in legs, and how many legs a second they went */ walk?: readonly [number, number] }
/** from the recordings, 16_15, 12_01 and 07_01 */
const STRIDE: Record<string, readonly [number, number]> = { stroll_a: [1.5, 1.32], stroll_b: [1.47, 1.17], stroll_c: [1.79, 1.65] };
const kept = new Map<string, Take>();
export const take = (k: Name) => kept.get(k) ?? null;
export function keep(k: Name, raw: ArrayBuffer) { const t = unpack(raw); if (k === 'tell' || k === 'hear') still(t); else if (/^(sip|laugh)/.test(k)) seated(t); t.walk = STRIDE[k]; kept.set(k, t); }
/** standing people turn round on their feet, somebody on a bench only against their own hips */
function seated(t: Take) { const c = t.c, near = (v: number) => atan2(sin(v), cos(v)); for (let o = 0; o < c.length; o += TRACK) { c[o + 3] = near(c[o + 3] - c[o]); c[o + 7] = near(c[o + 7] - c[o]); c[o] = 0; } }
/** two people standing in a room turn on their feet and look about. Somebody on a bench does neither, and where they look is ours to say: what is kept of the trunk and head is what they do against their own hips, quicker than about two and a half seconds */
function still(t: Take) {
  const n = t.n - 1, c = t.c; for (let f = 0; f <= n; f++) { const o = f * TRACK; for (let j = 0; j < 3; j++) { c[o + 3 + j] -= c[o + j]; c[o + 7 + j] -= c[o + j]; c[o + j] = 0; } }
  const half = min(HZ * 1.25, (n - 1) / 2) | 0; for (let j = 3; j < 11; j++) { if (j === 6) continue; const v = Array.from({ length: n }, (_, f) => c[f * TRACK + j]); for (let f = 0; f <= n; f++) { let s = 0, w = 0; for (let d = -half; d <= half; d++) { const u = 1 + cos((PI * d) / (half + 1)); s += u * v[(f + d + n) % n]; w += u; } c[f * TRACK + j] = v[f % n] - s / w; } t.mean[j] = 0; } t.mean[0] = t.mean[1] = t.mean[2] = 0;
}
let asked: Promise<void> | null = null, home = '';
export function load(base: string): Promise<void> { home = base; return (asked ??= Promise.all(FILES.map(async (k) => { if (kept.has(k)) return; const r = await fetch(`${base}takes/${k}.bin`); if (r.ok) keep(k, await r.arrayBuffer()); })).then(() => {}, () => { asked = null; })); }

/** a smooth line through uneven keys: the same sums as between() in take.py */
function fill(key: Uint16Array, v: Float32Array, w: number, n: number, out: Float32Array, o: number, step: number) {
  const m = key.length; if (m === 1) { for (let f = 0; f < n; f++) for (let j = 0; j < w; j++) out[o + f * step + j] = v[j]; return; }
  const d = (i: number, j: number) => (v[(i + 1) * w + j] - v[i * w + j]) / (key[i + 1] - key[i]), s = (i: number, j: number) => { if (!i) return d(0, j); if (i === m - 1) return d(m - 2, j); const a = key[i] - key[i - 1], b = key[i + 1] - key[i]; return (d(i - 1, j) * b + d(i, j) * a) / (a + b); };
  for (let i = 0; i < m - 1; i++) { const h = key[i + 1] - key[i]; for (let f = key[i]; f <= key[i + 1]; f++) { const u = (f - key[i]) / h, u2 = u * u, u3 = u2 * u; for (let j = 0; j < w; j++) out[o + f * step + j] = v[i * w + j] * (2 * u3 - 3 * u2 + 1) + s(i, j) * h * (u3 - 2 * u2 + u) + v[(i + 1) * w + j] * (3 * u2 - 2 * u3) + s(i + 1, j) * h * (u3 - u2); } }
}
export function unpack(raw: ArrayBuffer): Take {
  const D = new DataView(raw); if (D.getUint32(0, false) !== 0x50544b31) throw new Error('not a take'); const n = D.getUint16(4, true), loop = !!D.getUint8(6), nb = D.getUint8(7), leg = D.getFloat32(8, true); if (nb !== NB) throw new Error('a take with other bones'); const q = new Float32Array(n * NB * 4), p = new Float32Array(n * 3); let at = 12; const keys = () => { const m = D.getUint16(at, true), k = new Uint16Array(m); at += 2; for (let i = 0; i < m; i++, at += 2) k[i] = D.getUint16(at, true); return k; };
  for (let b = 0; b < NB; b++) {
    const k = keys(), v = new Float32Array(k.length * 4); for (let i = 0; i < k.length; i++, at += 6) { const e = [0, 2, 4].map((j) => D.getInt16(at + j, true)), big = (e[0] & 1) | ((e[1] & 1) << 1), t = e.map((x) => x / (32767 * 0.999 * Math.SQRT2)), w = sqrt(max(0, 1 - t[0] * t[0] - t[1] * t[1] - t[2] * t[2])); let g = 0; for (let j = 0; j < 4; j++) v[i * 4 + j] = j === big ? w : t[g++]; if (i && v[i * 4] * v[i * 4 - 4] + v[i * 4 + 1] * v[i * 4 - 3] + v[i * 4 + 2] * v[i * 4 - 2] + v[i * 4 + 3] * v[i * 4 - 1] < 0) for (let j = 0; j < 4; j++) v[i * 4 + j] *= -1; }
    fill(k, v, 4, n, q, b * 4, NB * 4); for (let f = 0; f < n; f++) { const o = (f * NB + b) * 4, l = 1 / Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]); for (let j = 0; j < 4; j++) q[o + j] *= l; }
  }
  { const k = keys(), v = new Float32Array(k.length * 3); for (let i = 0; i < v.length; i++, at += 2) v[i] = D.getInt16(at, true) / 8000; fill(k, v, 3, n, p, 0, 3); }
  const c = new Float32Array(n * TRACK), mean = new Float32Array(TRACK); for (let f = 0; f < n; f++) channels(q, f * NB * 4, c, f * TRACK); const m = loop ? n - 1 : n; for (let j = 0; j < TRACK; j++) { for (let f = 0; f < m; f++) mean[j] += c[f * TRACK + j] / m; }
  return { n, loop, long: (n - 1) / HZ, leg, q, p, c, mean };
}

// ---- turns to channels, once, as a file comes in ----
type Q4 = [number, number, number, number];
const times = (a: Q4, b: Q4): Q4 => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], undo = (a: Q4): Q4 => [-a[0], -a[1], -a[2], a[3]], by = (q: Q4, v: number[]) => { const [a, b, c, w] = q, x = 2 * (b * v[2] - c * v[1]), y = 2 * (c * v[0] - a * v[2]), z = 2 * (a * v[1] - b * v[0]); return [v[0] + w * x + b * z - c * y, v[1] + w * y + c * x - a * z, v[2] + w * z + a * y - b * x]; };
/** yaw, pitch and list of a turn, the way euler() in body.ts makes one of them */
const angles = (q: Q4) => { const x = by(q, [1, 0, 0]), y = by(q, [0, 1, 0]), z = by(q, [0, 0, 1]); return [atan2(-y[0], y[1]), asin(clamp(y[2], -1, 1)), atan2(-x[2], z[2])]; }, halfway = (a: Q4, b: Q4, t: number): Q4 => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t, o = a.map((v, i) => v * (1 - t) + b[i] * s), l = Math.hypot(...o); return o.map((v) => v / l) as Q4; };
function channels(q: Float32Array, o: number, c: Float32Array, at: number) {
  const g = (b: number): Q4 => [q[o + b * 4], q[o + b * 4 + 1], q[o + b * 4 + 2], q[o + b * 4 + 3]], pel = g(0), chest = g(3), head = g(5), own = undo(chest); c.set(angles(pel), at); c.set(angles(chest), at + 3);
  c[at + 6] = -angles(times(undo(halfway(pel, chest, 0.3)), g(1)))[1] / 0.6; c.set(angles(head), at + 7); c[at + 10] = angles(times(undo(halfway(chest, head, 0.45)), g(4)))[1];
  for (let s = 0; s < 2; s++) { const b = 6 + s * 4, h = s ? 1 : -1, x = [-h, 0, 0], a = angles(times(own, g(b))); c[at + 11 + s * 2] = h * a[2]; c[at + 12 + s * 2] = h * a[0]; const w = at + LIVE + s * 12; c.set(by(own, by(g(b + 1), x)), w); c.set(by(own, by(g(b + 2), x)), w + 3); c.set(by(own, by(g(b + 3), x)), w + 6); c.set(by(own, by(g(b + 3), [0, -1, 0])), w + 9); }
}

/** the channels at t seconds, `from` .. `to` of them */
export function sample(k: Take, t: number, out: Float32Array, from = 0, to = TRACK) {
  const m = k.n - 1; let f = t * HZ; f = k.loop ? f - m * floor(f / m) : clamp(f, 0, m); const i = min(m - 1, floor(f)), u = f - i, a = i ? i - 1 : k.loop ? m - 1 : 0, d = i + 2 <= m ? i + 2 : k.loop ? 1 : m, u2 = u * u, u3 = u2 * u, w0 = (-u3 + 2 * u2 - u) / 2, w1 = (3 * u3 - 5 * u2 + 2) / 2, w2 = (-3 * u3 + 4 * u2 + u) / 2, w3 = (u3 - u2) / 2, c = k.c;
  for (let j = from; j < to; j++) out[j] = w0 * c[a * TRACK + j] + w1 * c[i * TRACK + j] + w2 * c[(i + 1) * TRACK + j] + w3 * c[d * TRACK + j];
}

// ---- measured on real people ----
/** Nakatake, Arakawa, Tajima, Miyazaki, Chosa, PeerJ 2023 (32 healthy adults, 100 pictures a second, seated, a glass on a table), men then women. For an empty hand going to the glass and going home again: how long it took, its top speed, m/s, and how far through it was then. A shorter or longer way takes the square root of its share of that */
export const REACH = { out: { T: [1.15, 1.03], v: [0.864, 0.811], peak: [0.308, 0.273] }, home: { T: [1.41, 1.1], v: [0.838, 0.807], peak: [0.551, 0.578] } } as const;
/** the same people: how much further forward (+) the chest is tipped than when they sat waiting, degrees: hand on the glass, and hand home */
export const LEAN = { grasp: [0.7, 1.3], home: [0.5, 0.5] } as const;
/** one move of one hand holding a drink, from the recordings: seconds, metres, top speed, how far through it was then, and how far along the way it is after each 32nd of its time, in ten-thousandths. Made by `take.py cmu` */
export interface Went { T: number; far: number; top: number; peak: number; from: string; at: number; along: number[] }
export const WENT: Record<'lift_m' | 'lift_f' | 'down_m' | 'down_f' | 'out_m' | 'out_f', Went> = {
  lift_m: { T: 1.07, far: 0.315, top: 0.57, peak: 0.37, from: '13_07', at: 3.19, along: [0, 66, 203, 423, 723, 1092, 1521, 2004, 2531, 3090, 3673, 4277, 4898, 5518, 6111, 6655, 7139, 7561, 7923, 8227, 8476, 8677, 8845, 8988, 9119, 9250, 9390, 9548, 9714, 9856, 9950, 9993, 10000] },
  lift_f: { T: 0.71, far: 0.325, top: 0.57, peak: 0.81, from: '14_37', at: 0.27, along: [0, 3, 26, 95, 234, 442, 698, 988, 1306, 1649, 2014, 2392, 2778, 3166, 3555, 3943, 4334, 4731, 5137, 5552, 5972, 6397, 6823, 7252, 7684, 8119, 8558, 8995, 9399, 9713, 9903, 9985, 10000] },
  down_m: { T: 0.59, far: 0.232, top: 0.58, peak: 0.34, from: '13_07', at: 6.35, along: [0, 19, 123, 359, 731, 1199, 1692, 2192, 2697, 3206, 3719, 4233, 4746, 5255, 5757, 6245, 6716, 7162, 7579, 7959, 8299, 8599, 8860, 9083, 9270, 9428, 9559, 9670, 9762, 9839, 9903, 9956, 10000] },
  down_f: { T: 1.07, far: 0.532, top: 0.89, peak: 0.17, from: '14_37', at: 2.63, along: [0, 13, 99, 319, 697, 1200, 1745, 2285, 2815, 3334, 3846, 4347, 4820, 5247, 5619, 5945, 6243, 6530, 6817, 7112, 7420, 7747, 8091, 8437, 8767, 9063, 9313, 9514, 9670, 9789, 9880, 9950, 10000] },
  out_m: { T: 0.83, far: 0.470, top: 1.14, peak: 0.33, from: '22_13', at: 0.04, along: [0, 57, 150, 297, 514, 806, 1174, 1613, 2114, 2662, 3238, 3823, 4401, 4964, 5506, 6024, 6511, 6958, 7360, 7718, 8038, 8331, 8603, 8851, 9071, 9261, 9424, 9563, 9683, 9786, 9874, 9946, 10000] },
  out_f: { T: 1.10, far: 0.295, top: 0.78, peak: 0.52, from: '23_13', at: 1.43, along: [0, 58, 130, 226, 345, 469, 577, 687, 828, 1006, 1214, 1460, 1779, 2206, 2752, 3412, 4156, 4926, 5675, 6373, 6998, 7527, 7948, 8274, 8530, 8749, 8974, 9211, 9442, 9651, 9813, 9923, 10000] },
};
/** seconds into sip_m and sip_f: the hand sets off, the drink is at the lips, it leaves them, it is down again */
export const SIP = [{ go: 0.21, there: 1.27, leave: 3.35, down: 3.92 }, { go: 0.26, there: 0.98, leave: 2.62, down: 3.7 }] as const;
/** the way for a hand that has a drink in it, into a table as swell() makes them */
export function went(w: Went, out: Float64Array) { const v = (i: number) => w.along[clamp(i, 0, STEPS)] / 1e4; for (let i = 0; i <= STEPS; i++) { const a = v(i) - v(i - 1), b = v(i + 1) - v(i); out[i] = v(i); out[STEPS + 1 + i] = a > 0 && b > 0 ? (2 * a * b * STEPS) / (a + b) : 0; } /* never back on itself */ }
/** and how bent the elbow is with the hand on the glass, degrees: nobody straightens an arm to get at a glass, they bring the shoulder */
export const ELBOW = [78.1, 70.5] as const;
/** Ludewig et al., JBJS 2009 (pins in the bones). From hanging to an arm at about 120 degrees the collarbone rises 11 degrees and goes 20 back, 7.5 less with the arm out in front and 7.5 more out to the side about half way; the shoulder blade turns up 45. Our one bone runs from the breastbone to the ball of the shoulder, which sits about 37 mm under the outer end of the real one, so the blade's turn lifts it too */
export const COLLAR = { rise: 11, turn: 45, back: 20, plane: 7.5, full: 120, under: 0.037 / 0.15 } as const;
const RAD = PI / 180;
/** how much higher the shoulder is held, rad, and how far forward (+), for an upper arm raised `up` rad from hanging, `front` 1 straight ahead .. 0 out to the side */
export const collarUp = (up: number) => { const h = clamp(up / RAD / COLLAR.full, 0, 1.2); return COLLAR.rise * RAD * h + COLLAR.under * (1 - cos(COLLAR.turn * RAD * h)); }, collarFore = (up: number, front: number) => { const h = clamp(up / RAD / COLLAR.full, 0, 1.2), half = max(0, sin(PI * min(1, h))); return RAD * (-COLLAR.back * h + COLLAR.plane * half * (2 * front - 1)); };

// ---- one clean move ----
/** how far along a move is, 0..1, after u of its time: one swell of speed, highest at `peak`, starting and stopping from nothing. The table is made once for a move */
export const STEPS = 32;
export function swell(peak: number, out: Float64Array) { const p = clamp(peak, 0.2, 0.7), a = p < 0.5 ? 2 : 2 * p / (1 - p), b = p < 0.5 ? 2 * (1 - p) / p : 2, v = (u: number) => u ** a * (1 - u) ** b; let s = 0, was = 0; out[0] = 0; for (let i = 1; i <= STEPS; i++) { const u = i / STEPS, mid = v(u - 0.5 / STEPS), now = v(u); s += (was + 4 * mid + now) / 6 / STEPS; was = now; out[i] = s; } for (let i = 0; i <= STEPS; i++) { out[i] /= s; out[STEPS + 1 + i] = v(i / STEPS) / s; } return v(p) / s; /* top speed against the average */ }
export function along(T: Float64Array, u: number) { if (u <= 0) return 0; if (u >= 1) return 1; const f = u * STEPS, i = min(STEPS - 1, floor(f)), x = f - i, h = 1 / STEPS, x2 = x * x, x3 = x2 * x; return T[i] * (2 * x3 - 3 * x2 + 1) + T[STEPS + 1 + i] * h * (x3 - 2 * x2 + x) + T[i + 1] * (3 * x2 - 2 * x3) + T[STEPS + 2 + i] * h * (x3 - x2); }

// ---- what a person you sit with carries about ----
/** where a hand can be: on the table or the knee; round their own glass; round the handle of the tap; their glass tilted under it; their glass against the other's; their glass at the lips; moving as they talk */
export type Spot = 'rest' | 'glass' | 'handle' | 'tap' | 'clink' | 'lips' | 'talk';
export interface Real { /** where each hand is wanted: left, right */ hands: [Spot, Spot]; /** they are the one talking */ talk?: boolean; /** something is funny */ laugh?: boolean; /** they draw the handle, once their hand is on it */ pull?: boolean; /** beer runs into their glass */ flow?: boolean; /** the tip of the spout, to their left, forward, up, metres, and which way it points away from the barrel */ under?: readonly [number, number, number, number, number] | null; /** the handle of the tap, the same way, and which way it tips; and the place where the glasses meet */ handle?: readonly [number, number, number, number, number] | null; meet?: readonly [number, number, number] | null; /** the middle of the table's top, in the ground's axes */ table?: readonly [number, number, number]; /** their own pace: 1 is the average of the people measured */ pace?: number }
export interface Hand { spot: Spot; was: Spot; /** seconds since it was sent, before it sets off, and on the way */ t: number; wait: number; T: number; /** what is left of the old place: wrist, fingers, thumb side, elbow, and how the hand is closed */ off: Float64Array; now: Float64Array; last: Float64Array; way: Float64Array; far: number; /** which way the palm faced where it was and faces where it is going, and how far along that road it is after each equal piece of its length */ nor: Float64Array; road: Float64Array; /** round something, and for how long */ grip: number }
export interface Life { ask: Real; hand: [Hand, Hand]; /** the glass is in this hand, or -1 */ has: number; chat: number; chatV: number; /** where in each clip */ t: number; tc: number; /** the handle: how far it is drawn, which way it is going, for how long, and from where */ pull: number; pulling: boolean; pullT: number; pullFrom: number; /** the trunk's own move: hips and chest forward, turn, nod, and how much of the head belongs to the glass */ T: number; /** seconds into it, less than nothing while it waits, and since it was sent */ at: number; sent: number; way: Float64Array; from: Float64Array; to: Float64Array; vel: Float64Array; now: Float64Array; last: Float64Array; /** their glass, for whoever draws the empty one: its middle from the middle of the table's top, y up and z to the front of the room, then the axis and the angle of its tilt */ glass: Float32Array; /** their glass: how full, 0..1, and how deep the foam on it, metres */ full: number; foam: number; /** seconds into the clip of their sip, or -1; how fast it goes to keep step with the hand; how much of the body it has; and how far the drink is tipped, 0..1 */ sip: number; rate: number; sipW: number; tip: number; /** a hand is doing something exact, 0..1 */ busy: number; /** where their eyes are from where they sit, along the ground's axes and up: leaning in changes which way a thing on the table is */ eye: [number, number, number]; /** seconds since it became funny, and how far that has the head tipped just now, rad */ mirth: number; funny: boolean; back: number; /** the looking about */ gy: number; gp: number; hold: number; stay: number; /** the body before the hands and shoulders are put on it, and with them the moment before */ c: Float64Array; o: Float64Array; v: Float64Array; p: Float64Array; ready: boolean }
const hand = (): Hand => ({ spot: 'rest', was: 'rest', t: 9, wait: 0, T: 1, off: new Float64Array(17), now: new Float64Array(17), last: new Float64Array(17), way: new Float64Array(STEPS * 2 + 3), far: 0, nor: new Float64Array(6), road: new Float64Array(STEPS + 3), grip: 0 });
export const life = (ask: Real, seed: number): Life => { const r = (k: number) => { const s = sin(seed * 12.9898 + k * 78.233) * 43758.5453; return s - floor(s); }; return { ask, hand: [hand(), hand()], has: -1, chat: 0, chatV: 0, t: r(1) * 40, tc: r(2) * 40, pull: 0, pulling: false, pullT: 9, pullFrom: 0, T: 1, at: 9, sent: 9, way: new Float64Array(STEPS * 2 + 3), from: new Float64Array(5), to: new Float64Array(5), vel: new Float64Array(5), now: new Float64Array(5), last: new Float64Array(5), glass: new Float32Array(7), full: 0.72, foam: 0.011, sip: -1, rate: 1, sipW: 0, tip: 0, busy: 0, eye: [0, 0, 0], mirth: 99, funny: false, back: 0, gy: 0, gp: 0, hold: 0, stay: 0.17, c: new Float64Array(CH), o: new Float64Array(CH), v: new Float64Array(CH), p: new Float64Array(CH), ready: false }; };

/** after pose() and held(): where their glass is on the table's own terms, into L.glass */
export function put(m: Mover, at: ArrayLike<number>) { const L = m.real, T = L?.ask.table; if (!L || !T) return; const c = cos(m.yaw), s = sin(m.yaw), G = L.glass, x = at[2] * c - at[6] * s, y = at[2] * s + at[6] * c, l = Math.hypot(x, y); G[0] = m.x + at[3] * c - at[7] * s - T[0]; G[1] = m.z + at[11] - T[2]; G[2] = m.y + at[3] * s + at[7] * c - T[1]; if (l < 1e-5) { G[3] = 1; G[4] = G[5] = G[6] = 0; } else { G[3] = y / l; G[4] = 0; G[5] = -x / l; G[6] = atan2(l, at[10]); } }
const OUT = new Float32Array(TRACK);
/** time goes on for the clips. Each person starts somewhere else in them and goes at their own speed, so two are never in step. One round of `sit` is one breath, and lasts as long as this person's breaths do */
export function run(m: Mover, L: Life, dt: number) { L.at += dt; L.sent += dt; { const on = !!L.ask.laugh; if (on && !L.funny) L.mirth = 0; L.funny = on; L.mirth += dt; } if (L.ask.flow) L.full = min(0.9, L.full + dt * 0.28); L.foam += ((L.full < 0.02 ? 0 : L.ask.flow ? 0.003 + 0.013 * L.full : 0.011) - L.foam) * (1 - exp(-dt * (L.ask.flow ? 1.3 : 0.45))); if (m.tip.p > 0.6) L.full = max(0.1, L.full - dt * 0.025); const S = SIP[m.S.f > 0.5 ? 1 : 0]; if (L.sip >= 0) { const was = L.sip, at = L.hand.some((h) => h.spot === 'lips'); const back = L.hand.find((h) => h.was === 'lips' && h.spot !== 'lips'); L.sip += dt * (!at && was >= S.leave && was < S.down && back ? (S.down - S.leave) / back.T : (at && was >= S.there) || was >= S.down ? 1 : L.rate); if (at) L.sip = min(L.sip, S.leave); if (L.sip > S.down + 0.8) L.sip = -1; } L.busy += ((L.hand.some((h) => h.spot !== 'rest' && h.spot !== 'talk' && (h.spot !== 'glass' || h.t < 1)) ? 1 : 0) - L.busy) * (1 - exp(-3 * dt)); const a = kept.get('sit'), pace = 0.93 + 0.14 * (Math.abs(sin(m.id * 1.7))); if (a) L.t += dt * a.long * m.S.breath * pace; L.tc += dt * pace; const e = exp(-4 * dt), d = L.chat - (L.ask.talk ? 1 : 0), k = (L.chatV + 4 * d) * dt; L.chatV = (L.chatV - 4 * k) * e; L.chat += -d + (d + k) * e; }
const calmly = (t: number) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); }, sexed = (m: Mover) => (m.S.f > 0.5 ? 1 : 0), BASE = new Float32Array(TRACK);
/** Laughing, from the recordings: he throws his head back, folds over it and comes up again; she folds first and then her head goes back. The quick jerks of the breath, three to six a second and only a few millimetres, are in there too. How each of the two people holds themselves when nothing is funny: chest and head, rad */
const PLAIN = [{ cp: 0, hp: -0.09 }, { cp: 0.07, hp: -0.12 }] as const;
/** they stood, with nothing in front of them, and laughed with all of themselves. Two friends at a small table do the same in little: these shares of it, him and her. The head goes back 12 degrees or so and to the side 10. Chosen for the room, not measured. The course and the jerks of the breath are the recordings' own.
 *  `from`: where in the recording it starts, seconds, so that the chest folds first and the head is furthest back when the mouth is widest (laughter() in face.ts: 0.6 to 1.0 s after it starts). `calm`: from when, and in how long, it dies down, as the mouth does */
const SMALL = [{ from: 0, head: 0.36, side: 0.17, chest: 0.5, lean: 0.4 }, { from: 1.15, head: 0.26, side: 0.38, chest: 0.5, lean: 0.4 }] as const, CALM = [1.5, 1.2] as const;
function laughing(m: Mover, L: Life, c: Float64Array) {
  L.back = 0; const f = sexed(m), k = kept.get(f ? 'laugh_f' : 'laugh_m'), Z = SMALL[f]; if (!k || L.mirth > CALM[0] + CALM[1]) return; const w = calmly(L.mirth / 0.35) * (1 - calmly((L.mirth - CALM[0]) / CALM[1])); sample(k, Z.from + L.mirth, OUT, 0, LIVE); sample(k, Z.from, BASE, 0, LIVE);
  for (const i of [6, 10, 11, 13]) c[INTO[i]] += (OUT[i] - BASE[i]) * w; for (const i of [1, 2, 3, 5]) c[INTO[i]] += (OUT[i] - BASE[i]) * Z.lean * w; c[C.hl] += (OUT[9] - BASE[9]) * Z.side * w; c[C.cp] += (OUT[4] - PLAIN[f].cp) * Z.chest * w; L.back = (OUT[8] - PLAIN[f].hp) * Z.head * w; c[C.hp] += L.back;
}
/** The people recorded emptied their glasses, with their heads 25 to 45 degrees back. This is one mouthful among friends: the same course, but the head goes back only this far, rad, and the trunk joins in with this share. Chosen, not measured */
const TIPPED = [0.23, 0.25] as const, LEVEL = 0.03, MOUTHFUL = 0.7;
/** they are drinking, and look into the glass */
export const drinking = (m: Mover, L: Life) => { const S = SIP[sexed(m)]; return L.sip > S.there - 0.35 && L.sip < S.leave - 0.3 && L.hand.some((h) => h.spot === 'lips'); };
/** Drinking, from the recordings: the trunk and the head for the second of the sip they have come to, and how far the drink is tipped, which goes with the head */
export function sipped(m: Mover, L: Life, c: Float64Array) {
  const f = sexed(m), k = kept.get(f ? 'sip_f' : 'sip_m'), S = SIP[f]; L.tip = 0; L.sipW = 0; if (L.sip < 0 || !k) return; const w = (L.sipW = calmly((L.sip - S.go) / (S.there - S.go)) * (1 - calmly((L.sip - S.down + 0.2) / 0.9))); sample(k, L.sip, OUT, 0, LIVE); sample(k, S.go, BASE, 0, LIVE);
  for (const i of [1, 2, 3, 4, 5, 6, 9, 10]) c[INTO[i]] += (OUT[i] - BASE[i]) * w * MOUTHFUL;
  sample(k, S.there, BASE, 8, 9); let low = 9; for (let i = 0; i < k.n; i++) low = min(low, k.c[i * TRACK + 8]); const far = clamp((BASE[8] - OUT[8]) / (BASE[8] - low), 0, 1), down = 1 - calmly((L.sip - S.leave + 0.4) / 0.4); L.tip = calmly(far + 0.12) * down * calmly((L.sip - S.there + 0.1) / 0.3);
  // the head goes back as far as a small mouthful needs, and comes down with the glass; and it turns some of the way to the front to meet it, and round again to whoever they were with as soon as the drink has gone
  const was = c[C.hp], up = calmly((L.sip - S.go) / (S.there - S.go)) * (1 - calmly((L.sip - S.leave + 0.35) / 0.6)); c[C.hp] += (LEVEL * (1 - far) - TIPPED[f] * far - was) * up; c[C.hw] += (c[C.cw] - c[C.hw]) * 0.45 * up; L.back += c[C.hp] - was;
}
/** the small movements that go with talking and listening. The two people recorded stood and moved a good deal: a listener on a bench has half of that, and anybody busy with a glass or a tap a third of the rest. Those two sizes are chosen, not measured */
export function under(m: Mover, L: Life, c: Float64Array) {
  const a = kept.get('sit'); if (a) { sample(a, L.t, OUT, 0, LIVE); for (let i = 0; i < LIVE; i++) c[INTO[i]] += OUT[i] - a.mean[i]; }
  for (const [n, w] of [['tell', L.chat], ['hear', (1 - L.chat) * 0.5]] as const) { const k = kept.get(n); if (!k || w < 1e-3) continue; sample(k, L.tc, OUT, 0, 11); for (let i = 3; i < 11; i++) c[INTO[i]] += (OUT[i] - k.mean[i]) * w * (1 - 0.65 * L.busy); }
  laughing(m, L, c);
}
/** a recorded stride, asked for by name: nobody has one unless their want.gait says so. Fetched once, and the walk they have goes on until it is there */
const sent = new Set<string>();
export function gait(k: Name): Take | null { const t = kept.get(k); if (!t && !sent.has(k) && home) { sent.add(k); void fetch(`${home}takes/${k}.bin`).then(async (r) => { if (r.ok) keep(k, await r.arrayBuffer()); }, () => { sent.delete(k); }); } return t ?? null; }
/** where the hips are, in legs: 0 to the side, 1 forward, 2 up from where they are when they stand straight */
export function hips(k: Take, phase: number, j: number) { const m = k.n - 1, f = (phase - floor(phase)) * m, i = min(m - 1, floor(f)), u = f - i, p = (d: number) => k.p[((((i + d) % m) + m) % m) * 3 + j], a = p(-1), b = p(0), c = p(1), d = p(2); return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))); }
/** the hips, back, shoulders, head and arms of a recorded stride over feet that are already where they belong. It is read by how far through their own stride they are, so it goes with the ground and never with a clock. How somebody holds themselves stays their own: what is laid on is the movement. `w` how much they are walking, `a` and `b` their arms; arms with something to do are left alone */
export function strolled(k: Take, phase: number, w: number, L: number, look: number, len: ArrayLike<number>, free: readonly [boolean, boolean], base: ArrayLike<number>, c: Float64Array) {
  sample(k, phase * k.long, OUT); const M = k.mean, on = (i: number, v: number) => { c[i] += (v - c[i]) * w; }; on(C.px, hips(k, phase, 0) * L);
  on(C.pw, OUT[0]); on(C.pp, base[0] + OUT[1] - M[1]); on(C.pl, OUT[2] - M[2]); on(C.cw, OUT[3] - M[3] + look * 0.12); on(C.cp, base[1] + OUT[4] - M[4]); on(C.cl, OUT[5] - M[5]); on(C.hw, look + OUT[7] - M[7]); on(C.hp, base[2] + OUT[8] - M[8]); on(C.hl, base[3] + OUT[9] - M[9]); for (let i = 11; i < 15; i++) c[INTO[i]] += (OUT[i] - M[i]) * w;
  for (let s = 0; s < 2; s++) if (free[s]) { const o = LIVE + s * 12, a = C.arm + s * (C.fing - C.arm) / 2; for (let i = 0; i < 3; i++) { on(a + i, OUT[o + i] * len[s * 2] + OUT[o + 3 + i] * len[s * 2 + 1]); on(a + 3 + i, OUT[o + i]); } }
}
/** where a hand goes as they talk: wrist from the shoulder, elbow, fingers and thumb side, in the chest's space. The recording has no fingers, so the hand goes on from the forearm, thumb up, for arms `a` and `b` long */
export function gesture(L: Life, s: number, a: number, b: number, o: Float64Array): boolean { const k = kept.get('tell'); if (!k) return false; const w = LIVE + s * 12; sample(k, L.tc, OUT, w, w + 12); for (let i = 0; i < 3; i++) { o[i] = OUT[w + i] * a + OUT[w + 3 + i] * b; o[3 + i] = OUT[w + 3 + i]; o[9 + i] = OUT[w + i]; } o[6] = s ? 0.35 : -0.35; o[7] = -0.2; o[8] = 0.92; return true; }

// ---- a clip on a whole skeleton ----
const frame = (u: number[], h: number[]): Q4 => { const l = (v: number[]) => { const k = Math.hypot(...v); return v.map((x) => x / k); }, x = l(u), g = h[0] * x[0] + h[1] * x[1] + h[2] * x[2], y = l(h.map((v, i) => v - g * x[i])), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], t = x[0] + y[1] + z[2]; if (t > 0) { const s = sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } if (x[0] > y[1] && x[0] > z[2]) { const s = sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } if (y[1] > z[2]) { const s = sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } const s = sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; };
/** for each bone of a file, the turn that puts this skeleton into the pose all files start from: arms straight out, palms down, legs straight */
export function matched(r: Rig): Q4[] {
  const at = (n: string) => { const i = NAMES.indexOf(n) * 3; return [r.rest[i], r.rest[i + 1], r.rest[i + 2]]; }, to = (a: string, b: string) => { const p = at(a), q = at(b); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; }, cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return BONES.map((n): Q4 => { const e = n.slice(-2), g = e === '_r' ? -1 : 1, s = e === '_r' ? 1 : 0; if (/^(upperarm|lowerarm)/.test(n)) { const u = to(`upperarm${e}`, `lowerarm${e}`), f = to(`lowerarm${e}`, `hand${e}`), h = cross(u, f); return times(frame([g, 0, 0], [0, 0, -g]), undo(frame(n[0] === 'u' ? u : f, h))); } if (/^hand/.test(n)) return times(frame([g, 0, 0], [0, -1, 0]), undo(frame(r.arm[s].d, r.arm[s].k))); if (/^(thigh|calf)/.test(n)) { const u = n[0] === 't' ? to(`thigh${e}`, `calf${e}`) : to(`calf${e}`, `foot${e}`), y = r.leg[s].yaw; return times(frame([0, 0, -1], [1, 0, 0]), undo(frame(u, [cos(y), sin(y), 0]))); } if (/^(foot|ball)/.test(n)) { const y = -r.leg[s].yaw / 2; return [0, 0, sin(y), cos(y)]; } return [0, 0, 0, 1]; });
}
/** in pose() form (see move.ts): turns from rest, then how far the pelvis joint has moved. Fingers go with the hand */
export function whole(k: Take, t: number, r: Rig, fit: Q4[], q: Float32Array) {
  const m = k.n - 1; let f = t * HZ; f = k.loop ? f - m * floor(f / m) : clamp(f, 0, m); const i = min(m - 1, floor(f)), u = f - i, a = i * NB * 4, d = a + NB * 4; q[0] = q[1] = q[2] = 0; q[3] = 1;
  for (let b = 0; b < NB; b++) { const e: Q4 = [0, 0, 0, 0]; let g = 0; for (let j = 0; j < 4; j++) g += k.q[a + b * 4 + j] * k.q[d + b * 4 + j]; for (let j = 0; j < 4; j++) e[j] = k.q[a + b * 4 + j] * (1 - u) + k.q[d + b * 4 + j] * (g < 0 ? -u : u); const l = 1 / Math.hypot(...e), o = times(e.map((v) => v * l) as Q4, fit[b]); q.set(o, r.at[NAMES.indexOf(BONES[b])] * 4); }
  for (let j = 0; j < r.n; j++) if (!BONES.includes(r.names[j]) && r.parent[j] >= 0) for (let e = 0; e < 4; e++) q[j * 4 + e] = q[r.parent[j] * 4 + e]; for (let j = 0; j < 3; j++) q[r.n * 4 + j] = (k.p[i * 3 + j] * (1 - u) + k.p[(i + 1) * 3 + j] * u) * r.L;
}
