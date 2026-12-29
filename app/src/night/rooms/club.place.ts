// The club as a place you can be in (places.ts): stands beside the walking street, so that you can go in at the street's
// black doors and come out behind the cloth in here. Also the walk through both, and the few people near enough to need a face.
//
//   const street = place(world, 'street'), club = openClub(world, folkBase);
//   tour(t, frame, street, club, width / height);          the whole walk, seconds in: picks the place and puts the eye there
//   look(club, 'table', frame, width / height);             or one of the named places to stand (PLACES in club.ts)
import type { Frame, RideGL } from '../gl';
import { atTable } from '../people/table';
import type { World } from '../world';
import { type Held, BEERS, belly, HALL, HIPS, NEXT, PIT, PLACES, SEATS, TABLES, TERRACE, TOP, TOWER, UP } from './club';
import { Club, type Prog } from './club.gl';
import { packs } from './club.pack';
import { KNEE, walk, type Soul } from './club.walk';
import { known, place, stand, type Mark, type Place, type Spot } from './places';

type V = [number, number, number];
const { sin, cos, PI, hypot } = Math;
/** street z of the doors: the street runs up to them, the club begins there */
export const DOORS = 40;
/** the club's own drawing, once it has begun: `drawing.ready` */ export const inside: { club: Club | null; /** seconds; null goes with the game's clock */ t: number | null; /** seats that somebody of the cast has taken */ taken: V[]; /** the tap on your barrel: how far somebody draws it, and which way */ pull: number; pullTo: number; /** the glasses of the two at your table, wherever they have them */ lifted: { jonas: Held; kaew: Held } } = { club: null, t: null, taken: [], pull: 0, pullTo: 0, lifted: { jonas: false, kaew: false } };
/** which floor shines underfoot, from where the eye is */
const under = ([x, y, z]: V) => (z < HALL.z1 && x > TERRACE.x - 0.1 && z < TERRACE.z1 && z > TERRACE.z0 && y > 1.75 && y < 3.3 ? TERRACE.y : z < HALL.z1 && (y > UP.y || hypot(x - PIT.x, z - PIT.z) < PIT.r) ? PIT.y : 0);
/** There is one mirror, and several floors. It never jumps from one to another: it fades, moves over while nobody can see it, and comes back */
export interface Mirror { wet: number; shine: number }
export function mirror(m: Mirror | null, eye: V, dt: number): Mirror { const to = under(eye); if (!m || dt < 0 || dt > 0.5) return { wet: to, shine: 1 }; const step = dt / 0.8; if (m.wet === to) return { wet: to, shine: Math.min(1, m.shine + step) }; return m.shine > 0 ? { wet: m.wet, shine: Math.max(0, m.shine - step) } : { wet: to, shine: 0 }; }
let shown: { m: Mirror; t: number } | null = null;
const mark = (at: V, turn: number, sit?: number): Mark => ({ x: at[0], z: -at[2], h: PI - turn, sit });

