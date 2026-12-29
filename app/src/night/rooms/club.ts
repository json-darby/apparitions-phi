// The club, built. A long low passage with red light hidden behind black fins, then a hall that opens to three times its
// height: a round floor sunk three steps down, and over it a thousand rods of light on cables, hung like rain that
// stopped in the air. Together they make one great ring that leans and turns, slowly. Everything else is black, and is
// there to be seen by that light.
//
// x across, y up from the floor of the hall, z out to the street: the doors stand at z = 0 and the club is behind them.
// No drawing and no page in here: it runs in a worker (club.worker.ts). What moves is in the shaders (club.glsl.ts).
import { Kit, mat, S, type Baked, type Lamp, type Mat, type V } from './kit';
import * as P from './parts';

const { M } = P, { PI, sin, cos, sqrt, abs, max, min, floor, ceil, hypot } = Math;
/** surfaces the shader makes by itself, past the painted sheets */
export const X = { lacquer: 40, tiles: 41, resin: 42, brass: 43, hide: 44, mirror: 45, wall: 46, asphalt: 47, beer: 48, cavity: 49, grille: 50, foam: 51, ice: 52, flask: 53, behind: 54, oak: 55, brew: 56, heel: 57 } as const;
/** which light it is: each has its own colour, and moves by itself. 0 small warm lamps, 1 red, 2 the bar, 3..6 the four quarters of the ring */
export const LIGHTS = 7;

// ---------------------------------------------------------------- the plan, metres
export const PIT: { x: number; z: number; r: number; y: number; steps: [number, number][] } = { x: 0, z: -20, r: 6.2, y: -1.05, steps: [[7.04, 0], [6.62, -0.35], [6.2, -0.7]] };
export const HALL = { x0: -12.5, x1: 12.5, z0: -31.5, z1: -9, top: 9.5 }, PASS = { half: 1.15, top: 2.7, back: 1.34 };
/** how far out the lip of the top step is */ export const STEPS = 7.04;
export const TERRACE = { x: 8.6, y: 0.54, z0: -28, z1: -12 }, UP = { y: 3.65, under: 3.4, x: 9.5, z: -11.5 };
/** the round tables on the terrace, each in a curved bench for four. The second one is yours */
export const TABLES: [number, number][] = [[10.75, -14.7], [10.75, -18.7], [10.75, -22.7]], TOP = { r: 0.45, y: 0.74 }, HIPS = 0.8;
/** round tables on the floor of the hall, four low chairs each: x, z, how the chairs are turned, and which chairs are taken */
export const ROUND: [x: number, z: number, turn: number, taken: number[]][] = [[-7.55, -24.7, 0.5, [0, 1, 3]], [-3.35, -10.15, 0.2, [0, 1, 3]], [3.45, -10.15, 0.9, [0, 1, 2, 3]], [-6.6, -10.35, 0.7, []], [-9.3, -29.3, 0.6, [0, 1]], [6.75, -10.4, 0.3, [1, 2]]];
/** how far a chair's middle is from the middle of its table, and how high you sit in it */ export const CHAIR = { d: 0.83, y: 0.41 };
/** where the four of you sit round it: on the bench, facing the drink. The side to the dance floor is open */
const seat = (a: number): { at: V; turn: number; high: number } => ({ at: [TABLES[1][0] + Math.sin(a) * HIPS, TERRACE.y, TABLES[1][1] + Math.cos(a) * HIPS], turn: a + Math.PI, high: 0.45 });
/** the two of them side by side beyond the drink, and you across from them, so that it hides nobody */
export const SEATS = { jonas: seat(2.72), kaew: seat(1.85), friend: seat(0.95), you: seat(0.05) };
/** the high table at the end of the terrace, to stand at */
export const HIGH = { x: 9.64, z: -26.95, r: 0.34, y: TERRACE.y + 1.08 };
export const STAIR = { x: 7.75, z: -29.95, r: 1.02 };
/** the drink: a barrel that stands on its head with a tap in it, oak below and clear above. `y` the table, `foot` what it stands on, `tall` and `r` the barrel itself, half as wide as it is at its belly */
export const TOWER = { x: TABLES[1][0], z: TABLES[1][1], y: TERRACE.y + TOP.y, foot: 0.14, tall: 0.44, r: 0.155, /** the wood goes up to here, 0..1 */ wood: 0.33, /** which way the tap points */ tap: 1.6 };
/** every one of them in the room: x, z, table height, size, how full. The first is yours, and goes down as you drink */
export const BREWS: [x: number, z: number, y: number, size: number, full: number][] = [[TOWER.x, TOWER.z, TOWER.y, 1, 1], [TABLES[2][0] + 0.02, TABLES[2][1] - 0.03, TERRACE.y + TOP.y, 0.74, 0.62], [ROUND[0][0], ROUND[0][1], TOP.y, 0.74, 0.8]];
/** how wide the barrel is, this far up it */ export const belly = (u: number) => 0.108 + 0.047 * Math.sin(Math.PI * Math.min(1, Math.max(0, u))) ** 0.85;
const TAU = PI * 2;

// ---------------------------------------------------------------- what moves, said once for the shaders and once here
/** The ring: how far out its crest is, how it leans, and how bright each quarter of it is just now. All of it on slow circles
 *  of 16 to 64 seconds, so nothing in here can ever flash (club.test.ts holds it to that) */
export function ring(t: number) {
  const crest = 4.05 + 0.4 * sin((t * TAU) / 40), lean = (t * TAU) / 64, tilt = 0.62 + 0.12 * sin((t * TAU) / 48 + 1), roll = (t * TAU) / 32;
  const q = [0, 1, 2, 3].map((i) => { const a = (i + 0.5) * (PI / 2); return 0.82 + 0.3 * sin(a - roll) + 0.1 * sin((t * TAU) / 24 + i * 1.7); });
  return { crest, lean, tilt, roll, q };
}
/** the middle of each quarter of the ring, for the light it gives */
export const QUARTER = (i: number, r = 4.05): V => { const a = (i + 0.5) * (PI / 2); return [PIT.x + sin(a) * r, 4.75, PIT.z + cos(a) * r]; };
/** the rods: a sunflower's own way of filling a circle. x, z from the middle, out from the middle, and a number of its own */
export function rods(n: number) { const o = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const r = 1.3 + 5.5 * sqrt((i + 0.5) / n) , a = i * 2.399963, s = sin(i * 12.9898) * 43758.5453; o.set([sin(a) * r, cos(a) * r, r, s - floor(s)], i * 4); } return o; }

// ---------------------------------------------------------------- where you stand
/** `turn` 0 looks straight in from the street, more is to the right; `rise` up; `fov` up and down, for a wide screen and for an upright one */
export interface Stand { eye: V; turn: number; rise: number; fov: [wide: number, tall: number]; /** how far the doors are open, 0..1 */ door: number; /** how close the crowd has come round you, 0..1 */ close: number; /** which floor is the mirror */ wet: number; /** somebody stands here to talk to you: where, and which way they face */ who?: { at: V; turn: number } }
const look = (e: V, to: V): [number, number] => [Math.atan2(to[0] - e[0], -(to[2] - e[2])), Math.atan2(to[1] - e[1], hypot(to[0] - e[0], to[2] - e[2]))];
const stand = (eye: V, to: V, fov: [number, number], o: Partial<Stand> = {}): Stand => { const [turn, rise] = look(eye, to); return { eye, turn, rise, fov, door: 1, close: 0, wet: 0, ...o }; };
/** who talks to you at the high table stands here */
export const NEXT: V = [9.12, TERRACE.y, -26.0];
export const PLACES = {
  passage: stand([0.16, 1.58, -1.0], [0, 1.45, -9], [0.98, 1.22]),
  doors: stand([0.34, 1.56, 4.1], [0, 1.42, 0], [0.92, 1.18], { door: 0.8 }),
  table: stand([11.4, TERRACE.y + 1.6, -16.72], [9.1, TERRACE.y + 1.5, -19.9], [1.02, 1.3], { wet: TERRACE.y }),
  next: stand([10.16, TERRACE.y + 1.56, -25.75], [NEXT[0], TERRACE.y + 1.5, NEXT[2] - 0.04], [0.8, 0.92], { wet: TERRACE.y, who: { at: NEXT, turn: 1.34 } }),
  bar: stand([-9.05, 1.6, -18.6], [-11.6, 1.75, -22.4], [1.0, 1.28]),
  above: stand([0.05, 8.2, -19.75], [0, -1, -20.3], [1.1, 1.62], { wet: PIT.y, close: 0.8 }),
} satisfies Record<string, Stand>;
export type PlaceName = keyof typeof PLACES;

// ---------------------------------------------------------------- building it
export interface Part { name: string; from: number; to: number; glass0: number; glass1: number }
export class ClubKit extends Kit {
  /** the light the next lamps belong to */ g = 0; readonly groups: number[] = []; readonly parts: Part[] = [];
  lamp(l: Lamp) { super.lamp(l); this.groups.push(this.g); return this; }
  part_(name: string, f: () => void) { const from = this.i.length, glass0 = this.glass.length; f(); this.parts.push({ name, from, to: this.i.length, glass0, glass1: this.glass.length }); }
}
const LAC = mat(X.lacquer, 0.011, { g: 1 }), BRASS = mat(X.brass, [0.62, 0.38, 0.13], { g: 0.85 }), BRASSY: Mat = { ...BRASS, air: true }, IRON = mat(S.flat, 0.02, { g: 0.35 }), DULL = mat(S.flat, 0.012, { g: 0.1 }), HIDE = mat(X.hide, [0.075, 0.01, 0.012], { g: 0.45 }), HIDEK = mat(X.hide, [0.012, 0.011, 0.012], { g: 0.5 }), WALL = mat(X.wall, 0.02, { g: 0.25, fine: 0.6 });
const GOLD: V = [1, 0.56, 0.22], RED: V = [1, 0.085, 0.03], AMBER: V = [1, 0.42, 0.11];
const glow = (c: V, e: number) => mat(S.flat, c, { e, air: true }), air = (m: Mat): Mat => ({ ...m, air: true });

