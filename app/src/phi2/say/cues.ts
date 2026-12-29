// Say: what is happening, and what to say. Hand-written situations for the first topics; every other topic asks for its
// words and their example sentences by meaning. Pure logic: no React, no sound.

export interface Cue {
  /** what is happening, in English */
  scene: string;
  /** what to say, in English */
  cue: string;
  /** the word it is scheduled under */
  id: string;
  /** say the word itself, or its whole example sentence */
  say: 'item' | 'example';
}

const c = (id: string, scene: string, cue: string, say: Cue['say'] = 'item'): Cue => ({ id, scene, cue, say });

export const CUES: Record<string, Cue[]> = {
  'sounds.polite': [
    c('hello', 'Ploy looks up from the front desk.', 'Say hello.'),
    c('thank-you', 'The driver hands you your bag.', 'Say thank you.'),
    c('sorry', 'You step on someone’s foot.', 'Say sorry.'),
    c('never-mind', 'He apologises for bumping into you.', 'Tell him never mind.'),
    c('dont-understand', 'The answer was far too fast.', 'Say you don’t understand.'),
    c('speak-slowly-please', 'You nearly caught it.', 'Ask them to speak slowly.'),
    c('say-it-again', 'A motorbike drowned it out.', 'Ask to hear it again.', 'example'),
    c('what-does-it-mean', 'You point at a word on a sign.', 'Ask what this means.', 'example'),
    c('how-do-you-say', 'You hold up a spoon.', 'Ask how you say this.', 'example'),
    c('nice-to-meet-you', 'Someone tells you their name.', 'Say nice to meet you.'),
    c('excuse-me-to-get-attention', 'The waiter is looking the other way.', 'Get their attention.'),
    c('yes', '“Is this your bag?” It is.', 'Say yes.'),
    c('no', '“Is this your bag?” It isn’t.', 'Say no.'),
  ],
  'stay.airport': [
    c('airport', 'You are late for your flight home.', 'Tell the driver: go to the airport.', 'example'),
    c('where-is-the-toilet', 'You have just landed.', 'Ask where the toilet is.'),
    c('mobile-phone', 'You pat your pockets. Nothing.', 'Say your phone is missing.', 'example'),
    c('my-phone-battery-is-dead', 'The screen has gone black.', 'Say your phone’s battery is dead.', 'example'),
    c('phone', 'You swap numbers with a driver.', 'Say you will phone him.', 'example'),
    c('call-back', 'A bad moment to talk.', 'Say you’ll call back later.', 'example'),
    c('send-a-message', 'Calls keep dropping.', 'Ask them to send a message.', 'example'),
    c('the-pattern-for-phone-numbers', 'Your number is on the form: 0 8 1 2 3 4.', 'Read it out, digit by digit.'),
    c('sim-card', 'No signal, no map.', 'Ask where you can buy a SIM.', 'example'),
    c('mobile-data', 'The map stops loading.', 'Say your data has run out.', 'example'),
    c('unlimited-data', 'The SIM clerk points at the price list.', 'Ask for unlimited data.', 'example'),
    c('phone-number', 'You want to message the driver later.', 'Ask for their phone number.', 'example'),
    c('bag-missing', 'The belt has stopped. Yours never came.', 'Say your bag is missing.', 'example'),
    c('call-a-car', 'You are outside with your bags.', 'Ask where you can call a car.', 'example'),
    c('pickup-point', 'The app says your driver is waiting somewhere.', 'Ask where the pick-up point is.', 'example'),
    c('gate-or-door', '“Which door are you at?” The sign says 3.', 'Say door three.', 'example'),
    c('departures', 'You are flying home and the lift has five buttons.', 'Ask which floor departures is on.', 'example'),
    c('queue-up', 'There are three lines and no signs.', 'Ask if you queue here.', 'example'),
  ],
  'eat.point-order': [
    c('ill-take-this-one', 'You point at a photo on the menu.', 'Say you’ll take this one.'),
    c('khaw', 'The cook waits, pan in hand.', 'Ask for chicken fried rice.', 'example'),
    c('water', 'It is 36 degrees.', 'Ask for water.', 'example'),
    c('iced', 'You want your coffee cold.', 'Say you want iced coffee.', 'example'),
    c('no-ice', 'A glass of ice is coming towards you.', 'Say no ice.'),
    c('no-sugar', 'The sugar spoon is out.', 'Say no sugar.'),
    c('pork', 'Everything smells of pork.', 'Say you don’t eat pork.', 'example'),
    c('one-more', 'The bottle is empty. You are not done.', 'Ask for one more bottle of water.', 'example'),
    c('the-bill-please', 'You have finished.', 'Ask for the bill.'),
    c('pad-thai', 'The noodles look good.', 'Ask for chicken pad thai.', 'example'),
  ],
  'move.taxi': [
    c('go-to', 'You climb in with your bags.', 'Say: go to the hotel.', 'example'),
    c('use-the-meter-please', 'The meter is dark.', 'Ask him to use the meter.'),
    c('left', 'Your street is on the left.', 'Tell him to turn left.', 'example'),
    c('right', 'Now it is on the right.', 'Tell him to turn right.', 'example'),
    c('straight', 'He slows at the junction. Not yet.', 'Say straight on.'),
    c('slow-down', 'He is flying between the buses.', 'Say it’s too fast and ask him to slow down.', 'example'),
    c('stop-here', 'That is your door.', 'Ask him to stop here.', 'example'),
    c('use', 'You have no cash left.', 'Ask if you can use a card.', 'example'),
    c('bpai', 'A new driver, a new place.', 'Say: go to the market.', 'example'),
  ],
  'people.name': [
    c('whats-your-name', 'You have talked for ten minutes.', 'Ask their name.'),
    c('where-are-you-from', 'An accent you can’t place.', 'Ask where they come from.'),
    c('england', '“Where are you from?”', 'Say you come from England.', 'example'),
    c('i-speak-a-little-thai', 'They look surprised by your hello.', 'Say you speak a little Thai.'),
    c('on-holiday', '“Are you here for work?”', 'Say you are on holiday.', 'example'),
    c('first-time', '“Have you been before?”', 'Say this is the first time.', 'example'),
    c('been-here-before', 'Another traveller sits down.', 'Ask if they have been here before.'),
    c('i-like-thailand', '“Do you like it here?”', 'Say you like Thailand very much.', 'example'),
  ],
  'numbers.prices': [
    c('baht', 'A coin on the counter.', 'Say ten baht.', 'example'),
    c('the-pattern-for-prices', 'The tag says 250.', 'Say this is 250 baht.', 'example'),
    c('n1000', 'The big grey-brown note.', 'Say one thousand baht.', 'example'),
    c('n10000', 'A month’s rent.', 'Say the price is ten thousand baht.', 'example'),
    c('banknote', 'You only have a thousand.', 'Ask for twenty-baht notes.', 'example'),
    c('coin', 'The washing machine takes coins.', 'Ask if they have coins.', 'example'),
    c('dollar', 'You are at the exchange counter.', 'Ask if you can exchange dollars.', 'example'),
  ],
  'numbers.days': [
    c('today', 'Your plan for the day.', 'Say you’re going to the market today.', 'example'),
    c('tomorrow', 'Your flight is in the morning.', 'Say you’re going to the airport tomorrow.', 'example'),
    c('yesterday', '“You look tired.”', 'Say you went to the bar yesterday.', 'example'),
    c('week', '“How long are you staying?”', 'Say one week.', 'example'),
    c('month', '“And your friend?”', 'Say one month.', 'example'),
    c('public-holiday', 'You ask why the bank looks shut up early.', 'Say tomorrow is a public holiday.', 'example'),
    c('new-year', 'December. Everyone has plans.', 'Ask where they’ll go for New Year.', 'example'),
    c('monday', 'You are saying goodbye until after the weekend.', 'Say see you on Monday.', 'example'),
    c('tuesday', 'You want to meet this week.', 'Ask if they are free on Tuesday.', 'example'),
    c('wednesday', 'A friend plans a trip to a shop that shuts midweek.', 'Say the shop closes on Wednesdays.', 'example'),
    c('thursday', '“When do you leave for the island?”', 'Say you’re going on Thursday.', 'example'),
    c('friday', 'You are curious about someone’s plans.', 'Ask where they’re going on Friday.', 'example'),
    c('saturday', '“When is the market on?”', 'Say the market opens on Saturdays.', 'example'),
    c('sunday', '“When do you go back?”', 'Say you go back on Sunday.', 'example'),
    c('weekend', 'They suggest the beach on Saturday.', 'Say it’s busy at the weekend.', 'example'),
    c('which-day', 'You both want to meet.', 'Ask which day they’re free.', 'example'),
    c('date-of-month', '“What date is your flight?” It is the 14th.', 'Say the 14th.', 'example'),
    c('next-week', 'You will not meet again for seven days.', 'Say see you next week.', 'example'),
    c('next-month', '“How long are you here?”', 'Say you go back next month.', 'example'),
    c('day-after-tomorrow', 'Tomorrow is no good.', 'Say see you the day after tomorrow.', 'example'),
    c('birthday', 'The staff ask why you are celebrating.', 'Say today is your birthday.', 'example'),
    c('year', 'You loved it here.', 'Say you’re coming again next year.', 'example'),
    c('december', '“When did you come?”', 'Say you came in December.', 'example'),
  ],
  'eat.seven-eleven': [
    c('heat-up', 'Your toastie is cold.', 'Ask them to heat it up for you.', 'example'),
    c('no-bag', 'A plastic bag is already open.', 'Say no bag, thanks.', 'example'),
    c('are-you-a-member', '“Are you a member?” You aren’t.', 'Say you’re not a member.', 'example'),
    c('plain-water', 'You are at the counter and thirsty, and so is your friend.', 'Ask for two bottles of water.', 'example'),
    c('bread', 'You have been round the aisles twice.', 'Ask where the bread is.', 'example'),
    c('straw', 'You have a coconut and no way in.', 'Ask for a straw too.', 'example'),
    c('spoon', 'A yoghurt, and nothing to eat it with.', 'Ask for a spoon too.', 'example'),
    c('chopsticks', 'You are holding cup noodles.', 'Ask if they have chopsticks.', 'example'),
    c('scan-to-pay', 'Your banking app is open.', 'Ask if you can scan to pay.', 'example'),
    c('pay-by-card', 'No cash, only a card.', 'Ask if you can pay by card.', 'example'),
    c('top-up', 'Your phone credit is gone.', 'Ask to top up 100 baht.', 'example'),
    c('mosquito-spray', 'Your ankles are covered in bites.', 'Ask if they have mosquito repellent.', 'example'),
  ],
  'buy.services': [
    c('massage', 'You have an hour before dinner.', 'Ask for one hour of massage.', 'example'),
    c('thai-massage', 'There is no price on the board.', 'Ask how much a Thai massage is.', 'example'),
    c('foot-massage', 'You have walked all day.', 'Say you’d like a foot massage.', 'example'),
    c('oil-massage', 'You are there with a friend.', 'Ask for an oil massage for two.', 'example'),
    c('per-hour', 'You want to know before you lie down.', 'Ask how much it is per hour.', 'example'),
    c('softer', 'That elbow hurts.', 'Ask her to go softer.', 'example'),
    c('harder', 'You can hardly feel it.', 'Ask for a bit harder.', 'example'),
    c('just-right', '“Is this okay?” It is perfect.', 'Say like this is just right.', 'example'),
    c('laundry', 'You are out of clean shirts.', 'Ask where you can get laundry done.', 'example'),
    c('wash-and-iron', 'Two shirts, and a wedding tomorrow.', 'Ask for two shirts washed and ironed.', 'example'),
    c('per-kilo', 'She puts your bag on the scales.', 'Ask how much it is per kilo.', 'example'),
    c('ready-when', 'She writes you a ticket.', 'Ask when it will be ready.', 'example'),
    c('pick-up-laundry', 'You are back with your ticket.', 'Say you’re here for your laundry.', 'example'),
    c('haircut', 'You sit down in the barber’s chair.', 'Say you’d like a haircut.', 'example'),
    c('shorter-than-this', 'He holds up the mirror. Still long.', 'Ask for a bit shorter than this.', 'example'),
    c('not-too-short', 'He picks up the clippers.', 'Say not too short, okay?', 'example'),
    c('wash-hair', 'He is nearly done.', 'Ask him to wash it too.', 'example'),
    c('tip', 'She was very good.', 'Say this is a tip.', 'example'),
  ],
  'move.fares': [
    c('songthaew', '“Shall I call you a taxi?”', 'Say you’ll go by songthaew.', 'example'),
    c('do-you-pass', 'One slows down beside you.', 'Ask if it goes past the market.', 'example'),
    c('two-people', 'There are two of you.', 'Ask how much for two people.', 'example'),
    c('hire-the-whole-car', 'He offers you the whole pick-up.', 'Say no private hire.', 'example'),
    c('press-the-bell', 'Your stop is coming and the button is by her seat.', 'Ask her to press the bell.', 'example'),
    c('get-off-here', 'This is your corner.', 'Say you’re getting off here.', 'example'),
    c('get-on-where', 'You can’t see a stop anywhere.', 'Ask where you get on.', 'example'),
    c('deal', '“Sixty for both of you?” That is fair.', 'Say deal.', 'example'),
    c('bus-stop', 'Someone tells you to take the bus.', 'Ask if the bus stop is far.', 'example'),
    c('its-full', 'Your friend waves at a packed pick-up.', 'Say it’s full already.', 'example'),
  ],
  'people.temples': [
    c('cover-shoulders', 'You are in a vest at the gate.', 'Ask if you need to cover your shoulders.', 'example'),
    c('shorts', 'It is hot, and you came straight from the beach.', 'Ask if you can wear shorts.', 'example'),
    c('wrap-cloth', 'There is a basket of cloths by the door.', 'Ask if you can borrow a cover-up.', 'example'),
    c('may-i-go-in', 'The door is half open.', 'Ask if you may go in.', 'example'),
    c('photos-okay', 'The ceiling is covered in gold.', 'Ask if you may take photos inside.', 'example'),
    c('no-photos', 'Your friend lifts their phone. There is a sign.', 'Tell them: no photos inside.', 'example'),
    c('do-not-touch', 'A child reaches for the statue.', 'Say don’t touch the Buddha image.', 'example'),
    c('buddha-image', 'A monk sees you looking up.', 'Say the Buddha image is beautiful.', 'example'),
    c('make-merit', '“What brings you here?”', 'Say you’re here to make merit.', 'example'),
    c('donate', 'You have a note ready.', 'Ask where you donate.', 'example'),
    c('incense', 'The stall sells everything for an offering.', 'Ask for three sticks of incense.', 'example'),
    c('candle', 'And one more thing from the stall.', 'Ask for one candle.', 'example'),
    c('flowers', 'Everyone else is carrying some.', 'Ask where you can buy flowers.', 'example'),
  ],
  'move.travel': [
    c('rent-a-scooter', 'A row of bikes outside a shop.', 'Say you’d like to rent a scooter.', 'example'),
    c('per-day', 'He points at the newest one.', 'Ask how much it is per day.', 'example'),
    c('deposit', 'He mentions money up front.', 'Ask how much the deposit is.', 'example'),
    c('not-leaving-passport', 'He holds out his hand for your passport.', 'Say you won’t leave it.', 'example'),
    c('helmet', 'There are two of you.', 'Ask for two helmets.', 'example'),
    c('driving-licence', '“Can you ride?”', 'Say you have a licence.', 'example'),
    c('scratch', 'He frowns at the paint. It wasn’t you.', 'Say that scratch was already there.', 'example'),
    c('photo-to-keep', 'Before you ride away.', 'Ask to take a photo to keep.', 'example'),
    c('fill-the-tank', 'You pull in at the pump.', 'Say fill it up.', 'example'),
    c('petrol', 'The needle is on red.', 'Say it’s nearly out of petrol.', 'example'),
    c('flat-tyre', 'It has been wobbling for a kilometre.', 'Say you’ve got a flat tyre.', 'example'),
    c('broken-down', 'You ring the shop from the roadside.', 'Say you’ve broken down here.', 'example'),
    c('return-the-bike', '“How long will you keep it?”', 'Say you’ll return it tomorrow.', 'example'),
    c('drive-slowly', 'Your friend is driving, too fast.', 'Ask them to drive slowly.', 'example'),
  ],
  'eat.allergies': [
    c('didnt-order-this', 'A plate of something lands in front of you.', 'Say you didn’t order this.', 'example'),
    c('not-pork-chicken', 'It is pork. You asked for chicken.', 'Say what you ordered.', 'example'),
    c('gone-cold', 'The soup has sat too long.', 'Say it has gone cold.', 'example'),
    c('not-cooked', 'It is pink in the middle.', 'Say the chicken isn’t cooked.', 'example'),
    c('too-salty', 'One mouthful is enough.', 'Say it’s a bit too salty.', 'example'),
    c('hair-in-it', 'You stop mid-bite.', 'Say there’s a hair in your food.', 'example'),
    c('not-here-yet', 'Everyone else is eating.', 'Say your food hasn’t come yet.', 'example'),
    c('waited-long', 'Forty minutes now.', 'Say you’ve been waiting a long time.', 'example'),
    c('can-you-change-it', 'You would like a different one.', 'Ask if they can change this one.', 'example'),
    c('make-it-again', 'They offer to help.', 'Ask if they can make it again.', 'example'),
    c('bill-is-wrong', 'You count four beers. You had two.', 'Ask if there’s a mistake in the bill.', 'example'),
  ],
  'sounds.softeners': [
    c('im-off-then', 'The evening is over.', 'Say you’re off now, okay?', 'example'),
    c('hang-on', 'You can’t find your wallet.', 'Ask them to hang on a moment.', 'example'),
    c('and-you', '“How are you?”', 'Say you’re well, and ask back.', 'example'),
    c('not-really', '“Is that expensive?” It isn’t.', 'Say it’s not expensive, really.', 'example'),
    c('this-is-the-one', 'They hold up the right bag at last.', 'Say this is the one.', 'example'),
    c('thatll-do', 'They don’t have the blue one.', 'Say this one’s fine too.', 'example'),
    c('maybe-so', '“Is this the right road?” You think so.', 'Say probably, yes.', 'example'),
  ],
};

