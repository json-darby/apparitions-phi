// Asking somebody out, by text, after the story: which day, where, and what time. They can be busy, they each have a
// place they love, and nobody ever says no to being asked nicely. The rules only; the screen is Phone.tsx.
import script from './two-nights.json';
import type { Kept } from './run';

export interface Line { thai: string; roman: string; en: string; day?: string; place?: string; time?: string }
interface Love { place: string; line: Line; needs?: string; knew?: Line }
export const DATE = (script as unknown as { date: { ask: Line[]; busy: Line; agree: Line; free: Line; where: Line; places: Line[]; loves: Record<Guest, Love>; fine: Line; when: Line; times: Line[]; close: Line; words: string[] } }).date;
export type Guest = 'shy' | 'bold';
export interface Said { from: 'you' | 'them'; line: Line }
export interface Plan { who: Guest; day: string; place: string; time: string }
export interface Asking { who: Guest; said: Said[]; day?: string; place?: string; time?: string; /** they were busy, and said another day */ moved?: boolean }
export const ask = (who: Guest): Asking => ({ who, said: [] });

/** they can be asked once the story is over and you have written back at least once */
export const canAsk = (k: Kept, who: Guest) => k.ended !== undefined && Object.keys(k.sent).some((id) => id === (who === 'shy' ? 'p-shy' : 'p-us'));
/** what you can send now; nothing once it is settled */
export function choices(a: Asking): Line[] { return !a.day ? DATE.ask : a.moved && a.said[a.said.length - 1]?.line === DATE.busy ? [DATE.agree] : !a.place ? DATE.places : !a.time ? DATE.times : []; }
export function send(a: Asking, i: number, k: Pick<Kept, 'flags'>): Asking {
  const mine = choices(a)[i]; if (!mine) return a; const you: Said = { from: 'you', line: mine }, them = (...l: Line[]): Said[] => l.map((line) => ({ from: 'them', line })), said = [...a.said, you];
  if (!a.day) return a.who === 'bold' && mine.day === 'tomorrow' ? { ...a, day: 'saturday', moved: true, said: [...said, ...them(DATE.busy)] } : { ...a, day: mine.day, said: [...said, ...them(DATE.free, DATE.where)] };
  if (mine === DATE.agree) return { ...a, said: [...said, ...them(DATE.where)] };
  if (!a.place) { const l = DATE.loves[a.who], hit = l.place === mine.place; return { ...a, place: mine.place, said: [...said, ...them(hit ? (l.knew && l.needs && k.flags.includes(l.needs) ? l.knew : l.line) : DATE.fine, DATE.when)] }; }
  return { ...a, time: mine.time, said: [...said, ...them(DATE.close)] };
}
export const planOf = (a: Asking): Plan | null => (a.day && a.place && a.time ? { who: a.who, day: a.day, place: a.place, time: a.time } : null);
