// The mixing desk: effects that remember, and a studio that plays a song one bar at a time into separate layers, so that
// the ride can bring each layer in and out while it plays.
import { clamp, db, hz, Rng, TAU } from '../dsp';
import { Svf, type St } from './voices';

export interface Fx { run(l: Float32Array, r: Float32Array, n: number): void }
/** shelves, bells and cuts: [type, Hz, dB or Q...] */
export type Band = ['hp' | 'lp', number, number?] | ['low' | 'high', number, number] | ['bell', number, number, number?];
export class Eq implements Fx {
  private c: number[][] = []; private z: Float64Array;
  constructor(sr: number, bands: Band[]) {
    for (const b of bands) { const w = (TAU * Math.min(sr * 0.47, b[1])) / sr, c = Math.cos(w), s = Math.sin(w); let q: number[]; if (b[0] === 'hp' || b[0] === 'lp') { const al = s / (2 * (b[2] ?? 0.707)), a0 = 1 + al, m = b[0] === 'hp' ? (1 + c) / 2 : (1 - c) / 2; q = [m / a0, (b[0] === 'hp' ? -2 : 2) * m / a0, m / a0, (-2 * c) / a0, (1 - al) / a0]; } else if (b[0] === 'bell') { const A = Math.pow(10, b[2]! / 40), al = s / (2 * (b[3] ?? 0.9)), a0 = 1 + al / A; q = [(1 + al * A) / a0, (-2 * c) / a0, (1 - al * A) / a0, (-2 * c) / a0, (1 - al / A) / a0]; } else { const A = Math.pow(10, b[2]! / 40), al = (s / 2) * Math.SQRT2, k = 2 * Math.sqrt(A) * al, h = b[0] === 'high' ? -1 : 1, a0 = A + 1 + h * (A - 1) * c + k; q = [(A * (A + 1 - h * (A - 1) * c + k)) / a0, (h * 2 * A * (A - 1 - h * (A + 1) * c)) / a0, (A * (A + 1 - h * (A - 1) * c - k)) / a0, (h * -2 * (A - 1 + h * (A + 1) * c)) / a0, (A + 1 + h * (A - 1) * c - k) / a0]; } this.c.push(q); }
    this.z = new Float64Array(this.c.length * 4);
  }
  run(l: Float32Array, r: Float32Array, n: number) { for (let q = 0; q < this.c.length; q++) { const [b0, b1, b2, a1, a2] = this.c[q]; for (let e = 0; e < 2; e++) { const d = e ? r : l; let u = this.z[q * 4 + e * 2], v = this.z[q * 4 + e * 2 + 1]; for (let i = 0; i < n; i++) { const x = d[i], y = b0 * x + u; u = b1 * x - a1 * y + v; v = b2 * x - a2 * y; d[i] = y; } this.z[q * 4 + e * 2] = Math.abs(u) < 1e-15 ? 0 : u; this.z[q * 4 + e * 2 + 1] = Math.abs(v) < 1e-15 ? 0 : v; } } }
}
/** warmth: soft clipping, a little uneven like tape */
export class Warm implements Fx { constructor(private k: number, private odd = 0.08) {} run(l: Float32Array, r: Float32Array, n: number) { const k = this.k, o = this.odd, z = Math.tanh(o), g = 1 / k; for (let i = 0; i < n; i++) { l[i] = (Math.tanh(l[i] * k + o) - z) * g; r[i] = (Math.tanh(r[i] * k + o) - z) * g; } } }
/** three slow delays drifting past each other: width without wobble */
export class Chorus implements Fx {
  private b = [new Float32Array(4096), new Float32Array(4096)]; private w = 0; private p = 0;
  constructor(private sr: number, private rate = 0.6, private depth = 0.0022, private wet = 0.5) {}
  run(l: Float32Array, r: Float32Array, n: number) { const [a, b] = this.b, sr = this.sr; for (let i = 0; i < n; i++) { a[this.w] = l[i]; b[this.w] = r[i]; this.p += this.rate / sr; if (this.p >= 1) this.p -= 1; let x = 0, y = 0; for (let q = 0; q < 2; q++) { const s = Math.sin(TAU * (this.p + q * 0.5)), c = Math.sin(TAU * (this.p + q * 0.5 + 0.27)), d1 = (0.0085 + q * 0.004 + this.depth * s) * sr, d2 = (0.0095 + q * 0.0037 + this.depth * c) * sr; let k = this.w - d1 + 4096, j = k | 0, f = k - j; x += a[j & 4095] * (1 - f) + a[(j + 1) & 4095] * f; k = this.w - d2 + 4096; j = k | 0; f = k - j; y += b[j & 4095] * (1 - f) + b[(j + 1) & 4095] * f; } this.w = (this.w + 1) & 4095; l[i] = l[i] * (1 - this.wet * 0.4) + x * this.wet * 0.6; r[i] = r[i] * (1 - this.wet * 0.4) + y * this.wet * 0.6; } }
}
/** a tape that does not run quite true: the pitch leans, the top goes */
export class Tape implements Fx { private b = [new Float32Array(4096), new Float32Array(4096)]; private w = 0; private t = 0; constructor(private sr: number, private wow = 0.0011, private flutter = 0.00005) {} run(l: Float32Array, r: Float32Array, n: number) { const [a, b] = this.b; for (let i = 0; i < n; i++) { a[this.w] = l[i]; b[this.w] = r[i]; this.t += 1 / this.sr; const d = (0.006 + this.wow * (0.6 * Math.sin(TAU * 0.43 * this.t) + 0.4 * Math.sin(TAU * 0.71 * this.t + 1)) + this.flutter * Math.sin(TAU * 6.3 * this.t)) * this.sr, k = this.w - d + 4096, j = k | 0, f = k - j; l[i] = a[j & 4095] * (1 - f) + a[(j + 1) & 4095] * f; r[i] = b[j & 4095] * (1 - f) + b[(j + 1) & 4095] * f; this.w = (this.w + 1) & 4095; } } }
/** holds the loud parts down so the quiet ones can come up */
export class Comp implements Fx { private e = 0; private ka: number; private kr: number; constructor(sr: number, private thr: number, private ratio: number, a = 0.008, rel = 0.12, private make = 0) { this.ka = 1 - Math.exp(-1 / (a * sr)); this.kr = 1 - Math.exp(-1 / (rel * sr)); } run(l: Float32Array, r: Float32Array, n: number) { const s = 1 - 1 / this.ratio, m = db(this.make); let g = 1; for (let i = 0; i < n; i++) { const x = Math.max(Math.abs(l[i]), Math.abs(r[i])); this.e += (x - this.e) * (x > this.e ? this.ka : this.kr); if ((i & 7) === 0) { const o = 20 * Math.log10(this.e + 1e-6) - this.thr; g = o > 0 ? Math.pow(10, (-o * s) / 20) * m : m; } l[i] *= g; r[i] *= g; } } }
/** a delay in time with the song, thrown from ear to ear, darker every time round */
export class Echo implements Fx {
  private a: Float32Array; private b: Float32Array; private w = 0; private n1: number; private n2: number; private kl: number; private kh: number; private z = new Float64Array(6); private quiet = 1e9;
  constructor(private sr: number, secs: number, private fb: number, lp = 3200, hp = 260, private cross = 1, skew = 1) { const N = 1 << Math.ceil(Math.log2(secs * Math.max(1, skew) * sr + 8)); this.a = new Float32Array(N); this.b = new Float32Array(N); this.n1 = Math.round(secs * sr); this.n2 = Math.round(secs * skew * sr); this.kl = 1 - Math.exp((-TAU * lp * 1.5) / sr); this.kh = 1 - Math.exp((-TAU * hp) / sr); }
  run(l: Float32Array, r: Float32Array, n: number) {
    let top = 0; for (let i = 0; i < n; i += 5) { const a = Math.abs(l[i]) + Math.abs(r[i]); if (a > top) top = a; } if (top > 1e-6) this.quiet = 0; else if ((this.quiet += n) > this.sr * 14) { l.fill(0, 0, n); r.fill(0, 0, n); return; }
    const a = this.a, b = this.b, M = a.length - 1, c = this.cross, d = 1 - c, kl = this.kl, kh = this.kh, fb = this.fb, n1 = this.n1, n2 = this.n2, Z = this.z; let [x1, x2, hx, y1, y2, hy] = Z, w = this.w;
    for (let i = 0; i < n; i++) { x1 += (a[(w - n1) & M] - x1) * kl; x2 += (x1 - x2) * kl; hx += (x2 - hx) * kh; y1 += (b[(w - n2) & M] - y1) * kl; y2 += (y1 - y2) * kl; hy += (y2 - hy) * kh; const x = x2 - hx, y = y2 - hy, m = (l[i] + r[i]) * 0.5; let u = (y * c + x * d) * fb, v = (x * c + y * d) * fb; const uu = u * u, vv = v * v; u = (u * (27 + uu)) / (27 + 9 * uu); v = (v * (27 + vv)) / (27 + 9 * vv); a[w] = m * c + l[i] * d + u; b[w] = r[i] * d + v; w = (w + 1) & M; l[i] = x; r[i] = y; }
    this.w = w; Z[0] = x1; Z[1] = x2; Z[2] = hx; Z[3] = y1; Z[4] = y2; Z[5] = hy; for (let i = 0; i < 6; i++) if (Math.abs(Z[i]) < 1e-15) Z[i] = 0;
  }
}
/** the tape: two heads at different distances, each feeding both. Every time round it is darker, a little bent and a little
 *  squashed. `back`, `dark` and the times may be moved while it runs: that movement is half of what dub is */
