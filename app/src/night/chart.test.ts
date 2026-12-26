import { describe, expect, it } from 'vitest';
import { banks, coast, hit, inside, layout, limits, lost, named, doorOf, settle, sheet, toCity, toFrame, touch, zoomAt, type Want } from './chart';
import { clock } from './map';
import { Ride } from './ride';
import { World, places, type Way } from './world';

const w = new World(), all = places(w), edge = sheet(w), none = { steer: 0, gas: 0, brake: 0 };
/** about as wide as each place's two lines are on the map, in pixels */
const WIDE: Record<string, number> = { hotel: 76, market: 66, beach: 84, pier: 66, temple: 40, spa: 50, bar: 40, coffee: 62, pharmacy: 108, home: 82, restaurant: 100, hospital: 134 };
const items = (k: number): Want[] => all.map((p) => { const q = doorOf(p); return { id: p.id, x: q.x * k, y: -q.z * k, w: WIDE[p.id], h: 36 }; });

describe('the map tells the truth', () => {
  it('has twelve places, each on a street of its own, and nowhere you cannot get to or out of', () => { expect(all.length).toBe(12); expect(new Set(all.map((p) => p.id)).size).toBe(12); expect(lost(w)).toEqual([]); });
  it('no street is a dead end, and every street can be reached from every other, turning round never needed', () => { for (const s of w.streets) expect(w.ways(s).length, `${s.a.id}>${s.b.id}`).toBeGreaterThan(0); const from = w.streets[0], seen = new Set([from]), todo = [from]; while (todo.length) { const s = todo.pop()!; for (const k of ['left', 'straight', 'right'] as Way[]) { const n = w.next(s, k); if (n && !seen.has(n)) { seen.add(n); todo.push(n); } } } expect(seen.size).toBe(w.streets.length); });
  it('names only streets that exist, once each, the two signature ones first', () => { const n = named(w); expect(n.every((q) => q.st)).toBe(true); expect(new Set(n.map((q) => q.name)).size).toBe(n.length); expect(new Set(n.map((q) => q.st)).size).toBe(n.length); expect(n.slice(0, 2).map((q) => [q.name, q.zone])).toEqual([['Soi Milk', 'milk'], ['Soi Honey', 'heat']]); });
  it('keeps every street and every place out of the water, but for the three ways over it', () => {
    const c = coast(w), wet = (x: number, z: number) => inside(c.sea, x, z) || (z > -500 && x > banks(z)[0] && x < banks(z)[1]);
    for (const s of w.streets) if (s.dir > 0 && !['bridge', 'tunnel', 'express'].includes(s.zone.id)) for (let q = 24; q < s.L - 24; q += 6) { const p = s.at(q); expect(wet(p.x, p.z), `${s.a.id}-${s.b.id} at ${q}`).toBe(false); }
    for (const p of all) if (p.id !== 'beach' && p.id !== 'pier') { const q = doorOf(p); expect(wet(q.x, q.z), p.id).toBe(false); }
  });
});

describe('looking round it', () => {
  const f = { w: 390, h: 730, top: 0, bottom: 0 };
  it('turns a tap into the same spot it drew', () => { const v = settle({ x: 300, z: 100, k: 0.7 }, edge, f), [X, Y] = toFrame(v, f, 250, 90), [x, z] = toCity(v, f, X, Y); expect(x).toBeCloseTo(250); expect(z).toBeCloseTo(90); });
  it('zooms about the fingers', () => { const v = { x: 300, z: 100, k: 0.7 }, [x, z] = toCity(v, f, 80, 500), n = zoomAt(v, f, 80, 500, 1.1), [X, Y] = toFrame(n, f, x, z); expect(X).toBeCloseTo(80); expect(Y).toBeCloseTo(500); });
  it('never loses the city, however far it is flung or pinched', () => { for (const v of [{ x: 9e4, z: -9e4, k: 40 }, { x: -9e4, z: 9e4, k: 0.001 }]) { const n = settle(v, edge, f), { least, most } = limits(edge, f); expect(n.k).toBeGreaterThanOrEqual(least); expect(n.k).toBeLessThanOrEqual(most); expect(n.x).toBeGreaterThanOrEqual(edge[0]); expect(n.x).toBeLessThanOrEqual(edge[1]); expect(n.z).toBeGreaterThanOrEqual(edge[2] - 1); expect(n.z).toBeLessThanOrEqual(edge[3] + 1); } });
});

