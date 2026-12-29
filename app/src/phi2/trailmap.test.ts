// One person's footprints, at every width and length: one print for each lesson, all the same, left and right in turn, on a way
// that swings from side to side round one thing in the hollow of each bend; and nothing touches anything.
import { describe, expect, it } from 'vitest';
import { CAN_DO } from './cando';
import { fundamentalOf } from './fundamentals';
import { GRID } from './grid.data';
import { OUTLINES } from './outlines';
import { PERSON, THINGS } from './PathArt';
import { away, bendsOf, corners, NAME_GAP, ring, sole, spanIn, TOES_OUT, trailMap, type MapIn } from './trailmap';
import { paceOf } from './pace';
import { balance } from './useNames';

const ALL = GRID.topics.filter((t) => !t.fundamental).map((t) => t.title);
const LONG = [...ALL].sort((a, b) => b.length - a.length);
const TEXT = 14;
const size = (text: number) => (s: string) => s.length * text * 0.53;
const core = (level: number) => GRID.topics.filter((t) => t.level === level && !t.side && !t.fundamental).map((t) => t.title);

function make(W: number, titles: string[], level: number, text = TEXT): MapIn & { swing: [number, number] } {
  return {
    W, ...paceOf(W, Math.max(...titles.flatMap((t) => t.split(' ')).map(size(text))), text), things: THINGS[level].map((t) => OUTLINES[t.id]),
    names: titles.map((t) => (w: number) => { const l = balance(t.split(' '), w, size(text)); return { w: Math.max(...l.map(size(text))), h: l.length * text * 1.25 }; }),
  };
}

const PHONES = [320, 360, 390, 412, 440, 468], WIDE = [624, 684, 768, 820, 884, 1000];
const real = [...PHONES, ...WIDE].flatMap((W) => [1, 2, 3, 4, 5].map((level) => ({ W, level, titles: core(level), made: false })));
// more lessons, with the longest names in the course: worse than any real level
const long = [360, 820, 1000].flatMap((W) => [6, 8, 10, 12, 14].map((n) => ({ W, level: 2, titles: LONG.slice(0, n), made: true })));