export class DubTape implements Fx {
  private a: Float32Array; private b: Float32Array; private w = 0; private t = 0; private Z = new Float64Array(8); private tb: number; private td: number; back: number; dark: number;
  constructor(private sr: number, private left: number, private right: number, back = 0.6, dark = 2000, private thin = 220, private wow = 0.0009, private cross = 0.5) { const N = 1 << Math.ceil(Math.log2((Math.max(left, right) + 0.01) * sr + 8)); this.a = new Float32Array(N); this.b = new Float32Array(N); this.back = this.tb = back; this.dark = this.td = dark; }
  run(l: Float32Array, r: Float32Array, n: number) {
    const { a, b, sr, Z } = this, M = a.length - 1, kh = 1 - Math.exp((-TAU * this.thin) / sr), c = this.cross, d = 1 - c; let [x1, x2, hx, y1, y2, hy] = Z, w = this.w; const B = 64;
    for (let i = 0; i < n; i += B) { const e = Math.min(n, i + B); this.tb += (this.back - this.tb) * 0.004; this.td += (this.dark - this.td) * 0.004; this.t += (e - i) / sr; const t = this.t, m1 = this.wow * (0.65 * Math.sin(TAU * 0.29 * t) + 0.35 * Math.sin(TAU * 0.83 * t + 1)) + 0.00004 * Math.sin(TAU * 5.7 * t), m2 = this.wow * (0.65 * Math.sin(TAU * 0.23 * t + 2) + 0.35 * Math.sin(TAU * 0.71 * t)) + 0.00004 * Math.sin(TAU * 6.1 * t + 1), p1 = (this.left + m1) * sr, p2 = (this.right + m2) * sr, o1 = Z[6] || p1, o2 = Z[7] || p2, s1 = (p1 - o1) / (e - i), s2 = (p2 - o2) / (e - i), kl = 1 - Math.exp((-TAU * this.td * 1.5) / sr), fb = this.tb; let q1 = o1, q2 = o2; Z[6] = p1; Z[7] = p2;
      for (let j = i; j < e; j++) { q1 += s1; q2 += s2; let k = w - q1 + M + 1, u = k | 0, f = k - u; const A = a[u & M] * (1 - f) + a[(u + 1) & M] * f; k = w - q2 + M + 1; u = k | 0; f = k - u; const C = b[u & M] * (1 - f) + b[(u + 1) & M] * f; x1 += (A - x1) * kl; x2 += (x1 - x2) * kl; hx += (x2 - hx) * kh; y1 += (C - y1) * kl; y2 += (y1 - y2) * kl; hy += (y2 - hy) * kh; const x = x2 - hx, y = y2 - hy; let g = (x * d + y * c) * fb * 1.06, h = (y * d + x * c) * fb * 1.06; const gg = g * g, hh = h * h; g = (g * (27 + gg)) / (27 + 9 * gg); h = (h * (27 + hh)) / (27 + 9 * hh); a[w] = l[j] + g; b[w] = r[j] + h; w = (w + 1) & M; l[j] = x; r[j] = y; } }
    this.w = w; [x1, x2, hx, y1, y2, hy].forEach((v, q) => { Z[q] = Math.abs(v) < 1e-15 ? 0 : v; });
  }
}
/** a slow phaser: notches that crawl through a chord */
export class Phase implements Fx {
  private z = new Float64Array(16); private t = 0; constructor(private sr: number, private rate = 0.07, private lo = 280, private hi = 2200, private wet = 0.5, private fb = 0.3) {}
  run(l: Float32Array, r: Float32Array, n: number) { const z = this.z, sr = this.sr; let fl = z[14], fr = z[15]; for (let i = 0; i < n; i += 64) { const e = Math.min(n, i + 64); this.t += (e - i) / sr; const f = (o: number) => { const w = Math.tan((Math.PI * this.lo * Math.pow(this.hi / this.lo, 0.5 + 0.5 * Math.sin(TAU * this.rate * this.t + o))) / sr); return (w - 1) / (w + 1); }, g = f(0), h = f(1.1); for (let j = i; j < e; j++) { let x = l[j] + fl * this.fb, y = r[j] + fr * this.fb; for (let q = 0; q < 6; q++) { let o = g * x + z[q]; z[q] = x - g * o; x = o; o = h * y + z[q + 7]; z[q + 7] = y - h * o; y = o; } fl = x; fr = y; l[j] = l[j] * (1 - this.wet * 0.5) + x * this.wet * 0.5; r[j] = r[j] * (1 - this.wet * 0.5) + y * this.wet * 0.5; } } z[14] = fl; z[15] = fr; for (let q = 0; q < 16; q++) if (Math.abs(z[q]) < 1e-15) z[q] = 0; }
}
/** a room, a plate or a temple: two smears, then eight long lines that listen to each other. It runs at half rate, because
 *  nothing in a tail is bright, and rests when nothing has gone in and the last of it has died. */
