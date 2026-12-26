// Everything that goes round: engines that pass, food, bells, crowds, waves, insects, wind. All made here from arithmetic.
// Anything with a pitch is in F minor, the key of the score, so that the street can dissolve into the music.
import { Biquad, clamp, drift, ends, filt, hz, level, mix, modal, Rng, seam, TAU, tone, topTo, white } from './dsp';
import { DIESEL, Motor, PICKUP, SALOON, SCOOTER, TWOSTROKE, type MotorShape } from './motor';

/** `wide`: kept as two ears of the same loop, half a turn apart */
export interface Recipe { wide?: boolean; sr: number; make: (sr: number, r: Rng) => Float32Array }
const LR = 24000;

// ---------------------------------------------------------------- engines and tyres
/** rolling tyres: a roar near 800 Hz with a little hiss on top */
function tyres(n: number, sr: number, r: Rng, low: number, wetness: number) {
  const a = new Biquad('bp', low, 0.7, sr), b = new Biquad('hp', 3200, 0.7, sr), w = drift(n, 23, r), d = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = r.bi(); d[i] = (a.run(x) + b.run(x) * wetness) * (0.8 + 0.4 * w[i]); } return d;
}
function engine(shape: MotorShape, sr: number, len: number, rpm: number, load: number, r: Rng, wave = 0) {
  const cycles = Math.round((len * rpm) / 120), n = Math.round((cycles * 120 * sr) / rpm), x = Math.round(0.05 * sr), d = new Float32Array(n + x), m = new Motor(shape, sr, 1 + Math.floor(r.next() * 9999)), p = { rpm, load, road: 0, brake: 0, squeak: 0, alive: 1 };
  m.run(new Float32Array(Math.round((sr * 240) / rpm)), p); const step = 256; for (let i = 0; i < d.length; i += step) { const o = d.subarray(i, Math.min(d.length, i + step)); p.load = clamp(load + wave * Math.sin((TAU * i) / n), 0, 1); m.run(o, p); } return seam(d, x);
}
function vehicle(shape: MotorShape, len: number, rpm: number, load: number, roar: number, low: number, wet: number, wave = 0): Recipe {
  return { sr: LR, make: (sr, r) => { const e = level(engine(shape, sr, len, rpm, load, r, wave), 0.16); const x = Math.round(0.2 * sr), t = level(seam(tyres(e.length + x, sr, r, low, wet), x), 0.16); for (let i = 0; i < e.length; i++) e[i] = e[i] * (1 - roar) + t[i] * roar; return level(e, 0.16); } };
}

// ---------------------------------------------------------------- people without words
/** one voice in a room, never a word: a buzz through wandering vowel shapes that never land on anything */
function babble(d: Float32Array, sr: number, r: Rng, f0: number, g: number) {
  const n = d.length, a = new Biquad('bp', 500, 5, sr), b = new Biquad('bp', 1500, 7, sr), c = new Biquad('bp', 2600, 6, sr); let ph = r.next(), i = 0, F1 = 500, F2 = 1500, t1 = 500, t2 = 1500, e = 0, br = 0, aim = 0;
  while (i < n) {
    const talk = r.next() > 0.24, len = Math.round(sr * (talk ? r.range(0.08, 0.26) : r.range(0.25, 0.9))), top = talk ? r.range(0.4, 1) : 0, p0 = f0 * r.range(0.86, 1.25), p1 = p0 * r.range(0.86, 1.12); t1 = r.range(300, 800); t2 = r.range(850, 2100);
    for (let k = 0; k < len && i < n; k++, i++) {
      if ((k & 63) === 0) { F1 += (t1 - F1) * 0.09; F2 += (t2 - F2) * 0.09; a.set(F1, 5); b.set(F2, 7); }
      const u = k / len; if ((k & 15) === 0) aim = top * Math.sin(Math.PI * Math.min(1, u * 1.15)); e += (aim - e) * 0.004; const dt = (p0 + (p1 - p0) * u) / sr; ph += dt; if (ph >= 1) ph -= 1; br = r.bi();
      const s = ((1 - ph) * (1 - ph) * (1 - ph) - 0.25 + br * 0.12) * e; d[i] += (a.run(s) + b.run(s) * 0.55 + c.run(s) * 0.22) * g;
    }
  }
}
/** laughter as a texture: a run of soft breath-pulses that fall */
function laugh(d: Float32Array, sr: number, r: Rng, at: number, f: number, g: number) {
  const n = 5 + Math.floor(r.next() * 4), a = new Biquad('bp', 830, 3, sr), b = new Biquad('bp', 1420, 4, sr); let ph = 0, k0 = Math.round(at * sr);
  for (let q = 0; q < n; q++) { const L = Math.round(sr * r.range(0.15, 0.2)), top = Math.pow(0.86, q) * (q === 0 ? 0.7 : 1); for (let k = 0; k < L; k++) { const u = k / L, e = top * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.5)), 2), pf = f * (1.12 - q * 0.05) * (1 - 0.14 * u); ph += pf / sr; if (ph > 1) ph -= 1; const s = (Math.pow(1 - ph, 2) - 0.33) * e * (u < 0.66 ? 1 : 0) + r.bi() * 0.35 * (u < 0.2 || u > 0.6 ? 0.5 * top * (1 - u) : e * 0.4); d[(k0 + k) % d.length] += (a.run(s) + b.run(s) * 0.7) * g; } k0 += L; }
}
function crowd(sr: number, r: Rng) { const n = Math.round(9.1 * sr), x = Math.round(0.4 * sr), d = new Float32Array(n + x); for (const f of [104, 118, 131, 176, 198, 215, 236]) babble(d, sr, r, f, 1); laugh(d, sr, r, 2.2, 262, 1.1); laugh(d, sr, r, 6.1, 178, 0.9); return level(filt(seam(d, x), sr, 'lp', 3800), 0.12); }

