// The people of the city: who is out, why, and what they do about it. No drawing and no sound in here, so it can be
// tested. The same seed and the same frames always give the same evening.
//
// THE CONTRACT
//   use      const crowd = new Crowd(world, city, { seed }); each frame: const near = crowd.frame(dt, ride);
//            `ride` is the Ride itself, or anything with { st, s, x, v, cars }. `near` is one array, reused: everybody
//            within about 170 m of road, in no order. Those further off are asleep and cost nothing.
//   where    p.st is the street as built, p.x across it and p.z along it in ROAD SPACE (the same as Car.x, Car.z), p.y the
//            ground under them, p.h which way they face: (sin h, cos h) is ahead in (x, z), 0 looks up the street. p.v is m/s.
//            In the world: p.st.world(p.x, p.y, p.z - p.st.z0), heading + p.st.at(p.z - p.st.z0).yaw.
//   doing    p.want is a Want for move.ts, made for a Mover that lives in this road space with m.x = x, m.y = -z, m.yaw = h.
//            When somebody is given a body: settle(p, m) (crowd.body.ts). Every frame after: drive(p, m, dt); step(m, p.want, dt).
//            p.seat and p.wall are the height of the stool and the distance to the wall behind, for make().
//   who      p.who is a Person for move.ts (age, build, lean, traits, clothes) plus role and ancestry. Pass `cast` to
//            have the parts played by people you already have bodies for: p.cast says which one.
//   secret   p.secret is theirs. It is for the people who make the game, not for the screen. p.seen: you have looked at each other.
//   props    crowd.props are small plastic stools the city does not draw yet. Somebody is sitting on them.
//   Nothing is allocated in frame() once everybody has been met, except by a street being cut into squares the first time (a few ms): call warm() while loading, until it says true, and
//   no frame has to do that either.
import { rng, type City } from '../city';
import type { Street, Way, World } from '../world';
import type { Act, Sit } from './acts';
import { clamp, walk, wrap } from './crowd.body';
import { C4, Ground, S4, type Strip } from './crowd.ground';
import { ahead, route, STAND, Way as Route } from './crowd.path';
import { spots, type Post, type Prop, type Site, type Slot } from './crowd.spots';
import { draw, groups, pace, secret, STREET, who, type Role, type Secret, type Who } from './crowd.who';
import type { Want } from './move';
import { hash, type Person } from './style';

/** what the crowd needs to know about you and the traffic. A Ride has all of it */
export interface You { st: Street; s: number; x: number; v: number; turn?: { pts: Float64Array; u: number; len: number } | null; cars?: readonly Vehicle[] }
export interface Vehicle { on: Street; x: number; z: number; yaw: number; v: number; v0?: number; burst: number; model?: string; kind: { w: number; l: number; bike: boolean }; st?: Street; s?: number; go?: Way; turn?: { to: Street; u: number; len: number; x1: number } | null }
/** at: their place (a stool, a stall, a doorway) · walk · halt: stopped to do something · kerb: waiting for a gap · cross · round: past something by the edge of the road */
export type Mode = 'at' | 'walk' | 'halt' | 'kerb' | 'cross' | 'round';
export type Plan = 'work' | 'go' | 'drift' | 'eat' | 'bar' | 'look' | 'sea' | 'wai' | 'lean' | 'door' | 'phone' | 'wait' | 'meet' | 'pause' | 'pass';
type Goal = 'none' | 'end' | 'corner' | 'spot' | 'kerb';

const { PI, abs, min, max, sin, cos, sqrt, floor, atan2, sign } = Math;
/** what the people who walk are, in all: pick() turns this into what each street should have */
const SHARE: Partial<Record<Role, number>> = { local: 0.68, office: 0.2, tourist: 0.1, expat: 0.02 };
/** how far you can see somebody, and how far they are awake */
export const SEE = 135, LIVE = 172;
/** two bodies never closer than this, middle to middle */
export const TOUCH = 0.42;
const EYE = 1.45, NODE = 25;

/** seconds lost getting up to speed */
const lag = (p: Soul, v: number) => 0.65 * max(0, 1 - p.v / v);
/** a few people who talk to each other */
class Chat { who: Soul[] = []; speaker = 0; until = 0; mood = 0; }

export class Soul {
  who!: Who; cast = -1; secret: Secret = 'road'; /** you have looked at each other, and it did something */ seen = false; on = false; post: Post | null = null; pace = 1; top = 1.6; r = 0.21;
  st!: Street; si = 0; side: -1 | 1 = 1; strip!: Strip; x = 0; z = 0; y = 0.16; h = 0; v = 0; va = 0; wr = 0; turning = false; sitting = false; sitT = 9; seat = 0.44; wall = 0.32;
  want: Want & { speed: number; heading: number; look: { x: number; y: number; z: number } | null; act: Act; sit: Sit; hold: 'glass' | 'bowl' | null; aim: number; depth: number; mood: number; tired: number } = { speed: 0, heading: 0, look: null, act: 'none', sit: 'stand', hold: null, aim: 0, high: 0, depth: 0.3, mood: 0, tired: 0 };
  /** metres from you */ d = 999; mode: Mode = 'walk'; plan: Plan = 'go'; since = 0; until = 0; way: -1 | 1 = 1; lane = 0.5; goal: Goal = 'none'; tx = 0; tz = 0; th = 0; slot = -1; leader: Soul | null = null; party: Soul[] = []; flank = 1; friend: Soul | null = null; friendAt = 0; chat: Chat | null = null; own = new Chat();
  /** needs, 0..1 */ hunger = 0; tired = 0; bored = 0; late = 0; alone = 0;
  /** you and them */ met = 0; warm = 0; lastMet = -1e9; gone = -1e9; pass = 0; passAt = 0; eyes = 0; called = -1e9;
  /** when the bowl reaches their hands */ fed = 0; /** steering */ goH = 0; mindAt = 0; steerAt = 0; stuck = 0; crossV = 1; nudge = 0; backed = -9; turned = -9; step = 0; spot = -1e9; laughAt = 0; actEnd = 0; gaze: 0 | 1 | 2 | 3 = 0; gazeAt: Soul | null = null; gx = 0; gy = 0; gz = 0; gazeEnd = 0; mood = 0; base = 0; times = 0; beat = 0; ease = false;
  /** set when they walked round a corner into another street's road space: how the space turned. drive() clears it */ hopped = 0; hopTurn = 0; hopX = 0; hopZ = 0;
  path = new Route(); node = -1; nq = 0; nx = 0; nz = 0; nd = 99; nextZ: Soul | null = null; nextN: Soul | null = null; seed: number; private look = { x: 0, y: 0, z: 0 };
  constructor(readonly id: number) { this.seed = id * 7717 + 13; }
  roll() { return hash((this.seed = (this.seed + 1) | 0)); }
  lookTo(x: number, y: number, z: number) { this.look.x = x; this.look.y = -z; this.look.z = y; this.want.look = this.look; }
  get head() { return this.y + (this.want.sit === 'stand' || this.want.sit === 'wall' ? this.who.cm * 0.0093 : this.seat + 0.72); }
}

export interface Options { seed?: number; /** how many people walk about, besides those with a place of their own */ walkers?: number; /** 1 is a normal night */ density?: number; cast?: Person[] }
interface Seg { si: number; lo: number; hi: number; a: number; b: number }

export class Crowd {
  readonly ground: Ground; readonly slots: Slot[]; readonly sites: Site[]; readonly props: Prop[]; readonly souls: Soul[] = []; /** everybody awake */ readonly people: Soul[] = []; now = 0; density: number;
  private posts: Post[]; private idle: Soul[] = []; private bySite: Site[][]; private segs: Seg[] = Array.from({ length: 9 }, () => ({ si: 0, lo: 0, hi: 0, a: 0, b: 0 })); private nseg = 0; private bub = 0; private tally = new Uint8Array(92 * 40); private zHead: (Soul | null)[]; private nHead: (Soul | null)[]; private used = new Int32Array(512); private nused = 0; private teams: Chat[] = []; private r: () => number;
  private you: You | null = null; private yx = 0; private yz = 0; private yh = 0; private ysi = 0; private yv = 0; /** and how fast you are moving across the road: people judge where you will be, not where you are */ private yvx = 0; private yn = new Float64Array(6); private slow = 0; private looking = 0; private last = { si: -1, x: 0, z: 0 }; private cars: readonly Vehicle[] = []; private epoch = 0; private fresh = false; /** the height of each street, in a Mover's axes */ private floor: ((x: number, y: number) => number)[]; private shut!: Uint8Array; private plans = 0; private debt = 0; private home = 0;

  constructor(readonly world: World, city: City, o: Options = {}) {
    const seed = o.seed ?? 1; this.r = rng(seed * 101 + 7); this.density = o.density ?? 1; this.ground = new Ground(world, city); this.floor = this.ground.streets.map((st) => (x: number, y: number) => this.ground.height(st, x, -y)); const s = spots(world, city, this.ground, seed); this.posts = s.posts; this.slots = s.slots; this.sites = s.sites; this.props = s.props;
    this.bySite = this.ground.strips.map(() => []); for (const q of this.sites) this.bySite[q.strip.id].push(q); for (const l of this.bySite) l.sort((a, b) => a.z - b.z); this.zHead = Array(Math.ceil(world.length / 4.5) + 2).fill(null); this.nHead = Array(world.nodes.length).fill(null); this.tally = new Uint8Array(this.ground.strips.length * 40);
    const near: number[] = [], kin = o.cast ? groups(o.cast) : null, part = (p: Soul, role: Role) => { p.who = who(seed * 100003 + p.id, role); if (o.cast?.length && kin) { const from = draw(kin, role, this.r()); let best = from[0], m = -1; for (let k = 0; k < 8; k++) { const i = from[floor(this.r() * from.length)], c = o.cast[i], q = (c.role === role ? 4 : 0) + (near.includes(i) ? 0 : 3) + this.r() * 2; if (q > m) { m = q; best = i; } } near.push(best); if (near.length > 7) near.shift(); p.cast = best; const c = o.cast[best]; p.who = { ...p.who, ...c, role, traits: c.traits ?? p.who.traits, build: { ...p.who.build, ...c.build }, clothes: { ...p.who.clothes, ...c.clothes }, lean: c.lean } as Who; } [p.pace, p.top] = pace(p.who); p.r = 0.19 + 0.05 * p.who.build.weight; p.base = (p.who.traits.warmth - 0.45) * 0.5; };
    for (const q of this.posts) { const p = new Soul(this.souls.length); part(p, q.role); p.post = q; p.plan = 'work'; p.mode = 'at'; p.secret = q.spare ? 'seat' : secret(q.sit === 'stand' ? 'post' : 'seat', p.roll()); if (p.secret === 'seat' && !q.spare) p.secret = 'road'; if (p.secret === 'close' && q.job !== 'cook' && q.job !== 'sell' && q.job !== 'spa') p.secret = 'call'; this.souls.push(p); }
    const pool = Object.entries(SHARE) as [Role, number][]; for (let k = 0; k < (o.walkers ?? 340); k++) { const p = new Soul(this.souls.length); let q = this.r(), role: Role = 'local'; for (const [n, w] of pool) if ((q -= w) < 0) { role = n; break; } part(p, role); p.secret = secret('walk', p.roll()); p.hunger = p.roll() ** 2; p.tired = p.roll() * 0.6; p.bored = p.roll(); p.late = role === 'office' ? 0.5 + p.roll() * 0.5 : p.roll() * 0.4; p.alone = p.roll(); this.souls.push(p); this.idle.push(p); }
    this.shut = new Uint8Array(this.posts.length); const n = 1 + max(-1, ...this.posts.map((p) => p.team)); for (let k = 0; k < n; k++) this.teams.push(new Chat()); this.posts.forEach((q, i) => { if (q.team >= 0) { const c = this.teams[q.team]; c.who.push(this.souls[i]); this.souls[i].chat = c; } });
  }

  /** ground that is spoken for: [x, z, how wide]. Nobody walks through it, and nobody with a place of their own stands or sits there. Before the street is cut into squares */
  reserve(si: number, spots: [number, number, number][]) {
    for (const [x, z, r] of spots) { const s = this.ground.strip(si, x), u = abs(x) - s.half; if (u > -0.4) { s.solids.push({ z0: z, z1: z, u0: u, u1: u, r: r - 0.1, seg: false }); s.nz = 0; } this.posts.forEach((q, i) => { if (q.strip === s && sqrt((q.x - x) ** 2 + (q.z - z) ** 2) < r + 0.55) this.shut[i] = 1; }); for (const k of this.sites) if (k.strip === s) k.slots = k.slots.filter((n) => { const q = this.slots[n]; return sqrt((q.x - x) ** 2 + (q.z - z) ** 2) >= r + 0.3; }); }
  }
  /** cut a few more streets into squares while something is loading, so that no frame has to. True when all are done */
  warm(n = 6): boolean { for (const s of this.ground.strips) if (!s.nz && s.wide > 0.9 && n-- > 0) this.ground.build(s); return n > 0; }

  /** move the evening on by dt seconds. Returns everybody awake */
  frame(dt: number, you: You): readonly Soul[] {
    dt = min(dt, 0.1); if (!(dt > 0)) return this.people; this.now += dt; this.locate(you, dt); const jumped = this.ysi !== this.last.si ? !this.beside(this.last.si, this.ysi) : abs(this.yz - this.last.z) > 40; this.last.si = this.ysi; this.last.z = this.yz; if ((this.bub -= dt) <= 0 || jumped) { this.bub = 0.2; this.bubble(jumped); } this.index();
    const l = this.people; this.plans = 3; this.looking = 0; for (let i = 0; i < l.length; i++) if (l[i].gaze === 1) this.looking++;
    for (let i = 0; i < l.length; i++) { const p = l[i]; this.dist(p); if (this.now >= p.mindAt) { const t = this.now - p.spot; p.spot = this.now; p.mindAt = this.now + (p.d < 60 ? 0.14 : 0.3) * (0.8 + 0.4 * p.roll()); if (p.post) this.serve(p, min(1, t)); else this.live(p, min(1, t)); } if (this.now >= p.steerAt) { p.steerAt = this.now + (p.d < 50 ? 0.1 : 0.2) * (0.8 + 0.4 * p.roll()); this.steer(p); } }
    for (let i = 0; i < l.length; i++) this.body(l[i], dt); return l;
  }

