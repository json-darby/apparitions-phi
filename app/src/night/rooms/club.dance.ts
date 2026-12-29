// How the people in the club move. Every clip is a real body from the people engine (people/move.ts): it turns, lifts a glass,
// leans over to say something. On top of that goes the dancing, which is only here.
//
// A way to dance is not a clip but a set of numbers: how deep the knees give, on which beats, how far the hips go, what each
// hand does. So one way can melt into the next over three beats, from the hips first to the hands last, and nobody ever
// switches. The feet are steps written down beforehand, each landing on the beat; a foot that carries weight never moves.
// The track is 120 beats a minute and its first beat is at second 0: so is everybody's.
import { held, JOINTS, make, phone, pose, ready, skin, step, type Mover, type Person, type Rig, type Sit, type Want } from '../people/move';
import { dice } from './kit';

export const BEAT = 60 / 120, BEATS = 64, LONG = BEATS * BEAT, RATE = 10, FRAMES = Math.round(LONG * RATE), THINGS = 2; // the last two bones are the glass and the phone
const { sin, cos, PI, max, min, abs, hypot, exp } = Math, TAU = PI * 2, smooth = (t: number) => { const x = min(1, max(0, t)); return x * x * (3 - 2 * x); };

/** what a hand does: how far the upper arm is forward and out, how bent, how far the forearm turns in; how much each of those breathes, over how many beats; the wrist */
interface Hand { F: number; A: number; E: number; inn: number; dF?: number; dA?: number; dE?: number; per?: number; wr?: number; dw?: number; /** or a place it rests on */ at?: 'chest' | 'neck' | 'head' | 'friend' }
interface Way { /** how much of the bounce is on every beat, every second, every fourth */ b: [number, number, number]; /** knees, m */ give: number; nod: number; /** chin down, or up when less than 0 */ chin: number; chest: number; /** the back: forward, or back */ lean: number; sway: number; /** beats to a side */ every: number; twist: number; heel: number; sh: number; hip: number; roll: number; /** head over to a side with the sway */ cant: number; /** forward and back */ rock: number; feet: keyof typeof FEET; /** feet further apart, or closer */ wide: number; arms: [Hand, Hand]; /** the engine's own arms: folded, or in the pockets */ keep?: 'fold' | 'pocket'; spin?: boolean }
const H = (F: number, A: number, E: number, inn: number, o: Partial<Hand> = {}): Hand => ({ F, A, E, inn, ...o }), LOOSE = H(0.02, 0.17, 0.62, 0.22, { dF: 0.1, dE: 0.1, per: 4 }), HANG = H(0, 0.13, 0.34, 0.14, { dF: 0.04, per: 4 });
/** four, eight or sixteen beats of feet: beat, foot (0 their left), how far to their left and behind them, whether it only touches */
type Tread = [beat: number, foot: 0 | 1, x: number, y: number, touch: boolean, slow?: number];
const FEET = {
  none: [0, []], travel: [8, [[0, 0, 0.2, 0, false], [1, 1, 0.17, 0.02, false], [2, 0, 0.36, 0, false], [3, 1, 0.32, 0.03, true], [4, 1, 0.12, 0, false], [5, 0, 0.16, 0.02, false], [6, 1, -0.05, 0, false], [7, 0, 0, 0.03, true]]],
  quick: [4, [[0, 0, 0.07, -0.05, false], [0.5, 1, -0.02, 0.04, false], [1, 0, 0, 0.03, false], [2, 1, -0.07, -0.05, false], [2.5, 0, 0.02, 0.04, false], [3, 1, 0, 0.03, false]]],
  side: [8, [[0, 0, 0.17, -0.02, false], [2, 1, 0.12, 0, false], [4, 1, -0.17, -0.02, false], [6, 0, -0.12, 0, false]]],
  small: [16, [[0, 0, 0.08, 0, false], [4, 1, 0.02, 0.03, false], [8, 1, -0.08, 0, false], [12, 0, -0.02, 0.03, false]]],
  stomp: [4, [[0, 0, 0.03, -0.12, false], [1, 1, -0.02, 0.15, false], [2, 0, 0, 0.03, false], [3, 1, 0, 0, true]]],
} as const satisfies Record<string, readonly [number, readonly Tread[]]>;
const way = (o: Partial<Way>): Way => ({ b: [0, 1, 0], give: 0.045, nod: 0.12, chin: 0.1, chest: 0.05, lean: 0.03, sway: 0.05, every: 2, twist: 0.12, heel: 0.4, sh: 0.05, hip: 0, roll: 0.08, cant: 0.03, rock: 0, feet: 'none', wide: 0.02, arms: [LOOSE, LOOSE], ...o });
/** sixteen ways to dance to this, and none of them looks like another from across the room */
export const WAYS = {
  travel: way({ b: [0.35, 0.65, 0], give: 0.06, nod: 0.16, sway: 0.08, twist: 0.26, heel: 0.55, sh: 0.09, feet: 'travel', arms: [H(0.04, 0.22, 1.0, 0.25, { dF: 0.2, dE: 0.15, per: 4 }), H(0.04, 0.22, 1.05, 0.25, { dF: -0.2, dE: 0.15, per: 4 })] }),
  spot: way({ give: 0.014, nod: 0.2, chin: 0.2, chest: 0.05, sway: 0.018, every: 4, twist: 0.05, heel: 0.06, sh: 0.16, wide: -0.03, arms: [HANG, HANG] }),
  rock: way({ give: 0.1, nod: 0.1, chin: 0.14, chest: 0.12, lean: 0.12, rock: 0.09, sway: 0.03, twist: 0.08, heel: 0.2, wide: 0.1, arms: [H(0.12, 0.34, 1.35, 0.35, { dE: 0.2, per: 2 }), H(0.12, 0.34, 1.35, 0.35, { dE: 0.2, per: 2 })] }),
  hips: way({ b: [0, 0.5, 0.5], give: 0.04, nod: 0.05, hip: 0.085, roll: 0.17, sway: 0.06, twist: 0.2, heel: 0.55, cant: 0.09, wide: 0.05, arms: [H(0, 0.17, 0.5, 0.15, { dF: 0.08, dA: 0.05, per: 4 }), HANG] }),
  neck: way({ b: [0, 0.5, 0.5], give: 0.03, nod: 0.05, chin: 0.05, sway: 0.09, every: 4, roll: 0.12, cant: 0.17, twist: 0.1, arms: [H(0, 0, 0, 0, { at: 'neck' }), HANG] }),
  quick: way({ b: [1, 0, 0], give: 0.032, nod: 0.05, chin: 0.06, chest: 0.02, sway: 0.03, every: 1, twist: 0.1, heel: 0.75, sh: 0.02, feet: 'quick', wide: -0.01, arms: [H(0.06, 0.24, 1.5, 0.4, { dE: 0.05, per: 2 }), H(0.06, 0.24, 1.5, 0.4, { dE: 0.05, per: 2 })] }),
  shoulders: way({ b: [0.4, 0.6, 0], give: 0.045, sh: 0.25, twist: 0.2, feet: 'side', arms: [H(-0.02, 0.26, 1.15, 0.2, { dF: 0.16, per: 2 }), H(-0.02, 0.26, 1.15, 0.2, { dF: -0.16, per: 2 })] }),
  turner: way({ give: 0.045, nod: 0.07, sway: 0.06, twist: 0.1, wide: 0, spin: true, arms: [H(0.06, 0.42, 0.75, 0.05, { dA: 0.08, per: 8 }), H(0.06, 0.36, 0.95, 0.12, { dA: 0.08, per: 8 })] }),
  back: way({ give: 0.05, nod: 0.05, chin: -0.36, chest: -0.05, lean: -0.17, sway: 0.06, every: 4, cant: 0.08, wide: 0.06, arms: [H(-0.08, 0.24, 0.42, 0.05, { dA: 0.06, per: 8 }), H(-0.08, 0.24, 0.42, 0.05, { dA: 0.06, per: 8 })] }),
  head: way({ b: [1, 0, 0], give: 0.05, nod: 0.4, chin: 0.34, chest: 0.1, lean: 0.2, sway: 0.03, twist: 0.06, wide: 0.06, arms: [H(0.2, 0.2, 1.0, 0.3, { dF: 0.08, per: 1 }), H(0.2, 0.2, 1.0, 0.3, { dF: 0.08, per: 1 })] }),
  folded: way({ b: [0.55, 0.45, 0], give: 0.035, nod: 0.2, chin: 0.12, sway: 0.03, twist: 0.05, wide: 0.03, keep: 'fold' }),
  pockets: way({ b: [1, 0, 0], give: 0.04, nod: 0.16, chin: 0.16, sway: 0.05, sh: 0.1, twist: 0.12, keep: 'pocket' }),
  wrists: way({ give: 0.04, nod: 0.08, sway: 0.065, twist: 0.16, sh: 0.07, cant: 0.07, feet: 'small', arms: [H(0.12, 0.26, 1.5, 0.3, { dE: 0.28, dA: 0.08, per: 4, wr: 0.1, dw: 0.6 }), H(0.12, 0.26, 1.5, 0.3, { dE: -0.28, dA: 0.08, per: 4, wr: 0.1, dw: 0.6 })] }),
  hair: way({ give: 0.05, nod: 0.05, chin: 0.08, hip: 0.06, sway: 0.08, roll: 0.15, heel: 0.55, cant: 0.08, wide: 0.03, arms: [H(0, 0, 0, 0, { at: 'head' }), H(0, 0, 0, 0, { at: 'head' })] }),
  stomp: way({ b: [0, 0.25, 0.75], give: 0.085, nod: 0.18, chest: 0.09, lean: 0.09, sway: 0.05, twist: 0.2, heel: 0.3, feet: 'stomp', arms: [H(0.08, 0.28, 1.55, 0.35, { dF: 0.14, per: 4 }), H(0.08, 0.28, 1.55, 0.35, { dF: -0.14, per: 4 })] }),
  drink: way({ b: [0.7, 0.3, 0], give: 0.036, nod: 0.12, sway: 0.045, twist: 0.1, feet: 'small', arms: [LOOSE, LOOSE] }),
  friend: way({ b: [0, 0.3, 0.7], give: 0.03, nod: 0.06, sway: 0.075, every: 4, roll: 0.08, cant: 0.1, twist: 0.04, arms: [H(0, 0, 0, 0, { at: 'friend' }), HANG] }),
} satisfies Record<string, Way>;
export type WayName = keyof typeof WAYS;
/** how much room somebody needs to dance this, from the middle of them to the middle of the next: those who travel or have their elbows out need more */
export const ROOM: Partial<Record<WayName, number>> = { travel: 1.0, hair: 0.82, turner: 0.78, hips: 0.72, shoulders: 0.72, stomp: 0.74, rock: 0.72, wrists: 0.7, quick: 0.68 };
export type Kind = 'dance' | 'friend' | 'talk' | 'listen' | 'glass' | 'seat' | 'seatTalk' | 'stool' | 'decks';
export type Kin = 'thai' | 'black' | 'white';
/** one page of the book of movement: whose, and what. A dance has two or three ways in it, how big it is, and where each begins (beats) */
export interface Page { who: number; kin: Kin; kind: Kind; ways?: WayName[]; from?: number[]; size?: number; off?: boolean; hold?: boolean }
/** who is out tonight. The city is mostly Thai: so is the club */
export const CAST: [name: string, kin: Kin, other: Kind[]][] = [
  ['boat', 'thai', ['decks', 'listen']], ['noi', 'thai', ['seatTalk']], ['krit', 'thai', ['stool', 'talk']], ['tida', 'thai', ['talk']], ['nat', 'thai', ['seat', 'listen']], ['art', 'thai', ['seatTalk', 'friend']],
  ['jum', 'thai', ['stool', 'friend']], ['win', 'thai', ['glass']], ['fon', 'thai', ['glass', 'friend']], ['ken', 'thai', ['talk']], ['gift', 'thai', ['glass']], ['bee', 'thai', ['seat']], ['pim', 'thai', ['seat', 'listen']], ['kwan', 'thai', ['seatTalk', 'talk']],
  ['kofi', 'black', ['listen']], ['zola', 'black', []], ['nina', 'black', ['seat']], ['marc', 'white', ['glass']],
];
/** long hair that hangs in strands: lovely further off, but close by, from behind, it looks like something else */
const named = (n: string) => CAST.findIndex((c) => c[0] === n);
export const STRANDS = new Set(['noi', 'tida', 'zola'].map(named)), AFRO = named('kofi'), LOCS = named('zola');
export const PAGES: Page[] = (() => {
  const o: Page[] = [], r = dice(41), all = (Object.keys(WAYS) as WayName[]).filter((w) => w !== 'friend' && w !== 'drink'), sizes = [1, 0.4, 1.4, 1, 1, 1.35, 1, 0.42, 1, 1.4, 1, 1, 1.35, 1, 0.45, 1, 1.4, 1, 1, 1]; let n = 0;
  CAST.forEach(([, kin, other], who) => { for (let q = 0; q < 2; q++) { const hold = (who * 2 + q) % 9 === 4, a = all[n % all.length], b = all[(n * 4 + 5 + q) % all.length], c = all[(n * 7 + 9) % all.length], ways: WayName[] = hold ? ['drink', 'wrists', 'drink', 'spot'] : [...new Set([a, b, c])]; if (ways.filter((w) => w === 'turner').length) ways.sort((x, y) => (x === 'turner' ? -1 : y === 'turner' ? 1 : 0)); const from = ways.map((_, k) => Math.round((k * BEATS) / ways.length + (k ? (r() - 0.5) * 6 : 0))); o.push({ who, kin, kind: 'dance', ways, from, size: sizes[n % sizes.length], off: n % 11 === 7, hold }); n++; } for (const k of other) o.push({ who, kin, kind: k, ...(k === 'friend' ? { ways: ['friend'] as WayName[], from: [0], size: 1 } : {}) }); }); return o;
})();
/** what they are dancing at a beat of the clip */
export const wayAt = (p: Page, beat: number): WayName | null => { if (!p.ways) return null; const b = ((beat % BEATS) + BEATS) % BEATS; let k = 0; p.from!.forEach((f, i) => { if (b >= f + 1.5) k = i; }); if (b < p.from![0] + 1.5) k = p.ways.length - 1; return p.ways[k]; };

