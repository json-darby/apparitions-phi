// The map tells the truth: what the signs, the maps and the arrows say is checked against the streets themselves.
import { describe, expect, it } from 'vitest';
import { airSpot, banks, coast, doorOf, inside, layout, limits, named, nameless, OPENING, reveal, settle, sheet, signsFor, toFrame, type View, type Want } from './chart';
import { readFileSync } from 'node:fs';
import { ADS, buildCity, WIDE } from './city';
import { Ride } from './ride';
import { places, World, type Street, type Way } from './world';

const w = new World(), all = places(w), out = (s: Street, end: boolean) => s.at(end ? s.L - 2 : 2).yaw, turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

describe('the map tells the truth', () => {
  it('left is left, right is right and straight on is straight on, at every junction from every side', () => {
    const bad: string[] = []; for (const s of w.streets) for (const way of w.ways(s)) { const n = w.next(s, way)!, d = turn(out(s, true), out(n, false)), want = way === 'left' ? -Math.PI / 2 : way === 'right' ? Math.PI / 2 : 0; if (Math.abs(turn(want, d)) > 0.2) bad.push(`${s.a.id}>${s.b.id} ${way} ${d.toFixed(2)}`); } expect(bad).toEqual([]);
  });
  it('a road sign never points to a place another turn reaches sooner, never names one twice, and is never empty', () => {
    const bad: string[] = []; for (const s of w.streets) { const rows = signsFor(w, all, s); if (!rows.length) bad.push(`${s.a.id}>${s.b.id} empty`); if (new Set(rows.map((r) => r.place.id)).size !== rows.length) bad.push(`${s.a.id}>${s.b.id} twice`); for (const r of rows) { const n = w.next(s, r.way)!, t = (v: Way) => w.lead(w.next(s, v)!, 1, r.place.street, r.place.s).time; for (const v of w.ways(s)) if (v !== r.way && t(v) + (v === 'right' ? 2 : 0) + 0.5 < t(r.way) + (r.way === 'right' ? 2 : 0)) bad.push(`${s.a.id}>${s.b.id} says ${r.way} to ${r.place.id}, ${v} is sooner (${t(v).toFixed(0)} < ${t(r.way).toFixed(0)})`); if (!n) bad.push('no such way'); } } expect(bad).toEqual([]);
  });
  it('following the arrows of the best way brings you to the door, from every street to every place', () => {
    const bad: string[] = []; for (const from of w.streets) for (const p of all) { let s = from, at = 5, k = 0; for (; k < 30; k++) { const r = w.lead(s, at, p.street, p.s); if (r.path.length < 2) break; const way = w.way(s, r.path[1]); if (!way) { bad.push(`${from.index} ${p.id} no arrow`); break; } s = w.next(s, way)!; at = 5; } if (s !== p.street || k > 16) bad.push(`${from.a.id}>${from.b.id} to ${p.id}: ${k} turns`); } expect(bad).toEqual([]);
  });
  it('every place stands at its own dot: on its own street, on land, its door on no other road', () => {
    const c = coast(w), bad: string[] = []; for (const p of all) { const d = doorOf(p), [b0, b1] = banks(d.z), wet = inside(c.sea, d.x, d.z) || (d.x > b0 && d.x < b1); if (wet) bad.push(`${p.id} in the water`); for (const s of w.streets) { if (s.dir < 0) continue; for (let q = 0; q <= s.L; q += 4) { const e = s.at(q), away = Math.hypot(e.x - d.x, e.z - d.z); if (away < s.half + 0.5) { bad.push(`${p.id} on the road ${s.a.id}>${s.b.id}`); break; } if (s !== p.street.base && away < 14) { bad.push(`${p.id} nearer ${s.a.id}>${s.b.id}`); break; } } } } expect(bad).toEqual([]);
  });
  it('the sea and the river are on the side the streets say they are', () => {
    const c = coast(w), bad: string[] = []; for (const s of w.streets) if (s.dir > 0 && s.water) for (const u of [0.3, 0.5, 0.7]) { const wet = (side: number) => { for (let x = s.face + 4; x < s.face + 60; x += 4) { const p = s.world(side * x, 0, s.L * u), [b0, b1] = banks(p.z); if (inside(c.sea, p.x, p.z) || (p.x > b0 && p.x < b1)) return true; } return false; }; if (s.zone.id !== 'canal' && !wet(s.water)) bad.push(`${s.a.id}>${s.b.id} no water at ${u}`); if (wet(-s.water)) bad.push(`${s.a.id}>${s.b.id} water on the land side at ${u}`); } expect(bad).toEqual([]);
  });
  it('every street has a name of its own, and no two share one', () => {
    const n = named(w); expect(new Set(n.map((q) => q.st.index)).size).toBe(n.length); expect(new Set(n.map((q) => q.name)).size).toBe(n.length); const have = new Set(n.map((q) => q.st)); expect(w.streets.filter((s) => s.dir > 0 && !have.has(s)).map((s) => `${s.a.id}>${s.b.id}`)).toEqual([]);
  });
});

