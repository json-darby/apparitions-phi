// Which way? Hears one spoken Thai direction (or a place to go) out of a small allowed set, on the device, in a few milliseconds.
// Two tiny listeners, one for turns and one for places (so that a new place can never change how a turn is heard), look at the
// sound picture of what was said. Each is the average of a few small networks, fitted on the course's own
// recordings, bent in pitch, pace, throat length, room and road noise (pipeline/phi2/ride_orders.py). Tones do not decide:
// flat or wrong tones still turn the right way. No AI service listens, and nothing leaves the phone.
// The rule everywhere: rather "say that again?" than a wrong turn.

export interface Heard {
  /** the order, or null: silence, noise, or something that is not one of the allowed orders */
  id: string | null;
  /** act on it. An id without `sure` is only a guess: ask again ("ซ้าย?") */
  sure: boolean;
  /** 0..1, how much of the network's belief is on `id` (or on the best allowed order when id is null) */
  score: number;
  /** how far ahead of the next allowed order, 0..1 */
  margin: number;
  second: string | null;
}
export const TURNS = ['left', 'right', 'straight', 'stop'] as const;
export const PLACES = ['hotel', 'market', 'beach', 'temple', 'airport', 'coffee', 'bar', 'spa', 'pharmacy', 'home', 'pier', 'restaurant', 'hospital'] as const;
export interface OrderModel { bands: number; width: number; kernels: number[]; groups: { ids: string[]; nets: { w: string; s: number[]; b: number[] }[] }[] }

/** what the networks and the endpointer work at */
export const RATE = 16000;
/** An order is acted on from here, once it is over (and only when the next best is at least 0.5 behind). Measured on voices the networks had never heard. */
export const SURE = 0.6;
/** 0.14 s after the voice stops it may only have drawn breath, or the road covered a word: act that early only on this much. */
export const SURE_AT_ONCE = 0.85;
/** A place needs more, being one of twelve. */
export const SURE_PLACE = 0.75;
/** Only these are answered inside 0.3 s of quiet. A stop or a place waits for that, or "ไป ..." with a breath after it is taken for "บาร์". */
const QUICK = ['left', 'right', 'straight'];
const LONGEST = 3.2;

// ---------------------------------------------------------------- the sound picture

const BANDS = 32, FFT = 512, WIN = 400, HOP = 160, MAX_FRAMES = 300, BINS = FFT / 2 + 1;
const hann = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1)));
const mel = (() => {
  const to = (f: number) => 2595 * Math.log10(1 + f / 700), hz = (m: number) => 700 * (Math.pow(10, m / 2595) - 1);
  const at = Array.from({ length: BANDS + 2 }, (_, i) => (hz(to(100) + ((to(7400) - to(100)) * i) / (BANDS + 1)) * FFT) / RATE);
  return Array.from({ length: BANDS }, (_, b) => {
    const from = Math.ceil(at[b]), w: number[] = [];
    for (let k = from; k < at[b + 2] && k < BINS; k++) w.push(k < at[b + 1] ? (k - at[b]) / (at[b + 1] - at[b]) : (at[b + 2] - k) / (at[b + 2] - at[b + 1]));
    return { from, w };
  });
})();
const cos = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / FFT)), sin = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / FFT));
const re = new Float64Array(FFT), im = new Float64Array(FFT);

/** Log loudness of the 32 bands in the 25 ms that start at `s`. */
function bandsAt(x: Float32Array, s: number, out: Float32Array, o: number) {
  re.fill(0); im.fill(0);
  for (let i = 0; i < WIN; i++) { const a = s + i; re[i] = a < x.length ? (x[a] - (a > 0 ? 0.97 * x[a - 1] : 0)) * hann[i] : 0; }
  for (let i = 1, j = 0; i < FFT; i++) {
    let bit = FFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }
  }
  for (let len = 2; len <= FFT; len <<= 1) {
    const half = len >> 1, step = FFT / len;
    for (let i = 0; i < FFT; i += len) for (let k = 0; k < half; k++) {
      const p = i + k, q = p + half, c = cos[k * step], d = sin[k * step], xr = re[q] * c + im[q] * d, xi = im[q] * c - re[q] * d;
      re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
    }
  }
  for (let b = 0; b < BANDS; b++) {
    const { from, w } = mel[b];
    let p = 1e-10;
    for (let k = 0; k < w.length; k++) p += w[k] * (re[from + k] ** 2 + im[from + k] ** 2);
    out[o + b] = Math.log(p);
  }
}

