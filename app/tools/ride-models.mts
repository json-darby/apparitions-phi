// Sculpts the ride's vehicles from distance fields and bakes them to
// public/packs/ride/models.bin. Original shapes, no brands. Run: node tools/ride-models.mts
// x right, y up, z forward, metres, origin on the ground.
import { readFileSync, writeFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

type V = [number, number, number];
/** colour, own glow, and how much of the vehicle's paint A / paint B / gloss it takes */
type Paint = { c: V; glow?: number; a?: number; b?: number; gloss?: number };
type Model = { name: string; box: [V, V]; cell: number; tris: number[]; crease?: number; flat?: Flat[]; heads?: number; rig?: (x: number, y: number, z: number) => number; map: (x: number, y: number, z: number) => number; paint: (x: number, y: number, z: number, n: V) => Paint };

const { abs, max, min, hypot, sqrt } = Math;
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sm = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r = 0.03) => {
  const qx = abs(x) - hx + r, qy = abs(y) - hy + r, qz = abs(z) - hz + r;
  return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
};
const ell = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
  const k = hypot(x / rx, y / ry, z / rz), g = hypot(x / rx / rx, y / ry / ry, z / rz / rz);
  return g < 1e-6 ? -min(rx, ry, rz) : (k * (k - 1)) / g;
};
const cap = (x: number, y: number, z: number, a: V, b: V, ra: number, rb = ra) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
};
const wheel = (x: number, y: number, z: number, r: number, w: number, e = 0.03) => {
  const q = hypot(y, z) - r + e, k = abs(x) - w + e;
  return hypot(max(q, 0), max(k, 0)) + min(max(q, k), 0) - e;
};
const tyre = (x: number, y: number, z: number, r: number, t: number) => hypot(hypot(y, z) - r, x) - t;
const su = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - (h * h * k) / 4; };
const cut = (a: number, b: number, k = 0.02) => -su(-a, b, k);

const RUBBER: Paint = { c: [0.035, 0.035, 0.04] }, CHROME: Paint = { c: [0.30, 0.31, 0.33], gloss: 1 }, GLASS: Paint = { c: [0.02, 0.025, 0.035], gloss: 1 };
const RED: Paint = { c: [1, 0.03, 0.03], glow: 1 }, WHITE: Paint = { c: [1, 0.93, 0.8], glow: 1 }, AMBER: Paint = { c: [1, 0.42, 0.04], glow: 0.7 };
const PLATE: Paint = { c: [0.85, 0.85, 0.8], glow: 0.14 }, DARK: Paint = { c: [0.05, 0.05, 0.06], gloss: 0.3 };
const A = (g = 0.8): Paint => ({ c: [0, 0, 0], a: 1, gloss: g }), B = (g = 0.8): Paint => ({ c: [0, 0, 0], b: 1, gloss: g });
const hub = (y: number, z: number, r: number): Paint | null => { const d = hypot(y, z); if (d > r * 0.72) return RUBBER; const k = Math.cos(Math.atan2(y, z) * 5); return d < r * 0.16 || k > -0.1 || d > r * 0.62 ? CHROME : DARK; };

// ---- saloon car / taxi -------------------------------------------------
const carW = 0.33, carZ = 1.36;
const car: Model = {
  name: 'car', box: [[-1.05, -0.02, -2.4], [1.05, 1.62, 2.4]], cell: 0.03, tris: [11000, 2600, 700],
  map(x, y, z) {
    const n = 1 + 0.028 * z * z * (z > 0 ? 1.15 : 0.8), top = z > 0.7 ? 0.075 * (z - 0.7) ** 2 : z < -1.5 ? 0.1 * (z + 1.5) ** 2 : 0;
    const lower = box(x * n, y - 0.6 + top, z, 0.87, 0.31, 2.22, 0.17);
    const t = clamp((y - 0.86) / 0.6), cz = z + 0.32;
    const cabin = box(x * (1 + 0.24 * t), y - 1.05, cz / (1.18 - 0.42 * t), 0.76, 0.41, 1.18, 0.12) * 0.82;
    let d = su(lower, cabin, 0.09);
    const ax = abs(x), wz = min(abs(z - carZ), abs(z + carZ));
    d = cut(d, max(hypot(y - carW, wz) - 0.4, 0.62 - ax), 0.03);
    d = min(d, wheel(ax - 0.78, y - carW, wz, carW, 0.11));
    d = min(d, ell(ax - 0.98, y - 1.0, z - 0.62, 0.11, 0.075, 0.06));
    d = min(d, box(x, y - 0.33, z, 0.8, 0.08, 2.24, 0.06));
    return d;
  },
  paint(x, y, z, n) {
    const ax = abs(x), wz = min(abs(z - carZ), abs(z + carZ));
    if (ax > 0.6 && hypot(y - carW, wz) < carW + 0.03) return hub(y - carW, wz, carW)!;
    if (y > 0.93 && y < 1.36 && n[1] < 0.72) {
      const t = (y - 0.93) / 0.43, pillar = abs(z + 0.42) < 0.05 || (ax > 0.5 && (z > 0.72 - 0.75 * t || z < -1.33 + 0.5 * t));
      if (ax < 0.74 - 0.13 * t && abs(n[2]) > 0.35) return GLASS;
      if (!pillar && abs(n[0]) > 0.45) return GLASS;
    }
    if (z < -1.98 && y > 0.62 && y < 0.8 && ax > 0.46) return RED;
    if (z < -2.05 && y > 0.68 && y < 0.72) return { ...RED, glow: 0.6 };
    if (z > 1.92 && y > 0.56 && y < 0.72 && ax > 0.44) return WHITE;
    if (z < -2.1 && y > 0.48 && y < 0.6 && ax < 0.25) return PLATE;
    if (z > 2.05 && y > 0.36 && y < 0.56 && ax < 0.5) return DARK;
    if (y < 0.36) return DARK;
    if (abs(y - 0.55) < 0.02 && ax > 0.8) return DARK;
    return y > 0.8 ? B() : A();
  },
};

// ---- minivan -----------------------------------------------------------
const van: Model = {
  name: 'van', box: [[-1.12, -0.02, -2.6], [1.12, 2.2, 2.65]], cell: 0.034, tris: [11000, 2600, 700],
  map(x, y, z) {
    const slope = z > 1.5 ? (z - 1.5) * 0.62 * sm(0.85, 2.1, y) : 0;
    let d = box(x * (1 + 0.07 * sm(1, 2.1, y)), y - 1.18, z + slope * 0.9, 0.94, 0.9, 2.42, 0.16) * 0.88;
    const ax = abs(x), wz = min(abs(z - 1.55), abs(z + 1.5));
    d = cut(d, max(hypot(y - 0.35, wz) - 0.42, 0.68 - ax), 0.03);
    d = min(d, wheel(ax - 0.83, y - 0.35, wz, 0.35, 0.11));
    d = min(d, ell(ax - 1.05, y - 1.25, z - 1.75, 0.1, 0.16, 0.05));
    return d;
  },
  paint(x, y, z, n) {
    const ax = abs(x), wz = min(abs(z - 1.55), abs(z + 1.5));
    if (ax > 0.65 && hypot(y - 0.35, wz) < 0.38) return hub(y - 0.35, wz, 0.35)!;
    if (y > 1.22 && y < 1.82 && abs(n[1]) < 0.7) {
      if (abs(n[2]) > 0.6 && ax < 0.76) return GLASS;
      if (abs(n[0]) > 0.6 && ![-1.1, 0.1, 1.15].some((k) => abs(z - k) < 0.05) && z < 1.95 && z > -2.2) return GLASS;
    }
    if (z < -2.3 && ax > 0.76 && y > 0.75 && y < 1.2) return RED;
    if (z < -2.36 && y > 0.6 && y < 0.73 && ax < 0.26) return PLATE;
    if (z > 2.2 && y > 0.68 && y < 0.88 && ax > 0.5) return WHITE;
    if (y < 0.42) return DARK;
    return A();
  },
};

// ---- the shared pick-up bus (songthaew): open back, benches, roof rail, neon
const bus: Model = {
  name: 'songthaew', box: [[-1.12, -0.02, -2.75], [1.12, 2.45, 2.7]], cell: 0.021, tris: [24000, 3600, 900],
  map(x, y, z) {
    const ax = abs(x);
    let d = box(x, y - 0.66, z - 0.05, 0.86, 0.27, 2.45, 0.08);
    const t = clamp((y - 0.9) / 0.75);
    d = su(d, box(x * (1 + 0.1 * t), y - 1.2, (z - 0.95) / (1.05 - 0.28 * t), 0.8, 0.45, 0.86, 0.1) * 0.85, 0.06);
    // canopy: a shell, open at the back, with long side windows
    let shell = box(x, y - 1.5, z + 1.2, 0.9, 0.74, 1.35, 0.1);
    shell = max(shell, -box(x, y - 1.46, z + 1.35, 0.83, 0.68, 1.45, 0.06));
    shell = max(shell, -max(abs(y - 1.62) - 0.3, abs(abs(z + 1.2) - 0.6) - 0.52, 0.6 - ax));
    d = min(d, shell);
    d = min(d, box(ax - 0.66, y - 1.16, z + 1.25, 0.18, 0.05, 1.2, 0.03));
    d = min(d, cap(ax, y, z, [0.78, 2.32, -2.4], [0.78, 2.32, 0.05], 0.028), cap(ax, y, z, [0.84, 1.0, -2.6], [0.84, 2.2, -2.55], 0.034));
    d = min(d, box(x, y - 0.42, z + 2.62, 0.75, 0.035, 0.12, 0.02));
    d = min(d, cap(ax, y, z, [0.5, 0.42, -2.69], [0.5, 1.75, -2.60], 0.026), cap(ax, y, z, [0.5, 1.75, -2.60], [0.5, 1.86, -2.50], 0.026), cap(ax, y, z, [0.5, 1.86, -2.50], [0.62, 2.05, -2.42], 0.026), cap(ax, y, z, [0.62, 0.42, -2.62], [0.62, 0.52, -2.36], 0.030), box(ax - 0.3, y - 2.03, z + 1.2, 0.03, 0.018, 1.1, 0.012));
    const wz = min(abs(z - 1.5), abs(z + 1.45));
    d = cut(d, max(hypot(y - 0.34, wz) - 0.41, 0.6 - ax), 0.03);
    return min(d, wheel(ax - 0.76, y - 0.34, wz, 0.34, 0.11));
  },
  paint(x, y, z, n) {
    const ax = abs(x), wz = min(abs(z - 1.5), abs(z + 1.45));
    if (ax > 0.58 && hypot(y - 0.34, wz) < 0.37) return hub(y - 0.34, wz, 0.34)!;
    if (y > 2.27) return CHROME;
    if (z < -0.05 && z > -2.6 && ax < 0.82 && y > 1.0) {
      if (y > 1.985) return ax > 0.24 && ax < 0.36 && y < 2.06 ? { c: [1, 0.16, 0.5], glow: 0.75 } : { c: [0.07, 0.03, 0.04] };
      if (ax > 0.45 && y < 1.24) return { c: [0.16, 0.05, 0.05], gloss: 0.3 };
      return { c: [0.05, 0.03, 0.035], gloss: 0.1 };
    }
    if (z > 0.1 && y > 1.0 && y < 1.52 && n[1] < 0.7 && !(ax > 0.5 && abs(n[2]) > 0.4 && ax > 0.66)) return GLASS;
    if (z < -2.3 && y > 0.56 && y < 0.78 && ax > 0.70) return RED;
    if (z < -2.44 && y > 2.02 && y < 2.12) return ax < 0.6 ? AMBER : RED;
    if (z < -2.36 && y > 0.52 && y < 0.66 && ax < 0.22) return { c: [0.95, 0.72, 0.05], glow: 0.2 };
    if (z > 2.3 && y > 0.62 && y < 0.82 && ax > 0.48) return WHITE;
    if (abs(y - 0.8) < 0.025 || abs(y - 1.13) < 0.02) return { c: [0.9, 0.85, 0.7], gloss: 0.5 };
    if (y < 0.44) return y < 0.4 ? DARK : CHROME;
    return A();
  },
};

