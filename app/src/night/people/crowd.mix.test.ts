import { expect, it } from 'vitest';
import { buildCity } from '../city';
import { World } from '../world';
import { Crowd } from './crowd';
import { groups } from './crowd.who';

// who is out tonight: a Thai city, some Black faces, a very small dash of white
const make = (gender: string, ancestry: string, n: number) => Array.from({ length: n }, (_, i) => ({ seed: i, age: 30, cm: 165, gender, ancestry, role: 'local', lean: { move: gender === 'man' ? 0.1 : 0.85, frame: gender === 'man' ? 0.05 : 0.95 }, build: { weight: 0.4 } }));
const cast = [...make('woman', 'thai', 14), ...make('man', 'thai', 14), ...make('woman', 'african', 4), ...make('man', 'african', 4), ...make('woman', 'european', 1), ...make('man', 'european', 1), ...make('trans_woman', 'thai', 1)];
it('casts the street the way the city is', () => {
  const w = new World(), city = buildCity(w), k = groups(cast), n = { thai: 0, african: 0, european: 0, trans: 0 }; let all = 0, women = 0;
  for (let seed = 1; seed <= 4; seed++) for (const p of (new Crowd(w, city, { seed, cast }) as unknown as { souls: { cast: number }[] }).souls) { all++; if (cast[p.cast].gender !== 'man') women++; for (const g of ['thai', 'african', 'european', 'trans'] as const) if (k[g].includes(p.cast)) n[g]++; }
  const share = (v: number) => v / all; console.log(all, Object.entries(n).map(([g, v]) => `${g} ${(100 * share(v)).toFixed(1)}%`).join(' '), `women ${(100 * share(women)).toFixed(0)}%`);
  expect(n.trans).toBe(0); expect(share(n.african)).toBeGreaterThan(0.07); expect(share(n.african)).toBeLessThan(0.14); expect(share(n.european)).toBeLessThan(0.035); expect(share(n.thai)).toBeGreaterThan(0.82);
});