/** a circle, as a pipe */
function hoop(k: Kit, x: number, y: number, z: number, r: number, thick: number, m: Mat, n = 96, sides = 4, a0 = 0, a1 = TAU) { const p: V[] = []; for (let q = 0; q <= n; q++) { const a = a0 + ((a1 - a0) * q) / n; p.push([x + sin(a) * r, y, z + cos(a) * r]); } k.wire(p, thick, m, sides); }
/** a slotted screw, its face to the street */
function screw(k: Kit, x: number, y: number, z: number, r = 0.006, up = false) { if (up) { k.turn(x, z, y, [[r, 0], [r * 0.8, r * 0.45], [0, r * 0.5]], 8, BRASSY); return; } k.turn(0, 0, 0, [[0, 0], [0, 0]], 3, BRASSY); const n = 8; for (let q = 0; q < n; q++) { const a = (q / n) * TAU, b = ((q + 1) / n) * TAU; k.quad([x, y, z + r * 0.5], [x + cos(a) * r, y + sin(a) * r, z + r * 0.2], [x + cos(b) * r, y + sin(b) * r, z + r * 0.2], [x, y, z + r * 0.5], BRASSY); } k.box(x - r * 0.75, y - r * 0.12, z + r * 0.42, x + r * 0.75, y + r * 0.12, z + r * 0.56, air(DULL), 'f'); }
/** a rail to lean on: brass on top, black posts with a foot plate and four screws, three steel lines pulled tight between them */
function rail(k: Kit, a: V, b: V, h = 0.98, lit = true) {
  const L = hypot(b[0] - a[0], b[2] - a[2]), n = max(1, Math.round(L / 1.55)), at = (t: number, y: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + y, a[2] + (b[2] - a[2]) * t];
  k.rod(at(0, h), at(1, h), 0.021, BRASS, 18); if (lit) k.rod(at(0, h - 0.03), at(1, h - 0.03), 0.0045, glow(GOLD, 1.5), 4);
  for (const y of [0.24, 0.46, 0.68]) k.rod(at(0, y), at(1, y), 0.0035, air(M.steel), 4);
  for (let q = 0; q <= n; q++) { const p = at(q / n, 0); k.rod(p, [p[0], p[1] + h - 0.02, p[2]], 0.014, IRON, 8); k.turn(p[0], p[2], p[1], [[0.05, 0], [0.05, 0.008], [0.016, 0.01]], 12, BRASS); for (const y of [0.24, 0.46, 0.68]) k.ball(p[0], p[1] + y, p[2], 0.019, BRASSY, 5); }
}
/** a low glass, half full, with ice in it */
function drink(k: Kit, x: number, y: number, z: number, c: V, h = 0.1, r = 0.036) {
  k.turn(x, z, y, [[0, 0.004], [r * 0.9, 0.004], [r * 0.98, h * 0.82]], 14, mat(S.flat, c, { g: 0.8, e: 0.25, air: true })); k.turn(x, z, y + h * 0.82, [[r * 0.98, 0], [0, 0]], 14, mat(S.flat, [c[0] * 1.3, c[1] * 1.3, c[2] * 1.3], { g: 1, e: 0.2, air: true }));
  for (let q = 0; q < 3; q++) k.put(x + sin(q * 2.2 + x) * r * 0.42, y + h * (0.68 + 0.05 * q), z + cos(q * 2.2 + x) * r * 0.42, q * 0.7, () => k.soft(-0.011, 0, -0.011, 0.011, 0.02, 0.011, mat(X.ice, 0.5, { g: 1, air: true }), 0.003, 'flrtk'));
  glassy(k, x, z, y, [[r * 0.92, 0], [r, 0.01], [r * 1.05, h], [r * 1.0, h]], 16);
}
/** see-through, drawn last */
function glassy(k: Kit, x: number, z: number, y: number, prof: [number, number][], n: number) { for (let j = 0; j + 1 < prof.length; j++) { const [r0, h0] = prof[j], [r1, h1] = prof[j + 1], l = hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, ny = -(r1 - r0) / l; for (let q = 0; q < n; q++) { const a = (q / n) * TAU, b = ((q + 1) / n) * TAU, p = (g: number, r: number, h: number): V => [x + sin(g) * r, y + h, z + cos(g) * r], v = (g: number): V => [sin(g) * nr, ny, cos(g) * nr]; k.quad(p(a, r0, h0), p(b, r0, h0), p(b, r1, h1), p(a, r1, h1), mat(S.flat, 0.5, { g: 1 }), { glass: true, n: [v(a), v(b), v(b), v(a)] }); } } }

/** outside: a black front, two doors, wet ground. Above the doors the wall is left plain: that is where the owner's own sign goes */
function outside(k: ClubKit) {
  const w = PASS.half, h = PASS.top, W = 7.5; k.g = 1;
  k.part_('street', () => {
    k.quad([-W, 0, 7], [W, 0, 7], [W, 0, 0], [-W, 0, 0], mat(X.asphalt, 0.03, { g: 1, fine: 0.35 }));
    for (const [x0, x1, y0, y1] of [[-W, -w - 0.12, 0, 6], [w + 0.12, W, 0, 6], [-w - 0.12, w + 0.12, h + 0.12, 6]]) k.quad([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], { ...WALL, c: [0.014, 0.013, 0.014], fine: 0.4 });
    // the frame, cut back in steps, with one line of light let into it
    for (const s of [-1, 1]) { const a = s * w, b = s * (w + 0.12); k.quad(s < 0 ? [b, 0, 0] : [a, 0, -0.1], s < 0 ? [a, 0, -0.1] : [b, 0, 0], s < 0 ? [a, h, -0.1] : [b, h + 0.12, 0], s < 0 ? [b, h + 0.12, 0] : [a, h, -0.1], LAC); k.rod([b, 0, 0.012], [b, h + 0.12, 0.012], 0.0075, glow(RED, 2.6), 6); k.lamp({ p: [b, 0.3, 0.2], q: [b, 2.5, 0.2], c: [0.32, 0.32, 0.32], r: 0.12 }); }
    k.quad([-w, h, -0.1], [w, h, -0.1], [w + 0.12, h + 0.12, 0], [-w - 0.12, h + 0.12, 0], LAC); k.rod([-w - 0.12, h + 0.12, 0.012], [w + 0.12, h + 0.12, 0.012], 0.0075, glow(RED, 2.6), 6); k.lamp({ p: [-1, h + 0.12, 0.2], q: [1, h + 0.12, 0.2], c: [0.3, 0.3, 0.3], r: 0.12 });
    k.box(-w - 0.4, 0, -0.02, w + 0.4, 0.012, 0.1, BRASS, 'ft'); for (let q = 0; q < 7; q++) screw(k, -1.35 + q * 0.45, 0.012, 0.05, 0.007, true);
    // two ropes to wait behind
    for (const s of [-1, 1]) { for (const z of [0.7, 2.2]) { const x = s * 2.05; k.turn(x, z, 0, [[0.15, 0], [0.15, 0.015], [0.03, 0.04], [0.02, 0.06], [0.02, 0.92], [0.034, 0.94], [0.034, 0.97], [0, 0.99]], 20, BRASS); } k.sag([s * 2.05, 0.9, 0.7], [s * 2.05, 0.9, 2.2], 0.17, 0.017, mat(S.cloth, [0.16, 0.012, 0.016], { k: 8, g: 0.2 }), 12); }
    // what comes out when they open: the shader lets it through only as wide as the gap
    k.lamp({ p: [0, 1.6, -1.2], c: [4.2, 4.2, 4.2], r: 0.6 }); k.lamp({ p: [0, 0.7, -0.5], c: [1.4, 1.4, 1.4], r: 0.4 });
  });
  for (const s of [-1, 1]) k.part_(s < 0 ? 'doorL' : 'doorR', () => { const x0 = s < 0 ? -w : 0.004, x1 = s < 0 ? -0.004 : w; k.soft(x0, 0.015, -0.24, x1, h, -0.18, { ...LAC, fine: 0.4 }, 0.006, 'flrk'); for (let q = 1; q < 4; q++) { const x = x0 + (w * q) / 4; k.box(x - 0.002, 0.03, -0.1805, x + 0.002, h - 0.02, -0.179, BRASSY, 'f'); } const x = s * 0.09; k.rod([x, 0.72, -0.125], [x, 1.72, -0.125], 0.016, BRASS, 12); for (const y of [0.78, 1.66]) { k.rod([x, y, -0.18], [x, y, -0.125], 0.01, BRASS, 8); k.turn(x, -0.125, y - 0.02, [[0.021, 0], [0.021, 0.04]], 12, BRASS); } });
}

/** the way in: black fins down both sides, and all the light behind them. Going in you see it. Coming out, you see nothing but black */
function passage(k: ClubKit) {
  const { half: w, top: h, back } = PASS, z1 = HALL.z1; k.g = 1; k.part_('passage', () => {
    for (let q = 0; q < 10; q++) { const a = -0.24 - q * 0.876, b = a - 0.876; k.quad([-back, 0, a], [back, 0, a], [back, 0, b], [-back, 0, b], mat(X.tiles, 0.012, { g: 1, fine: 0.22 })); } k.quad([-back, h, z1], [back, h, z1], [back, h, -0.24], [-back, h, -0.24], { ...LAC, fine: 0.3 });
    for (const s of [-1, 1]) { // the lit wall behind, brightest at the foot
      const X_ = s * back, a: V = [X_, 0, s < 0 ? -0.24 : z1], b: V = [X_, 0, s < 0 ? z1 : -0.24]; k.quad(a, b, [b[0], h, b[2]], [a[0], h, a[2]], mat(X.cavity, RED, { e: 1, air: true }), { uv: [0, 0, 1, 1] });
      const n = 29, step = 0.3; for (let q = 0; q < n; q++) { const z = -0.3 - q * step, i: V = [s * w, 0, z], o: V = [s * (back - 0.005), 0, z - 0.17], up = (p: V): V => [p[0], h, p[2]], f = { ...mat(X.lacquer, 0.03, { g: 0.55 }), fine: 0.16 }; if (s < 0) k.quad(o, i, up(i), up(o), f); else k.quad(i, o, up(o), up(i), f);
        k.box(s * w - 0.007, 0, z - 0.006, s * w + 0.007, h, z + 0.008, q % 2 ? air(IRON) : BRASSY, 'flr'); if (q % 2 === 0) k.lamp({ p: [s * (back - 0.05), 0.1, z - 0.24], q: [s * (back - 0.05), 1.0, z - 0.24], c: [0.2, 0.2, 0.2], r: 0.03 }); }
      k.box(s * w - 0.02, 0, z1, s * w + 0.02, 0.03, -0.24, BRASS, 'flrt'); }
    // where it ends the ceiling comes down a hand, and lets go
    k.box(-back, 2.36, z1 - 0.02, back, h, z1 + 0.5, { ...LAC, fine: 0.3 }, 'fkb'); k.box(-back, 2.352, z1 + 0.22, back, 2.362, z1 + 0.235, BRASSY, 'b');
    k.lamp({ p: [0, 2.2, -4.5], c: [0.12, 0.12, 0.12], r: 1 });
  });
}