// where things are in a body's list of numbers (people/body.ts)
const PX = 0, PY = 1, PZ = 2, PP = 3, PL = 4, PW = 5, CP = 6, CL = 7, CW = 8, HP = 10, HL = 11, HW = 12, CLAV = 14, ARM = 18, FOOT = 58;
type Do = [from: number, to: number, what: 'drink' | 'talk' | 'laugh' | 'turn' | 'lean', much?: number];
/** what happens in a clip of somebody who is not dancing, or who dances with a glass. Nothing is still going on at the end, where it runs into its own beginning */
function plan(kind: Kind, p: Page, r: () => number): Do[] {
  const o: Do[] = [], end = LONG - 2.6, any = (a: number, b: number) => a + (b - a) * r(); let t = any(0.4, 2.4); const add = (long: number, what: Do[2], much?: number) => { if (t + long < end) o.push([t, t + long, what, much]); t += long; };
  if (kind === 'dance') { if (p.hold) { t = any(3, 6); while (t < end) { add(3.4, 'drink'); t += any(6, 11); } } else if (!p.ways!.includes('turner')) for (let q = 0; q < 2; q++) { t = any(q ? 17 : 3, q ? 21 : 7); add(any(4, 7), 'turn', any(0.35, 0.95) * (r() < 0.5 ? -1 : 1)); } return o; } if (kind === 'friend') return o;
  while (t < end) {
    if (kind === 'glass' || kind === 'stool' || kind === 'seat') { const q = r(); if (q < 0.6) add(3.4, 'drink'); else if (kind === 'glass') add(any(2.6, 4), 'turn', any(0.35, 0.9) * (r() < 0.5 ? -1 : 1)); else add(any(2, 3), 'talk'); t += any(1.8, 4.6); }
    else if (kind === 'talk' || kind === 'seatTalk') { const a = t; add(any(2.6, 4.2), 'talk'); if (r() < 0.75) o.push([a - 0.2, a + any(2, 3), 'lean', any(0.7, 1)]); t += any(0.3, 1); if (r() < 0.4) add(3.2, 'laugh'); t += any(0.8, 2.6); }
    else if (kind === 'listen') { const q = r(); if (q < 0.45) add(3.4, 'drink'); else if (q < 0.65) add(3.2, 'laugh'); else o.push([t, t + 2.4, 'lean', any(0.5, 0.9)]); t += any(1.4, 3.4); }
    else t += 3;
  } return o;
}
/** every step of the clip in order, and where the weight goes when nobody steps. They stand at home before they turn, and at both ends */
function treads(p: Page, ways: Way[], from: number[], size: number, away: [number, number][]): Tread[] {
  const o: Tread[] = [], still = (b: number) => b > BEATS - 5 || b < 1 || away.some(([a, c]) => b > a - 3 && b < c + 1), scale = 0.55 + 0.45 * size; let foot: 0 | 1 = 0, home = true;
  ways.forEach((w, k) => { const b0 = from[k], b1 = from[k + 1] ?? BEATS, [long, list] = FEET[w.feet] as unknown as [number, Tread[]], g = (f: 0 | 1) => (f ? -1 : 1) * w.wide;
    if (!long) { let set = 0; for (let b = Math.ceil(b0); b < b1; b += w.every) { foot = (1 - foot) as 0 | 1; const s = still(b); o.push([b, foot, s ? 0 : set < 2 ? g(foot) : NaN, s ? 0 : set < 2 ? 0 : NaN, false, w.every > 2 ? 2.2 : w.every > 1 ? 1.25 : 0.8]); set = s ? 0 : set + 1; home = s; } return; }
    for (let b = Math.ceil(b0 / 2) * 2; b < b1; b += long) for (const [at, f, x, y, touch] of list) { const q = b + at; if (q >= b1) break; if (still(q)) { if (!home) { o.push([q, f, 0, 0, false], [q + 1, (1 - f) as 0 | 1, 0, 0, false]); home = true; } continue; } foot = f; home = false; o.push([q, f, x * scale + g(f), y * scale, touch]); } });
  void p; o.sort((a, b) => a[0] - b[0]); for (const f of [0, 1]) { const q = o.filter((t) => t[1] === f); if (q.length && !(q[q.length - 1][2] === 0) ) { const e = q[q.length - 1]; o.push([min(BEATS - 1.2, max(e[0] + 0.8, BEATS - 2.4 + f)), f as 0 | 1, 0, 0, false]); } } o.sort((a, b) => a[0] - b[0]); const last: [number, number][] = [[0, 0], [0, 0]]; for (const t of o) { if (t[2] !== t[2]) { t[2] = last[t[1]][0]; t[3] = last[t[1]][1]; } last[t[1]] = [t[2], t[3]]; } return [...o, ...o.filter((t) => t[0] < 2).map((t): Tread => [t[0] + BEATS, t[1], t[2], t[3], t[4], t[5]])];
}
const AIR = 0.62, AT_ = new Float64Array(4);
/** where a foot is at a beat: across, behind, up, and how far its heel is off */
function footAt(list: Tread[], foot: 0 | 1, b: number) { let x0 = 0, y0 = 0; for (let k = list.length - 1; k >= 0; k--) if (list[k][1] === foot && list[k][0] < BEATS) { x0 = list[k][2]; y0 = list[k][3]; break; } for (const [q, f, x, y] of list) { if (f !== foot) continue; if (b >= q) { x0 = x; y0 = y; continue; } const u = (b - (q - AIR)) / AIR, d = hypot(x - x0, y - y0); if (u > 0 && d > 0.012) { const far = min(1, d / 0.16), e = smooth(u); AT_[0] = x0 + (x - x0) * e; AT_[1] = y0 + (y - y0) * e; AT_[2] = sin(PI * u) ** 1.5 * (0.012 + 0.036 * far); AT_[3] = 0.5 * far * sin(PI * min(1, u * 1.25)) * (1 - 0.4 * u); return AT_; } break; } AT_[0] = x0; AT_[1] = y0; AT_[2] = AT_[3] = 0; return AT_; }
/** which foot they stand on: 1 the left, -1 the right */
function weigh(list: Tread[], b: number) { let z: Tread | undefined; for (const q of list) if (q[0] < BEATS) z = q; let s = z ? ((z[4] ? 1 - z[1] : z[1]) ? -1 : 1) : 0; /* where the end of the clip left it */ for (const [q, f, , , touch, slow = 0.95] of list) { if (q > b + 1.7) break; const to = touch ? (f ? 1 : -1) : f ? -1 : 1; s += (to - s) * smooth((b - q + slow * 0.58) / slow); } return s; }

