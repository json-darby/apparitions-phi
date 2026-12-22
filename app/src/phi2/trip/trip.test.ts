import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITIES, englishOf, PLACES } from './phrases';
import { tripVoice } from './Trip';

interface Clip { media?: { audio: Record<string, unknown> }; audio?: Record<string, unknown>; speaker?: string; polite?: unknown; en: string }
const course = JSON.parse(readFileSync('public/content/course.json', 'utf8')) as { items: (Clip & { id: string })[]; lines: Record<string, Clip> };
const items = new Map(course.items.map((i) => [i.id, i]));

describe('the phrasebook', () => {
  const all = [...PLACES.flatMap((p) => p.refs), ...CITIES.flatMap((c) => c.notes.flatMap((n) => n.say ?? []))];
  it('uses only course phrases that exist and have a man’s and a woman’s clip', () => {
    for (const ref of all) {
      const x = ref.startsWith('item:') ? items.get(ref.slice(5)) : course.lines[ref.slice(5)];
      expect(x, ref).toBeTruthy();
      const a = x!.media?.audio ?? x!.audio ?? {};
      expect(['m1', 'm2'].some((v) => a[`${v}.normal`]), `${ref} man`).toBe(true);
      expect(['f1', 'f2'].some((v) => a[`${v}.normal`]), `${ref} woman`).toBe(true);
    }
  });
  it('labels each line as something you would say', () => {
    for (const ref of all.filter((r) => r.startsWith('item:'))) {
      const en = englishOf(ref, items.get(ref.slice(5))!.en as unknown as string);
      expect(en, ref).toMatch(/^[A-Z][^()]*$/);
      expect(en.length, ref).toBeGreaterThan(3);
    }
    expect(englishOf('item:miss-a-flight-or-train', 'miss (the bus)')).toBe('I’ve missed the bus');
    expect(englishOf('item:help-calling-for-help', 'help! (calling for help)')).toBe('Help!');
    expect(englishOf('item:is-this-spicy', 'is this spicy')).toBe('Is this spicy?');
    // a label for a word the phrasebook no longer lists is a mistake
    for (const id of ['miss-a-flight-or-train', 'sorry', 'someone-fainted', 'fever', 'stomach-ache', 'feel-sick-nauseous', 'broken-down', 'lost-my-way', 'thief', 'doesnt-work', 'not-here-yet', 'slow-down']) expect(all).toContain(`item:${id}`);
  });
  it('speaks as you are, whichever voice models your Thai', () => {
    expect(tripVoice({ identity: 'm', myVoice: 'auto' })).toBe('m1');
    expect(tripVoice({ identity: 'm', myVoice: 'm2' })).toBe('m2');
    expect(tripVoice({ identity: 'm', myVoice: 'f2' })).toBe('m1');
    expect(tripVoice({ identity: 'f', myVoice: 'm1' })).toBe('f1');
  });
  it('never lists a phrase twice in one place, and leaves Phuket out', () => {
    for (const p of PLACES) expect(new Set(p.refs).size, p.id).toBe(p.refs.length);
    expect(JSON.stringify([PLACES, CITIES])).not.toMatch(/phuket/i);
  });
});