/** frames x 32: each band against the speech's own average colour, so that the phone, the room and the level drop out. */
export function picture(x: Float32Array): { data: Float32Array; frames: number } {
  const all = x.length <= WIN ? 1 : Math.floor((x.length - WIN) / HOP) + 1, skip = Math.max(0, all - MAX_FRAMES), n = all - skip;
  const e = new Float32Array(n * BANDS), w = new Float32Array(n), mid = new Float32Array(BANDS);
  for (let i = 0; i < n; i++) bandsAt(x, (i + skip) * HOP, e, i * BANDS);
  let top = -Infinity, lo = Infinity, hi = -Infinity, sum = 0;
  for (const v of e) top = Math.max(top, v);
  for (let i = 0; i < e.length; i++) e[i] = Math.max(e[i], top - 9);
  for (let i = 0; i < n; i++) { for (let b = 0; b < BANDS; b++) w[i] += e[i * BANDS + b] / BANDS; lo = Math.min(lo, w[i]); hi = Math.max(hi, w[i]); }
  for (let i = 0; i < n; i++) { w[i] = ((w[i] - lo) / (hi - lo + 1e-6)) ** 2 + 1e-3; sum += w[i]; for (let b = 0; b < BANDS; b++) mid[b] += w[i] * e[i * BANDS + b]; }
  for (let i = 0; i < n; i++) for (let b = 0; b < BANDS; b++) e[i * BANDS + b] = (e[i * BANDS + b] - mid[b] / sum) / 3;
  return { data: e, frames: n };
}

// ---------------------------------------------------------------- any microphone rate down to 16 kHz, a chunk at a time

class Down {
  private hist: Float32Array = new Float32Array(0); private at = 0; private next = 0;
  private readonly step: number; private readonly half: number; private readonly tab: Float32Array[];
  constructor(rate: number) {
    this.step = rate / RATE;
    const fc = Math.min(1, 1 / this.step) * 0.94, half = (this.half = Math.ceil(16 / fc)), phases = 160;
    this.tab = Array.from({ length: phases }, (_, p) => {
      const t = Float32Array.from({ length: 2 * half }, (_, k) => { const d = p / phases + half - 1 - k, z = Math.PI * fc * d; return Math.abs(d) >= half ? 0 : (z ? Math.sin(z) / z : 1) * (0.5 + 0.5 * Math.cos((Math.PI * d) / half)); });
      const s = t.reduce((a, b) => a + b, 0);
      return t.map((v) => v / s);
    });
  }
  push(c: Float32Array): Float32Array {
    if (this.step === 1) return c;
    const x = new Float32Array(this.hist.length + c.length); x.set(this.hist); x.set(c, this.hist.length);
    const out: number[] = [], n = this.tab.length, end = this.at + x.length;
    for (;;) {
      let p = this.next * this.step; const f = Math.round((p - Math.floor(p)) * n); p = Math.floor(p) + (f === n ? 1 : 0);
      if (p + this.half >= end) break;
      const w = this.tab[f % n], s = p - this.half + 1 - this.at;
      let v = 0;
      for (let k = 0; k < w.length; k++) if (s + k >= 0) v += w[k] * x[s + k];
      out.push(v); this.next++;
    }
    const keep = Math.max(0, Math.min(x.length, Math.floor(this.next * this.step) - this.half - this.at));
    this.hist = x.slice(keep); this.at += keep;
    return Float32Array.from(out);
  }
}
function to16k(pcm: Float32Array, rate: number): Float32Array {
  if (rate === RATE) return pcm;
  const d = new Down(rate), pad = new Float32Array(Math.ceil((20 * rate) / RATE) + 20), a = d.push(pcm), b = d.push(pad), out = new Float32Array(a.length + b.length);
  out.set(a); out.set(b, a.length);
  return out.subarray(0, Math.floor((pcm.length * RATE) / rate));
}

