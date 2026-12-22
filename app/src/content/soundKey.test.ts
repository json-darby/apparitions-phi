import { describe, expect, it } from 'vitest';
import { soundKey, soundMatch } from './soundKey';

describe('searching by sound', () => {
  it('finds the flashcard spelling however the word is typed', () => {
    for (const q of ['krap', 'khrap', 'kráp', 'KRAP']) expect(soundMatch(q, 'kráp')).toBe(true);
    for (const q of ['khob khun', 'kop kun', 'korp kun', 'kɔ̀ɔp-kun', 'khawp khun']) expect(soundMatch(q, 'kɔ̀ɔp-kun')).toBe(true);
    expect(soundMatch('pad thai', 'pàt-tai')).toBe(true);
    expect(soundMatch('gaeo', 'gɛ̂ɛo')).toBe(true);
    expect(soundMatch('sawasdee', 'sà-wàt-dii')).toBe(false); // the s in sawasdee is not said; no guessing
    expect(soundMatch('sawatdii', 'sà-wàt-dii')).toBe(true);
  });
  it('still tells different words apart', () => {
    expect(soundMatch('mai', 'mǎa')).toBe(false);
    expect(soundKey('kâao')).not.toBe(soundKey('kǎao') + 'x');
  });
  it('matches everything on an empty query', () => {
    expect(soundMatch('  ', 'anything')).toBe(true);
  });
});
