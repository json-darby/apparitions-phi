// Who works in the shops you can walk into. One of them to a room: in a place that keeps the way clear, dressed for the job,
// getting on with it until you come in; then they look up, turn to you, nod, and go on keeping half an eye on you.
// They are people the ride already has (people/): nobody's face is made or changed here. No words yet.
//
// A room is only given its person when it is the one you are in, or one you are right beside, and they come and go only
// where you cannot see it: with the wall of the shop between you, off the edge of the picture, or in the dark of a cut.
import type { City } from './city';
import type { Frame } from './gl';
import type { Indoors } from './indoors';
import { Soul } from './people/crowd';
import type { Folk, Guest, Wear } from './people/folk';
import type { At } from './rooms/draw';
import { tend, type Tended, type Walk } from './rooms/walk';
import { kindOf } from './shops';

type V2 = readonly [number, number];
/** who, and what they wear at work when it is not what they came in. Only people in trousers are given another top: a dress is one piece */
export type Hand = readonly [who: string, wear?: Wear];
export interface Job {
  /** where they stand in the room (x along the street, z in from it is less than nought) */ at: V2;
  /** which way they face while nobody is there: 0 looks out at the street, + to the right as you look in */ turn: number;
  /** what they look down at between times: a place in the room, metres, before the room is stretched */ work: readonly [number, number, number];
  /** how their hands rest */ hands: 'clasp' | 'behind' | 'hang';
  /** the ground they take up. Wider where you could walk right up to them */ wide: number;
  /** where you come to a stop, when the room's own place is no good for meeting them */ stop?: V2;
  /** which way you look when you have come in, when it should not be straight at them */ look?: number;
  who: readonly Hand[];
}
const top = (r: number, g: number, b: number, apron = false): Wear => ({ top: [r, g, b], apron });
const BLACK = top(0.014, 0.014, 0.017), WHITE = top(0.5, 0.51, 0.52), NAVY = top(0.024, 0.034, 0.085), TEAL = top(0.02, 0.17, 0.18), LATE = top(0.016, 0.052, 0.045), PLUM = top(0.055, 0.016, 0.05);

