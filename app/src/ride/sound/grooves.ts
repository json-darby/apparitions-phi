// Five bars, five bands: original music heard through a wall that opens as you pass the door. All in F minor and all on one
// clock (104 a minute, or two thirds, three quarters, half of it), so that a bar melts into the ride's own heartbeat.
import { Biquad, blep, ends, filt, hz, level, mix, modal, pluck, Rng, saw, secs, TAU, tone } from './dsp';
import type { Recipe } from './loops';

export const BPM = 104;
const SR = 12000; // it is heard through a wall, or for a second through a door

function kit(sr: number, r: Rng) {
  const kick = tone(sr, 0.34, 0.001, 0.12, (t) => Math.sin(TAU * (50 * t + 5.2 * (1 - Math.exp(-t * 32)))) * Math.exp(-t * 9)); for (let i = 0; i < 200; i++) kick[i] += r.bi() * 0.25 * (1 - i / 200);
  const snare = filt(tone(sr, 0.22, 0.001, 0.06, (t) => (Math.sin(TAU * 188 * t) * Math.exp(-t * 26) * 0.7 + r.bi() * Math.exp(-t * 19) * 0.8)), sr, 'hp', 160), hat = filt(tone(sr, 0.07, 0.0005, 0.02, (t) => r.bi() * Math.exp(-t * 70)), sr, 'hp', 5200), open = filt(tone(sr, 0.3, 0.0005, 0.1, (t) => r.bi() * Math.exp(-t * 12)), sr, 'hp', 4600), rim = modal(sr, 0.09, 1650, [[1, 1, 0.04], [0.51, 0.8, 0.05], [2.4, 0.3, 0.02]]), brush = filt(tone(sr, 0.34, 0.05, 0.2, () => r.bi()), sr, 'bp', 3600, 0.6);
  return { kick, snare, hat, open, rim, brush };
}
/** a chain for one part: write into it, colour it, add it to the mix */
class Part { d: Float32Array; constructor(private out: Float32Array, private sr: number) { this.d = new Float32Array(out.length); } done(g: number, f = 0, q = 0.7, type: 'lp' | 'hp' | 'bp' = 'lp') { if (f) filt(this.d, this.sr, type, f, q); mix(this.out, this.d, 0, g); } }
const env = (a: number, k: number, rel = 0.12) => (u: number, s: number) => Math.min(1, s / a) * Math.exp(-s * k) * Math.min(1, (1 - u) / rel);
const bars = (n: number, bpm: number, sr: number) => ({ beat: (60 / bpm) * sr, out: new Float32Array(Math.round(((n * 4 * 60) / bpm) * sr)) });

