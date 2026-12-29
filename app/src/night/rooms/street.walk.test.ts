// The two-minute walk down the street, and that nobody can see out of it from anywhere on the way.
import { describe, expect, it } from 'vitest';
import { World } from '../world';
import { depth, ray, type Solid } from './holes';
import { bake } from './kit';
import { build } from './plan';
import { place } from './places';
import { STROLL, WALKERS, along, length, rider, stroll } from './street.walk';

const p = place(new World(), 'street'), D = 1 / 10;
describe('the walk down the street', () => {
  it('is one smooth line, at a walking pace, two minutes long', () => {
    let far = 0; for (let t = D; t <= STROLL.long; t += D) { const a = stroll(t - D), b = stroll(t), v = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]) / D; far += v * D; expect(v, `at ${t.toFixed(1)}`).toBeLessThan(1.45); expect(Math.abs(b.at[1] - 1.56)).toBeLessThan(0.02);
      const yaw = (s: typeof a) => Math.atan2(s.look[0] - s.at[0], s.look[2] - s.at[2]); let d = yaw(b) - yaw(a); d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; expect(Math.abs(d) / D, `turning at ${t.toFixed(1)}`).toBeLessThan(0.95); }
    expect(far).toBeGreaterThan(60); expect(stroll(112).door).toBe(0); expect(stroll(119).door).toBe(1); expect(stroll(120).at[2]).toBeLessThan(39);
  });
  it('goes through nobody and nothing', () => {
    for (let t = 0; t <= STROLL.long; t += D) { const [x, , z] = stroll(t).at; expect(Math.abs(x)).toBeLessThan(z < -16 ? 14 : z < 0 ? 5.6 : 2.4);
      for (const [n, m] of Object.entries(p.marks)) if (n !== 'you3' && !n.startsWith('stroll')) expect(Math.hypot(m.x - x, m.z - z), `${n} at ${t.toFixed(1)}`).toBeGreaterThan(0.85);
      for (const w of WALKERS) { const d = (t - w.from) * w.pace; if (d < 0 || d > length(w.way)) continue; const a = along(w.way, d); expect(Math.hypot(a.x - x, a.z - z), `${w.who} at ${t.toFixed(1)}`).toBeGreaterThan(0.95); }
      const r = rider(t); expect(Math.hypot(r.x - x, r.z - z), `the scooter at ${t.toFixed(1)}`).toBeGreaterThan(1.3); for (const c of p.cars) expect(Math.hypot(c.x - x, c.z - z)).toBeGreaterThan(1.9); }
  });
  it('those who walk about go through nobody either', () => {
    for (const w of WALKERS) for (let d = 0; d < length(w.way); d += 0.1) { const a = along(w.way, d), t = w.from + d / w.pace; for (const [n, m] of Object.entries(p.marks)) if (n !== 'you3' && !n.startsWith('stroll')) expect(Math.hypot(m.x - a.x, m.z - a.z), `${w.who} and ${n}`).toBeGreaterThan(0.5); const r = rider(t); expect(Math.hypot(r.x - a.x, r.z - a.z), `${w.who} and the scooter at ${t.toFixed(1)}`).toBeGreaterThan(0.8); for (const o of WALKERS) if (o !== w) { const e = (t - o.from) * o.pace; if (e > 0 && e < length(o.way)) { const b = along(o.way, e); expect(Math.hypot(b.x - a.x, b.z - a.z), `${w.who} and ${o.who} at ${t.toFixed(1)}`).toBeGreaterThan(0.45); } } }
  });
});
describe('the street has no holes', () => {
  // how wide it is, and how high the roofs are: past the roofs is sky, anywhere else a ray must meet something
  const ZONES: [number, number, number, number][] = [[-26, -16, 15, 12.2], [-16, 0, 7, 12.2], [0, 33.8, 3.5, 12.2], [33.8, 40, 5, 10.35]];
  const out = (o: number[], d: number[]): string | null => { let [x, y, z] = o, n = ZONES.findIndex((q) => z >= q[0] && z < q[1]); for (let g = 0; g < 6; g++) { const q = ZONES[n], tx = d[0] ? ((d[0] > 0 ? q[2] : -q[2]) - x) / d[0] : 1e9, tz = d[2] ? ((d[2] > 0 ? q[1] : q[0]) - z) / d[2] : 1e9, ty = d[1] ? ((d[1] > 0 ? q[3] : 0) - y) / d[1] : 1e9, t = Math.min(tx, ty, tz); x += d[0] * t; y += d[1] * t; z += d[2] * t; const at = `x ${x.toFixed(1)} y ${y.toFixed(1)} z ${z.toFixed(1)}`; if (t === ty) return d[1] > 0 ? null : at; if (t === tx) return at; const m = n + (d[2] > 0 ? 1 : -1); if (m < 0 || m > 3) return y > 10.3 && m > 3 ? null : at; if (Math.abs(x) > ZONES[m][2]) return y > 10.3 ? null : at; if (y > ZONES[m][3]) return null; n = m; } return null; };
  it('wherever you stand and whichever way you look', () => {
    const solids: Solid[] = p.pieces.filter((q) => q.key !== 'walk.side').map((q) => { const b = bake(build(q.key)), P = new Int16Array(b.v), n = P.length / 12, v = new Float32Array(n * 3); for (let k = 0; k < n; k++) { v[k * 3] = (q.x ?? 0) + P[k * 12 + 2] / 2048; v[k * 3 + 1] = P[k * 12 + 1] / 2048; v[k * 3 + 2] = q.z + P[k * 12] / 2048; } const big = b.least[3], i = new Uint32Array(big + b.glass); i.set(b.i.subarray(0, big)); i.set(b.i.subarray(b.solid, b.solid + b.glass), big); return { v, i }; });
    const seen = new Set<string>(), w = 96, h = 54; let buf = new Float32Array(w * h); for (let z = -15; z <= 39; z += 3) for (const x of z % 2 ? [0] : [-1.4, 1.4]) for (let y = 0; y < 8; y++) for (const pitch of [0, 0.436]) { const q = { x, y: 1.56, z, yaw: (y * Math.PI) / 4, pitch, fov: 1.02, w, h }; buf = depth(solids, q, buf) as typeof buf; for (let k = 0; k < buf.length; k++) if (buf[k] === Infinity) { const e = out([x, 1.56, z], ray(q, k % w, (k / w) | 0)); if (e) seen.add(e); } }
    expect([...seen].slice(0, 20)).toEqual([]);
  }, 120000);
});