  // ================================================================ where you are
  private locate(you: You, dt: number) {
    this.you = you; this.cars = you.cars ?? NOCARS; const st = you.st, t = you.turn; let x = you.x, s = you.s, h = 0; if (t) { const p = t.pts; let k = 0; while (k < p.length / 5 - 2 && p[(k + 1) * 5 + 2] < t.u) k++; const a = p[k * 5 + 2], b = p[(k + 1) * 5 + 2], f = clamp((t.u - a) / max(1e-6, b - a), 0, 1); x = p[k * 5] * (1 - f) + p[(k + 1) * 5] * f; s = p[k * 5 + 1] * (1 - f) + p[(k + 1) * 5 + 1] * f; h = p[k * 5 + 3]; }
    { const X = x * st.dir, w = dt > 0 && this.ysi === st.index >> 1 && abs(X - this.yx) < 1 ? max(-4, min(4, (X - this.yx) / dt)) : 0; this.yvx += (w - this.yvx) * min(1, dt * 9); } this.ysi = st.index >> 1; this.yx = x * st.dir; this.yz = st.z(s); this.yh = (st.dir > 0 ? 0 : PI) + h; this.yv = you.v; this.slow = you.v < 0.6 ? this.slow + dt : 0; for (const e of [0, 1] as const) { this.ground.toNode(this.ysi, e, this.yx, this.yz, N3); this.yn[e * 3] = N3[0]; this.yn[e * 3 + 1] = N3[1]; this.yn[e * 3 + 2] = N3[2]; }
  }
  private beside(a: number, b: number) { if (a < 0) return false; const n = this.ground.nodeOf; return n[a * 2] === n[b * 2] || n[a * 2] === n[b * 2 + 1] || n[a * 2 + 1] === n[b * 2] || n[a * 2 + 1] === n[b * 2 + 1]; }
  /** where you are as somebody on another street sees it: you_.x, you_.z. False when you are round two corners */
  private youFrom(p: Soul) { if (p.si === this.ysi) { you_.x = this.yx; you_.z = this.yz; return true; } if (p.node < 0) return false; const n = this.ground.nodeOf; for (let e = 0; e < 2; e++) if (n[this.ysi * 2 + e] === p.node) { const dx = this.yn[e * 3] - p.nx, dz = this.yn[e * 3 + 1] - p.nz, q = p.nq; you_.x = p.x + C4[q] * dx - S4[q] * dz; you_.z = p.z + S4[q] * dx + C4[q] * dz; return true; } return false; }
  private dist(p: Soul) { if (this.youFrom(p)) { const dx = you_.x - p.x, dz = you_.z - p.z; p.d = sqrt(dx * dx + dz * dz); return; } const n = this.ground.nodeOf, a = this.ground.streets[this.ysi], b = p.st; let d = 400; for (let e = 0; e < 2; e++) for (let f = 0; f < 2; f++) if (n[this.ysi * 2 + e] === n[p.si * 2 + f]) d = min(d, abs(this.yz - (e ? a.z0 + a.L : a.z0)) + abs(p.z - (f ? b.z0 + b.L : b.z0))); p.d = d; }

  // ================================================================ who is awake. Nobody comes or goes where you could see it
  private bubble(fresh: boolean) {
    const g = this.ground, n = g.nodeOf, me = g.streets[this.ysi], S = this.segs; this.epoch++; this.fresh = fresh; let k = 0; const put = (si: number, lo: number, hi: number, a: number, b: number) => { if (k < S.length) { const q = S[k++]; q.si = si; q.lo = lo; q.hi = hi; q.a = a; q.b = b; } };
    put(this.ysi, max(me.z0 - 1, this.yz - LIVE), min(me.z0 + me.L + 1, this.yz + LIVE), this.yz - SEE, this.yz + SEE);
    for (let e = 0; e < 2; e++) { const d = max(0, e ? me.z0 + me.L - this.yz : this.yz - me.z0), left = LIVE - d; if (left <= 0) continue; const node = this.world.nodes[n[this.ysi * 2 + e]]; for (const q of node.arms) { if (!q || q.base === me) continue; const f = q.base, si = f.index >> 1, end = q.dir > 0 ? 0 : 1, through = q.da % 2 === (e ? me.db : me.da) % 2, fo = max(f.face, 11), fm = max(me.face, 11) + me.half; // down a side street you see only as far as the corner lets you
      const see = max(0, min(SEE - d, through || d <= fo + 1 ? SEE : fm * (d + fo) / (d - fo))), live = min(left, max(see + 28, d < 75 ? LIVE : 60)); if (end) put(si, f.z0 + f.L - live, f.z0 + f.L + 1, f.z0 + f.L - see, f.z0 + f.L + 1); else put(si, f.z0 - 1, f.z0 + live, f.z0 - 1, f.z0 + see); } }
    this.nseg = k; if (fresh) this.reset();
    for (let i = this.people.length - 1; i >= 0; i--) { const p = this.people[i]; if (!this.awake(p.si, p.z)) this.sleep(p, i); }
    let room = fresh ? 99 : 1; for (let i = 0; i < k; i++) { const q = S[i]; for (let s = 0; s < 2; s++) { const t = g.strips[q.si * 2 + s]; if (!t.nz && t.wide > 0.9 && room > 0) { g.build(t); room--; } } }
    for (let i = 0; i < k; i++) { const q = S[i]; let a = 0, b = this.posts.length; while (a < b) { const m = (a + b) >> 1; if (this.posts[m].z < q.lo) a = m + 1; else b = m; } for (; a < this.posts.length && this.posts[a].z <= q.hi; a++) { const p = this.souls[a]; if (!p.on && !this.shut[a] && p.post!.strip.nz && (fresh || !this.shown(q.si, this.posts[a].z))) this.rise(p); } }
    // keep the streets you cannot see yet as busy as they should be; from there they walk into view
    this.tally.fill(0); for (const p of this.people) if (!p.post) this.tally[p.strip.id * 40 + min(39, max(0, floor((p.z - p.strip.z0) / 25)))]++; this.debt = min(8, this.debt + 0.2 * (0.55 + 0.9 * this.yv)); let most = fresh ? 400 : floor(this.debt); this.home = 0; for (const p of this.people) if (!p.post && p.si === this.ysi) this.home++;
    for (let i = 0; i < k && most > 0; i++) { const q = S[i], c0 = floor((max(q.lo, g.streets[q.si].z0) - g.streets[q.si].z0) / 25); for (let s = 0; s < 2; s++) { const t = g.strips[q.si * 2 + s]; if (!t.nz) continue; const D = STREET[t.st.zone.id].walk * 25 / 200 * this.density; for (let c = c0; c < 28 && most > 0; c++) { let lo = max(t.lo, t.z0 + c * 25), hi = min(t.hi, t.z0 + c * 25 + 25, q.hi); const all = hi - lo; if (!fresh) { if (hi > q.b + 9) lo = max(lo, q.b + 9); else if (lo < q.a - 9) hi = min(hi, q.a - 9); } /* only the part you cannot see, but the whole of it: waiting for a block to be hidden from end to end left the busy streets empty when you rode in */ if (lo >= hi - 3) { if (lo > q.hi) break; continue; } if (lo < q.lo || (!fresh && (this.shown(q.si, lo) || this.shown(q.si, hi) || this.shown(q.si, (lo + hi) / 2)))) continue; const id = t.id * 40 + min(39, c), want = floor(D * (0.45 + 1.1 * hash(id * 13 + (fresh ? 0 : this.epoch >> 6))) * all / 25 + hash(id * 7 + (this.epoch >> 6))); if (this.tally[id] >= want || this.people.length > (i ? 260 : 290)) continue; most--; if (!fresh) this.debt--; this.tally[id] += this.bring(t, lo, hi, fresh); if (fresh && this.tally[id] < want) c--; } } }
    this.fresh = false; // the friend who is late
    for (const p of this.people) if (p.plan === 'wait' && !p.friend && this.now > p.friendAt && p.friendAt > 0) this.send(p);
  }
  private awake(si: number, z: number) { for (let i = 0; i < this.nseg; i++) { const q = this.segs[i]; if (q.si === si && z >= q.lo - 2 && z <= q.hi + 2) return true; } return false; }
  /** could you see somebody standing here? */
  shown(si: number, z: number) { for (let i = 0; i < this.nseg; i++) { const q = this.segs[i]; if (q.si === si && z > q.a - 6 && z < q.b + 6) return true; } return false; }
  private reset() { for (let i = this.people.length - 1; i >= 0; i--) this.sleep(this.people[i], i); }
  private sleep(p: Soul, i: number) { p.on = false; p.gone = this.now; this.people[i] = this.people[this.people.length - 1]; this.people.pop(); this.leave(p); this.part(p); if (p.friend) { if (p.friend.friend === p) { p.friend.friend = null; p.friend.friendAt = 0; } p.friend = null; } p.gaze = 0; p.gazeAt = null; p.want.look = null; p.want.act = 'none'; if (!p.post) this.idle.push(p); }
  /** give up a stool or a place at the wall */
  private leave(p: Soul) { if (p.slot >= 0) { if (this.slots[p.slot].by === p.id) this.slots[p.slot].by = -1; p.slot = -1; } }
  /** leave the people you were walking with; the next one leads */
  private part(p: Soul) { if (p.leader) { const l = p.leader.party; l.splice(l.indexOf(p), 1); if (!l.length) { p.leader.chat = null; } this.drop(p.leader.own, p); p.leader = null; p.chat = null; } else if (p.party.length) { const [n, ...rest] = p.party; for (const q of p.party) { q.leader = null; q.chat = null; } p.party.length = 0; p.chat = null; n.way = p.way; for (const q of rest) this.join(n, q); if (n.goal === 'none' && n.mode === 'walk') this.choose(n); } }
  private drop(c: Chat, p: Soul) { const i = c.who.indexOf(p); if (i >= 0) c.who.splice(i, 1); c.speaker = 0; }
  private join(a: Soul, b: Soul) { b.leader = a; b.party.length = 0; a.party.push(b); b.flank = a.party.length > 1 ? -a.party[0].flank : b.roll() < 0.5 ? 1 : -1; const c = a.own; if (!a.chat) { c.who.length = 0; c.who.push(a); c.until = 0; } a.chat = b.chat = c; c.who.push(b); this.leave(b); b.goal = 'none'; b.plan = 'pass'; }
  private set(p: Soul, s: Strip, x: number, z: number, h: number) { p.strip = s; p.st = s.st; p.si = s.si; p.want.ground = this.floor[s.si]; p.side = s.side; p.x = x; p.z = z; p.h = p.goH = p.want.heading = h; p.v = p.va = p.wr = 0; p.want.speed = 0; p.turning = false; p.y = this.ground.height(s.st, x, z); p.path.until = -1; p.path.n = 0; p.hopped = 0; p.step = 0; }
  /** nobody whose place is on the pavement may shut it: a step to one side, or not tonight */
  private fits(q: Post): boolean {
    const s = q.strip, g = this.ground, open = (U: number) => { let n = 0; for (let k = 0; k < 9; k++) { const z = q.z + (k - 4) * 0.12, d = sqrt(max(0, 0.54 * 0.54 - (z - q.z) ** 2)); let ok = false; for (let i = 0; i < s.nu && !ok; i++) { const u = (i + 0.5) * 0.2; ok = abs(u - U) > d && s.clear[clamp(floor((z - s.lo) / 0.2), 0, s.nz - 1) * s.nu + i] >= 24; } if (ok) n++; } return n === 9; }; const u = abs(q.x) - s.half; if (q.sit !== 'stand' || open(u)) return true;
    for (const d of [0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6]) { const x = s.side * (s.half + u + d); if (u + d > 0.25 && u + d < s.wide - 0.2 && g.room(s, x, q.z) >= 0.19 && open(u + d)) { q.x = x; return true; } } const j = clamp(floor((q.z - s.lo) / 0.2), 0, s.nz - 1) * s.nu; for (let i = 0; i < s.nu; i++) if (s.flow[j + i] === 3) return false; return true; // it is shut already
  }
  private rise(p: Soul) { const q = p.post!, c = p.chat; if (!p.strip && !this.fits(q)) { this.shut[p.id] = 1; return; } p.on = true; this.people.push(p); if (this.now - p.gone > 25 || !p.strip) { this.set(p, q.strip, q.x, q.z, q.h); p.tx = q.x; p.tz = q.z; p.until = this.now + p.roll() * 8; p.beat = this.now + 2 + p.roll() * 12; } p.mode = 'at'; p.goal = 'none'; p.want.sit = q.sit; p.sitting = q.sit !== 'stand'; p.sitT = 9; p.seat = q.seat; p.mindAt = this.now + p.roll() * 0.3; p.steerAt = this.now + p.roll() * 0.2; p.spot = this.now; p.mood = p.base; if (c && this.now > c.until + 5) c.until = this.now + p.roll() * 4; this.fade(p); }
  /** what they remember of you wears off */
  private fade(p: Soul) { const t = this.now - p.lastMet; if (t > 0 && p.warm > 0) p.warm *= Math.exp(-max(0, this.now - max(p.lastMet, p.gone)) / 520); if (t > 1500) { p.met = 0; p.seen = false; } }

