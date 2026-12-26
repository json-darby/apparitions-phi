// How the tone check speaks. It only gives a verdict when it had a recording of the very same words to
// compare with; anything else is a rough guess, is called one, and never counts.

import type { Verdict } from './sameWord';

/** What the check says. It says "not sure" rather than guess. */
export const VERDICT: Record<Verdict, { say: string; hint: string; colour: string }> = {
  right: { say: 'Tones right', hint: 'Your voice moved the way the Thai voices move.', colour: 'var(--good)' },
  unsure: { say: 'Not sure', hint: 'Too close to call. Say it once more.', colour: 'var(--fg)' },
  off: { say: 'Tones off', hint: 'See where the blue line leaves the soft band, hear it, and try again.', colour: 'var(--amber)' },
};

