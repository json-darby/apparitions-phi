import { describe, expect, it } from 'vitest';
import model from './sameWord.model.json';
import probe from './sameWord.probe.json';
import { checkWord, matchMoments, runTrees, wordLine, type SameWordModel } from './sameWord';

const M = model as SameWordModel;
const RATE = 16000;

/** A sung vowel whose timbre moves from one shape to another, on a pitch line in semitones round `mid`. */
function voice(line: (p: number) => number, mid: number, seconds = 0.6): Float32Array {
  const n = Math.round(seconds * RATE), pad = 0.2 * RATE, out = new Float32Array(n + pad * 2);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n, f = mid * Math.pow(2, line(p) / 12), env = Math.min(1, p * 12, (1 - p) * 12);
    ph += (2 * Math.PI * f) / RATE;
    let v = 0;
    for (let h = 1; h * f < 4000; h++) v += Math.sin(h * ph) * Math.exp(-(((h * f - (500 + 600 * p)) / 500) ** 2)) + 0.05 * Math.sin(h * ph) / h;
    out[pad + i] = 0.2 * env * v;
  }
  return out;
}
const falling = (a: number, b: number) => (p: number) => a + 3 * Math.sin(Math.PI * Math.min(1, p * 1.3)) - b * p * p;
const rising = (p: number) => -2 - 2.5 * Math.sin(Math.PI * Math.min(1, p * 1.2)) + 7 * p * p;

describe('a short word against the course recordings', () => {
  const refs = [[205, 1, 9], [120, 1.4, 8.4], [168, 0.6, 9.5], [143, 1.1, 8.8], [125, 0.8, 9.2]].map(([m, a, b]) => wordLine(voice(falling(a, b), m), RATE, m, 1)!);

  it('reads the trees exactly as they were fitted', () => {
    for (const [n, rows] of Object.entries(probe)) for (const [x, y] of rows as [number[], number][]) expect(runTrees(M.by[n], x)).toBeCloseTo(y, 1);
  });

  it('takes the same movement in another voice, and faster, as right', () => {
    const mine = wordLine(voice(falling(1, 9), 110, 0.45), RATE, 110, 1)!;
    expect(checkWord(mine, refs, 1, M)!.verdict).toBe('right');
  });

  it('calls a rise off where the word falls', () => {
    const w = checkWord(wordLine(voice(rising, 110), RATE, 110, 1)!, refs, 1, M)!;
    expect(w.verdict).toBe('off');
    expect(w.score).toBeLessThan(0.6);
  });

  it('keeps the three answers apart on the app scale', () => {
    for (const n of ['1', '2', '3']) expect(M.by[n].off).toBeLessThan(M.by[n].right);
  });

  it('says nothing with too little voice or too few recordings', () => {
    expect(wordLine(new Float32Array(RATE), RATE, 120, 1)).toBeNull();
    expect(checkWord(refs[0], refs.slice(0, 2), 1, M)).toBeNull();
    expect(checkWord(refs[0], refs, 4, M)).toBeNull();
  });

  it('matches moments in order', () => {
    const m = matchMoments(refs[0], refs[1]);
    for (let i = 1; i < m.length; i++) expect(m[i]).toBeGreaterThanOrEqual(m[i - 1]);
  });
});
