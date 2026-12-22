// The Time games: which questions come up. Pure logic, no React and no sound.

import { shuffled } from '../ears/rounds';
import { BLOCKS, VOICED, VOICED_HALVES, blockOf, sayTime, type VoicedHour } from './hours';

type Rand = () => number;
const pick = <T,>(xs: readonly T[], rand: Rand) => xs[Math.floor(rand() * xs.length)];

/** Hours a learner would really confuse with this one: the same number in another stretch first, then its neighbours. */
export function nearHours(h: number, rand: Rand, n = 3): number[] {
  const num = h % 12;
  const twins = [(h + 12) % 24, (h + 6) % 24, (h + 18) % 24];
  const next = [h + 1, h - 1].map((x) => (x + 24) % 24);
  const all = [...new Set([...shuffled(twins, rand).slice(0, 2), ...shuffled(next, rand), ...twins])].filter((x) => x !== h && !(num === 0 && x === h));
  return all.slice(0, n);
}

export type HearQ =
  /** hear a time, turn the dial to it */
  | { kind: 'set'; v: VoicedHour }
  /** hear a time, pick the clock */
  | { kind: 'clock'; v: VoicedHour; options: [h: number, m: number][] };
export interface HearStep { q: HearQ; retry?: boolean }

/** Clocks to choose between. A half past always sits beside its own hour, so the krʉ̂ng has to be heard. */
function clocks(v: VoicedHour, rand: Rand): [number, number][] {
  const m = v.m ?? 0;
  const near = nearHours(v.h, rand).map((h): [number, number] => [h, m]);
  return shuffled([[v.h, m], ...(m ? [[v.h, 0] as [number, number], ...near.slice(0, 2)] : near)], rand);
}
/** Eight hours, one from every stretch of the day and one more, then two half pasts once those are met. */
export function hearRound(rand: Rand = Math.random, halves = true): HearStep[] {
  const each = BLOCKS.map((b) => pick(VOICED.filter((v) => blockOf(v.h) === b), rand));
  const hours = shuffled([...each, pick(VOICED.filter((v) => !each.includes(v)), rand)], rand);
  // the easier kind opens; both kinds then take turns
  return [...hours, ...(halves ? shuffled(VOICED_HALVES, rand).slice(0, 2) : [])]
    .map((v, i): HearStep => ({ q: i % 2 ? { kind: 'set', v } : { kind: 'clock', v, options: clocks(v, rand) } }));
}

export interface SayTimeCue { h: number; m: number; scene: string }
const SCENES: Record<string, string[]> = {
  small: ['The bar is closing.', 'Your taxi to the airport.'],
  morning: ['Breakfast starts.', 'The boat leaves.', 'You want a wake-up call.'],
  noon: ['Check-out.'],
  afternoon: ['Check-in opens.', 'The ferry back.'],
  evening: ['The market opens.', 'The heat has gone.'],
  night: ['Dinner is booked.', 'The night train.', 'The band starts.'],
  midnight: ['New Year.'],
};
/** A minute the pattern has to work out: anything but the hour and half past. */
export const anyMinute = (rand: Rand = Math.random) => { const m = 1 + Math.floor(rand() * 58); return m >= 30 ? m + 1 : m; };

/** Eight times to say: five whole hours from different stretches, one half past, and two to any minute at all. */
export function sayCues(rand: Rand = Math.random): SayTimeCue[] {
  const one = BLOCKS.map((b) => ({ h: pick(b.hours, rand), m: 0 }));
  const five = shuffled(one, rand).slice(0, 5);
  const free = shuffled(BLOCKS.filter((b) => b.hours.length > 1).flatMap((b) => b.hours).filter((h) => !five.some((x) => x.h === h)), rand);
  const finer = [{ h: free[0], m: 30 }, { h: free[1], m: anyMinute(rand) }, { h: free[2], m: anyMinute(rand) }];
  // hours warm up first; the finer times follow
  return [...five, ...finer].map((x) => ({ ...x, scene: pick(SCENES[blockOf(x.h).id], rand) }));
}

export interface Plan {
  /** what the ticket or the message is about, in English */
  what: string;
  h: number;
  m: number;
  /** now, for the early-or-late question */
  now: { h: number; m: number };
  late: boolean;
}
const WHAT: { what: string; from: number; to: number }[] = [
  { what: 'The boat to the island', from: 7, to: 15 },
  { what: 'Hotel check-out', from: 9, to: 12 },
  { what: 'The night train', from: 19, to: 23 },
  { what: 'Dinner with Nok', from: 18, to: 21 },
  { what: 'Drinks with Bank', from: 17, to: 20 },
  { what: 'Your massage', from: 13, to: 17 },
  { what: 'The airport van', from: 1, to: 6 },
  { what: 'The bus to the temple', from: 8, to: 14 },
];
/** Five plans for a day: read the time, set the clock, then say whether you are early or late. */
export function plans(rand: Rand = Math.random, n = 5): Plan[] {
  const lates = shuffled([true, true, false, false, rand() < 0.5], rand);
  return shuffled(WHAT, rand).slice(0, n).map((w, i) => {
    const h = w.from + Math.floor(rand() * (w.to - w.from + 1));
    // whole hours to begin with, then half past, then any five minutes (the dial turns in fives)
    const m = i < 2 ? 0 : i < 4 ? 30 : 5 * pick([1, 2, 3, 4, 5, 7, 8, 9, 10, 11], rand);
    const late = lates[i];
    const off = pick([20, 30, 60], rand) * (late ? 1 : -1);
    const t = (h * 60 + m + off + 1440) % 1440;
    return { what: w.what, h, m, late, now: { h: Math.floor(t / 60), m: t % 60 } };
  }).sort((a, b) => (a.m === 0 ? 0 : a.m === 30 ? 1 : 2) - (b.m === 0 ? 0 : b.m === 30 ? 1 : 2));
}

/** Everything a plan shows is a legal time. */
export const planText = (p: Plan) => sayTime(p.h, p.m);