/** the hall itself: floor, the round floor sunk in it, walls, roof */
function hall(k: ClubKit) {
  const { x0, x1, z0, z1, top } = HALL, tile = mat(X.tiles, 0.012, { g: 1 }), C = PIT; k.g = 0;
  k.part_('floor', () => { // from the edge of the round floor out to the walls
    const n = 96, R = 9, rim = (a: number): V => { const s = sin(a), c = cos(a), t = min(s > 0 ? (x1 - C.x) / s : s < 0 ? (x0 - C.x) / s : 1e9, c > 0 ? (z1 - C.z) / c : c < 0 ? (z0 - C.z) / c : 1e9); return [C.x + s * t, 0, C.z + c * t]; };
    for (let q = 0; q < n; q++) { const a = (q / n) * TAU, b = ((q + 1) / n) * TAU, A = rim(a), B = rim(b), r0 = C.steps[0][0], at = (g: number, o: V, t: number): V => [C.x + sin(g) * r0 + (o[0] - C.x - sin(g) * r0) * t, 0, C.z + cos(g) * r0 + (o[2] - C.z - cos(g) * r0) * t]; for (let j = 0; j < R; j++) k.quad(at(a, A, j / R), at(b, B, j / R), at(b, B, (j + 1) / R), at(a, A, (j + 1) / R), tile, { n: [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]] }); }
    for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { const c: V = [cx, 0, cz]; let best = 0, d = 1e9; for (let q = 0; q < n; q++) { const p = rim((q / n) * TAU); const e = hypot(p[0] - cx, p[2] - cz); if (e < d) { d = e; best = q; } } const m = rim((best / n) * TAU), l = rim(((best - 1) / n) * TAU), r = rim(((best + 1) / n) * TAU); k.quad(l, m, c, l, tile, { n: [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]] }); k.quad(m, r, c, m, tile, { n: [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]] }); }
  });
  k.part_('pit', () => { // three steps down, a line of gold under the lip of each, and the floor
    C.steps.forEach(([r, y], q) => { const inner = C.steps[q + 1]?.[0] ?? C.r, low = y - 0.35; k.turn(C.x, C.z, 0, [[r - 0.01, y - 0.03], [r - 0.02, y - 0.034], [r - 0.02, low]], 96, { ...LAC, g: 0.7 }); if (q < 2) k.turn(C.x, C.z, 0, [[r - 0.02, low], [(r + inner) / 2, low], [inner, low]], 96, tile); k.turn(C.x, C.z, 0, [[r + 0.05, y + 0.004], [r, y + 0.004], [r - 0.012, y - 0.008], [r - 0.012, y - 0.03]], 96, BRASS); hoop(k, C.x, y - 0.052, C.z, r - 0.006, 0.0105, glow(GOLD, 1.7), 96, 5); for (let j = 0; j < 9; j++) { const a = (j / 9) * TAU + 0.05; screw(k, C.x + sin(a) * (r + 0.027), y + 0.004, C.z + cos(a) * (r + 0.027), 0.006, true); }
      for (let j = 0; j < 20; j++) { const a = ((j + 0.5) / 20) * TAU, b = a + 0.12; k.lamp({ p: [C.x + sin(a) * (r - 0.08), y - 0.07, C.z + cos(a) * (r - 0.08)], q: [C.x + sin(b) * (r - 0.08), y - 0.07, C.z + cos(b) * (r - 0.08)], c: [0.05, 0.05, 0.05], r: 0.05 }); } });
    const prof: [number, number][] = []; for (let q = 0; q <= 14; q++) prof.push([C.r * (1 - q / 14), C.y]); k.turn(C.x, C.z, 0, prof, 72, mat(X.resin, 0.01, { g: 1 }));
  });
  k.part_('walls', () => {
    const w = { ...WALL }, H = top;
    // the street end, with the way in, and the far end: the middle of that one is left dark and plain, for the owner's sign
    for (const [a, b, y] of [[x0, -PASS.back, 0], [PASS.back, x1, 0], [-PASS.back, PASS.back, 2.7]]) k.quad([b, y, z1], [a, y, z1], [a, H, z1], [b, H, z1], w); k.quad([x0, 0, z0], [x1, 0, z0], [x1, H, z0], [x0, H, z0], w); k.quad([x0, 0, z1], [x0, 0, z0], [x0, H, z0], [x0, H, z1], w); k.quad([x1, 0, z0], [x1, 0, z1], [x1, H, z1], [x1, H, z0], w);
    for (const s of [-1, 1]) k.box(s * PASS.back - 0.03, 0, z1 - 0.05, s * PASS.back + 0.03, 2.7, z1, BRASS, 'klr'); k.box(-PASS.back, 2.36, z1 - 0.05, PASS.back, 2.42, z1, BRASS, 'kb');
    // tall black piers, a brass edge on each side of them
    const pier = (x: number, z: number, turn: number) => k.put(x, 0, z, turn, () => { k.box(-0.3, 0, 0, 0.3, H, 0.24, { ...LAC, g: 0.7, fine: 0.7 }, 'flr'); for (const s of [-1, 1]) k.box(s * 0.3 - 0.005, 0.12, 0.236, s * 0.3 + 0.005, H - 0.9, 0.246, BRASSY, 'flr'); k.box(-0.32, 0, 0, 0.32, 0.12, 0.26, IRON, 'flrt'); });
    for (const x of [-9.4, -6.2, 6.2, 9.4]) pier(x, z0, 0); for (const z of [-12.4, -16.5, -20.7, -24.6, -28.6]) pier(x1, z, -PI / 2); for (const z of [-28.9]) pier(x0, z, PI / 2); for (const x of [-7.2, -3.6, 3.6, 7.2]) pier(x, z1, PI);
    // on the terrace side, between the piers, old mirror the colour of smoke
    for (const [a, b] of [[-28.2, -25.0], [-24.2, -21.1], [-20.3, -16.9], [-16.1, -12.8]]) { k.quad([x1 - 0.03, 1.72, a], [x1 - 0.03, 1.72, b], [x1 - 0.03, 3.1, b], [x1 - 0.03, 3.1, a], mat(X.mirror, [0.6, 0.5, 0.42], { g: 1 })); k.box(x1 - 0.05, 1.69, a, x1, 1.72, b, BRASS, 'ltb'); k.box(x1 - 0.05, 3.1, a, x1, 3.13, b, BRASS, 'ltb'); }
  });
  k.part_('roof', () => { // black, and full of what a roof like this has in it
    k.quad([x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1], { ...DULL, fine: 1.2 }); for (let q = 0; q < 28; q++) { const z = z1 - 0.5 - q * 0.8; k.box(x0, top - 0.5, z - 0.03, x1, top, z + 0.03, { ...mat(X.wall, 0.014), fine: 1.2 }, 'fkb'); }
    for (const x of [-8.6, 8.6]) { k.rod([x, 8.5, z1], [x, 8.5, z0], 0.24, mat(S.steel, 0.05, { g: 0.5, k: 1.5 }), 14); for (let q = 0; q < 14; q++) k.rod([x, 8.5, z1 - 0.8 - q * 1.6], [x, 8.5, z1 - 0.86 - q * 1.6], 0.255, IRON, 14); } for (const [x, y] of [[-7.9, 8.75], [-7.75, 8.75], [7.9, 8.75], [7.72, 8.7]]) k.rod([x, y, z1], [x, y, z0], 0.03, IRON, 6);
    // the wheel the rods hang from
    for (const [r, y] of [[7.0, 8.55], [7.0, 8.2], [4.2, 8.4], [1.35, 8.4]]) hoop(k, C.x, y, C.z, r, 0.035, IRON, 64, 6); for (let q = 0; q < 16; q++) { const a = (q / 16) * TAU, s = sin(a), c = cos(a); k.rod([C.x + s * 1.35, 8.4, C.z + c * 1.35], [C.x + s * 7, 8.4, C.z + c * 7], 0.022, IRON, 6); k.rod([C.x + s * 7, 8.2, C.z + c * 7], [C.x + s * 7, 8.55, C.z + c * 7], 0.02, IRON, 5); const b = a + TAU / 32; k.rod([C.x + s * 7, 8.2, C.z + c * 7], [C.x + sin(b) * 7, 8.55, C.z + cos(b) * 7], 0.013, IRON, 5); k.rod([C.x + sin(b) * 7, 8.55, C.z + cos(b) * 7], [C.x + sin(a + TAU / 16) * 7, 8.2, C.z + cos(a + TAU / 16) * 7], 0.013, IRON, 5); if (q % 2) k.rod([C.x + s * 6.9, 8.55, C.z + c * 6.9], [C.x + s * 6.9, top, C.z + c * 6.9], 0.008, air(M.steel), 4);
      if (q % 2 === 0) { const X_ = C.x + s * 7.12, Z_ = C.z + c * 7.12; k.box(X_ - 0.06, 8.02, Z_ - 0.06, X_ + 0.06, 8.18, Z_ + 0.06, IRON, 'flrkb'); k.turn(X_, Z_, 7.8, [[0.075, 0], [0.085, 0.02], [0.085, 0.2], [0.05, 0.24]], 14, IRON); k.turn(X_, Z_, 7.8, [[0.06, 0.004], [0, 0.004]], 12, glow(GOLD, 1.2)); k.sag([X_, 8.2, Z_], [C.x + sin(a + 0.39) * 7.05, 8.24, C.z + cos(a + 0.39) * 7.05], 0.16, 0.007, air(DULL), 8); } }
  });
}

/** the gallery, on two sides */
function gallery(k: ClubKit) {
  const { x0, x1, z0, z1 } = HALL, { y, under, x, z } = UP, slab = { ...mat(S.flat, 0.014, { g: 0.12 }), fine: 0.7 }; k.g = 0; k.part_('gallery', () => {
    k.box(x0, under, z, x1, y, z1, slab, 'ktb'); k.box(x, under, z0, x1, y, z, slab, 'ltb'); for (const e of [[x0, z, x, z], [x, z, x, z0]] as const) { const lx = e[0] === e[2]; if (lx) { k.box(x - 0.012, under - 0.02, z0, x, under + 0.02, z, BRASS, 'ltb'); k.rod([x - 0.02, under - 0.035, z0], [x - 0.02, under - 0.035, z], 0.005, glow(GOLD, 1.7), 5); } else { k.box(x0, under - 0.02, z - 0.012, x, under + 0.02, z, BRASS, 'ktb'); k.rod([x0, under - 0.035, z - 0.02], [x, under - 0.035, z - 0.02], 0.005, glow(GOLD, 1.7), 5); } }
    for (let q = 0; q < 9; q++) { const a = x0 + 0.7 + q * 2.35; k.lamp({ p: [a, under - 0.1, z - 0.1], q: [a + 1.6, under - 0.1, z - 0.1], c: [0.1, 0.1, 0.1], r: 0.12 }); } for (let q = 0; q < 8; q++) { const a = z - 0.8 - q * 2.45; k.lamp({ p: [x - 0.1, under - 0.1, a], q: [x - 0.1, under - 0.1, a - 1.6], c: [0.1, 0.1, 0.1], r: 0.12 }); }
    rail(k, [x0 + 2.2, y, z + 0.06], [x - 0.02, y, z + 0.06], 1.02); rail(k, [x + 0.06, y, z], [x + 0.06, y, -29.2], 1.02); rail(k, [x + 0.06, y, -30.7], [x + 0.06, y, z0 + 0.09], 1.02);
    for (const [a, b] of [[x + 0.12, -12.2], [x + 0.12, -20.7], [x + 0.12, -27.8]]) k.rod([a, 0, b], [a, under, b], 0.055, { ...IRON, g: 0.6 }, 14); for (const a of [-7.6, -3.2, 3.2, 7.6]) k.rod([a, 0, z + 0.14], [a, under, z + 0.14], 0.055, { ...IRON, g: 0.6 }, 14);
    for (let q = 0; q < 7; q++) for (const [a, b] of [[-9 + q * 3, -10.3]] as const) { k.turn(a, b, under - 0.004, [[0.05, -0.004], [0.036, 0.002], [0, 0.002]], 14, BRASSY); k.turn(a, b, under - 0.003, [[0.03, 0], [0, 0]], 12, glow(GOLD, 2)); k.lamp({ p: [a, under - 0.12, b], c: [0.22, 0.22, 0.22], r: 0.3, d: [0, -1, 0] }); }
    for (const s of ['out', 'wc']) { const word = s === 'out' ? 13 : 12, card = (e: number) => k.card(0, 0, 0.022, 0.62, 0.155, mat(S.sign, s === 'out' ? [1, 0.5, 0.18] : [1, 0.5, 0.18], { n: word, e, air: true })); if (s === 'out') k.put(0, 2.98, z1 - 0.04, PI, () => { k.soft(-0.36, -0.11, 0, 0.36, 0.11, 0.02, LAC, 0.006, 'flrtb'); card(1.3); }); else k.put(-7.8, 2.55, z0 + 0.02, 0, () => { k.soft(-0.36, -0.11, 0, 0.36, 0.11, 0.02, LAC, 0.006, 'flrtb'); card(1.3); }); } });
  // a stair that winds up to it round one black post: one whole turn, on at the side you get off
  const stair = (name: string, cx: number, cz: number, a0: number) => k.part_(name, () => { const n = 20, R = STAIR.r, turnBy = TAU / n; k.rod([cx, 0, cz], [cx, y + 1.0, cz], 0.055, { ...LAC, g: 0.8 }, 16); k.ball(cx, y + 1.03, cz, 0.07, BRASS, 14); const hand: V[] = []; for (let q = 0; q < n; q++) { const a = a0 + q * turnBy, b = a + turnBy * 1.12, h = (y / n) * (q + 1), p = (g: number, r: number, e: number): V => [cx + sin(g) * r, h + e, cz + cos(g) * r], m = mat(X.lacquer, 0.02, { g: 0.7 }); k.quad(p(a, 0.05, 0), p(a, R, 0), p(b, R, 0), p(b, 0.05, 0), m); k.quad(p(b, 0.05, -0.035), p(b, R, -0.035), p(a, R, -0.035), p(a, 0.05, -0.035), m); k.quad(p(a, 0.05, -0.035), p(a, R, -0.035), p(a, R, 0), p(a, 0.05, 0), BRASS); k.quad(p(a, R, -0.035), p(b, R, -0.035), p(b, R, 0), p(a, R, 0), BRASS); k.rod(p(a + 0.03, 0.12, -0.045), p(a + 0.03, R - 0.06, -0.045), 0.004, glow(GOLD, 1.7), 4); const g = (a + b) / 2; if (q > 1 && q < n - 2) { k.rod(p(g, R - 0.03, 0), p(g, R - 0.03, 0.92), 0.008, IRON, 6); hand.push(p(g, R - 0.03, 0.92)); } if (q % 3 === 0) k.lamp({ p: p(g, 0.6, -0.1), c: [0.05, 0.05, 0.05], r: 0.06 }); } k.wire(hand, 0.019, BRASS, 8); });
  stair('stairL', -11.0, -12.75, 2.6); stair('stairR', STAIR.x, STAIR.z, PI / 2);
  k.part_('bridge', () => { k.box(STAIR.x + 0.95, y - 0.06, -30.55, x + 0.01, y, -29.35, { ...LAC, g: 0.7 }, 'fklrtb'); k.box(STAIR.x + 0.94, y - 0.062, -29.352, x, y + 0.002, -29.34, BRASSY, 'ft'); for (const zz of [-29.34, -30.56]) k.rod([STAIR.x + 1.08, y + 1.0, zz], [x + 0.06, y + 1.0, zz], 0.019, BRASS, 8); });
}

