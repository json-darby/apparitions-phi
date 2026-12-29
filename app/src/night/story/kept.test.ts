import { describe, expect, it } from 'vitest';
import course from '../../../public/content/course.json';
import { ENOUGH, load, ready, save, SECOND, waits, wordsOf } from './kept';
import { begin, STORY } from './run';

const box = () => { const m = new Map<string, unknown>(); return { get: <T,>(k: string, d: T) => (m.has(k) ? (JSON.parse(JSON.stringify(m.get(k))) as T) : d), set: (k: string, v: unknown) => void m.set(k, v), m }; };
const C = { meet: 'f', friends: false, adult: false, you: 'm', name: 'Sam' } as const;
describe('the story save', () => {
  it('comes back as it was, under a key of its own', () => { const s = box(), k = { ...begin(C), scene: 3, step: 2, flags: ['why'] }; expect(load(s as never)).toBeNull(); save(s as never, k); expect([...s.m.keys()]).toEqual(['two-nights']); expect(load(s as never)).toEqual(k); });
  it('a save from a longer or broken script never lands outside the story', () => { const s = box(); s.set('two-nights', { ...begin(C), scene: 2, step: 999 }); expect(load(s as never)!.step).toBe(0); s.set('two-nights', { scene: 1 }); expect(load(s as never)).toBeNull(); });
});
describe('when a night opens', () => {
  it('needs only words the course has, or cards of its own', () => { const ids = new Set((course as unknown as { items: { id: string }[] }).items.map((i) => i.id)); for (const s of STORY.scenes) for (const w of s.words) expect(ids.has(w) || w in STORY.own, w).toBe(true); for (const l of Object.values(STORY.montage)) for (const q of l) expect(ids.has(q.word), q.word).toBe(true); });
  it('opens at the share and not before', () => { for (const n of [1, 2] as const) { const all = wordsOf(n), need = Math.ceil(all.length * ENOUGH); expect(ready(n, () => false).open).toBe(false); expect(ready(n, (w) => all.indexOf(w) >= 0 && all.indexOf(w) < need).open).toBe(true); expect(ready(n, (w) => all.indexOf(w) >= 0 && all.indexOf(w) < need - 1).open).toBe(false); } });
  it('night two waits at its own door, not in the middle', () => { expect(waits({ ...begin(C), scene: SECOND }, () => false)).toBe(true); expect(waits({ ...begin(C), scene: SECOND }, () => true)).toBe(false); expect(waits({ ...begin(C), scene: SECOND, step: 2 }, () => false)).toBe(false); });
});
