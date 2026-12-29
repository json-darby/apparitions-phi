// The everyday walk of everybody in the city, held to walks that were recorded: see walk.limits.ts for where each number comes from.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { girth, JOINTS as J, make, NAMES, pose, rig, size, step, type Person } from './move';
import { C, type Bone } from './body';
import { band, LIMITS, type Band } from './walk.limits';

const D = 180 / Math.PI, HZ = 120, PACK = 'public/packs/people/', ALL = (JSON.parse(readFileSync(`${PACK}index.json`, 'utf8')) as { name: string; person: Person; shoe?: string }[]).filter((o) => o.person.age >= 18);
const body = (name: string) => { const b = inflateRawSync(readFileSync(`${PACK}${name}.bin`)), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n).toString()) as { bones: Bone[]; lod: { nv: number; v: number }[] }, l = h.lod[1] ?? h.lod[0], v = new Float32Array(l.nv * 11); for (let i = 0; i < l.nv; i++) { const o = 4 + n + l.v + i * 28; for (let a = 0; a < 3; a++) v[i * 11 + a] = (b.readInt16LE(o + a * 2) / 32767) * 2.2; for (let a = 0; a < 4; a++) { v[i * 11 + 3 + a] = b[o + 20 + a]; v[i * 11 + 7 + a] = b[o + 24 + a] / 255; } } return rig(h.bones, 0, girth(h.bones, v, 11, 3, 7)); };
const RIGS = new Map(ALL.map((o) => [o.name, body(o.name)])), at = (n: string) => { const i = NAMES.indexOf(n) * 3; return [J[i], J[i + 1], J[i + 2]]; }, less = (a: number[], b: number[]) => a.map((v, i) => v - b[i]), len = (a: number[]) => Math.hypot(...a);
/** how far a thing goes from least to most over one stride, any steady drift taken out */
const range = (a: number[]) => { const n = a.length - 1, d = (a[n] - a[0]) / n, f = a.map((v, i) => v - d * i); return Math.max(...f) - Math.min(...f); }, bend = (a: number[], b: number[]) => Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / len(a) / len(b))) * D, middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

const move = (o: (typeof ALL)[number], speed?: number) => { const r = RIGS.get(o.name)!, m = make({ ...o.person }, r, { shoe: o.shoe === 'sandal' ? 'flipflops' : o.shoe === 'heel' ? 'heels' : 'shoes' }), q = new Float32Array(size(r)), v = Math.min(speed ?? m.S.pace, m.S.top); return { m, r, q, v }; };
/** one whole stride, measured as the recordings were */
function stride(o: (typeof ALL)[number], speed?: number) {
  const { m, r, q, v } = move(o, speed), L = r.L, rows: number[][] = [], flat = ['l', 'r'].map((e) => { const i = NAMES.indexOf(`ball_${e}`) * 3, k = NAMES.indexOf(`foot_${e}`) * 3; return Math.atan2(r.rest[i + 2] - r.rest[k + 2], Math.hypot(r.rest[i] - r.rest[k], r.rest[i + 1] - r.rest[k + 1])); });
  let last = 0, on = 0, y = 0, first = 0; for (let i = 0; i < 12 * HZ && on < 2; i++) {
    step(m, { speed: v, heading: 0, ground: () => 0 }, 1 / HZ); const landed = m.phase < last - 0.5; last = m.phase; if (i < 5 * HZ) continue; if (landed && on++ === 0) first = m.y; if (!on) continue; if (on === 2) y = first - m.y; pose(m, q);
    const row = [at('pelvis')[2], m.x + at('pelvis')[0], at('head')[2]]; const hip = less(at('thigh_l'), at('thigh_r')), sh = less(at('upperarm_l'), at('upperarm_r')); row.push(Math.asin(hip[2] / len(hip)) * D, Math.atan2(hip[1], hip[0]) * D, Math.atan2(sh[1], sh[0]) * D, m.o[C.hp] * D);
    ['l', 'r'].forEach((e, s) => { const up = less(at(`lowerarm_${e}`), at(`upperarm_${e}`)), fore = less(at(`hand_${e}`), at(`lowerarm_${e}`)), foot = less(at(`ball_${e}`), at(`foot_${e}`)); row.push(Math.atan2(-up[1], -up[2]) * D, bend(up, fore), (flat[s] - Math.atan2(foot[2], Math.hypot(foot[0], foot[1]))) * D, bend(less(at(`calf_${e}`), at(`thigh_${e}`)), less(at(`foot_${e}`), at(`calf_${e}`))), m.x + at(`foot_${e}`)[0]); }); rows.push(row);
  }
  const col = (i: number) => rows.map((w) => w[i]), n = rows.length - 1, half = Math.round(n / 2), both = (i: number) => (range(col(i)) + range(col(i + 5))) / 2, k = 100 / L;
  return { legs: y / (n / HZ) / L, free: m.S.carry === 'free', got: {
    'upper arm swing': both(7), 'elbow, change': both(8), 'hips up and down %': range(col(0)) * k, 'hips side to side %': range(col(1)) * k, 'hips, drop of the free side': range(col(3)), 'hips, turn': range(col(4)), 'shoulders, turn': range(col(5)), 'shoulders against hips': range(rows.map((w) => w[5] - w[4])), 'head up and down %': range(col(2)) * k, 'head, nod': range(col(6)), 'stride, legs': y / L,
    'step width %': Math.abs(rows[Math.round(n * 0.2)][11] - rows[Math.round(n * 0.7)][16]) * k, 'heel up at the push': (Math.max(...col(9)) + Math.max(...col(14))) / 2, 'knee as the heel lands': (rows[0][10] + rows[half][15]) / 2 } as Record<string, number> };
}
const ARMS = new Set(['upper arm swing', 'elbow, change', 'shoulders, turn', 'shoulders against hips']);

