// Who belongs where: read off the city as it was built. A stall has somebody behind it and room for people in front, a
// massage shop has its women on stools by the door, a rank of parked bikes near a corner has the men in orange vests.
import { rng, type City } from '../city';
import { OPEN, places, SEA, type World } from '../world';
import type { Sit } from './acts';
import { Ground, type Strip } from './crowd.ground';
import { STREET, type Role } from './crowd.who';

/** host: outside a bar · pour: behind it · drink: on its stools · spa: outside the massage shop · cook, sell: at a stall · eat: at a table · rank: motorbike taxis · guard · keeper: at a shop door · sit: outside their own house · alone: by the water · elder: at the temple */
export type Job = 'host' | 'pour' | 'drink' | 'spa' | 'cook' | 'sell' | 'eat' | 'rank' | 'guard' | 'keeper' | 'sit' | 'alone' | 'elder';
/** streets where most have gone home */ const QUIET = (s: Strip) => s.st.zone.id === 'canal' || s.st.zone.id === 'hill';
export interface Post { strip: Strip; job: Job; role: Role; x: number; z: number; h: number; sit: Sit; seat: number; /** how far they may shift about, along the wall */ roam: number; /** people of one place talk to each other */ team: number; /** index of the site they work at, or -1 */ site: number; /** it is always filled */ must: boolean; /** an empty stool beside them, if there is one: x, z */ spare: [number, number] | null }
/** eat: in front of a stall · bar: a stool looking out at the street · look: a shop window · sea: at the wall by the water · wai: before the shrine · lean: against a shutter · door: outside a shop */
export type Errand = 'eat' | 'bar' | 'look' | 'sea' | 'wai' | 'lean' | 'door';
export interface Slot { strip: Strip; kind: Errand; x: number; z: number; h: number; sit: Sit; seat: number; site: number; /** id of who has it, or -1 */ by: number; /** a slot beside it, for two */ mate: number; id: number }
export interface Site { id: number; kind: 'bar' | 'spa' | 'food' | 'fruit' | 'store' | 'shop' | 'closed' | 'shrine' | 'hotel' | 'sea' | 'rank'; strip: Strip; x: number; z: number; slots: number[]; staff: number[] }
/** something the crowd needs that the city does not have yet: small plastic stools. Draw them where they stand */
export interface Prop { kind: 'stool'; si: number; x: number; z: number; y: number; h: number; r: number }

