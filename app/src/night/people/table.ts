// Björn (his id is jonas) and Kaew at a table: what the two of them do while you sit with them, or walk up to them. Nothing
// here says a word; it is where they look, whose turn it is to move, and how much they smile. One round lasts LOOP seconds
// and starts again without a jump. The table is given in the road's axes, so any table will do.
//
//   const two = atTable(folk, { jonas, kaew }, table);   once, after folk.invite() has put them on their seats
//   const pull = two(t, eye);                             every frame: seconds, and where the player's eye is. Gives back how far the tap's handle is drawn, 0..1
//   two.toast(t, eye)                                     the same two for twenty-two seconds of film instead of frame(); start it at -2.5, so that they are already sitting at ease
//   two.lifted.jonas, two.lifted.kaew                     where their glass is, on the table or in the hand, for whoever draws the glass itself: see Life.glass
import type { Folk, Guest } from './folk';
import type { Real, Spot } from './takes';

type XZ = { x: number; z: number };
export interface Table { /** middle of it, road x and z, and the floor under it */ x: number; z: number; y: number; /** to its edge, and its top above the floor */ r: number; top: number; /** the handle of the drinks tap, road axes. Without one nobody reaches for it */ tap?: { x: number; y: number; z: number }; /** where the glass of each of them stands, road axes */ glasses?: { jonas: XZ; kaew: XZ } }
export const LOOP = 34;
/** in toast(): the second in which their glasses touch, on a beat of 120 */
export const TOUCH = 9.1;
const { sin, cos, min, max, PI, hypot, atan2 } = Math, clamp = (v: number, a: number, b: number) => min(b, max(a, v));
const ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, during = (t: number, a: number, b: number, soft = 0.6) => ease((t - a) / soft) * (1 - ease((t - b) / soft));
/** how much of a laugh is in the face, from the second it starts */
const funny = (t: number, at: number) => 0.9 * ease((t - at) / 0.4) * (1 - ease((t - at - 1.9) / 1.6));
type At = [number, number, number];
type To = 'you' | 'him' | 'her' | 'tap' | 'beer' | 'mine' | 'hers' | 'touch' | 'room';
interface Does { left?: Spot; right?: Spot; look?: To; talk?: boolean; pull?: boolean; laugh?: boolean; shake?: boolean }
type Beat = readonly [t: number, who: 0 | 1, does: Does];
/** seconds of frame() */
const TALK: Beat[] = [[0, 0, { talk: true, look: 'her' }], [0, 1, { look: 'him' }], [4.2, 0, { talk: false, look: 'you' }], [5.5, 1, { look: 'you' }], [7.0, 0, { look: 'tap' }], [7.3, 0, { right: 'handle' }], [8.1, 1, { look: 'tap' }], [9.5, 1, { look: 'him' }], [10.9, 0, { look: 'her' }], [11.1, 0, { right: 'rest' }], [13.6, 0, { laugh: true }], [14.3, 1, { laugh: true }], [16.9, 0, { laugh: false, look: 'you' }], [17.7, 1, { laugh: false, look: 'you' }],
  [19.2, 0, { look: 'mine' }], [19.4, 0, { right: 'glass' }], [19.8, 1, { look: 'hers' }], [20.0, 1, { right: 'glass' }], [21.2, 0, { look: 'her' }], [21.6, 1, { look: 'him' }], [21.7, 0, { right: 'clink' }], [21.95, 1, { right: 'clink' }], [23.9, 0, { right: 'lips' }], [24.3, 1, { right: 'lips' }], [26.3, 0, { right: 'glass' }], [26.9, 1, { right: 'glass' }], [28.4, 0, { look: 'you' }], [28.6, 0, { right: 'rest' }], [29.3, 1, { look: 'you' }], [29.5, 1, { right: 'rest' }], [31.4, 0, { look: 'her' }], [32.2, 1, { look: 'him' }], [32.4, 0, { talk: true }]];
