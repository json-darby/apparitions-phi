// The city you can roam: a Pattaya side (beach road, bar street, market lane) and a Bangkok side (riverside temple,
// skytrain avenue, Chinatown), joined by the golden bridge and the tunnel. Streets are drawn in road space (x across,
// y up, z along, metres); every street owns its own stretch of z, so one city holds them all. A street ridden the other
// way is the same road space with the rider turned round.

/** points handed to the GPU: 96, about 5 m apart */
export const PATH_N = 96;

export type ZoneId = 'street' | 'skytrain' | 'tunnel' | 'market' | 'bridge' | 'neon' | 'beach' | 'river' | 'express' | 'hill' | 'soi' | 'canal' | 'milk' | 'heat';
/** how the shaders draw it: the expressway is an open deck like the bridge, the hill has the sea below it like the beach, a soi is a lane like the market, a canal is a small river */
export const KIND: Record<ZoneId, number> = { street: 0, skytrain: 1, tunnel: 2, market: 3, bridge: 4, neon: 5, beach: 6, river: 7, express: 4, hill: 6, soi: 3, canal: 7, milk: 3, heat: 5 };
/** a deck in the air with nothing beside it; a lane too narrow for lanes */
export const OPEN = (id: ZoneId) => id === 'bridge' || id === 'express', LANE = (id: ZoneId) => id === 'market' || id === 'soi' || id === 'milk', SEA = (id: ZoneId) => id === 'beach' || id === 'hill';
type V3 = [number, number, number];
export interface Zone { id: ZoneId; half: number; face: number; lamps: number; wet: number; haze: V3; /** how fast the map thinks you can ride it, m/s */ pace: number }
export const ZONE: Record<ZoneId, Zone> = {
  street: { id: 'street', half: 7, face: 11, lamps: 1, wet: 0.42, haze: [0.0105, 0.01, 0.01], pace: 12 },
  skytrain: { id: 'skytrain', half: 8.6, face: 13.4, lamps: 0.6, wet: 0.4, haze: [0.0085, 0.0105, 0.0125], pace: 11 },
  tunnel: { id: 'tunnel', half: 7.6, face: 8.4, lamps: 0, wet: 0.7, haze: [0.018, 0.01, 0.0045], pace: 14 },
  market: { id: 'market', half: 4.4, face: 6.6, lamps: 0, wet: 0.6, haze: [0.017, 0.0105, 0.006], pace: 8.5 },
  bridge: { id: 'bridge', half: 7.4, face: 60, lamps: 0.8, wet: 0.6, haze: [0.007, 0.0082, 0.0105], pace: 14.5 },
  neon: { id: 'neon', half: 7, face: 10.4, lamps: 0.35, wet: 0.95, haze: [0.02, 0.006, 0.0052], pace: 9.5 },
  beach: { id: 'beach', half: 7, face: 11, lamps: 0.9, wet: 0.4, haze: [0.008, 0.0095, 0.012], pace: 13 },
  river: { id: 'river', half: 7, face: 11, lamps: 0.85, wet: 0.5, haze: [0.012, 0.0095, 0.007], pace: 12 },
  express: { id: 'express', half: 7.4, face: 60, lamps: 0.75, wet: 0.5, haze: [0.0062, 0.0078, 0.0112], pace: 17 },
  hill: { id: 'hill', half: 6.4, face: 10.4, lamps: 0.6, wet: 0.35, haze: [0.0062, 0.0088, 0.0125], pace: 11 },
  soi: { id: 'soi', half: 4.4, face: 6.4, lamps: 0.42, wet: 0.7, haze: [0.0075, 0.0092, 0.0098], pace: 8.5 },
  /** the city's own two: Soi Milk, all white and pink tubes, and Soi Honey ('heat' in the code), gold from end to end */
  milk: { id: 'milk', half: 4.4, face: 6.8, lamps: 0, wet: 0.9, haze: [0.0165, 0.0115, 0.0165], pace: 7.5 },
  heat: { id: 'heat', half: 6.2, face: 9.6, lamps: 0, wet: 0.95, haze: [0.019, 0.0085, 0.0034], pace: 8.5 },
  canal: { id: 'canal', half: 5.4, face: 8.2, lamps: 0.4, wet: 0.6, haze: [0.0088, 0.0096, 0.0082], pace: 9.5 },
};