/** what is only theirs */
interface Own { size: number; late: number; bias: number; side: 0 | 1; phase: number; arms: number; off: number; rests: number[] }
const mix = (a: number, b: number, k: number) => a + (b - a) * k, KEEP = new Float64Array(94), TO = new Float64Array(15), T2 = new Float64Array(15);
/** where a hand wants to be, as fifteen numbers: wrist from the shoulder, where the elbow points, the turn of the hand */
function handTo(m: Mover, a: number, h: Hand, b: number, own: Own, before: number, k: number, out: Float64Array) {
  const g = a ? -1 : 1, arm = m.rig.arm[a]; out.fill(0);
  if (h.at) { const L = (arm.a + arm.b) / 0.52, P = h.at === 'chest' ? [-0.15, -0.2, -0.14, 0.75, 0.1, -0.65] : h.at === 'neck' ? [-0.075, -0.115, -0.005, 0.62, -0.5, -0.6] : h.at === 'head' ? [-0.035, -0.03, 0.2, 0.95, -0.28, 0.1] : [0.135, -0.05, 0.05, 0.5, 0.35, -0.8] /* on top of the near shoulder, not round the neck */; for (let i = 0; i < 3; i++) out[i] = P[i] * L * (i ? 1 : g); out[2] += 0.012 * sin((b * PI) / 4 + own.phase) + 0.01 * k; out[3] = P[3] * g; out[4] = P[4]; out[5] = P[5]; out[6] = h.at === 'friend' ? 0.9 : h.at === 'head' ? 0.2 : 0.55; out[7] = h.at === 'friend' ? 0.3 : 0.25; return; }
  const o = sin((b * TAU) / (h.per ?? 4) + (a ? 0.9 : 0) + own.phase), o2 = sin((b * TAU) / (h.per ?? 4) + (a ? 0.9 : 0) + own.phase - 1.1), z = 0.6 + 0.4 * own.size, F = h.F + (h.dF ?? 0) * o * z + 0.05 * g * before, A = h.A + (h.dA ?? 0) * o2 * z + 0.035 * own.arms, E = max(0.2, h.E + (h.dE ?? 0) * o2 * z + 0.13 * own.arms + 0.09 * k), tx = -g * h.inn, ty = -sin(F + E), tz = -cos(F + E), tl = 1 / hypot(tx, ty, tz);
  out[0] = g * sin(A) * arm.a + tx * tl * arm.b; out[1] = -sin(F) * cos(A) * arm.a + ty * tl * arm.b; out[2] = -cos(F) * cos(A) * arm.a + tz * tl * arm.b; out[3] = g * 0.62; out[4] = 0.8; out[5] = -0.45; out[6] = 0.42 + 0.15 * o; out[7] = (h.wr ?? 0.12) + (h.dw ?? 0.06) * o2;
}
/** the arms come after the body: they hang on it, and settle softly. What each has got to so far */
interface Trail { a: Float64Array[]; w: number[]; on: boolean }
/** the dancing, laid over what the body does by itself, at a beat. `ways` and `from` as in the page */
function groove(m: Mover, own: Own, ways: Way[], from: number[], list: Tread[], beat: number, w: number, free: [number, number], seated: boolean, trail: Trail, dt: number) {
  const o = m.o, n = ways.length, b = (((beat - own.late) % BEATS) + BEATS) % BEATS; let i = -1; for (let k = 0; k < n; k++) if (b >= from[k]) i = k; const P = ways[(max(i, 0) + n - 1) % n], Q = i < 0 ? P : ways[i], into = i < 0 ? 99 : b - from[i]; // it goes round and round: before the first comes the last
  const k1 = smooth(into / 3.6), k2 = smooth((into - 1.2) / 4), v = (f: (x: Way) => number) => mix(f(P), f(Q), k1), late = (f: (x: Way) => number) => mix(f(P), f(Q), smooth((into - 0.6) / 3)); // hips first, then the chest and the head, the hands last
  let rest = 1; for (const q of own.rests) rest *= 1 - 0.72 * smooth((b - q) / 2) * (1 - smooth((b - q - 3.5) / 2.5)); const e = 1.22 * own.size * rest * w, c = b + own.off, one = (0.5 + 0.5 * cos(c * TAU)) ** 1.3, two = (0.5 + 0.5 * cos(c * PI)) ** 1.5, four = (0.5 + 0.5 * cos((c * PI) / 2)) ** 1.9, hit = v((x) => x.b[0]) * one + v((x) => x.b[1]) * two + v((x) => x.b[2]) * four, d = c - 0.13, after = late((x) => x.b[0]) * (0.5 + 0.5 * cos(d * TAU)) ** 1.3 + late((x) => x.b[1]) * (0.5 + 0.5 * cos(d * PI)) ** 1.5 + late((x) => x.b[2]) * (0.5 + 0.5 * cos((d * PI) / 2)) ** 1.9;
  const s = seated ? sin((b / 4) * PI + own.bias) * 0.6 : weigh(list, b), before = seated ? s : weigh(list, b - 0.45), last = seated ? s : weigh(list, b - 0.8), slow = sin((b * PI) / 8 + own.phase), ez = 0.55 + 0.45 * own.size;
  o[HP] += (late((x) => x.nod) * (after - 0.25) * e + late((x) => x.chin) * w * ez); o[HL] += late((x) => x.cant) * last * e; o[HW] += (0.1 * slow + 0.05 * last) * e; o[CP] += late((x) => x.chest) * after * e + late((x) => x.lean) * w * ez; o[CW] -= late((x) => x.twist) * (0.55 * before + 0.2 * slow) * e; o[CL] -= (0.6 * late((x) => x.sway) + 0.5 * late((x) => x.roll) * 0.6) * before * e;
  { const r = late((x) => x.sh) * e; for (let q = 0; q < 2; q++) { o[CLAV + q * 2] += r * 0.6 * (0.45 + sin(b * PI + q * PI + own.phase)) + 0.03 * (1 - one) * e; o[CLAV + q * 2 + 1] += r * cos(b * PI + q * PI + own.phase); } }
  if (!seated) {
    let sy = 0; for (const f of [0, 1] as const) { const [x, y, z, pit] = footAt(list, f, b), q = FOOT + f * 8, l = m.rig.leg[f]; o[q] += x; o[q + 1] += y; sy += y / 2; const light = max(0, (f ? 1 : -1) * s) ** 1.6 * v((q_) => q_.heel) * min(1.15, 0.4 + 0.6 * own.size) * rest * w * (0.7 + 0.3 * hit), p = max(pit, light); if (z > 0) o[q + 2] += z; if (p > 0.004) { const a = l.ball - l.ball * cos(p) + l.up * sin(p), yaw = o[q + 3]; o[q] += sin(yaw) * a; o[q + 1] -= cos(yaw) * a; o[q + 2] += l.ball * sin(p) + l.up * cos(p) - l.up; o[q + 4] += p; o[q + 6] += p; } }
    const mid = (o[FOOT] + o[FOOT + 8]) / 2, wide = abs(o[FOOT] - o[FOOT + 8]) / 2, hip = v((x) => x.hip) * e, to = mid + s * min(wide * 0.8, v((x) => x.sway) * (0.4 + 0.6 * own.size) * mix(1, rest, 0.6) + 0.015) + hip * sin((b * PI) / 2 + 0.6); o[PX] += (to - o[PX]) * w; o[PY] += sy + hip * 0.8 * cos((b * PI) / 2 + 0.6) + v((x) => x.rock) * e * cos(b * PI - 0.5) + 0.01 * hit * e;
    const give = v((x) => x.give) * e; o[PZ] -= give * hit + give * 0.42 + 0.4 * give * (1 - abs(s)) + 0.008 * w; o[PL] -= v((x) => x.roll) * s * e; o[PW] += v((x) => x.twist) * (0.6 * before + 0.2 * slow) * e; o[PP] += (0.04 * hit + 0.02) * e - 0.35 * min(0, v((x) => x.lean)) * w * -1;
  } else o[PX] += 0.012 * s * w;
  for (let a = 0; a < 2; a++) { const side = (own.side ? 1 - a : a) as 0 | 1; handTo(m, a, P.arms[side], b, own, last, after, T2); handTo(m, a, Q.arms[side], b, own, last, after, TO); const far = (P.arms[side].at ?? '') !== (Q.arms[side].at ?? '') ? sin(PI * k2) : 0; const A = trail.a[a], fw = free[a] * w * (1 - mix(P.keep ? 1 : 0, Q.keep ? 1 : 0, k2)), k = trail.on ? 1 - exp(-dt / 0.15) : 1; for (let q = 0; q < 15; q++) A[q] += (mix(T2[q], TO[q], k2) + (q === 0 ? (a ? -0.07 : 0.07) : q === 1 ? -0.2 : 0) * far - A[q]) * k; trail.w[a] += (fw - trail.w[a]) * (trail.on ? 1 - exp(-dt / 0.25) : 1); const f = trail.w[a]; if (f < 0.004) continue; const q = ARM + a * 15; for (let z = 0; z < 15; z++) o[q + z] += (A[z] - o[q + z]) * f; } trail.on = true;
}

