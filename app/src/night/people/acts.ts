// What people do on top of standing and walking: where their hands, trunk and head go. Each writes targets into the
// channels; move.ts carries the body from one to the next without a jump, so nothing here has to fade itself in.
import { ARM, byHead, C, dirChest, FING, FOOT, fromChest, grasp, JOINTS as P, onChest, RAD, setHand, spot, thigh, toChest, trunk, type Grip, type Held } from './body';
import type { Mover } from './move';
import { hash } from './style';

/** wai · wave someone over (palm down, as here) · a small wave hello · point the way · read the phone · phone to the ear · talk with the hands · laugh · stir a wok · eat from a bowl · drink · take a photo · hand a bowl over · rub a tired arm or back */
export type Act = 'none' | 'wave' | 'call' | 'wai' | 'beckon' | 'point' | 'phone' | 'talk' | 'laugh' | 'stir' | 'eat' | 'drink' | 'photo' | 'serve' | 'rub';
/** side: sideways on a scooter, facing left. astride: passenger. ride: hands on the grips */
export type Sit = 'stand' | 'stool' | 'chair' | 'wall' | 'side' | 'astride' | 'ride';
export type Idle = 'hang' | 'hip' | 'clasp' | 'behind' | 'pocket' | 'hold' | 'fold' | 'strap' | 'neck' | 'brow' | 'chin' | 'rest' | 'knees';
/** seconds, for the ones that end by themselves */
export const LAST: Partial<Record<Act, number>> = { wai: 2.5, wave: 2.3, beckon: 2.9, point: 2.8, laugh: 3.4, drink: 3.4, photo: 5.2, serve: 2.3, rub: 3.4 };
/** a scooter, metres, from the ground under the rider: +x their left, -y forward */
export const SCOOTER = { seat: 0.77, grip: [0.31, -0.55, 0.99], board: [0.1, -0.4, 0.27], peg: [0.19, -0.1, 0.3], rail: 0.3 };

type Ch = Float64Array;
const { sin, cos, min, max, floor, sqrt } = Math, clamp = (v: number, a: number, b: number) => min(b, max(a, v));
export const ease = (t: number) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
/** wandering, -1..1, never repeats, smooth */
export const drift = (k: number, t: number) => { const i = floor(t), a = hash(k * 7919 + i), b = hash(k * 7919 + i + 1); return (a + (b - a) * ease(t - i)) * 2 - 1; };
/** the same but moving in strokes with a rest after each, as hands do when people talk */
const stroke = (k: number, t: number, move = 0.55) => { const i = floor(t), a = hash(k * 6007 + i), b = hash(k * 6007 + i + 1); return (a + (b - a) * ease((t - i) / move)) * 2 - 1; };
const pulse = (t: number, a: number, b: number, c: number, d: number) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));
/** a wai in time: palms together, then the bow, up again, palms apart */
const waiRise = (t: number) => pulse(t, 0.06, 0.7, 2.06, 2.66), waiPalms = (t: number) => pulse(t, 0.3, 0.8, 2.04, 2.5), waiBow = (t: number) => pulse(t, 0.62, 1.15, 1.5, 2.12);

const D = new Float64Array(6), TH = new Float64Array(6);
const bend = (c: Ch, s: number, pron: number, flex = 0, tilt = 0) => { const a = C.arm + s * ARM; c[a + 6] = pron; c[a + 7] = flex; c[a + 8] = tilt; for (let i = 9; i < 15; i++) c[a + i] = 0; };
const pole = (c: Ch, s: number, x: number, y: number, z: number) => dirChest(c, C.arm + s * ARM + 3, x, y, z);
export const fingers = (c: Ch, s: number, index: number, rest: number, thumb = 0.15, tip = 0.3, close = 1.45) => { const f = C.fing + s * FING; c[f] = index; c[f + 1] = rest; c[f + 2] = thumb; c[f + 3] = tip; c[f + 4] = close; };
/** hand by where the fingers point and where the palm faces, model space */
function palm(c: Ch, s: number, dx: number, dy: number, dz: number, nx: number, ny: number, nz: number, w = 1) { dirChest(D, 0, dx, dy, dz); dirChest(D, 3, nx, ny, nz); const g = s ? 1 : -1; setHand(c, s, D[0], D[1], D[2], g * (D[1] * D[5] - D[2] * D[4]), g * (D[2] * D[3] - D[0] * D[5]), g * (D[0] * D[4] - D[1] * D[3]), w); }

/** hand at a place on the head, and pointing by it, so that it stays there when the head moves */
function face(c: Ch, s: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, nx: number, ny: number, nz: number) { byHead(D, x, y, z); toChest(c, s, P[132] + D[0], P[133] + D[1], P[134] + D[2]); byHead(D, dx, dy, dz); const a = D[0], b = D[1], e = D[2]; byHead(D, nx, ny, nz); palm(c, s, a, b, e, D[0], D[1], D[2]); }
/** an arm by its joints, hanging from the shoulder: forward, out, elbow, turned in */
export function hangArm(c: Ch, s: number, fwd: number, out: number, elbow: number, rho: number) {
  const g = s ? -1 : 1, r = 1, cf = cos(fwd), ux = g * sin(out) * cf, uy = -sin(fwd), uz = -cf * cos(out); let mx = -g * sin(rho), my = -cos(rho), mz = 0; const d = mx * ux + my * uy; mx -= d * ux; my -= d * uy; mz -= d * uz; const l = r / sqrt(mx * mx + my * my + mz * mz); mx *= l; my *= l; mz *= l;
  const ce = cos(elbow), se = sin(elbow), A = LEN[s * 2], B = LEN[s * 2 + 1], x = ux * A + (ux * ce + mx * se) * B, y = uy * A + (uy * ce + my * se) * B, z = uz * A + (uz * ce + mz * se) * B, cw = cos(c[C.cw]), sw = sin(c[C.cw]); dirChest(c, C.arm + s * ARM, x * cw - y * sw, x * sw + y * cw, z); pole(c, s, -mx * cw + my * sw, -mx * sw - my * cw, -mz);
}
const LEN = new Float64Array(4);
export function measure(m: Mover) { const a = m.rig.arm; LEN[0] = a[0].a; LEN[1] = a[0].b; LEN[2] = a[1].a; LEN[3] = a[1].b; }
/** a wrist at a place on the pelvis: out from the middle, forward, up from the hip line */
function atHip(m: Mover, c: Ch, s: number, x: number, fwd: number, up: number) { const cw = cos(c[C.pw]), sw = sin(c[C.pw]); toChest(c, s, c[C.px] + x * cw + fwd * sw, c[C.py] + x * sw - fwd * cw, c[C.pz] + up * m.S.k); }

