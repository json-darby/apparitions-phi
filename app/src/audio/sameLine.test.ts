import { describe, expect, it } from 'vitest';
import model from './sameLine.model.json';
import probe from './sameLine.probe.json';
import { checkLine, type SameLineModel } from './sameLine';
import { runTrees, wordLine } from './sameWord';

const M = model as unknown as SameLineModel;
const RATE = 16000;

/** Four syllables whose timbre moves on, on a pitch line in semitones round `mid`. */
function say(line: (p: number) => number, mid: number, seconds = 1.2): Float32Array {
  const n = Math.round(seconds * RATE), pad = 0.2 * RATE, out = new Float32Array(n + pad * 2);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n, f = mid * Math.pow(2, line(p) / 12), s = (p * 4) % 1, env = Math.min(1, s * 8, (1 - s) * 8) * 0.9 + 0.1;
    ph += (2 * Math.PI * f) / RATE;
    let v = 0;
    for (let h = 1; h * f < 4000; h++) v += Math.sin(h * ph) * Math.exp(-(((h * f - (450 + 250 * Math.floor(p * 4))) / 400) ** 2)) + 0.05 * Math.sin(h * ph) / h;
    out[pad + i] = 0.2 * env * v;
  }
  return out;
}
const line = (k: number) => (p: number) => k * 4 * Math.sin(p * Math.PI * 4) - 3 * p;

describe('a longer line against one or two recordings of it', () => {
  const refs = [wordLine(say(line(1), 205), RATE, 205, 4)!, wordLine(say(line(1.1), 120, 1.35), RATE, 120, 4)!];

  it('reads the trees exactly as they were fitted', () => {
    for (const [x, y] of probe as [number[], number][]) expect(runTrees(M, x)).toBeCloseTo(y, 1);
  });

  it('takes the same line in another voice as right, one that moves the other way as off', () => {
    expect(checkLine(wordLine(say(line(1.05), 140, 1.25), RATE, 140, 4)!, refs, 4, M)!.verdict).toBe('right');
    const off = checkLine(wordLine(say(line(-1), 140), RATE, 140, 4)!, refs, 4, M)!;
    expect(off.verdict).toBe('off');
    expect(off.score).toBeLessThan(0.6);
  });

  it('works from a single recording, and says nothing without one or for a short word', () => {
    const mine = wordLine(say(line(1), 140), RATE, 140, 4)!;
    expect(checkLine(mine, refs.slice(0, 1), 4, M)).not.toBeNull();
    expect(checkLine(mine, [], 4, M)).toBeNull();
    expect(checkLine(mine, refs, 2, M)).toBeNull();
  });
});
