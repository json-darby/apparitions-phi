import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { make, NAMES } from './sound/bank';
import { Rng } from './sound/dsp';
import { DIESEL, Drive, Motor, PICKUP, SALOON, SCOOTER, TWOSTROKE, workletSource, type MotorShape } from './sound/motor';
import { cards, press } from './sound/radio/press';
import { AHEAD, band, LAP, LAYERS, type Bar, type Mood } from './sound/radio/radio';
import { SONGS, Studio } from './sound/radio/songs';
import { heard, type Emitter, type EmitterKind } from './sound';
import { buildCity } from '../night/city';
import { places, World } from '../night/world';

const SR = 24000;
const run = (shape: MotorShape, rpm: number, load: number, secs = 2) => { const m = new Motor(shape, SR), out = new Float32Array(SR * secs), p = { rpm, load, road: 8, brake: 0, squeak: 0, alive: 1 }; for (let i = 0; i < out.length; i += 64) m.run(out.subarray(i, i + 64), p); return out; };
const crest = (d: Float32Array) => { let top = 0, e = 0; for (const x of d) { top = Math.max(top, Math.abs(x)); e += x * x; } return 20 * Math.log10(top / Math.sqrt(e / d.length)); };
/** how far the loudness swings 15-60 times a second, as a share of the mean: separate bangs make this large */
function flutter(d: Float32Array) {
  const hop = SR / 400, env: number[] = []; for (let i = 0; i + 4 * hop <= d.length; i += hop) { let s = 0; for (let j = 0; j < 4 * hop; j++) s += d[i + j] ** 2; env.push(Math.sqrt(s / (4 * hop))); }
  const mean = env.reduce((a, x) => a + x, 0) / env.length; let p = 0; const N = env.length; for (let k = Math.ceil((15 * N) / 400); k <= (60 * N) / 400; k++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const a = (2 * Math.PI * k * i) / N; re += (env[i] - mean) * Math.cos(a); im += (env[i] - mean) * Math.sin(a); } p += (2 * (re * re + im * im)) / (N * N); } return Math.sqrt(2 * p) / mean;
}

describe('the engine', () => {
  it('is a hum, never separate bangs', () => {
    for (const [s, rpm] of [[SCOOTER, 1900], [SCOOTER, 4000], [SCOOTER, 5000], [SCOOTER, 7000], [TWOSTROKE, 2900], [DIESEL, 1180], [PICKUP, 1840], [SALOON, 2250]] as const) for (const load of [0.08, 0.6]) { const d = run(s, rpm, load); expect(d.every(Number.isFinite)).toBe(true); expect(crest(d), `${rpm} ${load}`).toBeLessThan(14); expect(flutter(d), `${rpm} ${load}`).toBeLessThan(0.3); }
  });
  it('is quieter at idle than at speed', () => { const rms = (d: Float32Array) => Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length); expect(rms(run(SCOOTER, 1900, 0.08))).toBeLessThan(0.7 * rms(run(SCOOTER, 5200, 0.6))); });
  it('climbs with speed and settles without a jolt when you let go', () => {
    const d = new Drive(), at = (v: number, gas: number, s = 4) => { for (let i = 0; i < s * 60; i++) d.step(1 / 60, v, gas, 0); return d.rpm; }; const a = at(0, 0), b = at(5.5, 0.3), c = at(11, 0.4), e = at(17, 0.5), f = at(21, 0.7); expect(a).toBeLessThan(2000); expect(b).toBeGreaterThan(a); expect(c).toBeGreaterThan(b); expect(e).toBeGreaterThan(c); expect(f).toBeGreaterThan(e);
    let last = d.rpm, lastL = d.load; for (let i = 0; i < 180; i++) { d.step(1 / 60, 20 - i * 0.05, 0, 0); expect(Math.abs(d.rpm - last)).toBeLessThan(200); expect(Math.abs(d.load - lastL)).toBeLessThan(0.05); last = d.rpm; lastL = d.load; }
  });
  it('can run from its own source text', () => { const code = workletSource(); const made = new Function('sampleRate', `let P; class AudioWorkletProcessor { constructor() { this.port = {}; } } const registerProcessor = (n, c) => { P = c; }; ${code}; return P;`)(48000); const p = new made({ processorOptions: { shape: SCOOTER } }), y = new Float32Array(128); expect(p.process([], [[y]], { rpm: [4000], load: [0.5], road: [9], brake: [0], squeak: [0], alive: [1] })).toBe(true); p.process([], [[y]], { rpm: [4000], load: [0.5], road: [9], brake: [0], squeak: [0], alive: [1] }); expect(y.some((x) => x !== 0)).toBe(true); });
});

