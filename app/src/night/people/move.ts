// How the people of the street move. No drawing in here, so it can be tested.
//
// THE CONTRACT
//   space    model space, metres: Z up, the person faces -Y, their left is +X, the origin is the ground under them.
//   place    a Mover walks itself about the ground in the same axes: m.x, m.y, m.z (ground height) and m.yaw, where yaw 0
//            faces -Y and + turns to their left. Draw them with Translate(x, y, z) * RotateZ(yaw) * skinned mesh.
//            For a world with Y up: X = x, Y = z, Z = -y, the same yaw about Y (facing +Z at 0). place() does it.
//   pose     Float32Array of size(rig) = bones * 4 + 4, in the order of the skeleton file:
//              [i*4 .. +3]   quaternion x y z w: how far bone i has turned from its rest pose, in MODEL space.
//                            world rotation = pose[i] * rest rotation. It is not relative to the parent.
//              [bones*4 ..]  how far the pelvis joint has moved from rest, x y z; then one spare float.
//            Joint places follow down the tree: child = parent + rotate(pose[parent], restHead[child] - restHead[parent]).
//   skin()   turns a pose into bone world * inverse rest: 12 floats a bone (3 rows, for a float texture) or 16 (mat4, columns).
//   use      const m = make(person, rig(skeleton.bones), { x, y, yaw }); each frame: step(m, want, dt); pose(m, buf); skin(m.rig, buf, mats);
//            pose() is a pure read of the Mover: call it when the person is on screen, never or often, the walk is the same.
//            stroll() is the far version: no state at all, a pure function of person and time, walking a straight line.
//   step, pose, skin and stroll make no arrays or objects (step makes three short closures for a foot in the air when `ground`
//   is given). The same seed and the same calls always give the same movement.
//   A wok cannot be stirred on a scooter: that act is ignored there.
//   held     with want.hold, or in 'eat', 'drink' and 'serve', after pose(), held(m, 'glass' | 'bowl' | 'spoon', out) gives its place as a matrix.
//   girth    rig(bones, 0, girth(bones, vertices)) reads the dressed body off the mesh, so hands lie on it. Without it the size is guessed.
//   eyes     m.eyes.yaw, .pitch (rad, against the head) and .shut (0..1): the eyes arrive before the head does.
//   bag      want.bag = { side, kg } hangs one from a hand; after pose(), bag(m, out) gives x y z of the handle and its lean forward and
//            to their left. That arm swings little; two-handed idles are left out and acts use the other hand.
//   phone    in the acts 'phone' and 'call', after pose(), phone(m, out) gives its place in the hand as a matrix (about 0.072 x 0.15 x 0.008 m).
//   real     want.real = { hands, talk, ... } is for somebody you sit with at a table: their trunk, neck and shoulders follow the clips in takes.ts, and
//            each hand is sent from place to place at the speeds measured on real people. Nobody without it is touched by any of that.
//   back     a speed below 0 (about -0.35) steps back, still facing `heading`.
import { actArms, actBody, drift, ease, fingers, hands, hangArm, holdArms, lively, holds, idleArms, LAST, measure, push, SCOOTER, spoonDip, tipped, strolls, seatArms, seatBody, waiHand, type Act, type Idle, type Sit } from './acts';
import { ARM, bent, C, DIG, flat, handAt, handSkin, girth as body, grasp, grip, ready, CH, FING, FOOT, hang, tuck, least, RAD, rig, skin, solve, trunk, WRIST, wrist, type Bone, type Girth, type Grip, type Rig } from './body';
import { drinking, gait, hips, life, run, strolled, take, type Life, type Real, type Take } from './takes';
import { hash, shoes, style, type Person, type Shoe, type Style } from './style';
export { clear, grasp, handAt, ready, JOINTS, NAMES, rig, skin, type Bone, type Girth, type Rig } from './body';
export type { Act, Sit } from './acts';
export type { Real, Spot } from './takes';
export type { Person, Shoe } from './style';

/** what the street asks of them this frame. Leave a thing out for its everyday value */
export interface Want {
  /** m/s; 0 stands, a little below 0 steps back. m.S.pace is their own easy pace */ speed?: number; /** which way to go or face, same as yaw */ heading?: number;
  /** a place to look at, in the ground's axes, eye height included */ look?: { x: number; y: number; z: number } | null;
  act?: Act; sit?: Sit; /** what the act is aimed at: angle from straight ahead (+ left), and up */ aim?: number; high?: number; /** wai: 0 everyday, 1 deep respect */ depth?: number;
  /** the vehicle they are on: lean (+ left, rad), acceleration m/s2, handlebar turn, throttle and brake 0..1 */ ride?: { lean?: number; accel?: number; steer?: number; gas?: number; brake?: number };
  /** height of the ground, for kerbs and steps */ ground?: (x: number, y: number) => number;
  /** something with handles hanging from a hand. Draw it at bag() */ bag?: { side: 0 | 1; kg?: number } | null; /** what they keep in hand between acts: a glass in one, or a bowl in one and its spoon in the other. Draw them at held() */ hold?: 'glass' | 'bowl' | null;
  /** -1 low .. 1 bright, 0..1 worn out */ mood?: number; tired?: number;
  /** while they talk with you: the head down (+) or up, and over to their left (+), rad, on top of everything else */ nod?: number; tilt?: number;
  /** the name of a recorded stride for their hips, back, shoulders, head and arms, see strolled() in takes.ts. Nobody has one unless it is asked for */ gait?: string | null;
  /** a table they sit at: how far in front of where they stand its edge is, and how high its top is, metres. Their hands rest on it */ desk?: { out: number; up: number; /** its radius, if it is round */ r?: number; /** only this hand is on it: 0 left, 1 right */ hand?: 0 | 1; /** where their own glass stands: to their left, forward, metres */ glass?: readonly [number, number] } | null; /** for 'reach' and 'cheers': where the hand goes, from where they stand: to their left, forward, up, metres */ at?: readonly [number, number, number] | null; /** only for somebody sitting at a table close to you: see takes.ts. With it `hold` and `act` are left out */ real?: Real | null;
}
interface Spring { p: number; v: number }
interface Foot { air: boolean; x: number; y: number; z: number; yaw: number; tx: number; ty: number; tz: number; tyaw: number; vx: number; vy: number; vz: number; vyaw: number; /** height it is making for, and how long it has been in two minds */ gz: number; wait: number; /** share of a full heel strike */ hs: number; ths: number; jit: number; nudge: number; /** the first step is a shorter one */ near: number; /** extra rise on to the toes, asked for and given */ need: number; over: Spring; hx: number; hy: number; hyaw: number }
export interface Mover {
  /** somebody you sit with: what the clips and their hands are doing */ real: Life | null; /** the recorded stride they walk with */ gait: Take | null;
  /** 0 to 1 while they gather themselves to set off */ ready: number; /** eyes against the head: yaw (+ left), pitch (+ down), rad, and how far shut, 0..1 */ eyes: { yaw: number; pitch: number; shut: number; next: number; gy: number };
  /** the bag in a hand (side 0 left, 1 right, -1 none): its swing forward and out to their left, rad. bag() places it */ bag: { side: number; kg: number; fwd: Spring; out: Spring; hy: number; hx: number };
  /** what is in hand, which hand has the glass or the bowl, how long, how far the glass or the spoon is tipped, and how each hand closes */ hold: 'glass' | 'bowl' | null; holder: number; held: number; tip: Spring; grab: (Grip | null)[];
  person: Person; rig: Rig; S: Style; shoe: Shoe; id: number; t: number; /** where they are in a breath */ lungs: number;
  x: number; y: number; z: number; yaw: number; v: number; va: number; wr: number; /** walk cycle, 0..1 from the left heel landing, and cycles a second */ phase: number; rate: number; on: boolean; turning: boolean; on_: Spring; act_: Spring; shift: Spring; shiftTo: number; lz: Spring; /** a step up or down on its way */ drop: Spring; /** how far the body is let down for the next foot */ sink: Spring; sinkTo: number; foot: Foot[]; first: number;
  look: { yaw: number; pitch: number; vy: number; vp: number; gy: number; gp: number }; surge: Spring; jolt: Spring; ride: Spring; steer: number; gas: number; brake: number; turnLean: Spring; aim_: Spring; mood: Spring; tired: Spring; settled: number;
  act: Act; asked: Act; sit: Sit; idle: Idle; side: number; since: { act: number; sit: number; idle: number }; next: { shift: number; idle: number; look: number }; aim: number; high: number; depth: number; /** an act waiting for the arms to come undone, and for how long; and whether the one going on was kept waiting */ due: Act; undo: number; late: boolean; arm: number; flair: number; /** laughs behind a hand */ shyly: boolean; /** want.nod and want.tilt, as last asked for */ nodding: number; tilting: number; rise: number;
  /** height of the stool or chair, distance to the wall behind, the scooter, the wok */ seat: number; wall: number; bike: typeof SCOOTER; wok: number[]; seed: number;
  desk: { out: number; up: number; r?: number; hand?: 0 | 1; glass?: readonly [number, number] } | null; at3: readonly [number, number, number] | null;
  /** channels: now aimed at, before that, given out, its speed; and what is still being carried over from the last change */ c: Float64Array; b: Float64Array; o: Float64Array; ov: Float64Array; x0: Float64Array; /** and how soon its speed is spent */ lv: Float64Array; v0: Float64Array; at: Float64Array; len: Float64Array; /** each elbow: where it points and how fast it swings; and how far a hand bows out on its way */ elbow: Float64Array; arc: Float64Array; /** each hand: its turn from the forearm, and how fast that is turning */ wrist: Float64Array; /** each finger, and the thumb: where its own joints are and how fast they turn */ digit: Float64Array;
}
const { min, max, sin, cos, abs, floor, sqrt, PI, hypot } = Math, TAU = PI * 2, clamp = (v: number, a: number, b: number) => min(b, max(a, v)), wrap = (a: number) => a - TAU * floor((a + PI) / TAU), frac = (a: number) => a - floor(a), smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const spring = (o: Spring, to: number, w: number, dt: number) => { const e = Math.exp(-w * dt), d = o.p - to, k = (o.v + w * d) * dt; o.v = (o.v - w * k) * e; o.p = to + (d + k) * e; }; // exact, critically damped: safe at any dt
/** the same but loose, so that it goes a little past and settles: `z` 1 is dead, 0.5 lively */
const loose = (o: Spring, to: number, w: number, z: number, dt: number) => { const r = w * sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = cos(r * dt), s = sin(r * dt), d = o.p - to, k = (o.v + z * w * d) / r; o.p = to + e * (d * c + k * s); o.v = e * (o.v * c - (z * w * k + r * d) * s); };
const roll = (m: Mover) => hash((m.seed = (m.seed + 1) | 0) * 31 + m.id);
export const size = (r: Rig) => r.n * 4 + 4;

