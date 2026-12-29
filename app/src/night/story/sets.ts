// Which real place stands behind each part of the story, and what moves in it while you look. Only names and numbers, so a
// test can check that every one of them exists; the places themselves are rooms/places.ts and rooms/club.ts.
import type { Frame, RideGL } from '../gl';
import { company, gone, inside, openClub } from '../rooms/club.place';
import { close, front, look, people as locals, place, ready, road, type Place, type Spot } from '../rooms/places';
import type { Guest } from '../people/folk';
import type { World as City } from '../world';
import type { SceneOf, Shot } from './run';

export interface Set { /** the place, or the hotel's own front in the city, or the city as it is */ in: string; spot: string; /** what slides: from, to, and over how many seconds; without seconds it goes on by so much a second */ move?: Record<string, [from: number, to: number, seconds?: number]>; /** a spot of its own instead of one of the place's */ own?: Spot; /** the one at the door says no without a word */ no?: string; /** the camera goes along this far, in metres, over the shot: across, up, further in */ drift?: [number, number, number]; /** who is in the picture */ who?: In[] }
/** somebody in the picture: across, further in, and which way they face (0 looks further in), in the place's own metres. `walk`: they go that way, m/s. `sit`: how high the seat is */
export interface In { name: string; at: [x: number, z: number, h: number]; walk?: number; sit?: number; act?: 'talk' | 'laugh' | 'drink'; /** what their hands do when they do nothing */ still?: Guest['still'] }
const both = (j: In['at'], k: In['at'], more: { j?: Partial<In>; k?: Partial<In> } = {}): In[] => [{ name: 'jonas', at: j, still: 'strap', ...more.j }, { name: 'kaew', at: k, still: 'hip', ...more.k }];
const DRIVE: Set['move'] = { drive: [0, 7] };
/** by the scene's own id */
export const SCENES: Record<string, Set> = {
  landed: { in: 'room', spot: 'room' }, shop: { in: 'lateshop', spot: 'lateshop' }, walk: { in: 'street', spot: 'stall' }, line: { in: 'street', spot: 'gate' }, tuktuk: { in: 'street', spot: 'tuktuk' },
  scooter: { in: 'hotel', spot: '' }, parking: { in: 'city', spot: '' }, 'montage-in': { in: 'street', spot: 'parking' }, drink: { in: 'club', spot: 'table' }, meet: { in: 'club', spot: 'next' }, talk: { in: 'club', spot: 'next' },
  cab: { in: 'cab', spot: 'cab', move: DRIVE }, late: { in: 'room-day', spot: 'phone' }, sister: { in: 'room-day', spot: 'bed' }, wave: { in: 'hotel', spot: '' },
};
/** what you hear there: the sound of a room, where there is one, and our own music only where a room would have it */
export const HEARD: Record<string, { room: 'hotel' | 'bar' | null; music: boolean; /** the ride's own street stays */ city?: boolean }> = {
  room: { room: 'hotel', music: false }, 'room-day': { room: 'hotel', music: false }, lift: { room: 'hotel', music: false }, lateshop: { room: null, music: false }, street: { room: 'bar', music: false }, club: { room: 'bar', music: true },
  cab: { room: null, music: false }, 'cab-rear': { room: null, music: false }, 'cab-shop': { room: null, music: false }, hotel: { room: null, music: false, city: true }, city: { room: null, music: false, city: true },
};
/** by the montage shot's place; a street shot goes by its word, because there are several */
export const SHOTS: Record<string, Set> = {
  parking: { in: 'street', spot: 'parking', drift: [0.35, 0, 0.5], who: both([-2.3, -10.0, -0.5], [-3.1, -9.6, 1.9], { k: { act: 'talk' } }) }, 'street water': { in: 'street', spot: 'ground', own: { at: [-0.55, 0.3, 22.6], look: [0.25, 0.62, 32], fov: 0.85, tall: { fov: 1.1 } }, drift: [0.1, 0.02, 1.5] }, 'street straight': { in: 'street', spot: 'stretch', drift: [0, 0, 3.4], who: both([0.62, 17.4, 0.04], [-0.12, 17.2, 0.06], { j: { walk: 1.05, act: 'talk' }, k: { walk: 1.05 } }) }, 'street spicy': { in: 'street', spot: 'stall', drift: [-0.35, 0, 0.25], who: both([-2.75, 7.95, -Math.PI / 2], [-1.85, 9.35, -2.2], { j: { sit: 0.44 } }) }, 'street there': { in: 'street', spot: 'ahead', drift: [0, 0, 0.9], who: both([0.15, 30.4, 1.1], [0.95, 30.9, -2.2], { k: { act: 'talk' } }) }, door: { in: 'street', spot: 'door1', no: 'krit', drift: [0.45, 0, 0.1], who: both([1.25, 22.75, 1.35], [0.75, 23.5, 1.5]) },
  door2: { in: 'street', spot: 'door2', drift: [0, 0, 0.7], move: { door2: [0, 1, 3] }, who: both([0.5, 37.3, 0.02], [-0.42, 37.1, 0.04]) }, 'club-above': { in: 'club', spot: 'above', move: { close: [0, 1, 4] } }, 'cab-rear': { in: 'cab-rear', spot: 'cab-rear', move: { away: [0, 1, 5] } }, 'cab-side': { in: 'cab', spot: 'cab-side', move: DRIVE },
  'cab-shop': { in: 'cab-shop', spot: 'cab-shop' }, 'cab-hands': { in: 'cab', spot: 'cab-hands', move: DRIVE }, lift: { in: 'lift', spot: 'lift', move: { doors: [1, 0, 3.6] } },
};
export const setOf = (s: Shot): Set => SHOTS[s.place] ?? SHOTS[`${s.place} ${s.word}`];
/** what comes after this one, so that it is built before it is needed */
export const after = (list: readonly SceneOf[], id: string): string[] => { const i = list.findIndex((s) => s.id === id); return list.slice(i + 1, i + 3).map((s) => SCENES[s.id].in); };