// ---------------------------------------------------------------- the street
const WOK: [number, number, number][] = [[1, 1, 0.42], [1.47, 0.7, 0.3], [2.09, 0.6, 0.22], [2.76, 0.45, 0.18], [3.9, 0.35, 0.1], [5.3, 0.25, 0.06]];
function food(sr: number, r: Rng) {
  const n = Math.round(7.9 * sr), x = Math.round(0.3 * sr), d = new Float32Array(n + x), w = drift(n + x, 17, r), a = new Biquad('hp', 2600, 0.6, sr), b = new Biquad('bp', 5200, 0.7, sr); let c = 0;
  for (let i = 0; i < d.length; i++) { if (r.next() < 0.0035 * (0.4 + w[i])) c += r.range(0.4, 2.4); c *= 0.9955; const s = r.bi(); d[i] = a.run(s) * 0.2 * (0.35 + w[i]) + b.run(s) * c * 0.55; } // fat spitting
  const o = level(seam(d, x), 0.075); for (const [t, f, g] of [[0.7, 640, 0.2], [0.98, 655, 0.13], [2.9, 640, 0.18], [3.4, 610, 0.09], [5.2, 662, 0.22], [5.42, 640, 0.13], [5.64, 650, 0.1]] as const) mix(o, modal(sr, 0.6, f, WOK), t * sr, g, true);
  for (const t of [1.5, 4.1, 6.5]) { const L = Math.round(0.24 * sr), q = new Biquad('bp', 2800, 5, sr), s = new Float32Array(L); for (let i = 0; i < L; i++) { const u = i / L; if ((i & 31) === 0) q.set(2300 + 1500 * u, 5); s[i] = q.run(r.bi()) * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(i * 0.09)); } mix(o, s, t * sr, 0.45, true); } // the ladle round the wok
  return o;
}
function sea(sr: number, r: Rng) {
  const n = Math.round(12.6 * sr), d = new Float32Array(n);
  for (const [t, big] of [[0, 1], [4.4, 0.7], [8.3, 0.9]] as const) { // it draws up, falls, and runs back over the sand
    const L = Math.round(7 * sr), a = new Biquad('lp', 200, 0.6, sr), h = new Biquad('hp', 2600, 0.6, sr); for (let i = 0; i < L; i++) { const u = i / sr, rise = clamp(u / 2.1, 0, 1), fall = u > 2.1 ? Math.exp(-(u - 2.1) / 0.95) : Math.pow(rise, 3), run = u > 2.2 ? Math.min(1, (u - 2.2) / 0.7) * Math.exp(-(u - 2.2) / 1.5) : 0, out = Math.min(1, (7 - u) / 1); if ((i & 63) === 0) a.set(160 + 2300 * fall, 0.6); const w = r.bi(); d[(Math.round(t * sr) + i) % n] += (a.run(w) * (0.1 + 0.9 * fall) + h.run(w) * run * 0.28) * out * big; } }
  return level(d, 0.11);
}
/** the river against a wall: slow slaps and small bubbles, close to the ear and quiet */
function water(sr: number, r: Rng) {
  const n = Math.round(10.4 * sr), d = new Float32Array(n), a = new Biquad('lp', 420, 0.7, sr), w = drift(n, 11, r); for (let i = 0; i < n; i++) d[i] = a.run(r.bi()) * 0.16 * (0.3 + w[i]);
  for (const [t, g, f] of [[0.6, 1, 420], [2.3, 0.6, 520], [3.1, 0.8, 380], [5.0, 1, 460], [6.4, 0.5, 560], [7.2, 0.9, 400], [9.1, 0.7, 500]] as const) { const L = Math.round(0.9 * sr), q = new Biquad('bp', f, 1.6, sr), h = new Biquad('hp', 1500, 0.6, sr), s = new Float32Array(L); for (let i = 0; i < L; i++) { const u = i / L; if ((i & 63) === 0) q.set(f * (1.5 - 0.8 * u), 1.6); const x = r.bi(); s[i] = (q.run(x) + h.run(x) * 0.09) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.5)), 2) * g; } mix(d, s, t * sr, 0.5, true); for (let k = 0; k < 5; k++) { const B = Math.round(sr * r.range(0.02, 0.05)), bf = r.range(500, 1300), b = new Float32Array(B); for (let i = 0; i < B; i++) { const u = i / B; b[i] = Math.sin((TAU * bf * (1 + 0.6 * u) * i) / sr) * Math.sin(Math.PI * u) * (1 - u); } mix(d, b, (t + r.range(0.1, 0.8)) * sr, r.range(0.05, 0.2) * g, true); } } return level(d, 0.08);
}
function train(sr: number, r: Rng) {
  const n = Math.round(6.4 * sr), x = Math.round(0.3 * sr), d = new Float32Array(n + x), lo = new Biquad('lp', 130, 0.9, sr), m1 = new Biquad('bp', 262, 6, sr), m2 = new Biquad('bp', 610, 4, sr), hi = new Biquad('bp', 1900, 1.2, sr), w = drift(n + x, 19, r), sq = drift(n + x, 7, r), wb = drift(n + x, 60, r); let p1 = 0, p2 = 0, p3 = 0;
  for (let i = 0; i < d.length; i++) { const s = r.bi(), q = Math.pow(clamp((sq[i] - 0.55) / 0.45, 0, 1), 1.5); p1 += (2793 * (1 + 0.006 * (wb[i] - 0.5))) / sr; p2 += (4186 * (1 + 0.008 * (wb[i] - 0.5))) / sr; p3 += (349.2 * (1 + 0.004 * w[i])) / sr; d[i] = lo.run(s) * 5 * (0.7 + 0.6 * w[i]) + m1.run(s) * 0.9 + m2.run(s) * 0.7 * (0.5 + w[i]) + hi.run(s) * 0.22 + (Math.sin(TAU * p1) + 0.5 * Math.sin(TAU * p2)) * q * 0.11 * (0.7 + 0.3 * s) + Math.sin(TAU * p3 + 1.6 * Math.sin(TAU * p3 * 2)) * 0.035; }
  const o = seam(d, x), clack = modal(sr, 0.14, 170, [[1, 1, 0.08], [2.3, 0.7, 0.05], [5.1, 0.5, 0.03], [11, 0.3, 0.015]]); for (let b = 0; b < 8; b++) for (const k of [0, 0.11]) mix(o, clack, ((b * 6.4) / 8 + k) * sr, 0.95, true); return level(o, 0.15);
}
/** crickets by the river: two or three close, a haze behind */
function insects(sr: number, r: Rng) {
  const n = Math.round(8.3 * sr), d = new Float32Array(n), haze = drift(n, 9, r);
  for (const [f, rate, per, g] of [[4186, 44, 0.553, 0.5], [4699, 52, 0.415, 0.32], [3729, 36, 1.0375, 0.4]] as const) { const reps = Math.round(8.3 / per), P = n / reps; for (let k = 0; k < reps; k++) { if (r.next() < 0.12) continue; const L = Math.round((3.2 / rate) * sr), at = Math.round(k * P + r.range(0, 0.01) * sr); for (let i = 0; i < L; i++) { const e = Math.pow(Math.max(0, Math.sin((Math.PI * i * rate) / sr)), 2) * Math.sin((Math.PI * i) / L); d[(at + i) % n] += Math.sin((TAU * f * i) / sr) * e * g; } } }
  const hf = Math.round(6272 * 8.3) / 8.3, am = Math.round(87 * 8.3) / 8.3; for (let i = 0; i < n; i++) d[i] += Math.sin((TAU * hf * i) / sr) * (0.5 + 0.5 * Math.sin((TAU * am * i) / sr)) * 0.03 * haze[i] * haze[i] * (0.6 + 0.4 * r.bi()); return level(d, 0.05);
}
/** wind in the stays of the bridge: narrow bands of air tuned to F and C, each breathing on its own */
function cables(sr: number, r: Rng) {
  const n = Math.round(11.3 * sr), x = Math.round(0.8 * sr), N = n + x, d = new Float32Array(N); const w = white(N, r);
  for (const [m, g] of [[41, 1], [48, 0.8], [53, 0.75], [60, 0.55], [65, 0.4], [68, 0.22], [72, 0.2]] as const) { const q = 55, b = new Biquad('bp', hz(m), q, sr), c = new Biquad('bp', hz(m) * 1.003, q, sr), e = drift(N, 7 + Math.floor(r.next() * 5), r); for (let i = 0; i < N; i++) d[i] += c.run(b.run(w[i])) * g * (0.12 + e[i] * e[i]) * 9; }
  const lo = new Biquad('bp', 240, 0.6, sr), e = drift(N, 9, r); for (let i = 0; i < N; i++) d[i] += lo.run(w[(i * 7) % N]) * 0.05 * (0.3 + e[i]); return level(seam(d, x), 0.1);
}
const BELL: [number, number, number][] = [[1, 1, 2.2], [2.02, 0.5, 1.5], [2.76, 0.45, 1.1], [4.07, 0.25, 0.7], [5.43, 0.2, 0.45], [8.9, 0.08, 0.2]];
export const GONG: [number, number, number][] = [[1, 1, 7.5], [1.004, 0.7, 7], [1.51, 0.5, 5.2], [2.0, 0.62, 5], [2.013, 0.4, 4.6], [2.67, 0.34, 3.4], [3.36, 0.3, 2.6], [4.2, 0.24, 1.9], [5.4, 0.16, 1.2], [6.8, 0.1, 0.8]];
/** little bells along the temple eaves, and one low gong a long way in */
function temple(sr: number, r: Rng) {
  const n = Math.round(12.4 * sr), d = new Float32Array(n); mix(d, modal(sr, 9, hz(41), GONG, 0.02), 0.6 * sr, 0.34, true); const notes = [89, 92, 94, 96, 99, 101].map((m) => modal(sr, 2.6, hz(m), BELL));
  for (let t = 0; t < 12; t += r.range(0.12, 0.3)) { const gust = Math.pow(0.5 + 0.5 * Math.sin((TAU * t) / 6.2), 2); if (r.next() < 0.12 + 0.6 * gust) mix(d, r.pick(notes), t * sr, 0.03 + 0.06 * gust * r.next(), true); } return topTo(d, 0.6);
}
function spa(sr: number, r: Rng) {
  const n = Math.round(11.7 * sr), d = new Float32Array(n), notes = [80, 84, 87, 89, 92].map((m) => modal(sr, 3.6, hz(m), [[1, 1, 3], [2.756, 0.28, 1.2], [5.4, 0.1, 0.4]], 0.004)); let last = -1;
  for (let t = 0.2; t < 11.4; t += r.range(0.7, 1.7)) { let k = Math.floor(r.next() * notes.length); if (k === last) k = (k + 2) % notes.length; last = k; mix(d, notes[k], t * sr, 0.1 + 0.1 * r.next(), true); }
  for (let t = 0; t < 11.6; t += r.range(0.03, 0.22)) { const L = Math.round(sr * r.range(0.015, 0.05)), f = r.range(700, 2100), s = new Float32Array(L); for (let i = 0; i < L; i++) { const u = i / L; s[i] = Math.sin((TAU * f * (1 + 0.5 * u) * i) / sr) * Math.sin(Math.PI * u) * (1 - u); } mix(d, s, t * sr, r.range(0.004, 0.03), true); } return topTo(d, 0.5); // and water in a stone bowl
}
/** the fridges and the fan of a shop that never shuts */
function shop(sr: number, r: Rng) { const n = Math.round(3 * sr), x = Math.round(0.2 * sr), d = new Float32Array(n + x), a = new Biquad('bp', 520, 0.6, sr); for (let i = 0; i < n + x; i++) { const t = i / sr; d[i] = a.run(r.bi()) * 0.5 + Math.sin(TAU * 100 * t) * 0.2 + Math.sin(TAU * 200 * t + 1) * 0.12 + Math.sin(TAU * 300 * t + 2) * 0.09 + Math.sin(TAU * 700 * t) * 0.015; } return level(seam(d, x), 0.08); }
function idle(sr: number, r: Rng) { const a = engine(SCOOTER, sr, 4.4, 1860, 0.12, r), b = engine(SCOOTER, sr, 4.4, 2070, 0.12, r), n = Math.min(a.length, b.length), o = new Float32Array(n), x = 1200; for (let i = 0; i < n; i++) o[i] = a[i] + 0.7 * b[i]; for (let i = 0; i < x; i++) { const u = i / x; o[n - 1 - i] *= u + (1 - u) * 0.4; o[i] *= u + (1 - u) * 0.4; } return level(o, 0.11); }