describe('the walk of the city', () => {
  const people = ALL.flatMap((o) => [undefined, 0.85, 1.15, 1.45].map((v) => ({ o, ...stride(o, v) })));
  it('is an ordinary walk: the middle person is where the recordings are, and nobody is far outside them', () => {
    const wrong: string[] = [], table: string[] = []; for (const [what, by] of Object.entries(LIMITS)) for (const b of ['slow', 'easy', 'brisk'] as Band[]) {
      const seen = people.filter((p) => band(p.legs) === b && (p.free || !ARMS.has(what))), v = seen.map((p) => p.got[what]), m = middle(v), { was, mid, all } = by[b]; expect(v.length).toBeGreaterThan(20);
      table.push(`${what.padEnd(28)} ${b.padEnd(6)} recorded ${was.join(' to ').padEnd(12)} ours ${m.toFixed(1).padStart(5)} (${Math.min(...v).toFixed(1)} to ${Math.max(...v).toFixed(1)})`);
      if (m < mid[0] || m > mid[1]) wrong.push(`the middle person: ${what}, ${b}: ${m.toFixed(2)}, should be ${mid.join(' to ')}`); for (const p of seen) if (p.got[what] < all[0] || p.got[what] > all[1]) wrong.push(`${p.o.name}: ${what}, ${b}: ${p.got[what].toFixed(2)}, should be ${all.join(' to ')}`); }
    console.log(table.join('\n')); expect(wrong).toEqual([]);
  });
  it('women are not a caricature: a little more in the hips, and that is all', () => {
    const f = (what: string, a: number, b: number) => { const v = people.filter((p) => p.o.person.lean.move >= a && p.o.person.lean.move <= b && band(p.legs) === 'easy' && p.free).map((p) => p.got[what]); return v.reduce((x, y) => x + y, 0) / v.length; }, gap = (what: string) => f(what, 0.7, 1) - f(what, 0, 0.3);
    console.log(['hips, drop of the free side', 'hips, turn', 'hips side to side %', 'shoulders, turn', 'upper arm swing'].map((w) => `${w}: women ${f(w, 0.7, 1).toFixed(1)}, men ${f(w, 0, 0.3).toFixed(1)}`).join('; '));
    expect(gap('hips, drop of the free side')).toBeGreaterThan(0); expect(gap('hips, drop of the free side')).toBeLessThan(3); expect(Math.abs(gap('hips, turn'))).toBeLessThan(4); expect(Math.abs(gap('hips side to side %'))).toBeLessThan(1); expect(Math.abs(gap('upper arm swing'))).toBeLessThan(6);
  });
  it('is not a march: people who set off together are soon out of step', () => {
    const them = ALL.slice(0, 24).map((o) => move(o, 1.05)); for (let i = 0; i < 25 * 60; i++) for (const w of them) step(w.m, { speed: w.v, heading: 0, ground: () => 0 }, 1 / 60); let x = 0, y = 0; for (const { m } of them) { x += Math.cos(m.phase * 2 * Math.PI) / them.length; y += Math.sin(m.phase * 2 * Math.PI) / them.length; } console.log(`all in step would be 1, nobody 0: ${Math.hypot(x, y).toFixed(2)}`); expect(Math.hypot(x, y)).toBeLessThan(0.5); expect(new Set(them.map(({ m }) => m.rate.toFixed(3))).size).toBeGreaterThan(18);
  });
  it('lets the arm that carries a bag hang, and swings the other', () => {
    for (const o of ALL.filter((p) => make({ ...p.person }, RIGS.get(p.name)!).S.carry === 'free').slice(0, 10)) { const { m, q, v } = move(o), a: number[][] = [[], []]; for (let i = 0; i < 8 * 60; i++) { step(m, { speed: v, heading: 0, ground: () => 0, bag: { side: 0, kg: 3 } }, 1 / 60); if (i < 300) continue; pose(m, q); ['l', 'r'].forEach((e, s) => { const u = less(at(`lowerarm_${e}`), at(`upperarm_${e}`)); a[s].push(Math.atan2(-u[1], -u[2]) * D); }); } const w = a.map((l) => Math.max(...l) - Math.min(...l)); expect(w[0], o.name).toBeLessThan(w[1] * 0.75); expect(w[1], o.name).toBeGreaterThan(8); }
  });
});
