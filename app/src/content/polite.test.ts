// What is on the screen is what the recording says: every word with a polite ending, for a man and for a woman, checked against
// the words stored inside its own clips.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { saidParts } from '../screens/learn/parts/Said';
import { listenForm } from '../screens/learn/parts/common';
import { endingToAdd, SAY_TO } from './polite';
import { sayForm } from './repo';
import type { Item, VoiceId } from './types';

const root = new URL('../../public/', import.meta.url), course = new URL('content/course.json', root);
const items = existsSync(course) ? (JSON.parse(readFileSync(course, 'utf8')) as { items: Item[] }).items : [];
const key = (s: string) => s.replace(/[\s​]/g, '');
const spoken = (url: string) => { const f = new URL(url.replace(/^\//, ''), root); if (!existsSync(f)) return null; return /(?:SOI|PHI)_TEXT=([^\x00-\x08]+)/.exec(readFileSync(f).subarray(0, 6000).toString('utf8'))?.[1] ?? null; };

describe.skipIf(!items.length)('polite endings', () => {
  it('shows the ending every voice says', () => {
    const wrong: string[] = []; let n = 0;
    for (const i of items.filter((x) => x.polite)) for (const v of ['f1', 'f2', 'm1', 'm2'] as VoiceId[]) {
      const url = (i.media?.audio as Record<string, string> | undefined)?.[`${v}.normal`], said = url && spoken(url); if (!said) continue;
      const line = listenForm(i, v); if (line.voice !== v) continue; n++;
      const p = saidParts(i, i.speaker ?? (v[0] as 'm' | 'f'));
      const screen = p.thai + (p.end?.thai ?? '');
      if (!key(said).startsWith(key(screen)) || key(screen) !== key(line.thai)) wrong.push(`${i.id} ${v}: shows ${screen}, says ${said}`);
    }
    expect(wrong).toEqual([]); if (existsSync(new URL('audio/item', root))) expect(n).toBeGreaterThan(500);
  });
  it('splits a word and its ending without losing anything', () => {
    for (const i of items.filter((x) => x.polite)) for (const g of ['m', 'f'] as const) { const p = saidParts(i, g), f = sayForm(i, g); expect(p.thai + p.end!.thai).toBe(f.thai); expect(`${p.roman} ${p.end!.roman}`).toBe(f.roman); expect(p.voiced).toBe(true); }
  });
  it('brackets only phrases that are recorded without one', () => {
    const byId = new Map(items.map((i) => [i.id, i]));
    for (const id of SAY_TO) { const i = byId.get(id); expect(i, id).toBeTruthy(); expect(i!.polite, id).toBeFalsy(); expect(saidParts(i!, 'f').end, id).toBeTruthy(); expect(saidParts(i!, 'f').voiced).toBe(false); }
  });
  it('knows a question from a statement, and leaves a finished line alone', () => {
    expect(endingToAdd('กี่วัน', 'f')?.thai).toBe('คะ'); expect(endingToAdd('เข้าได้ไหม', 'f')?.thai).toBe('คะ'); expect(endingToAdd('รอหน่อยนะ', 'f')?.thai).toBe('คะ');
    expect(endingToAdd('จ่ายด้วยบัตร', 'f')?.thai).toBe('ค่ะ'); expect(endingToAdd('จ่ายด้วยบัตร', 'm')?.thai).toBe('ครับ'); expect(endingToAdd('ขอน้ำครับ', 'm')).toBeNull();
  });
  it('keeps a woman’s word hers, whoever is learning it', () => { const i = items.find((x) => x.thai === 'ดิฉัน')!; expect(sayForm(i, 'm').thai).toBe('ดิฉันค่ะ'); });
});
