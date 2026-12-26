// Faces that live: blinking, eyes that dart and look, small smiles, and mouths that talk. Every head has the same shapes
// (pipeline/people/face_rig.py makes them on each person's own head), so one set of numbers drives anybody.
//
//   const f = face(seed)                      somebody's face
//   play(f, sounds)                           have them say something: which mouth, when and how long, in seconds from now
//   live(f, dt, { yaw, pitch, smile, ... })   once a frame; then f.w holds the shapes and f.eye where they look
//   send(f, D, o)                             writes it for the shader: 12 numbers
//
// To speak from a recording: turn its timed sounds into Sound[] (MOUTH_OF gives the mouth for a letter of our own Thai
// spelling or an English sound), call play() at the moment the clip starts, and live() does the rest. mouthAt() is the
// same thing without a face: the mouth at one moment, for a scene that keeps its own clock.
import { hash } from './style';

/** the order in the file. Only ever add to the end */
export const SHAPES = ['blinkL', 'blinkR', 'wide', 'browUp', 'browDown', 'browIn', 'smile', 'sad', 'jaw', 'mbp', 'aa', 'ee', 'ue', 'oo', 'or', 'fv', 'sn'] as const;
export type Shape = typeof SHAPES[number];
export type Mouth = 'mbp' | 'aa' | 'ee' | 'ue' | 'oo' | 'or' | 'fv' | 'sn';
const AT = Object.fromEntries(SHAPES.map((n, i) => [n, i])) as Record<Shape, number>, MOUTHS: Mouth[] = ['mbp', 'aa', 'ee', 'ue', 'oo', 'or', 'fv', 'sn'];
/** at is when it starts and for how long it lasts, seconds; loud 0..1 is how far the mouth goes */
export interface Sound { at: number; for: number; mouth: Mouth; loud?: number }
/** the mouth for each sound: our Thai spelling first, then what English adds. p, bp, ph, m and b close the lips */
export const MOUTH_OF: Record<string, Mouth> = { m: 'mbp', b: 'mbp', p: 'mbp', bp: 'mbp', f: 'fv', v: 'fv', a: 'aa', aa: 'aa', ɛ: 'aa', ɛɛ: 'aa', ae: 'aa', i: 'ee', ii: 'ee', ee: 'ee', e: 'ee', y: 'ee', ʉ: 'ue', ʉʉ: 'ue', ə: 'ue', əə: 'ue', u: 'oo', uu: 'oo', o: 'oo', oo: 'oo', w: 'oo', r: 'sn', ɔ: 'or', ɔɔ: 'or', aw: 'or', t: 'sn', dt: 'sn', d: 'sn', th: 'sn', s: 'sn', z: 'sn', sh: 'sn', ch: 'sn', j: 'sn', n: 'sn', ng: 'sn', l: 'sn', k: 'sn', g: 'sn', h: 'sn' };

export interface Face { w: Float32Array; /** turn (+ left) and tip (+ down) of the eyes, rad */ eye: [number, number]; seed: number; n: number; t: number; blink: number; next: number; was: [number, number]; dart: [number, number]; dartAt: number; say: Sound[]; sayT: number; rest: number; smile: number; brow: number; talk: number }
export interface Mood { /** where the eyes look against the head */ yaw?: number; pitch?: number; /** 0..1 */ smile?: number; sad?: number; laugh?: number; /** chatting with somebody: they make up their own murmur */ talk?: boolean; /** holding somebody's gaze: fewer, smaller darts */ steady?: boolean }

const { min, max, exp, sin, abs } = Math, clamp = (x: number, a: number, b: number) => min(b, max(a, x)), ease = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const roll = (f: Face) => hash(f.seed * 7.13 + (f.n = (f.n + 1) % 9973) * 1.37);

export function face(seed: number): Face { const f: Face = { w: new Float32Array(SHAPES.length), eye: [0, 0], seed, n: 0, t: 0, blink: -1, next: 0, was: [0, 0], dart: [0, 0], dartAt: 0, say: [], sayT: 0, rest: 0, smile: 0, brow: 0, talk: 0 }; f.next = 0.4 + 5 * roll(f); f.dartAt = roll(f); return f; }

/** how shut the eyes are, this long into a blink: down in 0.07 s, a moment, and up in about 0.17 */
export const lids = (t: number) => (t < 0 ? 0 : t < 0.07 ? ease(t / 0.07) : t < 0.1 ? 1 : 1 - ease((t - 0.1) / 0.17));
const BLINK = 0.27;

/** the mouth at one moment: neighbours run into each other, and lips that must close do close. Adds into out, in the order of SHAPES */
export function mouthAt(sounds: readonly Sound[], t: number, out: Float32Array): void {
  let sum = 0, shut = 0; for (const n of MOUTHS) out[AT[n]] = 0;
  for (const s of sounds) { const a = t - s.at, b = s.at + s.for - t; if (a < -0.06 || b < -0.09) continue; const closed = s.mouth === 'mbp' || s.mouth === 'fv', k = ease((a + 0.06) / (closed ? 0.06 : 0.09)) * ease((b + (closed ? 0.05 : 0.09)) / (closed ? 0.05 : 0.1)); if (closed) { shut = max(shut, k); out[AT[s.mouth]] = max(out[AT[s.mouth]], k); } else { out[AT[s.mouth]] += k * (s.loud ?? 0.7); sum += k; } }
  const k = (1 - shut) / max(1, sum); for (const n of MOUTHS) if (n !== 'mbp' && n !== 'fv') out[AT[n]] *= k;
}

