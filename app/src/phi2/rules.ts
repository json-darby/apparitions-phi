// Phi 2 rules: pure functions from (grid, stored progress, recall) to what every screen shows.
// Nothing here reads storage or the clock: callers pass recall in, so the rules are exact and testable.

import {
  RULES, STEPS, type GridData, type GridTopic, type LevelView, type NextPlan, type Phi2Progress, type Step,
  type TopicMode, type TopicProgress, type TopicView,
} from './types';

export interface ViewOptions {
  /** the 18+ setting: adult topics are left out entirely when it is off */
  adult: boolean;
  /** themes the learner picked for an upcoming trip, pulled forward by Next */
  tripThemes?: string[];
}

/** Recall today for one content ref (mean over its cards), or null when the learner has no cards for it. */
export type RecallOf = (ref: string) => number | null;

export interface Phi2View {
  topics: TopicView[];
  byId: Record<string, TopicView>;
  levels: LevelView[];
  /** the level you are working in, 1..5 */
  currentLevel: number;
  canDos: number;
  total: number;
  /** topics that opened just now: the caller records `opened` so they never close again */
  newlyOpened: string[];
}

const emptyTopic = (): TopicProgress => ({ steps: {} });

export function stepsPassed(p: TopicProgress | undefined): number {
  if (!p) return 0;
  if (p.testedOut) return STEPS.length;
  let n = 0;
  for (const s of STEPS) if (p.steps[s]) n++;
  return n;
}

/**
 * A topic's progress with the scene settled. Some topics (counting, tones, small talk) have no conversation of their own:
 * their four steps are the whole of it. Worked out when read and never stored, so a scene added later is still there to play.
 */
export function whole(t: Pick<GridTopic, 'scenes'>, p: TopicProgress | undefined): TopicProgress | undefined {
  return p && !p.scene && !t.scenes.length && stepsPassed(p) === STEPS.length ? { ...p, scene: p.touched ?? 1 } : p;
}

/** 0..5: the four steps, then the scene. */
export function stepOf(p: TopicProgress | undefined): number {
  return stepsPassed(p) + (p?.scene ? 1 : 0);
}

/** The next thing to do on a topic: the first step not passed, then its scene, then nothing. */
export function nextStep(p: TopicProgress | undefined): Step | 'scene' | null {
  if (!p?.testedOut) for (const s of STEPS) if (!p?.steps[s]) return s;
  return p?.scene ? null : 'scene';
}

/** The ceiling the steps have earned (0..100), before forgetting is taken into account. */
export function ceilingOf(p: TopicProgress | undefined): number {
  return RULES.STEP_POINTS * stepsPassed(p) + (p?.scene ? RULES.SCENE_POINTS : 0);
}

/** Average recall over a topic's refs that have cards; refs never met count as 0 once the topic is started. */
export function topicRecall(t: GridTopic, recallOf: RecallOf, started: boolean): number {
  if (!t.refs.length) return 0;
  let sum = 0;
  let n = 0;
  for (const r of t.refs) {
    const v = recallOf(r);
    if (v === null) {
      if (started) n++;
      continue;
    }
    sum += Math.max(0, Math.min(1, v));
    n++;
  }
  return n ? sum / n : 0;
}

/** The core topics in the same theme one level below: always needed, so a theme is walked in order. */
export function coreBelow(grid: GridData, t: GridTopic): GridTopic[] {
  return grid.topics.filter((x) => x.theme === t.theme && x.level === t.level - 1 && !x.side && !x.fundamental);
}

export function needsOf(grid: GridData, t: GridTopic): string[] {
  const ids = new Set([...coreBelow(grid, t).map((x) => x.id), ...t.needs]);
  ids.delete(t.id);
  // the fundamentals are suggested alongside, never a gate
  return [...ids].filter((id) => !grid.topics.find((x) => x.id === id)?.fundamental);
}

/** 1 + the number of level scenes passed in a row from Level 1. */
export function currentLevel(grid: GridData, progress: Phi2Progress): number {
  let lvl = 1;
  for (const l of grid.levels) {
    if (progress.levels[String(l.num)]?.scene && l.num === lvl) lvl++;
  }
  return Math.min(lvl, grid.levels.length);
}