/** the dressed body off the mesh, and the thickness of the hand: the left one is laid out as for a wai, and the skin says how far from the wrist, and at what lean, the heel of the hand and the fingers both reach the middle line */
export function girth(bones: Bone[], v: Float32Array, stride = 23, bone = 15, weight = 19, /** the finest skin they have, laid out the same: hands close on things with that one, for it is the one that is seen from close to */ fine = v): Girth {
  const r = rig(bones), c = new Float64Array(CH), q = new Float32Array(size(r)), M = new Float32Array(r.n * 12), h = r.names.indexOf('hand_l'), A = r.arm[0], own = r.names.map((n) => /^(hand|index|middle|ring|pinky|thumb).*_l$/.test(n)), j = r.names.indexOf('middle_01_l') * 3, L = hypot(r.head[j] - r.head[h * 3], r.head[j + 1] - r.head[h * 3 + 1], r.head[j + 2] - r.head[h * 3 + 2]);
  c[C.pz] = 0.9; c[C.py] = r.rest[4]; for (let s = 0; s < 2; s++) { const a = C.arm + s * ARM, f = C.foot + s * FOOT; c[f] = s ? -0.1 : 0.1; c[f + 2] = 0.1; c[a + 1] = -0.2; c[a + 2] = -0.3; c[a + 3] = s ? -1 : 1; c[a + 12] = 1; waiHand(c, s); } solve(r, c, q); skin(r, q, M);
  const o = h * 12, at = (b: number, x: number, y: number, z: number, i: number) => M[b * 12 + i * 4] * x + M[b * 12 + i * 4 + 1] * y + M[b * 12 + i * 4 + 2] * z + M[b * 12 + i * 4 + 3], turned = (u: number[]) => [0, 4, 8].map((i) => M[o + i] * u[0] + M[o + i + 1] * u[1] + M[o + i + 2] * u[2]), W = [0, 1, 2].map((i) => at(h, r.head[h * 3], r.head[h * 3 + 1], r.head[h * 3 + 2], i)), d = turned(A.d), n = turned(A.n), pts: number[] = [];
  for (let i = 0; i < v.length; i += stride) { let b = 0, w = 0; for (let k = 0; k < 4; k++) if (v[i + weight + k] > w) { w = v[i + weight + k]; b = v[i + bone + k]; } if (!own[b]) continue; let x = 0, y = 0; for (let k = 0; k < 4; k++) { const f = v[i + weight + k]; if (f) for (let a = 0; a < 3; a++) { const p = at(v[i + bone + k], v[i], v[i + 1], v[i + 2], a) - W[a]; x += f * p * d[a]; y += f * p * n[a]; } } pts.push(x, y); }
  const reach = (t: number, fing: boolean) => { let m = 0; for (let i = 0; i < pts.length; i += 2) if (pts[i] > L !== !fing) m = max(m, pts[i + 1] * cos(t) + pts[i] * sin(t)); return m; }; let lo = -0.05, hi = 0.3; for (let i = 0; i < 16; i++) { const t = (lo + hi) / 2; if (reach(t, true) < reach(t, false)) lo = t; else hi = t; }
  return { ...body(bones, v, stride, bone, weight), palms: [reach(lo, false) - 0.0004, 1.02 * sin(lo)], lip: lips(bones, v, stride, bone, weight), skin: handSkin(r, fine, stride, bone, weight) };
}
/** the outline of the face down its middle: below the nose the lips meet in the first hollow, and the lower lip is the next thing to stand out */
function lips(bones: Bone[], v: Float32Array, stride: number, bone: number, weight: number) {
  const b = bones.findIndex((q) => q.name === 'head'), H = bones[b].head, k = H[2] / 1.45, st = 0.001, top = 0.04, out = new Float64Array(120).fill(-1); // from 40 mm above the joint, a millimetre a step
  for (let i = 0; i < v.length; i += stride) { if (abs(v[i]) > 0.005 * k) continue; let w = 0, c = 0; for (let j = 0; j < 4; j++) if (v[i + weight + j] > w) { w = v[i + weight + j]; c = v[i + bone + j]; } const q = Math.round((H[2] + top - v[i + 2]) / st); if (c === b && q >= 0 && q < 120) out[q] = max(out[q], H[1] - v[i + 1]); }
  const at = (q: number) => { let m = -1; for (let j = q - 1; j <= q + 1; j++) m = max(m, out[j] ?? -1); return m; }; let nose = 6; for (let q = 6; q < 52; q++) if (out[q] > out[nose]) nose = q; for (let q = nose + 27; q < nose + 52; q++) { const y = out[q]; if (y < 0) continue; let up = 0, down = 0, where = q; for (let j = q - 9; j < q; j++) up = max(up, at(j)); for (let j = q + 1; j < q + 13; j++) if (at(j) > down) { down = at(j); where = j; } if (up - y > 0.0012 && down - y > 0.0009 && y > up - 0.02) return [down, top - where * st, y, top - q * st]; }
  return [0.096 * k, -0.037 * k, 0.09 * k, -0.031 * k];
}

export function make(person: Person, r: Rig, o: { x?: number; y?: number; yaw?: number; shoe?: Shoe; sit?: Sit; seat?: number; wall?: number; bike?: Partial<typeof SCOOTER>; wok?: number[]; act?: Act; ground?: (x: number, y: number) => number } = {}): Mover {
  const shoe = o.shoe ?? shoes(person), S = style(person, r, shoe, 0, 0), sp = (p = 0): Spring => ({ p, v: 0 }), a = () => new Float64Array(CH), id = (person.seed * 733) | 0;
  const m: Mover = { real: null, gait: null, desk: null, at3: null, nodding: 0, tilting: 0, ready: 0, eyes: { yaw: 0, pitch: 0, shut: 0, next: 1 + 3 * hash(person.seed + 5), gy: 0 }, bag: { side: -1, kg: 0, fwd: sp(), out: sp(), hy: 0, hx: 0 }, hold: null, holder: 0, held: 0, tip: sp(), grab: [null, null], person, rig: r, S, shoe, id, t: hash(person.seed) * 500, lungs: hash(person.seed + 9) * TAU, x: o.x ?? 0, y: o.y ?? 0, z: 0, yaw: o.yaw ?? 0, v: 0, va: 0, wr: 0, phase: 0, rate: 0, on: false, turning: false, on_: sp(), act_: sp(), shift: sp(), shiftTo: 0, lz: sp(), drop: sp(), sink: sp(), sinkTo: 0, foot: [], first: 0, look: { yaw: 0, pitch: 0, vy: 0, vp: 0, gy: 0, gp: 0 }, surge: sp(), jolt: sp(), ride: sp(), steer: 0, gas: 0, brake: 0, turnLean: sp(), aim_: sp(), mood: sp(), tired: sp(), settled: 0, act: 'none', asked: 'none', sit: o.sit ?? 'stand', idle: 'hang', side: S.right, since: { act: 0, sit: 99, idle: 9 }, next: { shift: 0, idle: 0, look: 0 }, aim: 0, high: 0, depth: 0.3, due: 'none', undo: 0, late: false, arm: S.right, flair: hash(person.seed * 3 + 1), shyly: false, rise: 0, seat: o.seat ?? 0.44, wall: o.wall ?? 0.3, bike: { ...SCOOTER, ...o.bike }, wok: o.wok ?? [0, -0.52, 0.92], seed: person.seed * 1009, c: a(), b: a(), o: a(), ov: a(), x0: a(), lv: a().fill(1), v0: a(), at: a().fill(1), len: a().fill(1), elbow: new Float64Array(8), arc: new Float64Array(2), wrist: new Float64Array(12), digit: new Float64Array(DIG * 4) };
  m.shift.p = m.shiftTo = roll(m) < 0.5 ? -0.8 : 0.8; m.next.shift = 2 + roll(m) * 7; m.next.idle = 1 + roll(m) * 9; m.next.look = roll(m) * 3; m.phase = 0.05; m.idle = chooseIdle(m); if (o.act) { m.act = m.asked = o.act; m.since.act = 0.8; }
  for (let s = 0; s < 2; s++) { const f: Foot = { air: false, x: 0, y: 0, z: 0, yaw: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, vx: 0, vy: 0, vz: 0, vyaw: 0, gz: 0, wait: 0, hs: 1, ths: 1, jit: 0, nudge: 0, near: 1, need: 0, over: sp(), hx: 0, hy: 0, hyaw: 0 }; m.foot.push(f); stance(m, s); home(m, s, 0, 0, m.yaw, 0); f.x = f.tx = AT[0]; f.y = f.ty = AT[1]; f.yaw = f.tyaw = AT[2]; f.z = f.tz = o.ground?.(f.x, f.y) ?? 0; }
  m.z = m.lz.p = (m.foot[0].z + m.foot[1].z) / 2; aim(m); m.b.set(m.c); m.o.set(m.c); for (let s = 0; s < 2; s++) { for (let i = 0; i < 3; i++) m.elbow[s * 4 + i] = m.c[C.arm + s * ARM + 3 + i]; swing(m, s, 1 / 60); flick(m, s, 0); digits(m, s, 0); } return m;
}

// ---- feet on the ground ----
const AT = new Float64Array(3);
/** a fresh way of standing for one foot: a little forward or back, a little turned */
function stance(m: Mover, s: number) { const f = m.foot[s], k = m.S.k; f.hx = (roll(m) - 0.35) * 0.035 * k; f.hy = (roll(m) - 0.5) * 0.1 * k; f.hyaw = (4 + roll(m) * 9) * RAD; }
/** where this foot belongs for a body at root + ahead, facing yaw, walking w (0 standing .. 1) */
function home(m: Mover, s: number, dx: number, dy: number, yaw: number, w: number) { const f = m.foot[s], S = m.S, g = s ? -1 : 1, side = g * (S.half * w + (S.stand + f.hx) * (1 - w) + f.jit * w), fwd = f.hy * (1 - w); AT[0] = m.x + dx + cos(yaw) * side + sin(yaw) * fwd; AT[1] = m.y + dy + sin(yaw) * side - cos(yaw) * fwd; AT[2] = yaw + g * (S.toe[s] + f.hyaw * (1 - w)); }
/** how much of a full stride this is, and the share of the cycle a foot stays down */
const reach = (m: Mover) => sqrt(max(0, m.v) / m.S.root / 0.385), down = (m: Mover, v: number) => clamp(0.705 - 0.21 * (v / m.S.root) + m.S.duty, 0.58, 0.74), duty = (m: Mover) => down(m, m.v), part = (m: Mover, s: number) => frac(m.phase + (s ? 0.5 + m.S.limp : 0));

