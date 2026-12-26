// The radio: plays the ride's songs, made a few bars ahead by a worker, with every layer on its own fader so that the music
// follows the ride. Speed brings the hats, slowing takes the kick away and leaves the chord and its echo, a brake shuts the
// filter, a tunnel swallows it whole. What the band does comes on the beat; what the road does is heard at once.
import { clamp } from '../dsp';
import { biquad, gain, Knob, Tone } from '../graph';
import type { Echoes } from '../space';
import type { Layer, Song } from './desk';

/** the ride, as the music sees it */
export interface Mood { v: number; rush: number; pressure: number; /** bridge, river: open air */ open: number; tunnel: number; /** a band is playing next to you */ bar: number; /** any other place right beside you */ near: number; moving: boolean; talk: boolean; place: boolean; scene: number; /** how long you have been standing: 0 just stopped, 1 a while */ rest: number }
/** what the radio knows of a song before a note of it is made */
export type Card = Pick<Song, 'id' | 'title' | 'style' | 'bpm' | 'beats'>;
export interface Bar { song: string; run: number; bar: number; n: number; sr: number; layers: [Layer, Float32Array, Float32Array][]; last: boolean }
export interface Ask { do: 'open' | 'more' | 'shut'; run: number; song?: string; sr?: number; scene?: number }
export const LAYERS: Layer[] = ['kick', 'heart', 'sub', 'tops', 'perc', 'stab', 'air'];
/** seconds that every bar runs on into the next, fading, so that the seam can never be heard */
export const LAP = 0.006;
/** seconds of music kept in hand */
export const AHEAD = 4.4;

/** what the ride asks of the band, layer by layer, 0..1.3. Pure, so that it can be tested */
export function band(m: Mood): Record<Layer, number> {
  const go = clamp((m.v - 1) / 8, 0, 1), fast = clamp((m.v - 7) / 9, 0, 1), still = !m.moving || m.place, r = clamp(m.rush, 0, 1), p = clamp(m.pressure, 0, 1), o = clamp(m.open, 0, 1), T = clamp(m.tunnel, 0, 1), room = 1 - 0.92 * clamp(m.bar, 0, 1), by = 1 - 0.38 * clamp(m.near, 0, 1), calm = 1 - (m.scene === 5 || m.scene === 6 ? 0.68 : 0.45) * clamp(m.rest, 0, 1); // by the water, the temple and the sea it all but leaves you alone
  return {
    kick: still ? 0 : (0.5 + 0.5 * go) * (1 - 0.65 * o) * room, heart: (still ? 0.34 * calm : 0.8 + 0.3 * p) * (1 + 0.3 * T) * (1 - 0.6 * clamp(m.bar, 0, 1)), sub: still ? 0 : (0.6 + 0.4 * go) * (1 - 0.35 * o) * room,
    tops: still ? 0 : clamp(0.06 + 0.3 * go + 0.65 * fast + 0.3 * r + 0.25 * p, 0, 1.25) * (1 - 0.3 * o) * (1 - 0.65 * T) * room * by, perc: still ? 0.06 * calm : clamp(0.35 + 0.35 * go + 0.25 * fast + 0.4 * r + 0.3 * p, 0, 1.3) * room * by,
    stab: (still ? 0.6 * calm : 0.82 + 0.18 * go + 0.1 * r) * (1 - 0.55 * clamp(m.bar, 0, 1)) * by, air: still ? (0.7 + 0.5 * o + 0.3 * T) * calm : 0.7 + 0.5 * o + 0.3 * T,
  };
}

