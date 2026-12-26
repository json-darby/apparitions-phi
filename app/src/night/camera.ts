// Your eyes on the bike: where the camera is and which way it points, worked out from the ride. No drawing in here, so what
// you see can be measured for smoothness.
import type { Ride } from './ride';
import type { Framing } from './stage';

export interface Eye { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; /** height above the road */ up: number; /** how far the lean carries you sideways */ side: number; /** the part of the lean the horizon does not show */ rest: number; buzz: number; fov: number }
/** `calm`: 1, or less for someone who has asked their phone for less movement */
export function eyeOf(r: Ride, view: Framing, calm = 1): Eye {
  const p = r.pose(), lean = r.lean.p, head = lean * view.tip * calm, up = 1.5 - (1 - Math.cos(lean)) * 0.5 + r.bob.p * calm, side = Math.sin(lean) * 0.42, sh = r.shake * calm;
  const buzz = Math.sin(r.time * 97) * 0.0007 * Math.min(1, r.v / 2 + (r.stopped ? 1 : 0)) * (1 - Math.min(1, r.v / 20)) * calm; // the engine, felt more when it is slow
  return { x: p.x + Math.cos(p.yaw) * side, y: p.y + up, z: p.z - Math.sin(p.yaw) * side, yaw: p.yaw + r.look.p * view.look + Math.sin(r.time * 41) * 0.012 * sh, pitch: p.pitch + view.pitch + r.dive.p * 0.75 * calm + buzz + Math.sin(r.time * 53) * 0.008 * sh, roll: head + r.sway.p * 0.4 * calm, up, side, rest: lean - head, buzz, fov: view.fov + r.rush * 0.13 * calm };
}
