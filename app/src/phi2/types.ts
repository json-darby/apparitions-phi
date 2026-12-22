// Phi 2: levels, themes and topics, and the learner's progress through them.
// The grid is content (generated, read-only). Progress is the only thing stored; everything a screen shows
// (strength, open, fading, level, Next) is computed from progress, the grid and the FSRS cards.

export type ThemeId = 'sounds' | 'numbers' | 'stay' | 'eat' | 'move' | 'buy' | 'people';

export interface GridTopic {
  /** permanent id, e.g. "numbers.clock" */
  id: string;
  theme: ThemeId | string;
  level: number;
  title: string;
  /** optional add-on: never needed to level up */
  side: boolean;
  /** behind the 18+ setting */
  adult: boolean;
  /** a tool used everywhere (counting, money, time, days): always open, kept off the trail, never needed for a level */
  fundamental?: boolean;
  /** topics that must reach OPEN_AT first (the core topics below in the same theme are added automatically) */
  needs: string[];
  /** content refs taught in this topic: "item:<id>", "pattern:<id>" */
  refs: string[];
  /** conversation (task) ids that serve as this topic's scene */
  scenes: string[];
  /** position in the grid: the footprint order within a level */
  order: number;
}

export interface GridLevel {
  num: number;
  name: string;
  promise: string;
  scene: { id: string; title: string; tasks: string[] };
}

export interface GridData {
  levels: GridLevel[];
  themes: { id: string; name: string }[];
  topics: GridTopic[];
}

/** The four practice steps; the fifth step is the scene. */
export const STEPS = ['meet', 'hear', 'say', 'use'] as const;
export type Step = (typeof STEPS)[number];

export interface TopicProgress {
  /** when it first opened; it never closes again */
  opened?: number;
  /** when each step was passed */
  steps: Partial<Record<Step, number>>;
  /** when the topic's scene was passed: the can-do */
  scene?: number;
  /** when the learner tested out (credits the four steps, never the scene) */
  testedOut?: number;
  /** last time the learner worked on it, for "carry on where you left off" */
  touched?: number;
}

export interface LevelProgress {
  /** parts of the level scene finished so far, so a long evening can be left and picked up */
  parts?: number;
  /** when the level scene was passed: the next level opens */
  scene?: number;
  /** when the legendary run (full speed, no help) was passed */
  legendary?: number;
}

/** Stored in kv under PROGRESS_KEY. Small, versioned, and carried by save files like every kv row. */
export interface Phi2Progress {
  v: 1;
  topics: Record<string, TopicProgress>;
  levels: Record<string, LevelProgress>;
  /** set once when Phi 1 progress was carried over */
  migrated?: { at: number; from: string };
}

export const PROGRESS_KEY = 'phi2.progress';
export const emptyProgress = (): Phi2Progress => ({ v: 1, topics: {}, levels: {} });

/** Every number the rules use, in one place. */
export const RULES = {
  /** strength each of the four steps adds */
  STEP_POINTS: 20,
  /** strength the scene adds; only the scene takes a topic past 80% */
  SCENE_POINTS: 20,
  /** a topic opens when every topic it needs is at least this strong (0..100) */
  OPEN_AT: 60,
  /** a started topic whose recall drops below this is fading */
  FADING_BELOW: 0.7,
  /** core topics must reach this many steps before the level scene opens */
  SCENE_STEPS: 4,
  /** how far above your level a topic may open early */
  REACH: 1,
  /** Phi 1 cards at least this strong credit a step when moving over */
  MIGRATE_RECALL: 0.8,
  /** share of a topic's words already met for Phi 1 progress to credit Meet (the rest are met when it starts) */
  MIGRATE_MET: 2 / 3,
} as const;

export type TopicMode = 'locked' | 'open' | 'growing' | 'fading' | 'strong';

/** One topic as a screen sees it. */
export interface TopicView {
  topic: GridTopic;
  open: boolean;
  /** steps passed, 0..5 (5 = scene passed) */
  step: number;
  /** average recall today over the topic's cards, 0..1 (0 when nothing is started) */
  recall: number;
  /** 0..100 */
  strength: number;
  /** share of the topic's words and patterns already met (have cards), 0..1: shows old progress on the path */
  met: number;
  mode: TopicMode;
  /** what it still needs before it opens, as topic ids (empty when open) */
  waitingOn: string[];
  /** why it can't open yet beyond its needs: "level" when it is more than REACH above your level */
  blockedBy: 'level' | null;
}

export interface LevelView {
  level: GridLevel;
  /** 1..5, the level you are working in */
  current: boolean;
  passed: boolean;
  legendary: boolean;
  /** core topics at step >= SCENE_STEPS, of all core topics */
  ready: number;
  core: number;
  /** the level scene can be played */
  sceneOpen: boolean;
  /** mean strength of the core topics, 0..100 */
  strength: number;
}

export type NextKind = 'continue' | 'level-scene' | 'topic' | 'done';

export interface NextPlan {
  /** faded topics to refresh first (a short warm-up of their due cards), weakest first */
  warmUp: string[];
  kind: NextKind;
  /** the topic to work on, when there is one */
  topic: string | null;
  /** what to do on it: the next step, or its scene */
  step: Step | 'scene' | null;
  /** plain words for the card: why this is next */
  reason: string;
}