/** the bar: seven tall bays of bottles that climb out of the light into the dark, and a long black counter you can see them in */
function bar(k: ClubKit) {
  const L = 6, n = 7, w = (L * 2) / n, rows = 11, y0 = 1.02, gap = 0.43; k.g = 2; const at = (f: () => void) => k.put(HALL.x0, 0, -21.2, PI / 2, f);
  k.part_('backbar', () => at(() => {
    k.box(-L, 0, 0, L, 0.98, 0.62, { ...LAC, fine: 0.5 }, 'flrt'); for (let q = 0; q < n * 2; q++) { const a = -L + (q * w) / 2; k.box(a + 0.03, 0.1, 0.62, a + w / 2 - 0.03, 0.9, 0.632, { ...LAC, g: 0.6 }, 'flrtb'); k.rod([a + w / 4 - 0.12, 0.82, 0.655], [a + w / 4 + 0.12, 0.82, 0.655], 0.007, BRASSY, 6); }
    for (let q = 0; q <= n; q++) { const x = -L + q * w; k.box(x - 0.055, 0.98, 0, x + 0.055, 6.3, 0.5, { ...LAC, fine: 0.6 }, 'flr'); for (const s of [-1, 1]) k.box(x + s * 0.045 - 0.004, 1, 0.5, x + s * 0.045 + 0.004, 6.3, 0.506, BRASSY, 'flr'); }
    k.box(-L - 0.06, 6.3, 0, L + 0.06, 6.42, 0.56, { ...LAC, fine: 0.5 }, 'flrtb'); k.box(-L - 0.06, 6.29, 0.55, L + 0.06, 6.3, 0.565, BRASSY, 'fb');
    for (let q = 0; q < n; q++) { const a = -L + q * w + 0.06, b = -L + (q + 1) * w - 0.06; for (let j = 0; j < rows; j++) { const y = y0 + j * gap, t = j / (rows - 1), up = 0.42 * (1 - t) ** 1.7 + 0.03, c: V = [1, 0.36 - 0.27 * sqrt(t), 0.1 - 0.075 * sqrt(t)]; k.quad([a, y, 0.012], [b, y, 0.012], [b, y + gap, 0.012], [a, y + gap, 0.012], mat(X.behind, c, { e: up * 1.5, air: true }), { uv: [0, 0, 1, 1] });
      k.box(a, y - 0.014, 0.012, b, y, 0.4, mat(S.flat, [0.03, 0.022, 0.018], { g: 1, air: true }), 'ftb'); k.rod([a, y + 0.01, 0.03], [b, y + 0.01, 0.03], 0.006, glow(c, 0.35 + 1.5 * (1 - t) ** 1.5), 4); if (j < 7) k.lamp({ p: [a + 0.1, y + 0.1, 0.5], q: [b - 0.1, y + 0.1, 0.5], c: [0.24 * (1 - t) ** 1.6, 0, 0], r: 0.25, d: [0, -0.1, 1] }); } }
  }));
  { /** glass, by its colour, and by its shape: [how wide, how high] of its whole height and width */ const tint: V[] = [[0.95, 0.4, 0.06], [0.9, 0.2, 0.03], [0.7, 0.5, 0.26], [0.28, 0.42, 0.1], [0.85, 0.1, 0.03], [0.6, 0.22, 0.05], [1, 0.62, 0.2]], shape: [number, number][][] = [[[0.96, 0], [1, 0.03], [1, 0.56], [0.86, 0.66], [0.36, 0.76], [0.33, 0.93]], [[0.9, 0], [1, 0.05], [0.94, 0.5], [0.6, 0.66], [0.32, 0.78], [0.3, 0.94]], [[1.1, 0], [1.16, 0.04], [1.16, 0.44], [0.9, 0.56], [0.34, 0.62], [0.32, 0.92]], [[0.8, 0], [0.84, 0.03], [0.84, 0.6], [0.7, 0.72], [0.34, 0.8], [0.32, 0.94]]];
    for (let q = 0; q < n; q++) k.part_(`bottles${q}`, () => at(() => { const a = -L + q * w + 0.09, b = -L + (q + 1) * w - 0.08; for (let j = 0; j < rows; j++) { const y = y0 + j * gap, lit = 0.08 + 0.55 * (1 - j / (rows - 1)) ** 1.5; let x = a; while (x < b - 0.1) { if (k.r() < (j > 7 ? 0.5 : j > 5 ? 0.25 : 0.1)) { x += 0.1; continue; } const c = k.pick(tint), sh = k.pick(shape), h = k.any(0.25, 0.35), r = k.any(0.036, 0.046), many = 1 + floor(k.r() * 4), tag = k.r(), fat = sh === shape[2] ? 1.16 : 1;
      for (let e = 0; e < many && x + r * 2 * fat < b; e++) { const X_ = x + r * fat, Z_ = 0.2 + k.any(-0.02, 0.02), m = mat(X.flask, c, { g: 0.7, e: lit * k.any(0.75, 1.15), air: true }), prof = (j < 5 ? sh : [sh[1], sh[2], sh[4], sh[5]]).map(([g, u]): [number, number] => [g * r, u * h]); k.turn(X_, Z_, y, j < 7 ? prof : [prof[0], prof[1], prof[3]], j < 2 ? 10 : j < 5 ? 6 : 4, m); const top = prof[prof.length - 1]; if (j < 7) k.turn(X_, Z_, y + top[1], [[top[0] * 1.12, 0], [top[0] * 1.12, h - top[1]], [0, h - top[1]]], j < 2 ? 7 : 4, tag < 0.45 ? BRASSY : air(DULL)); if (j < 5 && tag < 0.86) { const R = sh[2][0] * r + 0.0009, u0 = h * (0.14 + 0.1 * tag), u1 = h * (0.3 + 0.12 * tag); k.turn(X_, Z_, y, [[R, u0], [R, u1]], 6, mat(S.flat, tag < 0.3 ? [0.016, 0.012, 0.01] : tag < 0.6 ? [0.09, 0.01, 0.01] : [0.16, 0.12, 0.075], { g: 0.25, air: true }), { from: -1.5, to: 1.5 }); if (j < 2) for (const u of [u0 + 0.006, u1 - 0.006]) k.turn(X_, Z_, y + u, [[R + 0.0004, -0.0011], [R + 0.0004, 0.0011]], 6, BRASSY, { from: -1.5, to: 1.5 }); } x += r * 2 * fat + 0.014; } x += 0.03; } } })); }
  k.part_('counter', () => at(() => {
    // the counter, 1.08 high, ribs down its front, and a line of light under the lip
    const z = 2.42, d = 0.66; k.soft(-L, 1.04, z - d, L, 1.08, z, { ...LAC, fine: 0.3 }, 0.006, 'flrtkb'); k.box(-L, 1.028, z - 0.03, L, 1.041, z - 0.004, BRASS, 'fb'); k.rod([-L + 0.05, 1.02, z - 0.06], [L - 0.05, 1.02, z - 0.06], 0.007, glow(AMBER, 2.4), 5); k.box(-L + 0.04, 0, z - d + 0.05, L - 0.04, 1.03, z - 0.1, { ...LAC, g: 0.5, fine: 0.3 }, 'flrk'); for (let q = 0; q < 120; q++) k.turn(-L + 0.1 + q * 0.0992, z - 0.1, 0.12, [[0.036, 0], [0.036, 0.4], [0.036, 0.88]], 4, mat(X.lacquer, 0.02, { g: 0.7 }), { from: -1.4, to: 1.4 });
    for (let q = 0; q < 8; q++) k.lamp({ p: [-L + 0.3 + q * 1.5, 1.0, z + 0.02], q: [-L + 1.4 + q * 1.5, 1.0, z + 0.02], c: [0.12, 0, 0], r: 0.05 }); k.rod([-L + 0.1, 0.2, z + 0.1], [L - 0.1, 0.2, z + 0.1], 0.022, BRASS, 10); for (let q = 0; q < 9; q++) k.rod([-L + 0.3 + q * 1.42, 0.2, z - 0.08], [-L + 0.3 + q * 1.42, 0.2, z + 0.1], 0.012, BRASSY, 6);
    for (const x of [-4.9, -2.45, 0, 2.45, 4.9]) { // small lamps on it, brass, like mushrooms
      k.turn(x, z - 0.42, 1.08, [[0.07, 0], [0.066, 0.012], [0.012, 0.022], [0.01, 0.24]], 18, BRASSY); k.turn(x, z - 0.42, 1.3, [[0.115, 0], [0.108, 0.035], [0.075, 0.07], [0.02, 0.088], [0, 0.09]], 22, BRASSY); k.turn(x, z - 0.42, 1.3, [[0.108, 0.002], [0, 0.006]], 18, glow([1, 0.6, 0.28], 2.6)); k.lamp({ p: [x, 1.27, z - 0.42], c: [0.17, 0, 0], r: 0.05, d: [0, -1, 0] }); }
    // what stands about on a bar: glasses, a bucket, taps, a board with limes, cloths
    for (const [x, e] of [[-5.4, 0.2], [-3.3, 0.16], [-3.15, 0.26], [-1.2, 0.2], [0.85, 0.22], [1.0, 0.14], [3.4, 0.2], [4.1, 0.25]]) drink(k, x, 1.08, z - e, k.pick([[0.6, 0.26, 0.03], [0.45, 0.07, 0.02], [0.35, 0.3, 0.2]] as V[]));
    k.turn(-1.75, z - 0.5, 1.08, [[0.055, 0], [0.05, 0.02], [0.03, 0.05], [0.03, 0.32], [0.055, 0.36], [0, 0.39]], 16, BRASS); k.rod([-2.05, 1.42, z - 0.5], [-1.45, 1.42, z - 0.5], 0.024, BRASS, 12); for (const x of [-1.98, -1.83, -1.67, -1.52]) { k.rod([x, 1.42, z - 0.48], [x, 1.385, z - 0.36], 0.011, BRASSY, 8); k.rod([x, 1.42, z - 0.41], [x, 1.58, z - 0.385], 0.011, air(LAC), 8, 0.019); } k.box(-2.1, 1.08, z - 0.44, -1.4, 1.09, z - 0.24, IRON, 'flrt'); for (let q = 0; q < 11; q++) k.box(-2.07 + q * 0.059, 1.09, z - 0.43, -2.03 + q * 0.059, 1.0925, z - 0.25, air(M.steel), 't');
    k.turn(1.55, z - 0.45, 1.08, [[0.09, 0], [0.115, 0.2], [0.121, 0.205], [0.112, 0.2], [0.088, 0.02]], 22, air(M.steel)); for (let q = 0; q < 16; q++) k.put(1.55 + sin(q * 2.4) * 0.07 * sqrt(q / 16), 1.24 + (q % 3) * 0.018, z - 0.45 + cos(q * 2.4) * 0.07 * sqrt(q / 16), q, () => k.soft(-0.015, 0, -0.015, 0.015, 0.028, 0.015, mat(X.ice, 0.5, { g: 1, air: true }), 0.004, 'flrtk'));
    k.soft(2.0, 1.08, z - 0.56, 2.28, 1.1, z - 0.38, air(M.dark), 0.005, 'flrt'); for (const [x, e] of [[2.07, 0.5], [2.12, 0.44], [2.19, 0.49]]) k.ball(x, 1.122, z - e, 0.023, mat(S.flat, [0.13, 0.27, 0.02], { g: 0.5, air: true }), 12); for (let q = 0; q < 8; q++) { const x = -5.75 + (q % 4) * 0.075, Z_ = z - 0.52 + (q >> 2) * 0.075; glassy(k, x, Z_, 1.08, [[0.027, 0], [0.031, 0.12]], 10); }
    for (let q = 0; q < 9; q++) { const x = -5.25 + q * 1.3, Z_ = z + 0.5; k.turn(x, Z_, 0, [[0.21, 0], [0.21, 0.014], [0.035, 0.03], [0.028, 0.72]], 20, BRASS); hoop(k, x, 0.26, Z_, 0.17, 0.01, BRASSY, 20, 5); k.turn(x, Z_, 0.72, [[0.15, 0], [0.185, 0.02], [0.19, 0.055], [0.17, 0.085], [0, 0.092]], 20, HIDE); }
  }));
}

