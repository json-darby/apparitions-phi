import { beforeEach, describe, expect, it } from 'vitest';
import { addBreaks, breaksOf, clearBreaks } from './breaks';

describe('word breaks by text', () => {
  beforeEach(() => clearBreaks());
  it('finds a line and a line with an ending added', () => {
    addBreaks({ items: [{ thai: 'ผมกินข้าว', roman: 'pǒm gin kâao', breaks: [2, 5] }] });
    expect(breaksOf('ผมกินข้าว')).toEqual([2, 5]);
    expect(breaksOf('ผมกินข้าวครับ')).toEqual([2, 5, 9]);
    expect(breaksOf('ฉันกินข้าว')).toBeUndefined();
  });
  it('ignores broken data', () => {
    addBreaks([{ thai: 'กิน', breaks: [5] }, { thai: 'ข้าวผัด', breaks: [4, 2] }]);
    expect(breaksOf('กิน')).toBeUndefined();
    expect(breaksOf('ข้าวผัด')).toBeUndefined();
  });
});