// ---- tuk-tuk -------------------------------------------------------------
const tuk: Model = {
  name: 'tuktuk', box: [[-0.85, -0.02, -1.6], [0.85, 1.98, 1.6]], cell: 0.0155, tris: [15000, 3600, 1000],
  map(x, y, z) {
    const ax = abs(x);
    const nose = sm(0.1, 1.35, z);
    let d = box(x * (1 + 0.75 * nose), y - 0.5, z - 0.28, 0.6, 0.12, 1.12, 0.07) * 0.72;
    d = su(d, ell(x, y - 0.74, z - 1.12, 0.3, 0.38, 0.26), 0.1);
    d = min(d, box(x, y - 0.72, z + 1.0, 0.66, 0.24, 0.42, 0.08));
    d = min(d, box(x, y - 1.08, z + 1.22, 0.6, 0.3, 0.09, 0.07), box(x, y - 0.84, z + 0.82, 0.58, 0.08, 0.3, 0.06));
    // canopy, slightly domed with a scalloped edge
    d = min(d, box(x, y - 1.76 + 0.09 * x * x + 0.03 * z * z, z + 0.15, 0.72, 0.05, 1.28, 0.045));
    d = min(d, box(ax - 0.7, y - 1.66 - 0.02 * Math.cos(z * 24), z + 0.15, 0.012, 0.055, 1.24, 0.01) * 0.8);
    for (const zz of [-1.3, -0.35]) d = min(d, cap(ax, y, z, [zz < -1 ? 0.62 : 0.57, zz < -1 ? 0.7 : 0.55, zz], [0.66, 1.74, zz], 0.022));
    d = min(d, cap(ax, y, z, [0.27, 1.0, 1.05], [0.6, 1.74, 0.82], 0.024), cap(ax, y, z, [0, 1.12, 0.70], [0.17, 1.12, 0.69], 0.020), cap(ax, y, z, [0.17, 1.12, 0.69], [0.37, 1.13, 0.63], 0.022), cap(x, y, z, [0, 0.90, 1.0], [0, 1.12, 0.70], 0.034));
    d = min(d, cap(ax, y, z, [0.41, 1.25, 0.96], [0.47, 1.25, 0.84], 0.016), ell(ax - 0.48, y - 1.26, z - 0.82, 0.075, 0.055, 0.022));
    d = min(d, box(x, y - 0.69, z - 0.17, 0.26, 0.10, 0.21, 0.05), box(x, y - 0.77, z - 0.16, 0.25, 0.055, 0.20, 0.045));
    d = min(d, wheel(ax - 0.6, y - 0.24, z + 0.98, 0.24, 0.07), cap(ax, y, z, [0.080, 0.268, 1.2], [0.075, 0.56, 1.13], 0.024), cap(ax, y, z, [0, 0.268, 1.2], [0.080, 0.268, 1.2], 0.018)); // the front wheel itself is fitted later, so it can turn
    return min(d, ell(ax - 0.19, y - 0.84, z - 1.28, 0.080, 0.070, 0.07));
  },
  paint(x, y, z, n) {
    const ax = abs(x);
    if (hypot(y - 0.24, z + 0.98) < 0.26 && ax > 0.5) return hub(y - 0.24, z + 0.98, 0.24)!;
    if (hypot(ax - 0.19, y - 0.84) < 0.075 && z > 1.29) return WHITE;
    if (ax > 0.40 && y > 1.19 && y < 1.33 && z < 0.95) return n[2] < -0.75 ? { c: [0.045, 0.052, 0.065], gloss: 1 } : DARK;
    if (z < 0.76 && z > 0.58 && y > 1.08 && y < 1.17) return ax > 0.20 ? RUBBER : CHROME;
    if (z > -0.07 && z < 0.41 && y > 0.715 && y < 0.85 && ax < 0.29) return { c: [0.030, 0.029, 0.030], gloss: 0.25 };
    if (n[1] > 0.6 && y < 0.67 && ax < 0.56 && z > -0.6) return { c: [0.045, 0.045, 0.048], gloss: 0.08 };
    if (y > 1.58) return n[1] < -0.4 ? { c: [0.1, 0.9, 1], glow: ax > 0.45 ? 0.9 : 0.12 } : ax > 0.66 ? { c: Math.sin(z * 24) > 0 ? [0.9, 0.7, 0.1] : [0.75, 0.08, 0.1], glow: 0.12 } : B(0.4);
    if (z < -1.32 && y > 0.58 && y < 0.8 && ax > 0.44) return RED;
    if (z < -1.34 && y > 0.55 && y < 0.68 && ax < 0.17) return PLATE;
    if (z < -0.5 && y > 0.76 && y < 1.42 && ax < 0.62) return Math.floor((x + 3) * 7) % 2 ? { c: [0.1, 0.16, 0.5] } : { c: [0.55, 0.07, 0.12] };
    if (y > 0.98 || (ax > 0.6 && y > 0.9)) return CHROME;
    if (y < 0.42) return DARK;
    return abs(y - 0.6) < 0.025 ? CHROME : A(1);
  },
};

// ---- city bus --------------------------------------------------------------
const coach: Model = {
  name: 'bus', box: [[-1.4, -0.02, -5.6], [1.4, 3.35, 5.6]], cell: 0.055, tris: [14000, 3200, 800],
  map(x, y, z) {
    const ax = abs(x), wz = min(abs(z - 3.3), abs(z + 3.1));
    let d = box(x, y - 1.75, z, 1.25, 1.42, 5.45, 0.2);
    d = min(d, box(x, y - 3.2, z + 2.5, 0.8, 0.1, 1.3, 0.06));
    d = cut(d, max(hypot(y - 0.48, wz) - 0.56, 0.9 - ax), 0.03);
    return min(d, wheel(ax - 1.08, y - 0.48, wz, 0.48, 0.15), ell(ax - 1.33, y - 2.3, z - 5.45, 0.07, 0.24, 0.06));
  },
  paint(x, y, z, n) {
    const ax = abs(x), wz = min(abs(z - 3.3), abs(z + 3.1));
    if (ax > 0.9 && hypot(y - 0.48, wz) < 0.52) return hub(y - 0.48, wz, 0.48)!;
    if (y > 1.55 && y < 2.55 && abs(n[1]) < 0.6) {
      if (abs(n[0]) > 0.6 && abs(((z + 20.2) % 1.35) - 0.675) < 0.58 && abs(z) < 5.1) return { c: [0.8, 0.95, 0.85], glow: 0.42 };
      if (abs(n[2]) > 0.6 && ax < 1.05) return z < 0 ? { c: [0.6, 0.72, 0.7], glow: 0.22 } : GLASS;
    }
    if (abs(n[2]) > 0.6 && y > 2.68 && y < 2.98 && ax < 0.8) return { c: [1, 0.5, 0.08], glow: abs(Math.sin(x * 17)) > 0.35 ? 0.9 : 0.1 };
    if (z < -5.2 && ax > 0.86 && y > 0.85 && y < 1.4) return RED;
    if (z > 5.2 && ax > 0.7 && y > 0.75 && y < 1.02) return WHITE;
    if (z < -5.3 && y > 0.7 && y < 1.35 && ax < 0.7) return Math.floor(y * 14) % 2 ? DARK : { c: [0.14, 0.14, 0.15] };
    if (y < 0.5) return DARK;
    return abs(y - 1.35) < 0.07 ? { c: [0.9, 0.85, 0.7], gloss: 0.4 } : y > 1.35 ? B() : A();
  },
};

// ---- scooters --------------------------------------------------------------
const hash = (i: number, j: number, k: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
const fold = (x: number, y: number, z: number) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), m = (a: number, b: number, t: number) => a + (b - a) * t; const q = (dy: number, dz: number) => m(hash(i, j + dy, k + dz), hash(i + 1, j + dy, k + dz), u); return m(m(q(0, 0), q(1, 0), v), m(q(0, 1), q(1, 1), v), w); };
/** the larger of two, with a soft edge */
const sx = (a: number, b: number, k: number) => -su(-a, -b, k);
/** a smooth line through [where, value] pairs */
const curve = (pts: [number, number][]) => (v: number) => { let i = 0; while (i < pts.length - 2 && v > pts[i + 1][0]) i++; const a = pts[i], b = pts[i + 1], t = clamp((v - a[0]) / (b[0] - a[0])), sl = (k: number) => (k <= 0 || k >= pts.length - 1 ? 0 : (pts[k + 1][1] - pts[k - 1][1]) / (pts[k + 1][0] - pts[k - 1][0])), h = b[0] - a[0], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * sl(i) + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * h * sl(i + 1); };
/** a side view cut from a sheet: signed distance to a polygon of [z, y] */
const poly = (p: [number, number][]) => (z: number, y: number) => { let d = 1e9, s = 1; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ex = p[j][0] - p[i][0], ey = p[j][1] - p[i][1], wx = z - p[i][0], wy = y - p[i][1], t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), bx = wx - ex * t, by = wy - ey * t; d = min(d, bx * bx + by * by); const a = y >= p[i][1], b = y < p[j][1], c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s; } return s * sqrt(d); };
/** that sheet given a thickness and a rounded edge */
const slab = (d: number, side: number, r: number) => hypot(max(d + r, 0), max(side + r, 0)) + min(max(d + r, side + r), 0) - r;

