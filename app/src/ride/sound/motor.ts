// A small modern engine as you hear it from the saddle: a soft hum that climbs, the belt whirring round, a little breath.
// There are no separate bangs in it. The hum is one smooth wave whose parts lie too far apart to flutter against each
// other, and whose phases are spread so that it has no edges. One class does your own scooter live (inside an audio
// worklet), the fallback loops, and every engine that rides past. It must stay self-contained: the worklet is made from
// its own source text, so nothing outside the class can be used.

export interface MotorShape {
  /** hum cycles in one turn of the crank (even), and how much of the octave below lies under it */ hum: number; sub: number;
  /** how fast the harmonics fall away with the throttle shut and open: larger is rounder */ shut: number; open: number;
  /** where the top is rounded off, Hz */ top: number;
  /** air in the airbox and pipe, and the whirr of belt and gears */ breath: number; whirr: number;
}
export interface MotorState { rpm: number; load: number; road: number; brake: number; squeak: number; alive: number }

export class Motor {
  private s: MotorShape; private sr: number; private seed: number; private soft: Float32Array; private full: Float32Array;
  private ph = 0; private slow = 0; private lp = 0; private lp2 = 0; private b1 = 0; private b2 = 0; private w1 = 0; private w2 = 0; private gear = 0; private sq = 0; private sqf = 0; private n3 = 0;
  private rpm = 0; private load = 0; private road = 0; private sk = 0; private al = 0;
  constructor(shape: MotorShape, sr: number, seed = 7) { this.s = shape; this.sr = sr; this.seed = (seed * 7919 + 104729) | 0; this.soft = this.wave(shape.shut, shape.sub * 0.2); this.full = this.wave(shape.open, shape.sub); this.slow = (seed % 97) / 97; }
  /** two turns of the hum: every second partial is the hum itself, the ones between them, softer and gone sooner, fill it in; with the throttle shut they all but vanish, or a slow engine would putter */
  private wave(fall: number, sub: number) {
    const N = 2048, H = 36, d = new Float32Array(N + 1); let e = 0;
    for (let h = 1; h <= H; h++) { const even = h % 2 === 0; const a = even ? Math.pow(h / 2, -fall) * Math.exp(-h / 26) : sub * Math.pow((h + 1) / 2, -fall - 0.35) * Math.exp(-h / 14), p = (Math.PI * h * h) / H; for (let i = 0; i < N; i++) d[i] += a * Math.sin((2 * Math.PI * h * i) / N + p); }
    for (let i = 0; i < N; i++) e += d[i] * d[i]; const g = 1 / Math.sqrt(e / N); for (let i = 0; i < N; i++) d[i] *= g; d[N] = d[0]; return d;
  }
  /** jumps straight to a state, for loops */
  settle(p: MotorState) { this.rpm = p.rpm; this.load = p.load; this.road = p.road; this.sk = p.squeak; this.al = p.alive; }