// ---------------------------------------------------------------- the networks

interface Layer { w: Float32Array; b: Float32Array }

/** adds to each row of `out` the positive part of a weighted sum of the rows of `x` */
function mixInto(out: Float32Array, x: Float32Array, { w, b }: Layer, C: number, I: number, T: number) {
  const row = new Float32Array(T);
  for (let c = 0; c < C; c++) {
    row.fill(b[c]);
    for (let j = 0, q = c * I; j < I; j += 4) {
      const p = j * T, w0 = w[q + j], w1 = w[q + j + 1], w2 = w[q + j + 2], w3 = w[q + j + 3];
      for (let t = 0; t < T; t++) row[t] += w0 * x[p + t] + w1 * x[p + T + t] + w2 * x[p + 2 * T + t] + w3 * x[p + 3 * T + t];
    }
    for (let t = 0, o = c * T; t < T; t++) if (row[t] > 0) out[o + t] += row[t];
  }
}

interface Listener { ids: string[]; nets: Layer[][] }

export class OrderEar {
  readonly ids: readonly string[];
  private readonly groups: Listener[]; private readonly C: number; private readonly ks: number[];
  constructor(m: OrderModel) {
    const C = (this.C = m.width); this.ks = m.kernels; this.ids = m.groups.flatMap((g) => g.ids);
    if (m.bands !== BANDS) throw new Error('the order model does not fit this code');
    this.groups = m.groups.map(({ ids, nets }) => {
      const shape: [number, number][] = [[C, BANDS * 5], ...m.kernels.flatMap((k): [number, number][] => [[C, k], [C, C]]), [1, C], [ids.length + 1, 2 * C]];
      return { ids, nets: nets.map((net) => {
        const raw = Uint8Array.from(atob(net.w), (c) => c.charCodeAt(0)), q = new Int8Array(raw.buffer);
        let at = 0, row = 0;
        return shape.map(([n, k]) => {
          const w = new Float32Array(n * k);
          for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) w[i * k + j] = q[at++] * net.s[row + i];
          const b = Float32Array.from(net.b.slice(row, row + n)); row += n;
          return { w, b };
        });
      }) };
    });
  }
  /** Fetches the weights (once) as their own chunk. */
  static async load(): Promise<OrderEar> { return new OrderEar((await import('./command.model.json')).default as OrderModel); }

  /** Belief over every order of the listeners that `allowed` needs, each with its own "something else" under `rest`. */
  beliefs(pcm16k: Float32Array, allowed: readonly string[] = this.ids): { p: Map<string, number>; rest: number[] } {
    const { data, frames } = picture(pcm16k), p = new Map<string, number>(), rest: number[] = [];
    for (const g of this.groups) {
      if (!g.ids.some((id) => allowed.includes(id))) continue;
      const sum = new Float32Array(g.ids.length + 1);
      for (const net of g.nets) { const q = this.run(net, data, frames); for (let i = 0; i < q.length; i++) sum[i] += q[i] / g.nets.length; }
      g.ids.forEach((id, i) => p.set(id, sum[i])); rest.push(sum[g.ids.length]);
    }
    return { p, rest };
  }
  private run(net: Layer[], x: Float32Array, n: number): Float32Array {
    const C = this.C, T = Math.ceil(n / 2);
    // the first layer: every band at five neighbouring moments, laid out as rows so that all the heavy sums are the same one
    const I = BANDS * 5, wide = new Float32Array(I * T);
    for (let b = 0; b < BANDS; b++) for (let k = 0; k < 5; k++) for (let t = 0, o = (b * 5 + k) * T; t < T; t++) { const f = 2 * t + k - 2; if (f >= 0 && f < n) wide[o + t] = x[f * BANDS + b]; }
    let h = new Float32Array(C * T);
    mixInto(h, wide, net[0], C, I, T);
    const d = new Float32Array(C * T);
    this.ks.forEach((K, i) => {
      const dw = net[1 + 2 * i], pw = net[2 + 2 * i], r = K >> 1;
      for (let c = 0; c < C; c++) for (let t = 0; t < T; t++) {
        let v = dw.b[c];
        for (let k = Math.max(0, r - t), e = Math.min(K, T + r - t); k < e; k++) v += dw.w[c * K + k] * h[c * T + t + k - r];
        d[c * T + t] = v;
      }
      const next = h.slice();
      mixInto(next, d, pw, C, C, T);
      h = next;
    });
    const L = 1 + 2 * this.ks.length, a = new Float32Array(T).fill(0), pooled = new Float32Array(2 * C);
    let top = -Infinity, z = 0;
    for (let t = 0; t < T; t++) { for (let c = 0; c < C; c++) a[t] += net[L].w[c] * h[c * T + t]; top = Math.max(top, a[t]); }
    for (let t = 0; t < T; t++) z += a[t] = Math.exp(a[t] - top);
    for (let c = 0; c < C; c++) { let m = -Infinity, s = 0; for (let t = 0; t < T; t++) { const v = h[c * T + t]; s += v * a[t]; if (v > m) m = v; } pooled[c] = s / z; pooled[C + c] = m; }
    const o = net[L + 1], out = Float32Array.from(o.b);
    for (let i = 0; i < out.length; i++) for (let c = 0; c < 2 * C; c++) out[i] += o.w[i * 2 * C + c] * pooled[c];
    const big = Math.max(...out); let s = 0;
    for (let i = 0; i < out.length; i++) s += out[i] = Math.exp(out[i] - big);
    return out.map((v) => v / s);
  }

  /** One finished utterance (Utterance.pcm(), or any cut with up to half a second of room noise round the words). */
  hear(pcm: Float32Array, rate: number, allowed: readonly string[], bar = 0): Heard {
    const none: Heard = { id: null, sure: false, score: 0, margin: 0, second: null }, x = to16k(pcm, rate);
    let e = 0;
    for (const v of x) e += v * v;
    if (x.length < 0.15 * RATE || Math.sqrt(e / x.length) < 1e-4 || !allowed.length) return none;
    const { p, rest } = this.beliefs(x, allowed), order = allowed.filter((id) => p.has(id)).sort((a, b) => p.get(b)! - p.get(a)!);
    if (!order.length) return none;
    const score = p.get(order[0])!, next = order[1] ? p.get(order[1])! : 0;
    // what else it could be: "something else" (unless the other listener is the one that knows it), or an order that makes no sense just now
    let other = Math.min(...rest);
    for (const [id, v] of p) if (!allowed.includes(id)) other = Math.max(other, v);
    return { id: score > other ? order[0] : null, sure: score > other && score >= Math.max(bar, (PLACES as readonly string[]).includes(order[0]) ? SURE_PLACE : SURE) && score - next >= 0.5, score, margin: score - next, second: order[1] ?? null };
  }
  /** A whole recording at once, from a hold-to-talk button say: finds the words in it, then hears them. */
  hearTake(pcm: Float32Array, rate: number, allowed: readonly string[]): Heard {
    const u = new Utterance(rate, { ear: this, allowed }), quiet = new Float32Array(rate * 0.6);
    let last: Heard | null = null;
    for (let i = 0; i < pcm.length + quiet.length; i += 1024) {
      if (u.push(i < pcm.length ? pcm.subarray(i, i + 1024) : quiet.subarray(0, 1024)) === 'done') { last = u.heard(); if (last?.sure) return last; u.reset(); }
    }
    return last ?? { id: null, sure: false, score: 0, margin: 0, second: null };
  }
}

