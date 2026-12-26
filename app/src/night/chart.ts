// What the maps know about the city: the coast, the river, what the streets are called, and where a label can sit without
// touching another. All ours: the names are invented, and so is the drawing. The maths has no page in it, so it can be tested.
import { places, type Place, type Street, type Way, type World, type ZoneId } from './world';

export type Pt = [number, number];

// ------------------------------------------------------------------ the water
/** the river's two banks at a given height up the map */
const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const banks = (z: number): Pt => {
  const mouth = Math.max(0, (-370 - z) / 130), far = 772 - 24 * Math.cos(z / 230) + 78 * mouth * mouth, wall = 798 + 15 * Math.exp(-(((z - 210) / 105) ** 2)), by = ease(-40, 50, z) * ease(490, 405, z); // it opens out as it meets the sea; along Bell Road and Temple Road it runs right under the river wall, as it does when you ride there
  return [430 + 30 * Math.sin(z / 260), far + (wall - far) * by];
};
/** where the river meets the sea */
export const MOUTH = -500;
export interface Coast { /** the shore from the north end round to the river mouth */ west: Pt[]; /** the shore on from the far bank */ east: Pt[]; sea: Pt[]; river: Pt[] }
const FRONT: [string, string][] = [['northSoi', 'bayNorth'], ['bayNorth', 'pier'], ['pier', 'bay'], ['bay', 'soiSouth'], ['soiSouth', 'southBeach'], ['southBeach', 'southEnd']];
const known = new WeakMap<World, Coast>();
export function coast(w: World): Coast {
  const have = known.get(w); if (have) return have;
  const west: Pt[] = [[210, 2600], [176, 1900], [150, 1500], [128, 1000], [150, 800], [168, 690]];
  for (const [a, b] of FRONT) { const st = w.streets.find((s) => s.a.id === a && s.b.id === b && s.water !== 0)!; for (let q = 22; q <= st.L - 22; q += 12) { const p = st.world(st.water * (st.face + 8), 0, q); west.push([p.x, p.z]); } }
  west.push([banks(MOUTH)[0], MOUTH + 6]); const east: Pt[] = [[banks(MOUTH)[1], MOUTH], [892, -521], [928, -532], [972, -536], [1030, -528], [1100, -508], [1180, -482], [1270, -462], [1380, -454], [1500, -462], [1640, -484], [1900, -510], [3000, -560]];
  const river: Pt[] = []; for (let z = 2600; z >= MOUTH; z -= 20) river.push([banks(z)[0], z]); for (let z = MOUTH; z <= 2600; z += 20) river.push([banks(z)[1], z]);
  const c: Coast = { west, east, river, sea: [...west, ...east, [3000, -3000], [-3000, -3000], [-3000, 2600]] }; known.set(w, c); return c;
}
export function inside(poly: Pt[], x: number, z: number) { let v = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, az] = poly[i], [bx, bz] = poly[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) v = !v; } return v; }

// ------------------------------------------------------------------ the names
/** streets by the junctions they join. The bay side carries most of the names, because it is most of the city's nights */
const NAMES: [string, string, string, ZoneId?][] = [
  ['bay', 'laneSouth', 'Soi Milk'], ['pier', 'laneNorth', 'Soi Honey'], ['laneNorth', 'hotel', 'Glow Street'], ['laneSouth', 'laneNorth', 'Basket Lane'], ['pier', 'bayNorth', 'The Front'], ['soiSouth', 'southBeach', 'South Front'], ['bay', 'soiSouth', 'The Hill'],
  ['southBeach', 'southEnd', 'Late Market'], ['hotel', 'bridgeWest', 'Room Key Road'], ['north', 'bridgeWest', 'Gold Road'], ['bayNorth', 'north', 'Soi Cat'], ['laneSouth', 'tunnelWest', 'Lamp Road'], ['soiSouth', 'southMid', 'Palm Road'], ['soiSouth', 'laneSouth', 'Soi Noodle'],
  ['bridgeWest', 'bridgeEast', 'Golden Bridge'], ['tunnelWest', 'tunnelEast', 'River Tunnel'], ['southMid', 'avenueSouth', 'Skyway'],
  ['avenue', 'avenueNorth', 'Train Avenue'], ['chinatown', 'chinaNorth', 'Lantern Road'], ['tunnelEast', 'temple', 'Bell Road'], ['temple', 'avenue', 'Canal Walk'],
  // the rest of the city, so no street you ride down is ever without a name
  ['bay', 'pier', 'Pier Front'], ['temple', 'bridgeEast', 'Temple Road'], ['bridgeEast', 'avenueNorth', 'Kettle Road'], ['chinaSouth', 'chinatown', 'Wok Street'], ['eastMid', 'chinaNorth', 'Slipper Road'], ['avenue', 'chinatown', 'Dragon Street'],
  ['bayNorth', 'northSoi', 'North Front'], ['southBeach', 'southEnd', 'The Point', 'beach'], ['southEnd', 'southMid', 'Ice Road'], ['laneNorth', 'north', 'Mango Road'], ['north', 'northSoi', 'Ladder Road'], ['northSoi', 'bridgeWest', 'Kite Road'], ['tunnelWest', 'hotel', 'Suitcase Road'], ['southMid', 'tunnelWest', 'Fan Road'],
  ['tunnelEast', 'southAve', 'Raft Road'], ['bridgeEast', 'northAve', 'Soi Lizard'], ['southAve', 'avenueSouth', 'South Avenue'], ['avenueSouth', 'avenue', 'Middle Avenue'], ['avenueNorth', 'northAve', 'North Avenue'], ['chinatown', 'eastMid', 'Paper Lane'],
  ['avenueSouth', 'chinaSouth', 'Needle Road'], ['avenueNorth', 'chinaNorth', 'Drum Road'], ['southAve', 'chinaSouth', 'Salt Road'], ['northAve', 'chinaNorth', 'Cloud Road'], ['chinaSouth', 'eastMid', 'Soi Umbrella'],
];
export interface Named { name: string; st: Street; zone: ZoneId }
/** in the order they matter: the first ones keep their place when there is little room */
export const named = (w: World): Named[] => NAMES.map(([a, b, name, zone]) => { const st = w.streets.find((s) => s.a.id === a && s.b.id === b && s.dir > 0 && (!zone || s.zone.id === zone))!; return { name, st, zone: st.zone.id }; });