/** a foot through the air: it gathers speed, passes the standing leg just before the middle of the swing, and is slowing well before it lands */
const travel = (u: number) => u * u * (3 - 2 * u - 3 * EASY * (1 - u) ** 3), /** how far it takes its time to get going, or the knee jerks as the foot leaves */ EASY = 0.7;
/** ankle, turn and roll of a foot, written to the channels in model space */
function feet(m: Mover, c: Float64Array) {
  const S = m.S, D = duty(m), w = m.act_.p, big = reach(m), cs = cos(m.yaw), sn = sin(m.yaw), off = w * (0.27 + 0.73 * min(1.08, big)) * S.off, hit0 = w * min(1.2, big * big) * S.hit;
  for (let s = 0; s < 2; s++) {
    const f = m.foot[s], l = m.rig.leg[s], p = part(m, s), hit = hit0 * (f.air ? f.hs + (f.ths - f.hs) * smooth((p - D) / (1 - D) / 0.6) : f.hs), fall = PEEL * off * (1 - D) / ((1 - HEEL) * D); let x = f.x, y = f.y, z = f.z, yaw = f.yaw, pit = 0, toe = 0, piv = l.ball;
    if (!f.air) { const q = clamp(p / D, 0, 1); if (q < ROLL) { pit = toe = -hit * (1 - smooth(q / ROLL)); piv = -l.heel; } else if (q > HEEL) pit = off * ((q - HEEL) / (1 - HEEL)) ** PEEL; }
    else {
      const u = clamp((p - D) / (1 - D), 0, 1), h = travel(u), e = ease(u * 1.15), d = f.tz - f.z, far = hypot(f.tx - f.x, f.ty - f.y); x += (f.tx - x) * h; y += (f.ty - y) * h; yaw += wrap(f.tyaw - yaw) * smooth(u); piv = l.ball + (-l.heel - l.ball) * e;
      if (u < 0.62) { const r = u / 0.62, r2 = r * r, r3 = r2 * r, a = 2 * r3 - 3 * r2 + 1, b = r3 - 2 * r2 + r; pit = a * off + b * fall * 0.62 + (r3 - r2) * -1.05 * (off + hit) * 0.62; } else { const r = (u - 0.62) / 0.38, r2 = r * r, r3 = r2 * r; pit = (r3 - 2 * r2 + r) * -1.05 * (off + hit) * 0.38 - (3 * r2 - 2 * r3) * hit; }
      toe = pit > 0 ? pit * smooth(u / 0.24) : pit; const b = u * (1 - u), up = b * b * (1 - u) * 28.9; z += d * (d < 0 ? smooth((u - 0.12) / 0.88) : ease(u / 0.62)) + up * (S.lift * (0.75 + 0.45 * min(1, far / (S.L * 1.2))) + abs(d) * 0.35 * smooth(abs(d) / 0.05));
    }
    pit = pit > 0 ? least(pit + f.over.p, 1.15, 0.16) : pit + f.over.p; /* the ball of a foot bends about 60 degrees and no more */ if (f.air) toe += f.over.p * smooth((p - D) / (1 - D) / 0.5); const cp = cos(pit), sp = sin(pit), a = piv - piv * cp + l.up * sp, dx = x + sin(yaw) * a - m.x, dy = y - cos(yaw) * a - m.y, o = C.foot + s * FOOT; c[o] = dx * cs + dy * sn; c[o + 1] = -dx * sn + dy * cs; c[o + 2] = z + piv * sp + l.up * cp - m.z; c[o + 3] = wrap(yaw - m.yaw); c[o + 4] = pit; c[o + 5] = 0; c[o + 6] = toe; c[o + 7] = 0;
  }
}
const /** the share of its time down in which the foot rolls flat */ ROLL = 0.15, /** when the hips are highest: a little after they pass over the foot, so a leg lands long, gives as the weight comes on, and is long again (31 % of the stride in the recordings) */ CREST = 0.3, /** the least the hips rise and fall, or the person glides */ DIP = 0.022, /** when the heel starts to rise, as a share of the time the foot is down */ HEEL = 0.4, /** and how it gathers pace: 4 degrees up at 40 % of the stride, 9 at 45, 17 as the other foot lands, 30 at 55 (four recorded walks: 6, 9, 17, 30) */ PEEL = 2.9;
/** where the hips are in their rise and fall at this point of the stride, 0 lowest */
const risen = (p: number) => 0.5 + 0.5 * cos((p - CREST) * TAU * 2);
/** how low the leg left behind holds the hips, at the worst moment before its foot lets go */
function behind(m: Mover, v: number, stride: number, turn: number, rise: number) {
  const S = m.S, r = m.rig, l = r.leg[0], D = down(m, v), off = (0.27 + 0.73 * min(1.08, sqrt(v / S.root / 0.385))) * S.off; let low = 9;
  for (let i = 0; i < 3; i++) { const p = 0.5 + (D - 0.51) * i * 0.5, a = off * max(0, (p / D - HEEL) / (1 - HEEL)) ** PEEL, back = stride * (p - S.lead) - l.ball * (1 - cos(a)) - l.up * sin(a) - r.off[45 * 3] * sin(turn) - r.rest[45 * 3 + 1], R = r.L * 0.9994 * (1 - soft(p, D)); low = min(low, l.ball * sin(a) + l.up * cos(a) + sqrt(max(0.01, R * R - back * back)) - rise * risen(p) - 0.0); }
  return low - r.off[45 * 3] * sin(S.list) * 0.3;
}
/** the pelvis rides one smooth wave a step: highest over the standing leg, lowest with both feet down, as low as the landing leg needs */
function wave(m: Mover, v: number, ph: number, stride: number, hit: number, turn: number) {
  const r = m.rig, S = m.S, l = r.leg[0], top = l.up + bent(r, 0, S.knee + 0.035), hx = r.off[45 * 3], y = hx - S.half, D = down(m, v), rise = r.L * S.bob * 0.0265 * (v / r.L) ** 1.35; /* 2.7 % of a leg at one leg a second, 5 at 1.75: the recordings. The knee gives for the rest */
  // how low the leg coming down holds the hips: as it lands, and just before, when it reaches furthest. A knee lands bent by 18 degrees or so (16 to 25 in the recordings): nearly straight, it can only snap
  let land = 9; for (let i = 0; i < 3; i++) { const u = 1 - 0.07 * i, p = D + u * (1 - D), x = stride * (S.lead + 1 - p - 1 + travel(u)) - l.up * sin(hit) - l.heel * (1 - cos(hit)) - hx * sin(turn) + r.rest[45 * 3 + 1], R = r.L * (i ? 0.99 : 0.988); land = min(land, l.up * cos(hit) + l.heel * sin(hit) + sqrt(max(0.01, R * R - x * x - y * y)) - rise * risen(p)); }
  const low = least(least(land - hx * sin(S.list) * 0.45, behind(m, v, stride, turn, rise), 0.008), top - DIP * S.k * min(1, 0.3 + hit * 3), 0.01), high = least(top, low + rise, 0.006); return low + (high - low) * risen(ph) - r.off[45 * 3 + 2];
}
const high = (m: Mover, ph: number, stride: number, hit: number, turn: number) => (m.gait ? m.rig.rest[5] + hips(m.gait, ph, 2) * m.rig.L : wave(m, abs(m.v), ph, stride, hit, turn));
/** how much of the body this foot carries through the walk */
const load = (p: number, D: number) => (p < D - 0.5 ? smooth(p / (D - 0.5)) : p < 0.5 ? 1 : p < D ? 1 - smooth((p - 0.5) / (D - 0.5)) : 0);

/** a knee lets go a little before its foot leaves the ground, and is longer again to land */
const soft = (p: number, D: number) => 0.008 * smooth((p / D - 0.65) / 0.35) * (1 - smooth(((p - D) / (1 - D) - 0.5) / 0.5));
const bell = (u: number) => smooth(u / 0.3) * (1 - smooth((u - 0.7) / 0.3));

