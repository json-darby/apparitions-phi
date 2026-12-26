import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import SKIP from './skipClips.json';
import { withoutOddClips } from './repo';
import type { Item } from './types';

const items = (JSON.parse(readFileSync('public/content/course.json', 'utf8')) as { items: Item[] }).items;

describe('recordings that are skipped', () => {
  it('leaves every word at least three voices, and every sex it had', () => {
    const sexes = (vs: string[]) => new Set(vs.map((v) => (v === 'x1' ? 'f' : v === 'x2' ? 'm' : v[0])));
    const voices = (it: Item) => Object.entries(it.media!.audio).filter(([k, v]) => k.endsWith('.normal') && v).map(([k]) => k.split('.')[0]);
    for (const id of Object.keys(SKIP)) {
      const it = items.find((x) => x.id === id)!;
      const had = voices(it), left = voices(withoutOddClips(it));
      expect(left.length, id).toBeGreaterThanOrEqual(3);
      expect(sexes(left), id).toEqual(sexes(had));
    }
  });

  it('touches nothing else', () => {
    const other = items.find((x) => !(x.id in SKIP))!;
    expect(withoutOddClips(other)).toBe(other);
  });
});
