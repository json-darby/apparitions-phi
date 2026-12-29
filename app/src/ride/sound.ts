// The sound of the ride, made on the device: the soft hum of your scooter, the air, the road, everything that
// passes and where it is, the bars and the temple, and the radio underneath, which follows the way you ride.
// Nothing sounds without something in the scene that makes it: a place, a person, a vehicle, the road, or you. There are no
// timers and no dice here; `trace` hears the cause of every sound that starts, so that a test can hold us to it.
// The only recordings are the course's own Thai voice clips, and everything steps back when one of them speaks.
//
//   air, road, engine ─ own ─┐                 ┌─ walls on both sides throw it back
//   vehicles, bars, people ─ street ─ world ───┴─ water (low-pass) ─ dip (1–4 kHz) ─ duck ─┐
//   radio: a song in seven layers ─ music ─ water ─ duck ──────────────────────────────────┼─ limiter ─ out
//   heartbeat ─ its own duck (it stays when the rest goes under) ──────────────────────────┤
//   game sounds ─ cue ─────────────────────────────────────────────────────────────────────┤
//   the Thai voice ─ to one loudness, clear of the rest ───────────────────────────────────┘

import { bank, make as makeSound, sounds, weight } from './sound/bank';
import { clamp } from './sound/dsp';
import { Bed, biquad, gain, Knob, loop, panner, Tone } from './sound/graph';
import { GROOVE_OF, GROOVES } from './sound/grooves';
import { ROOMS } from './sound/loops';
import { Drive, Motor, SCOOTER, workletSource } from './sound/motor';
import { Radio, type Ask, type Bar, type Card, type Mood } from './sound/radio/radio';
import { Echoes, spaceSource } from './sound/space';

export type ZoneSound = 'street' | 'skytrain' | 'market' | 'neon' | 'bridge' | 'beach' | 'temple' | 'tunnel';
export type EmitterKind = 'car' | 'van' | 'bus' | 'songthaew' | 'tuktuk' | 'rider' | 'couple' | 'courier' | 'train' | 'bar' | 'food' | 'shop' | 'spa' | 'temple' | 'sea' | 'water' | 'crowd' | 'idle' | 'coffee' | 'pharmacy' | 'hotel';
/** metres from the listener: x right, y up, z forward; the velocity is relative to the listener too */
export interface Emitter { id: number; kind: EmitterKind; x: number; y: number; z: number; vx: number; vz: number; seed: number; /** how big it is: a kitchen in a small soi is one cook, not a market. 1 when not given */ size?: number }
export interface SoundFrame { t: number; dt: number; /** m/s */ v: number; gas: number; brake: number; /** radians, right is positive */ lean: number; wet: number; zones: Partial<Record<ZoneSound, number>>; /** metres to the nearest wall or parked row, left and right */ walls: [number, number]; /** excitement 0..1 */ rush: number; /** time running out 0..1 */ pressure: number; paused: boolean; emitters: Emitter[] }
export type Moment = 'near' | 'scrape' | 'hit' | 'bump' | 'joint' | 'splash' | 'horn' | 'ask' | 'form' | 'heard' | 'huh' | 'turn' | 'wrong' | 'goal' | 'arrive' | 'tick' | 'start';
export interface MomentOptions { /** -1 left .. 1 right */ side?: number; /** m/s */ speed?: number }
/** why a sound began: what made it, where it was, and how far */
export interface Cause { t: number; sound: string; by: string; id?: number; d?: number; /** -1 left .. 1 right */ side?: number }
export type Place = 'spa' | 'hotel' | 'apartment' | 'coffee' | 'bar' | 'temple' | 'market' | 'pharmacy' | 'beach';

/** how loud the radio is under the ride */
const MUSIC = 0.5;
const SCENES: ZoneSound[] = ['street', 'skytrain', 'market', 'neon', 'bridge', 'beach', 'temple', 'tunnel'];
const VOICES = 10, SPEED_OF_SOUND = 343, DOPPLER = 1.15;
/** loop, loudness, metres at which it has halved, brightness up close (Hz), extra speed-to-pitch, moving thing */
interface Kind { loop: string; g: number; ref: number; top: number; rate: number; moves: boolean }
const KIND: Record<EmitterKind, Kind> = {
  car: { loop: 'car', g: 0.62, ref: 3.2, top: 7000, rate: 1, moves: true }, van: { loop: 'car', g: 0.72, ref: 3.4, top: 5200, rate: 0.86, moves: true }, bus: { loop: 'bus', g: 0.8, ref: 5, top: 6000, rate: 1, moves: true }, songthaew: { loop: 'songthaew', g: 0.85, ref: 3.8, top: 7000, rate: 1, moves: true }, tuktuk: { loop: 'tuktuk', g: 0.7, ref: 4, top: 9000, rate: 1, moves: true },
  rider: { loop: 'scooter', g: 0.42, ref: 3, top: 8000, rate: 1, moves: true }, couple: { loop: 'scooter', g: 0.42, ref: 3, top: 8000, rate: 0.93, moves: true }, courier: { loop: 'scooter', g: 0.48, ref: 3, top: 8000, rate: 1.08, moves: true },
  train: { loop: 'train', g: 2, ref: 11, top: 7000, rate: 1, moves: false }, bar: { loop: '', g: 1.15, ref: 7, top: 9000, rate: 1, moves: false }, food: { loop: 'food', g: 2.6, ref: 4.4, top: 11000, rate: 1, moves: false }, shop: { loop: 'shop', g: 1.5, ref: 4.6, top: 5000, rate: 1, moves: false }, spa: { loop: 'spa', g: 3.4, ref: 5.4, top: 9000, rate: 1, moves: false },
  temple: { loop: 'temple', g: 2.2, ref: 9, top: 9000, rate: 1, moves: false }, sea: { loop: 'sea', g: 1, ref: 14, top: 8000, rate: 1, moves: false }, water: { loop: 'water', g: 0.7, ref: 7, top: 5000, rate: 1, moves: false }, crowd: { loop: 'crowd', g: 1.3, ref: 5, top: 6000, rate: 1, moves: false }, idle: { loop: 'idle', g: 0.4, ref: 2.8, top: 8000, rate: 1, moves: false },
  coffee: { loop: 'coffee', g: 2.8, ref: 5, top: 9000, rate: 1, moves: false }, pharmacy: { loop: 'pharmacy', g: 2.8, ref: 5, top: 8000, rate: 1, moves: false }, hotel: { loop: 'hotel', g: 5, ref: 6.5, top: 8000, rate: 1, moves: false },
};
/** what you hear when you have stopped: loops and how loud */
const PLACES: Record<Place, [name: string, g: number][]> = { spa: [['spa', 0.3]], hotel: [['hotel', 0.62]], apartment: [['flat', 0.7]], coffee: [['coffee', 0.5]], pharmacy: [['pharmacy', 0.55]], bar: [['reggae', 0.36], ['crowd', 0.16]], temple: [['temple', 0.85]], market: [['crowd', 0.28], ['food', 0.32]], beach: [['sea', 0.36]] };

