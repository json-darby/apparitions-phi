// How much?, the game: what each round asks. Pure logic, no React and no sound. Every price here is one with a real
// recording (never numbers stitched together); rounds.test.ts checks each clip against the course.

import { sp } from '../../content/spelling';
import type { VoiceId } from '../../content/types';

export const TOPIC = 'buy.how-much';

export const FRUIT = ['mango', 'banana', 'coconut', 'watermelon', 'orange'] as const;
export type Fruit = (typeof FRUIT)[number];

export interface Price {
  baht: number;
  /** the recorded line, or null to find the clip by its words */
  line: string | null;
  thai: string;
  roman: string;
  /** Lek's own voice, or a course voice standing in for another seller */
  lek: boolean;
  /** the number word this answer tests */
  ref: string;
}

const TENS = 'item:the-pattern-for-12-to-99';
const HUNDREDS = 'item:the-pattern-for-prices';
export const PRICES: Price[] = [
  { baht: 10, line: 'example.n10', thai: 'สิบบาท', roman: sp('sìp bàat'), lek: false, ref: 'item:n10' },
  { baht: 13, line: 'market-sweet.buy.1', thai: 'สิบสามบาทครับ', roman: sp('sìp-sǎam bàat kráp'), lek: false, ref: TENS },
  { baht: 15, line: 'd2d-food.pay.1', thai: 'สิบห้าบาทครับ', roman: sp('sìp-hâa bàat kráp'), lek: false, ref: TENS },
  { baht: 20, line: null, thai: 'ยี่สิบบาท', roman: sp('yîi-sìp bàat'), lek: false, ref: 'item:n20' },
  { baht: 30, line: 'market-sweet.buy', thai: 'สามสิบบาทครับ', roman: sp('sǎam-sìp bàat kráp'), lek: true, ref: 'item:n30' },
  { baht: 40, line: 'market-mango.buy', thai: 'สี่สิบบาทครับ', roman: sp('sìi-sìp bàat kráp'), lek: true, ref: TENS },
  { baht: 45, line: 'market-mango.haggle', thai: 'สี่สิบห้าบาทครับ', roman: sp('sìi-sìp-hâa bàat kráp'), lek: true, ref: TENS },
  { baht: 60, line: 'market-count.pay', thai: 'หกสิบบาทครับ', roman: sp('hòk-sìp bàat kráp'), lek: true, ref: TENS },
  { baht: 80, line: 'd2d-market.deal', thai: 'แปดสิบบาทครับ', roman: sp('bpɛ̀ɛt-sìp bàat kráp'), lek: true, ref: TENS },
  { baht: 100, line: 'd2d-market.price', thai: 'หนึ่งร้อยบาทครับ', roman: sp('nʉ̀ng-rɔ́ɔi bàat kráp'), lek: true, ref: 'item:n100' },
  { baht: 25, line: 'price.25', thai: 'ยี่สิบห้าบาท', roman: sp('yîi-sìp-hâa bàat'), lek: false, ref: TENS },
  { baht: 35, line: 'price.35', thai: 'สามสิบห้าบาท', roman: sp('sǎam-sìp-hâa bàat'), lek: false, ref: TENS },
  { baht: 50, line: 'price.50', thai: 'ห้าสิบบาท', roman: sp('hâa-sìp bàat'), lek: false, ref: 'item:n50' },
  { baht: 120, line: 'price.120', thai: 'ร้อยยี่สิบบาท', roman: sp('rɔ́ɔi-yîi-sìp bàat'), lek: false, ref: HUNDREDS },
  { baht: 180, line: 'price.180', thai: 'ร้อยแปดสิบบาท', roman: sp('rɔ́ɔi-bpɛ̀ɛt-sìp bàat'), lek: false, ref: HUNDREDS },
  { baht: 299, line: 'price.299', thai: 'สองร้อยเก้าสิบเก้าบาท', roman: sp('sɔ̌ɔng-rɔ́ɔi-gâao-sìp-gâao bàat'), lek: false, ref: HUNDREDS },
  { baht: 500, line: 'price.500', thai: 'ห้าร้อยบาท', roman: sp('hâa-rɔ́ɔi bàat'), lek: false, ref: 'item:n500' },
  { baht: 800, line: 'price.800', thai: 'แปดร้อยบาท', roman: sp('bpɛ̀ɛt-rɔ́ɔi bàat'), lek: false, ref: HUNDREDS },
  { baht: 1500, line: 'price.1500', thai: 'พันห้าร้อยบาท', roman: sp('pan-hâa-rɔ́ɔi bàat'), lek: false, ref: 'item:n1000' },
  { baht: 2500, line: 'price.2500', thai: 'สองพันห้าร้อยบาท', roman: sp('sɔ̌ɔng-pan-hâa-rɔ́ɔi bàat'), lek: false, ref: 'item:n2000' },
];
/** The prices to ask: up to 100 from the start; the hundreds and thousands once the Money ladder has taught them. */
export const pricesFor = (met: (id: string) => boolean) => PRICES.filter((p) => p.baht <= 100 || (met('the-pattern-for-prices') && met(p.ref.slice(5)) && (p.baht < 1000 || met('n1000'))));
export const priceOf = (baht: number): Price => {
  const p = PRICES.find((x) => x.baht === baht);
  if (!p) throw new Error(`no recording for ${baht} baht`);
  return p;
};
export const pricePlay = (p: Price) => ({
  ref: p.line ? `line:${p.line}` : undefined, thai: p.thai, roman: p.roman,
  voice: 'm1' as VoiceId, castVoice: p.lek ? 'lek' : undefined, speaker: p.lek ? 'Lek' : 'Another seller',
});