/** arms of a junction, clockwise from north */
export type Arm = 0 | 1 | 2 | 3;
const DIR: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // x east, z north
export const N = 0 as Arm, E = 1 as Arm, S = 2 as Arm, W = 3 as Arm;

export interface Node { id: string; x: number; z: number; arms: (Street | null)[]; /** the axis whose road runs through: 0 north-south, 1 east-west */ main: 0 | 1 }
export interface End { node: Node; /** half width of the road that crosses here, and how far out its buildings start */ cross: number; face: number; /** the same for the street on each side alone, [half, face]: 0 when there is none */ l: [number, number]; r: [number, number]; main: boolean; /** is there a street off to the -x side, to the +x side of this street's own road space */ left: boolean; right: boolean }

export const NODES: [string, number, number][] = [
  // the Pattaya side, west to east
  ['bayNorth', 2, 398], ['pier', 0, 190], ['bay', 6, -6], ['northSoi', 176, 640], ['north', 172, 412], ['laneNorth', 186, 182], ['laneSouth', 172, 0], ['soiSouth', 180, -238],
  ['bridgeWest', 352, 404], ['hotel', 334, 164], ['tunnelWest', 350, -14], ['southMid', 356, -246], ['southBeach', 160, -470], ['southEnd', 378, -480],
  // the Bangkok side
  ['bridgeEast', 820, 414], ['temple', 834, 206], ['tunnelEast', 818, 40], ['northAve', 1000, 646], ['avenueNorth', 1002, 404], ['avenue', 982, 186], ['avenueSouth', 996, -8], ['southAve', 988, -262],
  ['chinaNorth', 1196, 416], ['chinatown', 1178, 206], ['chinaSouth', 1190, -2], ['eastMid', 1398, 196],
];
/** from, its arm, to, its arm, what kind of street, which side the water is on */
const EDGES: [string, Arm, string, Arm, ZoneId, number?][] = [
  // the sea front, from the hill round to the north end
  ['soiSouth', S, 'southBeach', N, 'beach', 1], ['southBeach', E, 'southEnd', W, 'market'], ['southEnd', N, 'southMid', S, 'street'], ['southBeach', S, 'southEnd', S, 'beach', 1],
  ['bay', S, 'soiSouth', W, 'hill', 1], ['bay', N, 'pier', S, 'beach', -1], ['pier', N, 'bayNorth', S, 'beach', -1], ['bayNorth', N, 'northSoi', W, 'beach', -1],
  ['bay', E, 'laneSouth', W, 'milk'], ['pier', E, 'laneNorth', W, 'heat'], ['bayNorth', E, 'north', W, 'soi'],
  ['laneSouth', N, 'laneNorth', S, 'market'], ['laneNorth', N, 'north', S, 'street'], ['north', N, 'northSoi', S, 'street'], ['soiSouth', N, 'laneSouth', S, 'soi'],
  ['laneSouth', E, 'tunnelWest', W, 'street'], ['laneNorth', E, 'hotel', W, 'neon'], ['north', E, 'bridgeWest', W, 'street'], ['northSoi', E, 'bridgeWest', N, 'street'], ['soiSouth', E, 'southMid', W, 'street'],
  ['tunnelWest', N, 'hotel', S, 'street'], ['hotel', N, 'bridgeWest', S, 'street'], ['southMid', N, 'tunnelWest', S, 'street'],
  // three ways over the river, one of them under it
  ['bridgeWest', E, 'bridgeEast', W, 'bridge'], ['tunnelWest', E, 'tunnelEast', W, 'tunnel'], ['southMid', E, 'avenueSouth', W, 'express'],
  ['tunnelEast', N, 'temple', S, 'river', -1], ['temple', N, 'bridgeEast', S, 'river', -1], ['tunnelEast', S, 'southAve', W, 'street'], ['bridgeEast', N, 'northAve', W, 'soi'],
  ['temple', E, 'avenue', W, 'canal', -1], ['bridgeEast', E, 'avenueNorth', W, 'street'],
  // under the skytrain, the whole length of the avenue
  ['southAve', N, 'avenueSouth', S, 'skytrain'], ['avenueSouth', N, 'avenue', S, 'skytrain'], ['avenue', N, 'avenueNorth', S, 'skytrain'], ['avenueNorth', N, 'northAve', S, 'skytrain'],
  // Chinatown and the lanes behind it
  ['avenue', E, 'chinatown', W, 'neon'], ['chinaSouth', N, 'chinatown', S, 'neon'], ['chinatown', N, 'chinaNorth', S, 'neon'], ['chinatown', E, 'eastMid', W, 'market'],
  ['avenueSouth', E, 'chinaSouth', W, 'street'], ['avenueNorth', E, 'chinaNorth', W, 'street'], ['southAve', E, 'chinaSouth', S, 'street'], ['northAve', E, 'chinaNorth', N, 'street'], ['chinaSouth', E, 'eastMid', S, 'soi'], ['eastMid', N, 'chinaNorth', E, 'street'],
];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (a: number, b: number, v: number, soft: number) => smooth(a, a + soft, v) * (1 - smooth(b - soft, b, v));
/** straight run at each end, so a junction is a true cross */
const STUB = 25;
/** where the tunnel's roof starts and ends, from either end */
export const TUBE = 118;

