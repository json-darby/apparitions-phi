// The skeleton: measured once from a person's bones, then solved every frame from a short list of CHANNELS (where the
// pelvis, chest, head, hands and feet are). Nothing here knows about walking or time. Axes and output: see move.ts.
export const RAD = Math.PI / 180;
const hand = (s: string) => ['clavicle', 'upperarm', 'lowerarm', 'hand', ...['index', 'middle', 'pinky', 'ring', 'thumb'].flatMap((f) => [1, 2, 3].map((n) => `${f}_0${n}`))].map((n) => `${n}_${s}`), leg = (s: string) => ['thigh', 'calf', 'foot', 'ball'].map((n) => `${n}_${s}`);
/** the bones the engine knows, parents first. A rig may hold more: those simply follow their parent */
export const NAMES = ['Root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', ...hand('l'), ...hand('r'), 'neck_01', 'head', ...leg('l'), ...leg('r')];
export const N = NAMES.length, PEL = 1, CHEST = 4, CLAV = [5, 24], NECK = 43, HEAD = 44, THIGH = [45, 49];
const FINGERS = [4, 7, 10, 13], THUMB = 16; // from the clavicle

export interface Bone { name: string; parent: string | null; head: number[]; tail: number[] }

/** what the solver reads. px..pz: the pelvis joint. Angles are radians in model space; + pitch bends forward, + list leans to their left, + yaw turns to their left */
export const C = { px: 0, py: 1, pz: 2, pp: 3, pl: 4, pw: 5, cp: 6, cl: 7, cw: 8, round: 9, hp: 10, hl: 11, hw: 12, neck: 13, clav: 14, /** arm: wrist from shoulder x y z in the chest's space, elbow direction x y z, pronation, wrist bend, wrist tilt, hand set outright (fingers along x y z, thumb side x y z, all 0 for none) */ arm: 18, /** curl of the first finger, of the others, thumb across, thumb along, fingers closed 0..1 */ fing: 48, /** foot: ankle x y z, yaw, pitch, roll, toe pitch, knee out */ foot: 58, /** what each finger does of its own, on top of `fing`: four base joints, four middle ones (the tip goes with it), thumb across, thumb along */ dig: 74 } as const;
export const ARM = 15, FING = 5, FOOT = 8, DIG = 10, CH = 94;

interface Arm { a: number; b: number; ru: Float64Array; rf: Float64Array; rh: Float64Array; twist: number; k: number[]; n: number[]; d: number[]; cum: Float64Array; fan: number[] }
interface Leg { a: number; b: number; rt: Float64Array; rs: Float64Array; /** which way the foot points at rest, and the turn that undoes it */ yaw: number; sy: number; cy: number; /** ankle height, ball ahead, heel behind, toes past the ball */ up: number; ball: number; heel: number; toe: number }
/** how far the dressed body stands out, metres: half as wide where the hands hang, half as wide at the waist, front and back from the pelvis joint, front from the chest joint, thigh above its bone */
export interface Girth { hip: number; waist: number; belly: number; back: number; chest: number; lap: number; /** the same just short of the knee */ knee?: number; /** see girth() in move */ palms?: [number, number]; /** from the head's joint, forward and up: the lower lip where it stands out most, then where the lips meet */ lip?: number[]; skin?: Skin }
export interface Rig { girth?: Girth; n: number; names: string[]; parent: Int16Array; at: Int16Array; extra: Int16Array; head: Float32Array; rest: Float64Array; off: Float64Array; arm: Arm[]; leg: Leg[]; /** hip joint to ankle */ L: number; tall: number; /** the left hand's skin and joints, and how it closes on each thing it has held */ skin?: Skin; grips?: Partial<Record<Held, Grip>>; work?: Partial<Record<Held, Generator<undefined, Grip>>> }

const Q = new Float64Array((N + 12) * 4), P = new Float64Array((N + 2) * 3), V = new Float64Array(3), T0 = N * 4, T1 = T0 + 4, T3 = T0 + 8;
/** joint places of the last solve, model space, metres */
export const JOINTS = P;
const { sqrt, sin, cos, min, max, atan2, abs, hypot } = Math;

function mul(o: number, a: number, b: number) { const ax = Q[a], ay = Q[a + 1], az = Q[a + 2], aw = Q[a + 3], bx = Q[b], by = Q[b + 1], bz = Q[b + 2], bw = Q[b + 3]; Q[o] = aw * bx + ax * bw + ay * bz - az * by; Q[o + 1] = aw * by - ax * bz + ay * bw + az * bx; Q[o + 2] = aw * bz + ax * by - ay * bx + az * bw; Q[o + 3] = aw * bw - ax * bx - ay * by - az * bz; }
/** o = a * q, q from a rest table */
function mulBy(o: number, a: number, q: Float64Array) { const ax = Q[a], ay = Q[a + 1], az = Q[a + 2], aw = Q[a + 3], bx = q[0], by = q[1], bz = q[2], bw = q[3]; Q[o] = aw * bx + ax * bw + ay * bz - az * by; Q[o + 1] = aw * by - ax * bz + ay * bw + az * bx; Q[o + 2] = aw * bz + ax * by - ay * bx + az * bw; Q[o + 3] = aw * bw - ax * bx - ay * by - az * bz; }
/** yaw, then pitch, then list */
function euler(o: number, yaw: number, pitch: number, list: number) { const cz = cos(yaw / 2), sz = sin(yaw / 2), cx = cos(pitch / 2), sx = sin(pitch / 2), cy = cos(list / 2), sy = sin(list / 2), w = cz * cx, x = cz * sx, y = sz * sx, z = sz * cx; Q[o] = x * cy - z * sy; Q[o + 1] = y * cy + w * sy; Q[o + 2] = z * cy + x * sy; Q[o + 3] = w * cy - y * sy; }
/** a nod alone */
function nod(o: number, a: number) { Q[o] = sin(a / 2); Q[o + 1] = Q[o + 2] = 0; Q[o + 3] = cos(a / 2); }
function axis(o: number, x: number, y: number, z: number, a: number) { const s = sin(a / 2); Q[o] = x * s; Q[o + 1] = y * s; Q[o + 2] = z * s; Q[o + 3] = cos(a / 2); }
function mix(o: number, a: number, b: number, t: number) { const g = Q[a] * Q[b] + Q[a + 1] * Q[b + 1] + Q[a + 2] * Q[b + 2] + Q[a + 3] * Q[b + 3] < 0 ? -t : t, u = 1 - t, x = Q[a] * u + Q[b] * g, y = Q[a + 1] * u + Q[b + 1] * g, z = Q[a + 2] * u + Q[b + 2] * g, w = Q[a + 3] * u + Q[b + 3] * g, k = 1 / sqrt(x * x + y * y + z * z + w * w); Q[o] = x * k; Q[o + 1] = y * k; Q[o + 2] = z * k; Q[o + 3] = w * k; }
function turn(q: number, x: number, y: number, z: number) { const a = Q[q], b = Q[q + 1], c = Q[q + 2], w = Q[q + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); V[0] = x + w * tx + b * tz - c * ty; V[1] = y + w * ty + c * tx - a * tz; V[2] = z + w * tz + a * ty - b * tx; }
/** the rotation whose axes are u, h and u x h */
function frame(o: number, ux: number, uy: number, uz: number, hx: number, hy: number, hz: number) {
  const wx = uy * hz - uz * hy, wy = uz * hx - ux * hz, wz = ux * hy - uy * hx, t = ux + hy + wz; let s: number;
  if (t > 0) { s = sqrt(t + 1) * 2; Q[o] = (hz - wy) / s; Q[o + 1] = (wx - uz) / s; Q[o + 2] = (uy - hx) / s; Q[o + 3] = s / 4; }
  else if (ux > hy && ux > wz) { s = sqrt(1 + ux - hy - wz) * 2; Q[o] = s / 4; Q[o + 1] = (hx + uy) / s; Q[o + 2] = (wx + uz) / s; Q[o + 3] = (hz - wy) / s; }
  else if (hy > wz) { s = sqrt(1 + hy - ux - wz) * 2; Q[o] = (hx + uy) / s; Q[o + 1] = s / 4; Q[o + 2] = (wy + hz) / s; Q[o + 3] = (wx - uz) / s; }
  else { s = sqrt(1 + wz - ux - hy) * 2; Q[o] = (wx + uz) / s; Q[o + 1] = (wy + hz) / s; Q[o + 2] = s / 4; Q[o + 3] = (uy - hx) / s; }
}
const conj = (o: number) => new Float64Array([-Q[o], -Q[o + 1], -Q[o + 2], Q[o + 3]]);
const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: number[]) => { const l = hypot(a[0], a[1], a[2]) || 1; return a.map((v) => v / l); }, square = (a: number[], u: number[]) => unit(a.map((v, i) => v - u[i] * dot(a, u)));
const restOf = (u: number[], h: number[]) => { frame(T0, u[0], u[1], u[2], h[0], h[1], h[2]); return conj(T0); };

