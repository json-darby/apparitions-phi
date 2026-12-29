import { describe, expect, it } from 'vitest';
import { answer, arrived, begin, here, offered, on, put, saying, STORY, text, unread, type Choice, type Kept } from './run';

const ALL: Choice[] = (['f', 'm'] as const).flatMap((meet) => [true, false].flatMap((friends) => [true, false].flatMap((adult) => (['m', 'f'] as const).map((you) => ({ meet, friends, adult, you, name: 'Sam' })))));
/** plays it through, choosing by a small rule of its own */
function play(c: Choice, pick: (n: number, i: number) => number) {
  let k: Kept = begin(c), i = 0; const seen: string[] = [], said: string[] = [];
  for (; i < 2000; i++) { const h = here(k); if (!h) break; if (seen[seen.length - 1] !== h.scene.id) seen.push(h.scene.id); if (h.step.do !== 'ask') { said.push(h.step.thai ?? h.step.en ?? ''); k = on(k, 1000); continue; }
    const o = offered(h.step, k).filter((q) => !q.wrong); expect(o.length, `${h.scene.id}: ${h.step.want}`).toBeGreaterThan(0); const q = o[pick(o.length, i) % o.length]; said.push(q.thai ?? q.en); const a = answer(k, q, 1000); expect(a.fits).toBe(true); k = a.kept; }
  expect(i).toBeLessThan(2000); return { k, seen, said };
}

describe('two nights', () => {
  it('ends, whoever you are, whoever you meet and whatever you say', () => { for (const c of ALL) for (const p of [() => 0, (n: number) => n - 1, (_: number, i: number) => i * 7 + 3]) { const { k, seen } = play(c, p); expect(k.ended).toBe(1000); expect(seen).toEqual(STORY.scenes.map((s) => s.id)); } });
  it('keeps the grown-up errand behind the setting, and out of just friends', () => { for (const c of ALL) { const all = play(c, () => 0).said.join(); expect(all.includes('ถุงยาง')).toBe(c.adult && !c.friends); } });
  it('lets you go home alone, and then there is no errand', () => { const { k, said } = play({ meet: 'f', friends: false, adult: true, you: 'm', name: 'Sam' }, (n) => n - 1); expect(k.flags).toContain('home'); expect(said.join()).not.toContain('ถุงยาง'); });
  it('a reply that does not fit costs nothing', () => { let k = begin(ALL[0]); while (here(k)!.step.do !== 'ask') k = on(k); const bad = here(k)!.step.options!.find((o) => o.wrong)!, a = answer(k, bad); expect(a.fits).toBe(false); expect(a.note).toBeTruthy(); expect(a.kept).toBe(k); });
  it('what you remembered is offered later, and only if you heard it', () => { const s = STORY.scenes.find((q) => q.id === 'sister')!.steps.find((q) => q.do === 'ask')!, k = begin(ALL[0]); expect(offered(s, k)).toHaveLength(1); expect(offered(s, { ...k, flags: ['sister'] })).toHaveLength(2); });
  it('messages come in their own time, once each, and match what you did', () => {
    const { k } = play({ meet: 'm', friends: false, adult: false, you: 'f', name: 'Sam' }, () => 0), H = 3600e3; expect(arrived(k, 1000)).toHaveLength(0); expect(arrived(k, 1000 + 2 * H).map((m) => m.id)).toEqual(['p-us']); expect(arrived(k, 1000 + 20 * 24 * H)).toHaveLength(STORY.phone.length);
    const m = arrived(k, 1000 + 2 * H)[0], after = text(k, m, 0); expect(unread(after, 1000 + 2 * H)).toHaveLength(0); expect(text(after, m, 1)).toBe(after);
    const call = STORY.phone.find((q) => q.call)!; expect(saying(call, { ...k, flags: ['said'] }).en).toContain('ugly'); expect(saying(call, { ...k, flags: ['knew'] }).en).not.toContain('ugly');
  });
  it('every message has something you can send back', () => { for (const c of ALL) for (const p of [() => 0, (n: number) => n - 1]) { const { k } = play(c, p); for (const m of arrived(k, 1e12)) expect(m.replies.filter((q) => !q.needs || k.flags.includes(q.needs)).length, m.id).toBeGreaterThan(0); } });
  it('gives everybody their own endings and leaves no gap unfilled', () => { for (const c of ALL) for (const s of STORY.scenes) for (const x of s.steps) for (const [who, q] of [[x.who ?? 'you', x], ...(x.options ?? []).map((o) => ['you', o] as const)] as const) for (const f of ['thai', 'roman', 'en'] as const) if (q[f]) expect(put(q[f]!, who, c, f)).not.toMatch(/[{}]/); expect(put('สวัสดี{k}', 'kaew', ALL[0], 'thai')).toBe('สวัสดีค่ะ'); expect(put('สวัสดี{k}', 'cab', ALL[0], 'thai')).toBe('สวัสดีครับ'); });
});
import { glow } from './run';
describe('the drink effect', () => {
  it('starts slight, builds, drops with water and is gone by morning', () => {
    const at = (id: string, step: number, flags: string[] = []) => glow({ ...begin(ALL[0]), scene: STORY.scenes.findIndex((s) => s.id === id), step, flags });
    expect(at('shop', 3)).toBe(0); expect(at('drink', 1)).toBeLessThan(0.1); expect(at('talk', 9)).toBeGreaterThan(at('meet', 5)); expect(at('cab', 0, ['water'])).toBeLessThan(at('cab', 0)); expect(at('late', 0)).toBe(0);
    for (const s of STORY.scenes) s.steps.forEach((_, i) => { const v = at(s.id, i); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); });
  });
});