const { PI, abs, min, floor } = Math;
export function spots(w: World, city: City, g: Ground, seed: number) {
  const r = rng(seed * 31 + 5), posts: Post[] = [], slots: Slot[] = [], sites: Site[] = [], props: Prop[] = [], all = places(w); let team = 0;
  /** at a thing: along it, out from it towards the road */
  const spot = (s: Strip, Z: number, X: number, along: number, out: number): [number, number] => [s.side * (X - out), Z - s.side * along], u = (s: Strip, x: number) => x * s.side - s.half;
  const site = (kind: Site['kind'], strip: Strip, x: number, z: number): Site => { const q = { id: sites.length, kind, strip, x, z, slots: [], staff: [] }; sites.push(q); return q; };
  const post = (s: Strip, job: Job, role: Role, [x, z]: [number, number], h: number, o: Partial<Post> = {}) => { if (z < s.lo + 0.4 || z > s.hi - 0.4) return null; const p: Post = { strip: s, job, role, x, z, h, sit: 'stand', seat: 0.44, roam: 0, team: -1, site: -1, must: false, spare: null, ...o }; posts.push(p); return p; };
  const slot = (q: Site, kind: Errand, [x, z]: [number, number], h: number, o: Partial<Slot> = {}, need = 0.26) => { const s = q.strip; if (z < s.lo + 0.6 || z > s.hi - 0.6 || u(s, x) < 0.24 || g.dist(s, z, u(s, x)) < need) return -1; const id = slots.length; slots.push({ strip: s, kind, x, z, h, sit: 'stand', seat: 0.44, site: q.id, by: -1, mate: -1, id, ...o }); q.slots.push(id); return id; };
  const pair = (a: number, b: number) => { if (a >= 0 && b >= 0) { slots[a].mate = b; slots[b].mate = a; } };
  const road = (s: Strip) => -s.side * PI / 2, wall = (s: Strip) => s.side * PI / 2, facing = (x: number, z: number, X: number, Z: number) => Math.atan2(X - x, Z - z);
  const stool = (s: Strip, x: number, z: number, h = 0.44) => { props.push({ kind: 'stool', si: s.si, x, z, y: 0.16, h, r: 0.16 }); s.solids.push({ z0: z, z1: z, u0: u(s, x), u1: u(s, x), r: 0.16, seg: false }); };
  const each = (name: string, f: (s: Strip, z: number, x: number, sc: number, k: number) => void) => { (city.things[name] ?? []).forEach((t, k) => { const s = g.strip(g.find(t.a[0]), t.a[1]); if (t.c[0] === 0 && !(name.startsWith('house') && !g.front(s, t.a[2]))) f(s, t.a[0], t.a[2], t.c[1], k); }); };

  // ---- bars: a counter and four stools on the pavement ----
  for (const k of [4, 9]) each(`house${k}`, (s, z, x, sc) => {
    const q = site('bar', s, s.side * x, z), T = team++, big = s.wide > 3, out = road(s); post(s, 'pour', 'bar_host', spot(s, z, x, (-0.9 + r()) * sc, 0.2), out + (r() - 0.5) * 0.4, { team: T, site: q.id, roam: 0.7 }); const n = r() < 0.55 ? 2 : 1;
    post(s, 'host', 'bar_host', spot(s, z, x, 1.72 * sc, 0.5 + r() * 0.35), out + s.side * 0.35, { team: T, site: q.id, roam: 0.5 }); if (n > 1) post(s, 'host', 'bar_host', spot(s, z, x, 1.62 * sc, 1.4 + r() * 0.25), out + s.side * (r() < 0.5 ? 1.2 : -0.3), { team: T, site: q.id, roam: 0.5 });
    const from = floor(r() * 4), m = r() < 0.6 ? 2 : 1, T2 = m > 1 ? team++ : -1; const used = new Set<number>(); for (let j = 0; j < m; j++) { const c = (from + j) % 4; if (j && c === 0) break; used.add(c); post(s, 'drink', r() < 0.55 ? 'tourist' : r() < 0.6 ? 'local' : 'expat', spot(s, z, x, (-1.5 + c * 0.72) * sc, 1.05), wall(s) + (m > 1 ? (j ? 0.3 : -0.3) * s.side : 0), { sit: 'stool', seat: 0.79, team: T2, site: q.id }); }
    if (big) { let last = -1, was = -9; for (let c = 0; c < 4; c++) if (!used.has(c)) { const id = slot(q, 'bar', spot(s, z, x, (-1.5 + c * 0.72) * sc, 1.84), out, { sit: 'stool', seat: 0.79 }, 0.2); if (c === was + 1) pair(last, id); last = id; was = c; } }
  });
  // ---- massage: stools along the window, somebody standing with the price list ----
  for (const k of [3, 11]) each(`house${k}`, (s, z, x, sc) => {
    const q = site('spa', s, s.side * x, z), T = team++, n = 2 + (r() < 0.4 ? 1 : 0), empty = r() < 0.35 ? floor(r() * 3) : -1; let kept: Post | null = null;
    for (let j = 0; j < 3; j++) { if (j >= n && j !== empty) continue; const at = -1.55 + j * 0.78 + (r() - 0.5) * 0.12, [X, Z] = spot(s, z, x, at * sc, 0.4); stool(s, X, Z); if (j === empty) { if (kept) kept.spare = [X, Z]; continue; } kept = post(s, 'spa', 'masseuse', spot(s, z, x, at * sc, 0.78), road(s) + (j === 0 ? -0.3 : j === n - 1 ? 0.3 : 0) * s.side * -1 + (r() - 0.5) * 0.3, { sit: 'stool', team: T, site: q.id }); }
    post(s, 'spa', 'masseuse', spot(s, z, x, 1.02 * sc, 0.62 + r() * 0.2), road(s) + s.side * 0.2, { team: T, site: q.id, roam: 0.35 });
  });
  // ---- stalls ----
  for (const [name, kind] of [['stall0', 'food'], ['stall1', 'fruit']] as const) each(name, (s, z, x) => {
    const q = site(kind, s, s.side * x, z), back = u(s, s.side * x) + 0.45 < s.wide - 0.9; post(s, kind === 'food' ? 'cook' : 'sell', 'vendor', spot(s, z, x, (r() - 0.5) * 0.5, back ? -0.82 : -(0.5 + (s.wide - (x - s.half) - 0.5) / 2) + 0.02), road(s), { site: q.id, roam: 0.5, must: r() < (s.st.zone.id === 'market' ? 0.62 : s.st.zone.id === 'soi' ? 0.4 : QUIET(s) ? 0.22 : 0.95) });
    let last = -1; for (const a of [-0.75, 0.05, 0.85]) { const p = spot(s, z, x, a, kind === 'food' ? 1.18 : 1.2), id = slot(q, 'eat', p, wall(s) + (r() - 0.5) * 0.4); pair(last, id); last = id; } if (last < 0) for (const a of [-1.62, 1.62]) { const p = spot(s, z, x, a, 0.3); slot(q, 'eat', p, facing(p[0], p[1], ...spot(s, z, x, a * 0.3, -0.1))); }
  });
  each('stall2', (s, z, x) => {
    const q = site('food', s, s.side * x, z), T = team++, c = spot(s, z, x, -0.15, 0.05), n = r() < 0.25 ? 1 : r() < 0.6 ? 2 : 3, from = floor(r() * 4), order = [from, from ^ 1, from ^ 2], seats = [0, 1, 2, 3].map((k) => spot(s, z, x, -0.9 + (k % 2) * 1.5, -0.3 + floor(k / 2) * 0.7));
    order.slice(0, n).forEach((k, j) => { const [X, Z] = seats[k], d = Math.hypot(c[0] - X, c[1] - Z), h = facing(X, Z, c[0], c[1]); post(s, 'eat', r() < 0.7 ? 'local' : 'tourist', [X + (c[0] - X) / d * 0.36, Z + (c[1] - Z) / d * 0.36], h, { sit: 'stool', team: n > 1 ? T : -1, site: q.id, spare: j === 0 && n < 3 ? seats[order[n]] : null }); });
  });
  // ---- shops ----
  each('house2', (s, z, x) => { const q = site('store', s, s.side * x, z); for (const a of [-1.6, 1.5]) slot(q, 'door', spot(s, z, x, a, 0.5), road(s) + (r() - 0.5) * 0.8); if (r() < 0.4) post(s, 'keeper', 'local', spot(s, z, x, 1.9, 0.6), road(s) - 0.5 * s.side, { site: q.id, roam: 0.3 }); });
  for (const k of [1, 5, 8, 12]) each(`house${k}`, (s, z, x) => { const q = site('shop', s, s.side * x, z); pair(slot(q, 'look', spot(s, z, x, -1, 0.85), wall(s)), slot(q, 'look', spot(s, z, x, -0.3, 0.85), wall(s))); if (r() < 0.55) post(s, 'keeper', 'vendor', spot(s, z, x, 1.3, 0.45), road(s), { site: q.id, roam: 0.35 }); });
  each('house10', (s, z, x) => { const q = site('closed', s, s.side * x, z); slot(q, 'lean', spot(s, z, x, -0.7, 0.2), road(s), { sit: 'wall' }, 0.15); slot(q, 'lean', spot(s, z, x, 0.9, 0.2), road(s), { sit: 'wall' }, 0.15); const id = s.st.zone.id; if (id === 'soi' || id === 'canal' || r() < 0.25) { const T = team++, two = r() < 0.5; for (const a of two ? [-0.1, 0.75] : [0.2]) { const p = spot(s, z, x, a, 0.42); if (g.dist(s, p[1], u(s, p[0])) < 0.2) continue; stool(s, ...p); post(s, 'sit', 'local', spot(s, z, x, a, 0.8), road(s) + (two ? (a > 0.3 ? 0.35 : -0.35) * s.side : 0), { sit: 'stool', team: two ? T : -1, site: q.id }); } } });
  // ---- hotel, office tower, hospital, temple ----
  for (const k of [0, 1, 3, 4]) each(`tower${k}`, (s, z, x) => { if (abs(x - s.half - s.wide) > 1) return; const q = site('hotel', s, s.side * x, z), own = all.some((p) => abs(p.street.z(p.s) - z) < 9 && p.street.base === s.st); if (k !== 1 || own || r() < 0.4) post(s, 'guard', 'guard', spot(s, z, x, 2.1, 0.95), road(s), { site: q.id, roam: 1.6, must: own }); });
  each('shrine', (s, z, x) => { const q = site('shrine', s, s.side * x, z); pair(slot(q, 'wai', spot(s, z, x, -0.35, 1.3), wall(s)), slot(q, 'wai', spot(s, z, x, 0.35, 1.3), wall(s))); const T = team++; for (const a of [7, 7.9]) { const p = spot(s, z, x, -a, 0.75); stool(s, ...p); post(s, 'elder', 'local', spot(s, z, x, -a, 1.13), road(s), { sit: 'stool', team: T, site: q.id, must: true }); } });
  // ---- the water ----
  for (const s of g.strips) if (s.wet) { let last = -1, q: Site | null = null; const sea = SEA(s.st.zone.id); for (let z = s.lo + 4 + r() * 3; z < s.hi - 4; z += sea ? 2.2 + r() * 5 : 5 + r() * 9) { q = site('sea', s, s.side * (s.half + s.wide + 0.4), z); const at = (d: number): [number, number] => [s.side * (s.half + s.wide - 0.27), z + d]; last = slot(q, 'sea', at(-0.33), wall(s) + 0.06 * s.side, {}, 0.24); pair(last, slot(q, 'sea', at(0.33), wall(s) - 0.06 * s.side, {}, 0.24)); }
    const pier = all.find((p) => p.kind === 'pier')!, own = pier.street.base === s.st, zone = s.st.zone.id; const mid = own ? pier.street.z(pier.s) + 1.5 : s.lo + (s.hi - s.lo) * (0.35 + r() * 0.3); if (own || zone === 'canal' || zone === 'hill' || zone === 'river') { let z = mid; while (z < s.hi - 5 && g.dist(s, z, s.wide - 0.27) < 0.26) z += 0.4; post(s, 'alone', own || r() < 0.6 ? 'local' : 'expat', [s.side * (s.half + s.wide - 0.27), z], wall(s), { must: true }); } }
  // ---- motorbike taxis: the row of bikes nearest each corner ----
  for (const s of g.strips) { const zone = s.st.zone.id; if (OPEN(zone) || zone === 'tunnel' || QUIET(s)) continue; const mine = city.parked.filter((b) => b.x * s.side > 0 && b.z > s.z0 && b.z < s.z1), rows: { x: number; z: number; yaw: number }[][] = []; for (const b of mine) { const l = rows[rows.length - 1]; if (l && b.z - l[l.length - 1].z < 1) l.push(b); else rows.push([b]); }
    for (const e of [0, 1]) { const from = e ? s.hi : s.lo, row = rows.filter((l) => l.length > 2 && abs(l[0].z - from) < 48).sort((a, b) => abs(a[0].z - from) - abs(b[0].z - from))[0]; if (!row || r() < 0.5) continue; const way = -s.side, end = way > 0 ? row[row.length - 1] : row[0], T = team++, q = site('rank', s, s.side * (s.half + 1.3), end.z); // the free side of a parked bike is the one they sit facing
      post(s, 'rank', 'moto_taxi', [end.x, end.z], end.yaw, { sit: 'side', seat: 0.77, team: T, site: q.id, must: true }); const n = r() < 0.5 ? 3 : 2; for (let j = 0; j < n; j++) { const a = [0.35, 1.5, 2.6][j], d = [1.25, 1.7, 1.05][j] + r() * 0.2, X = s.side * (s.half + min(s.wide - 0.4, a)), Z = end.z + way * d; if (g.dist(s, Z, u(s, X)) < 0.3 || Z < s.lo + 1 || Z > s.hi - 1) continue; const h = facing(X, Z, s.side * (s.half + 1.2), end.z + way * 0.55) + (r() - 0.5) * 0.5; post(s, 'rank', 'moto_taxi', [X, Z], j === 0 ? road(s) + way * 0.4 : h, { team: T, site: q.id, roam: j ? 0.3 : 0 }); } } }

  // ---- only as many as the street can hold, chosen by lot; never two on one spot ----
  const by = new Map<number, Post[]>(); for (const p of posts) { const l = by.get(p.strip.id); if (l) l.push(p); else by.set(p.strip.id, [p]); } const kept: Post[] = [];
  for (const [id, list] of by) { const s = g.strips[id], room = STREET[s.st.zone.id].post * (s.hi - s.lo) / 200, teams = new Map<number, Post[]>(), lots: Post[][] = []; for (const p of list) if (p.team < 0 || p.job === 'drink') lots.push([p]); else { const l = teams.get(p.team); if (l) l.push(p); else { const n = [p]; teams.set(p.team, n); lots.push(n); } } const key = new Map(lots.map((l) => [l, l.some((p) => p.must) ? -1 : r()])); lots.sort((a, b) => key.get(a)! - key.get(b)!); let n = 0;
    for (const l of lots) for (const p of l) { if (n >= room && !p.must) continue; if (p.site >= 0 && (p.job === 'cook' || p.job === 'sell') && !p.must && (s.st.zone.id === 'market' || QUIET(s))) continue; if (kept.some((q) => q.strip === s && Math.hypot(q.x - p.x, q.z - p.z) < 0.52)) continue; kept.push(p); n++; } }
  kept.sort((a, b) => a.z - b.z); kept.forEach((p, i) => { if (p.site >= 0) sites[p.site].staff.push(i); });
  return { posts: kept, slots, sites, props };
}
