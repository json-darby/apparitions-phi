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
/** what the few people you talk with have besides, in the file after the others (pipeline/people/close.py): a jaw on its hinge, lips that lean towards a sound, a smile in two halves, one brow that asks */
export const CLOSE_SHAPES = ['hinge', 'spread', 'round', 'part', 'glow', 'warm', 'browAsk'] as const;
export type Mouth = 'mbp' | 'aa' | 'ee' | 'ue' | 'oo' | 'or' | 'fv' | 'sn';
const ALL = [...SHAPES, ...CLOSE_SHAPES], AT = Object.fromEntries(ALL.map((n, i) => [n, i])) as Record<Shape | typeof CLOSE_SHAPES[number], number>, MOUTHS: Mouth[] = ['mbp', 'aa', 'ee', 'ue', 'oo', 'or', 'fv', 'sn'];
/** at is when it starts and for how long it lasts, seconds; loud 0..1 is how far the mouth goes */
export interface Sound { at: number; for: number; mouth: Mouth; loud?: number; /** true for a sound that never opens the jaw by itself: set from a recording (lips.ts) */ consonant?: boolean }
/** the mouth for each sound: our Thai spelling first, then what English adds. p, bp, ph, m and b close the lips */
export const MOUTH_OF: Record<string, Mouth> = { m: 'mbp', b: 'mbp', p: 'mbp', bp: 'mbp', f: 'fv', v: 'fv', a: 'aa', aa: 'aa', ɛ: 'aa', ɛɛ: 'aa', ae: 'aa', i: 'ee', ii: 'ee', ee: 'ee', e: 'ee', y: 'ee', ʉ: 'ue', ʉʉ: 'ue', ə: 'ue', əə: 'ue', u: 'oo', uu: 'oo', o: 'oo', oo: 'oo', w: 'oo', r: 'sn', ɔ: 'or', ɔɔ: 'or', aw: 'or', t: 'sn', dt: 'sn', d: 'sn', th: 'sn', s: 'sn', z: 'sn', sh: 'sn', ch: 'sn', j: 'sn', n: 'sn', ng: 'sn', l: 'sn', k: 'sn', g: 'sn', h: 'sn' };

export interface Face { w: Float32Array; /** turn (+ left) and tip (+ down) of the eyes, rad */ eye: [number, number]; seed: number; n: number; t: number; blink: number; next: number; was: [number, number]; dart: [number, number]; dartAt: number; say: Sound[]; sayT: number; rest: number; smile: number; brow: number; talk: number; /** puzzled, surprised, teasing: each eased */ more: [number, number, number]; /** for somebody close by: how far each of CALM is and how fast it is going */ calm?: Float32Array; /** for a friend at the table */ life?: Life; /** half the angle between their eyes: 0 for everybody else, who look far away */ cross: number }
export interface Mood { /** where the eyes look against the head */ yaw?: number; pitch?: number; /** 0..1 */ smile?: number; sad?: number; laugh?: number; /** chatting with somebody: they make up their own murmur */ talk?: boolean; /** holding somebody's gaze: fewer, smaller darts */ steady?: boolean; /** 0..1: did not follow you; did not expect that; brows up at you, teasing */ puzzled?: number; surprise?: number; tease?: number; /** 0..1: eyes opened a little, as when you give somebody your attention */ open?: number; /** 0..1: a smile that shows the upper teeth a little */ teeth?: number; /** somebody you talk with, seen from an arm's length: the calm way of moving */ close?: boolean; /** a friend at the table, whose face you watch for minutes: everything in alive() */ alive?: boolean; /** (alive) seconds since they began to laugh; below nought when they do not */ laughing?: number; /** (alive) 0..1: a glass is at their lips */ sip?: number; /** (alive) somebody is talking to them */ listen?: boolean; /** (alive) half the turn of each eye towards the nose, so that both meet on what they look at (aim) */ cross?: number }

