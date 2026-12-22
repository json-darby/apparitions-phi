import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../../app/routes';
import { GRID } from '../../phi2/grid.data';
import { STREET_W } from '../geometry';
import { frameAt, handTurns } from './art';
import { SOI_MAX, SOI_MIN, THINGS } from './things';

const course = JSON.parse(readFileSync('public/content/course.json', 'utf8')) as { items: { id: string; media: { audio: Record<string, unknown> } }[]; tasks: { id: string }[] };

describe('the street of things', () => {
  it('opens only topics, conversations and screens that exist', () => {
    const topics = new Set(GRID.topics.map((t) => t.id));
    const tasks = new Set(course.tasks.map((t) => t.id));
    for (const th of THINGS) {
      expect(th.topics.length).toBeGreaterThan(1);
      for (const t of th.topics) expect(topics.has(t), t).toBe(true);
      for (const p of th.play) {
        const path = p.to.split('?')[0];
        if (path.startsWith('/street/talk/')) expect(tasks.has(path.slice(13)), path).toBe(true);
        else expect(ROUTES.some((r) => r.path === path), path).toBe(true);
      }
    }
  });
  it('has a recorded course word over every thing, and all of them in reach', () => {
    for (const th of THINGS) {
      const it = course.items.find((i) => i.id === th.sign);
      expect(Object.values(it?.media.audio ?? {}).some(Boolean), th.sign).toBe(true);
      expect(th.x).toBeGreaterThanOrEqual(SOI_MIN);
      expect(th.x).toBeLessThanOrEqual(SOI_MAX);
      expect(th.light[2]).toBeLessThanOrEqual(STREET_W);
    }
    const xs = THINGS.map((t) => t.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(new Set(THINGS.flatMap((t) => t.topics)).size).toBe(THINGS.flatMap((t) => t.topics).length);
  });
});

describe('the things as photographs', () => {
  const ix = JSON.parse(readFileSync('public/packs/soi/index.json', 'utf8')) as { frames: number; things: Record<string, { x: number }> };
  it('has a picture for every thing, one to a shop, evenly spaced', () => {
    expect(Object.keys(ix.things).sort()).toEqual(THINGS.map((t) => t.id).sort());
    // each thing stands within its own ninth of the street
    THINGS.forEach((t, i) => expect(Math.floor(ix.things[t.id].x / (STREET_W / 9)), t.id).toBe(i));
  });
  it('plays there and back without a jump, and never past the last frame', () => {
    let last = -1;
    for (let t = 0; t < 8; t += 1 / 60) {
      const f = frameAt('clock', t, ix.frames);
      expect(f.i).toBeGreaterThanOrEqual(0);
      expect(f.j).toBeLessThan(ix.frames);
      const at = f.i + f.mix;
      if (last >= 0) expect(Math.abs(at - last)).toBeLessThan(0.1);
      last = at;
    }
  });
  it('points the hands at the real time', () => {
    const h = handTurns(new Date(2026, 11, 22, 15, 30, 0));
    expect(h.minute).toBeCloseTo(0.5);
    expect(h.hour).toBeCloseTo(3.5 / 12);
  });
});
