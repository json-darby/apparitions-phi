// The screen as the ride sees it. A phone held upright can still be played sideways: the whole game is turned a quarter
// inside the upright page, and every touch is turned back to match. No drawing in here, so it can be tested.

/** 0: as the page is. 1: turned so its top faces the right edge of the page (phone tipped to the left). -1: the other way */
export type Turn = 0 | 1 | -1;
/** tall: a phone upright. wide: a phone sideways. roomy: a tablet or a computer */
export type Shape = 'tall' | 'wide' | 'roomy';
export interface Stage { /** the page */ vw: number; vh: number; turn: Turn; /** the game itself */ w: number; h: number; shape: Shape }

export function stageOf(vw: number, vh: number, sideways: boolean, way: 1 | -1 = 1): Stage {
  const turn: Turn = sideways && vw < vh ? way : 0, w = turn ? vh : vw, h = turn ? vw : vh;
  return { vw, vh, turn, w, h, shape: w > h ? (h <= 560 ? 'wide' : 'roomy') : w < 600 ? 'tall' : 'roomy' };
}
/** a spot on the page, as a spot in the game */
export function toStage(s: Stage, x: number, y: number): { x: number; y: number } {
  return s.turn === 1 ? { x: y, y: s.vw - x } : s.turn === -1 ? { x: s.vh - y, y: x } : { x, y };
}
/** and back */
export function toPage(s: Stage, x: number, y: number): { x: number; y: number } {
  return s.turn === 1 ? { x: s.vw - y, y: x } : s.turn === -1 ? { x: y, y: s.vh - x } : { x, y };
}

export interface Framing { /** how much you see up and down, radians */ fov: number; /** the eye above the road and behind the bars */ eye: [number, number]; pitch: number; /** metres across for a word in the air */ word: number; /** how far the horizon tips, how far the head turns */ tip: number; look: number }
const mix = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
/** One rule for every screen, no jump anywhere. Upright: tall and close, the bike under you. Wider: the view opens to
 *  about 92 degrees across and then stays there, so a long phone does not stretch the street at its edges. */
export function framing(w: number, h: number): Framing {
  const a = Math.max(0.3, w / Math.max(1, h)), t = (a - 0.72) / 0.68, base = mix(1.3, 1.16, t), across = Math.tan((92 * Math.PI) / 360), held = 2 * Math.atan(across / a);
  const fov = Math.min(base, held), long = Math.min(1, Math.max(0, (a - 1.55) / 0.65));
  return { fov, eye: [mix(1.78, 1.7, t) + 0.05 * long, mix(-1, -0.94, t) - 0.12 * long], pitch: mix(-0.045, -0.085, t) + 0.012 * long, word: mix(9.5, 15, t) - 2 * long, tip: mix(0.36, 0.46, t), look: mix(0.72, 1, t) };
}
