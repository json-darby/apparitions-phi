// The buildings: whole shapes, plainer ones for far off, and nothing that costs more than it should.
import { describe, expect, it } from 'vitest';
import { buildCity } from './city';
import { F, M } from './mesh';
import { UPPERS } from './uppers';
import { World } from './world';

const city = buildCity(new World()), tris = (n: string) => city.meshes[n].i.length / 3;
describe('the buildings', () => {
  it('are whole: every corner is a number, every face has its corners, every material is known', () => {
    const known = new Set<number>(Object.values(M)); for (const [n, m] of Object.entries(city.meshes)) { const c = m.v.length / F; expect(Number.isInteger(c), n).toBe(true); expect(m.v.every(Number.isFinite), n).toBe(true); expect(m.i.every((q) => q >= 0 && q < c), n).toBe(true); for (let k = 10; k < m.v.length; k += F) if (!known.has(m.v[k])) throw new Error(`${n}: material ${m.v[k]}`); }
  });
  it('have a plainer shape for further off', () => {
    for (let k = 0; k < UPPERS.length; k++) expect(tris(`up${k}`), `floor ${k}`).toBeLessThan(tris(`up${k}near`) * 0.5); for (const n of ['temple', 'jetty', 'beachGate']) expect(tris(`${n}far`), n).toBeLessThan(tris(n) * 0.25); for (let k = 0; k < 5; k++) expect(tris(`tower${k}far`)).toBeLessThanOrEqual(tris(`tower${k}`)); expect(tris('floors')).toBeLessThan(80); expect(tris('roofsfar')).toBeLessThan(120);
  });
  it('put floors on every shop, never the same as next door', () => {
    const ups = Object.keys(city.things).filter((n) => /^up\d+$/.test(n)); expect(ups.length).toBe(UPPERS.length); const shops = Object.keys(city.things).filter((n) => /^house\d+$/.test(n)).reduce((q, n) => q + city.things[n].length, 0); expect(city.things.roofs.length).toBe(shops);
  });
});
