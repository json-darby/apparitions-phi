// The Phi 2 rules, exactly: steps and strength, opening, reach, fading, levels, Next, and the real grid.

import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { FUNDAMENTALS, reachOf } from './fundamentals';
import { GRID } from './grid.data';
import { currentLevel, next, nextStep, passLevel, passStep, recordOpened, testOut, view, whole, type RecallOf } from './rules';
import { emptyProgress, RULES, type GridData, type Phi2Progress } from './types';

const T0 = 1_800_000_000_000;

/** A tiny grid: two themes, two levels, one side topic. */
const MINI: GridData = {
  levels: [
    { num: 1, name: 'One', promise: '', scene: { id: 'level-1', title: 'First', tasks: [] } },
    { num: 2, name: 'Two', promise: '', scene: { id: 'level-2', title: 'Second', tasks: [] } },
    { num: 3, name: 'Three', promise: '', scene: { id: 'level-3', title: 'Third', tasks: [] } },
  ],
  themes: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
  topics: [
    { id: 'a.one', theme: 'a', level: 1, title: 'A one', side: false, adult: false, needs: [], refs: ['item:a1', 'item:a2'], scenes: ['talk-0'], order: 0 },
    { id: 'b.one', theme: 'b', level: 1, title: 'B one', side: false, adult: false, needs: [], refs: ['item:b1'], scenes: ['talk-1'], order: 1 },
    { id: 'a.two', theme: 'a', level: 2, title: 'A two', side: false, adult: false, needs: [], refs: ['item:a3'], scenes: ['talk-2'], order: 2 },
    { id: 'b.two', theme: 'b', level: 2, title: 'B two', side: false, adult: false, needs: ['a.one'], refs: ['item:b2'], scenes: ['talk-3'], order: 3 },
    { id: 'b.side', theme: 'b', level: 2, title: 'B side', side: true, adult: true, needs: [], refs: ['item:b3'], scenes: ['talk-4'], order: 4 },
    { id: 'a.three', theme: 'a', level: 3, title: 'A three', side: false, adult: false, needs: [], refs: ['item:a4'], scenes: [], order: 5 },
  ],
};
const recall = (m: Record<string, number>): RecallOf => (r) => (r in m ? m[r] : null);
const steps = (p: Phi2Progress, id: string, n: number, at = T0) => {
  let q = p;
  for (const s of (['meet', 'hear', 'say', 'use'] as const).slice(0, n)) q = passStep(q, id, s, at);
  return q;
};

describe('strength and steps', () => {
  it('earns 20 per step and 20 for the scene, times recall today', () => {
    let p = steps(emptyProgress(), 'a.one', 3);
    let v = view(MINI, p, recall({ 'item:a1': 1, 'item:a2': 0.9 }), { adult: false });
    expect(v.byId['a.one'].step).toBe(3);
    expect(v.byId['a.one'].strength).toBe(Math.round(60 * 0.95));
    p = passStep(steps(p, 'a.one', 4), 'a.one', 'scene', T0);
    v = view(MINI, p, recall({ 'item:a1': 1, 'item:a2': 1 }), { adult: false });
    expect(v.byId['a.one'].strength).toBe(100);
    expect(v.byId['a.one'].mode).toBe('strong');
    expect(v.canDos).toBe(1);
  });
  it('never passes 80% without the scene', () => {
    const v = view(MINI, steps(emptyProgress(), 'a.one', 4), recall({ 'item:a1': 1, 'item:a2': 1 }), { adult: false });
    expect(v.byId['a.one'].strength).toBe(80);
    expect(v.byId['a.one'].mode).toBe('growing');
  });
  it('counts a ref never met as forgotten once the topic is started', () => {
    const v = view(MINI, steps(emptyProgress(), 'a.one', 1), recall({ 'item:a1': 1 }), { adult: false });
    expect(v.byId['a.one'].recall).toBe(0.5);
  });
  it('is fading when recall drops below 0.70', () => {
    const p = steps(emptyProgress(), 'a.one', 4);
    expect(view(MINI, p, recall({ 'item:a1': 0.69, 'item:a2': 0.69 }), { adult: false }).byId['a.one'].mode).toBe('fading');
    expect(view(MINI, p, recall({ 'item:a1': 0.7, 'item:a2': 0.7 }), { adult: false }).byId['a.one'].mode).toBe('growing');
  });
  it('credits the four steps on a test-out, never the scene', () => {
    const v = view(MINI, testOut(emptyProgress(), 'a.one', T0), recall({ 'item:a1': 1, 'item:a2': 1 }), { adult: false });
    expect(v.byId['a.one'].step).toBe(4);
    expect(v.canDos).toBe(0);
  });
});