const Set_ = globalThis.Set;
/** how far something has slid by now */
export function slid([from, to, seconds]: [number, number, number?], t: number): number { if (!seconds) return from + to * t; const k = Math.min(1, Math.max(0, t / seconds)); return from + (to - from) * k * k * (3 - 2 * k); }

/** The place in the picture. It is dark until it is built, and what is no longer needed is thrown away: a phone holds two or three at once, no more */
export class Backdrop {
  private here: Guest[] = []; private still: ((t: number, eye: [number, number, number]) => void) | null = null; private open = new Map<string, Place>(); private set: Set | null = null; private t = 0; private lit = 0; private hotel: ReturnType<typeof front> | null = null;
  constructor(private gl: RideGL, private world: City, private people: string, /** no drifting for somebody who asked for less movement */ private calm = false) {}
  private get(name: string) { let p = this.open.get(name); if (!p) { p = name === 'club' ? openClub(this.world, this.people) : place(this.world, name); this.open.set(name, p); } return p; }
  show(set: Set, soon: string[] = []) {
    this.empty(); this.set = set; this.t = 0; this.lit = 0; const keep = [set.in, ...soon]; for (const [n, p] of this.open) if (!keep.includes(n)) { close(this.gl.rooms, p); this.open.delete(n); }
    if (set.in !== 'city' && set.in !== 'hotel') { const p = this.get(set.in); for (const [k, m] of Object.entries(set.move ?? {})) p.move[k] = m[0]; this.fill(set, p); }
  }
  /** the people of this picture, as far as they have been made: somebody who isn't there yet is simply not in it */
  private fill(set: Set, p: Place) {
    const folk = this.gl.folk, made = (n: string) => folk.cast.some((c) => c.name === n), before = new Set_(folk.guests);
    // a place has its own people; whoever would stand in the way of ours, or in the camera, stays at home tonight
    if (set.in !== 'club') { const q = set.own ?? p.spots[set.spot], from = q.at, d = set.drift ?? [0, 0, 0], ahead = Math.hypot(q.look[0] - from[0], q.look[2] - from[2]), near = (g: Guest, x: number, z: number, r: number) => { const [X, Z] = road(p, x, z); return Math.hypot(g.soul.x - X, g.soul.z - Z) < r; }; for (const g of locals(folk, p)) if ((set.in === 'street' && [0, 0.5, 1].some((k) => [0, 1.1, 2.2].some((m) => near(g, from[0] + d[0] * k + ((q.look[0] - from[0]) / ahead) * m, from[2] + d[2] * k + ((q.look[2] - from[2]) / ahead) * m, 1.25)))) || (set.who ?? []).some((w) => made(w.name) && near(g, w.at[0], w.at[1], 0.85))) folk.leave(g); }
    if (set.no) for (const g of folk.guests) if (g.name === set.no) { let t = 0; const eye = (set.own ?? p.spots[set.spot]).at, [ex, ez] = road(p, eye[0], eye[2]); g.act = (dt) => { t += dt; const on = Math.min(1, Math.max(0, (t - 0.7) / 0.35)) * Math.min(1, Math.max(0, (2.5 - t) / 0.4)), a = Math.atan2(ex - g.soul.x, ez - g.soul.z) + 0.34 * Math.sin((t - 0.7) * 6.2) * on; g.soul.lookTo(g.soul.x + Math.sin(a) * 3, 1.5, g.soul.z + Math.cos(a) * 3); }; }
    if (set.in === 'club') this.still = company(folk, p, { jonas: made('jonas') ? 'jonas' : undefined, kaew: made('kaew') ? 'kaew' : undefined });
    for (const w of set.who ?? []) if (made(w.name)) {
      const [x, z] = road(p, w.at[0], w.at[1]), g = folk.invite(w.name, p.on, x, z, w.at[2]), q = g.soul, v = w.walk ?? 0; q.y = 0; q.want.ground = () => 0; if (w.sit) { q.want.sit = 'stool'; q.seat = w.sit; q.sitting = true; }
      if (w.still && !v && !w.sit) g.still = w.still;
      g.act = (dt) => { q.want.act = w.act ?? 'none'; q.want.speed = v; if (v) { q.x += Math.sin(q.h) * v * dt; q.z += Math.cos(q.h) * v * dt; } };
    }
    this.here = folk.guests.filter((g) => !before.has(g));
  }
  /** the spot, as far along its drift as it is by now */
  private along(q: Spot, d?: Set['drift']): Spot { if (!d || this.calm) return q; const k = Math.min(1, this.t / 4.4), go = (v: Spot['at'], m: number): Spot['at'] => [v[0] + d[0] * k * m, v[1] + d[1] * k * m, v[2] + d[2] * k * m], tall = q.tall && { ...q.tall, at: go(q.tall.at ?? q.at, 1), look: go(q.tall.look ?? q.look, 0.4) }; return { ...q, at: go(q.at, 1), look: go(q.look, 0.4), tall }; }
  private empty() { for (const g of this.here) this.gl.folk.leave(g); if (this.still) gone(this.gl.folk); this.here = []; this.still = null; }
  /** off: the city again */
  end() { this.empty(); for (const p of this.open.values()) close(this.gl.rooms, p); this.open.clear(); this.set = null; this.gl.folk.dust = 1; }
  get on() { return !!this.set; }
  /** puts the picture there. True while there is something to see */
  frame(dt: number, f: Frame, aspect: number): boolean {
    const s = this.set; if (!s) return true; let there = true; this.gl.folk.dust = s.in === 'city' || s.in === 'hotel' ? 1 : 0;
    if (s.in === 'hotel') { this.hotel ??= front(this.world, this.gl.city.things, 'tower0'); this.hotel.look([1.6, 1.56, 9.5], [-0.4, 2.1, 0], aspect < 0.8 ? 1.2 : 0.95, f); f.cockpit.on = false; f.words = []; f.board = undefined; }
    else if (s.in !== 'city') { const p = this.get(s.in); there = s.in === 'club' ? !!inside.club?.ready : ready(this.gl.rooms, p); if (there) this.t += dt; this.still?.(this.t, [f.cam.x, f.cam.y, f.cam.z]); for (const [k, m] of Object.entries(s.move ?? {})) p.move[k] = slid(m, this.t); look(p, this.along(s.own ?? p.spots[s.spot], s.drift), f, aspect); }
    this.lit = there ? Math.min(1, this.lit + dt / 0.6) : 0; f.fade *= this.lit; return there;
  }
}