/** hands with nothing to do, but never doing nothing */
export function idleArms(m: Mover, c: Ch, s: number, kind: Idle, mine: boolean) {
  const S = m.S, k = S.k, g = s ? -1 : 1, t = m.t, n = drift(m.id + 60 + s, t * 0.31), cw = cos(c[C.pw]), sw = sin(c[C.pw]), dir = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => palm(c, s, x * cw - y * sw, x * sw + y * cw, z, nx * cw - ny * sw, nx * sw + ny * cw, nz);
  switch (kind) {
    case 'hip': if (!mine) return; atHip(m, c, s, g * ((S.waist + S.hipw) * 0.5 + 0.036 * k), -0.05 * k, 0.1); pole(c, s, g, 0.6, -0.15); bend(c, s, 0.6); dir(g * 0.02, -0.86, -0.5, -g, 0, -0.1); fingers(c, s, 0.24 + 0.04 * n, 0.36, -0.25, 0, 0.85); return;
    case 'pocket': if (!mine) return; atHip(m, c, s, g * (S.hipw - 0.018 * k), 0.03 * k, 0.045); pole(c, s, g * 0.5, 1, 0); bend(c, s, 0.3); dir(-g * 0.12, -0.3, -1, -g, 0.1, 0.1); fingers(c, s, 0.35, 0.45, 0.3, 0.2); return;
    case 'clasp': { const lap = m.sit === 'stool' || m.sit === 'chair' ? 1 : 0; atHip(m, c, s, g * 0.062 * k, S.belly + (mine ? 0.08 + 0.01 * S.f : 0.038 + 0.01 * S.f) * k, 0.032 + 0.055 * S.f + 0.008 * n); if (lap) { thigh(m.rig, c, s, TH); const q = 0.42; toChest(c, s, c[C.px] + g * 0.075 * k, TH[1] + (TH[4] - TH[1]) * q, TH[2] + (TH[5] - TH[2]) * q + S.lap * 0.86 + ((mine ? 0.09 : 0.032) + 0.062 * S.skirt) * k + 0.004 * n); } } pole(c, s, g * (m.sit === 'stand' || m.sit === 'wall' ? 2 : 0.8), m.sit === 'stand' || m.sit === 'wall' ? 0.7 - 0.7 * S.f : 0.7, -0.2); bend(c, s, 0.6); if (m.sit === 'stool' || m.sit === 'chair') dir(-g * 0.9, -0.42, -0.12, 0, 0.35, -1); else dir(-g * 0.72, -0.2, -0.66, 0, 1, -0.2); fingers(c, s, 0.42 + 0.1 * (mine ? n : 0), mine ? 0.55 : 0.4, mine ? 0.55 : 0.2, mine ? 0.6 : 0); return;
    case 'behind': atHip(m, c, s, g * 0.055 * k, -(S.back + (mine ? 0.054 : 0.016) * k), 0.035 + (mine ? 0.006 : 0)); pole(c, s, g, 0.45, 0); bend(c, s, 0.6); dir(-g * 0.72, 0.1, -0.66, 0, 1, 0.1); fingers(c, s, 0.4, mine ? 0.6 : 0.4, 0.3, 0.2); return;
    case 'hold': { if (!mine) return; const o = (s ? 6 : 25) * 3, A = LEN[2 - s * 2] * 0.96, a = S.abd[1 - s], x = P[o] - g * sin(a) * A, y = P[o + 1] + 0.05 * A; toChest(c, s, x + g * 0.085 * k, min(y - 0.057 * k, c[C.py] - S.belly * 0.92 - 0.036 * k, P[13] - S.chest - (0.018 + 0.036 * S.f) * k), P[o + 2] - A * 1.1 * cos(a) + (0.045 + 0.025 * S.f) * k + 0.006 * n); pole(c, s, g * 0.7, -2.1, -0.9 + 0.5 * S.f); bend(c, s, 0.5); palm(c, s, -g * 0.96, 0.2, 0.05, g * 0.2, 0.97, 0); fingers(c, s, 0.5, 0.6 + 0.04 * n, 0.1, 0.1, 1.1); return; }
    case 'fold': onChest(c, s, -g * (mine ? 0.062 : 0.05) * k, -(S.chest + (mine ? 0.103 + 0.03 * S.f : 0.08 + 0.03 * S.f) * k), (mine ? 0.067 + 0.012 * S.f : 0.026) * k); pole(c, s, g * 0.75, mine ? -0.18 : -0.03, -1); bend(c, s, 0.4); if (mine) dir(-g, 0.42, 0.14, 0.2 * g, 1, -0.12); else dir(-g, 0.54, -0.05, 0, 1, 0.04); fingers(c, s, 0.35, 0.42 + 0.05 * n, mine ? 0.05 : 0.5, mine ? 0.03 : 0.5, 0.85); return;
    case 'strap': if (!mine) return; onChest(c, s, g * 0.12 * k, -(S.chest + 0.03 * k), 0.09 * k); pole(c, s, g * 0.45, 0.3, -1); bend(c, s, 0.2); palm(c, s, -g * 0.45, 0.1, 0.88, -g * 0.55, 0.8, 0.1); fingers(c, s, 0.75, 0.85, 0.5, 0.5); return;
    case 'neck': if (!mine) return; face(c, s, g * 0.125 * k, 0.035 * k, -0.08 * k + 0.012 * n, -g * 0.85, 0.52, 0.1, -g * 0.5, -0.8, 0); pole(c, s, g * 0.75, -0.75, -0.1); fingers(c, s, 0.35 + 0.12 * sin(t * 5), 0.4 + 0.12 * sin(t * 5 + 0.5), -0.25, 0, 0.9); return;
    case 'brow': { if (!mine) return; const q = ease((m.since.idle - 0.55) / 0.8); face(c, s, g * (0.07 + 0.075 * q) * k, -(0.142 - 0.03 * q) * k, (0.092 - 0.012 * q) * k, -g * 0.95, 0.02 + 0.28 * q, 0.12, 0, 0.95, 0.2); pole(c, s, g * 0.9, -0.25, -0.75); fingers(c, s, 0.3, 0.32, 0.1, 0.1, 0.9); return; }
    case 'chin': if (!mine) { atHip(m, c, s, -g * 0.03 * k, S.belly + 0.052 * k, 0.19); pole(c, s, g * 0.8, -0.95, -0.9); bend(c, s, 0.5); dir(-g, 0.25, 0.05, 0, 1, 0); fingers(c, s, 0.4, 0.45, 0.3, 0.3, 0.9); return; } face(c, s, g * 0.045 * k, -0.166 * k, -0.186 * k, -g * 0.22, 0.16, 0.95, 0, 1, -0.2); pole(c, s, g * 0.35, -0.1, -1); fingers(c, s, 0.42 + 0.08 * n, 0.95, 0.35, 0.25, 0.9); return;
    case 'knees': thigh(m.rig, c, s, TH); toChest(c, s, TH[3] - g * 0.06 * k, TH[4] - 0.045 * k, TH[5] + (0.075 + 0.030 * S.fat) * k); pole(c, s, g * 0.8, 0.5, -0.3); bend(c, s, 0.5); palm(c, s, -g * 0.65, -0.5, -0.5, -g * 0.3, 0.55, -0.6); fingers(c, s, 0.45 + 0.1 * n, 0.5, 0.2, 0.2); return;
    case 'rest': { thigh(m.rig, c, s, TH); const q = 0.6 + 0.04 * n; toChest(c, s, TH[0] + (TH[3] - TH[0]) * q + g * 0.01 * k, TH[1] + (TH[4] - TH[1]) * q, TH[2] + (TH[5] - TH[2]) * q + S.lap + (0.036 + 0.042 * S.skirt + 0.024 * S.fat) * k); pole(c, s, g * 0.7, 0.8, -0.5); bend(c, s, 0.8); palm(c, s, TH[3] - TH[0] - g * 0.14, TH[4] - TH[1], TH[5] - TH[2] - 0.07, 0, -0.1, -1); fingers(c, s, 0.2 + 0.1 * max(0, drift(m.id + s, t * 1.7)), 0.25, 0.1, 0.1); return; }
  }
}