/** the edges of everything there is to see, in metres: x0, x1, z0, z1 */
export function extent(w: World): [number, number, number, number] { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const s of w.streets) if (s.dir > 0) for (let q = 0; q <= s.L; q += 10) { const p = s.at(q); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); } return [x0, x1, z0, z1]; }
/** what the big map frames: the city, and enough of the bay for the names along the front to lie on */
export function sheet(w: World): [number, number, number, number] { const [x0, x1, z0, z1] = extent(w); return [x0 - 160, x1 + 40, z0, z1]; }
/** where a place's light stands: at its door, off the road */
export const doorOf = (p: Place) => p.street.world(-(p.street.face + 4), 0, p.s);

// ------------------------------------------------------------------ the view
/** what the big map is looking at: a spot in the city at the middle of the frame, and pixels to a metre */
export interface View { x: number; z: number; k: number }
export interface Frame { w: number; h: number; /** kept clear for the bar at the top and the card at the bottom */ top: number; bottom: number }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export function limits(e: [number, number, number, number], f: Frame): { least: number; most: number } { const least = Math.min((f.w - 56) / (e[1] - e[0]), (f.h - f.top - f.bottom - 24) / (e[3] - e[2])); return { least, most: Math.max(1.8, least * 2) }; }
/** keep the city in sight: never past its own edge, and in the middle when all of it fits */
export function settle(v: View, e: [number, number, number, number], f: Frame): View {
  const { least, most } = limits(e, f), k = clamp(v.k, least, most), midY = (f.top + (f.h - f.bottom)) / 2, one = (at: number, a: number, b: number, half: number) => (b - a <= half * 2 ? (a + b) / 2 : clamp(at, a + half, b - half));
  const halfX = (f.w / 2 - 28) / k, halfZ = ((f.h - f.top - f.bottom) / 2 - 12) / k, shift = (f.h / 2 - midY) / k; // the clear part of the frame is not in its middle
  return { k, x: one(v.x, e[0], e[1], halfX), z: one(v.z + shift, e[2], e[3], halfZ) - shift };
}
/** The map opens on you, but moved over just enough that the names of the places in sight are whole, not cut off by the frame. You stay well inside it */
export function reveal(v: View, e: [number, number, number, number], f: Frame, items: Want[], at: Map<string, Placed>, me: Pt): View {
  const see = (q: View, b: Box) => { const x = b.x + f.w / 2 - q.x * q.k, y = b.y + f.h / 2 + q.z * q.k; return x >= 12 && y >= 12 && x + b.w <= f.w - 12 && y + b.h <= f.h - 12; };
  const count = (q: View) => { let n = 0; for (const i of items) { const p = at.get(i.id); if (p && see(q, p)) n++; } return n - 0.6 * nameless(q, f, items, at).length; }, xs = [0], zs = [0];
  for (const i of items) { const x = i.x + f.w / 2 - v.x * v.k; if (x > f.w - 40 && x <= f.w + 6) xs.push((x - f.w - 9) / v.k); if (x < 40 && x >= -6) xs.push((x + 9) / v.k); } // or a dot at the very edge goes out of sight
  for (const p of at.values()) { const x = p.x + f.w / 2 - v.x * v.k, y = p.y + f.h / 2 + v.z * v.k; if (x < 14) xs.push((x - 14) / v.k); if (x + p.w > f.w - 14) xs.push((x + p.w - f.w + 14) / v.k); if (y < 14) zs.push((14 - y) / v.k); if (y + p.h > f.h - 14) zs.push((f.h - 14 - y - p.h) / v.k); }
  let best = v, score = count(v); for (const dx of xs) for (const dz of zs) { const q = settle({ ...v, x: v.x + dx, z: v.z + dz }, e, f), [X, Y] = toFrame(q, f, me[0], me[1]); if (X < f.w * 0.16 || X > f.w * 0.84 || Y < f.h * 0.16 || Y > f.h * 0.84) continue; const n = count(q) - (Math.hypot(q.x - v.x, q.z - v.z) * v.k) / 2000; if (n > score + 0.01) { score = n; best = q; } }
  return best;
}
/** the places whose dot is in sight while the name is not, or not all of it */
export function nameless(v: View, f: Frame, items: Want[], at: Map<string, Placed>): string[] {
  const X = f.w / 2 - v.x * v.k, Y = f.h / 2 + v.z * v.k, inside = (x: number, y: number, w: number, h: number, m: number) => x >= m && y >= m && x + w <= f.w - m && y + h <= f.h - m;
  return items.filter((i) => { const p = at.get(i.id); return inside(i.x + X, i.y + Y, 0, 0, -6) && !(p && inside(p.x + X, p.y + Y, p.w, p.h, 10)); }).map((i) => i.id);
}
/** how far in or out the map may open, nearest first, until every dot in sight has its whole name */
export const OPENING = [1, 0.98, 1.02, 0.96, 1.04, 0.94, 1.06, 0.92, 1.08, 0.9, 1.1, 0.88, 1.13, 0.86, 1.16, 0.84, 1.2, 0.82, 1.25, 0.8, 1.3];
export const toFrame = (v: View, f: Frame, x: number, z: number): Pt => [f.w / 2 + (x - v.x) * v.k, f.h / 2 - (z - v.z) * v.k];
export const toCity = (v: View, f: Frame, px: number, py: number): Pt => [v.x + (px - f.w / 2) / v.k, v.z - (py - f.h / 2) / v.k];
/** zoom by `by` and keep the spot under (px, py) where it is */
export function zoomAt(v: View, f: Frame, px: number, py: number, k: number): View { const [x, z] = toCity(v, f, px, py); return { k, x: x - (px - f.w / 2) / k, z: z + (py - f.h / 2) / k }; }

