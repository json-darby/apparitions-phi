import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { GRID } from '../grid.data';
import { CUES, sayRound } from '../say/cues';
import { alike, builds, tilesOf, useRound, type UseWord } from './rounds';

const file = 'public/content/course.json';
interface Course { items: (UseWord & { kind: 'word' | 'phrase' })[]; lines: Record<string, { audio?: Record<string, string | null> }> }
const course = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Course) : null;
const byId = new Map(course?.items.map((i) => [i.id, i]));
const wordsOf = (refs: string[]) => refs.filter((r) => r.startsWith('item:')).map((r) => byId.get(r.slice(5))!);
const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
const fresh = { met: () => false, strength: () => 0 };
const old = { met: () => true, strength: () => 0.5 };

describe('use: whole sentences', () => {
  it('cuts a sentence into tiles that match its romanisation', () => {
    expect(tilesOf({ thai: 'ขอโทษ ห้องน้ำอยู่ที่ไหน', roman: 'kɔ̌ɔ-tôot hɔ̂ɔng-nám yùu tîi-nǎi', en: '', breaks: [13, 17] })?.map((t) => t.thai)).toEqual(['ขอโทษ', 'ห้องน้ำ', 'อยู่', 'ที่ไหน']);
    expect(tilesOf({ thai: 'ขอน้ำ', roman: 'kɔ̌ɔ nám', en: '' })).toBeNull();
  });
  it('takes a time word at either end, and nothing else out of order', () => {
    expect(builds(['วันนี้', 'มา', 'สาย'], ['มา', 'สาย', 'วันนี้'])).toBe(true);
    expect(builds(['ไป', 'ตอนบ่าย'], ['ตอนบ่าย', 'ไป'])).toBe(true);
    expect(builds(['ไป', 'ตลาด', 'ตอนเย็น', 'ครับ'], ['ตอนเย็น', 'ไป', 'ตลาด', 'ครับ'])).toBe(true);
    expect(builds(['เลี้ยว', 'ซ้าย'], ['ซ้าย', 'เลี้ยว'])).toBe(false);
  });
  it.skipIf(!course)('makes a fair, voiced round for every topic', () => {
    for (const t of GRID.topics) {
      const own = wordsOf(t.refs);
      if (!own.length) continue;
      const pool = wordsOf(GRID.topics.filter((o) => o.level <= Math.max(2, t.level)).flatMap((o) => o.refs));
      for (let s = 1; s < 8; s++) for (const k of [fresh, old]) {
        const r = useRound(own, pool, pool, k, seeded(s * 11));
        const qs = r.filter((x) => x.t === 'q');
        expect(qs.length, t.id).toBeGreaterThan(1);
        const seen = new Set<string>();
        for (const x of r) {
          if (x.t === 'look') { seen.add(x.id); continue; }
          const q = x.q, me = byId.get(q.id)!;
          if (k === fresh) expect(seen.has(q.id)).toBe(true);
          expect(Object.values(course!.lines[`example.${q.id}`]?.audio ?? me).some(Boolean), `${q.id} has a voice`).toBe(true);
          if (q.kind === 'build') {
            const say = q.answer.map((n) => q.tiles.find((y) => y.key === n)!.thai);
            expect(say.join('')).toBe(me.example!.thai.replace(/ /g, ''));
            expect(q.tiles.length).toBeGreaterThan(q.answer.length - 1);
          } else {
            expect(q.options.length, `${t.id} ${q.id}`).toBe(q.kind === 'fit' ? 3 : 4);
            expect(q.options).toContain(q.id);
            for (const o of q.options) if (o !== q.id) expect(alike(me, byId.get(o)!)).toBe(false);
          }
        }
      }
    }
  });
});

describe('say: situations', () => {
  it.skipIf(!course)('only asks for words that belong to the topic, and whole sentences that exist', () => {
    for (const [topic, cues] of Object.entries(CUES)) {
      const t = GRID.topics.find((x) => x.id === topic)!;
      for (const c of cues) {
        expect(t.refs, `${topic} ${c.id}`).toContain(`item:${c.id}`);
        if (c.say === 'example') expect(byId.get(c.id)!.example, c.id).toBeTruthy();
      }
    }
    for (const t of GRID.topics) {
      const own = wordsOf(t.refs);
      if (!own.length) continue;
      const r = sayRound(t.id, own, fresh, seeded(5));
      expect(r.length, t.id).toBeGreaterThan(0);
      expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
    }
  });
});

describe('use: a time at either end', () => {
  it('takes a day name of two tiles, and one before ไหม, and still refuses a wrong order', () => {
    expect(builds(['วัน', 'อังคาร', 'ว่าง', 'ไหม', 'ครับ'], ['ว่าง', 'วัน', 'อังคาร', 'ไหม', 'ครับ'])).toBe(true);
    expect(builds(['ไป', 'ตลาด', 'พรุ่งนี้'], ['พรุ่งนี้', 'ไป', 'ตลาด'])).toBe(true);
    expect(builds(['ไป', 'ตลาด', 'พรุ่งนี้'], ['ตลาด', 'ไป', 'พรุ่งนี้'])).toBe(false);
    expect(builds(['วัน', 'อังคาร', 'ว่าง', 'ไหม'], ['อังคาร', 'วัน', 'ว่าง', 'ไหม'])).toBe(false);
  });
});