  /** somebody (or two or three together) comes along, out of sight. Returns how many */
  private bring(s: Strip, lo: number, hi: number, fresh: boolean): number {
    const p = this.pick(s); if (!p) return 1; const z = lo + this.r() * (hi - lo), Z = STREET[s.st.zone.id]; let way = (this.r() < 0.5 ? 1 : -1) as -1 | 1; if (!fresh && this.r() < (this.home > Z.walk * 1.5 * this.density ? 0.3 : 0.72)) { const near = s.si === this.ysi ? this.yz : s.z0 + (this.linkedAt(s.si) ? s.st.L : 0); way = near > z ? 1 : -1; } // most of them are coming this way, or you would never meet them
    if (!this.enter(p, s, z, way)) return 1; let n = 1; if (p.who.role !== 'office' && this.r() < Z.pairs) { const m = this.r() < 0.22 ? 2 : 1; for (let k = 0; k < m; k++) { const q = this.pick(s, p.who.role); if (q && this.enter(q, s, p.z - way * (0.7 + k * 0.6), way, p.x + (this.r() - 0.5))) { this.join(p, q); n++; } } } this.choose(p); return n;
  }
  /** is the end you would come from the top end of this street? */
  private linkedAt(si: number) { const n = this.ground.nodeOf; return n[si * 2 + 1] === n[this.ysi * 2] || n[si * 2 + 1] === n[this.ysi * 2 + 1]; }
  private pick(s: Strip, role?: Role): Soul | null { const w = STREET[s.st.zone.id].who; let best = -1, m = -1e9; for (let k = 0; k < 12 && this.idle.length; k++) { const i = floor(this.r() * this.idle.length), p = this.idle[i], a = this.now - p.gone, f = role ? (p.who.role === role ? 1 : 0) : (w[p.who.role] ?? 0) / (SHARE[p.who.role] ?? 1); const u = this.r(); if (a < 7 || !f) continue; const q = Math.log(u + 1e-9) / (f * (p.si === s.si && p.strip && a < 900 ? 8 : 1)); if (q > m) { m = q; best = i; } } if (best < 0) return null; const p = this.idle[best]; this.idle[best] = this.idle[this.idle.length - 1]; this.idle.pop(); return p; }
  private enter(p: Soul, s: Strip, z: number, way: -1 | 1, x?: number): boolean {
    let ok = false, u = 0; for (let k = 0; k < 10 && !ok; k++) { u = k === 0 && x !== undefined ? x * s.side - s.half : 0.3 + this.r() * (s.wide - 0.6); if (k > 4) z += (this.r() - 0.5) * 1.6; const X = s.side * (s.half + u); if (z < s.lo + 0.5 || z > s.hi - 0.5 || this.ground.room(s, X, z) < 0.3 || !this.ground.on(s, X, z, way) || !this.ground.on(s, X, z, -way) || (!this.fresh && this.shown(s.si, z))) continue; ok = true; for (const q of this.people) if (q.si === s.si && abs(q.z - z) < 0.75 && abs(q.x - X) < 0.75) { ok = false; break; } }
    if (!ok) { p.gone = this.now - 3; this.idle.push(p); return false; }
    this.set(p, s, s.side * (s.half + u), z, way > 0 ? 0 : PI); this.fade(p); p.on = true; p.mode = 'walk'; p.plan = 'go'; p.goal = 'end'; p.way = way; p.lane = 0.15 + p.roll() * 0.7; p.want.sit = 'stand'; p.sitting = false; p.sitT = 9; p.v = p.pace * 0.9; p.leader = null; p.party.length = 0; p.chat = null; p.slot = -1; p.friend = null; p.until = this.now + 6 + p.roll() * 30; p.stuck = 0; p.times = 0; p.beat = this.now + 4 + p.roll() * 14; p.mood = p.base; p.mindAt = this.now + p.roll() * 0.3; p.steerAt = this.now; p.spot = this.now; p.eyes = 0; const t = this.now - p.gone; p.hunger = clamp(p.hunger + t * 0.0006, 0, 1); p.tired = clamp(p.tired - t * 0.001, 0, 1); this.people.push(p); return true;
  }
  /** the friend sets off to meet them */
  private send(p: Soul) { p.friendAt = -1; for (let i = 0; i < this.nseg; i++) { const q = this.segs[i]; if (q.si !== p.si) continue; for (const e of [0, 1]) { const z = e ? min(q.hi - 3, p.strip.hi - 2) : max(q.lo + 3, p.strip.lo + 2); if (this.shown(p.si, z)) continue; const f = this.pick(p.strip); if (!f || !this.enter(f, p.strip, z, e ? -1 : 1)) continue; f.plan = 'meet'; f.friend = p; p.friend = f; f.goal = 'spot'; f.tx = p.x; f.tz = p.z + (e ? 0.95 : -0.95); f.way = e ? -1 : 1; f.until = this.now + 400; f.late = 0.7; return; } } }

  // ================================================================ who is beside whom
  private index() {
    for (let i = 0; i < this.nused; i++) this.zHead[this.used[i]] = null; this.nused = 0; this.nHead.fill(null); const g = this.ground;
    for (const p of this.people) { const b = clamp(floor(p.z / 4.5), 0, this.zHead.length - 1); if (!this.zHead[b]) this.used[this.nused++] = b; p.nextZ = this.zHead[b]; this.zHead[b] = p; const e = p.z - p.st.z0 < p.st.L / 2 ? 0 : 1, d = e ? p.st.z0 + p.st.L - p.z : p.z - p.st.z0; p.nd = d; if (d < NODE) { g.toNode(p.si, e, p.x, p.z, N3); p.nx = N3[0]; p.nz = N3[1]; p.nq = N3[2]; p.node = g.nodeOf[p.si * 2 + e]; p.nextN = this.nHead[p.node]; this.nHead[p.node] = p; } else p.node = -1; }
  }
  /** fill NB with everybody within R of p, seen from p's own road space */
  private gather(p: Soul, R: number) {
    let n = 0; const RR = R * R; if (p.node >= 0 && p.nd < 20) { const c = C4[p.nq], s = S4[p.nq]; for (let q = this.nHead[p.node]; q; q = q.nextN) { if (q === p) continue; const a = q.nx - p.nx, b = q.nz - p.nz; if (a * a + b * b > RR || n >= CAP) continue; const t = (q.nq - p.nq) * PI / 2; NB[n] = q; NX[n] = c * a - s * b; NZ[n] = s * a + c * b; NH[n] = q.h + t; n++; } }
    else { const b = floor(p.z / 4.5); for (let k = b - 1; k <= b + 1; k++) for (let q = this.zHead[k] ?? null; q; q = q.nextZ) { if (q === p) continue; const dx = q.x - p.x, dz = q.z - p.z; if (dx * dx + dz * dz > RR || n >= CAP) continue; NB[n] = q; NX[n] = dx; NZ[n] = dz; NH[n] = q.h; n++; } }
    NN = n; return n;
  }
  /** q's place seen from p: far.x, far.z away and facing far.h. False if there is no telling */
  private rel(p: Soul, q: Soul) { if (p.si === q.si) { far.x = q.x - p.x; far.z = q.z - p.z; far.h = q.h; return true; } if (p.node >= 0 && p.node === q.node) { const a = q.nx - p.nx, b = q.nz - p.nz, c = C4[p.nq], s = S4[p.nq]; far.x = c * a - s * b; far.z = s * a + c * b; far.h = q.h + (q.nq - p.nq) * PI / 2; return true; } return false; }

  // ================================================================ getting there
  /** which way they would like to go this moment, before anybody is in the way: go_.h, go_.v, go_.w (which way along must stay open), go_.d (how far) */
  private aim(p: Soul) {
    go_.h = p.want.heading; go_.v = 0; go_.w = 0; go_.d = 9; const s = p.strip, u = p.x * p.side - p.strip.half, hurry = STREET[p.st.zone.id].hurry;
    if (p.mode === 'cross') { const to = -p.th * (s.half + 0.42); go_.h = atan2((to - p.x) * 1, (p.tz - p.z) * 0.5); go_.v = p.crossV; return; }
    if (p.mode === 'round') { const k = p.step, w = p.way, a = w > 0 ? p.tx : p.tz, b = w > 0 ? p.tz : p.tx; let U = -0.36, dz = (b - w * 0.2 - p.z) * w; if (k === 1) { dz = 0.22; if (u < -0.12) p.step = 2; } else if (k === 2) { if (dz < 0.3) p.step = 3; } else { U = 0.42; dz = 0.3; if (u > 0.2) { p.mode = 'walk'; p.step = 0; p.since = this.now; } } void a; go_.h = atan2(p.side * (U - u), max(0.22, dz) * w); go_.v = p.pace * 1.1; return; }
    if (p.mode !== 'walk') { if (p.goal === 'spot') { const dx = p.tx - p.x, dz = p.tz - p.z, d = sqrt(dx * dx + dz * dz); if (d > 0.14) { go_.h = atan2(dx, dz); go_.v = d < 0.6 * p.v + 0.05 ? 0 : min(0.62, p.pace * 0.6); go_.d = d; } else p.goal = 'none'; } return; }
    if (p.leader && this.follow(p)) return; let v = p.pace * (p.leader ? 1.25 : 1) * (0.55 + 0.45 * hurry + (hurry - 1) * 0.2) * (1 + 0.28 * (p.late - 0.35) + 0.08 * p.mood) * (1 - 0.14 * p.tired) * p.crossV; if (p.party.length) for (const q of p.party) if (q.on && this.rel(p, q)) { const back = -(far.x * sin(p.h) + far.z * cos(p.h)); if (back > 1.6 || far.x * far.x + far.z * far.z > 7) v *= 0.55; else v = min(v, q.pace * 1.02); } if (u < 0) { go_.h = atan2(p.side * 0.8, p.way * 0.5); go_.v = v; return; }
    // something fills the pavement: go round it by the road, when that is clear
    const w = p.way, spot = p.goal === 'spot' || p.goal === 'kerb'; let stop = 1e9; for (const q of s.round) { const a = w > 0 ? q.a : q.b, d = (a - p.z) * w; if (d < -0.3 || d > 12 || (spot && (p.tz - a) * w < 0.4)) continue; stop = min(stop, d); if (d > 5) continue; const du = 0.3 - u; if (d < 0.35 && abs(du) < 0.25) { go_.v = 0; go_.h = p.v > 0.1 ? p.h : atan2(-p.side * 0.8, -w); if (this.clear(p, q.a, q.b)) { p.mode = 'round'; p.step = 1; p.tx = q.a; p.tz = q.b; p.backed = -9; if (spot) p.goal = 'end'; p.since = this.now; } else if (p.backed < 0) p.backed = this.now + 7 + 9 * p.who.traits.patience; else if (this.now > p.backed && !p.leader) { p.backed = -9; this.leave(p); p.goal = 'end'; p.way = -w as 1 | -1; } return; } go_.v = this.toward(p, p.side * (s.half + 0.3), a, false) < 0.62 * p.v + 0.05 ? 0 : v * 0.9; return; }
    if (spot) { const dx = p.tx - p.x, dz = p.tz - p.z, d = sqrt(dx * dx + dz * dz); p.way = dz > 0 ? 1 : -1; if (abs(dz) > 9) { this.toward(p, p.side * (s.half + clamp(p.lane * s.wide, 0.35, s.wide - 0.35)), p.z + p.way * min(8, stop), true); go_.v = v; return; } this.toward(p, p.tx, p.tz, false); if (d < 0.1) go_.h = p.h; const off = d > 0.3 ? abs(wrap(go_.h - p.h)) : 0; go_.d = d; go_.v = d < 0.572 * p.v + max(0, p.va) / 12 + 0.03 || d < 0.08 ? 0 : v * (off > 0.35 && d < 1.2 ? 0.3 : 1) * min(1, 0.4 + d * 0.6); return; }
    const e = w > 0 ? 1 : 0, l = s.links[e], left = w > 0 ? s.hi - p.z : p.z - s.lo; let U = clamp(p.lane * s.wide, 0.35, s.wide - 0.35), Z = p.z + w * min(8, stop);
    if (l && l.corner && s.main[e]) { const G = s.gate[e * 2] + (s.gate[e * 2 + 1] - s.gate[e * 2]) * clamp(p.lane, 0.2, 0.8), dz = G - p.z; if (dz * w < 3.4) { go_.h = atan2(p.side * (s.wide + 1.2 - u), dz); go_.v = v * 0.95; return; } if ((Z - G) * w > 0) Z = G; }
    else if (l && !l.corner && left < 8) U = clamp(U, l.to.half - s.half + 0.4, l.to.half - s.half + l.to.wide - 0.4);
    if (left < 1.6) { go_.w = w; go_.h = atan2(p.side * (U - u), w * 3); go_.v = v; return; } Z = clamp(Z, s.lo + 0.3, s.hi - 0.3); this.toward(p, p.side * (s.half + U), Z, true); go_.v = v;
  }
  /** go_.h: the way to walk now to get there in the end, round whatever stands between. go_.d: how far, straight. Returns go_.d */
  private toward(p: Soul, tx: number, tz: number, row: boolean): number {
    const s = p.strip, w = p.path, dx = tx - p.x, dz = tz - p.z, d = sqrt(dx * dx + dz * dz); go_.d = row ? 9 : d; go_.h = row ? atan2(dx * 0.4, dz) : d > 0.1 ? atan2(dx, dz) : p.h; if (!row && d < 0.5) return d; if (!s.nz || p.z < s.lo || p.z > s.hi) return go_.d;
    const moved = row ? abs(w.tx - tx) > 0.3 || (abs(w.tz - p.z) < 4 && abs(w.tz - tz) > 0.5) || (w.tz - p.z) * dz < 0 : abs(w.tx - tx) + abs(w.tz - tz) > 0.35; if (w.until < this.now || w.row !== row || moved) { if (this.plans <= 0) { if (!w.n || w.row !== row || moved) return go_.d; } else { this.plans--; this.standing(p, min(p.z, tz) - 1, max(p.z, tz) + 1); route(s, w, p.x, p.z, tx, tz, row); w.until = this.now + (p.stuck > 0.5 ? 0.9 : p.d < 60 ? 2.2 : 4) * (0.8 + 0.4 * p.roll()); } }
    if (w.n > 1) { const k = ahead(this.ground, s, w, p.x, p.z), X = w.x[k] - p.x, Z = w.z[k] - p.z; if (X * X + Z * Z > 0.01 && !(k === w.n - 1 && !row && w.ok)) go_.h = atan2(X, Z); if (!row && k < w.n - 1) go_.d = max(go_.d, 1.2); } return row ? 9 : d;
  }
  private standing(p: Soul, a: number, b: number) { let n = 0; for (let k = max(0, floor(a / 4.5)); k <= b / 4.5; k++) for (let q = this.zHead[k] ?? null; q; q = q.nextZ) if (q !== p && q.strip === p.strip && q.v < 0.1 && n < 64) { STAND.x[n] = q.x; STAND.z[n++] = q.z; } STAND.n = n; }
  /** beside whoever they are with, or behind when there is no room. False: too far off, walk like anybody else */
  private follow(p: Soul): boolean {
    const l = p.leader!; if (!this.rel(p, l)) { if (p.si !== l.si) { this.part(p); p.goal = 'end'; } return false; } const d = sqrt(far.x * far.x + far.z * far.z), sk = p.strip === l.strip; if (d > 16) { this.part(p); p.goal = 'end'; p.plan = 'go'; return false; }
    if (l.mode === 'round' || p.strip.round.some((q) => (q.a - p.z) * (q.b - p.z - far.z) < 0 && sk && d > 1.2)) { p.goal = 'end'; if (sk) p.way = far.z > 0 ? 1 : -1; if (l.mode !== 'walk' && d < 2) { go_.v = 0; return true; } return false; }
    if (sk && l.mode !== 'cross' && (d > 2.4 || (p.stuck > 0.6 && d > 1))) { go_.v = min(p.top * 0.96, max(l.v, p.pace) * 1.12); if (this.toward(p, l.mode === 'kerb' ? l.x + p.side * 0.8 : l.x, l.z, false) < 0.9) go_.v = 0; return true; }
    if (l.mode === 'kerb' || l.mode === 'cross') { if (l.mode === 'cross' && sk && p.x * p.side - p.strip.half < 1) { if (l.th === p.side && abs(l.x - p.x) > (abs(p.tz - l.tz) < 0.5 ? 1.5 : 0.25)) { p.mode = 'cross'; p.th = l.th; p.crossV = l.crossV; p.since = this.now; } go_.v = 0; go_.h = l.h; return true; } if (!sk) { p.mode = 'walk'; go_.v = 0; go_.h = p.h; return true; } let z = l.tz, out = 1.15; for (let k = 0; k < 4; k++) { const q = l.tz + p.flank * SIDE[k], m = p.side * (p.strip.half + 0.36); if (this.ground.room(p.strip, m, q) > 0.3 && this.ground.room(this.ground.strips[p.strip.id ^ 1], -m, q) > 0.3) { z = q; out = 0.38; break; } } p.tz = z; const x = p.side * (p.strip.half + out), dx = x - p.x, dz = z - p.z, q = sqrt(dx * dx + dz * dz); go_.d = q; go_.h = q > 0.2 ? atan2(dx, dz) : l.h; go_.v = q < 0.6 * p.v + 0.1 ? 0 : p.pace; return true; }
    const go = l.want.speed > 0.1 && l.mode === 'walk', h = go ? wrap(l.goH + far.h - l.h) : far.h, fx = sin(h), fz = cos(h), X = p.x + far.x, Z = p.z + far.z; const wide = go ? 0.64 : 0.74; let ax = X + cos(h) * p.flank * wide, az = Z - sin(h) * p.flank * wide;
    if (go) { const g = this.ground; if (g.room(p.strip, ax, az) < 0.25 || g.room(p.strip, ax + fx, az + fz) < 0.25 || g.room(p.strip, ax + fx * 2, az + fz * 2) < 0.22) { ax = X - fx * 1.0 + cos(h) * p.flank * 0.12; az = Z - fz * 1.0 - sin(h) * p.flank * 0.12; } const along = (ax - p.x) * fx + (az - p.z) * fz; go_.h = atan2(ax + fx * 1.3 - p.x, az + fz * 1.3 - p.z); go_.v = clamp(l.v + along * 0.9, 0, p.top * 0.96); if (along < -0.5) { go_.v = min(go_.v, l.v * 0.5); go_.h = h; } return true; }
    if (p.slot >= 0) { const q = this.slots[p.slot]; ax = q.x; az = q.z; } else if (this.ground.room(p.strip, ax, az) < 0.24) { ax = X - cos(h) * p.flank * wide; az = Z + sin(h) * p.flank * wide; if (this.ground.room(p.strip, ax, az) < 0.24) { ax = X - fx * 0.8; az = Z - fz * 0.8; } } const dx = ax - p.x, dz = az - p.z, q = sqrt(dx * dx + dz * dz); go_.d = q; if (q > (p.v < 0.05 && d > 0.56 ? 0.4 : 0.15)) { go_.h = atan2(dx, dz); go_.v = q < 0.6 * p.v + 0.05 ? 0 : p.pace * 0.8; } else { go_.h = p.slot >= 0 ? this.slots[p.slot].h : atan2(X + fx * 0.9 - p.x, Z + fz * 0.9 - p.z); go_.v = 0; } return true;
  }