describe('the trail', () => {
  it.each([...real, ...long])('$W wide, level $level, $titles.length lessons, made up: $made', ({ W, level, titles, made }) => {
    const m = make(W, titles, level), out = trailMap(m), phone = W < 560, P = out.prints;

    // one print for each lesson and no others, evenly down the page, left and right in turn, each to its own side of the line
    expect(P.map((p) => p.lesson)).toEqual(titles.map((_, i) => i));
    P.forEach((p, i) => {
      const at = (k: number) => out.line[Math.round((k + 0.5) * 20)], c = at(i), a = at(i - 0.5), b = at(i + 0.5), s = p.left ? -1 : 1;
      if (i) { expect(p.y - P[i - 1].y).toBeCloseTo(m.step, 5); expect(p.left).toBe(!P[i - 1].left); }
      expect(p.x - c.x).toBeCloseTo(-s * m.stride, 5);
      // toes along the way, turned out a little: under 8 degrees
      expect(p.ang).toBeCloseTo(Math.atan2(b.x - a.x, a.y - b.y) + s * TOES_OUT, 5);
      expect((TOES_OUT * 180) / Math.PI).toBeLessThan(8);
    });

    // it snakes: well out to one side, then well out to the other, round one thing in each hollow
    expect(out.things.length).toBeGreaterThan(1);
    expect(out.swing / W).toBeGreaterThan(phone ? 0.25 : 0.22 - 1e-9);
    expect(out.swing / W).toBeLessThan(0.3);
    const xs = out.line.map((p) => p.x);
    expect((Math.max(...xs) - Math.min(...xs)) / W).toBeGreaterThan(phone ? 0.5 : 0.43);
    // each bend as wide as the other
    const reach = out.things.map((_, j) => Math.max(...P.filter((p) => bendsOf(P.length).slice(0, j + 1).reduce((a, c) => a + c, 0) > p.lesson).slice(-bendsOf(P.length)[j]).map((p) => Math.abs(out.line[Math.round((p.lesson + 0.5) * 20)].x - W / 2))));
    expect(Math.max(...reach) - Math.min(...reach)).toBeLessThan(1);
    const soles = P.map((p) => sole(p, m.scale));
    out.things.forEach((b, j) => {
      const g = ring(m.things[b.art], b), gx = g.map((p) => p.x), gy = g.map((p) => p.y), mid = (Math.min(...gx) + Math.max(...gx)) / 2, midY = (Math.min(...gy) + Math.max(...gy)) / 2;
      const inBend = P.slice(bendsOf(P.length).slice(0, j).reduce((a, c) => a + c, 0)).slice(0, bendsOf(P.length)[j]), off = b.side === 'right' ? 1 : -1;
      expect(b.side).toBe(j % 2 ? 'left' : 'right');
      expect(Math.max(...gx) - Math.min(...gx), 'large enough to know').toBeGreaterThan(phone ? W * 0.24 : 150);
      expect(Math.min(...gx)).toBeGreaterThan(7); expect(Math.max(...gx)).toBeLessThan(W - 7);
      // every step of the bend is on its outer side, from above it to below it
      for (const p of inBend) expect((p.x - mid) * off).toBeGreaterThan(0);
      // and the prints alone show the bend: its furthest is well out from its first and last
      const outBy = inBend.map((p) => (p.x - W / 2) * off);
      expect((Math.max(...outBy) - (outBy[0] + outBy[outBy.length - 1]) / 2) / W, 'the bend shows').toBeGreaterThan(phone ? 0.12 : 0.06);
      expect(inBend[0].y).toBeLessThan(midY); expect(inBend[inBend.length - 1].y).toBeGreaterThan(midY);
      const nearest = Math.min(...soles.flat().map((p) => away(p, g)));
      expect(nearest).toBeGreaterThanOrEqual(m.gap - 0.01);
    });

    // names: whole, on the screen, touching nothing, level with their own print and close beside it
    out.names.forEach((n, i) => {
      expect(n.clash).toBeLessThan(made ? 6 : 0.5);
      expect(n.x).toBeGreaterThan(m.edge - (made ? 6 : 0.6)); expect(n.x + n.w).toBeLessThan(W - m.edge + (made ? 6 : 0.6));
      if (made) return;
      expect(['left', 'right']).toContain(n.side);
      expect(Math.round(n.h / (TEXT * 1.25)), titles[i]).toBeLessThanOrEqual(2);
      const mine = spanIn(corners(P[i], m.scale), n.y, n.y + n.h)!;
      expect(n.side === 'right' ? n.x - mine[1] : mine[0] - n.x - n.w).toBeCloseTo(NAME_GAP, 1);
      expect(Math.abs(n.y + n.h / 2 - P[i].y)).toBeLessThan(16.01);
    });
  });

  it('keeps clear with much larger text', () => {
    for (const W of [360, 820]) for (const level of [1, 2, 3, 4, 5]) for (const n of trailMap(make(W, core(level), level, TEXT * 1.3)).names) {
      expect(n.x).toBeGreaterThan(4); expect(n.x + n.w).toBeLessThan(W - 4); expect(n.clash, `${W} level ${level}`).toBeLessThan(8);
    }
  });

  it('has the first lesson at the top', () => {
    for (const W of [...PHONES, ...WIDE]) expect(trailMap(make(W, core(1), 1)).prints[0].y).toBeLessThan(60);
  });
});

describe('what the path shows', () => {
  it('has a person and things for every level, and an outline for every thing', () => {
    for (const l of GRID.levels) {
      expect(PERSON[l.num]?.person).toBeTruthy();
      expect(THINGS[l.num].length).toBeGreaterThan(1);
      for (const t of THINGS[l.num]) { expect(t.person).toBeUndefined(); expect(OUTLINES[t.id]).toBeTruthy(); expect(['temple', 'spirithouse', 'shrine']).not.toContain(t.id); }
    }
  });
  it('says what every lesson is for', () => {
    for (const t of GRID.topics) expect(!!CAN_DO[t.id] !== !!fundamentalOf(t.id)).toBe(true);
  });
  it('wraps names evenly', () => {
    expect(balance(['Boats,', 'trains', 'and', 'scooters'], 130, size(16))).toEqual(['Boats, trains', 'and scooters']);
  });
});
