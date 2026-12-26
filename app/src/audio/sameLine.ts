// Is this the line, with its tones? For anything longer than a short word (sameWord.ts). The learner's line is laid over a
// recording of the very same line, matched moment by moment by its SOUND (so tempo and pauses do not count), the two pitch
// lines are compared stretch by stretch, about a syllable at a time, and the gaps go through a small set of decision trees
// fitted on the course's own recordings (pipeline/phi2/same_line_fit.py) and tested on real Thai speakers saying the same line.
// Arithmetic on measurements, on the device; no AI model listens. Right, not sure, or off.

import { matchMoments, runTrees, type Trees, type Verdict, type WordLine } from './sameWord';

/** points on the clock for each syllable */
const PER = 8;
const STEP = PER / 2;

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
const sd = (v: number[]) => { const a = mean(v); return Math.sqrt(mean(v.map((x) => (x - a) ** 2))); };
const corr = (a: number[], b: number[]) => { const p = mean(a), q = mean(b), s = sd(a) * sd(b); return s > 1e-9 ? mean(a.map((x, i) => (x - p) * (b[i] - q))) / s : 0; };
const desc = (v: number[]) => [...v].sort((a, b) => b - a);
const slopeOf = (v: number[]) => v.map((_, i) => (v[Math.min(v.length - 1, i + 1)] - v[Math.max(0, i - 1)]) / 2);
const at = (y: ArrayLike<number>, p: number) => {
  const q = Math.max(0, Math.min(y.length - 1, p)), i = Math.floor(q), j = Math.min(y.length - 1, i + 1);
  return y[i] + (y[j] - y[i]) * (q - i);
};

/** What is left of a line once its height and its steady downward drift are taken away: a voice sinks through any sentence. */
function level(v: number[], w: number[]): number[] {
  let s = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  v.forEach((y, i) => { const x = i / v.length; s += w[i]; sx += w[i] * x; sy += w[i] * y; sxx += w[i] * x * x; sxy += w[i] * x * y; });
  const b = (s * sxy - sx * sy) / (s * sxx - sx * sx + 1e-9), a = (sy - b * sx) / s;
  return v.map((y, i) => y - a - (b * i) / v.length);
}

/** The two lines on one clock, and the numbers the trees read. `y` is the learner's pitch line (mine.y, or another tried on it). */
export function compareLine(y: ArrayLike<number>, map: Float32Array, ref: WordLine, n: number): { x: number[]; mine: number[]; theirs: number[] } {
  const K = PER * n, L = ref.y.length, grid = Array.from({ length: K }, (_, i) => (i / (K - 1)) * (L - 1));
  const w = grid.map((g) => ref.m[Math.round(g)] + 0.1), u = level(grid.map((g) => at(y, at(map, g))), w), v = level(grid.map((g) => at(ref.y, g)), w);
  const d = level(u.map((q, i) => q - v[i]), w), du = slopeOf(u), dv = slopeOf(v), dd = du.map((q, i) => q - dv[i]);
  const gaps: number[] = [], bends: number[] = [], moves: number[] = [], agree: number[] = [];
  for (let k = 0; k + PER <= K; k += STEP) {
    const cut = (q: number[]) => q.slice(k, k + PER), ws = mean(cut(w)), voiced = Math.min(1, ws / 0.6);
    gaps.push(Math.abs(mean(cut(d))) * voiced);
    bends.push(Math.abs(mean(cut(dd))) * PER * voiced);
    moves.push(Math.abs(mean(cut(dv))) * PER);
    agree.push(mean(cut(du)) * mean(cut(dv)) * PER * PER * voiced);
  }
  const top = (q: number[]) => { const s = desc(q); return [s[0], s[1] ?? s[0], s[2] ?? s[1] ?? s[0], s[s.length >> 1], mean(q)]; };
  const against = desc(agree.map((q) => -q)), last = d.slice(-PER), lastBend = mean(dd.slice(-STEP)) * STEP;
  const x = [n, ...top(gaps), ...top(bends), ...top(moves), against[0], against[1] ?? against[0], mean(agree),
    corr(u, v), corr(du, dv), sd(d), sd(u), sd(v), sd(u) - sd(v), sd(du), sd(dv), sd(dd), sd(d) / (sd(v) + 0.5), mean(last), lastBend, mean(w)];
  return { x, mine: u, theirs: v };
}

export interface SameLineModel extends Trees {
  /** trees are fitted on one recording at a time; with two, their answers are averaged */
  syllables: [number, number];
}

export interface SameLine { verdict: Verdict; score: number; mine: number[]; theirs: number[] }

export function checkLine(mine: WordLine, refs: WordLine[], n: number, m: SameLineModel): SameLine | null {
  if (!refs.length || n < m.syllables[0] || n > m.syllables[1]) return null;
  const got = refs.map((ref) => { const c = compareLine(mine.y, matchMoments(mine, ref), ref, n); return { ...c, s: runTrees(m, c.x) }; });
  const s = mean(got.map((g) => g.s)), best = got.reduce((a, b) => (b.s > a.s ? b : a));
  const verdict: Verdict = s >= m.right ? 'right' : s < m.off ? 'off' : 'unsure';
  const past = (q: number) => 1 - Math.exp(-Math.max(0, q) / 2);
  const score = verdict === 'right' ? 0.85 + 0.15 * past(s - m.right) : verdict === 'off' ? 0.55 - 0.3 * past(m.off - s) : 0.7 + 0.14 * ((s - m.off) / Math.max(1e-6, m.right - m.off));
  return { verdict, score, mine: best.mine, theirs: best.theirs };
}