  /** choose a way through: a dozen headings, each judged by what is solid, who is coming, and how far it is from where they meant to go */
  private steer(p: Soul) {
    if (p.sitting || p.sitT < 1.3) { p.want.speed = 0; return; } this.aim(p); if (go_.v <= 0.01) { p.want.speed = 0; if (p.mode !== 'at' || p.goal === 'spot') { p.want.heading = go_.h; p.goH = go_.h; } return; }
    const g = this.ground, n = this.gather(p, p.mode === 'at' ? 1.6 : 4.4), s = p.strip, own = p.x * p.side - s.half, free = p.mode === 'walk' && own >= 0, tight = go_.d < 1.1 ? 0.12 : 0.2, here = free ? g.room(s, p.x, p.z) : 9; let best = 1e9, bh = go_.h, bv = go_.v, breach = 9, bt = 9, bi = -1; const patient = p.secret === 'after' && !p.seen;
    for (let k = 0; k < TRY.length; k++) {
      if (p.mode === 'at' && k > 2) break; const h = go_.h + TRY[k], sx = sin(h), sz = cos(h), turn = abs(wrap(h - p.goH)); let c = abs(TRY[k]) * 0.95 + turn * 0.32 + (k > 8 && p.stuck < 1.2 ? 1.3 : 0), reach = 9; if (c > best) continue;
      if (free) for (let j = 0; j < 6; j++) { const d = STEP[j]; if (d > go_.d + 0.1) break; const X = p.x + sx * d, Z = p.z + sz * d, q = g.room(s, X, Z); if (q < tight && !(j === 0 && q >= here && q >= 0)) { reach = d; c += (3.3 - d) * 1.5; break; } if (q < 0.42) c += (0.42 - q) * 0.9; if (go_.w && j > 1 && !g.on(s, X, Z, go_.w)) { c += (3.3 - d) * 0.8; break; } if (Z < s.lo || Z > s.hi) break; }
      let tm = 9, who_ = -1; const vx = sx * go_.v, vz = sz * go_.v; for (let i = 0; i < n; i++) { const q = NB[i], mate = q.leader === p || p.leader === q || (p.leader && p.leader === q.leader), wx = sin(NH[i]) * q.v - vx, wz = cos(NH[i]) * q.v - vz, ww = wx * wx + wz * wz, t = ww < 1e-4 ? 0 : clamp(-(NX[i] * wx + NZ[i] * wz) / ww, 0, 3); if (t <= 0) continue; // already drawing apart
        const ax = NX[i] + wx * t, az = NZ[i] + wz * t, d = sqrt(ax * ax + az * az), now = sqrt(NX[i] * NX[i] + NZ[i] * NZ[i]), hard = min(p.r + q.r + 0.02, now - 0.04), R = max(hard, min(now - 0.02, hard + (mate ? 0.04 : q.v > 0.2 ? 0.18 : 0.11))); if (d > R + 0.28) continue; const near = d < hard ? 1.25 : d < R ? 0.9 : 0.8 * (R + 0.28 - d) / 0.28; if (d < hard && t < tm) { tm = t; who_ = i; } c += near * (mate ? 1.1 : 1.9) * (1.2 - t / 3); if (!mate && TRY[k] > 0.05 && q.v > 0.3 && NX[i] * sx + NZ[i] * sz > 0.4 && cos(NH[i] - h) < -0.3) c += 0.14; } // people here pass on the left
      if (c < best) { best = c; bh = h; breach = reach; bt = tm; bi = who_; }
    }
    if (breach < go_.v * 0.572 + 0.45) bv = min(bv, max(0, (breach - 0.28) * 1.3)); if (bi >= 0 && bt < 1.5) { const q = NB[bi], ahead = cos(NH[bi] - bh) * q.v, d = sqrt(NX[bi] ** 2 + NZ[bi] ** 2) - p.r - q.r - 0.04; bv = min(bv, max(0, max(0, ahead) + d * (patient ? 0.5 : 0.9))); if (patient && ahead < -0.2) bv = 0; if (p.gaze === 0 && !p.leader && bt < 1.1 && p.v > 0.5 && p.want.act === 'none' && p.roll() < 0.5) this.lookAt(p, q, 0.45 + p.roll() * 0.4); } const off = abs(wrap(bh - p.h)); if (off > 0.45) bv *= max(0.14, 1 - (off - 0.45) * (go_.d < 1.5 ? 1.5 : 1.05)); // slow down to turn, as people do
    if (p.mode === 'cross' && bt > 0.5) bv = max(bv, go_.v * 0.8); p.goH = p.want.heading = bh; p.want.speed = bv; if (p.mode === 'walk') p.stuck = p.v < 0.12 && go_.v > 0.3 ? p.stuck + (this.now - p.nudge > 0.4 ? 0.1 : this.now - p.nudge) : max(0, p.stuck - 0.05); p.nudge = this.now;
  }

  /** the body, every frame; then nobody is inside a wall or inside anybody else */
  private body(p: Soul, dt: number) {
    const ox = p.x, oz = p.z, g = this.ground; walk(p, dt); if (p.want.speed === 0 && p.v < 0.002) p.v = p.va = 0; if (p.ease && (p.mode === 'halt' || p.sitting) && !this.gather(p, 0.52)) { const dx = p.tx - p.x, dz = p.tz - p.z, d = sqrt(dx * dx + dz * dz), k = d < 0.004 ? 0 : min(1, 0.16 * dt / d); p.x += dx * k; p.z += dz * k; if (d < 0.004) p.ease = false; }
    if (!p.sitting && (p.v > 0 || p.x !== ox || p.z !== oz || p.mode === 'cross')) {
      if (this.gather(p, 0.75)) { let px = 0, pz = 0; for (let i = 0; i < NN; i++) { const q = NB[i], d = max(1e-3, sqrt(NX[i] ** 2 + NZ[i] ** 2)), R = p.r + q.r + 0.09, dx = NX[i] + ox - p.x, dz = NZ[i] + oz - p.z, e = max(1e-3, sqrt(dx * dx + dz * dz)); if (e >= R || (e > d && e > TOUCH + 0.03)) continue; const push = min(R - e, 0.02 + (e < TOUCH + 0.05 ? 0.9 : 0.32) * dt); px -= dx / e * push; pz -= dz / e * push; } p.x += px; p.z += pz; }
      if (p.mode === 'round') { const m = p.strip.half - 0.44; if (abs(p.x) < m) p.x = p.side * m; } if (p.mode !== 'cross' && p.mode !== 'at') { const s = p.strip, a = g.room(s, ox, oz), b = g.room(s, p.x, p.z), lim = p.slot >= 0 && abs(this.slots[p.slot].z - p.z) < 1.2 ? 0.1 : 0.17; if (lim < 0.12 && b >= 0 && b < 0.2 && (p.x !== ox || p.z !== oz)) { const m = p.side, e = g.dist(s, p.z, p.x * m - s.half); if (e < 0.12 && e < g.dist(s, oz, ox * m - s.half) - 1e-4) { p.x = ox; p.z = oz; p.v *= 0.8; p.ease = false; } } // close work, beside a stool: measured, not looked up
      if (b < lim && b < a && (b >= 0 || p.mode !== 'round')) { if (g.room(s, p.x, oz) >= min(a, lim)) { p.z = oz; p.v *= 0.94; } else if (g.room(s, ox, p.z) >= min(a, lim)) { p.x = ox; p.v *= 0.94; } else { p.x = ox; p.z = oz; p.v *= 0.8; } } }
      this.hop(p);
    }
    const y = g.height(p.st, p.x, p.z), d = clamp(y - p.y, -0.9 * dt, 0.9 * dt); p.y += d; p.mood += clamp((p.gaze === 1 ? p.eyes : p.base) - p.mood, -0.8 * dt, 1.3 * dt); p.want.mood = clamp(p.mood, -1, 1); p.want.tired = p.tired * 0.7;
    // eyes
    if (p.gaze && this.now > p.gazeEnd) { p.gaze = 0; p.gazeAt = null; } if (p.gaze === 0) p.want.look = null; else if (p.gaze === 1) { if (this.youFrom(p)) p.lookTo(you_.x, EYE, you_.z); else p.gaze = 0; } else if (p.gaze === 2) { const q = p.gazeAt!; if (q.on && this.rel(p, q)) p.lookTo(p.x + far.x, q.head, p.z + far.z); else p.gaze = 0; } else p.lookTo(p.gx, p.gy, p.gz);
  }
  /** round the corner: the same spot on the ground, in the next street's road space */
  private hop(p: Soul) {
    const s = p.strip, u = p.x * p.side - s.half, e = p.z < (s.z0 + s.z1) / 2 ? 0 : 1, l = s.links[e]; if (!l || !l.to.nz) { if (p.z < s.lo + 0.05) p.z = s.lo + 0.05; else if (p.z > s.hi - 0.05) p.z = s.hi - 0.05; return; } const main = s.main[e], past = e ? p.z >= s.hi : p.z < s.lo;
    if (main && l.corner) { if (u <= s.wide || past) { if (past) p.z = e ? s.hi - 0.01 : s.lo + 0.01; return; } } else if (!past) return;
    const f = (x: number, z: number) => { hop_.x = l.cs * x + l.sn * (z - l.zf); hop_.z = -l.sn * x + l.cs * (z - l.zf) + l.zt; }; f(p.x, p.z); const X = hop_.x, Z = hop_.z; f(p.tx, p.tz); p.tx = hop_.x; p.tz = hop_.z; f(p.gx, p.gz); p.gx = hop_.x; p.gz = hop_.z; p.x = X; p.z = Z; p.h += l.turn; p.goH += l.turn; p.want.heading += l.turn; const t = l.to; p.path.until = -1; p.path.n = 0; p.strip = t; p.st = t.st; p.si = t.si; p.want.ground = this.floor[t.si]; p.side = t.side; p.way = l.end ? -1 : 1; p.hopped++; p.hopTurn = l.turn; p.hopX = -l.sn * l.zf; p.hopZ = -l.cs * l.zf + l.zt; if (p.goal !== 'spot' || p.plan === 'meet') p.goal = 'end'; p.steerAt = 0; const N = this.ground.nodeOf[p.si * 2 + l.end]; this.ground.toNode(p.si, l.end, p.x, p.z, N3); p.nx = N3[0]; p.nz = N3[1]; p.nq = N3[2]; p.node = N;
  }

