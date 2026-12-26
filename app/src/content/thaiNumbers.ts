// Any whole number in Thai: script and the flashcard romanisation, by the standard rules.
// 10 is สิบ (never หนึ่งสิบ), 20 is ยี่สิบ, a final 1 after a higher place is เอ็ด (11, 21, 101), and the places
// run สิบ ร้อย พัน หมื่น แสน, with ล้าน (a million) repeating above that. The spellings match the course's own.

import { sp } from './spelling';

const DIGIT: [string, string][] = [
  ['ศูนย์', sp('sǔun')], ['หนึ่ง', sp('nʉ̀ng')], ['สอง', sp('sɔ̌ɔng')], ['สาม', sp('sǎam')], ['สี่', sp('sìi')],
  ['ห้า', sp('hâa')], ['หก', sp('hòk')], ['เจ็ด', sp('jèt')], ['แปด', sp('bpɛ̀ɛt')], ['เก้า', sp('gâao')],
];
// place values below a million, highest first
const PLACE: [number, string, string][] = [
  [100000, 'แสน', sp('sɛ̌ɛn')], [10000, 'หมื่น', sp('mʉ̀ʉn')], [1000, 'พัน', sp('pan')], [100, 'ร้อย', sp('rɔ́ɔi')], [10, 'สิบ', sp('sìp')],
];

export interface ThaiNumber {
  thai: string;
  roman: string;
}

function belowMillion(n: number, hasHigher: boolean): { thai: string[]; roman: string[] } {
  const thai: string[] = [];
  const roman: string[] = [];
  let rest = n;
  for (const [value, pt, pr] of PLACE) {
    const d = Math.floor(rest / value);
    rest -= d * value;
    if (!d) continue;
    if (value === 10 && d === 1) {
      thai.push(pt);
      roman.push(pr);
    } else if (value === 10 && d === 2) {
      thai.push('ยี่', pt);
      roman.push(sp('yîi'), pr);
    } else {
      thai.push(DIGIT[d][0], pt);
      roman.push(DIGIT[d][1], pr);
    }
  }
  if (rest) {
    // เอ็ด for a final 1 when anything comes before it in this number
    if (rest === 1 && (thai.length > 0 || hasHigher)) {
      thai.push('เอ็ด');
      roman.push(sp('èt'));
    } else {
      thai.push(DIGIT[rest][0]);
      roman.push(DIGIT[rest][1]);
    }
  }
  return { thai, roman };
}

/** A whole number (0 .. 10^15) said in Thai, as one word: syllables joined with "-". */
export function thaiNumber(n: number): ThaiNumber {
  if (!Number.isInteger(n) || n < 0 || n > 1e15) throw new RangeError('thaiNumber takes a whole number from 0 to 10^15');
  if (n === 0) return { thai: DIGIT[0][0], roman: DIGIT[0][1] };
  const thai: string[] = [];
  const roman: string[] = [];
  const millions = Math.floor(n / 1e6);
  const rest = n % 1e6;
  if (millions) {
    const m = thaiNumber(millions);
    thai.push(m.thai, 'ล้าน');
    roman.push(m.roman, sp('láan'));
  }
  if (rest) {
    const r = belowMillion(rest, millions > 0);
    thai.push(...r.thai);
    roman.push(...r.roman);
  }
  return { thai: thai.join(''), roman: roman.join('-') };
}

/** A price: the number, then บาท. */
export function thaiPrice(baht: number): ThaiNumber {
  const n = thaiNumber(baht);
  return { thai: `${n.thai}บาท`, roman: `${n.roman} ${sp('bàat')}` };
}

/** A phone number or code read digit by digit, the way Thai people read them. */
export function thaiDigits(digits: string): ThaiNumber {
  const ds = digits.replace(/\D/g, '').split('').map((c) => DIGIT[Number(c)]);
  return { thai: ds.map((d) => d[0]).join(' '), roman: ds.map((d) => d[1]).join(' ') };
}

/** The pieces a number is built from, highest place first: 2,550 is 2000 + 500 + 50, each said in Thai. */
export function thaiParts(n: number): (ThaiNumber & { value: number })[] {
  if (!Number.isInteger(n) || n < 0 || n > 1e15) throw new RangeError('thaiParts takes a whole number from 0 to 10^15');
  if (n === 0) return [{ value: 0, ...thaiNumber(0) }];
  const out: (ThaiNumber & { value: number })[] = [];
  const millions = Math.floor(n / 1e6);
  if (millions) {
    const m = thaiNumber(millions);
    out.push({ value: millions * 1e6, thai: `${m.thai}ล้าน`, roman: `${m.roman}-${sp('láan')}` });
  }
  let rest = n % 1e6;
  for (const [value] of PLACE) {
    const d = Math.floor(rest / value);
    rest -= d * value;
    if (d) out.push({ value: d * value, ...thaiNumber(d * value) });
  }
  if (rest) {
    const one = rest === 1 && out.length > 0;
    out.push({ value: rest, ...(one ? { thai: 'เอ็ด', roman: sp('èt') } : thaiNumber(rest)) });
  }
  return out;
}

/** The everyday short form: a leading หนึ่ง is dropped before ร้อย, พัน and up (150 is ร้อยห้าสิบ). Null when the same. */
export function thaiShort(n: number): ThaiNumber | null {
  const full = thaiNumber(n);
  if (n < 100 || !full.thai.startsWith('หนึ่ง')) return null;
  return { thai: full.thai.slice('หนึ่ง'.length), roman: full.roman.slice(`${DIGIT[1][1]}-`.length) };
}

/** A number in Thai digits (๐๑๒๓๔๕๖๗๘๙), as on some signs, receipts and official prices. */
export function thaiNumerals(n: number | string): string {
  return String(n).replace(/\d/g, (d) => '๐๑๒๓๔๕๖๗๘๙'[Number(d)]);
}