export class Verb implements Fx {
  private D: Float32Array; private N: number; private L: Int32Array; private g: Float64Array; private z = new Float64Array(8); private A = new Float32Array(4096); private al: Int32Array; private P = new Float32Array(8192); private pn: number; private kd: number; private hp: number; private w = 0; private h = new Float64Array(9); private t = 0; private quiet = 1e9; private life: number; private m8: number;
  constructor(sr: number, secs: number, size = 1, dark = 5200, pre = 0.012, low = 220) { const s = sr / 2, k = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0671, 0.0797]; this.L = Int32Array.from(k, (x) => Math.round(x * size * s)); this.N = 1 << Math.ceil(Math.log2(0.0797 * size * s + 32)); this.D = new Float32Array(this.N * 8); this.g = Float64Array.from(this.L, (n) => Math.pow(10, (-3 * n) / s / secs)); this.al = Int32Array.from([0.0047, 0.0067, 0.0103, 0.0143], (x) => Math.round(x * s)); this.pn = Math.round(pre * s); this.kd = 1 - Math.exp((-TAU * Math.min(dark, s * 0.4)) / s); this.hp = 1 - Math.exp((-TAU * low) / s); this.life = (secs * 1.3 + 0.3) * sr; this.m8 = s * 0.00035; }
  run(l: Float32Array, r: Float32Array, n: number) {
    let top = 0; for (let i = 0; i < n; i += 5) { const a = Math.abs(l[i]) + Math.abs(r[i]); if (a > top) top = a; } if (top > 1e-6) this.quiet = 0; else if ((this.quiet += n) > this.life + n) { l.fill(0, 0, n); r.fill(0, 0, n); return; }
    const D = this.D, N = this.N, M = N - 1, P = this.P, A = this.A, g = this.g, Z = this.z, L = this.L, H = this.h, kd = this.kd, hp = this.hp, pn = this.pn, [a0, a1, a2, a3] = this.al, l0 = L[0], l1 = L[1], l2 = L[2], l3 = L[3], l4 = L[4], l5 = L[5], l6 = L[6], l7 = L[7], g0 = g[0], g1 = g[1], g2 = g[2], g3 = g[3], g4 = g[4], g5 = g[5], g6 = g[6], g7 = g[7], N2 = N * 2, N3 = N * 3, N4 = N * 4, N5 = N * 5, N6 = N * 6, N7 = N * 7, c = 0.62;
    let z0 = Z[0], z1 = Z[1], z2 = Z[2], z3 = Z[3], z4 = Z[4], z5 = Z[5], z6 = Z[6], z7 = Z[7], w = this.w, hx = H[0], hy = H[1], pl = H[2], pr = H[3], cl = H[4], cr = H[5], odd = H[6], bl = H[7], br = H[8]; this.t += n * 0.0000131; const u0 = this.m8 * (1.2 + Math.sin(this.t)), u1 = this.m8 * (1.2 + Math.sin(this.t * 1.55 + 1)); const m0 = Math.floor(u0), f0 = u0 - m0, m1 = Math.floor(u1), f1 = u1 - m1;
    for (let i = 0; i < n; i++) {
      if (!odd) { hx = l[i]; hy = r[i]; odd = 1; l[i] = (pl + cl) * 0.5; r[i] = (pr + cr) * 0.5; continue; } odd = 0;
      let x = (hx + l[i]) * 0.5, y = (hy + r[i]) * 0.5; bl += (x - bl) * hp; br += (y - br) * hp; x -= bl; y -= br; const pi = w & 4095; P[pi] = x; P[4096 + pi] = y; const pj = (w - pn) & 4095; x = P[pj]; y = P[4096 + pj];
      const k = w & 511; let j = (w - a0) & 511, d = A[j], v = x + d * c; A[k] = v; x = d - v * c; d = A[512 + j]; v = y - d * c; A[512 + k] = v; y = d + v * c; j = (w - a1) & 511; d = A[1024 + j]; v = x + d * c; A[1024 + k] = v; x = d - v * c; d = A[1536 + j]; v = y - d * c; A[1536 + k] = v; y = d + v * c; j = (w - a2) & 511; d = A[2048 + j]; v = x + d * c; A[2048 + k] = v; x = d - v * c; d = A[2560 + j]; v = y - d * c; A[2560 + k] = v; y = d + v * c; j = (w - a3) & 511; d = A[3072 + j]; v = x + d * c; A[3072 + k] = v; x = d - v * c; d = A[3584 + j]; v = y - d * c; A[3584 + k] = v; y = d + v * c;
      j = w - l0 + m0; z0 += (D[j & M] * (1 - f0) + D[(j + 1) & M] * f0 - z0) * kd; j = w - l1 + m1; z1 += (D[N + (j & M)] * (1 - f1) + D[N + ((j + 1) & M)] * f1 - z1) * kd; z2 += (D[N2 + ((w - l2) & M)] - z2) * kd; z3 += (D[N3 + ((w - l3) & M)] - z3) * kd; z4 += (D[N4 + ((w - l4) & M)] - z4) * kd; z5 += (D[N5 + ((w - l5) & M)] - z5) * kd; z6 += (D[N6 + ((w - l6) & M)] - z6) * kd; z7 += (D[N7 + ((w - l7) & M)] - z7) * kd;
      const e0 = z0 * g0, e1 = z1 * g1, e2 = z2 * g2, e3 = z3 * g3, e4 = z4 * g4, e5 = z5 * g5, e6 = z6 * g6, e7 = z7 * g7, s = (e0 + e1 + e2 + e3 + e4 + e5 + e6 + e7) * 0.25, q = w & M; x *= 0.35; y *= 0.35; D[q] = e0 - s + x; D[N + q] = e1 - s + y; D[N2 + q] = e2 - s - x; D[N3 + q] = e3 - s - y; D[N4 + q] = e4 - s + x; D[N5 + q] = e5 - s + y; D[N6 + q] = e6 - s - x; D[N7 + q] = e7 - s - y;
      pl = cl; pr = cr; cl = (e0 + e2 - e4 + e6) * 0.9; cr = (e1 - e3 + e5 + e7) * 0.9; l[i] = pl; r[i] = pr; w = (w + 1) & 0x3fffffff;
    }
    const f = (v: number) => (Math.abs(v) < 1e-15 ? 0 : v); Z[0] = f(z0); Z[1] = f(z1); Z[2] = f(z2); Z[3] = f(z3); Z[4] = f(z4); Z[5] = f(z5); Z[6] = f(z6); Z[7] = f(z7); this.w = w; H[0] = hx; H[1] = hy; H[2] = pl; H[3] = pr; H[4] = cl; H[5] = cr; H[6] = odd; H[7] = f(bl); H[8] = f(br);
  }
}

