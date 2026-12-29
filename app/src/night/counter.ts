// What you could say back across a counter: whole things a person would say, never a loose word. The talk itself is exchange.ts;
// this only turns "hot" into ร้อนครับ, and decides which few to show. There is no wrong answer to what you want, but something
// that doesn't fit the question is always among them, so that you have to have understood it.
import { BAR, BIKES, CLOTHES, COFFEE, FRUIT, HOME, HOSPITAL, HOTEL, MASSAGE, NOODLES, OFFICES, PADTHAI, PHARMACY, RESTAURANT, STORE, TAILOR, type Answer, type Line, type Shop, type Talk } from './exchange';

export interface Reply { /** what it means to them */ is: string[]; line: Line }
const r = (is: string | string[], thai: string, roman: string, en: string): Reply => ({ is: typeof is === 'string' ? [is] : is, line: [`${thai}{k}`, `${roman} {k}`, en] });

/** a question of yours: a woman ends it with คะ */ const ask = (is: string, thai: string, roman: string, en: string): Reply => ({ is: [is], line: [`${thai}{q}`, `${roman} {q}`, en] });

const ANY: Record<string, Reply> = Object.fromEntries([
  r('hello', 'สวัสดี', 'sà-wàt-dii', 'Hello'), r('looking', 'ดูเฉยๆ ', 'duu chə̌əi-chə̌əi', 'Just looking'),
  r('yes', 'ใช่', 'châi', 'Yes, that’s right'), r('no', 'ไม่ใช่', 'mâi-châi', 'No, that’s not it'), r('all', 'แค่นี้', 'kɛ̂ɛ-níi', 'That’s all'),
  ask('price', 'เท่าไหร่', 'tâo-rài', 'How much is it?'), r('cash', 'เงินสด', 'ngən-sòt', 'Cash'), r('scan', 'สแกนจ่าย', 'sà-gɛɛn jàai', 'I’ll scan to pay'),
  r('thanks', 'ขอบคุณ', 'kɔ̀ɔp-kun', 'Thank you'),
  r('hot', 'ร้อน', 'rɔ́ɔn', 'Hot'), r('cold', 'เย็น', 'yen', 'Iced'),
  r('normal', 'หวานปกติ', 'wǎan bpà-gà-dtì', 'Normal sweetness'), r('less-sweet', 'หวานน้อย', 'wǎan-nɔ́ɔi', 'Less sweet'), r('no-sugar', 'ไม่ใส่น้ำตาล', 'mâi-sài-nám-dtaan', 'No sugar'), r('not-strong', 'ไม่เข้มมาก', 'mâi-kêm-mâak', 'Not too strong'),
  r('eat-here', 'กินที่นี่', 'gin tîi-nîi', 'I’ll have it here'), r('take-away', 'กลับบ้าน', 'glàp-bâan', 'To take away'),
  r('little-spicy', 'เผ็ดนิดหน่อย', 'pèt nít-nɔ̀ɔi', 'A little spicy'), r('not-spicy', 'ไม่เผ็ด', 'mâi-pèt', 'Not spicy'), r('very-spicy', 'เผ็ดมาก', 'pèt mâak', 'Very spicy'),
  r('noodles', 'ขอก๋วยเตี๋ยว', 'kɔ̌ɔ gǔai-dtǐao', 'Noodles, please'), r('water', 'ขอน้ำเปล่า', 'kɔ̌ɔ nám-bplàao', 'A water, please'), r('thin', 'เส้นเล็ก', 'sên lék', 'Thin noodles'), r('wide', 'เส้นใหญ่', 'sên yài', 'Wide noodles'),
  r('pork', 'ใส่หมู', 'sài mǔu', 'With pork'), r('chicken', 'ใส่ไก่', 'sài gài', 'With chicken'), r('prawns', 'ใส่กุ้ง', 'sài gûng', 'With prawns'), r('pad-thai', 'ขอผัดไทย', 'kɔ̌ɔ pàt-tai', 'Pad thai, please'),
  r('latte', 'ขอลาเต้', 'kɔ̌ɔ laa-dtêe', 'A latte, please'), r('cappuccino', 'ขอคาปูชิโน่', 'kɔ̌ɔ kaa-bpuu-chí-nôo', 'A cappuccino, please'), r('thai-tea', 'ขอชาไทย', 'kɔ̌ɔ chaa-tai', 'A Thai tea, please'),
  r('americano', 'ขออเมริกาโน่', 'kɔ̌ɔ à-mee-rí-gaa-nôo', 'An americano, please'), r('coffee', 'ขอกาแฟ', 'kɔ̌ɔ gaa-fɛɛ', 'A coffee, please'), r('flat-white', 'ขอแฟลตไวท์', 'kɔ̌ɔ flɛ̂ɛt-wai', 'A flat white, please'),
  r('mocha', 'ขอมอคค่า', 'kɔ̌ɔ mɔ̂ɔk-kâa', 'A mocha, please'), r('espresso', 'ขอเอสเพรสโซ่', 'kɔ̌ɔ èet-prêet-sôo', 'An espresso, please'),
  r('cheers', 'ชนแก้ว', 'chon-gɛ̂ɛo', 'Cheers'), r('beer', 'ขอเบียร์', 'kɔ̌ɔ bia', 'A beer, please'), r('small', 'เอาขวดเล็ก', 'ao kùat lék', 'A small bottle'), r('large', 'เอาขวดใหญ่', 'ao kùat yài', 'A large bottle'), r('another', 'เอาอีกขวด', 'ao ìik kùat', 'Another bottle, please'),
  r('bag', 'เอาถุง', 'ao tǔng', 'A bag, please'), r('no-bag', 'ไม่เอาถุง', 'mâi ao tǔng', 'No bag'), ask('where-water', 'น้ำเปล่าอยู่ที่ไหน', 'nám-bplàao yùu tîi-nǎi', 'Where’s the water?'),
  r('mango', 'ขอมะม่วง', 'kɔ̌ɔ má-mûang', 'Mangoes, please'), r('watermelon', 'ขอแตงโม', 'kɔ̌ɔ dtɛɛng-moo', 'Watermelon, please'), r('one-kilo', 'เอาหนึ่งกิโล', 'ao nʉ̀ng gì-loo', 'One kilo'), r('two-kilos', 'เอาสองกิโล', 'ao sɔ̌ɔng gì-loo', 'Two kilos'), ask('is-it-sweet', 'หวานไหม', 'wǎan mǎi', 'Is it sweet?'),
  r('thai', 'อยากนวดไทย', 'yàak nûat tai', 'I’d like a Thai massage'), r('foot', 'อยากนวดเท้า', 'yàak nûat táao', 'I’d like a foot massage'), r('one-hour', 'หนึ่งชั่วโมง', 'nʉ̀ng chûa-moong', 'One hour'), r('two-hours', 'สองชั่วโมง', 'sɔ̌ɔng chûa-moong', 'Two hours'),
  r('no-pain', 'ไม่เจ็บ', 'mâi jèp', 'It doesn’t hurt'), r('little-pain', 'เจ็บนิดหน่อย', 'jèp nít-nɔ̀ɔi', 'It hurts a little'), r('softer', 'เบาหน่อย', 'bao nɔ̀ɔi', 'Softer, please'), r('harder', 'แรงหน่อย', 'rɛɛng nɔ̀ɔi', 'A bit harder'), r('just-right', 'กำลังดี', 'gam-lang dii', 'Just right'),
  r('headache', 'ปวดหัว', 'bpùat hǔa', 'I have a headache'), r('stomach-ache', 'ปวดท้อง', 'bpùat-tɔ́ɔng', 'I have a stomach ache'), r('sore-throat', 'เจ็บคอ', 'jèp-kɔɔ', 'I have a sore throat'), r('not-allergic', 'ไม่แพ้', 'mâi pɛ́ɛ', 'No allergies'), r('allergic', 'แพ้', 'pɛ́ɛ', 'Yes, I am'), r('penicillin', 'แพ้ยาเพนิซิลลิน', 'pɛ́ɛ yaa pee-ní-sin-lin', 'I’m allergic to penicillin'), ask('how-often', 'กินวันละกี่ครั้ง', 'gin wan lá gìi kráng', 'How many times a day?'),
  r('one-person', 'คนเดียว', 'kon-diao', 'Just me'), r('two-people', 'สองคน', 'sɔ̌ɔng kon', 'Two people'), r('fried-rice', 'ขอข้าวผัด', 'kɔ̌ɔ kâao-pàt', 'Fried rice, please'), r('tom-yam', 'ขอต้มยำกุ้ง', 'kɔ̌ɔ dtôm-yam-gûng', 'Tom yam with prawns, please'), r('can-eat', 'กินได้', 'gin dâai', 'Yes, I can'), r('not-really', 'ไม่ค่อยได้', 'mâi-kɔ̂i dâai', 'Not really'),
  r('suit', 'อยากตัดสูท', 'yàak dtàt-sùut', 'I’d like a suit made'), r('black', 'เอาสีดำ', 'ao sǐi-dam', 'Black, please'), r('blue', 'เอาสีน้ำเงิน', 'ao sǐi-nám-ngən', 'Blue, please'), r('sure', 'ได้', 'dâai', 'Sure'), ask('cheaper', 'ลดได้ไหม', 'lót-dâai-mǎi', 'Can you lower the price?'),
  r('this-one', 'เอาคันนี้', 'ao kan níi', 'This one, please'), r('one-day', 'วันเดียว', 'wan diao', 'Just one day'), r('three-days', 'สามวัน', 'sǎam wan', 'Three days'), r('here', 'นี่', 'nîi', 'Here you are'), ask('per-day', 'วันละเท่าไหร่', 'wan lá tâo-rài', 'How much per day?'),
  r('booked', 'จองแล้ว', 'jɔɔng lɛ́ɛo', 'Yes, I’ve booked'), r('not-booked', 'ยังไม่ได้จอง', 'yang mâi-dâai jɔɔng', 'I haven’t booked'), r('one-night', 'คืนเดียว', 'kʉʉn diao', 'Just one night'), r('two-nights', 'สองคืน', 'sɔ̌ɔng kʉʉn', 'Two nights'), ask('breakfast', 'อาหารเช้ากี่โมง', 'aa-hǎan-cháao gìi moong', 'What time is breakfast?'),
  ask('try-on', 'ลองได้ไหม', 'lɔɔng dâai mǎi', 'Can I try it on?'), r('fits', 'พอดี', 'pɔɔ-dii', 'It fits'), r('too-big', 'ใหญ่ไป', 'yài-bpai', 'Too big'), r('too-small', 'เล็กไป', 'lék bpai', 'It’s too small'),
  r('hurts-here', 'เจ็บตรงนี้', 'jèp dtrong-níi', 'It hurts here'), r('since-yesterday', 'ตั้งแต่เมื่อวาน', 'dtâng-dtɛ̀ɛ mʉ̂a-waan', 'Since yesterday'), r('since-today', 'ตั้งแต่วันนี้', 'dtâng-dtɛ̀ɛ wan-níi', 'Since today'), ask('long-wait', 'รอนานไหม', 'rɔɔ naan mǎi', 'Is it a long wait?'),
  ask('opens', 'เปิดกี่โมง', 'bpə̀ət gìi moong', 'What time do you open?'), r('fun', 'สนุกมาก', 'sà-nùk mâak', 'I had a good time'), r('tired', 'เหนื่อยมาก', 'nʉ̀ai mâak', 'Very tired'),
].map((q) => [q.is[0], q]));
/** the same meaning, said differently here */
const OWN: Record<string, Record<string, Reply>> = { bar: { all: r('all', 'พอแล้ว', 'pɔɔ-lɛ́ɛo', 'That’s enough, thanks') }, restaurant: { price: r('price', 'เช็กบิลด้วย', 'chék-bin dûai', 'The bill, please') }, home: { bye: r('bye', 'ฝันดี', 'fǎn dii', 'Sweet dreams') } };
/** everything in one breath, the way it is said once you know it: hello to how you like it */
const WHOLE: Record<string, Reply> = {
  coffee: r(['latte', 'cold', 'less-sweet'], 'ขอลาเต้เย็น หวานน้อย', 'kɔ̌ɔ laa-dtêe yen, wǎan-nɔ́ɔi', 'Iced latte, less sweet'),
  noodles: r(['thin', 'pork'], 'ขอเส้นเล็ก ใส่หมู', 'kɔ̌ɔ sên lék, sài mǔu', 'Thin noodles, with pork'),
  store: r('water', 'ขอน้ำเปล่า', 'kɔ̌ɔ nám-bplàao', 'A water, please'), fruit: r(['mango', 'one-kilo'], 'ขอมะม่วงหนึ่งกิโล', 'kɔ̌ɔ má-mûang nʉ̀ng gì-loo', 'A kilo of mangoes, please'),
  bar: r(['beer', 'large'], 'ขอเบียร์ขวดใหญ่', 'kɔ̌ɔ bia kùat yài', 'A large beer, please'), massage: r(['thai', 'one-hour'], 'อยากนวดไทยหนึ่งชั่วโมง', 'yàak nûat tai nʉ̀ng chûa-moong', 'A Thai massage, one hour'),
  pharmacy: r(['headache', 'not-allergic'], 'ปวดหัว ไม่แพ้ยา', 'bpùat hǔa, mâi pɛ́ɛ yaa', 'I have a headache. No allergies'),
  restaurant: r('two-people', 'สองคน', 'sɔ̌ɔng kon', 'Two people'), tailor: r(['suit', 'black'], 'อยากตัดสูทสีดำ', 'yàak dtàt-sùut sǐi-dam', 'I’d like a black suit made'), bikes: r(['this-one', 'three-days'], 'เอาคันนี้ สามวัน', 'ao kan níi, sǎam wan', 'This one, for three days'),
  hotel: r(['booked', 'two-nights'], 'จองแล้ว สองคืน', 'jɔɔng lɛ́ɛo, sɔ̌ɔng kʉʉn', 'I’ve booked, two nights'), clothes: ask('try-on', 'ลองได้ไหม', 'lɔɔng dâai mǎi', 'Can I try it on?'), hospital: r(['stomach-ache', 'since-yesterday'], 'ปวดท้องตั้งแต่เมื่อวาน', 'bpùat-tɔ́ɔng dtâng-dtɛ̀ɛ mʉ̂a-waan', 'I’ve had a stomach ache since yesterday'),
  offices: ask('opens', 'เปิดกี่โมง', 'bpə̀ət gìi moong', 'What time do you open?'), home: r('tired', 'เหนื่อยมาก', 'nʉ̀ai mâak', 'Very tired'),
  padthai: r(['pad-thai', 'prawns'], 'ขอผัดไทยใส่กุ้ง', 'kɔ̌ɔ pàt-tai sài gûng', 'Pad thai with prawns'),
};
/** always there, once they have said something */
export const HELP: readonly Reply[] = [r('again', 'พูดอีกที', 'pûut-ìik-tii', 'Say it again, please'), r('lost', 'ไม่เข้าใจ', 'mâi-kâo-jai', 'I don’t understand')];

