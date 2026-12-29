// Lips for a recording: takes our own spelling of the words and the sound itself, and works out when each sound is said.
// No service and no download: the spelling says what comes next, the loudness and the hiss of the clip say when.
//
//   lips('kɔ̌ɔ gaa-fɛɛ kráp', samples, rate)   ->  Sound[] for play() in face.ts, seconds from the start of the clip
import { MOUTH_OF, type Mouth, type Sound } from './face';

type Kind = 'vowel' | 'stop' | 'hiss' | 'hum';
export interface Phone { s: string; mouth: Mouth; kind: Kind; /** seconds it likes to last */ d: number; /** last sound of its syllable */ end: boolean; /** what is written after it: 0 the same word goes on, 1 a space, 2 a comma or a stop */ gap: 0 | 1 | 2 }
const STARTS = ['bp', 'dt', 'ng', 'ch', 'k', 'g', 'j', 'd', 't', 'b', 'p', 'f', 's', 'h', 'm', 'n', 'y', 'r', 'l', 'w'], VOWELS = 'aeiouɛɔəʉ';
const HISS = new Set(['s', 'ch', 'f', 'h', 'j']), HUM = new Set(['m', 'n', 'ng', 'l', 'r', 'w', 'y']);
/** tone marks off, everything else kept */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase();

/** the sounds of a line, in order */
export function phones(roman: string): Phone[] {
  const out: Phone[] = []; for (const [, syl, after] of plain(roman).matchAll(/([a-zɛɔəʉ]+)([^a-zɛɔəʉ]*)/g)) {
    let i = 0; const first = out.length; while (i < syl.length) {
      if (VOWELS.includes(syl[i])) { // a long vowel is one sound, a glide (ai, ao, ia) is two
        let j = i + 1; while (syl[j] === syl[i]) j++; const v = syl[i], long = j - i > 1; out.push({ s: syl.slice(i, j), mouth: MOUTH_OF[v] ?? 'aa', kind: 'vowel', d: long ? 0.19 : i > 0 && VOWELS.includes(syl[i - 1]) ? 0.1 : 0.11, end: false, gap: 0 }); i = j; continue; }
      const c = STARTS.find((q) => syl.startsWith(q, i)); if (!c) { i++; continue; } const kind: Kind = HISS.has(c) ? 'hiss' : HUM.has(c) ? 'hum' : 'stop'; out.push({ s: c, mouth: MOUTH_OF[c] ?? 'sn', kind, d: kind === 'stop' ? 0.07 : kind === 'hiss' ? 0.1 : 0.075, end: false, gap: 0 }); i += c.length;
    }
    if (out.length > first) { const q = out[out.length - 1]; q.end = true; q.gap = /[,.?!…;:]/.test(after) ? 2 : /\s/.test(after) ? 1 : 0; }
  }
  return out;
}

const HOP = 0.01;
/** loudness 0..1 against the clip's own loudest (in decibels), and how hissy each hundredth of a second is, 0..1 */
export function shape(x: Float32Array, rate: number): { loud: Float32Array; hiss: Float32Array } {
  const h = Math.round(rate * HOP), w = h * 2, n = Math.max(1, Math.floor((x.length - w) / h)), loud = new Float32Array(n), hiss = new Float32Array(n); let top = -120;
  for (let i = 0; i < n; i++) { let e = 0, d = 0; for (let k = i * h + 1, z = k + w - 1; k < z; k++) { const a = x[k], b = a - x[k - 1]; e += a * a; d += b * b; } loud[i] = 10 * Math.log10(e / w + 1e-10); top = Math.max(top, loud[i]); const q = e > 1e-7 ? Math.sqrt(d / e) * (rate / 24000) : 0; hiss[i] = Math.min(1, Math.max(0, (q - 0.45) / 0.65)); }
  for (let i = 0; i < n; i++) loud[i] = Math.min(1, Math.max(0, (loud[i] - (top - 42)) / 40)); return { loud, hiss };
}

/** how badly this moment fits this kind of sound */
function misfit(k: Kind, loud: number, hiss: number, dip: number) {
  if (k === 'vowel') return 2.6 * (1 - loud) ** 1.5 + 1.5 * hiss * (1 - loud * 0.5); if (k === 'hum') return 1.4 * Math.abs(loud - 0.74) + 1.2 * hiss; if (k === 'hiss') return 1.7 * (1 - hiss) + 0.9 * Math.max(0, loud - 0.8); return 1.9 * Math.max(0, loud - 0.35) - 0.8 * dip;
}

