// Renders the ride's own songs from the app's code to raw layers, for checking and for the mp3s.
//   node render.mjs <out folder> <song id ...>     (all songs when none is named)
import { mkdirSync, openSync, writeSync, closeSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url)), app = join(here, '../../app'), out = process.argv[2], want = process.argv.slice(3); mkdirSync(out, { recursive: true });
const req = createRequire(join(app, 'package.json')), { rolldown } = await import(pathToFileURL(req.resolve('rolldown', { paths: [dirname(req.resolve('vite/package.json'))] })));
const b = await rolldown({ input: join(app, 'src/ride/sound/radio/songs.ts'), logLevel: 'silent' }); await b.write({ file: join(out, 'songs.mjs'), format: 'esm' }); await b.close();
const { SONGS, Studio, LAYERS } = await import(pathToFileURL(join(out, 'songs.mjs')) + `?${Date.now()}`), SR = 48000, TAIL = 9;
// the whole at full rate, the layers at half: small files, and only until check.py has read them
const put = (f, l, r, step) => { const n = Math.floor(l.length / step), o = new Int16Array(n * 2); for (let i = 0; i < n; i++) { const a = step === 2 ? (l[2 * i] + l[2 * i + 1]) / 2 : l[i], b = step === 2 ? (r[2 * i] + r[2 * i + 1]) / 2 : r[i]; o[2 * i] = Math.max(-1, Math.min(1, a / 2)) * 32767; o[2 * i + 1] = Math.max(-1, Math.min(1, b / 2)) * 32767; } writeSync(f, new Uint8Array(o.buffer)); };
for (const s of SONGS) {
  if (want.length && !want.includes(s.id)) continue; const t0 = performance.now(), st = new Studio(SR, s), f = LAYERS.map((l) => openSync(join(out, `${s.id}.${l}.s16`), 'w')), fm = openSync(join(out, `${s.id}.mix.s16`), 'w'); let n = 0, worst = 0, first = 0;
  while (!st.done) { const t = performance.now(), x = st.next(st.bar === st.bars - 1 ? TAIL : 0), ms = performance.now() - t; if (!first) first = performance.now() - t0; else worst = Math.max(worst, ms / (st.barLen * 1000)); n += x.n; const l = new Float32Array(x.n), r = new Float32Array(x.n); LAYERS.forEach((q, k) => { const [a, b] = x.layers[q]; for (let i = 0; i < x.n; i++) { l[i] += a[i]; r[i] += b[i]; } put(f[k], a, b, 2); }); put(fm, l, r, 1); }
  f.forEach(closeSync); closeSync(fm); const secs = (performance.now() - t0) / 1000; writeFileSync(join(out, `${s.id}.json`), JSON.stringify({ id: s.id, layers: LAYERS, title: s.title, bpm: s.bpm, beats: s.beats ?? 4, form: s.form, bars: st.bars, barLen: st.barLen, secs: n / SR, ink: st.ink })); console.log(`${s.id}: ${(n / SR).toFixed(1)} s of music in ${secs.toFixed(1)} s (${(n / SR / secs).toFixed(1)}x), first bar ${first.toFixed(0)} ms, slowest bar ${(worst * 100).toFixed(0)}% of its own length`);
}