  // ================================================================ the road
  /** those about to turn in from another street, or come straight over the junction */
  private coming(p: Soul, v: number, lag: number, to: number, dir: number): boolean {
    for (const c of this.cars) { if (c.on === p.st || c.burst > 0 || !c.st) continue; const n = c.turn ? c.turn.to : c.go && this.world.next(c.st, c.go); if (!n || n.base !== p.st) continue; const left = c.turn ? c.turn.len - c.turn.u : c.st.L - (c.s ?? 0); if (left > 45) continue; const lane = c.turn ? c.turn.x1 : -n.half * 0.5, g = n.dir; if (this.hits(p, v, lag, to, dir, lane * g, (g > 0 ? p.st.z0 : p.st.z0 + p.st.L) - g * left, g, max(c.v, 4), c.kind.l / 2 + 0.9, c.kind.w / 2 + (c.turn ? 0.8 : n.half * 0.42), c.v0 ?? 14)) return true; } return false;
  }
  /** room to step up where they are heading, the other side or back where they came from? A little along will do */
  private landing(p: Soul): boolean { const t = p.th === p.strip.side ? this.ground.strips[p.strip.id ^ 1] : p.strip, x = -p.th * (p.st.half + 0.4); for (const d of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) { const z = p.z + d; if (this.ground.room(t, x, z) < 0.26) continue; let ok = true; for (let k = max(0, floor((z - 1) / 4.5)); k <= (z + 1) / 4.5 && ok; k++) for (let q = this.zHead[k] ?? null; q; q = q.nextZ) if (q !== p && abs(q.x - x) < 0.8 && abs(q.z - z) < 0.75) { ok = false; break; } if (ok) { p.tz = z; return true; } } return false; }
  /** if they set off (or carry on) across at v, does anything reach them first? */
  private danger(p: Soul, v: number, lag: number, setting = false): boolean {
    const to = -p.th * (p.st.half + 0.1), dir = sign(to - p.x) || 1; for (const c of this.cars) { if (c.on !== p.st || c.burst > 0) continue; if (this.hits(p, v, lag, to, dir, c.x, c.z, Math.cos(c.yaw) >= 0 ? 1 : -1, c.v, c.kind.l / 2 + 0.9, c.kind.w / 2 + (c.kind.bike ? 0.95 : 0.75), c.v0 ?? 14)) return true; } if (v && this.coming(p, v, lag, to, dir)) return true;
    if (this.ysi !== p.si || !this.you) return false; /* before setting off: you may change lane, so all of your side of the road is yours */ const all = setting && this.yv > 1, w = p.st.half / 2, cx = all ? (this.yx < 0 ? -w : w) : max(-p.st.half, min(p.st.half, this.yx + this.yvx * 0.8)); return this.hits(p, v, lag, to, dir, cx, this.yz, cos(this.yh) >= 0 ? 1 : -1, this.yv, 2.2, all ? max(w + 0.9, abs(this.yx - cx) + 1.6) : 1.6, 19);
  }
  /** how much room there is between them and you as you come past, if they carry on across at v (less than nothing: back the way they came) */
  private berth(p: Soul, v: number): number {
    const t = max(0, (this.yz - p.z) * (cos(this.yh) >= 0 ? -1 : 1) - 1) / max(this.yv, 2), way = -p.th, g = min(1, t), k = v > 0 ? 0.65 * max(0, 1 - p.v / v) : v < 0 ? 0.9 : 0; return abs(p.x + way * (v > 0 ? v * max(0, t - k) + p.v * min(t, k) : v < 0 ? 0.3 * p.v + v * max(0, t - k) : (g - g * g / 2) * p.v) - max(-p.st.half, min(p.st.half, this.yx + this.yvx * min(t, 0.8))));
  }
  private hits(p: Soul, v: number, lag: number, to: number, dir: number, cx: number, cz: number, g: number, cv: number, hl: number, hw: number, top: number) {
    const d = (p.z - cz) * g; if (d < -hl || d > 190) return false; const near = max(0, d - hl), up = max(0, top * top - cv * cv) / 3.6, t1 = near < up ? (sqrt(cv * cv + 3.6 * near) - cv) / 1.8 : max(0, top - cv) / 1.8 + (near - up) / max(top, cv, 1), t2 = (d + hl) / max(0.7, cv * 0.75); const x = v ? p.x : p.x + dir * 0.57 * p.v; let a = x + dir * v * max(0, t1 - lag), b = x + dir * v * max(0, t2 - lag); if ((a - to) * dir > 0) return false; if ((b - to) * dir > 0) b = to; if (a > b) { const t = a; a = b; b = t; } return b > cx - hw && a < cx + hw;
  }
  /** is the edge of the road free long enough to walk along it from a to b? */
  private clear(p: Soul, a: number, b: number): boolean {
    const T = (b - a) / p.pace + 4, edge = p.st.half - 0.75, ok = (cx: number, cz: number, g: number, cv: number, w: number, l: number) => { if (cx * p.side < edge - w || (cv < 0.4 && (cz > b + l + 0.4 || cz < a - l - 0.4))) return true; const d = g > 0 ? a - cz : cz - b; return d + (b - a) + l < 0 || d - l > max(cv, 3) * T * 1.1; };
    for (const c of this.cars) if (c.on === p.st && c.burst <= 0 && !ok(c.x, c.z, cos(c.yaw) >= 0 ? 1 : -1, c.v < 0.4 ? c.v : max(c.v, (c.v0 ?? 8) * 0.9), c.kind.w / 2 + (c.kind.bike ? 0.6 : 0.2), c.kind.l / 2 + 0.6)) return false; if (this.ysi === p.si && !ok(this.yx, this.yz, cos(this.yh) >= 0 ? 1 : -1, this.slow > 1.2 ? 0 : max(this.yv, 4), 1.3, 1.6)) return false;
    for (const c of this.cars) { if (c.on === p.st || c.burst > 0 || !c.st) continue; const n = c.turn ? c.turn.to : c.go && this.world.next(c.st, c.go); if (!n || n.base !== p.st || n.dir * p.side > 0) continue; const left = (c.turn ? c.turn.len - c.turn.u : c.st.L - (c.s ?? 0)) + (n.dir > 0 ? a - p.st.z0 : p.st.z0 + p.st.L - b); if (left < 13 * T) return false; }
    for (const q of this.people) if (q !== p && q.si === p.si && q.side === p.side && q.mode === 'round' && q.z > a - 1 && q.z < b + 1 && q.way !== p.way) return false; return true;
  }
  /** the pavement is blocked by people: out into the road and round them, when nothing is coming */
  private slip(p: Soul): boolean {
    const s = p.strip, g = this.ground, u = p.x * p.side - s.half, w = p.way, m = p.side * (s.half + 0.3); if (u > 1 || u < 0 || g.room(s, m, p.z + w * 0.3) < 0.2 || min(p.z - s.z0, s.z1 - p.z) < 16) return false; for (let d = 2.4; d < 7; d += 0.4) { const z = p.z + w * d; if (min(z - s.z0, s.z1 - z) < 16) return false; if (g.room(s, m, z) < 0.3 || g.room(s, m, z + w * 0.5) < 0.3 || this.people.some((q) => q !== p && q.si === p.si && abs(q.x - m) < 0.75 && abs(q.z - z) < 0.9)) continue; const a = min(p.z, z), b = max(p.z, z); if (!this.clear(p, a, b)) return false; p.mode = 'round'; p.step = 1; p.tx = a; p.tz = b; p.since = this.now; p.stuck = 0; if (p.goal === 'spot' || p.goal === 'kerb') { if ((p.path.tz - z) * w < 0) { p.mode = 'walk'; return false; } this.leave(p); p.goal = 'end'; } return true; } return false;
  }
  /** find somewhere to cross: both kerbs free, clear of the corners and the columns. False: not here */
  private cross(p: Soul, z = p.z): boolean {
    const s = p.strip, t = this.ground.strips[s.id ^ 1], g = this.ground, m = s.half + 0.36; if (!t.nz || !s.nz || p.party.length > 2) return false; for (let k = 0; k < 26; k++) { const q = z + p.way * (k % 2 ? 1 : -1) * ((k + 1) >> 1) * 0.9; if (min(q - s.z0, s.z1 - q) < 27 || g.room(s, s.side * m, q) < 0.3 || g.room(t, t.side * m, q) < 0.3 || !g.on(s, s.side * m, q, 1) || !g.on(t, t.side * m, q, 1) || g.mid[s.si].some((c) => abs(c - q) < 2.8)) continue; if (this.people.some((o) => o.mode === 'kerb' && o.si === s.si && abs(o.tz - q) < 1.2 && o !== p)) continue; p.mode = 'walk'; p.goal = 'kerb'; p.tx = s.side * m; p.tz = q; p.way = q > p.z ? 1 : -1; return true; } return false;
  }

  // ================================================================ what is on their mind: people walking about
  private halt(p: Soul, plan: Plan, secs: number, h?: number) { p.mode = 'halt'; p.plan = plan; p.goal = 'none'; p.since = this.now; p.until = this.now + secs; p.want.speed = 0; if (h !== undefined) { p.want.heading = p.goH = h; } else p.want.heading = p.goH = p.h; p.th = p.want.heading; }
  private act(p: Soul, a: Act, secs: number, aim = 0, depth = 0.3) { p.want.act = a; p.want.aim = aim; p.want.depth = depth; p.actEnd = this.now + secs; }
  private lookAt(p: Soul, q: Soul, secs: number) { p.gaze = 2; p.gazeAt = q; p.gazeEnd = this.now + secs; }
  private lookHere(p: Soul, x: number, y: number, z: number, secs: number) { p.gaze = 3; p.gx = x; p.gy = y; p.gz = z; p.gazeEnd = this.now + secs; }
  /** walk on: this way until something better comes up */
  private go(p: Soul, plan: Plan = 'go') { p.mode = 'walk'; p.plan = plan; p.goal = 'end'; p.since = this.now; p.until = this.now + 9 + p.roll() * 34; p.crossV = plan === 'drift' ? 0.8 : 1; if (p.want.act === 'phone') p.want.act = 'none'; }
  /** what do I feel like? Needs, nature and what is near, with a little chance; then the best of it */
  choose(p: Soul) {
    p.want.hold = null; if (p.leader) return; const T = p.who.traits, two = p.party.length > 0, role = p.who.role; let best = 0.5 + p.late * 0.75 + p.roll() * 0.3 + (role === 'office' ? 0.25 : 0), pick: Slot | null = null, plan: Plan = T.curiosity + p.bored > 1 && role !== 'office' ? 'drift' : 'go';
    for (let k = 0; k < 2; k++) { const s = this.ground.strips[p.strip.id ^ k]; if (!s.nz) continue; for (const q of this.bySite[s.id]) { const d = (q.z - p.z) * p.way; if (d < -14 || d > 62) continue; const far = (d < 0 ? 0.25 - d * 0.03 : d * 0.007) + k * 0.3; for (const id of q.slots) { const c = this.slots[id]; if (c.by >= 0 || (two && c.mate >= 0 && this.slots[c.mate].by >= 0)) continue; let w = 0; switch (c.kind) { case 'eat': w = (p.hunger - 0.35) * 1.6; break; case 'bar': w = role === 'office' ? 0 : 0.35 + 0.35 * p.tired + 0.35 * T.nerve + 0.2 * p.alone; break; case 'look': w = 0.42 + 0.6 * p.bored * T.curiosity + (role === 'tourist' ? 0.2 : 0); break; case 'sea': w = 0.55 + 0.3 * T.patience + (two ? 0.3 : 0) + (p.secret === 'sea' ? 0.5 : 0) + 0.2 * p.bored; break; case 'wai': w = role === 'tourist' || role === 'expat' ? 0 : p.times > 90 ? 0 : 0.7; break; case 'lean': w = two ? 0 : p.tired * 1.1; break; case 'door': w = 0.2 + p.tired * 0.5 + (p.secret === 'call' ? 0.3 : 0); break; } const v = w - far + p.roll() * 0.34; if (w > 0 && v > best) { best = v; pick = c; plan = c.kind; } } } }
    if (p.roll() < 0.05 + 0.1 * p.alone && !two && best < 1 && p.late < 0.6 && p.strip.wide > 1.5) { const s = p.strip, z = p.z + p.way * (4 + p.roll() * 14), x = s.side * (s.half + (p.roll() < 0.5 ? s.wide - 0.4 : 0.5)); if (z > s.lo + 2 && z < s.hi - 2 && this.ground.room(s, x, z) > 0.34 && this.ground.on(s, x, z, 1) && this.ground.on(s, x, z, -1)) { p.mode = 'walk'; p.plan = 'wait'; p.goal = 'spot'; p.tx = x; p.tz = z; p.friend = null; p.friendAt = this.now + 8 + p.roll() * 45; p.until = this.now + 60; return; } }
    if (!pick) { this.go(p, plan); return; } /* on, the way they were going: nobody turns round in the street for nothing */ this.leave(p); p.slot = pick.id; pick.by = p.id; p.plan = plan; p.mode = 'walk'; p.since = this.now; p.until = this.now + 14 + abs(pick.z - p.z) / p.pace * 1.7 + (pick.strip === p.strip ? 0 : 40); if (two && pick.mate >= 0) { const f = p.party[0]; this.leave(f); f.slot = pick.mate; this.slots[pick.mate].by = f.id; }
    if (pick.strip !== p.strip) { if (!this.cross(p, p.z + p.way * 3)) { this.leave(p); for (const f of p.party) this.leave(f); this.go(p); } return; } this.head(p);
  }
  private head(p: Soul) { const c = this.slots[p.slot]; p.goal = 'spot'; p.tx = c.x; p.tz = c.z; p.th = c.h; p.way = c.z > p.z ? 1 : -1; p.crossV = 1; }
  /** they are there */
  private arrive(p: Soul) {
    const T = p.who.traits, c = p.slot >= 0 ? this.slots[p.slot] : null; p.ease = true; p.goal = 'none'; if (c) { const secs = c.kind === 'eat' ? 14 + p.roll() * 22 : c.kind === 'bar' ? 45 + p.roll() * 90 : c.kind === 'look' ? 4 + p.roll() * 9 * (0.5 + T.curiosity) : c.kind === 'sea' ? (22 + p.roll() * 60) * (p.secret === 'sea' ? 1.8 : 1) : c.kind === 'wai' ? 6 + p.roll() * 4 : 18 + p.roll() * 40; this.halt(p, c.kind, secs, c.h); p.beat = this.now + 1.2 + p.roll() * 1.5; return; }
    if (p.plan === 'wait') { this.halt(p, 'wait', 40 + 70 * T.patience, atan2(-p.side, p.way * 0.6)); p.beat = this.now + 2; p.friendAt = max(p.friendAt, this.now + 3); return; }
    if (p.plan === 'phone') { this.halt(p, 'phone', 6 + p.roll() * 12, atan2(-p.side, p.way * 0.8)); this.act(p, 'phone', p.until - this.now - 0.6); return; } if (p.plan === 'pause' && p.tired > 0.45) { this.halt(p, 'pause', 7 + 9 * p.tired, atan2(-p.side, p.way * 0.5)); p.tired *= 0.55; return; } this.halt(p, 'pause', 3); }
  private rouse(p: Soul) { p.want.hold = null; if (p.want.sit !== 'stand') { p.want.sit = 'stand'; p.sitting = false; p.sitT = 0; } }