/** the seven layers of every song. The heart is the kick's own soft double pulse: it is what stays when the kick goes */
export const LAYERS = ['kick', 'heart', 'sub', 'tops', 'perc', 'stab', 'air'] as const;
export type Layer = (typeof LAYERS)[number];
/** what was written, for the checks: beats from the start of the song */
export interface Ink { layer: Layer; at: number; len: number; m: number; who: string }

export interface TrackOptions { gain?: number; pan?: number; /** seconds a note may ring past the bar it starts in */ tail?: number; fx?: Fx[]; verb?: number; echo?: number; /** how far the kick pushes it down 0..1 */ pump?: number; /** the filter over the whole track, Hz */ tone?: number }
export class Track {
  l: Float32Array; r: Float32Array; gain: number; tone: number; verb: number; echo: number; private g: number; private vg = -1; private eg = -1; private f: number; private fl: Svf; private fr: Svf; fx: Fx[]; pump: number; private pl: number; private pr: number; used = 0;
  constructor(readonly st: Studio, readonly name: string, readonly layer: Layer, o: TrackOptions) { const n = Math.ceil((st.barLen + (o.tail ?? 3)) * st.sr) + 64; this.l = new Float32Array(n); this.r = new Float32Array(n); this.gain = this.g = o.gain ?? 1; this.tone = this.f = o.tone ?? 20000; this.verb = o.verb ?? 0; this.echo = o.echo ?? 0; this.fx = o.fx ?? []; this.pump = o.pump ?? 0; this.fl = new Svf(st.sr, this.tone, 0.7); this.fr = new Svf(st.sr, this.tone, 0.7); const a = ((o.pan ?? 0) + 1) * (Math.PI / 4); this.pl = Math.cos(a) * 1.4142; this.pr = Math.sin(a) * 1.4142; }
  /** a sound at a beat of this bar */
  hit(beat: number, s: St | Float32Array, g = 1, pan = 0) { const mono = s instanceof Float32Array, a = mono ? s : s[0], b = mono ? s : s[1], at = Math.max(0, Math.round(beat * this.st.beat * this.st.sr)), n = Math.min(a.length, this.l.length - at); if (n <= 0) return; const gl = g * (pan > 0 ? 1 - pan : 1), gr = g * (pan < 0 ? 1 + pan : 1), L = this.l, R = this.r; if (n < a.length) { const z = Math.min(n, 2000); for (let i = 0; i < n; i++) { const k = i > n - z ? (n - i) / z : 1; L[at + i] += a[i] * gl * k; R[at + i] += b[i] * gr * k; } } else for (let i = 0; i < n; i++) { L[at + i] += a[i] * gl; R[at + i] += b[i] * gr; } this.used = Math.max(this.used, at + n); }
  /** pours one bar into the layer and its room */
  pour(n: number, out: St, room: St, back: St, duck: Float32Array) {
    if (n > this.l.length) { const l = new Float32Array(n), r = new Float32Array(n); l.set(this.l); r.set(this.r); this.l = l; this.r = r; }
    if (!this.used && !this.fx.length) { this.g = this.gain; this.f = this.tone; return; } const l = this.l.slice(0, n), r = this.r.slice(0, n); for (const f of this.fx) f.run(l, r, n);
    if (this.tone < 19000 || this.f < 19000) { const k = Math.pow(this.tone / this.f, 64 / Math.min(n, this.st.sr * 1.2)); for (let i = 0; i < n; i += 64) { this.f = k > 1 ? Math.min(this.tone, this.f * k) : Math.max(this.tone, this.f * k); this.fl.set(this.f, 0.75); this.fr.set(this.f, 0.75); const e = Math.min(n, i + 64); for (let j = i; j < e; j++) { l[j] = this.fl.lp(l[j]); r[j] = this.fr.lp(r[j]); } } }
    if (this.vg < 0) { this.vg = this.verb; this.eg = this.echo; } const N = Math.min(n, Math.round(this.st.sr * 0.25)), dg = (this.gain - this.g) / N, dv = (this.verb - this.vg) / N, de = (this.echo - this.eg) / N, p = this.pump, [ol, or] = out; let g = this.g, v = this.vg, e = this.eg;
    for (let i = 0; i < n; i++) { if (i < N) { g += dg; v += dv; e += de; } const k = g * (1 - p * duck[i]), x = l[i] * k * this.pl, y = r[i] * k * this.pr; ol[i] += x; or[i] += y; if (v) { room[0][i] += x * v; room[1][i] += y * v; } if (e) { back[0][i] += x * e; back[1][i] += y * e; } } this.g = this.gain; this.vg = this.verb; this.eg = this.echo;
    this.l.copyWithin(0, n); this.r.copyWithin(0, n); this.l.fill(0, this.l.length - n); this.r.fill(0, this.r.length - n); this.used = Math.max(0, this.used - n);
  }
}