// ---- the whole body, as channels, from the state ----
function aim(m: Mover) {
  const c = m.c, S = m.S, r = m.rig, t = m.t, id = m.id, W = m.act_.p, D = duty(m), stand = 1 - W, lk = m.look, n1 = drift(id + 1, t * 0.35), n2 = drift(id + 2, t * 0.27), big = W * clamp(m.v / m.S.root / 0.385, 0, 1.25), a = m.phase * TAU, br = m.real && take('sit') ? 0 : sin(m.lungs + 0.4 * sin(t * 0.37)) * (0.8 + 0.4 * n1), sh = m.shift.p, gait = W * (0.35 + 0.65 * min(1.25, reach(m)));
  measure(m); feet(m, c); const f0 = C.foot, f1 = f0 + FOOT;
  // pelvis: towards the foot that holds it, the hip of the free leg sinks, and it turns with the stride
  const mx = (c[f0] + c[f1]) / 2, my = (c[f0 + 1] + c[f1 + 1]) / 2, half = abs(c[f0] - c[f1]) / 2; c[C.px] = stand * (mx + sh * half * 0.72 + 0.006 * n2) + W * S.sway * (1.25 - 0.3 * min(1, big)) * cos(a - 1.95) + m.turnLean.p * 0.12; c[C.py] = r.rest[4] + stand * (my - 0.012 * S.k - 0.02 * n1 * S.k) - gait * 0.008 * sin(2 * a - 0.5) - m.surge.p * 0.1;
  c[C.pw] = -S.twist * big * cos(a) + lk.yaw * 0.06 * stand + stand * sh * 0.05; c[C.pl] = -S.list * gait * sin(a + 0.44) - stand * sh * S.hip + m.turnLean.p * 0.5; c[C.pp] = S.tilt + 0.02 * gait * cos(2 * a - 0.4);
  // chest against the pelvis, head against both
  c[C.cw] = S.counter * big * (cos(a - 0.3) + 0.12 * sin(2 * a)) + lk.yaw * (0.12 + (m.real ? 0.16 : 0.1) * stand) /* at a table the chest comes round to somebody too */ + stand * 0.03 * n2; c[C.cl] = S.trunk * gait * cos(a - 1.85) + stand * (sh * S.hip * 0.45 + 0.012 * n1) + m.turnLean.p; c[C.cp] = S.lean + m.surge.p + gait * 0.026 * cos(2 * a - 0.9) - 0.012 * br + stand * 0.015 * n2; c[C.round] = S.round;
  c[C.hw] = lk.yaw + S.head * gait * 0.024 * cos(a - 0.3); c[C.hp] = S.chin + lk.pitch + S.head * gait * 0.018 * cos(2 * a - 5.0) /* down as the body goes up */ + m.surge.p * 0.25; c[C.hl] = S.cant + S.head * gait * 0.021 * cos(a - 0.6) + 0.02 * n1 - m.turnLean.p * 0.3 + lk.yaw * 0.04; c[C.neck] = S.poke;
  for (let s = 0; s < 2; s++) { c[C.clav + s * 2] = S.shUp[s] + 0.016 * br * (1 + S.up * 0.3) + 0.01 * gait * sin(2 * a); c[C.clav + s * 2 + 1] = S.shFwd + (s ? -1 : 1) * -0.022 * big * cos(a - 0.35); }
  if (m.bag.side >= 0) { const g = m.bag.side ? 1 : -1, h = min(1, 0.4 + 0.12 * m.bag.kg); c[C.cl] += -g * 0.035 * h; c[C.clav + m.bag.side * 2] -= 0.05 * h; c[C.clav + 2 - m.bag.side * 2] += 0.03 * h; }
  if (!seatBody(m, c)) { // stand on the legs: the height comes from the knee of whichever leg carries them
    let z = 0, k = 0; for (let s = 0; s < 2; s++) { const p = part(m, s), q = p / D, b = q < 0.55 ? sin(q * PI / 0.55) ** 2 : 0, w = (W * load(p, D) + stand * smooth(0.5 + (s ? -0.55 : 0.55) * sh)) * (m.sit === 'wall' && c[f0 + s * FOOT + 4] > 1 ? 0 : 1) + 1e-5; z += w * (hang(r, c, s, bent(r, s, S.knee + (m.sit === 'wall' ? 0.14 : 0) + S.give * W * min(1.2, reach(m)) * b)) - (m.foot[s].z + (m.foot[s].air ? (m.foot[s].tz - m.foot[s].z) * smooth((p - D) / (1 - D)) : 0) - m.lz.p)); k += w; }
    z /= k; const on = W * smooth(m.v / 0.5); if (on > 0) z += (high(m, m.phase, m.v / max(0.35, m.rate), W * min(1.2, reach(m) ** 2) * S.hit, S.twist * big) - z) * on; const k2 = 0.007 + 0.012 * W + 0.5 * m.drop.p, R = r.L * 0.9994;
    // a leg left behind goes further up on its toes; a leg in the air may lag its aim, and only holds the body down as it lands
    // and the body is already on its way down to where the landing foot can reach
    m.sinkTo = 0; for (let s = 0; s < 2; s++) if (m.foot[s].air) { const f = m.foot[s], l = r.leg[s], p = part(m, s), rem = (1 - p) / max(0.35, m.rate), cs = cos(m.yaw), sn = sin(m.yaw), hit = f.ths * W * min(1.2, reach(m) ** 2) * S.hit, dx = f.tx - m.x, dy = f.ty - m.y, d = dx * sn - dy * cs - m.v * rem - l.up * sin(hit) - l.heel * (1 - cos(hit)) - r.off[45 * 3] * sin(S.twist * big) + r.rest[45 * 3 + 1], q = min(R * 0.8, abs(d)), h = f.tz - m.lz.p + l.up * cos(hit) + l.heel * sin(hit) + sqrt(R * R - q * q) - r.off[45 * 3 + 2]; const due = on > 0 ? high(m, 0, m.v / max(0.35, m.rate), W * min(1.2, reach(m) ** 2) * S.hit, S.twist * big) : z, z1 = z + (due - z) * on; m.sinkTo = max(m.sinkTo, (z1 - least(z1, h, 0.012)) * smooth((p - D) / (1 - D) / 0.8) * W); }
    const free = z; z -= m.sink.p;
    let low = z; for (let s = 0; s < 2; s++) { const f = m.foot[s], p = part(m, s), h = hang(r, c, s, R * (1 - soft(p, D) * W)), u = f.air ? clamp((p - D) / (1 - D), 0, 1) : 0; f.need = !f.air && p > D * 0.35 && c[f0 + s * FOOT + 1] > c[C.py] ? min(0.27, 14 * max(0, free - h - 0.002)) : 0; low = least(low, h + 0.07 * bell(u), k2); } m.sinkTo = max(m.sinkTo, (free - low) * smooth((z - low) / 0.006)); c[C.pz] = low;
    for (let s = 0; s < 2; s++) if (m.foot[s].air) tuck(r, c, s, R * (1 - soft(part(m, s), D) * W), 0.07 * bell(clamp((part(m, s) - D) / (1 - D), 0, 1))); }
  actBody(m, c); if (m.real) lively(m, c); trunk(r, c);
  for (let s = 0; s < 2; s++) {
    const g = s ? 1 : -1, q = a - S.lag, held = m.bag.side === s ? min(1, 0.4 + 0.12 * m.bag.kg) : 0, amp = S.armA[s] * (1 - 0.7 * held) * big * (1 + 0.14 * drift(id + 5 + s, t * 0.4)), sw = g * cos(q), late = g * cos(q - 0.6); hangArm(c, s, S.armF + amp * (sw + 0.1 * cos(2 * q)) - m.surge.p * 0.9 + 0.02 * stand * drift(id + 7 + s, t * 0.3) + 0.015 * br, S.abd[s] + 0.05 * held + 0.012 * n1 + 0.012 * big * cos(2 * q), (S.elb[s] + S.elbA * big * (0.5 + 0.5 * late) * (1 - 0.6 * held)) * (1 - 0.7 * held) + 0.05 * stand * drift(id + 9 + s, t * 0.21), S.rho);
    const o = C.arm + s * ARM, kind = m.act === 'none' || m.act === 'laugh' || m.act === 'talk' || m.idle === 'hip' || m.idle === 'pocket' ? (held || ((m.bag.side >= 0 || m.hold) && TWO.has(m.idle)) ? 'hang' : m.idle) : 'hang'; c[o + 6] = S.pron + 0.12 * big * sw + 0.08 * drift(id + 11 + s, t * 0.25); c[o + 7] = 0.05; c[o + 8] = -0.03; for (let i = 9; i < 15; i++) c[o + i] = 0; const cu = S.curl + 0.07 * drift(id + 13 + s, t * 0.45) ; fingers(c, s, (cu * 0.72 + 0.09 * big * g * cos(q - 1.1)) * (1 - held) + 0.95 * held, (cu + 0.12 * big * g * cos(q - 1.3)) * (1 - held) + 1.02 * held, -0.32 + 0.74 * held, 0.24 + 0.16 * held + 0.04 * drift(id + 15 + s, t * 0.3), 1.5 - 0.55 * held); if (held) { c[o + 6] *= 1 - held; c[o + 8] = 0.03; }
    if (m.sit === 'stand' || m.sit === 'wall') idleArms(m, c, s, kind, s === m.side); else seatArms(m, c, s); m.grab[s] = null; if (m.real) continue;
    const walks = m.act === 'none' ? 0 : W * smooth((m.v - 0.1) / 0.35), left = walks > 0 ? 1 - walks * (1 - strolls(m, s)) : 1; if (left < 1) { for (let i = 0; i < ARM; i++) KEEP[i] = c[o + i]; for (let i = 0; i < FING; i++) KEEP[ARM + i] = c[C.fing + s * FING + i]; }
    if (holds(m, s)) { holdArms(m, c, s); continue; } actArms(m, c, s); if (left < 1) { for (let i = 0; i < ARM; i++) c[o + i] = KEEP[i] + (c[o + i] - KEEP[i]) * left; for (let i = 0; i < FING; i++) { const f = C.fing + s * FING + i; c[f] = KEEP[ARM + i] + (c[f] - KEEP[ARM + i]) * left; } }
  }
  if (m.gait && W > 0.001 && m.sit === 'stand') { BASE[0] = S.tilt; BASE[1] = S.lean + m.surge.p; BASE[2] = S.chin + lk.pitch + m.surge.p * 0.25; BASE[3] = S.cant; LENS[0] = r.arm[0].a; LENS[1] = r.arm[0].b; LENS[2] = r.arm[1].a; LENS[3] = r.arm[1].b; for (let s = 0; s < 2; s++) FREE[s] = m.act === 'none' && m.bag.side !== s && !holds(m, s) && (m.idle === 'hang' || m.S.carry === 'free'); strolled(m.gait, m.phase, W, r.L, lk.yaw, LENS, FREE, BASE, c); }
}
const BASE = new Float64Array(4), LENS = new Float64Array(4), FREE: [boolean, boolean] = [true, true];

const KEEP = new Float64Array(ARM + FING);

// ---- what to do with themselves ----
function chooseIdle(m: Mover): Idle {
  const S = m.S, t = S.traits, h = roll(m), f = S.f; let n = 0; if (m.sit === 'stool' || m.sit === 'chair') return h < 0.5 || (m.hold && h >= 0.72) ? 'rest' : h < 0.72 ? (f < 0.55 && !S.skirt ? 'knees' : 'clasp') : h < 0.88 ? 'clasp' : 'chin'; if (m.sit !== 'stand' && m.sit !== 'wall') return 'hang'; m.side = roll(m) < 0.72 ? S.right : 1 - S.right;
  const odds: [Idle, number][] = POOL; odds[0][1] = 3.2; odds[1][1] = 0.5 + 1.1 * f * t.nerve + 0.4 * (1 - S.shy); odds[2][1] = 0.9 + 1.3 * S.shy + 0.6 * f; odds[3][1] = m.sit === 'wall' ? 0 : 0.3 + 1.3 * S.old + 0.6 * (1 - f); odds[4][1] = 0.4 + 1.5 * (1 - f); odds[5][1] = 0.3 + 1.2 * S.shy + 0.7 * f; odds[6][1] = 0.7 + (1 - t.warmth); odds[7][1] = 0.5; odds[8][1] = 0.45 + 0.4 * S.tired; odds[9][1] = 0.4 + 0.3 * t.curiosity;
  if (m.hold) for (const o of odds) if (TWO.has(o[0])) o[1] = 0; for (const o of odds) n += o[1]; n *= h; for (const o of odds) if ((n -= o[1]) <= 0) return o[0]; return 'hang';
}
const POOL: [Idle, number][] = [['hang', 0], ['hip', 0], ['clasp', 0], ['behind', 0], ['pocket', 0], ['hold', 0], ['fold', 0], ['neck', 0], ['brow', 0], ['chin', 0]], SHORT: Partial<Record<Idle, number>> = { neck: 2.2, brow: 1.9, chin: 5 };

const PART = new Uint8Array(4), group = (i: number) => (i < C.arm ? 0 : i >= C.foot ? 3 : i < C.fing ? (i < C.arm + ARM ? 1 : 2) : i < C.fing + FING ? 1 : 2);
/** something changed: remember the difference from where the body is, and let it run out over `T` seconds, keeping its speed */
function carry(m: Mover, dt: number, T: number, arms: boolean, spent = 9) {
  m.b.set(m.c); aim(m); m.c[C.hp] += m.nodding; m.c[C.hl] += m.tilting; // the new aim, at the moment already shown
  // trunk, left arm, right arm, feet: a part whose aim did not change is left alone
  const part = PART; part.fill(0); for (let i = 0; i < CH; i++) if (abs(m.c[i] - m.b[i]) > 1e-4) part[group(i)] = 1; if (arms) part[3] = 0;
  for (let i = 0; i < CH; i++) { if (!part[group(i)]) continue; const d = m.o[i] - m.c[i]; const left = m.len[i] - m.at[i]; m.x0[i] = d; m.v0[i] = NaN; m.at[i] = 0; const limb = i >= C.arm && i < C.foot; m.len[i] = max(arms ? (i >= C.fing && i < C.foot ? T * 1.18 : limb ? T : T * 1.15) : limb ? T * (m.sit === 'stand' ? 0.65 : 0.92) : T, left > 0 && !limb && spent > 8 ? left : 0, dt * 3); m.lv[i] = min(m.len[i], spent); }
  // a hand going past its own shoulder bows forward and out round it
  for (let s = 0; s < 2; s++) { if (!part[1 + s]) continue; const a = C.arm + s * ARM, o = m.o, c = m.c, dx = c[a] - o[a], dy = c[a + 1] - o[a + 1], dz = c[a + 2] - o[a + 2], l2 = dx * dx + dy * dy + dz * dz, u = l2 > 1e-6 ? clamp(-(o[a] * dx + o[a + 1] * dy + o[a + 2] * dz) / l2, 0, 1) : 0, near = hypot(o[a] + dx * u, o[a + 1] + dy * u, o[a + 2] + dz * u), full = m.rig.arm[s].a + m.rig.arm[s].b; if (l2 > 1e-6) m.arc[s] = (max(0, 0.72 * full - near) * 0.9 + 0.06 * sqrt(l2)) * smooth(sqrt(l2) / 0.15) * (m.undo > 0 ? 0.25 : 1); }
  m.b.set(m.c);
}
/** the elbow is a weight on a hinge: it swings after the arm and cannot flip */
function swing(m: Mover, s: number, dt: number) {
  const o = m.o, e = m.elbow, a = C.arm + s * ARM, k = s * 4, l = 1 / hypot(o[a], o[a + 1], o[a + 2]), x = o[a] * l, y = o[a + 1] * l, z = o[a + 2] * l; let px = e[k], py = e[k + 1], pz = e[k + 2], g = px * x + py * y + pz * z; px -= g * x; py -= g * y; pz -= g * z; g = hypot(px, py, pz); if (g < 1e-4) { px = m.c[a + 3]; py = m.c[a + 4]; pz = m.c[a + 5]; g = hypot(px, py, pz) || 1; } px /= g; py /= g; pz /= g;
  const qx = y * pz - z * py, qy = z * px - x * pz, qz = x * py - y * px, off = 0.95 * smooth(hypot(o[a] - m.c[a], o[a + 1] - m.c[a + 1], o[a + 2] - m.c[a + 2]) / 0.26), tl = (1 - off) / (hypot(m.c[a + 3], m.c[a + 4], m.c[a + 5]) || 1), tx = m.c[a + 3] * tl + (s ? -0.4 : 0.4) * off, ty = m.c[a + 4] * tl + 0.55 * off, tz = m.c[a + 5] * tl - 0.73 * off, ix = s ? 0.85 : -0.85, iy = 0.35, iz = 0.6, ci = ix * px + iy * py + iz * pz, si = ix * qx + iy * qy + iz * qz, dr = Math.atan2(tx * qx + ty * qy + tz * qz, tx * px + ty * py + tz * pz), cut = Math.atan2(si, ci);
  // on the way the elbow just hangs out and down; where it belongs only counts once the hand is nearly there. It goes round the outside, never across the body: the way that passes in and up is closed
  const to = ci * ci + si * si < 0.02 ? dr : dr > 0 && cut > 0 && cut < dr ? dr - TAU : dr < 0 && cut < 0 && cut > dr ? dr + TAU : dr; SP.p = 0; SP.v = e[k + 3]; spring(SP, to, 15, dt); e[k + 3] = SP.v; const c = cos(SP.p), n = sin(SP.p); o[a + 3] = e[k] = px * c + qx * n; o[a + 4] = e[k + 1] = py * c + qy * n; o[a + 5] = e[k + 2] = pz * c + qz * n;
}