/** read the girth off the mesh itself, clothes and all, so that hands rest on it: `v` is the vertex buffer in the rest pose, `bone` and `weight` where its four of each start */
export function girth(bones: Bone[], v: Float32Array, stride = 23, bone = 15, weight = 19): Girth {
  const at = (n: string) => bones.find((b) => b.name === n)!.head, P0 = at('pelvis'), C0 = at('spine_03'), H = at('thigh_l'), K0 = at('calf_l'), k = at('head')[2] / 1.45, own = bones.map((b) => /^(pelvis|spine|thigh)/.test(b.name)), hx = H[0] + (K0[0] - H[0]) * 0.6, hy = H[1] + (K0[1] - H[1]) * 0.6, hz = H[2] + (K0[2] - H[2]) * 0.6, nx = H[0] + (K0[0] - H[0]) * 0.88, ny = H[1] + (K0[1] - H[1]) * 0.88, nz = H[2] + (K0[2] - H[2]) * 0.88, g = { hip: 0, waist: 0, belly: 0, back: 0, chest: 0, lap: 0, knee: 0 };
  for (let i = 0; i < v.length; i += stride) { let w = 0, b = 0; for (let j = 0; j < 4; j++) if (v[i + weight + j] > w) { w = v[i + weight + j]; b = v[i + bone + j]; } if (!own[b]) continue; const x = abs(v[i]), y = v[i + 1], z = v[i + 2], u = (z - P0[2]) / k;
    if (u > -0.24 && u < 0.02) g.hip = max(g.hip, x); if (u > 0.08 && u < 0.14) g.waist = max(g.waist, x); if (x < 0.07 && u > -0.02 && u < 0.2) { g.belly = max(g.belly, P0[1] - y); } if (x < 0.07 && u > -0.02 && u < 0.09) g.back = max(g.back, y - P0[1]); if (x < 0.1 && z > C0[2] - 0.02 && z < C0[2] + 0.17 * k) g.chest = max(g.chest, C0[1] - y); if (abs(x - hx) < 0.05 && abs(z - hz) < 0.03) g.lap = max(g.lap, hy - y); if (abs(x - nx) < 0.05 && abs(z - nz) < 0.02) g.knee = max(g.knee, ny - y); }
  return g;
}
/** measure a person's skeleton. `heel`: lift of the shoe in metres, only if the body was modelled barefoot or flat. `body`: their girth, if there is a mesh to read it from */
export function rig(bones: Bone[], heel = 0, body?: Girth): Rig {
  const idx = new Map(bones.map((b, i) => [b.name, i])), at = Int16Array.from(NAMES, (n) => { const i = idx.get(n); if (i === undefined) throw new Error(`no bone called ${n}`); return i; }), known = new Set(at), H = (i: number) => bones[at[i]].head, tail = (i: number) => bones[at[i]].tail;
  const parent = Int16Array.from(bones, (b) => (b.parent === null ? -1 : idx.get(b.parent)!)), rest = new Float64Array(N * 3); parent.forEach((p, i) => { if (p >= i) throw new Error(`${bones[i].name} comes before its parent`); }); for (let i = 0; i < N; i++) rest.set(H(i), i * 3);
  const off = new Float64Array(N * 3); for (let i = 1; i < N; i++) off.set(sub(H(i), H(max(0, NAMES.indexOf(bones[at[i]].parent!)))), i * 3);
  const arm = CLAV.map((c, s): Arm => {
    const S = H(c + 1), E = H(c + 2), W = H(c + 3), u = unit(sub(E, S)), f = unit(sub(W, E)), h = unit(cross(u, f)), d = unit(sub(H(c + 7), W)), k = square(sub(H(c + 4), H(c + 10)), d), n = s ? cross(k, d) : cross(d, k), kn = cross(h, f), kf = square(k, f), cum = new Float64Array(12);
    FINGERS.forEach((o, i) => { for (let j = 0; j < 3; j++) { const v = unit(sub(tail(c + o + j), H(c + o + j))); cum[i * 3 + j] = atan2(dot(v, n), dot(v, d)); } });
    const fan = FINGERS.map((o) => { const v = unit(sub(H(c + o + 1), H(c + o))); return atan2(dot(v, k), dot(v, d)); });
    return { fan, a: hypot(...sub(E, S)), b: hypot(...sub(W, E)), ru: restOf(u, h), rf: restOf(f, h), rh: restOf(d, k), twist: atan2(dot(f, cross(kn, kf)), dot(kn, kf)), k, n, d, cum };
  });
  const tall = max(...bones.map((b) => max(b.head[2], b.tail[2])));
  const leg = THIGH.map((t): Leg => {
    const S = H(t), K = H(t + 1), A = H(t + 2), B = H(t + 3), e = tail(t + 3), yaw = atan2(B[0] - A[0], A[1] - B[1]), side = [cos(yaw), sin(yaw), 0], u = unit(sub(K, S)), f = unit(sub(A, K)), b0 = hypot(B[0] - A[0], B[1] - A[1]), toe = hypot(e[0] - B[0], e[1] - B[1]), back = min(0.07, max(0.035, 0.152 * tall - b0 - toe)), lift = heel ? Math.asin(min(0.6, heel / (b0 + back))) : 0;
    return { a: hypot(...sub(K, S)), b: hypot(...sub(A, K)), rt: restOf(u, square(side, u)), rs: restOf(f, square(side, f)), yaw, sy: sin(-yaw / 2), cy: cos(yaw / 2), up: A[2] * cos(lift) + b0 * sin(lift), ball: b0 * cos(lift) - A[2] * sin(lift), heel: back * cos(lift) + A[2] * sin(lift) * 0.5, toe };
  });
  return { n: bones.length, names: bones.map((b) => b.name), parent, at, extra: Int16Array.from([...bones.keys()].filter((i) => !known.has(i))), head: Float32Array.from(bones.flatMap((b) => b.head)), rest, off, arm, leg, L: leg[0].a + leg[0].b, tall, girth: body, skin: body?.skin };
}

