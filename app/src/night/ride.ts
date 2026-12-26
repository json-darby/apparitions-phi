// Riding through the city: the bike and how it moves, the turns at junctions, the signals, and everyone else on the
// road. No drawing and no sound in here, so it can be tested; the page reads its state every frame.
import { rng } from './city';
import { OPEN, places, TUBE, World, type Place, type Street, type Way } from './world';
import type { Car, Signal } from './gl';

type P2 = { x: number; s: number };
/** a path through a junction, in the space of the street you leave: smooth in, smooth out, no kink in the lean */
export interface Turn { from: Street; to: Street; way: Way; pts: Float64Array; len: number; /** where you are on it, metres */ u: number; /** tightest radius */ r: number; out: number; x1: number; /** how far round it takes you: a quarter, or a half when you turn back */ sweep?: number }
const N = 48, BASIS = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, k = 1 - t, b = [k ** 5, 5 * k ** 4 * t, 10 * k ** 3 * t * t, 10 * k * k * t ** 3, 5 * k * t ** 4, t ** 5]; return b; });
const blend = (q: P2[], i: number): [number, number] => { const b = BASIS[i]; let x = 0, s = 0; for (let j = 0; j < 6; j++) { x += b[j] * q[j].x; s += b[j] * q[j].s; } return [x, s]; };
function curve(from: Street, to: Street, way: Way, x0: number, x1: number, R: number): Turn {
  const L = from.L, sgn = way === 'left' ? -1 : 1, cs = way === 'left' ? L + x1 : L - x1, A: P2 = { x: x0, s: cs - R }, B: P2 = { x: x0 + sgn * R, s: cs }, h = R * 0.37;
  const q: P2[] = [A, { x: A.x, s: A.s + h }, { x: A.x, s: A.s + 2 * h }, { x: B.x - sgn * 2 * h, s: B.s }, { x: B.x - sgn * h, s: B.s }, B], pts = new Float64Array((N + 1) * 5); let len = 0, tight = 1e9;
  for (let i = 0; i <= N; i++) { const [x, s] = blend(q, i); if (i) len += Math.hypot(x - pts[(i - 1) * 5], s - pts[(i - 1) * 5 + 1]); pts.set([x, s, len, 0, 0], i * 5); }
  for (let i = 0; i <= N; i++) { const a = Math.max(0, i - 1), b = Math.min(N, i + 1); pts[i * 5 + 3] = i === 0 ? 0 : i === N ? sgn * Math.PI / 2 : Math.atan2(pts[b * 5] - pts[a * 5], pts[b * 5 + 1] - pts[a * 5 + 1]); }
  for (let i = 1; i < N; i++) { const k = (pts[(i + 1) * 5 + 3] - pts[(i - 1) * 5 + 3]) / (pts[(i + 1) * 5 + 2] - pts[(i - 1) * 5 + 2]); pts[i * 5 + 4] = k; tight = Math.min(tight, 1 / Math.max(1e-6, Math.abs(k))); }
  return { from, to, way, pts, len, u: 0, r: tight, out: R + sgn * x0, x1 };
}
/** turning back: out from the left and round to the right, on to the other side of the same street */
export function back(st: Street, s0: number, x0: number): Turn {
  const x1 = Math.min(st.half - 0.9, Math.max(x0 + 4.2, st.half * 0.62)), h = (x1 - x0) * 0.34, q: P2[] = [{ x: x0, s: s0 }, { x: x0, s: s0 + h }, { x: x0, s: s0 + 2 * h }, { x: x1, s: s0 + 2 * h }, { x: x1, s: s0 + h }, { x: x1, s: s0 }], pts = new Float64Array((N + 1) * 5); let len = 0, tight = 1e9;
  for (let i = 0; i <= N; i++) { const [x, s] = blend(q, i); if (i) len += Math.hypot(x - pts[(i - 1) * 5], s - pts[(i - 1) * 5 + 1]); pts.set([x, s, len, 0, 0], i * 5); }
  for (let i = 0; i <= N; i++) { const a = Math.max(0, i - 1), b = Math.min(N, i + 1); pts[i * 5 + 3] = i === 0 ? 0 : i === N ? Math.PI : Math.atan2(Math.max(0, pts[b * 5] - pts[a * 5]), pts[b * 5 + 1] - pts[a * 5 + 1]); }
  for (let i = 1; i < N; i++) { const k = (pts[(i + 1) * 5 + 3] - pts[(i - 1) * 5 + 3]) / (pts[(i + 1) * 5 + 2] - pts[(i - 1) * 5 + 2]); pts[i * 5 + 4] = k; tight = Math.min(tight, 1 / Math.max(1e-6, Math.abs(k))); }
  return { from: st, to: st.rev, way: 'right', pts, len, u: 0, r: tight, out: st.L - s0, x1: -x1, sweep: Math.PI };
}
/** the widest turn that keeps clear of the kerb */
export function plan(from: Street, to: Street, way: Way, x0: number, x1: number, room = 0.9, most = way === 'left' ? 16 : 17): Turn {
  const kx = way === 'left' ? -from.half : from.half, ks = from.L - to.half; let t = curve(from, to, way, x0, x1, 5);
  for (let R = most; R >= 5; R -= 0.5) { t = curve(from, to, way, x0, x1, R); let ok = true; for (let i = 0; i <= N && ok; i++) { const x = t.pts[i * 5], s = t.pts[i * 5 + 1]; const out = way === 'left' ? kx - x : x - kx; if (out > -room && s < ks + room) ok = false; } if (ok) break; }
  return t;
}
export function along(t: Turn, u: number) { let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (t.pts[m * 5 + 2] <= u) a = m; else b = m; } const l0 = t.pts[a * 5 + 2], l1 = t.pts[b * 5 + 2], D = l1 - l0, f = Math.min(1, Math.max(0, (u - l0) / Math.max(1e-6, D))), P = t.pts, A = a * 5, B = b * 5, f2 = f * f, f3 = f2 * f, h0 = 2 * f3 - 3 * f2 + 1, h1 = f3 - 2 * f2 + f, h2 = 3 * f2 - 2 * f3, h3 = f3 - f2;
  const g = (k: number, m0: number, m1: number) => P[A + k] * h0 + m0 * D * h1 + P[B + k] * h2 + m1 * D * h3; return { x: g(0, Math.sin(P[A + 3]), Math.sin(P[B + 3])), s: g(1, Math.cos(P[A + 3]), Math.cos(P[B + 3])), yaw: g(3, P[A + 4], P[B + 4]), k: P[A + 4] * (1 - f) + P[B + 4] * f }; } // a true curve between the points, not a run of short straights

