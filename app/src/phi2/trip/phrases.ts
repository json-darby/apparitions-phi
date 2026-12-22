// Trip mode's phrasebook: what you need to say, by place, and short notes on Bangkok and Pattaya. Every phrase is a line or a
// word already in the course, so its Thai is checked and its clip is real. `ref` is a course line (l:) or a word (i:).

export interface Place { id: string; title: string; note: string; refs: string[]; calls?: { who: string; n: string }[] }

/** What a line says in English when the word list's own English is a dictionary entry, not something you would say. */
const SAID: Record<string, string> = {
  'item:miss-a-flight-or-train': 'I’ve missed the bus',
  'item:sorry': 'Sorry',
  'item:someone-fainted': 'Someone has fainted',
  'item:fever': 'I have a fever',
  'item:stomach-ache': 'I have a stomach ache',
  'item:feel-sick-nauseous': 'I feel sick',
  'item:broken-down': 'The car has broken down',
  'item:lost-my-way': 'I’m lost',
  'item:thief': 'Thief!',
  'item:doesnt-work': 'It doesn’t work',
  'item:not-here-yet': 'It hasn’t come yet',
  'item:slow-down': 'Slower',
};
const asked = (en: string) => (/^(what|where|who|how|which|is|are|can|do|may|when|would)\b/i.test(en) && !en.endsWith('?') ? `${en}?` : en);
/** A word's English as a line in the phrasebook: a capital, no note in brackets, a question mark on a question. */
export const englishOf = (ref: string, en: string) => SAID[ref] ?? asked((en[0].toUpperCase() + en.slice(1)).replace(/ \((?!.*:).*\)$/, ''));

const refs = (s: string) => s.trim().split(/\s+/).map((x) => (x.startsWith('i:') ? `item:${x.slice(2)}` : `line:${x}`));

export const PLACES: Place[] = [
  { id: 'talk', title: 'Getting through', note: 'When the talking goes wrong', refs: refs(`
    hotel-hello.reception-greet.0 i:thank-you-very-much i:excuse-me-to-get-attention i:dont-understand i:speak-slowly-please i:say-it-again i:what-does-it-mean i:how-do-you-say
    i:i-speak-a-little-thai i:sorry i:never-mind i:no-thank-you i:wait-a-moment hotel-toilet.ask.0`) },
  { id: 'taxi', title: 'Taxi and bus', note: 'Meter, turn, stop', refs: refs(`
    taxi-meter.where.0 taxi-meter.meter.0 meters-running-2.fare.0 taxi-stop-here.node-turn.0 d2d-taxi.turn.0 taxi-stop-here.node-straight.0 i:slow-down taxi-stop-here.node-stop.0 i:keep-the-change
    baht-bus.l1.1 baht-bus.l2.0 i:press-the-bell i:get-off-here i:get-on-where taxi-tomorrow.day.0 book-a-boat.pier.0 i:miss-a-flight-or-train`) },
  { id: 'food', title: 'Food', note: 'Order, spice, the bill', refs: refs(`
    dinner-for-six.table.1 i:what-do-you-recommend i:is-this-spicy food-fried-rice.spice.0 food-papaya.spice-node.0 food-water.ice.0 i:no-sugar i:plain-water food-fried-rice.here.0 food-fried-rice.here.1
    food-papaya.taste-node.0 dinner-for-six.allergy.0 wrong-order.l1.1 i:not-here-yet i:can-you-change-it dinner-for-six.good.0 dinner-for-six.bill.0`) },
  { id: 'hotel', title: 'Hotel', note: 'Check in, wifi, repairs', refs: refs(`
    d2d-hotel.greet.0 hotel-wifi.breakfast.0 i:wifi-password hotel-checkin.room.0 hotel-complaint.problem.0 hotel-problems.problem.0 hotel-problems.ask.0 hotel-complaint.ask.0 i:hot-water i:doesnt-work
    i:send-someone-up d2d-hotel.room.0`) },
  { id: 'shop', title: 'Shops and money', note: 'How much, too much', refs: refs(`
    d2d-market.look.0 market-mango.haggle.0 i:last-price d2d-market.deal.0 i:just-looking i:i-dont-want-it clothes-shop.size.0 clothes-shop.try.0 i:another-colour seven-eleven-toastie.l1.1
    seven-eleven-toastie.l2.0 seven-eleven-toastie.l3.2 i:pay-by-card change-money.rate.0 change-money.fee.0 i:the-machine-kept-my-card sim-seven-days.l1.2 i:unlimited-data`) },
  { id: 'bar', title: 'Bars and meeting people', note: 'A round, a chat, a way out', refs: refs(`
    bar-small-talk.drink.0 bar-beer.count.0 bar-beer.cheers.0 bar-closing-time.order.0 i:the-bill-please bar-small-talk.names.0 bar-small-talk.country.0 bar-small-talk.before.0 bar-small-talk.work.0
    i:whats-your-name after-hours-1.sit.0 i:im-with-someone i:im-not-interested d2d-bar.bye.0`) },
  { id: 'pharmacy', title: 'Pharmacy', note: 'Say where it hurts', refs: refs(`
    pharmacy-allergy.problem.0 i:stomach-ache i:feel-sick-nauseous i:fever clinic-visit.symptoms-start.0 clinic-visit.since-when.0 i:it-hurts pharmacy-allergy.allergy.0 i:do-i-need-a-prescription
    pharmacy-allergy.dose.0 i:after-meals i:mosquito-spray`) },
  { id: 'help', title: 'Emergency', note: 'Tourist police 1155 · Ambulance 1669 · Police 191',
    calls: [{ who: 'Tourist police', n: '1155' }, { who: 'Ambulance', n: '1669' }, { who: 'Police', n: '191' }], refs: refs(`
    i:help-calling-for-help help-someone.node-call.0 hotel-lost-passport.help.0 hotel-lost-passport.problem.0 i:lost-my-way i:bag-missing i:thief i:someone-fainted help-someone.node-ask.0 i:dont-move
    i:please-stop i:broken-down`) },
];

