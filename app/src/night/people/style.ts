// How one person carries themselves: their recipe turned into numbers the walk can use. Only the sliders count
// (lean.move first, then build, age, clothes, traits); `gender` is never read.
//
// Where the figures come from
//   speed and step: equal walks at equal Froude speed, step length follows leg length not sex once scaled (Bruening
//     et al. 2020, PMC7440644: normalised step length p = .12). Walk ratio near 0.0058 m per step/min.
//   feminine: more pelvic list, more turn of the pelvis and chest, more arm swing at the shoulder, steadier trunk and
//     head side to side (Bruening 2015 and 2020: pelvis frontal eta2 .44, transverse .32, torso transverse .57, shoulder .18;
//     torso frontal no difference). Those studies disagree on size, so the gap here is kept to 2 to 4 degrees.
//   arm swing: the upper arm goes 25 to 28 degrees (sd 9) at 1.0 to 1.5 m/s and the elbow 14 to 16 (Applied Sciences 2025, 15(12):6593, 20 men).
//     Mirelman 2015 (PMC4549059, 60 people) has 53 degrees at 35 years and 36 to 44 past 60, sides 6 to 10 % apart, but worn on the WRIST: that
//     is the forearm, elbow and all. Until 28 Dec 2026 it was given to the upper arm here, and everybody walked like a parade.
//   what a walk is made of at each speed: 15 strides of 5 people from the Carnegie Mellon recordings, in walk.limits.ts. Shoulders turn 3 to 11
//     degrees (Mirelman: 7, sd 2, at the back), hips rise and fall 2 to 6 % of a leg, the head leans and turns a degree or two each way.
//   hip 30 flexed to 10 extended, knee 10 to 18 after landing and about 60 in swing, stance 60 % (Perry; Winter).
//   heavy: slower, shorter, wider, longer on both feet (PMC5123614). flip-flops: shorter, flatter landing (PMC3907140).
//   heels: shorter stride, less ankle, less clearance (PubMed 40608665).
import { RAD, type Rig } from './body';

export interface Person { seed: number; role?: string; gender?: string; ancestry?: string; age: number; cm: number; lean: { move: number; frame: number; style?: number }; build: { weight: number; muscle?: number }; clothes?: { outfit?: string; legs?: string }; traits?: { energy: number; warmth: number; nerve: number; patience: number; curiosity: number }; /** how their hand lies on their hip, where the usual way does not fit: metres further in, forward and up from the hip, and how far the fingers lie round to the front, rad */ hip?: [number, number, number, number] }
export type Shoe = 'shoes' | 'flipflops' | 'heels' | 'barefoot';
export type Carry = 'free' | 'pocket' | 'behind' | 'strap';

