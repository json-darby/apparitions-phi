// One whole exchange across a counter, from สวัสดี to ขอบคุณ, in any order you like. You can say everything in one breath or
// one word at a time: what you have said already is never asked again, your order is said back to you, and you can change it.
// Nothing here listens or speaks. It is given what was understood, as small meanings, and answers with the next thing they say.
// {k} is ครับ or ค่ะ, {q} is ครับ or คะ.
export type Line = readonly [thai: string, roman: string, en: string];
/** something they need to know before they can make it */
export interface Slot { id: string; ask: Line; /** what you can answer: the meanings that fill it */ is: readonly string[]; /** needed for this order? Left out: always */ when?: (o: Order) => boolean; /** asked once the order itself is settled */ late?: boolean; /** what a plain yes means here: หวานปกติไหม, ใช่ */ yes?: string; /** answers that don't settle it: they do something about it and ask again */ back?: readonly string[] }
/** `now`: they ask as they start. Otherwise once you have thanked them for it, and only if `when` says so */
export interface During { ask: Line; is: readonly string[]; again: readonly string[]; /** what they ask after that round, and what answers it; left out: they bring you another, once */ then?: { ask: Line; is: readonly string[] }; now?: boolean; when?: (o: Order) => boolean }
export type Order = Readonly<Record<string, string>>;
export interface Shop {
  id: string; slots: readonly Slot[]; /** the slots that are said back to you; the others are only asked */ said: readonly string[]; /** your order, said back. Left out where they don't: they just start cooking */ check?: (o: Order) => Line; /** you eat first and pay when you go */ after?: boolean; price?: (o: Order) => Line;
  /** what a meaning also tells them: an iced latte is a latte, and cold */ means?: Readonly<Record<string, Order>>; /** may this go with that? If not, the newer one wins and the other is asked again */ fits?: (o: Order) => string | null;
  /** what they say as they give it to you, or start; left out: just a moment, it's ready */ serve?: (o: Order) => readonly Line[]; /** nothing else to sell you: they don't ask */ single?: boolean;
  /** what you can ask them at any time, and what they say */ answers?: Readonly<Record<string, Line>>; /** what they say when you answer this */ notes?: Readonly<Record<string, Line>>;
  /** said after hello, when you come in */ greet?: Line; /** only hello: nobody is asked in */ plain?: boolean; /** nothing to pay */ free?: boolean; /** their goodbye. null: they only smile */ bye?: Line | null; /** how they take it when you ask for less: no the first time, and then the price comes down */ haggle?: Line;
  /** once you have it: they come back to you. `again` brings another round of it, anything else in `is` settles it */ during?: During;
  /** how each meaning can be said, longest first when they are looked for */ words: Readonly<Record<string, readonly string[]>>;
}
/** said across any counter */
export const COMMON: Readonly<Record<string, readonly string[]>> = {
  hello: ['สวัสดี'], looking: ['ดูเฉยๆ'], yes: ['ใช่', 'โอเค'], no: ['ไม่ใช่', 'ไม่เอา'], all: ['แค่นี้', 'พอแล้ว'], price: ['เท่าไหร่', 'เช็กบิล'], cash: ['เงินสด'], scan: ['สแกนจ่าย', 'สแกน'], here: ['นี่'],
  thanks: ['ขอบคุณ'], cheers: ['ชนแก้ว'], bye: ['แล้วเจอกันใหม่', 'ลาก่อน'], again: ['พูดอีกทีได้ไหม', 'พูดอีกที', 'อีกที'], slow: ['พูดช้าๆ', 'ช้าๆ'], lost: ['ไม่เข้าใจ'],
};
export const LINES = {
  hi: ['สวัสดี{k}', 'sà-wàt-dii {k}', 'Hello'], okay: ['โอเค{k}', 'oo-kee {k}', 'Okay'],
  hello: ['สวัสดี{k} เชิญ{k}', 'sà-wàt-dii {k}, chəən {k}', 'Hello, come in'], what: ['เอาอะไรดี{q}', 'ao à-rai dii {q}', 'What would you like?'], look: ['ดูก่อนได้{k}', 'duu gɔ̀ɔn dâai {k}', 'Have a look first, no rush'],
  more: ['เอาอะไรเพิ่มไหม{q}', 'ao à-rai pə̂əm mǎi {q}', 'Anything else?'], pay: ['เงินสดหรือสแกน{q}', 'ngən-sòt rʉ̌ʉ sà-gɛɛn {q}', 'Cash, or scan to pay?'], wait: ['รอสักครู่นะ{q}', 'rɔɔ sàk-krûu ná {q}', 'Just a moment'], ready: ['ได้แล้ว{k}', 'dâai lɛ́ɛo {k}', 'It’s ready'],
  bye: ['ขอบคุณ{k} แล้วเจอกันใหม่นะ{q}', 'kɔ̀ɔp-kun {k}, lɛ́ɛo jəə-gan-mài ná {q}', 'Thank you, see you again'], sorry: ['ขอโทษ{k} เอาอะไรนะ{q}', 'kɔ̌ɔ-tôot {k}, ao à-rai ná {q}', 'Sorry, what did you want?'],
} as const satisfies Record<string, Line>;