/** height of a street above its junctions, s metres from its start */
export function rise(id: ZoneId, s: number, L: number) {
  if (id === 'bridge') return 15.5 * bump(26, L - 26, s, L * 0.4);
  if (id === 'express') return 12.5 * bump(24, L - 24, s, 150);
  if (id === 'hill') return 15 * bump(30, L - 30, s, L * 0.4);
  if (id === 'tunnel') return -5.8 * bump(40, L - 40, s, 78);
  return 0;
}

/** one street, ridden one way. `x` is to the rider's right, `s` metres from where they came in */
export class Street {
  rev!: Street; index = 0; /** where it sits in road space, and whether the rider goes up (1) or down (-1) it */ z0 = 0; dir: 1 | -1 = 1; from!: End; to!: End;
  readonly zone: Zone; readonly n: number; /** metres between points */ readonly step: number; readonly px: Float64Array; readonly py: Float64Array; readonly pz: Float64Array;
  readonly a: Node; readonly da: Arm; readonly b: Node; readonly db: Arm; readonly L: number; /** the side the sea is on: -1 left, 1 right */ readonly water: number;
  constructor(a: Node, da: Arm, b: Node, db: Arm, zone: ZoneId, L: number, water: number, pts: [Float64Array, Float64Array, Float64Array]) {
    this.a = a; this.da = da; this.b = b; this.db = db; this.L = L; this.water = water; this.zone = ZONE[zone]; this.n = pts[0].length; this.step = L / (this.n - 1); [this.px, this.py, this.pz] = pts;
  }
  get half() { return this.zone.half; } get face() { return this.zone.face; }
  /** the street as it was built, and where a spot on it is in road space */
  get base(): Street { return this.dir > 0 ? this : this.rev; }
  z(s: number) { return this.dir > 0 ? this.z0 + s : this.z0 + this.L - s; }
  /** a point of the spline; past the ends the road runs on dead straight */
  pt(i: number, o: V3) {
    const n = this.n - 1; if (i >= 0 && i <= n) { o[0] = this.px[i]; o[1] = this.py[i]; o[2] = this.pz[i]; return o; }
    const e = i < 0 ? 0 : n, d = i < 0 ? DIR[this.da] : DIR[(this.db + 2) % 4], k = (i < 0 ? i : i - n) * this.step; o[0] = this.px[e] + d[0] * k; o[1] = this.py[e]; o[2] = this.pz[e] + d[1] * k; return o;
  }
  private q: [V3, V3, V3] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  /** same curve as the shader: a quadratic spline through the points. s in metres from the start of the street */
  at(s: number) {
    const u = s / this.step - 0.5, i = Math.floor(u), f = u - i, w0 = 0.5 * (1 - f) ** 2, w1 = 0.5 + f - f * f, w2 = 0.5 * f * f, [A, B, C] = this.q; this.pt(i, A); this.pt(i + 1, B); this.pt(i + 2, C);
    const g = (k: number) => A[k] * w0 + B[k] * w1 + C[k] * w2, d = (k: number) => (B[k] - A[k]) * (1 - f) + (C[k] - B[k]) * f, tx = d(0), ty = d(1), tz = d(2);
    return { x: g(0), y: g(1), z: g(2), yaw: Math.atan2(tx, tz), pitch: Math.atan2(ty, Math.hypot(tx, tz)) };
  }
  /** world point of a spot on the street */
  world(x: number, y: number, s: number) { const p = this.at(s); return { x: p.x + Math.cos(p.yaw) * x, y: p.y + y, z: p.z - Math.sin(p.yaw) * x, yaw: p.yaw, pitch: p.pitch }; }
  /** a world point as this street sees it, going by the straight run at whichever end is nearer */
  locate(p: { x: number; z: number }): { x: number; s: number } {
    const near = (n: Node, d: [number, number]) => { const dx = p.x - n.x, dz = p.z - n.z; return { x: dx * d[1] - dz * d[0], s: dx * d[0] + dz * d[1] }; }, v = DIR[(this.db + 2) % 4];
    if (Math.hypot(p.x - this.a.x, p.z - this.a.z) <= Math.hypot(p.x - this.b.x, p.z - this.b.z)) return near(this.a, DIR[this.da]); const q = near(this.b, v); return { x: q.x, s: this.L + q.s };
  }
  /** how sharply it bends here, 1/m, right positive */
  bend(s: number) { let d = this.at(s + 4).yaw - this.at(s - 4).yaw; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d / 8; }
}