  run(out: Float32Array, p: MotorState) {
    if (!this.rpm) this.settle(p); const s = this.s, sr = this.sr, n = out.length, A = this.soft, B = this.full;
    const dr = (p.rpm - this.rpm) / n, dl = (p.load - this.load) / n, dv = (p.road - this.road) / n, ds = (p.squeak - this.sk) / n, da = (p.alive - this.al) / n;
    const kt = 1 - Math.exp((-2 * Math.PI * s.top * (0.7 + 0.5 * p.load)) / sr), fb = 2 * Math.sin((Math.PI * 300) / sr), fw = 2 * Math.sin((Math.PI * Math.min(2600, 700 + 0.09 * p.rpm + 42 * p.road)) / sr);
    const below = (p.rpm * s.hum) / 120, deep = below < 36 ? 0 : below > 60 ? 1 : (below - 36) / 24; // the octave below comes in only once it is too fast to be counted
    let ns = this.seed, mPh = this.ph, mSlow = this.slow, mLp = this.lp, mLp2 = this.lp2, mB1 = this.b1, mB2 = this.b2, mW1 = this.w1, mW2 = this.w2, mGear = this.gear, mSq = this.sq, mSqf = this.sqf, mN3 = this.n3, mRpm = this.rpm, mLoad = this.load, mRoad = this.road, mSk = this.sk, mAl = this.al;
    mSlow += n / sr; const drift = 0.19 + 0.05 * Math.sin(mSlow * 1.9) + 0.03 * Math.sin(mSlow * 0.73 + 1); // a second reading of the same wave, wandering slowly behind the first: warmth
    const dd = (drift - (this.off || drift)) / n; let off = this.off || drift;
    for (let i = 0; i < n; i++) {
      mRpm += dr; mLoad += dl; mRoad += dv; mSk += ds; mAl += da; off += dd; const L = mLoad < 0 ? 0 : mLoad > 1 ? 1 : mLoad;
      ns ^= ns << 13; ns ^= ns >>> 17; ns ^= ns << 5; const w = ns * 4.656612873e-10;
      mPh += (mRpm * s.hum) / 120 / sr; if (mPh >= 1) mPh -= 1;
      let x = mPh * 2048, k = x | 0, u = x - k; const a1 = A[k] + (A[k + 1] - A[k]) * u, b1 = B[k] + (B[k + 1] - B[k]) * u;
      let q = mPh + off; if (q >= 1) q -= 1; x = q * 2048; k = x | 0; u = x - k; const a2 = A[k] + (A[k + 1] - A[k]) * u, b2 = B[k] + (B[k + 1] - B[k]) * u;
      const rev = mRpm / 6500, f = L * deep, hum = (a1 + 0.22 * a2) * (1 - f) + (b1 + 0.22 * b2) * f; mLp += (hum - mLp) * kt; mLp2 += (mLp - mLp2) * kt;
      let y = mLp2 * (0.5 + 0.5 * L) * (0.45 + 0.55 * (rev > 1.25 ? 1.25 : rev)) * 0.2;
      // breath: air going in, a wide soft band, steady
      const hb = w - mB2 - 1.9 * mB1; mB1 += fb * hb; mB2 += fb * mB1; y += mB1 * s.breath * (0.45 + 0.55 * L) * (0.3 + 0.7 * (rev > 1 ? 1 : rev));
      // belt and gears: a whirr that goes with the wheels more than the engine, and a trace of a note inside it
      const hw = w - mW2 - 1.1 * mW1; mW1 += fw * hw; mW2 += fw * mW1; const sp = mRoad > 16 ? 1 : mRoad / 16; y += mW1 * s.whirr * (0.12 * rev + 0.88 * sp) * (0.7 + 0.3 * L);
      if (mRoad > 0.3) { mGear += (46 * mRoad) / sr; if (mGear >= 1) mGear -= 1; const g = mGear < 0.5 ? mGear * 4 - 1 : 3 - mGear * 4; y += g * (1.5 - 0.5 * g * g) * 0.0035 * sp * s.whirr * 20 * (0.4 + 0.6 * L); }
      y *= mAl;
      // the front brake sings for the last few metres
      if (mSk > 0.002) { mN3 += (w - mN3) * 0.01; mSqf += (1980 + mN3 * 900 + mSk * 120) / sr; if (mSqf > 1) mSqf -= 1; mSq += (0.6 - mSq) * 0.004; const g = mSqf * 6.2831853; y += (Math.sin(g + 0.8 * Math.sin(g)) + 0.3 * Math.sin(g * 2)) * mSk * mSq * 0.03; }
      out[i] = y + w * 1e-9;
    }
    this.off = off; this.ph = mPh; this.slow = mSlow; this.lp = mLp; this.lp2 = mLp2; this.b1 = mB1; this.b2 = mB2; this.w1 = mW1; this.w2 = mW2; this.gear = mGear; this.sq = mSq; this.sqf = mSqf; this.n3 = mN3; this.rpm = mRpm; this.load = mLoad; this.road = mRoad; this.sk = mSk; this.al = mAl; this.seed = ns;
  }
  private off = 0;
}