/** seconds of toast() */
export const POUR: Beat[] = [[-9, 0, { talk: true, look: 'her' }], [-9, 1, { look: 'him' }], [-0.6, 0, { talk: false }], [-0.1, 0, { look: 'tap' }], [0.1, 0, { right: 'handle' }], [0.2, 1, { look: 'hers' }], [0.75, 1, { right: 'glass' }], [1.6, 1, { look: 'beer' }], [1.95, 1, { right: 'tap' }], [2.95, 0, { pull: true, look: 'beer' }], [3.9, 0, { look: 'her' }], [4.3, 1, { look: 'him' }], [5.0, 0, { look: 'beer' }], [5.35, 1, { look: 'beer' }], [6.1, 0, { pull: false }], [6.6, 0, { look: 'mine' }], [6.75, 0, { right: 'glass' }],
  [7.5, 1, { look: 'him' }], /* two people look at each other for two or three seconds at a time, then at a glass, at what they talk about, down when they laugh, and back */ [7.9, 1, { right: 'clink' }], [8.05, 0, { look: 'her' }], [8.3, 0, { right: 'clink' }], [8.8, 0, { look: 'touch' }], [9.0, 1, { look: 'touch' }], [9.5, 0, { look: 'her' }], [9.7, 1, { look: 'him' }], [9.85, 0, { right: 'lips' }], [10.6, 1, { right: 'lips' }], [11.9, 1, { look: 'hers' }], [12.1, 0, { look: 'mine' }], [12.35, 0, { right: 'glass' }], [12.7, 1, { right: 'glass' }], [12.95, 0, { look: 'her' }], [13.8, 1, { look: 'him' }], [14.3, 0, { talk: true }], [14.45, 0, { left: 'talk' }], [14.8, 0, { look: 'room' }], [15.25, 1, { look: 'room' }], [15.5, 0, { look: 'her' }], [15.95, 1, { look: 'him' }], [16.0, 1, { laugh: true }], [16.0, 0, { talk: false }], [16.2, 0, { left: 'rest' }], [16.6, 0, { laugh: true }], [17.2, 1, { look: 'hers' }], [17.7, 0, { look: 'room' }], [18.0, 1, { look: 'him' }], [18.7, 0, { look: 'her' }], [20.3, 1, { look: 'you' }], [20.9, 0, { look: 'you' }]];
/** the middle of each glass from the place where they touch, and how high their feet are over the table when they do, metres */
const HALF = 0.0335, LIFT = 0.23;

