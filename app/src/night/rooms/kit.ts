// The insides of the buildings, built for real. A room is made of thousands of small pieces (a bottle, a drawer handle,
// a stool), each a few faces; then the light of its own lamps is worked out once, with shadows, and kept in the
// pieces. So at night on a phone a full shop costs hardly more to draw than an empty one. No drawing in here and no
// page: it runs in a worker.
import { ground, type Walk } from './walk';
export type V = [number, number, number];

/** the sheets everything is printed on (prints.ts paints them). The first ones repeat, the rest are cut into cells */
export const S = { flat: 0, plank: 1, floor: 2, tile: 3, terrazzo: 4, plaster: 5, cloth: 6, rattan: 7, brick: 8, marble: 9, steel: 10, card: 11, pleat: 12, leaf: 13, label: 14, pack: 15, snack: 16, book: 17, poster: 18, menu: 19, tag: 20, food: 21, skin: 22, note: 23, rug: 24, screen: 25, drink: 26, wrap: 27, sign: 28, neon: 29, plate: 30 } as const;
/** add this to a sheet: the same thing with rain on it, so it mirrors what stands over it (only where the ground is level, at the height of the road) */ export const WET = 64;
export const SHEETS = 31;
/** across and down, for the ones cut into cells */
export const CUT: Record<number, [number, number]> = { [S.leaf]: [2, 2], [S.label]: [4, 8], [S.pack]: [4, 4], [S.snack]: [4, 4], [S.book]: [8, 2], [S.poster]: [3, 2], [S.menu]: [1, 2], [S.tag]: [4, 8], [S.food]: [4, 4], [S.skin]: [4, 4], [S.note]: [4, 2], [S.rug]: [2, 2], [S.screen]: [2, 2], [S.drink]: [4, 4], [S.wrap]: [4, 2], [S.sign]: [2, 8], [S.neon]: [2, 4], [S.plate]: [4, 4] };

export interface Mat {
  /** which sheet */ s: number; /** its colour, 0..1 (as light, not as paint on a screen) */ c: V;
  /** how shiny, 0..1 */ g?: number; /** how much it glows by itself, 0..4 */ e?: number;
  /** repeats a metre, for the ones that repeat */ k?: number; /** which cell, for the ones that are cut */ n?: number;
  /** too small to throw a shadow */ air?: boolean;
  /** out on the pavement: the street lights it as well */ out?: boolean;
  /** cut it finer, so the light on it is smooth: metres */ fine?: number;
}
export interface Lamp { p: V; /** colour times strength */ c: V; /** the other end, for a tube */ q?: V; /** how far below it starts to matter, m: softens it */ r?: number; /** shines only this way */ d?: V; /** one of the few that polished things mirror: up to four a room, else the strongest are taken */ lead?: boolean; /** how much of it hangs in the air, 0..1 */ air?: number }

/** a whole wall of light, as polished things see it: its middle, half its width and height, its colour */
export interface Panel { p: V; w: number; h: number; c: V; /** it is on a side wall */ side?: boolean; /** or no wall at all: rings of light overhead, flat, half as long and half as wide, one and a smaller one */ ring?: [number, number, number, number]; /** round at the top; with no shelves, round altogether */ arch?: boolean; /** shelves; 1 is upright ribs, 0 a plain sheet of light */ rows: number; /** something this high, at this z, hides the foot of it from the floor */ over?: [number, number] }

