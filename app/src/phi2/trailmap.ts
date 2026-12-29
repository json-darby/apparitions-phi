// Where everything on the trail goes. One person has walked here once: one footprint for each lesson and no others, all the same
// size, left and right in turn. Their way snakes from side to side, and in the hollow of each bend stands one thing from the
// street, which they walked round. Pure numbers in screen pixels, no drawing and no React, so it is tested at every size. The
// person of the level stands above the start, and every step leads down and away from them. From the board Path.dc.html.

import type { Outline } from './outlines';

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
type Side = 'left' | 'right';

export interface MapIn {
  /** the trail's own width */
  W: number;
  /** size of a print: 1 is 69 px from heel to toe */
  scale: number;
  /** how far the way swings to each side of the middle: as little and as much as it may */
  swing: [number, number];
  /** down the page from one print to the next */
  step: number;
  /** how far each foot falls from the line walked */
  stride: number;
  /** clear space between a thing's outline and anything else */
  gap: number;
  /** nothing you read comes closer to the edge than this */
  edge: number;
  /** widths a name may be wrapped to */
  nameWidths: number[];
  /** how a name wraps in a given width: what it takes up */
  names: ((width: number) => { w: number; h: number })[];
  /** what stands in the bends, in order; used again from the start when there are more bends */
  things: Outline[];
  /** the tallest and widest a thing may stand */
  most: number;
}

export interface Print extends Pt { ang: number; left: boolean; lesson: number }
export interface Name extends Box { side: Side | 'below' | 'above'; /** px of it that touch something else: 0 when it is clear */ clash: number }
export interface Bend extends Box { /** the side the way swings to; the thing stands inside, away from it */ side: Side; art: number }
export interface MapOut {
  H: number;
  things: Bend[];
  /** one for each lesson, in order */
  prints: Print[];
  names: Name[];
  /** the line walked, a point every few px */
  line: Pt[];
  /** how far it swings each way */
  swing: number;
  end: Pt;
}

/** half a print, at scale 1: across and along */
export const HALF = { x: 15.5, y: 35 };
/** from a print to its name */
export const NAME_GAP = 12;
/** toes turn out a little, as they do */
export const TOES_OUT = 0.12;
/** lessons to a bend, about */
const PER_BEND = 3.5;

/** The outline as a closed ring of points, in pixels. */
export function ring(o: Outline, b: Box): Pt[] {
  const n = o.left.length - 1;
  const y = (i: number) => b.y + b.h * (o.top + ((o.foot - o.top) * i) / n);
  return [...o.left.map((v, i) => ({ x: b.x + b.w * v, y: y(i) })), ...o.right.map((v, i) => ({ x: b.x + b.w * v, y: y(i) })).reverse()];
}

/** Distance from a ring (minus inside). */
export function away(p: Pt, r: Pt[]): number {
  let best = Infinity, inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j], b = r[i], ex = b.x - a.x, ey = b.y - a.y, l = ex * ex + ey * ey;
    const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / l)) : 0;
    const dx = p.x - a.x - ex * t, dy = p.y - a.y - ey * t;
    best = Math.min(best, dx * dx + dy * dy);
    if (b.y > p.y !== a.y > p.y && p.x < ((a.x - b.x) * (p.y - b.y)) / (a.y - b.y) + b.x) inside = !inside;
  }
  return Math.sqrt(best) * (inside ? -1 : 1);
}

/** The corners of a print's own box, turned with it. */
export function corners(p: Pt & { ang: number }, s: number): Pt[] {
  const c = Math.cos(p.ang), n = Math.sin(p.ang);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: p.x + a * HALF.x * s * c - b * HALF.y * s * n, y: p.y + a * HALF.x * s * n + b * HALF.y * s * c }));
}
/** The round shape of a print, for measuring distances to it. */
export function sole(p: Pt & { ang: number }, s: number): Pt[] {
  const c = Math.cos(p.ang), n = Math.sin(p.ang);
  return Array.from({ length: 12 }, (_, i) => { const a = HALF.x * s * Math.cos((i * Math.PI) / 6), b = HALF.y * s * Math.sin((i * Math.PI) / 6); return { x: p.x + a * c - b * n, y: p.y + a * n + b * c }; });
}
const around = (b: Box): Pt[] => [0, 1, 2, 3, 4].flatMap((i) => [{ x: b.x + (b.w * i) / 4, y: b.y }, { x: b.x + (b.w * i) / 4, y: b.y + b.h }]).concat([{ x: b.x, y: b.y + b.h / 2 }, { x: b.x + b.w, y: b.y + b.h / 2 }]);

