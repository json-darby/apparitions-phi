// The few sounds of the night side of the radio: a round kick, the heart in it, a sub, dust, and one chord that is struck
// and left to the tape.
import { ends, hz, Rng, TAU } from '../dsp';
import { chord, type Studio } from './desk';
import { bell, sing, stack, Svf, type Patch, type St } from './voices';

/** a deep kick: falls fast, then slowly, into its own note; the click is felt more than heard */
export function thud(sr: number, f: number, o: { len?: number; punch?: number; click?: number; drive?: number; top?: number } = {}): Float32Array {
  const T = o.len ?? 0.13, n = Math.ceil((T * 5 + 0.06) * sr), d = new Float32Array(n), r = new Rng(5), lp = new Svf(sr, o.top ?? 4200, 0.7), nl = new Svf(sr, 2600, 0.8), k = 1 + (o.drive ?? 0.7), p = o.punch ?? 1; let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += (f * (1 + 4.2 * p * Math.exp(-t / 0.0085) + 0.85 * p * Math.exp(-t / 0.042))) / sr; const a = Math.min(1, t / 0.0009) * (t < 0.035 ? 1 : Math.exp(-(t - 0.035) / T)); d[i] = lp.lp(Math.tanh(Math.sin(TAU * ph) * a * k * 1.15) / Math.tanh(k * 1.15) + nl.lp(r.bi()) * (o.click ?? 0.3) * Math.exp(-t / 0.0022)); } return ends(d, sr, 0.0003, 0.02);
}
/** the heart: the same kick heard through a chest. No click, all weight, with enough of its octave for a phone to say it */
export function beatOf(sr: number, f: number, v: number): Float32Array { const n = Math.ceil(0.62 * sr), d = new Float32Array(n), lp = new Svf(sr, 420, 0.7); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += (f * (1 + 0.9 * Math.exp(-t / 0.03))) / sr; const w = TAU * ph, a = Math.min(1, t / 0.006) * Math.exp(-t / 0.105); d[i] = lp.lp(Math.tanh((Math.sin(w) + 0.5 * Math.sin(2 * w + 0.4) + 0.3 * Math.sin(3 * w + 1) + 0.16 * Math.sin(5 * w)) * a * 1.5)) * v; } return ends(d, sr, 0.002, 0.03); }
/** almost only a sine. The little above it is so that a small speaker knows there is a bass at all */
export const SUB: Patch = { osc: [{ w: 'sin' }, { w: 'tri', g: 0.28 }, { w: 'saw', g: 0.07 }], cut: 240, env: 0.7, fd: 0.18, fs: 0.3, res: 0.7, key: 0.3, drive: 0.25, a: 0.012, d: 0.4, s: 0.82, r: 0.07, glide: 0.07 };
export const sub = (st: Studio, m: number, beats: number, v = 1, p: Patch = SUB, from?: number) => st.once(`sub${m}:${beats}:${v}:${p.cut}:${from}`, () => sing(st.sr, p, [{ t: 0, d: beats * st.beat, m, v, from }], 4));

