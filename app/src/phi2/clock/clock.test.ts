import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { countOf, english, sayHour, sayTime, timeParts, VOICED, VOICED_HALVES, asWritten, blockOf, BLOCKS, voicedAt } from './hours';
import { breaksOf } from '../../content/breaks';
import { hearRound, nearHours, plans, sayCues } from './rounds';

const file = 'public/content/course.json';
const course = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { lines: Record<string, { thai: string; roman: string; forms?: { m: { thai: string } }; audio: Record<string, string | null> }> }) : null;
const seeded = (n: number) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };

describe('Thai time', () => {
  it('says all 24 hours the everyday way', () => {
    const want: [string, string][] = [
      ['เที่ยงคืน', 'tîang-kʉʉn'], ['ตีหนึ่ง', 'dtii nʉ̀ng'], ['ตีสอง', 'dtii sɔ̌ɔng'], ['ตีสาม', 'dtii sǎam'], ['ตีสี่', 'dtii sìi'], ['ตีห้า', 'dtii hâa'],
      ['หกโมงเช้า', 'hòk moong-cháao'], ['เจ็ดโมงเช้า', 'jèt moong-cháao'], ['แปดโมงเช้า', 'bpɛ̀ɛt moong-cháao'], ['เก้าโมงเช้า', 'gâao moong-cháao'], ['สิบโมงเช้า', 'sìp moong-cháao'], ['สิบเอ็ดโมงเช้า', 'sìp-èt moong-cháao'],
      ['เที่ยง', 'tîang'], ['บ่ายโมง', 'bàai moong'], ['บ่ายสองโมง', 'bàai sɔ̌ɔng moong'], ['บ่ายสามโมง', 'bàai sǎam moong'],
      ['สี่โมงเย็น', 'sìi moong-yen'], ['ห้าโมงเย็น', 'hâa moong-yen'], ['หกโมงเย็น', 'hòk moong-yen'],
      ['หนึ่งทุ่ม', 'nʉ̀ng tûm'], ['สองทุ่ม', 'sɔ̌ɔng tûm'], ['สามทุ่ม', 'sǎam tûm'], ['สี่ทุ่ม', 'sìi tûm'], ['ห้าทุ่ม', 'hâa tûm'],
    ];
    want.forEach(([thai, roman], h) => expect(sayHour(h), String(h)).toEqual({ thai, roman }));
    expect(countOf(23)).toBe(5);
  });
  it('adds half past and the minutes', () => {
    expect(sayTime(20, 30)).toEqual({ thai: 'สองทุ่มครึ่ง', roman: 'sɔ̌ɔng tûm krʉ̂ng' });
    expect(sayTime(14, 15)).toEqual({ thai: 'บ่ายสองโมงสิบห้านาที', roman: 'bàai sɔ̌ɔng moong sìp-hâa naa-tii' });
    expect(sayTime(12, 30).thai).toBe('เที่ยงครึ่ง');
    expect(sayTime(2, 30).thai).toBe('ตีสองครึ่ง');
    // cháao and yen drop off the hour, except at six, where both need them
    expect(sayTime(8, 30)).toEqual({ thai: 'แปดโมงครึ่ง', roman: 'bpɛ̀ɛt moong krʉ̂ng' });
    expect(sayTime(17, 30).thai).toBe('ห้าโมงครึ่ง');
    expect(sayTime(8, 15).thai).toBe('แปดโมงสิบห้านาที');
    expect(sayTime(6, 30).thai).toBe('หกโมงเช้าครึ่ง');
    expect(sayTime(18, 30).thai).toBe('หกโมงเย็นครึ่ง');
    expect(english(0)).toBe('midnight');
    expect(english(13, 30)).toBe('1:30 p.m.');
  });
  it('one pattern makes all 1,440 minutes of the day', () => {
    const seen = new Set<string>();
    for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) {
      const p = timeParts(h, m);
      const t = sayTime(h, m);
      expect(p.map((x) => x.thai).join('')).toBe(t.thai);
      expect(p.map((x) => x.roman).join(' ')).toBe(t.roman);
      expect(p.map((x) => x.is)).toEqual(m === 0 ? ['hour'] : m === 30 ? ['hour', 'half'] : ['hour', 'number', 'minutes']);
      seen.add(t.thai);
      expect(breaksOf(t.thai), t.thai).toHaveLength(t.roman.split(' ').length - 1); // the script breaks where the romanisation does
    }
    expect(seen.size).toBe(1440); // no two times are said the same way
  });
  it.skipIf(!course)('every spoken hour is a real recording that says that hour', () => {
    expect(new Set(VOICED.map((v) => v.h)).size).toBe(VOICED.length);
    for (const b of BLOCKS) expect(VOICED.some((v) => blockOf(v.h) === b), b.id).toBe(true);
    for (const v of [...VOICED, ...VOICED_HALVES]) {
      const l = course!.lines[v.line];
      expect(l?.thai, v.line).toBe(v.thai);
      expect(l.roman).toBe(v.roman);
      expect(v.cast ? l.audio[`${v.cast}.normal`] : l.audio['m1.normal'], v.line).toBeTruthy();
      // the recording holds the time as the rule says it (4 p.m. is recorded the other everyday way, บ่ายสี่)
      expect(asWritten(v), v.line).toBe(v.h !== 16);
    }
  });
  it('makes fair rounds', () => {
    for (let s = 1; s < 60; s++) {
      const r = seeded(s * 13);
      const round = hearRound(r);
      expect(round).toHaveLength(10);
      expect(new Set(round.slice(0, 8).map((x) => x.q.v.h)).size).toBe(8);
      expect(new Set(round.slice(0, 8).map((x) => blockOf(x.q.v.h).id)).size).toBe(BLOCKS.length); // every stretch of the day
      expect(round.slice(8).every((x) => x.q.v.m === 30)).toBe(true);
      expect(hearRound(r, false).every((x) => !x.q.v.m)).toBe(true); // no half past before it has been met
      for (const x of round) if (x.q.kind === 'clock') {
        const said = x.q.options.map(([h, m]) => `${h}:${m}`);
        expect(new Set(said).size).toBe(4);
        expect(said).toContain(`${x.q.v.h}:${x.q.v.m ?? 0}`);
        if (x.q.v.m) expect(said).toContain(`${x.q.v.h}:0`); // its own hour is there to be told apart
      }
      expect(voicedAt(20, 15)).toBeUndefined();
      expect(nearHours(0, r)).not.toContain(0);
      const cues = sayCues(r);
      expect(cues).toHaveLength(8);
      expect(new Set(cues.map((c) => `${c.h}:${c.m}`)).size).toBe(8);
      expect(cues.filter((c) => c.m && c.m !== 30)).toHaveLength(2);
      expect(cues.every((c) => c.m >= 0 && c.m < 60)).toBe(true);
      const ps = plans(r);
      expect(ps).toHaveLength(5);
      expect(ps.some((p) => p.late) && ps.some((p) => !p.late)).toBe(true);
      for (const p of ps) {
        const d = ((p.now.h * 60 + p.now.m - p.h * 60 - p.m + 2160) % 1440) - 720;
        expect(d > 0).toBe(p.late);
        expect(d).not.toBe(0);
      }
    }
  });
});