// ---------------------------------------------------------------- when somebody starts and stops speaking

export interface UtteranceOptions {
  /** with these it can stop the moment it is sure, and wait longer after a half-said order ("เลี้ยว ... ซ้าย") */
  ear?: OrderEar;
  allowed?: readonly string[];
  /** no longer does anything: see guess() */
  early?: boolean;
}
/** how loud against the road a voice must be to begin (ON), to go on (OFF, and REL of its own loudest moment), in spreads above the middle (LIFT) */
const LIFT = 2, ON = 0.5, OFF = 0.3, REL = 0.2;
/** quiet frames before the first look, and before giving up on more; x 10 ms */
const LOOK = 14, WAIT = 42, WAIT_ALONE = 30;

/**
 * Feed it the microphone as it comes; it learns the road's noise band by band and says when somebody has spoken.
 * After 'done': heard() (with an ear) or pcm(), then reset(); what it knows about the noise is kept.
 */
export class Utterance {
  private readonly down: Down; private readonly o: UtteranceOptions;
  private buf = new Float32Array(RATE * 6); private n = 0; private done = 0;
  private floor = new Float32Array(BANDS); private spread = new Float32Array(BANDS).fill(0.5); private seen = 0; private raw = new Float32Array(BANDS); private frame = new Float32Array(BANDS); private top = new Float32Array(BANDS - 4); private past: Float32Array[] = [];
  private on = 0; private start = -1; private quiet = 0; private peak = 0; private since = 0; private result: Heard | null = null;
  constructor(rate: number = RATE, o: UtteranceOptions = {}) { this.down = new Down(rate); this.o = o; }

