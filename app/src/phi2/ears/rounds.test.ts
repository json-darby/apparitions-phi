import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { GRID } from '../grid.data';
import { earRound, numberOf, sameMeaning, type Word } from './rounds';

const file = 'public/content/course.json';
const course = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { items: Word[] }) : null;
const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
const fresh = { met: () => false, strength: () => 0 };
const old = { met: () => true, strength: () => 0.5 };

describe('by ear', () => {
  it('reads the numbers it can ask for, and only those', () => {
    const w = (en: string) => numberOf({ id: 'x', thai: '', roman: '', en });
    expect(w('45 (forty-five)')).toBe(45);
    expect(w('250 baht')).toBe(250);
    expect(w('1,000')).toBe(1000);
    expect(w('10,000')).toBeNull();
    expect(w('half')).toBeNull();
    expect(w('7-Eleven')).toBeNull();
  });
  it.skipIf(!course)('makes a fair round for every topic: one right answer, no twins, a look before a question', () => {
    const byId = new Map(course!.items.map((i) => [i.id, i]));
    for (const t of GRID.topics) {
      const own = t.refs.filter((r) => r.startsWith('item:')).map((r) => byId.get(r.slice(5))!);
      if (!own.length) continue;
      const pool = GRID.topics.filter((o) => o.level <= t.level).flatMap((o) => o.refs).filter((r) => r.startsWith('item:')).map((r) => byId.get(r.slice(5))!);
      for (let s = 1; s < 12; s++) for (const k of [fresh, old]) {
        const r = earRound(own, pool, k, seeded(s * 7));
        expect(r.some((x) => x.t === 'q'), t.id).toBe(true);
        const seen = new Set<string>();
        r.forEach((x, i) => {
          if (x.t === 'look') { seen.add(x.id); return; }
          const q = x.q;
          for (const id of q.kind === 'order' ? q.ids : [q.id]) if (!k.met()) expect(seen.has(id), `${t.id} ${id}`).toBe(true);
          if (q.kind === 'number' || q.kind === 'price') return;
          expect(new Set(q.options).size).toBe(q.options.length);
          if (q.kind === 'order') { expect(q.options).toEqual(expect.arrayContaining(q.ids)); return; }
          expect(q.options, t.id).toContain(q.id);
          expect(q.options.length, `${t.id} ${q.id}`).toBe(4);
          const me = byId.get(q.id)!;
          for (const o of q.options) if (o !== q.id) {
            if (q.kind === 'mean') expect(sameMeaning(me, byId.get(o)!)).toBe(false);
            else expect(byId.get(o)!.roman).not.toBe(me.roman);
          }
          const before = r[i - 1];
          if (own.length > 1) expect(before?.t === 'look' && before.id === q.id && r[i - 2] === undefined, t.id).toBe(false);
        });
      }
    }
  });
  it.skipIf(!course)('puts the same sounds in another tone side by side', () => {
    const all = course!.items, face = all.find((i) => i.id === 'face')!, field = all.find((i) => i.id === 'rice-field')!;
    for (let s = 1; s < 40; s++) for (const x of earRound([face, field], all, old, seeded(s))) {
      if (x.t !== 'q' || x.q.kind !== 'which') continue;
      expect(x.q.options.filter((id) => ['naa'].includes(all.find((i) => i.id === id)!.roman.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))).length).toBeGreaterThanOrEqual(3);
    }
  });
  it.skipIf(!course)('adds whole prices when it is given some', () => {
    const own = course!.items.filter((i) => ['n100', 'n200', 'n500', 'n1000'].includes(i.id));
    const r = earRound(own, own, old, seeded(2), 4, [{ id: 'n500', baht: 500 }, { id: 'n200', baht: 299 }]);
    expect(r.filter((x) => x.t === 'q' && x.q.kind === 'price').length).toBe(2);
  });
  it.skipIf(!course)('is different every time', () => {
    const own = course!.items.slice(0, 12);
    expect(JSON.stringify(earRound(own, own, old, seeded(3)))).not.toBe(JSON.stringify(earRound(own, own, old, seeded(4))));
  });
});