const AX = 0.272, FZ = 0.655, RZ = -0.615; // axles
const apronW = curve([[0.28, 0.125], [0.42, 0.152], [0.56, 0.182], [0.70, 0.186], [0.82, 0.160], [0.96, 0.100]]), apronZ = curve([[0.28, 0.352], [0.40, 0.372], [0.50, 0.468], [0.60, 0.572], [0.70, 0.592], [0.82, 0.545], [0.96, 0.450]]);
const tailSide = poly([[0.035, 0.29], [-0.02, 0.55], [-0.045, 0.765], [-0.45, 0.772], [-0.72, 0.812], [-0.925, 0.846], [-0.985, 0.822], [-0.95, 0.758], [-0.74, 0.672], [-0.53, 0.585], [-0.36, 0.46], [-0.27, 0.34], [-0.20, 0.29]]), tailW = curve([[-1.0, 0.045], [-0.92, 0.070], [-0.70, 0.116], [-0.45, 0.156], [-0.20, 0.166], [0.04, 0.128]]);
const floorSide = poly([[0.42, 0.262], [0.40, 0.345], [0.30, 0.340], [0.0, 0.342], [-0.17, 0.352], [-0.17, 0.225], [0.10, 0.212], [0.34, 0.222]]);
const seatSide = poly([[0.030, 0.768], [0.012, 0.796], [-0.03, 0.814], [-0.12, 0.828], [-0.33, 0.824], [-0.405, 0.862], [-0.62, 0.884], [-0.80, 0.882], [-0.845, 0.858], [-0.80, 0.822], [-0.45, 0.768], [-0.02, 0.752]]), seatW = curve([[-0.86, 0.070], [-0.70, 0.105], [-0.42, 0.136], [-0.24, 0.146], [-0.10, 0.118], [0.05, 0.062]]);
const caseSide = poly([[-0.15, 0.325], [-0.16, 0.225], [-0.63, 0.205], [-0.715, 0.262], [-0.66, 0.332], [-0.32, 0.372]]);
const mudguard = (ax: number, y: number, z: number, t: number, gap: number, from: number, to: number) => { const r = hypot(y - AX, z), a = Math.atan2(z, y - AX); return sx(sx(hypot(r - 0.218, ax) - t - gap, 0.222 - r, 0.012), max(a - to, from - a) * r, 0.012); };
type Part = 'tyre' | 'wheel' | 'body' | 'floor' | 'under' | 'seat' | 'rail' | 'guard' | 'fork' | 'case' | 'pipe' | 'cowl' | 'grip' | 'lever' | 'mirror' | 'plate' | 'winker' | 'stand';
const PARTS: Part[] = ['tyre', 'wheel', 'body', 'floor', 'under', 'seat', 'rail', 'guard', 'fork', 'case', 'pipe', 'cowl', 'grip', 'lever', 'mirror', 'plate', 'winker', 'stand'], PD = new Float64Array(PARTS.length);
const apron = (ax: number, y: number, z: number) => { const w = apronW(y), zc = apronZ(y), zi = 0.332 - 0.042 * sm(0.60, 0.95, y), zo = zc - (zc - 0.372) * Math.pow(min(ax / w, 1.4), 1.75); let d = sx((zi - z) * 0.98, (z - zo) * 0.55, 0.035); d = sx(d, (ax - w) * 0.9, 0.04); return sx(sx(d, y - 0.955, 0.03), 0.275 - y, 0.03); };
const parts = (x: number, y: number, z: number, stand: boolean) => {
  const ax = abs(x), D = PD; let k = 0;
  D[k++] = min(tyre(x, y - AX, z - RZ, 0.224, 0.050), tyre(x, y - AX, z - FZ, 0.226, 0.043));
  let w = 1e9; for (const wz of [RZ, FZ]) { const dy = y - AX, dz = z - wz, r = hypot(dy, dz); w = min(w, max(abs(r - 0.188) - 0.012, ax - 0.034), hypot(max(r - 0.040, 0), max(ax - 0.050, 0)) - 0.008); if (r < 0.2) { const a = Math.atan2(dy, dz), s = ((a / 1.2566 + 10) % 1) - 0.5; w = min(w, max(abs(s * 1.2566 * r) - 0.010 - 0.03 * (0.2 - r), ax - 0.016, r - 0.19)); } } D[k++] = min(w, max(abs(hypot(y - AX, z - FZ) - 0.085) - 0.018, abs(x + 0.052) - 0.004)); // rims, spokes, hubs, front disc
  // the body: tail, seat riser and apron, joined low down under your feet
  const line = 0.650 - 0.17 * (z + 0.40), tw = tailW(z) - 0.040 * sm(0.60, 0.32, y) - 0.022 * sm(0.70, 0.80, y) - 0.014 * sm(line + 0.030, line - 0.034, y) * sm(-0.92, -0.80, z); const tail = slab(tailSide(z, y), (ax - tw) * 0.95, 0.032);
  D[k++] = min(tail, apron(ax, y, z));
  D[k++] = su(slab(floorSide(z, y), ax - 0.146 - 0.10 * max(0, y - 0.29), 0.024), slab(poly2(z, y), ax - 0.075, 0.02), 0.04);
  D[k++] = min(box(x, y - 0.262, z - 0.06, 0.085, 0.030, 0.30, 0.025), mudguard(ax, y, z - RZ, 0.058, 0.016, -1.75, 0.55), cap(x, y, z, [-0.105, 0.30, -0.63], [-0.095, 0.60, -0.665], 0.021), cap(x, y, z, [0, 0.30, -0.28], [0, 0.52, -0.40], 0.10));
  D[k++] = slab(seatSide(z, y + ax * ax * 1.1), ax - seatW(z), 0.040);
  D[k++] = min(cap(ax, y, z, [0.112, 0.800, -0.52], [0.108, 0.868, -0.76], 0.0115), cap(ax, y, z, [0.108, 0.868, -0.76], [0.062, 0.888, -0.945], 0.0115), cap(ax, y, z, [0.062, 0.888, -0.945], [0, 0.890, -0.965], 0.0115));
  D[k++] = mudguard(ax, y, z - FZ, 0.050, 0.014, -1.30, 0.80);
  D[k++] = min(cap(ax, y, z, [0.066, AX, FZ], [0.062, 0.50, 0.565], 0.020, 0.018), cap(ax, y, z, [0.03, 0.49, 0.565], [0.062, 0.50, 0.565], 0.02));
  D[k++] = min(slab(caseSide(z, y), abs(x + 0.112) - 0.042, 0.018), max(hypot(y - 0.292, z + 0.26) - 0.062, abs(x + 0.16) - 0.010) , cap(ax, y, z, [0, AX, RZ], [0.095, AX, RZ], 0.026));
  D[k++] = min(cap(x, y, z, [0.05, 0.245, -0.16], [0.125, 0.240, -0.36], 0.018), cap(x, y, z, [0.125, 0.240, -0.36], [0.158, 0.282, -0.50], 0.018, 0.030), cap(x, y, z, [0.160, 0.292, -0.53], [0.170, 0.392, -0.87], 0.050, 0.047));
  D[k++] = su(su(ell(x, y - 1.025, z - 0.392, 0.128, 0.070, 0.105), cap(ax, y, z, [0.05, 1.034, 0.392], [0.200, 1.043, 0.352], 0.040, 0.024), 0.035), cap(x, y, z, [0, 0.90, 0.40], [0, 1.0, 0.388], 0.055), 0.02);
  D[k++] = min(cap(ax, y, z, [0.18, 1.043, 0.360], [0.352, 1.047, 0.270], 0.0175), ell(ax - 0.355, y - 1.047, z - 0.268, 0.013, 0.021, 0.021));
  D[k++] = min(cap(ax, y, z, [0.205, 1.042, 0.388], [0.262, 1.040, 0.378], 0.009), cap(ax, y, z, [0.262, 1.040, 0.378], [0.345, 1.036, 0.325], 0.0085));
  D[k++] = min(cap(ax, y, z, [0.200, 1.055, 0.372], [0.232, 1.150, 0.385], 0.0085), cap(ax, y, z, [0.232, 1.150, 0.385], [0.288, 1.232, 0.402], 0.0085), max(ell(ax - 0.305, y - 1.258, z - 0.402 - (ax - 0.305) * 0.25, 0.076, 0.050, 0.030), -(z - 0.392 - (ax - 0.305) * 0.25)));
  D[k++] = min(box(x, y - 0.520, z + 1.022 - (y - 0.52) * 0.35, 0.096, 0.074, 0.007, 0.004), cap(x, y, z, [0, 0.735, -0.90], [0, 0.565, -0.968], 0.040, 0.026));
  D[k++] = ell(ax - 0.092, y - 0.735, z + 0.885, 0.030, 0.019, 0.026);
  D[k++] = stand ? min(cap(x, y, z, [-0.075, 0.25, -0.05], [-0.195, 0.020, 0.02], 0.012), box(x + 0.20, y - 0.012, z - 0.025, 0.028, 0.008, 0.022, 0.006)) : cap(x, y, z, [-0.10, 0.235, -0.05], [-0.11, 0.215, -0.30], 0.011);
};
const poly2 = poly([[0.02, 0.33], [-0.02, 0.40], [-0.10, 0.40], [-0.10, 0.28]]);
/** `stand` is the scooter on its own: it leaves here without wheels, which pipeline/people/vehicles_fit.py fits as real turning ones */
const scooterD = (x: number, y: number, z: number, stand = false) => {
  parts(x, y, z, stand); const D = PD; let d = su(D[2], D[3], 0.045); for (let i = stand ? 2 : 0; i < D.length; i++) if (i !== 2 && i !== 3 && D[i] < d) d = D[i]; return d;
};
const TWO: Paint = { c: [0.030, 0.031, 0.034], gloss: 0.45 }, PLASTIC: Paint = { c: [0.034, 0.034, 0.037], gloss: 0.14 }, ALLOY: Paint = { c: [0.12, 0.12, 0.128], gloss: 0.5 };
const scooterPaint = (x: number, y: number, z: number, n: V, stand = false): Paint => {
  parts(x, y, z, stand); let b = stand ? 2 : 0; for (let i = b + 1; i < PARTS.length; i++) if (PD[i] < PD[b]) b = i; const ax = abs(x), p = PARTS[b];
  switch (p) {
    case 'tyre': return RUBBER;
    case 'wheel': return hypot(y - AX, z - FZ) < 0.106 && x < -0.045 ? { c: [0.13, 0.13, 0.135], gloss: 0.6 } : { c: [0.078, 0.079, 0.085], gloss: 0.55 };
    case 'body':
      if (z > 0.2) { // apron: painted outside, dark inside, winkers and a dark throat in the nose
        if (n[2] < -0.35 && ax < 0.165) return PLASTIC; if (n[2] > 0.2 && y > 0.735 - (ax - 0.10) * 0.15 && y < 0.772 + (ax - 0.10) * 0.35 && ax > 0.075 && ax < 0.158) return { c: [0.26, 0.105, 0.02], gloss: 1 };
        if (n[2] > 0.2 && ax < 0.052 - (0.70 - y) * 0.24 && y < 0.70 && y > 0.515) return TWO; return y < 0.292 ? TWO : A(0.8);
      }
      if (z < -0.945 && y > 0.772 && ax < 0.062) return RED;
      if (y > 0.755 && z > -0.80) return PLASTIC; if (z > -0.075 && n[2] > 0.5) return PLASTIC;
      { const line = 0.650 - 0.17 * (z + 0.40); return y < line - 0.120 + 0.115 * sm(-0.25, -0.75, z) ? TWO : A(0.8); }
    case 'floor': return n[1] > 0.6 ? (ax < 0.122 && z < 0.29 && z > -0.13 ? RUBBER : PLASTIC) : abs(n[0]) > 0.5 && y > 0.272 && y < 0.345 ? A(0.8) : TWO;
    case 'seat': return y < 0.79 - 0.15 * min(0, z + 0.45) - 0.04 ? DARK : { c: [0.026, 0.025, 0.026], gloss: 0.22 };
    case 'rail': return { c: [0.095, 0.095, 0.10], gloss: 0.6 }; case 'guard': return A(0.8); case 'fork': return ALLOY; case 'case': return hypot(y - 0.292, z + 0.26) < 0.05 ? DARK : { c: [0.085, 0.085, 0.09], gloss: 0.3 };
    case 'pipe': return z < -0.875 ? { c: [0.02, 0.02, 0.02] } : z < -0.56 && z > -0.83 && n[0] > 0.45 ? { c: [0.13, 0.13, 0.14], gloss: 0.55 } : DARK;
    case 'cowl': if (n[2] > 0.45 && ax < 0.082 && abs(y - 1.018) < 0.042 * sqrt(max(0, 1 - (ax / 0.084) ** 2))) return WHITE; if (n[2] < -0.1 || y < 0.955) return PLASTIC; return ax > 0.135 ? DARK : A(0.8);
    case 'grip': return RUBBER; case 'lever': return { c: [0.06, 0.06, 0.065], gloss: 0.5 }; case 'mirror': return n[2] < -0.75 && y > 1.2 ? { c: [0.045, 0.052, 0.065], gloss: 1 } : DARK;
    case 'plate': return PLASTIC;
    case 'winker': return { c: [0.30, 0.115, 0.02], gloss: 1, glow: 0.04 }; case 'stand': return DARK;
    default: return PLASTIC;
  }
};
/** strokes of a made-up plate, laid flat on it: [x, y] pairs in a 1 by 1 cell */
const GLYPH: Record<string, [number, number][][]> = { '1': [[[0.25, 0.75], [0.55, 1], [0.55, 0]]], '4': [[[0.7, 0], [0.7, 1], [0.1, 0.32], [0.95, 0.32]]], '7': [[[0.08, 1], [0.92, 1], [0.38, 0]]], '2': [[[0.1, 0.78], [0.3, 1], [0.7, 1], [0.9, 0.74], [0.1, 0], [0.92, 0]]], 'k': [[[0.15, 0], [0.15, 0.62], [0.32, 0.72], [0.15, 0.84], [0.42, 1], [0.72, 1], [0.9, 0.8], [0.9, 0]]], 'n': [[[0.28, 0.84], [0.14, 0.96], [0.14, 0], [0.86, 0], [0.86, 1]]] };
type Flat = { p: [V, V, V, V]; paint: Paint; near?: boolean; far?: boolean };
const lettering = (rows: { t: string; y: number; h: number; w: number; gap: number }[], put: (x: number, y: number) => V, ink: Paint, bold: number): Flat[] => { const out: Flat[] = []; for (const r of rows) [...r.t].forEach((ch, i) => { const x0 = -(r.t.length * r.w + (r.t.length - 1) * r.gap) / 2 + i * (r.w + r.gap); for (const line of GLYPH[ch] ?? []) for (let k = 0; k + 1 < line.length; k++) { const a = [x0 + line[k][0] * r.w, r.y + line[k][1] * r.h], b = [x0 + line[k + 1][0] * r.w, r.y + line[k + 1][1] * r.h], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = ((b[0] - a[0]) / l) * bold, uy = ((b[1] - a[1]) / l) * bold; out.push({ paint: ink, near: true, p: [put(a[0] - ux * 0.6 - uy, a[1] - uy * 0.6 + ux), put(b[0] + ux * 0.6 - uy, b[1] + uy * 0.6 + ux), put(b[0] + ux * 0.6 + uy, b[1] + uy * 0.6 - ux), put(a[0] - ux * 0.6 + uy, a[1] - uy * 0.6 - ux)] }); } }); return out; };
const onPlate = (x: number, y: number, d: number): V => [x, 0.520 + y, -1.022 + y * 0.35 - d], PLATE_WHITE: Paint = { c: [0.40, 0.40, 0.385], glow: 0.03 };
const across = (y0: number, y1: number, w: number, d: number): [V, V, V, V] => [onPlate(-w, y0, d), onPlate(-w, y1, d), onPlate(w, y1, d), onPlate(w, y0, d)];
const plateInk: Flat[] = [{ paint: DARK, p: across(-0.071, 0.071, 0.093, 0.0045) }, { paint: { c: [0.23, 0.23, 0.222], glow: 0.02 }, far: true, p: across(-0.054, -0.004, 0.076, 0.0125) }, { paint: { c: [0.25, 0.25, 0.24], glow: 0.02 }, far: true, p: across(0.025, 0.059, 0.05, 0.0125) }, ...([[0.092, 0.060], [0.084, 0.070]] as const).map(([w, h]): Flat => ({ paint: PLATE_WHITE, p: [onPlate(-w, -h, 0.0095), onPlate(-w, h, 0.0095), onPlate(w, h, 0.0095), onPlate(w, -h, 0.0095)] })), ...lettering([{ t: '7kn', y: 0.025, h: 0.034, w: 0.026, gap: 0.012 }, { t: '4127', y: -0.054, h: 0.050, w: 0.030, gap: 0.013 }], (x, y) => onPlate(x, y, 0.0125), { c: [0.02, 0.02, 0.022] }, 0.0034)];
// ---- people on them ----------------------------------------------------------
type Pose = { hip: V; chest: V; head: V; elbow: V; wrist: V; hand: V; knee: V; ankle: V; toe: number; s: number; long: boolean; hair: boolean };
const RIDE: Pose = { hip: [0, 0.905, -0.245], chest: [0, 1.215, -0.205], head: [0, 1.560, -0.160], elbow: [0.290, 1.120, -0.030], wrist: [0.300, 1.082, 0.225], hand: [0.292, 1.055, 0.302], knee: [0.158, 0.815, 0.205], ankle: [0.120, 0.425, 0.085], toe: 0.13, s: 1, long: false, hair: false };
const JACKET: Pose = { ...RIDE, long: true };
const PILLION: Pose = { hip: [0, 0.955, -0.585], chest: [0, 1.235, -0.540], head: [0.012, 1.560, -0.505], elbow: [0.212, 1.075, -0.470], wrist: [0.170, 1.030, -0.290], hand: [0.135, 1.020, -0.225], knee: [0.205, 0.880, -0.190], ankle: [0.172, 0.475, -0.255], toe: 0.12, s: 0.90, long: false, hair: true };
const mix3 = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHO = ['shirt', 'legs', 'skin', 'shoe', 'helmet', 'hair'] as const, WD = new Float64Array(6);
const body = (x: number, y: number, z: number, p: Pose) => {
  const ax = abs(x), s = p.s, W = WD, sho: V = [0.158 * s, p.chest[1] + 0.112 * s, p.chest[2] + 0.004];
  // trunk: wider than deep, easing in at the waist
  let t = cap(x * 0.70, y, z, [0, p.hip[1] - 0.01, p.hip[2]], p.chest, 0.112 * s, 0.121 * s) * 1.08; t = su(t, cap(ax, y, z, [0, sho[1] - 0.012, sho[2]], [sho[0] - 0.012, sho[1] - 0.010, sho[2]], 0.066 * s), 0.09); t = su(t, ell(x, y - p.chest[1] + 0.01, z - p.chest[2] + 0.055 * s, 0.135 * s, 0.13 * s, 0.075 * s), 0.05);
  const cuff = mix3(p.elbow, p.wrist, 0.90), mid = mix3(sho, p.elbow, 0.62); let sleeve = cap(ax, y, z, sho, p.long ? p.elbow : mid, 0.060 * s, p.long ? 0.050 * s : 0.060 * s); if (p.long) sleeve = su(sleeve, cap(ax, y, z, p.elbow, cuff, 0.050 * s, 0.040 * s), 0.02);
  t = su(t, cap(ax, y, z, [0, p.chest[1] + 0.150 * s, p.chest[2] + 0.004], [sho[0] * 0.8, sho[1] + 0.004, sho[2]], 0.040 * s, 0.052 * s), 0.05);
  t = su(t, sleeve, 0.045); t = su(t, ell(x, y - p.hip[1], z - p.hip[2], 0.174 * s, 0.110, 0.154), 0.05);
  if (t < 0.04) { // cloth hangs from the shoulders, gathers at the waist and creases inside the elbow
    const w = sm(p.hip[1] + 0.20, p.hip[1] - 0.02, y), k = x < 0 ? 7 : 0; const u = y * 9 - ax * 7 + 2.2 * fold(x * 4 + k, y * 4, z * 4); t += 0.0050 * w * Math.sin((y + 0.30 * ax + 0.25 * (z - p.hip[2])) * 60 + 4 * fold(x * 6 + 3, y * 4, z * 6)) + 0.0085 * (fold(u, x * 1.6 + k, z * 2.2) - 0.5); if (p.long) { const e = hypot(ax - p.elbow[0], y - p.elbow[1], z - p.elbow[2]); t += 0.005 * sm(0.14, 0.03, e) * Math.sin((z * 0.8 - y) * 130); }
  }
  W[0] = sx(t, (p.hip[1] - 0.032 - y + 0.26 * (z - p.hip[2])) * 0.96, 0.010);
  let l = su(ell(x, y - p.hip[1] + 0.012, z - p.hip[2], 0.158 * s, 0.108, 0.140), cap(ax, y, z, [0.080 * s, p.hip[1] - 0.018, p.hip[2] + 0.05], p.knee, 0.082 * s, 0.063 * s), 0.05); const hem = mix3(p.knee, p.ankle, 0.93); l = su(l, cap(ax, y, z, p.knee, hem, 0.061 * s, 0.053 * s), 0.035);
  if (l < 0.04) l += 0.010 * (fold(ax * 9 + (x < 0 ? 20 : 0), y * 10 + z * 5, z * 9) - 0.5) + 0.004 * sm(0.13, 0.02, hypot(ax - p.knee[0], y - p.knee[1], z - p.knee[2] + 0.04)) * Math.sin((z - y) * 110); W[1] = l;
  let k = min(cap(x, y, z, [0, p.chest[1] + 0.09, p.chest[2]], p.head, 0.050 * s), su(ell(x - p.head[0], y - p.head[1] + 0.035, z - p.head[2] - 0.020, 0.074, 0.105, 0.092), ell(x - p.head[0], y - p.head[1] + 0.108, z - p.head[2] - 0.045, 0.045, 0.035, 0.050), 0.03));
  k = min(k, su(cap(ax, y, z, p.long ? cuff : mix3(sho, p.elbow, 0.4), p.long ? p.wrist : p.elbow, 0.036 * s, p.long ? 0.027 : 0.038 * s), cap(ax, y, z, p.long ? cuff : p.elbow, p.wrist, 0.037 * s, 0.026), 0.02)); // forearms
  k = min(k, su(ell(ax - p.hand[0], y - p.hand[1] - 0.004, z - p.hand[2], 0.046, 0.031, 0.040), cap(ax, y, z, p.wrist, p.hand, 0.026, 0.028), 0.02)); k = min(k, cap(ax, y, z, hem, p.ankle, 0.040)); W[2] = k;
  { const q = z - p.ankle[2] - p.toe * 0.55, yy = y - p.ankle[1]; W[3] = su(ell(ax - p.ankle[0] - 0.12 * q, yy + 0.040, q, 0.046, 0.040, 0.135), ell(ax - p.ankle[0], yy + 0.010, q + 0.07, 0.044, 0.050, 0.060), 0.03); W[3] = min(max(W[3], -(yy + 0.066)), box(ax - p.ankle[0] - 0.12 * q, yy + 0.068, q, 0.047, 0.013, 0.138, 0.012)); }
  { const hx = x - p.head[0], hy = y - p.head[1], hz = z - p.head[2]; let h = ell(hx, hy - 0.012, hz + 0.004, 0.130, 0.137, 0.152); h = sx(h, -box(hx, hy + 0.125, hz - 0.135, 0.105, 0.105, 0.150, 0.05), 0.012); h = sx(h, -(hy + 0.092), 0.012); W[4] = min(h, max(ell(hx, hy - 0.012, hz + 0.004, 0.137, 0.144, 0.160), hy - 0.052, -hy - 0.055, 0.030 - hz)); }
  W[5] = p.hair ? su(ell(x - p.head[0], y - p.head[1] + 0.155, z - p.head[2] + 0.085, 0.066, 0.115, 0.034), ell(x - p.head[0], y - p.head[1] + 0.245, z - p.head[2] + 0.098, 0.040, 0.070, 0.022), 0.03) : 9;
};
const person = (x: number, y: number, z: number, p: Pose) => { if (hypot(max(abs(x) - 0.4, 0), y - 1, z - p.hip[2] - 0.2) > 1.4) return 0.5; body(x, y, z, p); return min(WD[0], WD[1], WD[2], WD[3], WD[4], WD[5]); };
const personPaint = (x: number, y: number, z: number, p: Pose, shirt: Paint, hat: Paint, legs: V = [0.040, 0.050, 0.085]): Paint => {
  body(x, y, z, p); let b = 0; for (let i = 1; i < 6; i++) if (WD[i] < WD[b]) b = i; const hy = y - p.head[1], hz = z - p.head[2];
  switch (WHO[b]) { case 'shirt': return p.long && abs(y - p.chest[1] - 0.005) < 0.011 && z < p.chest[2] ? { c: [0.42, 0.42, 0.40], glow: 0.03 } : shirt; case 'legs': return { c: legs }; case 'skin': return hz > 0.012 && hy < -0.030 - 0.10 * (0.09 - min(hz, 0.09)) && hy > -0.145 && hypot(x - p.head[0], hz - 0.03) > 0.034 ? { c: p.hair ? [0.30, 0.31, 0.33] : [0.055, 0.065, 0.085] } : { c: [0.36, 0.225, 0.155] };
    case 'shoe': return y < p.ankle[1] - 0.057 ? { c: [0.25, 0.25, 0.24] } : { c: [0.055, 0.055, 0.06] }; case 'hair': return { c: [0.020, 0.016, 0.015], gloss: 0.2 };
    default: return hz > 0.030 && hy < 0.052 && hy > -0.055 && hypot(x - p.head[0], 0) < 0.14 ? GLASS : abs(hy + 0.080) < 0.012 ? DARK : hat; }
};
const BOX: [V, V] = [[-0.42, -0.01, -1.07], [0.42, 1.74, 0.965]], CLOTH: Paint = { c: [0, 0, 0], b: 1 };
const rider: Model = {
  name: 'rider', flat: plateInk, heads: 1.42, box: BOX, cell: 0.0115, tris: [12500, 3000, 900],
  map: (x, y, z) => min(scooterD(x, y, z), person(x, y, z, RIDE)),
  paint: (x, y, z, n) => (person(x, y, z, RIDE) < scooterD(x, y, z) ? personPaint(x, y, z, RIDE, CLOTH, { c: [0.045, 0.045, 0.05], gloss: 0.8 }) : scooterPaint(x, y, z, n)),
};
/** parked, nobody on it, lamps out */
const parked: Model = { name: 'scooter', flat: plateInk, box: [[-0.42, -0.01, -1.07], [0.42, 1.34, 0.965]], cell: 0.0105, tris: [10500, 2600, 700], map: (x, y, z) => scooterD(x, y, z, true), paint: (x, y, z, n) => { const p = scooterPaint(x, y, z, n, true); return p === RED ? { c: [0.30, 0.012, 0.014], gloss: 0.8 } : p === WHITE ? { c: [0.13, 0.14, 0.155], gloss: 1 } : p.glow ? { ...p, glow: 0 } : p; } };
const couple: Model = {
  name: 'couple', flat: plateInk, heads: 1.42, box: BOX, cell: 0.012, tris: [14500, 3400, 1100],
  map: (x, y, z) => min(scooterD(x, y, z), person(x, y, z, RIDE), person(x, y, z, PILLION)),
  paint(x, y, z, n) {
    const s = scooterD(x, y, z), a = person(x, y, z, RIDE), b = person(x, y, z, PILLION);
    if (s < a && s < b) return scooterPaint(x, y, z, n);
    return a < b ? personPaint(x, y, z, RIDE, CLOTH, { c: [0.16, 0.022, 0.024], gloss: 0.8 }) : personPaint(x, y, z, PILLION, { c: [0.50, 0.48, 0.44] }, { c: [0.52, 0.50, 0.50], gloss: 0.8 }, [0.075, 0.085, 0.115]);
  },
};
const crate = (x: number, y: number, z: number) => { const d = box(x, y - 1.105, z + 0.735, 0.225, 0.205, 0.215, 0.028), lid = box(x, y - 1.285, z + 0.735, 0.232, 0.034, 0.222, 0.026); return min(d, lid, box(x, y - 0.890, z + 0.70, 0.12, 0.016, 0.20, 0.008)); };
const courier: Model = {
  name: 'courier', flat: [...plateInk, { paint: { c: [0.50, 0.50, 0.47], glow: 0.10 }, p: [[-0.17, 1.058, -0.952], [-0.17, 1.090, -0.952], [0.17, 1.090, -0.952], [0.17, 1.058, -0.952]] }], heads: 1.42, box: BOX, cell: 0.0118, tris: [12500, 3000, 900],
  map: (x, y, z) => min(scooterD(x, y, z), person(x, y, z, JACKET), crate(x, y, z)),
  paint(x, y, z, n) {
    const s = scooterD(x, y, z), a = person(x, y, z, JACKET), b = crate(x, y, z);
    if (b < s && b < a) return y < 0.908 && box(x, y - 1.105, z + 0.735, 0.225, 0.205, 0.215, 0.028) > 0.004 ? DARK : y > 1.250 ? { c: [0, 0, 0], b: 1, gloss: 0.25 } : abs(y - 1.244) < 0.007 ? DARK : { c: [0, 0, 0], b: 1, gloss: 0.12 };
    return s < a ? scooterPaint(x, y, z, n) : personPaint(x, y, z, JACKET, CLOTH, { c: [0, 0, 0], b: 1, gloss: 0.8 });
  },
};
// ---- somebody sitting outside a shop, on a plastic chair --------------------------
const SEAT = 0.44;
const sitBody = (x: number, y: number, z: number) => {
  const ax = abs(x); let d = su(ell(x, y - 0.78, z + 0.10, 0.155, 0.27, 0.105), ell(x, y - 0.53, z + 0.06, 0.165, 0.11, 0.15), 0.1);
  d = su(d, ell(ax - 0.12, y - 0.99, z + 0.09, 0.075, 0.06, 0.07), 0.07);
  d = su(d, cap(ax, y, z, [0.085, 0.53, 0.02], [0.075, 0.545, 0.40], 0.078, 0.055), 0.05); d = su(d, cap(ax, y, z, [0.075, 0.54, 0.40], [0.065, 0.10, 0.36], 0.05, 0.034), 0.03); d = min(d, ell(ax - 0.065, y - 0.045, z - 0.41, 0.038, 0.035, 0.1));
  d = su(d, cap(ax, y, z, [0.165, 0.97, -0.09], [0.205, 0.74, 0.0], 0.045, 0.035), 0.03); d = su(d, cap(ax, y, z, [0.205, 0.74, 0.0], [0.06, 0.62, 0.24], 0.033, 0.026), 0.015);
  d = min(d, cap(x, y, z, [0, 0.99, -0.09], [0, 1.12, -0.07], 0.042)); if (d < 0.04) d += 0.012 * (fold(x * 11 + 9, y * 15, z * 12 + 5) - 0.5); return d;
};
const sitHead = (x: number, y: number, z: number) => su(ell(x, y - 1.215, z + 0.045, 0.078, 0.108, 0.092), ell(x, y - 1.165, z + 0.0, 0.05, 0.055, 0.06), 0.04);
const sitHair = (x: number, y: number, z: number) => { let d = max(ell(x, y - 1.235, z + 0.062, 0.093, 0.115, 0.102), -(box(x, y - 1.18, z - 0.06, 0.062, 0.085, 0.09, 0.03))); d = su(d, ell(x, y - 1.10, z + 0.125, 0.085, 0.17, 0.045), 0.04); return d; };
const passenger: Model = {
  name: 'passenger', box: [[-0.3, 0.06, -0.3], [0.3, 1.4, 0.56]], cell: 0.014, tris: [4200, 1300, 450],
  map: (x, y, z) => min(sitBody(x, y, z), sitHead(x, y, z), sitHair(x, y, z)),
  paint: (x, y, z, n) => { const q = sitter.paint(x, y, z, n); return q.b ? { c: [0.018, 0.014, 0.013] } : q; },
};
const chair = (x: number, y: number, z: number) => { const ax = abs(x); let d = box(x, y - SEAT, z - 0.05, 0.215, 0.018, 0.21, 0.015); d = min(d, max(box(x, y - 0.68, z + 0.20 + (y - 0.45) * 0.16, 0.2, 0.2, 0.012, 0.01), -(abs(((x * 11 + 50) % 1) - 0.5) - 0.13) * 0.06)); for (const k of [-0.13, 0.22]) d = min(d, cap(ax, y, z, [0.19, SEAT, k], [0.215, 0, k * 1.15], 0.018)); return d; };
const sitter: Model = {
  name: 'sitter', box: [[-0.32, -0.02, -0.42], [0.32, 1.4, 0.56]], cell: 0.0125, tris: [7000, 1900, 600],
  map: (x, y, z) => min(sitBody(x, y, z), sitHead(x, y, z), sitHair(x, y, z), chair(x, y, z)),
  paint(x, y, z) {
    const b = sitBody(x, y, z), h = sitHead(x, y, z), r = sitHair(x, y, z), c = chair(x, y, z), skin: Paint = { c: [0.46, 0.27, 0.18] };
    if (c < b && c < h && c < r) return { c: [0, 0, 0], b: 1 }; if (r < h && r < b) return { c: [0.018, 0.014, 0.013], gloss: 0.25 }; if (h < b) return skin;
    if (y > 1.0 || (y < 0.68 && z > 0.13 && y > 0.585)) return skin; if (abs(x) > 0.165 && y < 0.86 && y > 0.6) return skin;
    return y > 0.6 && z < 0.15 ? { c: [0, 0, 0], a: 1 } : y < 0.1 ? { c: [0.05, 0.04, 0.04] } : { c: [0.030, 0.030, 0.042] };
  },
};
// ---- what the rider sees of their own bike --------------------------------------
/** the binnacle and the phone clipped above it: centre, half size, tilt back towards you */
const DASH = { y: 1.055, z: 0.485, w: 0.088, h: 0.05, tilt: 0.62 }, PHONE = { y: 1.165, z: 0.545, w: 0.079, h: 0.042, tilt: 0.95 };
const plate = (x: number, y: number, z: number, q: typeof DASH, grow: number, thick: number, r: number) => { const c = Math.cos(q.tilt), k = Math.sin(q.tilt), dy = y - q.y, dz = z - q.z, u = dy * k + dz * c, w = dy * c - dz * k; return box(x, u, w, q.w + grow, q.h + grow, thick, r); };
const MIRROR = { x: 0.372, y: 1.30, z: 0.45 };
const mirror = (ax: number, y: number, z: number) => { const mx = ax - MIRROR.x, my = y - MIRROR.y, mz = z - MIRROR.z; return max(ell(mx, my, mz, 0.108, 0.066, 0.040), -(mz + 0.012)); };
const LEVER = (ax: number, y: number, z: number) => min(cap(ax, y, z, [0.250, 1.051, 0.43], [0.30, 1.050, 0.425], 0.0078, 0.0068), cap(ax, y, z, [0.30, 1.050, 0.425], [0.414, 1.048, 0.354], 0.0068, 0.0062), ell(ax - 0.416, y - 1.048, z - 0.353, 0.009, 0.009, 0.009));
const cockpit: Model = {
  // the lever swings in with the two fingers on it
  rig: (x, y, z) => { const ax = abs(x); return LEVER(ax, y, z) < 0.004 && y < 1.062 ? sm(0.235, 0.33, ax) : 0; },
  name: 'cockpit', crease: 65, box: [[-0.6, 0.86, 0.22], [0.6, 1.40, 0.70]], cell: 0.0055, tris: [36000],
  map(x, y, z) {
    const ax = abs(x);
    let d = plate(x, y, z, DASH, 0.017, 0.03, 0.022); d = su(d, box(x, y - 0.985, z - 0.50, 0.115 - 0.25 * max(0, z - 0.5), 0.055, 0.10, 0.045), 0.045);     // binnacle and cowl
    d = su(d, max(box(x, y - 1.10 - (z - 0.56) * 0.9, z - 0.59, 0.10 - 0.3 * abs(y - 1.08), 0.045, 0.035, 0.01), 0.005 - 0.01), 0.02);
    d = su(d, cap(ax, y, z, [0.085, 1.03, 0.47], [0.205, 1.055, 0.405], 0.036, 0.024), 0.03);
    d = max(d, -plate(x, y, z, { ...DASH, y: DASH.y + 0.028, z: DASH.z - 0.020 }, -0.004, 0.012, 0.012));
    d = min(d, cap(ax, y, z, [0.18, 1.054, 0.418], [0.43, 1.060, 0.285], 0.0115));
    { const t = ((ax - 0.27) * 0.8 + (0.37 - z) * 0.6), rib = 0.0011 * Math.sin(t * 620); d = min(d, cap(ax, y, z, [0.27, 1.0565, 0.370], [0.398, 1.0593, 0.302], 0.0150) + rib, cap(ax, y, z, [0.268, 1.0565, 0.371], [0.271, 1.0565, 0.3694], 0.0185), cap(ax, y, z, [0.396, 1.0593, 0.3031], [0.399, 1.0593, 0.3015], 0.0175)); }
    d = min(d, cap(ax, y, z, [0.400, 1.0595, 0.3010], [0.408, 1.0597, 0.2965], 0.0150, 0.0135));                                                               // bar end
    d = min(d, box(ax - 0.238, y - 1.058, z - 0.386, 0.024, 0.024, 0.022, 0.008), box(ax - 0.232, y - 1.092, z - 0.41, 0.026, 0.014, 0.020, 0.006));          // switches, brake fluid
    d = min(d, cap(ax, y, z, [0.232, 1.052, 0.43], [0.30, 1.050, 0.425], 0.008, 0.0068), cap(ax, y, z, [0.30, 1.050, 0.425], [0.418, 1.048, 0.352], 0.0068, 0.0062), ell(ax - 0.42, y - 1.048, z - 0.35, 0.009, 0.009, 0.009));
    d = min(d, cap(ax, y, z, [0.226, 1.085, 0.42], [0.236, 1.140, 0.431], 0.0088), cap(ax, y, z, [0.236, 1.140, 0.431], [0.259, 1.182, 0.440], 0.0086), cap(ax, y, z, [0.259, 1.182, 0.440], [0.296, 1.222, 0.451], 0.0084), cap(ax, y, z, [0.296, 1.222, 0.451], [0.345, 1.262, 0.462], 0.0082), ell(ax - 0.226, y - 1.088, z - 0.42, 0.013, 0.012, 0.013), mirror(ax, y, z));
    d = min(d, cap(x, y, z, [0.225, 1.04, 0.43], [0.09, 0.90, 0.60], 0.0055), cap(x, y, z, [-0.225, 1.04, 0.43], [-0.07, 0.88, 0.60], 0.0055));                // cables
    d = min(d, plate(x, y, z, PHONE, 0.004, 0.0055, 0.005), cap(x, y, z, [0, 1.06, 0.545], [0, 1.15, 0.553], 0.009), box(ax - 0.086, y - 1.165, z - 0.548, 0.007, 0.012, 0.010, 0.003)); // the phone and its clamp
    return d;
  },
  paint(x, y, z, n) {
    const ax = abs(x);
    if (mirror(ax, y, z) < 0.006) return { c: [0.02, 0.02, 0.022], gloss: 0.5 };
    if (plate(x, y, z, PHONE, 0.004, 0.0055, 0.005) < 0.004) return { c: [0.012, 0.012, 0.014], gloss: 0.6 };
    if (ax > 0.4035 && z < 0.32) return { c: [0.045, 0.045, 0.048], gloss: 0.5 }; if (ax > 0.262 && z < 0.4 && y < 1.085 && LEVER(ax, y, z) > 0.003) return RUBBER;
    if (LEVER(ax, y, z) < 0.0025) return { c: [0.15, 0.153, 0.16], gloss: 0.8 };
    if (box(ax - 0.232, y - 1.092, z - 0.41, 0.026, 0.014, 0.020, 0.006) < 0.004) return n[1] > 0.7 ? { c: [0.10, 0.10, 0.11], gloss: 0.4 } : DARK;
    if (box(ax - 0.238, y - 1.058, z - 0.386, 0.024, 0.024, 0.022, 0.008) < 0.003) return n[2] < -0.6 && abs(y - 1.062) < 0.007 ? (x > 0 ? { c: [0.5, 0.05, 0.04] } : { c: [0.5, 0.42, 0.1] }) : DARK;
    return { c: [0.030, 0.031, 0.036], gloss: 0.7 };
  },
};
// your hands. Each joint is given along the grip (out from the switches), ahead of it and above it.
const GRIP = { at: [0.27, 1.0565, 0.370] as V, u: [0.8829, 0.0195, -0.4691] as V, f: [0.4692, 0, 0.8831] as V };
const onGrip = (s: number, f: number, h: number): V => [GRIP.at[0] + GRIP.u[0] * s + GRIP.f[0] * f, GRIP.at[1] + GRIP.u[1] * s + h, GRIP.at[2] + GRIP.u[2] * s + GRIP.f[2] * f];
const WRIST: V = [0.348, 1.076, 0.232], CUFF: V = [0.372, 1.062, 0.165], ELBOW: V = [0.462, 0.985, -0.060], ARM: V = [0.400, 1.120, -0.560];
/** first finger and second lie on the brake lever, the others hold the grip */
const FINGERS = ([[0.0520, 1, 0.0102], [0.0745, 1, 0.0106], [0.0970, 0, 0.0102], [0.1175, 0, 0.0091]] as const).map(([s, on, r], i) => ({ r, on, p: on
  ? [onGrip(s, -0.004, 0.0350 - i * 0.0005), onGrip(s - 0.002, 0.0420, 0.0335), onGrip(s - 0.003, 0.0705, 0.0165), onGrip(s - 0.003, 0.0785, -0.0100)]
  : [onGrip(s, -0.007 - (i - 2) * 0.004, 0.0335 - (i - 2) * 0.003), onGrip(s, 0.0310 - (i - 2) * 0.003, 0.0285 - (i - 2) * 0.001), onGrip(s, 0.0335 - (i - 2) * 0.002, 0.0010), onGrip(s - 0.001, 0.0160, -0.0215)] }));
