// The fundamentals: counting, money, the time and the days. They are tools, not places, so they are measured by reach (how
// far can you count?) and shown apart from the trail. Always open; nothing waits for them.

import type { Store } from '../db/store';
import type { Engine } from '../engine/engine';
import { RULES } from './types';

export interface Rung {
  /** on the ladder */
  label: string;
  /** what you can do once it is lit, after "You can" */
  can: string;
  refs: string[];
}
export interface Fundamental {
  topic: string;
  title: string;
  /** what it is for, in every place */
  use: string;
  rungs: Rung[];
}

const items = (s: string) => s.split(' ').map((x) => `item:${x}`);

export const FUNDAMENTALS: Fundamental[] = [
  {
    topic: 'numbers.count', title: 'Count', use: 'Rooms, floors, phone numbers, how many.',
    rungs: [
      { label: '5', can: 'count to 5', refs: items('n1 n2 n3 n4 n5') },
      { label: '10', can: 'count to 10', refs: items('n6 n7 n8 n9 n10') },
      { label: '99', can: 'count to 99', refs: items('n11 n15 n20 n21 n30 n40 n50 n80 the-pattern-for-12-to-99') },
      { label: '100', can: 'count to 100', refs: items('n100') },
    ],
  },
  {
    topic: 'numbers.prices', title: 'Money', use: 'Every price, fare and bill.',
    rungs: [
      { label: '฿1–99', can: 'follow small prices', refs: items('baht n10 n20 the-pattern-for-12-to-99') },
      { label: '฿100s', can: 'follow prices in the hundreds', refs: items('n100 the-pattern-for-prices n200 n500') },
      { label: '฿1,000s', can: 'follow prices in the thousands', refs: items('n1000 n2000 n5000 n10000') },
      { label: 'Cash', can: 'talk about notes and coins', refs: items('banknote coin') },
    ],
  },
  {
    topic: 'numbers.clock', title: 'Time', use: 'Opening hours, pick-ups, meeting someone.',
    rungs: [
      { label: 'Day', can: 'name the parts of the day', refs: items('morning afternoon evening night') },
      { label: 'Ask', can: 'ask what time it is', refs: items('what-time now') },
      { label: 'Hours', can: 'tell the time hour by hour', refs: items('clock-word-for-morning-hours clock-word-for-afternoon-hours clock-word-for-evening-hours clock-word-for-1-to-5-a-m') },
      { label: 'Half past', can: 'tell the time to the half hour', refs: items('half hour') },
      { label: 'Any time', can: 'tell any time, to the minute', refs: items('minute') },
    ],
  },
  {
    topic: 'numbers.days', title: 'Days', use: 'Bookings, plans, when things are shut.',
    rungs: [
      { label: 'Today', can: 'say yesterday, today and tomorrow', refs: items('yesterday today tomorrow') },
      { label: 'Days', can: 'name the days of the week', refs: items('monday tuesday wednesday thursday friday saturday sunday weekend which-day') },
      { label: 'Weeks', can: 'talk in weeks and months', refs: items('week month every-day next-week next-month day-after-tomorrow') },
      { label: 'Dates', can: 'give a date', refs: items('date-of-month year birthday january february march april may june july august september october november december') },
      { label: 'Holidays', can: 'ask about holidays', refs: items('public-holiday new-year') },
    ],
  },
];

export const fundamentalOf = (topic: string) => FUNDAMENTALS.find((f) => f.topic === topic);

/** Rungs lit in a row from the bottom: a gap is where the ladder stops. */
export function reachOf(f: Fundamental, known: (ref: string) => boolean): number {
  let n = 0;
  while (n < f.rungs.length && f.rungs[n].refs.every(known)) n++;
  return n;
}

/** Known here means heard and answered right, and still remembered today: meeting a word is not enough. */
export function knownNow(store: Store, engine: Engine): (ref: string) => boolean {
  return (ref) => store.cardsForRef(ref).some((c) => c.skill === 'hear' && !!(JSON.parse(c.state) as { reps?: number }).reps && engine.recallChance(c) >= RULES.FADING_BELOW);
}