/** a layer's echo and its reverb, and how far the kick pushes both down */
export interface Room { verb?: Verb; echo?: Fx; pump?: number; /** echo into the reverb */ spill?: number }
export interface Song {
  id: string; /** shown in the ride */ title: { thai: string; roman: string; en: string }; style: string; bpm: number; beats?: number; /** home, as a midi note, for the heart to beat on */ home: number; /** loudness trim so that every song is as loud as the next */ trim: number;
  /** seconds everything takes to come back up after a kick */ breathe?: number;
  /** [name, bars]: how the song is built */ form: [string, number][];
  /** sets up the desk and gives back the player of one bar */
  play: (st: Studio) => (bar: number, at: { name: string; /** bar in this section */ i: number; n: number; /** which section */ q: number; last: boolean }) => void;
  /** rooms and echoes of each layer; a layer without one is dry */
  rooms?: (sr: number, beat: number) => Partial<Record<Layer, Room>>;
}
const KEEP = 44e6 / 4;
export class Studio {
  readonly beat: number; readonly barLen: number; readonly bars: number; readonly tracks: Track[] = []; ink: Ink[] = []; bar = 0; /** the kind of street the rider is on, for the song that plays itself by the road */ scene = 0; private frame = 0; private cue: (bar: number, at: { name: string; i: number; n: number; q: number; last: boolean }) => void; rooms: Partial<Record<Layer, Room>> = {}; readonly bpm: number; private kicks: number[] = []; private duckE = 0; private lean = 0; private keep = new Map<string, St>(); private held = 0; r = new Rng(1);
  /** `mute`: write the notes down, make no sound (for the checks) */
  constructor(readonly sr: number, readonly song: Song, readonly mute = false, bpm = song.bpm) {
    this.bpm = bpm; this.beat = 60 / bpm; this.barLen = this.beat * (song.beats ?? 4); this.bars = song.form.reduce((a, [, n]) => a + n, 0); if (!mute) this.rooms = song.rooms?.(sr, this.beat) ?? {}; this.cue = song.play(this);
  }
  track(name: string, layer: Layer, o: TrackOptions = {}) { const t = new Track(this, name, layer, this.mute ? { ...o, tail: 0, fx: [] } : o); this.tracks.push(t); return t; }
  /** makes a sound once and keeps it while there is room */
  once(key: string, make: () => St | Float32Array): St { if (this.mute) return [NIL, NIL]; let s = this.keep.get(key); if (s) { this.keep.delete(key); this.keep.set(key, s); return s; } const m = make(); s = m instanceof Float32Array ? [m, m] : m; this.keep.set(key, s); this.held += s[0].length * (s[0] === s[1] ? 1 : 2); for (const [k, v] of this.keep) { if (this.held < KEEP || k === key) break; this.keep.delete(k); this.held -= v[0].length * (v[0] === v[1] ? 1 : 2); } return s; }
  /** the kick was hit here: everything with a pump leans away from it */
  push(beat: number) { this.kicks.push(Math.round(beat * this.beat * this.sr)); }
  write(layer: Layer, who: string, beat: number, len: number, m: number) { this.ink.push({ layer, who, at: this.bar * (this.song.beats ?? 4) + beat, len, m }); }
  where(bar: number) { let b = bar; for (let q = 0; q < this.song.form.length; q++) { const [name, n] = this.song.form[q]; if (b < n) return { name, i: b, n, q, last: b === n - 1 }; b -= n; } return null; }
  get done() { return this.bar >= this.bars; }
  /** the next bar, layer by layer. The last bar of a song rings on for `tail` seconds */
  next(tail = 0): { layers: Record<Layer, St>; n: number } | null {
    const at = this.where(this.bar); if (!at) return null; const sr = this.sr, a = Math.round(this.bar * this.barLen * sr), n = Math.round((this.bar + 1) * this.barLen * sr) - a + (this.bar === this.bars - 1 ? Math.round(tail * sr) : 0); this.r = new Rng(this.bar * 131 + 17); this.cue(this.bar, at); this.bar++;
    if (this.mute) return { layers: {} as Record<Layer, St>, n }; const duck = new Float32Array(n), rel = 1 / ((this.song.breathe ?? 0.17) * sr); let e = this.duckE, k = 0; this.kicks.sort((x, y) => x - y); for (let i = 0; i < n; i++) { if (k < this.kicks.length && this.kicks[k] <= i) { e = Math.min(1.0, e + 1); k++; } e -= e * rel; duck[i] = e * e * (3 - 2 * e); } this.duckE = e; this.kicks = this.kicks.slice(k).map((x) => x - n);
    // the push takes 3 ms to arrive, so that it never clicks
    const s = 1 / (0.003 * sr); let q = this.lean; for (let i = 0; i < n; i++) { q += (duck[i] - q) * Math.min(1, s * 3); duck[i] = q; } this.lean = q; // carried over the bar line, or every bar would begin with a step
    const out = {} as Record<Layer, St>; for (const layer of LAYERS) { const o: St = [new Float32Array(n), new Float32Array(n)], v: St = [new Float32Array(n), new Float32Array(n)], b: St = [new Float32Array(n), new Float32Array(n)], room = this.rooms[layer], sp = room?.spill ?? 0.35, rp = room?.pump ?? 0; for (const t of this.tracks) if (t.layer === layer) t.pour(n, o, v, b, duck); if (room?.echo) { room.echo.run(b[0], b[1], n); for (let i = 0; i < n; i++) { const k = 1 - rp * duck[i]; o[0][i] += b[0][i] * k; o[1][i] += b[1][i] * k; if (room.verb) { v[0][i] += b[0][i] * sp; v[1][i] += b[1][i] * sp; } } } if (room?.verb) { room.verb.run(v[0], v[1], n); for (let i = 0; i < n; i++) { const k = 1 - rp * duck[i]; o[0][i] += v[0][i] * k; o[1][i] += v[1][i] * k; } } const T = db(this.song.trim); for (let i = 0; i < n; i++) { o[0][i] *= T; o[1][i] *= T; } out[layer] = o; }
    this.frame += n; return { layers: out, n };
  }
}
const NIL = new Float32Array(1);