export function play(f: Face, sounds: Sound[]) { f.say = sounds; f.sayT = 0; }
export function hush(f: Face) { f.say = []; f.sayT = 0; }

/** a few syllables of nothing in particular, for people chatting out of earshot */
export function murmur(roll: () => number): Sound[] {
  const out: Sound[] = [], C: Mouth[] = ['mbp', 'sn', 'sn', 'sn', 'fv', 'mbp', 'sn'], V: Mouth[] = ['aa', 'aa', 'or', 'ee', 'ue', 'oo', 'aa', 'ee']; let t = 0.05; const n = 3 + Math.floor(roll() * 7);
  for (let i = 0; i < n; i++) { const c = 0.05 + 0.04 * roll(), v = (0.10 + 0.13 * roll()) * (i === n - 1 ? 1.7 : 1), loud = 0.38 + 0.34 * roll(); out.push({ at: t, for: c, mouth: C[Math.floor(roll() * C.length)], loud: loud * 0.7 }, { at: t + c, for: v, mouth: V[Math.floor(roll() * V.length)], loud }); t += c + v; }
  return out;
}

export function live(f: Face, dt: number, m: Mood = {}): void {
  f.t += dt; const w = f.w, gy = clamp(m.yaw || 0, -0.5, 0.5), gp = clamp(m.pitch || 0, -0.32, 0.36), go = (r: number) => 1 - exp(-r * dt);
  // the mouth
  const own = f.say.length > 0, last = own ? f.say[f.say.length - 1] : null; if (own) { f.sayT += dt; if (f.sayT > last!.at + last!.for + 0.1) { hush(f); f.rest = 0.25 + 0.7 * roll(f); } } else if (m.talk && !(m.laugh && m.laugh > 0.3)) { if ((f.rest -= dt) <= 0) play(f, murmur(() => roll(f))); }
  mouthAt(f.say, f.sayT, w); f.talk += ((f.say.length ? 1 : 0) - f.talk) * go(9);
  // the eyes: small quick jumps, then still
  if ((f.dartAt -= dt) <= 0) { const big = m.steady ? 0.025 : 0.07; f.dart = [(roll(f) * 2 - 1) * big, (roll(f) * 2 - 1) * big * 0.45]; f.dartAt = (m.steady ? 0.7 : 0.35) + 1.6 * roll(f); }
  const q = go(55); f.eye[0] += (clamp(gy + f.dart[0], -0.5, 0.5) - f.eye[0]) * q; f.eye[1] += (gp + f.dart[1] - f.eye[1]) * q;
  // blinks, every two to six seconds, and often with a big look
  if (abs(gy - f.was[0]) + abs(gp - f.was[1]) > 0.3) { f.was = [gy, gp]; if (f.blink < 0 && f.next > 0.05 && roll(f) < 0.6) f.next = 0.03; }
  if (f.blink >= 0) { f.blink += dt; if (f.blink > BLINK) { f.blink = -1; f.next = 2 + 4 * roll(f); } } else if ((f.next -= dt) <= 0) f.blink = 0;
  const laugh = m.laugh || 0, sad = m.sad || 0, // (|| and not ??: one bad number must never freeze a face)
     shut = lids(f.blink), low = clamp(f.eye[1] * 1.15, 0, 0.42), lid = max(shut, min(0.5, low + 0.26 * laugh + 0.05 * f.smile)); w[AT.blinkL] = w[AT.blinkR] = lid; w[AT.wide] = clamp(-(f.eye[1] + 0.08) * 1.3, 0, 0.35) * (1 - lid); // looking up lifts the lids a little, never into a stare
  // and what they feel
  f.smile += (clamp((m.smile || 0) + 0.8 * laugh, 0, 1) - f.smile) * go(4.5); f.brow += ((f.talk > 0.5 ? 0.12 + 0.3 * max(0, sin(f.t * 2.1 + f.seed) * sin(f.t * 0.77)) : 0) + 0.25 * laugh + clamp(-f.eye[1], 0, 0.3) * 0.8 - f.brow) * go(7);
  w[AT.smile] = f.smile * (1 - 0.55 * f.talk) * (1 - 0.6 * w[AT.mbp]); w[AT.browUp] = f.brow; w[AT.browDown] = 0; w[AT.sad] = sad * (1 - f.smile); w[AT.browIn] = 0.7 * sad; w[AT.jaw] = laugh * (0.24 + 0.10 * sin(f.t * 21)) * (1 - w[AT.mbp]);
}

/** how many shapes can be at work at once in one face */
export const SLOTS = 8;
/** for the shader: the strongest SLOTS shapes as (number + 1) * 4 + how much, then a zero, then the turn of the eyes. 12 numbers */
export function send(f: Face, D: Float32Array, o: number): void {
  let n = 0; for (let k = 0; k < 12; k++) D[o + k] = 0;
  for (let i = 0; i < f.w.length; i++) { const v = min(1.5, f.w[i]); if (v < 0.004) continue; if (n < SLOTS) D[o + n++] = (i + 1) * 4 + v; else { let k = 0; for (let j = 1; j < SLOTS; j++) if (D[o + j] % 4 < D[o + k] % 4) k = j; if (v > D[o + k] % 4) D[o + k] = (i + 1) * 4 + v; } }
  D[o + 8] = f.eye[0]; D[o + 9] = f.eye[1];
}
