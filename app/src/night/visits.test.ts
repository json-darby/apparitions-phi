import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import initSqlJs from 'sql.js';
import { applyCourse, loadContent } from '../content/repo';
import { exactOf, sp, useSpellingForTest } from '../content/spelling';
import { ENDING_IDS, setCourseTasks, taskById } from '../content/street-seed';
import { openStore } from '../db/store';
import { reach } from './reach';
import { following, newWords, spoken, VISITS } from './visits';

const all = Object.entries(VISITS);
beforeAll(async () => { const store = await openStore(await initSqlJs(), null); applyCourse(store, JSON.parse(readFileSync('public/content/course.json', 'utf8'))); const c = loadContent(store); setCourseTasks(c.tasks, c.items); });
afterAll(() => setCourseTasks([]));

describe('getting off to talk', () => {
  it('shows every word on a card before a line that uses it', () => {
    for (const [, v] of all) for (const id of v.tasks) for (const n of Object.values(taskById(id, 'm')!.nodes)) {
      const cards = newWords(n, () => false, ENDING_IDS);
      for (const i of [...n.items, ...(n.heard ?? []), ...n.options.filter((o) => o.correct !== false).flatMap((o) => o.items)]) if (!ENDING_IDS.includes(i)) expect(cards, `${id}.${n.id} never shows ${i}`).toContain(i);
      expect(cards.some((i) => ENDING_IDS.includes(i))).toBe(false); expect(new Set(cards).size).toBe(cards.length);
      expect(newWords(n, () => true, ENDING_IDS)).toEqual([]);
    }
    expect(newWords(taskById('cafe-chat', 'm')!.nodes.feel, () => false, ENDING_IDS)).toContain('how');
  });
  it('tries the same conversation again when they stopped listening', () => {
    const v = VISITS.coffee, [a, b] = v.tasks;
    expect(following(v, [], b, 'confused')).toBe(b); expect(following(v, [a], a, undefined)).toBe(a);
    expect(following(v, [a], a, 'done')).toBe(b); expect(following(v, [a, b], b, 'done')).toBe(a);
  });
  it('has a beat for lines that exist, and an ending for every conversation', () => {
    for (const [, v] of all) { for (const k of Object.keys(v.beats)) { const [t, n] = k.split('.'); expect(taskById(t, 'm')?.nodes[n], k).toBeTruthy(); } for (const t of v.tasks) expect(v.got[t]).toBeTruthy(); }
  });
});

describe('the shape of the mouth', () => {
  afterEach(() => useSpellingForTest('exact'));
  it('is read off the exact spelling, whichever one is on the screen', () => {
    const line = taskById('cafe-chat', 'm')!.nodes.order.roman; useSpellingForTest('sounded'); const shown = sp(line);
    expect(shown).not.toBe(line); expect(exactOf(shown)).toBe(line); expect(spoken(shown)).toBe(line); expect(spoken(line)).toBe(line);
  });
});

describe('a weak signal', () => {
  it('never holds a reply for longer than it should', async () => {
    const t = Date.now(); expect(await reach('/never.mp3', 40, () => new Promise(() => {}))).toBe(false); expect(Date.now() - t).toBeLessThan(1000);
    expect(await reach('/gone.mp3', 40, async () => ({ ok: false, arrayBuffer: async () => 0 }))).toBe(false);
    expect(await reach('/broken.mp3', 40, async () => { throw new Error('no signal'); })).toBe(false);
  });
  it('knows a clip that came, late or not', async () => {
    let asked = 0; const slow = () => { asked++; return new Promise<{ ok: boolean; arrayBuffer(): Promise<unknown> }>((r) => setTimeout(() => r({ ok: true, arrayBuffer: async () => 0 }), 60)); };
    expect(await reach('/late.mp3', 10, slow)).toBe(false); await new Promise((r) => setTimeout(r, 90)); expect(await reach('/late.mp3', 10, slow)).toBe(true); expect(asked).toBe(1);
  });
});