function place(r: Rig, i: number, p: number) { const o = i * 3, q = p * 4, a = p * 3; turn(q, r.off[o], r.off[o + 1], r.off[o + 2]); P[o] = P[a] + V[0]; P[o + 1] = P[a + 1] + V[1]; P[o + 2] = P[a + 2] + V[2]; }
/** smooth lesser of two: never above either */
export const least = (a: number, b: number, k: number) => { const h = max(0, k - abs(a - b)); return min(a, b) - (h * h) / (4 * k); };
/** the turn of the pelvis, worked out again only when it has changed */
const HIP = new Float64Array(3).fill(9), hip = (c: Float32Array | Float64Array) => { const a = c[C.pw], b = c[C.pp], d = c[C.pl]; if (a !== HIP[0] || b !== HIP[1] || d !== HIP[2]) { euler(T3, a, b, d); HIP[0] = a; HIP[1] = b; HIP[2] = d; } };
/** how high the pelvis may be for this foot to stay where it is, knee at `reach` metres of leg */
export function hang(r: Rig, c: Float32Array | Float64Array, s: number, reach: number) { const f = C.foot + s * FOOT, o = THIGH[s] * 3; hip(c); turn(T3, r.off[o], r.off[o + 1], r.off[o + 2]); const x = c[C.px] + V[0] - c[f], y = c[C.py] + V[1] - c[f + 1]; return c[f + 2] + sqrt(max(1e-4, reach * reach - x * x - y * y)) - V[2]; }
/** keep a foot in the air inside the leg's reach, easing in over `k` */
export function tuck(r: Rig, c: Float32Array | Float64Array, s: number, reach: number, k: number) { const f = C.foot + s * FOOT, o = THIGH[s] * 3; hip(c); turn(T3, r.off[o], r.off[o + 1], r.off[o + 2]); const X = c[C.px] + V[0], Y = c[C.py] + V[1], Z = c[C.pz] + V[2], x = c[f] - X, y = c[f + 1] - Y, z = c[f + 2] - Z, d = sqrt(x * x + y * y + z * z), g = least(d, reach, k + 1e-4) / d; c[f] = X + x * g; c[f + 1] = Y + y * g; c[f + 2] = Z + z * g; }
/** leg length with the knee bent by `a` */
export const bent = (r: Rig, s: number, a: number) => { const l = r.leg[s]; return sqrt(l.a * l.a + l.b * l.b + 2 * l.a * l.b * cos(a)); };

/** pelvis, spine, neck, head, collar bones: fills their rotations and places */
export function trunk(r: Rig, c: Float32Array | Float64Array) {
  hip(c); Q[4] = Q[T3]; Q[5] = Q[T3 + 1]; Q[6] = Q[T3 + 2]; Q[7] = Q[T3 + 3]; euler(16, c[C.cw], c[C.cp], c[C.cl]); mix(8, 4, 16, 0.3); nod(T0, -c[C.round] * 0.6); mul(8, 8, T0); mix(12, 4, 16, 0.7); nod(T0, -c[C.round] * 0.35); mul(12, 12, T0);
  P[3] = c[C.px]; P[4] = c[C.py]; P[5] = c[C.pz]; place(r, 2, 1); place(r, 3, 2); place(r, 4, 3); place(r, NECK, 4);
  euler(HEAD * 4, c[C.hw], c[C.hp], c[C.hl]); mix(NECK * 4, 16, HEAD * 4, 0.45); nod(T0, c[C.neck]); mul(NECK * 4, NECK * 4, T0); place(r, HEAD, NECK);
  for (let s = 0; s < 2; s++) { const b = CLAV[s], g = s ? 1 : -1; euler(T0, g * c[C.clav + s * 2 + 1], 0, g * c[C.clav + s * 2]); mul(b * 4, 16, T0); place(r, b, 4); place(r, b + 1, b); }
}
/** a model space place as a wrist channel: measured from the shoulder in the chest's own space. Call after trunk() */
export function toChest(c: Float32Array | Float64Array, s: number, x: number, y: number, z: number) { const o = (CLAV[s] + 1) * 3, a = C.arm + s * ARM; back(x - P[o], y - P[o + 1], z - P[o + 2]); c[a] = V[0]; c[a + 1] = V[1]; c[a + 2] = V[2]; }
/** the same for a place given in the chest's own space, from the chest joint */
export function onChest(c: Float32Array | Float64Array, s: number, x: number, y: number, z: number) { const o = (CLAV[s] + 1) * 3, a = C.arm + s * ARM; back(P[o] - P[CHEST * 3], P[o + 1] - P[CHEST * 3 + 1], P[o + 2] - P[CHEST * 3 + 2]); c[a] = x - V[0]; c[a + 1] = y - V[1]; c[a + 2] = z - V[2]; }
/** the other way: a wrist channel as a model space place, in o. Call after trunk() */
export function fromChest(c: Float32Array | Float64Array, s: number, o: Float64Array) { const S = (CLAV[s] + 1) * 3, a = C.arm + s * ARM; turn(16, c[a], c[a + 1], c[a + 2]); o[0] = P[S] + V[0]; o[1] = P[S + 1] + V[1]; o[2] = P[S + 2] + V[2]; }
/** the inside of a closed hand, after solve(): where a handle runs through it */
export function grip(r: Rig, s: number, o: Float32Array | Float64Array | number[]) { const h = CLAV[s] + 3, f = (CLAV[s] + 7) * 3, n = r.arm[s].n, k = r.L * 0.035; turn(h * 4, r.off[f] * 0.95 + n[0] * k, r.off[f + 1] * 0.95 + n[1] * k, r.off[f + 2] * 0.95 + n[2] * k); for (let i = 0; i < 3; i++) o[i] = P[h * 3 + i] + V[i]; }
/** a hand after solve(), in o: where it is, then the ways its fingers, its thumb side and its palm point */
export function handAt(r: Rig, s: number, o: Float64Array) { const h = CLAV[s] + 3, m = r.arm[s]; for (let i = 0; i < 3; i++) o[i] = P[h * 3 + i]; [m.d, m.k, m.n].forEach((v, j) => { turn(h * 4, v[0], v[1], v[2]); for (let i = 0; i < 3; i++) o[3 + j * 3 + i] = V[i]; }); }
/** a place in the chest's own space, from the chest joint, as a model space place. Call after trunk() */
export function spot(o: Float64Array, x: number, y: number, z: number) { turn(16, x, y, z); for (let i = 0; i < 3; i++) o[i] = P[CHEST * 3 + i] + V[i]; }
/** something flat lying in the hand, after solve(): three rows of a matrix whose columns are its width (towards the thumb), its length (along the fingers), the way it faces (out of the palm) and its middle */
export function flat(r: Rig, s: number, o: Float32Array | Float64Array | number[]) { const h = CLAV[s] + 3, f = (CLAV[s] + 7) * 3, m = r.arm[s], l = hypot(r.off[f], r.off[f + 1], r.off[f + 2]), a = 1.02 * l, b = 0.4 * l, ct = 0.978, st = 0.208, put = (c: number, x: number, y: number, z: number, p = 0) => { turn(h * 4, x, y, z); for (let i = 0; i < 3; i++) o[i * 4 + c] = V[i] + (p ? P[h * 3 + i] : 0); }; const d = m.d, n = m.n, k = m.k; put(0, k[0], k[1], k[2]); put(1, d[0] * ct + n[0] * st, d[1] * ct + n[1] * st, d[2] * ct + n[2] * st); put(2, n[0] * ct - d[0] * st, n[1] * ct - d[1] * st, n[2] * ct - d[2] * st); put(3, d[0] * a + n[0] * b, d[1] * a + n[1] * b, d[2] * a + n[2] * b, 1); }
/** a direction or an offset fixed to the head, turned into model space, in V */
export function byHead(o: Float64Array, x: number, y: number, z: number) { turn(HEAD * 4, x, y, z); o[0] = V[0]; o[1] = V[1]; o[2] = V[2]; }
/** where the hip and knee are, after trunk(): fills o with hip xyz, knee xyz */
export function thigh(r: Rig, c: Float32Array | Float64Array, s: number, o: Float64Array) { const t = THIGH[s], h = t * 3, f = C.foot + s * FOOT, ky = c[f + 3] * 0.6 + c[C.pw] * 0.4 + c[f + 7], g = r.leg[s]; place(r, t, 1); ik(P[h], P[h + 1], P[h + 2], c[f], c[f + 1], c[f + 2], sin(ky), -cos(ky), 0.12, g.a, g.b); for (let i = 0; i < 3; i++) { o[i] = P[h + i]; o[i + 3] = P[h + i] + K[i] * g.a; } }
/** a model space direction into the chest's space, written at `o` */
export function dirChest(c: Float32Array | Float64Array, o: number, x: number, y: number, z: number) { back(x, y, z); c[o] = V[0]; c[o + 1] = V[1]; c[o + 2] = V[2]; }
/** and the other way: a direction in the chest's space, into model space */
export function outChest(o: Float64Array, at: number, x: number, y: number, z: number) { turn(16, x, y, z); o[at] = V[0]; o[at + 1] = V[1]; o[at + 2] = V[2]; }
/** how far this arm is raised from hanging, rad, and how much of that is to the front, 1 .. 0 out to the side: in o, then the way the upper arm points. From the wrist and elbow channels, against the chest */
export function raised(r: Rig, c: Float32Array | Float64Array, s: number, o: Float64Array) { const a = C.arm + s * ARM, m = r.arm[s]; ik(0, 0, 0, c[a], c[a + 1], c[a + 2], c[a + 3], c[a + 4], c[a + 5], m.a, m.b, 0.016 * (m.a + m.b)); const f = max(0, -K[1]), l = max(0, s ? -K[0] : K[0]); o[0] = Math.acos(min(1, max(-1, -K[2]))); o[1] = f + l > 1e-6 ? atan2(f, l) / (Math.PI / 2) : 0; o[2] = K[0]; o[3] = K[1]; o[4] = K[2]; }
function back(x: number, y: number, z: number) { const a = -Q[16], b = -Q[17], k = -Q[18], w = Q[19], tx = 2 * (b * z - k * y), ty = 2 * (k * x - a * z), tz = 2 * (a * y - b * x); V[0] = x + w * tx + b * tz - k * ty; V[1] = y + w * ty + k * tx - a * tz; V[2] = z + w * tz + a * ty - b * tx; }
/** set a hand outright: fingers point along d, thumb side along k, both in the chest's space */
export function setHand(c: Float32Array | Float64Array, s: number, dx: number, dy: number, dz: number, kx: number, ky: number, kz: number, w = 1) { let l = 1 / hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l; const g = kx * dx + ky * dy + kz * dz; kx -= g * dx; ky -= g * dy; kz -= g * dz; l = w / hypot(kx, ky, kz); const o = C.arm + s * ARM + 9; c[o] = dx * w; c[o + 1] = dy * w; c[o + 2] = dz * w; c[o + 3] = kx * l; c[o + 4] = ky * l; c[o + 5] = kz * l; }

