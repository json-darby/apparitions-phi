import { readFileSync, writeFileSync } from 'node:fs'; import { trackPitch } from './lib.mjs';
const [k, n] = process.argv.slice(2).map(Number), rows = JSON.parse(readFileSync('rows.json', 'utf8')), out = {};
rows.forEach((r, i) => { if (i % n !== k) return; const b = readFileSync('pcm/' + r.f), s = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), x = Float32Array.from(s, (v) => v / 32767); const t = trackPitch(x, r.rate); out[i] = { ...t, f0: [...t.f0], rms: [...t.rms] }; });
writeFileSync(`tracks-${k}.json`, JSON.stringify(out));
