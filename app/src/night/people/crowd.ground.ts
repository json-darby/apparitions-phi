// Where a person can stand. Each side of each street is a strip of pavement cut into 20 cm squares; every square knows
// how far it is to the nearest solid thing (wall, counter, stool, stall, pole, parked bike), and whether you can get on
// from there without turning back. Strips join at the corners, so somebody can walk round one into the next street.
import type { City } from '../city';
import { OPEN, type Street, type World } from '../world';

export const CELL = 0.2, KERB = 0.16, /** a body's radius with a little room round it */ ROOM = 0.24;
/** a thing you cannot walk through, on one strip: z along, u out from the kerb. A box, or (seg) a line with a thickness */
export interface Solid { z0: number; z1: number; u0: number; u1: number; r: number; seg: boolean }
/** how one strip carries on into another: turn the road space by `turn`, about the junction */
export interface Link { to: Strip; /** which end of it you come in at */ end: 0 | 1; corner: boolean; turn: number; cs: number; sn: number; zf: number; zt: number }
export interface Strip {
  id: number; st: Street; si: number; side: -1 | 1; half: number; /** kerb to wall */ wide: number; lo: number; hi: number; z0: number; z1: number; /** wall on this side is the sea or the river */ wet: boolean; main: [boolean, boolean]; cut: [number, number];
  nz: number; nu: number; clear: Uint8Array; flow: Uint8Array; /** places nobody can squeeze past */ bars: number[]; /** ways round them by the edge of the road: step off at a, back on at b (a < b) */ round: { a: number; b: number }[]; solids: Solid[]; links: [Link | null, Link | null]; /** the gap in the wall where the side street comes in, z from .. to, at each end */ gate: [number, number, number, number];
}
/** cos and sin of a quarter turn */
const C4 = [1, 0, -1, 0], S4 = [0, 1, 0, -1], { min, max, floor, abs, sqrt } = Math;

export class Ground {
  strips: Strip[] = []; /** as built, by index */ streets: Street[] = []; /** the turn of each end of each street: road space to the junction's own axes */ private q: Int8Array; nodeOf: Int16Array; /** the middle of the road that something stands in: skytrain columns */ mid: number[][] = [];
  private byZ: Float64Array;
  constructor(readonly world: World, city: City) {
    this.streets = world.streets.filter((s) => s.dir > 0); const n = this.streets.length; this.q = new Int8Array(n * 2); this.nodeOf = new Int16Array(n * 2); this.byZ = Float64Array.from(this.streets, (s) => s.z0);
    this.streets.forEach((st, si) => {
      this.q[si * 2] = st.da; this.q[si * 2 + 1] = (st.db + 2) % 4; this.nodeOf[si * 2] = world.nodes.indexOf(st.a); this.nodeOf[si * 2 + 1] = world.nodes.indexOf(st.b); this.mid.push([]);
      const [A, B] = world.cuts(st), id = st.zone.id, deep = id === 'tunnel', open = OPEN(id), face = deep || open ? 11 : st.face;
      for (const side of [-1, 1] as const) { const ca = side < 0 ? A.left : A.right, cb = side < 0 ? B.left : B.right, wet = st.water === side; this.strips.push({ id: this.strips.length, st, si, side, half: st.half, wide: face - st.half - (wet ? 0.49 : 0), z0: st.z0, z1: st.z0 + st.L, lo: st.z0 + ca, hi: st.z0 + st.L - cb, wet, main: [st.from.main, st.to.main], cut: [ca, cb], nz: 0, nu: 0, clear: NONE, flow: NONE, bars: [], round: [], solids: [], links: [null, null], gate: [0, 0, 0, 0] }); }
    });
    for (const s of this.strips) for (const e of [0, 1] as const) this.join(s, e);
    this.solids(city);
  }
  /** the street (as built) whose stretch of road space this is */
  find(z: number) { let a = 0, b = this.byZ.length; while (b - a > 1) { const m = (a + b) >> 1; if (this.byZ[m] - 35 <= z) a = m; else b = m; } return a; }
  strip(si: number, side: number) { return this.strips[si * 2 + (side > 0 ? 1 : 0)]; }

