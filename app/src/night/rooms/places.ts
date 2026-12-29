// Somewhere of its own, that is not in the city: the walking street, a club, a room. Each stands on the straight run past
// the end of the last street, where nobody drives, so everything that works on a street (people, their light, the wet
// ground) works there too. Here: what each is made of, how it is lit, and where to stand to look at it.
//
//   const p = place(world, 'street');            open it once
//   p.move.door2 = 0.4;                          slide something: 0 shut, 1 open
//   look(p, 'door2', frame, width / height);     put the eye at one of its named spots, any frame
//   ready(gl.rooms, p)                           true once it is all built (about two seconds the first time)
//   close(gl.rooms, p)                           throw it away again
import type { City } from '../city';
import type { Car, Frame, RideGL, Target } from '../gl';
import type { Guest, Wear } from '../people/folk';
import type { Street, World } from '../world';
import type { Passing, Piece, Rooms } from './draw';
import { PANE } from './cab';
import { ROAD } from './walking';

type V = [number, number, number];
/** where the eye is and what it looks at: x across (right is more), y up, z along (further in is more). fov is up and down, radians. `tall` is used instead on a picture that is higher than it is wide */
export interface Spot { at: V; look: V; fov?: number; tall?: { at?: V; look?: V; fov?: number }; /** it goes along with something that slides: which, and how far along the street */ ride?: { by: string; z: number } }
/** where somebody can be: x, z, which way they face (0 looks along +z), and what they do there */
export interface Mark { x: number; z: number; h: number; sit?: number }
/** what a place that draws itself is given */
export interface OwnDraw { gl: WebGL2RenderingContext; frame: Frame; fb: WebGLFramebuffer; target: Target; refl: Target; vp: Float32Array; eye: V; program: RideGL['program']; sheets: WebGLTexture | null; people(mirror: 1 | -1): void }
export interface Place {
  name: string; on: Street; /** road z of its own z = 0 */ base: number; pieces: Piece[]; /** the colour of the night in it */ haze: V; /** how fast far things go into it */ fog: number; wet: boolean;
  /** soft light in the air: x, y, z, size, r, g, b, and what makes it grow (a name in `move`), or 'steam' for a puff with no bright middle */ glows: (readonly [number, number, number, number, number, number, number, string?])[];
  /** the light on people: z, from the left r g b, from the right r g b; between two it blends */ strip: (readonly [number, number, number, number, number, number, number])[];
  spots: Record<string, Spot>; marks: Record<string, Mark>; /** how far things are open, 0..1 */ move: Record<string, number>; /** street lamps going by outside */ pass?: Passing; /** vehicles that stand or drive in it: x and z in its own space */ cars: Car[]; /** those of them with somebody on */ manned?: Car[]; own?: { draw(o: OwnDraw): void };
}
type Made = Omit<Place, 'on' | 'base' | 'move' | 'name' | 'cars'> & { cars?: Omit<Car, 'on' | 'y' | 'roll' | 'burst' | 'brake'>[]; /** metres past the end of the last street */ past: number; move?: Record<string, number> };

