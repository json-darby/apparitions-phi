// Is this the word, with its tones? The learner's word is laid over the course's own recordings of the same word (up to six
// voices), matched moment by moment by the SOUND of the word, so tempo does not count, and the two pitch lines are compared there.
// The measured gaps go through a small set of decision trees fitted on the course's recordings (pipeline/phi2/same_word_fit.py):
// arithmetic on measurements, on the device; no AI model listens. Three answers: right, not sure, off. "Not sure" is said
// rather than guessed. Words of one to three syllables; longer lines keep the older check in score.ts.
//
// The same code measures the recordings the trees were fitted on, so what was tested is what runs.

import { resample, trackPitch, type PitchTrack } from './pitch';

const RATE = 16000;
const COEFS = 12;
const DIMS = COEFS + 1;

/** A word as a pitch line in semitones round the speaker's own middle, with the sound of each moment beside it. */
export interface WordLine {
  y: Float32Array;
  /** 1 where the voice was really measured, 0 where the line is bridged */
  m: Uint8Array;
  /** DIMS numbers a frame: timbre and loudness, evened out over the word */
  snd: Float32Array;
}

// ---------------------------------------------------------------- the sound of each moment

const FFT = 512;
const BANDS = 26;
let win: Float32Array | null = null;
let mel: { from: number; w: number[] }[] = [];
let dct: Float32Array[] = [];

function tables() {
  if (win) return;
  win = Float32Array.from({ length: 400 }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 399));
  const toMel = (f: number) => 2595 * Math.log10(1 + f / 700), toHz = (m: number) => 700 * (Math.pow(10, m / 2595) - 1);
  const lo = toMel(80), hi = toMel(7600);
  const at = Array.from({ length: BANDS + 2 }, (_, i) => (toHz(lo + ((hi - lo) * i) / (BANDS + 1)) * FFT) / RATE);
  mel = Array.from({ length: BANDS }, (_, b) => {
    const from = Math.ceil(at[b]), w: number[] = [];
    for (let k = from; k < at[b + 2]; k++) w.push(k < at[b + 1] ? (k - at[b]) / (at[b + 1] - at[b]) : (at[b + 2] - k) / (at[b + 2] - at[b + 1]));
    return { from, w };
  });
  dct = Array.from({ length: COEFS }, (_, c) => Float32Array.from({ length: BANDS }, (_, b) => Math.cos((Math.PI * (c + 1) * (b + 0.5)) / BANDS)));
}

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1;
    for (let k = 0; k < h; k++) {
      const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a);
      for (let i = k; i < n; i += len) {
        const j = i + h, xr = re[j] * c - im[j] * s, xi = re[j] * s + im[j] * c;
        re[j] = re[i] - xr; im[j] = im[i] - xi;
        re[i] += xr; im[i] += xi;
      }
    }
  }
}

/** Timbre (12 cepstral numbers) round sample `mid`. */
function timbre(x: Float32Array, mid: number, out: Float32Array, o: number) {
  tables();
  const re = new Float32Array(FFT), im = new Float32Array(FFT), s = mid - 200;
  for (let i = 0; i < 400; i++) {
    const a = s + i;
    re[i] = a > 0 && a < x.length ? (x[a] - 0.97 * x[a - 1]) * win![i] : 0;
  }
  fft(re, im);
  const e = mel.map(({ from, w }) => {
    let p = 0;
    for (let k = 0; k < w.length; k++) p += w[k] * (re[from + k] ** 2 + im[from + k] ** 2);
    return Math.log(p + 1e-7);
  });
  for (let c = 0; c < COEFS; c++) {
    let v = 0;
    for (let b = 0; b < BANDS; b++) v += e[b] * dct[c][b];
    out[o + c] = v;
  }
}

// ---------------------------------------------------------------- the line

/** An octave slip is a sudden jump between neighbouring moments; a deep fall is not, and is left alone. */
function mendOctaves(y: number[], voiced: number[]) {
  for (let k = 1; k < voiced.length; k++) {
    const a = voiced[k - 1], b = voiced[k];
    if (b - a > 3) continue;
    const j = y[b] - y[a];
    if (Math.abs(j) > 8) for (let q = k; q < voiced.length; q++) y[voiced[q]] -= 12 * Math.sign(j);
  }
}