const { PI, cos, sin, sqrt, abs, min, max, floor, ceil, hypot } = Math;
export function dice(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const mat = (s: number, c: V | number, o: Partial<Mat> = {}): Mat => ({ s, c: typeof c === 'number' ? [c, c, c] : c, ...o });
export const hue = (h: number, s: number, v: number): V => { const k = (n: number) => { const q = (n + h * 6) % 6; return v * (1 - s * max(0, min(1, min(q, 4 - q)))); }; return [k(5), k(3), k(1)]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a: V): V => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mixv = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** how big a thing looks: its two longer sides together */ const bulk = (a: number, b: number, c: number) => { const q = [abs(a), abs(b), abs(c)].sort((x, y) => y - x); return sqrt(q[0] * q[1]); };

/** one corner, before it is packed: place 3, facing 3, u, v, sheet, colour 3, gloss, glow, air, out */
const N = 16;
export class Kit {
  /** out on the pavement from here on */ out = false; v: number[] = []; i: number[] = []; /** how high its floor is, when it is a room and not a thing */ floor: number | null = null; /** glass is drawn last, over the rest */ glass: number[] = []; /** how big the thing is that each triangle belongs to, metres: from far off the small ones are left out */ of: number[] = []; private part = 0; /** the wide flat pieces, as [first corner, across, up]: their light is smoothed */ flats: [number, number, number][] = []; lamps: Lamp[] = []; /** what the room itself throws back at everything */ amb: V = [0.05, 0.05, 0.05];
  readonly r: () => number; private at: V = [0, 0, 0]; private co = 1; private si = 0; private stack: [V, number, number][] = [];
  constructor(seed: number) { this.r = dice(seed); }

  /** everything inside `f` is made round this spot, turned by `turn` (radians, seen from above, 0 faces the street) */
  put(x: number, y: number, z: number, turn: number, f: () => void) { this.stack.push([this.at, this.co, this.si]); const o = this.w([x, y, z]), c = cos(turn), s = sin(turn), co = this.co * c - this.si * s, si = this.si * c + this.co * s; this.at = o; this.co = co; this.si = si; f(); [this.at, this.co, this.si] = this.stack.pop()!; return this; }
  private w(p: V): V { return [this.at[0] + p[0] * this.co + p[2] * this.si, this.at[1] + p[1], this.at[2] - p[0] * this.si + p[2] * this.co]; }
  private d(p: V): V { return [p[0] * this.co + p[2] * this.si, p[1], -p[0] * this.si + p[2] * this.co]; }
  lamp(l: Lamp) { this.lamps.push({ ...l, p: this.w(l.p), q: l.q && this.w(l.q), d: l.d && this.d(l.d) }); return this; }
  /** up to two of these in a room */ panels: Panel[] = []; panel(l: Panel) { this.panels.push({ ...l, p: this.w(l.p), over: l.over && [l.over[0], l.over[1] + this.at[1]] }); return this; }
  pick<T>(a: readonly T[]): T { return a[floor(this.r() * a.length) % a.length]; }
  /** somewhere between */ any(a: number, b: number) { return a + (b - a) * this.r(); }

  /** all of this is one thing, this big */ private as(size: number, f: () => void) { const was = this.part; if (!was) this.part = size; f(); this.part = was; return this; }
  private corner(p: V, n: V, u: number, v: number, m: Mat) { const P = this.w(p), Q = this.d(n); this.v.push(P[0], P[1], P[2], Q[0], Q[1], Q[2], u, v, m.s, m.c[0], m.c[1], m.c[2], m.g ?? 0, m.e ?? 0, m.air ? 1 : 0, m.out || this.out ? 1 : 0); return this.v.length / N - 1; }
  /** where in its sheet a cell is: u from the left, v from the bottom */
  static cell(s: number, n: number): [number, number, number, number] { const [a, b] = CUT[s] ?? [1, 1], c = ((n % (a * b)) + a * b) % (a * b), x = c % a, y = floor(c / a), e = 0.004; return [x / a + e, 1 - (y + 1) / b + e, (x + 1) / a - e, 1 - y / b - e]; }
  /** four corners, anticlockwise from bottom left as you look at it. n: the facing at each, when it is a piece of something round */
  quad(a: V, b: V, c: V, d: V, m: Mat, o: { uv?: [number, number, number, number]; n?: [V, V, V, V]; glass?: boolean } = {}) {
    const U = sub(b, a), T = sub(d, a); let n = cross(U, T); if (hypot(...n) < 1e-10) n = cross(sub(d, c), sub(b, c)).map((q) => q) as V; n = unit(n);
    const w = hypot(...U), h = hypot(...T), k = m.k ?? 1, cut = CUT[m.s] && m.n !== undefined, uv = o.uv ?? (cut ? Kit.cell(m.s, m.n!) : [0, 0, w * k, h * k]), q = m.fine && !o.n ? m.fine : 9, nx = max(1, min(40, ceil(w / q))), ny = max(1, min(40, ceil(h / q))), to = o.glass ? this.glass : this.i, NN = o.n ?? [n, n, n, n];
    const base = this.v.length / N; if (m.fine && nx > 3 && ny > 3) this.flats.push([base, nx, ny]); for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { const s = x / nx, t = y / ny, P = mixv(mixv(a, b, s), mixv(d, c, s), t), M = nx + ny > 2 ? n : (y ? (x ? NN[2] : NN[3]) : x ? NN[1] : NN[0]); this.corner(P, M, uv[0] + (uv[2] - uv[0]) * s, uv[1] + (uv[3] - uv[1]) * t, m); }
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const e = base + y * (nx + 1) + x; to.push(e, e + 1, e + nx + 2, e, e + nx + 2, e + nx + 1); if (!o.glass) { const g = this.part || sqrt(w * h); this.of.push(g, g); } } return this;
  }
  /** faces: front (to the street), back k, left l, right r, top t, bottom b */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: Mat, faces = 'flrt', front?: Mat) { return this.as(bulk(x1 - x0, y1 - y0, z1 - z0), () => {
    if (faces.includes('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], front ?? m);
    if (faces.includes('k')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], m);
    if (faces.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], m);
    if (faces.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], m);
    if (faces.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], m);
    if (faces.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], m); });
  }
  /** a box with its edges taken off, so the light catches them: for anything you could touch */
  soft(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: Mat, e = 0.012, faces = 'flrt') { return this.as(bulk(x1 - x0, y1 - y0, z1 - z0), () => {
    e = min(e, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2); const X0 = x0 + e, X1 = x1 - e, Y1 = y1 - e, Z0 = z0 + e, Z1 = z1 - e, f = faces.includes('f'), l = faces.includes('l'), r = faces.includes('r'), t = faces.includes('t'), k = faces.includes('k');
    if (f) this.quad([X0, y0, z1], [X1, y0, z1], [X1, Y1, z1], [X0, Y1, z1], m); if (k) this.quad([X1, y0, z0], [X0, y0, z0], [X0, Y1, z0], [X1, Y1, z0], m); if (l) this.quad([x0, y0, Z0], [x0, y0, Z1], [x0, Y1, Z1], [x0, Y1, Z0], m); if (r) this.quad([x1, y0, Z1], [x1, y0, Z0], [x1, Y1, Z0], [x1, Y1, Z1], m); if (t) this.quad([X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0], m);
    if (f && t) this.quad([X0, Y1, z1], [X1, Y1, z1], [X1, y1, Z1], [X0, y1, Z1], m); if (l && t) this.quad([x0, Y1, Z0], [x0, Y1, Z1], [X0, y1, Z1], [X0, y1, Z0], m); if (r && t) this.quad([x1, Y1, Z1], [x1, Y1, Z0], [X1, y1, Z0], [X1, y1, Z1], m); if (k && t) this.quad([X1, Y1, z0], [X0, Y1, z0], [X0, y1, Z0], [X1, y1, Z0], m);
    if (f && l) this.quad([x0, y0, Z1], [X0, y0, z1], [X0, Y1, z1], [x0, Y1, Z1], m); if (f && r) this.quad([X1, y0, z1], [x1, y0, Z1], [x1, Y1, Z1], [X1, Y1, z1], m); if (faces.includes('b')) this.quad([X0, y0, Z0], [X1, y0, Z0], [X1, y0, Z1], [X0, y0, Z1], m); });
  }
  /** something turned: [how wide, how high] up its side. from, to: how much of the way round, 0 faces the street */
  turn(x: number, z: number, y: number, prof: [number, number][], n: number, m: Mat, o: { from?: number; to?: number; uv?: [number, number, number, number]; flat?: boolean } = {}) {
    return this.as(sqrt(max(0.01, ...prof.map((q) => q[0])) * 2 * max(0.02, ...prof.map((q) => q[1] - prof[0][1]))), () => { const a0 = o.from ?? -PI, a1 = o.to ?? PI, uv = o.uv ?? (CUT[m.s] && m.n !== undefined ? Kit.cell(m.s, m.n) : undefined), len = prof.reduce((q, p, j) => q + (j ? hypot(p[0] - prof[j - 1][0], p[1] - prof[j - 1][1]) : 0), 0) || 1; let run = 0;
    for (let j = 0; j + 1 < prof.length; j++) { const [r0, h0] = prof[j], [r1, h1] = prof[j + 1], l = hypot(r1 - r0, h1 - h0); if (l < 1e-6) continue; const nr = (h1 - h0) / l, ny = -(r1 - r0) / l, R = max(r0, r1);
      for (let k = 0; k < n; k++) { const g = a0 + ((a1 - a0) * k) / n, h = a0 + ((a1 - a0) * (k + 1)) / n, p = (q: number, r: number, e: number): V => [x + sin(q) * r, y + e, z + cos(q) * r], nn = (q: number): V => o.flat ? [sin((g + h) / 2) * nr, ny, cos((g + h) / 2) * nr] : [sin(q) * nr, ny, cos(q) * nr], s0 = k / n, s1 = (k + 1) / n, t0 = run / len, t1 = (run + l) / len, K = m.k ?? 1;
        this.quad(p(g, r0, h0), p(h, r0, h0), p(h, r1, h1), p(g, r1, h1), m, { n: [nn(g), nn(h), nn(h), nn(g)], uv: uv ? [uv[0] + (uv[2] - uv[0]) * s0, uv[1] + (uv[3] - uv[1]) * t0, uv[0] + (uv[2] - uv[0]) * s1, uv[1] + (uv[3] - uv[1]) * t1] : [s0 * (a1 - a0) * R * K, run * K, s1 * (a1 - a0) * R * K, (run + l) * K] }); }
      run += l; }
    });
  }
  /** a bar, a wire, a leg */
  rod(a: V, b: V, r: number, m: Mat, n = 5, r2 = r) {
    return this.as(min(sqrt(hypot(...sub(b, a)) * 2 * r), 8 * r), () => { const ax = unit(sub(b, a)), s = unit(cross(ax, abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(ax, s), L = hypot(...sub(b, a)), K = m.k ?? 1, dir = (q: number): V => [s[0] * cos(q) + t[0] * sin(q), s[1] * cos(q) + t[1] * sin(q), s[2] * cos(q) + t[2] * sin(q)], at = (p: V, q: number, w: number): V => { const d = dir(q); return [p[0] + d[0] * w, p[1] + d[1] * w, p[2] + d[2] * w]; };
    for (let k = 0; k < n; k++) { const g = (k / n) * 2 * PI, h = ((k + 1) / n) * 2 * PI; this.quad(at(a, h, r), at(a, g, r), at(b, g, r2), at(b, h, r2), m, { n: [dir(h), dir(g), dir(g), dir(h)], uv: [0, 0, 0.1 * K, L * K] }); } });
  }
  /** through several points */ wire(p: V[], r: number, m: Mat, n = 4) { return this.as(8 * r, () => { for (let k = 1; k < p.length; k++) this.rod(p[k - 1], p[k], r, m, n); }); }
  /** hanging between two points */ sag(a: V, b: V, drop: number, r: number, m: Mat, steps = 7) { const p: V[] = []; for (let k = 0; k <= steps; k++) { const t = k / steps, q = mixv(a, b, t); q[1] -= drop * 4 * t * (1 - t); p.push(q); } return this.wire(p, r, m, 3); }
  /** a flat thing on a wall that faces the street, its middle at x, y */
  card(x: number, y: number, z: number, w: number, h: number, m: Mat, lean = 0) { return this.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z - lean], [x - w / 2, y + h / 2, z - lean], m); }
  /** something round like a ball, squashed as you like */
  ball(x: number, y: number, z: number, r: number, m: Mat, n = 6, sy = 1) { const p: [number, number][] = []; const j = max(3, floor(n * 0.6)); for (let k = 0; k <= j; k++) { const a = (k / j) * PI; p.push([max(0, sin(a)) * r, (-cos(a)) * r * sy]); } return this.turn(x, z, y, p, n, m); }
}

