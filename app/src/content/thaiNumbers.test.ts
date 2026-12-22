import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { thaiDigits, thaiNumber, thaiPrice } from './thaiNumbers';

describe('Thai numbers', () => {
  it('follows the rules for 10, 20 and a final 1', () => {
    expect(thaiNumber(10)).toEqual({ thai: 'สิบ', roman: 'sìp' });
    expect(thaiNumber(11)).toEqual({ thai: 'สิบเอ็ด', roman: 'sìp-èt' });
    expect(thaiNumber(20)).toEqual({ thai: 'ยี่สิบ', roman: 'yîi-sìp' });
    expect(thaiNumber(21)).toEqual({ thai: 'ยี่สิบเอ็ด', roman: 'yîi-sìp-èt' });
    expect(thaiNumber(1)).toEqual({ thai: 'หนึ่ง', roman: 'nʉ̀ng' });
    expect(thaiNumber(101)).toEqual({ thai: 'หนึ่งร้อยเอ็ด', roman: 'nʉ̀ng-rɔ́ɔi-èt' });
    expect(thaiNumber(1_000_001).thai).toBe('หนึ่งล้านเอ็ด');
    expect(thaiNumber(0)).toEqual({ thai: 'ศูนย์', roman: 'sǔun' });
  });
  it('builds the bigger places and millions', () => {
    expect(thaiNumber(250).thai).toBe('สองร้อยห้าสิบ');
    expect(thaiNumber(1999).thai).toBe('หนึ่งพันเก้าร้อยเก้าสิบเก้า');
    expect(thaiNumber(45_000).thai).toBe('สี่หมื่นห้าพัน');
    expect(thaiNumber(300_000).thai).toBe('สามแสน');
    expect(thaiNumber(2_500_000).thai).toBe('สองล้านห้าแสน');
    expect(thaiNumber(12_000_000).thai).toBe('สิบสองล้าน');
    expect(thaiNumber(21_000_000).thai).toBe('ยี่สิบเอ็ดล้าน');
  });
  it('prices and phone numbers', () => {
    expect(thaiPrice(350)).toEqual({ thai: 'สามร้อยห้าสิบบาท', roman: 'sǎam-rɔ́ɔi-hâa-sìp bàat' });
    expect(thaiDigits('081').thai).toBe('ศูนย์ แปด หนึ่ง');
  });
  const COURSE = 'public/content/course.json';
  it.skipIf(!existsSync(COURSE))('agrees with every number the course teaches', () => {
    const course = JSON.parse(readFileSync(COURSE, 'utf-8'));
    const nums: Record<string, number> = { n0: 0, n1: 1, n2: 2, n3: 3, n4: 4, n5: 5, n6: 6, n7: 7, n8: 8, n9: 9, n10: 10, n11: 11, n20: 20, n21: 21, n30: 30, n100: 100, n1000: 1000, n10000: 10000, n100000: 100000 };
    for (const [id, n] of Object.entries(nums)) {
      const it = course.items.find((x: { id: string }) => x.id === id);
      expect(it, id).toBeTruthy();
      expect({ id, thai: thaiNumber(n).thai, roman: thaiNumber(n).roman }).toEqual({ id, thai: it.thai, roman: it.roman });
    }
  });
});

import { thaiParts, thaiShort } from './thaiNumbers';
describe('parts and short forms', () => {
  it('splits by place, with เอ็ด for a final one', () => {
    expect(thaiParts(2550).map((p) => p.value)).toEqual([2000, 500, 50]);
    expect(thaiParts(101).map((p) => p.thai)).toEqual(['หนึ่งร้อย', 'เอ็ด']);
    expect(thaiParts(1_200_000).map((p) => p.thai)).toEqual(['หนึ่งล้าน', 'สองแสน']);
  });
  it('joins back to the whole number', () => {
    for (const n of [1, 11, 21, 99, 101, 150, 2550, 10001, 987654321]) {
      expect(thaiParts(n).map((p) => p.thai).join('')).toBe(thaiNumber(n).thai);
    }
  });
  it('drops a leading one in the everyday form', () => {
    expect(thaiShort(150)).toEqual({ thai: 'ร้อยห้าสิบ', roman: 'rɔ́ɔi-hâa-sìp' });
    expect(thaiShort(50)).toBeNull();
    expect(thaiShort(250)).toBeNull();
  });
});

import { thaiNumerals } from './thaiNumbers';
it('writes Thai digits', () => { expect(thaiNumerals(1250)).toBe('๑๒๕๐'); });
