// Inside a shop, on foot. Tap the floor and you walk there, round whatever stands in the way; drag and you look about.
// The room is the one that was built behind the window (rooms/), so what you saw from the bike is what you walk into.
import type { Frame } from './gl';
import type { At } from './rooms/draw';
import { free, nearest, way, type Tended } from './rooms/walk';
import type { Street } from './world';

const { sin, cos, atan2, atan, tan, hypot, min, max, exp, PI } = Math, ease = (t: number) => { const x = min(1, max(0, t)); return x * x * (3 - 2 * x); }, round = (a: number) => atan2(sin(a), cos(a));
/** seconds to go dark, and to come back */
const DARK = 0.32, LIGHT = 0.55;
/** the eye above the floor, and a walking pace */
const EYE = 1.56, PACE = 1.35;

export class Indoors {
  /** you are in there */ on = false; x: number; z: number; /** 0 looks straight in from the street, to the right is more */ yaw = 0; pitch = -0.06;
  private path: [number, number][] = []; private v = 0; private step_ = 0; private dip = 0; private going: { to: boolean; done: () => void } | null = null; private held = false; private aim: number | null = null; private idle = 9; private keys = new Set<string>(); private slide = [0, 0]; private first = true;
  /** bent over something small: what, from which side, how high, how near, and 0..1 how far down you are */ private over: { p: [number, number, number]; turn: number; tilt: number; far: number } | null = null; private was: [number, number, number] | null = null; private k = 0; private drift = 0;
  /** look at this from close by: a place in the room. Null, and you stand up again */
  bend(p: [number, number, number] | null, tilt = 0.5, far = 0.4, /** it is somebody's face: everything stays sharp */ face = false) { if (p) { this.face = face; if (this.over) this.was = this.now(); else this.k = 0; this.over = { p, turn: 0.16, tilt, far }; this.drift = this.was ? 0 : 1; this.up_ = false; this.path = []; this.aim = null; this.held = false; this.slide = [0, 0]; if (this.still) this.drift = 1; } else if (this.over) { this.up_ = true; } }
  private up_ = false; private face = false; private now(): [number, number, number] { const o = this.over!, w = this.was, e = ease(this.drift); return w ? [w[0] + (o.p[0] - w[0]) * e, w[1] + (o.p[1] - w[1]) * e, w[2] + (o.p[2] - w[2]) * e] : o.p; }
  /** where your eyes are in the room while you talk to somebody across a counter: they keep looking there */
  get facing(): [number, number] | null { const o = this.over; return o && this.face && !this.up_ ? [o.p[0] + o.far * sin(o.turn) * cos(o.tilt), o.p[2] + o.far * cos(o.turn) * cos(o.tilt)] : null; }
  get bent() { return !!this.over && !this.up_; } get close() { return ease(this.k); }
  constructor(readonly at: At, readonly st: Street, private walk: Tended, readonly floor: number, private still = false) { [this.x, this.z] = walk.from; this.yaw = atan2(-this.x, 3); }
  /** past the threshold: until then you are still walking in */ private get in() { return free(this.walk, this.x, this.z); }
  private get across() { return this.at.row[9]; }
  /** dark, change, light again. Going in, you are in the open doorway, looking in, and walk: the people on the pavement are behind you, never in front */
  cut(to: boolean, done: () => void = () => {}) { this.going = { to, done }; if (!to) this.path = []; }
  get dark() { return ease(this.dip); } get busy() { return !!this.going; }