describe('the store of sounds', () => {
  it('makes every sound: finite, not silent, not clipped, under 20 MB', () => {
    let bytes = 0; for (const n of NAMES) { const m = make(n, 48000); for (const c of m.ch) { bytes += c.length * 4; let top = 0; for (let i = 0; i < c.length; i++) { const x = Math.abs(c[i]); if (!(x <= top)) top = x; } expect(Number.isFinite(top), n).toBe(true); expect(top, n).toBeGreaterThan(0.01); expect(top, n).toBeLessThanOrEqual(1.5); } }
    expect(bytes / 1e6).toBeLessThan(20);
  }, 20000);
  it('makes the same sound twice', () => { const a = make('tick', 48000).ch[0], b = make('tick', 48000).ch[0]; expect(a).toEqual(b); expect(new Rng(3).next()).toBe(new Rng(3).next()); });
});

const dB = (x: number) => 20 * Math.log10(x), at = (kind: EmitterKind, x: number, z: number): Emitter => ({ id: 1, kind, x, y: 0, z, vx: 0, vz: 0, seed: 0.4 });
describe('what you ride past', () => {
  it('has a cause: no dice and no timers anywhere in the ride’s sound', () => { const code = readFileSync(new URL('./sound.ts', import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ''); expect(code).not.toMatch(/Math\.random|\bRng\b|setInterval|\.range\(/); });
  it('rises as you come up to the door, is loudest beside it, and is gone behind you', () => {
    for (const k of ['food', 'bar', 'spa', 'coffee', 'pharmacy', 'hotel', 'shop', 'crowd'] as const) for (const x of [-8, 5]) { const l = (z: number) => dB(heard(at(k, x, z)).g); for (let z = 40; z > 0; z -= 5) expect(l(z), `${k} ${z}`).toBeLessThan(l(z - 5)); for (let z = 0; z > -40; z -= 5) expect(l(z - 5), `${k} ${z}`).toBeLessThan(l(z)); expect(l(0) - l(35), k).toBeGreaterThan(16); expect(l(0) - l(-35), k).toBeGreaterThan(16); expect(l(0) - l(12), k).toBeGreaterThan(5); }
  });
  it('is on its own side, crosses your ear beside you, and is the same every time', () => { const p = heard(at('food', -6, 3)), q = heard(at('food', 6, 3)); expect(p.pan).toBeLessThan(-0.6); expect(q.pan).toBeCloseTo(-p.pan); expect(Math.abs(heard(at('food', -6, 30)).pan)).toBeLessThan(0.3); expect(heard(at('bar', 6, 8))).toEqual(heard(at('bar', 6, 8))); expect(heard(at('food', 6, -9)).f).toBeLessThan(heard(at('food', 6, 9)).f); });
  const w = new World(), noises = buildCity(w).noises, on = (id: string) => w.streets.filter((s) => s.dir > 0 && s.zone.id === id), of = (s: (typeof w.streets)[number]) => noises.filter((n) => n.z >= s.z0 && n.z <= s.z0 + s.L);
  it('comes one door at a time', () => { for (const s of w.streets.filter((q) => q.dir > 0)) for (const side of [-1, 1]) { const d = of(s).filter((n) => Math.sign(n.x) === side && !['sea', 'water', 'crowd', 'temple'].includes(n.kind)); for (let i = 1; i < d.length; i++) expect(d[i].z - d[i - 1].z, `${s.zone.id} ${d[i].kind}`).toBeGreaterThan(15); } });
  it('puts people only where there is a bar or a kitchen, water only at the river, and the sea only at the shore', () => { for (const s of w.streets.filter((q) => q.dir > 0)) for (const n of of(s)) { if (n.kind === 'crowd') expect(of(s).some((q) => (q.kind === 'bar' || q.kind === 'food') && Math.sign(q.x) === Math.sign(n.x) && Math.abs(q.z - n.z) < 3)).toBe(true); if (n.kind === 'water') { expect(['river', 'canal']).toContain(s.zone.id); expect(Math.sign(n.x)).toBe(s.water); } if (n.kind === 'sea') { expect(['beach', 'hill']).toContain(s.zone.id); expect(Math.sign(n.x)).toBe(s.water); } } expect(on('bridge').flatMap(of).some((n) => n.kind === 'crowd')).toBe(false); });
  it('lets you hear every place you can ride to', () => { const K: Record<string, string> = { spa: 'spa', bar: 'bar', coffee: 'coffee', pharmacy: 'pharmacy', hotel: 'hotel', market: 'food', restaurant: 'food', temple: 'temple' }; for (const p of places(w)) if (K[p.kind]) expect(noises.some((n) => n.kind === K[p.kind] && Math.abs(n.z - p.street.z(p.s)) < 13 && Math.sign(n.x) === (p.street.dir > 0 ? -1 : 1)), p.id).toBe(true); });
});

const mood = (o: Partial<Mood> = {}): Mood => ({ v: 9, rush: 0.1, pressure: 0, open: 0, tunnel: 0, bar: 0, near: 0, moving: true, talk: false, place: false, scene: 0, rest: 0, ...o });
describe('the radio', () => {
  it('is dub techno: 116 to 128 beats a minute, titled in Thai, in the exact romanisation and in English', () => { expect(cards().length).toBe(SONGS.length); for (const s of SONGS) { expect(s.bpm).toBeGreaterThanOrEqual(116); expect(s.bpm).toBeLessThanOrEqual(128); expect(s.title.thai).toMatch(/^[\u0E00-\u0E7F ]+$/); expect(s.title.roman.length).toBeGreaterThan(2); expect(s.title.en.length).toBeGreaterThan(2); } expect(new Set(SONGS.map((s) => s.id)).size).toBe(SONGS.length); });
  it('takes the kick away when you stop and leaves the chord', () => { const s = band(mood({ v: 0, moving: false })); expect(s.kick).toBe(0); expect(s.sub).toBe(0); expect(s.tops).toBe(0); expect(s.stab).toBeGreaterThan(0.5); expect(s.air).toBeGreaterThan(0.5); expect(s.heart).toBeGreaterThan(0.2); const long = band(mood({ v: 0, moving: false, rest: 1 })); expect(long.stab).toBeLessThan(s.stab); expect(long.stab).toBeGreaterThan(0.2); });
  it('brings the hats with speed', () => { let last = -1; for (const v of [2, 5, 8, 11, 14, 17]) { const t = band(mood({ v, rush: 0 })).tops; expect(t).toBeGreaterThan(last); last = t; } });
  it('stands back for a band, and thins out on the bridge', () => { expect(band(mood({ bar: 1 })).kick).toBeLessThan(0.15 * band(mood()).kick); expect(band(mood({ open: 1 })).kick).toBeLessThan(0.5 * band(mood()).kick); expect(band(mood({ open: 1 })).air).toBeGreaterThan(band(mood()).air); });
  it('writes only notes that can live with the street, which is in F minor', () => { for (const s of SONGS.filter((q) => q.id !== 'heart')) { const st = new Studio(48000, s, true); while (!st.done) st.next(); expect(st.ink.length).toBeGreaterThan(50); const key = new Set([5, 7, 8, 10, 0, 1, 3]); for (const n of st.ink) expect(key.has(n.m % 12), `${s.id} ${n.m}`).toBe(true); } });
  it('makes bars that join without a seam, a new street a new part, and nothing that is not a number', () => {
    const sr = 24000, got: Bar[] = [...press({ do: 'open', run: 1, song: 'heart', sr, scene: 0 })]; for (let i = 0; i < 5; i++) got.push(...press({ do: 'more', run: 1, scene: i > 1 ? 2 : 0 })); press({ do: 'shut', run: 1 }); expect(press({ do: 'more', run: 1 })).toEqual([]); expect(got.map((b) => b.bar)).toEqual([0, 1, 2, 3, 4, 5, 6]); const lap = Math.round(LAP * sr), st = new Studio(sr, SONGS[0]), plain = got.map((_, i) => { st.scene = i > 4 ? 2 : 0; return st.next()!; }); // the joined bars are, to the sample, the song played straight through
    for (const l of LAYERS) { const n = got.reduce((a, b) => a + b.n, 0), y = new Float32Array(n + lap); let o = 0, top = 0; for (const b of got) { const q = b.layers.find(([k]) => k === l); if (q) for (let i = 0; i < q[1].length; i++) y[o + i] += q[1][i]; o += b.n; } for (const x of y) top = Math.max(top, Number.isFinite(x) ? Math.abs(x) : 99); expect(top, l).toBeGreaterThan(0.005); expect(top, l).toBeLessThan(1.6); o = 0; let off = 0; for (const p of plain) { const q = p.layers[l][0]; for (let i = 0; i < p.n; i++) off = Math.max(off, Math.abs(q[i] - y[o + i])); o += p.n; } expect(off, l).toBeLessThan(2e-5); }
  }, 30000);
  it('has no step at the bar line, where the music leans away from the kick', () => {
    for (const song of SONGS) { const sr = 24000, st = new Studio(sr, song); for (let i = 0; i < 34; i++) st.next(); const bars = [0, 1, 2, 3].map(() => st.next()!), jag = (y: Float32Array, i: number) => Math.abs(y[i + 2] - 3 * y[i + 1] + 3 * y[i] - y[i - 1]);
      for (const l of ['stab', 'air', 'sub'] as const) { const y = new Float32Array(bars.reduce((a, b) => a + b.n, 0)), line: number[] = []; let o = 0; for (const b of bars) { y.set(b.layers[l][0], o); o += b.n; line.push(o); } let top = 0; for (const e of line.slice(0, -1)) for (let i = e - 3; i < e + 2; i++) top = Math.max(top, jag(y, i)); expect(top, `${song.id} ${l}`).toBeLessThan(0.01); } }
  }, 30000);
  it('keeps little in memory: the bars in hand are under 40 MB', () => { const [b] = press({ do: 'open', run: 2, song: 'echo', sr: 48000 }); press({ do: 'shut', run: 2 }); const bytes = LAYERS.length * 2 * b.n * 4; expect((bytes * (AHEAD / (b.n / 48000) + 2)) / 1e6).toBeLessThan(40); }, 20000);
});