// ------------------------------------------------------------------ the labels
export interface Box { x: number; y: number; w: number; h: number }
export const touch = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
export interface Want { id: string; /** its dot */ x: number; y: number; w: number; h: number }
export interface Placed extends Box { id: string; /** which of the spots round the dot it took */ slot: number }
const SLOTS = 18;
/** spots round a dot, nearest first: beside, above and below, the corners, then the same further out on a short line */
function slot(l: Want, i: number): Box {
  const far = i >= 8 ? 1 : 0, g = far ? 26 : 9, n = i >= 8 ? i - 8 : i, W = l.w, H = l.h; if (i >= 16) { const s = i === 16 ? -1 : 1; return { x: s < 0 ? l.x - W - 52 : l.x + 52, y: l.y - H / 2, w: W, h: H }; }
  const o: Pt = ([[g, -H / 2], [-g - W, -H / 2], [-W / 2, -g - H], [-W / 2, g], [g * 0.7, -g * 0.7 - H], [-g * 0.7 - W, -g * 0.7 - H], [g * 0.7, g * 0.7], [-g * 0.7 - W, g * 0.7]] as Pt[])[n]; return { x: l.x + o[0], y: l.y + o[1], w: W, h: H };
}
/** Every label gets a spot that touches no other label and no dot, or it is left out. The one with the fewest spots left
 *  goes first, so a crowded corner sorts itself out. `last`: where they were, so they do not jump about as you zoom. `keep`: anything else to stay
 *  clear of. `roads`: spots along the streets, better left showing where there is a choice. `edge`: the city's own edge: no label goes past it, where the frame would cut it in half. `lines`: whether a name may stand off on a short line, or must sit beside its own dot. */