export interface CityNote { title: string; body: string; say?: string[] }
export interface City { id: string; title: string; note: string; notes: CityNote[] }

/** Prices and rules checked in December 2026; they say "about" because they move. */
export const CITIES: City[] = [
  { id: 'bangkok', title: 'Bangkok', note: 'Trains, taxis, temples', notes: [
    { title: 'In from the airport', body: 'From Suvarnabhumi, the airport train runs into town and meets the skytrain at Phaya Thai. A taxi from the official rank goes on the meter, plus an airport fee of about 50 baht and the expressway tolls.', say: refs('taxi-meter.where.0 taxi-meter.meter.0') },
    { title: 'Go over the traffic', body: 'The skytrain and the metro skip the jams. A taxi across town in the early evening can take an hour, so cross by train and take a taxi for the last bit.', say: refs('i:traffic-jam i:station') },
    { title: 'Use the river', body: 'Boats up and down the river stop near the Grand Palace and Wat Arun. Keep small notes and coins for the fare.', say: refs('i:get-on-where i:get-off-here') },
    { title: 'Tuk-tuks', body: 'No meter, so agree the price before you sit down. A very cheap tour usually means a stop at a shop that pays the driver.', say: refs('market-mango.haggle.0') },
    { title: '“It’s closed today”', body: 'A friendly stranger outside a big temple who says it is closed is selling a different ride. Walk on to the gate and look.', say: refs('i:no-thank-you') },
    { title: 'Temples', body: 'Shoulders and knees covered, shoes off where you see shoes. Some temples lend a wrap at the gate.', say: refs('temple-visit.l2.1 temple-visit.l3.2') },
  ] },
  { id: 'pattaya', title: 'Pattaya', note: 'Baht buses, the island, the strip', notes: [
    { title: 'From the airport', body: 'A coach runs from Suvarnabhumi to Pattaya and Jomtien in about two hours, for about 140 to 160 baht. Ask where it will drop you before you pay.', say: refs('i:how-long i:stop-here') },
    { title: 'Baht buses', body: 'Shared blue pick-ups loop down Beach Road and back up Second Road. Climb in the back, press the bell to stop, then pay at the driver’s window: about 15 to 20 baht since April 2026. Asking for an address in an empty one can turn it into a private hire, so only ask about places on its road.', say: refs('baht-bus.l1.1 i:press-the-bell baht-bus.l2.0') },
    { title: 'Koh Larn', body: 'The ferry to the island goes from Bali Hai pier, at the south end past Walking Street. About 30 to 40 baht each way. Check the last boat back before you leave the pier.', say: refs('book-a-boat.pier.0 book-a-boat.waves.0') },
    { title: 'Walking Street', body: 'Shut to cars in the evening. Look at the price list before you order, keep every bill in sight, and count it before you pay.', say: refs('i:the-bill-please i:bill-is-wrong') },
    { title: 'Jet skis and scooters', body: 'Photograph every mark before you ride, with the owner watching. Leave a deposit, never your passport. A scooter needs a helmet, a motorbike licence and an international permit, and without them your insurance may not pay.', say: refs('scooter-hire.l4.0 scooter-hire.l2.0') },
    { title: 'Quieter ends', body: 'Jomtien to the south and Naklua to the north are calmer, and both are on the baht-bus routes.', say: refs('i:quiet') },
  ] },
  { id: 'anywhere', title: 'Anywhere', note: 'Three rules worth knowing', notes: [
    { title: 'Vapes are illegal', body: 'Bringing one in, or using one, can mean a large fine or worse. There is no exception for visitors.' },
    { title: 'Buying alcohol', body: 'Since May 2026 shops can sell it from 11 in the morning until midnight. Some religious holidays and election days are dry.', say: refs('i:beer') },
    { title: 'The royal family', body: 'Never joke about them or criticise them, in person or online. The law is strict.' },
  ] },
];
