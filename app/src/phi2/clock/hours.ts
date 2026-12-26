// How Thai tells the time. The day is cut into stretches, each with its own word, and the count starts again in most of
// them: 7 p.m. is "one tûm", 8 p.m. "two tûm". Script and romanisation are built by rule here and checked in hours.test.ts.

import { addBreaks } from '../../content/breaks';
import { sp } from '../../content/spelling';
import { thaiNumber } from '../../content/thaiNumbers';

export interface Said {
  thai: string;
  roman: string;
}
export type Block = 'midnight' | 'small' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';

export interface BlockInfo {
  id: Block;
  title: string;
  /** hours it covers */
  hours: number[];
  /** the word that names it */
  word: Said;
  /** one line on how it works */
  rule: string;
  /** the course word it practises, when there is one */
  item: string | null;
  colour: string;
}

export const BLOCKS: BlockInfo[] = [
  { id: 'small', title: 'Small hours', hours: [1, 2, 3, 4, 5], word: { thai: 'ตี', roman: sp('dtii') }, rule: `${sp('dtii')} first, then the number.`, item: 'clock-word-for-1-to-5-a-m', colour: '#7C8CFF' },
  { id: 'morning', title: 'Morning', hours: [6, 7, 8, 9, 10, 11], word: { thai: 'โมงเช้า', roman: sp('moong-cháao') }, rule: `The number you know, then ${sp('moong-cháao')}.`, item: 'clock-word-for-morning-hours', colour: '#FFB03A' },
  { id: 'noon', title: 'Noon', hours: [12], word: { thai: 'เที่ยง', roman: sp('tîang') }, rule: 'Its own word. No number at all.', item: null, colour: '#FFF1D6' },
  { id: 'afternoon', title: 'Afternoon', hours: [13, 14, 15], word: { thai: 'บ่าย', roman: sp('bàai') }, rule: `${sp('bàai')} first, then the number, then ${sp('moong')}. One o’clock needs no number.`, item: 'clock-word-for-afternoon-hours', colour: '#FFD27A' },
  { id: 'evening', title: 'Late afternoon', hours: [16, 17, 18], word: { thai: 'โมงเย็น', roman: sp('moong-yen') }, rule: `The number, then ${sp('moong-yen')}: ${sp('yen')} is cool, the heat has gone.`, item: null, colour: '#FF7A4D' },
  { id: 'night', title: 'Night', hours: [19, 20, 21, 22, 23], word: { thai: 'ทุ่ม', roman: sp('tûm') }, rule: `The count starts again: 7 p.m. is one ${sp('tûm')}, 8 p.m. is two.`, item: 'clock-word-for-evening-hours', colour: '#B98CFF' },
  { id: 'midnight', title: 'Midnight', hours: [0], word: { thai: 'เที่ยงคืน', roman: sp('tîang-kʉʉn') }, rule: 'The noon of the night.', item: null, colour: '#8FA0C8' },
];
export const blockOf = (h: number): BlockInfo => BLOCKS.find((b) => b.hours.includes(((h % 24) + 24) % 24))!;

/** The number said in this hour (7 p.m. is 1), or null when the hour has a word of its own. */
export function countOf(h: number): number | null {
  if (h === 0 || h === 12 || h === 13) return null;
  if (h >= 19) return h - 18;
  return h > 12 ? h - 12 : h;
}

/** An hour of the day (0 to 23), said the everyday way. */
export function sayHour(h: number): Said {
  const n = countOf(h);
  const num = n == null ? null : thaiNumber(n);
  switch (blockOf(h).id) {
    case 'midnight': return { thai: 'เที่ยงคืน', roman: sp('tîang-kʉʉn') };
    case 'noon': return { thai: 'เที่ยง', roman: sp('tîang') };
    case 'small': return { thai: `ตี${num!.thai}`, roman: `${sp('dtii')} ${num!.roman}` };
    case 'morning': return { thai: `${num!.thai}โมงเช้า`, roman: `${num!.roman} ${sp('moong-cháao')}` };
    case 'afternoon': return num ? { thai: `บ่าย${num.thai}โมง`, roman: `${sp('bàai')} ${num.roman} ${sp('moong')}` } : { thai: 'บ่ายโมง', roman: sp('bàai moong') };
    case 'evening': return { thai: `${num!.thai}โมงเย็น`, roman: `${num!.roman} ${sp('moong-yen')}` };
    case 'night': return { thai: `${num!.thai}ทุ่ม`, roman: `${num!.roman} ${sp('tûm')}` };
  }
}

/** The hour as it is said before half or minutes. cháao and yen drop away off the hour (8:30 is แปดโมงครึ่ง), except at six,
 *  the one number both have, where they are what tells 6:30 a.m. from 6:30 p.m. */
export const dropsWord = (h: number, m: number) => m !== 0 && h !== 6 && h !== 18 && ['morning', 'evening'].includes(blockOf(h).id);
function hourBefore(h: number, m: number): Said {
  if (!dropsWord(h, m)) return sayHour(h);
  const n = thaiNumber(countOf(h)!);
  return { thai: `${n.thai}โมง`, roman: `${n.roman} ${sp('moong')}` };
}

