// Small habits every song shares: laying a pattern on the grid, voicing a chord, a fill at the end of a part.
import { chord, midi, phrase, tune, type Layer, type Step, type Studio, type Track } from './desk';
import { sing, Svf, type Note, type Patch, type St } from './voices';
import { Rng } from '../dsp';

const HARD: Record<string, number> = { X: 1, x: 0.72, o: 0.42, ',': 0.24 };
/** 'X...x...' one character to a sixteenth (or `unit` beats). `feel` moves each step; hands are never exact */
export function grid(st: Studio, t: Track, s: St | Float32Array | ((hard: number, step: number) => St | Float32Array), pat: string, o: { g?: number; unit?: number; feel?: (beat: number) => number; loose?: number; pan?: number; late?: number } = {}) {
  const p = pat.replace(/[ |]/g, ''), u = o.unit ?? 0.25; for (let i = 0; i < p.length; i++) { const h = HARD[p[i]]; if (!h) continue; const b = o.feel ? o.feel(i * u) : i * u, k = ((o.loose ?? 3) * st.r.bi() + (o.late ?? 0)) / 1000 / st.beat; t.hit(Math.max(0, b + k), typeof s === 'function' ? s(h, i) : s, h * (o.g ?? 1) * (1 + 0.07 * st.r.bi()), o.pan ?? 0); }
}
export const add = (a: St, b: St, g = 1): St => { const n = Math.max(a[0].length, b[0].length), l = new Float32Array(n), r = new Float32Array(n); l.set(a[0]); r.set(a[1]); for (let i = 0; i < b[0].length; i++) { l[i] += b[0][i] * g; r[i] += b[1][i] * g; } return [l, r]; };
/** one chord on one instrument, kept for the next time round. The strum is in seconds between strings */
export function block(st: Studio, key: string, notes: string, beats: number, make: (m: number, secs: number, i: number, n: number) => St | Float32Array, o: { strum?: number } = {}): St {
  const ms = chord(notes), secs = beats * st.beat; return st.once(`${key}:${notes}:${beats}`, () => { const all = ms.map((m, i) => { const s = make(m, secs, i, ms.length); return s instanceof Float32Array ? ([s, s] as St) : s; }), gap = Math.round((o.strum ?? 0) * st.sr), n = Math.max(...all.map((s, i) => s[0].length + i * gap)), l = new Float32Array(n), r = new Float32Array(n); all.forEach((s, i) => { const at = i * gap; for (let j = 0; j < s[0].length; j++) { l[at + j] += s[0][j]; r[at + j] += s[1][j]; } }); return [l, r]; });
}
/** writes a chord down for the checks */
export const ink = (st: Studio, layer: Layer, who: string, at: number, notes: string, len: number) => { for (const m of chord(notes)) st.write(layer, who, at, len, m); };
export const pad = (st: Studio, p: Patch, v = 1) => (m: number, secs: number, i: number) => sing(st.sr, p, [{ t: 0, d: secs, m, v }], m + i * 7);
/** a tune cut into bars of `beats`: gives the steps that begin in this one */
export class Tune { readonly steps: Step[]; readonly beats: number; constructor(s: string, private per = 4) { this.steps = tune(s); const l = this.steps[this.steps.length - 1]; this.beats = Math.ceil((l.at + l.len) / per - 1e-6) * per; } bar(b: number) { const a = (b * this.per) % this.beats; return this.steps.filter((q) => q.at >= a - 1e-6 && q.at < a + this.per - 1e-6).map((q) => ({ ...q, at: q.at - a })); } }
/** plays the bar of a tune as one phrase, on an instrument that sings phrases */
export function lead(st: Studio, t: Track, who: string, steps: Step[], make: (n: Note[]) => St | Float32Array, o: { g?: number; over?: number; up?: number; pan?: number; feel?: (b: number) => number; ink?: boolean; v?: number } = {}) {
  const q = o.feel ? steps.map((s) => ({ ...s, at: o.feel!(s.at) })) : steps; if (!q.length) return; const first = q[0].at; if (o.ink !== false) for (const s of steps) st.write(t.layer, who, s.at, s.len, s.m + (o.up ?? 0)); if (st.mute) return;
  const notes = phrase(st, q.map((s) => ({ ...s, at: s.at - first, tie: s === q[0] ? false : s.tie, v: s.v * (o.v ?? 1) })), o.over, o.up); t.hit(first, st.once(`${who}:${JSON.stringify(notes.map((n) => [n.t.toFixed(3), n.d.toFixed(3), n.m, n.v, n.tie, n.from]))}`, () => make(notes)), o.g ?? 1, o.pan ?? 0);
}
/** the big square room behind an eighties snare: it opens, holds, and is shut like a door */
export function gated(sr: number, dry: Float32Array, hold = 0.2, wet = 0.5): St { const mk = (s: number) => { const n = Math.max(dry.length, Math.round((hold + 0.06) * sr)), d = new Float32Array(n), r = new Rng(77 + s), a = new Svf(sr, 3400, 0.6), h = new Svf(sr, 420, 0.7); d.set(dry); for (let i = 0; i < n; i++) { const t = i / sr, e = Math.min(1, t / 0.012) * (0.55 + 0.45 * Math.exp(-t * 9)) * (t > hold ? Math.exp(-(t - hold) * 90) : 1); d[i] += h.hp(a.lp(r.bi())) * e * wet * 0.5; } return d; }; return [mk(0), mk(1)]; }
export { chord, midi };
