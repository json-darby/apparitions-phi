// The walk through the club, for a film or for the story: one line from the wet street outside to the balcony, no cuts.
// `walk(t)` takes seconds and gives the eye. Same axes as club.ts: x across, y up, z = 0 at the doors and minus inside.
// Outside of z = WALK.inside the street's own place is in the picture, not this one (street z = 40 - this z).
import { CHAIR, HALL, HIGH, HIPS, PIT, ROUND, STEPS, TABLES, TERRACE, TOWER, UP } from './club';
import { AFRO, BEATS, LOCS, PAGES, ROOM, STRANDS, wayAt, WAYS, type Kin, type Kind } from './club.dance';
import { dice, type V } from './kit';

const { PI, sin, cos, min, max, hypot, atan2, sqrt } = Math, E = 1.56, T = TERRACE.y + E, D = PIT.y + E;
const ease = (a: number, b: number, t: number) => { const x = min(1, max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
/** seconds, the eye, and what it looks at */
type Key = [t: number, x: number, y: number, z: number, lx: number, ly: number, lz: number];
const drink: V = [TOWER.x, TOWER.y + 0.36, TOWER.z], on = (a: number, d: number): [number, number] => [PIT.x + sin(a) * d, PIT.z + cos(a) * d];
/** when you are in among them */ const FLOOR = [47.4, 79.6];
const KEYS: Key[] = [
  [0, 0, E, 4.1, 0, 1.6, 0], [3.4, 0, E, 0.1, 0, 1.6, -9], [4.6, 0, E, -1.7, 0, 1.56, -9], [5.3, 0, E, -1.98, 0, 1.56, -9], [5.9, 0, E, -2.15, 0, 1.56, -9], [10, 0, E, -8.4, 0, 1.9, -20], // the doors, the cloth, the passage
  [12, 0, E, -10.8, 0, 3.4, -20], [14, -0.25, E, -11.9, 0, 5.1, -20], [19, -0.8, E, -12.15, 0, 5.3, -20], [22, -4.0, E, -12.8, -2, 3.4, -20], // it opens, and you stop and look up
  [25.6, -7.8, E, -16.2, -12, 2.0, -20.5], [29, -9.05, E, -20.1, -12.3, 1.65, -21.4], [31.6, -9.1, E, -20.5, -12.3, 1.5, -22.0], [34, -9.0, E, -20.9, -12.3, 2.6, -22.6], [36.8, -8.95, E, -22.1, ROUND[0][0], 0.95, ROUND[0][1]], [41.8, -8.15, E, -22.35, ROUND[0][0], 1.0, ROUND[0][1]], // along the bar, and a table by it
  [44.2, -7.0, E, -21.5, ...at3(-2.0, 3.6, 0.35)], [46.3, -5.5, D, -20.9, ...at3(-2.3, 3.4, 0.45)], // down the steps, in among them
  ...Array.from({ length: 19 }, (_, q): Key => { const f = q / 18, g = f < 0.4 ? f * 0.85 : f < 0.6 ? 0.34 + (f - 0.4) * 1.6 : 0.66 + (f - 0.6) * 0.85, a = -1.75 - g * 2.75, step_ = ease(0.24, 0.38, g) * (1 - ease(0.62, 0.76, g)), [x, z] = on(a, 5.5 + 1.28 * step_), decks = ease(0.2, 0.4, g) * (1 - ease(0.5, 0.8, g)), [lx, lz] = on(a - 0.62, 3.0 + 0.5 * sin(f * 9)); return [FLOOR[0] + f * (FLOOR[1] - FLOOR[0]), x, D + 0.72 * step_, z, lx + (0.1 - lx) * decks, 0.42 + 1.13 * decks, lz + (-28.6 - lz) * decks]; }), // slowly along the edge of the floor, quicker past the decks, one step up there, so that you see their hands
  [81.9, 7.0, E - 0.15, -21.6, 2, 1.2, -19], [82.9, 7.78, E, -20.9, 1.5, 1.3, -18.5], [87.2, 7.78, E, -15.2, 0, 2.4, -19.6], [88.6, 7.75, E, -13.5, 1, 2.8, -20.5], // up again on the far side, and round
  [89.8, 8.9, T, -13.35, 5, 2.4, -20.5], [92.2, 9.15, T, -16.4, ...drink], [93.2, 9.7, T, -16.66, ...drink], [94.6, 11.2, T, -16.78, 9.9, 1.75, -19.3], [98.8, 11.36, T - 0.12, -16.82, 9.7, 1.72, -19.5], // your table: into the gap beside the bench, where the drink, the light and the floor are one picture
  [100.6, 9.75, T, -16.7, 5, 2.3, -20.5], [101.8, 9.1, T + 0.05, -17.5, 2.5, 2.0, -20.5], [104.4, 9.0, T + 0.95, -19.0, 1.2, 1.2, -20.3], [108, 8.5, 4.9, -20.4, 0.6, 0.5, -20.2], [111.6, 8.2, 6.2, -21.2, 0.2, -0.1, -20], [121, 7.6, 6.75, -18.8, 0.2, -0.3, -20], // and up, over all of them
];
function at3(a: number, d: number, y: number): V { const [x, z] = [PIT.x + sin(a) * d, PIT.z + cos(a) * d]; return [x, y, z]; }
export const WALK = { long: 120, /** from here on (z less than this) it is inside */ inside: -1.95 };
const aim = (k: Key): [number, number] => { const dx = k[4] - k[1], dz = k[6] - k[3]; return [atan2(dx, -dz), atan2(k[5] - k[2], hypot(dx, dz))]; };
/** x, y, z, turn, rise at each, the turn never jumping round */
const line = (keys: Key[]) => { const l = keys.map((k) => [k[0], k[1], k[2], k[3], ...aim(k)]); for (let i = 1; i < l.length; i++) while (Math.abs(l[i][4] - l[i - 1][4]) > PI) l[i][4] += l[i][4] < l[i - 1][4] ? PI * 2 : -PI * 2; return l; }, LINE = line(KEYS), /** the same way, but somebody is sitting at your table: you stay with them for four seconds more */ STAY = 4.2, LINE2 = line(KEYS.map((k): Key => (k[0] < 98 ? k : [k[0] + STAY, k[1], k[2], k[3], k[4], k[5], k[6]])));
const at = (t: number, c: number, L = LINE) => { if (t <= L[0][0]) return L[0][c]; for (let i = 1; i < L.length; i++) if (t <= L[i][0]) { const a = L[i - 1], b = L[i]; return a[c] + ((b[c] - a[c]) * (t - a[0])) / (b[0] - a[0]); } return L[L.length - 1][c]; };
/** straight from point to point, then smoothed over `w` seconds either side: no corner, no overshoot, no jump */
const soft = (t: number, c: number, w: number, L: number[][]) => { let s = 0, k = 0; for (let q = -12; q <= 12; q++) { const f = q / 12.5, e = (1 + cos(f * PI)) / 2; s += at(t + f * w, c, L) * e; k += e; } return s / k; };
export interface Step { eye: V; turn: number; rise: number; /** which picture this is in */ where: 'street' | 'club'; /** the doors, 0..1 */ door: number; /** the cloth in the passage: 1 hangs shut, 0 is drawn aside */ cloth: number; wet: number; fov: [wide: number, tall: number] }
export function walk(t: number, together = false): Step {
  const L = together ? LINE2 : LINE, q = (c: number, w: number, d = 0) => soft(t + d, c, w, L), eye: V = [q(1, 0.9), q(2, 0.45), q(3, 0.9)]; eye[1] += 0.011 * sin(t * PI * 2 * 1.75) * min(1, hypot(q(1, 0.9, 0.2) - eye[0], q(3, 0.9, 0.2) - eye[2]) / 0.2); // the smallest nod of a walk
  return { eye, turn: q(4, 1.7), rise: q(5, 1.5), where: eye[2] > WALK.inside ? 'street' : 'club', door: ease(0.3, 2.9, t), cloth: 1 - ease(5.2, 6.8, t) * (1 - ease(9.4, 11.2, t)) /* and it falls to behind you */, wet: t > 90 && eye[1] < 2.6 ? TERRACE.y : t > 95 || (t > 45.6 && t < 80.8) ? PIT.y : 0, fov: [1.02, 1.28] };
}

// ---------------------------------------------------------------- everybody else in the club
export interface Soul { x: number; /** the floor under them */ y: number; z: number; /** 0 faces the street */ turn: number; /** the first of these there is somebody for */ kind: Kind[]; /** numbers of their own */ own: number; /** where in what they do they are, in beats */ beat: number; tall: number; /** they stand on a step, with no room to travel */ still?: boolean }
/** how near the walk ever comes to a place on the floor */
const LANE: [number, number][] = []; for (let t = 6; t < 120; t += 0.25) LANE.push([at(t, 1), at(t, 3)]);
const clear = (x: number, z: number, r: number) => LANE.every(([a, b]) => hypot(a - x, b - z) > r);
/** a body is placed by its feet: sitting, its hips are this far behind them */ export const KNEE = 0.38;
const CLOSE = 2.6;
/** which way somebody faces who stands close to the walk: turned as little as it takes, so that from nowhere on it do you look straight into their face from near by */
function shy(x: number, z: number, turn: number) { const by = LANE.filter(([a, b]) => hypot(a - x, b - z) < CLOSE).map(([a, b]) => atan2(a - x, b - z)); if (!by.length) return turn; let best = turn, least = 9; for (let q = 0; q < 48; q++) { const w = turn + (q % 2 ? -1 : 1) * Math.ceil(q / 2) * 0.13, f = max(...by.map((t) => cos(t - w))); if (f < 0.22) return w; if (f < least) { least = f; best = w; } } return best; }
export function souls(): Soul[] {
  const r = dice(77), o: Soul[] = [], any = (a: number, b: number) => a + (b - a) * r(), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)], add = (x: number, y: number, z: number, turn: number, ...kind: Kind[]) => { const q: Soul = { x, y, z, turn, kind, own: r(), beat: Math.floor(r() * BEATS), tall: 0.965 + r() * 0.07 }; o.push(q); return q; };
  // the floor. Little knots of people and gaps between them, packed in the middle and up at the decks; some with a ring of room round them; fewer than half face the decks, the rest each other, sideways, or you
  const on_: [number, number, number][] = [], free = (x: number, z: number, d: number) => hypot(x, z) < PIT.r - 0.42 && clear(PIT.x + x, PIT.z + z, 1.42) && on_.every(([p, q, w]) => hypot(p - x, q - z) > max(d, w)), thick = (x: number, z: number) => Math.exp(-((x / 3.7) ** 2 + ((z + 1.0) / 3.9) ** 2)) + 0.16, person = (x: number, z: number, turn: number, room: number, ...kind: Kind[]) => { on_.push([x, z, room]); const q = add(PIT.x + x, PIT.y, PIT.z + z, shy(PIT.x + x, PIT.z + z, turn), ...kind); q.tall = 0.91 + 0.14 * r(); return q; };
  for (let tries = 0, alone = 0; tries < 90000 && on_.length < 158; tries++) { const a = r() * PI * 2, d = sqrt(r()) * (PIT.r - 0.42), x = sin(a) * d, z = cos(a) * d; if (r() > thick(x, z)) continue; const decks = atan2(-x * 0.7, -8.4 - z), out = atan2(x, z), u = r(), v = r(), way = v < 0.44 ? decks + any(-0.5, 0.5) : v < 0.64 ? decks + (r() < 0.5 ? 1 : -1) * any(1.1, 1.9) : v < 0.88 ? out + any(-0.6, 0.6) : r() * PI * 2;
    if (alone < 6 && u < 0.02) { if (!free(x, z, 1.25)) continue; person(x, z, way, 1.2, 'dance'); alone++; }
    else if (u < 0.10) { const g = r() * PI * 2, P = [[x, z], [x + sin(g + PI / 2) * 0.53, z + cos(g + PI / 2) * 0.53]]; if (!P.every(([p, q]) => free(p, q, 0.6)) || on_.length < 8) continue; person(P[0][0], P[0][1], g + 0.2, 0.55, 'friend').tall = 0.98; person(P[1][0], P[1][1], g - 0.3, 0.55, 'dance').tall = 0.97; } // one with a hand on the other's shoulder: the friend stands at their left
    else if (u < 0.34) { const n = 2 + Math.floor(r() * 2.6), R = n === 2 ? any(0.36, 0.44) : any(0.46, 0.6), g = r() * PI * 2, P = Array.from({ length: n }, (_, k) => { const h = g + (k / n) * PI * 2 + any(-0.3, 0.3); return [x + sin(h) * R * any(0.9, 1.15), z + cos(h) * R * any(0.9, 1.15)]; }); if (!P.every(([p, q]) => free(p, q, 0.58))) continue; const talk = r() < 0.1; P.forEach(([p, q], k) => person(p, q, atan2(x - p, z - q) + any(-0.55, 0.55), 0.56, ...(talk ? [k ? 'listen' : 'talk'] as Kind[] : ['dance'] as Kind[]))); }
    else { if (!free(x, z, any(0.58, 0.95))) continue; person(x, z, way, 0.56, 'dance'); } }
  // some of them on the steps that go round it, half in and half out
  for (let q = 0; q < 26; q++) { const a = (q / 26) * PI * 2 + any(-0.07, 0.07), low = r() < 0.5, d = low ? 6.41 : 6.83, x = PIT.x + sin(a) * d, z = PIT.z + cos(a) * d; if (r() < 0.3 || !clear(x, z, 1.3)) continue; const s = add(x, low ? -0.7 : -0.35, z, shy(x, z, a + PI + any(-0.8, 0.8) + (r() < 0.25 ? PI : 0)), 'dance'); s.still = true; s.tall = 0.93 + 0.1 * r(); }
  // a few right up against the decks, with their backs to you: the middle stays open, so that you see who plays
  for (const [x, d] of [[-3.95, 0.1], [-3.3, 0], [3.0, 0.05], [3.65, 0.12], [4.2, 0]] as const) add(x, 0, -27.2 + d * 0.5, PI + x * 0.12 + any(-0.35, 0.35), 'dance').still = true;
  // in twos and threes at the edge of it: always something to say to each other
  for (const [x, z, n] of [[-4.6, -13.6, 2], [4.9, -14.4, 3], [-4.9, -27.0, 2], [6.9, -24.4, 2], [-9.2, -27.1, 2], [0.9, -9.85, 0]] as const) for (let q = 0; q < n; q++) { const a = (q / n) * PI * 2 + x, X = x + sin(a) * (n === 2 ? 0.36 : 0.46), Z = z + cos(a) * (n === 2 ? 0.36 : 0.46); if (hypot(X - PIT.x, Z - PIT.z) > STEPS + 0.2 && clear(X, Z, 1.7)) add(X, 0, Z, a + PI + any(-0.22, 0.22), q ? 'listen' : 'talk'); }
  // at the bar, along the rail upstairs, on the other tables' benches, and one behind the decks
  for (const q of [0, 7, 8]) { const z = -21.2 - (-5.25 + q * 1.3), x = HALL.x0 + 2.42 + 0.5; if (clear(x, z, 1.3)) add(x - KNEE, 0, z, -PI / 2 + any(-0.35, 0.35), 'stool'); }
  for (const x of [-7.7, -7.0, -4.4, -1.9, -1.2, 1.7, 4.2, 4.9, 8.2]) add(x, UP.y, UP.z + 0.5, PI + any(-0.5, 0.5), pick<Kind>(['glass', 'listen', 'talk'])); for (const z of [-13.3, -14.0, -17.2, -18.4]) add(UP.x + 0.5, UP.y, z, -PI / 2 + any(-0.5, 0.5), pick<Kind>(['glass', 'listen', 'talk']));
  TABLES.forEach(([x, z], q) => { if (q === 1) return; (q ? [0.55, 1.35, 2.5] : [0.7, 1.7, 2.6]).forEach((a, k) => add(x + sin(a) * (HIPS - KNEE), TERRACE.y, z + cos(a) * (HIPS - KNEE), a + PI, k === 1 ? 'seatTalk' : 'seat')); });
  for (const [x, z, turn, taken] of ROUND) taken.forEach((j, k) => { const a = turn + (j * PI) / 2; add(x + sin(a) * (CHAIR.d + 0.03 - KNEE), 0, z + cos(a) * (CHAIR.d + 0.03 - KNEE), a + PI + any(-0.08, 0.08), k % 2 ? 'seat' : 'seatTalk'); });
  add(0.05, 0.42, -28.4 - 0.72, 0.05, 'decks'); void HIGH; return o;
}
/** the middle of the floor opens round you, and everybody comes in towards it: how far out somebody stands who stood at d */
export const drawn = (d: number, close: number) => { const to = 0.96 + (d / PIT.r) * (PIT.r * 0.56); return d + (to - d) * close; };