// ---------------------------------------------------------------- air
/** what a helmet hears: slow heavy air that shoves, with gusts that come in runs */
function buffet(sr: number, r: Rng) {
  const n = Math.round(9.7 * sr), x = Math.round(0.5 * sr), N = n + x, d = new Float32Array(N), g = drift(N, 61, r), g2 = drift(N, 23, r), g3 = drift(N, 7, r), lo = new Biquad('lp', 105, 0.6, sr), mi = new Biquad('bp', 330, 0.7, sr), hp = new Biquad('hp', 26, 0.7, sr);
  for (let i = 0; i < N; i++) { const w = r.bi(), e = Math.exp((g[i] - 0.5) * 1.5 + (g2[i] - 0.5) * 1.3 + (g3[i] - 0.5) * 0.7); d[i] = hp.run(lo.run(w) * 3.4 * e + mi.run(w) * 0.62 * Math.pow(e, 1.25)); } return level(seam(d, x), 0.14);
}
function rush(sr: number, r: Rng) {
  const n = Math.round(7.3 * sr), x = Math.round(0.5 * sr), N = n + x, d = new Float32Array(N), g = drift(N, 37, r), g2 = drift(N, 11, r), a = new Biquad('bp', 430, 0.8, sr), b = new Biquad('bp', 1080, 0.8, sr), c = new Biquad('bp', 2300, 0.7, sr);
  for (let i = 0; i < N; i++) { const w = r.bi(), e = Math.exp((g[i] - 0.5) * 0.9 + (g2[i] - 0.5) * 0.6); d[i] = (a.run(w) * 1.2 + b.run(w) * 0.62 * e + c.run(w) * 0.13 * e * e) * e; } return level(seam(d, x), 0.14);
}
const tint = (sr: number, r: Rng, len: number, type: 'hp' | 'bp', f: number) => { const x = Math.round(0.05 * sr); return level(seam(filt(white(Math.round(len * sr) + x, r), sr, type, f, 0.55), x), 0.14); };
/** the city a mile away: a low roar with nothing you can name in it */
function city(sr: number, r: Rng) { const n = Math.round(8.9 * sr), x = Math.round(0.5 * sr), N = n + x, d = new Float32Array(N), g = drift(N, 9, r), h = drift(N, 13, r), a = new Biquad('lp', 260, 0.5, sr), b = new Biquad('bp', 640, 0.6, sr); for (let i = 0; i < N; i++) { const w = r.bi(); d[i] = a.run(w) * 1.6 * (0.6 + 0.6 * g[i]) + b.run(w) * 0.3 * (0.5 + h[i]); } return level(seam(d, x), 0.1); }
/** a needle in an old groove */
function crackle(sr: number, r: Rng, len: number) {
  const n = Math.round(len * sr), d = new Float32Array(n), q = new Biquad('hp', 900, 0.6, sr), w = drift(n, 13, r); for (let i = 0; i < n; i++) d[i] = q.run(r.bi()) * 0.006;
  for (let t = 0; t < len; t += -Math.log(1 - r.next() * 0.999) / (5 + 14 * w[Math.min(n - 1, Math.floor(t * sr))])) { const big = r.next(), g = Math.pow(big, 6) * 0.5 + 0.03, L = Math.round(sr * r.range(0.0006, 0.003)), f = r.range(900, 5200); for (let i = 0; i < L * 3; i++) d[(Math.floor(t * sr) + i) % n] += Math.sin((TAU * f * i) / sr) * Math.exp(-i / L) * g; } return d;
}
function rain(sr: number, r: Rng) { const n = Math.round(6.7 * sr), x = Math.round(0.4 * sr), d = new Float32Array(n + x), a = new Biquad('hp', 1800, 0.5, sr), b = new Biquad('bp', 900, 0.5, sr); for (let i = 0; i < n + x; i++) { const w = r.bi(); d[i] = a.run(w) * 0.35 + b.run(w) * 0.2; } for (let k = 0; k < 900; k++) { const at = Math.floor(r.next() * n), f = r.range(1400, 5600), g = Math.pow(r.next(), 3) * 1.1, L = Math.round(sr * 0.0016); for (let i = 0; i < L * 4; i++) d[(at + i) % n] += Math.sin((TAU * f * i) / sr) * Math.exp(-i / L) * g; } return level(seam(d, x), 0.08); }