/** the hand follows its wrist with a little weight of its own: the turn of the forearm and the bend of the wrist each have a spring, so it never goes round the impossible way */
function flick(m: Mover, s: number, dt: number) {
  wrist(m.rig, m.o, s); const e = m.wrist, k = s * 6, x = WRIST[0], y = WRIST[1], z = WRIST[2], w = WRIST[3], n = 1 / (sqrt(x * x + w * w) || 1), tx = x * n, tw = w * n, by = y * tw - z * tx, bz = z * tw + y * tx, bw = w * tw + x * tx, h = sqrt(by * by + bz * bz), a = h > 1e-7 ? 2 * Math.atan2(bw < 0 ? -h : h, abs(bw)) / h : 2; TO[0] = clamp(wrap(2 * Math.atan2(tx, tw) + PI / 2), -1.9, 1.9); TO[1] = by * a; TO[2] = bz * a;
  // the hand is a weight on a loose joint: it trails the forearm, and rocks once and settles when the arm stops or turns back. Not where it holds on to something
  const f = C.arm + s * ARM, vx = m.ov[f], vy = m.ov[f + 1], vz = m.ov[f + 2], W = WRIST, give = dt ? 0.12 * m.S.limp_ * (m.act === 'wai' ? 0.45 : 1) * (m.sit === 'ride' || m.sit === 'side' ? 0 : 1) * (m.grab[s] ? 0.25 : 1) : 0, zx = W[5] * W[9] - W[6] * W[8], zy = W[6] * W[7] - W[4] * W[9], zz = W[4] * W[8] - W[5] * W[7]; TO[1] += clamp(give * (vx * zx + vy * zy + vz * zz), -0.3, 0.3); TO[2] -= clamp(give * (vx * W[7] + vy * W[8] + vz * W[9]), -0.3, 0.3);
  const firm = m.grab[s] ? smooth(m.real ? m.real.hand[s].grip / 0.3 : m.act === 'serve' ? (m.since.act - 0.4) / 0.3 : m.act === 'reach' ? (m.since.act - 1.05) / 0.3 : (m.held - 0.35) / 0.4) : 0; // round something, the hand goes where that goes
  for (let i = 0; i < 3; i++) { if (!dt) { e[k + i] = TO[i]; e[k + 3 + i] = 0; continue; } SP.p = e[k + i]; SP.v = e[k + 3 + i]; if (i) { if (firm > 0.02) spring(SP, TO[i], 19 + 181 * firm, dt); else loose(SP, TO[i], 19, 0.62, dt); } else spring(SP, TO[i], 26 + 174 * firm, dt); e[k + i] = SP.p; e[k + 3 + i] = SP.v; }
}
/** what a hand does by itself. Each finger follows its orders a little after the one before it, the middle joint after the base; fingers open as the wrist bends in and close as it bends back, for the tendons are only so long; and now and then one lifts, the thumb rubs along the first finger, or the grip lets go and takes hold again */
function digits(m: Mover, s: number, dt: number) {
  const S = m.S, o = m.o, f = C.fing + s * FING, k = s * DIG * 2, e = m.digit, a = m.wrist[s * 6] - PI / 2, g = s ? -1 : 1, bend = g * PALM * (m.wrist[s * 6 + 1] * cos(a) + m.wrist[s * 6 + 2] * sin(a)), T = m.t * (0.17 + 0.07 * S.busy) + s * 0.47 + hash(m.id + 71), n = floor(T), u = (T - n) / (0.17 + 0.07 * S.busy), h = hash(m.id * 13 + n * 101 + s * 7), kind = h < 0.42 * S.busy ? 1 + floor(h * 997 % 3) : 0, which = floor(h * 6131 % 1 * 4), hurry = m.act === 'wai' ? 2.2 : 1, G = m.grab[s];
  for (let i = 0; i < 4; i++) {
    const c = o[f + (i ? 1 : 0)], own = smooth(c / 0.3), full = c * (i === 2 ? 1.1 : i === 3 ? 1.17 : 1), slack = own * (1 - smooth((c - 0.7) / 0.35)), v = own * (i * 0.045 * slack - 0.42 * clamp(bend, -0.6, 0.6) * (1 - 0.6 * smooth((c - 0.7) / 0.35)) + S.busy * (0.075 * drift(m.id + 41 + i + s * 8, m.t * 0.31 + i * 0.3)) * (0.35 + 0.65 * slack) + (kind === 1 && (i === which || i === which + 1) ? -0.24 * (i === which ? 1 : 0.4) * bump(u, 0, 0.9) : kind === 2 && i === 0 ? 0.12 * bump(u, 0, 1.7) : kind === 3 ? -0.2 * bump(u - i * 0.09, 0, 0.8) : 0));
    const w = (25 - i * 2.6) * hurry; for (let j = 0; j < 2; j++) { const q = k + (i + j * 4) * 2, to = j ? e[k + i * 2] : full + v; if (!dt) { e[q] = G ? (j ? G.mid[i] : G.base[i]) : full + v; e[q + 1] = 0; continue; } SP.p = e[q]; SP.v = e[q + 1]; spring(SP, G ? (j ? G.mid[i] : G.base[i]) : to, j ? 30 * hurry : w, dt); e[q] = SP.p; e[q + 1] = SP.v; }
  }
  const own = G ? 0 : smooth(o[f + 1] / 0.3), rub = kind === 2 ? bump(u, 0, 1.7) : 0; for (let j = 0; j < 2; j++) { const q = k + 16 + j * 2, to = own * (j ? -0.1 * clamp(bend, -0.5, 0.5) + 0.06 * S.busy * drift(m.id + 61 + s, m.t * 0.27) + 0.1 * rub * sin(u * 8.5) : 0.05 * S.busy * drift(m.id + 63 + s, m.t * 0.23) + 0.12 * rub); if (!dt) { e[q] = to; e[q + 1] = 0; continue; } SP.p = e[q]; SP.v = e[q + 1]; spring(SP, to, 17, dt); e[q] = SP.p; e[q + 1] = SP.v; }
}
const bump = (t: number, a: number, b: number) => { const u = (t - a) / (b - a); return u <= 0 || u >= 1 ? 0 : sin(u * PI) ** 2; }, /** which way the palm is, against the turn of the forearm */ PALM = -1;
/** the springs above, as the turn the bones want */
function hand(m: Mover, s: number, c: Float64Array) { const k = s * 6, t = (m.wrist[k] - PI / 2) / 2, y = m.wrist[k + 1], z = m.wrist[k + 2], h = sqrt(y * y + z * z), g = h > 1e-7 ? sin(h / 2) / h : 0.5, by = y * g, bz = z * g, bw = cos(h / 2), x = sin(t), w = cos(t), o = C.arm + s * ARM + 9; c[o] = bw * x; c[o + 1] = by * w + bz * x; c[o + 2] = bz * w - by * x; c[o + 3] = bw * w; const f = C.fing + s * FING, d = C.dig + s * DIG, q = s * DIG * 2; for (let i = 0; i < 4; i++) { const e = c[f + (i ? 1 : 0)] * (i === 2 ? 1.1 : i === 3 ? 1.17 : 1); c[d + i] = m.digit[q + i * 2] - e; c[d + 4 + i] = m.digit[q + 8 + i * 2] - e; } c[d + 8] = m.digit[q + 16]; c[d + 9] = m.digit[q + 18]; }