/** what the drawing side gets: 24 bytes a corner */
export interface Baked { v: ArrayBuffer; i: Uint32Array; /** corners of glass, after the rest */ solid: number; glass: number; /** how many corners belong to things of at least 0, 1, 2 .. centimetres: the biggest come first */ least: Uint32Array; lamps: Float32Array; /** where you can walk, when you can walk in at all */ walk: Walk | null }
const CELL = 0.055;

/** what stands at body height, glass and all, and so where a person fits */
function feet(k: Kit, floor: number): Walk | null {
  const cell = 0.1, out = 1.7; let x0 = 9e9, x1 = -9e9, z0 = 9e9; const v = k.v; for (let i = 0; i < v.length; i += N) { if (v[i + 2] > 0.05) continue; x0 = min(x0, v[i]); x1 = max(x1, v[i]); z0 = min(z0, v[i + 2]); }
  const nx = ceil((x1 - x0) / cell), nz = ceil((out - z0) / cell), full = new Uint8Array(nx * nz), lo = floor + 0.28, hi = floor + 1.78;
  for (const L of [k.i, k.glass]) for (let t = 0; t < L.length; t += 3) { const a = L[t] * N, b = L[t + 1] * N, c = L[t + 2] * N; if (max(v[a + 1], v[b + 1], v[c + 1]) < lo || min(v[a + 1], v[b + 1], v[c + 1]) > hi) continue; const m = ceil(max(hypot(v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]), hypot(v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]), hypot(v[c] - v[b], v[c + 1] - v[b + 1], v[c + 2] - v[b + 2])) / 0.06);
    for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) { const s = m ? p / m : 0, r = m ? q / m : 0, y = v[a + 1] + (v[b + 1] - v[a + 1]) * s + (v[c + 1] - v[a + 1]) * r; if (y < lo || y > hi) continue; const i = Math.floor((v[a] + (v[b] - v[a]) * s + (v[c] - v[a]) * r - x0) / cell), j = Math.floor((v[a + 2] + (v[b + 2] - v[a + 2]) * s + (v[c + 2] - v[a + 2]) * r - z0) / cell); if (i >= 0 && j >= 0 && i < nx && j < nz) full[j * nx + i] = 1; } }
  return ground(x0, z0, nx, nz, cell, full, 0.2, out - cell);
}

