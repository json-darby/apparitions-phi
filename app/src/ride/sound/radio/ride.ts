// หัวใจเต้น, "Heartbeat". It has no beginning and no end: it plays the road. The kick is a heart, lub and dub, and every kind
// of street has a chord, a bass and small percussion of its own. A new street starts a new part on the next bar; what speed,
// braking, the tunnel and the bridge do to it happens at the faders, at once.
import { Chorus, Comp, DubTape, Eq, Phase, swing, Verb, Warm, type Song } from './desk';
import { bell, hat, shaker } from './voices';
import { beatOf, BLOCK, drone, dust, hz, iron, slow, stab, sub, thud, TICK } from './club';
import { grid } from './parts';

interface Road { /** two chords, four bars each, and what the bass holds under them */ chords: [string, string]; root: [number, number]; /** where the chord falls, bar by bar: beat and strength */ hits: [number, number][][]; /** the filter's lowest and highest */ cut: [number, number]; hollow: number; len: number; tick: [string, string]; wood: [string, string]; hats: string; shake: string; /** iron on this beat of every eighth bar */ iron: number; low: string }
const R = (o: Partial<Road>): Road => ({ chords: ['F3 Ab3 C4 Eb4 G4', 'F3 Ab3 C4 Eb4'], root: [29, 29], hits: [[[0.75, 1], [2.5, 0.6]], [[0.75, 0.85]]], cut: [480, 1700], hollow: 0.25, len: 0.15, tick: ['...x......x.....', '...x......,x....'], wood: ['................', '................'], hats: 'o...o...o...o..,', shake: 'o,xoo,xoo,xoo,x,', iron: 2.75, low: 'F2 C3 Eb3', ...o });
/** in the order of the ride's scenes */
export const ROADS: Record<string, Road> = {
  // the open street: the plain chord
  street: R({ chords: ['F3 Ab3 C4 Eb4 G4', 'Db3 F3 Ab3 C4 Eb4'], root: [29, 25] }),
  // under the railway: iron, straight and mechanical
  skytrain: R({ chords: ['Eb3 G3 Bb3 C4 F4', 'F3 Ab3 C4 Eb4'], root: [27, 29], hits: [[[0.5, 0.8], [1.25, 1], [3.25, 0.5]], [[1.25, 0.9]]], cut: [620, 2300], hollow: 0.6, tick: ['x..x..x.....x...', 'x..x..x...x.....'], hats: 'o,o,o,o,o,o,o,o,', iron: 1.5 }),
  // the market: wood and hands
  market: R({ chords: ['Bb3 Db4 F4 Ab4', 'Ab3 C4 Eb4 G4'], root: [34, 32], hits: [[[0.75, 1], [1.5, 0.6], [3.75, 0.45]], [[0.75, 0.8], [2.25, 0.6]]], cut: [560, 1900], len: 0.11, tick: ['................', '.............,..'], wood: ['..x..x..x..x..o.', '..x..x..x.o..x..'], shake: 'x,oxx,oxx,oxx,ox' }),
  // neon: tight, dry, close
  neon: R({ chords: ['F3 Ab3 C4 Eb4', 'F3 Ab3 Db4 Eb4'], root: [29, 29], hits: [[[0.75, 1], [1.5, 0.5], [2.25, 0.7], [3.5, 0.4]], [[0.75, 0.9], [2.25, 0.6]]], cut: [520, 2700], hollow: 0.85, len: 0.09, tick: ['..x...x..x....x.', '..x...x..x..x...'], hats: 'o,..o,.,o,..o,.o' }),
  // the bridge: a wide chord and a great deal of air
  bridge: R({ chords: ['Db3 Ab3 C4 Eb4 F4', 'Ab3 C4 Eb4 G4 Bb4'], root: [25, 32], hits: [[[0.75, 1]], [], [[0.75, 0.7]], []], cut: [700, 3000], hollow: 0.1, len: 0.34, tick: ['................', '................'], shake: '..o...o...o...o.', iron: 3.5, low: 'Db2 Ab2 F3' }),
  // the sea front: soft, and slow to answer
  beach: R({ chords: ['Ab3 C4 Eb4 G4 Bb4', 'F3 Ab3 C4 Eb4 G4'], root: [32, 29], hits: [[[0.75, 0.9]], [[2.5, 0.6]]], cut: [520, 1900], hollow: 0.05, len: 0.26, tick: ['................', '..........,.....'], shake: 'x,,,o,,,x,,,o,,,', low: 'Ab2 Eb3 G3' }),
  // the river and the temple: open fifths, and one piece of metal a long way off
  temple: R({ chords: ['F3 C4 G4 Ab4', 'Eb3 Bb3 F4 G4'], root: [29, 27], hits: [[[0.75, 0.9]], [], [[0.75, 0.6], [1.5, 0.35]], []], cut: [420, 1500], hollow: 0.3, len: 0.3, tick: ['................', '................'], wood: ['................', '...........,....'], shake: '................', iron: 0, low: 'F2 C3 G3' }),
  // the tunnel: almost nothing but the pulse and its echo
  tunnel: R({ chords: ['F2 C3 F3 Ab3', 'F2 C3 Eb3 Ab3'], root: [29, 29], hits: [[[0.75, 1]], [[1.5, 0.6], [2.25, 0.4]]], cut: [340, 1100], hollow: 0.7, len: 0.14, tick: ['x.....x.....x...', 'x.....x.........'], hats: 'o...o...o...o...', shake: '................', iron: 1 }),
};
export const SCENE = ['street', 'skytrain', 'market', 'neon', 'bridge', 'beach', 'temple', 'tunnel'] as const;