/** the raised side: four tables, each in its own half circle of dark red */
function terrace(k: ClubKit) {
  const { x, y, z0, z1 } = TERRACE, X1 = HALL.x1; k.g = 0;
  k.part_('terrace', () => {
    for (let q = 0; q < 8; q++) { const a = z1 - q * 2, b = a - 2; k.quad([x, y, a], [X1, y, a], [X1, y, b], [x, y, b], mat(X.tiles, 0.012, { g: 1, fine: 0.3 })); } k.quad([x, 0, z1], [x, 0, z0], [x, y, z0], [x, y, z1], { ...LAC, fine: 0.5 }); k.quad([x, 0, z1], [X1, 0, z1], [X1, y, z1], [x, y, z1], { ...LAC, fine: 0.5 }); k.quad([X1, 0, z0], [x, 0, z0], [x, y, z0], [X1, y, z0], { ...LAC, fine: 0.5 }); k.box(x - 0.02, y - 0.03, z0, x + 0.03, y + 0.004, z1, BRASS, 'ltb'); k.rod([x - 0.012, y - 0.045, z0], [x - 0.012, y - 0.045, z1], 0.008, glow(GOLD, 2.1), 5); for (let q = 0; q < 10; q++) k.lamp({ p: [x - 0.1, y - 0.08, z1 - 0.3 - q * 1.6], q: [x - 0.1, y - 0.08, z1 - 1.5 - q * 1.6], c: [0.05, 0.05, 0.05], r: 0.05 });
    for (let q = 0; q < 2; q++) { const w = 0.34 * (2 - q); k.box(x - w, 0, -14.1, x, 0.18 * (q + 1), -12.3, { ...LAC, fine: 0.4 }, 'flkt'); k.box(x - w - 0.004, 0.18 * (q + 1) - 0.02, -14.1, x - w + 0.03, 0.18 * (q + 1) + 0.003, -12.3, BRASSY, 'lt'); k.rod([x - w - 0.004, 0.18 * (q + 1) - 0.03, -14.05], [x - w - 0.004, 0.18 * (q + 1) - 0.03, -12.35], 0.005, glow(GOLD, 1.8), 4); }
    for (let q = 0; q < 2; q++) { const w = 0.34 * (2 - q); k.box(9.15, 0, z0 - w, 10.95, 0.18 * (q + 1), z0, { ...LAC, fine: 0.4 }, 'lrkt'); k.box(9.15, 0.18 * (q + 1) - 0.02, z0 - w - 0.004, 10.95, 0.18 * (q + 1) + 0.003, z0 - w + 0.03, BRASSY, 'kt'); k.rod([9.2, 0.18 * (q + 1) - 0.03, z0 - w - 0.004], [10.9, 0.18 * (q + 1) - 0.03, z0 - w - 0.004], 0.005, glow(GOLD, 1.8), 4); }
    rail(k, [x + 0.07, y, -14.25], [x + 0.07, y, z0], 0.95, false);
    // the high table to stand at
    { const { x: hx, z: hz, r, y: top } = HIGH; k.turn(hx, hz, y, [[0.24, 0], [0.24, 0.014], [0.04, 0.035], [0.032, 1.0]], 28, BRASS); k.turn(hx, hz, y + 1.0, [[0.03, 0], [r - 0.03, 0.03], [r, 0.045]], 40, IRON); k.turn(hx, hz, top - 0.03, [[r, 0], [r + 0.005, 0.006], [r + 0.005, 0.022], [r, 0.028]], 48, BRASS); k.turn(hx, hz, top, [[r, 0], [0.18, 0], [0, 0]], 48, LAC);
      k.turn(hx + 0.12, hz - 0.13, top, [[0.04, 0], [0.038, 0.01], [0.008, 0.018], [0.008, 0.13]], 16, BRASSY); k.turn(hx + 0.12, hz - 0.13, top + 0.12, [[0.062, 0], [0.045, 0.08]], 20, mat(S.cloth, [1, 0.42, 0.14], { e: 1.2, k: 4, air: true })); k.lamp({ p: [hx + 0.1, top + 0.2, hz - 0.1], c: [0.16, 0, 0], r: 0.08 }); drink(k, hx - 0.14, top, hz + 0.1, [0.6, 0.26, 0.03]); drink(k, hx + 0.17, top, hz + 0.12, [0.45, 0.07, 0.02]); }
  });
  TABLES.forEach(([tx, tz], q) => k.part_(q === 1 ? 'yours' : `table${q}`, () => {
    const a0 = -PI / 2 + 0.8, a1 = (PI * 3) / 2 - 0.8, o = { from: a0, to: a1 }, seat = q === 1 ? HIDE : { ...HIDE, c: [0.06, 0.009, 0.011] as V };
    k.turn(tx, tz, y, [[1.16, 0], [1.16, 0.09], [0.62, 0.09], [0.62, 0]], 40, IRON, o); k.turn(tx, tz, y, [[1.16, 0.09], [1.18, 0.42], [0.87, 0.452], [0.67, 0.45], [0.62, 0.438], [0.59, 0.41], [0.575, 0.36], [0.58, 0.24], [0.6, 0.1]], 52, seat, o); hoop(k, tx, y + 0.095, tz, 0.605, 0.006, glow(GOLD, 1.7), 48, 4, a0, a1); for (let j = 0; j < 8; j++) { const a = a0 + ((a1 - a0) * (j + 0.5)) / 8; k.lamp({ p: [tx + sin(a) * 0.54, y + 0.07, tz + cos(a) * 0.54], c: [0.045, 0, 0], r: 0.04 }); }
    const m = 25; for (let j = 0; j < m; j++) { const a = a0 + ((a1 - a0) * (j + 0.5)) / m, X_ = tx + sin(a) * 1.09, Z_ = tz + cos(a) * 1.09; k.put(X_, y, Z_, a + PI, () => k.turn(0, 0, 0.4, [[0.09, 0], [0.101, 0.05], [0.104, 0.12], [0.104, 0.44], [0.095, 0.5], [0.07, 0.53]], 11, seat, { from: -1.75, to: 1.75 })); } k.turn(tx, tz, y, [[1.21, 0], [1.21, 0.92], [1.15, 0.98], [1.09, 0.96]], 48, LAC, o);
    /* a soft roll along the top of it, stitched every so often, and a seam round the seat */ { const roll: V[] = []; for (let j = 0; j <= 56; j++) { const a = a0 + ((a1 - a0) * j) / 56; roll.push([tx + sin(a) * 1.075, y + 0.955, tz + cos(a) * 1.075]); } k.wire(roll, 0.068, seat, 12); for (const e of [roll[0], roll[roll.length - 1]]) k.ball(e[0], e[1], e[2], 0.0675, seat, 12); hoop(k, tx, y + 0.446, tz, 0.63, 0.003, air(DULL), 48, 4, a0, a1); } hoop(k, tx, y + 0.985, tz, 1.15, 0.006, BRASSY, 48, 4, a0, a1);
    roundTable(k, tx, tz, y, q === 1 ? 0 : q === 2 ? 2 : 1);
  }));
  // and on the floor of the hall: low round chairs, four to a table
  ROUND.forEach(([tx, tz, turn, taken], q) => k.part_(`round${q}`, () => { for (let j = 0; j < 4; j++) { const a = turn + (j * PI) / 2, out = taken.includes(j) ? 0 : 0.05; chair(k, tx + sin(a) * (CHAIR.d + out), tz + cos(a) * (CHAIR.d + out), 0, a + PI + (taken.includes(j) ? 0 : 0.25 * sin(q * 5 + j * 2)), (q + j) % 3 ? HIDEK : { ...HIDE, c: [0.055, 0.008, 0.01] }); } roundTable(k, tx, tz, 0, q ? 1 : 2); if (q) { /* a slim light on the wall behind */ const back = tz < -20, wz = back ? HALL.z0 : HALL.z1, out = back ? 1 : -1; for (const dx of q === 5 ? [] : [-0.55, 0.55]) { k.put(tx + dx, 1.72, wz, back ? 0 : PI, () => { k.soft(-0.035, -0.24, 0, 0.035, 0.24, 0.022, BRASS, 0.006, 'flrtb'); k.rod([0, -0.2, 0.034], [0, 0.2, 0.034], 0.007, glow([1, 0.55, 0.24], 1.5), 6); }); k.lamp({ p: [tx + dx, 1.6, wz + out * 0.16], q: [tx + dx, 1.9, wz + out * 0.16], c: [0.2, 0, 0], r: 0.12 }); } } }));
}
/** a round table for four: black top, brass edge, brass foot. `on`: 0 bare, 1 a lamp and a few drinks, 2 one of the barrels */
function roundTable(k: ClubKit, tx: number, tz: number, y: number, on: number) {
  const { r, y: h } = TOP; k.turn(tx, tz, y, [[0.26, 0], [0.26, 0.012], [0.1, 0.03], [0.036, 0.06], [0.032, h - 0.06]], 24, BRASS); k.turn(tx, tz, y + h - 0.07, [[0.036, 0], [r - 0.05, 0.03], [r - 0.004, 0.042]], 40, IRON); k.turn(tx, tz, y + h - 0.028, [[r - 0.004, 0], [r + 0.003, 0.006], [r + 0.003, 0.02], [r - 0.004, 0.028]], 48, BRASS); k.turn(tx, tz, y + h, [[r - 0.004, 0], [r * 0.6, 0], [0.12, 0], [0, 0]], 48, LAC); if (!on) return;
  const t = y + h, a0 = tx * 3 + tz, lamp = on === 1 ? [0, 0] : [sin(a0 + 2.6) * 0.33, cos(a0 + 2.6) * 0.33]; { const x = tx + lamp[0], z = tz + lamp[1], s = on === 1 ? 1 : 0.8; k.turn(x, z, t, [[0.045 * s, 0], [0.043 * s, 0.01], [0.008, 0.018], [0.008, 0.14 * s]], 14, BRASSY); k.turn(x, z, t + 0.13 * s, [[0.068 * s, 0], [0.05 * s, 0.085 * s]], 18, mat(S.cloth, [1, 0.42, 0.14], { e: 1.2, k: 4, air: true })); k.lamp({ p: [x, t + 0.17, z], c: [0.5, 0, 0], r: 0.1 }); }
  if (on === 1) for (let j = 0; j < 4; j++) { if (k.r() < 0.2) continue; const a = j * 1.57 + a0; drink(k, tx + sin(a) * 0.28, t, tz + cos(a) * 0.28, k.pick([[0.6, 0.26, 0.03], [0.45, 0.07, 0.02], [0.3, 0.24, 0.16]] as V[])); }
  else for (let j = 0; j < 3; j++) { const a = a0 + j * 1.5 - 0.4; beerGlass(k, tx + sin(a) * 0.33, t, tz + cos(a) * 0.33, 0.3 + 0.25 * j); }
}
/** a low round chair to sink into: one soft drum, and an arm that goes round behind you in one sweep. It faces `turn` */
function chair(k: ClubKit, x: number, z: number, y: number, turn: number, m: Mat) { k.put(x, y, z, turn, () => {
  k.turn(0, 0, 0, [[0.27, 0], [0.27, 0.05]], 18, BRASS); k.turn(0, 0.02, 0.05, [[0.29, 0], [0.315, 0.05], [0.32, 0.26], [0.3, 0.335], [0.24, 0.36], [0, 0.365]], 22, m); const o = { from: PI - 2.0, to: PI + 2.0 }, n = 20, inner = 0.275, outer = 0.385; // the arm: lower in front, higher behind
  const P_ = (g: number, u: number): V => { const a = PI - 2 + (g / n) * 4, back = 0.5 - 0.5 * cos(((g / n) * 2 - 0) * PI), top = 0.52 + 0.2 * back ** 0.7, e = u * PI, r = (inner + outer) / 2 + ((outer - inner) / 2) * (u < 0 ? -1 : u > 1 ? 1 : -cos(e)), h = u < 0 ? 0.33 : u > 1 ? 0.06 : top - 0.055 + 0.055 * sin(e); return [sin(a) * r, h, cos(a) * r]; }, N_ = (g: number, u: number): V => { const a = PI - 2 + (g / n) * 4, e = min(1, max(0, u)) * PI, c = -cos(e), q = sin(e); return [sin(a) * c, q, cos(a) * c]; };
  const U = [-0.1, 0, 0.2, 0.4, 0.6, 0.8, 1, 1.1]; for (let g = 0; g < n; g++) for (let j = 0; j + 1 < U.length; j++) k.quad(P_(g + 1, U[j]), P_(g, U[j]), P_(g, U[j + 1]), P_(g + 1, U[j + 1]), m, { n: [N_(g + 1, U[j]), N_(g, U[j]), N_(g, U[j + 1]), N_(g + 1, U[j + 1])] }); for (const g of [0, n]) k.ball(P_(g, 0.5)[0], P_(g, 0.5)[1] - 0.055, P_(g, 0.5)[2], 0.056, m, 9); void o; }); }