/** Works out the light: what each lamp gives each corner, with what stands in the way, and how much of the room it can see. */
export function bake(k: Kit): Baked {
  const n = k.v.length / N, v = k.v; let x0 = 9e9, y0 = 9e9, z0 = 9e9, x1 = -9e9, y1 = -9e9, z1 = -9e9;
  for (let i = 0; i < n; i++) { const x = v[i * N], y = v[i * N + 1], z = v[i * N + 2]; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); z0 = min(z0, z); z1 = max(z1, z); }
  x0 -= CELL; y0 -= CELL; z0 -= CELL; const X = ceil((x1 - x0) / CELL) + 2, Y = ceil((y1 - y0) / CELL) + 2, Z = ceil((z1 - z0) / CELL) + 2, G = new Uint8Array(X * Y * Z);
  // every solid face, into a grid of small cubes
  for (let t = 0; t < k.i.length; t += 3) { const a = k.i[t] * N, b = k.i[t + 1] * N, c = k.i[t + 2] * N; if (v[a + 14] || v[a + 13] > 0.35) continue; const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], m = ceil(max(hypot(ux, uy, uz), hypot(wx, wy, wz), hypot(ux - wx, uy - wy, uz - wz)) / (CELL * 0.7));
    for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) { const s = m ? p / m : 0, r = m ? q / m : 0, gx = floor((v[a] + ux * s + wx * r - x0) / CELL), gy = floor((v[a + 1] + uy * s + wy * r - y0) / CELL), gz = floor((v[a + 2] + uz * s + wz * r - z0) / CELL); G[(gz * Y + gy) * X + gx] = 1; } }
  const hit = (px: number, py: number, pz: number, dx: number, dy: number, dz: number, far: number) => { let s = CELL * 1.7; while (s < far) { const gx = floor((px + dx * s - x0) / CELL), gy = floor((py + dy * s - y0) / CELL), gz = floor((pz + dz * s - z0) / CELL); if (gx < 0 || gy < 0 || gz < 0 || gx >= X || gy >= Y || gz >= Z) return far; if (G[(gz * Y + gy) * X + gx]) return s; s += CELL * 0.85; } return far; };
  // spread over a dome, the same for every corner so that neighbours agree
  const D: V[] = []; for (let q = 0; q < 14; q++) { const h = 1 - (q + 0.5) / 14 * 0.92, r = sqrt(1 - h * h), g = q * 2.39996; D.push([cos(g) * r, h, sin(g) * r]); }
  const out = new ArrayBuffer(n * 24), P = new Int16Array(out), B = new Int8Array(out), U = new Uint8Array(out), byte = (q: number) => max(0, min(255, Math.round(q * 255))), root = (q: number) => byte(sqrt(max(0, min(1, q)))), seen = new Map<string, V>(), shut = new Map<string, number>(), all = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = i * N, x = v[o], y = v[o + 1], z = v[o + 2], nx = v[o + 3], ny = v[o + 4], nz = v[o + 5], glow = v[o + 13]; let L: V, open = 1;
    if (glow > 0.6) L = [0.3, 0.3, 0.3]; else {
      const key = `${Math.round(x * 90)},${Math.round(y * 90)},${Math.round(z * 90)},${Math.round(nx * 3)},${Math.round(ny * 3)},${Math.round(nz * 3)},${v[o + 15]}`, had = seen.get(key); if (had) { L = had; open = shut.get(key)!; } else {
        const ax = abs(nx) > 0.8 ? 0 : 1, tx = ax ? 0 : nz, ty = ax ? -nz : 0, tz = ax ? ny : -nx, tl = hypot(tx, ty, tz) || 1, t: V = [tx / tl, ty / tl, tz / tl], b: V = [ny * t[2] - nz * t[1], nz * t[0] - nx * t[2], nx * t[1] - ny * t[0]], px = x + nx * 0.02, py = y + ny * 0.02, pz = z + nz * 0.02; let ao = 0; for (const d of D) { const ux = t[0] * d[0] + nx * d[1] + b[0] * d[2], uy = t[1] * d[0] + ny * d[1] + b[1] * d[2], uz = t[2] * d[0] + nz * d[1] + b[2] * d[2], far = 0.95; ao += hit(px, py, pz, ux, uy, uz, far) / far; } ao /= D.length; ao = 0.12 + 0.88 * ao * ao;
        open = ao; shut.set(key, ao); const own = v[o + 15] ? 0.12 : 1; /* outside, the street lights it */ L = [k.amb[0] * ao * own, k.amb[1] * ao * own, k.amb[2] * ao * own];
        for (const l of k.lamps) { const steps = l.q ? 3 : 1; for (let q = 0; q < steps; q++) { const s = l.q ? (q + 0.5) / steps : 0, lx = l.p[0] + (l.q ? (l.q[0] - l.p[0]) * s : 0) - x, ly = l.p[1] + (l.q ? (l.q[1] - l.p[1]) * s : 0) - y, lz = l.p[2] + (l.q ? (l.q[2] - l.p[2]) * s : 0) - z, d = hypot(lx, ly, lz) || 1e-3, c = (nx * lx + ny * ly + nz * lz) / d; if (c < -0.25) continue; let e = max(0, c * 0.86 + 0.14) / (d * d + (l.r ?? 0.35)) / steps; if (l.d) e *= max(0, -(lx * l.d[0] + ly * l.d[1] + lz * l.d[2]) / d) ** 1.6; if (e * max(l.c[0], l.c[1], l.c[2]) < 0.002) continue; const f = hit(px, py, pz, lx / d, ly / d, lz / d, d - 0.12); if (f < d - 0.13) e *= 0.06; for (let a = 0; a < 3; a++) L[a] += l.c[a] * e * (0.55 + 0.45 * ao); } }
        seen.set(key, L); } }
    P[i * 12] = Math.round(x * 2048); P[i * 12 + 1] = Math.round(y * 2048); P[i * 12 + 2] = Math.round(z * 2048); P[i * 12 + 3] = v[o + 8] | (Math.round(min(1, v[o + 12]) * 15) << 8);
    B[i * 24 + 8] = Math.round(nx * 127); B[i * 24 + 9] = Math.round(ny * 127); B[i * 24 + 10] = Math.round(nz * 127); B[i * 24 + 11] = Math.round(min(1, glow / 4) * 127);
    U[i * 24 + 12] = root(v[o + 9]); U[i * 24 + 13] = root(v[o + 10]); U[i * 24 + 14] = root(v[o + 11]); U[i * 24 + 15] = v[o + 15] ? 255 : 0;
    all.set(L, i * 3); U[i * 24 + 19] = byte(open);
    P[i * 12 + 10] = Math.round(max(-15.9, min(15.9, v[o + 6])) * 2048); P[i * 12 + 11] = Math.round(max(-15.9, min(15.9, v[o + 7])) * 2048);
  }
  // light on a wide wall changes slowly: what is left of the grain of the working out is smoothed away
  for (const [b, nx, ny] of k.flats) { const w = nx + 1, was = all.slice(b * 3, (b + w * (ny + 1)) * 3); for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) for (let a = 0; a < 3; a++) { let q = 0, t = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X > nx || Y > ny) continue; const e = (2 - abs(i)) * (2 - abs(j)); q += was[(Y * w + X) * 3 + a] * e; t += e; } all[(b + y * w + x) * 3 + a] = q / t; } }
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) U[i * 24 + 16 + a] = root(all[i * 3 + a] / 4);
  // the four lamps that matter most to a shiny thing. The last number of each: which way a tube lies (0 along x, 1 up, 2 along z), and how much of its light hangs in the air
  const best = [...k.lamps].sort((a, b) => (b.lead ? 99 : 0) - (a.lead ? 99 : 0) + b.c[0] + b.c[1] + b.c[2] - a.c[0] - a.c[1] - a.c[2]).slice(0, 4), F = new Float32Array(56); best.forEach((l, q) => { const p = l.q ? mixv(l.p, l.q, 0.5) : l.p; F.set([...p, l.q ? hypot(...sub(l.q, l.p)) / 2 : 0.05, ...l.c, (l.q ? (abs(l.q[1] - l.p[1]) > 0.5 * hypot(...sub(l.q, l.p)) ? 1 : abs(l.q[2] - l.p[2]) > 0.5 * hypot(...sub(l.q, l.p)) ? 2 : 0) : 0) + min(0.95, l.air ?? 0)], q * 8); }); k.panels.slice(0, 2).forEach((l, q) => F.set([...l.p, l.ring ? 2 : l.side ? 1 : 0, ...(l.ring ?? [l.w, l.h, ...(l.over ?? [0, 0])]), ...l.c, l.rows + (l.arch ? 0.5 : 0) + 0.1], 32 + q * 12));
  // the biggest come first, so small things can be left off from afar; but of those that are always drawn the walls come last, behind what already hides them
  const rank = (t: number) => (k.of[t] >= 0.4 ? 1e6 - k.of[t] : k.of[t]), T = Array.from({ length: k.i.length / 3 }, (_, t) => t).sort((a, b) => rank(b) - rank(a)), least = new Uint32Array(41); { let t = T.length; for (let c = 0; c <= 40; c++) { while (t > 0 && k.of[T[t - 1]] < c / 100) t--; least[c] = t * 3; } }
  const i = new Uint32Array(k.i.length + k.glass.length); T.forEach((t, q) => { i[q * 3] = k.i[t * 3]; i[q * 3 + 1] = k.i[t * 3 + 1]; i[q * 3 + 2] = k.i[t * 3 + 2]; }); i.set(k.glass, k.i.length); return { v: out, i, solid: k.i.length, glass: k.glass.length, least, lamps: F, walk: k.floor === null ? null : feet(k, k.floor) };
}