export const heart: Song = {
  id: 'heart', title: { thai: 'หัวใจเต้น', roman: 'hǔa-jai dtêen', en: 'Heartbeat' }, style: 'Dub techno, played by the road', bpm: 120, home: 41, trim: -4, breathe: 0.15, form: [['road', 9000]],
  play(st) {
    const sr = st.sr, f0 = hz(29), sw = (b: number) => swing(b, 0.54, 0.25), K = thud(sr, f0, { len: 0.12, click: 0.6, drive: 1.1 }), LUB = beatOf(sr, f0, 1), DUB = beatOf(sr, f0 * 0.944, 0.62), CH = [1, 2, 3, 4].map((q) => hat(sr, 0.022, 0.45, 7400, q)), OH = [1, 2].map((q) => hat(sr, 0.1, 0.42, 6600, q + 6)), SH = [1, 2, 3].map((q) => shaker(sr, 0.04, q)), T1 = bell(sr, 1850, 0.07, TICK, 0.0004), W1 = bell(sr, hz(72), 0.2, BLOCK, 0.0006), W2 = bell(sr, hz(77), 0.18, BLOCK, 0.0006), I1 = iron(sr, hz(65) * 1.01), I2 = iron(sr, hz(60) * 0.995);
    const k = st.track('kick', 'kick', { gain: 0.46, tail: 1, fx: [new Eq(sr, [['hp', 28], ['bell', 260, -2, 0.9]])] }), h = st.track('heart', 'heart', { gain: 0.34, tail: 1, fx: [new Eq(sr, [['hp', 30]])] }), b = st.track('sub', 'sub', { gain: 0.34, tail: 1.5, pump: 0.82, fx: [new Eq(sr, [['hp', 27], ['lp', 900]])] });
    const t = st.track('hats', 'tops', { gain: 1.55, tail: 1, pump: 0.15, verb: 0.07, fx: [new Eq(sr, [['hp', 3000], ['lp', 11000]])] }), s = st.track('shaker', 'tops', { gain: 0.9, tail: 1, pan: 0.25, pump: 0.35, verb: 0.06, fx: [new Eq(sr, [['hp', 2600], ['lp', 9500]])] });
    const c = st.track('clicks', 'perc', { gain: 0.95, tail: 1, verb: 0.16, echo: 0.24, fx: [new Eq(sr, [['hp', 420], ['lp', 8000]])] }), i0 = st.track('iron', 'perc', { gain: 0.3, tail: 2, verb: 1.3, echo: 0.5, tone: 2600 });
    const x = st.track('chord', 'stab', { gain: 1.6, tail: 1, pump: 0.2, verb: 0.24, echo: 0.9, fx: [new Warm(1.5, 0.1), new Phase(sr, 0.043, 300, 2600, 0.55, 0.25), new Chorus(sr, 0.33, 0.0019, 0.45), new Eq(sr, [['hp', 150], ['bell', 330, -1.5, 0.9], ['high', 3200, 2]]), new Comp(sr, -16, 2.2, 0.01, 0.16, 1)] }), a = st.track('drone', 'air', { gain: 0.06, tail: 9, pump: 0.45, verb: 0.5, fx: [new Eq(sr, [['hp', 90], ['bell', 250, -2, 0.8]])] }), u = st.track('tape', 'air', { gain: 0.1, tail: 0.5, pump: 0.3 });
    let scene = -1, from = 0, hum = -99;
    return (bar) => {
      const moved = st.scene !== scene; if (moved) { scene = st.scene; from = bar; } const q = ROADS[SCENE[scene] ?? 'street'], i = bar - from, turn = (i >> 2) % 2, two = i % 2, tape = st.rooms.stab?.echo as DubTape | undefined, end = i % 16 === 15;
      grid(st, k, K, end ? 'X...X...X.......' : 'X...X...X...X...', { loose: 0 }); for (let n = 0; n < (end ? 3 : 4); n++) st.push(n); for (const n of [0, 2]) { h.hit(n, LUB); h.hit(n + 0.58, DUB); } // lub, dub
      const m = q.root[turn]; for (const [at, len, up] of two ? [[0.5, 1.1, 0], [2.5, 1.1, 0]] : [[0.5, 1.1, 0], [1.75, 0.5, 0], [3.5, 0.4, turn ? 0 : 3]]) b.hit(sw(at), sub(st, m + up, len));
      grid(st, t, (_v, n) => OH[(n >> 2) % 2], '..X...x...X...x.', { g: 0.62, loose: 2, late: 3 }); if (i >= 2) grid(st, t, (_v, n) => CH[n % 4], q.hats, { g: 0.7, feel: sw, loose: 3 }); s.gain = slow(bar, 16, 0.55, 1.0); grid(st, s, (_v, n) => SH[n % 3], q.shake, { feel: sw, loose: 5, late: 4 });
      grid(st, c, T1, q.tick[two], { feel: sw, late: 8, pan: -0.35, g: 0.8 }); grid(st, c, (_v, n) => (n % 5 === 0 ? W2 : W1), q.wood[two], { feel: sw, late: 5, pan: 0.3, g: 0.5 }); if (i % 8 === 5) i0.hit(sw(q.iron), I1, 0.8, -0.4); if (scene === 1 && i % 4 === 3) i0.hit(sw(3.25), I2, 0.6, 0.5);
      // the filter opens and closes over thirty-two bars, and the tape gives back more just before a part turns over
      const cut = q.cut[0] * Math.pow(q.cut[1] / q.cut[0], 0.5 - 0.5 * Math.cos((Math.PI * 2 * (i + 6)) / 32)) * (1 + 0.1 * Math.sin(bar * 2.4)); if (tape) { tape.back = i % 16 >= 14 ? 0.78 : 0.6; tape.dark = slow(bar, 32, 1500, 2900, 0.1); } x.verb = q.len > 0.25 ? 0.5 : 0.22;
      for (const [at, v] of q.hits[i % q.hits.length]) x.hit(sw(at), stab(st, q.chords[turn], { cut: cut * (0.75 + 0.25 * v), v, len: q.len, res: 1.7, hollow: q.hollow }, bar * 3 + at));
      if (moved || bar - hum >= 8) { hum = bar; a.gain = q.len > 0.25 ? 0.1 : 0.06; a.hit(0, drone(st, q.low, 34, q.len > 0.25 ? 420 : 300, { rate: 0.05 })); } u.hit(0, dust(st, 4));
    };
  },
  rooms: (sr, beat) => ({ tops: { verb: new Verb(sr, 0.9, 0.7, 7000) }, perc: { verb: new Verb(sr, 4.2, 1.4, 3000, 0.03, 300), echo: new DubTape(sr, beat * 0.75, beat * 0.5, 0.5, 2600, 500), pump: 0.2, spill: 0.4 }, stab: { verb: new Verb(sr, 6.5, 1.55, 2500, 0.035, 200), echo: new DubTape(sr, beat * 0.75, beat, 0.6, 2000, 190, 0.0011), pump: 0.42, spill: 0.4 }, air: { verb: new Verb(sr, 7, 1.6, 2200, 0.04, 150), pump: 0.2 } }),
};