export interface StabO { /** Hz */ cut: number; /** seconds */ len?: number; res?: number; env?: number; v?: number; noise?: number; /** 0 saws .. 1 hollow squares */ hollow?: number; sub?: boolean; wide?: number }
/** the chord. Each strike is made new, because its filter is never twice in the same place */
export function stab(st: Studio, notes: string, o: StabO, seed = 1): St {
  if (st.mute) return st.once('', () => new Float32Array(1)); const h = o.hollow ?? 0.25, w = o.wide ?? 0.7, len = o.len ?? 0.16, p: Patch = { osc: [{ w: 'saw', c: -8, p: -w, g: 1 - h * 0.7 }, { w: 'saw', c: 7, p: w, g: 1 - h * 0.7 }, { w: 'sq', c: 1, pw: 0.42, g: 0.25 + h * 0.8 }], noise: o.noise ?? 0.05, cut: o.cut, env: o.env ?? 1.5, fa: 0.002, fd: len * 1.1, fs: 0, res: o.res ?? 1.5, key: 0.12, four: true, drive: 0.35, a: 0.003, d: len * 1.6, s: 0.0, r: 0.1, loose: 5 };
  let out: St | null = null; chord(notes).forEach((m, i) => { const s = sing(st.sr, p, [{ t: 0, d: len * 2.2, m: m, v: (o.v ?? 1) * (i === 0 ? 0.9 : 1) }], seed * 31 + i * 7) as St; if (!out) out = s; else for (let j = 0; j < Math.min(out[0].length, s[0].length); j++) { out[0][j] += s[0][j]; out[1][j] += s[1][j]; } }); const g = 1 / Math.sqrt(chord(notes).length); for (const d of out!) for (let j = 0; j < d.length; j++) d[j] *= g; return out!;
}
/** a held chord a long way down, whose brightness breathes */
export function drone(st: Studio, notes: string, beats: number, cut: number, o: { rate?: number; depth?: number; w?: 'saw' | 'sq' | 'tri'; a?: number; r?: number } = {}): St {
  return st.once(`dr${notes}:${beats}:${cut}:${o.rate}:${o.w}`, () => { let out: St | null = null; chord(notes).forEach((m, i) => { const s = sing(st.sr, { osc: stack(4, 14, o.w ?? 'saw', 1, 0, 0.95), noise: 0.04, cut, env: 0, res: 0.9, key: 0.1, four: true, a: o.a ?? 2.4, d: 1, s: 1, r: o.r ?? 2.6, loose: 9, wah: [o.rate ?? 0.07, o.depth ?? 0.7] }, [{ t: 0, d: beats * st.beat, m, v: 1 }], m + i) as St; if (!out) out = s; else for (let j = 0; j < s[0].length && j < out[0].length; j++) { out[0][j] += s[0][j]; out[1][j] += s[1][j]; } }); return out!; });
}
/** iron, somewhere behind the wall */
export const IRON = [[1, 1, 1.4], [1.47, 0.8, 1.1], [2.09, 0.7, 0.9], [2.56, 0.5, 0.7], [3.42, 0.45, 0.5], [4.73, 0.3, 0.3], [6.1, 0.2, 0.2]] as const, TICK = [[1, 1, 0.022], [1.71, 0.6, 0.016], [3.2, 0.4, 0.01]] as const, BLOCK = [[1, 1, 0.07], [2.62, 0.5, 0.035], [4.9, 0.2, 0.02]] as const;
export const iron = (sr: number, f: number, len = 1.6) => bell(sr, f, len, IRON, 0.002);
/** the floor of a tape: a breath of hiss and a few specks. `n` seconds that can follow themselves */
export function dust(st: Studio, beats: number, hiss = 0.5): St { return st.once(`dust${beats}:${hiss}`, () => { const n = Math.round(beats * st.beat * st.sr), mk = (s: number) => { const d = new Float32Array(n), r = new Rng(s), h = new Svf(st.sr, 2200, 0.6), l = new Svf(st.sr, 7000, 0.6); for (let i = 0; i < n; i++) d[i] = l.lp(h.hp(r.bi())) * 0.05 * hiss; for (let k = 0; k < beats * 1.6; k++) { const at = Math.floor(r.next() * (n - 400)), f = r.range(1400, 4600), g = Math.pow(r.next(), 3) * 0.35 + 0.02, L = Math.round(st.sr * r.range(0.0004, 0.0016)); for (let i = 0; i < L * 4; i++) d[at + i] += Math.sin((TAU * f * i) / st.sr) * Math.exp(-i / L) * g; } const z = Math.round(0.004 * st.sr); for (let i = 0; i < z; i++) { d[i] *= i / z; d[n - 1 - i] *= i / z; } return d; }; return [mk(31), mk(77)]; }); }
/** a slow swing between two values, `period` bars long: how everything moves here */
export const slow = (bar: number, period: number, a: number, b: number, at = 0) => a + (b - a) * (0.5 - 0.5 * Math.cos(TAU * (bar / period + at)));
/** along a line of [bar, value], in ratios, so that a filter moves the way an ear hears */
export const ride = (bar: number, pts: [number, number][]) => { if (bar <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (bar <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i], u = (bar - a) / (b - a); return x > 0 && y > 0 ? x * Math.pow(y / x, u) : x + (y - x) * u; } return pts[pts.length - 1][1]; };
export { hz };