const { min, max, exp, sin, abs } = Math, clamp = (x: number, a: number, b: number) => min(b, max(a, x)), ease = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const roll = (f: Face) => hash(f.seed * 7.13 + (f.n = (f.n + 1) % 9973) * 1.37);

export function face(seed: number): Face { const f: Face = { w: new Float32Array(SHAPES.length), eye: [0, 0], seed, n: 0, t: 0, blink: -1, next: 0, was: [0, 0], dart: [0, 0], dartAt: 0, say: [], sayT: 0, rest: 0, smile: 0, brow: 0, talk: 0, more: [0, 0, 0], cross: 0 }; f.next = 0.4 + 5 * roll(f); f.dartAt = roll(f); return f; }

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

/** how the mouth stands at one moment of a line, for somebody close by. Two things at once: a jaw that opens once for each syllable, as far as it is loud, and lips that lean towards the sound and are already on
    their way to the next. A short sound is never reached in full; only m, b and p are: there the lips really meet. Each 0..1 */
export function calmMouth(sounds: readonly Sound[], t: number): { jaw: number; spread: number; round: number; part: number; shut: number; lip: number } {
  let jaw = 0, spread = 0, round = 0, part = 0, shut = 0, lip = 0;
  for (const s of sounds) { const a = t - s.at, b = s.at + s.for - t; if (a < -0.16 || b < -0.2) continue;
    if (s.mouth === 'mbp') { shut = max(shut, ease((a + 0.09) / 0.09) * ease((b + 0.10) / 0.09)); continue; }
    const near = ease((a + 0.11) / 0.16) * ease((b + 0.13) / 0.17), full = min(1, s.for / 0.17) * near; if (s.mouth === 'fv') { lip = max(lip, near * 0.7); continue; }
    if (!s.consonant) { const L = clamp(((s.loud ?? 0.5) - 0.32) / 0.36, 0, 1), o = JAW[s.mouth]! * (0.5 + 0.5 * L) * min(1, 0.5 + 2.6 * s.for) * ease((a + 0.13) / 0.2) * ease((b + 0.17) / 0.24); jaw += o * o * o; }
    const [x, y, z] = LEAN[s.mouth]!; spread += x * full; round += y * full; part += z * full; }
  return { jaw: Math.cbrt(jaw), spread: min(1, spread), round: min(1, round), part: min(1, part), shut, lip };
}
const JAW: Partial<Record<Mouth, number>> = { aa: 1, or: 0.78, ue: 0.52, oo: 0.46, ee: 0.44, sn: 0.4 }, LEAN: Partial<Record<Mouth, [number, number, number]>> = { aa: [0.08, 0, 0.16], ee: [0.55, 0, 0.20], ue: [0.18, 0, 0.26], oo: [0, 0.85, 0.12], or: [0, 0.45, 0.12], sn: [0.06, 0, 0.24] };
/** 0..1: how much this moment leans on a syllable: the loud ones of a line, where a head and a brow go along a little */
export function stress(sounds: readonly Sound[], t: number): number {
  let top = 0, k = 0; for (const s of sounds) if (!s.consonant) top = max(top, s.loud ?? 0); for (const s of sounds) if (!s.consonant && (s.loud ?? 0) > top * 0.94 && s.for > 0.09) k = max(k, ease((t - s.at + 0.12) / 0.22) * ease((s.at + s.for + 0.30 - t) / 0.34)); return k;
}

/** what alive() keeps from one frame to the next */
interface Life { /** cheeks, mouth, teeth, jaw, the brow, puzzlement, sip, attention, speech: how far and how fast, two numbers each */ s: Float32Array; /** the smile they have taken in, when they will take in the next one, and how long they have had this one */ heard: number; wait: number; held: number; busy: number; /** where the eyes wander to, for how long, and when next */ away: [number, number]; awayFor: number; awayAt: number; /** seconds since the glass left the lips */ sipped: number; was: number; /** blink: how long ago, how deep, and whether the last frame had speech */ since: number; deep: number; spoke: boolean; /** this laugh is as big as this */ big: number; laughed: number }
/** up between a and b, down between c and d */
const bump = (t: number, a: number, b: number, c: number, d: number) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));
/** a spring that never swings past: x and its speed at i, on its way to `to`. up and down are how quickly it comes and goes: 3.4 / speed seconds for most of the way */
function spring(s: Float32Array, i: number, to: number, up: number, down: number, dt: number) { const k = to > s[i] ? up : down; s[i + 1] += (k * k * (to - s[i]) - 2 * k * s[i + 1]) * dt; s[i] += s[i + 1] * dt; }