/** a beer glass, thick at the foot, `full` 0..1 */
function beerGlass(k: ClubKit, x: number, y: number, z: number, full: number) { const H = 0.148, r0 = 0.027, r1 = 0.0332, at = (h: number) => r0 + (r1 - r0) * (h / H), /* the size a hand is made to close on: people/things.ts beer() */ empty = full < 0, lv = 0.022 + (H - 0.04) * full; k.turn(x, z, y, [[0, 0.001], [r0 - 0.001, 0.001], [r0, 0.018], [0, 0.02]], 18, mat(X.heel, 0.5, { g: 1, air: true })); if (!empty) k.turn(x, z, y, [[at(0.02) - 0.003, 0.021], [at(0.06) - 0.003, 0.02 + (lv - 0.02) * 0.5], [at(lv) - 0.003, lv]], 18, mat(X.beer, [1, 0.5, 0.06], { g: 0.7, e: 0.42, air: true })); if (!empty) k.turn(x, z, y, [[at(lv) - 0.003, lv], [at(lv + 0.016) - 0.002, lv + 0.016], [0, lv + 0.02]], 18, mat(X.foam, [0.9, 0.78, 0.55], { e: 0.3, air: true })); glassy(k, x, z, y, [[r0, 0], [at(0.05), 0.05], [r1, H], [r1 - 0.002, H]], 18); }

/** the handle of a tap, standing up from its middle: a brass stem and a dark grip, as thick as a hand likes to close round */
function lever(k: ClubKit, f: number, s: number) { k.rod([0, 0.014 * s, f + 0.058 * s], [0, 0.036 * s, f + 0.056 * s], 0.0065 * s, BRASS, 10); k.turn(0, f + 0.054 * s, 0.034 * s, [[0.009 * s, 0], [0.0125 * s, 0.006 * s], [0.0158 * s, 0.035 * s], [0.016 * s, 0.062 * s], [0.0155 * s, 0.08 * s], [0.01 * s, 0.09 * s], [0, 0.092 * s]], 18, mat(X.oak, [0.022, 0.01, 0.006], { g: 0.9 })); }
/** where that handle turns, on your barrel, and how far down the beer falls into the glass under it */
export const TAP = (() => { const d = belly(0.13) + 0.056, a = TOWER.tap, y = TOWER.y + TOWER.foot + TOWER.tall * 0.13; return { foot: [TOWER.x + Math.sin(a) * d, y + 0.02, TOWER.z + Math.cos(a) * d] as V, out: a, spout: [TOWER.x + Math.sin(a) * (d + 0.04), y - 0.057, TOWER.z + Math.cos(a) * (d + 0.04)] as V, /** how far the handle tips, rad: people/acts.ts TIPS */ tips: 0.61, /** as far down as the wall of a tilted glass under it; the beer hides the rest */ glass: TOWER.y + 0.1 }; })();
/** 1,800 baht: a barrel on its head, with a tap. Oak below with brass round it, clear above, so that you can watch it go down */
function barrel(k: ClubKit, x: number, z: number, y: number, s: number) {
  const { foot, tall, wood, tap } = TOWER, R = (u: number) => belly(u) * s, Y = (u: number) => y + (foot + tall * u) * s, ring = (u: number, h: number, thick = 0.004) => k.turn(x, z, Y(u) - h / 2, [[R(u), 0], [R(u) + thick * s, 0.002], [R(u) + thick * s, h - 0.002], [R(u), h]], s < 1 ? 22 : 40, BRASS), prof = (u0: number, u1: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, q) => { const u = u0 + ((u1 - u0) * q) / n; return [R(u), (foot + tall * u) * s]; });
  // what it stands on: a brass ring on three feet
  k.turn(x, z, y + (foot - 0.014) * s, [[0.085 * s, 0], [0.118 * s, 0], [0.122 * s, 0.007 * s], [0.118 * s, 0.014 * s], [0.085 * s, 0.014 * s]], s < 1 ? 20 : 36, BRASS); for (let q = 0; q < 3; q++) { const a = tap + PI / 3 + (q * TAU) / 3, p = (d: number, h: number): V => [x + sin(a) * d * s, y + h * s, z + cos(a) * d * s]; k.wire([p(0.108, foot - 0.01), p(0.124, 0.11), p(0.134, 0.08), p(0.14, 0.05), p(0.146, 0.03), p(0.152, 0.01)], 0.0085 * s, BRASS, 10); if (s === 1) for (const [d, h] of [[0.124, 0.11], [0.134, 0.08], [0.14, 0.05], [0.146, 0.03]]) k.ball(...p(d, h), 0.0085 * s, BRASS, 8); k.turn(x + sin(a) * 0.154 * s, z + cos(a) * 0.154 * s, y, [[0.021 * s, 0], [0.021 * s, 0.008 * s], [0.01 * s, 0.017 * s], [0, 0.018 * s]], 14, BRASS); }
  k.turn(x, z, y, prof(0, wood, s < 1 ? 4 : 7), s < 1 ? 30 : 48, mat(X.oak, [0.085, 0.036, 0.014], { g: 0.6 }), { uv: [0, 0, 24, 1] }); k.turn(x, z, Y(0), [[R(0), 0], [0, 0]].map(([a, b]): [number, number] => [a, b]), 32, IRON); ring(0.05, 0.018 * s); ring(0.2, 0.014 * s); ring(wood, 0.02 * s, 0.0055); for (let q = 0; q < 10; q++) { const a = (q / 10) * TAU + 0.2; k.ball(x + sin(a) * (R(wood) + 0.006 * s), Y(wood), z + cos(a) * (R(wood) + 0.006 * s), 0.0032 * s, BRASSY, 6); }
  k.turn(x, z, y, prof(wood + 0.012, 0.975, s < 1 ? 9 : 16), s < 1 ? 36 : 64, mat(X.brew, [1, 0.5, 0.06], { g: 1, e: 1, air: true })); ring(0.978, 0.016 * s, 0.005);
  // the lid, and the knob on it
  k.turn(x, z, Y(0.985), [[R(0.985) + 0.006 * s, 0], [R(0.985) + 0.008 * s, 0.007 * s], [R(0.985) - 0.01 * s, 0.016 * s], [0.05 * s, 0.024 * s], [0.016 * s, 0.027 * s], [0.009 * s, 0.032 * s], [0.009 * s, 0.038 * s]], s < 1 ? 22 : 40, BRASS); k.ball(x, Y(0.985) + 0.05 * s, z, 0.0155 * s, BRASS, 16);
  // the tap: a collar in the wood, a body, a spout that turns down, a dark handle
  k.put(x, Y(0.13), z, tap, () => { const f = R(0.13), S_ = s; k.rod([0, 0, f - 0.006], [0, 0, f + 0.012 * S_], 0.026 * S_, BRASS, 20, 0.02 * S_); k.rod([0, 0, f + 0.01 * S_], [0, 0, f + 0.07 * S_], 0.0125 * S_, BRASS, 16); k.ball(0, 0, f + 0.058 * S_, 0.0195 * S_, BRASS, 16); k.wire([[0, 0, f + 0.066 * S_], [0, -0.004 * S_, f + 0.083 * S_], [0, -0.016 * S_, f + 0.093 * S_], [0, -0.034 * S_, f + 0.096 * S_]], 0.0098 * S_, BRASS, 14); k.turn(0, f + 0.096 * S_, -0.046 * S_, [[0.0085 * S_, 0], [0.0115 * S_, 0.003 * S_], [0.0112 * S_, 0.016 * S_]], 14, BRASS); if (S_ < 1) lever(k, f, S_); });
  { const d = (R(0.13) + 0.096 * s), tx = x + sin(tap) * d, tz = z + cos(tap) * d; k.turn(tx, tz, y, [[0.056 * s, 0], [0.058 * s, 0.008 * s], [0.053 * s, 0.009 * s], [0.052 * s, 0.005 * s], [0, 0.005 * s]], 28, IRON); k.turn(tx, tz, y, [[0.05 * s, 0.0062 * s], [0.03 * s, 0.0062 * s], [0, 0.0062 * s]], 24, IRON); k.turn(tx, tz, y, [[0.0535 * s, 0.0085 * s], [0.0555 * s, 0.0105 * s], [0.058 * s, 0.0085 * s]], 28, BRASS); }
  for (let q = 0; q < 3; q++) k.lamp({ p: [x + sin(q * 2.09 + 1) * 0.21 * s, y + (0.24 + q * 0.12) * s, z + cos(q * 2.09 + 1) * 0.21 * s], c: [0.2 * s, 0, 0], r: 0.05 });
}
/** the beers that stand on your table: his and hers are parts of their own, gone while they hold them */
const GLASS = ([[1.95, 0.33, 0.7, 'beerK'], [2.55, 0.34, 0.45, 'beerJ'], [-0.1, 0.33, 0.95]] as [number, number, number, string?][]).map(([a, d, full, part]) => ({ x: TOWER.x + sin(a) * d, z: TOWER.z + cos(a) * d, full, part })); export const BEERS = { kaew: GLASS[0], jonas: GLASS[1] };
/** where a glass of theirs is: true and it is left out, or its middle from the middle of the table's top, metres, then the way it is tilted: an axis and how far, rad */ export type Held = boolean | ArrayLike<number>;
function tower(k: ClubKit) {
  k.g = 0; k.part_('tower', () => { const { x, z, y } = TOWER; barrel(k, x, z, y, 1); for (const q of GLASS) { k.turn(q.x, q.z, y, [[0.05, 0], [0.05, 0.003], [0, 0.003]], 22, mat(S.flat, [0.08, 0.01, 0.01], { air: true })); if (!q.part) beerGlass(k, q.x, y + 0.0032, q.z, q.full); } });
  for (const q of GLASS) if (q.part) k.part_(q.part, () => beerGlass(k, q.x, TOWER.y + 0.0032, q.z, -1)); // only the glass: what is in it goes up and down and stays level, so it is drawn with whoever's it is (people/things.ts). On a night without the two of them it stands there empty
  k.part_('handle', () => k.put(TOWER.x, TOWER.y + TOWER.foot + TOWER.tall * 0.13, TOWER.z, TOWER.tap, () => lever(k, belly(0.13), 1)));
  k.part_('drip', () => k.turn(TAP.spout[0], TAP.spout[2], TAP.spout[1] + 0.0005, [[0, 0], [0.0030, 0.0020], [0.0034, 0.0042], [0.0016, 0.0085], [0, 0.0100]], 12, mat(X.beer, [1, 0.5, 0.06], { g: 1, e: 0.42, air: true }))); // one drop: club.gl.ts lets two or three go when the tap is shut, and then it is dry
  k.part_('pour', () => { const { spout, glass } = TAP; const h = spout[1] - glass, run = mat(X.beer, [1, 0.5, 0.06], { g: 1, e: 0.8, air: true }), a = TAP.out, lean = 0.62, long = 0.075;
    // it fills the mouth of the spout, draws in as it falls and speeds up, meets the wall of the slanted glass and runs down it in a broad thin sheet until the beer has it
    k.turn(spout[0], spout[2], glass, [[0.0027, -0.002], [0.0029, h * 0.3], [0.0035, h * 0.7], [0.0052, h], [0.0074, h + 0.008], [0.0082, h + 0.0135]], 14, run);
    const at = (q: number, side: number): V => [spout[0] + Math.sin(a) * Math.sin(lean) * q + Math.cos(a) * side, glass - Math.cos(lean) * q, spout[2] + Math.cos(a) * Math.sin(lean) * q - Math.sin(a) * side]; for (const [side, r0, r1] of [[0, 0.0034, 0.0022], [0.0032, 0.0022, 0.0016], [-0.0032, 0.0022, 0.0016]]) k.rod(at(-0.001, side * 0.4), at(long, side * 1.8), r0, run, 8, r1); });
  k.part_('barrels', () => { for (const [x, z, y, s] of BREWS.slice(1)) barrel(k, x, z, y, s); });
}