/** a place with a door: it swells as you come up to it and is gone soon after. The sea, the river and a temple bell carry */
const reach = (k: EmitterKind) => !KIND[k].moves && k !== 'sea' && k !== 'water' && k !== 'temple' && k !== 'train';
/** how loud, how bright and on which side something is, from where it stands. Nothing else decides it, so a place is always heard the same way */
export function heard(e: Emitter, my = 0, shut = 0) {
  const k = KIND[e.kind], door = reach(e.kind), d = Math.max(k.moves ? 1.6 : 0.9, Math.hypot(door ? e.x * 0.5 : e.x, e.y, e.z)); /* a door across a wide street is still a door: what tells you that you are passing it is how fast it comes and goes. however close it squeezes past, it swells, it does not shout */
  let g = (k.g / (1 + Math.pow(d / k.ref, door ? 1.9 : 1.42))) * 1.25 * (e.size ?? 1) * Math.exp(-d / 95), f = 500 + k.top * Math.exp(-d / 26), pan = (e.x / Math.hypot(e.x, e.z, 1.1)) * 0.9; if (e.z < 0) f *= 0.72; const own = Math.hypot(e.vx, e.vz + my);
  if (k.moves) g *= 0.5 + 0.5 * Math.min(1.3, own / 12); // a standing car is only an engine
  if (e.kind === 'bar') { const door = Math.exp(-Math.pow(e.z / 9, 2)) * Math.exp(-Math.max(0, Math.abs(e.x) - 6) / 9); f = 210 + 260 * Math.exp(-d / 30) + 7600 * door * door; g *= 0.62 + 0.75 * door; } // bass through the wall, the band through the door
  if (e.kind === 'sea') pan *= 0.6; g *= 1 - 0.7 * shut;
  return { g, f, pan, d, own };
}
/** one of the ten things you can hear at once */
class Voice {
  id = -1; kind: EmitterKind = 'car'; seen = 0; score = 0; x = 0; z = 0; private src: AudioBufferSourceNode | null = null; private fade: GainNode | null = null; private lp: BiquadFilterNode; private f: Tone; private g: Knob; private p: Knob; private rate: Knob | null = null; private base = 1; private free = 0; private when = 0; whooshed = false; rang = false;
  constructor(private ctx: BaseAudioContext, to: AudioNode) { const p = panner(ctx, 0, to), g = gain(ctx, 0, p); this.lp = biquad(ctx, 'lowpass', 2000, 0.5, g); this.f = new Tone(this.lp.frequency); this.g = new Knob(g.gain, 0, 0.01); this.p = new Knob(p.pan, 0, 0.01); }
  get input() { return this.lp; }
  busy(t: number) { return this.id >= 0 || t < this.free; }
  take(e: Emitter, b: AudioBuffer, t: number, from: number, base: number) {
    this.id = e.id; this.kind = e.kind; this.whooshed = e.z < 0; this.rang = false; this.base = base; const f = gain(this.ctx, 0, this.lp); f.gain.setValueAtTime(0, t); f.gain.linearRampToValueAtTime(1, t + 0.18); this.fade = f; this.src = loop(this.ctx, b, f, t, from, base); this.rate = new Knob(this.src.playbackRate, base, 0.0015); this.place(e, t, 0, 0, true);
  }
  /** the physics: nearer is louder and brighter, approach is higher, behind you and through a helmet is duller */
  place(e: Emitter, t: number, my: number, shut: number, first = false) {
    const k = KIND[e.kind], { g, f, pan, d, own } = heard(e, my, shut); this.x = e.x; this.z = e.z;
    const vr = (e.x * e.vx + e.z * e.vz) / d, dop = SPEED_OF_SOUND / (SPEED_OF_SOUND + clamp(vr * DOPPLER, -90, 120)), eng = k.moves ? 0.72 + 0.28 * Math.min(1.5, own / 12) : 1, r = this.base * dop * eng;
    if (first) { this.g.jump(g, t); this.f.jump(f); this.p.jump(pan, t); this.rate!.jump(r, t); } else { this.g.to(g, t, 0.028); this.f.to(f, this.gap(t), 0.035); this.p.to(pan, t, 0.03); this.rate!.to(r, t, 0.03); }
  }
  private gap(t: number) { const d = clamp(t - this.when, 0.001, 0.1); this.when = t; return d; }
  drop(t: number, tau = 0.05) { if (this.id < 0) return; this.id = -1; this.free = t + tau * 7; const s = this.src!, f = this.fade!; f.gain.cancelScheduledValues(t); f.gain.setTargetAtTime(0, t, tau); s.stop(t + tau * 9); s.onended = () => f.disconnect(); this.src = null; this.fade = null; }
}

