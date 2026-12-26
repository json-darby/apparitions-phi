// The open microphone while you ride: sound goes straight to the matcher on the device and is thrown away.
import type { Heard, OrderEar, Utterance } from '../ride/command';

const TAP = `class PhiTap extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(512);this.n=0}process(i){const c=i[0]&&i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===512){this.port.postMessage(this.b,[this.b.buffer]);this.b=new Float32Array(512);this.n=0}}return true}}registerProcessor('phi-tap',PhiTap);`;
/** what the browser will say if we ask: 'prompt' means a question will pop up, and nobody should be riding when it does */
export async function micState(): Promise<'granted' | 'denied' | 'prompt' | 'none'> {
  if (!navigator.mediaDevices?.getUserMedia) return 'none'; try { return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state; } catch { return 'prompt'; }
}
export class Listener {
  level = 0; allowed: string[] = []; onHeard: (h: Heard) => void = () => {}; /** a call took it, or it was unplugged */ onLost: () => void = () => {}; speaking = false; private on = false; private held = 0; private shut = false;
  private constructor(private stream: MediaStream, private nodes: AudioNode[], private u: Utterance) { for (const t of stream.getAudioTracks()) t.addEventListener('ended', () => { if (!this.shut) this.onLost(); }); }
  /** `answered` runs as soon as the browser has let us in, before the matcher has loaded */
  static async open(ctx: AudioContext, answered: () => void = () => {}): Promise<Listener> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
    const code = import('../ride/command'); code.catch(() => {}); const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); answered();
    try {
      const mod = await code, ear: OrderEar = await mod.OrderEar.load(), u = new mod.Utterance(ctx.sampleRate, { ear, allowed: ['left', 'straight', 'right'], early: true }), src = ctx.createMediaStreamSource(stream), mute = ctx.createGain(); mute.gain.value = 0; mute.connect(ctx.destination); let tap: AudioNode; let me: Listener | null = null; const got = (c: Float32Array) => me?.chunk(c);
      try { const url = URL.createObjectURL(new Blob([TAP], { type: 'application/javascript' })); await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url); const n = new AudioWorkletNode(ctx, 'phi-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 }); n.port.onmessage = (e: MessageEvent<Float32Array>) => got(e.data); tap = n; }
      catch { const n = ctx.createScriptProcessor(1024, 1, 1); n.onaudioprocess = (e) => got(Float32Array.from(e.inputBuffer.getChannelData(0))); tap = n; }
      src.connect(tap); tap.connect(mute); me = new Listener(stream, [src, tap, mute], u); return me;
    } catch (e) { stream.getTracks().forEach((t) => t.stop()); throw e; }
  }
  /** listen for these, or for nothing */
  want(allowed: string[]) { const key = allowed.join(); if (key === this.allowed.join() && this.on === allowed.length > 0) return; this.allowed = allowed; this.on = allowed.length > 0; this.speaking = false; this.u.reset(allowed); }
  /** our own voice clips must not be taken for yours */
  hold(seconds: number) { this.held = performance.now() + seconds * 1000; this.u.reset(); }
  private chunk(c: Float32Array) {
    let e = 0; for (let i = 0; i < c.length; i++) e += c[i] * c[i]; this.level = Math.max(Math.sqrt(e / c.length), this.level * 0.86); if (!this.on || performance.now() < this.held) return;
    const st = this.u.push(c); this.speaking = st === 'speaking'; const early = st === 'speaking' ? this.u.guess() : null; if (early) { this.u.reset(); this.speaking = false; this.onHeard(early); return; }
    if (st === 'done') { const h = this.u.heard(); this.u.reset(); this.speaking = false; if (h) this.onHeard(h); }
  }
  close() { this.shut = true; this.stream.getTracks().forEach((t) => t.stop()); for (const n of this.nodes) try { n.disconnect(); } catch { /* gone already */ } }
}