/** The word's line from raw sound. `midHz`: the speaker's middle. Null when too little voice was heard for `n` syllables. */
export function wordLine(pcm: Float32Array, rate: number, midHz: number, n: number, known?: PitchTrack): WordLine | null {
  const x = resample(pcm, rate, RATE);
  const track = known ?? trackPitch(x, RATE);
  const N = track.f0.length;
  if (!N || !(midHz > 0)) return null;
  let top = 1e-5;
  for (const v of track.rms) top = Math.max(top, v);
  const floor = top * Math.pow(10, -22 / 20);
  const y: number[] = new Array(N).fill(NaN), voiced: number[] = [];
  for (let i = 0; i < N; i++) if (track.f0[i] > 0) { y[i] = 12 * Math.log2(track.f0[i] / midHz); voiced.push(i); }
  mendOctaves(y, voiced);
  const ok = voiced.filter((i) => track.rms[i] > floor);
  if (ok.length < 8 * n) return null;
  const a = ok[0] + 2, b = ok[ok.length - 1], len = b - a + 1;
  const line: WordLine = { y: new Float32Array(len), m: new Uint8Array(len), snd: new Float32Array(len * DIMS) };
  const inside = ok.filter((i) => i >= a);
  for (let i = 0, k = 0; i < len; i++) {
    const at = a + i;
    while (k < inside.length - 1 && inside[k + 1] <= at) k++;
    const l = inside[k], r = inside[Math.min(inside.length - 1, k + 1)];
    line.m[i] = l === at ? 1 : 0;
    line.y[i] = at <= l || r === l ? y[l] : y[l] + ((y[r] - y[l]) * (at - l)) / (r - l);
    // the middle of the tracker's frame: it spans two of its longest periods
    timbre(x, at * 160 + 268, line.snd, i * DIMS);
    line.snd[i * DIMS + COEFS] = (20 * Math.log10(Math.max(track.rms[at], 1e-5) / top)) / 12;
  }
  for (let d = 0; d < DIMS; d++) {
    let mean = 0, sq = 0;
    for (let i = 0; i < len; i++) mean += line.snd[i * DIMS + d];
    mean /= len;
    for (let i = 0; i < len; i++) sq += (line.snd[i * DIMS + d] - mean) ** 2;
    const sd = d === COEFS ? 1 : Math.sqrt(sq / len) + 1e-6;
    for (let i = 0; i < len; i++) line.snd[i * DIMS + d] = d === COEFS ? line.snd[i * DIMS + d] : (line.snd[i * DIMS + d] - mean) / sd;
  }
  return line;
}

// ---------------------------------------------------------------- laying one over the other

/** For each moment of `b`, the matching moment of `a`, by the sound of the word and never by its pitch. */
export function matchMoments(a: WordLine, b: WordLine): Float32Array {
  const n = a.y.length, m = b.y.length, w = Math.max(3, Math.ceil(0.3 * Math.max(n, m)));
  const D = new Float32Array((n + 1) * (m + 1)).fill(Infinity), from = new Uint8Array((n + 1) * (m + 1)), W = m + 1;
  D[0] = 0;
  for (let i = 1; i <= n; i++) {
    const c = Math.round((i * m) / n);
    for (let j = Math.max(1, c - w); j <= Math.min(m, c + w); j++) {
      let s = 0;
      for (let d = 0, p = (i - 1) * DIMS, q = (j - 1) * DIMS; d < DIMS; d++) s += (a.snd[p + d] - b.snd[q + d]) ** 2;
      let best = D[(i - 1) * W + j - 1], k = 0;
      if (D[(i - 1) * W + j] < best) { best = D[(i - 1) * W + j]; k = 1; }
      if (D[i * W + j - 1] < best) { best = D[i * W + j - 1]; k = 2; }
      D[i * W + j] = best + Math.sqrt(s);
      from[i * W + j] = k;
    }
  }
  const sum = new Float32Array(m), cnt = new Float32Array(m);
  for (let i = n, j = m; i > 0 && j > 0; ) {
    sum[j - 1] += i - 1; cnt[j - 1]++;
    const k = from[i * W + j];
    if (k !== 2) i--;
    if (k !== 1) j--;
  }
  return sum.map((v, j) => v / Math.max(1, cnt[j]));
}

const at = (y: ArrayLike<number>, p: number) => {
  const q = Math.max(0, Math.min(y.length - 1, p)), i = Math.floor(q), j = Math.min(y.length - 1, i + 1);
  return y[i] + (y[j] - y[i]) * (q - i);
};
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
const wmean = (v: number[], w: number[]) => { let a = 0, b = 0; for (let i = 0; i < v.length; i++) { a += v[i] * w[i]; b += w[i]; } return a / b; };
const slopeOf = (v: number[]) => v.map((_, i) => (i === 0 ? v[1] - v[0] : i === v.length - 1 ? v[i] - v[i - 1] : (v[i + 1] - v[i - 1]) / 2));
const spread = (v: number[]) => { const a = mean(v); return Math.sqrt(mean(v.map((x) => (x - a) ** 2))); };
const corr = (a: number[], b: number[]) => { const p = mean(a), q = mean(b), s = spread(a) * spread(b); return s > 1e-9 ? mean(a.map((x, i) => (x - p) * (b[i] - q))) / s : 0; };

