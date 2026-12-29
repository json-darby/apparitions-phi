// Where you can put your feet in a room: a grid of small squares, true where a person fits, and the way from one to another.
export interface Walk { x0: number; z0: number; nx: number; nz: number; /** the side of a square, metres */ cell: number; /** 1 where you can stand and also get to from the street */ ok: Uint8Array; /** where you come in from, and where you stop to look round */ from: [number, number]; to: [number, number] }

export const cellOf = (w: Walk, x: number, z: number) => { const i = Math.floor((x - w.x0) / w.cell), j = Math.floor((z - w.z0) / w.cell); return i < 0 || j < 0 || i >= w.nx || j >= w.nz ? -1 : j * w.nx + i; };
const mid = (w: Walk, c: number): [number, number] => [w.x0 + ((c % w.nx) + 0.5) * w.cell, w.z0 + (Math.floor(c / w.nx) + 0.5) * w.cell];
export const free = (w: Walk, x: number, z: number) => { const c = cellOf(w, x, z); return c >= 0 && w.ok[c] === 1; };

/** from what stands in the way (1 = something is there at body height) to where a person fits. Null when there is no way in */
export function ground(x0: number, z0: number, nx: number, nz: number, cell: number, full: Uint8Array, girth: number, door: number): Walk | null {
  const r = Math.ceil(girth / cell), fits = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let ok = 1; for (let b = -r; b <= r && ok; b++) for (let a = -r; a <= r; a++) { if (Math.hypot(a, b) * cell > girth) continue; const p = i + a, q = j + b; if (p < 0 || p >= nx || q < 0 || (q < nz && full[q * nx + p])) { ok = 0; break; } } fits[j * nx + i] = ok; }
  // everywhere you can get to from the pavement
  const ok = new Uint8Array(nx * nz), line: number[] = []; for (let i = 0; i < nx; i++) { const c = (nz - 1) * nx + i; if (fits[c]) { ok[c] = 1; line.push(c); } }
  for (let h = 0; h < line.length; h++) { const c = line[h], i = c % nx, j = Math.floor(c / nx); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= nx || q >= nz) continue; const n = q * nx + p; if (fits[n] && !ok[n]) { ok[n] = 1; line.push(n); } } }
  const w: Walk = { x0, z0, nx, nz, cell, ok, from: [0, door], to: [0, 0] }; let best = 1e9; for (const c of line) { const [x, z] = mid(w, c); if (z > -0.9) continue; const d = Math.abs(z + 1.9) + Math.abs(x) * 0.6; if (d < best) { best = d; w.to = [x, z]; } } if (best > 4) return null;
  const p = way(w, w.to, [0, door], true); if (!p) return null; w.from = p[p.length - 1]; return w;
}
/** can you walk straight from one to the other? */
export function clear(w: Walk, a: [number, number], b: [number, number]) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (w.cell * 0.5)); for (let k = 0; k <= n; k++) if (!free(w, a[0] + ((b[0] - a[0]) * k) / (n || 1), a[1] + ((b[1] - a[1]) * k) / (n || 1))) return false; return true; }
/** the nearest square to a spot that you can stand on */
export function nearest(w: Walk, x: number, z: number, within = 1.2): [number, number] | null { let best: [number, number] | null = null, d = within; for (let c = 0; c < w.ok.length; c++) if (w.ok[c]) { const m = mid(w, c), e = Math.hypot(m[0] - x, m[1] - z); if (e < d) { d = e; best = m; } } return best; }
/** the short way between two spots, with the corners taken off. `out`: b is on the pavement, and any square of the last row will do */
export function way(w: Walk, a: [number, number], b: [number, number], out = false): [number, number][] | null {
  const s = cellOf(w, ...a), e = out ? -1 : cellOf(w, ...b); if (s < 0 || !w.ok[s] || (!out && (e < 0 || !w.ok[e]))) return null; const cost = new Float32Array(w.ok.length).fill(1e9), from = new Int32Array(w.ok.length).fill(-1), open = [s]; cost[s] = 0; let end = -1;
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]];
  while (open.length) { let k = 0; for (let q = 1; q < open.length; q++) if (cost[open[q]] < cost[open[k]]) k = q; const c = open.splice(k, 1)[0], i = c % w.nx, j = Math.floor(c / w.nx); if (out ? j === w.nz - 1 : c === e) { end = c; break; } for (const [p, q, l] of D) { const x = i + p, y = j + q; if (x < 0 || y < 0 || x >= w.nx || y >= w.nz) continue; const n = y * w.nx + x; if (!w.ok[n] || (p && q && (!w.ok[j * w.nx + x] || !w.ok[y * w.nx + i]))) continue; const t = cost[c] + l; if (t < cost[n] - 1e-4) { if (cost[n] > 1e8) open.push(n); cost[n] = t; from[n] = c; } } }
  if (end < 0) return null; const all: [number, number][] = []; for (let c = end; c >= 0; c = from[c]) all.unshift(mid(w, c)); all[0] = a; if (!out) all[all.length - 1] = b;
  const path = [all[0]]; let i = 0; while (i < all.length - 1) { let j = all.length - 1; while (j > i + 1 && !clear(w, all[i], all[j])) j--; path.push(all[j]); i = j; } return path;
}