/** when each sound is said: the cheapest way to lay the sounds along the clip, in order, with quiet allowed between words */
export function align(ph: Phone[], x: Float32Array, rate: number): { at: number; for: number }[] {
  const { loud, hiss } = shape(x, rate); let a = 0, b = loud.length; while (a < b - 1 && loud[a] < 0.16) a++; while (b > a + 1 && loud[b - 1] < 0.12) b--; a = Math.max(0, a - 2); const N = b - a, P = ph.length; if (!P || N < P) return ph.map((_, i) => ({ at: (a + i * N / Math.max(1, P)) * HOP, for: N / Math.max(1, P) * HOP }));
  const want = ph.reduce((s, p) => s + p.d, 0) / HOP; let voiced = 0; for (let i = a; i < b; i++) if (loud[i] > 0.1) voiced++; const pace = Math.min(2.2, Math.max(0.45, voiced / want));
  const dip = (i: number) => Math.max(0, Math.min(1, 1.6 * ((Math.max(loud[Math.max(a, i - 6)], loud[Math.max(a, i - 4)]) + Math.max(loud[Math.min(b - 1, i + 6)], loud[Math.min(b - 1, i + 4)])) / 2 - loud[i])));
  // states: a sound, and after each last sound of a syllable a rest that may take no time at all
  const S: { p: number; rest: boolean }[] = []; ph.forEach((p, i) => { S.push({ p: i, rest: false }); if (p.end) S.push({ p: i, rest: true }); }); const M = S.length, INF = 1e9, best: Float64Array[] = Array.from({ length: M + 1 }, () => new Float64Array(N + 1).fill(INF)), from: Int32Array[] = Array.from({ length: M + 1 }, () => new Int32Array(N + 1)); best[0][0] = 0;
  for (let m = 0; m < M; m++) { const { p, rest } = S[m], q = ph[p], sum = new Float64Array(N + 1); for (let i = 0; i < N; i++) sum[i + 1] = sum[i] + (rest ? 2.4 * loud[a + i] : misfit(q.kind, loud[a + i], hiss[a + i], q.kind === 'stop' ? dip(a + i) : 0)); const ideal = q.d * pace / HOP * (q.end && p === P - 1 ? 1.35 : 1), lo = rest ? 0 : q.kind === 'vowel' ? 4 : 2, hi = rest ? 90 : Math.max(lo + 2, Math.round(q.kind === 'vowel' ? ideal * 3.2 : ideal * 2.4));
    for (let i = 0; i <= N; i++) { const c = best[m][i]; if (c >= INF) continue; for (let L = lo; L <= hi && i + L <= N; L++) { const s = rest ? (q.gap === 2 && p < P - 1 ? (L < 10 ? 7 : 0) : L ? (q.gap ? 0.5 : 2.5) : 0) : 3.2 * Math.log(L / ideal) ** 2, t = c + sum[i + L] - sum[i] + s; if (t < best[m + 1][i + L]) { best[m + 1][i + L] = t; from[m + 1][i + L] = i; } } } }
  const out: { at: number; for: number }[] = new Array(P); let e = N; if (best[M][N] >= INF) { for (let i = N; i >= 0; i--) if (best[M][i] < INF) { e = i; break; } } for (let m = M; m > 0; m--) { const i = from[m][e]; if (!S[m - 1].rest) out[S[m - 1].p] = { at: (a + i) * HOP, for: (e - i) * HOP }; e = i; } return out;
}

/** the mouths of a whole line, ready to play. How wide a vowel opens follows how loudly it is said */
export function lips(roman: string, x: Float32Array, rate: number): Sound[] {
  const ph = phones(roman); if (!ph.length) return []; const at = align(ph, x, rate), { loud } = shape(x, rate);
  return ph.map((p, i) => { let l = 0; const a = Math.floor(at[i].at / HOP), b = Math.max(a + 1, Math.floor((at[i].at + at[i].for) / HOP)); for (let k = a; k < b; k++) l = Math.max(l, loud[k] ?? 0); return { at: at[i].at, for: at[i].for, mouth: p.mouth, loud: p.kind === 'vowel' ? 0.32 + 0.36 * l * Math.min(1, 0.6 + at[i].for * 2.2) : 0.5, consonant: p.kind !== 'vowel' }; });
}
