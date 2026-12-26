// Thai letters in five sets, the commonest first. A tool beside the path, like counting: always open, never needed for a
// level. What is shown (how far, how many words can be read) is always worked out from the letters met, never stored.

import { sp } from '../../content/spelling';
import type { Letter } from '../../content/types';

export interface LetterSet { n: number; title: string; note: string; days: [number, number] }

/** The course already teaches the letters in this order, so a set is a stretch of it (four vowels aside, see EARLIER). */
export const SETS: LetterSet[] = [
  { n: 1, title: 'The everyday ones', note: 'The plainest letters and the long vowels. Enough for menu and hotel.', days: [1, 5] },
  { n: 2, title: 'High letters', note: 'Seven letters that lift the tone, and the first tone mark.', days: [6, 10] },
  { n: 3, title: 'Low letters', note: 'Their low partners, the short vowels and the second mark. About two in five of the course’s words.', days: [11, 13] },
  { n: 4, title: 'The joins', note: 'Vowels that wrap round a letter, and the last two marks. Nearly every word in the course.', days: [14, 19] },
  { n: 5, title: 'The rare ones', note: 'Old and formal letters, and the last of the short vowels. For when you are curious.', days: [20, 99] },
];

/** Vowels the course's days leave until last, though everyday words need them: คน, เสีย, เรือ, ตัว. */
const EARLIER: Record<string, number> = { 'โ-ะ': 3, 'เ-ีย': 4, 'เ-ือ': 4, '-ัว': 4 };
export const setOf = (l: Letter) => SETS.find((s) => (EARLIER[l.char] ? s.n === EARLIER[l.char] : l.day >= s.days[0] && l.day <= s.days[1]))!;
/** Set 1 mixes letters and vowels, so the very first four already read มี, ดี and มา. The rest follow the course. */
const FIRST = [...'มาดีนอูยกเปไตลรแจบวโงำใ'];
const rank = (l: Letter) => { const i = FIRST.indexOf(l.char.replace(/-/g, '')); return i < 0 ? FIRST.length : i; };
export const lettersOf = (n: number, all: Letter[]) => {
  const own = all.filter((l) => setOf(l).n === n);
  return own.sort((a, b) => (n === 1 ? rank(a) - rank(b) : a.day - b.day) || (a.char.replace(/-/g, '') < b.char.replace(/-/g, '') ? -1 : 1));
};

/** A vowel or a mark shown on the round placeholder that stands for any letter. */
export const shown = (l: Letter) => l.char.replace(/-/g, '◌');

/** What a sound is like in English, for the first look at a letter. */
const HINT: Record<string, string> = {
  g: 'g in go', j: 'j in jam', d: 'd in dog', dt: 'between d and t, with no puff of air', b: 'b in bed', bp: 'between b and p, with no puff of air',
  '(silent)': 'silent: it holds a vowel, or is one', ng: 'ng in singer, even at the start', n: 'n in no', m: 'm in me', y: 'y in yes', r: 'a light rolled r, often said as l', l: 'l in lip', w: 'w in we',
  k: 'k in key', ch: 'ch in chip', t: 't in top', p: 'p in pot, never f', f: 'f in fan', s: 's in sun', h: 'h in hat',
  aa: 'a in father', ii: 'ee in see', uu: 'oo in moon', ee: 'ay in say, held flat', 'ɛɛ': 'e in bed, held', oo: 'o in go, held flat', am: 'um in hum', ai: 'i in ride',
  'a (short)': 'u in cup', 'i (short)': 'i in sit', 'u (short)': 'oo in book', 'ʉ (short)': 'oo with a smile, cut short', 'ʉʉ': 'oo said with a smile, held',
  ao: 'ow in cow', 'ɔɔ': 'aw in law', 'əə': 'er in her, without the r', 'a (short, inside a syllable)': 'u in cup, always with a letter after it', 'shortens the vowel': 'no sound of its own: it cuts the vowel short',
  'e (short)': 'ay in say, cut short', 'ɛ (short)': 'e in bed, cut short', 'o (short)': 'o in go, cut short', 'ɔ (short)': 'o in got', 'ə (short)': 'er in her, cut short',
  ia: 'ee, sliding to a', 'ʉa': `${sp('ʉ')}, sliding to a`, ua: 'oo, sliding to a', 'rʉ (in borrowed words)': `r and ${sp('ʉ')} in one letter`,
};
/** How a vowel looks when another letter follows: without this เดิน, สวย, นม and ตลาด could not be worked out. Course words only. */
export const CHANGES: Record<string, { say: string; thai: string; roman: string }> = {
  'เ-อ': { say: 'Before another letter it changes', thai: 'เดิน', roman: sp('dəən') },
  '-ัว': { say: 'Before another letter only ว is written', thai: 'สวย', roman: sp('sǔai') },
  'โ-ะ': { say: 'Before another letter it is not written at all', thai: 'นม', roman: sp('nom') },
  '-ะ': { say: 'In a light first syllable it is often left out', thai: 'ตลาด', roman: sp('dtà-làat') },
};
/** The word a consonant is named after, in plain English. */
export function namedAfter(l: Letter): string {
  if (l.cls === 'vowel' || l.cls === 'tonemark') return '';
  const gone = / \(obsolete letter\)$/.test(l.keyword);
  const word = l.keyword.replace(/ \(.*\)$/, '');
  // plurals and names take no article
  const a = /^(teeth|small cymbals|[A-Z])/.test(word) ? '' : /^[aeiou]/.test(word) ? 'an ' : 'a ';
  return `Named after ${a}${word}.${gone ? ' No longer used.' : ''}`;
}
export const MARKS: Record<string, { on: string; note: string }> = {
  '-่': { on: 'low', note: 'Low tone on most letters. Falling on the low letters.' },
  '-้': { on: 'falling', note: 'Falling tone on most letters. High on the low letters.' },
  '-๊': { on: 'high', note: 'High tone. Only ever on middle letters, like ก.' },
  '-๋': { on: 'rising', note: 'Rising tone. Only ever on middle letters, like ก.' },
};
export const soundHint = (l: Letter) => MARKS[l.char]?.note ?? HINT[l.initial] ?? '';
/** The sound as an answer button shows it. */
export const soundOf = (l: Letter) => (l.initial === '(silent)' ? 'silent' : sp(l.initial.replace(', inside a syllable', '').replace(' (in borrowed words)', '')));
/** Two letters with one sound can never be offered as two answers. */
export const soundKey = (l: Letter) => soundOf(l);
