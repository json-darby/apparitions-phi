// No street has an open slot between two of its houses: an alley, a strip of wall or a fence stands in every one.
import { describe, expect, it } from 'vitest';
import { ALLEYS, LAMPS, alley, backs, fence, filler } from './alleys';
import { buildCity } from './city';
import { World } from './world';

const world = new World(), city = buildCity(world), FRONT = /^(house\d+|tower\d|temple|wall|mouth|alley|filler|fence)$/;
const reach = Object.fromEntries(Object.keys(city.things).filter((k) => FRONT.test(k)).map((k) => { let a = 99, b = -99; const v = city.meshes[k].v; for (let i = 0; i < v.length; i += 14) if (v[i + 1] < 3.5 && v[i + 2] > -2.2 && v[i + 2] < 0.3) { a = Math.min(a, v[i]); b = Math.max(b, v[i]); } return [k, [a, b]]; }));
describe('between the houses', () => {
  it('there is always something', () => {
    const open: string[] = []; for (const st of world.streets) { if (st.dir < 0 || ['bridge', 'tunnel', 'express'].includes(st.zone.id)) continue; for (const side of [-1, 1]) {
      const rows = Object.keys(reach).flatMap((k) => city.things[k].filter((t) => t.a[1] === side && t.a[0] >= st.z0 && t.a[0] <= st.z0 + st.L).map((t) => { const p = t.a[0] - side * reach[k][0] * t.c[1], q = t.a[0] - side * reach[k][1] * t.c[1]; return [Math.min(p, q), Math.max(p, q)]; })).sort((a, b) => a[0] - b[0]); let end = rows[0]?.[1] ?? 0; for (const [a, b] of rows.slice(1)) { if (a - end > 0.02) open.push(`${st.zone.id} ${st.index} side ${side} at ${(end - st.z0).toFixed(1)}: ${(a - end).toFixed(2)} m`); end = Math.max(end, b); } } }
    expect(open).toEqual([]);
  });
  it('no two alleys in a row are the same kind, and every kind is used', () => {
    const all = city.things.alley.map((t) => ({ k: t.b[3], z: t.a[0], side: t.a[1] })); expect(new Set(all.map((q) => q.k)).size).toBe(ALLEYS); expect(LAMPS.length).toBe(ALLEYS);
    let same = 0; for (const side of [-1, 1]) { const row = all.filter((q) => q.side === side).sort((a, b) => a.z - b.z); for (let i = 1; i < row.length; i++) if (row[i].z - row[i - 1].z < 40 && row[i].k === row[i - 1].k) same++; } expect(same).toBe(0);
  });
  it('they are whole shapes, and small', () => { for (const m of [...Array.from({ length: ALLEYS }, (_, k) => alley(k)), filler(), fence(), backs()]) { const n = m.v.length / 14; expect(m.i.every((q) => q < n)).toBe(true); expect(m.v.every(Number.isFinite)).toBe(true); expect(m.i.length / 3).toBeLessThan(400); } });
});
describe('an alley at night', () => {
  // `dark` is how much of the street's light a corner does not get, 0..1; below nought it is lit by its own lamp
  const seen = (k: number) => { const m = alley(k), out: { x: number; y: number; z: number; d: number; mat: number }[] = []; for (let i = 0; i < m.v.length; i += 14) out.push({ x: m.v[i], y: m.v[i + 1], z: m.v[i + 2], d: m.v[i + 13], mat: m.v[i + 10] }); return out; };
  it('is dark where it meets the pavement, and no wall in it is ever brightly lit', () => { for (let k = 0; k < ALLEYS; k++) for (const c of seen(k)) if (c.mat === 17 || c.mat === 0) { if (c.z > -0.1 && c.y < 0.2) expect(c.d, `kind ${k} at the pavement`).toBeGreaterThan(0.6); expect(c.d, `kind ${k}`).toBeGreaterThan(-0.1); } });
  it('has no lamp at all in one kind out of three', () => { expect(LAMPS.filter((q) => !q).length * 3).toBeGreaterThan(ALLEYS); });
});