/** a laugh, this long after it starts: it takes the eyes, then the cheeks, then the mouth; the jaw drops and shakes with the breath; and it runs out into a smile. The shake keeps time with the chest (acts.ts). Each 0..1 */
export function laughter(t: number): { eyes: number; cheeks: number; mouth: number; jaw: number } {
  if (t < 0 || t > 4) return { eyes: 0, cheeks: 0, mouth: 0, jaw: 0 }; const shake = sin(t * 28 - 3 * sin(t * 1.7) + 0.7) * bump(t, 0.35, 0.6, 1.2, 2.3);
  return { eyes: bump(t, 0.02, 0.34, 1.6, 3.0), cheeks: bump(t, 0.06, 0.48, 1.8, 3.8) * (0.965 + 0.035 * shake), mouth: bump(t, 0.16, 0.62, 1.8, 3.5), jaw: max(0, bump(t, 0.20, 0.6, 1.5, 2.9) * (0.86 + 0.13 * shake)) };
}
/** small nods of somebody who follows what is said, for want.nod: mostly nothing, then two dips of a degree or two. seconds, and any number of their own */
export function nods(t: number, seed: number): number { const T = 3.7, s = Math.floor(seed) * 1009 + 17, k = t / T + hash(s), n = Math.floor(k), r = (i: number) => hash(s + n * 13 + i), u = (k - n) * T - 1.6 * r(1); return r(2) < 0.25 || u < 0 ? 0 : 0.045 * (0.6 + 0.6 * r(3)) * (bump(u, 0, 0.2, 0.22, 0.46) + 0.55 * bump(u, 0.44, 0.62, 0.64, 0.95)); }

/** which way two eyes must turn against the head to rest on a point. head: three rows of four numbers from the head at rest to the body as it is posed, from place h on; stand: the same from the body to the road, from place o on; eyes: both eyeballs,
    middle and radius, in the head at rest; at: the point, on the road. A person is made facing -y, with z up and their left +x. cross is half the angle between the two eyes */
export function aim(head: ArrayLike<number>, h: number, stand: ArrayLike<number>, o: number, eyes: ArrayLike<number>, at: ArrayLike<number>): { yaw: number; pitch: number; cross: number } {
  const back = (M: ArrayLike<number>, k: number, v: ArrayLike<number>) => [0, 1, 2].map((j) => M[k + j] * (v[0] - M[k + 3]) + M[k + 4 + j] * (v[1] - M[k + 7]) + M[k + 8 + j] * (v[2] - M[k + 11])), q = back(head, h, back(stand, o, at)), x = q[0] - (eyes[0] + eyes[4]) / 2, y = q[1] - (eyes[1] + eyes[5]) / 2, z = q[2] - (eyes[2] + eyes[6]) / 2, flat = Math.hypot(x, y);
  return { yaw: Math.atan2(x, -y), pitch: -Math.atan2(z, flat), cross: min(0.09, Math.atan2(abs(eyes[0] - eyes[4]) / 2, max(0.2, flat))) };
}

/** how far eyes go sideways for somebody at ease: all the way up to 17 degrees, and then less and less. Further round it is the head that has to come; eyes in their corners are all white */
function comfortable(a: number): number { const k = abs(a); return k < 0.3 ? a : Math.sign(a) * (0.3 + 0.18 * Math.tanh((k - 0.3) / 0.18)); }