/** How far left and right a shape reaches between two heights, or null when it is not there at all. */
export function spanIn(r: Pt[], y0: number, y1: number): [number, number] | null {
  let a = Infinity, b = -Infinity;
  const see = (x: number) => { a = Math.min(a, x); b = Math.max(b, x); };
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const p = r[j], q = r[i];
    if (q.y >= y0 && q.y <= y1) see(q.x);
    for (const y of [y0, y1]) if (p.y > y !== q.y > y) see(p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y));
  }
  return a <= b ? [a, b] : null;
}

/** How many lessons each bend has: three or four, the longer ones first. */
export function bendsOf(n: number): number[] {
  const k = Math.max(1, Math.round(n / PER_BEND));
  return Array.from({ length: k }, (_, j) => Math.floor(n / k) + (j < n % k ? 1 : 0));
}

export function trailMap(m: MapIn): MapOut {
  // as wide a swing as leaves every name its place, starting on whichever foot leaves the most room
  let best: MapOut | null = null, least = Infinity;
  for (const first of [true, false]) {
    for (let i = 0; i <= 8; i++) {
      const swing = m.swing[1] - ((m.swing[1] - m.swing[0]) * i) / 8, t = tryOut(m, swing, first), cost = t.cost + (m.swing[1] - swing) * 1.5;
      if (cost < least) { least = cost; best = t.map; }
    }
  }
  return best!;
}

function tryOut(m: MapIn, swing: number, first: boolean): { map: MapOut; cost: number } {
  const n = m.names.length, sizes = bendsOf(n), bends = sizes.length, top = HALF.y * m.scale + 8;
  // from side to side and back; each bend's first and last lessons are half a step in from the crossings, where nothing stands
  const from = sizes.map((_, j) => sizes.slice(0, j).reduce((a, b) => a + b, 0) - 0.5);
  // every bend's furthest lesson is as far out as any other's, however many it has
  const furthest = sizes.map((k) => Math.sin((Math.PI * (Math.floor(k / 2) + (k % 2 ? 0.5 : -0.5))) / k));
  const sway = (i: number) => { let j = bends - 1; while (j && i < from[j]) j--; return Math.sin(Math.PI * (j + (i - from[j]) / sizes[j])) / furthest[j]; };
  const at = (i: number): Pt => ({ x: m.W / 2 + swing * sway(i), y: top + i * m.step });
  const line = Array.from({ length: n * 20 + 1 }, (_, i) => at(i / 20 - 0.5));

  const prints: Print[] = Array.from({ length: n }, (_, i) => {
    const a = at(i - 0.5), b = at(i + 0.5), c = at(i), l = Math.hypot(b.x - a.x, b.y - a.y), dx = (b.x - a.x) / l, dy = (b.y - a.y) / l; // the way they are going here
    // walking down the page, the walker's left is the page's right
    const left = (i % 2 === 0) === first, s = left ? -1 : 1;
    return { x: c.x - s * m.stride, y: c.y, ang: Math.atan2(dx, -dy) + s * TOES_OUT, left, lesson: i };
  });

  const shapes = prints.map((p) => corners(p, m.scale)), names: Name[] = [];
  // the prints alone have to show each bend: the furthest of them well out from its first and last
  let cost = sizes.reduce((sum, k, j) => {
    const out = prints.slice(from[j] + 0.5, from[j] + 0.5 + k).map((p) => (p.x - m.W / 2) * (j % 2 ? -1 : 1));
    return sum + Math.max(0, swing * 0.5 - Math.max(...out) + (out[0] + out[k - 1]) / 2) * 8;
  }, 0);
  prints.forEach((p, i) => {
    const r = place(m, p, i, shapes, names, sway(i) > 0);
    names.push(r.name); cost += r.cost;
  });

  // one thing in each hollow, as large as fits and as near the way round it as the clear gap allows
  const solid = [...prints.map((p) => ({ y: p.y, pts: sole(p, m.scale), gap: m.gap })), ...names.map((b) => ({ y: b.y + b.h / 2, pts: around(b), gap: m.gap * 0.85 }))];
  const things: Bend[] = Array.from({ length: bends }, (_, j) => {
    const o = m.things[j % m.things.length], right = j % 2 === 0, mid = at(from[j] + sizes[j] / 2), l = Math.min(...o.left), r = Math.max(...o.right), midY = (o.top + o.foot) / 2;
    const near = solid.filter((q) => Math.abs(q.y - mid.y) < m.most / 2 + 90), full = Math.min(m.most / (o.foot - o.top), m.most / (r - l) / o.aspect);
    for (let tall = full; tall > 40; tall *= 0.95) {
      const w = tall * o.aspect, half = (w * (r - l)) / 2, off = right ? 1 : -1;
      // `cx`: its middle, from as far out towards the way as the middle of the page, back to the edge
      for (let c = 0; c <= m.W / 2 - half - 8; c += 4) for (const dy of [0, -12, 12, -24, 24, -36, 36]) {
        const cx = m.W / 2 - off * c, b = { x: cx - (w * (l + r)) / 2, y: mid.y + dy - tall * midY, w, h: tall };
        if (b.y + tall * o.top < 4) continue;
        const g = ring(o, b);
        if (near.every((q) => q.pts.every((p) => away(p, g) >= q.gap))) { cost += (1 - tall / full) * 170 + Math.abs(dy) * 0.2; return { ...b, side: right ? 'right' : 'left', art: j % m.things.length }; }
      }
    }
    cost += 400;
    return { x: 0, y: mid.y, w: 0, h: 0, side: right ? 'right' : 'left', art: j % m.things.length };
  });
  const last = prints[n - 1], H = last.y + HALF.y * m.scale + 6;
  return { map: { H, things, prints, names, line, swing, end: { x: m.W / 2, y: H } }, cost };
}

