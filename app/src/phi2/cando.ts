// What each lesson is for, in one line: it finishes "You will be able to …" before the lesson and "You can …" after it.
// Written from the lesson's own words and conversations; the tools (counting, money, time, days) say theirs in fundamentals.ts.

import { MEET_SET, type StepName } from './session';

export const CAN_DO: Record<string, string> = {
  'sounds.tones': 'hear when a change of tone makes a different word',
  'sounds.polite': 'say hello, thank you and sorry, and ask someone to slow down',
  'sounds.questions': 'ask what, where, who and why, and answer yes or no',
  'sounds.tone-pairs': 'tell apart words that sound the same but for their tone',
  'sounds.softeners': 'sound warmer, with the small words Thai people add at the end',
  'sounds.natural': 'be more formal when it matters, and manage a phone call',
  'numbers.when': 'make a plan, say when you are free and change your mind politely',
  'numbers.past-future': 'say what you have done, what you have not, and what comes next',
  'stay.airport': 'get a SIM, find the toilets and meet your car',
  'stay.check-in': 'check in, get the wifi password and ask about breakfast',
  'stay.problems': 'say what is broken, change rooms and report something lost',
  'stay.tips': 'know the words on common signs, from way in to no entry',
  'stay.longer': 'change money, use a cash machine and ask about the fee',
  'eat.point-order': 'order a drink and something to eat, and ask for the bill',
  'eat.your-way': 'say how spicy, how sweet and what to leave out',
  'eat.seven-eleven': 'pay, turn down a bag and have something heated up',
  'eat.allergies': 'say what you are allergic to, and send back a wrong order',
  'eat.bar': 'order a round and talk about the music',
  'eat.food-talk': 'say what you like, and ask what they recommend',
  'eat.friends': 'get a table for everyone, share dishes and settle the bill',
  'move.taxi': 'tell a driver where to go and where to stop',
  'move.meter-grab': 'give directions on the way, and ask how long it takes',
  'move.directions': 'ask where something is, and follow the answer',
  'move.fares': 'agree a fare, and get off where you want to',
  'move.travel': 'book a boat or a train, and hire a scooter',
  'move.day-trips': 'plan a day out, and cope with a delayed flight',
  'buy.how-much': 'ask the price, and say yes, no or just looking',
  'buy.how-many': 'ask for exactly as many as you want',
  'buy.pharmacy': 'say what hurts, and follow when to take the medicine',
  'buy.bargain': 'ask for a better price, and get one',
  'buy.symptoms': 'tell a doctor what is wrong, and call for help',
  'buy.clothes': 'ask for another size or colour, and try things on',
  'buy.cannabis': 'ask what is allowed, and say no',
  'buy.services': 'book a massage, a haircut or your laundry, just as you want it',
  'people.name': 'say who you are, where you are from and what you do',
  'people.small-talk': 'ask how someone is, chat about the weather and say goodbye',
  'people.family': 'talk about your family, and ask about theirs',
  'people.compliments': 'pay someone a small, kind compliment',
  'people.temples': 'visit a temple politely, and ask before you take a photo',
  'people.opinions': 'say what you think and how you feel, and joke a little',
  'people.dating': 'ask someone out, say what you are happy with, and take a no well',
};

/** The parts of a lesson, by the names the practice screens use, said a little more plainly. */
export const PART: Record<StepName, { title: string; note: string; minutes: number }> = {
  meet: { title: 'Meet the words', note: 'See and hear each new word', minutes: 4 },
  hear: { title: 'Hear them', note: 'Short listening games', minutes: 3 },
  say: { title: 'Say them', note: 'A situation, and you speak', minutes: 3 },
  use: { title: 'Use them', note: 'Catch, find and build whole sentences', minutes: 4 },
  scene: { title: 'Talk to someone', note: 'A real exchange on the street', minutes: 3 },
};

/** Lessons with their own games say what those are. */
export const OWN_NOTE: Record<string, Partial<Record<StepName, string>>> = {
  'buy.how-much': { hear: 'Lek’s stall by ear: the fruit, the prices, the words', say: 'He looks at you. What do you say?', use: 'Go shopping: ask, decide, pay the right money', scene: 'Buy mangoes from Lek, start to finish' },
  'numbers.clock': { meet: 'Round the day, one hour at a time', hear: 'Hear a time, find it on the dial', say: 'You see the clock. Say it', use: 'A day of plans: set the time, then make it or miss it', scene: 'Book Ton’s taxi for tomorrow' },
};

/** About how long a part takes, in minutes. Meeting words comes in sets, so a short lesson is a shorter part. */
export function minutesOf(step: StepName, words: number): number {
  return step === 'meet' ? Math.max(2, Math.round((Math.min(words, MEET_SET) / MEET_SET) * PART.meet.minutes)) : PART[step].minutes;
}