export const hash = (n: number) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
const { min, max, sqrt } = Math, clamp = (v: number, a: number, b: number) => min(b, max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** what this person has on their feet, unless you say otherwise */
export function shoes(p: Person): Shoe { const h = hash(p.seed * 31 + 5), o = p.clothes?.outfit ?? 'casual', f = p.lean.style ?? p.lean.move; if (o === 'night') return f > 0.6 && h < 0.7 && p.age < 60 ? 'heels' : 'shoes'; if (o === 'office') return f > 0.7 && h < 0.35 && p.age < 55 ? 'heels' : 'shoes'; if (o === 'uniform' || o === 'vest') return h < 0.12 ? 'flipflops' : 'shoes'; return h < 0.5 ? 'flipflops' : 'shoes'; }

export type Style = ReturnType<typeof style>;
export function style(p: Person, r: Rig, shoe: Shoe, mood: number, tired: number) {
  const f = clamp(p.lean.move, 0, 1), t = p.traits ?? { energy: 0.5, warmth: 0.5, nerve: 0.5, patience: 0.5, curiosity: 0.5 }, old = clamp((p.age - 38) / 37, 0, 1.1) ** 1.3, fat = clamp((p.build.weight - 0.46) / 0.42, 0, 1.1), big = clamp(((p.build.muscle ?? 0.5) - 0.5) / 0.4, -0.5, 1), shy = clamp((0.5 - t.nerve) / 0.4 - mood * 0.25, 0, 1), up = clamp(t.energy - 0.5 + mood * 0.25 - tired * 0.45, -0.7, 0.6), k = r.tall / 1.68, L = r.L;
  const g = (i: number) => { const s = p.seed * 97 + i * 13; return (hash(s) + hash(s + 1) + hash(s + 2) - 1.5) * 0.82; }; // -1..1, mostly small: this person's own quirks
  const heel = shoe === 'heels' ? 1 : 0, flip = shoe === 'flipflops' ? 1 : 0, bare = shoe === 'barefoot' ? 1 : 0;
  const thigh = r.rest[45 * 3], sh = r.rest[6 * 3], G = r.girth, hipw = G?.hip ?? thigh + (0.097 + 0.075 * fat + (p.clothes?.legs === 'skirt' ? 0.004 : 0)) * k, arm = r.arm[0].a + r.arm[0].b;
  const froude = clamp((0.385 + 0.16 * up + 0.05 * (0.5 - t.patience)) * (1 - 0.24 * old) * (1 - 0.13 * fat) * (1 - 0.13 * heel) * (1 - 0.07 * flip) * (1 + 0.18 * g(0)), 0.2, 0.52), root = sqrt(9.81 * L);
  const swing = clamp(1 + 0.16 * (f - 0.5) + 0.5 * up - 0.38 * old - 0.4 * shy - 0.1 * fat + 0.32 * g(1), 0.35, 1.32), uneven = 0.09 * g(2) + 0.05 * Math.sign(g(3));
  const abd = Math.asin(clamp((hipw + 0.053 * k - sh) / arm, 0.02, 0.46)), wide = max(abd, mix(8.5 + 4 * max(0, big), 4.5, f) * RAD * (1 - 0.3 * shy));
  const c = 1.235 * (1 - 0.035 * (f - 0.5)) * (1 - 0.12 * old) * (1 - 0.06 * fat) * (1 - 0.06 * tired) * (1 - 0.09 * heel) * (1 - 0.055 * flip) * (1 - 0.05 * shy) * (p.clothes?.legs === 'skirt' ? 0.965 : 1) * (1 + 0.03 * g(4)) * clamp(1 - 3 * (0.138 - r.leg[0].ball / L), 0.92, 1); /* a short foot rolls less far */ // step = c L sqrt(froude)
  const hit = (21 - 8 * old - 3 * fat - 9 * flip - 13 * heel - 3 * tired - 3 * shy - 5 * bare) * RAD, flat_ = clamp((14 - hit / RAD) / 5, 0, 1);
  return {
    f, k, L, old, fat, shy, up, tired, mood, traits: t, root, froude, heel, flip,
    pace: froude * root, top: 0.62 * root, c, /** how far ahead of the hip a heel lands, as a share of the stride: a flat, flip-flop step lands nearer the body */ lead: 0.225 - 0.019 * flat_ * (1 - f) * (1 - 0.7 * old), tempo: 0.022 + 0.01 * old + 0.012 * tired,
    half: (mix(0.052, 0.04, f) + 0.022 * fat + 0.01 * old + 0.005 * heel * -1 + 0.005 * g(5)) * k, stand: (mix(0.115, 0.078, f) + 0.025 * fat + 0.01 * old - 0.012 * shy + 0.01 * g(6)) * k,
    toe: [(mix(8, 5, f) + 3.5 * old + 4 * fat + 3.5 * g(7)) * RAD, (mix(8, 5, f) + 3.5 * old + 4 * fat + 3.5 * g(8)) * RAD], limp: 0.006 * g(9), long: 0.012 * g(10),
    off: (60 - 11 * old - 5 * fat - 3 * flip - 9 * heel - 5 * tired + 3 * up) * RAD, hit, lift: (0.098 - 0.03 * old - 0.012 * flip - 0.008 * tired) * k, duty: 0.02 * old + 0.02 * fat + 0.012 * flip + 0.01 * heel,
    knee: (2 + 6 * old + 1.5 * fat + 3 * heel + 2.5 * tired) * RAD, give: (13 - 5 * old + 2 * fat) * RAD,
    list: (mix(3.1, 4.4, f) - 0.8 * old + 0.4 * heel) * RAD, twist: (mix(3.6, 4.9, f) - 1.2 * old + 0.5 * fat) * RAD, counter: max(0.6, mix(1.9, 2.4, f) - 0.5 * old + 0.6 * up + 1.2 * g(29)) * RAD * swing ** 0.5, /** the head: how much of this small going with the step they let through */ head: 1 + 0.45 * g(34) + 0.2 * old, trunk: (mix(1.7, 1.3, f) + 1.3 * fat + 1.3 * old + 0.4 * g(11)) * RAD, sway: (mix(0.017, 0.015, f) + 0.012 * fat + 0.007 * old) * k,
    tilt: (mix(-1, 2.5, f) + 1.8 * heel - 4 * old + 1.5 * g(12)) * RAD, hip: (mix(2.6, 5.2, f) + 1 * g(13)) * RAD,
    lean: (1.5 + 9 * old + 3.5 * shy + 4 * tired - 2.5 * fat - 1.5 * max(0, mood) - 1.2 * heel + 1.6 * g(14)) * RAD, round: (10 * old + 7 * shy + 6 * tired + 3 * g(15)) * RAD, chin: (3 + 9 * shy + 7 * tired + 3 * old - 3 * mood + 2 * g(16)) * RAD, poke: (9 * old + 5 * shy + 4 * tired + 2 * g(17)) * RAD, cant: 2.4 * g(18) * RAD,
    shUp: [(3 * shy + 1.6 * g(19)) * RAD, (3 * shy - 1.6 * g(19)) * RAD], shFwd: (mix(1, -1, f) + 9 * shy + 6 * old + 4 * tired + 2 * g(20)) * RAD,
    armA: [11.4 * RAD * swing * (1 + uneven), 11.4 * RAD * swing * (1 - uneven)], armF: (mix(0, -2, f) - 3 + 2 * g(21)) * RAD, abd: [wide + 0.8 * RAD * g(22), wide - 0.8 * RAD * g(22)], elb: [(mix(12, 14, f) + 5 * old + 4 * shy + 5 * g(30) + 2 * g(23)) * RAD, (mix(12, 14, f) + 5 * old + 4 * shy + 5 * g(30) + 2 * g(24)) * RAD], elbA: (25 + 10 * up + 9 * g(25)) * RAD * swing ** 0.6, rho: (mix(7, 4, f) + 3 * g(31)) * RAD, /** how much the hips rise and fall, against others at that speed */ bob: 1 + 0.16 * g(35) - 0.08 * old, /** how loose the wrists are, and how busy the fingers */ limp_: 1 + 0.35 * g(32) - 0.25 * old, busy: clamp(0.8 + 0.5 * g(33) + 0.35 * up + 0.3 * shy, 0.35, 1.5), pron: (mix(34, 25, f) + 5 * g(26)) * RAD, curl: (31 + 6 * g(27) - 4 * f + 5 * old) * RAD, lag: 0.28 + 0.1 * g(28),
    skirt: p.clothes?.legs === 'skirt' ? 1 : 0, breath: (0.22 + 0.05 * hash(p.seed + 77) + 0.04 * fat), hipw, waist: G?.waist ?? hipw * (0.8 + 0.1 * fat), belly: G?.belly ?? (0.137 + 0.12 * fat + 0.015 * max(0, big)) * k, back: G?.back ?? mix(0.112, 0.136, f) * k, chest: G?.chest ?? (0.17 + 0.07 * fat - 0.012 * f) * k, lap: G?.lap ?? (0.082 + 0.05 * fat) * k, sit: (0.088 + 0.03 * fat) * k, right: hash(p.seed * 5 + 3) < 0.9 ? 1 : 0,
    carry: (() => { const h = hash(p.seed * 11 + 9); return p.age > 58 && h < 0.35 ? 'behind' : h > 0.88 && f < 0.6 && p.clothes?.legs !== 'skirt' ? 'pocket' : 'free'; })() as Carry,
  };
}