describe('what is said never lies across the road sign', () => {
  it('from the moment it forms until it is gone, at any distance, speed and shape of screen', () => {
    const bad: string[] = []; for (const size of [9.5, 12, 15]) for (let d = 5; d < 125; d += 3) for (const v of [2, 9, 16]) { const p = airSpot(0, 24 + Math.min(14, v), d, size); for (let t = 0; t < 2.2; t += 0.1) { const e = 1.7, w = p.z - v * t, b = d - v * t; if (w < 3 || b < 3) break; const lo = (p.y - e) / w, hi = (p.y + p.size * 0.375 - e) / w, bl = (5.15 - e) / b, bh = (7.45 - e) / b; if (lo < bh - 0.004 && hi > bl + 0.004) { bad.push(`size ${size} board ${d} speed ${v} at ${t.toFixed(1)}`); break; } } } expect(bad).toEqual([]);
  });
});

describe('the map opens on names you can read', () => {
  it('shows the name of every place whose dot is in sight, wherever you are, on a phone either way up', () => {
    const e = sheet(w), items: Want[] = all.map((p) => { const d = doorOf(p); return { id: p.id, x: d.x, y: -d.z, w: 112, h: 36 }; }), cut: string[] = [];
    for (const [W, H] of [[390, 714], [592, 390]]) for (const p of all) { const f = { w: W, h: H, top: 0, bottom: 0 }, k = Math.max(0.56, limits(e, f).least), list = items.map((i) => ({ ...i, x: i.x * k, y: i.y * k })), me = p.street.at(p.s), at = layout(list, undefined, [], [{ x: me.x * k - 13, y: -me.z * k - 13, w: 26, h: 26 }], [], { x: e[0] * k - 24, y: -e[3] * k - 10, w: (e[1] - e[0]) * k + 48, h: (e[3] - e[2]) * k + 20 }); const seen = (v: View) => [...at.values()].filter((b) => { const x = b.x + W / 2 - v.x * k, y = b.y + H / 2 + v.z * k; return x >= 0 && y >= 0 && x + b.w <= W && y + b.h <= H; }).length, a = settle({ x: me.x, z: me.z, k }, e, f), b = reveal(a, e, f, list, at, [me.x, me.z]); if (seen(b) < seen(a)) cut.push(`${p.id} ${W}: ${seen(a)} > ${seen(b)}`); const [X, Y] = toFrame(b, f, me.x, me.z); if (X < 40 || Y < 40 || X > W - 40 || Y > H - 40) cut.push(`${p.id} ${W}: you are at the edge`); } expect(cut).toEqual([]);
  });
  it('leaves no dot in sight without its name, wherever you are, on a phone either way up, a tablet or a desktop', () => {
    const e = sheet(w), bare: string[] = [];
    for (const wide of [84, 112]) for (const [W, H] of [[390, 714], [592, 390], [820, 1050], [1180, 690], [1100, 860]]) for (const p of all) {
      const items: Want[] = all.map((q) => { const d = doorOf(q); return { id: q.id, x: d.x, y: -d.z, w: wide, h: 36 }; }), f = { w: W, h: H, top: 0, bottom: 0 }, least = limits(e, f).least, k0 = Math.max(0.56, least), me = p.street.at(p.s); let few: string[] = ['none tried'];
      for (const by of OPENING) {
        const k = Math.max(least, k0 * by), list = items.map((i) => ({ ...i, x: i.x * k, y: i.y * k })), at = layout(list, undefined, [], [{ x: me.x * k - 13, y: -me.z * k - 13, w: 26, h: 26 }], [], { x: e[0] * k - 24, y: -e[3] * k - 10, w: (e[1] - e[0]) * k + 48, h: (e[3] - e[2]) * k + 20 });
        const n = nameless(reveal(settle({ x: me.x, z: me.z, k }, e, f), e, f, list, at, [me.x, me.z]), f, list, at); if (few[0] === 'none tried' || n.length < few.length) few = n; if (!n.length) break;
      }
      if (few.length) bare.push(`${p.id} ${W}x${H} names ${wide}: ${few.join(' ')}`);
    }
    expect(bare).toEqual([]);
  });
});