/** where the two of you have got to. Kept as it is, so a talk can be left and picked up */
export interface Talk { order: Order; greeted: boolean; checked: boolean; all: boolean; priced: boolean; paid: boolean; given: boolean; over: boolean; /** misses in a row: after two, the choices are shown */ missed: number; quiet: number; /** what was asked last, to say it again */ last: Line[]; /** what an answer now would be about */ about: string; /** how often they have come back to you, and whether that is settled */ round: number; settled: boolean }
export const begin = (): Talk => ({ order: {}, greeted: false, checked: false, all: false, priced: false, paid: false, given: false, over: false, missed: 0, quiet: 0, last: [], about: '', round: 0, settled: false });
export interface Answer { talk: Talk; say: Line[]; /** say it slower, with the English shown */ slow?: boolean; /** show what can be said now */ show: boolean; /** meanings that would answer it */ can: string[]; /** something is put in your hand */ gives?: boolean }

const need = (s: Shop, o: Order, late = false) => s.slots.find((q) => !!q.late === late && !o[q.id] && (q.when?.(o) ?? true));
/** the next thing they would ask, and what would answer it */
function next(s: Shop, t: Talk): { about: string; ask: Line[]; can: string[] } {
  const q = need(s, t.order), late = need(s, t.order, true), first = s.slots[0];
  if (q) return { about: q.id, ask: [q.ask], can: [...q.is, ...(q.back ?? [])] };
  if (!t.checked && s.check) return { about: 'check', ask: [s.check(t.order)], can: ['yes', 'no', ...first.is] };
  if (!t.all && !s.single) return { about: 'more', ask: [LINES.more], can: ['all'] };
  if (late) return { about: late.id, ask: [late.ask], can: [...late.is] };
  if (s.after && t.about === 'during') { const d = s.during!, q = t.round > 1 && d.then ? d.then : d; return { about: 'during', ask: [q.ask], can: [...q.is] }; }
  if (s.after && !t.priced) return { about: 'eating', ask: [], can: s.during && !s.during.now && !t.settled && (s.during.when?.(t.order) ?? true) ? ['thanks', 'cheers', 'price'] : ['price', 'thanks'] }; // it is up to you to ask what it comes to
  if (!t.priced) return { about: 'price', ask: [s.price!(t.order), LINES.pay], can: ['price', 'cash', 'scan', 'here'] };
  if (!t.paid) return { about: 'pay', ask: [LINES.pay], can: ['cash', 'scan', 'here', ...(s.haggle && t.order.cut !== 'twice' ? ['cheaper'] : [])] };
  return { about: 'thanks', ask: [], can: ['thanks', 'bye'] };
}

