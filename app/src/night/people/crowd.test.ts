import { describe, expect, it } from 'vitest';
import { buildCity } from '../city';
import { Ride } from '../ride';
import { places, World } from '../world';
import { Crowd, LIVE, SEE, type Soul } from './crowd';
import { drive, settle } from './crowd.body';
import { gap } from './crowd.ground';
import { make, rig, step, type Bone, type Mover } from './move';
import raw from './fixture.json';

const world = new World(), city = buildCity(world), all = places(world), DT = 1 / 60, IDLE = { steer: 0, gas: 0, brake: 0 };
const rnd = (n: number) => () => ((n = (n * 16807) % 2147483647) / 2147483647);
/** ride about at random from here, or stand still, handing over every frame */
function evening(seed: number, at: { st: Ride['st']; s: number }, secs: number, go: boolean, look: (l: readonly Soul[], r: Ride, i: number, c: Crowd) => void, o = {}) {
  const c = new Crowd(world, city, { seed, ...o }), r = new Ride(world, at, seed), q = rnd(seed + 5); if (go) r.go();
  for (let i = 0; i < secs * 60; i++) { if (go && !r.next && r.ahead < 80) { const w = r.ways; r.next = w[Math.floor(q() * w.length)]; } r.step(DT, IDLE); look(c.frame(DT, r), r, i, c); } return c;
}
const place = (id: string) => { const p = all.find((q) => q.id === id)!; return { st: p.street, s: p.s }; }, name = (p: Soul) => `#${p.id} ${p.who.role} ${p.mode}/${p.plan} ${p.st.zone.id} z${(p.z - p.st.z0).toFixed(1)} u${(Math.abs(p.x) - p.strip.half).toFixed(2)}`;

