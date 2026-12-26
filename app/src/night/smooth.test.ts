// Is it smooth? The same rides, watched through the rider's eyes at 30, 60 and 120 pictures a second and with a phone that
// keeps dropping them. Every number is the worst moment of the whole ride, not an average.
import { describe, expect, it } from 'vitest';
import { eyeOf } from './camera';
import { Controls } from './controls';
import { Ride } from './ride';
import { framing } from './stage';
import { World, places, type Way } from './world';

const w = new World(), all = places(w), view = framing(390, 844), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type Shot = { t: number; x: number; y: number; z: number; yaw: number; roll: number; pitch: number; v: number };
export interface Worst { /** m/s2 */ push: number; /** m/s3 */ jerk: number; /** rad/s */ turn: number; /** rad/s2 */ swing: number; roll: number; rollKick: number; pitch: number; pitchKick: number; at: Record<string, string> }
/** steps of a fiftieth of a second or more: what an eye can tell apart, and the same yardstick at every frame rate */
function worst(a: Shot[], note: string[]): Worst {
  const o: Worst = { push: 0, jerk: 0, turn: 0, swing: 0, roll: 0, rollKick: 0, pitch: 0, pitchKick: 0, at: {} }, put = (k: Exclude<keyof Worst, 'at'>, v: number, i: number) => { if (v > o[k]) { o[k] = v; o.at[k] = note[i]; } };
  const h = 1 / 30, at = (t: number, k: 'x' | 'y' | 'z' | 'yaw' | 'roll' | 'pitch', i: number) => { while (i > 0 && a[i].t > t) i--; while (i < a.length - 2 && a[i + 1].t < t) i++; const p = a[i], q = a[i + 1], f = (t - p.t) / (q.t - p.t); return p[k] + (k === 'yaw' ? wrap(q.yaw - p.yaw) : q[k] - p[k]) * f; };
  for (let i = 0, t = h * 3; t < a[a.length - 1].t - h * 3; t += h) {
    while (a[i + 1].t < t) i++; const g = (k: 'x' | 'z' | 'yaw' | 'roll' | 'pitch') => [-1.5, -0.5, 0.5, 1.5].map((n) => at(t + n * h, k, i)), [X, Z, Y, R, P] = [g('x'), g('z'), g('yaw'), g('roll'), g('pitch')], d2 = (v: number[]) => (v[3] - v[2] - v[1] + v[0]) / (2 * h * h), d3 = (v: number[]) => (v[3] - 3 * v[2] + 3 * v[1] - v[0]) / (h * h * h), y1 = wrap(Y[2] - Y[1]) / h, y2 = (wrap(Y[3] - Y[2]) - wrap(Y[1] - Y[0])) / (2 * h * h);
    put('push', Math.hypot(d2(X), d2(Z)), i); put('jerk', Math.hypot(d3(X), d3(Z)), i); put('turn', Math.abs(y1), i); put('swing', Math.abs(y2), i); put('roll', Math.abs(R[2] - R[1]) / h, i); put('rollKick', Math.abs(d2(R)), i); put('pitch', Math.abs(P[2] - P[1]) / h, i); put('pitchKick', Math.abs(d2(P)), i);
  }
  return o;
}
/** a thumb that wanders, pushes to the end and lets go, brakes now and then, and says a way at each junction, sometimes late */
function go(frame: (i: number) => number, busy = true, long = 420, seed = 5) {
  const p = all.find((q) => q.id === 'spa')!, r = new Ride(w, { st: p.street, s: p.s }, 3), c = new Controls(); r.density = 0; r.cars = []; r.go(); let n = seed, t = 0, plan = 1e9, key = -1, slot = -1, nodes = 0; const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647), out: Shot[] = [], note: string[] = [];
  c.stick.reach = 74; c.stick.down(1, 0, 0);
  for (let i = 0; t < long; i++) {
    const dt = frame(i); t += dt; const s = Math.floor(t / 1.7); if (s !== slot) { slot = s; const a = rnd(), b = rnd(); if (busy) c.stick.move(1, a < 0.3 ? 0 : (a - 0.65) * 230, b < 0.12 ? 74 : b < 0.3 ? -70 : 0); }
    if (key !== r.st.index) { key = r.st.index; plan = 24 + rnd() * 70; nodes++; } if (!r.next && !r.late && r.ahead < plan) { const o = r.ways; r.next = o[Math.floor(rnd() * o.length)] as Way; }
    r.step(dt, c.read(dt)); const e = eyeOf(r, view); out.push({ t, x: e.x, y: e.y, z: e.z, yaw: e.yaw, roll: e.roll, pitch: e.pitch, v: r.v }); note.push(`${r.st.a.id}>${r.st.b.id} ${r.s.toFixed(0)}/${r.st.L.toFixed(0)} x ${r.x.toFixed(2)} v ${r.v.toFixed(1)}${r.turn ? ' ' + r.turn.way : ''}`);
  }
  return { r, out, nodes, worst: worst(out, note) };
}
const uneven = (i: number) => (i % 41 === 9 ? 0.095 : i % 7 === 3 ? 0.05 : i % 3 === 0 ? 1 / 30 : 1 / 60), show = (o: Worst) => Object.entries(o).filter(([k]) => k !== 'at').map(([k, v]) => `${k} ${(v as number).toFixed(2)}${process.env.WHERE ? ` (${o.at[k]})` : ''}`).join(process.env.WHERE ? '\n   ' : '  ');

