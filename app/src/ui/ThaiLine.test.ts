import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { breakWidth, splitAt } from './ThaiLine';

describe('word breaks', () => {
  it('fade with strength', () => {
    expect(breakWidth(0)).toBeCloseTo(0.2);
    expect(breakWidth(0.5)).toBeGreaterThan(0);
    expect(breakWidth(0.9)).toBe(0);
  });
  it('split only at sound offsets', () => {
    expect(splitAt('ผมกินข้าว', [2, 5])).toEqual(['ผม', 'กิน', 'ข้าว']);
    expect(splitAt('ผมกินข้าว', [5, 2, 99])).toEqual(['ผมกิน', 'ข้าว']);
  });
  for (const file of ['public/content/course.json', 'public/content/school.json']) {
    it.skipIf(!existsSync(file))(`every break in ${file} gives one piece per romanised word`, () => {
      const nodes: { thai: string; roman: string; breaks: number[] }[] = [];
      const walk = (n: unknown) => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (n && typeof n === 'object') {
          const o = n as Record<string, unknown>;
          if (Array.isArray(o.breaks)) nodes.push(o as never);
          Object.values(o).forEach(walk);
        }
      };
      walk(JSON.parse(readFileSync(file, 'utf8')));
      expect(nodes.length).toBeGreaterThan(500);
      for (const n of nodes) {
        // spaces already in the Thai split it too
        const pieces = splitAt(n.thai, n.breaks).flatMap((p) => p.split(/\s+/)).filter((p) => p && !/^_+$/.test(p));
        const words = n.roman.trim().split(/\s+/).filter((w) => /[a-zɔɛəʉ]/i.test(w));
        expect(pieces.length, `${n.thai} | ${n.roman}`).toBe(words.length);
      }
    });
  }
});
