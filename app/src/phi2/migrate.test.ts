// A live Phi 1 learner moving to Phi 2 keeps everything: no card or log row changes, the move is one kv row,
// topics are credited only from evidence, it happens once, and it survives a save file round trip.

import { describe, expect, it } from 'vitest';
import initSqlJs from 'sql.js';
import { existsSync, readFileSync } from 'node:fs';
import { openStore } from '../db/store';
import { applyCourse, loadContent, type CourseFile } from '../content/repo';
import { Engine } from '../engine/engine';
import { ManualClock } from '../core/clock';
import { defaultSettings } from '../core/settings';
import { DAY_MS, startOfDate } from '../core/dates';
import { readSave, saveText } from '../db/saveFile';
import { GRID } from './grid.data';
import { loadPhi2, migrateFromCards, readProgress } from './progress';
import { next } from './rules';
import { PROGRESS_KEY } from './types';

const COURSE = 'public/content/course.json';

describe.skipIf(!existsSync(COURSE))('moving a Phi 1 learner to Phi 2', () => {
  it('credits evidence only, changes nothing else, and happens once', async () => {
    const SQL = await initSqlJs();
    const store = await openStore(SQL, null);
    applyCourse(store, JSON.parse(readFileSync(COURSE, 'utf-8')) as CourseFile);
    const settings = { ...defaultSettings('2026-10-08'), onboarded: true, startDate: '2026-10-08' };
    const clock = new ManualClock(startOfDate('2026-10-09') + 10 * 3600_000);
    const engine = new Engine(store, loadContent(store), clock, () => settings);
    // a few days of Phi 1: meet each day's material and answer every hear card correctly
    for (let d = 0; d < 6; d++) {
      for (const ref of engine.planDay().newRefs) engine.introduce(ref);
      for (const c of store.allCards()) if (c.skill === 'hear') engine.answer({ ref: c.ref, skill: 'hear', source: 'review', correct: true, own: 5 });
      clock.set(clock.now() + DAY_MS);
    }
    const cardsBefore = JSON.stringify(store.allCards());
    const logsBefore = store.logCount();
    expect(store.allCards().length).toBeGreaterThan(40);

    const { progress, view } = loadPhi2(store, engine, { adult: false }, clock.now());
    // nothing that existed changed: the move is additive
    expect(JSON.stringify(store.allCards())).toBe(cardsBefore);
    expect(store.logCount()).toBe(logsBefore);
    expect(progress.migrated?.from).toBe('phi1-cards');
    // Meet is credited only where at least two-thirds of the topic's words and patterns have cards
    for (const [id, tp] of Object.entries(progress.topics)) {
      if (!tp.steps.meet) continue;
      const t = GRID.topics.find((x) => x.id === id)!;
      expect(t.refs.filter((r) => store.cardsForRef(r).length > 0).length / t.refs.length).toBeGreaterThanOrEqual(2 / 3);
    }
    // and partly met topics still show what is already known
    expect(view.topics.some((t) => t.met > 0 && t.step === 0)).toBe(true)
    // Use and every scene are never credited
    for (const tp of Object.values(progress.topics)) {
      expect(tp.steps.use).toBeUndefined();
      expect(tp.scene).toBeUndefined();
    }
    // the view and Next work on the moved progress
    expect(view.currentLevel).toBe(1);
    expect(next(view, progress, { adult: false }).reason.length).toBeGreaterThan(0);

    // once only: a second load reads the stored row and does not move again
    const again = loadPhi2(store, engine, { adult: false }, clock.now() + DAY_MS);
    expect(again.progress.migrated).toEqual(progress.migrated);

    // the progress travels in save files like any kv row
    const text = saveText((store as unknown as { db: import('sql.js').Database }).db);
    const back = readSave(SQL, new TextEncoder().encode(text)).db;
    const row = back.exec(`SELECT json FROM kv WHERE key = '${PROGRESS_KEY}'`)[0]?.values[0]?.[0] as string;
    expect(JSON.parse(row).v).toBe(1);
  });

  it('starts a brand-new learner with nothing credited and Level 1 open', async () => {
    const SQL = await initSqlJs();
    const store = await openStore(SQL, null);
    applyCourse(store, JSON.parse(readFileSync(COURSE, 'utf-8')) as CourseFile);
    const settings = { ...defaultSettings('2026-10-08'), onboarded: true, startDate: '2026-10-08' };
    const engine = new Engine(store, loadContent(store), new ManualClock(startOfDate('2026-10-09')), () => settings);
    const { progress, view } = loadPhi2(store, engine, { adult: false }, startOfDate('2026-10-09'));
    expect(Object.values(progress.topics).every((t) => !t.steps.meet)).toBe(true);
    expect(view.topics.filter((t) => t.topic.level === 1).every((t) => t.open)).toBe(true);
    expect(view.topics.filter((t) => t.topic.level > 1 && !t.topic.fundamental).some((t) => t.open)).toBe(false);
    expect(readProgress(store)?.v).toBe(1);
    const n = next(view, progress, { adult: false });
    expect(n).toMatchObject({ kind: 'topic', topic: 'sounds.tones', step: 'meet', warmUp: [] });
  });

  it('credits Hear only from strong hear cards, and Say only after Hear', () => {
    const grid = { ...GRID, topics: [{ ...GRID.topics[0], refs: ['item:x', 'item:y', 'item:z'] }] };
    const weak = migrateFromCards(grid, () => [{ skill: 'hear', recall: 0.5 }, { skill: 'say', recall: 0.95 }], 1);
    expect(weak.topics[grid.topics[0].id].steps).toEqual({ meet: 1 });
    const good = migrateFromCards(grid, () => [{ skill: 'hear', recall: 0.9 }, { skill: 'say', recall: 0.85 }], 1);
    expect(good.topics[grid.topics[0].id].steps).toEqual({ meet: 1, hear: 1, say: 1 });
  });
});