/** pelvis, spine and feet for the ways of sitting. Returns true if the seat decides the height of the pelvis */
export function seatBody(m: Mover, c: Ch): boolean {
  const S = m.S, k = S.k, t = m.t, f = S.f, sway = drift(m.id + 41, t * 0.17), R = m.ride, q = m.since.sit;
  if (m.sit === 'stand') { const b = pulse(q, 0, 0.55, 0.45, 1.25) * m.rise; c[C.cp] += b * 0.55; c[C.pp] += b * 0.4; c[C.hp] += b * 0.12; return false; }
  const down = q < 1.3 ? pulse(q, 0, 0.55, 0.5, 1.3) : 0, knees = ((1 - f) * 13 + 2 + 5 * S.fat) * RAD;
  if (m.sit === 'wall') { const y = m.wall - S.back; c[C.py] = y; c[C.pp] = -4 * RAD; c[C.cp] = -(5 - 2 * sway) * RAD; c[C.cl] += 0.02 * sway; c[C.round] = S.round * 0.6 + 0.06; c[C.hp] += 0.05; if (m.flair < 0.55) { const s = m.flair < 0.27 ? 0 : 1, a = C.foot + s * FOOT; c[a + 1] = m.wall - 0.115 * k; c[a + 2] = 0.36 * k; c[a + 3] *= 0.5; c[a + 4] = c[a + 6] = 1.12; } return false; }
  if (m.sit === 'stool' || m.sit === 'chair') {
    const chair = m.sit === 'chair', fore = m.idle === 'knees' ? 1 : 0, neat = S.skirt ? 1 : f > 0.6 ? 0.6 : 0; c[C.px] = 0.012 * sway; c[C.py] = m.rig.leg[0].a * 0.9; c[C.pz] = m.seat + S.sit; c[C.pp] = (fore ? 0.12 : -0.14) + down * 0.36; c[C.pl] = 0.02 * sway; c[C.pw] = 0.03 * sway;
    c[C.cp] = (chair && !fore ? -0.12 : 0.05) + S.lean * 0.7 + fore * 0.5 + 0.03 * drift(m.id + 43, t * 0.23) + down * 0.46; c[C.round] = S.round * 0.8 + 0.12 + 0.12 * fore; c[C.cl] = -0.03 * sway; c[C.cw] += 0.04 * sway; c[C.hp] += down * 0.1; for (let s = 0; s < 2; s++) c[C.foot + s * FOOT + 7] = (s ? -1 : 1) * knees * (1 - neat);
    // in a skirt the knees stay together and both legs lean the same way; the feet shuffle in as they sit
    if (neat) { const a = neat * ease(q / 0.9), way = m.id % 2 ? 1 : -1; for (let s = 0; s < 2; s++) { const g = s ? -1 : 1, o = C.foot + s * FOOT; c[o] += (g * 0.043 * k + way * S.skirt * 0.075 * k - c[o]) * a; c[o + 3] += (way * S.skirt * 0.16 + g * 0.05 - c[o + 3]) * a; c[o + 7] = way * S.skirt * -0.1 * a; } } return true;
  }
  const b = m.bike, lean = R.p; c[C.pz] = b.seat + S.sit; c[C.round] = S.round * 0.8 + 0.12;
  if (m.sit === 'side') {
    const w = 76 * RAD; c[C.px] = 0.05; c[C.py] = 0; c[C.pw] = w; c[C.pp] = -0.08; c[C.pl] = 0; c[C.cw] = 50 * RAD + 0.05 * sway + m.look.yaw * 0.2; c[C.cp] = 0.05 + S.lean * 0.5 + m.jolt.p * 0.4; c[C.cl] = -lean * 0.5 - m.jolt.p * 0.5; c[C.hw] = clamp(18 * RAD + m.look.yaw, -20 * RAD, 110 * RAD);
    const x = 0.05 + m.rig.leg[0].a * 0.86 + 0.02, foot = (s: number, fx: number, y: number, z: number, yaw: number, pit: number) => { const a = C.foot + s * FOOT; c[a] = fx; c[a + 1] = y; c[a + 2] = z; c[a + 3] = yaw; c[a + 4] = pit; c[a + 5] = 0; c[a + 6] = pit; c[a + 7] = 0; }, z = max(0.2, b.seat + 0.06 - m.rig.leg[0].b * 0.93), sw = 0.02 * sin(t * 2.1) * (1 + drift(m.id, t * 0.4)); foot(1, x - 0.05, -0.07, z, 72 * RAD, 0.35 + sw); foot(0, x + 0.045, -0.02, z + 0.012, 66 * RAD, 0.5 - sw); return true;
  }
  const ride = m.sit === 'ride', at = ride ? b.board : b.peg; c[C.px] = 0; c[C.py] = 0; c[C.pw] = 0; c[C.pl] = 0; c[C.pp] = ride ? 0.04 : -0.06; c[C.cp] = (ride ? 0.13 : 0.03) + S.lean * 0.6 + m.jolt.p; c[C.cl] = -lean * (ride ? 0.12 : 0.3) + 0.015 * sway; c[C.cw] = m.steer * 0.3 + m.look.yaw * 0.12; c[C.hl] -= lean * 0.55; c[C.hp] -= m.jolt.p * 0.6; c[C.clav] += 0.03; c[C.clav + 2] += 0.03; if (ride) { c[C.clav + 1] += 0.08; c[C.clav + 3] += 0.08; }
  for (let s = 0; s < 2; s++) { const g = s ? -1 : 1, a = C.foot + s * FOOT; c[a] = g * at[0]; c[a + 1] = at[1]; c[a + 2] = at[2] + m.rig.leg[s].up; c[a + 3] = g * (ride ? 6 : 14) * RAD; c[a + 4] = c[a + 6] = ride ? 0 : 0.1; c[a + 5] = 0; c[a + 7] = g * (ride ? (1 - f) * 0.12 - 0.02 : 0.3); }
  if (ride) { trunk(m.rig, c); let slide = 0; for (let s = 0; s < 2; s++) { const o = (s ? 25 : 6) * 3, g = s ? -1 : 1, R = (LEN[s * 2] + LEN[s * 2 + 1]) * 0.93, dx = g * b.grip[0] - P[o], dz = b.grip[2] + 0.03 - P[o + 2]; slide = max(slide, P[o + 1] - (b.grip[1] + 0.075 + sqrt(max(0.01, R * R - dx * dx - dz * dz)))); } c[C.py] -= min(0.3, slide); }
  return true;
}
export function seatArms(m: Mover, c: Ch, s: number) {
  const g = s ? -1 : 1, b = m.bike, k = m.S.k;
  if (m.sit === 'ride') { const x = g * b.grip[0], st = sin(m.steer), gas = s ? 0.12 * m.gas : 0; toChest(c, s, x * cos(m.steer), b.grip[1] + 0.078 * k + x * st, b.grip[2] + 0.036 - gas * 0.1); pole(c, s, g * 0.75, 0.15, -1); bend(c, s, 1.2); palm(c, s, -g * 0.08 + st, -1, -0.32 - gas, 0, 0.3, -1); fingers(c, s, 0.72 - 0.35 * m.brake, 0.86, 0.5, 0.4); }
  else if (m.sit === 'side') { if (s) { toChest(c, s, 0.12, -(m.S.hipw + 0.125 * k), b.seat + 0.2); pole(c, s, -0.5, -0.5, -0.9); bend(c, s, 0.7, 0.15); fingers(c, s, 0.5, 0.6, 0.3, 0.3); } else { thigh(m.rig, c, 0, TH); toChest(c, s, TH[0] + (TH[3] - TH[0]) * 0.55, TH[1] + (TH[4] - TH[1]) * 0.55 - 0.03, TH[2] + (TH[5] - TH[2]) * 0.55 + m.S.lap + 0.022 * k); pole(c, s, -0.2, 1, -0.6); bend(c, s, 0.8); palm(c, s, 0.75, -0.65, -0.1, 0, 0, -1); fingers(c, s, 0.25, 0.3, 0.1, 0.1); } }
  else idleArms(m, c, s, m.idle === 'hang' ? 'rest' : m.idle, s === m.side);
}

