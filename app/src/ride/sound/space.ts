// The spaces the ride goes through, in one small processor: the slap of a street, a great dark hall (tunnel, temple, and
// whatever the tape sends it), and the tape itself, two delays that feed each other, each pass duller and more bent.
// Runs at half rate because nothing in it is bright. Like the motor, the class must stand alone: the worklet is its text.
import { gain, Knob } from './graph';
import { room } from './moments';

export interface SpaceState { /** seconds round the tape */ time: number; back: number; damp: number; /** tape into hall */ spill: number; wide: number; /** seconds the hall takes to die */ size: number }

export class Space {
  private sr: number; private tl: Float32Array; private tr: Float32Array; private tp = 0; private f = new Float64Array(20); private lens: Int32Array; private from: Int32Array; private hall: Float32Array; private hp = 0; private g = new Float64Array(8); private size = 0; private wow = 0; private flut = 0; private begun = false;
  private ap: Float32Array; private slap: Float32Array; private sp = 0; private td: Int32Array; private tg: Float64Array;
  constructor(sr: number) {
    const pow = (s: number) => { let n = 1024; while (n < s * sr) n *= 2; return n; }; this.sr = sr; this.tl = new Float32Array(pow(1.05)); this.tr = new Float32Array(this.tl.length); this.lens = Int32Array.from([31.3, 37.9, 43.1, 47.7, 55.9, 63.1, 73.3, 84.7], (m) => Math.round((m / 1000) * sr));
    this.hall = new Float32Array(pow(0.0848) * 8); this.from = Int32Array.from(this.lens, (_, i) => (i * this.hall.length) / 8); this.ap = new Float32Array(2048); this.slap = new Float32Array(pow(0.102)); this.td = Int32Array.from([0.017, 0.029, 0.053, 0.089, 0.021, 0.034, 0.047, 0.101], (t) => Math.round(t * sr)); this.tg = Float64Array.from([0.46, 0.36, 0.26, 0.15, 0.44, 0.34, 0.28, 0.13]);
  }
  run(hallIn: Float32Array, slapIn: Float32Array, tapeIn: Float32Array, outL: Float32Array, outR: Float32Array, tapeL: Float32Array, tapeR: Float32Array, p: SpaceState) {
    const n = outL.length, sr = this.sr, F = this.f, tl = this.tl, tr = this.tr, tm = tl.length - 1, H = this.hall, hm = H.length / 8 - 1, g = this.g, ap = this.ap, sl = this.slap, sm = sl.length - 1, L = this.lens, B = this.from, td = this.td, tg = this.tg;
    if (this.size !== p.size) { this.size = p.size; for (let i = 0; i < 8; i++) g[i] = Math.pow(10, (-3 * L[i]) / sr / Math.max(0.2, p.size)); }
    const kd = 1 - Math.exp((-2 * Math.PI * p.damp) / sr); if (!this.begun) { this.begun = true; F[0] = p.time; F[1] = kd; F[2] = p.back; F[3] = p.spill; F[4] = p.wide; }
    this.wow += (6.2832 * 0.37 * n) / sr; this.flut += (6.2832 * 5.3 * n) / sr; if (this.wow > 62832) this.wow = 0; if (this.flut > 62832) this.flut = 0; const bl = 0.0012 * Math.sin(this.wow) + 0.00006 * Math.sin(this.flut), br = 0.0009 * Math.sin(this.wow * 0.7 + 1) + 0.00007 * Math.sin(this.flut * 1.1 + 2);
    let time = F[0], k = F[1], back = F[2], spill = F[3], w = F[4], ml = F[5], mr = F[6], lpl = F[7], hpl = F[8], lpr = F[9], hpr = F[10], or = F[11], tp = this.tp, hp = this.hp, sp = this.sp, s0 = F[12], s1 = F[13], s2 = F[14], s3 = F[15], s4 = F[16], s5 = F[17], s6 = F[18], s7 = F[19];
    const dT = (p.time - time) / n, dk = (kd - k) / n, db = (p.back - back) / n, ds = (p.spill - spill) / n, dw = (p.wide - w) / n, dl = (bl - ml) / n, dr = (br - mr) / n, kh = (2 * Math.PI * 150) / sr, a1 = Math.round(sr * 0.0113), a2 = Math.round(sr * 0.0071), KL = 0.46;
    const g0 = g[0], g1 = g[1], g2 = g[2], g3 = g[3], g4 = g[4], g5 = g[5], g6 = g[6], g7 = g[7], b1 = B[1], b2 = B[2], b3 = B[3], b4 = B[4], b5 = B[5], b6 = B[6], b7 = B[7], l0 = L[0], l1 = L[1], l2 = L[2], l3 = L[3], l4 = L[4], l5 = L[5], l6 = L[6], l7 = L[7], t0 = td[0], t1 = td[1], t2 = td[2], t3 = td[3], t4 = td[4], t5 = td[5], t6 = td[6], t7 = td[7], c0 = tg[0], c1 = tg[1], c2 = tg[2], c3 = tg[3], c4 = tg[4], c5 = tg[5], c6 = tg[6], c7 = tg[7];
    for (let i = 0; i < n; i++) {
      // tape: in on the left, over to the right, and round
      time += dT; k += dk; back += db; spill += ds; w += dw; ml += dl; mr += dr; let q = tp - (time + ml) * sr + tm + 1, j = q | 0, f = q - j; let x = tl[j & tm]; x += f * (tl[(j + 1) & tm] - x); lpl += (x - lpl) * k; hpl += (lpl - hpl) * kh; x = (lpl - hpl) * 1.25; let x2 = x * x; const ol = (x * (27 + x2)) / (27 + 9 * x2);
      q = tp - (time * 1.006 + mr) * sr + tm + 1; j = q | 0; f = q - j; x = tr[j & tm]; x += f * (tr[(j + 1) & tm] - x); lpr += (x - lpr) * k * 0.92; hpr += (lpr - hpr) * kh; x = (lpr - hpr) * 1.25; x2 = x * x; or = (x * (27 + x2)) / (27 + 9 * x2);
      tl[tp] = tapeIn[i] + 1e-14 + or * back * 0.8; tr[tp] = ol * back * 0.8; tp = (tp + 1) & tm; tapeL[i] = ol + or * (1 - w); tapeR[i] = or + ol * (1 - w);
      // hall: two smears, then eight lines that all listen to each other
      let h = hallIn[i] + (ol + or) * spill + 1e-14, d = ap[(hp - a1) & 1023]; let y = h + d * 0.6; ap[hp & 1023] = y; h = d - y * 0.6; d = ap[1024 + ((hp - a2) & 1023)]; y = h + d * 0.55; ap[1024 + (hp & 1023)] = y; h = (d - y * 0.55) * 0.42;
      s0 += (H[(hp - l0) & hm] - s0) * KL; s1 += (H[b1 + ((hp - l1) & hm)] - s1) * KL; s2 += (H[b2 + ((hp - l2) & hm)] - s2) * KL; s3 += (H[b3 + ((hp - l3) & hm)] - s3) * KL; s4 += (H[b4 + ((hp - l4) & hm)] - s4) * KL; s5 += (H[b5 + ((hp - l5) & hm)] - s5) * KL; s6 += (H[b6 + ((hp - l6) & hm)] - s6) * KL; s7 += (H[b7 + ((hp - l7) & hm)] - s7) * KL;
      const e0 = s0 * g0, e1 = s1 * g1, e2 = s2 * g2, e3 = s3 * g3, e4 = s4 * g4, e5 = s5 * g5, e6 = s6 * g6, e7 = s7 * g7, sum = (e0 + e1 + e2 + e3 + e4 + e5 + e6 + e7) * 0.25, u = h - sum, v = -h - sum, z = hp & hm; H[z] = e0 + u; H[b1 + z] = e1 + v; H[b2 + z] = e2 + u; H[b3 + z] = e3 + v; H[b4 + z] = e4 + u; H[b5 + z] = e5 + v; H[b6 + z] = e6 + u; H[b7 + z] = e7 + v; hp = (hp + 1) & 1048575;
      // slap: the fronts of buildings
      sl[sp] = slapIn[i]; outL[i] = e0 + e2 - e4 + e6 + sl[(sp - t0) & sm] * c0 + sl[(sp - t1) & sm] * c1 + sl[(sp - t2) & sm] * c2 + sl[(sp - t3) & sm] * c3; outR[i] = e1 - e3 + e5 + e7 + sl[(sp - t4) & sm] * c4 + sl[(sp - t5) & sm] * c5 + sl[(sp - t6) & sm] * c6 + sl[(sp - t7) & sm] * c7; sp = (sp + 1) & sm;
    }
    F[0] = time; F[1] = k; F[2] = back; F[3] = spill; F[4] = w; F[5] = ml; F[6] = mr; F[7] = lpl; F[8] = hpl; F[9] = lpr; F[10] = hpr; F[11] = or; F[12] = s0; F[13] = s1; F[14] = s2; F[15] = s3; F[16] = s4; F[17] = s5; F[18] = s6; F[19] = s7; for (let i = 5; i < 20; i++) if (Math.abs(F[i]) < 1e-18) F[i] = 0; this.tp = tp; this.hp = hp; this.sp = sp;
  }
}

