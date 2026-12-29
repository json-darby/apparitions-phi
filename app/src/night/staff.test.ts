// The people who work in the shops: everybody is somebody we have, stands on the floor and in nothing, and the way in stays clear.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRINKS, onCounter } from './drinks';
import { Indoors } from './indoors';
import { bake, type Kit } from './rooms/kit';
import type { At } from './rooms/draw';
import { ROOMS, WHOLE, build } from './rooms/plan';
import { clear, free } from './rooms/walk';
import { kindOf } from './shops';
import { floorPlan, heading, JOBS, onStreet } from './staff';
import { buildCity } from './city';
import { Crowd } from './people/crowd';
import { Ride } from './ride';
import { World } from './world';

const cast = JSON.parse(readFileSync('public/packs/people/index.json', 'utf8')) as { name: string; person: { age: number; gender: string }; wear: [string, number[]][] }[];
const keys = Object.entries(ROOMS).filter(([n]) => !WHOLE.test(n)).flatMap(([n, v]) => Array.from({ length: v }, (_, k) => `${n}.${k}`));
/** the nearest thing between knee and crown to a spot, metres */
function room(k: Kit, x: number, z: number, lo: number, hi: number) {
  const N = 16, v = k.v; let d = 9; for (const L of [k.i, k.glass]) for (let t = 0; t < L.length; t += 3) { const [a, b, c] = [L[t] * N, L[t + 1] * N, L[t + 2] * N], ys = [v[a + 1], v[b + 1], v[c + 1]]; if (Math.max(...ys) < lo || Math.min(...ys) > hi || Math.min(v[a], v[b], v[c]) > x + 0.6 || Math.max(v[a], v[b], v[c]) < x - 0.6 || Math.min(v[a + 2], v[b + 2], v[c + 2]) > z + 0.6 || Math.max(v[a + 2], v[b + 2], v[c + 2]) < z - 0.6) continue;
    const m = Math.min(60, Math.ceil(Math.max(Math.hypot(v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]), Math.hypot(v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2])) / 0.05)); for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) { const s = m ? p / m : 0, r = m ? q / m : 0, y = v[a + 1] + (v[b + 1] - v[a + 1]) * s + (v[c + 1] - v[a + 1]) * r; if (y < lo || y > hi) continue; d = Math.min(d, Math.hypot(v[a] + (v[b] - v[a]) * s + (v[c] - v[a]) * r - x, v[a + 2] + (v[b + 2] - v[a + 2]) * s + (v[c + 2] - v[a + 2]) * r - z)); } } return d;
}
describe('who works in the shops', () => {
  it('are people we have, grown up, never Ploy, Nok or two of anybody in one job, and a dress is left as it is', () => {
    for (const j of Object.values(JOBS)) { expect(new Set(j.who.map((h) => h[0])).size).toBe(j.who.length); for (const [n, wear] of j.who) { const c = cast.find((q) => q.name === n)!; expect(c, n).toBeTruthy(); expect(['ploy', 'nok']).not.toContain(n); expect(c.person.age).toBeGreaterThan(24); if (wear && c.person.gender === 'woman') { const w = c.wear.filter((q) => q[0] !== 'shoes'); expect(w[0][1].join() === w[1][1].join(), `${n} is in a dress`).toBe(false); } } }
    for (const k of new Set(keys.map(kindOf))) expect(JOBS[k], k).toBeTruthy();
  });
  it.each(keys)('%s: they stand clear of everything, and you can still walk in, in front of nobody', (key) => {
    const k = build(key), j = JOBS[kindOf(key)], floor = k.floor!; expect(room(k, ...j.at, floor + 0.3, floor + 1.72), 'room round them, m').toBeGreaterThan(0.2);
    const w = bake(k).walk!, t = floorPlan(key, w)!; expect(t, 'a way in').toBeTruthy(); expect(floorPlan(key, w)).toBe(t);
    for (let c = 0; c < t.ok.length; c++) if (t.ok[c]) { const x = t.x0 + ((c % t.nx) + 0.5) * t.cell, z = t.z0 + (Math.floor(c / t.nx) + 0.5) * t.cell; expect(Math.hypot(x - j.at[0], z - j.at[1])).toBeGreaterThanOrEqual(j.wide); expect(z).toBeLessThan(-0.55); }
    expect(t.enter[0][1]).toBeLessThan(-0.3); expect(t.enter.length).toBeGreaterThan(1); for (let q = 1; q < t.enter.length; q++) { expect(clear(w, t.enter[q - 1], t.enter[q])).toBe(true); expect(t.enter[q][1]).toBeLessThan(0.05); } expect(free(t, ...t.to)).toBe(true); expect(Math.abs(Math.atan2(j.at[0] - t.to[0], t.to[1] - j.at[1]) - t.yaw), 'in the picture on an upright phone').toBeLessThan(0.3); expect(Math.hypot(t.to[0] - j.at[0], t.to[1] - j.at[1]), 'not in their face').toBeGreaterThan(1.1);
    expect(t.ok.reduce((a, b) => a + b, 0) * t.cell * t.cell, 'square metres left to walk on').toBeGreaterThan(1.2);
  }, 30000);
  it('are stretched with the room, and look out at the street from either side of it', () => {
    for (const side of [-1, 1]) { const t = { side, x: 6, z: 100, key: 'house5.0', row: new Float32Array([100, side, 6, 0, 0, 0, 0, 1, 0, 1.1, 1.05, 1]) } as At, [x, z] = onStreet(t, [1, -4]), h = heading(t, 0); expect(x).toBeCloseTo(side * 10); expect(z).toBeCloseTo(100 - side * 1.1); expect(Math.sin(h) * side).toBeCloseTo(-1); }
  });
  it('a bar host may stand in the doorway, but outside it: you come up well behind them, looking the other way', () => {
    const world = new World(), city = buildCity(world); const seen = new Set<string>(), shops = Object.keys(JOBS).flatMap((k) => (city.things[k] ?? []).filter((t) => t.b[3])); let met = 0; for (const [zone, seed] of [['street', 3], ['market', 5], ['neon', 7]] as const) { const st = world.streets.filter((s) => s.zone.id === zone).sort((a, b) => b.L - a.L)[0], c = new Crowd(world, city, { seed }), r = new Ride(world, { st, s: st.L * 0.4 }, seed);
      for (let i = 0; i < 300; i++) { r.step(1 / 30, { steer: 0, gas: 0, brake: 1 }); for (const p of c.frame(1 / 15, r)) if (p.st === st.base) { met++; for (const t of shops) if (t.a[1] === Math.sign(p.x) && Math.abs(t.a[0] - p.z) < 2.2) { const z = t.a[2] - Math.abs(p.x), k = `${p.who.role} ${p.mode}/${p.plan} ${zone} ${(p.z - t.a[0]).toFixed(1)} along, ${z.toFixed(2)} in front`; if (z < 0.15) seen.add(k); } } } } expect([...seen]).toEqual([]); expect(met).toBeGreaterThan(1000);
  }, 60000);
  it('a drink asked for again while you are standing up brings you back down to it, and a lost key-up is let go', () => {
    const w = bake(build('house5.0')).walk!, t = floorPlan('house5.0', w)!, at = { side: 1, x: 6, z: 100, key: 'house5.0', row: new Float32Array(12).fill(1) } as At, r = new Indoors(at, new World().streets[0], t, 0.12), run = (s: number) => { for (let i = 0; i < s * 60; i++) r.step(1 / 60); }, p = onCounter(DRINKS[0].at, at.row);
    r.cut(true); run(6); r.bend(p); run(2); expect(r.close).toBe(1); r.bend(null); run(0.3); expect(r.bent).toBe(false); expect(r.close).toBeGreaterThan(0); r.bend(p); expect(r.bent).toBe(true); run(3); expect(r.bent).toBe(true); expect(r.close).toBe(1); r.bend(null); run(3); expect(r.close).toBe(0); expect(r.bent).toBe(false);
    r.key('ArrowLeft', true); r.release(); const yaw = r.yaw; run(1); expect(r.yaw).toBeCloseTo(yaw, 5);
  });
  it('you walk in from the doorway to where you stop, whatever keys are down, and never back out over the threshold', () => {
    const w = bake(build('house5.0')).walk!, t = floorPlan('house5.0', w)!, st = new World().streets[0], at = { side: 1, x: 6, z: 100, key: 'house5.0', row: new Float32Array(12).fill(1) } as At; for (const held of ['', 'ArrowUp', 'ArrowDown']) { const r = new Indoors(at, st, t, 0.12); r.cut(true); for (let i = 0; i < 400; i++) { if (held && i === 25) r.key(held, true); r.step(1 / 60); expect(r.z).toBeLessThan(0.05); } expect(r.on).toBe(true); expect(free(t, r.x, r.z)).toBe(true); }
  });
});