/** how far a jaw has come up for an m, b or p, 0..1: it sets out before the lips do and lets go after them, or a whole chin snaps shut in two frames */
function rising(sounds: readonly Sound[], t: number): number { let k = 0; for (const s of sounds) if (s.mouth === 'mbp') k = max(k, ease((t - s.at + 0.17) / 0.17) * ease((s.at + s.for - t + 0.18) / 0.17)); return k; }

/** a friend's face, close by and for a long time. Little moves, and nothing moves that need not. A smile comes up in half a second, cheeks and lower lids first, and sinks back over a second or more: nobody holds one. They take
    things in a moment after they happen, each their own moment, so two faces never change on one frame. The eyes jump and rest, wander when they talk and stay when they listen; most blinks come with a look or at the end of a phrase */
function alive(f: Face, dt: number, m: Mood) {
  if (f.w.length < ALL.length) f.w = new Float32Array(ALL.length); const L = (f.life ??= { s: new Float32Array(22), heard: clamp(m.smile || 0, 0, 1), wait: -1, held: 9, busy: 0, away: [0, 0], awayFor: 0, awayAt: 1 + 2 * roll(f), sipped: 9, was: 0, since: 1, deep: 1, spoke: false, big: 1, laughed: -1 }), w = f.w, S = L.s, on = f.say.length > 0;
  // what they have noticed: a new smile is taken up after a tenth to a third of a second, and followed from there
  const want = clamp(m.smile || 0, 0, 1); if (abs(want - L.heard) > 0.03) { if (L.busy > 0) { L.heard = want; L.busy = 0.25; L.held = min(L.held, 0.4); } else if (L.wait < 0) L.wait = (f.seed & 1 ? 0.07 : 0.22) + 0.11 * roll(f); /* two who came in together, one after the other, are never on one frame */ else if ((L.wait -= dt) <= 0) { L.wait = -1; L.busy = 0.25; L.held = 0; L.heard = want; } } else { L.wait = -1; L.busy -= dt; } L.held += dt;
  const drift = 0.5 * sin(f.t * 0.61 + f.seed) + 0.5 * sin(f.t * 0.37 + f.seed * 2.3), fresh = 0.72 + 0.28 * (1 - ease((L.held - 1.2) / 2.6)) + 0.07 * drift; // a smile is at its fullest just after it comes; then it lives on, a little less, never quite still
  const lt = m.laughing ?? -1; if (lt >= 0 && L.laughed < 0) L.big = 0.82 + 0.18 * roll(f); L.laughed = lt; const ha = laughter(lt), big = L.big, sip = clamp(m.sip || 0, 0, 1);
  // the glass
  if (sip > 0.5) L.sipped = 0; else L.sipped += dt; const gulp = bump(L.sipped, 0.05, 0.2, 0.28, 0.5) + 0.7 * bump(L.sipped, 0.62, 0.76, 0.82, 1.05), press = bump(L.sipped, 0.02, 0.2, 1.1, 1.5), dry = 1 - max(S[10], 0.8 * press);
  const smile = L.heard * fresh * dry, to = on ? calmMouth(f.say, f.sayT + 0.075) : null; for (let left = min(dt, 0.1); left > 1e-6; left -= 1 / 120) { const h = min(left, 1 / 120); spring(S, 0, smile, 7.5, 3.1, h); spring(S, 2, S[0], 13, 7, h); spring(S, 10, sip, 14, 11, h); spring(S, 12, m.listen || on ? 1 : 0, 6, 3, h); spring(S, 14, to ? to.jaw * 0.30 : 0, 25, 20, h); spring(S, 16, to?.spread ?? 0, 24, 20, h); spring(S, 18, to?.round ?? 0, 20, 18, h); spring(S, 20, to?.lip ?? 0, 30, 24, h); spring(S, 4, to?.part ?? 0, 26, 22, h); spring(S, 6, (on ? 0.5 * stress(f.say, f.sayT + 0.05) : 0) + (m.surprise || 0) + 0.4 * (m.tease || 0) + 0.25 * ha.cheeks, 9, 5, h); spring(S, 8, m.puzzled || 0, 7, 4, h); }
  // the eyes: they jump to where they look and rest there. Somebody who talks looks away to think, a third of the time; somebody who listens does it less. Nobody holds anybody's eyes for more than about four seconds: past three it feels like a stare
  L.awayAt -= dt; if (L.awayFor > 0) L.awayFor -= dt; else if (L.awayAt <= 0) { const talk = on || m.talk; if (sip < 0.1 && lt < 0) { const a = roll(f), s_ = abs(m.yaw || 0) > 0.1 && roll(f) < 0.85 ? (m.yaw! > 0 ? -1 : 1) : roll(f) < 0.5 ? 1 : -1; L.away = [s_ * (0.12 + 0.16 * a), a < 0.35 ? -0.07 : 0.06 + 0.12 * roll(f)]; L.awayFor = talk ? 0.5 + 0.9 * roll(f) : 0.35 + 0.4 * roll(f); } L.awayAt = L.awayFor + (talk ? 0.9 + 1.8 * roll(f) : 2.2 + 2.2 * roll(f)); }
  if ((f.dartAt -= dt) <= 0) { f.dart = [(roll(f) * 2 - 1) * 0.022, (roll(f) * 2 - 1) * 0.014]; f.dartAt = 0.45 + 1.3 * roll(f); } // from one eye of the other to the other, and their mouth
  const go = L.awayFor > 0 ? 1 : 0, glass = clamp(S[10], 0, 1), gx = clamp(comfortable((m.yaw || 0) + go * L.away[0]) * (1 - glass) + f.dart[0], -0.50, 0.50), gy = clamp(((m.pitch || 0) + go * L.away[1]) * (1 - glass) + 0.20 * glass + f.dart[1], -0.34, 0.42) /* whoever drinks looks into the glass */, jump = Math.hypot(gx - f.was[0], gy - f.was[1]); f.was = [gx, gy];
  f.cross += ((m.cross || 0) - f.cross) * (1 - exp(-25 * dt)); const q = 1 - exp(-75 * dt); f.eye[0] += (gx - f.eye[0]) * q; f.eye[1] += (gy - f.eye[1]) * q;
  // blinks: about 17 a minute at rest, 26 while they talk or listen
  L.since += dt; if (jump > 0.14 && L.since > 0.9 && f.blink < 0 && roll(f) < 0.45) f.next = min(f.next, 0.02); const ended = L.spoke && !on; L.spoke = on; if (ended && L.since > 0.8 && roll(f) < 0.5) f.next = min(f.next, 0.06 + 0.12 * roll(f));
  if (f.blink >= 0) { f.blink += dt; if (f.blink > BLINK) { f.blink = -1; L.since = 0; f.next = m.listen || on || m.talk ? 0.9 + 3.1 * roll(f) : 1.7 + 4.2 * roll(f); } } else if ((f.next -= dt) <= 0) { f.blink = 0; L.deep = 0.93 + 0.07 * roll(f); }
  // and all of it on the face
  const talk = f.talk * (1 - ha.cheeks), shut = on ? calmMouth(f.say, f.sayT).shut * (1 - ha.mouth) : 0, free = 1 - shut, both = (a: number, b: number) => a + b - a * b, glow = min(1.1, both(clamp(S[0], 0, 1), 0.92 * big * ha.cheeks) * (1 - 0.15 * talk)), warm = min(1, both(clamp(S[2], 0, 1), 0.88 * big * ha.mouth) * (1 - 0.30 * talk)), wide_ = ease((warm - 0.58) / 0.38) * (1 - talk) * dry, down = clamp(f.eye[1] * 1.15, 0, 0.44);
  const lid = max(lids(f.blink) * L.deep * (1 - 0.07 * glow), min(0.46, down + 0.05 * glow + 0.15 * big * ha.eyes + 0.22 * S[10] + 0.20 * S[8])), hold = S[10];
  if (lt > 0 && on && shut < 0.05) hush(f); // a laugh takes the words away
  const open_ = both(0.20 * wide_, 0.68 * big * ha.jaw), lift = 1 - (on ? rising(f.say, f.sayT) * (1 - ha.mouth) : 0); // the rest of a laugh and the jaw it was made with go together, always in the same measure (muscle.py): one without the other pulls the corners of the mouth
  const quiet = (1 - clamp(talk, 0, 1)) * (1 - ha.mouth) * (1 - hold); // the brows only rest high while the mouth is still: speech and laughter need the room
  const loose = free * (1 - hold) * (1 - 0.6 * warm) * (1 - press); // nobody clenches their teeth at rest: the jaw hangs a hair and the lips only just meet
  w.fill(0); w[AT.blinkL] = w[AT.blinkR] = max(0, lid); w[AT.glow] = glow + 0.14 * big * ha.eyes; w[AT.warm] = warm * (1 - 0.35 * S[18]) * (1 - 0.7 * hold); w[AT.jaw] = open_ * free * (1 - hold); /* the laugh of two friends at a table: six millimetres open, the upper teeth and nothing below them */
  w[AT.hinge] = max(0, max(both(clamp(S[14] * lift, 0, 1), 0.775 * open_ * free * (1 - hold)), 0.09 * hold) + 0.045 * gulp + 0.05 * loose); w[AT.spread] = max(0, S[16]) * free; w[AT.round] = max(S[18] * (0.4 + 0.6 * free), 0.42 * hold); w[AT.part] = max(max(0, S[4]) * 0.8 * free, 0.10 * hold, 0.13 * loose); w[AT.mbp] = max(0.55 * shut, 0.30 * press * (1 - hold)); w[AT.fv] = max(0, S[20]) * free;
  /* a face at ease: brows that rest a little up, and go up further with a smile. Brows that stay where they are while the mouth smiles are what makes a face look pulled tight */
  w[AT.browAsk] = max(0, S[8]); w[AT.browUp] = max(0, 0.07 + 0.20 * warm * (1 - 0.5 * S[8]) + 0.03 * drift + (0.10 + 0.06 * warm) * quiet + 0.22 * S[6] + 0.05 * S[12] * (0.5 + 0.5 * drift) + clamp(-f.eye[1], 0, 0.3) * 0.5); w[AT.sad] = 0.6 * (m.sad || 0); w[AT.wide] = clamp(max((0.13 + 0.08 * quiet) * (1 - (0.8 - 0.2 * quiet) * glow), clamp(-(f.eye[1] + 0.10) * 0.8, 0, 0.18), 0.5 * (m.open || 0)), 0, 1) * (1 - lid); /* a lid goes up with the eye, but never bares the white above it: that is a glare */
  room(w, 2.5);
}
/** eight at once is all there is room for: when there are more, all of them give way by the size of the ninth, so none is ever dropped with a jump. soft: whatever is this many times larger than the ninth keeps all it has, and the lids and the shut lips have their places whether they need them or not */
function room(w: Float32Array, soft = 0) { const keep = [AT.blinkL, AT.blinkR, AT.mbp], n = SLOTS - (soft ? 3 : keep.filter((i) => w[i] >= 0.004).length), rest = [...w.keys()].filter((i) => !keep.includes(i) && w[i] >= 0.004).sort((a, b) => w[b] - w[a]); if (rest.length > n) { const cut = w[rest[n]]; for (const i of rest) w[i] = max(0, w[i] - (soft ? cut * clamp((soft * cut - w[i]) / ((soft - 1) * cut), 0, 1) : cut)); } }