/** the engine when there is no audio worklet: loops of the same engine at six speeds, open and shut */
class Fallback {
  private set: { rpm: number; load: number; g: Knob; s: AudioBufferSourceNode; r: Knob }[] = [];
  constructor(ctx: BaseAudioContext, to: AudioNode) {
    for (const rpm of [1900, 2800, 3800, 5000, 6200, 7600]) for (const load of [0.05, 0.85]) { const sr = ctx.sampleRate, cycles = Math.round((0.75 * rpm) / 120), n = Math.round((cycles * 120 * sr) / rpm), x = 1536, m = new Motor(SCOOTER, sr, rpm), d = new Float32Array(n + x), st = { rpm, load, road: 0, brake: 0, squeak: 0, alive: 1 }; m.run(new Float32Array(Math.round((sr * 240) / rpm)), st); for (let i = 0; i < d.length; i += 512) m.run(d.subarray(i, Math.min(d.length, i + 512)), st); const b = ctx.createBuffer(1, n, sr), o = b.getChannelData(0); for (let i = 0; i < n; i++) o[i] = i < x ? d[i] * (i / x) + d[n + i] * (1 - i / x) : d[i]; const g = gain(ctx, 0, to), s = loop(ctx, b, g, ctx.currentTime); this.set.push({ rpm, load, g: new Knob(g.gain, 0), s, r: new Knob(s.playbackRate, 1, 0.001) }); }
  }
  run(t: number, rpm: number, load: number, alive: number) { const R = [1900, 2800, 3800, 5000, 6200, 7600]; let i = 0; while (i < 4 && rpm > R[i + 1]) i++; const u = clamp((rpm - R[i]) / (R[i + 1] - R[i]), 0, 1), l = clamp((load - 0.05) / 0.8, 0, 1); for (const q of this.set) { const a = q.rpm === R[i] ? Math.cos((u * Math.PI) / 2) : q.rpm === R[i + 1] ? Math.sin((u * Math.PI) / 2) : 0, b = q.load > 0.5 ? Math.sin((l * Math.PI) / 2) : Math.cos((l * Math.PI) / 2); q.g.to(a * b * alive, t, 0.03); q.r.to(rpm / q.rpm, t, 0.03); } }
  stop() { for (const q of this.set) q.s.stop(); }
}

const modules = new WeakMap<BaseAudioContext, Promise<void>>();
function worklet(ctx: BaseAudioContext) { let p = modules.get(ctx); if (!p) { const url = URL.createObjectURL(new Blob([workletSource(), spaceSource()], { type: 'text/javascript' })); p = ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)); modules.set(ctx, p); } return p; }

export class RideSound {
  readonly ctx: BaseAudioContext; ready: Promise<void>;
  /** the separate layers, for mixing and measuring */
  readonly buses: Record<'engine' | 'air' | 'road' | 'street' | 'beds' | 'echo' | 'music' | 'heart' | 'cue' | 'voice' | 'place', GainNode>;
  private master: Knob; private own: GainNode; private world: GainNode; private bank = sounds(); private dead = false; private live = false;
  private water: Tone; private dip: Tone; private duck: Knob; private mWater: Tone; private mDuck: Knob; private hDuck: Knob; private cDuck: Knob; private pDuck: Knob; private vIn: GainNode; private talkEnd = 0; private hush = false; private wantMusic: boolean; private wanted: string | null; private mOn: Knob; private hOn: Knob; private tapeCue: Knob; private hallIn: Knob; private slapIn: Knob; private echoes: Echoes;
  private engGain: Knob; private engNode: AudioWorkletNode | null = null; private gate: AudioWorkletNode | null = null; private eng: Knob[] = []; private fall: Fallback | null = null; private drive = new Drive(); private alive = 0; private catchAt = -1; private blip = 0; private stopped = false;
  private air: { low: Bed; mid: Bed; hiss: Bed; dry: Bed; wet: Bed } | null = null; private beds = new Map<string, Bed>(); private side: { d: Knob; g: Knob; last: number; far: number; at: number }[] = [];
  private voices: Voice[] = []; private order: { e: Emitter | null; s: number }[] = Array.from({ length: VOICES }, () => ({ e: null, s: 0 })); private tickN = 0; private bar = 0; /** how close the nearest place is, 0..1 */ private beside = 0; private still = 0; private radio: Radio; private press: Worker | null = null; /** hears the cause of every sound that starts */ trace: ((c: Cause) => void) | null = null; private z: Record<string, number> = {}; private alone = false; private outside: Knob; private odd = 1; /** the last thing the game told us had happened */ private moments = ''; private lastLean = 0; private leanAt = 0; private clock = 0; private here: Place | null = null; private hereBeds: Bed[] = []; private hereIn: Knob; private clips = new Map<string, Promise<AudioBuffer>>(); private speaking: { s: AudioBufferSourceNode; g: GainNode } | null = null; private ups = new WeakMap<AudioBuffer, number>(); 
  private mood: Mood = { v: 0, rush: 0, pressure: 0, open: 0, tunnel: 0, bar: 0, near: 0, moving: false, talk: false, place: false, scene: 0, rest: 0 };