function sim(m: Mover, w: Want, dt: number) {
  const S = m.S, seated = m.sit !== 'stand', due = (w.sit ?? 'stand') !== m.sit, going = !seated && !due && (m.since.sit > 0.75 || m.rise === 0), ask = going ? clamp(w.speed ?? 0, -0.3 * S.root * 0.5, S.top) : 0, to = w.heading ?? m.yaw, dy = seated ? 0 : wrap(to - m.yaw); m.t += dt; m.lungs = (m.lungs + dt * TAU * S.breath * (1 + 0.6 * clamp(m.v / S.root / 0.4, 0, 1))) % TAU; m.since.act += dt; m.since.sit += dt; m.since.idle += dt;
  // speed, and leaning into it
  // before the first step the weight goes on to the leg that stays, and the body starts to fall the way it is going
  if (abs(ask) < 0.05 || m.on) m.ready = ask ? 1 : 0; else if (m.ready < 1) { if (!m.ready) { m.first = m.shift.p > 0 ? 1 : 0; m.next.shift = 1; } m.ready = min(1, m.ready + dt / 0.17); m.shiftTo = m.first ? 0.95 : -0.95; }
  const want = m.ready < 1 ? 0 : ask, om = abs(want) > abs(m.v) ? 3.1 : 3.5, q0 = m.v; SP.p = m.v; SP.v = m.va; spring(SP, want, om, dt); m.v = want >= 0 && q0 >= 0 ? max(0, SP.p) : SP.p; m.va = SP.v; loose(m.surge, clamp(m.va * 0.05, -0.09, 0.1) + (m.ready > 0 && m.ready < 1 ? 0.045 * Math.sign(ask) : 0), 7.5, 0.55, dt);
  // turning: the head goes first, the feet follow
  if (abs(want) > 0.05 || abs(m.v) > 0.15) m.turning = abs(dy) > 0.01; else if (abs(dy) > 0.3) m.turning = true; else if (abs(dy) < 0.02) m.turning = false; const most = m.v < 0.35 ? 2.3 : 1.55; m.wr += (clamp(m.turning ? dy * 2.8 : 0, -most, most) - m.wr) * (1 - Math.exp(-5.5 * dt)); m.yaw += m.wr * dt; loose(m.turnLean, clamp(m.v * m.wr * 0.05, -0.09, 0.09), 5.5, 0.6, dt);
  const go = (q0 + m.v) / 2 * dt; m.x += sin(m.yaw) * go; m.y -= cos(m.yaw) * go;
  // looking about
  const lk = m.look, eye = m.desk ? m.seat + 0.44 * m.rig.tall : 0.93 * m.rig.tall; /* sitting at a table their eyes are lower, or they would look under everybody */ let gy = lk.gy, gp = lk.gp; if (w.look) { const H = m.real?.ready ? m.real.eye : null, x = w.look.x - m.x - (H ? H[0] : 0), y = w.look.y - m.y - (H ? H[1] : 0); gy = clamp(wrap(Math.atan2(x, -y) - m.yaw), -1.25, 1.25); gp = clamp(-Math.atan2(w.look.z - m.z - (H ? H[2] : eye), hypot(x, y)) - S.chin * 0.6, -0.5, 0.6); } else if (abs(dy) > 0.25) { gy = clamp(dy, -0.95, 0.95); gp = 0.03; } else if ((m.next.look -= dt) < 0) { const cur = S.traits.curiosity, calm = m.act_.p > 0.5 ? 0.4 : 1; m.next.look = 0.9 + roll(m) * (5.5 - 3 * cur); const near = roll(m) < (m.act_.p > 0.5 ? 0.6 : 0.35); lk.gy = near ? 0.08 * (roll(m) - 0.5) : (roll(m) * 2 - 1) * (0.35 + 0.5 * cur) * calm; lk.gp = (roll(m) - 0.4) * 0.22 + (S.shy > 0.4 && !near ? 0.1 : 0); }
  let hy = gy, hp = gp; const Y = m.real; if (Y) { // close to: the eyes go, the head waits its moment and only does what is left over, then comes round the rest of the way in its own time
    if (abs(gy - Y.gy) + abs(gp - Y.gp) > 0.12) { Y.hold = max(0, LATE - LATER * abs(gy - lk.yaw)); Y.stay = SHARE; Y.gy = gy; Y.gp = gp; } Y.hold -= dt; Y.stay += (0.15 - Y.stay) * (1 - Math.exp(-dt / 0.45)); hy = Y.hold > 0 ? lk.yaw : gy - clamp(gy - lk.yaw, -Y.stay, Y.stay); hp = Y.hold > 0 ? lk.pitch : gp - clamp(gp - lk.pitch, -Y.stay * 0.4, Y.stay * 0.4); }
  SP.p = lk.yaw; SP.v = lk.vy; spring(SP, hy, Y ? 4.6 : 6.5, dt); lk.yaw = SP.p; lk.vy = SP.v; SP.p = lk.pitch; SP.v = lk.vp; spring(SP, hp, Y ? 4.6 : 6, dt); lk.pitch = SP.p; lk.vp = SP.v;
  // the eyes get there first and hold on while the head comes round; a blink now and then, and with a big look
  const ey = m.eyes, far0 = abs(gy - ey.gy) > 0.4; if (far0) { ey.gy = gy; ey.next = min(ey.next, 0.05); } const Z = m.real?.ready ? m.real : null, sips = !!Z && drinking(m, Z); /* somebody close to: from where the head really is, whatever has turned it. While they drink, into the glass */ ey.yaw += (clamp(sips ? 0 : gy - (Z ? m.o[C.hw] : lk.yaw), -0.6, 0.6) - ey.yaw) * (1 - Math.exp(-38 * dt)); ey.pitch += (clamp(sips ? 0.36 : Z ? gp + S.chin * 0.6 - m.o[C.hp] : gp - lk.pitch - (m.real ? m.real.back : 0), -0.35, 0.4) - ey.pitch) * (1 - Math.exp(-38 * dt)); if ((ey.next -= dt) < -0.16) ey.next = 1.2 + 5 * roll(m) * roll(m) + 1.5 * roll(m); ey.shut = ey.next < 0 ? sin(clamp(-ey.next / 0.16, 0, 1) * PI) : 0;
  // on wheels
  const R = w.ride; spring(m.ride, R?.lean ?? 0, 6, dt); spring(m.jolt, clamp((R?.accel ?? 0) * -0.028, -0.16, 0.2), 5, dt); m.steer += ((R?.steer ?? 0) - m.steer) * min(1, dt * 12); m.gas += ((R?.gas ?? 0) - m.gas) * min(1, dt * 9); m.brake += ((R?.brake ?? 0) - m.brake) * min(1, dt * 9);
  if (seated) { spring(m.on_, 0, 9, dt); spring(m.act_, m.on_.p, 11, dt); return; }

  // does anybody need to step?
  const moving = abs(want) > 0.03 || abs(m.v) > 0.1, D = duty(m); let far = 0, twist = 0, worst = 0; for (let s = 0; s < 2; s++) { const f = m.foot[s]; home(m, s, 0, 0, m.yaw, 0); const e = hypot(f.x - AT[0], f.y - AT[1]), a = abs(wrap(f.yaw - AT[2])), q = e + a * 0.2; if (q > worst) { worst = q; if (!m.on) m.first = s; } far = max(far, e); twist = max(twist, a); }
  const down = !m.foot[0].air && !m.foot[1].air;
  if (!m.on) { if (moving || far > (due ? 0.2 : 0.075) || twist > (due ? 0.6 : 0.42)) { m.on = true; if (m.act_.p < 2e-3 && m.rate < 0.02) { if (moving) m.first = abs(dy) > 0.5 ? (dy > 0 ? 0 : 1) : m.shift.p > 0 ? 1 : 0; m.phase = frac(D - 0.05 - (m.first ? 0.5 + S.limp : 0)); } } }
  else if (!moving && down && far < 0.05 && twist < 0.2 && abs(dy) < 0.12) m.on = false;
  else if (abs(want) < 0.03 && down && far < 0.2 && twist < 0.4 && abs(dy) < 0.12 && abs(m.v) < 0.28) { // near enough: stand like that instead of shuffling into place
    const cs = cos(m.yaw), sn = sin(m.yaw), go = (2 * m.v + m.va / 3.5) / 3.5, at = (s: number) => (m.foot[s].x - m.x) * sn - (m.foot[s].y - m.y) * cs - go, l = (m.foot[0].x - m.x) * cs + (m.foot[0].y - m.y) * sn, r = (m.foot[1].x - m.x) * cs + (m.foot[1].y - m.y) * sn; if (due ? l - r > S.stand * 0.8 : l - r > S.stand * 1.1 && abs(at(0) + at(1)) < 0.14 && abs(at(0) - at(1)) < 0.2) { for (let s = 0; s < 2; s++) { const f = m.foot[s], g = s ? -1 : 1; f.hx = g * (s ? r : l) - S.stand; f.hy = at(s); f.hyaw = g * wrap(f.yaw - m.yaw) - S.toe[s]; } m.on = false; } }
  spring(m.on_, m.on ? 1 : 0, 16, dt); spring(m.act_, m.on_.p, 11, dt); if (!m.on && m.act_.p < 1e-3) { m.act_.p *= 0.5; }
  const G = m.gait?.walk, soon = max(abs(m.v), min(want, abs(m.v) + 0.6)) /* first steps are quick and short: timed for the speed they are on their way to */, stride = max(G ? abs(m.v) / (G[0] * m.rig.L * sqrt(max(1e-4, abs(m.v) / (G[1] * m.rig.L)))) : sqrt(soon * S.root) / (2 * S.c * S.L), abs(dy) > 0.3 ? 0.86 : 0.72) * (1 + S.tempo * drift(m.id + 3, m.t * 0.23) + 0.5 * S.tempo * drift(m.id + 4, m.t * 1.1)); let r = stride; if (!m.on) { const back = max(part(m, 0), part(m, 1)); r = down ? min(r, max(0, 7 * (D - 0.012 - back))) : r; }
  if (m.on && m.act_.p > 0.5) r *= 1 + 1.6 * max(0, max(m.foot[0].over.p, m.foot[1].over.p) - 0.14); // left behind: that foot is picked up sooner
  m.rate += (r - m.rate) * (1 - Math.exp(-(m.on ? (m.act_.p < 0.9 ? 7 : 11) : 28) * dt)); m.phase = frac(m.phase + m.rate * dt);
  // standing: weight from leg to leg
  if (m.on) { if (m.act_.p < 0.85 && !m.foot[m.first].air && moving) m.shiftTo = m.first ? 0.95 : -0.95; else for (let s = 0; s < 2; s++) if (!m.foot[s].air && m.foot[1 - s].air) m.shiftTo = s ? -0.55 : 0.55; m.next.shift = 1.2 + roll(m) * 3; }
  else if (!due && (m.next.shift -= dt) < 0) { const even = roll(m) < 0.2, old = m.shiftTo; m.shiftTo = even ? 0.25 * (roll(m) * 2 - 1) : -Math.sign(old || 1) * (0.62 + 0.36 * roll(m)); m.next.shift = (3 + 9 * roll(m)) * (0.55 + 0.9 * S.traits.patience) * (1 + 0.4 * S.fat); if (!even && roll(m) < 0.4) { m.first = m.shiftTo > 0 ? 1 : 0; m.next.shift += 1; stance(m, m.first); } }
  spring(m.shift, m.shiftTo, m.on ? 7 : 2.7 - 0.7 * S.old, dt);

  // the feet: down is down. In the air, aim for where the body will be
  let lz = 0; for (let s = 0; s < 2; s++) {
    const f = m.foot[s], l = m.rig.leg[s], p = part(m, s);
    if (!f.air && p >= D && p < D + 0.25) { f.air = true; f.vx = f.vy = f.vz = f.vyaw = 0; f.nudge = 10; f.near = m.act_.p < 0.6 ? 0.8 : 1; f.jit = (roll(m) + roll(m) - 1) * 0.011 * S.k * (1 + S.old + S.tired); }
    else if (f.air && p < 0.4) { f.air = false; f.x = f.tx; f.y = f.ty; f.z = f.tz; f.yaw = f.tyaw; f.hs = f.ths; }
    if (f.air) {
      const u = clamp((p - D) / (1 - D), 0, 1), rem = (1 - p) / max(0.35, m.rate), T = 1 / max(0.35, m.rate); const d0 = m.v - want, k0 = m.va + om * d0, ex = Math.exp(-om * rem), then = want < 0 || m.v < 0 ? want + (d0 + k0 * rem) * ex : max(0, want + (d0 + k0 * rem) * ex), ahead = want * rem + d0 * (1 - ex) / om + k0 * (1 - ex * (1 + om * rem)) / (om * om) + then * (S.lead * f.near + (s ? -1 : 1) * S.long * 0.5) * T; const yp = m.yaw + clamp(m.wr * (rem + 0.12 * T), -0.8, 0.8), ym = m.yaw + m.wr * rem * 0.5, w0 = smooth(abs(then) / 0.55);
      home(m, s, sin(ym) * ahead, -cos(ym) * ahead, yp, w0); const first = f.nudge > 9; if (first) f.nudge = 0;
            if (w.ground) { const hx = sin(AT[2]), hy = -cos(AT[2]), G = w.ground, k = l.ball + l.toe, hi = (d: number) => G(AT[0] + hx * (d - l.heel), AT[1] + hy * (d - l.heel)), lo = (d: number) => G(AT[0] + hx * (d + k), AT[1] + hy * (d + k)), flat = (d: number) => abs(hi(d) - lo(d)) < 0.02; if (u < 0.45 && !flat(f.nudge)) for (let i = 0; i < 9; i++) { const d = (i & 1 ? -0.036 : 0.03) * ((i + 1) >> 1); if (flat(d)) { f.nudge = d; break; } } AT[0] += hx * f.nudge; AT[1] += hy * f.nudge; let z = G(AT[0], AT[1]); if (first) { f.gz = z; f.wait = 0; } else if (u < 0.5 && abs(z - f.gz) > 0.01 && (f.wait += dt) < 0.06) z = f.gz; else { f.gz = z; f.wait = 0; } if (first) { f.tz = z; f.vz = 0; } else { SP.p = f.tz; SP.v = f.vz; spring(SP, z, 16, dt * min(1, (1 - u) * 3)); f.tz = SP.p; f.vz = SP.v; } f.ths = 1 - smooth(abs(f.tz - f.z) / 0.09); } else { f.tz = f.z; f.ths = 1; }
      if (first) { f.tx = AT[0]; f.ty = AT[1]; f.tyaw = AT[2]; }
      const d = dt * min(1, (1 - u) * 2.5); SP.p = f.tx; SP.v = f.vx; spring(SP, AT[0], 15, d); f.tx = SP.p; f.vx = SP.v; SP.p = f.ty; SP.v = f.vy; spring(SP, AT[1], 15, d); f.ty = SP.p; f.vy = SP.v; SP.p = f.tyaw; SP.v = f.vyaw; spring(SP, f.tyaw + wrap(AT[2] - f.tyaw), 15, d); f.tyaw = SP.p; f.vyaw = SP.v;
    }
    lz += f.air ? f.tz : f.z;
  }
  for (const f of m.foot) spring(f.over, f.need, f.air ? 20 : 30, dt);
  spring(m.sink, m.sinkTo, m.sinkTo > m.sink.p ? 75 : 18, dt);
  spring(m.drop, abs(lz / 2 - m.lz.p), 9, dt); spring(m.lz, lz / 2, 9, dt); m.z = m.lz.p;
}
/** the head sets off this long after the eyes, s, less so the further they go, s a rad (Alizadeh and Van Opstal 2022, a model of it), and a turn of up to this many rad the eyes do nearly alone (Sidenmark and Gellersen 2019: over 90% of 25 degrees or less) */
const LATE = 0.07, LATER = 0.00072 * 180 / Math.PI, SHARE = 0.4;
const SP: Spring = { p: 0, v: 0 }, TO = new Float64Array(3);