  private join(s: Strip, e: 0 | 1) {
    const { st } = s, n = e ? st.b : st.a, a = e ? st.db : st.da, out = (e ? -s.side : s.side) as -1 | 1, main = a % 2 === n.main, beside = n.arms[(a + (out > 0 ? 1 : 3)) % 4], on = main && !beside ? n.arms[(a + 2) % 4] : beside; if (!on) return;
    const f = on.base, si = this.streets.indexOf(f), end = (on.dir > 0 ? 0 : 1) as 0 | 1, to = this.strip(si, end ? out : -out), t = (this.q[s.si * 2 + e] - this.q[si * 2 + end] + 4) % 4; if (to.wide < 1) return;
    s.links[e] = { to, end, corner: !!beside, turn: t === 3 ? -Math.PI / 2 : t * Math.PI / 2, cs: C4[t], sn: S4[t], zf: e ? s.z1 : s.z0, zt: end ? to.z1 : to.z0 };
    if (main && beside) { const a0 = to.half, a1 = to.half + to.wide; s.gate[e * 2] = e ? s.z1 - a1 : s.z0 + a0; s.gate[e * 2 + 1] = e ? s.z1 - a0 : s.z0 + a1; if (e) s.hi = Math.max(s.hi, s.z1 - a0); else s.lo = min(s.lo, s.z0 + a0); /* a narrow street opposite a wide one: the pavement runs on to its mouth */ }
    if (!main) { const a1 = to.half + to.wide; if (e) s.hi = Math.max(s.hi, s.z1 - a1); else s.lo = min(s.lo, s.z0 + a1); }
  }

  // ---- what stands in the way ----
  private solids(city: City) {
    const add = (s: Strip | undefined, z: number, x: number, along: number, out: number, ha: number, ho: number, r: number) => { if (!s) return; const Z = z - s.side * along, u = abs(x) - out - s.half; s.solids.push({ z0: Z - ha, z1: Z + ha, u0: u - ho, u1: u + ho, r, seg: false }); };
    const each = (name: string, f: (s: Strip, z: number, x: number, k: number) => void) => { for (const t of city.things[name] ?? []) { const si = this.find(t.a[0]), s = this.strip(si, t.a[1]); f(s, t.a[0], t.a[2], t.c[1]); } };
    for (const k of [4, 9]) each(`house${k}`, (s, z, x, sc) => { if (!this.front(s, x)) return; add(s, z, x, -0.4 * sc, 0.735, 1.45 * sc, 0.315, 0); for (let q = 0; q < 4; q++) add(s, z, x, (-1.5 + q * 0.72) * sc, 1.42, 0, 0, 0.17); });
    each('house10', (s, z, x, sc) => { if (!this.front(s, x)) return; add(s, z, x, 1.86 * sc, 0.36, 0.2, 0.08, 0.08); add(s, z, x, -1.98 * sc, 0.14, 0.02, 0, 0.1); }); // the board with the price, the pump
    for (const k of [3, 11]) each(`house${k}`, (s, z, x, sc) => { if (this.front(s, x)) add(s, z, x, 1.575 * sc, 1.05, 0.03, 0.3, 0.02); });
    each('stall0', (s, z, x) => { add(s, z, x, 0, 0, 1.1, 0.45, 0); for (const q of [-0.8, 0.8]) add(s, z, x, q, 0.5, 0, 0, 0.3); }); each('stall1', (s, z, x) => add(s, z, x, 0, 0.13, 1.4, 0.67, 0));
    each('stall2', (s, z, x) => { for (let q = 0; q < 4; q++) add(s, z, x, -0.9 + (q % 2) * 1.5, -0.3 + floor(q / 2) * 0.7, 0, 0, 0.17); add(s, z, x, -0.15, 0.05, 0, 0, 0.5); });
    each('plants', (s, z, x) => add(s, z, x, 0, 0.15, 1, 0.1, 0.26)); /* a pair of pots each side of a shop door, and the way in between them */ each('pots', (s, z, x) => { for (const q of [-1.735, 1.71]) add(s, z, x, q, 0.05, 0.185, 0.05, 0.24); }); each('shrine', (s, z, x) => add(s, z, x, 0, 0, 0.65, 0.65, 0)); each('lamp', (s, z, x) => add(s, z, x, 0, 0, 0, 0, 0.11)); each('pole', (s, z, x) => add(s, z, x, 0, 0, 0, 0, 0.19)); each('palm', (s, z, x) => { if (x < s.half + s.wide + 0.6) add(s, z, x, 0, 0, 0, 0, 0.23); });
    each('wall', (s, z, x) => { if (x < s.half + s.wide) add(s, z, x, 0, -0.1, 2.5, 0.2, 0); }); each('rail', (s, z, x) => add(s, z, x, 0, 0, 5, 0.18, 0));
    for (const [name, x, r] of [['archMarket', 5.4, 0.1], ['archMilk', 5.4, 0.1], ['archHeat', 7.4, 0.1], ['ember', 8.6, 0.07], ['gate', 8.4, 0.8]] as const) for (const t of city.things[name] ?? []) for (const side of [-1, 1]) { const s = this.strip(this.find(t.a[0]), side); add(s, t.a[0], x, 0, 0, name.startsWith('arch') ? 0.28 : 0, 0, r); }
    for (const t of city.things.pier ?? []) this.mid[this.find(t.a[0])].push(t.a[0]);
    for (const q of this.world.over) { const o = q.under.at(q.s), c = Math.cos(o.yaw), n = Math.sin(o.yaw), si = this.streets.indexOf(q.under); for (const d of [-26, 26]) { const p = q.by.at(q.at + d), X = p.x - o.x, Z = p.z - o.z, x = X * c - Z * n, z = q.under.z0 + q.s + X * n + Z * c; if (abs(x) < q.under.face + 1.6) add(this.strip(si, x), z, x, 0, 0, 0, 0, 1.5); } }
    for (const b of city.parked) { const s = this.strip(this.find(b.z), b.x), a = Math.sin(b.yaw) * 0.66 * s.side, c = Math.cos(b.yaw) * 0.66, u = abs(b.x) - s.half; s.solids.push({ z0: b.z - c, u0: u - a, z1: b.z + c, u1: u + a, r: 0.34, seg: true }); }
  }
  /** is this house on the front line (not across the canal, nor a roof beside the expressway)? */
  front(s: Strip, x: number) { return abs(x - s.half - s.wide) < 0.7; }
  /** distance from a spot to the nearest solid on the strip, metres, worked out in full */
  dist(s: Strip, z: number, u: number, skip?: Solid) { let d = s.wide - u; for (const o of s.solids) { if (o === skip) continue; const q = gap(o, z, u); if (q < d) d = q; } return d; }

