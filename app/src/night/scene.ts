// Standing in front of somebody. The person waits where they belong from the moment you ride towards them, sees you
// coming, and turns to you; when you get off, the eye of the ride becomes yours on foot. What they feel, say and do is
// asked for here; how a body and a face do it is the people engine's (people/move.ts, people/face.ts).
import type { Frame } from './gl';
import type { Act } from './people/acts';
import { LAST } from './people/acts';
import { stress, type Mood, type Sound } from './people/face';
import type { Folk, Guest } from './people/folk';
import type { Ride } from './ride';
import { facing, type Size, type Visit } from './visits';
import type { Place } from './world';

export type Feeling = 'plain' | 'smile' | 'listen' | 'puzzled' | 'sad' | 'glad';
const FEEL: Record<Feeling, Mood> = { plain: { smile: 0.24 }, smile: { smile: 0.6 }, listen: { smile: 0.26, open: 0.10 }, puzzled: { puzzled: 1 }, sad: { sad: 0.75 }, glad: { smile: 1, teeth: 0.9 } };
const { sin, cos, atan, PI, exp, min } = Math, ease = (t: number) => { const x = min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/** seconds for the rider's head to come round to them once the bike has stopped, and to go back to the road */
const ROUND = 1.15, BACK = 0.6;
/** face to face the chin comes up a little: a head left to hang looks out from under its own brow, radians */
const LIFT = -0.18; // rad: the walk holds a head a little down; face to face it comes up to where their portrait has it
/** seconds to go dark, and to come back */
const DARK = 0.32, LIGHT = 0.5;

export class Scene {
  readonly guest: Guest; readonly h: number; private x: number; private z: number; private eye: { x: number; z: number; y: number; a: number }; private cm: number;
  /** you are off the bike and in front of them */ on = false; private t = 0; private act: Act = 'none'; private actT = 0; private glass = false; private nodT = 9; private nods = 0; private tilt = 0; private lean = 0; private waved = false; private feeling: Feeling = 'plain';
  /** where your own eyes rest, across and up from straight at where they stand, m: it goes after their face, a little behind it, as anybody's does */ private rest = [0, 0]; private fresh = true;
  /** how far the rider's head has come round to them, 0..1 */ private turned = 0; private here = false;
  private dip = 0; private going: { to: boolean; done: () => void } | null = null;

  constructor(folk: Folk, readonly place: Place, readonly visit: Visit) {
    const st = place.street, b = st.base, side = st.dir > 0 ? -1 : 1; this.z = st.z(place.s) + visit.spot.along; this.x = side * (st.face - visit.spot.out); this.h = (-side * PI) / 2;
    const one = folk.cast.find((c) => c.name === visit.who)!; this.cm = one.person.build && 'cm' in one.person ? (one.person as { cm: number }).cm : one.tall * 100; const a = this.h + visit.view.round * side;
    this.eye = { x: this.x + sin(a) * visit.view.far, z: this.z + cos(a) * visit.view.far, y: 0.16 + this.cm * 0.0093 + 0.02, a };
    this.guest = folk.invite(visit.who, b, this.x, this.z, this.h, [[this.eye.x, this.eye.z, 0.6], [(this.x + this.eye.x) / 2, (this.z + this.eye.z) / 2, 0.5]]); this.guest.still = 'hang'; this.guest.wear = visit.wear; this.guest.act = (dt) => this.live(dt);
  }
  private you: { x: number; y: number; z: number; d: number } | null = null;
  /** where the rider is, for somebody waiting on the pavement: null when they are nowhere near. `here` once they have stopped for this place */
  watch(ride: Ride, here: boolean, dt: number) { const st = ride.st; if (here && !this.here) this.waved = false; this.here = here; this.turned = min(1, Math.max(0, this.turned + (here ? dt / ROUND : -dt / BACK))); if (this.on) return; if (st.base !== this.place.street.base) { this.you = null; return; } const z = st.z(ride.s), x = ride.x * st.dir, d = Math.hypot(x - this.x, z - this.z); this.you = d < 45 ? { x, y: 1.65, z, d } : null; }
  feel(f: Feeling) { this.feeling = f; }
  /** yes, yes */
  nod(times = 2) { this.nodT = 0; this.nods = times; }
  do(a: Act, drink?: Guest['drink']) { this.act = a; this.actT = 0; if (a === 'give') { this.glass = true; this.guest.drink = drink; } }
  /** they say something: the mouths of it, and how far into the clip it is by now */
  say(sounds: Sound[], t: () => number) { this.guest.line = { sounds, t }; }
  hush() { this.guest.line = null; }
  /** dark, change, light again. `to` is whether you are on foot */
  cut(to: boolean, done: () => void = () => {}) { this.going = { to, done }; }
  /** how dark it is, 0..1 */
  get dark() { return ease(this.dip); }

  private live(dt: number) {
    const g = this.guest, w = g.soul.want, talk = !!g.line; this.t += dt; this.actT += dt; this.nodT += dt;
    if (this.on) g.soul.lookTo(this.eye.x, this.eye.y, this.eye.z); else if (this.you) { const y = this.you; g.soul.lookTo(y.x, y.y, y.z); if (this.turned > 0.3 && !this.waved && this.act === 'none') { this.waved = true; this.do('wave'); } } else w.look = null;
    const last = LAST[this.act]; if (last !== undefined && this.actT > last) { this.act = 'none'; }
    if (this.glass && (this.act !== 'give' || this.actT > 3.6)) this.glass = false; // it is out of sight by now: put down beside them
    w.hold = this.glass ? 'glass' : null; w.act = this.act !== 'none' ? this.act : talk ? 'talk' : 'none';
    g.mood = !this.on ? { smile: this.you && this.you.d < 20 ? 0.7 : 0.2 } : FEEL[this.feeling];
    if (this.on && g.at) { const e = this.eye, dx = g.at[0] - e.x, dz = g.at[2] - e.z, far = -(dx * sin(e.a) + dz * cos(e.a)), to = [Math.atan2(dx * cos(e.a) - dz * sin(e.a), far), Math.atan2(g.at[1] - e.y, far)], f = this.fresh ? 1 : 1 - exp(-dt * 2.6); this.rest[0] += (to[0] - this.rest[0]) * f; this.rest[1] += (to[1] - this.rest[1]) * f; this.fresh = false; } else if (!this.on) this.fresh = true;
    const k = 1 - exp(-dt * 6); this.tilt += ((this.on && this.feeling === 'puzzled' ? 0.07 : this.feeling === 'glad' ? -0.03 : 0) - this.tilt) * k; this.lean += ((this.on && this.feeling === 'puzzled' ? 0.02 : 0) - this.lean) * k; const n = this.nods * 0.42;
    w.tilt = this.tilt; w.nod = this.lean + (this.on ? LIFT : 0) + (this.nodT < n ? 0.05 * (1 - cos((this.nodT / 0.42) * 2 * PI)) * ease((n - this.nodT) / 0.2) : 0) + (g.line ? 0.030 * stress(g.line.sounds, g.line.t() + 0.12) : 0); // the head goes along with the words that matter, a degree or two
  }
  /** back on the bike at once, whatever was going on */
  reset() { this.on = false; this.dip = 0; this.going = null; this.act = 'none'; this.glass = false; this.feeling = 'plain'; this.hush(); }
  /** the dip to dark moves on */
  step(dt: number) { if (this.going) { this.dip = min(1, this.dip + dt / DARK); if (this.dip >= 1) { const q = this.going; this.going = null; this.on = q.to; if (!q.to) { this.act = 'none'; this.glass = false; this.feeling = 'plain'; this.hush(); } q.done(); } } else if (this.dip > 0) this.dip = Math.max(0, this.dip - dt / LIGHT); }
  /** still on the bike, stopped: your head comes round until they are in front of you, and the bars go out of sight with the road */
  glance(f: Frame, size: Size) {
    if (this.turned <= 0 || this.on) return; const k = ease(this.turned), b = this.place.street.base, p = b.world(this.x, 0, this.z - b.z0), c = f.cam, dx = p.x - c.x, dz = p.z - c.z, up = Math.tan(f.fov / 2), q = facing(size), yaw = Math.atan2(dx, dz) - atan(q.x * up * (size.w / size.h)), by = Math.atan2(sin(yaw - c.yaw), cos(yaw - c.yaw)) * k, pitch = Math.atan2(p.y + 0.16 + this.cm * 0.0093 - c.y, Math.hypot(dx, dz)) - atan(q.y * 0.62 * up);
    c.yaw += by; c.pitch += (pitch - c.pitch) * k; c.roll *= 1 - k; f.cockpit.look = (f.cockpit.look ?? 0) + by;
  }
  /** the picture from where you stand, with their face clear of the words */
  frame(f: Frame, size: Size) {
    if (!this.on) { f.fade *= 1 - this.dark; return; }
    const b = this.place.street.base, e = this.eye, s = e.z - b.z0, W = b.world(e.x, 0, s), yaw = b.at(s).yaw, q = facing(size), up = q.tall / 2 / this.visit.view.far, across = (up * size.w) / size.h, fov = 2 * atan(up), turn = -atan(q.x * across), down = -atan(q.y * up);
    Object.assign(f.cam, { x: W.x, y: W.y + e.y, z: W.z, yaw: yaw + e.a + PI + turn - this.rest[0], pitch: down + this.rest[1], roll: 0, up: e.y });
    f.on = b; f.s = s; f.x = e.x; f.fov = fov; f.bike = { x: W.x, z: W.z, yaw, s, off: e.x }; f.cockpit.on = false; f.words = []; f.board = undefined; f.rush = 0; f.hit = 0; f.speed = 0; f.fade *= 1 - this.dark;
  }
}