describe('smooth', () => {
  const rates: [string, (i: number) => number][] = [['60', () => 1 / 60], ['30', () => 1 / 30], ['120', () => 1 / 120], ['dropping', uneven]];
  for (const [name, f] of rates) for (const busy of [true, false]) it(`${busy ? 'a restless thumb' : 'nobody touching it'}, seven minutes, ${name} a second`, () => {
    const g = go(f, busy), o = g.worst, gaps = name === 'dropping' ? 1.5 : 0; /* the yardstick cuts straight across a missing picture, which costs it this much */ if (process.env.SHOW) console.log(`${name} ${busy ? 'busy' : 'calm'}: ${g.nodes} streets\n   ${show(o)}`); expect(g.nodes).toBeGreaterThan(14);
    expect(o.push).toBeLessThan((busy ? 12.5 : 9) + gaps); expect(o.jerk).toBeLessThan(name === 'dropping' ? 600 : 240); expect(o.turn).toBeLessThan(2.1); expect(o.swing).toBeLessThan(busy ? 11.5 : 6); expect(o.roll).toBeLessThan(0.95); expect(o.rollKick).toBeLessThan(busy ? 6 : 4.5); expect(o.pitch).toBeLessThan(0.35); expect(o.pitchKick).toBeLessThan(2.2);
  });
  it('is the same ride at any frame rate', () => {
    const ride = (dt: number) => { const p = all.find((q) => q.id === 'spa')!, r = new Ride(w, { st: p.street, s: p.s }, 3); r.density = 0; r.cars = []; r.go(); for (let i = 0, t = 0; i < Math.round(60 / dt); i++, t += dt) { if (!r.next && !r.late && r.ahead < 60) r.next = r.ways[0]; r.step(dt, { steer: Math.floor(t / 3) % 2 ? 0.7 : -0.7, gas: 0, brake: Math.floor(t / 5) % 4 === 3 ? 0.6 : 0 }); } return { ...r.pose(), went: r.travelled }; };
    const a = ride(1 / 60); for (const dt of [1 / 30, 1 / 120]) { const b = ride(dt); if (process.env.SHOW) console.log(`after a minute, ${a.went.toFixed(0)} m, ${Math.round(1 / dt)} against 60: ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)} m apart`); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(3); }
  });
  it('pulls away, pulls in and stops without a jolt', () => {
    const p = all.find((q) => q.id === 'hotel')!, r = new Ride(w, { st: p.street, s: 40 }, 5); r.density = 0; r.cars = []; r.go(); let a = 0, was = 0, hard = 0, last = 0; for (let i = 0; i < 60 * 30; i++) { if (p.s - r.s < 70) r.halt = r.stopped ? r.halt : p.s; r.step(1 / 60, { steer: 0, gas: 0, brake: 0 }); const now = (r.v - was) * 60; was = r.v; if (i) hard = Math.max(hard, Math.abs(now - a) * 60); a = now; if (r.v > 0) last = Math.abs(now); }
    if (process.env.SHOW) console.log(`stopping: worst change of braking ${hard.toFixed(1)} m/s3, last touch ${last.toFixed(2)} m/s2, ${Math.abs(r.s - p.s).toFixed(2)} m from the door`); expect(r.stopped).toBe(true); expect(Math.abs(r.s - p.s)).toBeLessThan(0.6); expect(hard).toBeLessThan(32); expect(last).toBeLessThan(0.6);
  });
});