/** The last gate: looks one block ahead, turns down in time, comes back slowly. It is hardly ever asked. */
const topSource = `
registerProcessor('phi-top', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = [new Float32Array(128), new Float32Array(128)]; this.g = 1; this.was = 1; this.on = true; this.port.onmessage = () => { this.on = false; }; }
  process(i, o) { const a = i[0], y = o[0], T = 0.82; let p = 1e-9; for (let c = 0; c < a.length; c++) { const x = a[c]; for (let k = 0; k < 128; k++) { const v = x[k] < 0 ? -x[k] : x[k]; if (v > p) p = v; } }
    const need = p > T ? T / p : 1, to = Math.min(need, this.was, this.g + (1 - this.g) * 0.016), s = (to - this.g) / 128; this.was = need;
    for (let c = 0; c < 2; c++) { const b = this.b[c], z = y[c], x = a[c] || a[0]; let g = this.g; for (let k = 0; k < 128; k++) { g += s; z[k] = b[k] * g; } if (x) b.set(x); else b.fill(0); } this.g = to; return this.on; }
});`;
const NAMES = ['time', 'back', 'damp', 'spill', 'wide', 'size'] as const, START: SpaceState = { time: 0.86, back: 0.6, damp: 1100, spill: 0.25, wide: 0.6, size: 4 };
export const spaceSource = () => topSource + `
const Space = ${Space.toString()};
registerProcessor('phi-space', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ${JSON.stringify(NAMES.map((name) => ({ name, defaultValue: START[name], automationRate: 'k-rate' })))}; }
  constructor() { super(); this.m = new Space(sampleRate / 2); this.b = Array.from({ length: 7 }, () => new Float32Array(64)); this.h = new Float32Array(4); this.p = {}; this.on = true; this.port.onmessage = () => { this.on = false; }; }
  process(i, o, p) { const b = this.b, s = this.p; for (const k of ${JSON.stringify(NAMES)}) s[k] = p[k][0];
    for (let q = 0; q < 3; q++) { const c = i[q], d = b[q]; if (!c.length) d.fill(0); else if (c.length === 1) { const x = c[0]; for (let k = 0; k < 64; k++) d[k] = (x[2 * k] + x[2 * k + 1]) * 0.5; } else { const x = c[0], y = c[1]; for (let k = 0; k < 64; k++) d[k] = (x[2 * k] + x[2 * k + 1] + y[2 * k] + y[2 * k + 1]) * 0.35; } }
    this.m.run(b[0], b[1], b[2], b[3], b[4], b[5], b[6], s);
    for (let q = 0; q < 4; q++) { const x = b[3 + q], y = o[q >> 1][q & 1]; let l = this.h[q]; for (let k = 0; k < 64; k++) { const v = x[k]; y[2 * k] = (l + v) * 0.5; y[2 * k + 1] = v; l = v; } this.h[q] = l; }
    return this.on; }
});`;