export function layout(items: Want[], last?: Map<string, number>, first: string[] = [], keep: Box[] = [], roads: Pt[] = [], edge?: Box, lines = true): Map<string, Placed> {
  const done = new Map<string, Placed>(), left = new Set(items), dots: (Box & { id: string })[] = items.map((l) => ({ id: l.id, x: l.x - 6, y: l.y - 6, w: 12, h: 12 })).concat(keep.map((b) => ({ id: '', ...b })));
  const within = (b: Box) => !edge || (b.x >= edge.x && b.y >= edge.y && b.x + b.w <= edge.x + edge.w && b.y + b.h <= edge.y + edge.h);
  const free = (l: Want) => { const o: number[] = []; for (let i = 0; i < (lines ? SLOTS : 8); i++) { const b = slot(l, i); if (!within(b) || dots.some((d) => d.id !== l.id && touch(b, d, 1)) || [...done.values()].some((d) => touch(b, d, 3))) continue; o.push(i); } return o; };
  while (left.size) {
    let pick: Want | null = null, spots: number[] = [], score = 1e9; for (const l of left) { const s = free(l), v = first.includes(l.id) ? -1 : s.length; if (v < score) { score = v; pick = l; spots = s; } } left.delete(pick!); if (!spots.length) continue;
    // of the spots it could take, the near ones first, and among those the one that shuts out the fewest others
    const cost = (i: number) => { const b = slot(pick!, i); let c = i >= 8 ? 6 : i >= 4 ? 1.2 : 0; if (last?.get(pick!.id) === i) c -= 3.5; let over = 0; for (const [x, y] of roads) if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) over++; c += Math.min(5, over * 0.8); for (const l of left) for (let j = 0; j < 8; j++) if (touch(b, slot(l, j), 3)) c += 0.5; return c; };
    const best = spots.map((i) => ({ i, c: cost(i) })).sort((a, b) => a.c - b.c)[0].i; done.set(pick!.id, { id: pick!.id, slot: best, ...slot(pick!, best) });
  }
  return done;
}
/** the dot a thumb meant: the label under it, else the nearest dot within reach */
export function hit(px: number, py: number, items: Want[], at: Map<string, Placed>, reach = 34): string | null {
  for (const p of at.values()) if (px >= p.x - 3 && px <= p.x + p.w + 3 && py >= p.y - 3 && py <= p.y + p.h + 3) return p.id;
  let best: string | null = null, d = reach; for (const l of items) { const q = Math.hypot(l.x - px, l.y - py); if (q < d) { d = q; best = l.id; } } return best;
}

/** how far along a street its blue board hangs. It is 2.3 m tall, its foot 5.15 m up */
export const boardAt = (st: Street) => st.L - st.to.cross - 24;
/** Where a spoken word hangs in the air so that it never lies across the blue board, from the moment it forms until you are past it. `z`: where it would like to be.
 *  A board still well beyond it: the word stands above the board, and only climbs further from it as you come. A board about as near: the word hangs under it, with room to ride through */
export function airSpot(s: number, z: number, board: number | null, size: number): { z: number; y: number; size: number } {
  const eye = 1.7, d = board === null ? -1 : board - s; if (d < 4 || d > 125) return { z, y: 5.2, size };
  if (d > 38 && z < board!) return { z, y: Math.max(5.2, eye + ((7.6 - eye) * (z - s)) / d), size };
  const top = 4.95, tall = Math.min(size * 0.375, top - 0.7); return { z: Math.max(z, board! + 0.3), y: top - tall, size: tall / 0.375 };
}
/** What the blue board before a junction says: for every way on, the nearest place that way is really the best way to. An arrow never names somewhere another arrow would get you to
 *  sooner, and no place is named twice. A way that is the best way to nowhere yet named is left off the board. Home is yours to know, not a sign's to tell */
export function signsFor(w: World, all: Place[], st: Street): { way: Way; place: Place }[] {
  const near = new Map<Way, { place: Place; time: number }>();
  for (const place of all) { if (place.id === 'home') continue; const r = w.lead(st, st.L - 1, place.street, place.s), way = r.path.length > 1 ? w.way(st, r.path[1]) : null; if (way && r.time < (near.get(way)?.time ?? 1e9)) near.set(way, { place, time: r.time }); }
  return w.ways(st).filter((v) => near.has(v)).map((way) => ({ way, place: near.get(way)!.place }));
}

/** Everywhere you can go, checked: each place has a street that can be reached from every other, and a way on afterwards */
export function lost(w: World): string[] {
  const all = places(w), bad: string[] = []; for (const p of all) { if (!w.ways(p.street).length) bad.push(`${p.id}: no way on`); if (p.s < 30 || p.street.L - p.s < 30) bad.push(`${p.id}: too near a junction`); for (const q of all) if (p !== q) { const r = w.lead(p.street, p.s, q.street, q.s); if (r.path[r.path.length - 1] !== q.street || r.time <= 0) bad.push(`${p.id} to ${q.id}`); } } return bad;
}