function modeOf(open: boolean, step: number, recall: number, strength: number): TopicMode {
  if (!open) return 'locked';
  if (step === 0) return 'open';
  if (recall < RULES.FADING_BELOW) return 'fading';
  if (step >= 5 && strength >= 80) return 'strong'; // strong means the can-do is earned, not just 80%
  return 'growing';
}

export function view(grid: GridData, progress: Phi2Progress, recallOf: RecallOf, opts: ViewOptions): Phi2View {
  const level = currentLevel(grid, progress);
  const visible = grid.topics.filter((t) => opts.adult || !t.adult);
  const base: Record<string, { step: number; recall: number; strength: number; met: number }> = {};
  for (const t of visible) {
    const p = whole(t, progress.topics[t.id]);
    const step = stepOf(p);
    const recall = topicRecall(t, recallOf, step > 0);
    const met = t.refs.length ? t.refs.filter((r) => recallOf(r) !== null).length / t.refs.length : 0;
    base[t.id] = { step, recall, strength: Math.round(ceilingOf(p) * recall), met };
  }
  const newlyOpened: string[] = [];
  const topics: TopicView[] = visible.map((t) => {
    const p = progress.topics[t.id];
    const b = base[t.id];
    let open = !!p?.opened;
    let waitingOn: string[] = [];
    let blockedBy: 'level' | null = null;
    if (!open) {
      // everything in a level you have reached is open at once: start anywhere, in any order
      if (t.fundamental || t.level <= level) open = true;
      else if (t.level > level + RULES.REACH) blockedBy = 'level';
      else {
        waitingOn = needsOf(grid, t).filter((id) => base[id] && base[id].strength < RULES.OPEN_AT);
        open = waitingOn.length === 0;
      }
      if (open) newlyOpened.push(t.id);
    }
    return { topic: t, open, step: b.step, recall: b.recall, strength: b.strength, met: b.met, mode: modeOf(open, b.step, b.recall, b.strength), waitingOn, blockedBy };
  });
  const byId = Object.fromEntries(topics.map((v) => [v.topic.id, v]));
  const levels: LevelView[] = grid.levels.map((l) => {
    const core = topics.filter((v) => v.topic.level === l.num && !v.topic.side && !v.topic.fundamental);
    const ready = core.filter((v) => v.step >= RULES.SCENE_STEPS).length;
    const lp = progress.levels[String(l.num)];
    return {
      level: l, current: l.num === level, passed: !!lp?.scene, legendary: !!lp?.legendary,
      ready, core: core.length,
      sceneOpen: l.num <= level && core.length > 0 && ready === core.length,
      strength: core.length ? Math.round(core.reduce((s, v) => s + v.strength, 0) / core.length) : 0,
    };
  });
  return {
    topics, byId, levels, currentLevel: level,
    canDos: topics.filter((v) => v.step >= 5).length, total: topics.length, newlyOpened,
  };
}

const title = (v: TopicView) => v.topic.title;

