// A loose key for searching by sound: however a learner types a Thai word in Latin letters (krap, khrap, kráp;
// khob khun, kop kun, kɔ̀ɔp-kun), it reduces to the same key as the app's romanisation.

import { exactOf } from './spelling';

export function soundKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // tone accents
    .toLowerCase()
    .replace(/[\s\-‐‑.,!?'"()]/g, '')
    .replace(/ɔ/g, 'o')
    .replace(/[ɛə]/g, 'e')
    .replace(/ʉ/g, 'u')
    .replace(/(k|p|t)h/g, '$1') // kh ph th -> k p t (the flashcard style writes the aspirated ones plainly)
    .replace(/bp/g, 'p')
    .replace(/dt/g, 't')
    .replace(/g/g, 'k')
    .replace(/b/g, 'p') // khob/kop, both said p at the end
    .replace(/d/g, 't')
    .replace(/or(?=[^aeiou]|$)/g, 'o') // korp: the r only shows a long vowel
    .replace(/aw/g, 'o')
    .replace(/ae/g, 'e')
    .replace(/oe|er/g, 'e')
    .replace(/ue/g, 'u')
    .replace(/(.)\1+/g, '$1'); // long and short vowels, doubled letters
}

/** True when the typed text matches the romanisation by sound (an empty query matches everything). */
export function soundMatch(query: string, roman: string): boolean {
  const q = soundKey(query);
  return !q || soundKey(roman).includes(q) || soundKey(exactOf(roman)).includes(q);
}
