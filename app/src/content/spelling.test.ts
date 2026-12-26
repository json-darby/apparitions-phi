import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { exactOf, respell, soundOut, sp, spText, useSpellingForTest } from './spelling';

const course = JSON.parse(readFileSync('public/content/course.json', 'utf8'));
const school = JSON.parse(readFileSync('public/content/school.json', 'utf8'));
const romans = (o: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(o)) o.forEach((x) => romans(x, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) typeof v === 'string' ? k === 'roman' && out.add(v) : romans(v, out);
  return out;
};
const marks = (s: string) => s.split(/[- ]+/).filter(Boolean).map((x) => x.normalize('NFD').replace(/[^\u0300\u0301\u0302\u030c]/g, ''));

describe('sounded-out spelling', () => {
  afterEach(() => useSpellingForTest('exact'));

  it('spells the everyday words as an English reader would say them', () => {
    useSpellingForTest('sounded');
    for (const [a, b] of [['kɔ̀ɔp-kun kráp', 'kòrp-koon krúp'], ['sà-wàt-dii', 'sà-wùt-dee'], ['nʉ̀ng', 'nèrng'], ['pɛɛng', 'pairng'], ['bpai', 'bpai'], ['mâak', 'mâhk'], ['sǔai', 'sǔay'], ['lɛ́ɛo', 'láew'], ['tâo-rài', 'tâo-rài'], ['nɔ́ɔi', 'nóry'], ['mʉang', 'meuang'], ['dəən', 'dern'], ['nám', 'núm'], ['yîi-sìp', 'yêe-sìp']]) expect(sp(a)).toBe(b);
  });

  it('knows every syllable the course and the school use, and keeps the tones and the count', () => {
    useSpellingForTest('sounded');
    const all = [...romans(course), ...romans(school)];
    expect(all.length).toBeGreaterThan(2000);
    for (const r of all) {
      const s = sp(r);
      expect(s, r).not.toMatch(/[ɔɛəʉ]/);
      expect(marks(s), r).toEqual(marks(r));
    }
  });

  it('changes nothing in the exact spelling', () => {
    expect(sp('kɔ̀ɔp-kun')).toBe('kɔ̀ɔp-kun');
    expect(respell(course)).toBe(course);
  });

  it('finds romanised words inside English, and leaves the English', () => {
    useSpellingForTest('sounded');
    expect(spText('That guy at the café ordered chicken: gɔ̀ɔ and mâi-kâo-jai, too good.')).toBe('That guy at the café ordered chicken: gòr and mâi-kâo-jai, too good.');
    expect(spText('ไม่ (mâak) ผี')).toBe('ไม่ (mâhk) ผี');
  });

  it('can always give the exact spelling back', () => {
    useSpellingForTest('sounded');
    expect(exactOf(sp('kɔ̀ɔp-kun kráp'))).toBe('kɔ̀ɔp-kun kráp');
    expect(exactOf('never seen')).toBe('never seen');
    expect(soundOut('…')).toBe('…');
  });
});