/** a street's line: straight stubs, a smooth curve between, cut into steps of about 5 m that fit it exactly */
function lay(a: Node, da: Arm, b: Node, db: Arm, zone: ZoneId): { L: number; pts: [Float64Array, Float64Array, Float64Array] } {
  const u = DIR[da], v = DIR[db], P0 = [a.x + u[0] * STUB, a.z + u[1] * STUB], P1 = [b.x + v[0] * STUB, b.z + v[1] * STUB], c = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), H = c * (da % 2 === db % 2 ? 0.42 : 0.52), M = 600, o: [number, number][] = [[a.x, a.z]];
  for (let i = 0; i <= M; i++) { const t = i / M, k = 1 - t, g = (e: 0 | 1) => k * k * k * P0[e] + 3 * k * k * t * (P0[e] + u[e] * H) + 3 * k * t * t * (P1[e] + v[e] * H) + t * t * t * P1[e]; o.push([g(0), g(1)]); } o.push([b.x, b.z]);
  let L = 0; for (let i = 1; i < o.length; i++) L += Math.hypot(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1]);
  const n = Math.round(L / 5) + 1, step = L / (n - 1), px = new Float64Array(n), py = new Float64Array(n), pz = new Float64Array(n); let s = 0, j = 1;
  for (let i = 0; i < n; i++) { const want = i * step; let d = Math.hypot(o[j][0] - o[j - 1][0], o[j][1] - o[j - 1][1]); while (j < o.length - 1 && s + d < want) { s += d; j++; d = Math.hypot(o[j][0] - o[j - 1][0], o[j][1] - o[j - 1][1]); } const f = Math.min(1, (want - s) / d); px[i] = o[j - 1][0] + (o[j][0] - o[j - 1][0]) * f; pz[i] = o[j - 1][1] + (o[j][1] - o[j - 1][1]) * f; py[i] = rise(zone, want, L); }
  return { L, pts: [px, py, pz] };
}

/** what is left out of a street where it meets a junction, as distances from the junction's middle: the road, and the pavement on the -x and +x side */
export interface Cut { road: number; left: number; right: number }

