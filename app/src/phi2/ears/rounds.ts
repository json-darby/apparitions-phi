// By ear: short listening games with a random mix every time, for any topic. Pure logic: which words, which kind of
// round, which wrong answers. A word never met gets a first look before it is ever asked.

export interface Word {
  id: string;
  thai: string;
  roman: string;
  en: string;
}
export type EarQ =
  /** what does it mean? */
  | { kind: 'mean'; id: string; options: string[] }
  /** which one did you hear? near-sounding words, script and romanisation */
  | { kind: 'which'; id: string; options: string[] }
  /** type the number */
  | { kind: 'number'; id: string; value: number }
  /** hear a whole price, type it; id is the number word it leans on */
  | { kind: 'price'; id: string; baht: number }
  /** three in a row: tap them in the order you heard them */
  | { kind: 'order'; ids: string[]; options: string[] };
export type EarStep = { t: 'look'; id: string } | { t: 'q'; q: EarQ; retry?: boolean };

export interface Memory {
  met: (id: string) => boolean;
  strength: (id: string) => number;
}
type Rand = () => number;

export function shuffled<T>(xs: readonly T[], rand: Rand): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** The number a word stands for, up to four digits ("45 (forty-five)", "1,000"), or null. */
export function numberOf(w: Word): number | null {
  const m = /^([\d,]+)(?: \(| baht|$)/.exec(w.en);
  const n = m ? Number(m[1].replace(/,/g, '')) : NaN;
  return Number.isFinite(n) && n <= 9999 && n > 0 ? n : null;
}

const bare = new Map<string, string>();
/** The sounds without their tone marks, worked out once per word. */
const plain = (s: string) => {
  let p = bare.get(s);
  if (p === undefined) bare.set(s, (p = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()));
  return p;
};
const parts = (en: string) => en.toLowerCase().replace(/\(.*?\)/g, '').split(/[,/;]/).map((x) => x.trim().replace(/^(to|the|a|an) /, '')).filter(Boolean);
/** Meanings that could both be right for one sound. */
export function sameMeaning(a: Word, b: Word): boolean {
  const pa = parts(a.en), pb = parts(b.en);
  return pa.some((x) => pb.some((y) => x === y || (x.length > 3 && y.includes(x)) || (y.length > 3 && x.includes(y))));
}
function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
}
/** How alike two words sound: sounds first, then tones, so the closest are the same syllables in another tone. */
export const unlike = (a: Word, b: Word) => distance(plain(a.roman), plain(b.roman)) / Math.max(1, Math.max(a.roman.length, b.roman.length)) + (a.roman === b.roman ? 0 : 0.01);

/** Three wrong answers for a word, from its own topic first, then the wider pool. */
export function wrongMeanings(w: Word, own: Word[], pool: Word[], rand: Rand): string[] {
  const out: Word[] = [];
  for (const o of [...shuffled(own, rand), ...shuffled(pool, rand)]) {
    if (out.length === 3) break;
    if (o.id !== w.id && o.thai !== w.thai && ![w, ...out].some((x) => x.id === o.id || sameMeaning(x, o))) out.push(o);
  }
  return out.map((o) => o.id);
}
function nearSounds(w: Word, all: Word[], rand: Rand): string[] {
  const ranked = all
    .filter((o) => o.id !== w.id && o.roman !== w.roman && o.thai !== w.thai)
    .map((o) => ({ o, d: unlike(o, w) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 7)
    .map((x) => x.o);
  // the same sounds in another tone come first: that is the ear being trained
  const twins = ranked.filter((o) => plain(o.roman) === plain(w.roman));
  const out: Word[] = [];
  for (const o of [...shuffled(twins, rand), ...ranked.filter((o) => !twins.includes(o)).slice(0, twins.length ? 0 : 1), ...shuffled(ranked.filter((o) => !twins.includes(o)), rand)]) if (out.length < 3 && !out.some((x) => x.id === o.id || x.roman === o.roman)) out.push(o);
  return out.map((o) => o.id);
}

/** Words in one go, and the most of them that may be new. */
export const SET = 7;
export const NEW = 4;

export function earRound(own: Word[], pool: Word[], k: Memory, rand: Rand = Math.random, maxNew = NEW, prices: { id: string; baht: number }[] = []): EarStep[] {
  const byId = new Map([...pool, ...own].map((w) => [w.id, w]));
  const mixed = shuffled(own, rand);
  const fresh = mixed.filter((w) => !k.met(w.id)).slice(0, maxNew);
  const old = mixed.filter((w) => k.met(w.id)).sort((a, b) => k.strength(a.id) - k.strength(b.id)).slice(0, SET - fresh.length);
  const set = shuffled([...fresh, ...old], rand);
  if (!set.length) return [];
  const all = [...byId.values()];
  let last = '';
  const ask = (w: Word): EarStep => {
    const n = numberOf(w);
    const kinds = n != null ? ['number', 'number', 'which'] : ['mean', 'which'];
    let kind = kinds[Math.floor(rand() * kinds.length)];
    // a change every time where there is a choice
    if (kind === last && kinds.some((x) => x !== last)) kind = kinds.find((x) => x !== last)!;
    last = kind;
    if (kind === 'number') return { t: 'q', q: { kind: 'number', id: w.id, value: n! } };
    if (kind === 'which') return { t: 'q', q: { kind: 'which', id: w.id, options: shuffled([w.id, ...nearSounds(w, all, rand)], rand) } };
    return { t: 'q', q: { kind: 'mean', id: w.id, options: shuffled([w.id, ...wrongMeanings(w, own, pool, rand)], rand) } };
  };
  const out: EarStep[] = [];
  // two at a time: first looks, then those two asked, never straight after their own look
  for (let i = 0; i < set.length; i += 2) {
    const pair = set.slice(i, i + 2);
    const looks = pair.filter((w) => !k.met(w.id));
    for (const w of looks) out.push({ t: 'look', id: w.id });
    const asks = looks.length === 1 && pair.length === 2 ? pair.filter((w) => k.met(w.id)).concat(looks) : pair;
    if (looks.length && pair.length === 1 && i > 0) out.push(ask(set[Math.floor(rand() * i)]));
    for (const w of asks) out.push(ask(w));
  }
  // three in a row: twice, from different-meaning words of this go
  const triple = (): EarStep | null => {
    const picked: Word[] = [];
    for (const w of shuffled(set, rand)) if (picked.length < 4 && !picked.some((p) => sameMeaning(p, w))) picked.push(w);
    if (picked.length < 3) return null;
    const ids = picked.slice(0, 3).map((w) => w.id);
    return { t: 'q', q: { kind: 'order', ids, options: shuffled(picked.map((w) => w.id), rand) } };
  };
  const again = [...set].sort((a, b) => Number(k.met(a.id)) - Number(k.met(b.id))).slice(0, 4);
  const heard = shuffled(prices, rand).slice(0, 4).map((p): EarStep => ({ t: 'q', q: { kind: 'price', ...p } }));
  const tail: (EarStep | null)[] = [triple(), ...shuffled(again, rand).map(ask), ...heard, triple()];
  return [...out, ...tail.filter((x): x is EarStep => !!x)];
}