describe('labels', () => {
  it('never touch each other or another dot, at any size of map', () => {
    for (let k = 0.2; k < 2; k += 0.03) { const l = items(k), at = [...layout(l).values()]; for (let a = 0; a < at.length; a++) { for (let b = a + 1; b < at.length; b++) expect(touch(at[a], at[b]), `${at[a].id} ${at[b].id} at ${k}`).toBe(false); for (const d of l) if (d.id !== at[a].id) expect(d.x > at[a].x && d.x < at[a].x + at[a].w && d.y > at[a].y && d.y < at[a].y + at[a].h).toBe(false); } }
  });
  it('are all there at the size the map opens at, and at every closer one', () => { for (let k = 0.56; k < 2; k += 0.05) expect(layout(items(k)).size, `at ${k.toFixed(2)}`).toBe(12); });
  it('stay inside the edge of the city, so none is cut off by the frame', () => { for (const k of [limits(edge, { w: 360, h: 640, top: 0, bottom: 0 }).least, 0.24, 0.3, 0.45, 0.62, 0.9, 1.2]) { const box = { x: edge[0] * k - 24, y: -edge[3] * k - 10, w: (edge[1] - edge[0]) * k + 48, h: (edge[3] - edge[2]) * k + 20 }; const at = layout(items(k), undefined, ['beach'], [], [], box, k > 0.45); expect(at.has('beach')).toBe(true); expect(at.size, `labels at ${k}`).toBeGreaterThanOrEqual(k < 0.4 ? 6 : 12); for (const p of at.values()) expect(p.x >= box.x && p.x + p.w <= box.x + box.w && p.y >= box.y && p.y + p.h <= box.y + box.h, `${p.id} at ${k}`).toBe(true); } });
  it('a tap finds the label it is on, or the nearest dot', () => { const l = items(0.6), at = layout(l), p = at.get('temple')!, d = l.find((q) => q.id === 'bar')!; expect(hit(p.x + 4, p.y + 4, l, at)).toBe('temple'); expect(hit(d.x + 2, d.y - 2, l, at)).toBe('bar'); expect(hit(-9000, 0, l, at)).toBeNull(); });
});

describe('turning round', () => {
  const ride = (id: string, s = 40) => { const p = all.find((q) => q.id === id)!, r = new Ride(w, { st: p.street, s }, 3); r.density = 0; r.cars = []; r.go(); for (let i = 0; i < 90; i++) r.step(1 / 60, none); return r; };
  it('puts you on the other side of the same street, with no jump, wherever there is room', () => {
    for (const st of w.streets) {
      const r = new Ride(w, { st, s: 40 }, 3); r.density = 0; r.cars = []; r.go(); for (let i = 0; i < 60; i++) r.step(1 / 60, none); if (['bridge', 'express', 'tunnel', 'skytrain'].includes(st.zone.id)) { expect(r.turnBack()).toBe(false); continue; }
      expect(r.turnBack(), `${st.a.id}>${st.b.id}`).toBe(true); let p = r.pose(), t = 0, spin = 0; for (; t < 60 * 14 && r.st === st; t++) { r.step(1 / 60, none); const q = r.pose(), d = Math.hypot(q.x - p.x, q.z - p.z); expect(d, `${st.a.id}>${st.b.id}`).toBeLessThan((r.v + 5) / 60 + 0.12); spin += Math.abs(Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw))); if (r.st === st && r.turn) expect(Math.abs(q.off)).toBeLessThan(st.half); p = q; }
      expect(r.st, `${st.a.id}>${st.b.id}`).toBe(st.rev); expect(r.x).toBeLessThan(0); expect(spin).toBeGreaterThan(2.6); expect(t / 60).toBeLessThan(12); for (let i = 0; i < 90; i++) r.step(1 / 60, none); expect(r.v).toBeGreaterThan(4);
    }
  });
  it('a frame with no time in it changes nothing', () => { const r = ride('hotel'), a = r.pose(); r.step(0, none); const b = r.pose(); expect(b).toEqual(a); r.step(1 / 60, none); expect(Object.values(r.pose()).every((v) => typeof v !== 'number' || Number.isFinite(v))).toBe(true); });
  it('is not offered where it would be mad: near a junction, or with a turn already called', () => { const r = ride('hotel'); expect(r.canTurnBack).toBe(true); r.next = 'left'; expect(r.canTurnBack).toBe(false); r.next = null; r.s = r.st.L - 40; expect(r.canTurnBack).toBe(false); });
  it('gives you time at the end: it slows for the place, and stops even if you say so late', () => { const p = all.find((q) => q.id === 'beach')!, r = ride('beach'); for (let i = 0; i < 60 * 30 && p.s - r.s > 11; i++) { r.soft = p.s - r.s < 75 ? p.s : null; r.step(1 / 60, none); } expect(r.v).toBeLessThan(8.5); r.halt = p.s; for (let i = 0; i < 60 * 8; i++) r.step(1 / 60, none); expect(r.stopped).toBe(true); expect(Math.abs(r.s - p.s)).toBeLessThan(1.3); });
});

it('the clock runs down, then counts what you are over', () => { expect(clock(65)).toBe('1:05'); expect(clock(0)).toBe('0:00'); expect(clock(-1)).toBe('+0:01'); expect(clock(-0.4)).toBe('+0:01'); expect(clock(-75)).toBe('+1:15'); });
