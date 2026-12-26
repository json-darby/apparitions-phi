// The maps: our own drawing, black glass and light. On the little one you are always in the same place and the city turns
// round you. The big one is the whole city from above, in dots: the coast, the river, every street, everywhere you can go.
import { banks, coast, extent, inside, named, doorOf, toFrame, type Frame, type Placed, type Pt, type View, type Want } from './chart';
import { LANE, OPEN, type Place, type Street, type Way, type World, type ZoneId } from './world';

export interface MapView { world: World; x: number; z: number; yaw: number; path: Street[]; s: number; dest: Place | null; time: number; label?: string; /** the next bend on the best way and how far off it is */ bend?: { way: Way; dist: number } | null }
type G = CanvasRenderingContext2D; type At = (x: number, z: number) => Pt;
const UI = '"Inter Variable", Inter, sans-serif', THAI = '"Noto Sans Thai Looped", "Inter Variable", sans-serif';
const WATER = '#0b1822', SHORE = 'rgba(116,170,206,0.5)', ROUTE = '#ffb03a';
/** the city's own two are the only streets with a colour of their own; the rest are grey light */
const TONE: Partial<Record<ZoneId, string>> = { milk: '#e9c3dc', heat: '#dc9a36', soi: '#474c54', market: '#4d5159', canal: '#4d5159', tunnel: '#5b616b', bridge: '#8f96a1', express: '#8f96a1' };
const lines = new WeakMap<World, { st: Street; p: Float32Array }[]>();
function shapes(w: World) { let v = lines.get(w); if (!v) { v = w.streets.filter((s) => s.dir > 0).map((st) => { const n = Math.ceil(st.L / 8), p = new Float32Array((n + 1) * 2); for (let i = 0; i <= n; i++) { const q = st.at((i / n) * st.L); p[i * 2] = q.x; p[i * 2 + 1] = q.z; } return { st, p }; }); lines.set(w, v); } return v; }

