import { describe, expect, it } from 'vitest';
import { begin, by, COFFEE, COMMON, follow, LINES, meanings, NOODLES, PADTHAI, SHOPS, type Answer, type Talk } from './exchange';

/** says each of these in turn, and gives back everything they answered */
const talk = (...you: string[]) => { let t: Talk = begin(), a!: Answer; const they: string[][] = []; for (const y of you) { a = follow(COFFEE, t, y ? meanings(COFFEE, y) : null); t = a.talk; they.push(a.say.map((l) => l[2])); } return { t, a, they }; };
const END = ['ขอบคุณครับ'];
describe('one whole exchange', () => {
  it('goes from hello to goodbye a step at a time', () => {
    const { t, they } = talk('สวัสดีครับ', 'ขอลาเต้ครับ', 'ร้อนครับ', 'หวานน้อยครับ', 'ใช่ครับ', 'แค่นี้ครับ', 'กินที่นี่ครับ', 'สแกนครับ', ...END);
    expect(they.map((q) => q.join(' / '))).toEqual(['Hello, come in / What would you like?', 'Hot or iced?', 'Normal sweetness?', 'A hot latte, right?', 'Anything else?', 'Here or to take away?', '70 baht / Cash, or scan to pay?', 'Just a moment / It’s ready', 'Thank you, see you again']); expect(t.over).toBe(true); expect(t.order).toEqual({ drink: 'latte', temp: 'hot', taste: 'less-sweet', place: 'eat-here' });
  });
  it('never asks what you have already said', () => {
    const { t, they } = talk('สวัสดีครับ ขอลาเต้ร้อน หวานน้อย กลับบ้านครับ', 'ใช่ครับ แค่นี้ครับ', 'เงินสดครับ', ...END); const all = they.flat();
    for (const q of ['Hot or iced?', 'Normal sweetness?', 'Here or to take away?', 'What would you like?', 'Anything else?']) expect(all, q).not.toContain(q); expect(all).toContain('A hot latte, right?'); expect(all).toContain('70 baht'); expect(t.over).toBe(true);
  });
  it('lets you say no, and change only what was wrong', () => {
    const a = talk('ขอลาเต้ร้อน หวานน้อยครับ', 'ไม่ใช่ครับ ลาเต้เย็นครับ'); expect(a.t.order.temp).toBe('cold'); expect(a.they[1]).toEqual(['An iced latte, right?']); expect(a.t.checked).toBe(false);
    const b = talk('ขอลาเต้ร้อน หวานน้อยครับ', 'ไม่ใช่ครับ'); expect(b.they[1]).toEqual(['What would you like?']);
  });
  it('says it back again when you change your mind later', () => { const { they, t } = talk('ขอลาเต้ร้อน หวานน้อยครับ', 'ใช่ครับ', 'ขอมอคค่าครับ'); expect(they[2]).toEqual(['A hot mocha, right?']); expect(t.order.taste).toBe('less-sweet'); });
  it('does not take ไม่ใช่ for ใช่, or เจอกันใหม่ for a question', () => { expect(meanings(COFFEE, 'ไม่ใช่ครับ')).toEqual(['no']); expect(meanings(COFFEE, 'ขอบคุณครับ แล้วเจอกันใหม่ครับ')).toEqual(['thanks', 'bye']); });
  it('says it again slower when you are lost, and waits when you say nothing', () => {
    const a = talk('ขอลาเต้ครับ', 'ไม่เข้าใจครับ'); expect(a.they[1]).toEqual(['Hot or iced?']); expect(a.a.slow).toBe(true); expect(a.a.show).toBe(true);
    const b = talk('ขอลาเต้ครับ', '', '', ''); expect(b.they.slice(1)).toEqual([['Hot or iced?'], [], []]); expect(b.a.show).toBe(true); expect(b.t.over).toBe(false);
  });
  it('asks in Thai when it did not catch it, shows the choices after two, and never guesses', () => { const { they, a, t } = talk('ขอลาเต้ครับ', 'แมว', 'แมว'); expect(they[1]).toEqual(['Sorry, what did you want?']); expect(a.show).toBe(true); expect(t.order).toEqual({ drink: 'latte' }); });
  it('knows what a plain yes means', () => { const { t, they } = talk('ขอลาเต้ร้อนครับ', 'ใช่ครับ', 'แค่นี้ครับ'); expect(t.order.taste).toBe('normal'); expect(they[1]).toEqual(['A hot latte, right?']); expect(they[2]).toEqual(['Here or to take away?']); });
  it('lets you look, and lets you leave', () => { expect(talk('ดูเฉยๆ ครับ').they[0]).toContain('Have a look first, no rush'); const { t, they } = talk('สวัสดีครับ', 'ขอบคุณครับ'); expect(t.over).toBe(true); expect(they[1]).toEqual(['Thank you, see you again']); });
  it('hands it over once, and only when it is paid for', () => { let t = begin(), gave = 0; for (const y of ['ขอชาไทย', 'ใช่', 'แค่นี้', 'กลับบ้าน', 'สแกน', 'ขอบคุณ']) { const a = follow(COFFEE, t, meanings(COFFEE, y)); if (a.gives) { gave++; expect(a.talk.paid).toBe(true); } t = a.talk; } expect(gave).toBe(1); expect(t.over).toBe(true); });
  it('gets there from any order of saying it', () => {
    let z = 7; const r = () => (z = (z * 16807) % 2147483647) / 2147483647, want = ['ลาเต้', 'เย็น', 'หวานน้อย', 'กลับบ้าน'];
    for (let n = 0; n < 3000; n++) { let t = begin(), k = 0; const left = [...want].sort(() => r() - 0.5); while (!t.over && k++ < 40) { const a: Answer = follow(COFFEE, t, meanings(COFFEE, [r() < 0.1 ? 'แมว' : '', r() < 0.4 && left.length ? left.pop()! : '', t.about === 'check' && r() < 0.8 ? 'ใช่' : '', t.about === 'more' ? 'แค่นี้' : '', t.about === 'price' || t.about === 'pay' ? 'สแกน' : '', t.about === 'thanks' ? 'ขอบคุณ' : '', t.about === 'temp' && r() < 0.6 ? 'เย็น' : '', t.about === 'taste' && r() < 0.6 ? 'หวานน้อย' : '', t.about === 'place' && r() < 0.6 ? 'กลับบ้าน' : '', t.about === 'drink' && r() < 0.6 ? 'ลาเต้' : '', !t.greeted ? 'สวัสดี' : ''].join(' '))); t = a.talk; } expect(t.over, `stuck in ${JSON.stringify(t)}`).toBe(true); expect(t.order).toEqual({ drink: 'latte', temp: 'cold', taste: 'less-sweet', place: 'take-away' }); }
  });
  it('says every line as a man or a woman would', () => { for (const l of [...Object.values(LINES), ...COFFEE.slots.map((s) => s.ask), COFFEE.price!({}), ...COFFEE.slots[0].is.flatMap((d) => ['hot', 'cold'].map((temp) => COFFEE.check!({ drink: d, temp })))]) for (const s of ['m', 'f'] as const) { const q = by(l, s); expect(q.thai + q.roman).not.toMatch(/[{}]/); expect(q.thai).toMatch(s === 'm' ? /ครับ/ : /(ค่ะ|คะ)/); } expect(Object.keys(COMMON).length).toBeGreaterThan(10); });
  it('brings the noodles first, and the bill when you ask for it', () => {
    let t = begin(); const they = ['สวัสดีครับ', 'ขอก๋วยเตี๋ยวครับ', 'เส้นเล็กครับ', 'ใส่หมูครับ', 'เผ็ดนิดหน่อยครับ', 'แค่นี้ครับ', 'ขอบคุณครับ', 'เท่าไหร่ครับ', 'เงินสดครับ'].map((y) => { const a = follow(NOODLES, t, meanings(NOODLES, y)); t = a.talk; return a.say.map((l) => l[2]).join(' / '); });
    expect(they).toEqual(['Hello, come in / What would you like?', 'Thin or wide noodles?', 'With pork or chicken?', 'Do you want it spicy?', 'Anything else?', 'Just a moment / It’s ready', '', '50 baht / Cash, or scan to pay?', 'Thank you, see you again']); expect(t.over).toBe(true);
  });
  it('tells you what it comes to if you get up without paying', () => { let t = begin(); for (const y of ['ขอเส้นใหญ่ ใส่ไก่ ไม่เผ็ด', 'แค่นี้']) t = follow(NOODLES, t, meanings(NOODLES, y)).talk; const a = follow(NOODLES, t, ['bye']); expect(a.say[0][2]).toBe('50 baht'); expect(a.talk.over).toBe(false); });
  it('does not take ไม่เผ็ด for hot', () => { expect(meanings(NOODLES, 'ไม่เผ็ดครับ')).toEqual(['not-spicy']); expect(meanings(PADTHAI, 'ขอผัดไทย ใส่กุ้ง เผ็ดมากครับ')).toEqual(['pad-thai', 'prawns', 'very-spicy']); });
  it('only asks about noodles when it is noodles', () => { const a = follow(NOODLES, begin(), meanings(NOODLES, 'ขอน้ำเปล่าครับ')); expect(a.say.map((l) => l[2])).toEqual(['Anything else?']); });
  it('gets to the end in every shop, whatever you say and in whatever order', () => {
    let z = 11; const r = () => (z = (z * 16807) % 2147483647) / 2147483647; for (const s of SHOPS) for (let n = 0; n < 2500; n++) { let t = begin(), a: Answer | null = null, k = 0, gave = 0; while (!t.over && k++ < 600) { const any = [...Object.keys(s.words), 'hello', 'looking', 'yes', 'no', 'all', 'price', 'cash', 'thanks', 'again', 'lost']; const say = r() < 0.12 ? null : r() < 0.35 ? [any[Math.floor(r() * any.length)]] : a?.can.length ? [a.can[Math.floor(r() * a.can.length)]] : ['hello']; a = follow(s, t, say); t = a.talk; if (a.gives) gave++; if (!t.over) expect(a.can.length, `${s.id}: nothing left to say at ${t.about}`).toBeGreaterThan(0); if (t.paid) expect(t.order[s.slots[0].id]).toBeTruthy(); } expect(gave).toBeLessThanOrEqual(s.id === 'bar' ? 2 : 1); expect(t.over, `${s.id} never ends: ${JSON.stringify(t)}`).toBe(true); }
  });
});