const THUMB = [onGrip(0.058, -0.052, 0.010), onGrip(0.032, -0.027, -0.002), onGrip(0.022, 0.002, -0.0230), onGrip(0.028, 0.026, -0.0225)];
const HP = new Float64Array(4);
const hand = (ax: number, y: number, z: number) => {
  let back = 1e9, tips = 1e9;
  for (const [i, q] of FINGERS.entries()) {
    back = su(back, cap(ax, y, z, mix3(WRIST, q.p[0], 0.30), q.p[0], 0.0165, 0.0118), i ? 0.013 : 0.01); back = su(back, ell(ax - q.p[0][0], y - q.p[0][1] + 0.001, z - q.p[0][2], 0.0118, 0.0128, 0.0128), 0.006); // bone and knuckle
    let f = cap(ax, y, z, q.p[0], q.p[1], q.r * 1.04, q.r * 0.98); f = su(f, ell(ax - q.p[1][0], y - q.p[1][1], z - q.p[1][2], q.r * 1.08, q.r * 1.10, q.r * 1.10), 0.004); f = su(f, cap(ax, y, z, q.p[1], q.p[2], q.r * 0.97, q.r * 0.92), 0.004); f = su(f, cap(ax, y, z, q.p[2], q.p[3], q.r * 0.93, q.r * 0.84), 0.004);
    if (f < 0.01) for (const k of [1, 2]) { const a = q.p[k], e = hypot(ax - a[0], y - a[1], z - a[2]); f += 0.0006 * sm(0.016, 0.006, abs(e - 0.007)) * Math.sin(e * 1500); } // creases over the joints
    tips = min(tips, f);
  }
  const palm = su(ell(ax - 0.335, y - 1.066, z - 0.296, 0.044, 0.017, 0.044), cap(ax, y, z, WRIST, mix3(WRIST, FINGERS[1].p[0], 0.45), 0.0235, 0.0200), 0.02); back = su(back, palm, 0.014);
  let thumb = su(cap(ax, y, z, THUMB[0], THUMB[1], 0.0185, 0.0138), cap(ax, y, z, THUMB[1], THUMB[2], 0.0136, 0.0118), 0.006); thumb = su(thumb, cap(ax, y, z, THUMB[2], THUMB[3], 0.0116, 0.0100), 0.005);
  const strap = max(limb(ax, y, z, [0.351, 1.0745, 0.224], [0.357, 1.0715, 0.208], 0.0315, 0.0245), 0); // the closing round the wrist
  HP[0] = back; HP[1] = tips; HP[2] = thumb; HP[3] = min(strap, max(cap(ax, y, z, WRIST, CUFF, 0.0265, 0.0265), 0.19 - z));
  return su(su(su(back, tips, 0.0045), thumb, 0.012), HP[3], 0.006);
};
/** an oval band between two points: ra across, rb through */
const limb = (ax: number, y: number, z: number, a: V, b: V, ra: number, rb: number) => { const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d), n: V = [d[0] / l, d[1] / l, d[2] / l], p: V = [ax - (a[0] + b[0]) / 2, y - (a[1] + b[1]) / 2, z - (a[2] + b[2]) / 2], t = p[0] * n[0] + p[1] * n[1] + p[2] * n[2], q: V = [p[0] - n[0] * t, p[1] - n[1] * t, p[2] - n[2] * t], h = hypot(q[0], q[2]), k = hypot(h / ra, q[1] / rb); return hypot(max((k - 1) * rb, 0), max(abs(t) - l / 2, 0)) + min(max((k - 1) * rb, abs(t) - l / 2), 0) - 0.0025; };
/** how far down the arm, 0 at the cuff, in metres */
const along = (ax: number, y: number, z: number) => { const d: V = [ELBOW[0] - CUFF[0], ELBOW[1] - CUFF[1], ELBOW[2] - CUFF[2]], l = hypot(...d); return ((ax - CUFF[0]) * d[0] + (y - CUFF[1]) * d[1] + (z - CUFF[2]) * d[2]) / l; };
const sleeve = (x: number, y: number, z: number) => {
  const ax = abs(x), t = along(ax, y, z), k = x < 0 ? 31 : 0; let d = su(cap(ax, y, z, mix3(CUFF, ELBOW, 0.12), ELBOW, 0.0455, 0.0600), cap(ax, y, z, ELBOW, ARM, 0.0600, 0.0920), 0.05);
  if (d < 0.04) { // cloth pushed up behind the cuff, then long soft folds twisting to the elbow
    const a = Math.atan2(y - 1.03, ax - 0.41), w = fold(a * 1.3 + k + 5, t * 9, 3), ph = t * 150 + 5.5 * w + 1.6 * Math.sin(a + k); d -= 0.0075 * sm(0.115, 0.02, t) * sm(-0.012, 0.012, t) * (0.6 + 0.4 * Math.sin(ph));
    const u = t * 13 + a * 1.2 + 2.4 * fold(a * 0.9 + k, t * 5, 9), v = fold(u, a * 0.7 + k + 4, 2) - 0.5; d -= 0.0185 * v * sm(0.015, 0.10, t); d += 0.0040 * sm(0.09, 0.02, abs(t - 0.245)) * Math.sin(t * 175 + 3 * w);
  }
  const b = mix3(CUFF, ELBOW, 0.095); let rib = cap(ax, y, z, mix3(CUFF, ELBOW, -0.045), b, 0.0325, 0.0340); rib = max(rib, -t - 0.017); if (rib < 0.01) rib += 0.0011 * Math.sin(Math.atan2(y - 1.062, ax - 0.372) * 44);
  return su(d, rib, 0.006);
};
const JACKET_CLOTH: Paint = { c: [0.050, 0.054, 0.066], a: 0.5 };
const hands: Model = {
  name: 'hands', box: [[-0.475, 0.995, 0.185], [0.475, 1.125, 0.475]], cell: 0.0031, tris: [34000], crease: 60,
  map: (x, y, z) => max(hand(abs(x), y, z), 0.188 - z),
  // the two fingers on the lever close with it: 0 at the knuckle, 1 at the tip
  rig: (x, y, z) => { const ax = abs(x); if (HPof(ax, y, z) !== 1) return 0; let w = 0, m = 1e9; for (const q of FINGERS) { const d = min(cap(ax, y, z, q.p[0], q.p[1], q.r), cap(ax, y, z, q.p[1], q.p[2], q.r), cap(ax, y, z, q.p[2], q.p[3], q.r)); if (d < m) { m = d; w = q.on; } } return w * sm(0.004, 0.066, (ax - GRIP.at[0]) * GRIP.f[0] + (z - GRIP.at[2]) * GRIP.f[2]); },
  paint(x, y, z, n) {
    const ax = abs(x), p = HPof(ax, y, z), PAD: Paint = { c: [0.024, 0.024, 0.026], a: 1, gloss: 0.42 }, KNIT: Paint = { c: [0.050, 0.051, 0.055], a: 1, gloss: 0.10 };
    if (p === 3) return z > 0.2275 ? KNIT : PAD;
    { const m = mix3(WRIST, onGrip(0.088, -0.005, 0.034), 0.60), a = ((ax - m[0]) * GRIP.u[0] + (z - m[2]) * GRIP.u[2]) / 0.0255, b = ((ax - m[0]) * GRIP.f[0] + (z - m[2]) * GRIP.f[2]) / 0.0165; if (p === 0 && n[1] > 0.3 && a ** 4 + b ** 4 < 1) return { c: [0.033, 0.033, 0.036], a: 1, gloss: 0.24 }; } // the padded panel
    if (p === 1) { const f = min(...FINGERS.map((q) => { const e = [ax - q.p[1][0], y - q.p[1][1], z - q.p[1][2]]; return e[0] * GRIP.f[0] + e[2] * GRIP.f[2] - e[1] * 0.4 < 0.006 ? 1 : 0; })); return f && n[1] > -0.2 ? KNIT : PAD; }
    if (p === 2) return n[1] > 0.35 && z < 0.345 ? KNIT : PAD;
    return n[1] > -0.05 ? KNIT : PAD;
  },
};
const HPof = (ax: number, y: number, z: number) => { hand(ax, y, z); let b = 0; for (let i = 1; i < 4; i++) if (HP[i] < HP[b]) b = i; return b; };
const arms: Model = { name: 'arms', box: [[-0.56, 0.86, -0.5], [0.56, 1.24, 0.24]], cell: 0.0055, tris: [26000], map: sleeve, paint: (x, y, z) => (along(abs(x), y, z) < 0.017 ? { c: [0.036, 0.038, 0.045], a: 0.5 } : JACKET_CLOTH) };
/** below the bars: the inside of the leg shield, the floor, the seat and your own knees */
const LEG = (ax: number, y: number, z: number) => su(cap(ax, y, z, [0.112, 0.905, -0.46], [0.198, 0.880, 0.045], 0.096, 0.069), cap(ax, y, z, [0.198, 0.872, 0.052], [0.160, 0.44, 0.16], 0.068, 0.054), 0.05);
const FOOT = (ax: number, y: number, z: number) => su(ell(ax - 0.160 - 0.1 * (z - 0.24), y - 0.405, z - 0.24, 0.048, 0.042, 0.135), box(ax - 0.160 - 0.1 * (z - 0.24), y - 0.375, z - 0.24, 0.048, 0.012, 0.138, 0.011), 0.02);
const FRONT_OF_YOU = (x: number, y: number, z: number) => su(ell(x, y - 1.05, z + 0.52, 0.20, 0.26, 0.13), ell(x, y - 0.88, z + 0.47, 0.19, 0.07, 0.13), 0.05);
const lap: Model = {
  name: 'lap', flat: [{ paint: { c: [0.30, 0.30, 0.31], gloss: 0.8 }, p: [[0.0455, 0.906, 0.342], [0.0455, 0.932, 0.334], [0.0555, 0.932, 0.334], [0.0555, 0.906, 0.342]] }, { paint: DARK, p: [[0.0405, 0.922, 0.336], [0.0425, 0.947, 0.328], [0.0585, 0.947, 0.328], [0.0605, 0.922, 0.336]] }], box: [[-0.44, 0.24, -0.62], [0.44, 1.06, 0.66]], cell: 0.0088, tris: [30000],
  map(x, y, z) {
    const ax = abs(x), w = curve([[0.34, 0.150], [0.50, 0.168], [0.66, 0.190], [0.80, 0.196], [0.90, 0.170], [0.98, 0.110]])(y), face = 0.415 - 0.10 * (y - 0.66) + 0.030 * (ax / 0.2) ** 2; // hollow for your knees
    let d = sx(sx(face - z, z - face - 0.075, 0.03), ax - w, 0.045); d = sx(sx(d, y - 0.955, 0.035), 0.34 - y, 0.02);
    d = su(d, sx(ell(ax, y - 0.76, z - face, 0.062, 0.235, 0.034), y - 0.97, 0.02), 0.03);                                                                      // the spine down the middle
    d = su(d, cap(x, y, z, [0, 0.92, 0.450], [0, 0.985, 0.478], 0.074, 0.046), 0.04);
    if (d < 0.05) { // an open pocket on the left, a lid on the right, and the line between the two mouldings
      const q = box(ax - 0.118, y - (x < 0 ? 0.785 : 0.775), z - face + 0.012, x < 0 ? 0.046 : 0.050, x < 0 ? 0.044 : 0.075, 0.055, 0.020); if (x < 0) { d = sx(d, -q, 0.008); d -= 0.004 * sm(0.007, 0, abs(q - 0.004)); } else d += 0.0045 * sm(0.0065, 0, abs(q)); d += 0.003 * sm(0.006, 0, abs(y - 0.625 - 0.05 * ax));
    }
    d = min(d, cap(x, y, z, [0.045, 0.905, 0.40], [0.050, 0.912, 0.362], 0.0175));            // key
    d = min(d, cap(x, y, z, [0, 0.740, 0.400], [0, 0.722, 0.335], 0.0085), cap(x, y, z, [0, 0.722, 0.335], [0, 0.745, 0.322], 0.0085));                         // hook for a bag
    d = su(d, box(x, y - 0.33, z - 0.10, 0.168, 0.035, 0.36, 0.03), 0.03); d = su(d, box(x, y - 0.60, z + 0.30, 0.125, 0.20, 0.24, 0.06), 0.05); d = min(d, box(x, y - 0.812, z + 0.33, 0.135 + 0.02 * sm(-0.1, -0.5, z), 0.042, 0.33, 0.040));
    if (y < 0.372 && ax < 0.13 && z < 0.36) d += 0.002 * Math.sin(z * 260);
    const k = x < 0 ? 20 : 0; let leg = LEG(ax, y, z);
    if (leg < 0.05) { const kn = hypot(ax - 0.198, y - 0.90, z - 0.03), u = z * 15 - ax * 9 + 2.2 * fold(ax * 9 + k, z * 6, 3); leg += 0.011 * (fold(u, ax * 5 + k, y * 5) - 0.5) + 0.0035 * sm(0.16, 0.05, kn) * Math.sin(z * 150 - ax * 60 + 5 * fold(ax * 12 + k, z * 12, 1)); }
    let top = FRONT_OF_YOU(x, y, z); if (top < 0.05) top += 0.012 * (fold(x * 6, y * 17 + x * 5, z * 8) - 0.5);
    return min(d, leg, FOOT(ax, y, z), top);
  },
  paint(x, y, z, n) {
    const ax = abs(x);
    if (FRONT_OF_YOU(x, y, z) < 0.012) return JACKET_CLOTH; if (LEG(ax, y, z) < 0.012) return { c: [0.036, 0.045, 0.070], a: 0.75 }; if (FOOT(ax, y, z) < 0.006) return y < 0.390 ? { c: [0.28, 0.28, 0.27] } : { c: [0.05, 0.05, 0.055] };
    if (y > 0.765 && z < 0.02) return { c: [0.026, 0.025, 0.026], gloss: 0.2 }; if (cap(x, y, z, [0.045, 0.905, 0.40], [0.050, 0.912, 0.362], 0.0175) < 0.003) return n[2] < -0.75 ? { c: [0.085, 0.085, 0.09], gloss: 0.6 } : DARK;
    if (z > 0.3 && z < 0.392 && ax < 0.012 && y < 0.752 && y > 0.70) return { c: [0.045, 0.045, 0.048], gloss: 0.4 }; if (y < 0.39 && n[1] > 0.6) return RUBBER;
    if (x < 0 && box(ax - 0.118, y - 0.785, z - 0.43, 0.043, 0.041, 0.09, 0.018) < 0 && n[2] < -0.5 && z > 0.425 + 0.030 * (ax / 0.2) ** 2 - 0.10 * (y - 0.66)) return { c: [0.008, 0.008, 0.009] };
    return ax > 0.158 && n[2] < 0.2 && z > 0.3 ? { c: [0.055, 0.057, 0.064], gloss: 0.75 } : { c: [0.030, 0.031, 0.035], gloss: 0.32 };
  },
};

