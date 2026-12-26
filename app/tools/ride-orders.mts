// Measures the ride's order listener the way the game uses it: a stream of road noise with somebody speaking in it, 21 ms at a
// time, by voices left out of the fitting. Files come from pipeline/phi2/ride_orders.py (tests, export).
// First, once: node --experimental-transform-types tools/ride-orders.mts loops <folder>   the ride's own sounds, as noise to fit and test with
// Run: node tools/ride-orders.mts <work folder> <fold,fold,...> [bar] [early 0/1] [only every nth] [only these sets]
import { openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { OrderEar, PLACES, RATE, SURE, TURNS, Utterance, type Heard, type OrderModel } from '../src/ride/command.ts';

if (process.argv[2] === 'loops') {
  registerHooks({ resolve: (spec, c, next) => { try { return next(spec, c); } catch (e) { if (spec.startsWith('.')) return next(spec + '.ts', c); throw e; } } });
  const { NAMES, make } = (await import('../src/ride/sound/bank.ts')) as { NAMES: string[]; make: (n: string, sr: number) => { sr: number; ch: Float32Array[] } };
  for (const n of NAMES) { const { sr, ch } = make(n, 32000), k = sr / RATE, o = new Float32Array(Math.min(Math.floor(ch[0].length / k), RATE * 12)); for (let i = 0; i < o.length; i++) { let v = 0, c = 0; for (let j = 0; j < Math.max(1, k); j++, c++) v += ch[0][Math.floor(i * k) + j] ?? 0; o[i] = v / c; } writeFileSync(`${process.argv[3]}/${n}.f32`, o); }
  process.exit(0);
}

type Row = [cls: number, voice: string, said: string, kind: string, cond: string, at: number, len: number, from: number, to: number];
export interface Out { fold: string; want: string | null; voice: string; said: string; kind: string; cond: string; set: string; h: Heard | null; late: number; early: string | null; ms: number }
const [work, folds, , early, every = '1', only = ''] = process.argv.slice(2), SETS: Record<string, string[]> = { turns: ['left', 'right', 'straight'], turnsStop: ['left', 'right', 'straight', 'stop'], places: ['hotel', 'market', 'beach', 'temple'], places12: ['hotel', 'market', 'beach', 'temple', 'coffee', 'bar', 'spa', 'pharmacy', 'home', 'pier', 'restaurant', 'hospital'] };
const all: Out[] = [], IDS = [...TURNS, ...PLACES] as string[];
for (const fold of folds.split(',')) {
  const ear = new OrderEar(JSON.parse(readFileSync(`${work}/model_${fold}.json`, 'utf8')) as OrderModel), rows = JSON.parse(readFileSync(`${work}/test_${fold}.json`, 'utf8')) as Row[], file = openSync(`${work}/test_${fold}.pcm`, 'r');
  for (const [cls, voice, said, kind0, cond, at, len, , to] of rows.filter((_, i) => Math.floor(i / 4) % +every === 0)) for (const other of cls < IDS.length && (kind0 === 'course' || kind0 === 'joined') ? [false, true] : [false]) {
    // `other`: a place said at a junction, or a turn said when asked for a place
    const kind = other ? 'other set' : kind0, want = other ? null : IDS[cls] ?? null, raw = new Int16Array(len); readSync(file, raw, 0, len * 2, at * 2); const x = Float32Array.from(raw, (v) => v / 32768);
    const sets = want ? Object.keys(SETS).filter((s) => SETS[s].includes(want)) : other ? [cls < 4 ? 'places12' : 'turnsStop'] : ['turnsStop', 'places12'];
    for (const set of sets.filter((q) => !only || only.split(',').includes(q))) {
      const u = new Utterance(RATE, { ear, allowed: SETS[set], early: early === '1' });
      let h: Heard | null = null, late = 0, first: string | null = null, ms = 0;
      for (let i = 0; i < x.length; i += 341) {
        const t0 = performance.now(), s = u.push(x.subarray(i, i + 341)); ms = Math.max(ms, performance.now() - t0);
        if (!first && u.guess()) first = u.guess()!.id;
        // the game goes on listening after a noise or a doubt; the first sure answer counts
        if (s === 'done') { const g = u.heard()!; if (!h || g.sure || (!h.id && g.id)) { h = g; late = (i + 341 - to) / RATE; } if (g.sure) break; u.reset(); }
      }
      all.push({ fold, want, voice, said, kind, cond, set, h, late, early: first, ms });
    }
  }
  console.log(fold, rows.length);
}
writeFileSync(`${work}/out_${folds.replaceAll(',', '')}${only && '_' + only.split(',')[0]}.json`, JSON.stringify(all));
report(all, +(process.argv[4] ?? SURE));

function report(out: Out[], bar: number) {
  const pc = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : '-').padStart(6), sure = (o: Out) => !!o.h && !!o.h.id && o.h.score >= bar;
  for (const [name, kinds] of [['Thai voice, own tones', ['course', 'joined']], ['Thai voice, tones bent', ['bent']], ['English accent', ['accent']]] as const) for (const set of Object.keys(SETS)) for (const cond of ['quiet', '10dB', '5dB', 'song']) {
    const q = out.filter((o) => o.want && o.set === set && o.cond === cond && (kinds as readonly string[]).includes(o.kind)), ok = q.filter((o) => sure(o) && o.h!.id === o.want).length, bad = q.filter((o) => sure(o) && o.h!.id !== o.want).length;
    const late = q.filter((o) => sure(o) && o.h!.id === o.want).map((o) => o.late).sort((a, b) => a - b);
    console.log(name.padEnd(24), set.padEnd(10), cond.padEnd(6), String(q.length).padStart(5), 'right', pc(ok, q.length), ' wrong', pc(bad, q.length), ' unsure', pc(q.length - ok - bad, q.length), ' not noticed', pc(q.filter((o) => !o.h).length, q.length), ' after', late[late.length >> 1]?.toFixed(2), late[Math.floor(late.length * 0.9)]?.toFixed(2));
  }
  for (const kind of ['thai', 'english', 'other set', 'both', 'half', 'cough', 'nothing']) for (const set of ['turnsStop', 'places12']) { const f = (cond: string) => { const q = out.filter((o) => !o.want && o.kind === kind && o.set === set && o.cond === cond); return `${cond} ${pc(q.filter(sure).length, q.length)} of ${q.length}`; }; console.log(('taken for an order: ' + kind).padEnd(30), set.padEnd(10), f('quiet'), f('10dB'), f('5dB'), f('song')); }
  if (early === '1') { const q = out.filter((o) => o.want && o.set.startsWith('turns')); console.log('early', pc(q.filter((o) => o.early).length, q.length), 'of them wrong', pc(q.filter((o) => o.early && o.early !== o.want).length, q.filter((o) => o.early).length), 'early on others', pc(out.filter((o) => !o.want && o.early).length, out.filter((o) => !o.want).length)); }
}