describe('every place can really be driven to', () => {
  const none = { steer: 0, gas: 0, brake: 0 };
  it('from three other places each, on the arrows alone: it stops at the door, on the way and in the distance the map gave', () => {
    const bad: string[] = [], far: number[] = []; all.forEach((to, n) => { for (const from of [all[(n + 1) % 12], all[(n + 4) % 12], all[(n + 7) % 12]]) {
      const r = new Ride(w, { st: from.street, s: from.s }, 5), name = `${from.id} to ${to.id}`; r.density = 0; r.cars = []; r.go(); const plan = w.lead(from.street, from.s, to.street, to.s), went: Street[] = [r.st]; let run = 0, k = 0;
      for (; k < 60 * 240 && !r.stopped; k++) { if (r.halt !== null) { r.step(1 / 60, none); run += r.v / 60; continue; } const lead = w.lead(r.st, r.s, to.street, to.s); if (lead.path.length > 1) { r.soft = null; r.next = w.way(r.st, lead.path[1]); } else { const e = to.s - r.s; r.soft = e < 75 && e > 0 ? to.s : null; if (e < 32) r.halt = to.s; } r.step(1 / 60, none); run += r.v / 60; if (went[went.length - 1] !== r.st) went.push(r.st); }
      if (!r.stopped || r.st !== to.street || Math.abs(r.s - to.s) > 1.4) bad.push(`${name}: never got there (${(k / 60).toFixed(0)} s, on ${r.st.a.id}>${r.st.b.id} ${r.s.toFixed(0)}/${to.s.toFixed(0)})`); else { if (went.map((s) => s.index).join() !== plan.path.map((s) => s.index).join()) bad.push(`${name}: another way than the map drew`); far.push(run / plan.dist); if (Math.abs(run / plan.dist - 1) > 0.08) bad.push(`${name}: ${run.toFixed(0)} m, the map said ${plan.dist.toFixed(0)}`); } } }); expect(bad).toEqual([]); expect(far.length).toBe(36);
  }, 60000);
});

describe('what stands at a place is what the map calls it', () => {
  const city = buildCity(w), WANT: Record<string, [string, string?]> = { hotel: ['tower0', 'โรงแรม'], hospital: ['tower4', 'โรงพยาบาล'], apartment: ['tower3', 'อพาร์ตเมนต์'], temple: ['temple', 'วัด'], spa: ['house3', 'นวดไทย'], bar: ['house4', 'บาร์เบียร์'], coffee: ['house5', 'กาแฟ'], pharmacy: ['house1', 'ร้านยา'], restaurant: ['house12', 'ร้านอาหาร'], market: ['archMarket', 'ตลาด'], pier: ['jetty', 'ท่าเรือ'], beach: ['beachGate', 'ชายหาด'] };
  it('at its door, on its own side, with its own word on a sign that is really hung', () => {
    const bad: string[] = []; for (const p of all) { const [thing, word] = WANT[p.kind], z = p.street.z(p.s), side = p.street.dir > 0 ? -1 : 1, t = (city.things[thing] ?? []).find((q) => Math.abs(q.a[0] - z) < 2.4 && (q.a[1] === side || thing === 'archMarket')); if (!t) { bad.push(`${p.id}: nothing there`); continue; }
      const cell = WIDE.findIndex((s) => s.t.join('') === word), v = city.meshes[thing].v; let hung = false; for (let i = 0; i < v.length; i += 14) if (v[i + 10] === 4 && (v[i + 11] === cell || /* a shop's board is chosen for each one of them, and read off the very one that stands here: 1 + the board, under 64 */ (v[i + 11] === -1 && Math.floor(t.a[3]) % 64 === cell + 1))) hung = true; if (cell < 0 || !hung) bad.push(`${p.id}: no sign says ${word}`); } expect(bad).toEqual([]);
  });
  it('the big screens show words the course teaches, spelt the way it spells them', () => {
    const course = readFileSync('public/content/course.json', 'utf8'); for (const d of ADS) { const k = course.indexOf(`"${d.th}"`); expect(k, d.th).toBeGreaterThan(0); expect(course.includes(`"${d.roman}"`), d.roman).toBe(true); }
  });
});