/** one song on its way through the faders */
class Deck {
  readonly out: GainNode; readonly pulse: GainNode; readonly faders = new Map<Layer, Knob>(); private ins = new Map<Layer, GainNode>(); private all: Knob[]; /** when the bar after the last one scheduled begins */ next = 0; /** bars waiting for their turn */ wait: Bar[] = []; begun = -1; ended = -1; asked = 0; got = 0; private live = new Set<AudioBufferSourceNode>(); private marks: { t: number; bar: number }[] = [];
  constructor(private ctx: BaseAudioContext, readonly card: Card, readonly run: number, to: AudioNode, heart: AudioNode) { this.out = gain(ctx, 1, to); this.pulse = gain(ctx, 1, heart); this.all = [new Knob(this.out.gain, 1), new Knob(this.pulse.gain, 1)]; for (const l of LAYERS) { const g = gain(ctx, 0.0001, l === 'heart' ? this.pulse : this.out); this.ins.set(l, g); this.faders.set(l, new Knob(g.gain, 0.0001, 0.01)); } }
  get beat() { return 60 / this.card.bpm; } get barLen() { return this.beat * (this.card.beats ?? 4); }
  play(b: Bar) {
    const at = this.next; for (const [l, a, z] of b.layers) { const mono = a === z, f = this.ctx.createBuffer(mono ? 1 : 2, a.length, b.sr); f.getChannelData(0).set(a); if (!mono) f.getChannelData(1).set(z); const s = this.ctx.createBufferSource(); s.buffer = f; s.connect(this.ins.get(l)!); s.start(at); this.live.add(s); s.onended = () => { this.live.delete(s); s.disconnect(); }; }
    if (this.begun < 0) this.begun = at; this.marks.push({ t: at, bar: b.bar }); if (this.marks.length > 16) this.marks.shift(); this.next = at + b.n / b.sr; if (b.last) this.ended = this.next;
  }
  /** beats since the song began */
  beatAt(t: number) { for (let i = this.marks.length - 1; i >= 0; i--) if (this.marks[i].t <= t + 1e-4) return this.marks[i].bar * (this.card.beats ?? 4) + (t - this.marks[i].t) / this.beat; return this.begun < 0 ? -8 : (t - this.begun) / this.beat; }
  /** the first bar line after t */
  line(t: number) { if (this.begun < 0) return t; for (const m of this.marks) if (m.t > t) return m.t; return Math.max(t, this.next); }
  /** seconds of music in hand */
  ahead(t: number) { return (this.begun < 0 ? 0 : Math.max(0, this.next - t)) + this.wait.reduce((a, b) => a + b.n / b.sr, 0); }
  /** the kick and the bass stop on the line, the rest dies away over a bar */
  leave(t: number, over: number) { for (const l of ['kick', 'sub', 'tops', 'heart'] as const) this.faders.get(l)!.to(0, t, 0.03); for (const k of this.all) k.to(0, t, over / 3); for (const s of this.live) { try { s.stop(t + over * 2.2); } catch { /* it has ended */ } } this.wait = []; const { out, pulse } = this; setTimeout(() => { out.disconnect(); pulse.disconnect(); }, Math.max(0, t - this.ctx.currentTime + over * 2.4) * 1000 + 400); }
}

export class Radio {
  private deck: Deck | null = null; private coming: Deck | null = null; private run = 0; private runs = new Map<number, Deck>(); private wanted: string | null = null; private post: ((m: Ask) => void) | null = null; cards: Card[] = [];
  private lp: Tone; private hp: Tone; private hall: Knob; private tape: Knob; private inlet: BiquadFilterNode; private beatN = -1; private dub = 0; private hurt = 0; /** you have arrived: the beat stops and the last chord goes round */ over = -1; private scene = 0;
  /** tells the ride which song has just come on */ onSong: (c: Card) => void = () => {};
  constructor(private ctx: BaseAudioContext, to: AudioNode, private heartTo: AudioNode, echo: Echoes) {
    const hp = biquad(ctx, 'highpass', 20, 0.6, to), lp = biquad(ctx, 'lowpass', 18000, 0.8, hp), h = gain(ctx, 0, echo.hall), w = gain(ctx, 0, echo.tape); this.inlet = lp; this.lp = new Tone(lp.frequency); this.hp = new Tone(hp.frequency); lp.connect(h); lp.connect(w); this.hall = new Knob(h.gain, 0); this.tape = new Knob(w.gain, 0);
  }
  /** `post` reaches whoever makes the bars: a worker in the app, the same code called straight in a render */
  attach(cards: Card[], post: (m: Ask) => void) { this.cards = cards; this.post = post; if (this.wanted) this.put(this.wanted); }
  get song() { return this.wanted; } get playing() { return this.deck?.card ?? null; }
  /** a song by name, or none. It comes in on the next bar line of the one that is playing */
  tune(id: string | null) { if (id === this.wanted) return; this.wanted = id; if (!this.post) return; if (id) this.put(id); else { const t = this.ctx.currentTime; for (const d of this.runs.values()) { this.post({ do: 'shut', run: d.run }); d.leave(t, 0.5); } this.runs.clear(); this.deck = this.coming = null; } }
  private put(id: string) {
    const c = this.cards.find((x) => x.id === id) ?? this.cards[0]; if (!c) return; if (this.coming) { this.post!({ do: 'shut', run: this.coming.run }); this.runs.delete(this.coming.run); this.coming.out.disconnect(); this.coming = null; }
    if (this.deck?.card.id === c.id && this.deck.ended < 0) return; const d = new Deck(this.ctx, c, ++this.run, this.inlet, this.heartTo); this.runs.set(d.run, d); d.asked = 2; this.coming = d; this.post!({ do: 'open', song: c.id, run: d.run, sr: this.ctx.sampleRate, scene: this.scene });
  }
  /** a bar has been made */
  take(b: Bar) { const d = this.runs.get(b.run); if (d) { d.got++; d.wait.push(b); } }
  beatAt(t: number) { return this.deck ? this.deck.beatAt(t) : 0; }

