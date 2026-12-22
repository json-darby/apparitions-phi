import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Item, Letter } from '../../content/types';
import { charsOf, readable } from '../script';
import { counts, fairWord, letterRound, NEW_LETTERS, noteFor, type LetterQ } from './rounds';
import { CHANGES, lettersOf, namedAfter, SETS, setOf, soundHint, soundKey } from './sets';

const course = JSON.parse(readFileSync('public/content/course.json', 'utf8')) as { letters: Letter[]; items: Item[] };
const L = new Map(course.letters.map((l) => [l.id, l]));
const W = new Map(course.items.map((w) => [w.id, w]));

describe('letter sets', () => {
  it('put every letter in exactly one set, with something said about its sound', () => {
    expect(SETS.flatMap((s) => lettersOf(s.n, course.letters)).length).toBe(course.letters.length);
    for (const l of course.letters) expect(soundHint(l), l.id).not.toBe('');
  });
  it('are 23, 8, 14, 16 and 15 letters', () => expect(SETS.map((s) => lettersOf(s.n, course.letters).length)).toEqual([23, 8, 14, 16, 15]));
  it('never call a vowel of everyday words rare', () => {
    for (const c of ['โ-ะ', 'เ-ีย', 'เ-ือ', '-ัว']) expect(setOf(course.letters.find((l) => l.char === c)!).n, c).toBeLessThan(5);
  });
  it('show how a vowel changes with a word the course has', () => {
    for (const [char, c] of Object.entries(CHANGES)) {
      expect(course.letters.some((l) => l.char === char), char).toBe(true);
      expect(course.items.some((w) => w.thai === c.thai && w.roman === c.roman), c.thai).toBe(true);
    }
  });
  it('name each consonant in plain English', () => {
    const all = course.letters.map(namedAfter).join('\n');
    expect(all).toContain('Named after an egg.');
    expect(all).not.toMatch(/ a [aeiou]|\(| a teeth/);
  });
});

describe('what is said after an answer', () => {
  const m = course.letters.find((l) => l.char === 'ม')!;
  const mark = course.letters.find((l) => l.char === '-่')!;
  const q = (kind: LetterQ['kind'], id: string) => ({ kind, id, options: [] }) as LetterQ;
  it('promises a review only where the answer is one', () => {
    for (const [x, l, yes] of [[q('hear', m.id), m, true], [q('sound', m.id), m, true], [q('hear', mark.id), mark, false], [q('read', course.items[0].id), undefined, false]] as const) {
      expect(counts(x, l), `${x.kind} ${x.id}`).toBe(yes);
      for (const ok of [true, false]) for (const retry of [true, false]) expect(/review/.test(noteFor(x, l, ok, retry)), `${x.kind} ${ok} ${retry}`).toBe(yes && !ok && retry);
    }
  });
});

describe('the first go of all', () => {
  it('ends by reading real words', () => {
    const go = letterRound(1, course.letters, course.items, { met: () => false, strength: () => 0 });
    expect(go.filter((x) => x.t === 'look').map((x) => L.get((x as { id: string }).id)!.char)).toEqual(['ม', '-า', 'ด', '-ี']);
    expect(go.filter((x) => x.t === 'q' && x.q.kind === 'read').length).toBe(3);
  });
});

describe('a go at a set', () => {
  for (const s of SETS) for (const stage of ['new', 'half', 'all'] as const) it(`set ${s.n}, ${stage}: fair questions, nothing asked before it is met`, () => {
    for (let run = 0; run < 40; run++) {
      const own = lettersOf(s.n, course.letters);
      const met = new Set(stage === 'new' ? [] : stage === 'half' ? own.slice(0, 5).map((l) => l.id) : course.letters.filter((l) => setOf(l).n <= s.n).map((l) => l.id));
      const go = letterRound(s.n, course.letters, course.items, { met: (id) => met.has(id), strength: () => 0.5 });
      expect(go.length).toBeGreaterThan(5);
      expect(go.filter((x) => x.t === 'look').length).toBeLessThanOrEqual(NEW_LETTERS);
      const seen = new Set(met);
      go.forEach((x, i) => {
        if (x.t === 'look') { seen.add(x.id); return; }
        const { q } = x;
        expect(q.options.length).toBe(4);
        expect(new Set(q.options).size).toBe(4);
        if (q.kind === 'read') {
          const w = W.get(q.id)!;
          expect(readable(w.thai, charsOf([...seen].map((id) => L.get(id)!.char)))).toBe(true);
          expect(fairWord(w)).toBe(true);
          expect(new Set(q.options.map((o) => W.get(o)!.roman)).size).toBe(4);
        } else {
          expect(seen.has(q.id), `${q.id} asked before it was met`).toBe(true);
          const prev = go[i - 1];
          if (prev?.t === 'look') expect(prev.id, `${q.id} straight after its look`).not.toBe(q.id);
          if (prev?.t === 'q') expect(prev.q.id, `${q.id} twice running`).not.toBe(q.id);
        }
        if (q.kind === 'sound') expect(new Set(q.options.map((o) => soundKey(L.get(o)!))).size).toBe(4);
      });
    }
  });
});