/** by the kind of room. The course's own people are only where the course puts them: Mai is its pharmacist */
export const JOBS: Record<string, Job> = {
  house0: { at: [-0.72, -5.7], turn: 0.1, work: [-1.2, 0.95, -5.2], hands: 'clasp', wide: 0.7, who: [['ek', top(0.02, 0.11, 0.04, true)], ['pat', top(0.3, 0.05, 0.04, true)]] },
  house1: { at: [-0.3, -5.25], turn: 0, work: [-0.5, 1.0, -4.6], hands: 'clasp', wide: 0.6, who: [['mai', WHITE], ['win', WHITE]] },
  house2: { at: [1.3, -5.95], turn: -0.1, work: [1.3, 1.0, -5.3], hands: 'clasp', wide: 0.6, stop: [0.5, -0.75], look: -0.13, who: [['ken', LATE], ['pim', LATE], ['art', LATE]] },
  house3: { at: [1.25, -3.3], turn: -0.25, work: [1.4, 1.0, -2.7], hands: 'clasp', wide: 0.6, stop: [-0.4, -1.1], who: [['bee', TEAL], ['orn']] },
  house4: { at: [-0.05, -5.2], turn: 0, work: [0.1, 1.1, -4.5], hands: 'hang', wide: 0.6, who: [['boat', BLACK], ['fah']] },
  house5: { at: [-0.86, -4.12], turn: 0, work: [-0.35, 1.0, -4.0], hands: 'clasp', wide: 0.72, stop: [-0.35, -1.8], who: [['gift', top(0.45, 0.44, 0.4, true)], ['ken', top(0.03, 0.035, 0.04, true)], ['art', top(0.4, 0.41, 0.42, true)]] },
  house6: { at: [-0.72, -5.7], turn: 0.1, work: [-1.2, 0.95, -5.2], hands: 'clasp', wide: 0.7, who: [['somchai', top(0.3, 0.03, 0.03, true)], ['pat', top(0.36, 0.19, 0.03, true)]] },
  house7: { at: [0.05, -4.75], turn: 0, work: [0.2, 0.95, -4.0], hands: 'hang', wide: 0.6, who: [['yaai', top(0.34, 0.07, 0.12, true)], ['ek', top(0.05, 0.14, 0.2, true)]] },
  house8: { at: [-0.3, -5.45], turn: 0, work: [-0.2, 0.95, -4.5], hands: 'clasp', wide: 0.6, who: [['tong', top(0.42, 0.42, 0.41)], ['win', NAVY]] },
  house9: { at: [-0.05, -5.2], turn: 0, work: [0.1, 1.1, -4.5], hands: 'hang', wide: 0.6, who: [['krit'], ['mali']] },
  house10: { at: [-1.22, -4.5], turn: 0.15, work: [-1.3, 1.0, -3.95], hands: 'hang', wide: 0.6, who: [['nat'], ['ken', NAVY]] },
  house11: { at: [1.25, -5.95], turn: -0.2, work: [1.4, 1.0, -5.3], hands: 'clasp', wide: 0.6, who: [['orn'], ['bee', PLUM]] },
  house12: { at: [0.95, -6.06], turn: -0.15, work: [1.1, 1.05, -5.3], hands: 'clasp', wide: 0.6, who: [['som'], ['krit', WHITE]] },
  tower0: { at: [-0.45, -6.95], turn: 0, work: [-0.9, 1.1, -6.2], hands: 'clasp', wide: 0.6, who: [['som'], ['boat']] },
  tower1: { at: [0.75, -6.9], turn: 0, work: [0.4, 1.1, -6.1], hands: 'behind', wide: 0.6, who: [['win', NAVY], ['pong']] },
  tower2: { at: [1.45, -2.9], turn: -0.5, work: [2.2, 1.0, -2.6], hands: 'clasp', wide: 0.72, who: [['orn'], ['pim', WHITE]] },
  tower3: { at: [-0.45, -6.95], turn: 0, work: [-0.9, 1.1, -6.2], hands: 'clasp', wide: 0.6, who: [['tong', NAVY]] },
  tower4: { at: [0.75, -6.9], turn: 0, work: [0.4, 1.1, -6.1], hands: 'clasp', wide: 0.6, who: [['bee', WHITE]] },
};

const { sin, cos, atan2, hypot, min, max, abs, PI, exp } = Math, wrap = (a: number) => atan2(sin(a), cos(a)), ease = (t: number) => { const x = min(1, max(0, t)); return x * x * (3 - 2 * x); };
/** where a place in a room is on its street: across, and along. The stretch along is row[9]; up is row[10] */
export const onStreet = (t: At, [x, z]: V2): [number, number] => [t.side * (t.x - z), t.z - t.side * x * t.row[9]];
/** a way to face in the room, as a heading on the street */
export const heading = (t: At, a: number) => atan2(-t.side * cos(a), -t.side * sin(a));
/** the floor of a room above the street: it rises with the room */
export const floorOf = (t: At) => (t.key[0] === 't' ? 0.1 : 0.12) * t.row[10];
/** half the opening you see in through */
const mouth = (t: At) => (t.key[0] === 't' ? 6.6 : 2.15) * t.row[9];

const walks = new WeakMap<Walk, Tended>();
/** the floor you walk on in there, with whoever works there standing on it */
export function floorPlan(key: string, w: Walk): Tended | null { let t = walks.get(w) ?? null; if (!t) { const j = JOBS[kindOf(key)]; t = tend(w, j ? [[...j.at, j.wide]] : [], -0.6, -0.35, j?.stop, j?.look); if (t) walks.set(w, t); } return t; }