const BED = { spots: { room: { at: [-1.25, 1.5, 0.6], look: [0.7, 0.85, 3.5], fov: 1.05, tall: { fov: 1.3 } }, bag: { at: [-0.55, 1.35, 1.5], look: [-1.35, 0.35, 3.1], fov: 0.9, tall: { fov: 1.1 } }, phone: { at: [1.2, 1.05, 1.25], look: [1.8, 0.48, 1.95], fov: 0.7, tall: { fov: 0.8 } }, bed: { at: [1.35, 0.95, 3.1], look: [-0.9, 1.05, 4.2], fov: 1.0, tall: { fov: 1.2 } } } as Record<string, Spot>, marks: { sitting: { x: 0.15, z: 2.75, h: -1.2, sit: 0.55 }, standing: { x: -0.55, z: 3.4, h: 2.7 } } as Record<string, Mark> };
/** in the cab, from the back seat on the right: x to the right, z the way it drives. Whoever is with you is on `left` */
const SEAT: Record<string, Spot> = { cab: { at: [0.02, 1.2, -0.62], look: [0.1, 1.08, 1], fov: 1.05, tall: { at: [0.02, 1.2, -0.66], look: [0.12, 1.02, 1], fov: 1.3 } }, 'cab-side': { at: [0.4, 1.13, -0.5], look: [-0.9, 0.84, -0.1], fov: 1.0, tall: { at: [0.44, 1.16, -0.5], look: [-0.9, 0.78, -0.16], fov: 1.25 } }, 'cab-hands': { at: [0.36, 1.12, -0.38], look: [-0.12, 0.56, -0.3], fov: 0.85, tall: { fov: 1.0 } } };
const RIDERS: Record<string, Mark> = { /* a mark is where the feet are: they sit about 0.4 behind it */ driver: { x: 0.36, z: 0.78, h: 0, sit: 0.5 }, left: { x: -0.34, z: -0.02, h: 0, sit: 0.58 }, right: { x: 0.34, z: -0.02, h: 0, sit: 0.58 } };
const LAMPS: Passing = { by: 'drive', lamp: [0, ROAD.lamp[1], ROAD.lamp[0] + 0.4], every: 12, c: [3.4, 2.25, 1.25], win: [-PANE.x, PANE.y0, PANE.y1, -PANE.z1, -PANE.z0] };
const GOING: Piece[] = [-1.5, -0.5, 0.5, 1.5].map((q) => ({ key: 'walk.road', z: q * ROAD.long, half: 12, slide: { by: 'drive', z: -1, loop: ROAD.long } }));
const NIGHTAIR = { haze: [0.0042, 0.0046, 0.0062] as V, fog: 0.00025, wet: true };
const MADE: Record<string, () => Made> = {
  street: () => ({
    past: 140, haze: [0.0042, 0.0046, 0.0062], fog: 0.00016, wet: true,
    pieces: [{ key: 'walk.end', z: -21, half: 5 }, { key: 'walk.0', z: -8, half: 8 }, { key: 'walk.gate', z: 0, half: 0.4 }, { key: 'walk.trio', x: -3.7, z: -10.2, half: 1 }, { key: 'walk.1', z: 7 }, { key: 'walk.2', z: 20.5 }, { key: 'walk.3', z: 33.5, half: 9 }, { key: 'walk.doorL', x: -0.575, z: 40.1, half: 0.3, slide: { by: 'door2', x: -1.13 } }, { key: 'walk.doorR', x: 0.575, z: 40.1, half: 0.3, slide: { by: 'door2', x: 1.13 } }, { key: 'walk.side', x: 0, z: 40.44, half: 0.1, slide: { by: 'door2', x: -1.12 } }, { key: 'walk.side', x: 0, z: 40.44, half: 0.1, slide: { by: 'door2', x: 1.12 } }],
    cars: [{ model: 'tuktuk', x: 4.9, z: -9.4, yaw: 2.94, a: [0.02, 0.11, 0.2], b: [0.5, 0.33, 0.06], seed: 0.3 }, { model: 'tuktuk', x: 5.0, z: -13.2, yaw: 2.98, a: [0.18, 0.02, 0.02], b: [0.5, 0.33, 0.06], seed: 0.7 }],
    glows: [[4.5, 6.0, -9.2, 3.4, 0.5, 0.28, 0.12], [-4.5, 6.0, -3.4, 3.2, 0.42, 0.24, 0.1], [5.22, 0.75, -11.0, 0.95, 0.5, 0.42, 0.3], [5.28, 0.75, -14.8, 0.95, 0.5, 0.42, 0.3], [-6.2, 1.6, -2, 4.6, 0.055, 0.032, 0.014], [5.4, 1.7, -2.7, 3.4, 0.05, 0.034, 0.016], [-9, 5.8, -23.7, 3, 0.4, 0.24, 0.1], [9, 5.8, -23.7, 3, 0.4, 0.24, 0.1], [4.6, 4.2, -9.2, 9, 0.022, 0.012, 0.005], [0, 6.6, -0.2, 7, 0.03, 0.013, 0.003], [-2.9, 1.9, 10.4, 3.6, 0.05, 0.026, 0.009], [3.0, 2.2, 10.4, 3.4, 0.02, 0.015, 0.01],
      [-3.2, 2.0, 17.2, 4.2, 0.004, 0.05, 0.026], [3.1, 1.9, 17.2, 4.0, 0.006, 0.022, 0.07], [3.2, 2.2, 23.7, 2.2, 0.02, 0.024, 0.028], [-3.1, 1.9, 30.2, 4.4, 0.06, 0.022, 0.005]],
    strip: [[-24, 0.26, 0.17, 0.1, 0.26, 0.17, 0.1], [-18, 0.22, 0.15, 0.09, 0.3, 0.19, 0.1], [-9, 0.28, 0.22, 0.16, 0.8, 0.5, 0.25], [-2, 0.4, 0.24, 0.11, 0.44, 0.26, 0.12], [3, 0.06, 0.045, 0.035, 0.26, 0.17, 0.1], [9.5, 0.5, 0.3, 0.13, 0.22, 0.17, 0.12], [12.5, 0.56, 0.36, 0.17, 0.2, 0.16, 0.11], [14, 0.03, 0.24, 0.13, 0.04, 0.12, 0.34], [20, 0.03, 0.22, 0.12, 0.05, 0.13, 0.32], [23.5, 0.26, 0.13, 0.05, 0.2, 0.22, 0.24], [30, 0.42, 0.17, 0.05, 0.16, 0.06, 0.03], [35, 0.42, 0.05, 0.025, 0.42, 0.05, 0.025], [39, 0.7, 0.07, 0.03, 0.7, 0.07, 0.03], [42, 0.8, 0.08, 0.04, 0.8, 0.08, 0.04]],
    spots: {
      parking: { at: [-1.9, 1.42, -12.6], look: [-4.6, 0.95, -8.9], fov: 0.95, tall: { fov: 1.05 } },
      tuktuk: { at: [1.0, 1.56, -13.6], look: [4.7, 1.45, -8.4], fov: 1.0, tall: { fov: 1.2 } },
      gate: { at: [0.5, 1.56, -10.5], look: [0, 3.3, 2], fov: 1.0, tall: { fov: 1.2 } },
      street: { at: [-0.3, 1.56, 1.5], look: [0, 1.75, 40], fov: 0.95, tall: { fov: 1.2 } },
      stall: { at: [0.9, 1.5, 8.4], look: [-2.9, 1.25, 10.9], fov: 0.95, tall: { fov: 1.15 } },
      stretch: { at: [-0.4, 1.56, 13.6], look: [0, 2.5, 40], fov: 0.95, tall: { look: [-1.9, 2.5, 40], fov: 1.26 } }, /* turned a little, so the green sign is whole */
      ground: { at: [-0.5, 0.75, 24], look: [0.1, 0.35, 32], fov: 0.9, tall: { fov: 1.1 } },
      door1: { at: [-0.9, 1.56, 21.6], look: [3.5, 1.6, 23.75], fov: 0.95, tall: { fov: 1.15 } },
      ahead: { at: [0.3, 1.56, 26.5], look: [0, 1.9, 40], fov: 0.95, tall: { fov: 1.2 } },
      door2: { at: [0, 1.56, 35], look: [0, 1.7, 40], fov: 0.95, tall: { fov: 1.2 } },
    },
    marks: {
      driver: { x: 3.55, z: -9.9, h: 3.0 }, fruit: { x: 6.25, z: -2.7, h: -Math.PI / 2 }, you3: { x: -2.2, z: -10.6, h: -1.2 }, driver2: { x: 3.7, z: -11.35, h: -0.1 }, /* feet under the table, the stool behind them */ eatA: { x: -2.3, z: 7.93, h: 0, sit: 0.44 }, eatB: { x: -2.3, z: 8.17, h: Math.PI, sit: 0.44 }, eatC: { x: -2.2, z: 13.13, h: 0, sit: 0.44 }, /* by the pot, where the cart does not hide her */ cook: { x: -2.72, z: 12.22, h: 2.98 }, stroll1: { x: 0.9, z: 6.8, h: 0.05 }, stroll2: { x: 0.35, z: 6.9, h: -0.02 },
// clear of the barrels, the tables and the ropes, and of the line you walk along (x 0)
      jade1: { x: -3.1, z: 16.87, h: -0.75 }, jade2: { x: -3.12, z: 17.63, h: -2.39 }, beer1: { x: 2.28, z: 15.62, h: 0.59 }, beer2: { x: 2.95, z: 16.62, h: -2.55 }, beer3: { x: 2.2, z: 18.75, h: 2.23 }, beer4: { x: 2.6, z: 17.7, h: 0.18 },
      doorman1: { x: 2.35, z: 22.35, h: -Math.PI / 2 }, doorman2: { x: -1.95, z: 39.2, h: Math.PI }, /* sitting at the two small tables */ gold1: { x: -2.65, z: 28.33, h: 0, sit: 0.46 }, gold2: { x: -2.7, z: 32.97, h: Math.PI, sit: 0.46 }, pair1: { x: 1.75, z: 28.45, h: -2.27 }, pair2: { x: 1.15, z: 27.9, h: 0.83 }, queue1: { x: 1.9, z: 37.6, h: 0.1 }, queue2: { x: 2.0, z: 36.7, h: -0.1 },
    },
  }),
  room: () => ({ past: 260, haze: [0.003, 0.0032, 0.0036], fog: 0.00003, wet: false, pieces: [{ key: 'bed.night', z: 0, half: 6 }], glows: [[1.9, 0.78, 1.8, 0.9, 0.1, 0.05, 0.02]], strip: [[0, 0.1, 0.07, 0.05, 0.55, 0.32, 0.15], [6, 0.06, 0.1, 0.09, 0.3, 0.2, 0.12]], ...BED }),
  'room-day': () => ({ past: 300, haze: [0.05, 0.048, 0.044], fog: 0.0004, wet: false, pieces: [{ key: 'bed.day', z: 0, half: 6 }], glows: [[-1.1, 1.6, 5.3, 5, 0.26, 0.24, 0.21], [1.1, 1.6, 5.3, 5, 0.26, 0.24, 0.21], [0, 1.5, 5, 9, 0.14, 0.13, 0.115]], strip: [[0, 1, 0.95, 0.86, 1, 0.95, 0.86], [6, 1, 0.97, 0.9, 1, 0.97, 0.9]], ...BED }),
  // move.drive is how far you have driven, in metres: 7 a second is right for a town at night
  cab: () => ({ ...NIGHTAIR, past: 460, pieces: [{ key: 'cab.0', z: 0, half: 1.5, lit: true }, ...GOING], pass: LAMPS, glows: [], strip: [[-6, 0.2, 0.14, 0.09, 0.09, 0.085, 0.09], [6, 0.2, 0.14, 0.09, 0.09, 0.085, 0.09]], spots: SEAT, marks: RIDERS }),
  // the shop that never shuts, seen from the kerb
  'cab-shop': () => ({ ...NIGHTAIR, past: 540, pieces: [{ key: 'cab.0', x: -2.9, z: 3, half: 1.5 }, { key: 'walk.shop', z: 0, half: 12 }, { key: 'walk.road', z: 24, half: 12 }, { key: 'walk.road', z: -24, half: 12 }], glows: [[-5.6, 1.7, 3, 4, 0.05, 0.035, 0.02]], strip: [[-6, 0.2, 0.17, 0.13, 0.05, 0.045, 0.04], [3, 0.6, 0.5, 0.4, 0.06, 0.055, 0.05], [12, 0.2, 0.17, 0.13, 0.05, 0.045, 0.04]], spots: { 'cab-shop': { at: [-2.46, 1.13, 2.62], look: [-6.4, 1.35, 3.25], fov: 0.95, tall: { fov: 1.2 } } }, marks: { you: { x: -5.5, z: 3, h: 1.6 } } }),
  // move.away, 0..1: the club goes from the length of the street to a red line in the back window
  'cab-rear': () => { const s = MADE.street(); return { ...s, past: 620, pieces: [...s.pieces, { key: 'cab.back', z: -9, half: 1.5, slide: { by: 'away', z: -34 } }, { key: 'walk.road', z: -28, half: 12 }, { key: 'walk.road', z: -52, half: 12 }], cars: [], spots: { 'cab-rear': { at: [0.08, 1.16, -9.42], look: [0, 1.28, 0], fov: 0.72, tall: { fov: 0.95 }, ride: { by: 'away', z: -34 } } }, marks: {} }; },
  lift: () => ({ past: 340, haze: [0.0035, 0.003, 0.0028], fog: 0.00003, wet: false, pieces: [{ key: 'lift.0', z: 0, half: 10 }, { key: 'lift.door', x: -0.3, z: 1.72, half: 0.1, slide: { by: 'doors', x: -0.6 } }, { key: 'lift.door', x: 0.3, z: 1.72, half: 0.1, slide: { by: 'doors', x: 0.6 } }], glows: [[0, 2.2, 5.6, 5, 0.07, 0.042, 0.018, 'doors']], strip: [[0, 0.3, 0.19, 0.09, 0.3, 0.19, 0.09], [6, 0.6, 0.38, 0.18, 0.6, 0.38, 0.18]],
    spots: { lift: { at: [-0.22, 1.56, 0.25], look: [0.02, 1.5, 3], fov: 0.95, tall: { fov: 1.2 } } }, marks: { beside: { x: 0.5, z: 0.75, h: -0.3 } }, move: { doors: 1 } }),
  lateshop: () => ({ past: 380, haze: [0.004, 0.0046, 0.0052], fog: 0.0001, wet: true, pieces: [{ key: 'late.0', z: 0, half: 6.5 }], glows: [[0.55, 1.98, 3.45, 2.2, 0.16, 0.1, 0.05], [0, 1.6, 1.4, 5, 0.012, 0.009, 0.006]], strip: [[-6, 0.05, 0.045, 0.035, 0.05, 0.045, 0.035], [-1, 0.16, 0.12, 0.08, 0.16, 0.12, 0.08], [2, 0.42, 0.29, 0.17, 0.42, 0.29, 0.17], [4, 0.62, 0.42, 0.24, 0.62, 0.42, 0.24]],
    spots: { outside: { at: [-1.7, 1.56, -5.2], look: [0.15, 1.45, 1.5], fov: 0.9, tall: { fov: 1.15 } }, lateshop: { at: [-0.35, 1.56, 0.7], look: [0.45, 1.4, 3.6], fov: 1.0, tall: { fov: 1.25 } } }, marks: { shy: { x: 0.55, z: 2.55, h: Math.PI - 0.25 }, behind: { x: 0.75, z: 3.95, h: Math.PI }, chairs: { x: -0.75, z: 1.75, h: -2.2 } } }),
};
/** how far apart the lines of light on the strip are: one texel is two metres */
export function light(p: Place, side: number, from: number, out: Uint8Array) {
  const s = p.strip; for (let i = 0; i < out.length / 4; i++) { const z = (from + i) * 2 - p.base; let k = 0; while (k < s.length - 1 && s[k + 1][0] < z) k++; const a = s[k], b = s[Math.min(k + 1, s.length - 1)], f = b === a ? 0 : Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))); for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.min(255, Math.max(0, Math.round((a[1 + side * 3 + c] + (b[1 + side * 3 + c] - a[1 + side * 3 + c]) * f) * 255))); out[i * 4 + 3] = 255; }
}
/** add one from outside this file: the club makes itself known here */
export const known = (name: string, f: () => Made) => { MADE[name] = f; };
export const PLACES = () => Object.keys(MADE);
export function place(w: World, name: string): Place { const m = MADE[name](), on = w.streets.filter((s) => s.dir > 0).reduce((a, b) => (b.z0 > a.z0 ? b : a)); return { ...m, name, on, base: on.z0 + on.L + m.past, move: { ...m.move }, cars: (m.cars ?? []).map((c) => ({ y: 0, roll: 0, burst: 0, brake: -0.5, ...c, on })) }; }
/** the eye anywhere in it. `turn` leaves the height and place alone and only looks another way */
export function stand(p: Place, at: V, look: V, fov: number, f: Frame) {
  const st = p.on, s = p.base - st.z0 + at[2], a = st.world(at[0], at[1], s), b = st.world(look[0], look[1], p.base - st.z0 + look[2]), dx = b.x - a.x, dz = b.z - a.z, away = st.at(s + 600);
  f.place = p; f.on = st; f.s = s; f.x = at[0]; Object.assign(f.cam, { x: a.x, y: a.y, z: a.z, yaw: Math.atan2(dx, dz), pitch: Math.atan2(b.y - a.y, Math.hypot(dx, dz)), roll: 0, up: at[1] }); f.fov = fov; f.haze = p.haze; f.bike = { x: away.x, z: away.z, yaw: away.yaw, s: s + 600, off: 0 }; // your headlight is nowhere near
  f.speed = 0; f.rush = 0; f.hit = 0; f.rain = 0; f.cars = (p.manned ?? []).map((c) => ({ ...c, z: p.base + c.z })); f.trains = []; f.signals = []; f.words = []; f.gems = []; f.board = undefined; f.cockpit.on = false;
}
export function look(p: Place, spot: string | Spot, f: Frame, aspect: number) { const q = typeof spot === 'string' ? p.spots[spot] : spot, t = aspect < 0.8 ? q.tall : undefined, d = q.ride ? q.ride.z * (p.move[q.ride.by] ?? 0) : 0, go = (v: V): V => [v[0], v[1], v[2] + d]; stand(p, go(t?.at ?? q.at), go(t?.look ?? q.look), t?.fov ?? q.fov ?? 0.95, f); }
export const ready = (r: Rooms, p: Place) => r.ready(p.pieces.map((q) => q.key));
export const close = (r: Rooms, p: Place) => r.drop(p.pieces.map((q) => q.key));
/** a place's own spot as a spot on the road, for people */
export const road = (p: Place, x: number, z: number): [number, number] => [x, p.base + z];
/** somebody of the cast on one of its marks, standing or sitting down */
export function join(folk: RideGL['folk'], p: Place, who: string, mark: string | Mark) { const k = typeof mark === 'string' ? p.marks[mark] : mark, [x, z] = road(p, k.x, k.z), g = folk.invite(who, p.on, x, z, k.h); g.soul.y = 0; g.soul.want.ground = () => 0; if (k.sit) { g.soul.want.sit = 'stool'; g.soul.seat = k.sit; g.soul.sitting = true; } return g; }
/** the front of a real building in the city, for a shot of its door from the street: the hotel is `tower0`, the shop that never shuts is `house2`. `at` and `look` are metres along the street from the door (+ is to the right as you face it), up, and out from the front */
export function front(w: World, things: City['things'], name: string, nth = 0) {
  const all = things[name].filter((t) => t.b[3]), t = all[nth % all.length], [z, side, x] = t.a, on = w.streets.find((s) => s.dir > 0 && z >= s.z0 && z <= s.z0 + s.L)!, spot = ([along, , out]: V): [number, number] => [side * (x - out), z - side * along];
  return { on, side, /** a place in front of it in road space, for people and bikes: x, z */ spot, /** point the frame at it. Bikes, cars and people of the city stay */ look(at: V, to: V, fov: number, f: Frame) { const p = spot(at), q = spot(to), a = on.world(p[0], at[1], p[1] - on.z0), b = on.world(q[0], to[1], q[1] - on.z0), dx = b.x - a.x, dz = b.z - a.z; f.place = undefined; f.on = on; f.s = p[1] - on.z0; f.x = p[0]; Object.assign(f.cam, { x: a.x, y: a.y, z: a.z, yaw: Math.atan2(dx, dz), pitch: Math.atan2(b.y - a.y, Math.hypot(dx, dz)), roll: 0, up: at[1] }); f.fov = fov; } };
}

