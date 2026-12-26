// The store of sounds: made once per session, in a worker where there is one, in short slices on the main thread where not.
import { Rng } from './dsp';
import { GROOVES, PARTS } from './grooves';
import { LOOPS, ROOMS, type Recipe } from './loops';
import { SHOTS } from './moments';

const ALL: Record<string, Recipe & { st?: boolean }> = { ...LOOPS, ...PARTS, ...SHOTS, ...GROOVES, ...ROOMS };
/** made here but heard nowhere in the ride: nothing in the scene would make them */
const UNHEARD = new Set([...Object.keys(PARTS), 'insects', 'rain', 'crackle', 'dog', 'gecko', 'siren']);
/** everything the ride itself needs, the first things you hear first */
export const NAMES = [...Object.keys(LOOPS), ...Object.keys(SHOTS), ...Object.keys(GROOVES)].filter((n) => !UNHEARD.has(n));
const seedOf = (name: string) => { let h = 11; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 99991; return h; };

export function make(name: string, sr: number): { sr: number; ch: Float32Array[] } {
  const q = ALL[name], rate = q.sr || sr, seed = seedOf(name), ch = [q.make(rate, new Rng(seed))]; if (q.wide) { const a = ch[0], n = a.length, h = Math.round(n * 0.47), b = new Float32Array(n); b.set(a.subarray(h)); b.set(a.subarray(0, h), n - h); ch.push(b); } else if (q.st) ch.push(q.make(rate, new Rng(seed + 1))); return { sr: rate, ch };
}

const store = new Map<string, AudioBuffer>(); let rate = 0;
function put(ctx: BaseAudioContext, name: string, m: { sr: number; ch: Float32Array[] }) { const b = ctx.createBuffer(m.ch.length, m.ch[0].length, m.sr); m.ch.forEach((c, i) => b.getChannelData(i).set(c)); store.set(name, b); }

function byWorker(ctx: BaseAudioContext, names: string[]) {
  return new Promise<boolean>((done) => {
    if (typeof Worker === 'undefined') return done(false);
    let w: Worker, t: ReturnType<typeof setTimeout>; const end = (ok: boolean) => { clearTimeout(t); try { w.terminate(); } catch { /* never started */ } done(ok); };
    try { w = new Worker(new URL('./bank.worker.ts', import.meta.url), { type: 'module' }); } catch { return done(false); }
    t = setTimeout(() => end(false), 6000); w.onerror = () => end(false);
    w.onmessage = (e: MessageEvent<{ name: string; sr: number; ch: Float32Array[] } | null>) => { clearTimeout(t); t = setTimeout(() => end(false), 6000); if (!e.data) return end(true); put(ctx, e.data.name, e.data); };
    w.postMessage({ names, sr: ctx.sampleRate });
  });
}
/** makes what is missing and returns the store, which fills up as it goes */
export async function bank(ctx: BaseAudioContext, names: readonly string[] = NAMES): Promise<Map<string, AudioBuffer>> {
  if (rate !== ctx.sampleRate) { store.clear(); rate = ctx.sampleRate; }
  const need = names.filter((n) => !store.has(n)); if (!need.length) return store;
  if (await byWorker(ctx, need)) return store;
  let t = performance.now(); for (const n of need) { if (store.has(n)) continue; put(ctx, n, make(n, ctx.sampleRate)); if (performance.now() - t > 12) { await new Promise((r) => setTimeout(r, 0)); t = performance.now(); } } return store;
}
export const sounds = () => store;
/** bytes held */
export const weight = () => { let s = 0; for (const b of store.values()) s += b.length * b.numberOfChannels * 4; return s; };
export const empty = () => store.clear();