// ---------------------------------------------------------------- rooms: the places where you can stop
/** air conditioning: a soft hum and moving air */
function air(d: Float32Array, sr: number, r: Rng, hum: number, g: number, f = 380) { const b = new Biquad('bp', f, 0.5, sr), l = new Biquad('lp', 1200, 0.6, sr), len = d.length / sr, h = Math.round(hum * len) / len; for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] += (l.run(b.run(r.bi())) * 0.5 + Math.sin(TAU * h * t) * 0.06 + Math.sin(TAU * h * 2 * t + 1) * 0.04 + Math.sin(TAU * h * 3 * t + 2) * 0.015) * g; } }
const GLASS: [number, number, number][] = [[1, 1, 0.5], [2.32, 0.6, 0.3], [4.25, 0.35, 0.15], [6.6, 0.2, 0.08]];
function hotel(sr: number, r: Rng) {
  const n = Math.round(13.7 * sr), d = new Float32Array(n); air(d, sr, r, 58, 0.16, 300); const ph = Math.round(2.6 * 13.7); const fan = new Biquad('bp', 620, 0.8, sr); for (let i = 0; i < n; i++) d[i] += fan.run(r.bi()) * 0.1 * Math.pow(0.5 + 0.5 * Math.sin((TAU * ph * i) / n), 3); // a ceiling fan
  for (const t of [3.1, 3.72]) mix(d, modal(sr, 2.4, hz(t < 3.5 ? 84 : 80), [[1, 1, 1.9], [2, 0.3, 1], [3.01, 0.15, 0.6]], 0.004), t * sr, 0.13, true); // the lift
  const w = new Float32Array(Math.round(3 * sr)), q = new Biquad('bp', 420, 1.4, sr); for (let i = 0; i < w.length; i++) { const u = i / w.length; w[i] = q.run(r.bi()) * Math.sin(Math.PI * u) * (0.5 + 0.5 * Math.pow(Math.max(0, Math.sin(TAU * 7.5 * (i / sr))), 8)); } mix(d, w, 7.2 * sr, 0.5, true); return level(d, 0.06); // a suitcase over tiles
}
function flat(sr: number, r: Rng) {
  const n = Math.round(12.9 * sr), d = new Float32Array(n); air(d, sr, r, 50, 0.13, 260); const tv = new Float32Array(n); babble(tv, sr, r, 150, 0.5); babble(tv, sr, r, 205, 0.3); filt(tv, sr, 'lp', 420, 0.8); mix(d, level(ends(tv, sr, 0.3, 0.3), 0.07), 0, 0.5); // someone else's television, through a wall
  for (let t = 0.8; t < 12.6; t += 1.43) mix(d, tone(sr, 0.06, 0.002, 0.05, (s) => Math.sin(TAU * (900 + 5200 * s) * s) * Math.exp(-s * 60)), (t + r.range(0, 0.08)) * sr, 0.16, true); return level(d, 0.055); // a tap
}
function coffee(sr: number, r: Rng) {
  const n = Math.round(14.3 * sr), d = new Float32Array(n); air(d, sr, r, 60, 0.1, 420); const m = new Float32Array(n); for (const f of [112, 188, 224]) babble(m, sr, r, f, 0.5); mix(d, level(ends(filt(m, sr, 'lp', 1500, 0.6), sr, 0.3, 0.3), 0.07), 0, 0.4);
  const st = new Float32Array(Math.round(3.4 * sr)), q = new Biquad('bp', 3000, 0.9, sr), q2 = new Biquad('bp', 700, 3, sr); for (let i = 0; i < st.length; i++) { const u = i / st.length, w = r.bi(); if ((i & 63) === 0) { q.set(3600 - 1500 * u, 0.9); q2.set(420 + 520 * u, 3); } st[i] = (q.run(w) * 0.5 + q2.run(w) * 0.45 * u) * Math.min(1, u * 9) * Math.min(1, (1 - u) * 14); } mix(d, st, 2 * sr, 0.42, true); // milk under the steam wand
  for (const [t, f, g] of [[0.6, 2350, 0.07], [0.74, 2610, 0.05], [6.3, 1980, 0.08], [8.1, 2700, 0.05], [8.22, 2350, 0.06], [11.6, 2100, 0.07]] as const) mix(d, modal(sr, 0.5, f, GLASS), t * sr, g, true); // cups
  const gr = new Float32Array(Math.round(1.9 * sr)), g1 = new Biquad('bp', 1250, 1.2, sr); for (let i = 0; i < gr.length; i++) { const u = i / gr.length; gr[i] = g1.run(r.bi()) * (0.7 + 0.3 * Math.sin((TAU * 118 * i) / sr)) * Math.min(1, u * 12) * Math.min(1, (1 - u) * 8); } mix(d, gr, 9.2 * sr, 0.3, true); return level(d, 0.075);
}
function pharmacy(sr: number, r: Rng) {
  const n = Math.round(11.1 * sr), d = new Float32Array(n); air(d, sr, r, 100, 0.09, 700); for (const t of [2.3, 5.6, 5.95]) { const L = Math.round(0.22 * sr), s = new Float32Array(L), q = new Biquad('hp', 2600, 0.7, sr); let e = 0; for (let i = 0; i < L; i++) { if (r.next() < 0.004) e = r.range(0.3, 1); e *= 0.992; s[i] = q.run(r.bi()) * e; } mix(d, s, t * sr, 0.28, true); } // foil and paper bags
  mix(d, tone(sr, 0.09, 0.004, 0.03, (t) => Math.sin(TAU * 2093 * t) + 0.2 * Math.sin(TAU * 4186 * t)), 8.2 * sr, 0.04, true); return level(d, 0.05); // the till
}