const K = new Float64Array(9); // upper bone, lower bone, hinge
function ik(hx: number, hy: number, hz: number, tx: number, ty: number, tz: number, mx: number, my: number, mz: number, a: number, b: number, soft = 0.002) {
  let nx = tx - hx, ny = ty - hy, nz = tz - hz, d = sqrt(nx * nx + ny * ny + nz * nz) || 1e-6; nx /= d; ny /= d; nz /= d; d = least(d, (a + b) * (soft > 0.004 ? 0.9965 : 0.9995), soft); if (d < (a + b) * 0.36) d = -least(-d, (a + b) * -0.3, (a + b) * 0.06);
  let g = mx * nx + my * ny + mz * nz; mx -= g * nx; my -= g * ny; mz -= g * nz; g = 1 / (sqrt(mx * mx + my * my + mz * mz) || 1e-6); mx *= g; my *= g; mz *= g;
  const ca = min(1, (a * a + d * d - b * b) / (2 * a * d)), sa = sqrt(1 - ca * ca), ux = nx * ca + mx * sa, uy = ny * ca + my * sa, uz = nz * ca + mz * sa;
  K[0] = ux; K[1] = uy; K[2] = uz; K[3] = (nx * d - ux * a) / b; K[4] = (ny * d - uy * a) / b; K[5] = (nz * d - uz * a) / b; K[6] = my * nz - mz * ny; K[7] = mz * nx - mx * nz; K[8] = mx * ny - my * nx;
}
function limb(i: number, p: number, l: number) { const o = i * 3, a = p * 3; P[o] = P[a] + K[l === 0 ? 0 : 3] * V[2]; P[o + 1] = P[a + 1] + K[l === 0 ? 1 : 4] * V[2]; P[o + 2] = P[a + 2] + K[l === 0 ? 2 : 5] * V[2]; }

