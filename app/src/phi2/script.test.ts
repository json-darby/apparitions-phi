import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Content } from '../content/repo';
import type { Item, Letter } from '../content/types';
import type { Engine } from '../engine/engine';
import { lettersOf } from './letters/sets';
import { charsOf, knownChars, lettersMet, readable, shapesOf } from './script';

const course = JSON.parse(readFileSync('public/content/course.json', 'utf8')) as { letters: Letter[]; items: Item[] };
const upTo = (n: number) => course.letters.filter((l) => [1, 2, 3, 4, 5].slice(0, n).some((s) => lettersOf(s, course.letters).includes(l))).map((l) => l.char);

describe('reading a word needs its vowel shapes, not only its characters', () => {
  it('names the form that teaches each vowel', () => {
    for (const [thai, need] of [['มี', []], ['มา', []], ['เมนู', []], ['เอา', ['เ-า']], ['เรือ', ['เ-ือ']], ['เสีย', ['เ-ีย']], ['นอน', ['-อ']], ['เดิน', ['เ-อ']], ['สวย', ['-ัว']],
      ['ตัว', ['-ัว']], ['คน', ['โ-ะ']], ['ตลาด', ['-ะ']], ['เกาะ', ['เ-าะ']]] as [string, string[]][]) expect([...shapesOf(thai)], thai).toEqual(need);
  });
  it('does not ask for เอา or นอน from set 1, though every character is in it', () => {
    const one = charsOf(upTo(1));
    for (const w of ['เอา', 'นอน', 'จอง']) {
      expect([...w].every((c) => one.has(c)), w).toBe(true);
      expect(readable(w, one), w).toBe(false);
      expect(readable(w, charsOf([...upTo(1), 'เ-า', '-อ'])), w).toBe(true);
    }
    for (const w of ['มี', 'เมนู', 'โรงแรม']) expect(readable(w, one), w).toBe(true);
  });
  it('opens all but a handful of the course once every letter is met', () => {
    const all = charsOf(upTo(5));
    expect(course.items.filter((w) => !readable(w.thai, all)).map((w) => w.thai)).toEqual(['ค่าธรรมเนียม']);
  });
  it('never takes away a reading card that is already open', () => {
    const word = course.items.find((w) => w.thai === 'เอา')!;
    const other = course.items.find((w) => w.thai === 'นอน')!;
    const content = { letters: course.letters, item: (ref: string) => course.items.find((w) => `item:${w.id}` === ref) } as unknown as Content;
    const met = new Set(course.letters.filter((l) => upTo(1).includes(l.char)).map((l) => `letter:${l.id}`));
    const engine = { introducedRefs: () => met, store: { allCards: () => [{ ref: `item:${word.id}`, skill: 'read' }, { ref: `item:${other.id}`, skill: 'hear' }] } } as unknown as Engine;
    expect(readable(word.thai, knownChars(engine, content))).toBe(true);
    expect(readable(other.thai, knownChars(engine, content))).toBe(false);
    // the count on the letters page stays honest
    expect(readable(word.thai, lettersMet(engine, content))).toBe(false);
  });
});