describe('the crowd', () => {
  it('nobody overlaps, stands in a wall, walks in the road, jumps or pops up, wherever you ride', () => {
    const bad: string[] = [], zones = new Set<string>(); let crossed = 0, n = 0;
    for (const [seed, id] of [[1, 'bar'], [2, 'beach'], [3, 'market'], [4, 'coffee'], [5, 'home'], [6, 'temple']] as const) {
      const was = new Map<Soul, { i: number; x: number; z: number; mode: string }>(), born = new Map<object, number>();
      evening(seed, place(id), 60, true, (l, r, i, c) => {
        const me = r.pose(); for (const k of r.cars) if (!born.has(k)) born.set(k, i);
        for (const p of l) {
          n++; const u = Math.abs(p.x) - p.strip.half, w = p.st.world(p.x, 0, p.z - p.st.z0), o = was.get(p); zones.add(p.st.zone.id); if (![p.x, p.z, p.h, p.v, p.y].every(Number.isFinite)) bad.push('not a number ' + name(p));
          if (o && o.i === i - 1) { if (Math.hypot(w.x - o.x, w.z - o.z) > 0.07) bad.push('jump ' + name(p)); if (p.mode === 'cross' && o.mode !== 'cross') crossed++; }
          else if (i > 1 && Math.hypot(w.x - me.x, w.z - me.z) < 120 && c.shown(p.si, p.z)) bad.push('popped up ' + name(p)); was.set(p, { i, x: w.x, z: w.z, mode: p.mode }); if (i % 6) continue;
          if (u < -0.03 && p.mode !== 'cross' && p.mode !== 'round') bad.push('in the road ' + name(p)); if (p.mode === 'round' && u < -0.5) bad.push('too far out ' + name(p)); if (p.post && p.mode !== 'at') bad.push('left their place ' + name(p));
          if (!p.post && !p.sitting && u > 0 && p.nd > 25) { if (u > p.strip.wide - 0.08) bad.push('in the wall ' + name(p)); for (const s of p.strip.solids) if (gap(s, p.z, u) < 0.02) bad.push('inside something ' + name(p)); }
          for (const q of l) if (q.id > p.id && q.si === p.si && Math.abs(q.z - p.z) < 0.4 && Math.hypot(q.x - p.x, q.z - p.z) < 0.38) bad.push(`touching ${name(p)} / ${name(q)}`);
          if (u < -0.1) for (const k of r.cars) if (k.on === p.st && !k.burst && k.v > 0.5 && i - born.get(k)! > 300) { const cs = Math.cos(k.yaw), sn = Math.sin(k.yaw), dx = p.x - k.x, dz = p.z - k.z; if (Math.abs(dx * cs - dz * sn) < k.kind.w / 2 + 0.05 && Math.abs(dx * sn + dz * cs) < k.kind.l / 2) bad.push('run over ' + name(p)); }
        }
      });
    }
    expect([...new Set(bad.map((b) => b.replace(/ z[-\d.]+ u[-\d.]+/g, '')))].slice(0, 12)).toEqual([]); expect(crossed).toBeGreaterThan(20); expect(zones.size).toBeGreaterThan(7); expect(n).toBeGreaterThan(1e5);
  });

  it('every street has the people it should: heat full, canal and hill nearly empty', () => {
    const c = new Crowd(world, city, { seed: 9 }), sum: Record<string, [number, number]> = {}, bad: string[] = [];
    for (const st of c.ground.streets) { const r = { st, s: st.L / 2, x: -2, v: 0 }; let l: readonly Soul[] = []; for (let i = 0; i < 4 * 60; i++) l = c.frame(DT, r); const q = (sum[st.zone.id] ??= [0, 0]); q[0] += l.filter((p) => p.st === st && Math.abs(p.z - st.z(r.s)) < LIVE).length; q[1] += Math.min(st.L, LIVE * 2) / 100;
      for (const p of l) { const u = Math.abs(p.x) - p.strip.half; if (u < -0.03 && p.mode !== 'cross' && p.mode !== 'round') bad.push('road ' + name(p)); for (const o of l) if (o.id > p.id && o.si === p.si && Math.abs(o.z - p.z) < 0.38 && Math.hypot(o.x - p.x, o.z - p.z) < 0.38) bad.push(`touching ${name(p)} / ${name(o)}`); } }
    const per = (z: string) => sum[z][0] / sum[z][1]; expect(bad).toEqual([]); expect(per('heat')).toBeGreaterThan(40); expect(per('milk')).toBeGreaterThan(12); expect(per('heat')).toBeGreaterThan(per('milk') * 1.8); for (const z of ['canal', 'hill', 'tunnel', 'express', 'bridge']) expect(per(z), z).toBeLessThan(8); console.log('people per 100 m:', Object.keys(sum).map((z) => `${z} ${per(z).toFixed(0)}`).join(', '));
  });

  it('is the same evening for the same seed, and another for another', () => {
    const run = (seed: number) => { let h = 0; evening(seed, place('spa'), 12, true, (l, _, i) => { if (i % 10 === 0) for (const p of l) h = (h * 31 + p.id + Math.round(p.x * 1e6) * 7 + Math.round(p.z * 1e6) * 13 + p.want.act.length) % 1e15; }); return h; }; const a = run(3); expect(run(3)).toBe(a); expect(run(4)).not.toBe(a);
  });

  it('everybody is an adult', () => { for (const seed of [1, 2]) for (const p of new Crowd(world, city, { seed }).souls) expect(p.who.age).toBeGreaterThanOrEqual(25); });

  it('keeps out of your way while crossing, even when you change lane and ride straight at them', () => {
    // twenty rides, and every one out of eighty that ever came too close: with eight, luck could pass it
    const met: number[] = [], seeds = [...Array.from({ length: 20 }, (_, i) => i + 1), 31, 33, 36, 42, 50, 60, 68, 70, 72, 73, 79, 80]; for (const seed of seeds) {
      const at = all[(seed * 5) % all.length], r = new Ride(world, { st: at.street, s: at.s }, seed), c = new Crowd(world, city, { seed }), q = rnd(seed * 97 + 5), min = new Map<Soul, number>(); r.go(); r.free = true; r.cruise = 0.5; let lane = -2;
      for (let i = 0; i < 60 * 130; i++) {
        if (!r.next && r.ahead < 80) { const w = r.ways; r.next = w[Math.floor(q() * w.length)]; } const on = c.people.filter((p) => p.mode === 'cross' && p.st.base === r.st.base), z = r.st.z(r.s), g = r.st.dir, x = r.x * g; let best = 60; for (const p of on) { const d = (p.z - z) * g; if (d > 14 && d < best) { best = d; lane = Math.max(-r.st.half + 0.9, Math.min(-0.6, p.x * g)); } }
        r.step(DT, { gas: r.v > 11 ? 0 : 0.6, brake: 0, steer: r.turn ? 0 : Math.max(-0.66, Math.min(0.66, (lane - r.x) * 0.75 - r.vx * 0.32)) }); if (i % 2) continue; c.frame(DT * 2, r);
        for (const p of on) if (p.mode !== 'cross') { if (min.has(p)) met.push(min.get(p)!); min.delete(p); } else if (r.v > 3 && !r.turn && Math.abs(p.z - z) < 1.2) min.set(p, Math.min(min.get(p) ?? 99, Math.abs(p.x - x)));
      }
    } expect(met.length).toBeGreaterThan(8); expect(Math.min(...met)).toBeGreaterThan(0.55); expect(met.filter((m) => m < 1).length).toBeLessThan((3 / 8) * seeds.length);
  }, 240000);
  it('is the same people when you turn round, and they remember', () => {
    const c = new Crowd(world, city, { seed: 5 }), { st, s } = place('bar'), you = { st, s, x: -4, v: 0 }; for (let i = 0; i < 1200; i++) c.frame(DT, you); const near = c.people.filter((p) => p.d < 60).map((p) => p.id), met = c.people.filter((p) => p.met > 0); expect(met.length).toBeGreaterThan(0);
    const back = { st: st.rev, s: st.L - s, x: 4, v: 0 }; c.frame(DT, back); const now = new Set(c.people.map((p) => p.id)); expect(near.every((id) => now.has(id))).toBe(true); expect(met.every((p) => p.warm > 0)).toBe(true);
  });

  it('hardly anybody looks at you, and never all together', () => {
    let looks = 0, most = 0, n = 0; const was = new Set<Soul>(); evening(7, place('market'), 60, true, (l) => { let k = 0; for (const p of l) { if (p.gaze === 1) { k++; if (!was.has(p)) looks++; was.add(p); } else was.delete(p); } most = Math.max(most, k); n = Math.max(n, l.length); }); expect(looks).toBeGreaterThan(3); expect(looks).toBeLessThan(45); expect(most).toBeLessThan(6);
  });

  it('nobody moves in step: acts begin one at a time', () => { let together = 0; const was = new Map<Soul, string>(); evening(8, place('bar'), 60, false, (l, _, i) => { let k = 0; for (const p of l) { if (i > 60 && p.want.act !== 'none' && was.get(p) === 'none') k++; was.set(p, p.want.act); } if (k > 4) together++; }); expect(together).toBeLessThan(3); });

  it('a body follows its brain, round corners too', () => {
    const R = rig((raw as unknown as { a: { bones: Bone[] } }).a.bones), m = new Map<Soul, Mover>(); let worst = 0, hops = 0, far = 0, n = 0, turn = 0, high = 0, own = 0;
    evening(2, { st: place('bar').st, s: 40 }, 40, false, (l) => { for (const p of l) { if (p.post || p.d > 70) { m.delete(p); continue; } let b = m.get(p); if (!b) { b = make(p.who, R, { x: p.x, y: -p.z, yaw: p.h, ground: p.want.ground, sit: p.want.sit, seat: p.seat, wall: p.wall }); m.set(p, b); settle(p, b); } else { if (p.hopped) hops++; const seat = p.sitting || p.sitT < 2; drive(p, b, DT); step(b, p.want, DT); const d = Math.hypot(b.x - p.x, -b.y - p.z); n++; if (!seat) { worst = Math.max(worst, d); if (d > 0.12) far++; if (p.v > 0.3) { high = Math.max(high, Math.abs(b.z - p.y)); own = Math.max(own, Math.abs(b.S.pace / p.pace - 1)); } const a = Math.abs(Math.atan2(Math.sin(b.yaw - p.h), Math.cos(b.yaw - p.h))); turn = Math.max(turn, a); } } } });
    console.log(`body off its brain: worst ${worst.toFixed(3)} m, over 12 cm ${(far / n * 100).toFixed(2)}% of the time, heading ${turn.toFixed(2)} rad; ${hops} corners; height off ${high.toFixed(3)} m; pace off ${(own * 100).toFixed(0)}%`); expect(high).toBeLessThan(0.17); expect(own).toBeLessThan(0.2); /* one skeleton for every height here, so the leg length is a little wrong */ expect(hops).toBeGreaterThan(2); expect(far / n).toBeLessThan(0.01); expect(worst).toBeLessThan(0.5);
  });

  it('is light', () => {
    const t: number[] = [], near: number[] = []; let c: Crowd | null = null; const r = new Ride(world, place('bar'), 3), q = rnd(9); c = new Crowd(world, city, { seed: 3 }); r.go(); for (let i = 0; i < 60 * 60; i++) { if (!r.next && r.ahead < 80) { const w = r.ways; r.next = w[Math.floor(q() * w.length)]; } r.step(DT, IDLE); const a = performance.now(); const l = c.frame(DT, r); if (i > 600) { t.push(performance.now() - a); near.push(l.length); } }
    t.sort((a, b) => a - b); const avg = t.reduce((a, b) => a + b) / t.length; console.log(`crowd: ${(near.reduce((a, b) => a + b) / near.length).toFixed(0)} awake, ${avg.toFixed(3)} ms a frame, 99% under ${t[Math.floor(t.length * 0.99)].toFixed(2)} ms; you see about ${SEE} m`); expect(avg).toBeLessThan(1.2);
  });
});