/** a dance floor behind a steel door */
function club(sr: number, r: Rng) {
  const { beat, out } = bars(4, BPM, sr), k = kit(sr, r), bass = new Part(out, sr), st = new Part(out, sr);
  for (let b = 0; b < 16; b++) { mix(out, k.kick, b * beat, 0.95, true); mix(out, k.open, (b + 0.5) * beat, 0.16, true); if (b % 2) mix(out, k.snare, b * beat, 0.3, true); for (const s of [0.25, 0.75]) mix(out, k.hat, (b + s) * beat, 0.1 + 0.05 * r.next(), true); }
  const line = [29, 29, 41, 29, 32, 29, 39, 41]; for (let e = 0; e < 32; e++) if (e % 4 !== 0) saw(bass.d, sr, (e / 2) * beat, beat * 0.42, hz(line[(e * 3 + (e >> 3)) % 8] + (e >= 24 ? -4 + 3 : 0)), 0.5, env(0.004, 5));
  for (let b = 0; b < 4; b++) for (const s of [0.75, 2.5]) for (const m of b === 3 ? [56, 60, 63] : [60, 63, 68]) for (const dt of [-0.12, 0.12]) saw(st.d, sr, (b * 4 + s) * beat, beat * 0.5, hz(m + dt), 0.12, env(0.004, 9), r.next());
  bass.done(0.7, 620, 1.4); st.done(0.9, 2400); return level(out, 0.16);
}
/** a stage in the north-east style: free reeds breathing chords, a plucked lead that slides and answers itself */
function morlam(sr: number, r: Rng) {
  const { beat, out } = bars(8, BPM, sr), k = kit(sr, r), reed = new Part(out, sr), lead = new Part(out, sr), bass = new Part(out, sr);
  for (let e = 0; e < 64; e++) { const acc = e % 4 === 2 ? 1 : e % 2 ? 0.55 : 0.75, ch = (e >> 3) % 4 === 3 ? [58, 63, 65, 70] : [60, 65, 68, 72], at = Math.round((e / 2) * beat), n = Math.round(beat * 0.47); for (const m of ch) { const f = hz(m) / sr; let ph = r.next(); for (let i = 0; i < n; i++) { const s = i / n, a = Math.min(1, s * 14) * Math.min(1, (1 - s) * 7); ph += f; if (ph >= 1) ph -= 1; const p2 = ph >= 0.68 ? ph - 0.68 : ph + 0.32; reed.d[(at + i) % out.length] += (ph - p2 - 0.18 - (blep(ph, f) - blep(p2, f)) * 0.5) * a * acc * 0.12; } } }
  // [eighth, note, length]: my own tune, asked twice and answered twice
  const A = [[0, 77, 1], [1, 80, 1], [2, 82, 2], [5, 80, 1], [6, 77, 1], [7, 75, 1], [8, 77, 3], [12, 72, 1], [13, 75, 1], [14, 77, 1]], B = [[0, 84, 2], [2, 82, 1], [3, 80, 1], [4, 82, 1], [6, 77, 2], [9, 75, 1], [10, 72, 1], [11, 70, 1], [12, 72, 3]], C = [[0, 77, 1], [1, 77, 1], [2, 80, 1], [3, 82, 1], [4, 84, 3], [8, 87, 1], [9, 84, 1], [10, 82, 1], [11, 80, 1], [12, 77, 3]];
  [A, B, A, C].forEach((ph, q) => { for (const [e, m, l] of ph) { const t = (q * 16 + e) / 2, L = Math.min(1.1, (l * 30) / BPM + 0.35); if (l > 1 || r.next() < 0.3) mix(lead.d, pluck(sr, 0.1, hz(m - 2), 0.2, r, 0.98), t * beat - 0.055 * sr, 0.35, true); mix(lead.d, pluck(sr, L, hz(m), 0.25, r, 0.992), t * beat, 0.8, true); if (l >= 2) for (let j = 1; j < l * 2; j++) mix(lead.d, pluck(sr, 0.25, hz(m), 0.3, r, 0.985), (t + j / 4) * beat, 0.34, true); } });
  for (let b = 0; b < 32; b++) { const m = [29, 36, 29, 32, 34, 29, 27, 24][(b + (b >> 4)) % 8]; saw(bass.d, sr, b * beat, beat * 0.8, hz(m + 12), 0.5, env(0.005, 4)); mix(out, k.kick, b * beat, b % 2 ? 0.35 : 0.7, true); if (b % 2) mix(out, k.rim, b * beat, 0.35, true); mix(out, k.hat, (b + 0.5) * beat, 0.24, true); mix(out, k.hat, (b + 0.75) * beat, 0.1, true); }
  bass.done(0.6, 480, 1); reed.done(0.95, 3400); lead.done(0.85, 700, 0.5, 'hp'); return level(out, 0.15);
}
/** a beach bar at two thirds speed: the weight is on the third beat */
function reggae(sr: number, r: Rng) {
  const bpm = (BPM * 2) / 3, { beat, out } = bars(4, bpm, sr), k = kit(sr, r), org = new Part(out, sr), bass = new Part(out, sr), CH = [[65, 68, 72], [65, 68, 72], [65, 70, 73], [63, 67, 70]];
  const organ = (m: number, L: number) => tone(sr, L, 0.004, 0.03, (t) => { const w = TAU * hz(m) * t; return Math.sin(w) + 0.6 * Math.sin(w * 2) + 0.35 * Math.sin(w * 3) + 0.12 * Math.sin(w * 6); });
  for (let b = 0; b < 16; b++) { const c = CH[b >> 2]; for (const m of c) { mix(org.d, organ(m, 0.12), (b + 0.5) * beat, 0.2, true); if (b % 4 === 3) mix(org.d, organ(m, 0.07), (b + 0.77) * beat, 0.1, true); } mix(out, k.hat, b * beat, 0.12, true); mix(out, k.hat, (b + 0.52) * beat, 0.22, true); if (b % 4 === 2) { mix(out, k.kick, b * beat, 0.9, true); mix(out, k.rim, b * beat, 0.6, true); } }
  const line: [number, number, number][] = [[0, 29, 0.7], [1.5, 32, 0.4], [2, 36, 0.9], [3.5, 34, 0.4], [4, 29, 0.6], [5.5, 29, 0.3], [6, 41, 0.7], [7, 39, 0.7], [8, 34, 0.8], [9.5, 37, 0.4], [10, 41, 0.9], [12, 27, 0.8], [13.5, 31, 0.4], [14, 34, 0.7], [15, 31, 0.7]]; for (const [b, m, l] of line) { const L = l * (60 / bpm); mix(bass.d, tone(sr, L, 0.01, 0.06, (t) => { const w = TAU * hz(m) * t; return Math.sin(w + 0.5 * Math.sin(w * 2) * Math.exp(-t * 5)) + 0.35 * Math.sin(2 * w) + 0.18 * Math.sin(3 * w); }), b * beat, 0.62, true); }
  org.done(0.9, 2600); bass.done(1); return level(out, 0.15);
}
/** a hotel piano after everyone sensible has gone to bed */
function lounge(sr: number, r: Rng) {
  const bpm = BPM / 2, { beat, out } = bars(4, bpm, sr), k = kit(sr, r), CH = [[41, 56, 60, 63, 67], [46, 56, 60, 61, 65], [39, 55, 58, 61, 65], [44, 55, 60, 63, 70]], cache = new Map<number, Float32Array>();
  const key = (m: number) => { let d = cache.get(m); if (!d) { const f = hz(m), dull = Math.max(0.25, 1 - (m - 40) / 60); d = modal(sr, 2.6, f, [[1, 1, 2.6 * dull + 0.8], [2.002, 0.5 * dull + 0.1, 1.7], [3.006, 0.28 * dull, 1.1], [4.014, 0.16 * dull, 0.7], [5.03, 0.09 * dull, 0.5], [6.05, 0.05, 0.3]], 0.003); cache.set(m, d); } return d; };
  for (let b = 0; b < 4; b++) { CH[b].forEach((m, i) => { mix(out, key(m), (b * 4 + (i ? 0.02 + i * 0.012 : 0)) * beat, i ? 0.13 : 0.24, true); if (i && b % 2 === 0) mix(out, key(m), (b * 4 + 2.34 + i * 0.01) * beat, 0.075, true); }); for (let e = 0; e < 4; e++) { mix(out, k.brush, (b * 4 + e) * beat, e % 2 ? 0.13 : 0.06, true); mix(out, k.hat, (b * 4 + e + 0.67) * beat, 0.05, true); } mix(out, key(CH[b][0] - 12), (b * 4 + 2) * beat, 0.16, true); }
  for (const [t, m, g] of [[0.67, 72, 0.16], [1, 75, 0.2], [1.67, 79, 0.18], [2, 77, 0.2], [3.33, 75, 0.12], [4.67, 73, 0.16], [5, 72, 0.18], [6, 68, 0.2], [8.33, 70, 0.14], [8.67, 73, 0.16], [9, 77, 0.2], [10.67, 75, 0.14], [11, 73, 0.16], [12, 72, 0.22], [13.67, 67, 0.12], [14, 68, 0.14]] as const) mix(out, key(m), t * beat + r.bi() * 0.012 * sr, g, true); return level(out, 0.12);
}
/** the pub band at the end of the soi: two guitars and a drummer who means it */
function pub(sr: number, r: Rng) {
  const bpm = (BPM * 3) / 4, { beat, out } = bars(4, bpm, sr), k = kit(sr, r), gt = new Part(out, sr), bass = new Part(out, sr), lead = new Part(out, sr), root = [41, 37, 44, 39];
  for (let e = 0; e < 32; e++) { const m = root[e >> 3], n = beat * (e % 8 === 0 ? 0.9 : 0.36), g = e % 2 ? 0.55 : 1; for (const q of [0, 7, 12]) for (const dt of [-0.07, 0.08]) saw(gt.d, sr, (e / 2) * beat, n, hz(m + 12 + q + dt), 0.2 * g, env(0.003, 3), r.next()); saw(bass.d, sr, (e / 2) * beat, beat * 0.42, hz(m), 0.5, env(0.004, 3)); mix(out, k.hat, (e / 2) * beat, e % 2 ? 0.2 : 0.32, true); }
  for (let i = 0; i < gt.d.length; i++) gt.d[i] = Math.tanh(gt.d[i] * 3.2);
  for (let b = 0; b < 16; b++) { if (b % 2) mix(out, k.snare, b * beat, 0.8, true); else mix(out, k.kick, b * beat, 0.95, true); if (b % 4 === 2) mix(out, k.kick, (b + 0.5) * beat, 0.7, true); if (b === 0) mix(out, k.open, 0, 0.6, true); }
  for (const [t, m, l] of [[0, 72, 1.4], [1.5, 75, 0.5], [2, 77, 1.8], [4, 77, 0.9], [5, 80, 0.5], [5.5, 77, 2.2], [8, 75, 1.4], [9.5, 72, 0.5], [10, 75, 1.9], [12, 74 - 2, 1], [13, 70, 1], [14, 67, 1.8]] as const) { const L = Math.round(l * beat); let ph = 0; for (let i = 0; i < L; i++) { const s = i / sr, f = hz(m) * (1 - 0.06 * Math.exp(-s * 24)) * (1 + 0.007 * Math.min(1, s * 2) * Math.sin(TAU * 5.4 * s)); ph += f / sr; if (ph >= 1) ph -= 1; lead.d[(Math.round(t * beat) + i) % out.length] += Math.tanh((ph * 2 - 1 - blep(ph, f / sr)) * 1.4) * Math.min(1, s / 0.01) * Math.min(1, (L - i) / (0.05 * sr)) * 0.4; } }
  gt.done(0.24, 3000, 0.8); bass.done(0.5, 420, 1); lead.done(0.42, 2600); return level(out, 0.16);
}
export const GROOVES: Record<string, Recipe> = { club: { sr: SR, make: club }, morlam: { sr: SR, make: morlam }, reggae: { sr: SR, make: reggae }, lounge: { sr: 12000, make: lounge }, pub: { sr: SR, make: pub } };
/** which band plays where: thumping doors are the most common on this strip */
export const GROOVE_OF = ['club', 'morlam', 'reggae', 'pub', 'lounge', 'club', 'morlam'] as const;

