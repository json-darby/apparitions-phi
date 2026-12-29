// The places you can get off at: who is there, what you talk about, and what they do with their hands while you do.
// Only data and rules in here, nothing drawn, so that a new place is a new row in the table and a test can read it.
//
// The talking itself is the course's: the same recorded conversations as the street (content/street-seed.ts), walked by
// the same runner (street/dialogue.ts). A row only says what is particular to standing in front of this person here.
import { exactOf } from '../content/spelling';
import type { StreetNode, StreetTaskBuilt } from '../content/street-seed';
import type { Act } from './people/acts';
import type { Wear } from './people/folk';

/** what happens as somebody says a line */
export interface Beat {
  /** what you have come for, in English: without it a reply would be a guess. Never what their line means */
  want: string;
  /** a gesture that starts with the line. give: they hold a glass out to you */
  act?: Act;
  /** what is in it */
  drink?: 'tea' | 'coffee';
  /** they are busy with something first: this many seconds before they say it */
  after?: number;
}
export interface Visit {
  who: string;
  /** conversations, in the order you meet them */
  tasks: string[];
  /** where they stand: metres out from the front of the building, and along the street from the door */
  spot: { out: number; along: number };
  /** where you stand: metres away, and how far round to one side, radians */
  view: { far: number; round: number };
  /** what they wear here, when it is not what their body was made in */
  wear?: Wear;
  beats: Record<string, Beat>;
  /** the last thing on the card at the end, for each conversation */
  got: Record<string, string>;
}

/** every place you can get off at, by the id of the place on the map */
export const VISITS: Record<string, Visit> = {
  coffee: {
    who: 'nok', tasks: ['food-water', 'cafe-chat'], spot: { out: 1.2, along: 0.8 }, view: { far: 1.35, round: -0.35 }, wear: { top: [0.026, 0.032, 0.072], apron: true },
    beats: {
      'food-water.order': { want: 'You want a coffee.', act: 'wai' },
      'food-water.ice': { want: 'You don’t want any ice in it.' },
      'food-water.pay': { want: 'It’s ready. Take it, and thank her.', act: 'give', drink: 'coffee', after: 0.9 },
      'cafe-chat.order': { want: 'You want an iced Thai tea, less sweet.', act: 'wai' },
      'cafe-chat.feel': { want: 'Here’s your tea. Answer her question.', act: 'give', drink: 'tea', after: 0.9 },
    },
    got: { 'food-water': 'One coffee, no ice.', 'cafe-chat': 'One iced Thai tea, less sweet.' },
  },
};

/** the conversation to have now: the first you haven't had, and after that they take turns */
export function nextTask(v: Visit, done: readonly string[], last?: string): string {
  const fresh = v.tasks.find((t) => !done.includes(t)); if (fresh) return fresh;
  return v.tasks[(v.tasks.indexOf(last ?? '') + 1) % v.tasks.length];
}

/** after this one: the next, once it went well. When they stopped listening, "Try again" is the very same conversation */
export const following = (v: Visit, done: readonly string[], task: string, went: string | undefined) => (went === 'done' ? nextTask(v, done, task) : task);

/** The course's exact spelling of a line, whichever spelling is on the screen: the shapes of a mouth are read off the letters, and the sounded-out ones say something else to it */
export const spoken = (roman: string) => { const whole = exactOf(roman); return whole !== roman ? whole : roman.split(' ').map(exactOf).join(' '); };

/** the words this line needs that you haven't met: everything they say, then what a right reply is made of */
export function newWords(node: StreetNode, met: (item: string) => boolean, skip: readonly string[]): string[] {
  const need = [...node.items, ...(node.heard ?? []), ...node.options.filter((o) => o.correct !== false).flatMap((o) => o.items)];
  return [...new Set(need)].filter((i) => !skip.includes(i) && !met(i));
}

/** the most replies any line of it offers: there is room for that many from the start, so nothing ever moves */
export const mostReplies = (t: StreetTaskBuilt) => Math.max(...Object.values(t.nodes).map((n) => n.options.length));

export interface Size { w: number; h: number; shape: 'tall' | 'wide' | 'roomy' }
/** Where their face goes on the screen, clear of the words: across and up, -1..1, and how many metres the picture is
 *  tall where they stand. Upright the words are below; sideways and on a big screen they are on the left. */
export function facing({ w, h, shape }: Size): { x: number; y: number; tall: number } {
  if (shape === 'tall') return { x: 0, y: 0.60, tall: Math.min(1.3, Math.max(1.02, 0.52 / (w / h))) };
  if (shape === 'wide') return { x: 0.46, y: 0.20, tall: 0.80 };
  return w > h ? { x: Math.min(0.42, 0.30 + (w / h - 1.2) * 0.2), y: 0.24, tall: 0.98 } : { x: 0, y: 0.52, tall: 1.15 };
}