// ---- fine surface nets -------------------------------------------------------------
type Mesh = { pos: Float64Array; tri: Int32Array; mat: Int32Array; mats: Paint[] };
function sculpt(m: Model): Mesh {
  const cell = m.cell, [lo, hi] = m.box, N = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 3), [nx, ny, nz] = N, B = 6;
  const f = new Float32Array(nx * ny * nz), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), X = (i: number) => lo[0] + (i - 1) * cell, Y = (j: number) => lo[1] + (j - 1) * cell, Z = (k: number) => lo[2] + (k - 1) * cell;
  // only look closely near the surface
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const d = m.map(X(i + B / 2 - 0.5), Y(j + B / 2 - 0.5), Z(k + B / 2 - 0.5)), skip = abs(d) > cell * B * 0.87 * 2;
    for (let c = k; c < min(k + B, nz); c++) for (let b = j; b < min(j + B, ny); b++) for (let a = i; a < min(i + B, nx); a++) f[at(a, b, c)] = skip ? d : m.map(X(a), Y(b), Z(c));
  }
  const idx = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], tri: number[] = [], e = cell * 0.25;
  const settle = (p: V, steps: number): V => { for (let r = 0; r < steps; r++) { const [x, y, z] = p, g: V = [m.map(x + e, y, z) - m.map(x - e, y, z), m.map(x, y + e, z) - m.map(x, y - e, z), m.map(x, y, z + e) - m.map(x, y, z - e)], l2 = (g[0] ** 2 + g[1] ** 2 + g[2] ** 2) || 1, d = clamp((m.map(x, y, z) * 2 * e) / sqrt(l2), -cell * 0.45, cell * 0.45) / sqrt(l2); p = [x - g[0] * d, y - g[1] * d, z - g[2] * d]; } return p; };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k), s0 = f[o] < 0; let same = true; for (const q of [1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1]) if (f[o + q] < 0 !== s0) { same = false; break; } if (same) continue;
    let sx = 0, sy = 0, sz = 0, c = 0; const v = (a: number, b: number, d: number) => f[at(i + a, j + b, k + d)];
    const edge = (a: V, b: V) => { const p = v(...a), q = v(...b); if (p < 0 === q < 0) return; const t = p / (p - q); sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t; c++; };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge([0, a, b], [1, a, b]); edge([a, 0, b], [a, 1, b]); edge([a, b, 0], [a, b, 1]); }
    const p = settle([X(i) + (sx / c) * cell, Y(j) + (sy / c) * cell, Z(k) + (sz / c) * cell], 2); idx[o] = pos.length / 3; pos.push(...p);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = f[at(i, j, k)] < 0;
    if (s !== f[at(i + 1, j, k)] < 0) quad(idx[at(i, j - 1, k - 1)], idx[at(i, j, k - 1)], idx[at(i, j, k)], idx[at(i, j - 1, k)], !s);
    if (s !== f[at(i, j + 1, k)] < 0) quad(idx[at(i - 1, j, k - 1)], idx[at(i - 1, j, k)], idx[at(i, j, k)], idx[at(i, j, k - 1)], !s);
    if (s !== f[at(i, j, k + 1)] < 0) quad(idx[at(i - 1, j - 1, k)], idx[at(i, j - 1, k)], idx[at(i, j, k)], idx[at(i - 1, j, k)], !s);
  }
  // one paint per triangle, so a colour ends on a line and not in a smear
  const mats: Paint[] = [], keys = new Map<string, number>(), F = tri.length / 3, mat = new Int32Array(F), P = Float64Array.from(pos), T = Int32Array.from(tri);
  for (let t = 0; t < F; t++) {
    const [a, b, c] = [T[t * 3] * 3, T[t * 3 + 1] * 3, T[t * 3 + 2] * 3], x = (P[a] + P[b] + P[c]) / 3, y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    const g: V = [m.map(x + e, y, z) - m.map(x - e, y, z), m.map(x, y + e, z) - m.map(x, y - e, z), m.map(x, y, z + e) - m.map(x, y, z - e)], l = hypot(...g) || 1, p = m.paint(x, y, z, [g[0] / l, g[1] / l, g[2] / l]), key = `${p.c}|${p.glow ?? 0}|${p.a ?? 0}|${p.b ?? 0}|${p.gloss ?? 0}`;
    let q = keys.get(key); if (q === undefined) { q = mats.length; keys.set(key, q); mats.push(p); } mat[t] = q;
  }
  // draw the paint lines smooth: slide their points along the skin
  const seam = new Map<number, Set<number>>(), owner = new Map<number, number>(), V0 = P.length / 3;
  for (let t = 0; t < F; t++) for (let q = 0; q < 3; q++) { const a = T[t * 3 + q], b = T[t * 3 + ((q + 1) % 3)], key = min(a, b) * V0 + max(a, b), o = owner.get(key); if (o === undefined) owner.set(key, mat[t]); else if (o !== mat[t]) { (seam.get(a) ?? seam.set(a, new Set()).get(a)!).add(b); (seam.get(b) ?? seam.set(b, new Set()).get(b)!).add(a); } }
  for (let r = 0; r < 5; r++) { const next: [number, V][] = []; for (const [v, s] of seam) { if (s.size !== 2) continue; let x = 0, y = 0, z = 0; for (const o of s) { x += P[o * 3]; y += P[o * 3 + 1]; z += P[o * 3 + 2]; } next.push([v, [P[v * 3] * 0.4 + x * 0.3, P[v * 3 + 1] * 0.4 + y * 0.3, P[v * 3 + 2] * 0.4 + z * 0.3]]); } for (const [v, p] of next) { const s = settle(p, 1); P[v * 3] = s[0]; P[v * 3 + 1] = s[1]; P[v * 3 + 2] = s[2]; } }
  return { pos: P, tri: T, mat, mats };
}