// ---------------------------------------------------------------- the score's few instruments
const X = 24000;
/** the heart: round, very low and long. The weight is at 44 Hz; its octaves up to 175 Hz are what a phone can say of it. */
const heart = (sr: number) => ends(tone(sr, 1.05, 0.007, 0.45, (t) => { const p = 43.65 * t + 0.62 * (1 - Math.exp(-t * 22)); return Math.tanh((Math.sin(TAU * p) * Math.exp(-t * 3.4) + Math.sin(TAU * p * 2 + 0.4) * Math.exp(-t * 4.6) * 0.5 + Math.sin(TAU * p * 3 + 1) * Math.exp(-t * 5.6) * 0.34 + Math.sin(TAU * p * 4) * Math.exp(-t * 7) * 0.24) * 1.25) + Math.sin(TAU * p * 6) * Math.exp(-t * 13) * 0.13 + Math.sin(TAU * p * 8) * Math.exp(-t * 20) * 0.06; }), sr, 0.002, 0.05);
/** one dark, low chord, struck: F minor with the ninth folded into it. What you hear afterwards is what the delay makes of it. */
function stab(sr: number, r: Rng, notes: number[]) { const n = Math.round(1.25 * sr), d = new Float32Array(n); for (const m of notes) for (const dt of [-0.09, 0.02, 0.11]) saw(d, sr, 0, n, hz(m + dt), 0.12, env(0.009, 3.6, 0.35), r.next()); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * 1.5) + r.bi() * 0.012 * Math.exp(-i / (sr * 0.05)); return topTo09(ends(d, sr)); }
const topTo09 = (d: Float32Array) => { let p = 0; for (const x of d) p = Math.max(p, Math.abs(x)); for (let i = 0; i < d.length; i++) d[i] *= 0.9 / (p || 1); return d; };
/** many tired players holding one note, none of them quite on it, low down */
function strings(sr: number, r: Rng) {
  const L = 7.4, n = Math.round(L * sr), x = Math.round(1.2 * sr), d = new Float32Array(n + x), f = hz(41); for (let v = 0; v < 7; v++) { const c = (v - 3) * 4.2 + r.bi() * 3, vib = r.range(4.1, 5.6), dep = r.range(0.002, 0.005), p0 = r.next() * 6; let ph = r.next(), lp = 0, dt = 0, am = 0; const dt0 = (f * Math.pow(2, c / 1200)) / sr; for (let i = 0; i < d.length; i++) { if ((i & 63) === 0) { const s = i / sr; dt = dt0 * (1 + dep * Math.sin(TAU * vib * s + p0) + 0.0025 * Math.sin(s * 0.9 + p0 * 2)); am = 0.2 * (0.8 + 0.2 * Math.sin(s * 1.7 + p0)); } ph += dt; if (ph >= 1) ph -= 1; lp += (ph * 2 - 1 - blep(ph, dt) - lp) * 0.32; d[i] += lp * am; } }
  const b = new Biquad('bp', 260, 1.3, sr), c = new Biquad('bp', 700, 1.6, sr), o = secs(L, sr); for (let i = 0; i < d.length; i++) { const w = d[i] + r.bi() * 0.012; d[i] = d[i] * 0.4 + b.run(w) * 0.6 + c.run(w) * 0.45; } for (let i = 0; i < n; i++) { const u = i < x ? i / x : 1; o[i] = d[i] * Math.sin((u * Math.PI) / 2) + (i < x ? d[n + i] * Math.cos((u * Math.PI) / 2) : 0); } return level(o, 0.14);
}
/** a held vowel from nobody: it opens, bends and closes, and never says anything */
function ghost(sr: number, r: Rng, a: [number, number], b: [number, number], bend: number) {
  const n = Math.round(2.6 * sr), d = new Float32Array(n), F1 = new Biquad('bp', a[0], 7, sr), F2 = new Biquad('bp', a[1], 9, sr), F3 = new Biquad('bp', 2700, 8, sr); let ph = 0, ph2 = 0.3; for (let i = 0; i < n; i++) { const u = i / n, s = i / sr, m = u * u * (3 - 2 * u); if ((i & 63) === 0) { F1.set(a[0] + (b[0] - a[0]) * m, 7); F2.set(a[1] + (b[1] - a[1]) * m, 9); } const f = hz(65) * Math.pow(2, (bend * Math.sin(Math.PI * Math.min(1, u * 1.3) - 0.6)) / 12) * (1 + 0.006 * Math.sin(TAU * 4.7 * s) * Math.min(1, s)); ph += f / sr; if (ph >= 1) ph -= 1; ph2 += (f * 1.006) / sr; if (ph2 >= 1) ph2 -= 1; const g = (1 - ph) * (1 - ph) * (1 - ph) + (1 - ph2) * (1 - ph2) * (1 - ph2) - 0.5 + r.bi() * 0.09; d[i] = (F1.run(g) + F2.run(g) * 0.5 + F3.run(g) * 0.12) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 1.5); } return topTo09(d);
}
export const PARTS: Record<string, Recipe> = {
  heart: { sr: X, make: (sr) => topTo09(heart(sr)) }, stabA: { sr: X, make: (sr, r) => stab(sr, r, [41, 53, 56, 60, 67]) }, stabB: { sr: X, make: (sr, r) => stab(sr, r, [37, 53, 56, 60, 63]) }, strings: { sr: 12000, make: strings },
  ghostA: { sr: X, make: (sr, r) => ghost(sr, r, [640, 1080], [330, 760], 0.7) }, ghostB: { sr: X, make: (sr, r) => ghost(sr, r, [360, 820], [560, 1250], -1.1) },
  click: { sr: X, make: (sr) => topTo09(modal(sr, 0.05, 2300, [[1, 1, 0.012], [1.71, 0.6, 0.01], [3.2, 0.4, 0.006]])) }, rim: { sr: X, make: (sr) => topTo09(modal(sr, 0.16, 820, [[1, 1, 0.07], [2.17, 0.8, 0.045], [3.6, 0.4, 0.03]])) },
  keys: { sr: X, make: (sr, r) => { const d = secs(0.42, sr); for (let k = 0; k < 7; k++) mix(d, modal(sr, 0.12, r.range(3100, 6900), [[1, 1, 0.09], [1.38, 0.6, 0.06], [1.93, 0.4, 0.04]]), r.range(0, 0.26) * sr, r.range(0.2, 1)); return topTo09(ends(d, sr)); } },
  flick: { sr: X, make: (sr, r) => { const d = secs(0.3, sr); mix(d, modal(sr, 0.05, 2900, [[1, 1, 0.02], [1.6, 0.7, 0.014]]), 0, 0.8); mix(d, filt(tone(sr, 0.09, 0.002, 0.06, (t) => r.bi() * (0.4 + 0.6 * Math.abs(Math.sin(TAU * 90 * t)))), sr, 'hp', 3000), 0.045 * sr, 0.5); mix(d, filt(tone(sr, 0.14, 0.02, 0.1, () => r.bi()), sr, 'lp', 900), 0.12 * sr, 0.25); return topTo09(ends(d, sr)); } },
  brush: { sr: X, make: (sr, r) => topTo09(filt(tone(sr, 0.22, 0.03, 0.15, (t) => r.bi() * (0.6 + 0.4 * Math.sin(TAU * 31 * t))), sr, 'bp', 5200, 0.8)) }, snap: { sr: X, make: (sr, r) => topTo09(filt(tone(sr, 0.2, 0.001, 0.12, (t) => r.bi() * (Math.exp(-t * 34) + 0.5 * Math.exp(-Math.abs(t - 0.013) * 400)) + 0.4 * Math.sin(TAU * 240 * t) * Math.exp(-t * 40)), sr, 'bp', 1900, 0.5)) },
};