/** what they say to that. `null` is silence; an empty list is something they didn't catch */
export function follow(s: Shop, before: Talk, said: readonly string[] | null): Answer {
  const asked = s.slots.find((q) => q.id === before.about), heard = (said ?? []).map((m) => (m === 'yes' && asked?.yes && !said!.some((x) => asked.is.includes(x)) ? asked.yes : m));
  const has = (m: string) => heard.includes(m), t: Talk = { ...before, order: { ...before.order } }, say: Line[] = [], slotOf = (m: string) => s.slots.find((q) => q.is.includes(m)), done = (o: Partial<Answer> = {}): Answer => { const n = next(s, t); return { talk: t, say, show: t.missed >= 2, can: t.over ? [] : n.can, ...o }; };
  if (t.over) return done();
  // you said nothing: they wait, ask once more, and then leave you your time
  if (!said) { t.quiet++; if (t.quiet === 1 && t.last.length) say.push(...t.last); return done({ show: t.quiet > 1 }); } t.quiet = 0;
  if ((has('again') || has('slow') || has('lost')) && t.last.length) { say.push(...t.last); return done({ slow: true, show: true }); }
  // once it is paid for the order is what it is, but here or to take away can still be answered; once it is in front of you, nothing changes
  const settled = t.paid || t.given, filled = t.given ? [] : heard.filter((m) => (t.paid ? slotOf(m)?.late : slotOf(m) || s.means?.[m])), known = filled.length || settled || ['hello', 'looking', 'yes', 'no', 'all', 'price', 'cash', 'scan', 'here', 'thanks', 'bye'].some(has) || (has('cheers') && t.given) || heard.some((m) => s.answers?.[m] || (m === 'cheaper' && s.haggle) || s.slots.some((x) => x.back?.includes(m)) || (t.about === 'during' && s.during!.is.includes(m)) || (t.about === 'during' && s.during!.then?.is.includes(m)));
  if (!known) { t.missed++; say.push(LINES.sorry); t.last = [LINES.sorry]; return done(); } t.missed = 0;
  const hi = !t.greeted; t.greeted = true; if (hi && has('hello')) say.push(s.plain ? LINES.hi : LINES.hello); if (hi && s.greet) say.push(s.greet);
  // goodbye before anything is ordered, or once it is in your hand
  if (t.given && t.paid && (has('thanks') || has('bye'))) { t.over = true; if (s.bye !== null) say.push(s.bye ?? LINES.bye); return done(); }
  if (!Object.keys(t.order).length && !filled.length && (has('bye') || (has('thanks') && !hi))) { t.over = true; say.push(LINES.bye); return done(); }
  for (const m of heard) { const l = s.answers?.[m] ?? (t.given ? undefined : s.notes?.[m]); if (l) say.push(l); }
  if (has('looking') && !filled.length) { say.push(LINES.look); t.last = [s.slots[0].ask]; t.about = 'what'; return done(); }
  // what you want. Anything that changes what they said back to you has to be said back again
  const was = JSON.stringify(s.said.map((id) => t.order[id])), no = has('no');
  if (no && before.about === 'check' && !filled.length) { t.order = {}; t.checked = false; say.push(s.slots[0].ask); t.last = [s.slots[0].ask]; t.about = s.slots[0].id; return done(); }
  for (const m of filled) { const more = s.means?.[m] ?? { [slotOf(m)!.id]: m }; Object.assign(t.order, more); const odd = s.fits?.(t.order); if (odd) { const o = { ...t.order }; delete (o as Record<string, string>)[odd]; t.order = o; } }
  if (JSON.stringify(s.said.map((id) => t.order[id])) !== was) t.checked = false; else if (before.about === 'check' && (has('yes') || has('all')) && !no) t.checked = true;
  if (t.checked && (has('all') || (before.about === 'more' && no))) t.all = true; if (has('all') && Object.keys(t.order).length) t.all = true;
  if (!s.check && !need(s, t.order)) t.checked = true; if (s.single && t.checked && !need(s, t.order)) t.all = true;
  const priceable = t.checked && !need(s, t.order);
  // nowhere to pay: they do it, or give it to you, and that is that
  if (s.free && priceable && t.all && !t.given) { t.given = t.priced = t.paid = true; say.push(...(s.serve?.(t.order) ?? [LINES.ready])); t.last = say.slice(-1); t.about = 'thanks'; return done({ gives: true }); }
  if (s.free && !priceable && (has('price') || has('cash') || has('scan'))) { const n = next(s, t); say.push(...n.ask); t.last = n.ask; t.about = n.about; return done(); }
  if (s.haggle && has('cheaper') && priceable && t.all && !t.paid) { t.priced = true; t.about = 'pay'; const cut = t.order.cut ? 'twice' : 'once'; t.order = { ...t.order, cut }; say.push(...(cut === 'once' ? [s.haggle] : [s.price!(t.order)]), LINES.pay); t.last = [LINES.pay]; return done(); }
  // a bowl comes before the bill, and nobody leaves without paying: they tell you, and nicely
  if (s.after && priceable && t.all && !need(s, t.order, true) && !t.given) { t.given = true; say.push(...(s.serve?.(t.order) ?? [LINES.wait, LINES.ready])); t.last = say.slice(-1); t.about = 'eating'; if (s.during?.now) { t.about = 'during'; t.round = 1; say.push(s.during.ask); t.last = [s.during.ask]; } return done({ gives: true }); }
  // they come back to you: another one, or whether it hurts
  if (s.during && t.given && !t.paid) {
    const d = s.during, q = t.round > 1 && d.then ? d.then : d;
    if (t.about === 'during' && d.again.some(has)) { t.round++; if (d.then) { say.push(d.then.ask); t.last = [d.then.ask]; return done(); } t.settled = true; t.about = 'eating'; t.order = { ...t.order, twice: 'yes' }; say.push(...(s.serve?.(t.order) ?? [LINES.wait, LINES.ready])); t.last = say.slice(-1); return done({ gives: true }); }
    if (t.about === 'during' && q.is.some(has)) { t.settled = true; t.about = 'eating'; if (!has('price')) say.push(LINES.okay); }
    else if (t.about === 'eating' && !d.now && !t.settled && (d.when?.(t.order) ?? true) && !has('price') && (has('thanks') || has('cheers'))) { t.about = 'during'; t.round = 1; say.push(d.ask); t.last = [d.ask]; return done(); }
  }
  if (s.after && t.given && !t.paid) { if (has('price') || has('bye')) { t.priced = true; say.push(s.price!(t.order), LINES.pay); t.last = [LINES.pay]; t.about = 'pay'; } else if (t.priced && (has('cash') || has('scan') || has('here'))) { t.paid = t.over = true; say.push(LINES.bye); } return done(); }
  if (has('price') && !s.free) { if (priceable) { say.push(s.price!(t.order)); t.priced = true; } } if (priceable && (has('cash') || has('scan') || has('here')) && (t.priced || before.about === 'price')) { t.priced = true; t.paid = true; }
  // paid, and nothing left to ask: they make it and hand it over
  const n = next(s, t); if (n.about === 'thanks') { if (!t.given) { t.given = true; say.push(...(s.serve?.(t.order) ?? [LINES.wait, LINES.ready])); t.last = say.slice(-1); t.about = 'thanks'; return done({ gives: true }); } if (!say.length) say.push(LINES.ready); return done(); }
  const ask = n.about === 'price' && t.priced ? [LINES.pay] : n.ask; say.push(...ask); if (n.about === 'price') t.priced = true; t.last = ask; t.about = n.about; return done();
}

