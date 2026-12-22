// Conversations set somewhere off the street (7-Eleven, a temple, a scooter hire) belong to their topics.

import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type { StreetTask } from '../content/types';
import { GRID } from '../phi2/grid.data';

const at = 'public/content/course.json';
const course = existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')) as { courseDays?: number; items: { id: string; day: number }[]; tasks: StreetTask[]; lines: { id: string }[] } : null;

describe.skipIf(!course)('conversations away from the street', () => {
  const away = course?.tasks.filter((t) => t.where) ?? [];
  it('are each reached from a topic, and never join the 60-day plan', () => {
    expect(away.length).toBeGreaterThan(0);
    const reached = new Set(GRID.topics.flatMap((t) => t.scenes));
    for (const t of away) {
      expect(reached.has(t.id), t.id).toBe(true);
      expect(t.day, t.id).toBeGreaterThan(60);
    }
  });
  it('have one right reply at every step, all told apart, each way leading to the end', () => {
    for (const t of away) {
      let at: string | undefined = t.start, n = 0;
      while (at) {
        const node: StreetTask['nodes'][string] = t.nodes[at];
        const right = node.options.filter((o) => o.correct);
        expect(right.length, `${t.id} ${at}`).toBe(1);
        expect(new Set(node.options.map((o) => o.thai)).size).toBe(node.options.length);
        for (const o of node.options) if (!o.correct) expect(o.feedback, `${t.id} ${at}`).toBeTruthy();
        at = right[0].next ?? undefined;
        if (++n > 10) throw new Error(`${t.id} goes round in circles`);
      }
      expect(n).toBe(Object.keys(t.nodes).length);
    }
  });
});