type Hands = Guest['still']; type Colour = Wear['top'];
/** who is about in a place, where, what they have on, and what their hands do. Dark clothes: nobody is brighter than the signs */
const ABOUT: Record<string, [who: string, mark: string, still: Hands, top?: Colour, legs?: Colour, hold?: 'glass'][]> = {
  street: [['lek', 'driver', 'fold'], ['somchai', 'driver2', 'hip', [0.09, 0.03, 0.025], [0.05, 0.045, 0.03]], ['nok', 'cook', undefined, [0.04, 0.11, 0.11], [0.03, 0.03, 0.035]], ['yaai', 'fruit', 'clasp', [0.16, 0.06, 0.08], [0.05, 0.02, 0.045]], ['fon', 'eatA', undefined, [0.13, 0.12, 0.1], [0.03, 0.05, 0.09]], ['ek', 'eatB', undefined, [0.02, 0.07, 0.035], [0.03, 0.05, 0.09]], ['pat', 'eatC', undefined, [0.13, 0.07, 0.02], [0.04, 0.04, 0.045]],
    ['zola', 'jade1', 'hip', [0.03, 0.075, 0.07], [0.03, 0.05, 0.09], 'glass'], ['theo', 'jade2', 'hip', [0.055, 0.06, 0.035], undefined, 'glass'], ['pong', 'beer1', 'fold', [0.03, 0.05, 0.1]], ['kofi', 'beer2', 'hip', [0.09, 0.04, 0.02]], ['marc', 'beer3', 'fold', [0.05, 0.08, 0.08], [0.1, 0.08, 0.05]], ['nat', 'beer4', 'hip'],
    ['krit', 'doorman1', 'behind', [0.012, 0.012, 0.014], [0.01, 0.01, 0.012]], ['bank', 'doorman2', 'clasp', [0.012, 0.012, 0.014], [0.01, 0.01, 0.012]], ['pim', 'gold1', undefined, [0.13, 0.1, 0.07], [0.03, 0.06, 0.11]], ['dre', 'gold2', undefined, [0.014, 0.014, 0.016], [0.05, 0.06, 0.03]], ['gift', 'pair1', 'fold', [0.05, 0.12, 0.1], [0.07, 0.1, 0.16]], ['malik', 'pair2', 'pocket', [0.07, 0.02, 0.06], [0.11, 0.085, 0.055]], ['ploypin', 'queue1', 'fold', [0.03, 0.022, 0.03], [0.02, 0.025, 0.045]], ['art', 'queue2', 'pocket', [0.045, 0.045, 0.05], [0.012, 0.012, 0.014]]],
  cab: [['lek', 'driver', undefined, [0.07, 0.08, 0.1], [0.02, 0.022, 0.03]], ['zola', 'left', undefined, [0.06, 0.03, 0.05], [0.03, 0.05, 0.1]]], lateshop: [['yaai', 'chairs', 'hip', [0.2, 0.07, 0.09], [0.05, 0.02, 0.045]]],
};
/** two who are talking: one says something, the other laughs, then the other way about */
const CHATS: Record<string, [string, string][]> = { street: [['driver', 'driver2'], ['jade1', 'jade2'], ['pair1', 'pair2'], ['beer3', 'beer4'], ['beer1', 'beer2'], ['queue1', 'queue2']] };
/** everybody who is about in a place, talking and waiting. Give them back to `folk.leave` when it closes */
export function people(folk: RideGL['folk'], p: Place): Guest[] {
  const at: Record<string, Guest> = {}; for (const [who, mark, still, top, legs, hold] of ABOUT[p.name] ?? []) { const g = (at[mark] = join(folk, p, who, mark)); g.still = still; if (top) g.wear = { top, legs }; if (hold) g.soul.want.hold = hold; }
  for (const m of ['eatA', 'eatB', 'eatC']) if (at[m]) busy(at[m], 'eat', 7.5, 2.2, m === 'eatB' ? 3.1 : m === 'eatC' ? 5.4 : 0, 'bowl'); if (at.cook) busy(at.cook, 'stir', 7, 1.4, 0);
  (CHATS[p.name] ?? []).forEach(([a, b], n) => { if (at[a] && at[b]) chat(at[a], at[b], n * 5.3); }); return Object.values(at);
}
function chat(a: Guest, b: Guest, from: number) {
  // seconds into it: a talks, b laughs, b talks, a laughs, and a breath in between
  const LINE: [number, 'none' | 'talk' | 'laugh', 'none' | 'talk' | 'laugh'][] = [[0, 'talk', 'none'], [4.6, 'none', 'laugh'], [7.9, 'none', 'none'], [9.1, 'none', 'talk'], [13.2, 'laugh', 'none'], [16.5, 'none', 'none']], LONG = 18;
  const turn = (me: Guest, other: Guest, k: 1 | 2) => { let t = from % LONG; me.act = (dt) => { t = (t + dt) % LONG; let n = LINE.length - 1; while (LINE[n][0] > t) n--; const w = me.soul.want, act = LINE[n][k]; if (w.act !== act) w.act = act; me.mood.smile = 0.3; me.soul.lookTo(other.soul.x, 1.52, other.soul.z); }; }; turn(a, b, 1); turn(b, a, 2);
}
/** the same thing for a while, a pause, and again */
function busy(g: Guest, act: 'eat' | 'stir', on: number, off: number, from: number, hold?: 'bowl') { let t = from; if (hold) g.soul.want.hold = hold; g.act = (dt) => { t = (t + dt) % (on + off); const a = t < on ? act : 'none'; if (g.soul.want.act !== a) g.soul.want.act = a; }; }