/** which meanings are in a sentence, in the order they were said. The longest way of saying something wins, so ไม่ใช่ is never heard as ใช่ */
export function meanings(s: Shop, thai: string): string[] {
  const all = [...Object.entries(s.words), ...Object.entries(COMMON)].flatMap(([m, w]) => w.map((x) => [m, x] as const)).sort((a, b) => b[1].length - a[1].length), at: [number, string][] = []; let left = thai;
  for (const [m, w] of all) for (let i = left.indexOf(w); i >= 0; i = left.indexOf(w)) { at.push([i, m]); left = left.slice(0, i) + ' '.repeat(w.length) + left.slice(i + w.length); }
  return at.sort((a, b) => a[0] - b[0]).map((q) => q[1]);
}
/** a line the way a man or a woman says it */
export const by = ([thai, roman, en]: Line, sex: 'm' | 'f') => { const f = (x: string, k: string, q: string) => x.replace(/\{k\}/g, k).replace(/\{q\}/g, q); return sex === 'm' ? { thai: f(thai, 'ครับ', 'ครับ'), roman: f(roman, 'kráp', 'kráp'), en } : { thai: f(thai, 'ค่ะ', 'คะ'), roman: f(roman, 'kâ', 'ká'), en }; };

/** the coffee shop: nine drinks, hot or iced, your way */
const NAME: Record<string, [string, string, string]> = { latte: ['ลาเต้', 'laa-dtêe', 'latte'], 'flat-white': ['แฟลตไวท์', 'flɛ̂ɛt-wai', 'flat white'], cappuccino: ['คาปูชิโน่', 'kaa-bpuu-chí-nôo', 'cappuccino'], mocha: ['มอคค่า', 'mɔ̂ɔk-kâa', 'mocha'], espresso: ['เอสเพรสโซ่', 'èet-prêet-sôo', 'espresso'], americano: ['อเมริกาโน่', 'à-mee-rí-gaa-nôo', 'americano'], coffee: ['กาแฟ', 'gaa-fɛɛ', 'coffee'], 'thai-tea': ['ชาไทย', 'chaa-tai', 'Thai tea'] };
/** how each one is served here: some only one way */
const ONLY: Record<string, 'hot' | 'cold' | undefined> = { 'flat-white': 'hot', cappuccino: 'hot', mocha: 'hot', espresso: 'hot', americano: 'cold', coffee: 'cold', 'thai-tea': 'cold' };
export const COFFEE: Shop = {
  id: 'coffee', said: ['drink', 'temp'],
  slots: [
    { id: 'drink', ask: LINES.what, is: Object.keys(NAME) },
    { id: 'temp', ask: ['ร้อนหรือเย็น{q}', 'rɔ́ɔn rʉ̌ʉ yen {q}', 'Hot or iced?'], is: ['hot', 'cold'], when: (o) => !ONLY[o.drink] },
    { id: 'taste', ask: ['หวานปกติไหม{q}', 'wǎan bpà-gà-dtì mǎi {q}', 'Normal sweetness?'], is: ['normal', 'less-sweet', 'no-sugar', 'not-strong'], yes: 'normal', when: (o) => o.drink !== 'espresso' },
    { id: 'place', ask: ['กินที่นี่หรือกลับบ้าน{q}', 'gin tîi-nîi rʉ̌ʉ glàp-bâan {q}', 'Here or to take away?'], is: ['eat-here', 'take-away'], late: true },
  ],
  fits: (o) => (o.temp && ONLY[o.drink] && ONLY[o.drink] !== o.temp ? 'temp' : null),
  check: (o) => { const [t, r, e] = NAME[o.drink], temp = ONLY[o.drink] ?? o.temp; return o.drink === 'espresso' ? [`${t}นะ{q}`, `${r} ná {q}`, `An ${e}, right?`] : temp === 'hot' ? [`${t}ร้อนนะ{q}`, `${r} rɔ́ɔn ná {q}`, `A hot ${e}, right?`] : [`${t}เย็นนะ{q}`, `${r} yen ná {q}`, `An iced ${e}, right?`]; },
  price: () => ['เจ็ดสิบบาท{k}', 'jèt-sìp bàat {k}', '70 baht'],
  words: { ...Object.fromEntries(Object.entries(NAME).map(([id, [t]]) => [id, [t]])), hot: ['ร้อน'], cold: ['เย็น'], normal: ['หวานปกติ', 'ปกติ'], 'less-sweet': ['หวานน้อย'], 'no-sugar': ['ไม่ใส่น้ำตาล'], 'not-strong': ['ไม่เข้มมาก'], 'eat-here': ['กินที่นี่'], 'take-away': ['กลับบ้าน'] },
};

