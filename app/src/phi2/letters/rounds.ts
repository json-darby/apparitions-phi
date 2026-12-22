// A go at one set of letters: a look at up to four new ones, then short questions in a random mix, then real words to read
// that use only letters and vowel shapes already met. Pure logic, like the listening games.

import type { Letter } from '../../content/types';
import { shuffled, unlike, type Word } from '../ears/rounds';
import { charsOf, readable } from '../script';
import { lettersOf, MARKS, setOf, soundKey } from './sets';

export type LetterQ =
  /** hear its name, find it */
  | { kind: 'hear'; id: string; options: string[] }
  /** see it, choose its sound (options are letters, shown as sounds) */
  | { kind: 'sound'; id: string; options: string[] }
  /** see a tone mark on ก, choose the tone */
  | { kind: 'mark'; id: string; options: string[] }
  /** read a word, choose how it sounds (options are word ids) */
  | { kind: 'read'; id: string; options: string[] };
export type LetterStep = { t: 'look'; id: string } | { t: 'q'; q: LetterQ; retry?: boolean };

/**
 * Does an answer count as a review? Sounding a word out is not knowing what it means, and a tone mark has no listening
 * card, so neither is rated or promised back.
 */
export const counts = (q: LetterQ, l?: Letter) => q.kind !== 'read' && !(q.kind === 'hear' && !l?.skills.includes('hear'));
/** What is said under an answer that has no rating. */
export const noteFor = (q: LetterQ, l: Letter | undefined, ok: boolean, retry: boolean) =>
  ok ? (q.kind === 'read' ? 'Right. You read that yourself.' : 'Right.')
    : !retry ? 'Not quite. It comes round again before the end.'
      : counts(q, l) ? 'It comes back in your next review.' : 'Not this time. Look at it once more, then go on.';

export interface Knows { met: (id: string) => boolean; strength: (id: string) => number }
type Rand = () => number;

export const NEW_LETTERS = 4;
export const PER_GO = 7;
export const WORDS = 3;
export const TONES = ['low', 'falling', 'high', 'rising'];

const flat = (roman: string) => roman.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s-]/g, '').toLowerCase();

/** Words that make a fair reading question: one short word, nothing repeated or silenced in it. */
export const fairWord = (w: Word) => w.thai.length >= 2 && w.thai.length <= 7 && !/[\sๆ์ฯ()/]/.test(w.thai) && !/[\s,/]/.test(w.roman) && w.roman.split('-').length <= 2;

/** Three wrong readings: close in sound, never the same syllables in another tone (tone rules are not taught here). */
export function wrongReadings(w: Word, all: Word[], rand: Rand): string[] {
  const seen = new Set([flat(w.roman)]);
  const near = all.filter((o) => o.id !== w.id && fairWord(o)).map((o) => ({ o, d: unlike(o, w) })).sort((a, b) => a.d - b.d);
  const out: Word[] = [];
  for (const { o } of near) {
    if (out.length === 8) break;
    if (seen.has(flat(o.roman))) continue;
    seen.add(flat(o.roman));
    out.push(o);
  }
  return shuffled(out, rand).slice(0, 3).map((o) => o.id);
}

function near(l: Letter, pool: Letter[], rand: Rand): Letter[] {
  const looks = new Set(l.lookalikes);
  const same = (o: Letter) => (o.cls === 'vowel') === (l.cls === 'vowel') && (o.cls === 'tonemark') === (l.cls === 'tonemark');
  const rank = (o: Letter) => (looks.has(o.id) ? 0 : same(o) ? 1 : 2);
  return shuffled(pool.filter((o) => o.id !== l.id), rand).sort((a, b) => rank(a) - rank(b));
}

export function letterRound(set: number, letters: Letter[], words: Word[], k: Knows, rand: Rand = Math.random): LetterStep[] {
  const own = lettersOf(set, letters);
  const fresh = own.filter((l) => !k.met(l.id)).slice(0, NEW_LETTERS);
  const old = shuffled(own.filter((l) => k.met(l.id)), rand).sort((a, b) => k.strength(a.id) - k.strength(b.id)).slice(0, PER_GO - fresh.length);
  // wrong answers come from this set and the ones before it, plus whatever else has been met
  const pool = letters.filter((l) => setOf(l).n <= set || k.met(l.id));
  let last = '';
  const ask = (l: Letter): LetterStep => {
    const kinds: LetterQ['kind'][] = MARKS[l.char] ? ['hear', 'mark'] : l.initial === 'shortens the vowel' ? ['hear'] : ['hear', 'sound'];
    const kind = kinds.find((x) => x !== last && rand() < 0.75) ?? kinds[Math.floor(rand() * kinds.length)];
    last = kind;
    if (kind === 'mark') return { t: 'q', q: { kind, id: l.id, options: TONES } };
    const wrong: Letter[] = [];
    for (const o of near(l, pool, rand)) {
      if (wrong.length === 3) break;
      if (kind === 'sound' && (MARKS[o.char] || o.initial === 'shortens the vowel' || (o.cls === 'vowel') !== (l.cls === 'vowel') || [l, ...wrong].some((x) => soundKey(x) === soundKey(o)))) continue;
      wrong.push(o);
    }
    return { t: 'q', q: { kind, id: l.id, options: shuffled([l, ...wrong], rand).map((x) => x.id) } };
  };

  const out: LetterStep[] = [];
  const go = [...fresh, ...shuffled(old, rand)];
  for (let i = 0; i < go.length; i += 2) {
    const pair = go.slice(i, i + 2);
    const news = pair.filter((l) => !k.met(l.id));
    for (const l of news) out.push({ t: 'look', id: l.id });
    // never straight after its own look: with two new ones the first is asked first, with one the other goes before it
    if (pair.length === 1 && i > 1 && news.length) out.push(ask(go[Math.floor(rand() * (i - 1))]));
    for (const l of news.length === 1 ? [...pair.filter((x) => k.met(x.id)), ...news] : pair) out.push(ask(l));
  }
  // once more in another order, never the same letter twice running
  const again = shuffled(fresh.length ? [...fresh, ...old.slice(0, 1)] : old.slice(0, 3), rand);
  const before = out[out.length - 1];
  if (before?.t === 'q' && again[0]?.id === before.q.id) again.push(again.shift()!);
  for (const l of again) out.push(ask(l));

  // real words at the end, the ones with a letter from this go first
  const known = charsOf(letters.filter((l) => k.met(l.id) || fresh.includes(l)).map((l) => l.char));
  const inGo = charsOf(go.map((l) => l.char));
  const fair = shuffled(words.filter((w) => fairWord(w) && readable(w.thai, known)), rand).sort((a, b) => Number([...b.thai].some((c) => inGo.has(c))) - Number([...a.thai].some((c) => inGo.has(c))));
  const picked: Word[] = [];
  for (const w of fair) if (picked.length < WORDS && !picked.some((p) => p.thai === w.thai)) picked.push(w);
  for (const w of picked) out.push({ t: 'q', q: { kind: 'read', id: w.id, options: shuffled([w.id, ...wrongReadings(w, words, rand)], rand) } });
  return out;
}
