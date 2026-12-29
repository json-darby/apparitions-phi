import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { clear, finger, grasp, handSkin, rig, tipOf, type Bone, type Held } from './body';
import { girth } from './move';

// Everybody's own hand, closed by the engine on a beer glass and on the handle of a tap, measured on the skin that is seen from close to.
// Each finger has to touch what it holds, and nothing may go into it. PACK=<folder> looks at people who are not in the app yet
const DIR = process.env.PACK ?? 'public/packs/people', NAMES = ['first', 'middle', 'ring', 'little', 'thumb'], ARMS = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'];
const open = (f: string) => inflateRawSync(readFileSync(`${DIR}/${f}`));
interface Head { bones: Bone[]; lod: { v: number; nv: number }[] }
function skins(f: string) {
  const b = open(f), hl = b.readUInt32LE(0), h = JSON.parse(b.toString('utf8', 4, 4 + hl)) as Head, at = 4 + hl;
  const flat = (k: number) => { const l = h.lod[k] ?? h.lod[0], o = new Float32Array(l.nv * 11); for (let i = 0; i < l.nv; i++) { const q = at + l.v + i * 28; for (let a = 0; a < 3; a++) o[i * 11 + a] = b.readInt16LE(q + a * 2) / 32767 * 2.2; for (let a = 0; a < 4; a++) { const w = b[q + 20 + a]; o[i * 11 + 3 + a] = w >= 60 ? h.bones.findIndex((n) => n.name === ARMS[w - 60]) : w; o[i * 11 + 7 + a] = b[q + 24 + a] / 255; } } return o; };
  const near = flat(0), r = rig(h.bones, 0, girth(h.bones, flat(1), 11, 3, 7, near)); return { r, skin: handSkin(r, near, 11, 3, 7) };
}
export function grips(f: string, what: Held) { const { r, skin } = skins(f), g = grasp(r, what); return NAMES.map((_, i) => { const p = finger(r, skin, i, i < 4 ? g.base[i] : g.thumb[0], i < 4 ? g.mid[i] : g.thumb[1], g.close, []), tip = tipOf(skin, i); let d = 9, t = 9; p.forEach((q, n) => { const c = clear(what, g.at, g.up, q[0], q[1], q[2]); d = Math.min(d, c); if (tip[n]) t = Math.min(t, c); }); return [+(d * 1000).toFixed(1), +(t * 1000).toFixed(1)]; }); }

describe('hands', () => {
  const all = existsSync(DIR) ? readdirSync(DIR).filter((f) => /^[a-z]+\.bin$/.test(f)) : [];
  it('close until every finger touches, for everybody', () => {
    const out: Record<string, number[][]> = {}; for (const f of all) for (const what of ['glass', 'lever'] as const) out[`${f.slice(0, -4)} ${what}`] = grips(f, what);
    if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(out)); const off = Object.entries(out).flatMap(([k, v]) => v.flatMap(([d, t], i) => (d < -1.5 || t > 4 ? [`${k} ${NAMES[i]} ${d} tip ${t}`] : [])));
    console.log(`${all.length} people; off by more: ${off.length} of ${all.length * 10}`, off.slice(0, 40).join(', ')); expect(off.length).toBe(0);
  }, 100000);
});