  /** any chunk size; the answer is about the time up to the end of this chunk */
  push(chunk: Float32Array): 'quiet' | 'speaking' | 'done' {
    const x = this.finished ? null : this.down.push(chunk);
    for (let i = 0; x && i < x.length && !this.finished; i += 4096) this.take(x.subarray(i, i + 4096));
    return this.finished ? 'done' : this.start < 0 ? 'quiet' : 'speaking';
  }
  private take(x: Float32Array) {
    if (this.n + x.length > this.buf.length) {        // let go of what is over: all but the last 0.6 s of road, or all before the words
      const cut = Math.floor((this.start < 0 ? this.done - 0.6 * RATE : this.start) / HOP) * HOP;
      this.buf.copyWithin(0, cut, this.n); this.n -= cut; this.done -= cut; if (this.start >= 0) this.start -= cut;
    }
    this.buf.set(x, this.n); this.n += x.length;
    while (this.done + WIN <= this.n && !this.finished) {
      bandsAt(this.buf, this.done, this.raw, 0); this.done += HOP;
      for (let b = 0; b < BANDS; b++) this.frame[b] += 0.5 * (this.raw[b] - this.frame[b]);
      this.finished = this.step();
    }
  }
  private finished = false;
  /** how far this moment stands out of the road's noise, in the third of the voice's bands where it does so most */
  private excess(): number {
    const top = this.top;
    for (let b = 4; b < BANDS; b++) top[b - 4] = Math.min(4, this.frame[b] - this.floor[b] - LIFT * this.spread[b]);
    top.sort();
    let s = 0;
    for (let i = top.length - 10; i < top.length; i++) s += Math.max(0, top[i]);
    return s / 10;
  }
  private learn() {
    // the middle and the spread of the last 0.8 s, renewed five times a second
    this.past.push(this.frame.slice()); if (this.past.length > 80) this.past.shift();
    if (this.seen++ < 12 || this.seen % 20 === 0) for (let b = 0; b < BANDS; b++) { const v = this.past.map((f) => f[b]).sort((p, q) => p - q), m = v[Math.floor(v.length * 0.5)]; this.floor[b] = m; this.spread[b] = Math.min(1.1, Math.max(0.3, (m - v[Math.floor(v.length * 0.16)]) || 0.5)); }
  }
  private step(): boolean {
    const e = this.seen < 8 ? 0 : this.excess();
    if (this.start < 0) {
      this.on = e > ON ? this.on + 1 : Math.max(0, this.on - 0.5);
      if (this.on >= 5) { this.start = Math.max(0, this.done - Math.round((this.on * 0.01 + 0.24) * RATE)); this.quiet = 0; this.past = []; this.peak = this.since = 0; }
      else this.learn();
      return false;
    }
    const len = (this.done - this.start) / RATE;
    this.peak = Math.max(this.peak * 0.995, e);
    // the engine may have changed its note meanwhile: what has not let up for 0.7 s is road, not voice
    this.past.push(this.frame.slice()); if (this.past.length > 70) this.past.shift();
    if (this.past.length === 70 && ++this.since % 10 === 0) for (let b = 0; b < BANDS; b++) { let low = Infinity; for (const f of this.past) low = Math.min(low, f[b]); if (low > this.floor[b]) this.floor[b] += 0.6 * (low - this.floor[b]); }
    if (e > Math.max(OFF, REL * this.peak)) this.quiet = 0; else this.quiet++;
    if (this.o.ear) {
      const look = (this.quiet - LOOK) / 8;
      if (look === 0 || look === 1 || look === 2) { const h = this.ask(SURE_AT_ONCE - 0.1 * look); if (h.sure && (look === 2 || QUICK.includes(h.id!))) return this.end(h); }
    }
    if (this.quiet >= (this.o.ear ? WAIT : WAIT_ALONE) || len > LONGEST) return this.end(this.o.ear ? this.ask(0) : null);
    return false;
  }
  private ask(bar: number): Heard { return this.o.ear!.hear(this.pcm(), RATE, this.o.allowed ?? this.o.ear!.ids, bar); }
  private end(h: Heard | null): true { this.result = h; return true; }