/** somebody a soul can be: what they do, who they are */
interface Part { kind: Kind; who: number; kin: Kin; page: number }
/** four in five Thai, one in seven Black, a dash of white: everywhere, and most of all where the walk goes by */
const MIX: Record<Kin, number> = { thai: 1, black: 0.15, white: 0.05 };
export const beside = (s: Soul) => min(...LANE.map(([a, b]) => hypot(a - s.x, b - s.z)));
const facing8 = (s: Soul) => ((Math.round((s.turn / (PI * 2)) * 8) % 8) + 8) % 8, sizeOf = (p: number) => { const q = PAGES[p].size ?? 1; return q < 0.6 ? 0 : q > 1.2 ? 2 : 1; };
/** for how much of the time these two dance the same way */
const alike = (a: Soul, p: number, b: Soul, q: number) => { let n = 0; for (let t = 0; t < BEATS; t += 2) { const w = wayAt(PAGES[p], t + a.beat); if (w && w === wayAt(PAGES[q], t + b.beat)) n++; } return n / (BEATS / 2); };
/** do two people ever do the very same thing side by side: the same way, as big, and turned the same way? (club.test.ts: never within 2.5 m) */
export const twins = (a: Soul, p: Part, b: Soul, q: Part) => p.kind === 'dance' && q.kind === 'dance' && facing8(a) === facing8(b) && sizeOf(p.page) === sizeOf(q.page) && alike(a, p.page, b, q.page) > 0;
/** who is where: whoever is out least so far, nobody next to themselves or next to somebody who dances like them, and the mix kept near the walk and overall */
export function dressed<T extends Part>(all: Soul[], parts: T[]): (T | undefined)[] {
  const used = new Map<T, number>(), put: [Soul, T][] = [], out: (T | undefined)[] = all.map(() => undefined), many = { near: { thai: 0, black: 0, white: 0 }, all: { thai: 0, black: 0, white: 0 } }, order = all.map((s, i): [number, number] => [beside(s), i]).sort((a, b) => a[0] - b[0]);
  for (const [d, i] of order) { const s = all[i], k = s.kind.find((q) => parts.some((p) => p.kind === q)); if (!k) continue; let one: T | undefined, best = 1e9; const lists = d < 5 ? [many.near, many.all] : [many.all], by = put.map(([t, m]): [Soul, T, number] => [t, m, hypot(t.x - s.x, t.z - s.z)]).filter((q) => q[2] < 7);
    for (const l of parts) { if (l.kind !== k) continue; let q = (used.get(l) ?? 0) * 1.6 + ((s.own * 97 + l.page * 0.37) % 1) * 0.9; const g = PAGES[l.page]; if (d < CLOSE && g.ways?.includes('turner')) q += 60; if (s.still && g.ways && (g.size! > 1.2 || g.ways.some((w) => WAYS[w].feet !== 'none' || (WAYS[w] as { spin?: boolean }).spin))) q += 60; for (const c of lists) if (l.kin !== 'thai' && (c[l.kin] + 1) / (c.thai + c.black + c.white + 1) > MIX[l.kin] + 0.01) q += 40; if (d < 6 && STRANDS.has(l.who) && l.who !== LOCS) q += 30;
      const wide = g.ways ? max(0.6, ...g.ways.map((w) => ROOM[w] ?? 0.6)) * (g.size! > 1.2 ? 1.08 : g.size! < 0.6 ? 0.88 : 1) : 0.6; for (const [t, m, e] of by) { if (Math.abs(t.y - s.y) < 0.5 && e < wide) q += (wide - e) * 240; { const h = PAGES[m.page], o = h.ways ? max(0.6, ...h.ways.map((w) => ROOM[w] ?? 0.6)) * (h.size! > 1.2 ? 1.08 : h.size! < 0.6 ? 0.88 : 1) : 0.6; if (Math.abs(t.y - s.y) < 0.5 && e < o) q += (o - e) * 150; } if (m.who === l.who && e < 3.4) q += 90 / (0.4 + e); if (d < 6 && (l.who === AFRO || l.who === LOCS) && m.who === l.who) q += 60; if (e < 2.5 && l.kind === 'dance' && m.kind === 'dance') { const same = alike(s, l.page, t, m.page); q += same * 26; if (twins(s, l, t, m)) q += 120; } } if (q < best) { best = q; one = l; } }
    if (!one) continue; used.set(one, (used.get(one) ?? 0) + 1); put.push([s, one]); out[i] = one; for (const c of lists) c[one.kin]++; } return out;
}