  /** what is in their hands: a drink once they are sitting at a bar, a bowl once the cook has handed it over (or has had time to), nothing when they get up */
  private hands(p: Soul) {
    const w = p.want, job = p.post?.job, sat = p.sitting && p.sitT > 1.4 && this.now + 1.2 < (p.post ? 1e12 : p.until); if (p.post) { w.hold = sat && job === 'eat' ? 'bowl' : sat && job === 'drink' ? 'glass' : null; return; }
    if (p.mode !== 'halt' || this.now + 1.2 > p.until) { w.hold = null; return; } w.hold = p.plan === 'bar' && sat ? 'glass' : p.plan === 'eat' && (p.nudge === -1e6 ? this.now > p.fed : this.now - p.since > 11) ? 'bowl' : null;
  }

  private live(p: Soul, dt: number) {
    const now = this.now, T = p.who.traits; if (now > p.actEnd && p.want.act !== 'none') p.want.act = 'none'; p.hunger = min(1, p.hunger + dt * 0.0012); p.tired = clamp(p.tired + dt * (p.sitting ? -0.012 : p.v > 0.3 ? 0.0011 : -0.002), 0, 1); p.bored = min(1, p.bored + dt * 0.004); p.alone = min(1, p.alone + dt * (p.leader || p.party.length ? -0.01 : 0.0015));
    this.notice(p); if (p.chat) this.talk(p); if (p.laughAt > 0 && now > p.laughAt) { p.laughAt = 0; if (p.want.act !== 'phone') { this.act(p, 'laugh', 3.2); p.mood = min(1, p.mood + 0.4); } }
    if (p.leader) { const l = p.leader; if (p.stuck > 1.2 && l.mode === 'walk' && this.rel(p, l) && l.strip === p.strip && abs(far.z) > 2) { p.way = far.z > 0 ? 1 : -1; if (this.slip(p)) return; } if (p.stuck > 5 && l.mode === 'walk' && p.mode === 'walk') { this.part(p); p.stuck = 0; this.go(p); return; } if (p.mode === 'cross') { this.across(p); return; } if (p.slot >= 0 && l.mode === 'halt' && p.v < 0.05 && this.settled(p)) this.sit(p); else if (l.mode === 'walk' && p.sitting) this.rouse(p); if (l.mode === 'walk' && l.slot < 0 && p.slot >= 0) this.leave(p); if (p.mode === 'halt' || p.mode === 'kerb') p.mode = 'walk'; if (l.mode === 'halt' && !p.sitting && l.plan === 'sea' && p.gaze === 0 && p.roll() < 0.03) this.lookAt(p, l, 1.5 + p.roll() * 2); return; }
    switch (p.mode) {
      case 'walk': {
        if (p.stuck > 1.2 + T.patience && this.slip(p)) return;
        if (p.stuck > 2.5 + 3 * T.patience) { p.stuck = 0; if (p.roll() < 0.6) p.lane = p.roll(); else { this.leave(p); this.go(p); p.way = -p.way as 1 | -1; } }
        if ((p.goal === 'spot' || p.goal === 'kerb') && p.v < 0.12 && abs(p.tx - p.x) < 0.3 && abs(p.tz - p.z) < 0.3) { if (p.goal === 'kerb') { p.mode = 'kerb'; p.goal = 'none'; p.since = now; p.th = p.side; p.want.heading = p.goH = p.side > 0 ? -PI / 2 : PI / 2; p.until = now + 9 + 26 * T.patience; p.beat = 0; } else this.arrive(p); return; }
        if (p.plan === 'meet') { this.meeting(p); return; } if (now > p.until) { if (p.slot >= 0 || p.goal === 'kerb') { this.leave(p); for (const f of p.party) this.leave(f); } if (p.plan === 'go' || p.plan === 'drift' || p.plan === 'pass' || p.until + 1 < now) this.choose(p); else this.go(p); return; }
        this.walking(p); return;
      }
      case 'halt': this.stopped(p); this.hands(p); return;
      case 'kerb': { if (this.ysi === p.si && this.yv < 3.2 && now - p.passAt > 6 && this.youFrom(p) && abs(you_.z - p.z) < 16 && abs(you_.z - p.z) > 2.5) { p.passAt = now; p.pass = 1; p.gaze = 1; p.eyes = 0.75; p.gazeEnd = now + 2.2; p.beat = now + 2; } const wait = p.party.some((q) => q.on && !(this.rel(p, q) && far.x * far.x + far.z * far.z < 5)); if (now > p.beat) { p.beat = now + 0.9 + p.roll() * 1.3; p.times = -p.times || 1; const w = p.roll() < 0.7 ? -p.side : p.times; this.lookHere(p, p.x - p.side * 3, 1.2, p.z + w * 16, 1.6); } // look the way the traffic comes from first
        if (now - p.since > 0.9 && (!wait || now - p.since > 7) && abs(wrap(p.want.heading - p.h)) < 0.4) for (const v of [p.pace * 1.12, p.top * 0.93]) if (this.landing(p) && !this.danger(p, v, 0.7, true)) { p.mode = 'cross'; p.crossV = v; p.since = now; return; } if (now > p.until) { p.bored = 0.2; this.leave(p); for (const f of p.party) this.leave(f); this.go(p); } return; }
      case 'cross': this.across(p); return;
      case 'round': if (now - p.since > 25) p.mode = 'walk'; if (p.gaze === 0 && p.roll() < 0.1) this.lookHere(p, p.x - p.side, 1.2, p.z - p.side * 14, 0.8); return;
    }
  }
  /** on the road: carry on, hurry, or hold still and let it by */
  private across(p: Soul) {
    const now = this.now, half = p.st.half, u = -p.x * p.th - half; if (u > 0.3) { p.side = -p.th as 1 | -1; p.strip = this.ground.strip(p.si, p.side); p.mode = 'walk'; p.goal = 'end'; p.since = this.now; p.crossV = 1; if (p.slot >= 0) this.head(p); else if (p.plan === 'meet' && p.friend) p.goal = 'end'; else if (!p.leader) this.go(p); for (const _ of p.party) p.crossV = 0.7; return; }
    const a = p.pace * 1.12, b = p.top * 0.95; if (!this.danger(p, a, lag(p, a))) p.crossV = a; else if (!this.danger(p, b, lag(p, b))) p.crossV = b; else if (!this.danger(p, 0, 0) && !(this.ysi === p.si && !!this.you && this.yv > 1 && p.v > 0.6 && (this.yz - p.z) * (cos(this.yh) >= 0 ? 1 : -1) < 0 && abs(this.yz - p.z) < this.yv * 2.6)) p.crossV = 0; else if (this.ysi === p.si && !!this.you && this.yv > 1 && abs(this.yz - p.z) < 60 && (this.yz - p.z) * (cos(this.yh) >= 0 ? 1 : -1) < 1) { /* you surprised them: whatever leaves you the most room. They keep to what they have begun; standing still counts for little while you still have time to steer at them; and nobody turns round once it is too late, since turning takes a second and they walk the wrong way while they do it */ const away = abs(this.yz - p.z) / this.yv, o = min(this.berth(p, 0), away > 1.2 ? 0.75 : 9) + (p.crossV < 0.1 ? 0.35 : 0), n = this.berth(p, b) + (p.v > 0.6 && p.crossV > 0.1 ? 0.35 : 0), k = now - p.turned > 2.5 && away > (abs(p.v) > 0.5 ? 2.4 : 1.6) ? this.berth(p, -b) - 0.4 : -1; if (k > o && k > n) { p.turned = now; p.th = -p.th; p.crossV = b; this.landing(p); } else p.crossV = n >= o ? b : 0; } else if (p.x * p.th > half - 2.7 && now - p.turned > 4) { p.turned = now; p.th = -p.th; if (this.danger(p, b, 1.9)) { p.th = -p.th; p.crossV = p.v < 0.25 ? 0 : b; } else { p.crossV = b; this.landing(p); } } else p.crossV = p.v < 0.25 ? 0 : b; /* back to the kerb they came from */ if (p.gaze === 0) this.lookHere(p, p.x, 1.2, p.z + (p.x * p.th > 0 ? -p.side : p.side) * 15, 0.7);
  }
  private settled(p: Soul) { const c = this.slots[p.slot]; return abs(c.x - p.x) < 0.2 && abs(c.z - p.z) < 0.2 && abs(wrap(c.h - p.h)) < 0.1; }
  private sit(p: Soul) { const c = this.slots[p.slot]; if (c.sit !== 'stand' && !p.sitting && p.sitT > 2 && p.v < 0.02) { p.want.sit = c.sit; p.sitting = true; p.sitT = 0; p.seat = c.seat; } }

  /** things that happen on the way */
  private walking(p: Soul) {
    const now = this.now, T = p.who.traits, two = p.party.length > 0, s = p.strip; if (p.goal === 'end' && p.nd < 26) { const l = s.links[p.way > 0 ? 1 : 0]; if (!l) { if (p.nd < 6) p.way = -p.way as 1 | -1; } else if (!l.to.nz) this.ground.build(l.to); } if (p.goal === 'end') { const l = p.way > 0 ? s.hi - p.z : p.z - s.lo, z = p.st.zone.id; if (l < 3 && s.nz && (z === 'bridge' || z === 'express' || z === 'tunnel')) p.way = -p.way as 1 | -1; if ((z === 'bridge' || z === 'express' || z === 'tunnel') && min(p.z - s.z0, s.z1 - p.z) > (z === 'tunnel' ? 33 : 42)) p.way = p.z - s.z0 < s.st.L / 2 ? -1 : 1; for (const b of s.bars) if ((b - p.z) * p.way > 0 && (b - p.z) * p.way < 2.5 && !s.round.some((q) => q.a - 0.5 < b && q.b + 0.5 > b) && !this.ground.on(s, p.x, p.z, p.way)) { p.way = -p.way as 1 | -1; break; } }
    if (now < p.beat || p.nd < 14 || p.goal === 'kerb') return; const m = p.roll(), old = p.seen; p.beat = now + 3 + p.roll() * 9;
    switch (p.secret) {
      case 'slow': if (!old && p.goal === 'end' && m < 0.4 && !two) { p.crossV = 0.74; this.halt(p, 'pause', 2.5 + p.roll() * 6, p.h + (p.roll() - 0.5) * 1.2); return; } break;
      case 'shoes': if (!old && m < 0.4) { this.halt(p, 'pause', 2.6 + p.roll() * 2); this.lookHere(p, p.x + sin(p.h) * 0.35, 0.1, p.z + cos(p.h) * 0.35, 1.8); return; } if (!old) p.crossV = 0.86; break;
      case 'sea': if (s.st.water && m < 0.6) this.lookHere(p, s.st.water * 60, 1, p.z + p.way * 22, 2 + p.roll() * 3); break;
      case 'call': if (!two && m < 0.35) { if (old) p.base = 0.35; this.act(p, 'phone', old ? 7 : 1.6 + p.roll() * 1.6); p.crossV = 0.8; p.beat = now + 6 + p.roll() * 7; return; } p.crossV = 1; break;
      case 'line': if (!old && !two && m < 0.3 && !this.close(p, 3)) { this.act(p, 'talk', 1.6 + p.roll() * 1.6); return; } break;
      case 'twice': if (!two && p.goal === 'end' && p.times < 4 && this.bar(p)) return; break;
      case 'avoid': if (!two && p.goal === 'end' && now - p.called > 70) { for (const q of this.people) if (!q.post && q.strip === s && q.id % 7 === p.id % 7 && (q.z - p.z) * p.way > 7 && (q.z - p.z) * p.way < 26) { p.called = now; this.lookAt(p, q, 0.9); if (this.cross(p)) return; break; } } break;
      case 'watch': if (m < 0.5) for (const q of this.people) if (!q.post && q !== p && q.strip === s && (q.z - p.z) * p.way > 4 && (q.z - p.z) * p.way < 22 && q.way === p.way && q.leader !== p) { this.lookAt(p, q, 1.8 + p.roll()); p.crossV = clamp(1 + ((q.z - p.z) * p.way - 10) * 0.03, 0.75, 1.15); return; } break;
    }
    if (p.goal !== 'end') return; const role = p.who.role;
    if ((role === 'tourist' || role === 'expat') && now - p.called > 26 && m < (role === 'tourist' ? 0.5 : 0.14) && this.sight(p)) { p.called = now; const x = p.gx, y = p.gy, z = p.gz, h = atan2(x - p.x, z - p.z), secs = 4.5 + p.roll() * 3.5; this.halt(p, 'pause', secs, p.h + clamp(wrap(h - p.h), -0.9, 0.9)); this.lookHere(p, x, y, z, secs - 0.5); const a = clamp(wrap(h - p.th), -1.2, 1.2); if (two) { this.act(p, 'point', 2.8, a); for (const q of p.party) if (q.on && q.strip === s) { this.lookHere(q, x, y, z, 2.6 + q.roll() * 2); q.gazeEnd += 0.4; if (q.roll() < 0.4) q.laughAt = now + 1.6 + q.roll(); } } else this.act(p, 'photo', 4.5, a); p.beat = now + secs + 5; return; }
    if (p.who.age > 58 && p.tired > 0.5 && !two && this.aside(p, 'pause')) return;
    if (role === 'office' && !two) { if (m < 0.24) { this.act(p, 'phone', 1.5 + p.roll() * 1.5); p.crossV = 1.06; } else p.crossV = 1.05 + 0.1 * p.late; return; } // the way home: straight on, one look at the time
    if (!two && m > 0.86 - 0.08 * p.bored) { const k = p.roll(); if (k < 0.45) { this.aside(p, 'phone'); return; } if (k < 0.75 && T.curiosity > 0.4) { this.lookHere(p, p.x + (p.roll() - 0.5) * 8, 4 + p.roll() * 4, p.z + p.way * (5 + p.roll() * 8), 1.4 + p.roll() * 2); if (p.who.role === 'tourist' && k > 0.6) this.halt(p, 'pause', 3 + p.roll() * 4); return; } if (p.late > 0.6) { p.crossV = 1.1; return; } }
    if (p.plan === 'drift' && m < 0.05 && !two && this.cross(p, p.z + p.way * 6)) return; // only those with nowhere to be wander over the road
    // a shop, a stall, a face
    if (m > 0.3 && m < 0.6) { const q = this.close(p, 3.4, true); if (q) { this.lookAt(p, q, 0.6 + p.roll() * 1.1 * T.curiosity + 0.3); if (T.warmth > 0.62 && q.gaze === 0 && q.who.traits.warmth > 0.4 && !q.sitting) { this.lookAt(q, p, 0.9 + q.roll()); q.mood += 0.25; p.mood += 0.25; } } }
  }
  /** out of everybody's way: a few steps on, against the wall, and only then the phone, the photograph or the breather */
  private aside(p: Soul, plan: Plan): boolean {
    const s = p.strip, g = this.ground; for (let k = 0; k < 8; k++) { const z = p.z + p.way * (1.6 + k * 0.7), x = p.side * (s.half + s.wide - 0.38 - (k % 2) * 0.12); if (z < s.lo + 1.5 || z > s.hi - 1.5 || min(z - s.z0, s.z1 - z) < 8 || g.room(s, x, z) < 0.26 || !g.on(s, x, z, 1) || !g.on(s, x, z, -1)) continue; if (this.people.some((q) => q !== p && q.strip === s && abs(q.z - z) < 0.8 && abs(q.x - x) < 0.8)) continue; p.plan = plan; p.goal = 'spot'; p.tx = x; p.tz = z; p.since = this.now; p.until = this.now + 14; return true; } return false;
  }
  /** something worth showing somebody: the temple, the shrine, the sea, a bar, a stall with a queue. gx, gy, gz hold where it is */
  private sight(p: Soul): boolean { let best = 0, b: Site | null = null; for (let k = 0; k < 2; k++) for (const q of this.bySite[p.strip.id ^ k]) { const d = abs(q.z - p.z), w = q.kind === 'shrine' ? 1 : q.kind === 'sea' ? 0.8 : q.kind === 'bar' || q.kind === 'hotel' ? 0.6 : q.kind === 'food' || q.kind === 'fruit' ? 0.55 : 0; if (!w || d < 3 || d > 34) continue; const v = w - d * 0.012 + p.roll() * 0.25; if (v > best) { best = v; b = q; } } if (!b) return false; p.gx = b.x; p.gy = b.kind === 'shrine' || b.kind === 'hotel' ? 4 : 1.8; p.gz = b.z; return true; }
  /** the nearest person who is not one of yours; ahead: in front of them */
  private close(p: Soul, R: number, ahead = false): Soul | null { const n = this.gather(p, R); let m = 1e9, r: Soul | null = null; for (let i = 0; i < n; i++) { const q = NB[i], d = NX[i] ** 2 + NZ[i] ** 2; if (d < m && q.leader !== p && p.leader !== q && (!ahead || NX[i] * sin(p.h) + NZ[i] * cos(p.h) > 0.3)) { m = d; r = q; } } return r; }
  /** past the same bar, once more */
  private bar(p: Soul): boolean {
    for (const q of this.bySite[p.strip.id]) { if (q.kind !== 'bar') continue; const d = (q.z - p.z) * p.way; if (p.called > 0 && p.called !== q.id + 1) { if (abs(q.z - p.z) < 60) continue; } if (p.times === 0 ? d > 1 && d < 7 : p.called === q.id + 1 && abs(d) < 60) {
      if (p.times === 0) { p.called = q.id + 1; p.times = 1; this.lookHere(p, q.x, 1.3, q.z, 2.6); p.crossV = 0.7; p.beat = this.now + 10 + p.roll() * 8; return true; }
      if (p.times % 2 && d < -9) { p.times++; p.crossV = 1; this.halt(p, 'pause', 2.4 + p.roll() * 3); p.way = -p.way as 1 | -1; return true; } // stops, turns back
      if (p.times % 2 === 0 && d < 7) { const free = q.slots.find((k) => this.slots[k].by < 0); p.times++; if (free !== undefined && (p.seen || p.who.traits.nerve > 0.62 || p.times > 4)) { p.slot = free; this.slots[free].by = p.id; p.plan = 'bar'; p.until = this.now + 60; this.head(p); p.times = 9; p.base = 0.4; return true; } this.lookHere(p, q.x, 1.3, q.z, 2.2); p.crossV = 0.75; p.beat = this.now + 9 + p.roll() * 6; return true; } p.beat = this.now + 1; return true; } }
    return false;
  }
  private meeting(p: Soul) {
    const q = p.friend; if (!q || !q.on || q.plan !== 'wait') { p.friend = null; this.go(p); return; } if (q.strip === p.strip) { p.goal = 'spot'; p.tx = q.x + (p.x - q.x > 0 ? 0.2 : -0.2); p.tz = q.z + (p.z > q.z ? 0.95 : -0.95); } if (!this.rel(p, q)) return; const d = sqrt(far.x * far.x + far.z * far.z);
    if (d < 13 && p.times < 1) { p.times = 1; this.lookAt(q, p, 5); q.mood = 0.9; q.base = max(q.base, 0.35); this.act(q, 'beckon', 2.9, wrap(atan2(-far.x, -far.z) - q.h)); this.lookAt(p, q, 6); } if (d < 1.5 && p.v < 0.4) { const elder = q.who.age > p.who.age + 9; p.friend = q.friend = null; q.want.heading = q.goH = atan2(-far.x, -far.z); this.join(p, q); q.mode = 'walk'; this.halt(p, 'pause', 7 + p.roll() * 14, atan2(far.x, far.z)); this.act(elder ? p : q, elder && p.who.ancestry === 'thai' ? 'wai' : 'laugh', 2.8, 0, 0.5); p.mood = 0.8; p.alone = q.alone = 0; q.secret = q.secret === 'road' ? 'late' : q.secret; p.own.until = this.now + 2.8; }
  }

