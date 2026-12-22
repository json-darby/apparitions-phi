// Use: a topic's words inside whole sentences, in a random mix. Three kinds: catch the meaning of a sentence you hear, find
// the sentence you need by ear, and build one yourself. Pure logic; every sentence is a recorded example from the course.

import { sameMeaning, shuffled, type Word } from '../ears/rounds';

export interface Sentence {
  thai: string;
  roman: string;
  en: string;
  breaks?: number[];
}
export interface UseWord extends Word {
  example?: Sentence;
}
export interface Tile {
  key: number;
  thai: string;
  roman: string;
}
export type UseQ =
  /** hear a sentence, pick what it means */
  | { kind: 'gist'; id: string; options: string[] }
  /** which of these three sentences do you need? by ear only */
  | { kind: 'fit'; id: string; options: string[] }
  /** put the words in order */
  | { kind: 'build'; id: string; answer: number[]; tiles: Tile[] };
export type UseStep = { t: 'look'; id: string } | { t: 'q'; q: UseQ; retry?: boolean };

type Rand = () => number;

/** The sentence as word tiles, or null when the script and the romanisation do not line up. */
export function tilesOf(s: Sentence): { thai: string; roman: string }[] | null {
  const cuts = new Set(s.breaks ?? []);
  const words: string[] = [];
  let cur = '';
  [...s.thai].reduce((at, ch) => {
    if (cuts.has(at) && cur) { words.push(cur); cur = ''; }
    if (ch === ' ') { if (cur) words.push(cur); cur = ''; } else cur += ch;
    return at + ch.length;
  }, 0);
  if (cur) words.push(cur);
  const roman = s.roman.split(' ').filter(Boolean);
  return words.length === roman.length ? words.map((thai, i) => ({ thai, roman: roman[i] })) : null;
}

// a time word sits at either end of a Thai sentence, so both are right
const TIME = /^(วัน(จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)|เสาร์อาทิตย์|มะรืน|(อาทิตย์|เดือน|ปี)หน้า|วันนี้|พรุ่งนี้|เมื่อวาน|ตอนนี้|ตอนเช้า|ตอนบ่าย|ตอนเย็น|ตอนกลางคืน|เมื่อคืน|อาทิตย์ที่แล้ว|เมื่อเช้า)$/;

/** Do these tiles, in this order, say the sentence? Same words in the same order, or a time word moved to the other end. */
export function builds(want: string[], got: string[]): boolean {
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  if (same(want, got)) return true;
  const polite = /^(ครับ|ค่ะ|คะ)$/.test(want[want.length - 1]) ? 1 : 0;
  // the question word ไหม stays at the end: ว่างวันอังคารไหม as well as วันอังคารว่างไหม
  const asks = want[want.length - 1 - polite] === 'ไหม' ? [polite, polite + 1] : [polite];
  for (const n of asks) {
    const cut = want.length - n;
    const tail = want.slice(cut), body = want.slice(0, cut);
    // a time can be more than one tile: วัน + อังคาร
    for (let k = 1; k < body.length && k <= 3; k++) {
      if (TIME.test(body.slice(0, k).join('')) && same([...body.slice(k), ...body.slice(0, k), ...tail], got)) return true;
      if (TIME.test(body.slice(-k).join('')) && same([...body.slice(-k), ...body.slice(0, -k), ...tail], got)) return true;
    }
  }
  return false;
}

const STOP = new Set(['i', 'a', 'an', 'the', 'to', 'is', 'it', 'this', 'please', 'can', 'have', 'you', 'of', 'do', 'want', 'my', 'in', 'on', 'for', 'at', 'are', 'there', 'one', 'am', 'will', 'did', 'does', 'be']);
const gist = (en: string) => en.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter((w) => w && !STOP.has(w));
/** Two sentences whose meanings could both be right. */
export function alike(a: UseWord, b: UseWord): boolean {
  const x = a.example, y = b.example;
  if (!x || !y) return true;
  if (x.thai === y.thai || x.en === y.en) return true;
  const gx = gist(x.en), gy = gist(y.en);
  const shared = gx.filter((w) => gy.includes(w)).length;
  return shared > 0 && shared >= Math.min(gx.length, gy.length) * 0.99;
}