/** an act sets off: which arm, and in what spirit */
function begin(m: Mover) { m.since.act = 0; m.flair = roll(m); m.shyly = m.S.f * 0.6 + m.S.shy * 0.5 + m.flair * 0.4 > 0.72; m.arm = (m.act === 'point' || m.act === 'reach') && abs(m.aim) > 0.25 ? (m.aim > 0 ? 0 : 1) : S_right(m); m.arm = arm(m); }
/** the free one */
const arm = (m: Mover) => (m.hold === 'glass' ? 1 - m.holder : m.bag.side === m.arm ? 1 - m.arm : m.arm);
/** what nobody does with a glass in one hand, or a bowl and spoon in both */
const NOT = { glass: new Set<Act>(['phone', 'call', 'eat', 'photo', 'stir', 'rub', 'wai']), bowl: new Set<Act>(['drink', 'photo', 'stir', 'rub', 'wai', 'wave', 'call', 'beckon', 'point', 'phone']) };
/** never on a motorbike */
const BUSY = new Set<Act>(['stir', 'eat', 'drink', 'photo', 'serve', 'rub']);
/** seconds for folded arms to come undone before the hands do anything else */
const UNDO = 0.36;

/** move on by dt seconds */
export function step(m: Mover, w: Want, dt: number) {
  if (!(dt > 0)) return; dt = min(dt, 0.1);
  const L = w.real && w.desk ? (m.real ??= life(w.real, m.id)) : (m.real = null); if (L) { L.ask = w.real!; if (L.ready) { m.c.set(L.c); m.o.set(L.o); m.ov.set(L.v); } run(m, L, dt); m.idle = 'rest'; m.next.idle = 9; }
  // mood and tiredness reshape the whole walk, slowly
  spring(m.mood, clamp(w.mood ?? 0, -1, 1), 1.2, dt); spring(m.tired, clamp(w.tired ?? 0, 0, 1), 1.2, dt); const q = m.mood.p + m.tired.p * 7; if (abs(q - m.settled) > 0.004) { m.settled = q; m.S = style(m.person, m.rig, m.shoe, m.mood.p, m.tired.p); }
  // a new thing to do?
  m.gait = w.gait ? gait(w.gait) : null; m.desk = w.desk ?? null; m.at3 = w.at ?? null; let T = 0, arms = true; const sit = w.sit ?? 'stand', wheels = sit === 'side' || sit === 'astride' || sit === 'ride', had = m.hold, like = L ? m.hold : wheels ? null : w.hold ?? (w.act === 'drink' ? 'glass' : w.act === 'eat' ? 'bowl' : null), may = like === null || like === had || (ready(m.rig, like) && (like === 'glass' || ready(m.rig, 'spoon'))) ? like : had, asked = L || (w.act === 'serve' && !ready(m.rig, 'flank')) || (w.act === 'drink' && may !== 'glass') || (w.act === 'eat' && may !== 'bowl') || (wheels && BUSY.has(w.act ?? 'none')) || (may && NOT[may].has(w.act ?? 'none')) ? 'none' : (w.act ?? 'none') === 'none' && m.late && m.asked !== 'none' && LAST[m.asked] !== undefined && (m.undo > 0 || (m.act === m.asked && m.since.act < LAST[m.asked]!)) && !(w.speed ?? 0) ? m.asked : w.act ?? 'none'; const fresh = asked !== m.asked && asked !== 'none', ease1 = fresh ? 1 : 1 - Math.exp(-5 * dt); if (asked !== 'none') { spring(m.aim_, clamp(w.aim ?? 0, -PI, PI), 6, dt); if (fresh) { m.aim_.p = clamp(w.aim ?? 0, -PI, PI); m.aim_.v = 0; } m.high += ((w.high ?? 0) - m.high) * ease1; m.depth += ((w.depth ?? 0.3) - m.depth) * ease1; m.aim = m.aim_.p; }
  if (sit !== m.sit && abs(m.v) < 0.12 && !m.on && !m.foot[0].air && !m.foot[1].air && m.act_.p < 0.4) { m.rise = m.sit === 'stool' || m.sit === 'chair' ? smooth(m.since.sit / 1.15) : m.sit === 'stand' || m.sit === 'wall' ? 0 : 0.35; const off = m.sit === 'side' || m.sit === 'astride' || m.sit === 'ride'; m.sit = sit; m.since.sit = 0; m.flair = roll(m); m.idle = 'hang'; m.next.idle = 1.95 + 4.65 * roll(m); /* not while the hands are still on the thighs: up to 1.9 s */ T = sit !== 'stand' ? 1.3 : m.rise === 0 ? 0.8 : 0.75 + 0.55 * m.rise; arms = false; if (off) for (let s = 0; s < 2; s++) { const f = m.foot[s]; home(m, s, 0, 0, m.yaw, 0); f.x = AT[0]; f.y = AT[1]; f.yaw = AT[2]; f.z = w.ground?.(f.x, f.y) ?? m.z; } }
  const over = m.act !== 'none' && LAST[m.act] !== undefined && m.since.act > LAST[m.act]!; if (asked !== m.asked || over) { let go = asked !== m.asked ? asked : 'none'; m.asked = asked; m.late = false; m.undo = 0;
    // arms that are folded, or hands that hold each other, come undone first; and nobody goes from an act straight into folded arms
    if (TWO.has(m.idle) && m.bag.side < 0 && (go === 'none' ? m.act !== 'none' : true)) { m.idle = 'hang'; m.since.idle = 0; m.next.idle = max(m.next.idle, 2.5); if (go !== 'none' && m.act === 'none') { m.due = go; m.undo = UNDO; m.late = true; T = max(T, UNDO * 1.35); go = 'none'; } }
    if (go !== m.act) { m.act = go; begin(m); T = max(T, go === 'none' ? 0.75 : 0.62); } }
  if (m.undo > 0 && (m.undo -= dt) <= 0) { m.undo = 0; m.act = m.due; begin(m); T = max(T, 0.62); }
  // something to hold, or nothing any more
  if (may !== had) { m.hold = may; m.held = 0; if (may) { m.holder = may === 'glass' ? S_right(m) : 1 - S_right(m); if (m.bag.side === m.holder) m.holder = 1 - m.holder; if (TWO.has(m.idle)) { m.idle = 'hang'; m.since.idle = 0; } } if (m.act !== 'none') m.arm = arm(m); T = max(T, 0.8); } m.held += dt;
  spring(m.tip, tipped(m), 13, dt);
  const walk = m.on && m.v > 0.12, was = m.idle, hand = m.side; if (walk) { if (m.idle !== m.S.carry && !(m.idle === 'hang' && m.S.carry === 'free')) { m.idle = m.S.carry === 'free' ? 'hang' : m.S.carry; m.side = m.S.right; } m.next.idle = 1 + 5 * m.S.traits.patience; }
  else if (m.act !== 'none' || m.undo > 0) m.next.idle = max(m.next.idle, 1.2); // nobody folds their arms in the middle of something
  else if ((m.next.idle -= dt) < 0) { m.idle = SHORT[m.idle] ? 'hang' : chooseIdle(m); if (m.sit === 'stool' || m.sit === 'chair') m.idle = chooseIdle(m); m.next.idle = SHORT[m.idle] ?? (4 + 11 * roll(m)) * (0.6 + 0.8 * m.S.traits.patience); } if (m.idle !== was || m.side !== hand) { m.since.idle = 0; T = max(T, walk ? 0.6 : 0.85); }
  const hang0 = w.bag ? w.bag.side : -1; if (hang0 !== m.bag.side) { m.bag.side = hang0; T = max(T, 0.6); } if (w.bag) m.bag.kg = w.bag.kg ?? 1.5;
  if (T) carry(m, dt, T, arms, arms ? 9 : 0.42);
  const n = Math.ceil(dt / 0.0201); for (let i = 0; i < n; i++) sim(m, w, dt / n);
  m.nodding = w.nod ?? 0; m.tilting = w.tilt ?? 0; m.b.set(m.c); aim(m); const { c, b, o, ov, x0, v0, at, len } = m; c[C.hp] += m.nodding; c[C.hl] += m.tilting;
  for (let i = 0; i < CH; i++) {
    let v = c[i]; if (at[i] < len[i]) { if (v0[i] !== v0[i]) v0[i] = ov[i] - (c[i] - b[i]) / dt; at[i] += dt; const L = len[i], s = at[i] / L; if (s < 1) { const s2 = s * s, s3 = s2 * s; v += x0[i] * (1 - s3 * (10 - 15 * s + 6 * s2)); const l = m.lv[i], q = at[i] / l; if (q < 1) { const q2 = q * q; v += v0[i] * l * (q - q2 * q * (6 - 8 * q + 3 * q2)); } } }
    if (i >= C.arm && i < C.fing) { const q = (i - C.arm) % ARM; if (q < 2 && at[i] < len[i]) { const h = at[i] / len[i], g = i < C.arm + ARM ? 0 : 1, w = 16 * h * h * (1 - h) * (1 - h) * m.arc[g]; v += q ? -0.75 * w : (g ? -0.6 : 0.6) * w; } }
    ov[i] = (v - o[i]) / dt; o[i] = v;
  }
  if (L) { L.c.set(c); L.o.set(o); L.v.set(ov); hands(m, dt); if (L.p[C.pz]) for (let i = C.clav; i < C.foot; i++) ov[i] = (o[i] - L.p[i]) / dt; L.p.set(o); }
  // hands on the thighs to get up and to sit down
  const up = m.sit === 'stand', ts = m.since.sit; if (up ? m.rise > 0.4 && ts < 1.25 : (m.sit === 'stool' || m.sit === 'chair') && ts < 1.9) { const k = up ? m.rise : 1, w = (up ? ease(ts / 0.22) * (1 - ease((ts - 0.75) / 0.5)) : ease((ts - 0.35) / 0.55) * (1 - ease((ts - 1.45) / 0.45))) * (m.act === 'none' ? 1 : 0), r = up ? ease((ts - 0.3) / 0.6) : 1 - ease((ts - 0.45) / 0.6); if (w > 0) { trunk(m.rig, o); for (let s = 0; s < 2; s++) if (m.bag.side !== s && !holds(m, s)) { const a = C.arm + s * ARM; for (let i = 0; i < ARM; i++) KEEP[i] = o[a + i]; push(m, o, s, w * ease((k - 0.4) / 0.3), r); for (let i = 0; i < ARM; i++) ov[a + i] += (o[a + i] - KEEP[i]) / dt; } } }
  for (let s = 0; s < 2; s++) { swing(m, s, dt); flick(m, s, dt); digits(m, s, dt); }
  if (L) for (let i = C.arm; i < C.fing; i++) L.p[i] = o[i];
  if (m.bag.side >= 0) { // the bag is a weight on two short strings, pulled about by the hand
    const q = m.bag, a = C.arm + q.side * ARM, hy = -m.ov[a + 1] + m.v, hx = m.ov[a] + 0.25 * m.wr, k = 1 - Math.exp(-30 * dt), ay = clamp((hy - q.hy) * 30, -14, 14), ax = clamp((hx - q.hx) * 30, -14, 14); q.hy += (hy - q.hy) * k; q.hx += (hx - q.hx) * k; loose(q.fwd, clamp(-0.6 * ay / 9.81, -0.5, 0.5), 5.4, 0.28, dt); loose(q.out, clamp(-0.6 * ax / 9.81, -0.4, 0.4), 5.4, 0.3, dt);
  }
}
/** where the bag hangs, after pose(): handle x y z in model space, then its lean forward and to their left, rad */
export function bag(m: Mover, out: Float32Array | Float64Array | number[]) { if (m.bag.side < 0) return false; grip(m.rig, m.bag.side, out); out[3] = m.bag.fwd.p; out[4] = m.bag.out.p; return true; }
const AX = new Float64Array(12), BX = new Float64Array(12);
/** where the glass, the bowl or the spoon is, after pose(): 12 floats, three rows of a matrix in model space. The glass about the middle of its height, z to its rim; the bowl from under its foot, z up; the spoon from where it is pinched, y to its tip, z up out of the hollow. False when it is not in the hand: for the first moments, while the hand gets there, and as soon as it is let go of */
export function held(m: Mover, what: 'glass' | 'bowl' | 'spoon', out: Float32Array | Float64Array | number[]): boolean {
  const S0 = m.real, d0 = m.desk?.glass; if (S0 && S0.has < 0) { if (what !== 'glass' || !d0) return false; out.fill(0); out[0] = out[5] = out[10] = 1; out[3] = d0[0]; out[7] = -d0[1]; out[11] = m.desk!.up + 0.0632; return true; } // it stands where they left it, and is still theirs to draw
  const serve = m.act === 'serve'; if (serve) { if (what !== 'bowl' || m.since.act < 0.74 || m.since.act > 1.8) return false; } else if (m.hold !== (what === 'spoon' ? 'bowl' : what) || m.held < 0.75 || (what === 'spoon' && m.bag.side >= 0)) return false;
  const s = serve ? 0 : what === 'spoon' ? 1 - m.holder : m.holder, G = grasp(m.rig, serve ? 'flank' : what), put = (h: number, X: Float64Array, i: number) => X[i] + X[3 + i] * G.at[0] + X[6 + i] * G.at[1] + X[9 + i] * G.at[2] + 0 * h, dir = (X: Float64Array, i: number) => X[3 + i] * G.up[0] + X[6 + i] * G.up[1] + X[9 + i] * G.up[2]; handAt(m.rig, s, AX); if (serve) handAt(m.rig, 1, BX);
  let zx = 0, zy = 0, zz = 1, yx = 0, yy = -1, yz = 0; for (let i = 0; i < 3; i++) out[i * 4 + 3] = serve ? (put(0, AX, i) + put(1, BX, i)) / 2 : put(s, AX, i);
  if (what === 'glass') { const w = m.real ? 1 : smooth(m.tip.p * 14); zx = dir(AX, 0) * w; zy = dir(AX, 1) * w; zz = 1 - w + dir(AX, 2) * w; const l = 1 / hypot(zx, zy, zz); zx *= l; zy *= l; zz *= l; }
  else if (what === 'spoon') { const x = dir(AX, 0), y = dir(AX, 1), l = 1 / (hypot(x, y) || 1), d = spoonDip(m); yx = x * l * cos(d); yy = y * l * cos(d); yz = -sin(d); zx = x * l * sin(d); zy = y * l * sin(d); zz = cos(d); }
  const g = yx * zx + yy * zy + yz * zz; yx -= g * zx; yy -= g * zy; yz -= g * zz; const l = 1 / hypot(yx, yy, yz); yx *= l; yy *= l; yz *= l;
  out[0] = yy * zz - yz * zy; out[4] = yz * zx - yx * zz; out[8] = yx * zy - yy * zx; out[1] = yx; out[5] = yy; out[9] = yz; out[2] = zx; out[6] = zy; out[10] = zz; return true;
}
/** where their phone is, after pose(), while they read it or talk on it: 12 floats, three rows of a matrix in model space for a phone lying about its own middle, x its width, y its length (top at +y), z out of the screen. False if there is none */
export function phone(m: Mover, out: Float32Array | Float64Array | number[]) { if (m.act !== 'phone' && m.act !== 'call' && m.act !== 'photo') return false; flat(m.rig, m.arm, out); return true; }
const TWO = new Set<Idle>(['clasp', 'behind', 'fold', 'chin', 'hold']);
const S_right = (m: Mover) => m.S.right;

