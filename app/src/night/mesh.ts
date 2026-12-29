// The shapes the city is made of: a list of corners with a material, and a few ways of adding to it.
export const M = { wall: 0, window: 1, shop: 2, shutter: 3, sign: 4, awning: 5, metal: 6, neon: 7, ac: 8, leaf: 9, screen: 10, glass: 11, kerb: 12, gold: 13, tiles: 14, cloth: 15, fruit: 16, concrete: 17, train: 18, wood: 19, strip: 20, lantern: 21, person: 22, /** a flat's window with its room behind it: which window it is, and in tenths how it is made */ pane: 25, louvre: 26, breeze: 27, tin: 28, paint: 29, ornament: 30, scales: 31, plank: 32, /** paint, plastic or canvas of any colour, that does not stir in the wind: rnd is the hue, and what is past 1 how deep */ dyed: 33 };
export const F = 14; // floats a corner: place, facing, uv + size, material + variation, which ones have it, how dark or lit the corner is

export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export type V = [number, number, number];

/** along the pavement, up, and out towards the road */
export class Mesh {
  v: number[] = []; i: number[] = []; /** which buildings have this piece, see only() */ slot = 0; /** 0 to 1 in shadow, below 0 lit by a lamp close by */ dark = 0; /** the same for each corner of the next quads */ darks: number[] | null = null;
  quad(a: V, b: V, c: V, d: V, mat: number, rnd = 0, w?: number, h?: number) {
    const u: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t: V = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n: V = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; const l = Math.hypot(...n); if (l < 1e-9) { const g: V = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], e: V = [b[0] - c[0], b[1] - c[1], b[2] - c[2]]; n = [g[1] * e[2] - g[2] * e[1], g[2] * e[0] - g[0] * e[2], g[0] * e[1] - g[1] * e[0]]; const k = Math.hypot(...n); n = k < 1e-9 ? [0, 1, 0] : [n[0] / k, n[1] / k, n[2] / k]; } else n = [n[0] / l, n[1] / l, n[2] / l];
    const W = w ?? Math.hypot(...u), H = h ?? Math.hypot(...t), k = this.v.length / F;
    ([[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]] as [V, number, number][]).forEach(([p, x, y], j) => this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], x, y, W, H, mat, rnd, this.slot, this.darks ? this.darks[j] : this.dark));
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    return this;
  }
  /** pieces that only some buildings have: each building throws one ten-sided die for every group, and has the piece when it falls between lo and hi. Group 99 is not thrown: it is the kind the building was given */
  only(group: number, lo: number, hi: number, make: () => void) { const was = this.slot; this.slot = group * 100 + lo * 10 + hi; make(); this.slot = was; return this; }
  shade(d: number | number[], make: () => void) { const was = this.dark, s = this.darks; if (typeof d === 'number') { this.dark = d; this.darks = null; } else this.darks = d; make(); this.dark = was; this.darks = s; return this; }
  /** box from corner to corner; faces: front, back, ends, top, bottom */
  box(a0: number, h0: number, d0: number, a1: number, h1: number, d1: number, mat: number, rnd = 0, faces = 'fetb', front = mat, frnd = rnd) {
    if (faces.includes('f')) this.quad([a0, h0, d1], [a1, h0, d1], [a1, h1, d1], [a0, h1, d1], front, frnd);
    if (faces.includes('k')) this.quad([a1, h0, d0], [a0, h0, d0], [a0, h1, d0], [a1, h1, d0], mat, rnd);
    if (faces.includes('e')) { this.quad([a0, h0, d0], [a0, h0, d1], [a0, h1, d1], [a0, h1, d0], mat, rnd); this.quad([a1, h0, d1], [a1, h0, d0], [a1, h1, d0], [a1, h1, d1], mat, rnd); }
    if (faces.includes('t')) this.quad([a0, h1, d1], [a1, h1, d1], [a1, h1, d0], [a0, h1, d0], mat, rnd);
    if (faces.includes('b')) this.quad([a0, h0, d0], [a1, h0, d0], [a1, h0, d1], [a0, h0, d1], mat, rnd);
    return this;
  }
  tube(a: V, b: V, r: number, mat: number, rnd = 0, n = 5, r2 = r) {
    const ax: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], up: V = Math.abs(ax[1]) > Math.abs(ax[0]) + Math.abs(ax[2]) ? [1, 0, 0] : [0, 1, 0];
    let s: V = [ax[1] * up[2] - ax[2] * up[1], ax[2] * up[0] - ax[0] * up[2], ax[0] * up[1] - ax[1] * up[0]]; const sl = Math.hypot(...s); s = [s[0] / sl, s[1] / sl, s[2] / sl];
    let t: V = [ax[1] * s[2] - ax[2] * s[1], ax[2] * s[0] - ax[0] * s[2], ax[0] * s[1] - ax[1] * s[0]]; const tl = Math.hypot(...t); t = [t[0] / tl, t[1] / tl, t[2] / tl];
    const at = (p: V, k: number, q: number): V => { const g = (k / n) * Math.PI * 2, c = Math.cos(g) * q, e = Math.sin(g) * q; return [p[0] + s[0] * c + t[0] * e, p[1] + s[1] * c + t[1] * e, p[2] + s[2] * c + t[2] * e]; };
    for (let k = 0; k < n; k++) this.quad(at(a, k, r), at(a, k + 1, r), at(b, k + 1, r2), at(b, k, r2), mat, rnd);
    return this;
  }
  /** a turned shape: [radius, height] up the profile */
  lathe(cx: number, cz: number, prof: [number, number][], n: number, mat: number, rnd = 0) {
    for (let j = 0; j + 1 < prof.length; j++) for (let k = 0; k < n; k++) {
      const g = (q: number) => (q / n) * Math.PI * 2, p = (q: number, [r, h]: [number, number]): V => [cx + Math.cos(g(q)) * r, h, cz - Math.sin(g(q)) * r];
      this.quad(p(k, prof[j]), p(k + 1, prof[j]), p(k + 1, prof[j + 1]), p(k, prof[j + 1]), mat, rnd);
    }
    return this;
  }
}
export function plant(m: Mesh, x: number, y: number, z: number, s: number, r: () => number) {
  m.lathe(x, z, [[s * 0.22, y], [s * 0.3, y + s * 0.45], [0, y + s * 0.45]], 6, M.concrete);
  for (let k = 0; k < 7; k++) { const g = r() * 6.28, l = s * (0.7 + r() * 0.7), w = s * 0.13, c = Math.cos(g), e = Math.sin(g), h = y + s * 0.4; m.quad([x - e * w, h, z + c * w], [x + e * w, h, z - c * w], [x + c * l * 0.75 + e * w * 0.3, h + l * 0.95, z + e * l * 0.75], [x + c * l * 0.75 - e * w * 0.3, h + l * 0.95, z + e * l * 0.75], M.leaf); }
}