function wrong(w: UseWord, own: UseWord[], pool: UseWord[], n: number, rand: Rand): string[] {
  const out: UseWord[] = [];
  for (const o of [...shuffled(own, rand), ...shuffled(pool, rand)]) {
    if (out.length === n) break;
    if (o.id !== w.id && o.example && ![w, ...out].some((x) => x.id === o.id || alike(x, o) || sameMeaning(x, o))) out.push(o);
  }
  return out.map((o) => o.id);
}

/** Sentences in one go, and how many of them may lean on a word not met yet. */
export const USE_SET = 6;
export const USE_NEW = 3;

export function useRound(own: UseWord[], earlier: UseWord[], pool: UseWord[], k: { met: (id: string) => boolean; strength: (id: string) => number }, rand: Rand = Math.random): UseStep[] {
  const mine = shuffled(own.filter((w) => w.example), rand);
  const met = mine.filter((w) => k.met(w.id)).sort((a, b) => k.strength(a.id) - k.strength(b.id));
  const fresh = mine.filter((w) => !k.met(w.id)).slice(0, met.length >= USE_SET ? 0 : USE_NEW);
  const set = [...met.slice(0, USE_SET - fresh.length), ...fresh];
  if (!set.length) return [];
  // two from what came before: a topic is used together with the ones before it
  const old = shuffled(earlier.filter((w) => w.example && k.met(w.id) && !set.some((s) => s.id === w.id)), rand).slice(0, 2);
  const kinds = shuffled(['gist', 'fit', 'build'] as const, rand);
  let n = 0;
  const ask = (w: UseWord, want = kinds[n++ % 3]): UseStep => {
    const tiles = tilesOf(w.example!);
    if (want === 'build' && tiles && tiles.length >= 2 && tiles.length <= 6) {
      const keyed = tiles.map((t, key) => ({ key, ...t }));
      const have = new Set(tiles.map((t) => t.thai));
      const extra = shuffled(own.filter((o) => o.id !== w.id && o.example), rand).flatMap((o) => tilesOf(o.example!) ?? []).filter((t) => !have.has(t.thai) && !/^(ครับ|ค่ะ|คะ|ผม|ฉัน)$/.test(t.thai));
      const seen = new Set<string>();
      const lures = extra.filter((t) => !seen.has(t.thai) && !!seen.add(t.thai)).slice(0, tiles.length <= 2 ? 2 : 1).map((t, i) => ({ key: keyed.length + i, ...t }));
      return { t: 'q', q: { kind: 'build', id: w.id, answer: keyed.map((t) => t.key), tiles: shuffled([...keyed, ...lures], rand) } };
    }
    if (want === 'fit') return { t: 'q', q: { kind: 'fit', id: w.id, options: shuffled([w.id, ...wrong(w, own, pool, 2, rand)], rand) } };
    return { t: 'q', q: { kind: 'gist', id: w.id, options: shuffled([w.id, ...wrong(w, own, pool, 3, rand)], rand) } };
  };
  const out: UseStep[] = [];
  const order = shuffled(set, rand);
  for (let i = 0; i < order.length; i += 2) {
    const pair = order.slice(i, i + 2);
    for (const w of pair) if (!k.met(w.id)) out.push({ t: 'look', id: w.id });
    const o = old.shift();
    if (o) out.push(ask(o));
    for (const w of pair) out.push(ask(w));
  }
  // three of them again in another shape, the new ones first
  const again = [...order].sort((a, b) => Number(k.met(a.id)) - Number(k.met(b.id))).slice(0, 3);
  const used = new Map(out.flatMap((s) => (s.t === 'q' ? [[s.q.id, s.q.kind] as const] : [])));
  for (const w of again) out.push(ask(w, used.get(w.id) === 'build' ? 'gist' : 'build'));
  return out;
}