/** what is eased, and how quickly each goes: about 3 / speed seconds to get there. Every one starts and stops softly */
const CALM = ['jaw', 'spread', 'round', 'part', 'glow', 'warm', 'ask', 'sad', 'brow', 'wide'] as const, PACE = [30, 24, 24, 26, 7.5, 7.5, 7, 6, 11, 7];
/** a calm face close by: at rest it rests. The smile comes up in the cheeks and the lower lids and the mouth goes after it; speech is laid over whatever they feel */
function calm(f: Face, dt: number, m: Mood) {
  if (f.w.length < ALL.length) f.w = new Float32Array(ALL.length); const w = f.w, c = (f.calm ??= new Float32Array(CALM.length * 2)), on = f.say.length > 0, q = on ? calmMouth(f.say, f.sayT + 0.075) : null, to = [q ? q.jaw * 0.52 : 0, q?.spread ?? 0, q?.round ?? 0, q?.part ?? 0, clamp(m.smile || 0, 0, 1), c[4], m.puzzled || 0, m.sad || 0, (on ? 0.5 * stress(f.say, f.sayT + 0.05) : 0) + (m.surprise || 0) + 0.4 * (m.tease || 0), m.open || 0];
  for (let left = min(dt, 0.1); left > 1e-6; left -= 1 / 120) { const h = min(left, 1 / 120); for (let i = 0; i < CALM.length; i++) { const p = i * 2, k = PACE[i]; c[p + 1] += (k * k * ((i === 5 ? c[8] : to[i]) - c[p]) - 2 * k * c[p + 1]) * h; c[p] += c[p + 1] * h; } }
  const v = (i: number) => clamp(c[i * 2], 0, 1.2), shut = on ? calmMouth(f.say, f.sayT).shut : 0, free = 1 - shut, talk = f.talk, lid = max(lids(f.blink), min(0.4, clamp(f.eye[1] * 1.15, 0, 0.42) + 0.09 * v(4) + 0.22 * v(7)));
  w.fill(0); w[AT.blinkL] = w[AT.blinkR] = lid; w[AT.hinge] = v(0) * free; w[AT.spread] = v(1) * free; w[AT.round] = v(2) * (0.4 + 0.6 * free); w[AT.part] = (v(3) * 0.8 + (m.teeth || 0) * v(5) * v(5) * (1 - talk)) * free; w[AT.mbp] = 0.55 * shut; w[AT.fv] = q?.lip ?? 0;
  w[AT.glow] = v(4); w[AT.warm] = v(5) * (1 - 0.35 * talk) * (1 - 0.3 * v(2)); w[AT.browAsk] = v(6); w[AT.sad] = 0.6 * v(7); w[AT.browIn] = 0.45 * v(7); w[AT.browUp] = 0.22 * v(8); w[AT.wide] = 0.5 * v(9) * (1 - lid);
  room(w);
}