  /** standing somewhere for a while */
  private stopped(p: Soul) {
    const now = this.now, T = p.who.traits, c = p.slot >= 0 ? this.slots[p.slot] : null; if (c && !p.sitting && this.settled(p) && now - p.since > 0.8) this.sit(p); if (c?.sit !== 'stand' && c && !p.sitting && p.sitT > 2 && now - p.since > 6 && p.plan !== 'wai') { this.rouse(p); }
    if (now > p.until && (!p.sitting || p.sitT > 6)) { const was = p.plan; if (was === 'eat') p.hunger = 0.05; if (was === 'look' || was === 'sea') p.bored = 0.1; if (was === 'wai') p.times = 99; if (was === 'wait') { p.friendAt = 0; p.base -= 0.2; if (p.friend) { p.until = now + 20; return; } } this.rouse(p); this.leave(p); for (const f of p.party) { this.leave(f); this.rouse(f); } p.crossV = 1; this.go(p); if ((was === 'eat' || was === 'sea' || was === 'bar') && p.roll() < 0.3) p.way = -p.way as 1 | -1; p.beat = now + 4; return; }
    if (now < p.beat || p.want.act === 'laugh') return; const m = p.roll(); p.beat = now + 1.6 + p.roll() * 4; const cook = c ? this.sites[c.site].staff[0] : -1, him = cook >= 0 && this.souls[cook].on ? this.souls[cook] : null;
    switch (p.plan) {
      case 'eat': if (him && now - p.since < 5) { this.lookAt(p, him, 2.2); this.lookAt(him, p, 2.2); this.act(p, 'talk', 1.3 + p.roll()); if (him.want.act !== 'talk') him.beat = now + 1.4 + him.roll(); p.beat = now + 5; } else if (m < 0.62 && p.want.hold === 'bowl') { this.act(p, 'eat', 6 + p.roll() * 7); p.beat = p.actEnd + 0.6 + p.roll() * 2; } else if (m < 0.76 && !p.chat) this.act(p, 'phone', 3 + p.roll() * 6); else if (him) this.lookAt(p, him, 1.5 + p.roll() * 2); return;
      case 'bar': if (m < 0.34 && p.want.hold) { this.act(p, 'drink', 3.4); p.beat = now + 4.5 + p.roll() * 5; } else if (!p.chat && m < 0.5) this.act(p, 'phone', 4 + p.roll() * 8); else if (m < 0.75) this.watch(p, 1.2 + p.roll() * 2.5); else if (him) this.lookAt(p, him, 1.6); return;
      case 'sea': if (p.secret === 'call' && m < 0.3) this.act(p, 'phone', 3 + p.roll() * 4); else if (!p.chat && m > 0.9) this.watch(p, 1.5); else this.lookHere(p, p.side * 70, 1, p.z + (p.roll() - 0.5) * 70, 3 + p.roll() * 5); return;
      case 'wai': if (p.want.act === 'none' && now - p.since < 6 && this.settled(p)) this.act(p, 'wai', 2.6, 0, 0.75 + 0.25 * T.patience); p.beat = now + 9; return;
      case 'look': if (c) this.lookHere(p, p.x + p.side * 1.4, 0.9 + p.roll() * 0.9, p.z + (p.roll() - 0.5) * 2, 1.4 + p.roll() * 2); return;
      case 'lean': case 'door': if (m < 0.45) this.act(p, 'phone', 6 + p.roll() * 14); else this.watch(p, 1.4 + p.roll() * 2.4); return;
      case 'wait': if (m < 0.3) this.act(p, 'phone', 1.8 + p.roll() * 2.6); else { const w = p.roll() < 0.75 ? p.way : -p.way; this.lookHere(p, p.x * 0.8, 1.3, p.z + w * 24, 1.8 + p.roll() * 2.2); if (m > 0.86) { p.want.heading = p.goH = atan2(-p.side * 0.8, w); } } p.beat = now + 2.4 + p.roll() * 4; return;
      case 'phone': return;
    }
  }
  /** idle eyes: whoever is going by, or the road */
  private watch(p: Soul, secs: number) { const q = this.close(p, 4.4, true); if (q && q.v > 0.3 && p.roll() < 0.7) { this.lookAt(p, q, secs); return; } this.lookHere(p, p.x - p.side * (4 + p.roll() * 5), 1.1, p.z + (p.roll() - 0.5) * 30, secs); }

