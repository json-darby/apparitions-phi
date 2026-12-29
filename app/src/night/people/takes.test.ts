import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { held, JOINTS as J, make, NAMES, pose, rig, size, step, type Mover, type Person, type Real, type Spot, type Want } from './move';
import { C, type Bone } from './body';
import raw from './fixture.json';
import { along, COLLAR, collarUp, FILES, HZ, keep, matched, REACH, sample, STEPS, swell, take, TRACK, unpack, whole } from './takes';

const F = raw as unknown as Record<string, { person: Person; bones: Bone[] }>, KEYS = Object.keys(F), read = (k: string) => { const b = readFileSync(`public/packs/people/takes/${k}.bin`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const at = (n: string) => { const i = NAMES.indexOf(n) * 3; return [J[i], J[i + 1], J[i + 2]]; }, gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const DESK = { out: 0.1, up: 0.74, r: 0.45, glass: [-0.12, 0.2] as [number, number] }, seat = (k: string) => make(F[k].person, rig(F[k].bones), { sit: 'chair', seat: 0.45 });
const want = (R: Partial<Real>): Want => ({ sit: 'chair', heading: 0, desk: DESK, real: { hands: ['rest', 'rest'], meet: [0.05, 0.33, 0.97], ...R } });
const run = (m: Mover, w: Want, s: number, each?: (t: number) => void) => { const q = new Float32Array(size(m.rig)); for (let i = 0; i < s * 60; i++) { step(m, w, 1 / 60); pose(m, q); each?.(i / 60); } };

describe('movement from clips', () => {
  it('unpacks every file, small, with whole turns, and each loop meets itself in place and speed', () => {
    for (const k of FILES) { const b = read(k), t = unpack(b); expect(b.byteLength / 1024 / t.long * 10, k).toBeLessThan(60); for (let i = 0; i < t.q.length; i += 4) expect(Math.hypot(t.q[i], t.q[i + 1], t.q[i + 2], t.q[i + 3])).toBeCloseTo(1, 4); if (!t.loop) continue;
      const a = new Float32Array(TRACK), c = new Float32Array(TRACK), d = new Float32Array(TRACK), e = 1 / 240; sample(t, t.long - e, a); sample(t, t.long, c); sample(t, t.long + e, d); let place = 0, kick = 0, most = 0; for (let i = 0; i < TRACK; i++) { place = Math.max(place, Math.abs(d[i] - c[i])); kick = Math.max(kick, Math.abs((d[i] - c[i]) - (c[i] - a[i])) / e); most = Math.max(most, Math.abs(d[i] - c[i]) / e); } expect(place, k).toBeLessThan(0.02); expect(kick, k).toBeLessThan(0.05 + most * 0.15); }
  });
  it('puts the same clip on long and short people with the same joint directions', () => {
    const t = unpack(read('tell')), dirs = KEYS.map((k) => { const r = rig(F[k].bones), q = new Float32Array(size(r)), fit = matched(r), out: number[][] = []; for (let f = 0; f < t.n; f += 11) { whole(t, f / HZ, r, fit, q); for (const [a, b] of [['upperarm_l', 'lowerarm_l'], ['lowerarm_r', 'hand_r'], ['thigh_l', 'calf_l'], ['calf_r', 'foot_r']]) { const i = r.names.indexOf(a), j = r.names.indexOf(b), v = [0, 1, 2].map((e) => r.head[j * 3 + e] - r.head[i * 3 + e]), l = Math.hypot(...v), [x, y, z, w] = q.slice(i * 4, i * 4 + 4), tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); out.push([(v[0] + w * tx + y * tz - z * ty) / l, (v[1] + w * ty + z * tx - x * tz) / l, (v[2] + w * tz + x * ty - y * tx) / l]); } } return out; });
    for (const d of dirs) d.forEach((v, i) => expect(Math.acos(Math.min(1, v[0] * dirs[0][i][0] + v[1] * dirs[0][i][1] + v[2] * dirs[0][i][2])) * 57.3).toBeLessThan(0.2));
  });
  it('makes a move of one swell, quickest where it was asked to be', () => {
    const T = new Float64Array(STEPS * 2 + 3); for (const p of [0.27, 0.31, 0.46, 0.58]) { swell(p, T); let was = 0, top = 0, when = 0, turns = 1, low = 9; for (let i = 1; i <= 400; i++) { const x = along(T, i / 400), v = x - was; if (v < -1e-6) turns += 9; if (v > top) { top = v; when = i / 400; low = 9; } low = Math.min(low, v); if (top > 0 && v > low + top * 0.01 && v < top) turns++; was = x; } expect(was).toBeCloseTo(1, 6); expect(Math.abs(when - p)).toBeLessThan(0.02); expect(turns).toBe(1); }
  });
  it('lifts, touches, drinks and puts down: glass still in the hand, seat and feet still, and the chest joins in', () => {
    for (const k of FILES) keep(k, read(k)); expect(take('sit')).not.toBeNull();
    for (const k of KEYS) {
      const m = seat(k), M0 = new Float32Array(12); run(m, want({}), 2); const feet = ['foot_l', 'foot_r', 'ball_l', 'ball_r'].map(at); run(m, want({ hands: ['rest', 'glass'] }), 2); expect(m.hold, k).toBe('glass'); expect(held(m, 'glass', M0)).toBe(true);
      const stands = [M0[3], M0[7], M0[11]]; expect(gap(stands, [DESK.glass[0], -DESK.glass[1], DESK.up + 0.0632]), k).toBeLessThan(0.001); // where the club draws it
      const chest = () => at('clavicle_l').map((v, i) => (v + at('clavicle_r')[i]) / 2); let from = chest(), far = 0; const note = () => { far = Math.max(far, gap(from, chest())); }; run(m, want({ hands: ['rest', 'clink'] }), 1.6, note); const lift = far; from = chest(); far = 0; run(m, want({ hands: ['rest', 'lips'] }), 3.6, note); const sip = far;
      expect(lift, `${k} lift`).toBeGreaterThan(0.01); /* 2 to 22 mm in the recordings */ expect(sip, `${k} drink`).toBeGreaterThan(0.015); expect(m.tip.p).toBeLessThan(0.3); run(m, want({ hands: ['rest', 'glass'] }), 2); held(m, 'glass', M0); expect(gap([M0[3], M0[7], M0[11]], stands), k).toBeLessThan(0.002);
      ['foot_l', 'foot_r', 'ball_l', 'ball_r'].forEach((f, i) => expect(gap(at(f), feet[i]), f).toBeLessThan(0.001)); run(m, want({}), 1.5); expect(m.hold).toBeNull();
    }
  });
  it('keeps the rim on the lips all through the sip, and never jumps', () => {
    for (const k of KEYS) { const m = seat(k); let p: number[] | null = null, v: number[] | null = null, kick = 0; const watch = () => { const h = [...at('hand_r'), ...at('head'), ...at('lowerarm_r')]; if (p) { const n = h.map((x, i) => (x - p![i]) * 60); if (v) for (let i = 0; i < 9; i += 3) kick = Math.max(kick, Math.hypot(n[i] - v[i], n[i + 1] - v[i + 1], n[i + 2] - v[i + 2])); v = n; } p = h; }; run(m, want({}), 1); for (const s of ['glass', 'clink', 'lips', 'glass', 'rest'] as const) run(m, want({ hands: ['rest', s] }), 2.4, watch); expect(kick, k).toBeLessThan(0.45); }
  });
  it('drinks a mouthful and no more: rim on the lower lip, head a little back and down again with the glass, eyes on the drink and then back to the other person', () => {
    for (const k of KEYS) { const m = seat(k), M0 = new Float32Array(12), her = { x: m.x + 1.6, y: m.y - 0.8, z: m.z + 1.15 }, back = () => -m.o[C.hp] * 57.3, tilt = () => { held(m, 'glass', M0); return Math.acos(Math.min(1, M0[10])) * 57.3; };
      const ask = (s: Spot) => ({ ...want({ hands: ['rest', s] }), look: her }), toHer = () => { const L = m.real!; return Math.abs(Math.atan2(her.x - m.x - L.eye[0], -(her.y - m.y - L.eye[1])) - m.yaw - m.o[C.hw]) * 57.3; };
      run(m, ask('glass'), 2); run(m, ask('clink'), 1.6); expect(toHer(), `${k} looks at her with the head, not out of the corner of an eye`).toBeLessThan(20);
      let most = -99, late = 0, seen = 0, wet = 0; run(m, ask('lips'), 2.3, () => { most = Math.max(most, back()); if (m.tip.p > 0.9) { wet++; seen += m.eyes.pitch; expect(Math.abs(m.eyes.yaw), k).toBeLessThan(0.12); } });
      expect(wet, `${k} drinks`).toBeGreaterThan(20); expect(seen / wet, `${k} looks into the glass`).toBeGreaterThan(0.25); expect(most, k).toBeGreaterThan(8); expect(most, k).toBeLessThan(18);
      run(m, ask('glass'), 1.3, () => { if (tilt() < 5 && back() > most - 3 && m.real!.sip > 0 && m.real!.sip < 3) late++; }); expect(late / 60, `${k} the head stays back with the glass level, s`).toBeLessThan(0.3); expect(toHer(), `${k} comes round again`).toBeLessThan(20); }
  });
  it('raises the shoulder with the arm by what was measured', () => { expect(collarUp(0)).toBe(0); const d = collarUp((COLLAR.full * Math.PI) / 180) * 57.3; expect(d).toBeGreaterThan(COLLAR.rise); expect(d).toBeLessThan(18); expect(REACH.out.peak[0]).toBeLessThan(0.5); });
  it('leaves everybody else alone: without want.real nothing of it runs', () => { const a = seat('b'), b = seat('b'); for (let i = 0; i < 300; i++) { step(a, { sit: 'chair', heading: 0, desk: DESK, act: i > 100 ? 'drink' : 'none', hold: 'glass' }, 1 / 60); step(b, { sit: 'chair', heading: 0, desk: DESK, act: i > 100 ? 'drink' : 'none', hold: 'glass', real: null }, 1 / 60); } expect(a.real).toBeNull(); expect(Array.from(a.o)).toEqual(Array.from(b.o)); });
});