/** The best place for one name: level with its own print and close beside it, on the outside of the bend if it fits there.
 *  Below or above only when there is no room at either side. */
function place(m: MapIn, p: Print, lesson: number, shapes: Pt[][], names: Name[], outRight: boolean): { name: Name; cost: number } {
  const own = shapes[lesson], ys = own.map((q) => q.y), top = Math.min(...ys), foot = Math.max(...ys);
  let best: Name = { x: p.x, y: p.y, w: 0, h: 0, side: 'right', clash: 999 }, cost = Infinity;
  const consider = (b: Box, side: Name['side'], extra: number) => {
    let clash = Math.max(0, m.edge - b.x) + Math.max(0, b.x + b.w - (m.W - m.edge)) + Math.max(0, 2 - b.y);
    shapes.forEach((s, i) => {
      const q = i === lesson ? null : spanIn(s, b.y - 6, b.y + b.h + 6);
      if (q) clash += Math.max(0, Math.min(q[1], b.x + b.w + 8) - Math.max(q[0], b.x - 8));
    });
    for (const o of names) if (b.y < o.y + o.h + 12 && b.y + b.h > o.y - 12) clash += Math.max(0, Math.min(o.x + o.w, b.x + b.w + 10) - Math.max(o.x, b.x - 10));
    const c = clash * 60 + b.h * 0.5 + extra;
    if (c < cost) { cost = c; best = { ...b, side, clash }; }
  };
  for (const width of m.nameWidths) {
    const b = m.names[lesson](width), lines = Math.round(b.h / m.names[lesson](1e4).h), more = lines > 2 ? 150 : 0;
    for (const dy of [0, -5, 5, -10, 10, -16, 16]) {
      const y = p.y + dy - b.h / 2, mine = spanIn(own, y, y + b.h);
      if (!mine) continue;
      consider({ x: mine[1] + NAME_GAP, y, ...b }, 'right', Math.abs(dy) * 0.8 + (outRight ? 0 : 45 + b.w * 0.45) + more);
      consider({ x: mine[0] - NAME_GAP - b.w, y, ...b }, 'left', Math.abs(dy) * 0.8 + (outRight ? 45 + b.w * 0.45 : 0) + more);
    }
    for (const dx of [0, -12, 12, -24, 24, -36, 36]) {
      consider({ x: p.x + dx - b.w / 2, y: foot + 4, ...b }, 'below', 300 + Math.abs(dx));
      consider({ x: p.x + dx - b.w / 2, y: top - 4 - b.h, ...b }, 'above', 320 + Math.abs(dx));
    }
  }
  return { name: best, cost };
}