/** the hand as a turn from the forearm, from how it was asked for: by bend and tilt, or set outright in the chest's space. The wrist never bends past what it can */
export const WRIST = new Float64Array(10);
const TURN = 1.62;
export function wrist(r: Rig, c: Float32Array | Float64Array, s: number) {
  const a = C.arm + s * ARM, m = r.arm[s], sg = s ? -1 : 1; ik(0, 0, 0, c[a], c[a + 1], c[a + 2], c[a + 3], c[a + 4], c[a + 5], m.a, m.b, 0.016 * (m.a + m.b)); const fx = K[3], fy = K[4], fz = K[5], hx = K[6], hy = K[7], hz = K[8];
  const nx0 = hy * fz - hz * fy, ny0 = hz * fx - hx * fz, nz0 = hx * fy - hy * fx, cp = cos(c[a + 6]), sp = sg * sin(c[a + 6]); let kx = nx0 * cp + hx * sp, ky = ny0 * cp + hy * sp, kz = nz0 * cp + hz * sp; const px = sg * (fy * kz - fz * ky), py = sg * (fz * kx - fx * kz), pz = sg * (fx * ky - fy * kx);
  const cw = cos(c[a + 7]), sw = sin(c[a + 7]), cd = cos(c[a + 8]), sd = sin(c[a + 8]), dx = fx * cw + px * sw, dy = fy * cw + py * sw, dz = fz * cw + pz * sw, w = 1 - min(1, sqrt(c[a + 9] * c[a + 9] + c[a + 10] * c[a + 10] + c[a + 11] * c[a + 11]));
  let ux = (dx * cd + kx * sd) * w + c[a + 9], uy = (dy * cd + ky * sd) * w + c[a + 10], uz = (dz * cd + kz * sd) * w + c[a + 11]; kx = (kx * cd - dx * sd) * w + c[a + 12]; ky = (ky * cd - dy * sd) * w + c[a + 13]; kz = (kz * cd - dz * sd) * w + c[a + 14];
  let l = 1 / (sqrt(ux * ux + uy * uy + uz * uz) || 1); ux *= l; uy *= l; uz *= l; const g = ux * fx + uy * fy + uz * fz; if (g < 0.26) { let x = ux - g * fx, y = uy - g * fy, z = uz - g * fz; l = 0.9656 / (sqrt(x * x + y * y + z * z) || 1); x *= l; y *= l; z *= l; ux = x + fx * 0.26; uy = y + fy * 0.26; uz = z + fz * 0.26; }
  // a forearm turns about 90 degrees each way and no further
  const an = atan2(kx * hx + ky * hy + kz * hz, kx * nx0 + ky * ny0 + kz * nz0), over = an > TURN ? TURN - an : an < -TURN ? -TURN - an : 0; if (over) { const co = cos(over), so = sin(over), q = (1 - co) * (kx * fx + ky * fy + kz * fz), p = (1 - co) * (ux * fx + uy * fy + uz * fz), x = kx * co + (fy * kz - fz * ky) * so + fx * q, y = ky * co + (fz * kx - fx * kz) * so + fy * q, z = kz * co + (fx * ky - fy * kx) * so + fz * q, X = ux * co + (fy * uz - fz * uy) * so + fx * p, Y = uy * co + (fz * ux - fx * uz) * so + fy * p; uz = uz * co + (fx * uy - fy * ux) * so + fz * p; kx = x; ky = y; kz = z; ux = X; uy = Y; }
  const e = kx * ux + ky * uy + kz * uz; kx -= e * ux; ky -= e * uy; kz -= e * uz; l = 1 / (sqrt(kx * kx + ky * ky + kz * kz) || 1); frame(T1, ux, uy, uz, kx * l, ky * l, kz * l); frame(T0, fx, fy, fz, hx, hy, hz); Q[T0] = -Q[T0]; Q[T0 + 1] = -Q[T0 + 1]; Q[T0 + 2] = -Q[T0 + 2]; mul(T0, T0, T1); WRIST[0] = Q[T0]; WRIST[1] = Q[T0 + 1]; WRIST[2] = Q[T0 + 2]; WRIST[3] = Q[T0 + 3]; WRIST[4] = fx; WRIST[5] = fy; WRIST[6] = fz; WRIST[7] = hx; WRIST[8] = hy; WRIST[9] = hz;
}

/** channels to bones: a rotation from rest for each, then the pelvis offset. The hands must already be turns from the forearm (see wrist) at arm + 9..12. `far` leaves the fingers with the hand */
export function solve(r: Rig, c: Float32Array | Float64Array, out: Float32Array, far = false, o = 0) {
  Q[3] = 1; Q[0] = Q[1] = Q[2] = 0; const most = 0.9985; c[C.pz] = least(least(c[C.pz], hang(r, c, 0, r.L * most), 0.008), hang(r, c, 1, r.L * most), 0.008); trunk(r, c);
  for (let s = 0; s < 2; s++) {
    const t = THIGH[s], g = r.leg[s], f = C.foot + s * FOOT, y = c[f + 3], ky = y * 0.6 + c[C.pw] * 0.4 + c[f + 7], h = t * 3; place(r, t, 1); ik(P[h], P[h + 1], P[h + 2], c[f], c[f + 1], c[f + 2], sin(ky), -cos(ky), 0.12, g.a, g.b);
    frame(T0, K[0], K[1], K[2], K[6], K[7], K[8]); mulBy(t * 4, T0, g.rt); frame(T0, K[3], K[4], K[5], K[6], K[7], K[8]); mulBy(t * 4 + 4, T0, g.rs); V[2] = g.a; limb(t + 1, t, 0); V[2] = g.b; limb(t + 2, t + 1, 1);
    Q[T1] = Q[T1 + 1] = 0; Q[T1 + 2] = g.sy; Q[T1 + 3] = g.cy; euler(T0, y, c[f + 4], c[f + 5]); mul(t * 4 + 8, T0, T1); euler(T0, y, c[f + 6], c[f + 5]); mul(t * 4 + 12, T0, T1); place(r, t + 3, t + 2);
    const b = CLAV[s], a = C.arm + s * ARM, m = r.arm[s], sg = s ? -1 : 1, S = (b + 1) * 3, H = (b + 3) * 4; turn(16, c[a + 3], c[a + 4], c[a + 5]); const ex = V[0], ey = V[1], ez = V[2]; turn(16, c[a], c[a + 1], c[a + 2]);
    ik(P[S], P[S + 1], P[S + 2], P[S] + V[0], P[S + 1] + V[1], P[S + 2] + V[2], ex, ey, ez, m.a, m.b, 0.016 * (m.a + m.b)); const fx = K[3], fy = K[4], fz = K[5], hx = K[6], hy = K[7], hz = K[8];
    frame(T0, K[0], K[1], K[2], hx, hy, hz); mulBy(b * 4 + 4, T0, m.ru); V[2] = m.a; limb(b + 2, b + 1, 0); V[2] = m.b; limb(b + 3, b + 2, 1);
    // the hand hangs off the forearm by the turn worked out in wrist()
    frame(T0, fx, fy, fz, hx, hy, hz); Q[T1] = c[a + 9]; Q[T1 + 1] = c[a + 10]; Q[T1 + 2] = c[a + 11]; Q[T1 + 3] = c[a + 12]; mul(T0, T0, T1); turn(T0, 0, 1, 0); const kx = V[0], ky2 = V[1], kz = V[2], nx0 = hy * fz - hz * fy, ny0 = hz * fx - hx * fz, nz0 = hx * fy - hy * fx;
    mulBy(H, T0, m.rh);
    // half the turn of the hand happens in the forearm
    const an = atan2(kx * hx + ky2 * hy + kz * hz, kx * nx0 + ky2 * ny0 + kz * nz0), tw = 0.5 * ((an > 2.2 ? (Math.PI - an) * 2.34 : an < -2.2 ? (-Math.PI - an) * 2.34 : an) - m.twist), ct = cos(tw), st = sin(tw); frame(T0, fx, fy, fz, hx * ct - nx0 * st, hy * ct - ny0 * st, hz * ct - nz0 * st); mulBy(b * 4 + 8, T0, m.rf);
    if (far) { for (let i = 4; i < 19; i++) for (let j = 0; j < 4; j++) Q[(b + i) * 4 + j] = Q[H + j]; continue; }
    const cu = C.fing + s * FING, dg = C.dig + s * DIG, kx0 = m.k[0], ky0 = m.k[1], kz0 = m.k[2]; for (let i = 0; i < 4; i++) { axis(T1, m.n[0], m.n[1], m.n[2], -sg * m.fan[i] * c[cu + 4]); mul(T1, H, T1); const e = c[cu + (i === 0 ? 0 : 1)] * (i === 2 ? 1.1 : i === 3 ? 1.17 : 1), e0 = e + c[dg + i], e1 = e + c[dg + 4 + i]; for (let j = 0; j < 3; j++) { const q = b + FINGERS[i] + j; axis(T0, kx0, ky0, kz0, -sg * (e0 * 0.8 + e1 * (j === 0 ? 0 : j === 1 ? 1.1 : 1.8) - m.cum[i * 3 + j])); mul(q * 4, T1, T0); } }
    axis(T0, m.d[0], m.d[1], m.d[2], sg * (c[cu + 2] + c[dg + 8])); axis(T1, m.n[0], m.n[1], m.n[2], -sg * (c[cu + 3] + c[dg + 9])); mul(T1, T0, T1); mul((b + THUMB) * 4, H, T1); axis(T0, m.n[0], m.n[1], m.n[2], -sg * (c[cu + 3] + c[dg + 9] * 1.3) * 0.8); mul(T1, T1, T0); mul((b + THUMB + 1) * 4, H, T1); mul(T1, T1, T0); mul((b + THUMB + 2) * 4, H, T1);
  }
  const at = r.at; for (let i = 0; i < N; i++) { const a = o + at[i] * 4, q = i * 4; out[a] = Q[q]; out[a + 1] = Q[q + 1]; out[a + 2] = Q[q + 2]; out[a + 3] = Q[q + 3]; }
  for (let i = 0; i < r.extra.length; i++) { const e = r.extra[i], a = o + e * 4, p = o + r.parent[e] * 4; if (p < o) { out[a] = out[a + 1] = out[a + 2] = 0; out[a + 3] = 1; } else for (let j = 0; j < 4; j++) out[a + j] = out[p + j]; }
  const e = o + r.n * 4; out[e] = P[3] - r.rest[3]; out[e + 1] = P[4] - r.rest[4]; out[e + 2] = P[5] - r.rest[5];
}