/** Hands and forearms stay outside the body. The trunk is an oval at the height the hand is at; a wrist that would be in it, or a forearm that would cross it, is moved out by the shortest way, softly, so that it slides round and never jumps */
function clearOf(m: Mover, buf: Float32Array) {
  const g = m.rig.girth; if (!g) return; const o = m.o, rx = g.waist * 0.96 + 0.012, front = max(g.belly, g.chest) * 0.92 + 0.012, rear = g.back * 0.9 + 0.01; for (let round = 0; round < 5; round++) { pose(m, buf); let moved = false;
    for (let a = 0; a < 2; a++) { const sh = (5 + a * 19 + 1) * 3, el = sh + 3, wr = sh + 6, pel = 3, chest = 12, q = ARM + a * 15; let push = 0, ox = 0, oy = 0; for (const [u, reach] of [[1, 0.02], [0.72, 0.03], [0.45, 0.035], [1.28, 0.012]] as const) { const x = JOINTS[el] + (JOINTS[wr] - JOINTS[el]) * u, y = JOINTS[el + 1] + (JOINTS[wr + 1] - JOINTS[el + 1]) * u, z = JOINTS[el + 2] + (JOINTS[wr + 2] - JOINTS[el + 2]) * u, t = (z - JOINTS[pel + 2]) / (JOINTS[chest + 2] - JOINTS[pel + 2]); if (t < -0.35 || z > JOINTS[sh + 2] - 0.05) continue; const k = min(1.2, max(0, t)), cx = JOINTS[pel] + (JOINTS[chest] - JOINTS[pel]) * k, cy = JOINTS[pel + 1] + (JOINTS[chest + 1] - JOINTS[pel + 1]) * k, dx = x - cx, dy = y - cy, ry = dy < 0 ? front : rear, l = hypot(dx / (rx + reach), dy / (ry + reach)); if (l >= 1 || l < 1e-3) continue; const by = (1 / l - 1) * hypot(dx, dy) / max(0.45, u); if (by > push) { push = by; const h = hypot(dx, dy) || 1; ox = dx / h; oy = dy / h; } }
      if (push < 0.002) continue; moved = true; const c = cos(-chestYaw(o)), s = sin(-chestYaw(o)); push = min(push, 0.16); o[q] += (ox * c - oy * s) * push; o[q + 1] += (ox * s + oy * c) * push; } if (!moved) break; }
}
/** which way the chest is turned */ const chestYaw = (o: Float64Array) => o[PW] + o[CW] * 0.7;
const SIT: Partial<Record<Kind, [Sit, number]>> = { seat: ['chair', 0.44], seatTalk: ['chair', 0.44], stool: ['stool', 0.81] }, GLASS = new Set<Kind>(['glass', 'listen', 'seat', 'stool']);
/** what those do who are not dancing: they feel it all the same */
const QUIET: Record<string, Way> = { stand: way({ b: [0.5, 0.5, 0], give: 0.022, nod: 0.09, chin: 0.05, sway: 0.045, every: 4, twist: 0.07, heel: 0.3, arms: [HANG, HANG] }), decks: way({ b: [1, 0, 0], give: 0.035, nod: 0.18, chin: 0.14, sway: 0.05, every: 2 }) };
/** one page of one person: FRAMES rows of 3 x 4 numbers a bone, ready for the shader, in `out` */
export function record(person: Person, rig: Rig, shoe: never, p: Page, seed: number, out: Float32Array) {
  const r = dice(seed), any = (a: number, b: number) => a + (b - a) * r(), kind = p.kind, sit = SIT[kind], bones = rig.n + THINGS, row = bones * 12, dancing = kind === 'dance' || kind === 'friend', ways: Way[] = p.ways ? p.ways.map((n) => WAYS[n]) : [QUIET[kind === 'decks' ? 'decks' : 'stand']], from = p.from ?? [0], size = p.size ?? (sit ? 0.7 : 1);
  const own: Own = { size, late: any(0, 0.08), bias: any(0, TAU), side: r() < 0.5 || kind === 'friend' ? 0 : 1, phase: any(0, TAU), arms: any(-1, 1), off: p.off ? 0.5 : 0, rests: dancing ? [any(8, 20), any(34, 48)] : [] };
  const todo = plan(kind, p, r), spin = p.ways?.indexOf('turner') ?? -1, away = todo.filter((q) => q[2] === 'turn').map((q): [number, number] => [q[0] / BEAT, q[1] / BEAT]); if (spin >= 0) away.push([from[spin] + 2, (from[spin + 1] ?? BEATS) - 1]); const list = treads(p, ways, from, size, away), hold = GLASS.has(kind) || p.hold ? 'glass' as const : null; while (!ready(rig, 'glass'));
  const m = make(person, rig, { shoe, sit: sit?.[0], seat: sit?.[1] }), dt = 1 / 40, buf = new Float32Array(rig.n * 4 + 4), M = new Float32Array(rig.n * 12), X: number[] = new Array(12), LAP = RATE * 2, pre: { o: Float64Array; x: number; y: number; yaw: number }[] = [], trail: Trail = { a: [new Float64Array(15), new Float64Array(15)], w: [0, 0], on: false }; let f0 = 1, f1 = 1, lean = 0, n = 0;
  const w: Want = { heading: 0, sit: sit?.[0] ?? 'stand', hold, mood: any(0.1, 0.6) }, begin = -6, dir = r() < 0.5 ? 1 : -1;
  for (let i = 0; ; i++) { const t = begin + i * dt, b = t / BEAT, now = (what: Do[2]) => todo.find((q) => q[2] === what && t >= q[0] && t < q[1]), act = (['drink', 'talk', 'laugh'] as const).find((q) => now(q)); w.act = act ?? 'none'; const turned = now('turn'); w.heading = turned ? turned[3]! * smooth((t - turned[0]) / 1.6) * (1 - smooth((t - turned[1] + 1.6) / 1.6)) : 0;
    if (spin >= 0) { const [a, c] = away[away.length - 1]; w.heading = dir * TAU * (b <= a ? 0 : b >= c ? 1 : (b - a) / (c - a)); if (b >= c) w.heading = dir * TAU; }
    if (!sit) { m.next.idle = 9; /* nobody puts their hands behind their back and brings them out through themselves */ let keep: 'hang' | 'fold' | 'pocket' = 'hang'; ways.forEach((q, k) => { if (!q.keep || hold) return; const a = from[k] - 2.5, c = (from[k + 1] ?? BEATS + from[0]) + 8, B_ = ((b % BEATS) + BEATS) % BEATS; if ((B_ >= a && B_ < c) || B_ + BEATS < c || B_ - BEATS >= a) keep = q.keep; }); if (m.idle !== keep) { m.next.idle = -1; m.idle = keep; m.since.idle = 0; m.next.idle = 9; } } step(m, w, dt);
    const busy = !!act || !(dancing || kind === 'glass' || kind === 'decks' || kind === 'listen'), k = 1 - exp(-dt * 3), one = (s: number) => (hold && m.holder === s ? 0 : busy ? 0 : 1); f0 += (one(0) - f0) * k; f1 += (one(1) - f1) * k; const l = now('lean'); lean += ((l?.[3] ?? 0) - lean) * (1 - exp(-dt * 2.6));
    const at = (t + LAP / RATE) * RATE; if (at < n - 1e-6) continue; const row_ = n - LAP; n++; KEEP.set(m.o); groove(m, own, ways, from, list, row_ / RATE / BEAT, 1 - 0.5 * smooth(lean), [f0, f1], !!sit, trail, 1 / RATE);
    if (lean > 0.01) { m.o[CP] += 0.24 * lean; m.o[HP] -= 0.1 * lean; m.o[HL] += 0.16 * lean; m.o[PP] += (sit ? 0.1 : 0.07) * lean; }
    if (kind === 'decks') for (let a = 0; a < 2; a++) { const g = a ? -1 : 1, q = ARM + a * 15, z = sin(t * (a ? 0.9 : 0.63) + a * 2), to = [g * (0.05 + 0.05 * z) - g * 0.06, -0.4 - 0.03 * z, -0.3 + 0.012 * sin(t * 2.3 + a), g * 0.8, 0.7, -0.4, 1.25, 0.1, 0, 0, 0, 0, 0, 0, 0]; for (let c = 0; c < 15; c++) m.o[q + c] = to[c]; }
    /* the end becomes the beginning, joint by joint, so that no arm takes a short cut through a body */ let px = m.x, py = m.y, yaw = m.yaw; if (row_ < 0) { pre.push({ o: Float64Array.from(m.o), x: px, y: py, yaw }); m.o.set(KEEP); continue; } const back = row_ - (FRAMES - LAP); if (back >= 0 && back < LAP) { const q = pre[back], k = smooth((back + 1) / LAP); for (let c = 0; c < q.o.length; c++) m.o[c] += (q.o[c] - m.o[c]) * k; px += (q.x - px) * k; py += (q.y - py) * k; const d = q.yaw - yaw; yaw += (d - TAU * Math.round(d / TAU)) * k; }
    if (row_ >= FRAMES) break; clearOf(m, buf); pose(m, buf); skin(rig, buf, M); const to = out, o = row_ * row; { const c = cos(yaw), s = sin(yaw), put = (A: ArrayLike<number>, j: number, e: number) => { for (let q = 0; q < 4; q++) { const x = A[j + q], y = A[j + 4 + q], T = q === 3 ? 1 : 0; to[o + e * 12 + q] = c * x - s * y + T * px; to[o + e * 12 + 4 + q] = s * x + c * y + T * py; to[o + e * 12 + 8 + q] = A[j + 8 + q]; } }; for (let e = 0; e < rig.n; e++) put(M, e * 12, e); for (let e = 0; e < THINGS; e++) { const has = e ? phone(m, X) : held(m, 'glass', X); if (has) put(X, 0, rig.n + e); else for (let q = 0; q < 12; q++) to[o + (rig.n + e) * 12 + q] = 0; } }
    m.o.set(KEEP); }
}
