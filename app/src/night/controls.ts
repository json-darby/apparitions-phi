// Your hands. One rule for every finger: across steers, up goes faster, down brakes. It works with one thumb anywhere on
// the road. Put a second thumb down and the first keeps steering while the second looks after the speed. Keys do the same
// on a computer. No drawing and no page in here, so it can be tested.
import type { Input } from './ride';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** nothing inside the dead zone, then fine at first and full at the end */
export const curve = (v: number, dead: number, power = 1.35) => { const a = Math.abs(v); return a <= dead ? 0 : Math.sign(v) * Math.pow(Math.min(1, (a - dead) / (1 - dead)), power); };
/** towards `to`, the same at any frame rate */
export const ease = (from: number, to: number, seconds: number, dt: number) => { const v = to + (from - to) * Math.exp(-dt / seconds); return Math.abs(v - to) < 0.002 ? to : v; };

interface Finger { id: number; /** where it counts from */ x0: number; y0: number; x: number; y: number }
export const DEAD = { across: 0.09, up: 0.36, down: 0.36 };

export class Stick {
  /** how far a thumb slides for full lock, in the page's own pixels */
  reach = 76;
  /** in the order they landed: the first steers, the last minds the speed */
  fingers: Finger[] = [];
  get held() { return this.fingers.length > 0; }
  down(id: number, x: number, y: number) { this.up(id); if (this.fingers.length < 2) this.fingers.push({ id, x0: x, y0: y, x, y }); }
  move(id: number, x: number, y: number) {
    const f = this.fingers.find((q) => q.id === id); if (!f) return false; f.x = x; f.y = y; const most = this.reach * 1.12; // go too far and the middle comes along, so coming back is always quick
    const dx = x - f.x0, dy = y - f.y0; if (Math.abs(dx) > most) f.x0 = x - Math.sign(dx) * most; if (Math.abs(dy) > most) f.y0 = y - Math.sign(dy) * most; return true;
  }
  up(id: number) {
    const i = this.fingers.findIndex((q) => q.id === id); if (i < 0) return false; this.fingers.splice(i, 1);
    const f = this.fingers[0]; if (i === 0 && f) f.x0 = f.x; // the thumb that is left takes over the steering from straight ahead
    return true;
  }
  clear() { this.fingers = []; }
  /** what the thumbs are asking for right now */
  want(): Input {
    const a = this.fingers[0]; if (!a) return { steer: 0, gas: 0, brake: 0 }; const b = this.fingers[this.fingers.length - 1], dx = (a.x - a.x0) / this.reach, dy = (b.y - b.y0) / this.reach;
    const lean = a === b ? Math.abs(clamp(dx, -1, 1)) * 0.24 : 0; // a thumb swings in an arc: steering hard must not brake
    return { steer: clamp(curve(dx, DEAD.across), -1, 1), gas: clamp(curve(-Math.min(0, dy), DEAD.up + lean, 1), 0, 1), brake: clamp(curve(Math.max(0, dy), DEAD.down + lean, 1), 0, 1) };
  }
}

const LEFT = ['ArrowLeft', 'a'], RIGHT = ['ArrowRight', 'd'], UP = ['ArrowUp', 'w'], DOWN = ['ArrowDown', 's'];
export class Controls {
  stick = new Stick(); private keys = new Set<string>(); private keyed = false; out: Input = { steer: 0, gas: 0, brake: 0 }; /** seconds of real steering so far, to know when the hint has done its job */ used = 0;
  /** true if it is a key for riding */
  key(k: string, down: boolean) { const mine = [...LEFT, ...RIGHT, ...UP, ...DOWN].includes(k); if (!down) this.keys.delete(k); else if (mine) this.keys.add(k); return mine; }
  /** everything lets go at once: a call, another tab, the screen turning, a menu */
  release() { this.stick.clear(); this.keys.clear(); this.out = { steer: 0, gas: 0, brake: 0 }; }
  read(dt: number): Input {
    const on = (l: string[]) => (l.some((k) => this.keys.has(k)) ? 1 : 0), t = this.stick.want(), side = on(RIGHT) - on(LEFT), o = this.out, steer = clamp(t.steer + side * 0.9, -1, 1); if (side) this.keyed = true; else if (this.stick.held) this.keyed = false;
    o.steer = ease(o.steer, steer, this.keyed ? 0.11 : 0.05, dt); o.gas = ease(o.gas, Math.max(t.gas, on(UP)), 0.12, dt); o.brake = ease(o.brake, Math.max(t.brake, on(DOWN)), 0.07, dt); if (Math.abs(o.steer) > 0.15) this.used += dt; return o;
  }
}