const SPICE: Slot = { id: 'spicy', ask: ['เอาเผ็ดไหม{q}', 'ao pèt mǎi {q}', 'Do you want it spicy?'], is: ['little-spicy', 'not-spicy', 'very-spicy'] }, SPICY = { 'little-spicy': ['เผ็ดนิดหน่อย'], 'not-spicy': ['ไม่เผ็ด', 'ไม่เอาเผ็ด'], 'very-spicy': ['เผ็ดมาก'] };
const bowl = (o: Order) => o.food === 'noodles';
/** the noodle shop: thin or wide, pork or chicken, how hot. You pay when you go */
export const NOODLES: Shop = {
  id: 'noodles', after: true, said: ['food', 'noodle', 'meat'],
  slots: [
    { id: 'food', ask: LINES.what, is: ['noodles', 'water'] },
    { id: 'noodle', ask: ['เส้นเล็กหรือเส้นใหญ่{q}', 'sên lék rʉ̌ʉ sên yài {q}', 'Thin or wide noodles?'], is: ['thin', 'wide'], when: bowl },
    { id: 'meat', ask: ['ใส่หมูหรือไก่{q}', 'sài mǔu rʉ̌ʉ gài {q}', 'With pork or chicken?'], is: ['pork', 'chicken'], when: bowl }, { ...SPICE, when: bowl },
  ],
  means: { thin: { food: 'noodles', noodle: 'thin' }, wide: { food: 'noodles', noodle: 'wide' } },
  price: () => ['ห้าสิบบาท{k}', 'hâa-sìp bàat {k}', '50 baht'],
  words: { noodles: ['ก๋วยเตี๋ยว'], water: ['น้ำเปล่า'], thin: ['เส้นเล็ก'], wide: ['เส้นใหญ่'], pork: ['หมู'], chicken: ['ไก่'], ...SPICY },
};
/** the pad thai stall: prawns or chicken, how hot, here or in a bag */
export const PADTHAI: Shop = {
  id: 'padthai', said: ['food', 'meat'],
  slots: [{ id: 'food', ask: LINES.what, is: ['pad-thai'] }, { id: 'meat', ask: ['ใส่กุ้งหรือไก่{q}', 'sài gûng rʉ̌ʉ gài {q}', 'With prawns or chicken?'], is: ['prawns', 'chicken'] }, SPICE, { ...COFFEE.slots.find((q) => q.id === 'place')! }],
  means: { prawns: { food: 'pad-thai', meat: 'prawns' } },
  price: () => ['หกสิบบาท{k}', 'hòk-sìp bàat {k}', '60 baht'],
  words: { 'pad-thai': ['ผัดไทย'], prawns: ['กุ้ง'], chicken: ['ไก่'], ...SPICY, 'eat-here': ['กินที่นี่'], 'take-away': ['กลับบ้าน'] },
};
const PRICE: Record<number, Line> = { 120: ['หนึ่งร้อยยี่สิบบาท{k}', 'nʉ̀ng rɔ́ɔi yîi-sìp bàat {k}', '120 baht'], 2500: ['สองพันห้าร้อยบาท{k}', 'sɔ̌ɔng pan hâa rɔ́ɔi bàat {k}', '2,500 baht'], 3000: ['สามพันบาท{k}', 'sǎam pan bàat {k}', '3,000 baht'], 40: ['สี่สิบบาท{k}', 'sìi-sìp bàat {k}', '40 baht'], 80: ['แปดสิบบาท{k}', 'bpɛ̀ɛt-sìp bàat {k}', '80 baht'], 100: ['หนึ่งร้อยบาท{k}', 'nʉ̀ng rɔ́ɔi bàat {k}', '100 baht'], 150: ['หนึ่งร้อยห้าสิบบาท{k}', 'nʉ̀ng rɔ́ɔi hâa-sìp bàat {k}', '150 baht'], 200: ['สองร้อยบาท{k}', 'sɔ̌ɔng rɔ́ɔi bàat {k}', '200 baht'], 300: ['สามร้อยบาท{k}', 'sǎam rɔ́ɔi bàat {k}', '300 baht'], 600: ['หกร้อยบาท{k}', 'hòk rɔ́ɔi bàat {k}', '600 baht'] };
/** the 24-hour shop: find it, a bag or not, pay */
export const STORE: Shop = {
  id: 'store', said: ['what'],
  slots: [{ id: 'what', ask: LINES.what, is: ['water', 'beer'] }, { id: 'bag', ask: ['รับถุงไหม{q}', 'ráp tǔng mǎi {q}', 'Would you like a bag?'], is: ['bag', 'no-bag'], late: true }],
  answers: { 'where-water': ['อยู่ตรงนั้น{k}', 'yùu dtrong-nán {k}', 'It’s over there'] }, price: (o) => PRICE[o.what === 'beer' ? 100 : 40],
  words: { water: ['ขอน้ำเปล่า', 'น้ำเปล่า'], beer: ['เบียร์'], bag: ['เอาถุง'], 'no-bag': ['ไม่เอาถุง'], 'where-water': ['น้ำเปล่าอยู่ที่ไหน'] },
};
/** the fruit shop: ask if it is sweet, then buy a kilo or two */
export const FRUIT: Shop = {
  id: 'fruit', said: ['fruit', 'kilos'],
  slots: [{ id: 'fruit', ask: LINES.what, is: ['mango', 'watermelon'] }, { id: 'kilos', ask: ['เอากี่กิโล{q}', 'ao gìi gì-loo {q}', 'How many kilos?'], is: ['one-kilo', 'two-kilos'] }],
  answers: { 'is-it-sweet': ['หวานมาก{k}', 'wǎan mâak {k}', 'Very sweet'] }, price: (o) => PRICE[o.kilos === 'two-kilos' ? 80 : 40],
  words: { mango: ['มะม่วง'], watermelon: ['แตงโม'], 'one-kilo': ['หนึ่งกิโล'], 'two-kilos': ['สองกิโล'], 'is-it-sweet': ['หวานไหม'] },
};
/** a bar: a beer or a water, and one more if you like. You pay when you go */
export const BAR: Shop = {
  id: 'bar', after: true, single: true, said: ['drink', 'size'],
  slots: [{ id: 'drink', ask: ['ดื่มอะไรดี{q}', 'dʉ̀ʉm à-rai dii {q}', 'What will you drink?'], is: ['beer', 'water'] }, { id: 'size', ask: ['ขวดเล็กหรือขวดใหญ่{q}', 'kùat lék rʉ̌ʉ kùat yài {q}', 'Small bottle or large?'], is: ['small', 'large'], when: (o) => o.drink === 'beer' }],
  means: { small: { drink: 'beer', size: 'small' }, large: { drink: 'beer', size: 'large' } },
  serve: () => [LINES.ready], during: { ask: ['เอาอีกขวดไหม{q}', 'ao ìik kùat mǎi {q}', 'Another bottle?'], is: ['another', 'all'], again: ['another'], when: (o) => o.drink === 'beer' },
  price: (o) => PRICE[o.drink === 'water' ? 40 : (o.size === 'large' ? 150 : 100) * (o.twice ? 2 : 1)],
  words: { beer: ['เบียร์'], water: ['น้ำเปล่า'], small: ['ขวดเล็ก'], large: ['ขวดใหญ่'], another: ['อีกขวด'] },
};
/** a massage: which, how long, and tell them if it hurts. You pay after */
export const MASSAGE: Shop = {
  id: 'massage', after: true, single: true, said: ['kind', 'hours'],
  slots: [{ id: 'kind', ask: ['นวดอะไรดี{q}', 'nûat à-rai dii {q}', 'Which massage would you like?'], is: ['thai', 'foot'] }, { id: 'hours', ask: ['นวดกี่ชั่วโมง{q}', 'nûat gìi chûa-moong {q}', 'How many hours?'], is: ['one-hour', 'two-hours'] }],
  serve: (o) => (o.kind === 'foot' ? [['ล้างเท้าก่อนนะ{q}', 'láang táao gɔ̀ɔn ná {q}', 'Let’s wash your feet first']] : [LINES.wait]),
  during: { ask: ['เจ็บไหม{q}', 'jèp mǎi {q}', 'Does it hurt?'], is: ['no-pain', 'little-pain', 'softer', 'harder'], again: ['little-pain', 'softer', 'harder'], then: { ask: ['แบบนี้ดีไหม{q}', 'bɛ̀ɛp níi dii mǎi {q}', 'Is this better?'], is: ['just-right', 'softer', 'harder'] }, now: true },
  price: (o) => PRICE[o.hours === 'two-hours' ? 600 : 300],
  words: { thai: ['นวดไทย'], foot: ['นวดเท้า'], 'one-hour': ['หนึ่งชั่วโมง'], 'two-hours': ['สองชั่วโมง'], 'no-pain': ['ไม่เจ็บ'], 'little-pain': ['เจ็บนิดหน่อย'], softer: ['เบาหน่อย'], harder: ['แรงอีกหน่อย', 'แรงหน่อย'], 'just-right': ['กำลังดี'] },
};
/** the pharmacy: what is wrong, whether you are allergic, and how to take it */
export const PHARMACY: Shop = {
  id: 'pharmacy', single: true, said: ['wrong'],
  slots: [
    { id: 'wrong', ask: ['เป็นอะไรมา{q}', 'bpen à-rai maa {q}', 'What’s wrong?'], is: ['headache', 'stomach-ache', 'sore-throat'] },
    { id: 'allergy', ask: ['แพ้ยาไหม{q}', 'pɛ́ɛ yaa mǎi {q}', 'Are you allergic to any medicine?'], is: ['not-allergic', 'allergic'] },
    { id: 'which', ask: ['แพ้ยาอะไร{q}', 'pɛ́ɛ yaa à-rai {q}', 'Which medicine are you allergic to?'], is: ['penicillin'], when: (o) => o.allergy === 'allergic' },
  ],
  means: { penicillin: { allergy: 'allergic', which: 'penicillin' } }, fits: (o) => (o.allergy === 'not-allergic' && o.which ? 'which' : null),
  serve: (o) => [o.which ? ['งั้นเอาตัวนี้นะ{q}', 'ngán ao dtua níi ná {q}', 'Take this one, then'] : LINES.ready, ['กินหลังอาหารนะ{q}', 'gin lǎng aa-hǎan ná {q}', 'Take it after food']], answers: { 'how-often': ['วันละสามครั้ง{k}', 'wan lá sǎam kráng {k}', 'Three times a day'] },
  price: () => PRICE[40],
  words: { headache: ['ปวดหัว'], 'stomach-ache': ['ปวดท้อง'], 'sore-throat': ['เจ็บคอ'], 'not-allergic': ['ไม่แพ้'], allergic: ['แพ้'], penicillin: ['แพ้ยาเพนิซิลลิน', 'เพนิซิลลิน'], 'how-often': ['กินวันละกี่ครั้ง', 'วันละกี่ครั้ง'] },
};
/** a restaurant: a table, dinner, and the bill when you ask for it */
export const RESTAURANT: Shop = {
  id: 'restaurant', after: true, said: ['dish'],
  slots: [
    { id: 'people', ask: ['กี่คน{q}', 'gìi kon {q}', 'How many people?'], is: ['one-person', 'two-people'] }, { id: 'dish', ask: LINES.what, is: ['fried-rice', 'tom-yam'] },
    { id: 'spicy', ask: ['กินเผ็ดได้ไหม{q}', 'gin pèt dâai mǎi {q}', 'Can you eat spicy food?'], is: ['can-eat', 'not-really'], when: (o) => o.dish === 'tom-yam' },
  ],
  notes: { 'not-really': ['ไม่เผ็ดนะ{q}', 'mâi-pèt ná {q}', 'Not spicy, right?'] }, price: (o) => PRICE[o.dish === 'tom-yam' ? 120 : 80],
  words: { 'one-person': ['คนเดียว'], 'two-people': ['สองคน'], 'fried-rice': ['ข้าวผัด'], 'tom-yam': ['ต้มยำกุ้ง', 'ต้มยำ'], 'can-eat': ['กินได้'], 'not-really': ['ไม่ค่อยได้'] },
};
/** the tailor: a suit, a colour, a measure, and a bit of haggling */
export const TAILOR: Shop = {
  id: 'tailor', single: true, said: ['what', 'colour'],
  slots: [
    { id: 'what', ask: ['ตัดอะไรดี{q}', 'dtàt à-rai dii {q}', 'What would you like made?'], is: ['suit'] }, { id: 'colour', ask: ['เอาสูทสีอะไร{q}', 'ao sùut sǐi à-rai {q}', 'What colour suit?'], is: ['black', 'blue'] },
    { id: 'measure', ask: ['ขอวัดตัวหน่อย{k}', 'kɔ̌ɔ wát dtua nɔ̀ɔi {k}', 'Let me measure you'], is: ['sure'], yes: 'sure' },
  ],
  haggle: ['ลดไม่ได้{k}', 'lót mâi dâai {k}', 'I can’t go lower'], price: (o) => PRICE[o.cut === 'twice' ? 2500 : 3000], serve: () => [['เสร็จพรุ่งนี้{k}', 'sèt prûng-níi {k}', 'It’ll be ready tomorrow']],
  words: { suit: ['ตัดสูท'], black: ['สีดำ'], blue: ['สีน้ำเงิน'], sure: ['ได้'], cheaper: ['ลดได้ไหม'] },
};
/** a scooter for a day or three */
export const BIKES: Shop = {
  id: 'bikes', single: true, said: ['which', 'days'],
  slots: [
    { id: 'which', ask: ['เอาคันไหนดี{q}', 'ao kan nǎi dii {q}', 'Which one would you like?'], is: ['this-one'] }, { id: 'days', ask: ['เช่ากี่วัน{q}', 'châo gìi wan {q}', 'For how many days?'], is: ['one-day', 'three-days'] },
    { id: 'licence', ask: ['ขอดูใบขับขี่หน่อย{k}', 'kɔ̌ɔ duu bai-kàp-kìi nɔ̀ɔi {k}', 'Can I see your licence?'], is: ['here'] },
  ],
  answers: { 'per-day': ['วันละสองร้อยบาท{k}', 'wan lá sɔ̌ɔng rɔ́ɔi bàat {k}', '200 baht a day'] }, price: (o) => PRICE[o.days === 'three-days' ? 600 : 200], serve: () => [['ขี่ดีๆ นะ{q}', 'kìi dii-dii ná {q}', 'Ride safely']],
  words: { 'this-one': ['เอาคันนี้', 'คันนี้'], 'one-day': ['วันเดียว'], 'three-days': ['สามวัน'], 'per-day': ['วันละเท่าไหร่'] },
};
/** checking in */
export const HOTEL: Shop = {
  id: 'hotel', single: true, free: true, said: ['booked', 'nights'],
  slots: [
    { id: 'booked', ask: ['จองห้องไว้ไหม{q}', 'jɔɔng hɔ̂ɔng wái mǎi {q}', 'Have you booked a room?'], is: ['booked', 'not-booked'] }, { id: 'nights', ask: ['กี่คืน{q}', 'gìi kʉʉn {q}', 'How many nights?'], is: ['one-night', 'two-nights'] },
    { id: 'passport', ask: ['ขอดูพาสปอร์ตหน่อย{k}', 'kɔ̌ɔ duu pâat-bpɔ̀ɔt nɔ̀ɔi {k}', 'Can I see your passport?'], is: ['here'] },
  ],
  notes: { 'not-booked': ['มีห้องว่าง{k} คืนละแปดร้อยบาท{k}', 'mii hɔ̂ɔng wâang {k}, kʉʉn lá bpɛ̀ɛt rɔ́ɔi bàat {k}', 'We have a room, 800 baht a night'] }, answers: { breakfast: ['เจ็ดโมงเช้า{k}', 'jèt moong-cháao {k}', 'Seven in the morning'] },
  serve: () => [['นี่กุญแจ{k}', 'nîi gun-jɛɛ {k}', 'Here’s your key']],
  words: { booked: ['จองแล้ว'], 'not-booked': ['ยังไม่ได้จอง'], 'one-night': ['คืนเดียว'], 'two-nights': ['สองคืน'], breakfast: ['อาหารเช้ากี่โมง'] },
};
/** something to wear: try it on, and another size if it doesn't fit */
export const CLOTHES: Shop = {
  id: 'clothes', single: true, said: ['fit'], greet: ['วันนี้ลดราคา{k}', 'wan-níi lót-raa-kaa {k}', 'It’s on sale today'],
  slots: [{ id: 'try', ask: ['ลองได้นะ{q}', 'lɔɔng dâai ná {q}', 'You can try it on'], is: ['try-on'] }, { id: 'fit', ask: ['พอดีไหม{q}', 'pɔɔ-dii mǎi {q}', 'Does it fit?'], is: ['fits'], back: ['too-big', 'too-small'], yes: 'fits' }],
  notes: { 'too-big': ['มีอีกขนาด{k}', 'mii ìik kà-nàat {k}', 'We have another size'], 'too-small': ['มีอีกขนาด{k}', 'mii ìik kà-nàat {k}', 'We have another size'] }, price: () => PRICE[300],
  words: { 'try-on': ['ลองได้ไหม'], fits: ['พอดี'], 'too-big': ['ใหญ่ไป'], 'too-small': ['เล็กไป'] },
};
/** the hospital's front desk */
export const HOSPITAL: Shop = {
  id: 'hospital', plain: true, single: true, free: true, bye: null, said: ['where', 'since'],
  slots: [{ id: 'where', ask: ['เจ็บตรงไหน{q}', 'jèp dtrong-nǎi {q}', 'Where does it hurt?'], is: ['hurts-here', 'headache', 'stomach-ache'] }, { id: 'since', ask: ['เจ็บตั้งแต่เมื่อไหร่{q}', 'jèp dtâng-dtɛ̀ɛ mʉ̂a-rài {q}', 'How long has it hurt?'], is: ['since-yesterday', 'since-today'] }],
  serve: () => [['นั่งรอตรงนี้นะ{q}', 'nâng rɔɔ dtrong-níi ná {q}', 'Please wait here']], answers: { 'long-wait': ['ไม่นาน{k}', 'mâi naan {k}', 'Not long'] },
  words: { 'hurts-here': ['เจ็บตรงนี้'], headache: ['ปวดหัว'], 'stomach-ache': ['ปวดท้อง'], 'since-yesterday': ['ตั้งแต่เมื่อวาน'], 'since-today': ['ตั้งแต่วันนี้'], 'long-wait': ['รอนานไหม'] },
};
/** offices, at night */
export const OFFICES: Shop = {
  id: 'offices', plain: true, single: true, free: true, said: ['when'], slots: [{ id: 'when', ask: ['ปิดแล้ว{k}', 'bpìt lɛ́ɛo {k}', 'We’re closed'], is: ['opens'] }], notes: { opens: ['เก้าโมงเช้า{k}', 'gâao moong-cháao {k}', 'Nine in the morning'] }, serve: () => [], words: { opens: ['เปิดกี่โมง'] },
};
/** the doorman, when you come home */
export const HOME: Shop = {
  id: 'home', plain: true, single: true, free: true, bye: null, said: ['how'], slots: [{ id: 'how', ask: ['กลับดึกนะ{q}', 'glàp dʉ̀k ná {q}', 'You’re back late'], is: ['fun', 'tired'] }], serve: () => [['ฝันดีนะ{q}', 'fǎn dii ná {q}', 'Sweet dreams']],
  words: { fun: ['สนุกมาก'], tired: ['เหนื่อยมาก'], bye: ['ฝันดี', ...COMMON.bye] },
};
export const SHOPS: readonly Shop[] = [COFFEE, NOODLES, PADTHAI, STORE, FRUIT, BAR, MASSAGE, PHARMACY, RESTAURANT, TAILOR, BIKES, HOTEL, CLOTHES, HOSPITAL, OFFICES, HOME];