  // ================================================================ people with a place of their own
  private serve(p: Soul, dt: number) {
    const now = this.now, q = p.post!, T = p.who.traits, m = p.roll(); void dt; this.hands(p); if (now > p.actEnd && p.want.act !== 'none') p.want.act = 'none'; this.notice(p); if (p.chat) this.talk(p); if (p.laughAt > 0 && now > p.laughAt) { p.laughAt = 0; if (p.want.act !== 'phone') { this.act(p, 'laugh', 3.2); p.mood = min(1, p.mood + 0.4); } }
    if (p.goal === 'none' && !p.sitting && p.v < 0.05 && abs(wrap(p.want.heading - q.h)) > 0.25 && now > p.until) { p.want.heading = p.goH = q.h; } if (now < p.beat) return; p.beat = now + 2.2 + p.roll() * 6 * (0.6 + 0.8 * T.patience); if (p.want.act === 'laugh') return; const busy = p.chat !== null && p.chat.mood !== 0;
    // the thing nobody is told
    if (!p.seen) switch (p.secret) {
      case 'road': if (m < 0.42) { this.lookHere(p, p.x - p.side * 2.5, 1.3, p.z + (p.id % 2 ? 1 : -1) * 32, 1.8 + p.roll() * 2.6); return; } break;
      case 'seat': if (q.spare && m < 0.4) { this.lookHere(p, q.spare[0], 0.6, q.spare[1], 1 + p.roll() * 1.4); p.times++; if (p.times % 3 === 0) { p.beat = now + 1.6; p.gazeEnd = now + 1; } return; } break;
      case 'close': p.tired = max(p.tired, 0.55); if (m < 0.3) { this.act(p, 'phone', 1.5 + p.roll()); return; } break;
      case 'call': if (m < 0.34) { this.act(p, 'phone', 1.6 + p.roll() * 1.8); return; } break;
      case 'watch': if (m < 0.5) for (const o of this.people) if (!o.post && o.strip === p.strip && !o.leader && !o.party.length && abs(o.z - p.z) < 26 && abs(o.z - p.z) > 5) { this.lookAt(p, o, 2.5 + p.roll() * 3); return; } break;
      case 'line': if (m < 0.2 && !busy && !this.close(p, 2.4)) { this.act(p, 'talk', 1.4 + p.roll() * 1.4); return; } break;
      case 'shoes': if (m < 0.25 && !p.sitting) { this.lookHere(p, p.x + sin(p.h) * 0.3, 0.1, p.z + cos(p.h) * 0.3, 1.4); return; } break;
    }
    const v = p.roll(); if ((q.job === 'eat' || q.job === 'drink') && p.want.hold && p.want.act === 'none' && v < (q.job === 'eat' ? 0.55 : 0.36)) { this.act(p, q.job, q.job === 'eat' ? 6 + p.roll() * 8 : 3.4); p.beat = p.actEnd + 0.8 + p.roll() * (q.job === 'eat' ? 3 : 7); return; }
    switch (q.job) {
      case 'cook': case 'sell': { const site = this.sites[q.site]; let c: Soul | null = null; for (const k of site.slots) { const o = this.slots[k].by; if (o >= 0 && this.souls[o].mode === 'halt') c = this.souls[o]; } if (c) { const waited = now - c.since; if (waited > 5 && c.nudge !== -1e6 && c.plan === 'eat' && abs(c.x - p.x) < 2.6 && abs(c.z - p.z) < 1.8) { c.nudge = -1e6; c.fed = now + 1.5; this.act(p, 'serve', 2.8, clamp(wrap(atan2(c.x - p.x, c.z - p.z) - p.h), -0.9, 0.9)); this.lookAt(p, c, 2.6); this.lookAt(c, p, 2.2); c.mood = max(c.mood, 0.5); c.beat = now + 3; p.mood = max(p.mood, 0.4); p.beat = now + 4; return; } if (v < 0.3) { this.lookAt(p, c, 1.5 + p.roll()); this.act(p, 'talk', 1.2 + p.roll()); p.mood = max(p.mood, 0.3); } else if (q.job === 'cook') { this.act(p, 'stir', 5 + p.roll() * 7); p.beat = now + 6; } return; } if (q.job === 'cook' && v < 0.6 - 0.2 * p.tired) { this.act(p, 'stir', 5 + p.roll() * 12); p.beat = p.actEnd + 1 + p.roll() * 3; return; } const w = p.roll(); if (q.job === 'sell' && w < 0.32) { const a = (p.roll() - 0.5) * 1.5; this.lookHere(p, p.x + sin(p.h + a) * 0.8, 0.95, p.z + cos(p.h + a) * 0.8, 2.6); this.act(p, 'serve', 2.8, a); p.beat = p.actEnd + 0.4 + p.roll() * 2; return; } /* puts the fruit straight */ if (this.call(p, 4.2)) return; if (w < 0.32 + 0.14 * (1 - T.energy)) { this.act(p, 'phone', 3 + p.roll() * 6); p.beat = p.actEnd + 2; return; } if (w < 0.62 && this.shift(p)) return; this.watch(p, 1.4 + p.roll() * 2.5); return; }
      case 'host': case 'spa': { if (!p.sitting && v < 0.7 && this.call(p, 4.6)) return; if (q.job === 'spa' && v > 0.9) { this.act(p, 'rub', 3); return; } if (busy) return; const w = p.roll(); if (w < (p.sitting ? 0.2 : 0.1) + 0.08 * p.tired) { this.act(p, 'phone', 3 + p.roll() * 7); p.beat = p.actEnd + 2; return; } if (w < 0.34 && this.shift(p)) return; this.watch(p, 1.2 + p.roll() * 2.6); return; }
      case 'pour': { const c = this.guest(p); if (c && v < 0.24 && c.want.act !== 'drink') { const a = clamp(wrap(atan2(c.x - p.x, c.z - p.z) - p.h), -0.9, 0.9); this.act(p, 'serve', 2.8, a); this.lookAt(p, c, 2.4); this.lookAt(c, p, 1.8); c.mood = max(c.mood, 0.45); p.mood = max(p.mood, 0.4); p.beat = now + 5; return; } if (busy) return; if (c && v < 0.55) { this.lookAt(p, c, 1.4 + p.roll() * 1.8); if (v < 0.4) { this.act(p, 'talk', 1.3 + p.roll() * 1.6); this.lookAt(c, p, 1.4 + p.roll()); } return; } if (v < 0.66 && this.shift(p)) return; if (!c && v < 0.76) { this.act(p, 'phone', 3 + p.roll() * 5); p.beat = p.actEnd + 2; return; } this.watch(p, 1.4 + p.roll() * 2.4); return; }
      case 'keeper': { if (this.call(p, 3.6)) return; if (v < 0.3 && this.shift(p)) return; if (v < 0.44) { this.act(p, 'phone', 3 + p.roll() * 6); p.beat = p.actEnd + 3; return; } if (v < 0.6) { this.lookHere(p, p.x + p.side * 3, 1.2, p.z + (p.roll() - 0.5) * 3, 1.6 + p.roll() * 1.6); return; } this.watch(p, 1.4 + p.roll() * 2.6); return; }
      case 'rank': if (busy) return; if (v < 0.24) { this.act(p, 'phone', 4 + p.roll() * 9); p.beat = p.actEnd + 2; return; } if (v < 0.5 && this.call(p, 5.5)) return; this.lookHere(p, 0, 1.2, p.z + (p.roll() < 0.6 ? 1 : -1) * p.side * -(8 + p.roll() * 25), 1.6 + p.roll() * 3); return;
      case 'guard': { const o = this.close(p, 3.2, true); if (o && !o.post && now - o.called > 30 && v < 0.75) { o.called = now; this.lookAt(p, o, 1.6 + p.roll()); if (o.who.age > 55 || v < 0.16) this.act(p, 'wai', 2.5, 0, 0.2); if (o.who.traits.warmth > 0.55) this.lookAt(o, p, 0.8); return; } } if (v < 0.5 && this.shift(p)) return; this.watch(p, 1.5 + p.roll() * 3); return;
      case 'alone': if (v < 0.7) this.lookHere(p, p.side * 80, 1 + p.roll() * 3, p.z + (p.roll() - 0.5) * 60, 5 + p.roll() * 8); else if (v < 0.8) this.lookHere(p, p.x + p.side * 0.6, 0.4, p.z, 2.5); return;
      default: if (busy) return; if (v < 0.24 && q.job !== 'elder') { this.act(p, 'phone', 3 + p.roll() * 8); p.beat = p.actEnd + 2; return; } if (q.job === 'drink') { const c = this.sites[q.site].staff.find((k) => this.posts[k].job === 'pour'); if (c !== undefined && this.souls[c].on && v < 0.6) this.lookAt(p, this.souls[c], 1.5 + p.roll() * 1.5); return; } this.watch(p, 1.4 + p.roll() * 2.6); return;
    }
  }
  /** somebody on a stool at this counter: not always the same one */
  private guest(p: Soul): Soul | null { const q = this.sites[p.post!.site]; let r: Soul | null = null, m = -1; for (const k of q.staff) { const o = this.souls[k]; if (o.on && this.posts[k].job === 'drink' && p.roll() > m) { m = p.roll(); r = o; } } for (const k of q.slots) { const id = this.slots[k].by; if (id >= 0 && this.souls[id].sitting && p.roll() > m) { m = p.roll(); r = this.souls[id]; } } return r; }
  /** a step or two along the wall and back */
  private shift(p: Soul): boolean { const q = p.post!; if (q.roam < 0.2 || p.sitting) return false; const z = q.z + (p.roll() * 2 - 1) * q.roam, s = p.strip, u = q.x * p.side - s.half; if (abs(z - p.z) < 0.25) return false; for (let k = 1; k < 5; k++) if (this.ground.room(s, q.x, p.z + (z - p.z) * k / 4) < 0.17 || u < 0) return false; for (let i = 0, n = this.gather(p, 2.2 + q.roam); i < n; i++) if (abs(NX[i]) < 0.5 && NZ[i] * (z - p.z) > 0 && abs(NZ[i]) < abs(z - p.z) + 0.6) return false; p.tx = q.x; p.tz = z; p.goal = 'spot'; p.until = this.now + 4 + p.roll() * 5; return true; }
  /** somebody walking by who might want something: a hand, a word, never twice */
  private call(p: Soul, R: number): boolean { const n = this.gather(p, R); for (let i = 0; i < n; i++) { const q = NB[i]; if (q.post || q.v < 0.3 || this.now - q.called < 25 || q.who.role === 'office' || q.want.act === 'talk') continue; const a = wrap(atan2(NX[i], NZ[i]) - p.h); if (abs(a) > 1.15 || cos(NH[i] - atan2(NX[i], NZ[i])) > 0.35) continue; if (q.secret !== 'twice') q.called = this.now; this.act(p, 'beckon', 2.9, a); this.lookAt(p, q, 3); p.mood = 0.6; const T = q.who.traits, v = q.roll(); if (v < 0.35 + 0.5 * T.warmth) { this.lookAt(q, p, 0.7 + q.roll() * 1.2); q.mood += T.warmth > 0.5 ? 0.35 : -0.05; if (q.goal === 'end' && !q.leader && v < 0.1 + 0.2 * q.bored) { const s = p.post!.site >= 0 ? this.sites[p.post!.site] : null, k = s?.slots.find((o) => this.slots[o].by < 0); if (k !== undefined && s!.strip === q.strip && !q.party.length) { q.slot = k; this.slots[k].by = q.id; q.plan = this.slots[k].kind; q.until = this.now + 40; this.head(q); } } } else if (T.nerve < 0.4) this.lookHere(q, q.x + sin(q.h) * 3, 0.2, q.z + cos(q.h) * 3, 1.2); return true; } return false; }

  // ================================================================ people with each other
  /** one speaks, the rest listen (mostly); then somebody laughs, or nobody has anything to say for a while */
  private talk(p: Soul) {
    const c = p.chat!, now = this.now, l = c.who; if (l.length < 2) return; const here = (q: Soul) => q.on && (q === p || (this.rel(p, q) && far.x * far.x + far.z * far.z < 9));
    if (now > c.until) { let n = 0; for (const q of l) if (here(q)) n++; const v = p.roll(); if (n < 2) { c.mood = 0; c.until = now + 2; return; } const walking = p.v > 0.3, still = p.post ? 0.42 : walking ? 0.6 : 0.3; if (v < still) { c.mood = 0; c.until = now + 2.5 + p.roll() * (p.post ? 13 : 8); } else if (v > 0.9 && c.mood === 1) { c.mood = 2; c.until = now + 3; for (const q of l) if (here(q) && q.roll() < 0.55 + 0.4 * q.who.traits.warmth) q.laughAt = now + 0.1 + q.roll() * 0.6 + (q.secret === 'late' ? 1.3 + q.roll() * 0.8 : 0); } else { c.mood = 1; c.speaker = floor(p.roll() * l.length); if (!here(l[c.speaker])) c.speaker = l.indexOf(p); c.until = now + 1.6 + p.roll() * 4.5 * (0.5 + l[c.speaker].who.traits.energy); } }
    if (c.mood !== 1 || p.want.act === 'phone' || p.want.act === 'stir') return; const s = l[c.speaker] ?? p; if (s === p) { if (p.want.act !== 'talk' && now < c.until - 0.4) this.act(p, 'talk', c.until - now); if (p.gaze === 0 && p.roll() < 0.3) { const q = l[(c.speaker + 1 + floor(p.roll() * (l.length - 1))) % l.length]; if (here(q) && q !== p) this.lookAt(p, q, 0.9 + p.roll() * 1.8); } } else if (p.gaze === 0 && p.roll() < 0.22 && here(s)) this.lookAt(p, s, 1 + p.roll() * 2.4);
  }

  // ================================================================ people and you
  /** most never look. When somebody does, it should be worth something */
  private notice(p: Soul) {
    const now = this.now, T = p.who.traits; if (p.gaze === 1) { if (p.d > 34 || !this.youFrom(p)) p.gazeEnd = min(p.gazeEnd, now + 0.3); else if (p.d < 15 && !p.seen && now - p.passAt > 0.9 && p.roll() < 0.14 + 0.16 * T.nerve) { p.seen = true; p.warm = min(1, p.warm + 0.35); p.base = min(0.6, p.base + 0.2); } return; }
    if (p.d > 46) { if (p.pass && now - p.passAt > 5) p.pass = 0; return; } if (p.d > 27 || !this.youFrom(p)) return; const dx = you_.x - p.x, dz = you_.z - p.z, a = wrap(atan2(dx, dz) - p.h), coming = (dx * sin(this.yh) + dz * cos(this.yh)) < 0, stopped = this.slow > 1.5;
    // a step back from the kerb when you come close and quick
    const u = p.x * p.side - p.strip.half; if (coming && !p.post && p.mode === 'halt' && p.goal === 'none' && !p.sitting && p.slot < 0 && u < 0.62 && this.yv > 6 && abs(dz) < this.yv * 1.5 && this.yx * p.side > p.st.half - 2.6 && this.ground.room(p.strip, p.x + p.side * 0.55, p.z) > 0.3) { p.goal = 'spot'; p.tx = p.x + p.side * 0.55; p.tz = p.z; p.pass = 1; p.passAt = now; p.gaze = 1; p.eyes = -0.2; p.gazeEnd = now + 1.6; return; }
    if (p.pass && !(stopped && now - p.passAt > 22 + 90 * T.patience)) return; if (!coming && !stopped) return; p.pass = 1; p.passAt = now; if (abs(a) > 1.75 && !stopped) return; const knows = p.met > 0 && now - p.lastMet > 70 && now - p.lastMet < 1500 ? 0.25 + 0.5 * p.warm : 0, job = p.post?.job, busy = p.want.act === 'phone' || p.want.act === 'stir' || p.want.act === 'talk' || p.mode === 'cross' || p.want.act === 'laugh';
    let odds = (0.03 + 0.15 * T.curiosity + knows + (job === 'rank' ? 0.4 : job === 'guard' ? 0.15 : job === 'host' ? 0.12 : 0) + (stopped ? 0.04 : 0) + (p.secret === 'you' && !p.met ? 0.3 : 0) + (p.secret === 'road' ? 0.12 : 0)) * (busy ? 0.3 : 1) * (this.looking > 2 ? 0.12 : this.looking > 0 ? 0.6 : 1); if (p.leader || p.party.length) odds *= 0.7; if (p.roll() > odds) return;
    p.met++; p.lastMet = now; p.warm = min(1, p.warm + 0.12 + 0.12 * T.warmth); p.gaze = 1; const v = p.roll(), shy = T.nerve < 0.36, aim = clamp(a, -1.4, 1.4); let secs = 0.6 + 0.9 * T.curiosity * p.roll() + 0.2, mood = p.base;
    if (job === 'rank' && !knows && v < 0.62) { this.act(p, 'beckon', 2.9, aim); secs = 2.8; mood = 0.35; } // need a ride? no: you have one. Ah
    else if (p.secret === 'you' && p.met === 1) { secs = 2.4 + p.roll(); mood = 0.95; if (T.nerve > 0.45) this.act(p, 'beckon', 0.9, aim); p.beat = now + secs + 1; p.base -= 0.25; } // took you for somebody else
    else if (knows && T.warmth > 0.45) { secs = 1.8 + 1.6 * p.roll(); mood = 0.7; if ((job === 'guard' || job === 'host' || job === 'spa' || job === 'cook') && v < 0.4 && !p.sitting) this.act(p, 'wai', 2.5, 0, 0.25); else if (job === 'rank' && v < 0.5) this.act(p, 'laugh', 2.6); }
    else if (stopped && p.d < 9 && (job === 'host' || job === 'cook' || job === 'sell' || job === 'spa') && !p.sitting && v < 0.4) { this.act(p, 'beckon', 2.9, aim); secs = 2.6; mood = 0.5; }
    else if (stopped && job === 'guard' && p.d < 14) { this.act(p, 'wai', 2.5, 0, 0.3); secs = 2.2; mood = 0.3; }
    else if (shy) { secs = 0.35 + 0.3 * p.roll(); mood = p.base - 0.05; }
    else if (T.warmth > 0.52 && v < 0.2) { secs = 2.6 + 1.6 * p.roll(); mood = 0.8; } // a smile held slightly too long
    p.eyes = mood; p.gazeEnd = now + secs;
  }
}

const NOCARS: readonly Vehicle[] = [], CAP = 48, NB: Soul[] = [], NX = new Float64Array(CAP), NZ = new Float64Array(CAP), NH = new Float64Array(CAP), N3 = new Float64Array(3), SIDE = [0.72, -0.72, 1.15, -1.15], STEP = [0.3, 0.62, 1, 1.5, 2.2, 3], TRY = [0, -0.2, 0.2, -0.42, 0.42, -0.72, 0.72, -1.1, 1.1, -1.6, 1.6, -2.3, 2.3];
let NN = 0;
/** answers that would otherwise have to be made anew each time. far: where rel() found somebody; you_: where youFrom() found you; go_: the way aim() wants to go (h), how fast (v), which way must stay open (w), how far (d); hop_: hop() */
const far = { x: 0.5, z: 0.5, h: 0.5 }, you_ = { x: 0.5, z: 0.5 }, go_ = { h: 0.5, v: 0.5, w: 0.5, d: 0.5 }, hop_ = { x: 0.5, z: 0.5 };