export const LOOPS: Record<string, Recipe> = {
  hiss: { wide: true, sr: 32000, make: (sr, r) => tint(sr, r, 1.9, 'hp', 4300) }, tyre: { sr: LR, make: (sr, r) => tint(sr, r, 2.3, 'bp', 760) }, spray: { wide: true, sr: 32000, make: (sr, r) => tint(sr, r, 2.1, 'hp', 2600) },
  buffet: { wide: true, sr: 8000, make: buffet }, rush: { wide: true, sr: 12000, make: rush }, city: { wide: true, sr: 8000, make: city },
  car: vehicle(SALOON, 3.7, 2250, 0.35, 0.62, 780, 0.16), bus: vehicle(DIESEL, 4.1, 1180, 0.6, 0.34, 560, 0.12, 0.2), songthaew: vehicle(PICKUP, 3.9, 1840, 0.5, 0.36, 660, 0.12, 0.15), tuktuk: vehicle(TWOSTROKE, 3.3, 2900, 0.6, 0.1, 800, 0.1, 0.25), scooter: vehicle(SCOOTER, 2.9, 5400, 0.55, 0.16, 900, 0.12, 0.15), idle: { sr: 16000, make: idle },
  crowd: { sr: 16000, make: crowd }, food: { sr: LR, make: food }, shop: { sr: 12000, make: shop }, spa: { sr: 16000, make: spa }, temple: { sr: 12000, make: temple }, sea: { sr: 12000, make: sea }, water: { sr: 12000, make: water }, train: { sr: 16000, make: train }, insects: { sr: 16000, make: insects }, cables: { sr: 8000, make: cables },
  crackle: { wide: true, sr: 12000, make: (sr, r) => crackle(sr, r, 5.9) }, rain: { wide: true, sr: 16000, make: rain },
};
/** made only when you stop somewhere */
export const ROOMS: Record<string, Recipe> = { hotel: { sr: 16000, make: hotel }, flat: { sr: 12000, make: flat }, coffee: { sr: LR, make: coffee }, pharmacy: { sr: 16000, make: pharmacy } };
