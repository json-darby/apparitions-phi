// The two friends' shirts lie as real cloth did with the arm in each place (pipeline/people/drape.py). What decides how much of each.
import { describe, expect, it } from 'vitest';
import { drapeWeights } from './folk';

const D = [[0.24, 0.03, -0.97], [0.18, -0.69, -0.7], [0.95, -0.22, -0.22], [0.16, -0.98, -0.1], [-0.3, -0.92, -0.25], [0.45, -0.55, 0.7]].map((v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }), S = 0.72;
const inverse = (A: number[][]) => { const n = A.length, M = A.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]); for (let i = 0; i < n; i++) { let p = i; for (let j = i; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; const q = M[i][i]; M[i] = M[i].map((x) => x / q); for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i]; M[j] = M[j].map((x, k) => x - f * M[i][k]); } } return M.map((r) => r.slice(n)); };
const near = (a: number[], b: number[]) => Math.exp(-((Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / S) ** 2));
const of = { v: 1, k: 5, s: S, d: D, m: inverse(D.map((a) => D.map((b) => near(a, b)))), lod: [], at: 0 }, rest = [[1, 0, 0], [-1, 0, 0]];
/** a body whose chest is turned, and whose arms point where we say, as the chest sees it */
const body = (left: number[], right: number[], turn = 0) => {
  const c = Math.cos(turn), s = Math.sin(turn), R = [[c, -s, 0], [s, c, 0], [0, 0, 1]], data = new Float32Array(36), put = (at: number, M: number[][]) => M.forEach((r, i) => r.forEach((v, j) => { data[at + i * 4 + j] = v; }));
  const arm = (d: number[], sign: number) => { const x = d.map((v) => v * sign), t = Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0], y0 = [t[1] * x[2] - t[2] * x[1], t[2] * x[0] - t[0] * x[2], t[0] * x[1] - t[1] * x[0]], l = Math.hypot(...y0), y = y0.map((v) => v / l), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; return R.map((r) => [x, y, z].map((a) => r[0] * a[0] + r[1] * a[1] + r[2] * a[2])); };
  put(0, R); put(12, arm(left, 1)); put(24, arm([-right[0], right[1], right[2]], -1)); return data;
};
const w = (l: number[], r: number[], turn = 0) => Array.from(drapeWeights(body(l, r, turn), 0, { of, rest, arm: [1, 2], chest: 0 }, new Float32Array(10)));

describe('a shirt that is real cloth', () => {
  it('lies in each place exactly as it was made there, each side by its own arm', () => {
    D.forEach((l, i) => D.forEach((r, j) => { const v = w(l, r, 0.7); for (let k = 1; k < 6; k++) { expect(v[k - 1]).toBeCloseTo(+(k === i), 2); expect(v[k + 4]).toBeCloseTo(+(k === j), 2); } }));
  });
  it('never jumps, and never adds up to more than one shirt', () => {
    let last: number[] | null = null, most = 0; for (let t = 0; t <= 400; t++) { const a = t / 400, i = Math.min(4, Math.floor(a * 5)), f = a * 5 - i, d = D[i].map((v, q) => v + (D[i + 1][q] - v) * f), l = Math.hypot(...d), v = w(d.map((x) => x / l), D[0]); expect(v.slice(0, 5).reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(1.0001); v.forEach((x) => expect(x).toBeGreaterThanOrEqual(0)); if (last) most = Math.max(most, ...v.map((x, q) => Math.abs(x - last![q]))); last = v; }
    expect(most).toBeLessThan(0.05);
  });
});