/** the game's view, made the club's: it comes turned the way the host street runs, and with z the other way about */
export function facing(vp: Float32Array, way: number) { const o = new Float32Array(vp), c = cos(way), s = sin(way); for (let i = 0; i < 4; i++) { const a = vp[i], b = vp[8 + i]; o[i] = a * c - b * s; o[8 + i] = -(a * s + b * c); } return o; }
/** `people`: the folder of the cast; the club's own three files lie beside it. They are on their way as soon as somebody thinks of going there */
export function openClub(world: World, people: string): Place {
  const from = clubOf(people); void packs(from);
  known('club', () => ({
    past: 230, pieces: [], haze: [0.002, 0.0014, 0.0012], fog: 0, wet: true, glows: [], move: { door: 1, cloth: 0, close: 0, level: 1 },
    strip: [[0, 0.5, 0.05, 0.02, 0.5, 0.05, 0.02], [8, 0.3, 0.05, 0.02, 0.3, 0.05, 0.02], [12, 0.5, 0.28, 0.115, 0.17, 0.085, 0.034], [15, 0.56, 0.31, 0.13, 0.16, 0.078, 0.03], [17, 0.6, 0.34, 0.14, 0.28, 0.145, 0.056], [20, 0.62, 0.35, 0.145, 0.28, 0.145, 0.056], [21.5, 0.62, 0.35, 0.145, 0.15, 0.072, 0.028], [26, 0.6, 0.33, 0.135, 0.3, 0.155, 0.062], [28, 0.5, 0.27, 0.11, 0.2, 0.09, 0.035], [32, 0.3, 0.1, 0.04, 0.2, 0.02, 0.01]],
    spots: Object.fromEntries(Object.entries(PLACES).map(([n, p]): [string, Spot] => { const c = cos(p.rise) * 5; return [n, { at: [p.eye[0], p.eye[1], -p.eye[2]], look: [p.eye[0] + sin(p.turn) * c, p.eye[1] + sin(p.rise) * 5, -p.eye[2] + cos(p.turn) * c], fov: p.fov[0], tall: { fov: p.fov[1] } }]; })),
    marks: { ...Object.fromEntries(Object.entries(SEATS).map(([n, s]) => [n, mark(s.at, s.turn, s.high)])), next: mark(NEXT, 1.34) },
    own: { draw(o) {
      const me = inside; centred(o.frame); me.club ??= new Club(o.gl, (v, f, n) => o.program(v, f, n) as Prog, from); if (!o.sheets) return; const p = o.frame.place!, vp = facing(o.vp, o.frame.on.at(o.frame.s).yaw); const eye: V = [o.eye[0], o.eye[1], -o.eye[2]], now = me.t ?? o.frame.time, same = shown && shown.t === now, M = same ? shown!.m : mirror(shown && shown.m, eye, shown ? now - shown.t : 0), wet = M.wet; shown = { m: M, t: now };
      me.club.draw({ vp, eye, fb: o.fb, w: o.target.w, h: o.target.h, fov: o.frame.fov, refl: o.refl, sheets: o.sheets, t: me.t ?? o.frame.time, door: p.move.door ?? 1, cloth: p.move.cloth ?? 0, close: p.move.close ?? 0, level: p.move.level ?? 1, wet, shine: M.shine, pull: me.pull, pullTo: me.pullTo, lifted: me.lifted, people: (m) => { if (m > 0 || !wet) o.people(m); }, leave: (s: Soul) => me.taken.some((q) => hypot(q[0] - s.x, q[2] - s.z) < 0.6) });
    } },
  })); return place(world, 'club');
}
/** Call this once a picture while the walk is still outside (after openClub): it makes the club's programs one by one, so that nothing is left to wait for when the doors open. True when there is nothing more to do */
export function warm(o: Pick<RideGL, 'gl' | 'program'>, people: string) { inside.club ??= new Club(o.gl, (v, f, n) => o.program(v, f, n) as Prog, clubOf(people)); return inside.club.warm(); }
const clubOf = (people: string) => people.replace(/people\/$/, 'club/');
/** The last pass darkens the edges of the picture round the point the bike is riding towards. On foot there is no such point, and as you turned it jumped from the side to the middle in one frame: with the bike pointing away from you it is always the middle */
export function centred(f: Pick<Frame, 'cam' | 'bike'>) { f.bike = { ...f.bike, yaw: f.cam.yaw + PI }; }
/** the walk, `t` seconds in. Gives back which place is in the picture */
export function tour(t: number, f: Frame, street: Place, club: Place, aspect: number, together = false): Place {
  const s = walk(t, together), [x, y, z] = s.eye, out = s.where === 'street', p = out ? street : club, at: V = [x, y, (out ? DOORS : 0) - z], c = cos(s.rise) * 5; inside.t = t; if (out) p.move.door2 = s.door; else { p.move.cloth = s.cloth; p.move.close = 0; }
  stand(p, at, [x + sin(s.turn) * c, y + sin(s.rise) * 5, at[2] + cos(s.turn) * c], aspect < 0.85 ? s.fov[1] : s.fov[0], f); centred(f); return p;
}

