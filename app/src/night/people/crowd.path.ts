// The way through the stools and the parked bikes: an ordinary shortest path over the 20 cm squares of one strip of
// pavement, a few metres at a time. People who are standing about are in the way too, only softer than a wall.
import { CELL, type Ground, type Strip } from './crowd.ground';

const { abs, max, min, floor, sqrt } = Math, MAX = 6400, G = new Float32Array(MAX), FROM = new Int32Array(MAX), SEEN = new Int32Array(MAX), SOFT = new Float32Array(MAX), HEAP = new Int32Array(MAX * 3), KEY = new Float32Array(MAX * 3), DJ = [1, -1, 0, 0, 1, 1, -1, -1], DI = [0, 0, 1, -1, 1, -1, 1, -1];
let run = 0, size = 0;
const put = (c: number, k: number) => { let i = size++; while (i > 0) { const p = (i - 1) >> 1; if (KEY[p] <= k) break; HEAP[i] = HEAP[p]; KEY[i] = KEY[p]; i = p; } HEAP[i] = c; KEY[i] = k; };
const take = () => { const top = HEAP[0], c = HEAP[--size], k = KEY[size]; let i = 0; for (;;) { let q = i * 2 + 1; if (q >= size) break; if (q + 1 < size && KEY[q + 1] < KEY[q]) q++; if (KEY[q] >= k) break; HEAP[i] = HEAP[q]; KEY[i] = KEY[q]; i = q; } HEAP[i] = c; KEY[i] = k; return top; };

/** how many squares a way may have */ export const STEPS = 72;
/** a way somebody has in mind: the squares, as z and x, first to last */
export class Way { n = 0; i = 0; z = new Float32Array(STEPS); x = new Float32Array(STEPS); /** where it was meant to lead */ tx = 0; tz = 0; row = false; until = -1; /** it gets there */ ok = false; }
/** those standing in the way: their places, filled by the caller */
export const STAND = { n: 0, x: new Float32Array(64), z: new Float32Array(64) };

/** from (x, z) to (tx, tz); or, with row, to anywhere level with tz, tx being only where they would like to be */
export function route(s: Strip, w: Way, x: number, z: number, tx: number, tz: number, row: boolean) {
  const nu = s.nu, half = s.half, cell = (v: number) => min(s.nz - 1, max(0, floor((v - s.lo) / CELL))), col = (v: number) => min(nu - 1, max(0, floor((v * s.side - half) / CELL))); const a = cell(z), b = cell(tz), j0 = max(0, min(a, b) - 14), j1 = min(s.nz - 1, max(a, b) + 14, j0 + floor(MAX / nu) - 1), ia = col(x), ib = col(tx), id = (j: number, i: number) => (j - j0) * nu + i;
  w.tx = tx; w.tz = tz; w.row = row; w.i = 0; w.n = 0; run++; size = 0; const N = (j1 - j0 + 1) * nu; SOFT.fill(0, 0, N);
  for (let k = 0; k < STAND.n; k++) { const J = (STAND.z[k] - s.lo) / CELL - 0.5, I = (STAND.x[k] * s.side - half) / CELL - 0.5; if (abs(STAND.x[k] - tx) + abs(STAND.z[k] - tz) < 0.3) continue; for (let j = max(j0, floor(J - 2)); j <= min(j1, J + 3); j++) for (let i = max(0, floor(I - 2)); i <= min(nu - 1, I + 3); i++) { const d = ((j - J) ** 2 + (i - I) ** 2) * CELL * CELL; if (d < 0.27) SOFT[id(j, i)] += d < 0.17 ? 16 : 5; } }
  const far = (j: number, i: number) => { const dj = abs(j - b), di = row ? 0 : abs(i - ib); return max(dj, di) + 0.41 * min(dj, di); }; const start = id(min(j1, a), ia); G[start] = 0; FROM[start] = -1; SEEN[start] = run; put(start, far(a, ia)); let best = start, bd = far(a, ia), end = -1;
  for (let guard = 0; size && guard < 5200; guard++) {
    const c = take(), j = floor(c / nu) + j0, i = c % nu, f = far(j, i), g = G[c]; if (f < bd - 0.01) { bd = f; best = c; } if (f < 0.5) { end = c; break; }
    for (let k = 0; k < 8; k++) { const J = j + DJ[k], I = i + DI[k]; if (J < j0 || J > j1 || I < 0 || I >= nu) continue; const r = s.clear[J * nu + I]; if (r < 21) { const da = max(abs(J - a), abs(I - ia)), db = row ? 99 : max(abs(J - b), abs(I - ib)); if (!(da < 3 && r >= s.clear[a * nu + ia] - 1) && !(db < 4 && r >= 7)) continue; } if (k > 3 && (s.clear[j * nu + I] < 8 || s.clear[J * nu + i] < 8)) continue;
      const n = id(J, I), t = g + (k > 3 ? 1.414 : 1) * (1 + (r < 30 ? 0.8 : r < 45 ? 0.25 : 0) + (row ? abs(I - ib) * 0.025 : 0)) + SOFT[n]; if (SEEN[n] === run && G[n] <= t + 1e-4) continue; SEEN[n] = run; G[n] = t; FROM[n] = c; if (size < HEAP.length - 1) put(n, t + far(J, I)); }
  }
  w.ok = end >= 0; if (end < 0) end = best; let n = 0; for (let c = end; c >= 0; c = FROM[c]) n++; let k = n - 1; for (let c = end; c >= 0; c = FROM[c], k--) if (k < STEPS) { w.z[k] = s.lo + (floor(c / nu) + j0 + 0.5) * CELL; w.x[k] = s.side * (half + (c % nu + 0.5) * CELL); } w.n = min(n, STEPS); return w.ok;
}
/** the furthest square of their way they can walk straight to from here */
export function ahead(g: Ground, s: Strip, w: Way, x: number, z: number): number {
  let m = 1e9, at = w.i; for (let k = w.i; k < min(w.n, w.i + 8); k++) { const d = (w.x[k] - x) ** 2 + (w.z[k] - z) ** 2; if (d < m) { m = d; at = k; } } w.i = at; const last = w.n - 1, here = min(0.2, g.room(s, x, z));
  for (const q of LOOK) { const k = min(last, at + q), dx = w.x[k] - x, dz = w.z[k] - z, d = sqrt(dx * dx + dz * dz), n = max(1, floor(d / 0.16)); let ok = true; for (let t = 1; t <= n && ok; t++) { const r = g.room(s, x + dx * t / n, z + dz * t / n), e = d * (1 - t / n); if (r < 0.2 && !(d * t / n < 0.35 && r >= here - 0.02) && !(k === last && e < 0.6 && r >= 0.06)) ok = false; } if (ok) return k; } return min(last, at + 1);
}
const LOOK = [15, 10, 7, 4, 2];