/** the decks, and the two walls of sound either side */
function decks(k: ClubKit) {
  const z0 = HALL.z0; k.g = 0; k.part_('decks', () => {
    k.soft(-3.0, 0, -30.2, 3.0, 0.42, -27.55, { ...LAC, fine: 0.4 }, 0.01, 'flrtk'); k.rod([-2.98, 0.37, -27.535], [2.98, 0.37, -27.535], 0.008, glow(GOLD, 2.2), 5); for (let q = 0; q < 4; q++) k.lamp({ p: [-2.8 + q * 1.45, 0.3, -27.42], q: [-1.6 + q * 1.45, 0.3, -27.42], c: [0.05, 0, 0], r: 0.05 });
    k.put(0, 0.42, -28.4, 0, () => { // one long block, open lines cut across the front of it
      k.soft(-1.75, 0, -0.42, 1.75, 0.9, 0.36, { ...LAC, fine: 0.3 }, 0.016, 'flrtk'); for (let q = 0; q < 8; q++) { const y = 0.1 + q * 0.092, w = 1.6 - 0.0 * q; k.box(-w, y, 0.36, w, y + 0.05, 0.372, mat(X.lacquer, 0.025, { g: 0.6 }), 'ftb'); } k.rod([-1.6, 0.865, 0.375], [1.6, 0.865, 0.375], 0.0055, glow(GOLD, 1.7), 5); k.lamp({ p: [-1.5, 0.83, 0.45], q: [1.5, 0.83, 0.45], c: [0.14, 0, 0], r: 0.06 });
      const t = 0.9; for (const s of [-1, 1]) { k.soft(s * 0.62 - 0.24, t, -0.26, s * 0.62 + 0.24, t + 0.07, 0.14, air(IRON), 0.008, 'flrtk'); k.turn(s * 0.62 - 0.03, -0.05, t + 0.07, [[0.158, 0], [0.158, 0.014], [0.15, 0.018], [0.02, 0.018], [0, 0.018]], 36, mat(S.steel, 0.12, { g: 0.7, k: 2, air: true })); hoop(k, s * 0.62 - 0.03, t + 0.0885, -0.05, 0.152, 0.0016, BRASSY, 40, 4); k.turn(s * 0.62 + 0.17, -0.19, t + 0.07, [[0.028, 0], [0.026, 0.03], [0, 0.031]], 16, BRASSY); k.wire([[s * 0.62 + 0.17, t + 0.105, -0.19], [s * 0.62 + 0.16, t + 0.106, -0.05], [s * 0.62 + 0.08, t + 0.1, 0.04]], 0.004, air(M.steel), 6); }
      k.soft(-0.2, t, -0.3, 0.2, t + 0.1, 0.16, air(IRON), 0.008, 'flrtk'); for (let c = 0; c < 4; c++) { const x = -0.135 + c * 0.09; for (let q = 0; q < 4; q++) k.turn(x, -0.24 + q * 0.055, t + 0.1, [[0.013, 0], [0.011, 0.018], [0, 0.019]], 10, q ? air(DULL) : BRASSY); k.box(x - 0.002, t + 0.1, -0.02, x + 0.002, t + 0.1012, 0.12, air(DULL), 't'); k.soft(x - 0.012, t + 0.1, 0.02 + 0.02 * c, x + 0.012, t + 0.116, 0.042 + 0.02 * c, air(M.steel), 0.003); k.ball(x + 0.03, t + 0.102, -0.03, 0.0032, glow(c % 2 ? RED : GOLD, 3), 6); }
      k.wire([[-1.1, t + 0.005, -0.1], [-1.05, t + 0.15, -0.1], [-0.98, t + 0.19, -0.1], [-0.9, t + 0.15, -0.1], [-0.86, t + 0.005, -0.1]], 0.009, air(DULL), 6); for (const s of [-1.1, -0.86]) k.turn(s, -0.1, t, [[0.045, 0], [0.045, 0.03], [0, 0.034]], 16, HIDEK); for (const s of [-1, 1]) k.sag([s * 0.62, t + 0.02, -0.28], [s * 0.1, t + 0.02, -0.32], 0.06, 0.005, air(DULL), 6); drink(k, 1.2, t, 0.02, [0.3, 0.24, 0.16]);
      k.turn(1.52, -0.05, t, [[0.045, 0], [0.04, 0.01], [0.007, 0.018], [0.006, 0.3]], 14, BRASSY); k.rod([1.52, t + 0.3, -0.05], [1.32, t + 0.36, 0.0], 0.005, BRASSY, 7); k.turn(1.3, 0.0, t + 0.33, [[0.05, 0], [0.02, 0.04], [0, 0.045]], 16, BRASSY); k.turn(1.3, 0.0, t + 0.329, [[0.044, 0.002], [0, 0.004]], 12, glow([1, 0.6, 0.28], 2)); k.lamp({ p: [1.2, t + 0.3, 0.0], c: [0.34, 0, 0], r: 0.05, d: [-0.3, -1, 0] }); });
    // behind them nothing: one black wall, a little proud of the rest, plain on purpose. The owner's own sign goes here
    k.box(-4.1, 0.6, z0, 4.1, 7.4, z0 + 0.22, { ...mat(X.wall, 0.012, { g: 0.2 }), fine: 0.7 }, 'flrtb'); k.lamp({ p: [-3.6, 0.8, z0 + 0.5], q: [3.6, 0.8, z0 + 0.5], c: [0.05, 0, 0], r: 0.2 });
  });
  k.part_('sound', () => { for (const s of [-1, 1]) k.put(s * 5.15, 0, -29.7, -s * 0.24, () => {
    const box = (y0: number, y1: number, w: number, d: number) => { k.soft(-w / 2, y0 + 0.008, -d / 2, w / 2, y1 - 0.008, d / 2, mat(X.wall, 0.022, { g: 0.3 }), 0.018, 'flrtk'); for (const a of [-1, 1]) for (const b of [y0 + 0.06, y1 - 0.06]) { k.soft(a * (w / 2 - 0.035) - 0.03, b - 0.045, d / 2 - 0.002, a * (w / 2 - 0.035) + 0.03, b + 0.045, d / 2 + 0.01, air(IRON), 0.004); screw(k, a * (w / 2 - 0.035), b + 0.025, d / 2 + 0.01, 0.007); screw(k, a * (w / 2 - 0.035), b - 0.025, d / 2 + 0.01, 0.007); } };
    /** the mouth of a horn, set in the front of a box */ const horn = (x: number, y: number, z: number, R: number, deep: number) => { const p: [number, number][] = []; for (let q = 0; q <= 5; q++) { const t = q / 5; p.push([R * (0.12 + 0.88 * (1 - t) ** 1.9), t]); } const n = 24; for (let j = 0; j < 5; j++) for (let q = 0; q < n; q++) { const a = (q / n) * TAU, b = ((q + 1) / n) * TAU, P_ = (g: number, [r, t]: [number, number]): V => [x + cos(g) * r, y + sin(g) * r, z + 0.012 - t * deep * 0.05], N_ = (g: number): V => [-cos(g) * (0.9 - 0.7 * (1 - j / 5)), -sin(g) * (0.9 - 0.7 * (1 - j / 5)), 0.3 + 0.6 * (1 - j / 5)]; k.quad(P_(a, p[j]), P_(b, p[j]), P_(b, p[j + 1]), P_(a, p[j + 1]), mat(X.lacquer, 0.02 * (1 - j / 9), { g: 0.8, air: true }), { n: [N_(a), N_(b), N_(b), N_(a)] }); } const l: V[] = []; for (let q = 0; q <= 36; q++) { const a = (q / 36) * TAU; l.push([x + cos(a) * R, y + sin(a) * R, z + 0.014]); } k.wire(l, 0.008, BRASSY, 4); k.ball(x, y, z + 0.0, R * 0.12, BRASSY, 14); };
    box(0, 0.95, 1.9, 1.1); box(0.95, 1.9, 1.9, 1.1); for (const y of [0.475, 1.425]) for (const x of [-0.46, 0.46]) { horn(x, y, 0.55, 0.36, 1); } box(1.9, 2.95, 1.7, 0.95); horn(0, 2.425, 0.475, 0.46, 1); box(2.95, 3.55, 1.3, 0.75); for (const x of [-0.36, 0, 0.36]) horn(x, 3.25, 0.375, 0.155, 1); for (let q = 0; q < 3; q++) k.sag([0.7, 0.3 + q * 0.95, -0.56], [0.75, 0.05, -0.7], 0.1, 0.012, air(DULL), 6); }); });
}