/** what they wear tonight: nothing that outshines the light */
const DARK: Record<string, { top: V; legs: V }> = { boat: { top: [0.03, 0.035, 0.05], legs: [0.012, 0.012, 0.015] }, bee: { top: [0.05, 0.012, 0.018], legs: [0.05, 0.012, 0.018] }, gift: { top: [0.012, 0.03, 0.03], legs: [0.012, 0.014, 0.018] }, fon: { top: [0.02, 0.018, 0.022], legs: [0.02, 0.018, 0.022] }, win: { top: [0.02, 0.022, 0.03], legs: [0.013, 0.013, 0.016] } };
/** out again: the city's people get their dots back, and nobody of the club is left behind */
export function gone(folk: RideGL['folk']) { folk.dust = 1; inside.taken = []; inside.t = null; inside.pull = 0; inside.lifted = { jonas: false, kaew: false }; }
type Act = 'none' | 'talk' | 'laugh' | 'drink';
/** the people of the cast who are near enough to the walk to be seen as somebody: on the benches either side of your table, and the one you talk to */
export function company(folk: RideGL['folk'], club: Place, friends: { jonas?: string; kaew?: string } = {}) {
  const on: { g: ReturnType<RideGL['folk']['invite']>; beat: number; hold: boolean; who: string }[] = [], seat = (who: string, at: V, turn: number, high: number | null, beat: number, hold: boolean) => { const k = high === null ? 0 : KNEE, g = folk.invite(who, club.on, at[0] + sin(turn) * k, club.base - at[2] - cos(turn) * k, PI - turn), w = g.soul.want; g.soul.y = at[1]; w.ground = () => at[1]; if (high !== null) { w.sit = 'chair'; g.soul.seat = high; g.soul.sitting = true; } w.hold = hold ? 'glass' : null; if (DARK[who]) g.wear = DARK[who]; inside.taken.push(at); on.push({ g, beat, hold, who }); return g; };
  const bench = (q: number, a: number): [V, number] => { const [x, z] = TABLES[q]; return [[x + sin(a) * HIPS, TERRACE.y, z + cos(a) * HIPS], a + PI]; };
  folk.dust = 0; /* smooth shade in here: see gone() */ inside.taken = []; for (const [who, q, a, beat, hold] of [['boat', 0, 0.7, 3, true], ['bee', 0, 1.7, 8, false], ['gift', 2, 0.55, 1, true], ['fon', 2, 1.35, 6, false]] as const) { const [at, turn] = bench(q, a); seat(who, at, turn, 0.45, beat, hold); }
  const next = seat('win', [...NEXT], -1.2, null, 5, true); // the two of them at your table, if they are out tonight: what they do there is their own (people/table.ts)
  const two = friends.jonas && friends.kaew ? (() => { const sit = (who: string, q: { at: V; turn: number; high: number }) => { const g = folk.invite(who, club.on, q.at[0], club.base - q.at[2], PI - q.turn), w = g.soul.want; g.soul.y = q.at[1]; w.ground = () => q.at[1]; w.sit = 'chair'; g.soul.seat = q.high; g.soul.sitting = true; inside.taken.push(q.at); return g; }, tap = belly(0.13) + 0.054; return atTable(folk, { jonas: sit(friends.jonas!, SEATS.jonas), kaew: sit(friends.kaew!, SEATS.kaew) }, { x: TOWER.x, z: club.base - TOWER.z, y: TERRACE.y, r: TOP.r, top: TOP.y, glasses: { jonas: { x: BEERS.jonas.x, z: club.base - BEERS.jonas.z }, kaew: { x: BEERS.kaew.x, z: club.base - BEERS.kaew.z } }, tap: { x: TOWER.x + sin(TOWER.tap) * tap, y: TOWER.y + 0.28, z: club.base - TOWER.z - cos(TOWER.tap) * tap } }); })() : null;
  /** a barrel somebody has already had a glass from, and what one glass of 0.3 litres takes out of it: 4.5 mm of 260 at this width */ const FILLED = 0.93, ONE = 0.0045 / 0.26; let low = 0;
  /** every frame: what each of them is doing just now. Nobody does the same thing as the one beside them */
  return (t: number, eye: V) => { for (const { g, beat, hold } of on) { const q = (t + beat * 1.37) % (11 + (beat % 3) * 1.7), act: Act = q < 3.6 && hold ? 'drink' : q > 4.6 && q < 8 ? 'talk' : q > 8.6 && q < 11.2 && beat % 2 ? 'laugh' : 'none'; g.soul.want.act = act; g.soul.want.mood = 0.5; }
    void next; const pull = two?.(t, [eye[0], eye[1], club.base - eye[2]]) as unknown; inside.pull = typeof pull === 'number' ? pull : 0; if (two) { low = Math.max(low, two.drawn()); club.move.level = FILLED - ONE * low; } inside.lifted = two ? { ...two.lifted } : { jonas: false, kaew: false }; inside.pullTo = Math.atan2(SEATS.jonas.at[0] - TOWER.x, SEATS.jonas.at[2] - TOWER.z); };
}