function water(g: G, w: World, at: At, thick: number) {
  const c = coast(w), trace = (p: Pt[], shut: boolean) => { g.beginPath(); p.forEach(([x, z], i) => { const [X, Y] = at(x, z); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); if (shut) g.closePath(); };
  g.fillStyle = WATER; trace(c.sea, true); g.fill(); trace(c.river, true); g.fill(); g.strokeStyle = SHORE; g.lineWidth = 0.8 * thick; trace(c.west, false); g.stroke(); trace(c.east, false); g.stroke(); const n = c.river.length / 2; trace(c.river.slice(0, n), false); g.stroke(); trace(c.river.slice(n), false); g.stroke();
}
function streets(g: G, w: World, at: At, k: number, thick: number, calm: boolean) {
  const run = (p: Float32Array) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) { const [X, Y] = at(p[i], p[i + 1]); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); } }, all = shapes(w), rank = (id: ZoneId) => (id === 'tunnel' ? 0 : OPEN(id) ? 3 : id === 'milk' || id === 'heat' ? 2 : 1);
  g.lineCap = 'round'; for (const pass of [0, 1, 2, 3]) for (const { st, p } of all) {
    const id = st.zone.id; if (rank(id) !== pass) continue; const wide = Math.max((LANE(id) ? 2 : 3) * thick, st.half * 2 * k); run(p);
    if (id === 'tunnel') { g.lineCap = 'butt'; g.setLineDash([5 * thick, 4 * thick]); g.lineWidth = wide * 0.7; g.strokeStyle = TONE.tunnel!; g.stroke(); g.setLineDash([]); g.lineCap = 'round'; continue; }
    if (pass === 3) { g.lineWidth = wide + 3 * thick; g.strokeStyle = '#050608'; g.stroke(); g.lineWidth = wide; g.strokeStyle = TONE[id]!; g.stroke(); g.lineWidth = Math.max(0.8 * thick, wide - 2 * thick); g.strokeStyle = '#1c1f24'; g.stroke(); continue; } // a deck in the air: two rails
    g.lineWidth = wide; g.strokeStyle = TONE[id] ?? '#5a606a'; g.globalAlpha = calm && pass === 2 ? 0.6 : 1; g.stroke(); g.globalAlpha = 1;
    if (id === 'skytrain') { g.lineCap = 'butt'; g.setLineDash([1.6 * thick, 3.4 * thick]); g.lineWidth = 1.3 * thick; g.strokeStyle = '#c4d4e8'; g.stroke(); g.setLineDash([]); g.lineCap = 'round'; }
  }
}
/** the best way: a solid line of light with dots running along it */
function way(g: G, path: Street[], s: number, dest: Place, at: At, thick: number, time: number) {
  const last = path.length - 1; if (last < 0) return; g.lineCap = g.lineJoin = 'round'; g.beginPath(); let first = true;
  path.forEach((st, i) => { const a = i === 0 ? s : 0, b = i === last ? dest.s : st.L, n = Math.max(2, Math.ceil(Math.abs(b - a) / 7)); for (let q = 0; q <= n; q++) { const p = st.at(a + ((b - a) * q) / n), [X, Y] = at(p.x, p.z); if (first) { g.moveTo(X, Y); first = false; } else g.lineTo(X, Y); } });
  g.strokeStyle = 'rgba(5,6,8,0.85)'; g.lineWidth = 7.6 * thick; g.stroke(); g.strokeStyle = 'rgba(255,176,58,0.26)'; g.lineWidth = 11 * thick; g.stroke(); g.strokeStyle = ROUTE; g.lineWidth = 4.6 * thick; g.stroke();
  g.fillStyle = '#fff6e4'; let d = (time * 26) % 30; for (let i = 0; i <= last; i++) { const st = path[i], a = i === 0 ? s : 0, b = i === last ? dest.s : st.L; for (; d < b - a; d += 30) { const q = st.at(a + d), [X, Y] = at(q.x, q.z); g.beginPath(); g.arc(X, Y, 1.5 * thick, 0, 7); g.fill(); } d -= b - a; }
}
function you(g: G, X: number, Y: number, turn: number, thick: number) { g.save(); g.translate(X, Y); g.rotate(turn); g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.arc(0, 0, 13 * thick, 0, 7); g.fill(); g.beginPath(); g.moveTo(0, -9.5 * thick); g.lineTo(6.8 * thick, 7.4 * thick); g.lineTo(0, 3.8 * thick); g.lineTo(-6.8 * thick, 7.4 * thick); g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = '#050608'; g.lineWidth = 2.4 * thick; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); }
function goal(g: G, X: number, Y: number, thick: number, time: number, still = false) { const p = still ? 0.4 : (time * 0.8) % 1; g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - p)})`; g.lineWidth = 1.6 * thick; g.beginPath(); g.arc(X, Y, (5 + 9 * p) * thick, 0, 7); g.stroke(); g.fillStyle = '#050608'; g.beginPath(); g.arc(X, Y, 7 * thick, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(X, Y, 5 * thick, 0, 7); g.fill(); g.fillStyle = ROUTE; g.beginPath(); g.arc(X, Y, 2.6 * thick, 0, 7); g.fill(); }

interface Box { X: number; Y: number; ex: number; ey: number }
/** the little map only: the names of the streets round you, upright, lying along them, and none that would not fit */
function streetNames(g: G, w: World, at: At, k: number, W: number, H: number, t: number, keep: Box[], here: Street, path: Pt[]) {
  const size = 9.6 * t, put: Box[] = [...keep]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${size}px ${UI}`;
  const all = named(w).sort((a, b) => Number(b.st === here.base) - Number(a.st === here.base));
  for (const n of all) {
    const wide = g.measureText(n.name).width, half = wide / 2 + 5 * t; if (wide > n.st.L * k * 0.92) continue; let best: (Box & { a: number; d: number }) | null = null;
    for (let u = 0.06; u <= 0.94; u += 0.04) for (const side of [1, -1]) { const p = n.st.at(n.st.L * u), q = n.st.at(Math.min(n.st.L, n.st.L * u + 6)), [X0, Y0] = at(p.x, p.z), [X1, Y1] = at(q.x, q.z); let a = Math.atan2(Y1 - Y0, X1 - X0); if (a > Math.PI / 2) a -= Math.PI; else if (a <= -Math.PI / 2) a += Math.PI; const lift = side * (Math.max(3 * t, n.st.half * k) + size * 0.8), X = X0 + Math.sin(a) * lift, Y = Y0 - Math.cos(a) * lift, ex = Math.abs(Math.cos(a)) * half + Math.abs(Math.sin(a)) * size * 0.6, ey = Math.abs(Math.sin(a)) * half + Math.abs(Math.cos(a)) * size * 0.6; if (X < ex + 2 * t || X > W - ex - 2 * t || Y < ey + 2 * t || Y > H - ey - 2 * t) continue; if (put.some((c) => Math.abs(c.X - X) < ex + c.ex && Math.abs(c.Y - Y) < ey + c.ey) || path.some(([x, y]) => { const dx = x - X, dy = y - Y; return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < half + 2 * t && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < size * 0.6 + 2.4 * t; })) continue; const d = Math.hypot(X - W / 2, Y - H * 0.45) + (side < 0 ? 4 * t : 0); if (!best || d < best.d) best = { X, Y, ex, ey, a, d }; }
    if (!best) continue; put.push(best); g.save(); g.translate(best.X, best.Y); g.rotate(best.a); g.lineJoin = 'round'; g.lineWidth = 3.2 * t; g.strokeStyle = 'rgba(5,6,8,0.92)'; g.strokeText(n.name, 0, 0); g.fillStyle = n.zone === 'milk' ? '#ffdcf0' : n.zone === 'heat' ? '#ffc766' : '#c3c9d2'; g.fillText(n.name, 0, 0); g.restore();
  }
}
/** the next bend, top left: its arrow and the metres to it. The word for it is yours to say */
function bend(g: G, b: { way: Way; dist: number }, t: number) {
  const m = b.dist > 95 ? Math.round(b.dist / 50) * 50 : Math.max(0, Math.round(b.dist / 10) * 10), say = m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`; g.save(); g.font = `650 ${12.4 * t}px ${UI}`; g.textAlign = 'left'; g.textBaseline = 'middle'; const w = g.measureText(say).width, x = 6 * t, y = 6 * t, h = 22 * t;
  g.fillStyle = 'rgba(5,6,8,0.88)'; g.beginPath(); g.roundRect(x, y, w + 34 * t, h, 7 * t); g.fill(); g.fillStyle = '#fff'; g.fillText(say, x + 26 * t, y + h / 2 + 0.6 * t); g.translate(x + 14 * t, y + h / 2); if (b.way === 'left') g.scale(-1, 1);
  g.strokeStyle = ROUTE; g.lineWidth = 2.3 * t; g.lineCap = g.lineJoin = 'round'; g.beginPath(); if (b.way === 'straight') { g.moveTo(0, 6 * t); g.lineTo(0, -6 * t); g.moveTo(-4 * t, -2 * t); g.lineTo(0, -6 * t); g.lineTo(4 * t, -2 * t); } else { g.moveTo(-4.5 * t, 6 * t); g.lineTo(-4.5 * t, 0); g.quadraticCurveTo(-4.5 * t, -3 * t, -1.5 * t, -3 * t); g.lineTo(5.5 * t, -3 * t); g.moveTo(2 * t, -6.6 * t); g.lineTo(5.6 * t, -3 * t); g.lineTo(2 * t, 0.6 * t); } g.stroke(); g.restore();
}

/** `r`: metres from you to the top edge. Heading is up unless `north`, which shows the whole city */
export function drawMap(g: G, w: number, h: number, m: MapView, o: { r?: number; north?: boolean; thick?: number; bg?: string; places?: Place[]; pad?: number; still?: boolean; /** the little map on the glass: roofs under the streets, names along them, the next bend */ rich?: boolean; ground?: Ground | null } = {}) {
  const north = !!o.north, t = o.thick ?? 1; let k: number, cx: number, cy: number, ox = m.x, oz = m.z, a = -m.yaw;
  if (north) { const [x0, x1, z0, z1] = extent(m.world), pad = o.pad ?? 26; k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (z1 - z0)); cx = w / 2; cy = h / 2; ox = (x0 + x1) / 2; oz = (z0 + z1) / 2; a = 0; } else { k = (h * 0.7) / (o.r ?? 210); cx = w / 2; cy = h * 0.7; }
  const ca = Math.cos(a), sa = Math.sin(a), at: At = (x, z) => { const dx = x - ox, dz = z - oz; return [cx + (dx * ca + dz * sa) * k, cy - (-dx * sa + dz * ca) * k]; };
  g.save(); if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); } g.lineJoin = 'round'; if (o.rich) { const v = g.createRadialGradient(cx, cy, 0, cx, cy, h * 0.9); v.addColorStop(0, '#15181d'); v.addColorStop(1, '#090a0d'); g.fillStyle = v; g.fillRect(0, 0, w, h); } water(g, m.world, at, t); if (o.ground) { const G0 = o.ground, q = k / G0.S; g.save(); g.translate(cx, cy); g.rotate(a); g.scale(q, q); g.translate(-(ox - G0.x0) * G0.S, -(G0.z1 - oz) * G0.S); g.globalAlpha = 0.85; g.drawImage(G0.pic, 0, 0); g.restore(); } streets(g, m.world, at, k, t * (north ? 1 : 1.5), !!m.dest);
  if (m.dest) way(g, m.path, m.s, m.dest, at, t, o.still ? 0 : m.time);
  const taken: Box[] = [{ X: cx, Y: cy, ex: 13 * t, ey: 13 * t }]; for (const pl of o.places ?? []) { if (pl.id === m.dest?.id) continue; const q = doorOf(pl), [X, Y] = at(q.x, q.z); if (X < 0 || Y < 0 || X > w || Y > h) continue; taken.push({ X, Y, ex: 5 * t, ey: 5 * t }); g.fillStyle = '#050608'; g.beginPath(); g.arc(X, Y, 4.6 * t, 0, 7); g.fill(); g.fillStyle = o.rich ? '#f2f2f2' : ROUTE; g.beginPath(); g.arc(X, Y, 2.8 * t, 0, 7); g.fill(); }
  if (m.dest) { const q = doorOf(m.dest); let [X, Y] = at(q.x, q.z); const e = 15 * t; X = Math.min(w - e, Math.max(e, X)); Y = Math.min(h - e, Math.max(e, Y)); if (o.rich && m.bend && X < 84 * t && Y < 46 * t) Y = 46 * t; taken.push({ X, Y, ex: 11 * t, ey: 11 * t }); goal(g, X, Y, t, m.time, o.still); }
  const [X, Y] = north ? at(m.x, m.z) : [cx, cy]; if (o.rich) { if (m.bend) taken.push({ X: 42 * t, Y: 17 * t, ex: 40 * t, ey: 13 * t }); const line: Pt[] = []; if (m.dest) m.path.forEach((st, i) => { const a0 = i ? 0 : m.s, b0 = i === m.path.length - 1 ? m.dest!.s : st.L; for (let q = a0; q <= b0; q += 9) { const p = st.at(q), v = at(p.x, p.z); if (v[0] > 0 && v[1] > 0 && v[0] < w && v[1] < h) line.push(v); } }); streetNames(g, m.world, at, k, w, h, t, taken, m.path[0], line); } you(g, X, Y, north ? m.yaw : 0, t); if (o.rich && m.bend) bend(g, m.bend, t); g.restore(); return at;
}

// ------------------------------------------------------------------ the big one
/** The ground under the big map: land as dim lights, houses along every street, water as glints. Drawn once, a slice at a
 *  time so nothing stutters. One canvas, `S` pixels to a metre, its corner at x0, z1. */
export interface Ground { pic: HTMLCanvasElement; x0: number; z1: number; S: number }
export async function ground(w: World, rest: () => Promise<void> = () => new Promise((r) => setTimeout(r, 12))): Promise<Ground> {
  const [ex0, ex1, ez0, ez1] = extent(w), S = 1.4, M = 330, x0 = ex0 - M, x1 = ex1 + M, z0 = ez0 - M, z1 = ez1 + M, pic = document.createElement('canvas'); pic.width = Math.round((x1 - x0) * S); pic.height = Math.round((z1 - z0) * S); const g = pic.getContext('2d')!;
  let seed = 11; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), dot = (x: number, z: number, c: string, a: number, d = 1.2) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect((x - x0) * S, (z1 - z) * S, d, d); };
  // how far every spot is from a street
  const C = 10, nx = Math.ceil((x1 - x0) / C), nz = Math.ceil((z1 - z0) / C), far = new Float32Array(nx * nz).fill(1e9), R = 26; for (const s of w.streets) if (s.dir > 0 && s.zone.id !== 'bridge' && s.zone.id !== 'tunnel' && s.zone.id !== 'express') for (let q = 0; q < s.L; q += 12) { const p = s.at(q), i0 = Math.round((p.x - x0) / C), j0 = Math.round((p.z - z0) / C); for (let j = Math.max(0, j0 - R); j <= Math.min(nz - 1, j0 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(nx - 1, i0 + R); i++) { const d = Math.hypot(i * C + x0 - p.x, j * C + z0 - p.z); if (d < far[j * nx + i]) far[j * nx + i] = d; } }
  await rest(); const c = coast(w);
  for (let j = 0; j < nz; j++) {
    const z = z0 + j * C, [b0, b1] = banks(z); for (let i = 0; i < nx; i++) {
      const x = x0 + i * C, rim = Math.min(1, Math.min(i, nx - 1 - i, j, nz - 1 - j) / 16), wet = (z > -506 && x > b0 && x < b1) || inside(c.sea, x, z), d = far[j * nx + i];
      if (wet) { const v = Math.sin(x * 0.043 + z * 0.021) * Math.sin(z * 0.06 - x * 0.013), a = (0.16 + 0.7 * Math.max(0, v)) * rim; dot(x + r() * C, z + r() * C, '#6fb4da', a, 1.5); continue; }
      if (d < 17) continue; const live = Math.max(0, 1 - Math.max(0, d - 60) / 200); for (let n = 0; n < 5; n++) { if (r() > live) continue; const lit = r() < 0.1; dot(x + r() * C, z + r() * C, lit ? '#ffc98a' : '#9aabc4', lit ? 0.95 : 0.38, lit ? 1.7 : 1.4); }
    }
    if (j % 24 === 23) await rest();
  }
  // a row of roofs down both sides of every street, set back from the kerb, none in the water or across a corner
  for (const s of w.streets) { if (s.dir < 0 || OPEN(s.zone.id) || s.zone.id === 'tunnel') continue; const loud = s.zone.id === 'heat' ? '#ffbe52' : s.zone.id === 'milk' ? '#ffd9f0' : s.zone.id === 'neon' ? '#ff86ae' : null; for (const side of [-1, 1]) for (let q = Math.max(24, s.from.face + 6); q < s.L - Math.max(24, s.to.face + 6);) { const wide = 7 + r() * 9, deep = 9 + r() * 9, a = s.world(side * (s.face + 2 + deep / 2), 0, q + wide / 2); q += wide + 2 + (r() < 0.12 ? 9 : 0); if (side === s.water || inside(c.sea, a.x, a.z)) continue;
    g.save(); g.translate((a.x - x0) * S, (z1 - a.z) * S); g.rotate(a.yaw); g.globalAlpha = 0.85; g.fillStyle = '#14171c'; g.fillRect((-deep / 2) * S, (-wide / 2) * S, deep * S, wide * S); g.globalAlpha = loud ? 0.7 : 0.42; g.strokeStyle = loud ?? '#93a0b4'; g.lineWidth = 0.9; g.strokeRect((-deep / 2) * S, (-wide / 2) * S, deep * S, wide * S); if (r() < 0.45) { g.globalAlpha = 0.85; g.fillStyle = loud ?? '#ffc98a'; g.fillRect((r() - 0.6) * deep * 0.6 * S, (r() - 0.5) * wide * 0.6 * S, 1.8, 1.8); } g.restore(); } }
  g.globalAlpha = 1; return { pic, x0, z1, S };
}

export interface ChartState { view: View; frame: Frame; ground: Ground | null; /** 0 to 1 as the ground comes up */ up: number; items: (Want & { thai: string; roman: string })[]; at: Map<string, Placed>; picked: string | null; still?: boolean }
export const labelFont = (d: number, roomy: boolean) => ({ thai: `500 ${(roomy ? 16 : 15) * d}px ${THAI}`, roman: `500 ${(roomy ? 12.5 : 12) * d}px ${UI}`, h: (roomy ? 38 : 36) * d });
/** d: device pixels to a page pixel. Everything in the state is in page pixels */
export function drawChart(g: G, d: number, m: MapView, c: ChartState, roomy: boolean) {
  const { view: v, frame: f } = c, at: At = (x, z) => toFrame(v, f, x, z); g.save(); g.scale(d, d); g.fillStyle = '#08090b'; g.fillRect(0, 0, f.w, f.h); g.lineJoin = 'round'; water(g, m.world, at, 1);
  if (c.ground) { const [X, Y] = at(c.ground.x0, c.ground.z1), k = v.k / c.ground.S; g.globalAlpha = c.up; g.imageSmoothingEnabled = true; g.drawImage(c.ground.pic, X, Y, c.ground.pic.width * k, c.ground.pic.height * k); g.globalAlpha = 1; }
  streets(g, m.world, at, v.k, 1, !!m.dest); if (m.dest) way(g, m.path, m.s, m.dest, at, 1, c.still ? 0 : m.time);
  const taken: { x: number; y: number; w: number; h: number }[] = [...c.at.values()].map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h })).concat([{ x: f.w - 76, y: f.h - 72, w: 76, h: 72 }, { x: f.w - 76, y: 0, w: 76, h: 70 }]), clash = (b: { x: number; y: number; w: number; h: number }) => taken.some((q) => b.x < q.x + q.w && q.x < b.x + b.w && b.y < q.y + q.h && q.y < b.y + b.h) || c.items.some((i) => i.x > b.x - 7 && i.x < b.x + b.w + 7 && i.y > b.y - 7 && i.y < b.y + b.h + 7);
  /** a name fades as it reaches the edge of the frame, so none is ever cut in half */
  const seen = (b: { x: number; y: number; w: number; h: number }) => Math.min(1, Math.max(0, (Math.min(b.x, b.y, f.w - b.x - b.w, f.h - b.y - b.h) + 2) / 12));
  // names of streets, lying along them, only where there is room for the whole name
  g.textAlign = 'center'; g.textBaseline = 'middle'; for (const n of named(m.world)) {
    const own = n.zone === 'milk' || n.zone === 'heat', size = own ? 12 : 11; g.font = `${own ? 700 : 600} ${size}px ${UI}`; const text = n.name, W = g.measureText(text).width + text.length * 0.3; if (W > n.st.L * v.k - (own ? 14 : 26)) continue;
    for (const u of [0.5, 0.3, 0.7]) { const p = n.st.at(n.st.L * u); let a = p.yaw - Math.PI / 2; a = Math.atan2(Math.sin(a), Math.cos(a)); if (a > Math.PI / 2 + 0.02) a -= Math.PI; if (a < -Math.PI / 2 + 0.02) a += Math.PI; const lift = Math.max(1.5, n.st.half * v.k) + size * 0.72 + 2, [X0, Y0] = at(p.x, p.z), X = X0 + Math.sin(a) * lift, Y = Y0 - Math.cos(a) * lift, bw = Math.abs(Math.cos(a)) * W + Math.abs(Math.sin(a)) * size, bh = Math.abs(Math.sin(a)) * W + Math.abs(Math.cos(a)) * size, b = { x: X - bw / 2, y: Y - bh / 2, w: bw, h: bh }; const a1 = seen(b); if (!a1 || clash(b)) continue; taken.push(b);
      g.save(); g.globalAlpha = a1; g.translate(X, Y); g.rotate(a); g.lineWidth = 3.6; g.strokeStyle = 'rgba(5,6,8,0.92)'; g.strokeText(text, 0, 0); g.fillStyle = n.zone === 'milk' ? '#ffdcf0' : n.zone === 'heat' ? '#ffc766' : '#a9b0bb'; g.fillText(text, 0, 0); g.restore(); break; }
  }
  for (const [text, x, z] of [['THE BAY', 40, 210], ['THE RIVER', 600, 560]] as [string, number, number][]) { g.font = `600 11px ${UI}`; g.save(); (g as unknown as { letterSpacing: string }).letterSpacing = '2.2px'; const [X, Y] = at(x, z), W = g.measureText(text).width, b = { x: X - W / 2, y: Y - 7, w: W, h: 14 }; if (seen(b) && !clash(b)) { g.globalAlpha = seen(b); g.fillStyle = '#6f9fbe'; g.fillText(text, X, Y); } g.restore(); }
  // everywhere you can go
  const F = labelFont(1, roomy); for (const i of c.items) { const p = c.at.get(i.id), on = i.id === c.picked; if (p && (on || seen(p))) { g.globalAlpha = on ? 1 : seen(p); if (p.slot >= 8) { g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(i.x, i.y); g.lineTo(Math.min(p.x + p.w, Math.max(p.x, i.x)), Math.min(p.y + p.h, Math.max(p.y, i.y))); g.stroke(); } g.fillStyle = on ? '#f2f2f2' : 'rgba(5,6,8,0.8)'; g.beginPath(); g.roundRect(p.x, p.y, p.w, p.h, 7); g.fill(); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = on ? '#050505' : '#f4f4f4'; g.font = F.thai; g.fillText(i.thai, p.x + 7, p.y + p.h * 0.48); g.fillStyle = on ? '#2a2a2a' : '#c9ccd1'; g.font = F.roman; g.fillText(i.roman, p.x + 7, p.y + p.h * 0.86); g.globalAlpha = 1; }
    if (on || m.dest?.id === i.id) goal(g, i.x, i.y, 1, m.time, c.still); else { g.fillStyle = '#050608'; g.beginPath(); g.arc(i.x, i.y, 6, 0, 7); g.fill(); g.fillStyle = '#f2f2f2'; g.beginPath(); g.arc(i.x, i.y, 3.8, 0, 7); g.fill(); } }
  const [X, Y] = at(m.x, m.z); you(g, X, Y, m.yaw, 1.05); g.restore();
}

/** time left, or how far over: 1:05, then +0:07 */
export const clock = (s: number) => { const v = Math.floor(Math.abs(s < 0 ? s - 0.999 : s)); return `${s < 0 && v > 0 ? '+' : ''}${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
/** what is on the bars: the phone with the map on it, and the dials */
export function drawPanel(g: G, m: MapView, kmh: number, left: number | null, blink: -1 | 0 | 1, time: string) {
  g.save(); g.beginPath(); g.rect(0, 0, 512, 256); g.clip(); drawMap(g, m.dest ? 316 : 512, 256, m, { r: 150, thick: 2.6, bg: '#07080a' }); if (m.dest) { g.fillStyle = '#101215'; g.fillRect(316, 0, 196, 256); g.textAlign = 'center'; g.fillStyle = '#fff'; const say = left === null ? '' : clock(left); g.font = `600 ${say.length > 4 ? 82 : 104}px ${UI}`; g.fillText(say, 414, 132, 180); g.fillStyle = '#b9bcc0'; g.font = `600 34px ${UI}`; if (left !== null) g.fillText(left < 0 ? 'over' : 'to go', 414, 186); } g.restore();
  g.save(); g.translate(0, 256); g.fillStyle = '#060607'; g.fillRect(0, 0, 512, 256); const cx = 256, cy = 236, R = 196; g.lineCap = 'butt'; g.textAlign = 'center';
  for (let i = 0; i <= 28; i++) { const a = Math.PI * (1.08 + (i / 28) * 0.84), big = i % 4 === 0, r0 = R - (big ? 26 : 14), hot = i > 22; g.strokeStyle = hot ? '#e0452c' : '#d9d2c4'; g.lineWidth = big ? 5 : 2.5; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); if (big) { g.fillStyle = '#9c968a'; g.font = `600 21px ${UI}`; g.fillText(String(i * 5), cx + Math.cos(a) * (R - 48), cy + Math.sin(a) * (R - 48) + 8); } }
  const a = Math.PI * (1.08 + Math.min(1, kmh / 140) * 0.84); g.strokeStyle = '#ff5a34'; g.lineWidth = 7; g.beginPath(); g.moveTo(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66); g.lineTo(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6)); g.stroke(); g.fillStyle = '#ffe9c8'; g.font = `600 74px ${UI}`; g.fillText(String(Math.round(kmh)), cx, 216); g.font = `500 20px ${UI}`; g.fillStyle = '#8f897d'; g.fillText('km/h', cx, 242);
  g.fillStyle = '#ffe9c8'; g.font = `600 26px ${UI}`; g.fillText(time, 452, 60); for (const s of [-1, 1]) { g.fillStyle = blink === s ? '#4dff86' : '#17301f'; const x = s < 0 ? 46 : 96; g.beginPath(); g.moveTo(x + s * 13, 52); g.lineTo(x - s * 9, 36); g.lineTo(x - s * 9, 68); g.fill(); } g.restore();
}