// ---- simplification: collapse the edge that changes the shape least, keeping paint lines ----
function simplify(m: Mesh, want: number, care: (y: number) => number = () => 1): Mesh {
  const P = m.pos.slice(), T = m.tri.slice(), F = T.length / 3, V0 = P.length / 3, Q = new Float64Array(V0 * 10), live = new Uint8Array(F).fill(1), ver = new Int32Array(V0), dead = new Uint8Array(V0);
  const inc: number[][] = Array.from({ length: V0 }, () => []); for (let t = 0; t < F; t++) for (let q = 0; q < 3; q++) inc[T[t * 3 + q]].push(t);
  const plane = (v: number, a: number, b: number, c: number, d: number, w: number) => { const o = v * 10; Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d; Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d; Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d; };
  const cross = (t: number): [number, number, number, number] => { const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; return [x, y, z, hypot(x, y, z)]; };
  const owner = new Map<number, number>();
  for (let t = 0; t < F; t++) { const [x, y, z, l] = cross(t); if (l < 1e-14) continue; const a = T[t * 3] * 3, d = -(x * P[a] + y * P[a + 1] + z * P[a + 2]) / l; const w = l * care(P[a + 1]); for (let q = 0; q < 3; q++) plane(T[t * 3 + q], x / l, y / l, z / l, d, w); }
  for (let t = 0; t < F; t++) for (let q = 0; q < 3; q++) {
    const a = T[t * 3 + q], b = T[t * 3 + ((q + 1) % 3)], key = min(a, b) * V0 + max(a, b), o = owner.get(key); if (o === undefined) { owner.set(key, t); continue; } if (m.mat[o] === m.mat[t]) continue;
    const [x, y, z, l] = cross(t); if (l < 1e-14) continue; const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2], nx = (ey * z - ez * y) / l, ny = (ez * x - ex * z) / l, nz = (ex * y - ey * x) / l, k = hypot(nx, ny, nz) || 1, len = hypot(ex, ey, ez), d = -(nx * P[a * 3] + ny * P[a * 3 + 1] + nz * P[a * 3 + 2]) / k;
    for (const v of [a, b]) plane(v, nx / k, ny / k, nz / k, d, len * len * 3);
  }
  // heap of candidate collapses
  const H: { c: number; a: number; b: number; va: number; vb: number; p: V }[] = [];
  const up = (i: number) => { const h = H[i]; while (i) { const p = (i - 1) >> 1; if (H[p].c <= h.c) break; H[i] = H[p]; i = p; } H[i] = h; };
  const pop = () => { const r = H[0], h = H.pop()!; if (H.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1].c < H[c].c) c++; if (H[c].c >= h.c) break; H[i] = H[c]; i = c; } H[i] = h; } return r; };
  const cost = (q: Float64Array, x: number, y: number, z: number) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const q = new Float64Array(10);
  const offer = (a: number, b: number) => {
    for (let i = 0; i < 10; i++) q[i] = Q[a * 10 + i] + Q[b * 10 + i]; const A3 = a * 3, B3 = b * 3, len = hypot(P[A3] - P[B3], P[A3 + 1] - P[B3 + 1], P[A3 + 2] - P[B3 + 2]);
    const det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]), mid: V = [(P[A3] + P[B3]) / 2, (P[A3 + 1] + P[B3 + 1]) / 2, (P[A3 + 2] + P[B3 + 2]) / 2], tr = q[0] + q[4] + q[7];
    const opts: V[] = [[P[A3], P[A3 + 1], P[A3 + 2]], [P[B3], P[B3 + 1], P[B3 + 2]], mid];
    if (abs(det) > 1e-5 * tr * tr * tr) { const c0 = -q[3], c1 = -q[6], c2 = -q[8], x = (c0 * (q[4] * q[7] - q[5] * q[5]) - q[1] * (c1 * q[7] - q[5] * c2) + q[2] * (c1 * q[5] - q[4] * c2)) / det, y = (q[0] * (c1 * q[7] - q[5] * c2) - c0 * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * c2 - c1 * q[2])) / det, z = (q[0] * (q[4] * c2 - c1 * q[5]) - q[1] * (q[1] * c2 - c1 * q[2]) + c0 * (q[1] * q[5] - q[4] * q[2])) / det; if (hypot(x - mid[0], y - mid[1], z - mid[2]) < len * 1.5) opts.push([x, y, z]); }
    let best = opts[0], bc = 1e30; for (const o of opts) { const c = cost(q, ...o); if (c < bc) { bc = c; best = o; } }
    H.push({ c: max(bc, 0) + len * len * tr * 1e-5, a, b, va: ver[a], vb: ver[b], p: best }); up(H.length - 1);
  };
  for (const key of owner.keys()) offer(Math.floor(key / V0), key % V0);
  let left = F;
  while (left > want && H.length) {
    const h = pop(); if (dead[h.a] || dead[h.b] || ver[h.a] !== h.va || ver[h.b] !== h.vb) continue; const { a, b, p } = h;
    // never turn a triangle over
    let bad = false; const A0: V = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], B0: V = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], set = (v: number, o: V) => { P[v * 3] = o[0]; P[v * 3 + 1] = o[1]; P[v * 3 + 2] = o[2]; };
    const around = [...inc[a], ...inc[b]].filter((t) => live[t]), keep = around.filter((t) => { const k = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]]; return !(k.includes(a) && k.includes(b)); }), was = keep.map(cross); set(a, p); set(b, p);
    for (let i = 0; i < keep.length && !bad; i++) { const n = cross(keep[i]), o = was[i]; if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0.25 * n[3] * o[3]) bad = true; } if (bad) { set(a, A0); set(b, B0); continue; }
    for (const t of around) if (!keep.includes(t) && live[t]) { live[t] = 0; left--; }
    for (const t of keep) for (let i = 0; i < 3; i++) if (T[t * 3 + i] === b) T[t * 3 + i] = a; dead[b] = 1; ver[a]++; inc[a] = [...new Set(keep)]; inc[b] = []; for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    const near = new Set<number>(); for (const t of inc[a]) for (let i = 0; i < 3; i++) if (T[t * 3 + i] !== a) near.add(T[t * 3 + i]); for (const v of near) offer(a, v);
  }
  const map = new Int32Array(V0).fill(-1), pos: number[] = [], tri: number[] = [], mat: number[] = [];
  for (let t = 0; t < F; t++) if (live[t] && cross(t)[3] > 1e-12) { for (let i = 0; i < 3; i++) { const v = T[t * 3 + i]; if (map[v] < 0) { map[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } tri.push(map[v]); } mat.push(m.mat[t]); }
  return { pos: Float64Array.from(pos), tri: Int32Array.from(tri), mat: Int32Array.from(mat), mats: m.mats };
}
/** loose crumbs a distant model does not need */
function tidy(m: Mesh, size: number): Mesh {
  const n = m.pos.length / 3, par = Int32Array.from({ length: n }, (_, i) => i), root = (i: number): number => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }; for (let t = 0; t < m.tri.length; t += 3) { par[root(m.tri[t])] = root(m.tri[t + 1]); par[root(m.tri[t + 1])] = root(m.tri[t + 2]); }
  const lo = new Map<number, number[]>(); for (let i = 0; i < n; i++) { const r = root(i), b = lo.get(r) ?? [9, 9, 9, -9, -9, -9]; for (let a = 0; a < 3; a++) { b[a] = min(b[a], m.pos[i * 3 + a]); b[a + 3] = max(b[a + 3], m.pos[i * 3 + a]); } lo.set(r, b); }
  const ok = (r: number) => { const b = lo.get(r)!; return hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) > size; }, tri: number[] = [], mat: number[] = []; for (let t = 0; t < m.tri.length; t += 3) if (ok(root(m.tri[t]))) { tri.push(m.tri[t], m.tri[t + 1], m.tri[t + 2]); mat.push(m.mat[t / 3]); } return { ...m, tri: Int32Array.from(tri), mat: Int32Array.from(mat) };
}