  /** cut the strip into squares. Done once, when somebody first comes near */
  build(s: Strip) {
    if (s.nz) return s; const { st, lo, hi, wide } = s, nz = s.nz = max(1, Math.ceil((hi - lo) / CELL)), nu = s.nu = max(1, floor(wide / CELL + 0.5)), clear = s.clear = new Uint8Array(nz * nu), flow = s.flow = new Uint8Array(nz * nu), id = st.zone.id, end = id === 'tunnel' ? 37 : OPEN(id) ? 46 : 1e9;
    for (let j = 0; j < nz; j++) { const z = lo + (j + 0.5) * CELL, dead = min(z - s.z0, s.z1 - z) > end, gate = (z > s.gate[0] + 0.1 && z < s.gate[1] - 0.1) || (z > s.gate[2] + 0.1 && z < s.gate[3] - 0.1); for (let i = 0; i < nu; i++) clear[j * nu + i] = dead ? 0 : gate ? 250 : min(250, max(0, (wide - (i + 0.5) * CELL) * 100)); }
    for (const o of s.solids) { const reach = 1 + o.r, j0 = max(0, floor((min(o.z0, o.z1) - reach - lo) / CELL)), j1 = min(nz - 1, floor((max(o.z0, o.z1) + reach - lo) / CELL)); const i0 = max(0, floor((min(o.u0, o.u1) - reach) / CELL)), i1 = min(nu - 1, floor((max(o.u0, o.u1) + reach) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = gap(o, lo + (j + 0.5) * CELL, (i + 0.5) * CELL) * 100, k = j * nu + i; if (d < clear[k]) clear[k] = max(0, d); } }
    const free = ROOM * 100 + 9; /* a way through needs a bit more: nobody squeezes sideways if they need not */ for (const way of [1, 2]) { let any = false; for (let q = 0; q < nz; q++) { const j = way === 1 ? nz - 1 - q : q, b = j * nu, p = way === 1 ? b + nu : b - nu; let good = 0, open = 0;
      for (let i = 0; i < nu; i++) if (clear[b + i] >= free) { open++; if (!any || flow[p + i] & way || (i > 0 && flow[p + i - 1] & way) || (i < nu - 1 && flow[p + i + 1] & way)) { flow[b + i] |= way; good++; } }
      for (let i = 1; i < nu; i++) if (clear[b + i] >= free && !(flow[b + i] & way) && flow[b + i - 1] & way) flow[b + i] |= way; for (let i = nu - 2; i >= 0; i--) if (clear[b + i] >= free && !(flow[b + i] & way) && flow[b + i + 1] & way) flow[b + i] |= way;
      if (open && !good) for (let i = 0; i < nu; i++) if (clear[b + i] >= free) flow[b + i] |= way; if (any && !good && way === 1 && min(j * CELL + lo - s.z0, s.z1 - j * CELL - lo) < end) s.bars.push(lo + (j + 0.5) * CELL); any = open > 0; } }
    s.bars.sort((a, b) => a - b); const kerb = (z: number, way: number) => { const j = floor((z - lo) / CELL); if (j < 2 || j >= nz - 2) return false; for (let q = -2; q < 3; q++) if (clear[(j + q) * nu + 1] < 30) return false; return (flow[j * nu + 1] & way) > 0; };
    for (let k = 0; k < s.bars.length;) { const p = s.bars[k]; let q = p; while (k < s.bars.length && s.bars[k] - q < 3) q = s.bars[k++]; let a = p - CELL, b = q + CELL; while (a > p - 7 && !kerb(a, 2)) a -= CELL; while (b < q + 7 && !kerb(b, 1)) b += CELL; if (a <= p - 7 || b >= q + 7) continue; const last = s.round[s.round.length - 1]; if (last && a < last.b + 0.8) last.b = b; else s.round.push({ a, b }); }
    for (let k = s.round.length - 1; k >= 0; k--) if (s.round[k].b - s.round[k].a > 13) s.round.splice(k, 1); return s;
  }

  // ---- asking about a spot, in the road space of a strip ----
  /** metres of room round a spot; 0 inside something, -1 on the road. Follows the pavement round a corner */
  room(s: Strip, x: number, z: number): number {
    const u = x * s.side - s.half; if (z >= s.lo && z < s.hi && u < s.wide) { if (u < 0) return -1; const j = floor((z - s.lo) / CELL), i = min(s.nu - 1, floor(u / CELL)); return s.clear[j * s.nu + i] / 100; }
    const e = z < (s.z0 + s.z1) / 2 ? 0 : 1, l = s.links[e]; if (!l || (u < 0 && s.main[e])) return u < 0 ? -1 : 0; if (z >= s.lo && z < s.hi && !(l.corner && s.main[e] && z > s.gate[e * 2] && z < s.gate[e * 2 + 1])) return 0;
    const t = l.to, X = l.cs * x + l.sn * (z - l.zf), Z = -l.sn * x + l.cs * (z - l.zf) + l.zt, U = X * t.side - t.half; if (Z < t.lo || Z >= t.hi || U >= t.wide || !t.nz) return 0; if (U < 0) return -1; return t.clear[floor((Z - t.lo) / CELL) * t.nu + min(t.nu - 1, floor(U / CELL))] / 100;
  }
  /** can you carry on this way (1 up, -1 down) from here without turning back? */
  on(s: Strip, x: number, z: number, way: number) { if (z < s.lo || z >= s.hi) return true; const u = x * s.side - s.half; if (u < 0 || u >= s.wide) return true; return (s.flow[floor((z - s.lo) / CELL) * s.nu + min(s.nu - 1, floor(u / CELL))] & (way > 0 ? 1 : 2)) > 0; }
  /** the height of the ground, as it is drawn */
  height(st: Street, x: number, z: number) {
    const a = abs(x) - st.half; if (a <= 0) return 0; const e0 = z - st.z0, e1 = st.L - e0, near = e0 < e1, E = near ? st.from : st.to, e = near ? e0 : e1, s = x < 0 ? E.l : E.r, cut = E.main ? s[0] : s[1] || E.face;
    if (cut < 0.5) return KERB; if (!E.main && e < cut + 0.6) return KERB; const t = min(1, max(0, (e - cut - 0.1) / 1.6)); return KERB * t * t * (3 - 2 * t);
  }
  /** a spot in the junction's own axes, written to N: x, z, and the quarter turn that gets there */
  toNode(si: number, e: 0 | 1, x: number, z: number, o: Float64Array) { const q = this.q[si * 2 + e], st = this.streets[si], d = z - (e ? st.z0 + st.L : st.z0); o[0] = C4[q] * x + S4[q] * d; o[1] = -S4[q] * x + C4[q] * d; o[2] = q; }
}
const NONE = new Uint8Array(0);
/** distance from a spot to a solid; less than 0 inside it */
export function gap(o: Solid, z: number, u: number) {
  if (o.seg) { const dz = o.z1 - o.z0, du = o.u1 - o.u0, t = min(1, max(0, ((z - o.z0) * dz + (u - o.u0) * du) / (dz * dz + du * du || 1))); const a = z - o.z0 - dz * t, b = u - o.u0 - du * t; return sqrt(a * a + b * b) - o.r; }
  const dz = max(o.z0 - z, z - o.z1), du = max(o.u0 - u, u - o.u1); return (dz > 0 && du > 0 ? sqrt(dz * dz + du * du) : max(dz, du)) - o.r;
}
export { C4, S4 };