/** the same room with somebody working in it. Nobody walks through where they stand, or out past the threshold: the pavement
 *  belongs to the people on it. `enter` is the way in, from the middle of the open doorway (so nobody can be in front of you) to where you stop.
 *  spots: x, z, how wide; the first is who you turn to · edge: you stay behind this line, z · door: where you appear, z · look: which way you face, when the room itself is what to see first */
export interface Tended extends Walk { enter: [number, number][]; /** where you look once you are there: straight in, or far enough round to have whoever works there in the picture */ yaw: number }
export function tend(w: Walk, spots: readonly (readonly [number, number, number])[], edge = -0.6, door = -0.35, stop?: readonly [number, number], look?: number): Tended | null {
  const { nx, cell } = w, open = w.ok.slice(); for (let c = 0; c < open.length; c++) if (open[c]) { const [x, z] = mid(w, c); if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < s[2])) open[c] = 0; }
  // what you can still reach from the street once they are standing there
  const flood = (ok: Uint8Array, from: number[]) => { const out = new Uint8Array(ok.length), line = from.filter((c) => ok[c]); for (const c of line) out[c] = 1; for (let h = 0; h < line.length; h++) { const c = line[h], i = c % nx, j = Math.floor(c / nx); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = i + a, q = j + b, n = q * nx + p; if (p < 0 || q < 0 || p >= nx || q >= w.nz || !ok[n] || out[n]) continue; out[n] = 1; line.push(n); } } return out; };
  const all: Walk = { ...w, ok: flood(open, Array.from({ length: nx }, (_, i) => (w.nz - 1) * nx + i)) }, [gx, gz] = stop ?? w.to; let best = -1, d = 1e9; for (let c = 0; c < all.ok.length; c++) if (all.ok[c]) { const [x, z] = mid(w, c), e = Math.hypot(x - gx, z - gz); if (z < edge - cell && e < d) { d = e; best = c; } } if (best < 0) return null;
  const to = mid(w, best), p = way(all, to, w.from, true); if (!p) return null; let k = 1; while (k < p.length - 1 && p[k][1] < door) k++; const a = p[k - 1], b = p[k], t = b[1] > a[1] ? Math.min(1, Math.max(0, (door - a[1]) / (b[1] - a[1]))) : 0, from: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const who = spots[0], turn = who ? Math.atan2(who[0] - to[0], to[1] - who[1]) : 0, yaw = look ?? (Math.abs(turn) > 0.24 ? turn - Math.sign(turn) * 0.24 : 0); const inside = all.ok.slice(); for (let c = 0; c < inside.length; c++) if (mid(w, c)[1] > edge) inside[c] = 0; return { ...w, ok: flood(inside, [best]), from, to, yaw, enter: [from, ...p.slice(0, k).reverse()] };
}