describe('opening', () => {
  it('opens Level 1 from the start and the next level as what it needs reaches 60%', () => {
    let p = emptyProgress();
    let v = view(MINI, p, recall({}), { adult: false });
    expect(v.byId['a.one'].open && v.byId['b.one'].open).toBe(true);
    expect(v.byId['a.two'].open).toBe(false);
    expect(v.byId['a.two'].waitingOn).toEqual(['a.one']);
    p = steps(p, 'a.one', 3);
    v = view(MINI, p, recall({ 'item:a1': 1, 'item:a2': 1 }), { adult: false });
    expect(v.byId['a.two'].open).toBe(true);
    // b.two needs b.one (the core below) and a.one (named)
    expect(v.byId['b.two'].waitingOn).toEqual(['b.one']);
  });
  it('opens a whole level at once when you reach it, and a fundamental always', () => {
    const p = passLevel(emptyProgress(), 1, T0);
    const v = view(MINI, p, recall({}), { adult: false });
    expect(v.byId['a.two'].open && v.byId['b.two'].open).toBe(true);
    const g: GridData = { ...MINI, topics: MINI.topics.map((t) => (t.id === 'a.three' ? { ...t, fundamental: true } : t)) };
    const w = view(g, emptyProgress(), recall({}), { adult: false });
    expect(w.byId['a.three'].open).toBe(true);
    expect(w.levels[2].core).toBe(0);
  });
  it('lets any step be passed in any order', () => {
    const p = passStep(emptyProgress(), 'a.one', 'use', T0);
    const v = view(MINI, p, recall({ 'item:a1': 1, 'item:a2': 1 }), { adult: false });
    expect(v.byId['a.one'].strength).toBe(20);
    expect(next(v, p, { adult: false })).toMatchObject({ topic: 'a.one', step: 'meet' });
  });
  it('never closes a topic again once opened, even when what it needs fades', () => {
    let p = steps(emptyProgress(), 'a.one', 3);
    const v = view(MINI, p, recall({ 'item:a1': 1, 'item:a2': 1 }), { adult: false });
    p = recordOpened(p, v.newlyOpened, T0);
    const later = view(MINI, p, recall({ 'item:a1': 0.1, 'item:a2': 0.1 }), { adult: false });
    expect(later.byId['a.two'].open).toBe(true);
    expect(later.newlyOpened).not.toContain('a.two');
  });
  it('opens at most one level above your level', () => {
    let p = steps(steps(emptyProgress(), 'a.one', 4), 'a.two', 4);
    const r = recall({ 'item:a1': 1, 'item:a2': 1, 'item:a3': 1 });
    p = recordOpened(p, view(MINI, p, r, { adult: false }).newlyOpened, T0);
    const v = view(MINI, p, r, { adult: false });
    expect(v.currentLevel).toBe(1);
    expect(v.byId['a.three'].open).toBe(false);
    expect(v.byId['a.three'].blockedBy).toBe('level');
  });
  it('leaves 18+ topics out entirely when the setting is off', () => {
    expect(view(MINI, emptyProgress(), recall({}), { adult: false }).byId['b.side']).toBeUndefined();
    expect(view(MINI, emptyProgress(), recall({}), { adult: true }).byId['b.side']).toBeDefined();
  });
});

describe('levels', () => {
  it('opens the level scene once every core topic is at step 4, and moves you up when it is passed', () => {
    let p = steps(steps(emptyProgress(), 'a.one', 4), 'b.one', 3);
    const r = recall({ 'item:a1': 1, 'item:a2': 1, 'item:b1': 1 });
    expect(view(MINI, p, r, { adult: false }).levels[0].sceneOpen).toBe(false);
    p = steps(p, 'b.one', 4);
    const v = view(MINI, p, r, { adult: false });
    expect(v.levels[0]).toMatchObject({ ready: 2, core: 2, sceneOpen: true, passed: false });
    expect(next(v, p, { adult: false }).kind).toBe('level-scene');
    p = passLevel(p, 1, T0);
    expect(currentLevel(MINI, p)).toBe(2);
  });
  it('side topics never block a level', () => {
    const v = view(MINI, emptyProgress(), recall({}), { adult: true });
    expect(v.levels[1].core).toBe(2);
  });
});

describe('Next', () => {
  it('walks the path in order, warms up what is fading first, and carries on where you left off', () => {
    let p = emptyProgress();
    let v = view(MINI, p, recall({}), { adult: false });
    expect(next(v, p, { adult: false })).toMatchObject({ kind: 'topic', topic: 'a.one', step: 'meet', warmUp: [] });
    p = steps(p, 'a.one', 4, T0);
    p = passStep(p, 'b.one', 'meet', T0 + 1000);
    v = view(MINI, p, recall({ 'item:a1': 0.5, 'item:a2': 0.5, 'item:b1': 1 }), { adult: false });
    const n = next(v, p, { adult: false });
    expect(n.warmUp).toEqual(['a.one']);
    expect(n).toMatchObject({ kind: 'continue', topic: 'b.one', step: 'hear' });
    expect(n.reason).toMatch(/A one is fading/);
  });
  it('pulls trip themes forward', () => {
    const p = emptyProgress();
    const n = next(view(MINI, p, recall({}), { adult: false }), p, { adult: false, tripThemes: ['b'] });
    expect(n.topic).toBe('b.one');
  });
});