  frame(t: number, dt: number, m: Mood, gas: number, brake: number) {
    this.scene = m.scene; const post = this.post; if (!post || !this.wanted) return; const c = this.coming;
    if (c && c.wait.length >= 2) { const old = this.deck, at = old && old.begun >= 0 && old.ended < 0 ? old.line(t + 0.12) : t + 0.08; c.next = at; this.deck = c; this.coming = null; if (old) { if (old.ended < 0) old.leave(at, Math.min(2.4, old.barLen)); post({ do: 'shut', run: old.run }); this.runs.delete(old.run); } this.beatN = -1; this.set(t, m, 0.02); this.onSong(c.card); }
    const d = this.deck; if (!d) return; if (d.next < t - 0.02 && d.ended < 0) d.next = t + 0.06; // back from a pause: carry on from the same bar
    while (d.wait.length && d.next < t + AHEAD) d.play(d.wait.shift()!); if (d.ended < 0 && d.asked - d.got < 1 && d.ahead(t) < AHEAD) { d.asked++; post({ do: 'more', run: d.run, scene: m.scene }); }
    if (d.ended >= 0 && t > d.ended - 9 && !this.coming) { const k = this.cards.findIndex((x) => x.id === d.card.id), n = this.cards[k + 1] ?? this.cards.find((x) => x.id !== d.card.id) ?? d.card; this.wanted = n.id; this.put(n.id); } // the next one is made while this one dies away
    this.dub = Math.max(0, this.dub - dt / (d.beat * 1.5)); this.hurt = Math.max(0, this.hurt - dt / 2.4); if (this.over >= 0 && t - this.over > 6 && m.v > 4) this.over = -1;
    const b = Math.floor(d.beatAt(t + 0.05)); if (b !== this.beatN) { this.beatN = b; this.set(t, m, d.beat * 0.4); } // on every beat the band looks up and sees how you ride
    // the hand on the filter: open with speed and gas, shut by the brake, under water in the tunnel, knocked out by a crash
    const k = clamp(m.v / 15, 0, 1), sh = clamp(brake, 0, 1) * clamp(m.v / 5, 0, 1), cut = 1300 * Math.pow(13, clamp((m.moving ? 0.34 : 0.26) + 0.56 * k + 0.14 * gas + 0.2 * m.rush, 0, 1)) * Math.pow(0.24, sh) * Math.pow(0.2, m.tunnel) * Math.pow(0.03, this.hurt) * Math.pow(0.4, clamp(m.bar, 0, 1)); this.lp.to(clamp(cut, 200, 18000), dt, sh > 0.3 || this.hurt > 0.8 ? 0.1 : 0.35); this.hp.to(20 + 70 * m.open * (1 - m.tunnel), dt, 0.8);
    this.hall.to(0.4 * m.tunnel + 0.16 * m.open + (this.over >= 0 ? 0.3 : 0), t, 0.25); this.tape.to(clamp(0.5 * this.dub + (this.over >= 0 && t - this.over < d.beat * 2 ? 0.6 : 0), 0, 0.8), t, 0.03);
  }
  private set(t: number, m: Mood, tau: number) { const g = band(m), d = this.deck!, cut = this.dub > 0.3; for (const l of LAYERS) d.faders.get(l)!.to(this.over >= 0 ? (l === 'stab' ? 0.6 : l === 'air' ? 0.9 : l === 'heart' ? 0.3 : 0) : g[l] * (cut && (l === 'kick' || l === 'sub') ? 0.2 : 1), t, Math.max(0.02, tau)); }
  /** something went past your ear: the kick drops out for a beat and the echo catches the chord */
  near(k: number) { if (this.deck) { this.dub = clamp(0.6 + 0.4 * k, 0, 1); this.beatN = -1; } }
  hit() { this.hurt = 1; } end(t: number) { if (this.over < 0) { this.over = t; this.beatN = -1; } } begin() { this.over = -1; this.beatN = -1; }
  stop() { for (const d of this.runs.values()) { this.post?.({ do: 'shut', run: d.run }); d.leave(this.ctx.currentTime, 0.02); } this.runs.clear(); this.deck = this.coming = null; this.wanted = null; }
}
