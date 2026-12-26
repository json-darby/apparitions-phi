import { describe, expect, it } from 'vitest';
import { face, lids, live, mouthAt, MOUTH_OF, murmur, play, send, SHAPES, SLOTS } from './face';

const at = (n: typeof SHAPES[number]) => SHAPES.indexOf(n);
describe('faces', () => {
  it('blinks every two to six seconds, shutting faster than it opens', () => {
    const f = face(3), when: number[] = []; let was = 0; for (let i = 0; i < 60 * 120; i++) { live(f, 1 / 60); const s = f.w[at('blinkL')]; if (s > 0.9 && was <= 0.9) when.push(i / 60); was = s; expect(f.w[at('blinkR')]).toBe(s); }
    const gaps = when.slice(1).map((t, i) => t - when[i]); expect(gaps.length).toBeGreaterThan(18); expect(Math.min(...gaps)).toBeGreaterThan(1.9); expect(Math.max(...gaps)).toBeLessThan(6.6);
    expect(lids(0.035)).toBeGreaterThan(0.45); expect(lids(0.085)).toBe(1); expect(lids(0.135)).toBeGreaterThan(0.6); expect(lids(0.3)).toBe(0);
  });
  it('closes the lips for m, p and b whatever is next to them', () => {
    const w = new Float32Array(SHAPES.length), s = [{ at: 0, for: 0.2, mouth: MOUTH_OF.aa, loud: 1 }, { at: 0.2, for: 0.07, mouth: MOUTH_OF.m }, { at: 0.27, for: 0.2, mouth: MOUTH_OF.ii, loud: 1 }];
    mouthAt(s, 0.1, w); expect(w[at('aa')]).toBeGreaterThan(0.8); mouthAt(s, 0.235, w); expect(w[at('mbp')]).toBeGreaterThan(0.95); expect(w[at('aa')] + w[at('ee')]).toBeLessThan(0.05); mouthAt(s, 0.38, w); expect(w[at('ee')]).toBeGreaterThan(0.8); mouthAt(s, 2, w); expect(Math.max(...w)).toBe(0);
  });
  it('says what it is given, then stops; and never goes past what a face can do', () => {
    const f = face(9); play(f, [{ at: 0.1, for: 0.3, mouth: 'oo', loud: 1 }]); let most = 0; for (let i = 0; i < 60; i++) { live(f, 1 / 60); most = Math.max(most, f.w[at('oo')]); } expect(most).toBeGreaterThan(0.9); expect(f.w[at('oo')]).toBe(0);
    const g = face(11); let moved = 0; for (let i = 0; i < 6000; i++) { live(g, 1 / 60, { talk: true, smile: i % 900 < 300 ? 1 : 0, laugh: i % 1500 < 200 ? 1 : 0, yaw: Math.sin(i / 50), pitch: Math.cos(i / 70) }); for (const v of g.w) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1.01); } expect(Math.abs(g.eye[0])).toBeLessThanOrEqual(0.5); if (g.w[at('aa')] > 0.2) moved++; } expect(moved).toBeGreaterThan(200);
    let n = 0; expect(murmur(() => (n = (n * 7 + 0.31) % 1)).every((s) => s.for > 0 && s.at >= 0)).toBe(true);
  });
  it('gets over a bad number', () => { const f = face(4); live(f, 0.1, { smile: NaN, sad: NaN, yaw: NaN, laugh: NaN }); live(f, 0.1, { smile: 1 }); expect([...f.w, ...f.eye].every(Number.isFinite)).toBe(true); });
  it('sends the strongest shapes and the eyes', () => {
    const f = face(1), D = new Float32Array(16).fill(7); f.w.forEach((_, i) => { f.w[i] = (i + 1) / 20; }); f.eye = [0.2, -0.1]; send(f, D, 2); const got = [...D.slice(2, 2 + SLOTS)].map((v) => [Math.floor(v / 4) - 1, v % 4]); expect(new Set(got.map((g) => g[0]))).toEqual(new Set([9, 10, 11, 12, 13, 14, 15, 16])); for (const [i, v] of got) expect(v).toBeCloseTo((i + 1) / 20, 4); expect(D[10]).toBeCloseTo(0.2); expect(D[11]).toBeCloseTo(-0.1); expect([D[0], D[1], D[14]]).toEqual([7, 7, 7]);
  });
});
