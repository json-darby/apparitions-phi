import { describe, expect, it } from 'vitest';
import { PLACES as CLUB } from '../rooms/club';
import { place, PLACES } from '../rooms/places';
import { World } from '../world';
import { HEARD, SCENES, setOf, SHOTS, slid, type Set } from './sets';
import { STORY } from './run';

const world = new World(), check = (s: Set | undefined, why: string) => {
  expect(s, why).toBeTruthy(); if (s!.in === 'city' || s!.in === 'hotel') return; if (s!.in === 'club') { expect(s!.spot in CLUB, `${why}: ${s!.spot}`).toBe(true); return; }
  expect(PLACES(), why).toContain(s!.in); expect(place(world, s!.in).spots, `${why}: ${s!.spot}`).toHaveProperty(s!.spot);
};
describe('the places behind the story', () => {
  it('has a real one for every scene', () => { for (const s of STORY.scenes) check(SCENES[s.id], s.id); });
  it('and for every shot of a montage', () => { for (const [n, l] of Object.entries(STORY.montage)) for (const q of l) check(setOf(q), `${n}: ${q.place} ${q.word}`); });
  it('knows what each of them sounds like', () => { for (const s of [...Object.values(SCENES), ...Object.values(SHOTS)]) expect(HEARD[s.in], s.in).toBeTruthy(); });
  it('keeps everybody clear of the camera and of each other, and in front of it', () => { for (const [n, s] of Object.entries(SHOTS)) { if (!s.who?.length) continue; const q = s.own ?? place(world, s.in).spots[s.spot];
    for (const [at, look] of [[q.at, q.look], [q.tall?.at ?? q.at, q.tall?.look ?? q.look]]) s.who.forEach((w, i) => { const dx = w.at[0] - at[0], dz = w.at[1] - at[2], lx = look[0] - at[0], lz = look[2] - at[2], d = Math.hypot(dx, dz);
      expect(d, `${n}: ${w.name} is in the camera`).toBeGreaterThan(0.8); expect((dx * lx + dz * lz) / (d * Math.hypot(lx, lz)), `${n}: ${w.name} is out of the picture`).toBeGreaterThan(0.72);
      for (const o of s.who!.slice(i + 1)) expect(Math.hypot(o.at[0] - w.at[0], o.at[1] - w.at[1]), `${n}: ${w.name} and ${o.name}`).toBeGreaterThan(0.45); }); } });
  it('slides from one end to the other and stops there', () => { expect(slid([1, 0, 3], 0)).toBe(1); expect(slid([1, 0, 3], 9)).toBe(0); expect(slid([0, 7], 2)).toBe(14); });
});