const W = new Float64Array(512 * 3);
/** pose to skinning matrices, bone world * inverse rest: 3 rows of 4 per bone (12 floats, for a texture), or columns of a mat4 with `mat4` (16 floats, for uniforms) */
export function skin(r: Rig, pose: Float32Array, out: Float32Array, mat4 = false, o = 0, from = 0) {
  const n = r.n, h = r.head, e = from + n * 4, par = r.parent;
  for (let i = 0; i < n; i++) {
    const a = i * 3, q = from + i * 4, p = par[i], x = pose[q], y = pose[q + 1], z = pose[q + 2], w = pose[q + 3];
    if (p < 0) { W[a] = h[a]; W[a + 1] = h[a + 1]; W[a + 2] = h[a + 2]; } else { const b = p * 3, k = from + p * 4, vx = h[a] - h[b], vy = h[a + 1] - h[b + 1], vz = h[a + 2] - h[b + 2], c = pose[k], d = pose[k + 1], f = pose[k + 2], g = pose[k + 3], tx = 2 * (d * vz - f * vy), ty = 2 * (f * vx - c * vz), tz = 2 * (c * vy - d * vx); W[a] = W[b] + vx + g * tx + d * tz - f * ty; W[a + 1] = W[b + 1] + vy + g * ty + f * tx - c * tz; W[a + 2] = W[b + 2] + vz + g * tz + c * ty - d * tx; if (i === r.at[PEL]) { W[a] += pose[e]; W[a + 1] += pose[e + 1]; W[a + 2] += pose[e + 2]; } }
    const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y - z * w), m2 = 2 * (x * z + y * w), m4 = 2 * (x * y + z * w), m5 = 1 - 2 * (x * x + z * z), m6 = 2 * (y * z - x * w), m8 = 2 * (x * z - y * w), m9 = 2 * (y * z + x * w), m10 = 1 - 2 * (x * x + y * y), hx = h[a], hy = h[a + 1], hz = h[a + 2], m3 = W[a] - m0 * hx - m1 * hy - m2 * hz, m7 = W[a + 1] - m4 * hx - m5 * hy - m6 * hz, m11 = W[a + 2] - m8 * hx - m9 * hy - m10 * hz;
    if (mat4) { const k = o + i * 16; out[k] = m0; out[k + 1] = m4; out[k + 2] = m8; out[k + 3] = 0; out[k + 4] = m1; out[k + 5] = m5; out[k + 6] = m9; out[k + 7] = 0; out[k + 8] = m2; out[k + 9] = m6; out[k + 10] = m10; out[k + 11] = 0; out[k + 12] = m3; out[k + 13] = m7; out[k + 14] = m11; out[k + 15] = 1; }
    else { const k = o + i * 12; out[k] = m0; out[k + 1] = m1; out[k + 2] = m2; out[k + 3] = m3; out[k + 4] = m4; out[k + 5] = m5; out[k + 6] = m6; out[k + 7] = m7; out[k + 8] = m8; out[k + 9] = m9; out[k + 10] = m10; out[k + 11] = m11; }
  }
}

// ---- a hand closing on a thing ----
/** what a hand can close on: a glass from the side, a bowl from underneath, a spoon by its handle, a bowl by its flank with the other hand opposite, the handle of a tap right round it, and the same for somebody you sit beside, in a whole fist */
export type Held = 'glass' | 'bowl' | 'spoon' | 'flank' | 'handle' | 'lever';
/** how one person's hand holds it. All in the hand's own axes from the wrist: along the fingers, towards the thumb, out of the palm */
export interface Grip { /** the thing's origin */ at: number[]; /** its up; for the spoon the way it points */ up: number[]; /** each finger's base joint and middle joint (first, middle, little, ring), the thumb across and along, fingers closed */ base: number[]; mid: number[]; thumb: number[]; close: number }
/** the skin of the left hand in those axes: each point, its four bones (0 the hand, then three to a finger, the thumb last) and their weights */
export interface Skin { v: Float32Array; b: Uint8Array; w: Float32Array; joint: number[][]; of: number[][] }
/** half outlines, radius and height, of the round things */
const GLASS = [[0, -0.06], [0.027, -0.06], [0.0304, 0.02], [0.032, 0.06], [0, 0.06]], BOWL = [[0, 0], [0.03, 0], [0.031, 0.008], [0.047, 0.02], [0.058, 0.036], [0.0605, 0.041], [0.064, 0.055], [0, 0.055]], HANDLE = [[0, -0.045], [0.016, -0.045], [0.016, 0.045], [0, 0.045]];
/** how far outside an outline a place is, metres; less than nothing inside */
function outside(L: number[][], r: number, z: number) { let best = 81, inn = false; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[i + 1 < L.length ? i + 1 : 0], x = b[0] - a[0], y = b[1] - a[1]; if (a[0] || b[0]) { const p = r - a[0], q = z - a[1], w = (p * x + q * y) / (x * x + y * y), t = w < 0 ? 0 : w > 1 ? 1 : w, e = p - x * t, f = q - y * t, d = e * e + f * f; if (d < best) best = d; } if (a[1] > z !== b[1] > z && r < a[0] + (z - a[1]) / y * x) inn = !inn; } best = sqrt(best); return inn ? -best : best; }
/** the same for a thing standing at `at` with its up along `up` */
export function clear(what: Held, at: ArrayLike<number>, up: ArrayLike<number>, x: number, y: number, z: number) { x -= at[0]; y -= at[1]; z -= at[2]; const h = x * up[0] + y * up[1] + z * up[2]; return outside(what === 'glass' ? GLASS : what === 'handle' || what === 'lever' ? HANDLE : BOWL, sqrt(max(0, x * x + y * y + z * z - h * h)), h); }

