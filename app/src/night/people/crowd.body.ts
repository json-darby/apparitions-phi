// The brain's own idea of where a body is. The same sums move.ts does for speed, turning and place, so a Mover given the
// same Want on the same frame stands on the same spot; what little is left over (a nudge aside) is fed back by drive().
import type { Mover, Want } from './move';
import type { Soul } from './crowd';

const { PI, max, min, abs, floor, sin, cos, exp, ceil } = Math, TAU = PI * 2;
export const clamp = (v: number, a: number, b: number) => min(b, max(a, v)), wrap = (a: number) => a - TAU * floor((a + PI) / TAU);

/** move one body on by dt: speed eases to what is wanted, it turns no faster than people turn, and it goes where it faces */
export function walk(p: Soul, dt: number) {
  const w = p.want as Required<Want>, n = ceil(dt / 0.0201), h = dt / n, seated = p.sitting; p.sitT += dt; const want = !seated && p.sitT > 1.3 ? clamp(w.speed, 0, p.top) : 0;
  for (let i = 0; i < n; i++) {
    const dy = seated ? 0 : wrap(w.heading - p.h), om = want > p.v ? 3.1 : 3.5, v0 = p.v, e = exp(-om * h), d = p.v - want, k = (p.va + om * d) * h; p.va = (p.va - om * k) * e; p.v = max(0, want + (d + k) * e);
    if (want > 0.05 || p.v > 0.15) p.turning = abs(dy) > 0.01; else if (abs(dy) > 0.3) p.turning = true; else if (abs(dy) < 0.02) p.turning = false;
    const most = p.v < 0.35 ? 2.3 : 1.55; p.wr += (clamp(p.turning ? dy * 2.8 : 0, -most, most) - p.wr) * (1 - exp(-7 * h)); p.h += p.wr * h; const go = (v0 + p.v) / 2 * h; p.x += sin(p.h) * go; p.z += cos(p.h) * go;
  }
}

/** Put a Mover where this person is: once, when they first come close enough to be given a body */
export function settle(p: Soul, m: Mover) { shift(m, p.x - m.x, -p.z - m.y); m.v = p.v; m.va = p.va; m.wr = p.wr; m.turning = p.turning; m.seat = p.seat; if (abs(m.z - p.y) > 0.02) { m.z = m.lz.p = p.y; m.lz.v = 0; for (const f of m.foot) f.z = f.tz = p.y; } const t = wrap(p.h - m.yaw); if (abs(t) > 1e-6) turn(m, t, m.x, m.y); p.hopped = 0; }
/** Somebody who is already walking when you first see them has been walking for a while: let the body take those steps before it is shown,
 *  or it sets off from a standstill at full speed and lunges. Call it once, straight after settle(), with your own step() */
export function rehearse(p: Soul, m: Mover, step: (m: Mover, w: Want, dt: number) => void) {
  if (p.sitting || p.v < 0.12) return; const v = p.v, w: Want = { speed: v, heading: p.h, act: 'none', sit: 'stand', ground: () => p.y, bag: p.want.bag }; m.v = 0; m.va = 0;
  for (let i = 0, n = 30 + (p.id * 7) % 23; i < n; i++) step(m, w, 0.05); const t = wrap(p.h - m.yaw); if (abs(t) > 1e-6) turn(m, t, m.x, m.y); shift(m, p.x - m.x, -p.z - m.y); m.v = v; m.va = p.va; m.wr = p.wr;
}
/** Every frame, instead of step(m, want, dt): hands over what they want, follows them round corners into the next
 *  street's road space, and lets the body drift back onto the brain's spot no faster than `slip` m/s.
 *  Call it after crowd.frame(dt), then your own step(m, p.want, dt) */
export function drive(p: Soul, m: Mover, dt: number, slip = 0.35) {
  if (p.hopped) { turn(m, p.hopTurn, 0, 0); shift(m, p.hopX, -p.hopZ); p.hopped = 0; } m.seat = p.seat; if (!p.sitting && abs(m.v - p.v) > 0.08) { m.v = p.v; m.va = p.va; } const dx = p.x - m.x, dy = -p.z - m.y, d = Math.hypot(dx, dy); if (d > 1.2) { settle(p, m); return; } if (d > 0.004) { const k = min(1, (slip + 4 * max(0, d - 0.15)) * dt / d); /* the further off, the faster: somebody held at the edge of the road once walked on without their own mind */ shift(m, dx * k, dy * k); }
}
function shift(m: Mover, dx: number, dy: number) { m.x += dx; m.y += dy; for (const f of m.foot) if (abs(dx) + abs(dy) > 0.05) { f.x += dx; f.y += dy; f.tx += dx; f.ty += dy; } }
/** turn everything about a point; + is towards larger yaw */
function turn(m: Mover, a: number, ox: number, oy: number) { const c = cos(a), s = sin(a), rx = (x: number, y: number) => ox + (x - ox) * c - (y - oy) * s, ry = (x: number, y: number) => oy + (x - ox) * s + (y - oy) * c; const x = rx(m.x, m.y); m.y = ry(m.x, m.y); m.x = x; m.yaw += a; for (const f of m.foot) { let q = rx(f.x, f.y); f.y = ry(f.x, f.y); f.x = q; q = rx(f.tx, f.ty); f.ty = ry(f.tx, f.ty); f.tx = q; f.yaw += a; f.tyaw += a; q = f.vx * c - f.vy * s; f.vy = f.vx * s + f.vy * c; f.vx = q; } }