/** The learner's line and the course's middle line on one clock (12 points a syllable), and the numbers the trees read. */
export function compareLines(y: ArrayLike<number>, refs: { line: WordLine; at: Float32Array }[], n: number): { x: number[]; mine: number[]; theirs: number[] } {
  const K = 12 * n, grid = Array.from({ length: K }, (_, i) => i / (K - 1));
  const ds: number[] = [], U: number[][] = [], V: number[][] = [];
  for (const r of refs) {
    const mine = Array.from(r.at, (p) => at(y, p)), theirs = Array.from(r.line.y), w = Array.from(r.line.m, (q) => q + 0.05);
    const d = mine.map((v, i) => v - theirs[i]), h = wmean(d, w);
    ds.push(Math.sqrt(wmean(d.map((v) => (v - 0.75 * h) ** 2), w)));
    U.push(grid.map((g) => at(mine, g * (mine.length - 1))));
    V.push(grid.map((g) => at(theirs, g * (theirs.length - 1))));
  }
  ds.sort((a, b) => a - b);
  const col = (A: number[][], i: number) => A.map((r) => r[i]);
  const u = grid.map((_, i) => median(col(U, i))), v = grid.map((_, i) => median(col(V, i))), vm = mean(v), rowMean = V.map(mean);
  const sp = grid.map((_, i) => median(V.map((r, k) => Math.abs(r[i] - rowMean[k] - (v[i] - vm)))) + 0.8), inv = sp.map((s) => 1 / s);
  const h = wmean(u.map((a, i) => a - v[i]), inv), e = u.map((a, i) => a - v[i] - h), z = e.map((q, i) => q / sp[i]);
  const du = slopeOf(u), dv = slopeOf(v), part = (q: number[], k: number, a: number, b: number) => mean(q.slice(k * 12 + a, k * 12 + b));
  const syl = Array.from({ length: n }, (_, k) => k), dd = du.map((q, i) => q - dv[i]), um = wmean(u, inv), vw = wmean(v, inv);
  const per = syl.map((k) => Math.sqrt(mean(z.slice(k * 12, k * 12 + 12).map((q) => q * q)))), lv = syl.map((k) => part(e, k, 0, 12));
  const sl = [...syl.map((k) => part(dd, k, 6, 12)), ...syl.map((k) => part(dd, k, 0, 6))], most = (q: number[]) => Math.max(...q.map(Math.abs));
  const x = [...z, ...dd.map((q) => q * 4), ...u.map((q) => q - um), ...v.map((q) => q - vw),
    ds[0], ds[Math.min(1, ds.length - 1)], median(ds), Math.abs(h), Math.sqrt(mean(z.map((q) => q * q))), most(z), Math.max(...per), corr(u, v), corr(du, dv), most(lv), most(sl), spread(v), spread(u) - spread(v), mean(sp)];
  return { x, mine: u.map((q) => q - h), theirs: v };
}

// ---------------------------------------------------------------- the trees

export interface Trees {
  base: number;
  /** each tree flat, five numbers a node: feature (-1 = a leaf), threshold, left, right, value */
  trees: number[][];
  /** below `off` it is called off, from `right` it is called right, between them "not sure" */
  off: number;
  right: number;
}
export interface SameWordModel {
  /** the middle of each recorded voice, Hz */
  mids: Record<string, number>;
  /** by syllable count */
  by: Record<string, Trees>;
}

export function runTrees(m: Trees, x: number[]): number {
  let s = m.base;
  for (const t of m.trees) {
    let i = 0;
    while (t[i] >= 0) i = 5 * (x[t[i]] <= t[i + 1] ? t[i + 2] : t[i + 3]);
    s += t[i + 4];
  }
  return s;
}

export type Verdict = 'right' | 'unsure' | 'off';
export interface SameWord {
  verdict: Verdict;
  /** 0..1 on the app's scale: off stays under 0.6 (a miss in the games), not sure sits between, right starts at 0.85 */
  score: number;
  /** semitones, 12 points a syllable, level with each other */
  mine: number[];
  theirs: number[];
}

/** Fewer recordings than this say too little about how much a word may vary. */
export const MIN_REFS = 3;

export function checkWord(mine: WordLine, refs: WordLine[], n: number, model: SameWordModel): SameWord | null {
  const m = model.by[n];
  if (!m || refs.length < MIN_REFS) return null;
  const c = compareLines(mine.y, refs.map((line) => ({ line, at: matchMoments(mine, line) })), n), s = runTrees(m, c.x);
  const verdict: Verdict = s >= m.right ? 'right' : s < m.off ? 'off' : 'unsure';
  const past = (q: number) => 1 - Math.exp(-Math.max(0, q) / 2);
  const score = verdict === 'right' ? 0.85 + 0.15 * past(s - m.right) : verdict === 'off' ? 0.55 - 0.3 * past(m.off - s) : 0.7 + 0.14 * ((s - m.off) / Math.max(1e-6, m.right - m.off));
  return { verdict, score, mine: c.mine, theirs: c.theirs };
}