/** your scooter: a quiet, modern 125–160 with a belt drive */
export const SCOOTER: MotorShape = { hum: 2, sub: 0.5, shut: 1.45, open: 1.1, top: 1900, breath: 0.62, whirr: 0.07 };
/** a tuk-tuk: rounder than life, a tone brighter than the scooters */
export const TWOSTROKE: MotorShape = { hum: 4, sub: 0.5, shut: 1.4, open: 1.05, top: 2200, breath: 0.2, whirr: 0.045 };
export const DIESEL: MotorShape = { hum: 6, sub: 0.28, shut: 1.7, open: 1.35, top: 1000, breath: 0.2, whirr: 0.02 };
export const PICKUP: MotorShape = { hum: 4, sub: 0.28, shut: 1.6, open: 1.25, top: 1200, breath: 0.2, whirr: 0.02 };
export const SALOON: MotorShape = { hum: 4, sub: 0.4, shut: 1.7, open: 1.4, top: 1000, breath: 0.15, whirr: 0.015 };

/** the text of the worklet: the class above and a thin shell round it. It runs at half rate and is drawn smooth between. */
export const workletSource = () => `
const Motor = ${Motor.toString()};
registerProcessor('phi-motor', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['rpm','load','road','brake','squeak','alive'].map((name) => ({ name, defaultValue: name === 'rpm' ? 1900 : 0, automationRate: 'k-rate' })); }
  constructor(o) { super(); this.m = new Motor(o.processorOptions.shape, sampleRate / 2, 7); this.s = { rpm: 1900, load: 0, road: 0, brake: 0, squeak: 0, alive: 0 }; this.h = new Float32Array(67); this.w = this.h.subarray(3); this.on = true; this.port.onmessage = () => { this.on = false; }; }
  process(i, o, p) { const s = this.s, h = this.h, y = o[0][0]; s.rpm = p.rpm[0]; s.load = p.load[0]; s.road = p.road[0]; s.brake = p.brake[0]; s.squeak = p.squeak[0]; s.alive = p.alive[0]; h[0] = h[64]; h[1] = h[65]; h[2] = h[66]; this.m.run(this.w, s); for (let k = 0; k < 64; k++) { y[2 * k] = h[k + 1]; y[2 * k + 1] = (h[k + 1] + h[k + 2]) * 0.5625 - (h[k] + h[k + 3]) * 0.0625; } return this.on; }
});`;

/** the scooter's belt drive: what the revs do for a given throttle and road speed. The revs jump and hold; the road catches up. */
export class Drive {
  rpm = 1900; load = 0; private hunt = 0;
  step(dt: number, v: number, gas: number, brake: number) {
    this.hunt += dt; const idle = 1900 + Math.sin(this.hunt * 1.1) * 7, wander = 1 + 0.004 * Math.sin(this.hunt * 0.63) + 0.002 * Math.sin(this.hunt * 1.37 + 2), locked = v * 262 * wander, hold = (3300 + 2700 * Math.pow(gas, 0.9)) * wander * (0.97 + v * 0.002); // top gear, and where the variator holds the engine
    let want = gas > 0.03 ? Math.max(hold * Math.min(1, 0.68 + v / 20), locked) : v > 2 ? Math.max(2300, v * 262) : idle; want = Math.min(7600, want);
    const tau = want > this.rpm ? 0.24 + 0.2 * (1 - gas) : 0.6; this.rpm += (want - this.rpm) * (1 - Math.exp(-dt / tau));
    const l = gas > 0.03 ? 0.2 + 0.8 * gas : 0.08; this.load += (l * (1 - 0.5 * brake) - this.load) * (1 - Math.exp(-dt / (l > this.load ? 0.16 : 0.38))); return this.rpm; // let go, and it settles; it never coughs
  }
}
