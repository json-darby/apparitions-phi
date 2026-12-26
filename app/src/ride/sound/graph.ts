// The few Web Audio shapes everything is built from.

/** a knob that glides: no clicks, and nothing is sent when nothing changed */
export class Knob {
  private last: number;
  constructor(readonly p: AudioParam, v = p.value, private eps = 0.004) { p.value = v; this.last = v; }
  to(v: number, t: number, tau = 0.04) { const d = Math.abs(v - this.last), big = Math.max(Math.abs(v), Math.abs(this.last)); if (d <= this.eps * big && !(v === 0 && this.last !== 0)) return; this.last = v; this.p.setTargetAtTime(v, t, tau); }
  /** straight there: only for something that is silent at the moment */
  jump(v: number, t: number) { this.last = v; this.p.cancelScheduledValues(t); this.p.setValueAtTime(v, t); }
}
/** once a block is plenty for a filter, and it is many times cheaper than once a sample */
const perBlock = (...a: AudioParam[]) => { for (const p of a) { try { p.automationRate = 'k-rate'; } catch { /* an older browser: it only costs more */ } } };
/** a filter that moves: set outright, a little at a time, because a gliding filter costs twice as much as a still one */
export class Tone {
  private last: number; private now: number;
  constructor(readonly p: AudioParam, private eps = 0.015) { this.last = this.now = p.value; }
  to(v: number, dt: number, tau = 0.04) { const a = 1 - Math.exp(-dt / tau); if (v > 20 && this.now > 20) this.now *= Math.pow(v / this.now, a); else this.now += (v - this.now) * a; if (Math.abs(this.now - this.last) > this.eps * Math.abs(this.last || 1)) { this.last = this.now; this.p.value = this.now; } }
  jump(v: number) { this.last = this.now = v; this.p.value = v; }
}
export function gain(ctx: BaseAudioContext, v: number, ...to: (AudioNode | AudioParam)[]) { const g = ctx.createGain(); g.gain.value = v; for (const n of to) g.connect(n as AudioNode); return g; }
export function biquad(ctx: BaseAudioContext, type: BiquadFilterType, f: number, q: number, to?: AudioNode, db = 0) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; perBlock(b.frequency, b.Q, b.gain, b.detune); if (to) b.connect(to); return b; }
export function panner(ctx: BaseAudioContext, v: number, to: AudioNode) { const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(to); return p; }
export function loop(ctx: BaseAudioContext, b: AudioBuffer, to: AudioNode, t: number, from = 0, rate = 1) { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(t, (from % 1) * b.duration); return s; }

/** a wide bed from one mono loop: two readings of it, half a turn apart, one for each ear. It only runs while it can be heard. */
export class Bed {
  readonly in: GainNode; private vol: Knob; private src: AudioBufferSourceNode[] = []; private pans: StereoPannerNode[] = []; private off = 0;
  constructor(private ctx: BaseAudioContext, private name: string, private bank: Map<string, AudioBuffer>, to: AudioNode, private width = 0.85, private rate = 1, private from = 0.13) { this.in = gain(ctx, 0, to); this.vol = new Knob(this.in.gain, 0, 0.02); }
  set(v: number, t: number, tau = 0.4) {
    if (v > 0.0008) { this.off = 0; if (!this.src.length) { const b = this.bank.get(this.name); if (!b) return; if (b.numberOfChannels < 2 && !this.pans.length) this.pans = [panner(this.ctx, -this.width, this.in), panner(this.ctx, this.width, this.in)]; this.src = b.numberOfChannels > 1 ? [loop(this.ctx, b, this.in, t, this.from, this.rate)] : [loop(this.ctx, b, this.pans[0], t, this.from, this.rate), ...(this.width ? [loop(this.ctx, b, this.pans[1], t, this.from + 0.47, this.rate * 1.007)] : [])]; } this.vol.to(v, t, tau); }
    else if (this.src.length) { this.vol.to(0, t, tau); if (!this.off) this.off = t + tau * 9; else if (t > this.off) this.stop(); }
  }
  rateTo(r: number, t: number) { for (const s of this.src) s.playbackRate.setTargetAtTime(r, t, 0.2); }
  /** fades out and lets go, all on the audio clock */
  end(t: number, tau = 0.35) { this.vol.to(0, t, tau); for (const s of this.src) s.stop(t + tau * 9); this.src = []; }
  stop() { for (const s of this.src) { try { s.stop(); } catch { /* already */ } s.disconnect(); } this.src = []; this.off = 0; }
}