/** getting up and sitting down: the palms push off the thighs, and slide round to the outside of them as the legs straighten. `o` is the body as shown, after trunk() */
export function push(m: Mover, o: Ch, s: number, w: number, round: number) {
  const S = m.S, k = S.k, g = s ? -1 : 1, a = C.arm + s * ARM; thigh(m.rig, o, s, TH); fromChest(o, s, D); const wx = D[0], wy = D[1], wz = D[2]; let tx = TH[3] - TH[0], ty = TH[4] - TH[1], tz = TH[5] - TH[2]; const l = 1 / sqrt(tx * tx + ty * ty + tz * tz), q = 0.6 - 0.2 * round; tx *= l; ty *= l; tz *= l;
  const u = round * 1.35, cu = cos(u), su = sin(u), h = 1 / (sqrt(ty * ty + tz * tz) || 1), r = (S.lap + (0.036 + 0.042 * S.skirt) * k) * cu * cu + (max(S.hipw - m.rig.rest[135], 0.06) + 0.04 * k) * su * su, nx = g * su, ny = tz * h * cu, nz = -ty * h * cu;
  toChest(o, s, wx + (TH[0] + (TH[3] - TH[0]) * q + nx * r - wx) * w, wy + (TH[1] + (TH[4] - TH[1]) * q + ny * r - wy) * w, wz + (TH[2] + (TH[5] - TH[2]) * q + nz * r - wz) * w);
  for (let i = 0; i < 6; i++) OLD[i] = o[a + 9 + i]; palm(o, s, tx - g * 0.12 * (1 - round), ty, tz - 0.05, -nx, -ny, -nz, w); for (let i = 0; i < 6; i++) o[a + 9 + i] += OLD[i] * (1 - w);
}
const OLD = new Float64Array(6);
/** how much of an act's arms is left when they walk: they swing, unless they hold something or mean it for somebody. Talking, one hand joins in for a phrase and goes back to the swing */
export const strolls = (m: Mover, s: number) => (m.act === 'talk' ? (s === m.arm ? 0.68 * ease((drift(m.id + 77, m.t * 0.6) + 0.1) / 0.7) : 0) : m.act === 'laugh' || (m.act === 'phone' && s !== m.arm) ? 0 : 1);