export class World {
  nodes: Node[] = NODES.map(([id, x, z]) => ({ id, x, z, arms: [null, null, null, null], main: 0 }));
  /** every street in both directions; as built are even, the other way is the next odd one */
  streets: Street[] = [];
  /** length of road space used */
  length = 0;
  constructor() {
    const by = Object.fromEntries(this.nodes.map((n) => [n.id, n])); let z = 110;
    for (const [a, da, b, db, zone, water] of EDGES) {
      const A = by[a], B = by[b], { L, pts } = lay(A, da, B, db, zone), f = new Street(A, da, B, db, zone, L, water ?? 0, pts), r = new Street(B, db, A, da, zone, L, -(water ?? 0), pts.map((p) => Float64Array.from(p).reverse()) as [Float64Array, Float64Array, Float64Array]);
      f.rev = r; r.rev = f; r.dir = -1; f.z0 = r.z0 = z; z += L + 80; A.arms[da] = f; B.arms[db] = r; for (const s of [f, r]) { s.index = this.streets.length; this.streets.push(s); }
    }
    this.length = z;
    // the road that runs through a junction: the pair that match best, then the wider pair
    for (const n of this.nodes) { const k = [0, 1].map((m) => { const p = n.arms[m], q = n.arms[m + 2]; return p && q ? Math.abs(p.half - q.half) * 10 - p.half : 1e9; }); n.main = k[0] <= k[1] ? 0 : 1; }
    for (const s of this.streets) { s.from = this.end(s.a, s.da, false); s.to = this.end(s.b, s.db, true); }
    this.cross();
  }
  /** where the expressway passes over a street: `s` on the street below, `by` on the one above, both as built */
  over: { under: Street; s: number; by: Street; at: number }[] = [];
  private cross() {
    const f = this.streets.filter((s) => s.dir > 0); for (const by of f) if (by.zone.id === 'express') for (const under of f) { if (under === by || under.a === by.a || under.a === by.b || under.b === by.a || under.b === by.b) continue; let m = 9, s = 0, at = 0; for (let i = 60; i < by.L - 60; i += 2) { const p = by.at(i); if (p.y < 6) continue; for (let j = 30; j < under.L - 30; j += 2) { const q = under.at(j), d = Math.hypot(p.x - q.x, p.z - q.z); if (d < m) { m = d; s = j; at = i; } } } if (m < 3) this.over.push({ under, s, by, at }); }
  }
  /** what a street meets at a node, seen by someone riding it. `arriving`: the node is ahead */
  private end(n: Node, arm: Arm, arriving: boolean): End {
    const l = n.arms[(arm + (arriving ? 1 : 3)) % 4], r = n.arms[(arm + (arriving ? 3 : 1)) % 4], out = (s: Street | null) => (!s ? 0 : OPEN(s.zone.id) || s.zone.id === 'tunnel' ? 11 : s.face);
    const edge = (s: Street | null) => (s && OPEN(s.zone.id) ? s.half + 1.2 : out(s)); // a deck has only a narrow edge to walk on
    return { node: n, cross: Math.max(l?.half ?? 0, r?.half ?? 0), face: Math.max(out(l), out(r)), l: [l?.half ?? 0, edge(l)], r: [r?.half ?? 0, edge(r)], main: arm % 2 === n.main, left: !!l, right: !!r };
  }
  /** both ends of a street as built: where its road and pavements stop */
  cuts(s: Street): [Cut, Cut] {
    const f = s.base, one = (e: End): Cut => (e.main ? { road: 0, left: e.l[0], right: e.r[0] } : { road: e.cross, left: e.l[1] || e.face, right: e.r[1] || e.face }); // each side by its own neighbour: by the wider of the two there was a gap in the ground beside the narrow one
    return [one(f.from), one(f.to)];
  }
  /** the street you come out on */
  next(s: Street, way: Way): Street | null { return s.b.arms[(s.db + (way === 'straight' ? 2 : way === 'left' ? 1 : 3)) % 4]; }
  ways(s: Street): Way[] { return (['left', 'straight', 'right'] as Way[]).filter((w) => this.next(s, w)); }
  /** quickest way from the end of `from` to `to` (metres along it), as the streets you will ride */
  route(from: Street, to: Street, slow: (s: Street) => number = () => 1): { path: Street[]; time: number } | null {
    const cost = (s: Street) => (s.L / s.zone.pace) * slow(s) + 3.2, best = new Map<Street, { t: number; prev: Street | null }>([[from, { t: 0, prev: null }]]), open = new Set<Street>([from]);
    while (open.size) {
      let cur: Street | null = null; for (const s of open) if (!cur || best.get(s)!.t < best.get(cur)!.t) cur = s; open.delete(cur!); if (cur === to) { const path: Street[] = []; for (let s: Street | null = cur; s; s = best.get(s)!.prev) path.unshift(s); return { path, time: best.get(cur!)!.t }; }
      for (const w of ['left', 'straight', 'right'] as Way[]) { const n = this.next(cur!, w); if (!n) continue; const t = best.get(cur!)!.t + cost(n) + (w === 'right' ? 2 : 0); if (t < (best.get(n)?.t ?? 1e9)) { best.set(n, { t, prev: cur }); open.add(n); } }
    }
    return null;
  }
  /** the best way on to a spot, from somewhere on a street: the streets still to ride (this one first), how far, and how long the map gives it. It counts the same things `route` does,
   *  a wait to turn right among them, so the way it draws at the start is the way it still draws when you are halfway */
  lead(from: Street, s: number, to: Street, at: number): { path: Street[]; dist: number; time: number } {
    if (from === to && s <= at) return { path: [from], dist: at - s, time: (at - s) / from.zone.pace };
    let best: { path: Street[]; dist: number; time: number } | null = null;
    for (const w of ['left', 'straight', 'right'] as Way[]) { const n = this.next(from, w), r = n && this.route(n, to); if (!r) continue; const path = [from, ...r.path], legs = path.slice(1), last = legs.length - 1, dist = from.L - s + legs.reduce((d, q, i) => d + (i === last ? at : q.L), 0), time = (from.L - s) / from.zone.pace + legs.reduce((d, q, i) => d + (i === last ? at : q.L) / q.zone.pace + 3.2 + (this.next(path[i], 'right') === q ? 2 : 0), 0); if (!best || time < best.time) best = { path, dist, time }; }
    return best ?? { path: [from], dist: 0, time: 0 };
  }
  way(from: Street, to: Street): Way | null { return this.ways(from).find((w) => this.next(from, w) === to) ?? null; }
}
export type Way = 'left' | 'straight' | 'right';

