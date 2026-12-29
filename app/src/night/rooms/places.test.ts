// The places of the story that are not in the city: every piece is built the way the worker builds it, and every spot and mark is somewhere.
import { describe, expect, it } from 'vitest';
import { World } from '../world';
import { bake } from './kit';
import { build } from './plan';
import { PLACES, look, place } from './places';

const world = new World(), all = PLACES().filter((n) => !n.startsWith('club')).map((n) => place(world, n));
describe('the places of the story', () => {
  it.each([...new Set(all.flatMap((p) => p.pieces.map((q) => q.key)))])('%s is whole and fits', (key) => {
    const b = bake(build(key)), n = b.v.byteLength / 24, P = new Int16Array(b.v); expect(n).toBeGreaterThan(20); expect(b.i.every((q) => q < n)).toBe(true); let far = 0; for (let k = 0; k < n; k++) far = Math.max(far, Math.abs(P[k * 12]), Math.abs(P[k * 12 + 1]), Math.abs(P[k * 12 + 2])); expect(far).toBeLessThan(32000);
  }, 30000);
  it.each(all.map((p) => [p.name, p] as const))('%s has its spots, its marks and its light', (_, p) => {
    expect(p.on.dir).toBeGreaterThan(0); expect(p.base).toBeLessThan(16384 - 60); // the strip of light on people ends there
    for (let k = 1; k < p.strip.length; k++) expect(p.strip[k][0]).toBeGreaterThan(p.strip[k - 1][0]);
    expect(Object.keys(p.spots).length).toBeGreaterThan(0); for (const n of Object.keys(p.spots)) for (const aspect of [0.45, 1.78]) { const f = { cam: {}, cockpit: {} } as unknown as Parameters<typeof look>[2]; look(p, n, f, aspect); for (const v of [f.cam.x, f.cam.y, f.cam.z, f.cam.yaw, f.cam.pitch, f.fov]) expect(Number.isFinite(v)).toBe(true); }
    for (const m of Object.values(p.marks)) expect(Math.abs(m.x)).toBeLessThan(6.9);
  });
});