  constructor(ctx: BaseAudioContext, o: { /** which song, or none */ tune?: string | null } = {}) {
    this.ctx = ctx; this.wanted = o.tune === undefined ? 'heart' : o.tune; this.wantMusic = !!this.wanted; const t = ctx.currentTime;
    const out = gain(ctx, 0, ctx.destination), last = gain(ctx, 1); this.master = new Knob(out.gain, 0);
    const pre = gain(ctx, 1.1, last), outside = gain(ctx, 1, pre), duck = gain(ctx, 1, outside), dip = biquad(ctx, 'peaking', 1900, 0.55, duck, 0), water = biquad(ctx, 'lowpass', 18000, 0.5, dip); this.world = gain(ctx, 1, water); this.water = new Tone(water.frequency); this.dip = new Tone(dip.gain); this.duck = new Knob(duck.gain, 1); this.outside = new Knob(outside.gain, 1);
    // the echoes: walls of a street, one great dark hall, and the tape
    const echo = gain(ctx, 1, this.world), tapeOut = gain(ctx, 1), echoes = (this.echoes = new Echoes(ctx, echo, tapeOut)), { hall, slap } = echoes;
    const music = gain(ctx, 1), mw = biquad(ctx, 'lowpass', 18000, 0.5), md = gain(ctx, 1, pre), on = gain(ctx, 1, mw); music.connect(on); mw.connect(md); this.mWater = new Tone(mw.frequency); this.mDuck = new Knob(md.gain, 1); this.mOn = new Knob(on.gain, 1); const hd = gain(ctx, 1, pre), hOn = gain(ctx, 1, hd), heart = gain(ctx, 0.6, hOn); this.hDuck = new Knob(hd.gain, 1); this.hOn = new Knob(hOn.gain, 1); const cd = gain(ctx, 1, pre), cue = gain(ctx, 1, cd); this.cDuck = new Knob(cd.gain, 1);
    cue.connect(gain(ctx, 0.16, hall)); const pd = gain(ctx, 1, pre), place = gain(ctx, 1, pd), hin = gain(ctx, 0, place); this.pDuck = new Knob(pd.gain, 1); this.hereIn = new Knob(hin.gain, 0);
    // the voice: rumble off, a little presence, always one loudness, no room round it
    const vo = gain(ctx, 1, pre), pres = biquad(ctx, 'peaking', 2700, 0.8, vo, 2.5); this.vIn = gain(ctx, 1, biquad(ctx, 'highpass', 110, 0.6, pres));
    this.own = gain(ctx, 1, this.world); const engine = gain(ctx, 0, this.own), airBus = gain(ctx, 1, this.own), street = gain(ctx, 0.4, this.world), beds = gain(ctx, 1.6, this.world); /* traffic goes by; it never sits on top of your own bike */ this.engGain = new Knob(engine.gain, 0);
    const send = gain(ctx, 0, hall), sl = gain(ctx, 0.1, slap); for (const b of [this.own, street, beds]) { b.connect(send); b.connect(sl); } this.hallIn = new Knob(send.gain, 0); this.slapIn = new Knob(sl.gain, 0.1);
    this.buses = { engine, air: airBus, road: gain(ctx, 1, this.own), street, beds, echo, music, heart, cue, voice: vo, place };
    this.air = { low: new Bed(ctx, 'buffet', this.bank, airBus, 0.8), mid: new Bed(ctx, 'rush', this.bank, airBus, 0.75), hiss: new Bed(ctx, 'hiss', this.bank, airBus, 0.8), dry: new Bed(ctx, 'tyre', this.bank, airBus, 0, 1, 0.3), wet: new Bed(ctx, 'spray', this.bank, airBus, 0.7, 1, 0.71) };
    // your own noise comes back off whatever you ride past
    for (const s of [-1, 1]) { const p = panner(ctx, s * 0.85, this.world), g = gain(ctx, 0, p), hp = biquad(ctx, 'highpass', 420, 0.5, g), d = ctx.createDelay(0.12); d.delayTime.value = 0.03; d.connect(hp); this.own.connect(d); this.side.push({ d: new Knob(d.delayTime, 0.03, 0.01), g: new Knob(g.gain, 0, 0.02), last: 20, far: 6, at: 0 }); }
    for (let i = 0; i < VOICES; i++) this.voices.push(new Voice(ctx, street));
    const tapeC = gain(ctx, 0, this.echoes.tape); cue.connect(tapeC); this.tapeCue = new Knob(tapeC.gain, 0); tapeOut.connect(music); this.radio = new Radio(ctx, gain(ctx, MUSIC, music), gain(ctx, MUSIC / 0.6, heart), echoes); this.radio.onSong = (c) => this.onSong(c); this.radio.tune(this.wanted);
    this.ready = (async () => {
      const w = 'audioWorklet' in ctx && typeof AudioWorkletNode !== 'undefined' && typeof Blob !== 'undefined' ? worklet(ctx).then(() => true, () => false) : Promise.resolve(false); await bank(ctx); const ok = await w; if (this.dead) return;
      if (ok) { const e = new AudioWorkletNode(ctx, 'phi-motor', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { shape: SCOOTER } }); e.connect(engine); this.engNode = e; this.eng = ['rpm', 'load', 'road', 'brake', 'squeak', 'alive'].map((k) => new Knob((e.parameters as unknown as Map<string, AudioParam>).get(k)!, k === 'rpm' ? 1900 : 0, 0.0005)); } else this.fall = new Fallback(ctx, engine);
      if (ok) { const n = new AudioWorkletNode(ctx, 'phi-top', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }); last.connect(n); n.connect(out); this.gate = n; }
      else { const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 4; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12; last.connect(lim); lim.connect(gain(ctx, 0.7, out)); }
      echoes.start(ok); this.live = true; this.setMusic(ctx.currentTime); await this.tuneIn();
    })(); this.engGain.to(1, t, 0.3);
  }

  on(v: boolean) { this.master.to(v ? 1 : 0, this.ctx.currentTime, v ? 0.3 : 0.05); }
  /** the songs there are, and one of them by name; null is off */
  /** choosing a song while paused: the music as you will hear it, and nothing else */
  solo(v: boolean) { this.alone = v; this.outside.to(v ? 0 : 1, this.ctx.currentTime, 0.1); if (v) this.on(true); }
  get songs(): Card[] { return this.radio.cards; } onSong: (c: Card) => void = () => {};
  tune(id: string | null) { this.wantMusic = !!id; if (id) this.wanted = id; this.setMusic(this.ctx.currentTime); this.radio.tune(id); }
  music(v: boolean) { this.tune(v ? this.wanted ?? 'heart' : null); }
  /** the songs are made in a worker, a few bars ahead; in a render, and where there is no worker, right here */
  private async tuneIn() {
    const here = async (now: boolean) => { const p = await import('./sound/radio/press'); if (this.dead) return; this.radio.attach(p.cards(), (m: Ask) => { const go = () => { for (const b of p.press(m)) this.radio.take(b); }; if (now) go(); else setTimeout(go, 0); }); };
    if ('startRendering' in this.ctx) return here(true); if (typeof Worker === 'undefined') return here(false);
    try { const w = new Worker(new URL('./sound/radio/press.worker.ts', import.meta.url), { type: 'module' }); this.press = w; w.onerror = () => { w.terminate(); if (this.press === w && !this.radio.cards.length) { this.press = null; void here(false); } }; w.onmessage = (e: MessageEvent<Bar | Card[]>) => { if (this.dead) return; if (Array.isArray(e.data)) this.radio.attach(e.data, (m) => w.postMessage(m)); else this.radio.take(e.data); }; } catch { return here(false); }
  }
  private setMusic(t: number) { const v = this.wantMusic ? 1 : 0; this.mOn.to(v, t, 0.4); this.hOn.to(v, t, 0.25); }
  /** the phone's own microphone is open: nearly everything goes, so that it hears the learner and not the street */
  listen(v: boolean) { this.hush = v; this.balance(this.ctx.currentTime, v ? 0.05 : 0.35); }

  private bed(name: string, v: number, t: number, tau = 0.6, rate = 1) { let b = this.beds.get(name); if (!b) { if (v <= 0.001) return; b = new Bed(this.ctx, name, this.bank, this.buses.beds, name === 'city' ? 0.9 : 0.75, rate, 0.37); this.beds.set(name, b); this.trace?.({ t, sound: name, by: name === 'city' ? 'the city, far off' : `riding through the ${name === 'cables' ? 'bridge' : 'tunnel'}` }); } b.set(v, t, tau); }
  /** every fader that depends on who is speaking */
  private balance(t: number, tau: number, dt = 1 / 60) {
    const talk = t < this.talkEnd, hush = this.hush, p = this.here, off = this.stopped && !this.alone;
    this.duck.to(hush ? 0.03 : talk ? 0.2 : off ? 0.22 : p ? 0.42 : 1, t, tau); this.dip.to(talk && !hush ? -9 : 0, dt, tau); this.water.to(hush ? 1500 : off ? 900 : p ? 620 : talk ? 5200 : 18000, dt, tau);
    this.mDuck.to(hush ? 0.012 : talk ? 0.34 : p ? 0.4 : off ? 0.5 : 1, t, tau); this.mWater.to(hush ? 300 : talk ? 260 : p ? 700 : off ? 700 : 18000, dt, tau); this.hDuck.to(hush ? 0.12 : talk ? 0.62 : p ? 0.35 : off ? 0.4 : 1, t, tau); this.cDuck.to(hush ? 0.25 : talk ? 0.45 : 1, t, tau); this.pDuck.to(hush ? 0.03 : talk ? 0.16 : 1, t, tau);
  }

  frame(f: SoundFrame) {
    if (!this.live || this.dead) return; const t = this.ctx.currentTime, dt = clamp(f.dt || 1 / 60, 0.001, 0.1), v = Math.max(0, f.v), k = v / 22, Z = this.z; this.clock += dt; this.tickN++;
    for (const n of ['street', 'skytrain', 'market', 'neon', 'bridge', 'beach', 'temple', 'tunnel'] as const) { const w = f.zones[n] ?? 0; Z[n] = (Z[n] ?? 0) + (w - (Z[n] ?? 0)) * (1 - Math.exp(-dt / 0.35)); }
    this.stopped = f.paused; this.balance(t, t < this.talkEnd ? 0.06 : 0.4, dt); const tun = Z.tunnel, open = 1 - tun;
    // engine
    let gas = f.paused ? 0 : clamp(f.gas, 0, 1); if (this.blip > 0) { this.blip -= dt; gas = Math.max(gas, 0.3); } if (this.catchAt >= 0) { if (t >= this.catchAt) { this.catchAt = -1; this.blip = 0.26; } else this.alive = 0; }
    this.still = v < 0.3 && gas < 0.02 ? this.still + dt : 0; const nap = clamp((this.still - 2.5) / 4, 0, 1), run = this.catchAt < 0 && !this.here ? (this.still > 11 ? 0 : 1 - 0.62 * nap) : 0; /* it settles when you stop, and after a while it switches itself off, as they do */ this.alive += (run - this.alive) * (1 - Math.exp(-dt / (run ? 0.22 : 0.3))); if (this.catchAt >= 0) this.alive = 0; const rpm = this.drive.step(dt, v, gas, f.brake), load = this.drive.load, squeak = f.brake > 0.25 && v < 5 && v > 0.25 ? Math.min(1, f.brake) * Math.min(1, (5 - v) / 2) * Math.min(1, v) * 0.8 : 0;
    if (this.eng.length) { const e = this.eng; e[0].to(rpm, t, 0.018); e[1].to(load, t, 0.02); e[2].to(v, t, 0.05); e[3].to(f.brake, t, 0.05); e[4].to(squeak, t, 0.05); e[5].to(this.alive, t, 0.015); } else this.fall?.run(t, rpm, load, this.alive);
    this.engGain.to(0.235 - 0.026 * Math.min(1, k), t, 0.12); // under the music, always: the air says how fast you are going
    // air: its power grows with the cube of speed, and it shoves
    const A = this.air!, wind = Math.pow(k, 1.55), shelter = 1 - 0.5 * tun, turn = Math.abs(f.lean); A.low.set(0.034 * wind * shelter * (1 + 0.25 * turn), t, 0.35); A.mid.set(0.02 * wind * shelter, t, 0.35); A.hiss.set(0.0015 * Math.pow(k, 2) * shelter, t, 0.4); A.mid.rateTo(0.66 + 0.2 * Math.min(1.3, k), t); // a breath of air behind everything, never a gale
    A.dry.set(0.075 * Math.pow(k, 0.95) * (1 - 0.5 * f.wet) * (1 + 0.7 * turn), t, 0.07); A.wet.set(0.01 * f.wet * Math.min(1.2, k), t, 0.2); // a wet road, not rain
    const lean = (f.lean - this.lastLean) / dt; this.lastLean = f.lean; if (Math.abs(lean) > 1.6 && t > this.leanAt && v > 1 && v < 14) { this.leanAt = t + 1.4; this.shot('creak', { g: 0.1, rate: lean > 0 ? 1.06 : 0.94, to: this.buses.road, by: 'you lean' }); }
    // walls: how close, how suddenly
    for (let i = 0; i < 2; i++) { const s = this.side[i], d = clamp(f.walls[i], 0.25, 25), near = 1 / (1 + Math.pow(d / 1.7, 1.6)); s.far += (d - s.far) * (1 - Math.exp(-dt / 0.9)); s.d.to(clamp((2 * s.far) / SPEED_OF_SOUND, 0.006, 0.11), t, 0.12); // the distance glides, or everything thrown back would bend in pitch at each parked car: loudness does the whoosh
      s.g.to(near * (1.15 + 0.4 * tun), t, 0.018); const was = 1 / (1 + Math.pow(s.last / 1.7, 1.6)); if (near - was > 0.1 && t > s.at && v > 5) { s.at = t + 0.09; this.shot('pole', { g: Math.min(0.09, (near - was) * 0.16 * Math.pow(k, 1.2)) * 0.75, pan: i ? 0.85 : -0.85, rate: 0.72 + 0.4 * k, to: this.buses.road, by: `wall ${d.toFixed(1)} m` }); } s.last += (d - s.last) * (d < s.last ? 0.6 : 0.25); }
    this.pool(f, t, v, tun);
    // where you are
    const hum = f.paused ? 0.5 : 1; this.bed('city', 0.011 * open * hum, t, 0.8); /* the city itself, a long way off: the only thing with no door of its own */ this.bed('cables', Z.bridge * 0.09 * Math.min(1, k) * hum, t, 0.7); this.bed('buffet', tun * (0.02 + 0.08 * k) * hum, t, 0.3, 0.71); // the stays of the bridge as you ride through them, and the air of the tunnel
    this.hallIn.to(0.9 * tun + 0.05 * Z.temple + 0.035 * Z.skytrain, t, 0.12); this.slapIn.to(0.09 + 0.1 * Z.neon + 0.12 * Z.skytrain + 0.06 * Z.market - 0.06 * Z.bridge - 0.05 * Z.beach, t, 0.4);
    // the radio
    const m = this.mood; m.v = v; m.rush = f.rush; m.pressure = f.pressure; m.open = Math.min(1, Z.bridge + 0.45 * Z.temple); m.tunnel = tun; m.bar = this.here === 'bar' ? 1 : this.bar; m.near = this.beside; m.moving = v > 1.2; m.rest = clamp((this.still - 3) / 8, 0, 1); m.talk = t < this.talkEnd; m.place = !!this.here; let top = 0; SCENES.forEach((n, i) => { if ((Z[n] ?? 0) > Math.max(0.5, top)) { top = Z[n]; m.scene = i; } }); this.radio.frame(t, dt, m, gas, f.brake);
    this.tapeCue.to(this.wantMusic && !this.hush && t > this.talkEnd ? 0.2 : 0, t, 0.3);
  }

  /** gives the ten voices to the things that matter most, and moves them */
  private pool(f: SoundFrame, t: number, my: number, tun: number) {
    const O = this.order, n = f.emitters.length; for (const o of O) { o.e = null; o.s = 0; } let bar = 0, near = 0;
    for (let i = 0; i < n; i++) { const e = f.emitters[i], k = KIND[e.kind]; if (!k) continue; const d = Math.hypot(e.x, e.y, e.z); if (d > 110) continue; let s = k.g / (1 + Math.pow(d / k.ref, 1.42)); if (reach(e.kind)) near = Math.max(near, Math.exp(-Math.pow(d / 13, 2))); if (e.kind === 'bar') bar = Math.max(bar, Math.exp(-Math.pow(d / 13, 2))); for (const v of this.voices) if (v.id === e.id) { s *= 1.4; break; } if (s <= O[VOICES - 1].s) continue; let j = VOICES - 1; while (j > 0 && O[j - 1].s < s) { O[j].s = O[j - 1].s; O[j].e = O[j - 1].e; j--; } O[j].s = s; O[j].e = e; }
    this.bar += (bar - this.bar) * 0.04; this.beside += (near - this.beside) * 0.05; for (const v of this.voices) v.seen = 0;
    for (const o of O) if (o.e) for (const v of this.voices) if (v.id === o.e.id) v.seen = 1; for (const v of this.voices) if (!v.seen && v.id >= 0) v.drop(t, 0.07);
    for (let q = 0; q < VOICES; q++) {
      const e = O[q].e; if (!e) break; let v: Voice | null = null; for (const w of this.voices) if (w.id === e.id) { v = w; break; }
      if (!v) { for (const w of this.voices) if (!w.busy(t)) { v = w; break; } if (!v) continue; const k = KIND[e.kind], frac = Math.abs(Math.sin(e.seed * 91.7 + e.id * 0.37)); let name = k.loop, rate = k.rate * (0.94 + 0.12 * frac), from = frac; if (e.kind === 'bar') name = GROOVE_OF[Math.floor(frac * 6.999)]; if (!k.moves) rate = 1; /* a place is always itself: the same band, from the same bar, each time you come by */ const b = this.bank.get(name); if (b) { v.take(e, b, t, from, rate); this.trace?.({ t, sound: name, by: e.kind, id: e.id, d: Math.hypot(e.x, e.z), side: Math.sign(e.x) }); } continue; }
      if (((this.tickN + q) & 1) === 0 || Math.abs(e.z) < 9) v.place(e, t, my, tun > 0.6 && !KIND[e.kind].moves ? 1 : 0);
      // the slap of air as something goes by, a breath before it is level with you
      if (KIND[e.kind].moves) { const c = e.vz; if (!v.whooshed && e.z + c * 0.15 < 0 && c < -4 && Math.abs(e.x) < 5) { v.whooshed = true; const big = e.kind === 'bus' ? 1.7 : e.kind === 'van' || e.kind === 'songthaew' ? 1.2 : KIND[e.kind].loop === 'scooter' ? 0.6 : 1; this.shot('pass', { g: Math.min(0.13, (0.085 * big * Math.pow(-c / 20, 1.3)) / (1 + Math.pow(e.x / 1.7, 2))), pan: clamp(e.x / 1.6, -0.9, 0.9), rate: (0.75 + 0.35 * Math.min(1.4, -c / 20)) / Math.sqrt(big), to: this.buses.street, by: `${e.kind} passing`, id: e.id, d: Math.hypot(e.x, e.z) }); } else if (v.whooshed && e.z > 6) v.whooshed = false; }
      if (e.kind === 'shop' && !v.rang && e.z < 10 && e.z > -4 && Math.abs(e.x) < 14) { v.rang = true; this.shot('door', { g: 0.5, to: v.input, rate: 1, by: 'shop door', id: e.id, d: Math.hypot(e.x, e.z), pan: 0 }); }
      if ((e.kind === 'tuktuk' || e.kind === 'rider' || e.kind === 'car') && !v.rang && e.vz < -14 && e.z < 24 && e.z > 9 && Math.abs(e.x) < 2.2) { v.rang = true; if (Math.sin(e.seed * 53.1 + e.id) > 0.35) this.shot(e.kind === 'car' ? 'hornB' : 'hornA', { g: 0.75, to: v.input, rate: 1.03, by: `${e.kind} coming at you`, id: e.id, d: Math.hypot(e.x, e.z) }); } // coming right at you: two polite toots
    }
  }

  private shot(name: string, o: { g: number; pan?: number; to?: AudioNode; rate?: number; at?: number; sweep?: number; /** what made it */ by?: string; id?: number; d?: number }) {
    const b = this.bank.get(name); if (!b || !this.live || o.g < 0.002) return; const c = this.ctx, t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), to = o.to ?? this.buses.cue, g = c.createGain(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; g.gain.value = o.g; const p = c.createStereoPanner(), pan = o.pan ?? 0; p.pan.setValueAtTime(o.sweep ? pan * 0.25 : pan, t); if (o.sweep) p.pan.linearRampToValueAtTime(pan, t + o.sweep); s.connect(g); g.connect(p); p.connect(to); s.start(t); s.onended = () => p.disconnect(); this.trace?.({ t, sound: name, by: o.by ?? this.moments, id: o.id, d: o.d, side: Math.sign(pan) });
  }
  /** front wheel, then the back wheel a bike's length later */
  private thud(name: 'joint' | 'bump', v: number, g: number, pan = 0) { const gap = clamp(1.28 / Math.max(2, v), 0.04, 0.4), r = 1 + 0.03 * (this.odd = -this.odd), by = 'the road'; this.shot(name, { g, pan, rate: r, to: this.buses.road, by }); this.shot(name, { g: g * 0.8, pan, rate: r * 0.93, at: gap, to: this.buses.road, by }); }

  moment(m: Moment, o: MomentOptions = {}) {
    if (!this.live || this.dead) return; const t = this.ctx.currentTime, side = clamp(o.side ?? 0, -1, 1), v = o.speed ?? 14, k = clamp(v / 22, 0.2, 1.4), street = this.buses.street;
    this.moments = m; switch (m) {
      case 'near': this.shot('near', { g: 0.32 + 0.28 * k, pan: side * 0.9, sweep: 0.3, rate: 0.72 + 0.36 * k, to: street }); this.radio.near(k); break;
      case 'scrape': this.shot('scrape', { g: 0.55, pan: side * 0.7, rate: 0.85 + 0.25 * k, to: this.buses.road }); break;
      case 'hit': this.shot('hit', { g: 0.95, pan: side * 0.3 }); this.blip = 0; this.radio.hit(); break;
      case 'bump': this.thud('bump', v, 0.32 + 0.22 * k); if (v > 9) this.shot('creak', { g: 0.1, at: 0.09, rate: 1, to: this.buses.road, by: 'the road' }); break;
      case 'joint': this.thud('joint', v, 0.24 + 0.14 * k); break;
      case 'splash': this.shot('splash', { g: 0.28 + 0.22 * k, pan: side * 0.6, rate: 0.85 + 0.2 * k, to: this.buses.road }); break;
      case 'horn': this.shot('hornA', { g: 0.42, rate: 1 }); break;
      case 'ask': this.shot('ask', { g: 0.4 }); break; case 'form': this.shot('form', { g: 0.42 }); break; case 'heard': this.shot('heard', { g: 0.46 }); break; case 'huh': this.shot('huh', { g: 0.5 }); break;
      case 'turn': this.shot('turn', { g: 0.44, pan: side * 0.6, sweep: 0.35 }); break; case 'wrong': this.shot('wrong', { g: 0.34 }); break;
      case 'goal': this.shot('goal', { g: 0.42 }); this.radio.begin(); break; case 'arrive': this.shot('arrive', { g: 0.26 }); this.radio.end(t); break; case 'tick': this.shot('tick', { g: 0.3, rate: 1 }); break;
      case 'start': this.shot('start', { g: 0.34, to: this.buses.road }); this.catchAt = t + 0.62; this.radio.begin(); break;
    }
  }

  /** you have stopped somewhere: the ride falls back, muffled, and the room comes up. null rides on. */
  place(kind: Place | null) {
    if (kind === this.here) return; const t = this.ctx.currentTime, old = this.hereBeds; this.hereBeds = []; if (old.length) for (const b of old) b.end(t);
    if (kind && !this.here) this.shot('cool', { g: 0.16, at: 0.5, to: this.buses.place, by: 'your engine cooling' }); this.here = kind; this.balance(t, 0.7); if (!kind) return; const list = PLACES[kind];
    const up = () => { if (this.dead || this.here !== kind) return; const now = this.ctx.currentTime; this.hereIn.to(1, now, 0.1); this.hereBeds = list.map(([n, g], i) => { const f = biquad(this.ctx, 'lowpass', n in ROOMS || n === 'spa' || n === 'temple' ? 12000 : 3200, 0.5, this.buses.place), b = new Bed(this.ctx, n, this.bank, f, n in GROOVES ? 0 : 0.7, 1, 0.2 + i * 0.31); b.set(g, now, 0.8); return b; }); };
    if (list.every(([n]) => this.bank.has(n))) up(); else void bank(this.ctx, list.map(([n]) => n)).then(up);
  }

  load(url: string): Promise<AudioBuffer> { let p = this.clips.get(url); if (!p) { p = fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer(); }).then((b) => this.ctx.decodeAudioData(b)); this.clips.set(url, p); p.catch(() => this.clips.delete(url)); } return p; }
  /** every clip at the same loudness, however it was recorded */
  private up(b: AudioBuffer) { let g = this.ups.get(b); if (g === undefined) { const d = b.getChannelData(0), w = Math.round(b.sampleRate * 0.05), e: number[] = []; let top = 0; for (let i = 0; i + w <= d.length; i += w) { let s = 0; for (let j = 0; j < w; j++) { const x = d[i + j]; s += x * x; if (x > top) top = x; else if (-x > top) top = -x; } e.push(s / w); } const hi = Math.max(1e-7, ...e), on = e.filter((x) => x > hi * 0.02), r = Math.sqrt(on.reduce((a, x) => a + x, 0) / Math.max(1, on.length)); g = clamp(Math.min(0.12 / (r || 1), 0.85 / (top || 1)), 0.2, 6); this.ups.set(b, g); } return g; }
  /** a course clip, close to your ear. The city is already going under as it begins. Seconds until it ends, 0 when there is none. */
  async say(url: string | null | undefined, still?: () => boolean): Promise<number> {
    if (!url) return 0;
    try { const b = await this.load(url); if (this.dead) return 0; if (still && !still()) return 0; const c = this.ctx, t = c.currentTime, lead = 0.1, s = c.createBufferSource(), g = gain(c, this.up(b), this.vIn); if (this.speaking) { const q = this.speaking; q.g.gain.setTargetAtTime(0, t, 0.015); q.s.stop(t + 0.1); } s.buffer = b; s.connect(g); s.start(t + lead); this.speaking = { s, g }; s.onended = () => { g.disconnect(); if (this.speaking?.s === s) this.speaking = null; }; this.talkEnd = t + lead + b.duration + 0.12; this.balance(t, 0.04); return lead + b.duration; } catch { return 0; }
  }
  /** stop the voice now, softly: you have walked away */
  quiet() { const q = this.speaking; if (!q) return; const t = this.ctx.currentTime; q.g.gain.setTargetAtTime(0, t, 0.015); q.s.stop(t + 0.1); this.speaking = null; this.talkEnd = t; this.balance(t, 0.2); }
  /** bytes of sound held in memory */
  get bytes() { return weight(); }
  /** stops everything and closes the context it was given */
  dispose() {
    if (this.dead) return; this.dead = true; this.live = false; try { this.engNode?.port.postMessage(0); this.engNode?.disconnect(); this.gate?.port.postMessage(0); this.echoes.stop(); this.fall?.stop(); this.radio.stop(); this.press?.terminate(); for (const b of [...this.beds.values(), ...this.hereBeds, ...(this.air ? Object.values(this.air) : [])]) b.stop(); for (const v of this.voices) v.drop(this.ctx.currentTime, 0.005); } catch { /* the context may be gone already */ }
    this.clips.clear(); setTimeout(() => { if ('close' in this.ctx && this.ctx.state !== 'closed') void (this.ctx as AudioContext).close().catch(() => undefined); }, 50); // whoever owns it may close it first
  }
}
export { makeSound };