// ---------------------------------------------------------------- writing things down
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'Ab4' to 68 */
export const midi = (s: string) => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); if (!m) throw new Error(`note ${s}`); return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
export const chord = (s: string) => s.trim().split(/\s+/).map(midi);
export interface Step { at: number; len: number; m: number; v: number; tie: boolean; from?: number }
/** A tune: 'F4 1 C5 2 r .5 ~Db5 .5 | ...': note, then its length in beats. ~ slides on from the note before, ^ comes up into it, ! leans on it, , is soft. */
export function tune(s: string): Step[] {
  const o: Step[] = []; let at = 0, v = 0, m = 0, rest = true, tie = false, from: number | undefined; for (const w of s.replace(/\|/g, ' ').trim().split(/\s+/)) { if (/^[\d.]+$/.test(w)) { const len = +w; if (!rest) o.push({ at, len, m, v, tie, from }); at += len; continue; } tie = false; from = undefined; v = 0.8; let x = w; for (;;) { if (x[0] === '~') tie = true; else if (x[0] === '^') from = -2; else if (x[0] === '!') v = 1; else if (x[0] === ',') v = 0.6; else break; x = x.slice(1); } rest = x === 'r'; if (!rest) m = midi(x); }
  return o;
}
/** a tune in seconds, for the instruments that sing whole phrases; `over` keeps notes touching */
export const phrase = (st: Studio, steps: Step[], over = 0.92, up = 0) => steps.map((q, i) => ({ t: q.at * st.beat, d: q.len * st.beat * (steps[i + 1]?.tie ? 1 : over), m: q.m + up, v: q.v, tie: q.tie, from: q.from }));
/** pulls the off-beats late: 0.5 straight, 0.66 triplets. `unit` is the short note that swings, in beats */
export const swing = (beat: number, amount: number, unit = 0.25) => { const pair = unit * 2, k = Math.floor(beat / pair), u = beat / pair - k; return (k + (u < 0.5 ? u * 2 * amount : amount + (u - 0.5) * 2 * (1 - amount))) * pair; };
export { clamp, db, hz };