/** the same three doors whether or not the browser can run the processor */
export class Echoes {
  readonly hall: GainNode; readonly slap: GainNode; readonly tape: GainNode; private knobs = new Map<string, Knob>(); private node: AudioWorkletNode | null = null; private convs: ConvolverNode[] = [];
  constructor(private ctx: BaseAudioContext, private hallOut: AudioNode, private tapeOut: AudioNode) { this.hall = gain(ctx, 1); this.slap = gain(ctx, 1); this.tape = gain(ctx, 1); }
  start(processor: boolean) {
    const c = this.ctx; if (processor) { const n = new AudioWorkletNode(c, 'phi-space', { numberOfInputs: 3, numberOfOutputs: 2, outputChannelCount: [2, 2] }); this.hall.connect(n, 0, 0); this.slap.connect(n, 0, 1); this.tape.connect(n, 0, 2); n.connect(this.hallOut, 0); n.connect(this.tapeOut, 1); const p = n.parameters as unknown as Map<string, AudioParam>; for (const k of NAMES) this.knobs.set(k, new Knob(p.get(k)!, START[k], 0.0008)); this.node = n; return; }
    const v = c.createConvolver(), b = c.createBuffer(2, Math.round(1.1 * c.sampleRate), c.sampleRate); for (let k = 0; k < 2; k++) b.getChannelData(k).set(room(c.sampleRate, 1.1, 5, 3, [[0.023, 0.4], [0.047, 0.3]], 31 + k).subarray(0, b.length)); v.normalize = false; v.buffer = b; this.hall.connect(v); this.slap.connect(gain(c, 0.4, v)); v.connect(this.hallOut); this.convs.push(v);
    const d = c.createDelay(1.2), lp = c.createBiquadFilter(), fb = gain(c, START.back * 0.8, d), sp = gain(c, START.spill, this.hall); d.delayTime.value = START.time; lp.frequency.value = START.damp; this.tape.connect(d); d.connect(lp); lp.connect(fb); lp.connect(this.tapeOut); lp.connect(sp); this.knobs.set('back', new Knob(fb.gain, START.back)); this.knobs.set('spill', new Knob(sp.gain, START.spill)); this.knobs.set('time', new Knob(d.delayTime, START.time));
  }
  to(k: keyof SpaceState, v: number, t: number, tau: number) { this.knobs.get(k)?.to(v, t, tau); }
  stop() { this.node?.port.postMessage(0); this.node?.disconnect(); for (const v of this.convs) v.disconnect(); }
}