/** head and trunk of what they are doing */
export function actBody(m: Mover, c: Ch) {
  const S = m.S, t = m.since.act, id = m.id;
  switch (m.act) {
    case 'wai': { const b = waiBow(t), d = 0.35 + 0.65 * m.depth; c[C.hp] = c[C.hp] * 0.4 + b * 0.42 * d; c[C.cp] += b * 0.2 * d; c[C.round] += b * 0.12 * d; c[C.hw] *= 0.35; c[C.hl] *= 0.3; return; }
    case 'wave': { const e = pulse(t, 0, 0.5, 1.5, 2.2); c[C.hl] += (m.arm ? -0.07 : 0.07) * e * (0.6 + S.traits.warmth); c[C.hp] -= 0.05 * e; c[C.hw] += m.aim * 0.7; c[C.cw] += m.aim * 0.2; c[C.cl] += (m.arm ? 0.035 : -0.035) * e; c[C.clav + m.arm * 2] += 0.07 * e; return; }
    case 'call': c[C.hl] += (m.arm ? 0.1 : -0.1) + 0.02 * drift(id + 8, m.t * 0.4); c[C.hp] += 0.05 + 0.05 * stroke(id + 9, m.t * 0.9); c[C.hw] += 0.1 * drift(id + 10, m.t * 0.3); c[C.cw] += 0.05 * drift(id + 7, m.t * 0.25); return;
    case 'beckon': c[C.cw] += 0.4 * m.aim * 0.5 + (m.arm ? 0.1 : -0.1); c[C.hw] += m.aim * 0.75; c[C.hp] += 0.05 * sin(t * 13) * pulse(t, 0.4, 0.8, 1.6, 2.3) - 0.04; c[C.hl] += 0.05 * S.traits.warmth; return;
    case 'point': { const look = pulse(t, 0.05, 0.5, 1.25, 1.75), arm = ease((t - 0.14) / 0.6); c[C.cw] += m.aim * 0.32 * arm - (m.arm ? 1 : -1) * 0.05 * pulse(t, 0, 0.16, 0.16, 0.5); c[C.cl] += (m.arm ? 0.02 : -0.02) * arm; c[C.hw] = c[C.hw] * (1 - look) + clamp(m.aim, -1.25, 1.25) * look; c[C.hp] -= 0.05 * look; c[C.hp] += 0.12 * pulse(t, 1.8, 2, 2.05, 2.3); return; }
    case 'phone': c[C.hp] = 0.44 + 0.05 * drift(id + 8, m.t * 0.3) - 0.2 * max(0, drift(id + 9, m.t * 0.22) - 0.55) * 2; c[C.hw] = c[C.hw] * 0.25 + (m.arm ? -0.06 : 0.06); c[C.neck] += 0.14; c[C.round] += 0.1; c[C.cp] += 0.03; return;
    case 'talk': { const e = gust(m), n = stroke(id + 21, m.t * 1.5); c[C.hp] += 0.07 * n * e + 0.05 * sin(m.t * 6.1) * max(0, drift(id + 22, m.t * 0.7)); c[C.hl] += 0.06 * stroke(id + 23, m.t * 0.8) * (0.6 + S.traits.warmth); c[C.hw] += 0.07 * stroke(id + 24, m.t * 1.1); c[C.cw] += 0.07 * stroke(id + 25, m.t * 0.9) * e; c[C.cp] += 0.03 * n * e + 0.03 * S.traits.energy; c[C.clav] += 0.05 * max(0, stroke(id + 26, m.t * 0.6)) * e; c[C.clav + 2] += 0.05 * max(0, stroke(id + 26, m.t * 0.6)) * e; return; }
    case 'laugh': { const e = pulse(t, 0, 0.45, 1.5, 3.3) * (0.55 + 0.6 * S.traits.energy), sh = sin(t * 28 - 3 * sin(t * 1.7)) * pulse(t, 0.1, 0.35, 1.1, 2.7); c[C.cp] += e * (0.16 + 0.12 * m.flair) + sh * 0.016; c[C.hp] += -0.3 * pulse(t, 0, 0.4, 0.5, 1.2) + 0.2 * pulse(t, 0.6, 1.2, 1.7, 3) + sh * 0.02; c[C.hl] += (m.arm ? 0.1 : -0.1) * e; c[C.clav] += e * 0.07 + sh * 0.035; c[C.clav + 2] += e * 0.07 + sh * 0.035; c[C.round] += 0.12 * e; if (m.sit === 'stand') c[C.py] += 0.02 * e; return; }
    case 'stir': { const w = m.t * 4.4; c[C.hp] = 0.42 - 0.3 * max(0, drift(id + 31, m.t * 0.35) - 0.45) * 1.8; c[C.hw] *= 0.5; c[C.cp] += 0.12 + 0.018 * sin(w); c[C.cw] += (m.arm ? 0.12 : -0.12) + 0.035 * cos(w); c[C.cl] += 0.015 * sin(w); c[C.px] += 0.006 * cos(w); return; }
    // down to the bowl between bites; the head comes to meet the spoon, then a chew
    case 'eat': { const u = bite(m), up = lift(u), chew = pulse(u, 1.75, 1.95, 2.7, 3.2); c[C.hp] = 0.34 + 0.03 * drift(id + 8, m.t * 0.3) - 0.25 * up - 0.13 * chew + 0.016 * sin(u * 9) * chew - 0.26 * ease(drift(id + 9, m.t * 0.21) * 2.4 - 1); c[C.hw] = c[C.hw] * (0.3 + 0.6 * chew) + (m.arm ? 0.05 : -0.05) * (1 - up); c[C.cp] += 0.17 + 0.13 * up; c[C.round] += 0.12; c[C.neck] += 0.08; return; }
    case 'drink': { const sip = pulse(t, 1, 1.5, 1.85, 2.3); c[C.hp] = c[C.hp] * (1 - 0.6 * sip) + 0.1 * pulse(t, 0.05, 0.4, 0.6, 1) - 0.2 * sip; c[C.hw] *= 1 - 0.8 * sip; c[C.cp] -= 0.04 * sip; c[C.hl] += (m.arm ? 0.03 : -0.03) * sip; return; }
    case 'photo': { const on = pulse(t, 0.1, 0.8, 4.3, 5), a = clamp(m.aim, -1.2, 1.2); c[C.cw] += a * 0.4 * on; c[C.hw] = c[C.hw] * (1 - on) + (a + 0.02 * drift(id + 8, m.t * 0.9)) * on; c[C.hp] = c[C.hp] * (1 - on) + (0.02 - m.high * 0.6 + 0.02 * drift(id + 9, m.t * 0.8)) * on + 0.3 * pulse(t, 3.8, 4.3, 4.6, 5.1); c[C.hl] = c[C.hl] * (1 - on) + 0.05 * (m.flair - 0.5) * on; c[C.cp] -= 0.04 * on; return; }
    case 'serve': { const on = pulse(t, 0.5, 1.2, 1.8, 2.55); c[C.cp] += 0.24 * on; c[C.pp] += 0.05 * on; c[C.round] += 0.06 * on; c[C.cw] += m.aim * 0.3 * on; c[C.hw] = c[C.hw] * (1 - 0.7 * on) + m.aim * 0.5 * on; c[C.hp] += 0.16 * pulse(t, 0, 0.35, 0.6, 1.1) - 0.1 * on + 0.2 * pulse(t, 1.25, 1.5, 1.54, 1.9); return; }
    case 'rub': { const on = pulse(t, 0.1, 0.7, 2.6, 3.3); if (sore(m)) { c[C.cp] -= 0.13 * on; c[C.pp] -= 0.05 * on; c[C.hp] -= 0.07 * on; c[C.hl] += (m.arm ? 0.07 : -0.07) * on; } else { c[C.hp] += 0.24 * on; c[C.hw] = c[C.hw] * (1 - 0.7 * on) + (m.arm ? 0.16 : -0.16) * on; c[C.round] += 0.05 * on; } return; }
  }
}
/** seconds into this mouthful: never on a beat, and now and then they leave one out */
const bite = (m: Mover) => { const q = (m.since.act + 0.9) / 4.7, n = floor(q), h = hash(m.id * 7 + n * 131); return n > 1 && hash(m.id * 11 + n * 57) < 0.16 ? -1 : (q - n) * 4.7 - 0.6 - 0.9 * h; };
/** how far up to the mouth the spoon is */
const lift = (u: number) => pulse(u, 0.3, 1.2, 1.55, 2.35);
/** the glass on its way to the mouth */
const raise = (t: number) => pulse(t, 0.4, 1.3, 2.15, 3.1);
/** how far, rad, the spoon points down into the bowl */
const DIPS = 0.42;
/** the same, all the way: at the mouth the handle hangs a little, so that the forearm comes up from a low elbow in one line with the hand */
const dips = (m: Mover, up: number) => DIPS * m.tip.p - 0.52 * (1 - m.tip.p) * up;
export const spoonDip = (m: Mover) => dips(m, m.act === 'eat' ? lift(bite(m)) : 0);
/** a glass tips at the lips; a spoon dips into the bowl, and is level all the way up */
export const tipped = (m: Mover) => { if (m.hold === 'glass') return m.act === 'drink' ? pulse(m.since.act, 0.88, 1.34, 1.85, 2.3) : 0; if (m.hold !== 'bowl') return 0; const u = m.act === 'eat' ? bite(m) : -1; return 1 - pulse(u, 0.12, 0.42, 2.0, 2.4); };
/** a stiff back for the older ones, a tired arm for the rest */
const sore = (m: Mover) => m.S.old > 0.25 || m.flair > 0.6;
/** `w` of the way from where this arm is now to where `to` puts it */
function part(c: Ch, s: number, w: number, to: () => void) { const o = C.arm + s * ARM, f = C.fing + s * FING; for (let i = 0; i < ARM; i++) WAS[i] = c[o + i]; for (let i = 0; i < FING; i++) WAS[ARM + i] = c[f + i]; to(); for (let i = 0; i < ARM; i++) c[o + i] = WAS[i] + (c[o + i] - WAS[i]) * w; for (let i = 0; i < FING; i++) c[f + i] = WAS[ARM + i] + (c[f + i] - WAS[ARM + i]) * w; }
const WAS = new Float64Array(ARM + FING);
// ---- things in hand ----
const O = new Float64Array(3), O2 = new Float64Array(3), UP = [0, 0, 1], unit = (v: number[]) => { const l = 1 / (sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1); return [v[0] * l, v[1] * l, v[2] * l]; }, over = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], off = (a: number[], u: number[]) => { const g = a[0] * u[0] + a[1] * u[1] + a[2] * u[2]; return unit([a[0] - u[0] * g, a[1] - u[1] * g, a[2] - u[2] * g]); }, blend = (a: number[], b: number[], w: number) => a.map((v, i) => v + (b[i] - v) * w);
/** put a hand so that the thing it holds is at `at`: its up (a spoon: the way it points) along A, and the fingers (a spoon: the thumb side) as near B as that allows */
function grab(m: Mover, c: Ch, s: number, what: Held | null, G: Grip, at: ArrayLike<number>, A: number[], B: number[], thumbUp = false) {
  const a = unit(G.up), b = off(thumbUp ? [0, 1, 0] : [1, 0, 0], a), x = over(a, b), U = unit(A), W = off(B, U), X = over(U, W), g = s ? -1 : 1, col = (i: number) => [0, 1, 2].map((q) => a[i] * U[q] + b[i] * W[q] + g * x[i] * X[q]), d = col(0), e = col(1), n = col(2), p = G.at;
  toChest(c, s, at[0] - d[0] * p[0] - e[0] * p[1] - n[0] * p[2], at[1] - d[1] * p[0] - e[1] * p[1] - n[1] * p[2], at[2] - d[2] * p[0] - e[2] * p[1] - n[2] * p[2]); bend(c, s, 0); dirChest(D, 0, d[0], d[1], d[2]); dirChest(D, 3, e[0], e[1], e[2]); setHand(c, s, D[0], D[1], D[2], D[3], D[4], D[5]);
  if (what) { m.grab[s] = G; fingers(c, s, G.base[0], (G.base[1] + G.base[3]) / 2, G.thumb[0], G.thumb[1], G.close); }
}
/** this hand has something in it that stays there through whatever else they do */
export const holds = (m: Mover, s: number) => m.act !== 'serve' && (m.hold === 'glass' ? s === m.holder : m.hold === 'bowl' ? s === m.holder || m.bag.side < 0 : false);
/** the hand with the glass, the bowl or the spoon: at rest, and on the way to the mouth and back. Call after trunk() */
export function holdArms(m: Mover, c: Ch, s: number) {
  const S = m.S, k = S.k, g = s ? -1 : 1, t = m.since.act, n = drift(m.id + 60 + s, m.t * 0.31), front = max(S.chest, S.belly), lip = m.rig.girth?.lip ?? [0.096 * k, -0.037 * k, 0.09 * k, -0.031 * k], sat = m.sit === 'stool' || m.sit === 'chair';
  // the way the face looks, flat, and the way across it to this side
  byHead(D, 0, -1, 0); const F = unit([D[0], D[1], 0]), R = [-g * F[1], g * F[0], 0];
  if (m.hold === 'glass') {
    if (sat) { thigh(m.rig, c, s, TH); const q = 0.86; for (let i = 0; i < 3; i++) O[i] = TH[i] + (TH[3 + i] - TH[i]) * q; O[2] += S.lap + 0.064 + (0.03 * S.skirt + 0.02 * S.fat) * k; } else spot(O, g * 0.07 * k, -(front + (0.15 + 0.004 * n) * k), (-0.06 + 0.006 * n) * k);
    let A = UP, B = sat ? [0, -1, -0.05] : [-g * 0.31, -0.95, 0]; const up = m.act === 'drink' ? raise(t) : 0;
    if (up > 0) { const a = 0.36 * m.tip.p, ca = cos(a), sa = sin(a); byHead(D, 0, -lip[0], lip[1]); const T = [-F[0] * sa, -F[1] * sa, ca], q = [-F[0] * ca, -F[1] * ca, -sa]; for (let i = 0; i < 3; i++) O[i] += (P[132 + i] + D[i] - 0.06 * T[i] - 0.0322 * q[i] - O[i]) * up; A = blend(A, T, up); B = blend(B, [-0.99 * R[0] + 0.1 * F[0], -0.99 * R[1] + 0.1 * F[1], 0.5], up); }
    grab(m, c, s, 'glass', grasp(m.rig, 'glass'), O, A, B); pole(c, s, g * (sat ? 0.15 + 0.45 * up : 0.27 + 0.33 * up), 0.55 - 0.65 * up, -1 + 0.4 * up); return;
  }
  spot(O, 0, -(front + (0.142 + 0.003 * n) * k), -0.065 * k);
  if (s === m.holder) { grab(m, c, s, 'bowl', grasp(m.rig, 'bowl'), O, UP, [-g * 0.68, -0.73, 0]); pole(c, s, g * 0.55, 0.6, -0.9); return; }
  // the spoon lies in the bowl until it is wanted; it comes out over the side, level, goes in between the lips from the side, and back
  const u = m.act === 'eat' ? bite(m) : -1, up = lift(u), stir = m.act === 'eat' ? pulse(u, -0.7, -0.45, -0.3, -0.05) : 0, p = dips(m, up); byHead(D, 0, -lip[2], lip[3]); const Y0 = unit([-g * 0.86, -0.5, 0]), Y = unit(blend(Y0, R.map((v, i) => -0.997 * v - 0.08 * F[i]), up)), Yp = [Y[0] * cos(p), Y[1] * cos(p), -sin(p)], z = [Y[0] * sin(p), Y[1] * sin(p), cos(p)];
  O2[0] = O[0] + g * (0.012 - 0.03 * stir); O2[1] = O[1] + 0.012; O2[2] = O[2] + 0.046 + 0.05 * (1 - m.tip.p); for (let i = 0; i < 3; i++) O2[i] += (P[132 + i] + D[i] + 0.001 * F[i] - O2[i]) * up; O2[2] += 0.02 * sin(up * Math.PI);
  for (let i = 0; i < 3; i++) O2[i] -= 0.1 * Yp[i] - 0.004 * z[i]; const ro = -1.5 * up; grab(m, c, s, 'spoon', grasp(m.rig, 'spoon'), O2, Yp, UP.map((v, i) => cos(ro) * v + sin(ro) * F[i]), true); pole(c, s, g * (0.8 - 0.6 * up), 0.3 - 0.15 * up, -0.85 + 0.15 * up);
}