const O = new Float64Array(CH);
/** the body as it is now, into `out` from `at`. `far`: fingers stay with the hand */
export function pose(m: Mover, out: Float32Array, far = false, at = 0) { O.set(m.o); for (let s = 0; s < 2; s++) hand(m, s, O); solve(m.rig, O, out, far, at); }

/** Far away: somebody walking a straight line at a steady pace, from time alone. Move them along -Y by speed * t yourself. Returns their speed */
export function stroll(m: Mover, t: number, out: Float32Array, speed = m.S.pace, at = 0) {
  const S = m.S, l = m.rig.leg, big = min(1.25, speed / S.root / 0.385), c = O, rate = sqrt(speed * S.root) / (2 * S.c * S.L), D = clamp(0.705 - 0.21 * speed / S.root + S.duty, 0.58, 0.74), ph = frac(t * rate + hash(m.id)), a = ph * TAU, gait = 0.35 + 0.65 * min(1.25, sqrt(big)), stride = speed / rate, off = S.off * (0.27 + 0.73 * sqrt(big)), hit = S.hit * big; c.fill(0); measure(m);
  for (let s = 0; s < 2; s++) {
    const g = s ? -1 : 1, p = frac(ph + (s ? 0.5 : 0)), u = p < D ? 0 : (p - D) / (1 - D), o = C.foot + s * FOOT, q = p / D; let y = stride * (p - S.lead), z = 0, pit: number, piv = l[s].ball, toe = 0; if (u === 0) { pit = q < ROLL ? -hit * (1 - smooth(q / ROLL)) : q > HEEL ? off * ((q - HEEL) / (1 - HEEL)) ** PEEL : 0; if (pit < 0) { piv = -l[s].heel; toe = pit; } } else { y -= stride * travel(u); pit = off * (1 - smooth(u / 0.66)) + u * (1 - u) * (1 - u) * off - hit * smooth((u - 0.55) / 0.45); toe = pit * smooth(u * 2); piv -= (l[s].ball + l[s].heel) * ease(u * 1.15); const b = u * (1 - u); z = 28.9 * b * b * (1 - u) * S.lift; }
    const cp = cos(pit), sp = sin(pit); c[o] = g * S.half; c[o + 1] = y - (piv - piv * cp + l[s].up * sp); c[o + 2] = z + piv * sp + l[s].up * cp; c[o + 3] = g * S.toe[s]; c[o + 4] = pit; c[o + 6] = toe;
  }
  c[C.px] = S.sway * cos(a - 1.95); c[C.py] = m.rig.rest[4]; c[C.pw] = -S.twist * big * cos(a); c[C.pl] = -S.list * gait * sin(a + 0.44); c[C.pp] = S.tilt; c[C.cw] = S.counter * big * cos(a - 0.3); c[C.cl] = S.trunk * cos(a - 1.85); c[C.cp] = S.lean; c[C.round] = S.round; c[C.hp] = S.chin; c[C.neck] = S.poke; c[C.clav + 1] = S.shFwd - 0.022 * big * cos(a - 0.35); c[C.clav + 3] = S.shFwd + 0.022 * big * cos(a - 0.35);
  c[C.pz] = wave(m, speed, ph, stride, hit, S.twist * big); trunk(m.rig, c);
  for (let s = 0; s < 2; s++) { const g = s ? 1 : -1, sw = g * cos(a - S.lag); hangArm(c, s, S.armF + S.armA[s] * big * sw, S.abd[s], S.elb[s] + S.elbA * big * (0.5 + 0.5 * g * cos(a - S.lag - 0.6)), S.rho); const o = C.arm + s * ARM; c[o + 6] = S.pron; c[o + 7] = 0.05; wrist(m.rig, c, s); for (let i = 0; i < 4; i++) c[o + 9 + i] = WRIST[i]; }
  solve(m.rig, c, out, true, at); return speed;
}

/** speed and heading to walk to a place and stop on it. Returns the distance left */
export function toward(m: Mover, x: number, y: number, w: Want, speed = m.S.pace) { const dx = x - m.x, dy = y - m.y, d = hypot(dx, dy), brake = 2 * m.v / 3.5 + max(0, m.va) / 12; if (d > 0.12) w.heading = Math.atan2(dx, -dy); const off = d > 0.3 ? abs(wrap((w.heading ?? m.yaw) - m.yaw)) : 0; w.speed = d < brake + 0.03 || d < 0.08 ? 0 : speed * (off > 1.2 && m.v < 0.3 ? 0 : 1); return d; }
/** their place as a column mat4 for a world with Y up (X = x, Y = z, Z = -y) */
export function place(m: Mover, out: Float32Array, o = 0) { const c = cos(m.yaw), s = sin(m.yaw); out[o] = c; out[o + 1] = 0; out[o + 2] = -s; out[o + 3] = 0; out[o + 4] = -s; out[o + 5] = 0; out[o + 6] = -c; out[o + 7] = 0; out[o + 8] = 0; out[o + 9] = 1; out[o + 10] = 0; out[o + 11] = 0; out[o + 12] = m.x; out[o + 13] = m.z; out[o + 14] = -m.y; out[o + 15] = 1; }
