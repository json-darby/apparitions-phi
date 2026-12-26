import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { GLANCE_S, glanceAt, WALK_S, walkAt } from './sources/faceScene';

describe('the glance and the walk-away, played with real portraits', () => {
  it('the glance starts turned away and ends smiling at you', () => {
    expect(glanceAt(0)).toMatchObject({ expr: 'turn', gat: 0 });
    expect(glanceAt(0).turn).toBeGreaterThan(0.5);
    expect(glanceAt(GLANCE_S)).toMatchObject({ expr: 'smile', gat: 1 });
    expect(glanceAt(GLANCE_S).turn).toBeCloseTo(0, 5);
  });
  it('the walk-away looks at you first, then turns, then is gone', () => {
    expect(walkAt(0)).toMatchObject({ expr: 'sad', turn: 0, dis: 0 });
    expect(walkAt(1.7).expr).toBe('turn');
    expect(walkAt(1.7).dis).toBe(0);
    expect(walkAt(WALK_S).dis).toBe(1);
  });
  it('every person has the pictures both scenes need', () => {
    const m = JSON.parse(readFileSync('public/packs/manifest.json', 'utf8'));
    for (const [who, p] of Object.entries<{ expressions: Record<string, { image: string; depth: string }> }>(m.people)) {
      for (const e of ['turn', 'neutral', 'smile', 'sad']) {
        expect(p.expressions[e], `${who} ${e}`).toBeTruthy();
        expect(existsSync(`public/packs/${p.expressions[e].image}`), `${who} ${e}`).toBe(true);
      }
    }
  });
});
