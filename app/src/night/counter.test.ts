import { describe, expect, it } from 'vitest';
import { counterOf, got, HELP, replies, ROWS, type Reply } from './counter';
import { begin, by, follow, meanings, SHOPS, type Talk } from './exchange';

const key = (t: Talk) => JSON.stringify([t.order, t.greeted, t.checked, t.all, t.priced, t.paid, t.given, t.over, t.about, Math.min(t.round, 2), t.settled]);
describe('what you can say across a counter', () => {
  for (const s of SHOPS) it(`every way through ${s.id} can be finished, and nothing is ever said twice over`, () => {
    // walk every state that tapping can reach
    const seen = new Map<string, string[]>(), queue: { t: Talk; can: string[] }[] = [{ t: begin(), can: [] }], ends = new Set<string>(), said = new Set<Reply>(); let most = 0;
    while (queue.length) {
      const { t, can } = queue.pop()!, k = key(t); if (seen.has(k)) continue; if (t.over) { ends.add(k); seen.set(k, []); continue; }
      const out: string[] = [], pages = replies(s, t, can).more ? 3 : 1;
      for (let p = 0; p < pages; p++) {
        const { list, more } = replies(s, t, can, p); expect(list.length, k).toBeGreaterThan(0); expect(list.length + (more ? 1 : 0), k).toBeLessThanOrEqual(ROWS); expect(new Set(list.map((q) => q.line[0])).size, k).toBe(list.length);
        for (const q of [...list, ...(t.last.length ? HELP : [])]) { said.add(q); const a = follow(s, t, q.is); most = Math.max(most, a.say.length); if (!a.talk.over) expect(a.can.length, `${k} ${q.is}`).toBeGreaterThan(0); expect(a.talk.missed, `${k} ${q.is}`).toBe(0); out.push(key(a.talk)); queue.push({ t: a.talk, can: a.can }); }
      }
      seen.set(k, out);
    }
    expect(ends.size).toBeGreaterThan(0); expect(most).toBeLessThanOrEqual(3); expect(seen.size).toBeGreaterThanOrEqual(5);
    // from every one of them there is a way to the end
    const back = new Set(ends); for (let grew = true; grew;) { grew = false; for (const [k, out] of seen) if (!back.has(k) && out.some((o) => back.has(o))) { back.add(k); grew = true; } } expect([...seen.keys()].filter((k) => !back.has(k))).toEqual([]);
    // and the Thai on each means what it says it means, heard as well as tapped
    for (const q of said) for (const sex of ['m', 'f'] as const) { const l = by(q.line, sex); expect(meanings(s, l.thai).sort(), l.thai).toEqual([...q.is].sort()); expect(l.thai + l.roman).not.toMatch(/[{}]/); }
  });
  it('tells you what you got', () => { const t = { ...begin(), order: { drink: 'latte', temp: 'cold', taste: 'less-sweet', place: 'take-away' } }; expect(got(SHOPS[0], t)).toBe('A latte, iced, less sweet'); });
  it('has a talk for every counter there is', () => { for (const s of SHOPS) expect(Object.values(counterOf)).toContain(s); });
});
