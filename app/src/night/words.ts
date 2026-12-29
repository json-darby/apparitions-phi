// What is said on the ride. Every word and recording comes from the course; nothing new is written or recorded here.
import type { Content } from '../content/repo';
import type { Way } from './world';

export interface Say { id: string; thai: string; roman: string; en: string; clips: string[] }
const url = (p: string) => `${import.meta.env.BASE_URL}${p}?v=2`;
type Clips = Record<string, string | null | undefined>;
const pick = (c: Clips | undefined, order: string[]) => order.map((v) => c?.[`${v}.normal`]).filter((v): v is string => !!v).map(url);

export const LEARNER = { m: ['m1', 'm2', 'x2'], f: ['f1', 'f2', 'x1'] };
const both = (sex: 'm' | 'f') => [...LEARNER[sex], ...LEARNER[sex === 'm' ? 'f' : 'm']];

/** a course word by itself */
export function word(c: Content, item: string, sex: 'm' | 'f', id = item): Say { const it = c.items.find((q) => q.id === item)!; return { id, thai: it.thai, roman: it.roman, en: it.en, clips: pick(it.media.audio, both(sex)) }; }
/** the course's example sentence for a word, where it has its own recording */
function example(c: Content, item: string, sex: 'm' | 'f', id: string): Say { const it = c.items.find((q) => q.id === item)!, e = it.example!; return { id, thai: e.thai, roman: e.roman, en: e.en, clips: [sex === 'm' ? 'm1' : 'f1', sex === 'm' ? 'f1' : 'm1'].map((v) => url(`audio/example/${item}/${v}.normal.ogg`)) }; }
/** a recorded line, in the voices given and no others: nobody ever speaks with somebody else's voice */
export function line(c: Content, id: string, who: string[]): Say { const l = c.lines.get(id)!; return { id, thai: l.thai, roman: l.roman ?? '', en: l.en ?? '', clips: pick(l.audio, who) }; }

export interface Script { left: Say; right: Say; straight: Say; stop: Say; hello: Say; ton: { hello: Say; where: Say; go: Say; traffic: Say; sure: Say }; place: (id: string) => Say; go: (id: string) => Say }
export function script(c: Content, sex: 'm' | 'f', placeItem: (id: string) => string): Script {
  const ways = { left: { ...example(c, 'left', sex, 'left'), en: 'turn left' }, right: { ...example(c, 'right', sex, 'right'), en: 'turn right' }, straight: word(c, 'straight', sex), stop: { ...word(c, 'stop-here', sex, 'stop') } };
  const place = (id: string) => word(c, placeItem(id), sex, id);
  return {
    ...ways, hello: word(c, 'hello', sex), place,
    /** "to the hotel" where that is recorded as a sentence, else the place by itself, which is just as right */
    go: (id) => { const p = place(id); return id === 'hotel' ? { ...example(c, 'hotel', sex, 'hotel'), en: 'to the hotel' } : id === 'market' ? { ...example(c, 'bpai', sex, 'market'), en: 'to the market' } : p; },
    ton: { hello: line(c, 'taxi-meter.where', ['ton']), where: line(c, 'baht-bus.l1', ['ton']), go: line(c, 'meters-running-2.meter', ['ton']), traffic: line(c, 'meters-running-2.traffic', ['ton']), sure: line(c, 'taxi-meter.meter', ['ton']) },
  };
}
export const ARROW: Record<Way, string> = { left: 'M15 5 L8 12 L15 19 M8 12 H20', straight: 'M5 11 L12 4 L19 11 M12 4 V20', right: 'M9 5 L16 12 L9 19 M16 12 H4' };