/** somewhere you can ride to and stop. Each is a slot of its own, so a scene or a small game can move in later without the map changing */
export type PlaceKind = 'hotel' | 'market' | 'beach' | 'temple' | 'spa' | 'bar' | 'coffee' | 'pharmacy' | 'apartment' | 'restaurant' | 'pier' | 'hospital';
export interface PlaceDef { id: string; kind: PlaceKind; /** the course word whose recording names it */ item: string; en: string; at: [string, string]; /** share of the way along, side as you ride from the first junction to the second */ t: number; side: -1 | 1 }
export const PLACES: PlaceDef[] = [
  { id: 'hotel', kind: 'hotel', item: 'hotel', en: 'hotel', at: ['hotel', 'bridgeWest'], t: 0.5, side: -1 },
  { id: 'market', kind: 'market', item: 'market', en: 'market', at: ['laneSouth', 'laneNorth'], t: 0.5, side: -1 },
  { id: 'beach', kind: 'beach', item: 'beach', en: 'beach', at: ['pier', 'bayNorth'], t: 0.5, side: -1 },
  { id: 'pier', kind: 'pier', item: 'pier', en: 'pier', at: ['bay', 'pier'], t: 0.5, side: -1 },
  { id: 'temple', kind: 'temple', item: 'temple', en: 'temple', at: ['temple', 'bridgeEast'], t: 0.5, side: 1 },
  { id: 'spa', kind: 'spa', item: 'massage', en: 'massage', at: ['laneNorth', 'hotel'], t: 0.55, side: -1 },
  { id: 'bar', kind: 'bar', item: 'bar', en: 'bar', at: ['pier', 'laneNorth'], t: 0.5, side: -1 },
  { id: 'coffee', kind: 'coffee', item: 'coffee', en: 'coffee', at: ['bridgeEast', 'avenueNorth'], t: 0.5, side: -1 },
  { id: 'pharmacy', kind: 'pharmacy', item: 'pharmacy', en: 'pharmacy', at: ['avenue', 'avenueNorth'], t: 0.55, side: -1 },
  { id: 'home', kind: 'apartment', item: 'go-home', en: 'go home', at: ['eastMid', 'chinaNorth'], t: 0.5, side: 1 },
  { id: 'restaurant', kind: 'restaurant', item: 'restaurant', en: 'restaurant', at: ['chinaSouth', 'chinatown'], t: 0.5, side: -1 },
  { id: 'hospital', kind: 'hospital', item: 'hospital', en: 'hospital', at: ['north', 'bridgeWest'], t: 0.5, side: -1 },
];
/** a place on the map: the street as you ride towards it with the kerb on your left, and how far along it is */
export interface Place extends PlaceDef { street: Street; s: number }
export function places(w: World): Place[] {
  return PLACES.map((p) => { const st = w.streets.find((s) => s.a.id === p.at[0] && s.b.id === p.at[1])!; const s = Math.round(st.L * p.t); return p.side < 0 ? { ...p, street: st, s } : { ...p, street: st.rev, s: st.L - s }; });
}