/** Lek naming two of his fruits: the one recorded line of its kind. */
export const TWO = {
  line: 'market-sweet.ask', thai: 'สวัสดี มีมะม่วงกับแตงโมครับ', roman: sp('sà-wàt-dii mii má-mûang gàp dtɛɛng-moo kráp'),
  en: 'Hello, I have mangoes and watermelon.', fruit: ['mango', 'watermelon'] as Fruit[],
};

/** Words whose meaning is picked from four. */
export const WORDS = [
  'how-much', 'how-much-this', 'expensive', 'cheap', 'ill-take-it', 'i-dont-want-it', 'just-looking',
  'cash', 'card', 'this', 'that', 'pay', 'buy', 'look', 'take', 'have-or-there-is', 'market',
];
/** Meanings too close to offer side by side. */
const CLOSE: string[][] = [['take', 'ill-take-it', 'buy'], ['look', 'just-looking'], ['how-much', 'how-much-this']];
const tooClose = (a: string, b: string) => CLOSE.some((s) => s.includes(a) && s.includes(b));

type Rand = () => number;
export function shuffled<T>(xs: readonly T[], rand: Rand = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function meaningOptions(id: string, rand: Rand = Math.random): string[] {
  const out = [id];
  for (const w of shuffled(WORDS, rand)) {
    if (out.length === 4) break;
    if (!out.some((o) => o === w || tooClose(o, w))) out.push(w);
  }
  return shuffled(out, rand);
}

// ---------- Hear ----------

export type HearQ =
  | { kind: 'fruit'; id: Fruit }
  | { kind: 'price'; price: Price }
  | { kind: 'mean'; id: string; options: string[] }
  | { kind: 'two' };
export type HearStep = { t: 'look'; id: string } | { t: 'q'; q: HearQ; retry?: boolean };

export interface Known {
  /** in the memory engine already */
  met: (id: string) => boolean;
  /** 0..1 */
  strength: (id: string) => number;
}

/** Met words weakest first, then new ones, so a second go always brings something else. */
function choose(ids: readonly string[], n: number, maxNew: number, k: Known, rand: Rand): string[] {
  const mixed = shuffled(ids, rand);
  const fresh = mixed.filter((i) => !k.met(i));
  const old = mixed.filter((i) => k.met(i)).sort((a, b) => k.strength(a) - k.strength(b));
  const news = fresh.slice(0, maxNew);
  const out = [...news, ...old.slice(0, n - news.length)];
  return shuffled(out, rand);
}

/**
 * One go at Hear: three fruit, four words and four prices, then the four newest or weakest again. A word not met yet
 * gets a first look before it is ever asked, never straight before its own question.
 */
export function hearRound(k: Known, rand: Rand = Math.random): HearStep[] {
  const fruit = choose(FRUIT, 3, 3, k, rand);
  const words = choose(WORDS, 4, 3, k, rand);
  const prices = shuffled(pricesFor(k.met), rand).slice(0, 4);
  const ask = (id: string): HearStep => ({
    t: 'q', q: (FRUIT as readonly string[]).includes(id) ? { kind: 'fruit', id: id as Fruit } : { kind: 'mean', id, options: meaningOptions(id, rand) },
  });
  const all = [...fruit, ...words];
  const mixed: string[] = [];
  const f = [...fruit], w = [...words];
  while (f.length || w.length) { if (w.length) mixed.push(w.shift()!); if (f.length) mixed.push(f.shift()!); }
  const out: HearStep[] = [];
  for (let i = 0; i < mixed.length; i += 2) {
    const pair = mixed.slice(i, i + 2);
    for (const id of pair) if (!k.met(id)) out.push({ t: 'look', id });
    const p = prices.shift();
    if (p) out.push({ t: 'q', q: { kind: 'price', price: p } });
    for (const id of pair) out.push(ask(id));
  }
  for (const p of prices) out.push({ t: 'q', q: { kind: 'price', price: p } });
  const seen = (id: string) => all.includes(id) || k.met(id);
  const again = [...all].sort((a, b) => Number(k.met(a)) - Number(k.met(b)) || k.strength(a) - k.strength(b)).slice(0, 4);
  const last = shuffled(again, rand).map(ask);
  // the last question asked never opens the second pass
  const tail = out[out.length - 1];
  if (tail?.t === 'q' && last[0].t === 'q' && 'id' in tail.q && 'id' in last[0].q && tail.q.id === last[0].q.id) last.push(last.shift()!);
  if (TWO.fruit.every(seen)) last.push({ t: 'q', q: { kind: 'two' } });
  return [...out, ...last];
}

// ---------- Say ----------

export interface SayCue {
  /** what is happening, and what to say, in English */
  scene: string;
  cue: string;
  /** the word the answer is scheduled under */
  item: string;
  /** a whole recorded line, by its male and female words; absent = the item itself in the learner's form */
  line?: { m: [string, string]; f: [string, string] };
}
export const SAY: SayCue[] = [
  { scene: 'Lek nods at his mangoes.', cue: 'Ask how much the mangoes are.', item: 'how-much', line: { m: ['มะม่วงเท่าไหร่ครับ', sp('má-mûang tâo-rài kráp')], f: ['มะม่วงเท่าไหร่คะ', sp('má-mûang tâo-rài ká')] } },
  { scene: 'You point at something you can’t name.', cue: 'Ask how much this is.', item: 'how-much-this' },
  { scene: 'He wants 100 baht for one orange.', cue: 'Tell him it’s expensive.', item: 'expensive' },
  { scene: 'The price is good.', cue: 'Say you’ll take it.', item: 'ill-take-it' },
  { scene: 'He holds up a coconut. You have one.', cue: 'Say you don’t want it.', item: 'i-dont-want-it' },
  { scene: 'You have only stopped to browse.', cue: 'Say you’re just looking.', item: 'just-looking' },
  { scene: 'He asks what you’d like.', cue: 'Say you want bananas.', item: 'banana', line: { m: ['เอากล้วย', sp('ao glûai')], f: ['เอากล้วย', sp('ao glûai')] } },
  { scene: 'His card machine is broken.', cue: 'Say you’ll pay cash.', item: 'cash', line: { m: ['จ่ายเงินสด', sp('jàai ngən-sòt')], f: ['จ่ายเงินสด', sp('jàai ngən-sòt')] } },
];

// ---------- Use ----------

export interface Errand {
  fruit: Fruit;
  /** how it opens: you point and ask, he offers something else first, or you ask by name */
  open: 'this' | 'offer' | 'name';
  price: Price;
  /** the most you can spend */
  budget: number;
  /** his second price, when the first is over the budget */
  drop?: Price;
}

export function errands(rand: Rand = Math.random): Errand[] {
  const others = shuffled(FRUIT.filter((f) => f !== 'mango'), rand);
  const fair = shuffled([30, 40, 45], rand);
  const dear = shuffled([[60, 50, 40], [100, 90, 80]], rand);
  return [
    { fruit: others[0], open: 'this', price: priceOf(fair[0]), budget: 50 },
    { fruit: others[1], open: 'offer', price: priceOf(dear[0][0]), budget: dear[0][1], drop: priceOf(dear[0][2]) },
    { fruit: 'mango', open: 'name', price: priceOf(fair[1]), budget: 50 },
    { fruit: others[2], open: 'this', price: priceOf(dear[1][0]), budget: dear[1][1], drop: priceOf(dear[1][2]) },
  ];
}

/** Notes and coins in your pocket. */
export const MONEY = [100, 50, 20, 10, 5] as const;
export const canPay = (baht: number) => baht > 0 && baht % 5 === 0;