/** a few cables and boxes where cables and boxes would be, and the lamps that nobody notices */
function between(k: ClubKit) {
  k.g = 1; for (const s of [-1, 1]) { k.lamp({ p: [s * 7.6, 0.4, HALL.z0 + 0.5], q: [s * 11.8, 0.4, HALL.z0 + 0.5], c: [1.1, 0, 0], r: 0.5 }); k.lamp({ p: [s * 5.2, 0.3, HALL.z0 + 0.3], c: [0.9, 0, 0], r: 0.4 }); }
  for (const x of [-10.6, -5.4, 5.4, 10.6]) k.lamp({ p: [x, 2.9, HALL.z1 - 0.5], c: [0.32, 0, 0], r: 0.4 }); k.lamp({ p: [0, 1.4, -8.6], c: [1.1, 0, 0], r: 0.5, d: [0, 0, -1] });
  k.part_('red', () => { for (const s of [-1, 1]) { k.rod([s * 7.5, 0.06, HALL.z0 + 0.3], [s * 12.2, 0.06, HALL.z0 + 0.3], 0.012, glow(RED, 2.6), 5); k.box(s < 0 ? -12.3 : 7.4, 0, HALL.z0 + 0.32, s < 0 ? -7.4 : 12.3, 0.14, HALL.z0 + 0.36, IRON, 'flrt'); } for (const s of [-1, 1]) { k.wire([[s * 6.2, 0.012, -29], [s * 5.4, 0.012, -28.2], [s * 4.2, 0.012, -28.0], [s * 3.1, 0.012, -28.3]], 0.011, air(DULL), 5); k.wire([[s * 6.2, 0.012, -29.1], [s * 5.3, 0.012, -28.35], [s * 4.1, 0.012, -28.12], [s * 3.1, 0.012, -28.45]], 0.011, air(DULL), 5); } });
  // the ring, as light: a few lamps to each quarter
  for (let q = 0; q < 4; q++) { k.g = 3 + q; for (const e of [0.18, 0.5, 0.82]) { const a = (q + e) * (PI / 2), r = 4.05; k.lamp({ p: [PIT.x + sin(a) * r, 4.6, PIT.z + cos(a) * r], c: [6.2, 0, 0], r: 1.2 }); } }
}

export function clubKit() { const k = new ClubKit(1800); k.amb = [0.004, 0.004, 0.004]; outside(k); passage(k); hall(k); gallery(k); bar(k); terrace(k); tower(k); decks(k); between(k); return k; }

// ---------------------------------------------------------------- its light, worked out once
/** 28 bytes a corner: place and sheet, facing and glow, colour, print, and how much each light gives it with what stands in the way counted */
export interface ClubPart { name: string; box: [number, number, number, number, number, number]; /** first number of it in the list, and how many of its corners belong to things at least 0, 1, 2.. cm across */ from: number; least: number[]; glass0: number; glass: number; /** the drinks of it, drawn by a program of their own */ drink?: boolean }
export interface ClubMesh { v: ArrayBuffer; i: Uint32Array; parts: ClubPart[]; corners: number; ms: number }
export const UNIT = 1700, UVU = 700, MID = -12.25; // whole numbers to a metre, and where the middle is taken along z: 32,767 of them have to reach both ends
const N = 16, CELL = 0.1;
export function bakeClub(k: ClubKit): ClubMesh {
  const t0 = Date.now(), v = k.v, n = v.length / N; let x0 = 9e9, y0 = 9e9, z0 = 9e9, x1 = -9e9, y1 = -9e9, z1 = -9e9; for (let i = 0; i < n; i++) { const x = v[i * N], y = v[i * N + 1], z = v[i * N + 2]; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); z0 = min(z0, z); z1 = max(z1, z); } x0 -= CELL; y0 -= CELL; z0 -= CELL;
  const X_ = ceil((x1 - x0) / CELL) + 2, Y = ceil((y1 - y0) / CELL) + 2, Z = ceil((z1 - z0) / CELL) + 2, G = new Uint8Array(X_ * Y * Z), skip = new Set(['doorL', 'doorR']); // the doors stand open while the light is worked out
  for (const part of k.parts) if (!skip.has(part.name)) for (let t = part.from; t < part.to; t += 3) { const a = k.i[t] * N, b = k.i[t + 1] * N, c = k.i[t + 2] * N; if (v[a + 14] || v[a + 13] > 0.35) continue; const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], m = ceil(max(hypot(ux, uy, uz), hypot(wx, wy, wz), hypot(ux - wx, uy - wy, uz - wz)) / (CELL * 0.7)); for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) { const s = m ? p / m : 0, r = m ? q / m : 0; G[(floor((v[a + 2] + uz * s + wz * r - z0) / CELL) * Y + floor((v[a + 1] + uy * s + wy * r - y0) / CELL)) * X_ + floor((v[a] + ux * s + wx * r - x0) / CELL)] = 1; } }
  const hit = (px: number, py: number, pz: number, dx: number, dy: number, dz: number, far: number) => { let s = CELL * 1.6; while (s < far) { const gx = floor((px + dx * s - x0) / CELL), gy = floor((py + dy * s - y0) / CELL), gz = floor((pz + dz * s - z0) / CELL); if (gx < 0 || gy < 0 || gz < 0 || gx >= X_ || gy >= Y || gz >= Z) return far; if (G[(gz * Y + gy) * X_ + gx]) return s; s += CELL * (s < 1 ? 0.8 : 1); } return far; };
  const D: V[] = []; for (let q = 0; q < 11; q++) { const h = 1 - ((q + 0.5) / 11) * 0.92, r = sqrt(1 - h * h), g = q * 2.39996; D.push([cos(g) * r, h, sin(g) * r]); }
  const lamps = k.lamps.map((l, i) => ({ ...l, g: k.groups[i], e: max(l.c[0], l.c[1], l.c[2]) })), out = new ArrayBuffer(n * 28), I = new Int16Array(out), B = new Int8Array(out), U = new Uint8Array(out), all = new Float32Array(n * 8), byte = (q: number) => max(0, min(255, Math.round(q * 255))), root = (q: number) => byte(sqrt(max(0, min(1, q)))), seen = new Map<string, number>();
  for (let i = 0; i < n; i++) { const o = i * N, x = v[o], y = v[o + 1], z = v[o + 2], nx = v[o + 3], ny = v[o + 4], nz = v[o + 5], e8 = i * 8; if (v[o + 13] > 0.6) { all[e8 + 7] = 1; continue; }
    const key = `${Math.round(x * 60)},${Math.round(y * 60)},${Math.round(z * 60)},${Math.round(nx * 3)},${Math.round(ny * 3)},${Math.round(nz * 3)}`, had = seen.get(key); if (had !== undefined) { all.copyWithin(e8, had * 8, had * 8 + 8); continue; } seen.set(key, i);
    const ax = abs(nx) > 0.8 ? 0 : 1, tx = ax ? 0 : nz, ty = ax ? -nz : 0, tz = ax ? ny : -nx, tl = hypot(tx, ty, tz) || 1, t: V = [tx / tl, ty / tl, tz / tl], b: V = [ny * t[2] - nz * t[1], nz * t[0] - nx * t[2], nx * t[1] - ny * t[0]], px = x + nx * 0.03, py = y + ny * 0.03, pz = z + nz * 0.03; let ao = 0; for (const d of D) { const far = 1.1; ao += hit(px, py, pz, t[0] * d[0] + nx * d[1] + b[0] * d[2], t[1] * d[0] + ny * d[1] + b[1] * d[2], t[2] * d[0] + nz * d[1] + b[2] * d[2], far) / far; } ao /= D.length; ao = 0.1 + 0.9 * ao * ao; all[e8 + 7] = ao;
    for (const l of lamps) { const steps = l.q ? 2 : 1; for (let q = 0; q < steps; q++) { const s = l.q ? (q + 0.5) / steps : 0, lx = l.p[0] + (l.q ? (l.q[0] - l.p[0]) * s : 0) - x, ly = l.p[1] + (l.q ? (l.q[1] - l.p[1]) * s : 0) - y, lz = l.p[2] + (l.q ? (l.q[2] - l.p[2]) * s : 0) - z, d2 = lx * lx + ly * ly + lz * lz; if (l.e / d2 < 0.0012) continue; const d = sqrt(d2) || 1e-3, c = (nx * lx + ny * ly + nz * lz) / d; if (c < -0.25) continue; let e = max(0, c * 0.86 + 0.14) / (d2 + (l.r ?? 0.35)) / steps; if (l.d) e *= max(0, -(lx * l.d[0] + ly * l.d[1] + lz * l.d[2]) / d) ** 1.6; if (e * l.e < 0.0008) continue; if (hit(px, py, pz, lx / d, ly / d, lz / d, d - 0.15) < d - 0.16) e *= 0.05; all[e8 + l.g] += l.e * e * (0.5 + 0.5 * ao); } } }
  for (const [b, nx, ny] of k.flats) { const w = nx + 1, was = all.slice(b * 8, (b + w * (ny + 1)) * 8); for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) for (let a = 0; a < 8; a++) { let q = 0, t = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X2 = x + i, Y2 = y + j; if (X2 < 0 || Y2 < 0 || X2 > nx || Y2 > ny) continue; const e = (2 - abs(i)) * (2 - abs(j)); q += was[(Y2 * w + X2) * 8 + a] * e; t += e; } all[(b + y * w + x) * 8 + a] = q / t; } }
  const uv = (q: number) => Math.round(max(-46, min(46, q)) * UVU);
  for (let i = 0; i < n; i++) { const o = i * N, h = i * 14, e = i * 28; I[h] = Math.round(v[o] * UNIT); I[h + 1] = Math.round(v[o + 1] * UNIT); I[h + 2] = Math.round((v[o + 2] - MID) * UNIT); I[h + 3] = v[o + 8] | (Math.round(min(1, v[o + 12]) * 15) << 8); B[e + 8] = Math.round(v[o + 3] * 127); B[e + 9] = Math.round(v[o + 4] * 127); B[e + 10] = Math.round(v[o + 5] * 127); B[e + 11] = Math.round(min(1, v[o + 13] / 4) * 127); U[e + 12] = root(v[o + 9]); U[e + 13] = root(v[o + 10]); U[e + 14] = root(v[o + 11]); U[e + 15] = 255; I[h + 8] = uv(v[o + 6]); I[h + 9] = uv(v[o + 7]); for (let a = 0; a < 7; a++) U[e + 20 + a] = root(all[i * 8 + a] / 2); U[e + 27] = byte(all[i * 8 + 7]); }
  // each part by itself, the biggest things first, so what is too small to see from here can be left off the end
  const list = new Uint32Array(k.i.length + k.glass.length); let at = 0; const parts: ClubPart[] = [], size = Float32Array.from(k.of, (s, t) => { const o = k.i[t * 3] * N; return v[o + 8] === S.flat && v[o + 13] >= 1 ? s * 3 : s; }), /* a thin line of light carries much further than a thing of that size */ rank = (t: number) => (size[t] >= 0.4 ? 1e6 - size[t] : size[t]); const isDrink = (t: number) => { const s = v[k.i[t * 3] * N + 8]; return s === X.beer || s === X.brew || s === X.heel; }, firstOf: ClubPart[] = []; for (const p of k.parts) for (const drink of [false, true]) { const T: number[] = []; for (let t = p.from / 3; t < p.to / 3; t++) if (isDrink(t) === drink) T.push(t);  T.sort((a, b) => rank(b) - rank(a)); const from = at, box: ClubPart['box'] = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]; for (const t of T) for (let c = 0; c < 3; c++) list[at++] = k.i[t * 3 + c]; for (const [L, a0, a1] of [[k.i, p.from, p.to], [k.glass, p.glass0, p.glass1]] as const) for (let c = a0; c < a1; c++) { const q = L[c]; for (let a = 0; a < 3; a++) { box[a] = min(box[a], v[q * N + a]); box[a + 3] = max(box[a + 3], v[q * N + a]); } } const least: number[] = []; let m = T.length; for (let c = 0; c <= 30; c++) { while (m > 0 && size[T[m - 1]] < c / 100) m--; least.push(m * 3); } const mine: ClubPart = { name: p.name, box, from, least, glass0: 0, glass: drink ? 0 : p.glass1 - p.glass0, drink }; if (T.length || mine.glass) parts.push(mine); if (!drink) firstOf.push(mine); }
  k.parts.forEach((p, q) => { firstOf[q].glass0 = at; for (let t = p.glass0; t < p.glass1; t++) list[at++] = k.glass[t]; }); return { v: out, i: list, parts, corners: n, ms: Date.now() - t0 };
}
export type { Baked };