export function atTable(folk: Folk, { jonas, kaew }: { jonas: Guest; kaew: Guest }, table: Table) {
  const pair = [jonas, kaew], hips = pair.map((g) => ({ x: g.soul.x, z: g.soul.z }));
  /** a road place as they see it: to their left, and forward */
  const own = (g: Guest, x: number, z: number): [number, number] => { const p = g.soul, dx = x - p.x, dz = z - p.z; return [dx * cos(p.h) - dz * sin(p.h), dx * sin(p.h) + dz * cos(p.h)]; };
  const inward = (q: XZ, far: number): XZ => { const dx = table.x - q.x, dz = table.z - q.z, l = hypot(dx, dz) || 1; return { x: q.x + (dx / l) * far, z: q.z + (dz / l) * far }; };
  pair.forEach((g, i) => { // somebody on a chair stands with their feet where they are put, and their hips behind them by most of a thigh: this moves them in, so that x, z is where they sit
    const one = folk.cast.find((c) => c.name === g.name)!, p = g.soul, thigh = one.tall * (one.person.gender === 'man' ? 0.224 : 0.19); p.x += sin(p.h) * thigh; p.z += cos(p.h) * thigh;
    const glass = table.glasses ? (i ? table.glasses.kaew : table.glasses.jonas) : inward(hips[i], hypot(hips[i].x - table.x, hips[i].z - table.z) - (table.r - 0.12));
    p.want.sit = 'chair'; p.want.speed = 0; p.want.desk = { out: max(0.05, hypot(p.x - table.x, p.z - table.z) - table.r), up: table.top, r: table.r, glass: own(g, glass.x, glass.z) }; g.still = 'rest'; g.drink = 'beer';
  });
  jonas.soul.want.desk!.hand = 1; /* beside his glass; the other hand would lie under the barrel */ kaew.soul.want.desk!.hand = 1; /* her other hand is in her lap */
  // their glasses meet between the two of them, over the table and within reach of both
  const mid = inward({ x: (hips[0].x + hips[1].x) / 2, z: (hips[0].z + hips[1].z) / 2 }, 0.34), ax = hips[1].x - hips[0].x, az = hips[1].z - hips[0].z, al = hypot(ax, az) || 1;
  const meet = pair.map((g, i) => [...own(g, mid.x + (ax / al) * HALF * (i ? 1 : -1), mid.z + (az / al) * HALF * (i ? 1 : -1)), table.top + LIFT] as [number, number, number]);
  const look = (g: Guest, at: At, side = 0) => { const p = g.soul, a = atan2(at[0] - p.x, at[2] - p.z); p.lookTo(at[0] + cos(a) * side, at[1], at[2] - sin(a) * side); };
  const face = (g: Guest): At => g.at ?? [g.soul.x, table.y + 1.15, g.soul.z], lifted: { jonas: false | Float32Array; kaew: false | Float32Array } = { jonas: false, kaew: false };
  // who does what, and when. Each line sends one of them somewhere: seconds, who (0 Björn, 1 Kaew), then where a hand goes, what they look at or whether they talk. Nobody ever starts together, and the eyes go first
  const out = table.tap ? (() => { const dx = table.tap!.x - table.x, dz = table.tap!.z - table.z, l = hypot(dx, dz); return { x: dx / l, z: dz / l }; })() : null, under: XZ | null = out && { x: table.tap!.x + out.x * 0.042, z: table.tap!.z + out.z * 0.042 }; // the spout, 42 mm further out than its handle
  const spout = (g: Guest): Real['under'] => { if (!under || !out) return null; const a = own(g, under.x, under.z), b = own(g, under.x + out.x, under.z + out.z); return [...a, table.top + 0.1407, b[0] - a[0], b[1] - a[1]]; };
  pair.forEach((g, i) => { const w = g.soul.want, R: Real = { hands: ['rest', 'rest'], talk: false, pull: false, meet: meet[i], table: [table.x, -table.z, table.y + table.top], pace: i ? 1.05 : 0.96, handle: !i && table.tap ? (() => { const a = own(g, table.tap!.x, table.tap!.z), l = hypot(hips[0].x - table.x, hips[0].z - table.z), b = own(g, table.tap!.x + (hips[0].x - table.x) / l, table.tap!.z + (hips[0].z - table.z) / l); return [...a, table.tap!.y - table.y, b[0] - a[0], b[1] - a[1]] as const; })() : null, under: spout(g) }; w.real = R; });
  /** somebody who looks away in the middle of talking or laughing looks out over the room, at the height of their own eyes: a head that goes down to the table instead smiles up from under its brows, and that looks sly */
  const places = (n: To): At | null => n === 'you' ? you : n === 'room' ? [you[0] + (you[2] - table.z) * 0.55, table.y + 1.3, you[2] - (you[0] - table.x) * 0.55] : n === 'him' ? face(jonas) : n === 'her' ? face(kaew) : n === 'tap' ? (table.tap ? [table.tap.x, table.tap.y - 0.02, table.tap.z] : null) : n === 'beer' ? (under && out ? [under.x + out.x * 0.05, table.y + table.top + 0.09, under.z + out.z * 0.05] : null) : n === 'mine' || n === 'hers' ? (() => { const g = table.glasses?.[n === 'mine' ? 'jonas' : 'kaew']; return g ? [g.x, table.y + table.top + 0.09, g.z] as At : null; })() : [mid.x, table.y + table.top + LIFT + 0.08, mid.z];
  let you: At = [0, 0, 0];
  /** the state a script has reached at `t`: every frame, from the start, so any second can be asked for */
  const play = (script: Beat[], t: number) => { for (let i = 0; i < 2; i++) { const w = pair[i].soul.want, R = w.real!; NOW.left = 'rest'; NOW.right = 'rest'; NOW.look = i ? 'him' : 'her'; NOW.talk = NOW.pull = NOW.laugh = false; for (const [at, who, does] of script) if (who === i && t >= at) Object.assign(NOW, does); R.hands[0] = NOW.left; R.hands[1] = NOW.right; R.talk = NOW.talk; R.pull = NOW.pull; R.laugh = NOW.laugh; w.act = 'none'; w.hold = null; const q = places(NOW.look); if (q) look(pair[i], q, i && NOW.shake ? shake(t) : 0); } };
  const NOW: Does & { left: Spot; right: Spot; look: To; talk: boolean; pull: boolean; laugh: boolean } = { left: 'rest', right: 'rest', look: 'her', talk: false, pull: false, laugh: false, shake: false };
  let no = 0; const shake = (t: number) => 0.26 * sin((t - no) * 2 * PI * 0.92) * during(t, no, no + 2.4, 0.45);
  const life = (g: Guest) => folk.bodyOf(g)?.real ?? null;
  /** their two glasses are drawn with them, on the table and in the hand, so the club leaves its own out; and beer runs into hers while he draws the handle and she holds it there */
  const done = () => { const pull = life(jonas)?.pull ?? 0, h = life(kaew); lifted.jonas = life(jonas)?.glass ?? false; lifted.kaew = h?.glass ?? false; kaew.soul.want.real!.flow = !!h && pull >= 0.5 && h.has >= 0 && h.hand[h.has].spot === 'tap'; return pull; };
  /** how full the two glasses are when a scene opens */
  let began = 0; const poured = (j: number, k: number) => { began = k; const a = life(jonas), b = life(kaew); if (a) { a.full = j; a.foam = 0.011; } if (b) { b.full = k; b.foam = k ? 0.011 : 0; } }; let was = 1e9;
  const frame = (time: number, eye: At): number => {
    const t = ((time % LOOP) + LOOP) % LOOP, J = jonas.soul.want, K = kaew.soul.want; you = eye; no = 9.9; if (t < was) poured(0.6, 0.72); was = t;
    // Björn: talks her into something, looks to you for help, reaches for the tap, is told off, laughs, gives up; then a toast. Kaew: listens, watches his hand go out, shakes her head at him, laughs a moment after he does, and lifts her glass to his
    play(TALK, t); NOW.shake = false; if (t > 9.8 && t < 12.4) look(kaew, face(jonas), shake(t));
    J.nod = 0.02 + 0.10 * during(t, 11.9, 13.0, 0.4); J.tilt = 0.05 * during(t, 4.6, 6.8) - 0.04 * during(t, 12.2, 17); J.mood = 0.5; jonas.mood = { smile: 0.34 + 0.22 * during(t, 4.4, 6.8) + 0.42 * during(t, 12.4, 18.4, 0.9) + 0.34 * during(t, 21.0, 25.0, 0.8), laugh: funny(t, 13.6) };
    const shy = during(t, 9.9, 12.3, 0.45); K.mood = 0.6; K.nod = 0.01 - 0.05 * shy; K.tilt = 0.05 * during(t, 1.2, 4.6) + 0.06 * during(t, 9.7, 12.8) - 0.03 * during(t, 18, 20.5); kaew.mood = { smile: 0.36 + 0.24 * during(t, 5.6, 8) + 0.20 * shy + 0.52 * during(t, 13.6, 20.2, 0.9) + 0.44 * during(t, 21.2, 25.2, 0.8), laugh: funny(t, 14.3) };
    return done();
  };
  /** the evening in twenty-two seconds, for a film: she holds her empty glass under the tap, he lets a beer run into it and takes up his own, they touch (TOUCH), drink, he says something, they laugh, the glasses go down. See POUR for the seconds */
  const toast = (t: number, eye: At): number => {
    const J = jonas.soul.want, K = kaew.soul.want; you = eye; if (t < 0.2) poured(0.9, 0); play(POUR, t); J.nod = 0.02; K.nod = 0; J.tilt = -0.03 * during(t, 6.8, 12.2) + 0.04 * during(t, 14.8, 17.5); K.tilt = 0.05 * during(t, 4.4, 6.0) + 0.04 * during(t, 7.6, 11.0); J.mood = 0.5; K.mood = 0.6;
    jonas.mood = { smile: 0.36 + 0.30 * during(t, 4.1, 5.4, 0.5) + 0.34 * during(t, 7.6, 10.4, 0.9) + 0.44 * during(t, 16.1, 21.5, 0.8), laugh: funny(t, 16.6) }; kaew.mood = { smile: 0.38 + 0.42 * during(t, 4.4, 5.6, 0.5) + 0.36 * during(t, 7.4, 10.7, 0.9) + 0.48 * during(t, 15.8, 22, 0.8), laugh: funny(t, 16.0) };
    return done();
  };
  /** glasses drawn from the barrel since the scene began */
  const drawn = () => Math.max(0, (life(kaew)?.full ?? 0) - began); void 0;
  return Object.assign(frame, { lifted, toast, drawn });
}
