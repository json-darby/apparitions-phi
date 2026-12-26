// The polite ending, where the recording leaves it out. Words the voices say with ครับ / ค่ะ carry `polite` in the course and
// go through sayForm. The phrases below are recorded bare, but you would say them to somebody: they show the ending in
// brackets, so nobody goes without it and nobody waits to hear it.
import { sp } from './spelling';
import type { Identity } from './repo';

/** Phrases recorded without an ending that a learner says to a person (not signs, names of things or grammar words). */
export const SAY_TO: ReadonlySet<string> = new Set(`eat-here little-spicy another-plate-of-rice i-dont-think-so call-an-ambulance no-bag scan-to-pay pay-by-card softer harder just-right
  ready-when pick-up-laundry shorter-than-this not-too-short which-day how-many-days where-staying bag-missing get-off-here get-on-where two-people not-leaving-passport fill-the-tank flat-tyre
  broken-down return-the-bike drive-slowly may-i-go-in photos-okay im-off-then hang-on wait-a-moment and-you thatll-do didnt-order-this not-pork-chicken gone-cold not-cooked too-salty hair-in-it
  not-here-yet waited-long can-you-change-it make-it-again bill-is-wrong last-price another-colour send-someone-up it-cant-be-helped`.trim().split(/\s+/));

const ENDED = /(ครับ|ค่ะ|คะ|ค่า|ปะ)\s*$/;
const ASKS = /(ไหม|ล่ะ|หรือ|หรือยัง|รึยัง|เหรอ|นะ)\s*$|(?<!ไม่มี)(อะไร|ใคร)|ไหน|เท่าไหร่|เมื่อไหร่|ทำไม|ยังไง|กี่/;

/** The ending to add when you say this to somebody, or null when it has one already. A woman asks with คะ, and says คะ after นะ. */
export function endingToAdd(thai: string, identity: Identity): { thai: string; roman: string } | null {
  if (ENDED.test(thai)) return null;
  if (identity === 'm') return { thai: 'ครับ', roman: sp('kráp') };
  return ASKS.test(thai) ? { thai: 'คะ', roman: sp('ká') } : { thai: 'ค่ะ', roman: sp('kâ') };
}