export const ROWS = 4;
/** questions of yours that make sense once they have given it to you */
const LATER = new Set(['how-often', 'breakfast', 'long-wait']);
/** what to offer now. With more things to order than there is room for, `page` turns to the next few */
export function replies(s: Shop, t: Talk, can: Answer['can'], page = 0): { list: Reply[]; more: boolean } {
  if (t.over) return { list: [], more: false };
  if (!t.greeted) return { list: [ANY.hello, WHOLE[s.id], ANY.looking], more: false };
  const first = s.slots[0], open = can.length > 0 && can.every((m) => first.is.includes(m)); // what would you like? Anything on the board
  if (open && first.is.length > ROWS) { const n = ROWS - 1, pages = Math.ceil(first.is.length / n), k = (page % pages) * n; return { list: first.is.slice(k, k + n).map((m) => ANY[m]), more: true }; }
  const mine = Object.keys(s.answers ?? {}), own = (m: string) => OWN[s.id]?.[m] ?? ANY[m];
  if (open) { const l = [...new Map([...first.is.map(own), ...mine.filter((m) => !LATER.has(m)).map(own), WHOLE[s.id]].map((q) => [q.line[0], q])).values()].slice(0, ROWS); for (const m of ['cash', 'thanks']) if (l.length < 3 && !(m === 'thanks' && !Object.keys(t.order).length)) l.push(ANY[m]); if (l.length < 3) l.push(ANY.hello); return { list: l, more: false }; }
  const list = can.filter((m) => own(m) && !(first.is.includes(m) && can.includes('no'))).slice(0, ROWS).map(own); if (t.given) for (const m of mine) if (LATER.has(m)) list.unshift(ANY[m]);
  // nearly always yes, and that's all: people run the two together
  if (can.includes('yes') && can.includes('no')) list.splice(1, 0, r(['yes', 'all'], 'ใช่ แค่นี้', 'châi, kɛ̂ɛ-níi', 'Yes, that’s all'));
  // a question of yours can come at any time, not only at the start
  if (!t.given) for (const m of mine) if (!LATER.has(m) && list.length < ROWS) list.push(ANY[m]);
  for (const m of s.free ? ['cash', 'thanks', 'hello'] : ['cash', 'price', 'hello']) if (list.length < ROWS && !can.includes(m) && !(t.given && m === 'hello') && !(m === 'thanks' && !Object.keys(t.order).length)) list.push(own(m));
  return { list, more: false };
}
/** where the sentence you said isn't the name of the thing */
const NOUN: Record<string, string> = { suit: 'A suit', 'this-one': 'A scooter', 'try-on': 'Something to wear', booked: 'A room', 'not-booked': 'A room', 'hurts-here': 'Seen by a doctor', opens: 'Closed until nine', fun: 'Home, happy', tired: 'Home, tired', 'can-eat': 'Spicy', 'not-really': 'Not spicy', 'one-person': 'A table for one', 'two-people': 'A table for two', small: 'A small bottle', thai: 'A Thai massage', foot: 'A foot massage', headache: 'Something for a headache', 'stomach-ache': 'Something for your stomach', 'sore-throat': 'Something for your throat', allergic: 'No penicillin', beer: 'Beer', water: 'Water' };
const QUIET = new Set(['sure', 'here', 'fits', 'noodles', 'bag', 'no-bag', 'not-allergic', 'penicillin']);
/** what you have in your hand at the end, in a few words */
export function got(s: Shop, t: Talk): string {
  if (t.order.drink === 'beer' && t.order.size) return t.order.twice ? `Two ${t.order.size} beers` : `A ${t.order.size} beer`;
  const o = t.order, here = s.id === 'hospital' ? { ...NOUN, headache: 'A headache', 'stomach-ache': 'A stomach ache', 'hurts-here': 'Where it hurts' } : NOUN, low = (m: string | undefined) => (m && here[m] ? here[m] : m && ANY[m] ? ANY[m].line[2] : '').replace(/, please$/, ''), small = (x: string) => x.charAt(0).toLowerCase() + x.slice(1);
  return s.slots.filter((q) => q.id !== 'place').map((q) => o[q.id]).filter((m): m is string => !!m && !(QUIET.has(m) && !(m === 'noodles' && !o.noodle))).map((m, i) => (i ? small(low(m)) : low(m))).join(', ');
}
/** you order here; anywhere else you say hello and see */
export const orders = (s: Shop) => ['coffee', 'noodles', 'padthai', 'store', 'fruit', 'bar', 'restaurant'].includes(s.id);
export const counterOf: Readonly<Record<string, Shop>> = { house5: COFFEE, house0: NOODLES, house6: PADTHAI, house2: STORE, house7: FRUIT, house4: BAR, house9: BAR, house3: MASSAGE, house11: MASSAGE, house1: PHARMACY, house12: RESTAURANT, house8: TAILOR, house10: BIKES, tower0: HOTEL, tower1: OFFICES, tower2: CLOTHES, tower3: HOME, tower4: HOSPITAL };