describe('the real grid', () => {
  it('is well formed: unique ids, known needs, every level has core topics, adult topics are optional', () => {
    const ids = new Set(GRID.topics.map((t) => t.id));
    expect(ids.size).toBe(GRID.topics.length);
    for (const t of GRID.topics) {
      for (const n of t.needs) expect(ids.has(n)).toBe(true);
      if (t.adult) expect(t.side).toBe(true);
    }
    for (const l of GRID.levels) expect(GRID.topics.some((t) => t.level === l.num && !t.side && !t.fundamental)).toBe(true);
  });
  const COURSE = 'public/content/course.json';
  it.skipIf(!existsSync(COURSE))('covers every word and pattern in the course exactly once', () => {
    const course = JSON.parse(readFileSync(COURSE, 'utf-8'));
    const refs = GRID.topics.flatMap((t) => t.refs);
    expect(new Set(refs).size).toBe(refs.length);
    const want = [...course.items.map((i: { id: string }) => `item:${i.id}`), ...course.patterns.map((p: { id: string }) => `pattern:${p.id}`)].sort();
    expect([...refs].sort()).toEqual(want);
  });
  it('a brand-new learner can open every topic eventually, walking only core topics and level scenes', () => {
    let p = emptyProgress();
    const all: Record<string, number> = Object.fromEntries(GRID.topics.flatMap((t) => t.refs).map((r) => [r, 1]));
    for (let round = 0; round < 40; round++) {
      const v = view(GRID, p, recall(all), { adult: true });
      p = recordOpened(p, v.newlyOpened, T0);
      for (const t of v.topics) if (t.open && t.step < 4) p = steps(p, t.topic.id, 4);
      for (const l of v.levels) if (l.sceneOpen && !l.passed) p = passLevel(p, l.level.num, T0);
    }
    const v = view(GRID, p, recall(all), { adult: true });
    expect(v.topics.filter((t) => !t.open).map((t) => t.topic.id)).toEqual([]);
    expect(v.currentLevel).toBe(GRID.levels.length);
    expect(RULES.OPEN_AT).toBe(60);
  });
});

describe('a topic with no conversation of its own', () => {
  const t = GRID.topics.find((x) => x.id === 'numbers.prices')!;
  const known = (r: string) => (t.refs.includes(r) ? 1 : null);
  it('is finished at four steps: full strength, and nothing sends you to a scene that is not there', () => {
    expect(t.scenes).toEqual([]);
    let p: Phi2Progress = emptyProgress();
    for (const s of ['meet', 'hear', 'say'] as const) p = passStep(p, t.id, s, T0);
    expect(view(GRID, p, known, { adult: false }).byId[t.id].strength).toBe(60);
    p = passStep(p, t.id, 'use', T0);
    expect(view(GRID, p, known, { adult: false }).byId[t.id].strength).toBe(100);
    expect(nextStep(whole(t, p.topics[t.id]))).toBeNull();
    // worked out, not written: the saved progress has no scene in it
    expect(p.topics[t.id].scene).toBeUndefined();
  });
  it('is never what Next suggests a scene for', () => {
    let p: Phi2Progress = emptyProgress();
    for (const x of GRID.topics) for (const s of ['meet', 'hear', 'say', 'use'] as const) p = passStep(p, x.id, s, T0);
    for (const l of GRID.levels) {
      const n = next(view(GRID, p, () => 1, { adult: true }), p, { adult: true });
      if (n.step === 'scene' && n.topic) expect(GRID.topics.find((x) => x.id === n.topic)!.scenes.length).toBeGreaterThan(0);
      p = passLevel(p, l.num, T0);
    }
  });
});

describe('the fundamentals', () => {
  it('are four ladders over real words, each its own topic off the trail', () => {
    const all = new Set(GRID.topics.flatMap((t) => t.refs));
    expect(FUNDAMENTALS.map((f) => f.topic).sort()).toEqual(GRID.topics.filter((t) => t.fundamental).map((t) => t.id).sort());
    for (const f of FUNDAMENTALS) for (const r of f.rungs) for (const x of r.refs) expect(all.has(x), x).toBe(true);
  });
  it('reach stops at the first rung not known', () => {
    const f = FUNDAMENTALS[0];
    expect(reachOf(f, () => false)).toBe(0);
    expect(reachOf(f, (r) => f.rungs[0].refs.includes(r) || f.rungs[2].refs.includes(r))).toBe(1);
    expect(reachOf(f, () => true)).toBe(f.rungs.length);
  });
});
