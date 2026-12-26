import { describe, expect, it } from 'vitest';
import model from './command.model.json';
import probe from './command.probe.json';
import { OrderEar, PLACES, RATE, TURNS, Utterance, type Heard, type OrderModel } from './command';

// A few of the course's own recordings (8-bit, 16 kHz). The real measurements are made by tools/ride-orders.mts on voices left out.
const ear = new OrderEar(model as OrderModel), JUNCTION = ['left', 'right', 'straight'], WITH_STOP = [...TURNS] as string[], TOWN = PLACES.filter((p) => p !== 'airport') as string[];
const clips = probe.map((p) => { const q = new Int8Array(Uint8Array.from(atob(p.ulaw), (c) => c.charCodeAt(0)).buffer); return { ...p, pcm: Float32Array.from(q, (v) => (Math.sign(v) * (Math.pow(256, Math.abs(v) / 127) - 1)) / 255 / 3) }; });
const clip = (thai: string) => clips.find((c) => c.thai === thai)!.pcm;
const silence = (s: number) => new Float32Array(Math.round(s * RATE));
const join = (...p: Float32Array[]) => { const out = new Float32Array(p.reduce((n, q) => n + q.length, 0)); let at = 0; for (const q of p) { out.set(q, at); at += q.length; } return out; };

/** an engine, wind and a slow bass note, `level` loud */
function road(n: number, level: number, seed = 7): Float32Array {
  let s = seed, low = 0, mid = 0;
  return Float32Array.from({ length: n }, (_, i) => {
    s = (s * 16807) % 2147483647; const w = (s / 2147483647) * 2 - 1, t = i / RATE;
    low += 0.05 * (w - low); mid += 0.35 * (w - mid);
    return level * (((t * 88) % 1) * 0.9 - 0.45 + low * 2.4 + (mid - low) * 0.5 + 0.35 * Math.sin(2 * Math.PI * 55 * t));
  });
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
const over = (x: Float32Array, noise: Float32Array) => x.map((v, i) => v + noise[i]);
/** the microphone, 1024 samples at a time; every finished utterance, with when it came (seconds) */
function live(x: Float32Array, allowed: string[], rate = RATE): { h: Heard; at: number }[] {
  const u = new Utterance(rate, { ear, allowed }), out: { h: Heard; at: number }[] = [];
  for (let i = 0; i < x.length; i += 1024) if (u.push(x.slice(i, i + 1024)) === 'done') { out.push({ h: u.heard()!, at: Math.min(x.length, i + 1024) / rate }); u.reset(); }
  return out;
}

describe('hearing a direction', () => {
  it('turns the way it was told, in quiet and over the engine, and answers at once', () => {
    for (const c of clips.filter((q) => q.id)) {
      const allowed = WITH_STOP.includes(c.id!) ? WITH_STOP : TOWN, x = join(silence(1.2), c.pcm, silence(1)), end = 1.2 + c.pcm.length / RATE;
      for (const y of [over(x, road(x.length, 0.001)), over(x, road(x.length, (rms(c.pcm) / rms(road(RATE, 1))) * Math.pow(10, -10 / 20)))]) {
        const sure = live(y, allowed).filter((q) => q.h.sure);
        expect(sure.map((q) => q.h.id), c.thai).toEqual([c.id]);
        expect(sure[0].at - end, c.thai).toBeLessThan(0.45);
      }
    }
  });
  it('hears the same through a 48 kHz microphone', () => {
    const x = over(join(silence(1), clip('ขวา'), silence(0.8)), road(RATE * 4, 0.002)), up = Float32Array.from({ length: x.length * 3 }, (_, i) => { const a = Math.floor(i / 3), f = i / 3 - a; return x[a] * (1 - f) + (x[a + 1] ?? 0) * f; });
    expect(live(up, JUNCTION, 48000).map((q) => [q.h.id, q.h.sure])).toEqual([['right', true]]);
    expect(ear.hearTake(up, 48000, JUNCTION).id).toBe('right');
  });
  it('is not moved by silence, by the road, or by other words', () => {
    expect(ear.hear(silence(1), RATE, WITH_STOP)).toMatchObject({ id: null, sure: false });
    expect(ear.hear(clip('ซ้าย'), RATE, [])).toMatchObject({ id: null, sure: false });
    for (const seed of [3, 11, 29]) expect(live(road(RATE * 8, 0.05, seed), WITH_STOP).filter((q) => q.h.sure)).toEqual([]);
    for (const c of clips.filter((q) => !q.id)) for (const set of [WITH_STOP, TOWN]) expect(live(join(silence(1), c.pcm, silence(0.8)), set).filter((q) => q.h.sure), c.thai).toEqual([]);
  });
  it('takes only what is allowed just now', () => {
    for (const c of clips.filter((q) => q.id)) {
      const wrong = WITH_STOP.includes(c.id!) ? TOWN : WITH_STOP;
      expect(ear.hear(join(silence(0.1), c.pcm, silence(0.1)), RATE, wrong).sure, c.thai).toBe(false);
    }
    expect(ear.hear(clip('จอดที่นี่'), RATE, JUNCTION).sure).toBe(false);
    expect(ear.hear(clip('จอดที่นี่'), RATE, WITH_STOP)).toMatchObject({ id: 'stop', sure: true });
  });
  it('goes on working for minutes, and one listener does not touch the other', () => {
    const x = join(...Array.from({ length: 6 }, () => join(silence(5.5), clip('ซ้าย'))), silence(1));
    expect(live(over(x, road(x.length, 0.002)), JUNCTION).filter((q) => q.h.sure).map((q) => q.h.id)).toEqual(Array(6).fill('left'));
    const a = ear.beliefs(clip('ซ้าย'), ['left']).p.get('left')!, b = ear.beliefs(clip('ซ้าย')).p.get('left')!;
    expect(a).toBe(b);
  });
  it('is quick', () => {
    const x = clip('เลี้ยวซ้ายครับ'); ear.hear(x, RATE, WITH_STOP);
    const t = performance.now(); for (let i = 0; i < 10; i++) ear.hear(x, RATE, WITH_STOP);
    expect((performance.now() - t) / 10).toBeLessThan(120);
  });
});