/** What the other person says to you: never something to say yourself. */
const HEARD_ONLY = new Set(['want-a-bag', 'anything-else', 'friendly-yes']);
/** Topics with situations for some of their words only: the rest are asked by meaning, so every word gets its turn. */
const PART_WRITTEN = new Set(['numbers.days', 'numbers.prices', 'move.fares', 'move.travel', 'people.temples', 'eat.seven-eleven', 'eat.allergies', 'sounds.softeners']);

/** Words in one go. */
export const SAY_SET = 8;

export interface SayWord {
  id: string;
  en: string;
  kind: 'word' | 'phrase';
  example?: { en: string };
}

/** A cue for a word nobody wrote a situation for: its example sentence by meaning, or the word itself. */
export function plainCue(w: SayWord, rand: () => number): Cue {
  const n = /^([\d,]+)\b/.exec(w.en);
  if (n) return { id: w.id, scene: 'On a tag, a door or a ticket.', cue: `Say ${n[1]}.`, say: 'item' };
  const whole = !!w.example && (w.kind === 'word' ? rand() < 0.6 : false);
  const en = whole ? w.example!.en.replace(/[.]$/, '') : w.en.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  return { id: w.id, scene: whole ? 'Say the whole sentence.' : 'One word or phrase.', cue: `“${en[0].toUpperCase()}${en.slice(1)}”`, say: whole ? 'example' : 'item' };
}

/** One go: met words first, weakest first, with the topic's own situations where they exist; the rest topped up with new words. */
export function sayRound(topic: string, words: SayWord[], k: { met: (id: string) => boolean; strength: (id: string) => number }, rand: () => number = Math.random): Cue[] {
  const written = CUES[topic];
  const byId = new Map(words.map((w) => [w.id, w]));
  const own = (written ?? []).filter((x) => byId.has(x.id));
  const rest = !written || PART_WRITTEN.has(topic) ? words.filter((w) => !own.some((x) => x.id === w.id) && !HEARD_ONLY.has(w.id)) : [];
  const pool = [...own, ...rest.map((w) => plainCue(w, rand))]
    .map((x) => ({ x, met: k.met(x.id), s: k.strength(x.id), r: rand() }))
    .sort((a, b) => Number(b.met) - Number(a.met) || a.s - b.s || a.r - b.r)
    .slice(0, SAY_SET);
  return pool.map((p) => ({ x: p.x, r: rand() })).sort((a, b) => a.r - b.r).map((p) => p.x);
}