// ---- pack: 16-bit positions, 8-bit normals and paint --------------------------------
/** corners share a point only where the skin is smooth and the paint the same */
function pack(m: Mesh, model: Model, far = false): { v: Buffer; i: Buffer; n: number; t: number } {
  const F = m.tri.length / 3, fn = new Float64Array(F * 3), inc: number[][] = Array.from({ length: m.pos.length / 3 }, () => []), cos = Math.cos(((model.crease ?? 42) * Math.PI) / 180);
  for (let t = 0; t < F; t++) { const [a, b, c] = [0, 1, 2].map((q) => { inc[m.tri[t * 3 + q]].push(t); return m.tri[t * 3 + q] * 3; }), u = [0, 1, 2].map((k) => m.pos[b + k] - m.pos[a + k]), v = [0, 1, 2].map((k) => m.pos[c + k] - m.pos[a + k]); fn.set([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], t * 3); }
  const rows: number[][] = [], seen = new Map<string, number>(), ix: number[] = [];
  for (let t = 0; t < F; t++) for (let q = 0; q < 3; q++) {
    const v = m.tri[t * 3 + q], l0 = hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1; let x = 0, y = 0, z = 0;
    for (const o of inc[v]) { const l = hypot(fn[o * 3], fn[o * 3 + 1], fn[o * 3 + 2]) || 1; if ((fn[o * 3] * fn[t * 3] + fn[o * 3 + 1] * fn[t * 3 + 1] + fn[o * 3 + 2] * fn[t * 3 + 2]) / (l * l0) > cos) { x += fn[o * 3]; y += fn[o * 3 + 1]; z += fn[o * 3 + 2]; } }
    const l = hypot(x, y, z) || 1, n = [x / l, y / l, z / l].map((k) => Math.round(clamp(k, -1, 1) * 127)), key = `${v}|${m.mat[t]}|${n.map((k) => k >> 2)}`; let i = seen.get(key);
    if (i === undefined) { i = rows.length; seen.set(key, i); const p = m.mats[m.mat[t]], P = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]]; rows.push([...P, ...n, ...p.c, p.glow ?? 0, p.a ?? 0, model.rig ? model.rig(P[0], P[1], P[2]) : (p.b ?? 0), p.gloss ?? 0]); } ix.push(i);
  }
  for (const f of model.flat ?? []) { if (far ? f.near : f.far) continue; const [a, b, c] = f.p, u = [0, 1, 2].map((k) => b[k] - a[k]), w = [0, 1, 2].map((k) => c[k] - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n) || 1, at = rows.length; for (const p of f.p) rows.push([...p, ...n.map((k) => Math.round((k / l) * 127)), ...f.paint.c, f.paint.glow ?? 0, f.paint.a ?? 0, f.paint.b ?? 0, f.paint.gloss ?? 0]); ix.push(at, at + 1, at + 2, at, at + 2, at + 3); }
  if (rows.length > 65535) throw new Error(`${model.name}: ${rows.length} points, too many for 16-bit indices`);
  const v = Buffer.alloc(rows.length * 20); rows.forEach((r, i) => { for (let a = 0; a < 3; a++) { v.writeInt16LE(Math.round((r[a] / 6) * 32767), i * 20 + a * 2); v.writeInt8(r[3 + a], i * 20 + 8 + a); v.writeUInt8(Math.round(clamp(r[6 + a]) * 255), i * 20 + 12 + a); } for (let a = 0; a < 4; a++) v.writeUInt8(Math.round(clamp(r[9 + a]) * 255), i * 20 + 15 + a); });
  return { v, i: Buffer.from(new Uint16Array(ix).buffer), n: rows.length, t: ix.length / 3 };
}
const MODELS = [car, van, bus, tuk, coach, rider, parked, couple, courier, passenger, cockpit, arms, hands, lap];
type Baked = { name: string; lod: number; v: Uint8Array; i: Uint8Array; n: number; t: number };
if (!isMainThread) {
  const m = MODELS.find((k) => k.name === (workerData as { name: string }).name)!, out: Baked[] = []; let fine = sculpt(m); const full = fine.tri.length / 3;
  m.tris.forEach((t, lod) => { if (lod) fine = tidy(fine, lod === 1 ? 0.05 : 0.12); fine = simplify(fine, t, lod && m.heads ? (y) => (y > m.heads! ? 14 : 1) : undefined); const p = pack(fine, m, lod > 0); out.push({ name: m.name, lod, v: p.v, i: p.i, n: p.n, t: p.t }); });
  parentPort!.postMessage({ out, full });
} else {
  // node tools/ride-models.mts [out.bin] [model,model]: the rest are carried over from the file as it stands
  const file = new URL('../public/packs/ride/models.bin', import.meta.url), only = process.argv[2]?.split(','), out = new Map<string, Baked[]>(), t0 = performance.now();
  if (only) { const b = readFileSync(file), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n).toString()); for (const q of h.meshes) { const v = b.subarray(4 + n + q.v, 4 + n + q.v + q.verts * 20), i = b.subarray(4 + n + q.i, 4 + n + q.i + q.count * 2); (out.get(q.name) ?? out.set(q.name, []).get(q.name)!).push({ name: q.name, lod: q.lod, v, i, n: q.verts, t: q.count / 3 }); } }
  const todo = MODELS.filter((m) => !only || only.includes(m.name)).map((m) => m.name);
  await Promise.all(Array.from({ length: 4 }, async () => { for (let name = todo.shift(); name; name = todo.shift()) { const r = await new Promise<{ out: Baked[]; full: number }>((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { name } }); w.once('message', ok); w.once('error', no); }); out.set(name, r.out); console.log(name.padEnd(10), 'from', r.full, '->', r.out.map((o) => `${o.t} (${o.n})`).join(', ')); } }));
  const parts: Uint8Array[] = [], head: object[] = []; let off = 0; const push = (b: Uint8Array) => { const pad = (4 - (b.length % 4)) % 4; parts.push(b, new Uint8Array(pad)); const o = off; off += b.length + pad; return o; };
  for (const m of MODELS) for (const o of out.get(m.name) ?? []) head.push({ name: o.name, lod: o.lod, verts: o.n, v: push(o.v), i: push(o.i), count: o.t * 3 });
  const js = JSON.stringify({ scale: 6, meshes: head }), h = Buffer.from(js.padEnd(4 * Math.ceil(js.length / 4))), len = Buffer.alloc(4); len.writeUInt32LE(h.length);
  writeFileSync(file, Buffer.concat([len, h, ...parts])); console.log(((off + h.length) / 1024).toFixed(0), 'kB', ((performance.now() - t0) / 1000).toFixed(1), 's');
}
