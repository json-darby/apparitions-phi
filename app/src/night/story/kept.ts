// Where the story is kept, and when each night opens. The save is a key of its own beside everything else, so nothing
// already on anybody's device is touched. A night opens when you know most of the words it uses, never on a date.
import type { Store } from '../../db/store';
import { STORY, type Kept } from './run';

const KEY = 'two-nights', PHOTOS = 'two-nights-photos';
/** the share of a night's course words you have met before it opens. The rest come on their own cards */
export const ENOUGH = 0.7;

export function load(store: Pick<Store, 'get'>): Kept | null {
  const k = store.get<Kept | null>(KEY, null); if (!k || !k.choice || !Array.isArray(k.flags)) return null;
  // the script can grow: a place that is no longer there goes back to the start of its scene, never past the end
  const scene = Math.max(0, Math.min(k.scene | 0, STORY.scenes.length)), s = STORY.scenes[scene]; return { ...k, scene, step: s && k.step < s.steps.length ? Math.max(0, k.step | 0) : 0, photos: k.photos ?? [], sent: k.sent ?? {} };
}
export const save = (store: Pick<Store, 'set'>, k: Kept) => store.set(KEY, k);
export const photosOf = (store: Pick<Store, 'get'>) => store.get<Record<string, string>>(PHOTOS, {});
export const keepPhoto = (store: Pick<Store, 'get' | 'set'>, id: string, url: string) => store.set(PHOTOS, { ...photosOf(store), [id]: url });

/** the course words a night uses. Night two takes the morning after with it */
export const wordsOf = (night: 1 | 2): string[] => [...new Set(STORY.scenes.filter((s) => (night === 1 ? s.night === 1 : s.night > 1)).flatMap((s) => s.words).filter((w) => !w.startsWith('own:')))];
export interface Ready { known: number; of: number; open: boolean; /** what to learn next, in the order the night uses it */ left: string[] }
export function ready(night: 1 | 2, met: (item: string) => boolean): Ready {
  const all = wordsOf(night), left = all.filter((w) => !met(w)), known = all.length - left.length; return { known, of: all.length, left, open: known >= Math.ceil(all.length * ENOUGH) };
}
/** the first scene of night two: the story stops in front of it until it is open */
export const SECOND = STORY.scenes.findIndex((s) => s.night === 2);
export const waits = (k: Kept, met: (item: string) => boolean) => k.scene === SECOND && k.step === 0 && !ready(2, met).open;
