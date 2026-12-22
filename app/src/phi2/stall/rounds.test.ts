import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { thaiPrice } from '../../content/thaiNumbers';
import { GRID } from '../grid.data';
import { charsOf, readable } from '../script';
import { canPay, errands, FRUIT, hearRound, meaningOptions, PRICES, SAY, TOPIC, TWO, WORDS } from './rounds';

const file = 'public/content/course.json';
const course = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
const fresh = { met: () => false, strength: () => 0 };
const old = { met: () => true, strength: () => 0.6 };

describe('the prices', () => {
  it('are spelled as the number tool spells them', () => {
    for (const p of PRICES) {
      const t = thaiPrice(p.baht);
      // a price said aloud often drops the ‘one’ of one hundred and one thousand
      expect([t.thai, t.thai.replace(/^หนึ่ง(?=ร้อย|พัน)/, '')]).toContain(p.thai.replace(/ครับ$/, ''));
      expect([t.roman, t.roman.replace(/^nʉ̀ng-/, '')]).toContain(p.roman.replace(/ kráp$/, ''));
    }
  });
  it.skipIf(!course)('each have a real recording in the right voice, saying exactly that', () => {
    const lines = Object.entries(course.lines) as [string, { thai: string; audio: Record<string, string> }][];
    for (const p of PRICES) {
      const l = p.line ? course.lines[p.line] : lines.find(([, x]) => x.thai === p.thai && x.audio['m1.normal'])?.[1];
      expect(l?.thai, String(p.baht)).toBe(p.thai);
      const clip = l.audio[p.lek ? 'lek.normal' : 'm1.normal'];
      expect(clip && existsSync(`public/${clip}`), `${p.baht} clip`).toBeTruthy();
    }
    expect(course.lines[TWO.line].thai).toBe(TWO.thai);
  });
});

describe('the words', () => {
  const refs = new Set(GRID.topics.find((t) => t.id === TOPIC)!.refs);
  it('all belong to the topic', () => {
    for (const id of [...FRUIT, ...WORDS, ...SAY.map((s) => s.item)]) expect(refs.has(`item:${id}`), id).toBe(true);
  });
  it('offers four different meanings, the right one among them', () => {
    for (const w of WORDS) for (let s = 1; s < 20; s++) {
      const o = meaningOptions(w, seeded(s));
      expect(new Set(o).size).toBe(4);
      expect(o).toContain(w);
    }
  });
  it.skipIf(!course)('says every whole line with a recording', () => {
    const texts = new Set<string>();
    for (const l of Object.values(course.lines) as { thai: string; forms?: { m: { thai: string }; f: { thai: string } } }[]) { texts.add(l.thai); if (l.forms) { texts.add(l.forms.m.thai); texts.add(l.forms.f.thai); } }
    for (const s of SAY) if (s.line) { expect(texts.has(s.line.m[0]), s.cue).toBe(true); expect(texts.has(s.line.f[0]), s.cue).toBe(true); }
  });
});

describe('a round of Hear', () => {
  it('never asks a new word before its first look, nor straight after it', () => {
    for (let s = 1; s < 60; s++) {
      const r = hearRound(fresh, seeded(s));
      const looked = new Set<string>();
      r.forEach((x, i) => {
        if (x.t === 'look') looked.add(x.id);
        else if (x.q.kind === 'fruit' || x.q.kind === 'mean') {
          expect(looked.has(x.q.id as string)).toBe(true);
          const b = r[i - 1];
          expect(b?.t === 'look' && b.id === (x.q as { id: string }).id).toBe(false);
        }
      });
      expect(looked.size).toBeLessThanOrEqual(6);
    }
  });
  it('has no first looks once everything is met, and mixes fruit, words and prices', () => {
    const r = hearRound(old, seeded(5));
    expect(r.every((x) => x.t === 'q')).toBe(true);
    const kinds = new Set<string>(r.map((x) => (x.t === 'q' ? x.q.kind : '')));
    for (const k of ['fruit', 'mean', 'price', 'two']) expect(kinds.has(k)).toBe(true);
  });
});

describe('errands', () => {
  it('can always be finished: a fair price, or a second one that fits, payable with the money you hold', () => {
    for (let s = 1; s < 60; s++) for (const e of errands(seeded(s))) {
      const final = e.price.baht <= e.budget ? e.price : e.drop!;
      expect(final.baht).toBeLessThanOrEqual(e.budget);
      expect(canPay(final.baht)).toBe(true);
      expect(e.price.lek && final.lek).toBe(true);
      if (e.open === 'offer') expect(e.fruit).not.toBe('mango');
    }
  });
});

describe('reading', () => {
  it('asks for script only when every letter is known', () => {
    const known = charsOf(['ม', '-ี', 'เ-ีย']);
    expect(readable('มี', known)).toBe(true);
    expect(readable('มา', known)).toBe(false);
    expect(readable('', known)).toBe(false);
  });
});