  /** the finger moves: the room turns with it, as if you held it */
  look(dx: number, dy: number, w: number, h: number, fov: number) { if (this.over) { if (!this.up_) { this.over.turn -= (dx / w) * 2.6; this.over.tilt = min(1.32, max(0.12, this.over.tilt + (dy / h) * 2)); } return; } const up = 2 * tan(fov / 2); this.held = true; this.aim = null; this.idle = 0; const a = -(dx / w) * up * (w / h) * 1.15, b = (dy / h) * up; this.yaw += a; this.pitch = min(0.75, max(-0.85, this.pitch + b)); this.slide = [a, 0]; }
  letGo() { this.held = false; }
  /** another window, or a locked screen: every key and finger is let go, since nobody will say so */
  release() { this.keys.clear(); this.held = false; }
  /** a tap: -1..1 across and up the picture. The floor there is where you go */
  tap(px: number, py: number, w: number, h: number, fov: number) {
    if (!this.on || this.going || this.over) return; const up = tan(fov / 2), a = px * up * (w / h), b = py * up, down = b * cos(this.pitch) + sin(this.pitch), ahead = cos(this.pitch) - b * sin(this.pitch), dx = sin(this.yaw) * ahead + cos(this.yaw) * a, dz = -cos(this.yaw) * ahead + sin(this.yaw) * a;
    const far = down < -0.02 ? min(6.5, EYE / -down) : 3.2, l = hypot(dx, dz) || 1, len = down < -0.02 ? far * l : far; let to: [number, number] | null = null; for (let d = min(len, 8); d > 0.3 && !to; d -= 0.25) to = nearest(this.walk, this.x + (dx / l) * d, this.z + (dz / l) * d, 0.45);
    if (to) this.go(to);
  }
  private go(to: [number, number]) { const p = way(this.walk, [this.x, this.z], to) ?? null; if (!p) return; this.path = p.slice(1); this.aim = null; this.idle = 9; }
  /** how far it is to the wall that way. The room is a box: its sides, its back, and the street */
  private open(a: number) { const w = this.walk, dx = sin(a), dz = -cos(a), x1 = w.x0 + w.nx * w.cell, side = dx > 0 ? (x1 - this.x) / max(dx, 1e-4) : (w.x0 - this.x) / min(dx, -1e-4), end = dz > 0 ? (0.2 - this.z) / max(dz, 1e-4) : (w.z0 - this.z) / min(dz, -1e-4); return min(side, end); }
  /** where to look once you are there: the way you came to look, unless that is a wall in your face. Then the nearest turn that shows you the room */
  private view(): number | null { if (this.open(this.yaw) > 2.6) return null; for (let q = 0.2; q <= PI; q += 0.2) { const r = this.open(this.yaw + q), l = this.open(this.yaw - q); if (max(r, l) > 3.2) return this.yaw + (r > l ? q + 0.15 : -q - 0.15); } return null; }
  key(k: string, down: boolean) { const m = ({ ArrowUp: 'f', w: 'f', ArrowDown: 'b', s: 'b', ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r' } as Record<string, string>)[k]; if (!m) return false; if (down) { this.keys.add(m); if ((m === 'f' || m === 'b') && this.in) this.path = []; } else this.keys.delete(m); return true; }

  step(dt: number) {
    if (this.going) { this.dip = min(1, this.dip + dt / DARK); if (this.dip >= 1) { const q = this.going; this.going = null; this.on = q.to; if (q.to) { this.path = this.walk.enter.slice(1); this.idle = 9; } q.done(); } } else if (this.dip > 0) this.dip = max(0, this.dip - dt / LIGHT);
    if (this.over) { const v = this.still ? 9 : 1.05; this.k = this.up_ ? max(0, this.k - dt * v * 1.25) : min(1, this.k + dt * v); this.drift = min(1, this.drift + dt * 1.5); if (this.up_ && this.k <= 0) { this.over = null; this.was = null; this.up_ = false; } const t = (this.keys.has('r') ? 1 : 0) - (this.keys.has('l') ? 1 : 0), u = (this.keys.has('f') ? 1 : 0) - (this.keys.has('b') ? 1 : 0); if (this.over) { this.over.turn += t * dt * 1.4; this.over.tilt = min(1.32, max(0.12, this.over.tilt + u * dt * 0.9)); } return; }
    if (!this.on) return; const K = this.keys, turn = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0), fwd = this.in ? (K.has('f') ? 1 : 0) - (K.has('b') ? 0.7 : 0) : 0; this.idle += dt; if (turn) { this.yaw += turn * dt * 1.7; this.idle = 0; }
    if (!this.held) { this.slide[0] *= exp(-dt * 7); this.yaw += this.slide[0] * min(1, dt * 60) * 0.5; if (Math.abs(this.slide[0]) < 1e-4) this.slide[0] = 0; }
    let want = 0, hx = 0, hz = 0;
    if (fwd) { hx = sin(this.yaw) * Math.sign(fwd); hz = -cos(this.yaw) * Math.sign(fwd); want = PACE * Math.abs(fwd); }
    else if (this.path.length) { let left = hypot(this.path[0][0] - this.x, this.path[0][1] - this.z); for (let i = 1; i < this.path.length; i++) left += hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1]); want = min(PACE, 0.12 + left * 1.6); const [tx, tz] = this.path[0], d = hypot(tx - this.x, tz - this.z); hx = (tx - this.x) / (d || 1); hz = (tz - this.z) / (d || 1); if (d < 0.05) { this.path.shift(); if (!this.path.length) { want = 0; this.aim = this.idle > 0.8 ? (this.first ? this.walk.yaw : this.view()) : null; this.first = false; } } else this.aim = left > 0.5 ? atan2(hx, -hz) : this.aim; }
    this.v += (want - this.v) * (1 - exp(-dt * (want > this.v ? 4 : 9)));
    if (want && this.v > 0.01) { let m = this.v * dt; if (!fwd && this.path.length) m = min(m, hypot(this.path[0][0] - this.x, this.path[0][1] - this.z)); const x = this.x + hx * m, z = this.z + hz * m; if (!fwd || free(this.walk, x, z)) { this.x = x; this.z = z; } else if (free(this.walk, x, this.z)) this.x = x; else if (free(this.walk, this.x, z)) this.z = z; else this.v = 0; this.step_ += m; } else if (!want && this.v < 0.02) this.v = 0;
    // walking somewhere, you look where you are going; a finger on the glass is always listened to first
    if (this.aim !== null && !this.held && this.idle > 0.8) this.yaw += round(this.aim - this.yaw) * (1 - exp(-dt * 2.4));
  }
  /** how the picture is held: wide enough to see a room from inside it */
  fov(w: number, h: number) { const wide = w > h ? 1.12 : min(1.5, 2 * atan(0.52 / (w / h))), near = w > h ? 0.74 : min(1.15, 2 * atan(0.27 / (w / h))); return wide + (near - wide) * this.close; }
  /** is this what there is to see? Then the ride's own picture gives way to it */
  frame(f: Frame, w: number, h: number) {
    if (!this.on) { f.fade *= 1 - this.dark; return; } const t = this.at, st = this.st, side = t.side, bob = this.still ? 0 : this.v / PACE, y = this.floor + EYE + sin(this.step_ * 2 * PI / 0.72) * 0.014 * bob, z = t.z - side * this.x * this.across, s = z - st.z0, x = side * (t.x - this.z), W = st.world(x, y, s), yw = st.at(s).yaw, sway = cos(this.step_ * PI / 0.72) * 0.006 * bob;
    let ex = W, yaw = this.yaw + sway, pitch = this.pitch, up = y; const e = this.close; f.close = this.face ? 0 : e; f.soft = this.face ? e : 0;
    if (this.over && e > 0) { // down to it: the eye travels, and keeps the thing where the words leave room for it: higher up on a short screen
      const o = this.over, p = this.now(), c = [p[0] + o.far * sin(o.turn) * cos(o.tilt), p[1] + o.far * sin(o.tilt), p[2] + o.far * cos(o.turn) * cos(o.tilt)], me = [this.x, y, this.z], q = me.map((v, i) => v + (c[i] - v) * e), t = this.fov(w, h), dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], a = w > h * 1.05; const ty = atan2(dx, -dz) - (a ? t * (this.face ? 0.31 : 0.2) * min(1.5, w / h - 0.5) : 0) * e, tp = atan2(dy, hypot(dx, dz)) - (a ? 0.02 : t * (this.face ? 0.28 : 0.17 + 0.17 * min(1, max(0, (800 - h) / 160)))) * e, m = ease(min(1, e * 1.7));
      yaw += round(ty - yaw) * m; pitch += (tp - pitch) * m; up = q[1]; ex = st.world(side * (this.at.x - q[2]), up, this.at.z - side * q[0] * this.across - st.z0); }
    Object.assign(f.cam, { x: ex.x, y: ex.y, z: ex.z, yaw: yw + (side * PI) / 2 + yaw, pitch, roll: 0, up }); f.on = st; f.s = s; f.x = x; f.fov = this.fov(w, h); f.bike = { x: W.x, z: W.z, yaw: yw, s, off: x }; f.cockpit.on = false; f.words = []; f.board = undefined; f.rush = 0; f.hit = 0; f.speed = 0; f.gems = undefined; f.fade *= 1 - this.dark;
  }
}
