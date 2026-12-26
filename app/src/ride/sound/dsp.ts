// Small signal tools for making the ride's sounds by hand. Pure arithmetic on Float32Arrays: no Web Audio, so it runs in tests.

export const TAU = Math.PI * 2;
export const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const db = (d: number) => Math.pow(10, d / 20);

/** seeded, so every device makes the same city */
export class Rng {
  private s: number;
  constructor(seed = 1) { this.s = (Math.floor(seed) * 48271 + 104729) | 0 || 1; for (let i = 0; i < 4; i++) this.next(); }
  next() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x; return (x >>> 0) * 2.3283064365e-10; }
  /** -1..1 */
  bi() { let x = this.s; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.s = x; return x * 4.656612873e-10; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  pick<T>(a: readonly T[]) { return a[Math.min(a.length - 1, Math.floor(this.next() * a.length))]; }
}

/** a biquad you can steer while it runs */
export class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0; private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(readonly type: 'lp' | 'hp' | 'bp', f: number, q: number, readonly sr: number) { this.set(f, q); }
  set(f: number, q: number) {
    const w = TAU * Math.min(0.48, f / this.sr), c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (this.type === 'lp') { this.b1 = (1 - c) / a0; this.b0 = this.b2 = this.b1 / 2; } else if (this.type === 'hp') { this.b1 = -(1 + c) / a0; this.b0 = this.b2 = -this.b1 / 2; } else { this.b0 = al / a0; this.b1 = 0; this.b2 = -this.b0; }
    this.a1 = (-2 * c) / a0; this.a2 = (1 - al) / a0; return this;
  }
  run(x: number) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}

export const secs = (s: number, sr: number) => new Float32Array(Math.round(s * sr));
/** filters in place */
export function filt(d: Float32Array, sr: number, type: 'lp' | 'hp' | 'bp', f: number, q = 0.707) { const b = new Biquad(type, f, q, sr); for (let i = 0; i < d.length; i++) d[i] = b.run(d[i]); return d; }
export function white(n: number, r: Rng) { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r.bi(); return d; }

/** slow random motion through random points, smooth, that comes back to where it started: 0..1 */
export function drift(n: number, points: number, r: Rng) {
  const p = Array.from({ length: points }, () => r.next()), d = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = (i / n) * points, k = Math.floor(u), f = u - k, s = f * f * (3 - 2 * f), a = p[k % points], b = p[(k + 1) % points]; d[i] = a + (b - a) * s; }
  return d;
}
/** folds the tail back over the start so that a loop has no seam: give it n + x samples, get n */
export function seam(d: Float32Array, x: number) {
  const n = d.length - x, o = d.slice(0, n);
  for (let i = 0; i < x; i++) { const u = i / x; o[i] = d[i] * Math.sin((u * Math.PI) / 2) + d[n + i] * Math.cos((u * Math.PI) / 2); }
  return o;
}
export function rms(d: Float32Array) { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); }
export function peak(d: Float32Array) { let p = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > p) p = a; } return p; }
/** to a level by energy; peaks past the top are rounded off, not cut */
export function level(d: Float32Array, target: number, top = 0.95) { const k = target / (rms(d) || 1); for (let i = 0; i < d.length; i++) { const x = d[i] * k; d[i] = Math.abs(x) < top * 0.6 ? x : Math.sign(x) * top * (0.6 + 0.4 * Math.tanh((Math.abs(x) / top - 0.6) / 0.4)); } return d; }
export function topTo(d: Float32Array, top: number) { const k = top / (peak(d) || 1); for (let i = 0; i < d.length; i++) d[i] *= k; return d; }
/** adds b into a at a sample, wrapping round if it runs past the end (for loops) */
export function mix(a: Float32Array, b: Float32Array, at: number, g = 1, wrap = false) {
  const n = a.length; at = Math.round(at); for (let i = 0; i < b.length; i++) { let k = at + i; if (k >= n) { if (!wrap) break; k %= n; } if (k >= 0) a[k] += b[i] * g; }
  return a;
}
/** fades the ends so nothing starts or stops with a click */
export function ends(d: Float32Array, sr: number, a = 0.002, z = 0.01) {
  const n = Math.min(d.length, Math.max(1, Math.round(a * sr))), m = Math.min(d.length, Math.max(1, Math.round(z * sr)));
  for (let i = 0; i < n; i++) d[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / n); for (let i = 0; i < m; i++) d[d.length - 1 - i] *= i / m; return d;
}
/** struck metal, glass or wood: partials that die at their own speeds */
export function modal(sr: number, len: number, f: number, parts: readonly (readonly [ratio: number, gain: number, seconds: number])[], attack = 0.0008) {
  const d = secs(len, sr);
  for (const [ra, g, T] of parts) {
    const f0 = f * ra; if (f0 > sr * 0.45) continue; const k = Math.exp(-6.9 / (T * sr)), n = Math.min(d.length, Math.ceil(T * 1.35 * sr)), w = (TAU * f0) / sr, c = 2 * Math.cos(w); let e = g, y1 = 0, y2 = -Math.sin(w);
    for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; d[i] += y2 * e; e *= k; } // a recursive sine: cheap
  }
  return ends(d, sr, attack, 0.01);
}
/** a plucked string (Karplus–Strong), softened by `dull` 0..1 */
export function pluck(sr: number, len: number, f: number, dull: number, r: Rng, ring = 0.996) {
  const N = sr / f - 0.5, n = Math.floor(N), fr = N - n, d = secs(len, sr), buf = new Float32Array(n + 1); let lp = 0, dc = 0; for (let i = 0; i <= n; i++) { lp += (r.bi() - lp) * (1 - dull * 0.9); buf[i] = lp; dc += lp; } for (let i = 0; i <= n; i++) buf[i] -= dc / (n + 1);
  let k = 0, last = 0; for (let i = 0; i < d.length; i++) { const x = buf[k], k2 = k + 1 > n ? 0 : k + 1, y = x + fr * (buf[k2] - x), z = (y + last) * 0.5 * ring; last = y; buf[k] = z; k = k2; d[i] = y; }
  return ends(d, sr, 0.0005, 0.02);
}
/** the correction that keeps a saw or a square from hissing with false tones */
export function blep(ph: number, dt: number) { if (ph < dt) { const t = ph / dt; return t + t - t * t - 1; } if (ph > 1 - dt) { const t = (ph - 1) / dt; return t * t + t + t + 1; } return 0; }
/** a saw at f (Hz), added into d from a sample for n samples, through an envelope 0..1 of progress */
export function saw(d: Float32Array, sr: number, at: number, n: number, f: number, g: number, env: (u: number, s: number) => number, ph = 0) {
  const dt = f / sr; at = Math.round(at); for (let i = 0; i < n; i++) { const e = env(i / n, i / sr); d[(at + i) % d.length] += (ph * 2 - 1 - blep(ph, dt)) * g * e; ph += dt; if (ph >= 1) ph -= 1; }
}
/** any wave through a simple rise and fall */
export function tone(sr: number, len: number, att: number, rel: number, osc: (t: number) => number) {
  const d = secs(len, sr); for (let i = 0; i < d.length; i++) { const t = i / sr, e = clamp(Math.min(t / att, (len - t) / rel), 0, 1); d[i] = osc(t) * e * e * (3 - 2 * e); } return d;
}
