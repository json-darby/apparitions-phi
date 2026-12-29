// Every room is built here for real, the way the worker builds it: you can get in, look round and get out again.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRINKS, pour } from '../drinks';
import { SHOP, kindOf } from '../shops';
import { bake } from './kit';
import { ROOMS, WHOLE, build } from './plan';
import { clear, free, ground, nearest, way } from './walk';

const keys = Object.entries(ROOMS).flatMap(([n, v]) => Array.from({ length: v }, (_, k) => `${n}.${k}`));
describe('the rooms', () => {
  it.each(keys)('%s is whole, and can be walked into', (key) => {
    const b = bake(build(key)), n = b.v.byteLength / 24, P = new Int16Array(b.v); expect(b.i.length % 3).toBe(0); expect(b.i.every((q) => q < n)).toBe(true); expect(b.solid + b.glass).toBe(b.i.length);
    let far = 0; for (let k = 0; k < n; k++) far = Math.max(far, Math.abs(P[k * 12]), Math.abs(P[k * 12 + 1]), Math.abs(P[k * 12 + 2])); expect(far).toBeLessThan(32000); // a place is kept in 1/2048 m, up to 16 m
    expect(b.least[0]).toBe(b.solid); for (let c = 1; c < b.least.length; c++) expect(b.least[c]).toBeLessThanOrEqual(b.least[c - 1]);
    if (WHOLE.test(key)) { expect(b.walk).toBeNull(); return; } const w = b.walk!; expect(w, 'a way in').toBeTruthy(); const room = w.ok.reduce((q, v, c) => q + (v && w.z0 + Math.floor(c / w.nx) * w.cell < -0.4 ? 1 : 0), 0) * w.cell * w.cell; expect(room, 'square metres to walk on').toBeGreaterThan(1.5);
    const p = way(w, w.from, w.to)!; expect(p.length).toBeGreaterThan(1); for (let k = 1; k < p.length; k++) expect(clear(w, p[k - 1], p[k])).toBe(true); expect(w.to[1]).toBeLessThan(-0.8);
  }, 30000);
  it('has a name and a colour for every one, and none of them is green', () => {
    const items = new Set((JSON.parse(readFileSync('public/content/course.json', 'utf8')) as { items: { id: string }[] }).items.map((i) => i.id));
    for (const k of new Set(keys.filter((q) => !WHOLE.test(q)).map(kindOf))) { const s = SHOP[k]; expect(s, k).toBeTruthy(); expect(s.item ? items.has(s.item) : !!(s.thai && s.roman && s.en), k).toBe(true); expect(s.c[1] < Math.max(s.c[0], s.c[2]), k).toBe(true); }
  });
});
describe('walking', () => {
  const full = new Uint8Array(400); for (let i = 0; i < 14; i++) full[10 * 20 + i] = 1; const w = ground(-1, -1.3, 20, 20, 0.1, full, 0.12, 0.65)!;
  it('goes round what is in the way and never through it', () => { const p = way(w, [-0.7, 0.5], [-0.7, -1.0])!; expect(p.length).toBeGreaterThan(2); for (let k = 1; k < p.length; k++) expect(clear(w, p[k - 1], p[k])).toBe(true); });
  it('has nowhere to go outside the walls', () => { expect(free(w, 3, 0)).toBe(false); expect(nearest(w, 5, 5, 0.5)).toBeNull(); });
});
describe('the drinks', () => {
  const d = pour(), n = d.v.length / 12, items = new Set((JSON.parse(readFileSync('public/content/course.json', 'utf8')) as { items: { id: string }[] }).items.map((i) => i.id));
  it('are whole shapes, stood on the counter', () => { expect(d.part.reduce((a, b) => a + b, 0)).toBe(d.i.length); expect(d.i.every((q) => q < n)).toBe(true); expect(d.v.every(Number.isFinite)).toBe(true); let lo = 9, back = 9, front = -9; for (let k = 0; k < n; k++) { lo = Math.min(lo, d.v[k * 12 + 1]); back = Math.min(back, d.v[k * 12 + 2]); front = Math.max(front, d.v[k * 12 + 2]); } expect(lo).toBeGreaterThan(1.139); expect(lo).toBeLessThan(1.145); expect(back).toBeGreaterThan(-4.6); expect(front).toBeLessThan(-3.65); });
  it('are named, and what you can add to them is in the course with its recording', () => { expect(new Set(DRINKS.map((q) => q.id)).size).toBe(DRINKS.length); for (const q of DRINKS) { expect(q.thai && q.roman && q.en && q.what).toBeTruthy(); expect(q.say.length).toBeGreaterThan(1); for (const s of q.say) expect(items.has(s), s).toBe(true); if (q.item) expect(items.has(q.item)).toBe(true); } });
});
