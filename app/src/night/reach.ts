// Is this recording here yet? A conversation asks before it plays one: on a very weak signal a clip that never comes must
// not hold up the talk, and a line that has been overtaken must not start late over the one that came after it.

/** how long a line is waited for before the talk goes on without its sound, ms */
export const PATIENCE = 2500;
const here = new Set<string>(), coming = new Map<string, Promise<boolean>>();

/** true once the clip is on this device, false when it is not there or does not come in time. It goes on arriving all the same, for the next time */
export function reach(url: string, ms = PATIENCE, get: (u: string) => Promise<{ ok: boolean; arrayBuffer(): Promise<unknown> }> = (u) => fetch(u)): Promise<boolean> {
  if (here.has(url)) return Promise.resolve(true); let p = coming.get(url);
  if (!p) { p = get(url).then(async (r) => { if (!r.ok) return false; await r.arrayBuffer(); here.add(url); return true; }).catch(() => false).finally(() => coming.delete(url)); coming.set(url, p); }
  let clock: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<boolean>((r) => { clock = setTimeout(() => r(false), ms); })]).finally(() => clearTimeout(clock));
}
