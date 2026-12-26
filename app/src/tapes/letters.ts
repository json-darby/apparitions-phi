// The Thai script at a glance: each consonant's class and its sound at the start
// and at the end of a syllable, and the vowel shapes (– marks where the consonant goes).

import { sp } from '../content/spelling';

export type LetterClass = 'mid' | 'high' | 'low';

export const CONSONANTS: [string, LetterClass, string, string][] = [
  ['ก', 'mid', 'g', 'k'], ['ข', 'high', 'k', 'k'], ['ค', 'low', 'k', 'k'], ['ฆ', 'low', 'k', 'k'], ['ง', 'low', 'ng', 'ng'],
  ['จ', 'mid', 'j', 't'], ['ฉ', 'high', 'ch', 't'], ['ช', 'low', 'ch', 't'], ['ซ', 'low', 's', 't'], ['ฌ', 'low', 'ch', 't'],
  ['ญ', 'low', 'y', 'n'], ['ฎ', 'mid', 'd', 't'], ['ฏ', 'mid', 'dt', 't'], ['ฐ', 'high', 't', 't'], ['ฑ', 'low', 't', 't'],
  ['ฒ', 'low', 't', 't'], ['ณ', 'low', 'n', 'n'], ['ด', 'mid', 'd', 't'], ['ต', 'mid', 'dt', 't'], ['ถ', 'high', 't', 't'],
  ['ท', 'low', 't', 't'], ['ธ', 'low', 't', 't'], ['น', 'low', 'n', 'n'], ['บ', 'mid', 'b', 'p'], ['ป', 'mid', 'bp', 'p'],
  ['ผ', 'high', 'p', '–'], ['ฝ', 'high', 'f', 'p'], ['พ', 'low', 'p', 'p'], ['ฟ', 'low', 'f', 'p'], ['ภ', 'low', 'p', 'p'],
  ['ม', 'low', 'm', 'm'], ['ย', 'low', 'y', 'i'], ['ร', 'low', 'r', 'n'], ['ล', 'low', 'l', 'n'], ['ว', 'low', 'w', 'o'],
  ['ศ', 'high', 's', 't'], ['ษ', 'high', 's', 't'], ['ส', 'high', 's', 't'], ['ห', 'high', 'h', '–'], ['ฬ', 'low', 'l', 'n'],
  ['อ', 'mid', '(silent)', '–'], ['ฮ', 'low', 'h', '–'],
];

export const VOWELS: [string, string, string][] = [
  ['–า', sp('aa'), 'long'], ['–ะ', sp('a'), 'short'], ['–ี', sp('ii'), 'long'], ['–ิ', sp('i'), 'short'], ['–ื', sp('ʉʉ'), 'long'], ['–ึ', sp('ʉ'), 'short'],
  ['–ู', sp('uu'), 'long'], ['–ุ', sp('u'), 'short'], ['เ–', sp('ee'), 'long'], ['เ–ะ', sp('e'), 'short'], ['แ–', sp('ɛɛ'), 'long'], ['แ–ะ', sp('ɛ'), 'short'],
  ['โ–', sp('oo'), 'long'], ['โ–ะ', sp('o'), 'short'], ['–อ', sp('ɔɔ'), 'long'], ['เ–าะ', sp('ɔ'), 'short'], ['เ–อ', sp('əə'), 'long'], ['เ–ีย', sp('ia'), 'long'],
  ['เ–ือ', sp('ʉa'), 'long'], ['–ัว', sp('ua'), 'long'], ['ไ– ใ–', sp('ai'), 'live'], ['เ–า', sp('ao'), 'live'], ['–ำ', sp('am'), 'live'], ['–ั–', sp('a (with a final)'), 'short'],
];

/** The tone marks, with what each does by class. */
export const MARKS: { mark: string; name: string; does: string }[] = [
  { mark: 'ก่', name: sp('mái èek'), does: 'low on mid and high class, falling on low class' },
  { mark: 'ก้', name: sp('mái too'), does: 'falling on mid and high class, high on low class' },
  { mark: 'ก๊', name: sp('mái dtrii'), does: 'high (mid class only)' },
  { mark: 'ก๋', name: sp('mái jàt-dtà-waa'), does: 'rising (mid class only)' },
];