/** collect it off the mesh in the rest pose */
export function handSkin(r: Rig, v: Float32Array, stride: number, bone: number, weight: number): Skin {
  const m = r.arm[0], c = CLAV[0] + 3, ids = [c, ...[...FINGERS, THUMB].flatMap((o) => [0, 1, 2].map((j) => CLAV[0] + o + j))], own = new Map(ids.map((n, i) => [r.at[n], i])), W0 = [r.rest[c * 3], r.rest[c * 3 + 1], r.rest[c * 3 + 2]], put = (x: number, y: number, z: number) => { const u = [x - W0[0], y - W0[1], z - W0[2]]; return [dot(u, m.d), dot(u, m.k), dot(u, m.n)]; }, V0: number[] = [], B: number[] = [], K0: number[] = [], of: number[][] = [[], [], [], [], [], []];
  for (let i = 0; i < v.length; i += stride) { let w = 0, b = 0; for (let j = 0; j < 4; j++) if (v[i + weight + j] > w) { w = v[i + weight + j]; b = v[i + bone + j]; } if (!own.has(b)) continue; const n = V0.length / 3; V0.push(...put(v[i], v[i + 1], v[i + 2])); const seen = new Set<number>(); for (let j = 0; j < 4; j++) { const q = v[i + weight + j], a = own.get(v[i + bone + j]) ?? 0; B.push(a); K0.push(q); if (q > 0.02 && a) seen.add(1 + floor3(a)); } if (seen.size) seen.forEach((f) => of[f].push(n)); else of[0].push(n); }
  return { v: Float32Array.from(V0), b: Uint8Array.from(B), w: Float32Array.from(K0), joint: ids.map((n) => put(r.rest[n * 3], r.rest[n * 3 + 1], r.rest[n * 3 + 2])), of };
}
const floor3 = (a: number) => Math.floor((a - 1) / 3), about = (x: number, a: number) => { const c = cos(a), s = sin(a); return x === 0 ? [1, 0, 0, 0, c, -s, 0, s, c] : x === 1 ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1]; }, times = (a: number[], b: number[]) => { const o = new Array<number>(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; }, by = (m: number[], v: number[]) => [0, 3, 6].map((i) => m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2]);
/** the points of one finger (0 first .. 3 ring, 4 thumb) with its joints like this: the same sums as solve() */
export function finger(r: Rig, h: Skin, i: number, a: number, b: number, close: number, out: number[][], few?: number[]) {
  const m = r.arm[0], R: number[][] = [], J: number[][] = [], at = 1 + i * 3; if (i < 4) { const F = about(2, -m.fan[i] * close); for (let j = 0; j < 3; j++) R.push(times(F, about(1, -(a * 0.8 + b * (j === 0 ? 0 : j === 1 ? 1.1 : 1.8) - m.cum[i * 3 + j])))); } else { const B = about(2, -b * 0.8); R.push(times(about(0, a), about(2, -b))); R.push(times(R[0], B)); R.push(times(R[1], B)); }
  J.push(h.joint[at]); for (let j = 1; j < 3; j++) { const u = by(R[j - 1], sub(h.joint[at + j], h.joint[at + j - 1])); J.push(J[j - 1].map((x, q) => x + u[q])); }
  const use = few ?? h.of[i + 1]; use.forEach((n, q) => { const p = (out[q] ??= [0, 0, 0]), x = h.v[n * 3], y = h.v[n * 3 + 1], z = h.v[n * 3 + 2]; let X = 0, Y = 0, Z = 0; for (let k = 0; k < 4; k++) { const w = h.w[n * 4 + k], e = h.b[n * 4 + k] - at; if (!w) continue; if (e < 0 || e > 2) { X += w * x; Y += w * y; Z += w * z; continue; } const g = R[e], j = h.joint[at + e], c = J[e], dx = x - j[0], dy = y - j[1], dz = z - j[2]; X += w * (c[0] + g[0] * dx + g[1] * dy + g[2] * dz); Y += w * (c[1] + g[3] * dx + g[4] * dy + g[5] * dz); Z += w * (c[2] + g[6] * dx + g[7] * dy + g[8] * dz); } p[0] = X; p[1] = Y; p[2] = Z; }); out.length = use.length; return out;
}
/** the last joint's share of a point */
export const tipOf = (h: Skin, i: number) => h.of[i + 1].map((n) => { let w = 0; for (let k = 0; k < 4; k++) if (h.b[n * 4 + k] === 3 + i * 3) w += h.w[n * 4 + k]; return w > 0.5; });
/** close this person's hand on a thing: it is slid against the palm, then every finger is bent until the skin just touches, the way that brings the tip nearest. Worked out once a person */
export function grasp(r: Rig, what: Held): Grip { while (!ready(r, what)); return r.grips![what]!; }
/** the same a little at a time, a finger a call, so that no frame waits for it. True once it is there */
export function ready(r: Rig, what: Held): boolean { if ((r.grips ??= {})[what]) return true; const w = ((r.work ??= {})[what] ??= close(r, what)), q = w.next(); if (!q.done) return false; r.grips[what] = q.value; delete r.work[what]; return true; }
function* close(r: Rig, what: Held): Generator<undefined, Grip> {
  const h = r.skin, L = hypot(r.off[(CLAV[0] + 7) * 3], r.off[(CLAV[0] + 7) * 3 + 1], r.off[(CLAV[0] + 7) * 3 + 2]), pts: number[][] = [], skin = 0.0006;
  if (what === 'spoon') return yield* pinch(r, L);
  const g: Grip = what === 'glass' ? { at: [1.02 * L, 0.012, 0.05], up: [0.3, 0.954, 0], base: [0.6, 0.6, 0.6, 0.6], mid: [0.7, 0.7, 0.7, 0.7], thumb: [0.5, 0.3], close: 1.1 } : what === 'handle' ? { at: [0.9 * L, 0.002, 0.034], up: [0.25, 0.968, 0], base: [1.1, 1.1, 1.1, 1.1], mid: [1.1, 1.1, 1.1, 1.1], thumb: [0.5, 0.3], close: 1.2 } : what === 'lever' ? { at: [0.85 * L, -0.01, 0.034], up: [0, 1, 0], base: [1.1, 1.1, 1.1, 1.1], mid: [1.1, 1.1, 1.1, 1.1], thumb: [0.5, 0.3], close: 1.2 } : what === 'bowl' ? { at: [0.98 * L, -0.004, 0.02], up: [0, 0.48, 0.877], base: [0.1, 0.1, 0.1, 0.1], mid: [0.4, 0.4, 0.4, 0.4], thumb: [0, 0], close: 0.7 } : { at: [1.12 * L, 0, 0.05], up: [0, 0.87, 0.493], base: [0.3, 0.3, 0.3, 0.3], mid: [0.5, 0.5, 0.5, 0.5], thumb: [0, 0.2], close: 0.9 }; if (!h) return g;
  const open = [0, 1, 2, 3].flatMap((i) => finger(r, h, i, -0.15, 0.1, g.close, [])), slide = what === 'flank' ? [0, -0.493, 0.87] : [0, 0, 1], from = [...g.at], gap = 0.0012; from[2] = what === 'flank' ? 0.0 : 0; const lies = (q: number) => { let d = 9; const at = from.map((x, i) => x + slide[i] * q); for (const n of h.of[0]) d = min(d, clear(what, at, g.up, h.v[n * 3], h.v[n * 3 + 1], h.v[n * 3 + 2])); for (const p of open) d = min(d, clear(what, at, g.up, p[0], p[1], p[2])); return d; }; yield; let lo = 0, hi = 0.13; for (let i = 0; i < 12; i++) { const q = (lo + hi) / 2; if (lies(q) < gap) lo = q; else hi = q; if (i % 4 === 3) yield; } g.at = from.map((x, i) => x + slide[i] * hi); yield;
  for (let i = 0; i < 5; i++) {
    const tip = tipOf(h, i), thumb = i === 4, far = (a: number, b: number, tips: boolean) => { finger(r, h, i, a, b, g.close, pts); let d = 9; for (let q = 0; q < pts.length; q++) if (!tips || tip[q]) { const p = pts[q]; d = min(d, clear(what, g.at, g.up, p[0], p[1], p[2])); if (!tips && d < skin) return d; } return d; }; let best = 9;
    let mid = 0; for (let n = 0; n < 6; n++) { if (n % 2 === 0) yield; const b = n < 4 ? (thumb ? -0.1 + n * 0.25 : 0.2 + n * 0.36) : mid + (n === 4 ? -1 : 1) * (thumb ? 0.1 : 0.15); let lo = thumb ? -1.3 : -0.35, a = lo; if (far(lo, b, false) < skin) continue; const step = 0.3, end = thumb ? 1.1 : 1.5; while (a < end && far(a + step, b, false) >= skin) a += step; lo = a; let hi = a + step; const met = a < end; if (!met) lo = thumb ? 0 : 0.5; else for (let q = 0; q < 6; q++) { const x = (lo + hi) / 2; if (far(x, b, false) < skin) hi = x; else lo = x; } const score = far(lo, b, true) + (met ? 0 : 0.05) + (thumb ? 0.002 * abs(b - 0.25) : 0.003 * abs(b - max(0.25, lo))); if (score < best) { best = score; if (n < 4) mid = b; if (thumb) g.thumb = [lo, b]; else { g.base[i] = lo; g.mid[i] = b; } } } yield;
  }
  if (what === 'lever') { // in a fist the thumb comes round the other side, against the fingers: the pad on the handle well below its end, and nothing of the thumb inside it
    const tip = tipOf(h, 4); let best = 9; for (let a = -0.3; a <= 0.301; a += 0.1) { yield; for (let b = 0.7; b <= 1.201; b += 0.05) { finger(r, h, 4, a, b, g.close, pts); let into = 9, near = 9, low = 0, x = 0, z = 0; for (let q = 0; q < pts.length; q++) { const p = pts[q], d = clear(what, g.at, g.up, p[0], p[1], p[2]); into = min(into, d); if (tip[q] && d < near) { near = d; x = p[0] - g.at[0]; low = p[1] - g.at[1]; z = p[2] - g.at[2]; } } if (into < -0.0015 || x > 0 || z < 0) continue; const score = abs(near) + max(0, abs(low) - 0.025); if (score < best) { best = score; g.thumb = [a, b]; } } }
  }
  return g;
}
/** a flat handle lying on the side of the first finger with the thumb on top of it, the other fingers curled under */
function* pinch(r: Rig, L: number): Generator<undefined, Grip> {
  const g: Grip = { at: [1.2 * L, 0.02, 0.05], up: [0.8, 0.2, 0.56], base: [0.72, 0.9, 1.05, 1], mid: [0.8, 0.95, 1.1, 1.05], thumb: [0.6, 0.35], close: 1.35 }, h = r.skin; if (!h) return g; const F: number[][] = finger(r, h, 0, g.base[0], g.mid[0], g.close, []), all = tipOf(h, 0), T = F.filter((_, q) => all[q]), N0 = [0, 1, 0], low = T.map((p) => dot(p, N0)), cut = [...low].sort((a, b) => b - a)[Math.floor(low.length * 0.3)], pad = T.filter((_, q) => low[q] >= cut), P0 = [0, 1, 2].map((i) => pad.reduce((a, p) => a + p[i], 0) / pad.length), pts: number[][] = [], tip = tipOf(h, 4); let best = 9, H = P0;
  let a0 = 0.45, b0 = 0.4; for (const [n, st] of [[4, 0.24], [2, 0.1], [2, 0.04]]) { const ca = a0, cb = b0; for (let i = -n; i <= n; i++) { yield; for (let j = -Math.min(n, 3); j <= Math.min(n, 3); j++) { const a = ca + i * st, b = max(-0.25, cb + j * st); finger(r, h, 4, a, b, 1, pts); let into = 9, near = 9, q0 = 0; for (let q = 0; q < pts.length; q++) { const p = pts[q], x = p[0] - P0[0], y = p[1] - P0[1], w = p[2] - P0[2], z = x * N0[0] + y * N0[1] + w * N0[2], l2 = max(0, x * x + y * y + w * w - z * z); if (l2 < 0.000256 && z < into) { into = z; if (into < 0.0022) break; } if (tip[q]) { const e = sqrt(l2 + (z - 0.003) * (z - 0.003)); if (e < near) { near = e; q0 = q; } } } if (into < 0.0022) continue; if (near < best) { best = near; g.thumb = [a0 = a, b0 = b]; H = pts[q0].slice(); } } } }
  g.at = P0.map((x, i) => (x + N0[i] * 0.0016)); void H;
  // the handle runs back over the hand where there is most room for it
  const hand: number[][] = h.of[0].map((n) => [h.v[n * 3], h.v[n * 3 + 1], h.v[n * 3 + 2]]); for (let i = 1; i < 4; i++) hand.push(...finger(r, h, i, g.base[i], g.mid[i], g.close, [])); hand.push(...F.filter((_, q) => !all[q])); let most = -9; const x = unit(sub([1, 0, 0], N0.map((v) => v * N0[0]))), y = cross(N0, x);
  for (let a = -0.4; a <= 0.85; a += 0.1) { const e = x.map((v, i) => v * cos(a) - y[i] * sin(a)); let room = 9; for (const p of hand) { const u = p[0] - g.at[0], v = p[1] - g.at[1], w = p[2] - g.at[2], t = min(0.1, max(-0.05, u * e[0] + v * e[1] + w * e[2])), a = u - e[0] * t, b = v - e[1] * t, c = w - e[2] * t; room = min(room, a * a + b * b + c * c); } const score = min(sqrt(room), 0.009) - 0.004 * abs(a - 0.3); if (score > most) { most = score; g.up = e; } } return g;
}
