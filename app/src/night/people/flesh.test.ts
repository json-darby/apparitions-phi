// The shoulder and elbow shapes, and the bones that spread an arm's twist, against known answers from the tools that made them (pipeline/people/flesh_use.py)
import { expect, it } from 'vitest';
import known from './flesh.known.json';
import { fleshWeights, untwist } from './folk';
import { SHARES, TWIST } from './folk.glsl';
const unit = (a: number[], b: number[]) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); return d.map((v) => v / l); }, H = known.head, A = known.at;
const c = { of: { v: 2, k: 15, s: known.s, d: known.C, bend: known.bend, lod: [], at: 0 }, arm: [A.upperarm_l, A.upperarm_r], fore: [A.lowerarm_l, A.lowerarm_r], chest: A.spine_03, rest: [unit(H.upperarm_l, H.lowerarm_l), unit(H.upperarm_r, H.lowerarm_r)], foreRest: [unit(H.lowerarm_l, H.hand_l), unit(H.lowerarm_r, H.hand_r)] };
known.poses.forEach((p, n) => {
  const D = new Float32Array(192 * 4); for (const [b, m] of Object.entries(p.bones)) D.set(m, +b * 12);
  it(`mixes the shapes as they were learned, pose ${n + 1}`, () => { const w = fleshWeights(D, 0, c, new Float32Array(SHARES * 2)); p.w.forEach((side, e) => side.forEach((v, i) => expect(Math.abs(w[e * SHARES + i] - v)).toBeLessThan(2e-3))); });
  it(`spreads the twist as the tools do, pose ${n + 1}`, () => { untwist(D, 0, c.arm, [...c.rest, ...c.foreRest], [H.upperarm_l, H.upperarm_r, H.lowerarm_l, H.lowerarm_r]); p.twist.slice(0, 2).forEach((m, e) => m.forEach((v, i) => expect(Math.abs(D[(TWIST + e) * 12 + i] - v)).toBeLessThan(2e-3))); });
});
