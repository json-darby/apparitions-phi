// Two ways to spell Thai in Latin letters. "Exact" is how the course is written: one spelling for each sound, with four
// letters of its own (ɔ ɛ ə ʉ). "Sounded out" is spelt the way an English reader would say it: kòrp-koon krúp. It is made
// from the exact one by rule, syllable by syllable, as the words are read, so nothing stored ever changes, the tone marks
// stay where they were, and both always have the same syllables. The Thai script is the same in both.

export type Spelling = 'exact' | 'sounded';

const KEY = 'phi.spelling';
let mode: Spelling = 'exact';
try { if (localStorage.getItem(KEY) === 'sounded') mode = 'sounded'; } catch { /* no storage here: exact */ }
export const spelling = (): Spelling => mode;

/** Remember the choice where it can be read before anything else loads. The app must start again to use it. True when it was kept. */
export function keepSpelling(s: Spelling): boolean {
  try { localStorage.setItem(KEY, s); return localStorage.getItem(KEY) === s; } catch { return false; }
}
/** Tests only: switch without starting again. */
export const useSpellingForTest = (s: Spelling) => { mode = s; };

const V = 'aeiouɔɛəʉ';
const MARKS = '\u0300\u0301\u0302\u030c';
const VOWEL: Record<string, string> = {
  aa: 'ah', aai: 'ahy', aao: 'ahw', ai: 'ai', ao: 'ao',
  ii: 'ee', i: 'i', iu: 'iw', ia: 'ia', iao: 'iaw',
  ee: 'ay', e: 'e', eo: 'ew', eeo: 'ayo',
  'ɛɛ': 'air', 'ɛ': 'ae', 'ɛɛo': 'aew', 'ɛo': 'aew',
  oo: 'oh', ooi: 'ohy', o: 'o',
  uu: 'oo', uui: 'ooy', ui: 'ooy', ua: 'ua', uai: 'uay',
  'ɔɔ': 'or', 'ɔ': 'o', 'ɔɔi': 'ory', 'ɔi': 'oy',
  'əə': 'er', 'ə': 'er', 'əəi': 'ery', 'əi': 'ery',
  'ʉʉ': 'eu', 'ʉa': 'eua', 'ʉai': 'euay',
};

const SYLLABLE = new RegExp(`^([^${V}]*)([${V}]+)([^${V}]*)$`);
/** One syllable, sounded out. Anything that is not a syllable of the exact spelling comes back as it was. */
export function soundOut(syllable: string): string {
  const d = syllable.normalize('NFD');
  const mark = [...d].find((c) => MARKS.includes(c)) ?? '';
  const m = SYLLABLE.exec(d.replace(new RegExp(`[${MARKS}]`, 'g'), ''));
  if (!m) return syllable;
  const [, on, v, end] = m;
  const to = v === 'a' ? (/^[ptm]/.test(end) ? 'u' : 'a') // krúp, nút, num: the u of cup
    : v === 'u' ? (end.startsWith('ng') ? 'u' : 'oo')
    : v === 'ʉ' ? (end.startsWith('ng') ? 'er' : 'eu')
    : VOWEL[v];
  return to ? (on + to[0] + mark + to.slice(1) + end).normalize('NFC') : syllable;
}

const CHUNK = new RegExp(`[a-z${V}${MARKS}\u00e0-\u00fc\u01cd-\u01dc\u011b]+`, 'g');
const exacts = new Map<string, string>();

/** A romanised word or line in the learner's spelling. */
export function sp(roman: string): string {
  if (mode === 'exact' || !roman) return roman;
  const out = roman.replace(CHUNK, soundOut);
  if (!exacts.has(out)) exacts.set(out, roman);
  return out;
}

/** The exact spelling behind one that was sounded out here: for what is stored, sent, or worked out from the letters. */
export const exactOf = (roman: string): string => exacts.get(roman) ?? roman;

const TELLS = new RegExp(`[${MARKS}ɔɛəʉ]`);
/** English text with romanised words in it: only words with a tone mark or one of the four letters are changed (and never a café). */
export function spText(text: string): string {
  if (mode === 'exact' || !text) return text;
  return text.replace(/[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*/gu, (w) => (TELLS.test(w.normalize('NFD')) && !/[฀-๿]|^caf/i.test(w) ? w.replace(CHUNK, soundOut) : w));
}

const ROMAN_KEYS = new Set(['roman', 'signRoman', 'ro']);
const TEXT_KEYS = new Set(['hook', 'note', 'body', 'en', 'title', 'why']);
/** Everything romanised inside a piece of the course, in the learner's spelling. The input is left alone; in the exact spelling it is returned as it is. */
export function respell<T>(x: T): T {
  if (mode === 'exact') return x;
  const walk = (o: unknown, k = ''): unknown => {
    if (typeof o === 'string') return ROMAN_KEYS.has(k) ? sp(o) : TEXT_KEYS.has(k) ? spText(o) : o;
    if (Array.isArray(o)) return o.map((v) => walk(v, k));
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([q, v]) => [q, walk(v, q)]));
    return o;
  };
  return walk(x) as T;
}
