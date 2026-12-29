import { describe, expect, it } from 'vitest';
import { aim, CLOSE_SHAPES, face, laughter, lids, live, mouthAt, MOUTH_OF, murmur, nods, play, send, SHAPES, SLOTS, type Face, type Mood } from './face';

const at = (n: typeof SHAPES[number]) => SHAPES.indexOf(n);
describe('faces', () => {
  it('blinks every two to six seconds, shutting faster than it opens', () => {
    const f = face(3), when: number[] = []; let was = 0; for (let i = 0; i < 60 * 120; i++) { live(f, 1 / 60); const s = f.w[at('blinkL')]; if (s > 0.9 && was <= 0.9) when.push(i / 60); was = s; expect(f.w[at('blinkR')]).toBe(s); }
    const gaps = when.slice(1).map((t, i) => t - when[i]); expect(gaps.length).toBeGreaterThan(18); expect(Math.min(...gaps)).toBeGreaterThan(1.9); expect(Math.max(...gaps)).toBeLessThan(6.6);
    expect(lids(0.035)).toBeGreaterThan(0.45); expect(lids(0.085)).toBe(1); expect(lids(0.135)).toBeGreaterThan(0.6); expect(lids(0.3)).toBe(0);
  });
  it('closes the lips for m, p and b whatever is next to them', () => {
    const w = new Float32Array(SHAPES.length), s = [{ at: 0, for: 0.2, mouth: MOUTH_OF.aa, loud: 1 }, { at: 0.2, for: 0.07, mouth: MOUTH_OF.m }, { at: 0.27, for: 0.2, mouth: MOUTH_OF.ii, loud: 1 }];
    mouthAt(s, 0.1, w); expect(w[at('aa')]).toBeGreaterThan(0.8); mouthAt(s, 0.235, w); expect(w[at('mbp')]).toBeGreaterThan(0.95); expect(w[at('aa')] + w[at('ee')]).toBeLessThan(0.05); mouthAt(s, 0.38, w); expect(w[at('ee')]).toBeGreaterThan(0.8); mouthAt(s, 2, w); expect(Math.max(...w)).toBe(0);
  });
  it('says what it is given, then stops; and never goes past what a face can do', () => {
    const f = face(9); play(f, [{ at: 0.1, for: 0.3, mouth: 'oo', loud: 1 }]); let most = 0; for (let i = 0; i < 60; i++) { live(f, 1 / 60); most = Math.max(most, f.w[at('oo')]); } expect(most).toBeGreaterThan(0.9); expect(f.w[at('oo')]).toBe(0);
    const g = face(11); let moved = 0; for (let i = 0; i < 6000; i++) { live(g, 1 / 60, { talk: true, smile: i % 900 < 300 ? 1 : 0, laugh: i % 1500 < 200 ? 1 : 0, yaw: Math.sin(i / 50), pitch: Math.cos(i / 70) }); for (const v of g.w) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1.01); } expect(Math.abs(g.eye[0])).toBeLessThanOrEqual(0.5); if (g.w[at('aa')] > 0.2) moved++; } expect(moved).toBeGreaterThan(200);
    let n = 0; expect(murmur(() => (n = (n * 7 + 0.31) % 1)).every((s) => s.for > 0 && s.at >= 0)).toBe(true);
  });
  it('gets over a bad number', () => { const f = face(4); live(f, 0.1, { smile: NaN, sad: NaN, yaw: NaN, laugh: NaN }); live(f, 0.1, { smile: 1 }); expect([...f.w, ...f.eye].every(Number.isFinite)).toBe(true); });
  it('sends the strongest shapes and the eyes', () => {
    const f = face(1), D = new Float32Array(16).fill(7); f.w.forEach((_, i) => { f.w[i] = (i + 1) / 20; }); f.eye = [0.2, -0.1]; send(f, D, 2); const got = [...D.slice(2, 2 + SLOTS)].map((v) => [Math.floor(v / 4) - 1, v % 4]); expect(new Set(got.map((g) => g[0]))).toEqual(new Set([9, 10, 11, 12, 13, 14, 15, 16])); for (const [i, v] of got) expect(v).toBeCloseTo((i + 1) / 20, 4); expect(D[10]).toBeCloseTo(0.2); expect(D[11]).toBeCloseTo(-0.1); expect([D[0], D[1], D[14]]).toEqual([7, 7, 7]);
  });
});
describe('a calm face, close by', () => {
  const names = [...SHAPES, ...CLOSE_SHAPES] as string[], I = (n: string) => names.indexOf(n), line = [{ at: 0, for: 0.06, mouth: MOUTH_OF.k, consonant: true, loud: 0.3 }, { at: 0.06, for: 0.24, mouth: MOUTH_OF.aa, loud: 0.8 }, { at: 0.30, for: 0.07, mouth: MOUTH_OF.m, consonant: true, loud: 0.3 }, { at: 0.37, for: 0.2, mouth: MOUTH_OF.ii, loud: 0.7 }, { at: 0.57, for: 0.2, mouth: MOUTH_OF.uu, loud: 0.7 }];
  it('never jumps, and never needs more than there is room for', () => {
    const f = face(5); let was: number[] = [], most = 0, open = 0; for (let i = 0; i < 1200; i++) { if (i % 300 === 100) play(f, line); live(f, 1 / 60, { close: true, smile: i % 500 < 250 ? 1 : 0.1, puzzled: i % 700 > 500 ? 1 : 0, teeth: 0.8 }); const now = names.slice(2).map((_, k) => f.w[k + 2]); if (was.length) now.forEach((v, k) => { if (k + 2 !== I('mbp')) most = Math.max(most, Math.abs(v - was[k])); }); was = now; open = Math.max(open, f.w[I('hinge')]); expect([...f.w].filter((v) => v >= 0.004).length).toBeLessThanOrEqual(SLOTS); for (const v of f.w) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1.2); } }
    expect(most).toBeLessThan(0.16); expect(open).toBeGreaterThan(0.2); expect(open).toBeLessThan(0.62); for (const n of ['aa', 'ee', 'oo', 'or', 'ue', 'jaw', 'smile'] as const) expect(f.w[at(n)]).toBe(0);
  });
  it('meets its lips for an m, and rests when nothing is said', () => {
    const f = face(6); play(f, line); let shut = 0; for (let i = 0; i < 240; i++) { live(f, 1 / 120, { close: true }); if (Math.abs(f.sayT - 0.335) < 0.006) shut = f.w[I('hinge')] + f.w[I('part')]; } expect(shut).toBeLessThan(0.03); for (let i = 0; i < 120; i++) live(f, 1 / 60, { close: true }); expect(f.w[I('hinge')]).toBeLessThan(0.01); expect(f.w[I('part')]).toBeLessThan(0.01);
  });
});
describe('a friend at the table', () => {
  const names = [...SHAPES, ...CLOSE_SHAPES] as string[], I = (n: string) => names.indexOf(n), run = (f: Face, s: number, m: Mood, each?: (t: number) => void) => { for (let i = 0; i < s * 60; i++) { live(f, 1 / 60, { alive: true, close: true, ...m }); each?.((i + 1) / 60); } };
  it('blinks about 17 times a minute at rest and 26 in talk, and never the two of them alike', () => {
    const rate = (seed: number, m: Mood) => { const f = face(seed); let n = 0, was = false; run(f, 240, m, () => { const on = f.blink >= 0; if (on && !was) n++; was = on; }); return n / 4; }, mean = (m: Mood) => [3, 57, 911, 4021].reduce((s, q) => s + rate(q, m), 0) / 4;
    expect(Math.abs(mean({ smile: 0.3 }) - 17)).toBeLessThan(3); expect(Math.abs((mean({ listen: true }) + mean({ talk: true })) / 2 - 26)).toBeLessThan(4);
  });
  it('takes up a smile over a third to two thirds of a second, cheeks before mouth, and lets it go more slowly; two people never on one frame', () => {
    const start: number[] = []; for (const seed of [21, 22, 35, 48]) { const f = face(seed); run(f, 3, { smile: 0 }); const g: number[] = [], w: number[] = []; run(f, 2, { smile: 0.8 }, () => { g.push(f.w[I('glow')]); w.push(f.w[I('warm')]); }); const top = Math.max(...g), at = (v: number[], k: number) => v.findIndex((x) => x > k * Math.max(...v)) / 60, up = at(g, 0.9) - at(g, 0.1); expect(up).toBeGreaterThan(0.3); expect(up).toBeLessThan(0.75); expect(at(w, 0.5)).toBeGreaterThan(at(g, 0.5)); start.push(at(g, 0.05));
      const d: number[] = []; run(f, 5, { smile: 0 }, () => d.push(f.w[I('glow')])); const h = d[0], down = (d.findIndex((x) => x < 0.1 * h) - d.findIndex((x) => x < 0.9 * h)) / 60; expect(down).toBeGreaterThan(up * 1.4); expect(top).toBeGreaterThan(0.6); }
    expect(Math.round(start[0] * 60)).not.toBe(Math.round(start[1] * 60)); expect(Math.round(start[2] * 60)).not.toBe(Math.round(start[3] * 60)); // people who come in one after the other
  });
  it('never holds a smile like a mask', () => { const f = face(8), v: number[] = []; run(f, 2, {}); run(f, 12, { smile: 0.7 }, () => v.push(f.w[I('glow')])); const peak = Math.max(...v.slice(0, 120)), later = v.slice(300); expect(Math.max(...later)).toBeLessThan(peak); expect(Math.max(...later) - Math.min(...later)).toBeGreaterThan(0.03); });
  it('laughs from the eyes down, and nothing jumps while they talk, laugh and drink', () => {
    const when = (k: keyof ReturnType<typeof laughter>) => { let t = 0; while (laughter(t)[k] < 0.5) t += 0.01; return t; }; expect(when('eyes')).toBeLessThan(when('cheeks')); expect(when('cheeks')).toBeLessThan(when('mouth')); expect(when('mouth')).toBeLessThan(when('jaw') + 0.02); for (const v of Object.values(laughter(3.9))) expect(v).toBe(0);
    const f = face(77); let was: number[] = [], most = 0, wide = 0; run(f, 60, {}, () => 0); for (let i = 0; i < 60 * 60; i++) { const t = (i / 60) % 12; live(f, 1 / 60, { alive: true, close: true, smile: t < 6 ? 0.6 : 0.3, talk: t < 4, laughing: t > 4.5 && t < 8 ? t - 4.5 : -1, sip: t > 9.5 && t < 10.3 ? 1 : 0, listen: t > 8, cross: 0.05 }); const now = ['glow', 'warm', 'jaw', 'browUp'].map((n) => f.w[I(n)]); if (was.length) now.forEach((v, k) => { most = Math.max(most, Math.abs(v - was[k])); }); was = now; wide = Math.max(wide, f.w[I('hinge')]); expect([...f.w].filter((v) => v >= 0.004).length).toBeLessThanOrEqual(SLOTS); for (const v of f.w) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1.3); } }
    expect(most).toBeLessThan(0.1); expect(wide).toBeGreaterThan(0.35); expect(wide).toBeLessThan(0.8);
  });
  it('meets its lips for an m even with a smile on them, and swallows with them shut', () => {
    const f = face(6); run(f, 2, { smile: 0.8 }); play(f, [{ at: 0, for: 0.24, mouth: 'aa', loud: 0.8 }, { at: 0.24, for: 0.08, mouth: 'mbp', consonant: true }, { at: 0.32, for: 0.25, mouth: 'aa', loud: 0.8 }]); let open = 9; run(f, 0.6, { smile: 0.8 }, () => { if (Math.abs(f.sayT - 0.28) < 0.012) open = f.w[I('hinge')] + f.w[I('part')] + f.w[I('jaw')]; }); expect(open).toBeLessThan(0.04);
  });
  it('moves the eyes in jumps, looks away more when it talks than when it listens', () => {
    const away = (m: Mood) => { const f = face(31); let n = 0, all = 0; run(f, 240, { yaw: 0.2, ...m }, () => { all++; if (Math.hypot(f.eye[0] - 0.2, f.eye[1]) > 0.09) n++; }); return n / all; }, a = away({ talk: true }), b = away({ listen: true }); expect(a).toBeGreaterThan(0.2); expect(a).toBeLessThan(0.5); expect(b).toBeLessThan(0.15); expect(b).toBeGreaterThan(0.01);
    const f = face(5); run(f, 1, { yaw: 0, listen: true }); f.life!.awayAt = 9; f.dartAt = 9; let k = 0; run(f, 0.3, { yaw: 0.4, listen: true }, () => { if (f.eye[0] < 0.36) k++; }); expect(k).toBeLessThanOrEqual(3);
  });
  it('finds where to look: straight ahead, to their left, up, and both eyes in on something near', () => {
    const one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], stand = [1, 0, 0, 2, 0, 0, 1, 0, 0, -1, 0, 5], eyes = [0.03, -0.1, 1.6, 0.016, -0.03, -0.1, 1.6, 0.016]; let q = aim(one, 0, stand, 0, eyes, [2, 1.6, 7]); expect(q.yaw).toBeCloseTo(0); expect(q.pitch).toBeCloseTo(0); expect(q.cross).toBeCloseTo(0.03 / 1.9, 3); q = aim(one, 0, stand, 0, eyes, [2.95, 1.6, 6.05]); expect(q.yaw).toBeCloseTo(Math.PI / 4, 3); q = aim(one, 0, stand, 0, eyes, [2, 2.6, 6.1]); expect(q.pitch).toBeCloseTo(-Math.PI / 4, 3);
    const f = face(2), D = new Float32Array(12); live(f, 0.1, { cross: 0.05 }); send(f, D, 0); expect(D[10]).toBe(0); // nobody else's eyes are touched
  });
  it('nods small and seldom', () => { let top = 0, on = 0; for (let i = 0; i < 6000; i++) { const v = nods(i / 60, 4); top = Math.max(top, v); if (v > 0.005) on++; } expect(top).toBeGreaterThan(0.02); expect(top).toBeLessThan(0.07); expect(on / 6000).toBeLessThan(0.3); });
});