/** how far you can be along the street from somebody and still have them there; and how many at once, besides the room you are in */
const NEAR = 13, MOST = 3;
/** one of them at work */
class Keeper {
  readonly guest: Guest; readonly spot: [number, number]; private h: number; private you: { x: number; y: number; z: number; d: number } | null = null; private seen = -1; private away = 0; private look = 3; private down = false; private nod = 9; private gone = 99; private face = 0; private r: number;
  constructor(folk: Folk, readonly at: At, readonly job: Job, hand: Hand, id: number, st: Frame['on']) {
    // folk.invite() would also shut this piece of pavement to everybody else. They are indoors, so the street need not know
    const k = folk.cast.findIndex((c) => c.name === hand[0]), one = folk.cast[k], p = new Soul(id), [x, z] = onStreet(at, job.at), y = floorOf(at); this.spot = [x, z]; this.h = heading(at, job.turn); this.r = id * 0.618 % 1; this.face = this.h;
    p.who = { ...one.person } as unknown as Soul['who']; p.cast = k; p.st = st.base; p.si = folk.crowd.ground.streets.indexOf(st.base); p.side = x < 0 ? -1 : 1; p.x = x; p.z = z; p.y = y; p.h = p.want.heading = this.h; p.want.ground = () => y;
    this.guest = { name: hand[0], soul: p, mood: { smile: 0.12 }, line: null, act: (dt) => this.live(dt), still: job.hands, wear: hand[1] };
  }
  /** where you are, on their street, once you are somebody to look at. Null and they get on with it */
  meet(you: Keeper['you']) { this.you = you; }
  private roll() { return (this.r = (this.r * 997.13 + 0.3719) % 1); }
  private live(dt: number) {
    const g = this.guest, w = g.soul.want, y = this.you, first = this.seen < 0; this.look -= dt; this.nod += dt;
    if (y) { this.gone = 0; this.seen = first ? 0 : this.seen + dt; if (first) { this.away = 5 + 4 * this.roll(); this.nod = -0.95 - 0.35 * this.roll(); } else if ((this.away -= dt) < -1.6) this.away = 5 + 6 * this.roll(); } else if ((this.gone += dt) > 25) this.seen = -1;
    const there = y && this.seen > 0.4, close = !!y && y.d < 1.9, busy = this.away < 0 && !close && this.nod > 1.5; // they never look away while you stand in front of them
    if (there && !busy) g.soul.lookTo(y.x, y.y, y.z); else if (y && !there) { if (this.down) this.work(); else w.look = null; } else if (busy) this.work(); else { if (this.look < 0) { this.down = !this.down; this.look = this.down ? 2.5 + 3 * this.roll() : 3.5 + 5 * this.roll(); } if (this.down) this.work(); else w.look = null; }
    // the head does most of it; the feet only follow when you are well round to one side, and never far
    const to = there ? wrap(atan2(y.x - this.spot[0], y.z - this.spot[1]) - this.h) : 0, want = this.h + max(-0.8, min(0.8, abs(to) > 0.45 ? to * 0.75 : 0)); if (abs(wrap(want - this.face)) > (there ? 0.22 : 0.05)) this.face = want; w.heading = this.face;
    const n = this.nod, t = 0.72; w.nod = n > 0 && n < t ? 0.115 * (1 - cos((n / t) * 2 * PI)) * ease((t - n) / 0.12) : 0;
    const warm = there ? max(close ? 0.5 : 0.3, 0.68 * exp(-max(0, this.nod - 1.8) * 0.6) * (this.nod > -0.4 ? 1 : 0)) : 0.12; g.mood = { smile: warm, open: there ? 0.3 : 0.12 };
  }
  private work() { const [x, y, z] = this.job.work, p = onStreet(this.at, [x, z]); this.guest.soul.lookTo(p[0], y * this.at.row[10] + floorOf(this.at), p[1]); }
}

