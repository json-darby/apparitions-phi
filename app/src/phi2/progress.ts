// Phi 2 progress on the device: one kv row (PROGRESS_KEY), so save files, backups and older saves keep working
// unchanged. Moving a Phi 1 learner over is additive: it writes that one row and never changes a card or a log row,
// so undoing it is deleting the row.

import type { Store } from '../db/store';
import type { Engine } from '../engine/engine';
import { GRID } from './grid.data';
import { recordOpened, view, type Phi2View, type RecallOf, type ViewOptions } from './rules';
import { PROGRESS_KEY, RULES, emptyProgress, type GridData, type Phi2Progress, type Step, type TopicProgress } from './types';

/** One card as migration sees it. */
export interface CardRecall {
  skill: string;
  recall: number;
}

/**
 * Phi 1 progress, carried over from evidence only:
 * - Meet: at least MIGRATE_MET of the topic's words and patterns have been met (the rest are met when it starts).
 * - Hear / Say: the met ones have that skill's card, and those average at least MIGRATE_RECALL today.
 * Use and every scene are never credited: they are played once in Phi 2.
 */
export function migrateFromCards(grid: GridData, cardsOf: (ref: string) => CardRecall[], at: number): Phi2Progress {
  const out = emptyProgress();
  let credited = 0;
  for (const t of grid.topics) {
    if (!t.refs.length) continue;
    const cards = t.refs.map(cardsOf).filter((c) => c.length > 0);
    if (cards.length / t.refs.length < RULES.MIGRATE_MET) continue;
    const steps: Partial<Record<Step, number>> = { meet: at };
    for (const skill of ['hear', 'say'] as const) {
      const per = cards.map((cs) => cs.filter((c) => c.skill === skill));
      if (per.filter((cs) => cs.length > 0).length / t.refs.length < RULES.MIGRATE_MET) continue;
      const withSkill = per.filter((cs) => cs.length > 0);
      const mean = withSkill.reduce((s, cs) => s + cs.reduce((a, c) => a + c.recall, 0) / cs.length, 0) / withSkill.length;
      if (mean >= RULES.MIGRATE_RECALL) steps[skill] = at;
    }
    // steps are walked in order: Say only counts if Hear does
    if (!steps.hear) delete steps.say;
    const tp: TopicProgress = { steps };
    out.topics[t.id] = tp;
    credited++;
  }
  out.migrated = { at, from: credited ? 'phi1-cards' : 'none' };
  return out;
}

export function readProgress(store: Store): Phi2Progress | null {
  const p = store.get<Phi2Progress | null>(PROGRESS_KEY, null);
  return p && p.v === 1 ? p : null;
}

export function writeProgress(store: Store, p: Phi2Progress) {
  store.set(PROGRESS_KEY, p);
}

/** Recall today per content ref, from the memory engine (calibrated to this learner), cached for one pass. */
export function engineRecall(engine: Engine, store: Store, at?: number): RecallOf {
  const cache = new Map<string, number | null>();
  return (ref: string) => {
    if (cache.has(ref)) return cache.get(ref)!;
    const rows = store.cardsForRef(ref);
    // a card met but never yet tested is not forgotten: it counts as remembered until its first review
    const recall = (r: (typeof rows)[number]) => ((JSON.parse(r.state) as { reps?: number }).reps ? engine.recallChance(r, at) : 1);
    const v = rows.length ? rows.reduce((s, r) => s + recall(r), 0) / rows.length : null;
    cache.set(ref, v);
    return v;
  };
}

export function engineCards(engine: Engine, store: Store, at?: number): (ref: string) => CardRecall[] {
  return (ref: string) => store.cardsForRef(ref).map((r) => ({ skill: r.skill, recall: engine.recallChance(r, at) }));
}

/**
 * Progress and the computed view, without writing anything: safe while React renders. `write` is the row to save
 * afterwards (a Phi 1 learner moved over the first time, or topics that opened just now), or null.
 */
export function computePhi2(store: Store, engine: Engine, opts: ViewOptions, at: number, grid: GridData = GRID): { progress: Phi2Progress; view: Phi2View; write: Phi2Progress | null } {
  const stored = readProgress(store);
  let progress = stored ?? (store.allCards().length ? migrateFromCards(grid, engineCards(engine, store, at), at) : emptyProgress());
  const v = view(grid, progress, engineRecall(engine, store, at), opts);
  if (v.newlyOpened.length) progress = recordOpened(progress, v.newlyOpened, at);
  return { progress, view: v, write: !stored || v.newlyOpened.length ? progress : null };
}

/** The same, saving straight away: for handlers and effects, never during a render. */
export function loadPhi2(store: Store, engine: Engine, opts: ViewOptions, at: number, grid: GridData = GRID): { progress: Phi2Progress; view: Phi2View } {
  const r = computePhi2(store, engine, opts, at, grid);
  if (r.write) writeProgress(store, r.write);
  return { progress: r.progress, view: r.view };
}
