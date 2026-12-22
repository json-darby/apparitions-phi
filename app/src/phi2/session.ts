// One step of one topic, run on an existing practice screen: which content it covers, and how its result is
// recorded. Screens pass ?topic=<id>&step=<meet|hear|say|use|scene> (or ?level=<n> for a level scene).

import type { Store } from '../db/store';
import type { Engine } from '../engine/engine';
import { GRID } from './grid.data';
import { loadPhi2, readProgress, writeProgress } from './progress';
import { passLevel, passStep } from './rules';
import { emptyProgress, type GridTopic, type Step } from './types';

/** Meet brings this many new words at a time, so there is something to play with after a couple of minutes. */
export const MEET_SET = 7;

/** A step passes at this share of first tries right (Meet passes by meeting every card). */
export const PASS_AT = 0.8;

export type StepName = Step | 'scene';
export const STEP_TITLE: Record<StepName, string> = { meet: 'Meet', hear: 'Hear', say: 'Say', use: 'Use', scene: 'Scene' };

export interface TopicStep {
  topic: GridTopic;
  step: StepName;
}

export function topicById(id: string | null | undefined): GridTopic | undefined {
  return id ? GRID.topics.find((t) => t.id === id) : undefined;
}

/** The ?topic=&step= of a practice screen, when it is running a topic step. */
export function topicStepFrom(query: URLSearchParams): TopicStep | null {
  const topic = topicById(query.get('topic'));
  const step = query.get('step') as StepName | null;
  if (!topic || !step || !['meet', 'hear', 'say', 'use', 'scene'].includes(step)) return null;
  return { topic, step };
}

export const topicRefs = (t: GridTopic) => new Set(t.refs);

/** Refs from other started topics, for Use: the new topic mixed with what came before it. */
export function earlierRefs(store: Store, t: GridTopic): Set<string> {
  const p = readProgress(store) ?? emptyProgress();
  const out = new Set<string>();
  for (const o of GRID.topics) {
    if (o.id === t.id || o.level > t.level || !p.topics[o.id]?.steps.meet) continue;
    for (const r of o.refs) out.add(r);
  }
  return out;
}

/** Topics with their own screens, and the steps those screens run. */
export const GAMES: Record<string, { to: string; steps: StepName[] }> = {
  'buy.how-much': { to: '/stall', steps: ['hear', 'say', 'use'] },
  'numbers.clock': { to: '/clock', steps: ['meet', 'hear', 'say', 'use'] },
};

/** One of the topic's conversations: finishing any of them passes the scene. */
export const sceneHref = (t: GridTopic, task: string) => `/street/talk/${task}?topic=${encodeURIComponent(t.id)}&step=scene`;

/** The screen URL for a step. */
export function stepHref(t: GridTopic, step: StepName): string {
  const q = `topic=${encodeURIComponent(t.id)}&step=${step}`;
  const own = GAMES[t.id];
  if (own?.steps.includes(step)) return `${own.to}?${q}`;
  switch (step) {
    case 'meet': return `/new?${q}`;
    case 'hear': return `/ears?${q}`;
    case 'say': return `/practice?${q}`;
    case 'use': return `/practice?${q}`;
    case 'scene': return t.scenes[0] ? sceneHref(t, t.scenes[0]) : `/topic/${t.id}`;
  }
}

/**
 * Record a finished step. Passing needs PASS_AT of first tries right (score 0..1); Meet and a passed scene always
 * count. Returns whether it passed. Safe to call twice: a passed step keeps its first date.
 */
export function finishStep(store: Store, engine: Engine, adult: boolean, ts: TopicStep, score: number, at = Date.now()): boolean {
  const passed = ts.step === 'meet' || ts.step === 'scene' ? score >= 1 : score >= PASS_AT;
  // make sure the row exists (and a Phi 1 learner has been moved over) before writing
  const { progress } = loadPhi2(store, engine, { adult }, at);
  let p = progress;
  const cur = p.topics[ts.topic.id];
  p = { ...p, topics: { ...p.topics, [ts.topic.id]: { ...(cur ?? { steps: {} }), touched: at } } };
  if (passed) p = passStep(p, ts.topic.id, ts.step, at);
  writeProgress(store, p);
  return passed;
}

/** The conversations a level's scene runs through, in order (18+ ones only when that setting is on). */
export function scenePartsOf(level: number, adult: boolean, isAdult: (task: string) => boolean): string[] {
  return (GRID.levels.find((l) => l.num === level)?.scene.tasks ?? []).filter((t) => adult || !isAdult(t));
}

export const partHref = (task: string, level: number) => `/street/talk/${task}?level=${level}`;

/** One conversation of a level scene is done. The scene passes with its last; until then the count is kept. */
export function finishScenePart(store: Store, engine: Engine, adult: boolean, level: number, part: number, of: number, at = Date.now()): boolean {
  const { progress } = loadPhi2(store, engine, { adult }, at);
  const key = String(level);
  const cur = progress.levels[key] ?? {};
  // playing an earlier part again changes nothing
  const parts = Math.min(of, part === (cur.parts ?? 0) ? part + 1 : (cur.parts ?? 0));
  const next = { ...progress, levels: { ...progress.levels, [key]: { ...cur, parts } } };
  writeProgress(store, parts >= of ? passLevel(next, level, at) : next);
  return parts >= of;
}
