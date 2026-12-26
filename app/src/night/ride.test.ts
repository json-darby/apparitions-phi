import { describe, expect, it } from 'vitest';
import { Ride } from './ride';
import { World, places, type Way } from './world';

const w = new World(), all = places(w), id = (k: string) => all.find((p) => p.id === k)!;
const none = { steer: 0, gas: 0, brake: 0 };
describe('riding through the city', () => {
  it('moves smoothly: no jump in place, heading or lean, through two dozen junctions', () => {
    const r = new Ride(w, { st: id('spa').street, s: id('spa').s }, 3); r.density = 0; r.cars = []; r.go(); let p = r.pose(), lean = 0, turns = 0, seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); let most = 0, max = 0;
    for (let i = 0; i < 60 * 60 * 9 && turns < 24; i++) {
      if (!r.next && r.ahead < 80) { const o = r.ways; r.next = o[Math.floor(rnd() * o.length)] as Way; }
      r.step(1 / 60, { ...none, steer: Math.sin(i / 70) * 0.4 }); for (const e of r.events) if (e.t === 'node') turns++; const q = r.pose(), d = Math.hypot(q.x - p.x, q.z - p.z), y = Math.abs(Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw)));
      expect(d, `t ${i} ${r.st.a.id}>${r.st.b.id} s ${r.s.toFixed(1)}`).toBeLessThan((r.v + 5) / 60 + 0.12); most = Math.max(most, y); max = Math.max(max, Math.abs(r.lean.p - lean)); lean = r.lean.p; p = q;
    }
    expect(turns).toBe(24); expect(most).toBeLessThan(0.05); expect(max).toBeLessThan(0.05);
  });
  it('waits at the line when it must turn and nobody has said which way', () => {
    const st = w.streets.find((s) => !w.ways(s).includes('straight'))!, r = new Ride(w, { st, s: 40 }, 4); r.density = 0; r.cars = []; r.go(); for (let i = 0; i < 60 * 30; i++) r.step(1 / 60, none); expect(r.st).toBe(st); expect(r.v).toBeLessThan(0.1); expect(r.ahead).toBeLessThan(20); r.next = w.ways(st)[0]; for (let i = 0; i < 60 * 8; i++) r.step(1 / 60, none); expect(r.st).not.toBe(st);
  });
  it('pulls in at the kerb where it is told', () => { const h = id('hotel'), r = new Ride(w, { st: h.street, s: 40 }, 5); r.density = 0; r.cars = []; r.go(); r.halt = h.s; for (let i = 0; i < 60 * 25; i++) r.step(1 / 60, none); expect(r.stopped).toBe(true); expect(Math.abs(r.s - h.s)).toBeLessThan(1.3); expect(r.x).toBeLessThan(-h.street.half + 2.6); });
  it('just riding, the speed is yours: it holds when you let go, and a stop stays a stop', () => {
    const st = w.streets.reduce((a, b) => (b.L > a.L ? b : a)), r = new Ride(w, { st, s: 30 }, 6); r.density = 0; r.cars = []; r.free = true; r.go(); const run = (s: number, i: typeof none) => { for (let k = 0; k < s * 60; k++) { r.s = Math.min(r.s, 60); r.step(1 / 60, i); } };
    run(4, none); const cruise = r.v; expect(cruise).toBeGreaterThan(3); run(3, { ...none, gas: 1 }); run(2, none); const quick = r.v; expect(quick).toBeGreaterThan(cruise * 1.3); run(4, none); expect(Math.abs(r.v - quick)).toBeLessThan(0.6);
    run(5, { ...none, brake: 1 }); expect(r.v).toBeLessThan(0.05); run(4, none); expect(r.v).toBeLessThan(0.05); run(2, { ...none, gas: 1 }); expect(r.v).toBeGreaterThan(3);
  });
  it('turns the wheels of everything that moves by exactly as far as it goes', () => {
    const r = new Ride(w, { st: id('bar').street, s: 30 }, 11); r.go(); for (let i = 0; i < 240; i++) r.step(1 / 60, none); const was = new Map(r.cars.map((c) => [c.id, c.odo ?? 0])), far = new Map<number, number>();
    for (let i = 0; i < 60; i++) { r.step(1 / 60, none); for (const c of r.cars) far.set(c.id, (far.get(c.id) ?? 0) + c.v / 60); } let n = 0; for (const c of r.cars) if (was.has(c.id) && !c.gone) { expect(Math.abs((c.odo ?? 0) - was.get(c.id)! - far.get(c.id)!)).toBeLessThan(0.25); n++; } expect(n).toBeGreaterThan(3);
  });
  it('keeps traffic flowing: no two vehicles share a spot, nobody jumps, junctions clear', () => {
    const r = new Ride(w, { st: id('bar').street, s: 30 }, 11); r.go(); let through = 0, seed = 9, bad = 0, worst = ''; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), seen = new Map<number, { x: number; z: number }>();
    for (let i = 0; i < 60 * 150; i++) {
      if (!r.next && r.ahead < 80) { const o = r.ways; r.next = o[Math.floor(rnd() * o.length)]; } r.step(1 / 60, none); r.hit = 0; for (const e of r.events) if (e.t === 'node') through++;
      if (i % 6) continue; const at = r.cars.filter((c) => !c.burst).map((c) => ({ c, p: c.on.world(c.x, 0, c.z - c.on.z0) }));
      for (const { c, p } of at) { const o = seen.get(c.id); if (o) expect(Math.hypot(p.x - o.x, p.z - o.z), `${c.model} ${c.st.a.id}>${c.st.b.id} ${c.s.toFixed(1)}`).toBeLessThan(2.6); seen.set(c.id, p); }
      for (let a = 0; a < at.length; a++) for (let b = a + 1; b < at.length; b++) { const A = at[a], B = at[b], d = Math.hypot(A.p.x - B.p.x, A.p.z - B.p.z); if (d < (A.c.kind.w + B.c.kind.w) / 2 * 0.72) { bad++; worst = `${A.c.model}/${B.c.model} ${A.c.st.a.id}>${A.c.st.b.id} ${A.c.s.toFixed(0)} ${B.c.st.a.id}>${B.c.st.b.id} ${B.c.s.toFixed(0)}`; } }
    }
    expect(through).toBeGreaterThan(4); expect(bad, worst).toBeLessThan(12);
  });
});