  /** what was said, 16 kHz, with a little of the road before and after */
  pcm(): Float32Array { return this.start < 0 ? new Float32Array(0) : this.buf.slice(this.start, Math.max(this.start, this.done - Math.max(0, this.quiet - 12) * HOP + WIN - HOP)); }
  /** after 'done', when it was given an ear */
  heard(): Heard | null { return this.result; }
  /** Always null. Answering while the word was still being said once turned left on "liao" and an unclear vowel; the answer after
   *  the word comes 0.14 s later and is far safer. Kept so that callers need not change. */
  guess(): Heard | null { return null; }
  /** ready for the next one; give it the new allowed set if that has changed */
  reset(allowed?: readonly string[]) {
    if (allowed) this.o.allowed = allowed;
    this.start = -1; this.on = this.quiet = 0; this.result = null; this.finished = false;
  }
}

// ---------------------------------------------------------------- a live microphone

export interface Listening {
  /** what may be said now; null = deaf, for while the game itself is speaking Thai */
  allow(ids: readonly string[] | null): void;
  stop(): void;
}

/** Listens to an open microphone until stop(): `heard` for every finished utterance (id null = noise or other talk). */
export async function listen(ctx: AudioContext, stream: MediaStream, ear: OrderEar, heard: (h: Heard) => void, speaking?: (on: boolean) => void): Promise<Listening> {
  const src = ctx.createMediaStreamSource(stream), sink = ctx.createGain();
  sink.gain.value = 0; sink.connect(ctx.destination);
  let u: Utterance | null = null, was = false;
  const on = (c: Float32Array) => {
    if (!u) return;
    const s = u.push(c), now = s === 'speaking';
    if (now !== was) speaking?.((was = now));
    if (s === 'done') { const h = u.heard()!; u.reset(); heard(h); }
  };
  let node: AudioNode;
  try {
    const url = URL.createObjectURL(new Blob([`registerProcessor('ride-ear', class extends AudioWorkletProcessor {
      constructor() { super(); this.b = new Float32Array(1024); this.n = 0; }
      process(i) { const c = i[0] && i[0][0]; if (c) for (const v of c) { this.b[this.n++] = v; if (this.n === 1024) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(1024); this.n = 0; } } return true; }
    })`], { type: 'application/javascript' }));
    await ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    const w = new AudioWorkletNode(ctx, 'ride-ear', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    w.port.onmessage = (e: MessageEvent<Float32Array>) => on(e.data); node = w;
  } catch {
    const p = ctx.createScriptProcessor(1024, 1, 1);
    p.onaudioprocess = (e) => on(Float32Array.from(e.inputBuffer.getChannelData(0))); node = p;
  }
  src.connect(node); node.connect(sink);
  return {
    allow: (ids) => { if (!ids) { u = null; if (was) speaking?.((was = false)); } else if (u) u.reset(ids); else u = new Utterance(ctx.sampleRate, { ear, allowed: ids }); },
    stop: () => { u = null; src.disconnect(); node.disconnect(); sink.disconnect(); for (const t of stream.getTracks()) t.stop(); },
  };
}
