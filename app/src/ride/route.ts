// The night's route. Everything in the city is placed in road space (x across, y up, z along the road, metres) and bent
// onto this line when it is drawn, so the road can climb, dive and turn while the rules stay simple.

export const STEP = 5;
/** points handed to the GPU: 96 x 5 m = the 400 m you can see */
export const PATH_N = 96;

export type ZoneId = 'street' | 'skytrain' | 'tunnel' | 'market' | 'bridge' | 'neon';
export interface Zone { id: ZoneId; from: number; to: number; half: number; face: number; lamps: number; wet: number; haze: [number, number, number] }

export const FORK = 668;
export const FINISH = 1880;
export const END = 2360;
export const ZONES: Zone[] = [
  { id: 'street', from: -60, to: 330, half: 7, face: 11, lamps: 1, wet: 0.42, haze: [0.0105, 0.0100, 0.0100] },
  { id: 'skytrain', from: 330, to: 640, half: 8.6, face: 13.4, lamps: 0.6, wet: 0.4, haze: [0.0085, 0.0105, 0.0125] },
  { id: 'tunnel', from: 640, to: 860, half: 7.6, face: 8.4, lamps: 0, wet: 0.7, haze: [0.0180, 0.0100, 0.0045] },
  { id: 'market', from: 860, to: 1120, half: 3.9, face: 6, lamps: 0, wet: 0.6, haze: [0.0170, 0.0105, 0.0060] },
  { id: 'bridge', from: 1120, to: 1540, half: 7.4, face: 60, lamps: 0.8, wet: 0.6, haze: [0.0070, 0.0082, 0.0105] },
  { id: 'neon', from: 1540, to: END, half: 7, face: 10.4, lamps: 0.35, wet: 1, haze: [0.0200, 0.0060, 0.0052] },
];
export const zoneAt = (z: number) => ZONES.find((k) => z < k.to) ?? ZONES[ZONES.length - 1];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (a: number, b: number, v: number, soft = 40) => smooth(a, a + soft, v) * (1 - smooth(b - soft, b, v));

/** how hard the road turns, 1/m, right positive */
function bend(z: number, way: number) {
  return 0.0052 * Math.sin((z - 30) / 58) * bump(20, 330, z, 60) - 0.0035 * bump(360, 560, z, 60)
    + way * 0.0125 * bump(FORK + 34, 850, z, 40)
    + 0.017 * Math.sin((z - 880) / 31) * bump(880, 1110, z, 30)
    - 0.0032 * bump(1180, 1480, z, 80) + 0.0075 * Math.sin((z - 1560) / 52) * bump(1560, FINISH + 60, z, 50);
}
export function heightAt(z: number) {
  return -5.6 * bump(618, 880, z, 62) + 15.5 * bump(1130, 1560, z, 170) + 0.5 * Math.sin(z / 47) * bump(0, 600, z, 60);
}

export class Route {
  private n = Math.ceil((END + 600) / STEP);
  private px = new Float64Array(this.n); private pz = new Float64Array(this.n); private py = new Float64Array(this.n);
  half = new Float64Array(this.n); face = new Float64Array(this.n); lamp = new Float64Array(this.n); wet = new Float64Array(this.n);
  haze: [number, number, number][] = [];
  static Z0 = -100;
  /** -1 left, 1 right: which mouth of the underpass you took */
  way = 1;
  constructor() { this.lay(1); }
  lay(way: number) {
    this.way = way;
    let x = 0, z = 0, a = 0;
    for (let i = 0; i < this.n; i++) {
      const s = Route.Z0 + i * STEP, k = zoneAt(s), nx = zoneAt(s + 22), t = k === nx ? 0 : smooth(k.to - 22, k.to, s);
      this.px[i] = x; this.pz[i] = z; this.py[i] = heightAt(s);
      const m = (p: number, q: number) => p + (q - p) * t;
      this.half[i] = m(k.half, nx.half); this.face[i] = m(k.face, nx.face); this.lamp[i] = m(k.lamps, nx.lamps); this.wet[i] = m(k.wet, nx.wet);
      this.haze[i] = [0, 1, 2].map((c) => m(k.haze[c], nx.haze[c])) as [number, number, number];
      a += bend(s + STEP / 2, way) * STEP; x += Math.sin(a) * STEP; z += Math.cos(a) * STEP;
    }
  }
  private index(z: number) { return Math.max(1, Math.min(this.n - 3, (z - Route.Z0) / STEP - 0.5)); }
  /** same curve as the shader: a quadratic spline through the points */
  at(z: number) {
    const u = this.index(z), i = Math.floor(u), f = u - i, w0 = 0.5 * (1 - f) ** 2, w1 = 0.5 + f - f * f, w2 = 0.5 * f * f;
    const g = (p: Float64Array) => p[i] * w0 + p[i + 1] * w1 + p[i + 2] * w2, d = (p: Float64Array) => (p[i + 1] - p[i]) * (1 - f) + (p[i + 2] - p[i + 1]) * f;
    const tx = d(this.px), ty = d(this.py), tz = d(this.pz), l = Math.hypot(tx, tz);
    return { x: g(this.px), y: g(this.py), z: g(this.pz), yaw: Math.atan2(tx, tz), pitch: Math.atan2(ty, l) };
  }
  value(p: Float64Array, z: number) { const u = Math.max(0, Math.min(this.n - 2, (z - Route.Z0) / STEP)), i = Math.floor(u); return p[i] + (p[i + 1] - p[i]) * (u - i); }
  hazeAt(z: number) { const u = Math.max(0, Math.min(this.n - 2, (z - Route.Z0) / STEP)), i = Math.floor(u), f = u - i; return this.haze[i].map((v, c) => v + (this.haze[i + 1][c] - v) * f); }
  /** world point of a road-space point */
  world(x: number, y: number, z: number) { const p = this.at(z); return { x: p.x + Math.cos(p.yaw) * x, y: p.y + y, z: p.z - Math.sin(p.yaw) * x }; }
  /** the slice around `z` for the GPU, relative to `o` */
  fill(z: number, o: { x: number; y: number; z: number }, path: Float32Array, aux: Float32Array) {
    const i0 = Math.max(0, Math.min(this.n - PATH_N, Math.floor((z - 45 - Route.Z0) / STEP)));
    for (let k = 0; k < PATH_N; k++) {
      const i = i0 + k; path.set([this.px[i] - o.x, this.py[i] - o.y, this.pz[i] - o.z, 0], k * 4);
      aux.set([this.half[i], this.face[i], this.lamp[i], this.wet[i]], k * 4);
    }
    return Route.Z0 + i0 * STEP;
  }
}