export function live(f: Face, dt: number, m: Mood = {}): void {
  f.t += dt; const w = f.w, gy = clamp(m.yaw || 0, -0.5, 0.5), gp = clamp(m.pitch || 0, -0.32, 0.36), go = (r: number) => 1 - exp(-r * dt);
  // the mouth
  const own = f.say.length > 0, last = own ? f.say[f.say.length - 1] : null; if (own) { f.sayT += dt; if (f.sayT > last!.at + last!.for + 0.1) { hush(f); f.rest = 0.25 + 0.7 * roll(f); } } else if (m.talk && !(m.laugh && m.laugh > 0.3) && !(m.laughing! >= 0) && !m.sip) { if ((f.rest -= dt) <= 0) play(f, murmur(() => roll(f))); }
  mouthAt(f.say, f.sayT, w); f.talk += ((f.say.length ? 1 : 0) - f.talk) * go(9); if (m.alive) { alive(f, dt, m); return; }
  // the eyes: small quick jumps, then still
  if ((f.dartAt -= dt) <= 0) { const big = m.close ? 0.012 : m.steady ? 0.025 : 0.07; f.dart = [(roll(f) * 2 - 1) * big, (roll(f) * 2 - 1) * big * 0.45]; f.dartAt = (m.steady ? 0.7 : 0.35) + 1.6 * roll(f); }
  const q = go(55); f.eye[0] += (clamp(gy + f.dart[0], -0.5, 0.5) - f.eye[0]) * q; f.eye[1] += (gp + f.dart[1] - f.eye[1]) * q;
  // blinks, every two to six seconds, and often with a big look
  if (abs(gy - f.was[0]) + abs(gp - f.was[1]) > 0.3) { f.was = [gy, gp]; if (f.blink < 0 && f.next > 0.05 && roll(f) < 0.6) f.next = 0.03; }
  if (f.blink >= 0) { f.blink += dt; if (f.blink > BLINK) { f.blink = -1; f.next = 2 + 4 * roll(f); } } else if ((f.next -= dt) <= 0) f.blink = 0;
  if (m.close) { calm(f, dt, m); return; }
  const laugh = m.laugh || 0, sad = m.sad || 0, // (|| and not ??: one bad number must never freeze a face)
     shut = lids(f.blink), low = clamp(f.eye[1] * 1.15, 0, 0.42), lid = max(shut, min(0.5, low + 0.26 * laugh + 0.05 * f.smile)); w[AT.blinkL] = w[AT.blinkR] = lid; w[AT.wide] = max(clamp(-(f.eye[1] + 0.08) * 1.3, 0, 0.35), m.open || 0) * (1 - lid); // looking up lifts the lids a little, never into a stare
  // and what they feel
  f.smile += (clamp((m.smile || 0) + 0.8 * laugh, 0, 1) - f.smile) * go(4.5); f.brow += ((f.talk > 0.5 ? 0.12 + 0.3 * max(0, sin(f.t * 2.1 + f.seed) * sin(f.t * 0.77)) : 0) + 0.25 * laugh + clamp(-f.eye[1], 0, 0.3) * 0.8 - f.brow) * go(7);
  w[AT.smile] = f.smile * (1 - 0.55 * f.talk) * (1 - 0.6 * w[AT.mbp]); w[AT.browUp] = f.brow; w[AT.browDown] = 0; w[AT.sad] = sad * (1 - f.smile); w[AT.browIn] = 0.7 * sad; w[AT.jaw] = laugh * (0.24 + 0.10 * sin(f.t * 21)) * (1 - w[AT.mbp]); if (m.teeth) w[AT.sn] += m.teeth * f.smile * f.smile * (1 - f.talk) * (1 - w[AT.mbp]);
  const x = f.more, e = go(6); x[0] += ((m.puzzled || 0) - x[0]) * e; x[1] += ((m.surprise || 0) - x[1]) * go(12); x[2] += ((m.tease || 0) - x[2]) * e; const [pz, sp, te] = x;
  if (pz + sp + te > 0.003) { w[AT.browIn] = min(1.35, w[AT.browIn] + 1.35 * pz); w[AT.browDown] = min(1, 0.2 * pz); w[AT.smile] *= 1 - pz; w[AT.sad] = min(1, w[AT.sad] + 0.10 * pz * (1 - 0.6 * f.talk)); w[AT.or] += 0.16 * pz * (1 - f.talk) * (1 - w[AT.mbp]); w[AT.browUp] = min(1, w[AT.browUp] + 0.85 * sp + 0.5 * te); w[AT.wide] = min(1, w[AT.wide] + 0.55 * sp * (1 - lid)); w[AT.jaw] += 0.16 * sp * (1 - f.talk); w[AT.smile] = min(1, w[AT.smile] + 0.3 * te * (1 - 0.5 * f.talk)); }
}

/** how many shapes can be at work at once in one face */
export const SLOTS = 8;
/** for the shader: the strongest SLOTS shapes as (number + 1) * 4 + how much, then a zero, then the turn of the eyes. 12 numbers */
export function send(f: Face, D: Float32Array, o: number): void {
  let n = 0; for (let k = 0; k < 12; k++) D[o + k] = 0;
  for (let i = 0; i < f.w.length; i++) { const v = min(1.5, f.w[i]); if (v < 0.004) continue; if (n < SLOTS) D[o + n++] = (i + 1) * 4 + v; else { let k = 0; for (let j = 1; j < SLOTS; j++) if (D[o + j] % 4 < D[o + k] % 4) k = j; if (v > D[o + k] % 4) D[o + k] = (i + 1) * 4 + v; } }
  D[o + 8] = f.eye[0]; D[o + 9] = f.eye[1]; D[o + 10] = f.life ? f.cross : 0;
}
