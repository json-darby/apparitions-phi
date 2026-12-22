// A level scene: several conversations in a row, kept part by part, passed with the last.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { GRID } from './grid.data';
import { finishScenePart, scenePartsOf } from './session';
import { PROGRESS_KEY, type Phi2Progress } from './types';

const file = 'public/content/course.json';
const course = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { tasks: { id: string; adult?: boolean }[] }) : null;

function fake() {
  let row: Phi2Progress = { v: 1, topics: {}, levels: {} };
  const store = { get: (k: string, d: unknown) => (k === PROGRESS_KEY ? row : d), set: (_: string, v: Phi2Progress) => { row = v; }, cardsForRef: () => [], allCards: () => [] };
  return { store: store as never, engine: {} as never, row: () => row };
}

describe('level scenes', () => {
  it.skipIf(!course)('every level has parts to play that exist, with 18+ on or off', () => {
    const adult = (id: string) => !!course!.tasks.find((t) => t.id === id)?.adult;
    for (const l of GRID.levels) for (const on of [true, false]) {
      const parts = scenePartsOf(l.num, on, adult);
      expect(parts.length, `level ${l.num}`).toBeGreaterThan(0);
      for (const p of parts) expect(course!.tasks.some((t) => t.id === p), p).toBe(true);
      if (!on) expect(parts.some(adult)).toBe(false);
    }
  });
  it('keeps each part, and passes the level only with the last', () => {
    const f = fake();
    expect(finishScenePart(f.store, f.engine, false, 1, 0, 3)).toBe(false);
    expect(finishScenePart(f.store, f.engine, false, 1, 0, 3)).toBe(false); // the same part again counts once
    expect(f.row().levels['1']).toMatchObject({ parts: 1 });
    expect(finishScenePart(f.store, f.engine, false, 1, 2, 3)).toBe(false); // skipping ahead does not count
    expect(finishScenePart(f.store, f.engine, false, 1, 1, 3)).toBe(false);
    expect(f.row().levels['1'].scene).toBeUndefined();
    expect(finishScenePart(f.store, f.engine, false, 1, 2, 3)).toBe(true);
    expect(f.row().levels['1'].scene).toBeTruthy();
  });
});