export interface RideLog { length: number; frames: SoundFrame[]; events: { t: number; do: 'moment' | 'say' | 'listen' | 'place' | 'music'; arg?: unknown; o?: MomentOptions }[] }
/** renders a recorded ride to a file for a video: same code path, offline. `tune` sees the sound before it starts. */
export async function renderRide(log: RideLog, sampleRate = 48000, tune?: (s: RideSound) => void): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(log.length * sampleRate), sampleRate), s = new RideSound(ctx); tune?.(s); await s.ready; s.on(true); const ev = [...log.events].sort((a, b) => a.t - b.t); for (const e of ev) if (e.do === 'say' && typeof e.arg === 'string') await s.load(e.arg).catch(() => undefined); if (ev.some((e) => e.do === 'place')) await bank(ctx, Object.keys(ROOMS));
  let k = 0; const step = async (f: SoundFrame) => { for (; k < ev.length && ev[k].t <= f.t + 1e-6; k++) { const e = ev[k]; if (e.do === 'moment') s.moment(e.arg as Moment, e.o); else if (e.do === 'say') await s.say(e.arg as string); else if (e.do === 'listen') s.listen(!!e.arg); else if (e.do === 'music') s.music(!!e.arg); else s.place((e.arg as Place) ?? null); } s.frame(f); };
  let last = -1; for (const f of log.frames) { const q = Math.round((f.t * sampleRate) / 128); if (q === last || f.t >= log.length - 0.01) continue; last = q; if (q <= 0) { await step(f); continue; } void ctx.suspend((q * 128) / sampleRate).then(() => step(f)).catch((e) => console.error(e)).finally(() => void ctx.resume()); }
  const out = await ctx.startRendering(); s.dispose(); return out;
}