/** What the Next card does, and why. The first rule that applies wins; the reason is always shown. */
export function next(v: Phi2View, progress: Phi2Progress, opts: ViewOptions): NextPlan {
  const lvl = v.currentLevel;
  const warm = v.topics
    .filter((t) => t.mode === 'fading' && t.topic.level <= lvl)
    .sort((a, b) => a.recall - b.recall)
    .slice(0, 2);
  const warmUp = warm.map((t) => t.topic.id);
  const lead = warm.length ? `${warm.map(title).join(' and ')} ${warm.length > 1 ? 'are' : 'is'} fading, so a short warm-up comes first. Then ` : '';
  const say = (s: string) => (lead ? lead + s.charAt(0).toLowerCase() + s.slice(1) : s);

  // 1. carry on where you left off
  const touched = v.topics
    .filter((t) => t.open && !t.topic.fundamental && t.step >= 1 && t.step < 5 && progress.topics[t.topic.id]?.touched && t.topic.level <= lvl + 1)
    .sort((a, b) => (progress.topics[b.topic.id]!.touched ?? 0) - (progress.topics[a.topic.id]!.touched ?? 0))[0];
  if (touched && touched.step < RULES.SCENE_STEPS) {
    return { warmUp, kind: 'continue', topic: touched.topic.id, step: nextStep(progress.topics[touched.topic.id]), reason: say(`Carry on with ${title(touched)}, where you left off.`) };
  }
  // 2. the level scene, as soon as it opens
  const here = v.levels.find((l) => l.level.num === lvl);
  if (here && here.sceneOpen && !here.passed) {
    return { warmUp, kind: 'level-scene', topic: null, step: 'scene', reason: say(`Every core topic in Level ${lvl} is ready: time for "${here.level.scene.title}".`) };
  }
  const candidates = v.topics
    .filter((t) => t.open && t.topic.level === lvl && !t.topic.side && !t.topic.fundamental && t.step < RULES.SCENE_STEPS)
    .sort((a, b) => a.topic.order - b.topic.order);
  // 3. a trip coming up pulls its themes forward
  if (opts.tripThemes?.length) {
    const trip = candidates.find((t) => opts.tripThemes!.includes(String(t.topic.theme)));
    if (trip) return { warmUp, kind: 'topic', topic: trip.topic.id, step: nextStep(progress.topics[trip.topic.id]), reason: say(`${title(trip)} is next for your trip.`) };
  }
  // 4. the next footprint on the path
  const first = candidates[0];
  if (first) {
    const started = first.step > 0;
    return { warmUp, kind: 'topic', topic: first.topic.id, step: nextStep(progress.topics[first.topic.id]),
      reason: say(started ? `${title(first)} is the next footprint to finish.` : `${title(first)} is the next footprint on the path.`) };
  }
  // 5. topics whose own scene is left
  const scene = v.topics
    .filter((t) => t.open && !t.topic.fundamental && t.topic.level === lvl && t.step === RULES.SCENE_STEPS)
    .sort((a, b) => a.topic.order - b.topic.order)[0];
  if (scene) return { warmUp, kind: 'topic', topic: scene.topic.id, step: 'scene', reason: say(`${title(scene)}'s scene is waiting: pass it to earn the can-do.`) };
  return { warmUp, kind: 'done', topic: null, step: null, reason: lead ? lead + 'you are all caught up.' : 'You are all caught up for now.' };
}

/** Record what just opened (opened never changes again). Returns a new progress object, or the same one if nothing changed. */
export function recordOpened(progress: Phi2Progress, ids: string[], at: number): Phi2Progress {
  if (!ids.length) return progress;
  const topics = { ...progress.topics };
  for (const id of ids) topics[id] = { ...(topics[id] ?? emptyTopic()), opened: topics[id]?.opened ?? at };
  return { ...progress, topics };
}

export function passStep(progress: Phi2Progress, id: string, step: Step | 'scene', at: number): Phi2Progress {
  const cur = progress.topics[id] ?? emptyTopic();
  const upd: TopicProgress = step === 'scene' ? { ...cur, scene: cur.scene ?? at, touched: at } : { ...cur, steps: { ...cur.steps, [step]: cur.steps[step] ?? at }, touched: at };
  return { ...progress, topics: { ...progress.topics, [id]: upd } };
}

export function testOut(progress: Phi2Progress, id: string, at: number): Phi2Progress {
  const cur = progress.topics[id] ?? emptyTopic();
  return { ...progress, topics: { ...progress.topics, [id]: { ...cur, testedOut: cur.testedOut ?? at, touched: at } } };
}

export function passLevel(progress: Phi2Progress, level: number, at: number, legendary = false): Phi2Progress {
  const cur = progress.levels[String(level)] ?? {};
  const upd = legendary ? { ...cur, legendary: cur.legendary ?? at } : { ...cur, scene: cur.scene ?? at };
  return { ...progress, levels: { ...progress.levels, [String(level)]: upd } };
}
