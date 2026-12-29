import { describe, expect, it } from 'vitest';
import { middle } from './middle';

/** the eye turned by `a` from the bike, tipped by `p`: forward, right, up */
const eye = (a: number, p: number) => { const c = Math.cos(p), s = Math.sin(p); return { F: [Math.sin(a) * c, s, Math.cos(a) * c], R: [Math.cos(a), 0, -Math.sin(a)], U: [-Math.sin(a) * s, c, -Math.cos(a) * s] }; };
describe('where the edges begin to darken', () => {
  it('never jumps, however far you turn your head', () => {
    for (const [fx, fy] of [[1, 1.78], [2.4, 1.1], [0.9, 1.6]]) for (const p of [-0.3, 0, 0.25]) { let last: [number, number] | null = null; for (let deg = -180; deg <= 180; deg++) { const { F, R, U } = eye((deg * Math.PI) / 180, p), m = middle(0, p, F, R, U, fx, fy); if (last) { expect(Math.abs(m[0] - last[0]), `${deg} across`).toBeLessThan(0.05); expect(Math.abs(m[1] - last[1]), `${deg} up`).toBeLessThan(0.05); } last = m; } }
  });
  it('is where the bike points when you look about that way', () => {
    for (const deg of [0, 5, -12, 20]) { const { F, R, U } = eye((deg * Math.PI) / 180, 0), m = middle(0, 0, F, R, U, 1, 1.78), x = 0.5 - Math.tan((deg * Math.PI) / 180) / 2; expect(Math.abs(m[0] - Math.max(0.1, Math.min(0.9, x)))).toBeLessThan(1e-9); expect(Math.abs(m[1] - 0.5)).toBeLessThan(1e-9); }
  });
});
