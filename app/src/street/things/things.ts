// Soi Khong (ซอยของ), the street of things: what stands on it, left to right, and what each one opens. Both streets are doors
// into the same path, so nothing here has progress of its own. Rects are world px of scenes/soi.webp (2048 x 869), measured
// from the picture; the pavement, the kerb and the scale are the first street's (see ../geometry).

import type { Rect } from '../geometry';

/** Where you can walk here: the tuk-tuk is parked at the far end. */
export const SOI_MIN = 60;
export const SOI_MAX = 1880;

/** The street clock's face in world px: the app draws its hands, at the real time. */
export const CLOCK_FACE = { x: 342.6, y: 410.5, r: 32.4 };

export interface Thing {
  id: string;
  /** on the rail and the label */
  name: string;
  /** a course word for the sign above it, so its Thai is checked and its clip is real */
  sign: string;
  colour: string;
  /** where you stop to use it */
  x: number;
  light: Rect;
  reach: number;
  board: Rect;
  /** what you get good at here */
  note: string;
  topics: string[];
  /** quick things to play, beside the lessons */
  play: { label: string; note: string; to: string }[];
}

export const THINGS: Thing[] = [
  { id: 'shrine', name: 'Spirit house', sign: 'temple', colour: '#FFB45A', x: 196, light: [30, 470, 245, 720], reach: 42, board: [30, 372, 198, 424], note: 'Manners, temples and the polite endings',
    topics: ['sounds.polite', 'people.temples', 'sounds.softeners'], play: [{ label: 'Into the temple', note: 'A conversation', to: '/street/talk/temple-visit' }] },
  { id: 'clock', name: 'Clock', sign: 'what-time', colour: '#F4E7C6', x: 398, light: [258, 470, 430, 715], reach: 42, board: [230, 378, 292, 418], note: 'The time, hour by hour',
    topics: ['numbers.clock', 'numbers.when', 'numbers.past-future'], play: [{ label: 'Make it or miss it', note: 'Read the time, set the dial', to: '/clock?step=use' }, { label: 'Hear the hours', note: 'By ear', to: '/clock?step=hear' }] },
  { id: 'calendar', name: 'Calendar', sign: 'photo', colour: '#DCE6FF', x: 640, light: [474, 470, 676, 712], reach: 42, board: [485, 372, 653, 424], note: 'Days and months, family and compliments',
    topics: ['numbers.days', 'people.family', 'people.compliments'], play: [{ label: 'Friday, then', note: 'A conversation', to: '/street/talk/which-day' }] },
  { id: 'money', name: 'Money booth', sign: 'exchange-money', colour: '#5FE0C4', x: 868, light: [700, 470, 896, 706], reach: 42, board: [712, 372, 880, 424], note: 'Numbers, notes and rates',
    topics: ['numbers.count', 'numbers.prices'], play: [{ label: 'Change some money', note: 'A conversation', to: '/street/talk/change-money' }, { label: 'Any number', note: 'Type it, read it', to: '/numbers' }] },
  { id: 'scales', name: 'Scales', sign: 'market', colour: '#FFC24D', x: 1048, light: [912, 470, 1140, 704], reach: 42, board: [940, 372, 1108, 424], note: 'How much, how many, and which one',
    topics: ['buy.how-much', 'buy.how-many', 'buy.bargain', 'eat.point-order'], play: [{ label: 'Lek’s stall', note: 'Catch the price', to: '/stall?step=hear' }] },
  { id: 'clothes', name: 'Mirror', sign: 'clothes', colour: '#FF6FA8', x: 1258, light: [1156, 470, 1358, 704], reach: 42, board: [1168, 372, 1336, 424], note: 'Clothes and colours, and where it hurts',
    topics: ['buy.clothes', 'buy.symptoms', 'buy.services'], play: [{ label: 'Shopping for clothes', note: 'A conversation', to: '/street/talk/clothes-shop' }] },
  { id: 'radio', name: 'Radio', sign: 'music', colour: '#FF9152', x: 1412, light: [1376, 470, 1580, 704], reach: 42, board: [1395, 372, 1563, 424], note: 'Tones, and ears that catch them',
    topics: ['sounds.tones', 'sounds.tone-pairs', 'sounds.natural'], play: [{ label: 'By ear', note: 'Two minutes, a new mix each time', to: '/ears' }, { label: 'Tone lab', note: 'Two words, one sound', to: '/tone-pairs' }] },
  { id: 'phone', name: 'Phone shop', sign: 'mobile-phone', colour: '#B99BFF', x: 1622, light: [1606, 470, 1800, 690], reach: 42, board: [1623, 372, 1791, 424], note: 'SIMs, phone numbers and calls',
    topics: ['stay.airport', 'stay.problems'], play: [{ label: 'A SIM before the taxi', note: 'A conversation', to: '/street/talk/sim-seven-days' }] },
  { id: 'map', name: 'Tuk-tuk', sign: 'tuk-tuk', colour: '#74B7FF', x: 1840, light: [1834, 470, 2048, 735], reach: 42, board: [1850, 372, 2018, 424], note: 'Which way, and what the signs say',
    topics: ['move.directions', 'move.taxi', 'move.fares', 'move.meter-grab'], play: [{ label: 'Letters', note: 'Read the signs yourself', to: '/letters' }, { label: 'Twenty baht to the market', note: 'A conversation', to: '/street/talk/baht-bus' }] },
];

export const thingOf = (topic: string) => THINGS.find((t) => t.topics.includes(topic));
