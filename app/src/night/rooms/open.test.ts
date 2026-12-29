import { describe, expect, it } from 'vitest';
import { Rooms, type At, type Seen } from './draw';

/** the room behind a front has to be drawn whenever the front could be on the screen: its paint has been taken off by then, and without the room you would see the sky through the shop */
describe('no shop is ever hollow', () => {
  const near = (t: At, s: Seen, wide: number) => { const r = Object.assign(Object.create(Rooms.prototype), { at: [t], reach: 26, wide, open: () => 26 }) as unknown as { near(s: Seen): Map<string, At[]> }; return r.near(s).size > 0; };
  it('whichever way you look, from anywhere on the road, in either direction of travel', () => {
    let seen = 0; const missing: string[] = [];
    for (const [key, half] of [['house2.0', 2.1], ['tower0.0', 6.5], ['tower2.0', 6.5]] as const) for (const side of [-1, 1]) for (const wide of [0.35, 1.0]) for (const x of [-4, 0, 4]) for (let z = -22; z <= 22; z += 2) for (let deg = 0; deg < 360; deg += 15) {
      const a = (deg * Math.PI) / 180, look: [number, number] = [Math.sin(a), Math.cos(a)], t: At = { z: 100, side, x: 11, key, row: new Float32Array(12) }, cam: [number, number, number] = [x, 1.6, 100 + z];
      const inPicture = [-1, -0.5, 0, 0.5, 1].some((q) => { const dx = side * 11 - cam[0], dz = 100 + q * half - cam[2], f = dx * look[0] + dz * look[1], c = Math.abs(dx * look[1] - dz * look[0]); return f > 0.3 && c < f * wide; }); if (!inPicture || Math.hypot(z, side * 11 - x) > 26) continue;
      seen++; for (const dir of [1, -1] as const) if (!near(t, { cam, dir, lo: 0, hi: 400, look }, wide)) missing.push(`${key} side ${side} from ${x},${z} looking ${deg} going ${dir}`);
    }
    expect(seen).toBeGreaterThan(2000); expect(missing.slice(0, 5)).toEqual([]);
  });
});