const spring = (o: { p: number; v: number }, to: number, w: number, z: number, dt: number) => { const a = w * w * (to - o.p) - 2 * z * w * o.v; o.v += a * dt; o.p += o.v * dt; };
/** how far a value goes towards another in dt, the same at any frame rate */
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** the speed to come at a stop with, so many metres off: brake evenly, then let go of the lever for the last metre */
const settle = (e: number, brake: number) => { const k = 1.7, m = brake / (k * k); return e <= 0 ? 0 : e < m ? k * e : Math.sqrt(brake * brake / (k * k) + 2 * brake * (e - m)); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Kind { model: string; w: number; l: number; v: number; share: number; bike: boolean }
const KINDS: Kind[] = [
  { model: 'car', w: 1.75, l: 4.5, v: 10.5, share: 0.27, bike: false }, { model: 'van', w: 1.9, l: 5, v: 9.6, share: 0.09, bike: false }, { model: 'songthaew', w: 1.85, l: 5, v: 8.2, share: 0.15, bike: false }, { model: 'tuktuk', w: 1.4, l: 3, v: 8.8, share: 0.12, bike: false }, { model: 'bus', w: 2.5, l: 11, v: 8, share: 0.05, bike: false },
  { model: 'rider', w: 0.75, l: 2, v: 12.5, share: 0.15, bike: true }, { model: 'couple', w: 0.75, l: 2, v: 11, share: 0.09, bike: true }, { model: 'courier', w: 0.85, l: 2, v: 13, share: 0.08, bike: true },
];
const TONES: number[][] = [[0.62, 0.05, 0.05], [0.07, 0.16, 0.42], [0.7, 0.7, 0.68], [0.05, 0.05, 0.06], [0.1, 0.3, 0.16], [0.8, 0.5, 0.06], [0.36, 0.38, 0.42]];
export interface Mover extends Car { kind: Kind; st: Street; s: number; lx: number; off: number; v: number; v0: number; turn: Turn | null; go: Way; bold: number; passed: boolean; gone: boolean; id: number; wob: number }

export type Event = { t: 'near' | 'hit' | 'scrape' | 'joint' | 'bump' | 'splash' | 'horn' | 'node' | 'enter' | 'stopped' | 'passed'; side?: number; speed?: number; to?: Street; way?: Way };
export interface Input { steer: number; gas: number; brake: number }

/** top speed by street, m/s */
const TOP: Record<string, number> = { street: 17, skytrain: 16.5, tunnel: 20.5, market: 11.5, bridge: 21, neon: 14, beach: 18.5, river: 17, express: 25, hill: 16.5, soi: 11.5, canal: 13, milk: 10.5, heat: 13 };
export const STOP_AT = 1.5; // a kerb's width from the pavement

export class Ride {
  readonly world: World; readonly places: Place[]; private r: () => number;
  // you
  st: Street; s: number; x: number; v = 0; vx = 0; turn: Turn | null = null; next: Way | null = null; /** pull in here */ halt: number | null = null; /** the place is just ahead: come down to a speed you can stop from */ soft: number | null = null; /** waiting to turn back */ around = false; stopped = false; auto = 0; /** just riding: the speed is yours to set, and it stays there */ free = false; cruise = 0.6; private pushing = false; /** seconds you have been standing still */ private stood = 0;
  lean = { p: 0, v: 0 }; dive = { p: 0, v: 0 }; bob = { p: 0, v: 0 }; look = { p: 0, v: 0 }; bars = { p: 0, v: 0 }; sway = { p: 0, v: 0 }; yaw = 0; yawRate = 0; /** how hard it is speeding up or slowing, m/s2: it builds and fades, it never snaps */ acc = 0; /** and the same across the road */ private pull = 0; private knock = 1; private nudge = 0; gas = 0; brake = 0; rush = 0; shake = 0; hit = 0; travelled = 0; time = 0; near = 0; hits = 0;
  cars: Mover[] = []; signals: Signal[] = []; events: Event[] = []; trains: { on: Street; z: number }[] = []; density = 1;
  private lights = new Map<string, { axis: 0 | 1; t: number; amber: number }>(); private ids = 1; private spawnT = 0; private jointAt = 0; private line: Street[] = []; private trainT = 6;
  constructor(world: World, start: { st: Street; s: number }, seed = 7) { this.world = world; this.places = places(world); this.r = rng(seed); this.st = start.st; this.s = start.s; this.x = -(start.st.half - STOP_AT); this.stopped = true; this.yaw = this.st.at(this.s).yaw; for (const n of world.nodes) this.lights.set(n.id, { axis: n.main, t: this.r() * 9, amber: 0 }); for (let q: Street | null = world.streets.find((s) => s.zone.id === 'skytrain' && s.dir > 0 && s.a.arms.filter((v) => v?.zone.id === 'skytrain').length === 1) ?? null; q?.zone.id === 'skytrain'; q = world.next(q, 'straight')) this.line.push(q); this.fill(); }

  /** how far to the middle of the junction ahead */
  get ahead() { return this.st.L - this.s; }
  get ways(): Way[] { return this.world.ways(this.st); }
  place(p: Place) { this.st = p.street; this.s = p.s; this.x = -(p.street.half - STOP_AT); this.v = 0; this.vx = 0; this.turn = null; this.next = null; this.halt = null; this.soft = null; this.around = false; this.stopped = true; this.yaw = this.st.at(this.s).yaw; this.yawRate = 0; this.acc = this.pull = this.nudge = this.drift = 0; this.knock = 1; this.cache = null; for (const k of [this.lean, this.dive, this.bob, this.look, this.bars, this.sway]) k.p = k.v = 0; this.cars = []; this.fill(); }
  go() { this.stopped = false; this.halt = null; this.cruise = Math.max(this.cruise, 0.5); }
  /** too close, at this speed, to take a corner you have only just been told about */
  get late() { return !!this.turn || (this.v > 4 && this.ahead < 17 + Math.max(0, this.v * this.v - 70) / 13); }
  /** is there room to turn back here? Not on a deck, in the tunnel, or through the legs of the skytrain, and never at a junction */
  get canTurnBack() { const id = this.st.zone.id; return !this.turn && !this.next && !this.around && this.halt === null && !this.stopped && !OPEN(id) && id !== 'tunnel' && id !== 'skytrain' && this.s > 24 && this.ahead > 62; }
  turnBack() { if (!this.canTurnBack) return false; this.around = true; return true; }

  step(dt: number, i: Input) {
    this.events.length = 0; dt = Math.min(dt, 0.1); if (!(dt > 1e-5)) return; const n = Math.max(1, Math.ceil(dt * 119)); for (let k = 0; k < n; k++) this.tick(dt / n, i); for (let k = 0, m = dt > 0.04 ? Math.ceil(dt / 0.034) : 1; k < m; k++) this.traffic(dt / m); this.crowd(dt); // a slow picture covers all of its time, so the speed never sags
  }

  private tick(dt: number, i: Input) {
    this.time += dt; const { st } = this, half = st.half;
    // how fast: as fast as the street allows, eased for what is coming
    const top = TOP[st.zone.id] * (0.86 + 0.14 * i.gas + (i.gas > 0 ? 0.12 * i.gas : 0)); let want = this.stopped ? 0 : top * (1 - i.brake);
    if (this.free && !this.stopped) { const most = TOP[st.zone.id] * 1.12; if (i.gas > 0.02) { this.cruise = Math.min(1, Math.max(this.cruise, 0.2) + i.gas * 0.55 * dt); this.pushing = true; } else if (this.pushing) { this.pushing = false; this.cruise = Math.max(0.12, Math.min(this.cruise, this.v / most + 0.02)); } if (i.brake > 0.02) this.cruise = this.v < 0.7 ? 0 : Math.min(this.cruise, this.v / most); want = most * this.cruise * (1 - i.brake); } // yours: it holds the speed you leave it at, and stays stopped if you stop
    const d = this.ahead, to = this.next && this.world.next(st, this.next);
    if (this.turn) { const q = this.turn; for (let u = q.u; u < Math.min(q.len, q.u + 16); u += 1.6) want = Math.min(want, Math.sqrt(5.9 / Math.max(Math.abs(along(q, u).k), 0.004) + 2 * 2.6 * (u - q.u))); } // steady in, and the throttle comes on as the corner opens
    else if (to && this.next !== 'straight') { const t = this.soon(to); want = Math.min(want, Math.sqrt(5.9 * t.r + 2 * 3.8 * Math.max(0, d - (st.L - t.pts[1]) - 1.5))); }
    else if (!to && !this.ways.includes('straight')) want = Math.min(want, settle(d - st.to.cross - 7.5, 3)); // nothing said and no way on: wait at the line
    else if (!to && !this.turn && this.halt === null) want = Math.min(want, Math.max(want * 0.55, Math.sqrt((11.5 + 6 * i.gas) ** 2 + 2 * 1.9 * Math.max(0, d - 26)))); // nothing said yet: it lifts off a little, so there is time to think
    if (this.halt !== null) { const e = this.halt - this.s; if (e < -1) { this.halt = null; } else want = Math.min(want, settle(e, 2.5)); }
    if (this.soft !== null && this.halt === null && this.soft > this.s) want = Math.min(want, Math.max(6.5, Math.sqrt(2 * 2.4 * (this.soft - this.s))));
    if (this.around && !this.turn) { if (d < 30 || this.halt !== null) this.around = false; else want = Math.min(want, 4.4); }
    const err = want - this.v, aim = err > 0 ? Math.min(err * 1.9, 4.6 * (1 - 0.62 * (this.v / 21)) + 0.5) : Math.max(err * 3.4, -(5.6 + 3 * i.brake)); const hard = aim < this.acc ? 17 + 26 * i.brake : 13; this.acc += clamp((aim - this.acc) * 11, -hard, hard) * dt; const a = this.acc; this.v = Math.max(0, this.v + a * dt); if (want < 0.05 && this.v < 0.008) { this.v = 0; this.acc *= 1 - ease(14, dt); }
    if (this.knock < 1) { const k = ease(8, dt), was = this.knock; this.knock += (1 - this.knock) * k; this.v *= was / this.knock; if (this.knock > 0.995) this.knock = 1; } // a knock takes the speed out of you over a moment, not in one frame
    this.gas += (clamp(a > 0.05 ? 0.35 + a / 5 : this.v > 1 && a > -0.4 ? 0.3 : 0, 0, 1) - this.gas) * ease(9, dt); this.brake += (clamp(-a / 6, 0, 1) - this.brake) * ease(12, dt);
    if (this.halt !== null && !this.stopped && this.v < 0.15 && Math.abs(this.halt - this.s) < 1.2) { this.stopped = true; this.events.push({ t: 'stopped' }); }
    // across the road: your thumb, or the kerb when you are pulling in
    let steer = i.steer * (this.turn ? 0.6 : 1); let lo = 0.75 - half, hi = half - 0.75; if (this.turn) { lo = Math.max(lo, this.turn.pts[0] - 0.8); hi = Math.min(hi, this.turn.pts[0] + 0.8); } else if (d < 60 && (!this.next || this.next === 'straight')) { const on = this.world.next(st, 'straight'); if (on && on.half < half) { const k = clamp(1 - (d - 8) / 45, 0, 1), m = on.half - 0.75; lo += (-m - lo) * k; hi += (m - hi) * k; } } // the road ahead is narrower: drift in before you get there
    if (this.halt !== null && this.halt - this.s < 45) { const e = -(half - STOP_AT) - this.x; steer = clamp(e * 0.5 - this.vx * 0.35, -1, 1); } else if (this.around && !this.turn) { const e = -half * 0.68 - this.x; steer = clamp(e * 0.6 - this.vx * 0.3, -1, 1); }
    /** the kerb is soft: the nearer it is, the less you can go towards it */ const room = (q: number) => (q > 0 ? Math.min(q * 2, Math.sqrt(7 * q)) : Math.max(-2.2, q * 1.5)) * Math.min(1, this.v / 3), wantX = clamp(steer * Math.min(this.v * 0.42, 1.2 + this.v * 0.24) + this.nudge * 2.4, Math.min(-room(this.x - lo), room(hi - this.x)), Math.max(-room(this.x - lo), room(hi - this.x))); this.nudge *= 1 - ease(5, dt);
    this.pull += (clamp((wantX - this.vx) * 5, -6.4, 6.4) - this.pull) * ease(16, dt); const ax = this.pull; this.vx += ax * dt; this.x += this.vx * dt;
    // along it, or round the corner
    const ds = this.v * dt; this.travelled += ds; let yaw: number, bend = 0;
    if (this.turn) {
      const t = this.turn; t.u += ds; const c = along(t, Math.min(t.u, t.len)); bend = c.k; yaw = st.at(Math.min(st.L, c.s)).yaw + c.yaw; this.s = c.s;
      if (t.u >= t.len) { this.enter(t.to, t.out + (t.u - t.len), t.x1 + this.x - t.pts[0]); yaw = this.st.at(this.s).yaw; }
    } else {
      this.s += ds; const p = st.at(this.s); yaw = p.yaw; bend = st.bend(clamp(this.s, 4, st.L - 4));
      if (this.around && this.v < 5.2 && this.x < -half * 0.3) { this.around = false; this.turn = back(st, this.s, this.x); this.events.push({ t: 'node', way: 'right', to: st.rev }); }
      else if (to && this.next !== 'straight') { const t = this.soon(to); if (this.s >= t.pts[1]) { t.u = this.s - t.pts[1]; this.turn = t; this.events.push({ t: 'node', way: this.next!, to }); } }
      else if (this.s >= st.L) { const on = this.world.next(st, 'straight'); if (on) { this.events.push({ t: 'node', way: 'straight', to: on }); this.enter(on, this.s - st.L, this.x); } else this.s = st.L; }
    }
    // the bike under you: it falls into a corner, squats and dives, and the road comes up through it
    this.slip += ((this.turn ? 0.4 : 0.85) - this.slip) * ease(4, dt); this.drift += (Math.atan2(this.vx, Math.max(3, this.v)) - this.drift) * ease(8, dt); const face = yaw + this.drift * this.slip, rate = wrap(face - this.yaw) / Math.max(1e-4, dt); this.yaw = wrap(this.yaw + clamp(rate, -3, 3) * dt); this.yawRate += (clamp(rate, -3, 3) - this.yawRate) * ease(12, dt);
    const lat = this.v * this.v * bend + ax * 0.7; spring(this.lean, clamp(Math.atan(lat / 9.81) * 1.02, -0.66, 0.66), 7, 0.86, dt);
    spring(this.bars, clamp(-this.lean.v * 0.055 + bend * 1.6 / (1 + this.v * 0.05) + (this.v < 4 ? steer * 0.22 * (1 - this.v / 4) : 0), -0.4, 0.4), 16, 0.8, dt);
    spring(this.dive, clamp(this.acc, -9, 6) * 0.0082, 9, 0.62, dt);
    // look where you are going: into the bend, and into the street you are about to take
    const soon = to && this.next !== 'straight' && !this.turn ? (this.next === 'left' ? -1 : 1) * clamp(1 - (d - 14) / 26, 0, 1) * 0.24 : 0, thru = this.turn ? clamp((this.turn.way === 'left' ? -1 : 1) * (this.turn.sweep ?? Math.PI / 2) - along(this.turn, this.turn.u).yaw, -1, 1) * 0.42 : 0; spring(this.look, soon + thru + this.yawRate * 0.10, 5.2, 1, dt);
    const z = this.s, inTube = st.zone.id === 'tunnel' && z > TUBE && z < st.L - TUBE; void inTube;
    const rough = (Math.sin(z * 2.1) * 0.5 + Math.sin(z * 5.3 + 1) * 0.3 + Math.sin(z * 0.83) * 0.7) * 0.0032 * Math.min(1, this.v / 9); this.bob.v += this.kick(z, dt); spring(this.bob, rough, 21, 0.24, dt); spring(this.sway, st.zone.id === 'bridge' ? Math.sin(this.time * 0.63) * 0.03 + Math.sin(this.time * 1.7) * 0.012 : 0, 3, 0.7, dt);
    this.rush += (clamp((this.v - 9) / 11, 0, 1) * 0.85 - this.rush) * ease(1.6, dt); this.rush = Math.min(1.25, this.rush); this.hit = Math.max(0, this.hit - dt * 1.7); this.shake = Math.max(0, this.shake - dt * 2.4);
  }
  /** joints on the bridge, the ridged paint of a crossing, a manhole now and then */
  /** how much of a sideways move shows in where the bike points: less in a corner, eased across the join */
  private slip = 0.85; private drift = 0;
  private kick(z: number, dt: number) {
    const st = this.st, step = OPEN(st.zone.id) ? 12.5 : st.zone.id === 'tunnel' ? 20 : 43, k = Math.floor(z / step), e = Math.min(z, st.L - z), c = (z < st.L / 2 ? st.from.cross : st.to.cross) + 1.7; let v = 0;
    if (k !== this.jointAt) { this.jointAt = k; if (this.v > 3) { v += step < 40 ? 0.16 : 0.12; this.events.push({ t: step < 40 ? 'joint' : 'bump', speed: this.v }); } }
    if (e > c && e < c + 3 && this.v > 1.5) v += Math.sin(e * 6.283) * 0.55 * dt * this.v; return v;
  }
  private cache: { key: string; t: Turn } | null = null;
  private soon(to: Street): Turn { const x1 = -clamp(Math.abs(this.x), to.half * 0.25, to.half * 0.6), key = `${this.st.index}|${to.index}|${this.x.toFixed(1)}`; if (this.cache?.key !== key) this.cache = { key, t: plan(this.st, to, this.next!, this.x, x1, 0.9, Math.max(5, Math.min(this.next === 'left' ? 16 : 17, this.ahead - 0.05 + (this.next === 'left' ? x1 : -x1)))) }; return this.cache.t; }
  private enter(to: Street, s: number, x: number) { this.st = to; this.s = s; this.x = x; this.turn = null; this.next = null; this.cache = null; this.halt = null; this.soft = null; this.around = false; this.jointAt = Math.floor(s / 43); this.events.push({ t: 'enter', to }); }

  /** eye and bike in the world */
  pose() {
    const t = this.turn, c = t ? along(t, Math.min(t.u, t.len)) : null, dx = t ? this.x - t.pts[0] : 0, x = c ? c.x + Math.cos(c.yaw) * dx : this.x, s = c ? c.s - Math.sin(c.yaw) * dx : this.s, p = this.st.world(x, 0, s);
    return { x: p.x, y: p.y, z: p.z, yaw: this.yaw, pitch: p.pitch * Math.cos(this.yaw - p.yaw), s, off: x };
  }

  // ------------------------------------------------------------------ everyone else
  /** may you cross? the junction ahead of you is always yours; the others change by the clock */
  private green(st: Street) { const l = this.lights.get(st.b.id)!; if (st === this.st && this.ahead < 150) return true; if (st.b === this.st.b && this.ahead < 150) return l.axis === st.db % 2 && l.amber <= 0 && !(st.db === (this.st.db + 2) % 4 && this.next === 'right' && this.ahead < 70); return l.axis === st.db % 2 && l.amber <= 0; }
  private traffic(dt: number) {
    for (const n of this.world.nodes) { const l = this.lights.get(n.id)!, mine = n === this.st.b && this.ahead < 150; if (l.amber > 0) { l.amber -= dt; if (l.amber <= 0) l.axis = l.axis ? 0 : 1; continue; } l.t += dt; if (mine) { if (l.axis !== this.st.db % 2) l.amber = 1.6; l.t = 0; } else if (l.t > 11) { l.t = 0; l.amber = 1.8; } }
    const near = [this.st, this.st.rev, ...this.st.b.arms.flatMap((q) => (q ? [q, q.rev] : [])), ...this.st.a.arms.flatMap((q) => (q ? [q, q.rev] : []))]; this.signals.length = 0; const done = new Set<string>();
    for (const q of near) { const key = `${q.b.id}${q.db}`; if (done.has(key)) continue; done.add(key); const l = this.lights.get(q.b.id)!, mine = l.axis === q.db % 2; this.signals.push({ on: q.base, end: q.dir > 0 ? 1 : 0, lamp: this.green(q) ? 0 : mine && l.amber > 0 ? 1 : 2 }); }
    const you = this.pose(), youV = this.v; this.stood = youV < 0.6 && !this.turn ? this.stood + dt : 0; const round = this.stood > 1.2; // you have pulled up: nobody queues behind you, they go round
    // who is in front of whom, lane by lane
    const lanes = new Map<Street, Mover[]>(); for (const c of this.cars) { const k = c.st; if (!lanes.has(k)) lanes.set(k, []); lanes.get(k)!.push(c); } for (const l of lanes.values()) l.sort((a, b) => a.s - b.s);
    for (const c of this.cars) {
      if (c.burst > 0) { c.burst += dt * 1.25; c.v *= 1 - dt * 1.5; if (c.burst >= 1) c.gone = true; }
      const mates = lanes.get(c.st)!, at = mates.indexOf(c); let gap = 1e9, lead = 0;
      for (let k = at + 1; k < mates.length; k++) { const o = mates[k]; if (o.s - c.s > 45) break; if (o.burst > 0 || Math.abs(o.off - c.off) > (o.kind.w + c.kind.w) / 2 + 0.15) continue; gap = o.s - c.s - (o.kind.l + c.kind.l) / 2; lead = o.v; break; }
      const L = c.st.L, line = L - c.st.to.cross - 6.4 - c.kind.l / 2; // the line they stop at
      if (!c.turn) { const to = this.world.next(c.st, c.go); if (!to) c.go = this.world.ways(c.st)[0];
        if (!this.green(c.st) && c.s < line + 1.5) { const g = line - c.s; if (g < gap && g > -1.5 && c.v * c.v < 2 * 6.5 * Math.max(0.5, g + 1)) { gap = Math.max(0.05, g); lead = 0; } }
        else if (to && L - c.s < 34) for (const o of lanes.get(to) ?? []) { if (o.s > 26) break; const g = L - c.s + o.s - (o.kind.l + c.kind.l) / 2; if (g < gap && Math.abs(o.off - c.off) < 1.6) { gap = Math.max(0.2, g); lead = o.v; } } }
      // you, if you are in front of them
      if (c.st === this.st && !this.turn && !c.turn && this.s > c.s && Math.abs(this.x - c.off) < c.kind.w / 2 + 0.7) { const g = this.s - c.s - c.kind.l / 2 - 1; if (g < gap) { gap = Math.max(0.05, g); lead = youV; } }
      let v0 = c.v0 * (c.st.zone.pace / 12); if (c.turn) v0 = Math.min(v0, Math.sqrt(3.2 * c.turn.r)); else if (c.go !== 'straight' && L - c.s < 40) v0 = Math.min(v0, 5 + (L - c.s) * 0.12);
      const T = c.kind.bike ? 0.8 : 1.15, s0 = c.kind.bike ? 1.2 : 1.9, dv = c.v - lead, star = s0 + Math.max(0, c.v * T + (c.v * dv) / (2 * Math.sqrt(1.7 * 2.6))), acc = clamp(1.7 * (1 - (c.v / v0) ** 4 - (gap < 200 ? (star / Math.max(0.3, gap)) ** 2 : 0)), -8, 1.7); c.v = Math.max(0, c.v + acc * dt); c.brake += (clamp(-acc * 0.5 + (c.v < 0.3 ? 0.55 : 0), 0, 1) - c.brake) * Math.min(1, dt * 7);
      // bikes thread between the lanes
      if (c.kind.bike && !c.turn && !(round && c.st === this.st && this.s - c.s < 26 && c.s < this.s + 3)) { let want = c.lx; if (gap < 14 && lead < c.v0 * 0.7) want = c.lx < -c.st.half * 0.5 ? -(c.st.half - 0.9) : -c.st.half * 0.5; c.wob += dt; c.off += clamp((want - c.off) * 1.4, -1.5, 1.5) * dt * Math.min(1, c.v / 4) + Math.sin(c.wob * 0.9 + c.seed * 9) * 0.05 * dt * c.v * 0.3; }
      this.advance(c, c.v * dt, dt);
      // how close was that?
      if (c.burst > 0 || c.gone) continue; const dx = c.x * c.on.dir, own = c.st === this.st || c.st === this.st.rev || !!this.turn || !!c.turn; if (!own) continue; void dx;
      const w = c.on.world(c.x, 0, c.z - c.on.z0), rx = w.x - you.x, rz = w.z - you.z, h = w.yaw + c.yaw, cs = Math.cos(h), sn = Math.sin(h), ox = -(rx * cs - rz * sn), oz = -(rx * sn + rz * cs), px = Math.abs(ox) - c.kind.w / 2 - 0.34, pz = Math.abs(oz) - c.kind.l / 2 - 0.85; // you, in its own frame
      if (px < 0 && pz < 0 && this.v > 0.5) { const side = Math.sign(rx * Math.cos(this.yaw) - rz * Math.sin(this.yaw)) || 1, soft = px > -0.24 && pz < -0.6; if (soft) { if (!c.passed) { this.events.push({ t: 'scrape', side, speed: this.v }); c.passed = true; this.knock *= 0.86; this.shake = 0.6; } this.nudge = -side; } else { c.burst = 0.001; this.hits++; this.hit = 1; this.shake = 1; this.knock *= 0.42; this.bob.v += 0.5; this.events.push({ t: 'hit', side, speed: this.v }); } }
      else if (!c.passed && pz < 0 && px < 0.75 && Math.abs(this.v - c.v * Math.cos(h - this.yaw)) > 3.2 && this.v > 5) { c.passed = true; this.near++; this.rush = Math.min(1.25, this.rush + 0.28); this.events.push({ t: 'near', side: Math.sign(rx * Math.cos(this.yaw) - rz * Math.sin(this.yaw)) || 1, speed: Math.abs(this.v - c.v * Math.cos(h - this.yaw)) }); }
      { const by = round && c.st === this.st && !c.turn && c.s < this.s + 3 && this.s - c.s < 26 && Math.abs(this.x - c.lx) < c.kind.w / 2 + 0.95, to = by ? Math.min(-0.2, this.x + 0.95 + c.kind.w / 2) : c.lx; if (by || (!c.kind.bike && !c.turn && Math.abs(c.off - c.lx) > 0.02)) c.off += clamp((to - c.off) * 1.3, -1.3, 1.3) * dt * Math.min(1, (c.v + 0.9) / 3); }
      if (!round && !c.kind.bike && c.st === this.st && c.s < this.s && this.s - c.s < 9 && youV < 3 && c.v < 1 && !this.stopped && this.r() < dt * 0.12) this.events.push({ t: 'horn', side: Math.sign(c.off - this.x) });
    }
    this.cars = this.cars.filter((c) => !c.gone);
    // the train over the avenue
    this.trainT += dt; const total = this.line.reduce((a, q) => a + q.L, 0); this.trains.length = 0; for (const lag of [0, 0.52]) { let z = (this.trainT * 13 + lag * (total + 260)) % (total + 260) - 40; if (z < 75 || z > total - 75) continue; for (const q of this.line) { if (z < q.L) { this.trains.push({ on: q.base, z: q.z(z) }); break; } z -= q.L; } }
  }
  private advance(c: Mover, ds: number, dt: number) {
    const from = c.yaw; c.odo = ((c.odo ?? 0) + ds) % 4096; if (c.turn) { const t = c.turn; t.u += ds; if (t.u >= t.len) { c.st = t.to; c.s = t.out + t.u - t.len; c.off = c.lx = t.x1; c.turn = null; c.passed = false; this.choose(c); } }
    else { c.s += ds; const to = this.world.next(c.st, c.go); if (to && c.go !== 'straight') { const t0 = this.cache2(c, to); if (c.s >= t0.pts[1]) { c.turn = { ...t0, u: c.s - t0.pts[1] }; } } else if (to && c.s >= c.st.L) { c.s -= c.st.L; const k = c.off / c.st.half; c.st = to; c.lx = (c.lx / c.lx) * k * to.half; c.off = k * to.half; this.choose(c); } }
    // place it in the road space of the street as built
    const st = c.st, b = st.base; let x = c.off, s = c.s, y = 0; if (c.turn) { const q = along(c.turn, c.turn.u); x = q.x; s = q.s; y = q.yaw; c.s = q.s; }
    c.on = b; c.x = x * st.dir; c.z = st.z(s); c.yaw = (st.dir > 0 ? 0 : Math.PI) + y; c.blink = c.go === 'left' ? 1 : c.go === 'right' ? -1 : 0; if (st.L - c.s > 45 && !c.turn) c.blink = 0; c.blink = c.blink ? -c.blink : 0;
    const turn = wrap(c.yaw - from) / Math.max(dt, 1e-3); c.roll += ((c.kind.bike ? clamp((turn * c.v) / 9.81, -0.5, 0.5) : clamp((-turn * c.v) / 90, -0.05, 0.05)) - c.roll) * Math.min(1, dt * 5);
  }
  private plans = new Map<string, Turn>();
  private cache2(c: Mover, to: Street) { const k = `${c.st.index}|${to.index}|${c.lx.toFixed(1)}|${c.kind.l}`; let t = this.plans.get(k); if (!t) { t = plan(c.st, to, c.go, c.lx, -clamp(Math.abs(c.lx), to.half * 0.27, to.half * 0.74), c.kind.w / 2 + 0.35, 13); this.plans.set(k, t); } return t; }
  private choose(c: Mover) { const w = this.world.ways(c.st), outer = c.lx < -c.st.half * 0.5 || c.st.half < 5, ok = w.filter((q) => q === 'straight' || (q === 'left' ? outer : !outer || c.st.half < 5)); const list = ok.length ? ok : w; c.go = list.includes('straight') && this.r() < 0.62 ? 'straight' : list[Math.floor(this.r() * list.length)]; }

  private make(st: Street, s: number): Mover | null {
    let q = this.r(), kind = KINDS[0]; for (const k of KINDS) { if (q < k.share) { kind = k; break; } q -= k.share; } if (st.half < 5 && kind.l > 6) kind = KINDS[3]; const inner = st.half < 5 ? st.half * 0.45 : this.r() < 0.5 ? st.half * 0.25 : st.half * 0.73, lx = -(kind.bike ? inner + (this.r() - 0.5) * 0.9 : inner);
    for (const c of this.cars) if (c.st === st && Math.abs(c.s - s) < (c.kind.l + kind.l) / 2 + 2.5 && Math.abs(c.off - lx) < (c.kind.w + kind.w) / 2 + 0.2) return null; if (st === this.st && Math.abs(s - this.s) < 12) return null;
    const tone = kind.model === 'songthaew' ? [[0.07, 0.16, 0.42], [0.62, 0.05, 0.05], [0.1, 0.3, 0.16]][Math.floor(this.r() * 3)] : kind.model === 'tuktuk' ? [0.07, 0.16, 0.42] : TONES[Math.floor(this.r() * TONES.length)], two = kind.model === 'tuktuk' ? [0.8, 0.5, 0.06] : kind.model === 'car' && this.r() < 0.35 ? [0.8, 0.5, 0.06] : kind.bike ? [[0.12, 0.12, 0.14], [0.3, 0.07, 0.07], [0.1, 0.13, 0.2], [0.34, 0.33, 0.3]][Math.floor(this.r() * 4)] : tone;
    const c: Mover = { on: st.base, model: kind.model, x: 0, y: 0, z: 0, yaw: st.dir > 0 ? 0 : Math.PI, roll: 0, a: tone, b: two, burst: 0, brake: 0, seed: this.r(), kind, st, s, lx, off: lx, v: kind.v * 0.7, v0: kind.v * (0.82 + this.r() * 0.36), turn: null, go: 'straight', bold: this.r(), passed: false, gone: false, id: this.ids++, wob: this.r() * 9 }; this.choose(c); this.advance(c, 0, 0.016); return c;
  }
  /** keep the streets round you busy, coming and going out of sight */
  private crowd(dt: number) {
    const you = this.pose(); this.cars = this.cars.filter((c) => { const p = c.on.world(c.x, 0, c.z - c.on.z0), dx = p.x - you.x, dz = p.z - you.z, d = Math.hypot(dx, dz), front = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) > 0; return front ? d < 330 : d < 95; });
    this.spawnT -= dt; const want = Math.round(34 * this.density); if (this.spawnT > 0 || this.cars.length >= want) return; this.spawnT = 0.12;
    const opts: [Street, number, number][] = [], me = this.st, far = this.s + 170; if (far < me.L - 10) opts.push([me, far, me.L - 12]); if (me.L - this.s - 170 > 20) opts.push([me.rev, 12, me.L - this.s - 170]);
    for (const q of me.b.arms) if (q && q !== me.rev) { const lo = Math.max(this.ahead < 26 ? 70 : 26, 170 - this.ahead); if (lo < q.L - 14) { opts.push([q, lo, q.L - 12]); opts.push([q.rev, 14, q.L - lo]); } } if (this.v > 6 && this.s > 95) opts.push([me, this.s - 94, this.s - 60]);
    if (!opts.length) return; const [st, a, b] = opts[Math.floor(this.r() * opts.length)], c = this.make(st, a + this.r() * Math.max(1, b - a)); if (c) this.cars.push(c);
  }
  private fill() { const me = this.st, all = [me, me, me.rev, ...me.b.arms.flatMap((q) => (q && q !== me.rev ? [q, q.rev] : []))]; for (let k = 0; k < 160 && this.cars.length < 30 * this.density; k++) { const st = all[Math.floor(this.r() * all.length)], c = this.make(st, 14 + this.r() * (st.L - 40)); if (c && !(st === me && Math.abs(c.s - this.s) < 22) && !(st === me.rev && Math.abs(st.L - c.s - this.s) < 14)) this.cars.push(c); } }
}
