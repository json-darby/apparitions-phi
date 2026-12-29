// Two minutes down the whole walking street without a cut: from the road where the bikes come in, past the scooters and the
// tuk-tuks, under the gate, a stop at the noodle stall, the bars, and up to the red doors, which open at the very end.
// `stroll(t)` takes seconds and gives the eye; `alive()` is everybody and everything that moves on the way.
import type { RideGL } from '../gl';
import type { Guest, Wear } from '../people/folk';
import { join, people, road, stand, type Place } from './places';
import type { Frame } from '../gl';

const { PI, sin, cos, min, max, hypot, atan2 } = Math, E = 1.56;
/** seconds; where you are, across and along; what you look at */
type Key = [t: number, x: number, z: number, lx: number, ly: number, lz: number];
export const KEYS: Key[] = [
  [0, -2.9, -21.4, 0.1, 3.5, 0], [5.5, -1.6, -18.4, 0.1, 3.0, 0], [10, -0.7, -15.6, -2.6, 1.6, -9.0], [15, -1.4, -13.0, -3.75, 1.0, -10.2], [18, -1.2, -12.2, -3.75, 1.05, -10.0], // the gate, and the helmets on one mirror
  [24.2, 0.6, -10.8, 4.3, 1.45, -10.9], [27.5, 0.8, -8.4, 5.2, 1.5, -5.0], [31.5, 0.35, -5.2, 0, 4.1, 1], [34, 0.2, -3.0, 0, 3.4, 8], [40, -0.2, 2.7, 0, 1.8, 30], // tuk-tuks, fruit, up at the gate and on
  [44, -0.4, 6.2, -2.7, 1.35, 9.4], [47.5, -0.85, 8.9, -2.8, 1.2, 11.2], [53, -0.95, 9.4, -2.6, 1.0, 8.1], [57.5, -0.9, 9.8, -2.6, 1.25, 12.0], [61, -0.5, 11.2, 0.8, 1.8, 22], // a stop at the stall
  [66, -0.2, 15.2, -3.4, 1.6, 18.0], [70.5, 0.1, 18.6, 3.2, 1.6, 19.6], [73.2, 0.1, 20.7, 0.4, 4.6, 32], [75.2, 0.0, 21.8, 0.8, 3.0, 30], [78.5, -0.3, 23.2, 3.3, 1.55, 24.0], [82, -0.4, 24.6, 3.2, 1.55, 24.8], // green, blue, up at the houses, the first door
  [86.8, -0.5, 27.4, -3.3, 1.5, 30.4], [91, -0.5, 30.0, -3.6, 1.5, 31.0], [95, -0.1, 32.6, 0, 2.4, 40], [99.5, 0, 35.0, 4.9, 1.8, 35.8], [101.5, 0, 35.6, 3.4, 1.9, 37.4], // the round way in, the alley
  [105.3, 0, 36.3, 0, 2.8, 40], [112, 0, 37.2, 0, 1.75, 40], [120, 0, 38.1, 0, 1.6, 42],
];
export const STROLL = { long: 120, doors: [112.5, 118.5] } as const;
const line = (t: number, c: number) => { if (t <= KEYS[0][0]) return KEYS[0][c]; for (let i = 1; i < KEYS.length; i++) if (t <= KEYS[i][0]) { const a = KEYS[i - 1], b = KEYS[i]; return a[c] + ((b[c] - a[c]) * (t - a[0])) / (b[0] - a[0]); } return KEYS[KEYS.length - 1][c]; };
/** smoothed over w seconds either side: no corner and no jump */
const soft = (t: number, c: number, w: number) => { let s = 0, k = 0; for (let q = -12; q <= 12; q++) { const f = q / 12.5, e = (1 + cos(f * PI)) / 2; s += line(t + f * w, c) * e; k += e; } return s / k; };
const ease = (a: number, b: number, t: number) => { const x = min(1, max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
export interface Step { at: [number, number, number]; look: [number, number, number]; door: number; fov: [wide: number, tall: number] }
export function stroll(t: number): Step {
  const x = soft(t, 1, 1.1), z = soft(t, 2, 1.1), v = hypot(soft(t + 0.2, 1, 1.1) - x, soft(t + 0.2, 2, 1.1) - z) / 0.2, y = E + 0.011 * sin(t * PI * 2 * 1.75) * min(1, v), lx = soft(t, 3, 2.1), ly = soft(t, 4, 2.1), lz = soft(t, 5, 2.1), a = atan2(lx - x, lz - z), d = hypot(lx - x, lz - z), up = atan2(ly - y, d);
  return { at: [x, y, z], look: [x + sin(a) * 5 * cos(up), y + sin(up) * 5, z + cos(a) * 5 * cos(up)], door: ease(STROLL.doors[0], STROLL.doors[1], t), fov: [1.02, 1.28] };
}
export function see(p: Place, t: number, f: Frame, aspect: number) { const s = stroll(t); p.move.door2 = s.door; stand(p, s.at, s.look, aspect < 0.8 ? s.fov[1] : s.fov[0], f); return s; }

// ---------------------------------------------------------------- everybody who moves
type Colour = Wear['top'];
interface Walker { who: string; top: Colour; legs?: Colour; from: number; pace: number; way: [number, number][] }
/** out of the alley, down the street and away; in past the bikes and all the way up; along the road */
export const WALKERS: Walker[] = [
  { who: 'tong', top: [0.05, 0.06, 0.08], legs: [0.05, 0.045, 0.035], from: 0, pace: 0.75, way: [[10, -22.6], [-13, -22.7]] },
  { who: 'kwan', top: [0.05, 0.03, 0.07], legs: [0.03, 0.03, 0.045], from: -7, pace: 0.95, way: [[3.2, -17], [1.0, -11], [0.75, -2], [0.45, 11], [-0.7, 17], [-0.7, 29.5], [1.9, 33.4], [4.2, 35.3], [6.6, 35.3]] },
  { who: 'ken', top: [0.03, 0.045, 0.08], legs: [0.022, 0.024, 0.03], from: -7, pace: 0.95, way: [[2.6, -17], [0.45, -11], [0.2, -2], [-0.1, 11], [-1.25, 17], [-1.25, 29.7], [1.5, 34.0], [4.0, 35.9], [6.6, 35.9]] },
  { who: 'clara', top: [0.05, 0.075, 0.1], legs: [0.05, 0.075, 0.1], from: -33, pace: 1.0, way: [[6.6, 35.4], [3.6, 35.2], [1.0, 32.4], [0.56, 30], [0.56, 26], [1.4, 21], [1.5, 4], [1.55, -3], [2.1, -9], [2.2, -13.5], [4.4, -17.6], [13, -19.6]] },
  { who: 'ton', top: [0.03, 0.05, 0.1], legs: [0.02, 0.025, 0.04], from: 17, pace: 1.15, way: [[12, -21.6], [1.5, -19.8], [-1.9, -13.5], [-1.9, -7], [-0.6, -2], [0.75, 3.5], [0.6, 12], [-1.0, 17], [-1.0, 29.5], [1.6, 33.6], [4.2, 35.5], [6.6, 35.5]] },
  { who: 'bee', top: [0.06, 0.02, 0.05], legs: [0.02, 0.02, 0.026], from: -16, pace: 1.02, way: [[6.6, 35.4], [3.6, 35.3], [0.3, 31.6], [-0.1, 29.5], [-0.05, 26.5], [1.0, 21.5], [1.0, 17.5], [1.2, 13], [1.2, 8], [1.6, 2], [2.05, -5], [2.1, -12], [3.6, -16.2], [12, -19.0]] },
  { who: 'win', top: [0.05, 0.055, 0.06], legs: [0.03, 0.03, 0.035], from: -15.4, pace: 1.02, way: [[6.7, 36.0], [3.8, 35.9], [0.95, 32.2], [0.5, 29.5], [0.55, 26.5], [1.62, 21.5], [1.62, 17.5], [1.8, 13], [1.8, 8], [2.2, 2], [2.65, -5], [2.7, -12], [4.0, -15.6], [12, -18.3]] },
  { who: 'mali', top: [0.045, 0.03, 0.06], legs: [0.02, 0.02, 0.03], from: 80, pace: 1.0, way: [[6.6, 35.4], [3.6, 35.2], [0.9, 32.4], [0.56, 30], [0.56, 26], [0.95, 21], [1.2, 4], [1.5, -8]] },
  { who: 'boat', top: [0.03, 0.03, 0.034], legs: [0.02, 0.02, 0.026], from: 81.1, pace: 1.0, way: [[6.7, 36.0], [3.8, 35.8], [1.0, 32.6], [0.58, 30], [0.58, 26], [1.45, 21], [1.85, 4], [2.1, -8]] },
];
/** somebody comes in on a scooter from the far side, turns in and stops */
export const RIDER = { from: 0.4, pace: 3.9, way: [[14.5, -20.6], [7, -19.6], [2.2, -16.6], [-1.4, -14.5], [-3.7, -13.5]] as [number, number][] };
/** how far along a way, and which way it goes there; corners are rounded by looking a little ahead */
export function along(way: [number, number][], d: number): { x: number; z: number; h: number; done: boolean } {
  let left = max(0, d); for (let i = 1; i < way.length; i++) { const [ax, az] = way[i - 1], [bx, bz] = way[i], l = hypot(bx - ax, bz - az); if (left <= l) return { x: ax + ((bx - ax) * left) / l, z: az + ((bz - az) * left) / l, h: atan2(bx - ax, bz - az), done: false }; left -= l; } const [ax, az] = way[way.length - 2], [bx, bz] = way[way.length - 1]; return { x: bx, z: bz, h: atan2(bx - ax, bz - az), done: true };
}
export const length = (way: [number, number][]) => way.reduce((s, p, i) => (i ? s + hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0), 0);
/** the scooter at t: it slows over the last few metres */
export function rider(t: number) { const L = length(RIDER.way), T = RIDER.from, brake = 5, t1 = (L - brake) / RIDER.pace, t2 = (2 * brake) / RIDER.pace, u = max(0, t - T), d = u < t1 ? u * RIDER.pace : u < t1 + t2 ? L - brake + RIDER.pace * (u - t1) - ((RIDER.pace / t2) * (u - t1) ** 2) / 2 : L, v = u < t1 ? RIDER.pace : u < t1 + t2 ? RIDER.pace * (1 - (u - t1) / t2) : 0, a = along(RIDER.way, d), b = along(RIDER.way, d + 0.9), c = along(RIDER.way, d - 0.9); return { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3, h: atan2(b.x - c.x, b.z - c.z), d, v }; }

export function alive(folk: RideGL['folk'], p: Place) {
  const still = people(folk, p), about = new Map<Walker, Guest>(), puff = p.glows.length; for (let q = 0; q < 10; q++) p.glows.push(q < 9 ? [0, 0, 0, 0.1, 0, 0, 0, 'steam'] : [0, 0, 0, 0.1, 0, 0, 0]);
  const bike = { ...p.cars[0], model: 'rider', a: [0.05, 0.02, 0.02], b: [0.03, 0.03, 0.035], seed: 0.42, id: 7001, v: 0, odo: 0, /* what the people of the city ask about anything that drives */ v0: RIDER.pace, kind: { w: 0.72, l: 2.04, bike: true } }; p.cars.push(bike); p.manned = [bike]; let was = -9;
  return (t: number) => {
    if (t < was - 0.02 || t > was + 0.6) { for (const g of about.values()) folk.leave(g); about.clear(); } was = t;
    for (const w of WALKERS) { const d = (t - w.from) * w.pace, L = length(w.way); let g = about.get(w); if (d < 0 || d >= L) { if (g) { folk.leave(g); about.delete(w); } continue; }
      if (!g) { const a = along(w.way, d); g = join(folk, p, w.who, { x: a.x, z: a.z, h: a.h }); g.wear = { top: w.top, legs: w.legs }; about.set(w, g); }
      // they aim at a point a step ahead of where they should be by now, and hurry or dawdle to stay with it
      const m = g.soul, [X, Z] = [m.x, m.z - p.base], a = along(w.way, d + 0.9), gap = hypot(a.x - X, a.z - Z); m.want.heading = atan2(a.x - X, a.z - Z); m.want.speed = min(1.5, max(0.2, w.pace * (1 + (gap - 0.9) * 0.8))); }
    const r = rider(t); bike.x = r.x; bike.z = r.z; bike.yaw = r.h; bike.odo = r.d; bike.v = r.v; bike.roll = 0; bike.brake = r.v > 0 && r.v < RIDER.pace ? 1 : -0.5;
    { const g = p.glows[puff + 9] as unknown as number[], on = t > RIDER.from && t < 9 ? 1 : 0; g[0] = r.x + sin(r.h) * 0.72; g[1] = 0.93; g[2] = r.z + cos(r.h) * 0.72; g[3] = 0.8; g[4] = 0.7 * on; g[5] = 0.6 * on; g[6] = 0.45 * on; }
    // steam off the pot at the stall, lit by the bulb over it
    for (let q = 0; q < 9; q++) { const u = (t * 0.23 + q / 9) % 1, k = min(1, u * 5) * (1 - u) ** 1.5, g = p.glows[puff + q] as unknown as number[]; g[0] = -2.55 + 0.12 * sin(q * 2.4 + t * 0.7) * u + 0.1 * u; g[1] = 1.38 + u * 1.1; g[2] = 11.34 + 0.14 * cos(q * 1.9 + t * 0.5) * u; g[3] = 0.24 + 0.62 * u; g[4] = 0.2 * k; g[5] = 0.17 * k; g[6] = 0.135 * k; }
    return still;
  };
}
export { road };
