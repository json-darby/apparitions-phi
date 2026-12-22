// every clip measured by the app's own code
import { readFileSync, writeFileSync } from 'node:fs'; import { wordLine } from './same.mjs';
const [k, n] = process.argv.slice(2).map(Number), rows = JSON.parse(readFileSync('rows.json', 'utf8')), out = []; const T = JSON.parse(readFileSync(`tracks-${k % 2}.json`, 'utf8'));
const t0 = Date.now(); rows.forEach((r, i) => { if (i % n !== k || r.tones.length > 3) return; const b = readFileSync('pcm/' + r.f), s = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), x = Float32Array.from(s, (v) => v / 32767);
  const l = wordLine(x, r.rate, 100, r.tones.length, T[i]); if (l) out.push([i, [...l.y].map((v) => +v.toFixed(3)), [...l.m].join(''), [...l.snd].map((v) => +v.toFixed(3))]); });
writeFileSync(`lines-${k}.json`, JSON.stringify(out)); console.log(k, out.length, Date.now() - t0, 'ms');