/** the fingers of a wai: straight, closed, thumbs along them */
export const waiHand = (c: Ch, s: number) => fingers(c, s, 0, 0, -1.2, 0.33, 1.7);
/** wrist from the middle line, metres, and the lean of the hands that lets this person's palms and fingers just touch: read off their own hand, see girth() in move */
const palms = (m: Mover) => m.rig.girth?.palms ?? [0.0275 * m.S.k, 0.055];
/** how much the hands join in just now: people talk in bursts */
const gust = (m: Mover) => (0.45 + 0.75 * m.S.traits.energy) * (0.42 + 0.68 * ease(0.65 + drift(m.id + 20, m.t * 0.42))) * (1 - 0.35 * m.S.shy);

/** and their arms. Call after trunk() */
export function actArms(m: Mover, c: Ch, s: number) {
  const S = m.S, k = S.k, g = s ? -1 : 1, t = m.since.act, mine = s === m.arm, id = m.id;
  switch (m.act) {
    // the hands come up the front of the body, loose, and turn upright as the forearms lift; the palms close in front of the chest, and only then does the head come down to them. Down again the same way
    case 'wai': { const d = m.depth, b = waiBow(t), low = 1 - waiRise(t), o = 1 - waiPalms(t), [half, tilt] = palms(m), u = 1.373 - 1.75 * low, soft = max(o * o * o, low); onChest(c, s, g * (half + (0.045 * o + 0.07 * low) * k), -(S.chest + 0.07 * k + (max(S.chest, S.belly) - S.chest) * low), (0.15 + 0.07 * d - 0.01 * b - 0.37 * low) * k); pole(c, s, g * 0.62, 0.12, -1); bend(c, s, 0.3); setHand(c, s, -g * (tilt * (1 - o) - 0.12 * o - 0.2 * low), -1.02 * cos(u), 1.02 * sin(u), 0, sin(u), cos(u)); fingers(c, s, 0.5 * soft, 0.68 * soft, -1.2 + 0.6 * soft, 0.33, 1.7); return; }
    case 'wave': { if (!mine) return; const on = pulse(t, 0.3, 0.6, 1.5, 1.95), q = max(0, t - 0.4) * 12, w = sin(q) * on * (0.75 + 0.35 * S.traits.energy) * (1 - 0.3 * S.shy), late = sin(q - 0.9) * on, a = m.aim * 0.5; onChest(c, s, g * (0.215 - 0.03 * S.f) * k + (0.035 * w + 0.15 * sin(a)) * k, -0.27 * k * cos(a), (0.24 + 0.06 * S.up - 0.06 * S.shy) * k); pole(c, s, g * 0.6, 0.35, -1); bend(c, s, 0.2); palm(c, s, 0.42 * late - g * 0.04, -0.16, 1, sin(a) * 0.6, -1, -0.1); fingers(c, s, 0.13 + 0.05 * late, 0.2 + 0.08 * sin(q - 1.5) * on, -0.45, 0.12, 0.85); return; }
    case 'call': { if (!mine) return; const n = drift(id + 12, m.t * 0.3); face(c, s, g * 0.143 * k, -0.05 * k, (-0.068 + 0.004 * n) * k, -g * 0.12, 0.42, 0.9, -g, -0.2, 0.05); pole(c, s, g * 0.62, -0.25 - 0.1 * n, -1); fingers(c, s, 0.3, 0.42, 0.3, 0.35, 0.8); return; }
    case 'beckon': { if (!mine) return; const flap = 0.5 - 0.5 * cos(max(0, t - 0.45) * 13), on = pulse(t, 0.35, 0.7, 1.9, 2.4), a = m.aim * 0.6 - g * -0.12; onChest(c, s, g * 0.2 * k + sin(a) * 0.36 * k, -cos(a) * 0.42 * k, (0.1 + 0.012 * flap * on) * k); pole(c, s, g * 0.62, 0.1, -1); bend(c, s, 1.45, 0.12 + 0.62 * flap * on, 0); fingers(c, s, 0.12 + 0.55 * flap * on, 0.16 + 0.64 * flap * on, -0.4, 0.22, 1.25); return; }
    case 'point': { if (!mine) return; const a = clamp(m.aim, -1.7, 1.7), open = S.traits.warmth > 0.5, L = (LEN[s * 2] + LEN[s * 2 + 1]) * (0.94 + 0.025 * pulse(t, 0.55, 0.75, 0.9, 1.1)), o = (s ? 25 : 6) * 3, z = -0.03 + m.high; toChest(c, s, P[o] + sin(a) * L, P[o + 1] - cos(a) * L, P[o + 2] + z * L); pole(c, s, g * 0.6 * cos(a), 0.4 * sin(a), -1); if (open) { bend(c, s, 0.15, -0.05); fingers(c, s, 0.09, 0.19 + 0.03 * drift(id + 14, m.t * 0.6), 0.1, 0.12); } else { bend(c, s, 1.1, 0.02); fingers(c, s, 0.06, 1.42, 0.75, 0.62); } return; }
    case 'phone': if (!mine) { if (m.flair < 0.4) { onChest(c, s, g * 0.045 * k, -(S.chest + 0.15 * k), -0.03 * k); pole(c, s, g * 0.4, 0.3, -1); bend(c, s, 0.2); palm(c, s, -g * 0.55, -0.45, 0.75, -g * 0.3, 0.85, 0.5); fingers(c, s, 0.3 + 0.3 * max(0, drift(id + 12, m.t * 2.6)), 0.75, 0.2, 0.1); } return; } onChest(c, s, g * 0.055 * k, -(S.chest + 0.17 * k), 0.005 * k); pole(c, s, g * 0.4, 0.3, -1); bend(c, s, -0.2); palm(c, s, -g * 0.28, -0.42, 0.86, -g * 0.12, 0.85, 0.5); fingers(c, s, 0.33, 0.4, 0.35 + 0.18 * max(0, drift(id + 11, m.t * 2.2)), 0.35 + 0.3 * drift(id + 10, m.t * 2.9), 1.45); return;
    case 'talk': { const e = gust(m) * (mine ? 1 : 0.7), q = m.t * 1.55 - (mine ? 0 : 0.09), n = (i: number) => stroke(id + i, q) * (mine ? 1 : 0.65) + (mine ? 0 : 0.35 * stroke(id + i + 7, q)), wide = 1.15 - 0.3 * S.f; onChest(c, s, g * (0.11 + (0.09 + 0.085 * n(50)) * e * wide) * k, -(S.chest + (0.12 + (0.06 + 0.07 * n(51)) * e) * k), (-0.06 + (0.12 + 0.1 * n(52)) * e) * k); pole(c, s, g * (0.55 - 0.3 * S.f), 0.35, -1); bend(c, s, 0.1 - 0.85 * e * (0.35 + 0.65 * n(53)), (0.1 + 0.22 * S.f) * n(54) * e - 0.16, 0.12 * n(55) * e); fingers(c, s, 0.27 + 0.14 * n(56), 0.42 + 0.17 * n(57), -0.4, 0.24, 1.5 - 0.2 * e); return; }
    case 'laugh': { if (mine && m.shyly) { face(c, s, g * 0.105 * k, -0.152 * k, -0.116 * k, -g * 0.93, 0.06, 0.24, -g * 0.1, 1, 0.05); pole(c, s, g * 0.45, -0.1, -1); fingers(c, s, 0.3, 0.36, -0.7, 0.3, 1.5); } else if (mine) { atHip(m, c, s, g * 0.03 * k, S.belly + 0.05 * k, 0.2); pole(c, s, g * 0.8, 0.4, -1); bend(c, s, 0.5); palm(c, s, -g, -0.1, 0.05, 0, 1, 0); fingers(c, s, 0.3, 0.44, -0.6, 0.3, 1.5); } return; }
    case 'stir': { const w = m.t * 4.4 + 0.5 * drift(id + 33, m.t * 0.8), b = m.wok, toss = ease(drift(id + 34, m.t * 0.6) * 2 - 0.7) * sin(w * 0.5) ** 2; if (mine) { toChest(c, s, b[0] + g * 0.1 + 0.055 * cos(w), b[1] + 0.12 + 0.05 * sin(w), b[2] + 0.2 + 0.018 * sin(w + 0.8) + 0.05 * toss); pole(c, s, g * 0.55, 0.35, -1); bend(c, s, 0.6); palm(c, s, -g * 0.35 + 0.12 * cos(w), -0.8, -0.55 + 0.1 * sin(w), -g * 0.7, 0.25, -0.6); fingers(c, s, 0.8, 0.95, 0.5, 0.5); } else { toChest(c, s, b[0] + g * 0.2, b[1] + 0.17 + 0.05 * toss, b[2] + 0.1 + 0.03 * toss); pole(c, s, g * 0.7, 0.6, -0.8); bend(c, s, 0.7); palm(c, s, -g * 0.55, -0.8, -0.2, -g * 0.1, 0.1, -1); fingers(c, s, 0.85, 0.95, 0.5, 0.5); } return; }
    case 'photo': {
      const on = pulse(t, 0.05, 0.85, 4.2, 5), away = ease((t - 4.4) / 0.8), tap = mine ? pulse(t, 2.9, 3.05, 3.08, 3.25) : 0, n = 0.005 * drift(id + 12, m.t * 0.8); onChest(c, s, g * (0.055 + 0.11 * away) * k, -(S.chest + (0.19 - 0.05 * away) * k), (-0.03 - 0.24 * away) * k); pole(c, s, g * 0.45, 0.3, -1); bend(c, s, 0); palm(c, s, -g * 0.3, -0.45 - 0.4 * away, 0.8 - 0.7 * away, -g * 0.7, 0.6, 0.3); fingers(c, s, 0.42, 0.5, 0.2, 0.3, 1.4);
      part(c, s, on, () => { face(c, s, g * 0.066 * k + n, -0.36 * k, (-0.085 + 0.4 * n) * k, -g * 0.14, -0.2, 0.96, -g * 0.8, 0.58, 0.05); pole(c, s, g * 0.5, 0.1, -1); fingers(c, s, 0.45 - 0.16 * pulse(t, 2.4, 2.7, 2.8, 2.95) * (mine ? 1 : 0) + 0.2 * tap, 0.55, 0.15 + 0.25 * tap, 0.3 + 0.2 * tap, 1.35); }); return;
    }
    // a bowl between both hands, held out and a little down, and let go of
    case 'serve': { const on = pulse(t, 0.62, 1.25, 1.8, 2.5), open = ease((t - 1.8) / 0.4) * 0.055 + ease((t - 1.95) / 0.85) * 0.09, a = clamp(m.aim, -1, 1) * 0.5; spot(O, sin(a) * 0.2 * k * on, -(max(S.chest, S.belly * 0.9) + (0.142 + 0.035 * on) * k), (-0.08 - 0.01 * on - 1.5 * max(0, open - 0.055)) * k); O[0] += g * k * open; grab(m, c, s, t < 1.8 ? 'flank' : null, grasp(m.rig, 'flank'), O, UP, [-g * 0.5, -0.86, 0]); pole(c, s, g * 0.43, 0.62, -0.8); if (t >= 1.8) fingers(c, s, 0.3, 0.4, -0.05, 0.25, 1.25); return; }
    case 'rub': {
      const go = pulse(t, 0.55, 0.85, 2.3, 2.7), w = sin((t - 0.6) * 6.4 + 0.5 * sin(t * 2.3)) * go;
      if (sore(m)) { if (!mine) return; atHip(m, c, s, g * (0.07 + 0.012 * w) * k, -(S.back + 0.018 * k), 0.085 + 0.028 * w); pole(c, s, g, 0.75, 0.1); bend(c, s, 0.6); palm(c, s, -g * 0.8, 0.1, -0.5, 0, -1, 0); fingers(c, s, 0.22 + 0.06 * w, 0.28 + 0.06 * w, -0.3, 0.2, 1.3); return; }
      if (!mine) { onChest(c, s, g * 0.03 * k, -(max(S.chest, S.belly) + 0.13 * k), -0.16 * k); pole(c, s, g * 0.8, 0.5, -0.8); bend(c, s, 0.4); palm(c, s, -g * 0.85, -0.45, 0.05, 0, 0.5, -0.85); fingers(c, s, 0.35, 0.45, -0.2, 0.2, 1.35); return; }
      const q = 0.5 + 0.28 * w; onChest(c, s, -g * (0.02 + 0.13 * q - 0.075) * k, -(max(S.chest, S.belly) + (0.165 - 0.05 * q) * k), (-0.09 - 0.012 * q) * k); pole(c, s, g * 0.8, 0.2, -0.85); bend(c, s, 0.4); palm(c, s, -g * 0.93, 0.05, -0.15, 0, 0.25, -0.95); fingers(c, s, 0.45 + 0.08 * w, 0.52 + 0.08 * w, 0.35, 0.3, 1.35); return;
    }
  }
}
