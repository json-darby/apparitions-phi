// right and wrong tries, turned into the numbers the trees read, by the app's own code
import { readFileSync, writeFileSync } from 'node:fs'; import { compareLines, matchMoments } from './same.mjs';
const N = +process.argv[2], rows = JSON.parse(readFileSync('rows.json', 'utf8')); let sd = 7 + N; const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)], gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const all = []; for (const k of [0, 1, 2, 3]) for (const [i, y, m, snd] of JSON.parse(readFileSync(`lines-${k}.json`, 'utf8'))) all.push({ ...rows[i], i, y: Float32Array.from(y), m: Uint8Array.from(m, Number), snd: Float32Array.from(snd) });
const mid = {}; for (const v of new Set(all.map((r) => r.v))) mid[v] = med(all.filter((r) => r.v === v).flatMap((r) => [...r.y].filter((_, i) => r.m[i])));
const hz = (s) => +(100 * 2 ** (s / 12)).toFixed(1); writeFileSync('mids.json', JSON.stringify(Object.fromEntries(Object.entries(mid).map(([k, v]) => [k, hz(v)]))));
for (const r of all) { let b = mid[r.v]; if (r.v === 'H-') { const m = med([...r.y]); b = [mid.Hm, mid.Hf].sort((p, q) => Math.abs(p - m) - Math.abs(q - m))[0]; } r.sx = r.v[0] === 'H' ? (b === mid.Hm ? 'Hm' : 'Hf') : r.v; r.y = r.y.map((v) => v - b); }
const A = {}; for (const r of all) if (r.set === 'app' && r.tones.length === N) (A[r.id] ??= []).push(r);
const words = Object.values(A).filter((w) => w.length >= 4), byThai = {}; words.forEach((w) => (byThai[w[0].thai.replace(/ /g, '')] = w));
const stretch = (q, n) => Float32Array.from({ length: n }, (_, i) => { const p = (i / (n - 1)) * (q.length - 1), a = Math.floor(p), b = Math.min(q.length - 1, a + 1); return q[a] + (q[b] - q[a]) * (p - a); });
const T = (r) => r.tones.join(); const X = [], meta = [];
function tries(r, refs, pool, word, real) {
  const n = r.y.length, al = refs.map((line) => ({ line, at: matchMoments(r, line) })), other = pool.filter((q) => T(q) !== T(r)); if (!other.length) return;
  const add = (lab, y) => { const j = real ? 0 : gauss() * 1.2; X.push(compareLines(j ? y.map((v) => v + j) : y, al, N).x); meta.push([lab, r.v, word, r.i]); };
  add(0, r.y); if (!real) add(0, r.y);
  for (let k = 0; k < 5; k++) add(1, stretch(pick(other).y, n));
  if (N > 1) for (let k = 0; k < 4; k++) { const j = Math.floor(rnd() * N), c = pool.filter((q) => q.tones[j] !== r.tones[j]); if (!c.length) continue; const w = stretch(pick(c).y, n);
    add(2, Float32Array.from(r.y, (v, i) => { const x = (i / (n - 1)) * N, m = Math.max(0, Math.min(1, Math.min(x - j, j + 1 - x) * 6 + 0.5)); return v * (1 - m) + w[i] * m; })); }
}
const pools = {}; for (const r of words.flat()) (pools[r.v] ??= []).push(r);
const cap = N === 2 ? 230 : 999; words.sort(() => rnd() - 0.5); words.slice(0, cap).forEach((w, wi) => w.forEach((r) => tries(r, w.filter((q) => q !== r), pools[r.v], wi, false)));
const app = X.length, H = all.filter((r) => r.set === 'real' && r.tones.length === N); for (const r of H) { const w = byThai[r.thai.replace(/ /g, '')]; if (w) tries(r, w, H.filter((q) => q.sx === r.sx), -1, true); }
writeFileSync(`X${N}.f32`, Buffer.from(Float32Array.from(X.flat()).buffer)); writeFileSync(`M${N}.json`, JSON.stringify(meta)); console.log(N, 'words', words.length, 'tries', app, 'real tries', X.length - app, 'numbers', X[0].length);
