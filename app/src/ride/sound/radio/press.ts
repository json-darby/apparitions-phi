// Where the bars are pressed: one studio for each song that is open. Runs in a worker in the app, and as it is in a render.
import { LAYERS, SONGS, Studio, type Layer } from './songs';
import { LAP, type Ask, type Bar, type Card } from './radio';
type Made = NonNullable<ReturnType<Studio['next']>>;
const open = new Map<number, { st: Studio; /** the bar after the last one sent: its first 6 ms belong to that one */ held: Made | null }>();
const MONO: Layer[] = ['kick', 'heart', 'sub'];
export const cards = (): Card[] => SONGS.map(({ id, title, style, bpm, beats }) => ({ id, title, style, bpm, beats }));
/** answers with whatever bars are due */
export function press(m: Ask): Bar[] {
  if (m.do === 'shut') { open.delete(m.run); return []; } if (m.do === 'more') { const o = open.get(m.run); if (o) o.st.scene = m.scene ?? 0; return one(m.run); }
  const s = SONGS.find((x) => x.id === m.song); if (!s) return []; const st = new Studio(m.sr!, s); st.scene = m.scene ?? 0; open.set(m.run, { st, held: st.next() }); return [...one(m.run), ...one(m.run)];
}
/** each bar runs a breath into the next, and the next fades in under it */
function one(run: number): Bar[] {
  const o = open.get(run); if (!o?.held) return []; const { st, held: now } = o, bar = st.bar - 1, last = st.done, next = last ? null : st.next(st.bar === st.bars - 1 ? 3.5 : 0), x = Math.round(LAP * st.sr); o.held = next; if (last) open.delete(run);
  const lap = (p: Float32Array, q: Float32Array | null) => { const y = new Float32Array(p.length + (q ? x : 0)); y.set(p); if (bar > 0) for (let i = 0; i < x; i++) y[i] *= i / x; if (q) for (let i = 0; i < x; i++) y[p.length + i] = q[i] * (1 - i / x); return y; };
  const layers: Bar['layers'] = []; for (const l of LAYERS) { const [a, b] = now.layers[l], c = next?.layers[l]; let loud = 0; for (let i = 0; i < a.length; i += 3) loud = Math.max(loud, Math.abs(a[i]), Math.abs(b[i])); if (loud < 1e-5) continue; const L = lap(a, c?.[0] ?? null); layers.push([l, L, MONO.includes(l) ? L : lap(b, c?.[1] ?? null)]); }
  return [{ song: st.song.id, run, bar, n: now.n, sr: st.sr, layers, last }];
}
