import { describe, expect, it } from 'vitest';
import { Controls, Stick, curve, ease } from './controls';
import { framing, stageOf, toPage, toStage } from './stage';

describe('the screen, upright and turned', () => {
  it('turns only when the page is upright, and gives the game a landscape to fill', () => {
    expect(stageOf(390, 844, false)).toMatchObject({ turn: 0, w: 390, h: 844, shape: 'tall' });
    expect(stageOf(390, 844, true)).toMatchObject({ turn: 1, w: 844, h: 390, shape: 'wide' });
    expect(stageOf(390, 844, true, -1)).toMatchObject({ turn: -1, w: 844, h: 390, shape: 'wide' });
    expect(stageOf(844, 390, true)).toMatchObject({ turn: 0, w: 844, h: 390, shape: 'wide' }); // the phone itself came round: nothing left to turn
    expect(stageOf(820, 1180, false).shape).toBe('roomy'); expect(stageOf(1440, 900, false).shape).toBe('roomy');
  });
  it('puts every corner where you see it', () => {
    const a = stageOf(390, 844, true, 1); // its top runs down the right edge of the page
    expect(toStage(a, 390, 0)).toEqual({ x: 0, y: 0 }); expect(toStage(a, 390, 844)).toEqual({ x: 844, y: 0 }); expect(toStage(a, 0, 0)).toEqual({ x: 0, y: 390 });
    const b = stageOf(390, 844, true, -1); expect(toStage(b, 0, 844)).toEqual({ x: 0, y: 0 }); expect(toStage(b, 0, 0)).toEqual({ x: 844, y: 0 });
    for (const s of [a, b, stageOf(390, 844, false)]) for (const [x, y] of [[12, 700], [300, 33]]) { const p = toStage(s, x, y); expect(toPage(s, p.x, p.y)).toEqual({ x, y }); expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(s.w); expect(p.y).toBeLessThanOrEqual(s.h); }
  });
  it('steers the way your thumb goes as you see it, in the turned game too', () => {
    for (const [way, dx, dy] of [[1, 0, 60], [-1, 0, -60]] as const) { const s = stageOf(390, 844, true, way), k = new Stick(), p = toStage(s, 200, 400), q = toStage(s, 200 + dx, 400 + dy); k.down(1, p.x, p.y); k.move(1, q.x, q.y); expect(k.want().steer).toBeGreaterThan(0.5); expect(k.want().brake).toBe(0); }
    const s = stageOf(390, 844, true, 1), k = new Stick(), p = toStage(s, 200, 400), q = toStage(s, 270, 400); k.down(1, p.x, p.y); k.move(1, q.x, q.y); expect(k.want().gas).toBeGreaterThan(0.6); expect(k.want().steer).toBe(0); // towards the game's own top
  });
  it('frames every shape without a jump, and never opens past about 92 degrees across', () => {
    let last = framing(300, 1000); for (let a = 0.3; a < 2.6; a += 0.01) { const f = framing(1000 * a, 1000); expect(Math.abs(f.fov - last.fov)).toBeLessThan(0.02); expect(Math.abs(f.eye[1] - last.eye[1])).toBeLessThan(0.01); expect(2 * Math.atan(Math.tan(f.fov / 2) * a)).toBeLessThan(1.62); last = f; }
  });
});

describe('hands', () => {
  it('has a dead zone, is fine in the middle and full at the end', () => { expect(curve(0.05, 0.09)).toBe(0); expect(curve(1, 0.09)).toBe(1); expect(curve(-1.4, 0.09)).toBe(-1); expect(curve(0.5, 0.09)).toBeLessThan(0.5); expect(curve(0.5, 0.09)).toBeCloseTo(-curve(-0.5, 0.09)); });
  it('is the same at any frame rate', () => { let a = 0, b = 0; for (let i = 0; i < 6; i++) a = ease(a, 1, 0.1, 1 / 60); for (let i = 0; i < 12; i++) b = ease(b, 1, 0.1, 1 / 120); expect(a).toBeCloseTo(b, 5); });
  it('one thumb does it all, and steering hard never brakes by accident', () => {
    const k = new Stick(); k.down(1, 100, 500); expect(k.want()).toEqual({ steer: 0, gas: 0, brake: 0 }); k.move(1, 176, 530); expect(k.want().steer).toBeGreaterThan(0.95); expect(k.want().brake).toBe(0); k.move(1, 100, 420); expect(k.want().gas).toBeGreaterThan(0.9); k.move(1, 110, 580); expect(k.want().brake).toBeGreaterThan(0.9);
  });
  it('comes straight back however far the thumb went', () => { const k = new Stick(); k.down(1, 100, 500); k.move(1, 400, 500); expect(k.want().steer).toBe(1); k.move(1, 400 - k.reach * 1.12, 500); expect(k.want().steer).toBe(0); });
  it('two thumbs: the first steers, the second minds the speed, and either can leave', () => {
    const k = new Stick(); k.down(1, 100, 300); k.down(2, 700, 300); k.move(1, 160, 300); k.move(2, 640, 380); const w = k.want(); expect(w.steer).toBeGreaterThan(0.5); expect(w.brake).toBeGreaterThan(0.9); k.down(3, 400, 300); expect(k.fingers.length).toBe(2);
    k.up(1); expect(k.want().steer).toBe(0); expect(k.want().brake).toBeGreaterThan(0.7); k.move(2, 700, 380); expect(k.want().steer).toBeGreaterThan(0.5); k.up(2); expect(k.want()).toEqual({ steer: 0, gas: 0, brake: 0 }); expect(k.held).toBe(false);
  });
  it('a finger it never saw land does nothing', () => { const k = new Stick(); expect(k.move(9, 10, 10)).toBe(false); expect(k.up(9)).toBe(false); expect(k.held).toBe(false); });
  it('letting go lets go of everything, keys too', () => {
    const c = new Controls(); c.key('ArrowLeft', true); c.stick.down(1, 0, 0); c.stick.move(1, 0, 90); for (let i = 0; i < 60; i++) c.read(1 / 60); expect(c.out.steer).toBeLessThan(-0.8); expect(c.out.brake).toBeGreaterThan(0.9); c.release(); expect(c.read(1 / 60)).toEqual({ steer: 0, gas: 0, brake: 0 }); c.stick.move(1, 90, 90); expect(c.read(1 / 60).steer).toBe(0);
  });
  it('a key eases in and out, and other keys are not for riding', () => { const c = new Controls(); expect(c.key('d', true)).toBe(true); expect(c.key('x', true)).toBe(false); const a = c.read(1 / 60).steer; expect(a).toBeGreaterThan(0); expect(a).toBeLessThan(0.3); for (let i = 0; i < 60; i++) c.read(1 / 60); expect(c.out.steer).toBeCloseTo(0.9, 1); c.key('d', false); for (let i = 0; i < 60; i++) c.read(1 / 60); expect(c.out.steer).toBe(0); });
});