/** Any time: the hour, then krʉ̂ng for half past, or the minutes with naa-tii. */
export function sayTime(h: number, m = 0): Said {
  const hour = hourBefore(h, m);
  if (!m) return hour;
  if (m === 30) return { thai: `${hour.thai}ครึ่ง`, roman: `${hour.roman} ${sp('krʉ̂ng')}` };
  const n = thaiNumber(m);
  return { thai: `${hour.thai}${n.thai}นาที`, roman: `${hour.roman} ${n.roman} ${sp('naa-tii')}` };
}

export interface TimePart extends Said {
  /** what this piece of the time is */
  is: 'hour' | 'half' | 'number' | 'minutes';
  label: string;
}
/** The pattern behind every time: the hour, then krʉ̂ng, or a number and naa-tii. Joined, the pieces are sayTime. */
export function timeParts(h: number, m = 0): TimePart[] {
  const hour: TimePart = { ...hourBefore(h, m), is: 'hour', label: english(h) };
  if (!m) return [hour];
  if (m === 30) return [hour, { thai: 'ครึ่ง', roman: sp('krʉ̂ng'), is: 'half', label: 'half' }];
  const n = thaiNumber(m);
  return [hour, { thai: n.thai, roman: n.roman, is: 'number', label: String(m) }, { thai: 'นาที', roman: sp('naa-tii'), is: 'minutes', label: m === 1 ? 'minute' : 'minutes' }];
}

/** Where the words of a time start, for the faint word breaks: the same words as the romanisation, so every time shows them alike. */
export function timeBreaks(h: number, m = 0): number[] {
  const words = timeParts(h, m).flatMap((p) => (p.is === 'hour' ? p.thai.split(/(เที่ยงคืน|เที่ยง|โมงเช้า|โมงเย็น|โมง|บ่าย|ตี|ทุ่ม)/).filter(Boolean) : [p.thai]));
  let at = 0;
  return words.slice(0, -1).map((w) => (at += w.length));
}
addBreaks(Array.from({ length: 1440 }, (_, t): [number, number] => [Math.floor(t / 60), t % 60]).map(([h, m]) => ({ thai: sayTime(h, m).thai, breaks: timeBreaks(h, m) })));

export const digital = (h: number, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
export function english(h: number, m = 0): string {
  if (!m && h === 0) return 'midnight';
  if (!m && h === 12) return 'noon';
  const n = h % 12 || 12;
  const part = h < 12 ? 'a.m.' : 'p.m.';
  return m ? `${n}:${String(m).padStart(2, '0')} ${part}` : `${n} ${part}`;
}

export interface VoicedHour {
  h: number;
  /** 30 for a half past; the hour itself when left out */
  m?: 30;
  line: string;
  thai: string;
  roman: string;
  cast?: string;
}
/** A time recorded on its own, said exactly as the rule says it. */
const rec = (h: number, m?: 30): VoicedHour => ({ h, m, line: `clock.${h}${m ? '-30' : ''}`, ...sayTime(h, m) });
/** The hours with a real recording: some from every stretch of the day. None is ever stitched together. */
export const VOICED: VoicedHour[] = [
  { h: 2, line: 'book-train.time.2', thai: 'ตีสองครับ', roman: sp('dtii sɔ̌ɔng kráp') },
  { h: 4, line: 'book-a-boat.time.1', thai: 'ตีสี่ครับ', roman: sp('dtii sìi kráp') },
  { h: 7, line: 'hotel-checkin.time.0', thai: 'เจ็ดโมงเช้าครับ', roman: sp('jèt moong-cháao kráp') },
  { h: 14, line: 'example.clock-word-for-afternoon-hours', thai: 'บ่ายสองโมง', roman: sp('bàai sɔ̌ɔng moong') },
  { h: 16, line: 'book-a-boat.time', thai: 'บ่ายสี่ครับ', roman: sp('bàai sìi kráp'), cast: 'ton' },
  { h: 19, line: 'example.clock-word-for-evening-hours', thai: 'ตอนนี้หนึ่งทุ่ม', roman: sp('dtɔɔn-níi nʉ̀ng tûm') },
  { h: 20, line: 'hotel-checkin.time.1', thai: 'สองทุ่มครับ', roman: sp('sɔ̌ɔng tûm kráp') },
  { h: 21, line: 'book-train.time.1', thai: 'สามทุ่มครับ', roman: sp('sǎam tûm kráp') },
  ...[0, 3, 6, 9, 11, 12, 13, 15, 17, 18, 22, 23].map((h) => rec(h)),
];
/** Half past, one from each stretch that has one. */
export const VOICED_HALVES: VoicedHour[] = [20, 8, 14, 17, 2, 12].map((h) => rec(h, 30));
export const voicedAt = (h: number, m = 0) => (m === 30 ? VOICED_HALVES : m ? [] : VOICED).find((v) => v.h === h);
/** Does the recording say it the way the screen shows it? 4 p.m. is recorded the other everyday way, bàai sìi. */
export const asWritten = (v: VoicedHour) => v.thai.includes(sayTime(v.h, v.m ?? 0).thai);

/** The course word an hour practises: 4 p.m. as recorded is said with bàai, and an hour whose stretch has no course word of its
 *  own (noon, late afternoon, midnight) is kept under "what time". */
export const refOfHour = (h: number): string => `item:${h === 16 ? 'clock-word-for-afternoon-hours' : blockOf(h).item ?? 'what-time'}`;