export class Staff {
  private hands = new Map<At, Keeper>(); private chosen = new Map<At, Hand>(); private turn = new Map<string, number>(); private near: At[] = []; private next = 0; private id = 9e6;
  constructor(private folk: Folk, city: City, private doors: (z: number, reach: number, lo: number, hi: number) => At[]) {
    // shops of one kind take turns along the city, so two near each other do not have the same person
    for (const k in JOBS) (city.things[k] ?? []).filter((t) => t.b[3]).sort((a, b) => a.a[0] - b.a[0]).forEach((t, i) => this.turn.set(`${k} ${t.a[0]} ${t.a[1]}`, i));
  }
  /** who works in this one. Settled the first time you come by: whoever's turn it is, unless they are out on the pavement at this moment */
  who(t: At): Hand | null {
    const had = this.chosen.get(t); if (had) return had; const k = kindOf(t.key), j = JOBS[k]; if (!j) return null; const n = this.turn.get(`${k} ${t.z} ${t.side}`) ?? 0, list = j.who.map((_, i) => j.who[(n + i) % j.who.length]).filter((h) => this.folk.cast.some((c) => c.name === h[0])); if (!list.length) return null;
    const about = new Set<string>(); for (const p of this.folk.crowd.people) if (p.cast >= 0 && p.d < 40) about.add(this.folk.cast[p.cast].name); for (const q of this.hands.values()) about.add(q.guest.name); const one = list.find((h) => !about.has(h[0])) ?? list[0]; this.chosen.set(t, one); return one;
  }
  get(t: At) { return this.hands.get(t)?.guest ?? null; }
  get count() { return this.hands.size; }
  private add(t: At, st: Frame['on']) { const h = this.who(t); if (!h) return; const k = new Keeper(this.folk, t, JOBS[kindOf(t.key)], h, this.id++, st); this.hands.set(t, k); this.folk.guests.push(k.guest); }
  private drop(t: At) { const k = this.hands.get(t); if (!k) return; this.folk.leave(k.guest); this.hands.delete(t); }
  /** could this spot be on the screen? Generous at the edges: a whole person with their arms out */
  private onScreen(f: Frame, w: number, h: number, x: number, z: number) { const b = f.on.base, p = b.world(x, 0, z - b.z0), c = f.cam, dx = p.x - c.x, dz = p.z - c.z, a = dx * cos(c.yaw) - dz * sin(c.yaw), l = dx * sin(c.yaw) + dz * cos(c.yaw), half = Math.tan(f.fov / 2) * (w / h); return l > -0.5 && abs(a) - 0.5 < max(0, l) * half * 1.06 + 0.05; }
  /** once a frame, when it is known where the eye is and before anything is drawn */
  frame(dt: number, f: Frame, w: number, h: number, room: Indoors | null) {
    const st = f.on, b = st.base, cz = st.z(f.s), cx = f.x * st.dir, own = room?.on ? room.at : null, dark = f.fade < 0.12; if ((this.next -= dt) <= 0 || dark) { this.next = 0.2; this.near = own ? [own] : this.doors(cz, 24, b.z0, b.z0 + b.L); }
    /** how far inside the edge of the opening the line from your eye to them crosses the front of the shop, m */
    const through = (t: At, x: number, z: number) => { const c = cx * t.side, q = (t.x - c) / max(0.1, x * t.side - c); return mouth(t) - abs(cz + (z - cz) * q - t.z); };
    for (const [t, k] of this.hands) { const [x, z] = k.spot, mine = t === own, hid = dark || k.guest.soul.st !== b || !this.onScreen(f, w, h, x, z) || (!mine && !own && through(t, x, z) < -0.45); if (hid && (mine ? room!.close > 0.6 && room!.bent : !!own || k.guest.soul.st !== b || abs(z - cz) > NEAR + 3 || through(t, x, z) < -2.2)) this.drop(t); }
    for (const t of this.near) { if (this.hands.has(t)) continue; const j = JOBS[kindOf(t.key)]; if (!j) continue; const [x, z] = onStreet(t, j.at), hid = dark || !this.onScreen(f, w, h, x, z); if (t === own) { if (hid && !(room!.bent && room!.close > 0.3)) this.add(t, st); continue; } if (own || abs(z - cz) > NEAR || this.hands.size >= MOST) continue; const q = through(t, x, z); if (q > -1.9 && (hid || q < -0.45)) this.add(t, st); }
    for (const [t, k] of this.hands) { const mine = t === own, at = mine ? room!.facing : null, [ex, ez] = at ? onStreet(t, at) : [cx, cz], d = at ? 1.2 : hypot(k.spot[0] - cx, k.spot[1] - cz); k.meet((mine && room!.dark < 0.6) || (!own && d < 9 && f.speed < 2.5 && through(t, ...k.spot) > 0.3) ? { x: ex, y: mine ? f.cam.up : 1.6, z: ez, d } : null); }
  }
  clear() { for (const t of [...this.hands.keys()]) this.drop(t); }
}
