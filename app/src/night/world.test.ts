import { describe, expect, it } from 'vitest';
import { OPEN, World, type Street } from './world';

const w = new World();
describe('the city you can roam', () => {
  it('has only real junctions: three or four arms, and a road that runs straight through', () => {
    for (const n of w.nodes) { expect(n.arms.filter(Boolean).length, n.id).toBeGreaterThanOrEqual(3); expect(!!n.arms[n.main] && !!n.arms[n.main + 2], n.id).toBe(true); }
  });
  it('bends no tighter than a real street', () => {
    for (const s of w.streets) { let k = 0; for (let i = 8; i < s.L - 8; i += 4) k = Math.max(k, Math.abs(s.bend(i))); expect(1 / k, `${s.a.id}-${s.b.id} ${s.zone.id} ${s.L}`).toBeGreaterThan(45); }
  });
  it('joins up: both directions share a line, and turning lands you on the next street', () => {
    for (const s of w.streets) {
       const p = s.at(70), q = s.rev.at(s.L - 70); expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(0.05);
      const e = s.at(s.L); expect(Math.hypot(e.x - s.b.x, e.z - s.b.z)).toBeLessThan(0.01);
      for (const k of w.ways(s)) { const n = w.next(s, k)!, a = s.at(s.L - 2).yaw, b = n.at(2).yaw, d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); expect(d).toBeCloseTo(k === 'left' ? -Math.PI / 2 : k === 'right' ? Math.PI / 2 : 0, 2); }
    }
  });
  it('can take you from anywhere to anywhere', () => { for (const a of w.streets) for (const b of w.streets) if (a !== b && a !== b.rev) { const r = w.route(a, b); expect(r, `${a.index}>${b.index}`).not.toBeNull(); r!.path.slice(1).forEach((s, i) => expect(w.way(r!.path[i], s)).not.toBeNull()); } });
  it('keeps streets apart: buildings never stand in another road, and roads cross only where one is well above the other', () => {
    const f = w.streets.filter((_, i) => i % 2 === 0), crossed = new Set<string>(); let worst = 1e9, who = '';
    for (const a of f) for (const b of f) if (a.index < b.index) { const name = `${a.a.id}-${a.b.id} / ${b.a.id}-${b.b.id}`, known = w.over.some((o) => (o.under === a && o.by === b) || (o.under === b && o.by === a)); for (let i = 45; i < a.L - 45; i += 5) for (let j = 45; j < b.L - 45; j += 5) { const p = a.at(i), q = b.at(j), d = Math.hypot(p.x - q.x, p.z - q.z); if (known) { crossed.add(name); if (d < 22) expect(Math.abs(p.y - q.y), name).toBeGreaterThan(8); } else if (d < worst) { worst = d; who = name; } } }
    expect(worst, who).toBeGreaterThan(40); expect(crossed.size).toBe(w.over.length); expect(w.over.length).toBeGreaterThan(0);
  }, 20000);
  it('climbs no steeper than a scooter can', () => { for (const s of w.streets) for (let i = 4; i < s.L; i += 4) expect(Math.abs(Math.tan(s.at(i).pitch)), `${s.a.id}-${s.b.id}`).toBeLessThan(0.18); });
  it('has ground under every junction: no gap where a narrow street meets a wide one', () => {
    // the same sums as the road's own shader (ROAD_VS and ROAD_FS): which street lays the ground at this spot?
    const D = [[0, 1], [1, 0], [0, -1], [-1, 0]], wall = (s: Street) => (OPEN(s.zone.id) || s.zone.id === 'tunnel' ? 11 : s.face), holes: string[] = [];
    for (const n of w.nodes) {
      const arms = n.arms.map((s) => { if (!s) return null; const [a, b] = w.cuts(s), c = s.dir > 0 ? a : b, o = s.dir > 0 ? s.base.from : s.base.to, on = n.arms[(n.arms.indexOf(s) + 2) % 4]; return { s, road: c.road, left: s.dir > 0 ? c.left : c.right, right: s.dir > 0 ? c.right : c.left, half: o.main && on ? Math.max(on.half, s.half) : s.half, deck: OPEN(s.zone.id) }; });
      const laid = (X: number, Z: number) => arms.some((q, k) => { if (!q) return false; const d = D[k], x = X * d[1] - Z * d[0], e = X * d[0] + Z * d[1], a = Math.abs(x); if (e < 0) return false; if (a <= q.half + 0.02) return e >= q.road; return a <= Math.min(wall(q.s) + 0.6, q.half + (q.deck ? 1.2 : 9)) && e >= (x < 0 ? q.left : q.right); });
      arms.forEach((q, k) => { if (!q) return; const d = D[k], F = q.deck ? q.half + 1 : wall(q.s); let miss = 0; for (let e = 0.05; e < 24; e += 0.2) for (let x = -F + 0.05; x < F; x += 0.2) if (!laid(d[0] * e + d[1] * x, d[1] * e - d[0] * x)) miss += 0.04; if (miss > 0.05) holes.push(`${n.id} ${'NESW'[k]} ${q.s.zone.id}: ${miss.toFixed(1)} m²`); });
    }
    expect(holes).toEqual([]);
  });
});
