// Two short takes of one person, played by the street's own movement (night/people/move.ts): she turns round and looks at you,
// and she looks at you, turns and walks away. Only when and where is decided here; how a body does it is the engine's.
import { girth, make, pose, rig, size, skin, step, type Mover, type Want } from '../../night/people/move';
import type { Eye, Figure, Pose } from './figure';

export type TakeName = 'turnsRound' | 'walksAway';
const ease = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (t * 6 - 15) + 10); };
export const LONG: Record<TakeName, number> = { turnsRound: 6, walksAway: 9.5 };

export class Take {
  m: Mover; t = 0; private want: Want = {}; private q: Float32Array; private b: Float32Array; readonly P: Pose; eye: Eye; private was = [0, 0]; private v = [0, 0]; private tv = [0, 0]; private hv = [0, 0]; private seenFirst = false; private spin = 0; private bow = [0, 0.055, 1.003];
  constructor(readonly fig: Figure, readonly name: TakeName) {
    const H = fig.head, r = rig(H.bones, 0, girth(H.bones, fig.flat(), 11, 3, 7)), back = name === 'turnsRound';
    this.m = make(H.person, r, { yaw: back ? -2.55 : -0.16, shoe: 'flipflops' }); this.q = new Float32Array(size(r)); this.b = new Float32Array(r.n * 12);
    this.eye = back ? { x: 0, y: -2.35, z: 1.36, yaw: 0, mid: -0.045, half: 0.250 } : { x: 0, y: -2.5, z: 1.34, yaw: 0, mid: -0.050, half: 0.262 };
    this.P = { bones: this.b, x: 0, y: 0, z: 0, yaw: 0, smile: 0, shut: 0, tail: [0, 0], hem: [0, 0], twist: 0, far: -this.eye.y }; this.m.next.look = 99; this.m.next.idle = 99; this.m.idle = 'hang'; { const S = this.m.S; S.abd = S.abd.map((a) => a * 0.90); }
    for (let i = 0; i < 150; i++) this.move(1 / 60, true); this.t = 0; this.follow(-1); this.P.tail = [0, 0]; this.P.hem = [0, 0]; this.tv = [0, 0]; this.hv = [0, 0];
  }
  private cam = 0;
  /** the camera stays with her from side to side, slowly, like somebody watching */
  private follow(dt: number) { const h = this.m.rig.names.indexOf('spine_03') * 12, b = this.b, H = this.fig.head.cen, p = [0, 1].map((r) => b[h + r * 4] * H[0] + b[h + r * 4 + 1] * H[1] + b[h + r * 4 + 2] * 1.2 + b[h + r * 4 + 3]), to = this.m.x + p[0] * Math.cos(this.m.yaw) - p[1] * Math.sin(this.m.yaw); if (dt < 0) { this.eye.x = to; this.cam = 0; return; } const w = this.name === 'turnsRound' ? 3.6 : 2.2; this.cam += (w * w * (to - this.eye.x) - 2 * w * this.cam) * dt; this.eye.x += this.cam * dt; }
  private move(dt: number, before = false) {
    const m = this.m, w = this.want, t = before ? 0 : this.t, me = { x: this.eye.x, y: this.eye.y, z: this.eye.z + 0.02 }, back = this.name === 'turnsRound'; m.next.idle = 9; let shut = 0, smile = 0; const blink = (at: number) => { const u = t - at; if (u > 0 && u < 0.27) shut = Math.max(shut, u < 0.07 ? ease(u / 0.07) : u < 0.1 ? 1 : 1 - ease((u - 0.1) / 0.17)); };
    if (back) { w.speed = 0; w.heading = t < 1.62 ? -2.55 : -0.30; w.look = t < 1.15 ? { x: m.x + Math.sin(-2.62) * 4, y: m.y - Math.cos(-2.62) * 4, z: 1.2 } : me; m.next.look = 9; blink(1.28); blink(4.35); smile = 0.75 * ease((t - 3.0) / 0.9); }
    else { const go = t > 1.75; w.heading = go ? -Math.PI : -0.16; w.speed = t > 2.25 ? m.S.pace * 0.94 : 0; w.look = t < 2.15 ? me : { x: m.x + Math.sin(-Math.PI) * 6, y: m.y + 6, z: 1.25 }; if (t > 2.15 && t < 3.4) w.look = null; m.next.look = 9; blink(0.95); blink(2.3); smile = 0.7 * ease((t + 0.6) / 0.9) * (1 - ease((t - 1.5) / 0.7)); }
    if (!before) this.t += dt;
    // the neck follows about a third of a second behind what it aims at: while the body is turning under it, aim that much ahead, or the face swings past you
    if (w.look) { const g = Math.atan2(w.look.x - m.x, -(w.look.y - m.y)) - this.spin * 0.28, d = Math.hypot(w.look.x - m.x, w.look.y - m.y); w.look = { x: m.x + Math.sin(g) * d, y: m.y - Math.cos(g) * d, z: w.look.z }; }
    const yaw0 = m.yaw; step(m, w, dt); { let d = m.yaw - yaw0; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; this.spin += (d / dt - this.spin) * (1 - Math.exp(-30 * dt)); } this.P.smile = smile; this.P.shut = shut;
    // the bow and the hem hang from her and are pulled about by her
    pose(m, this.q); skin(m.rig, this.q, this.b); const k = m.rig.names.indexOf('pelvis') * 12, b = this.b, p = [0, 1].map((r) => b[k + r * 4] * this.bow[0] + b[k + r * 4 + 1] * this.bow[1] + b[k + r * 4 + 2] * this.bow[2] + b[k + r * 4 + 3]), c = Math.cos(m.yaw), s = Math.sin(m.yaw), at = [m.x + p[0] * c - p[1] * s, m.y + p[0] * s + p[1] * c];
    if (!this.seenFirst) { this.was = at; this.seenFirst = true; } const v = [(at[0] - this.was[0]) / dt, (at[1] - this.was[1]) / dt], a = [(v[0] - this.v[0]) / dt, (v[1] - this.v[1]) / dt].map((q) => Math.max(-6, Math.min(6, q))); this.was = at; this.v = v; const ax = a[0] * c + a[1] * s, ay = -a[0] * s + a[1] * c, fwd = m.v;
    const T = this.P.tail, E = this.P.hem, hang = (o: [number, number], u: number[], w0: number, z: number, g: number, back0: number, most: number) => { const to = [0, back0]; [ax, ay].forEach((q, i) => { u[i] += (-w0 * w0 * (o[i] - to[i]) - 2 * z * w0 * u[i] - q * g) * dt; o[i] = Math.max(-most, Math.min(most, o[i] + u[i] * dt)); }); };
    hang(T, this.tv, 7.5, 0.16, 0.5, 0.012 * fwd, 0.07); hang(E, this.hv, 9, 0.35, 0.28, 0.010 * fwd, 0.03);
    const P = this.P; P.x = m.x; P.y = m.y; P.z = m.z; P.yaw = m.yaw; const h0 = m.o; P.twist = (h0[8] ?? 0) * 4;
  }
  next(dt: number) { this.move(dt); this.follow(dt); this.P.far = this.m.y - this.eye.y; return this.t < LONG[this.name]; }
}
