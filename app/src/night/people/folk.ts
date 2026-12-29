// The people of the city, given bodies: loads the cast the character engine made, moves the ones near you with the
// movement engine, works out the light each of them stands in, and draws them on the bent road. The crowd decides
// who is where and why (crowd.ts); this only shows them.
import { Mesh, M, STRIP, type City } from '../city';
import type { Car, Frame } from '../gl';
import { KIND, type Street, type World } from '../world';
import { Crowd, Soul, type Vehicle } from './crowd';
import { drive, rehearse, settle } from './crowd.body';
import { tipped } from './acts';
import { aim, CLOSE_SHAPES, face, hush, live, play, send, SHAPES, type Face, type Mood, type Sound } from './face';
import { HEAD } from './body';
import { BEARD, FACE, FOLK_FS, FOLK_VS, ROW, SHADE_FS, SHADE_VS, SHARES, TWIST } from './folk.glsl';
import { bag, girth, make, pose, rig, size, skin, step, type Bone, type Mover, type Person, type Rig, type Sit, held } from './move';
import { hash } from './style';
import { load as takes, put } from './takes';
import { ALSO, beer, bowl, coffee, fill, glass, hangs, HELD, HUNG, inHand, phone, sack, SACKS, settleTo, spoon } from './things';

interface Lod { v: number; nv: number; i: number; ni: number }
/** how a face can move, on the closest version of them (pipeline/people/face_rig.py): the first n points, two signed texels a shape. Files without it still load */
interface Morph { v: number; n: number; names: string[]; scale: number[]; eyes: number[][]; r: number; at: number }
/** a shirt that is real cloth (pipeline/people/drape.py): how it lies with the arm in each of six places, the first being the shape itself */
interface Draped { v: number; k: number; s: number; d: number[][]; /** v 1: a shirt alone, six places. v 2: skin and shirt together, learned from a real body in motion (flesh_learn.py): shares by where the arm points, then by how far the elbow is bent */ m?: number[][]; bend?: number[]; lod: { first: number; n: number; at: number }[]; at: number }
interface Cloth { of: Draped; lod: { first: number; n: number; data: Uint16Array | null; tex: WebGLTexture | null }[]; rest: number[][]; arm: number[]; chest: number; /** the forearms, and where they point in the stored body */ fore: number[]; foreRest: number[][] }
interface Rigged { n: number; /** they have the shapes of somebody you talk with (CLOSE_SHAPES) */ close: boolean; scale: Float32Array; eyes: Float32Array; data: Int8Array | null; tex: WebGLTexture | null }
const PLAIN = [1, 1, 1], NOTHING: Mood = { yaw: 0, pitch: 0, smile: 0, sad: 0, laugh: 0, talk: false, steady: false, puzzled: 0, surprise: 0, tease: 0, open: 0, teeth: 0 };
export interface One { name: string; /** somebody of a story, met only when invited: never one of the city's own people. Their rows come last in index.json */ story?: boolean; base: number; /** what the body they share is multiplied by to be their own skin colour (join.py) */ tint?: [number, number, number]; /** the beard they wear: which growth map, how much 0..1, how long 0..1, how grey 0..1. All noughts is clean shaven */ beard?: [number, number, number, number]; person: Person; bones: Bone[]; head: number[]; tall: number; shoe: string; hair: string; wear: [string, number[]][] }
interface Shape { one: One; rig: Rig; lod: { vao: WebGLVertexArrayObject; n: number }[]; hat: { vao: WebGLVertexArrayObject; n: number }; row: number; face: Rigged | null; cloth: Cloth | null }
/** somebody with a body */
/** what somebody carrying a bag does instead of something that takes both hands */
const TWOHAND: Partial<Record<string, 'point' | 'none' | 'laugh'>> = { photo: 'point', eat: 'none', serve: 'none', stir: 'none', rub: 'none', wai: 'laugh' };
interface Body { m: Mover; at: Float32Array; pose: Float32Array; light: Float32Array; lit: number; shape: Shape; id: number; used: number; lod: number; wait: number; /** bits: 1 a glass of iced tea, 2 a bowl, 4 a spoon, 8 a coffee, 16 a beer */ has: number; hat: boolean; dye: Float32Array; tone: number; /** worn instead of their usual beard, if set: takes effect on the next frame */ beard?: [number, number, number, number]; v: number; soul: Soul | null; guest?: Guest; face: Face; car?: Car & { v: number }; seat?: number; acc?: number; /** the bag they are carrying: which one, which hand, and how far it is set down, 0..1 */ load?: { kind: number; side: 0 | 1; kg: number; down: number } }
/** somebody who is there to talk with you. The scene moves `soul` (want, h) and says how they feel; the crowd leaves them be and walks round them */
export interface Guest { name: string; soul: Soul; mood: Mood; /** set to have them say something: the mouths, and how far into it the clip is by now */ line: { sounds: Sound[]; t: () => number } | null; /** the part of the scene that is only movement: called before each frame */ act: ((dt: number, body: Mover | null) => void) | null; /** in a conversation: what their hands do between gestures, instead of whatever comes into their head */ still?: Mover['idle']; /** what they wear on top here, when it is not what their body was made in */ wear?: Wear; /** what is in the glass, when they hold one */ drink?: 'tea' | 'coffee' | 'beer'; /** where the middle of their eyes is now, in road space; set once they have been drawn */ at?: [number, number, number] }
/** a colour as in the character engine's recipes; `apron` ties a striped one over it */
export interface Wear { top: readonly [number, number, number]; apron?: boolean; /** near black when it is not said: the same every time you come */ legs?: readonly [number, number, number] }
const DARK = [0.012, 0.013, 0.018];
export interface FolkView { st: Street; cam: [number, number, number]; bike: [number, number, number]; head: [number, number]; dir: 1 | -1; lo: number; hi: number }
interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
interface Shown { b: Body; row: number; d: number; view: number; x: number; z: number }

const SHADE = 768, CASTS = 4; // how fine a face's own shadow is, and how many people have one
const MOST = 112, { min, max, abs, sin, cos, sqrt, floor, exp, hypot, PI } = Math;
const TOPS: number[][] = [[.030, .062, .235], [.012, .012, .014], [.44, .46, .50], [.035, .036, .042], [.022, .11, .045], [.16, .36, .60], [.42, .02, .02], [.40, .06, .12], [.50, .25, .03], [.14, .025, .12], [.22, .33, .48], [.02, .20, .22], [.30, .56, .44], [.36, .28, .55], [.02, .10, .30], [.16, .17, .18]];
const LOWS: number[][] = [[.030, .062, .16], [.012, .012, .014], [.045, .095, .20], [.09, .15, .26], [.11, .085, .05], [.10, .105, .115], [.07, .075, .035]]; // never close to skin
/** where people sit on each vehicle: across, seat height, where the hips are along it, which way they face, how, and the floor under their feet. The first one drives */
const RIDE: Record<string, [number, number, number, number, Sit, number][]> = {
  rider: [[0, 0.81, -0.21, 0, 'ride', 0]], couple: [[0, 0.81, -0.17, 0, 'ride', 0], [0, 0.87, -0.52, 0, 'astride', 0]], courier: [[0, 0.81, -0.21, 0, 'ride', 0]],
  tuktuk: [[0, 0.77, 0.02, 0, 'ride', 0], [-0.29, 0.84, -0.88, 0, 'chair', 0.44], [0.29, 0.84, -0.88, 0, 'chair', 0.44]],
  songthaew: [[0.62, 1.2, -0.42, -1, 'chair', 0.8], [0.62, 1.2, -1.08, -1, 'chair', 0.8], [0.62, 1.2, -1.76, -1, 'chair', 0.8], [-0.62, 1.2, -0.72, 1, 'chair', 0.8], [-0.62, 1.2, -1.4, 1, 'chair', 0.8], [-0.62, 1.2, -2.06, 1, 'chair', 0.8]],
};
/** what their hands and feet reach for, from under the hips */
const REACH: Record<string, NonNullable<Parameters<typeof make>[2]>['bike']> = {
  rider: { seat: 0.81, grip: [0.31, -0.49, 1.05], board: [0.1, -0.36, 0.345], peg: [0.19, -0.1, 0.3] }, tuktuk: { seat: 0.76, grip: [0.27, -0.62, 1.03], board: [0.15, -0.44, 0.45] },
};
REACH.courier = REACH.rider; REACH.couple = { ...REACH.rider!, grip: [0.31, -0.45, 1.05], board: [0.1, -0.32, 0.345] };
export const RIDDEN = new Set(['rider', 'couple', 'courier']);
/** whose painted skin the body wears: the order street.py counts in */
const SKINS = ['ploy', 'ton', 'fah', 'theo', 'pim', 'mai', 'nok', 'bank', 'lek'];
/** the part of a head's own map its face is cut from (street_index.py): left, bottom, width, height */
export const FACE_CUT = [0.2, 0.17, 0.6, 0.68] as const;
/** finished for talking with, face to face (pipeline/people/close.py). Everybody else is drawn exactly as before */
const CLOSE = new Set(['nok']);
/** the jaw's share of the head's map, where beards grow (beard.py BOX) */
export const BEARD_CUT = [0.22, 0.165, 0.56, 0.29] as const; const CLEAN = [0, 0, 0, 0];
const FIXED = new Set(['moto_taxi', 'guard', 'masseuse']); // these wear what they wear

async function unpack(url: string) { const r = await fetch(url); if (!r.ok || !r.body) throw new Error(url); return new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); }

/** data holds three rows a bone: how each has turned from the stored body. out: five shares for the left arm, then five for the right */
export function drapeWeights(data: ArrayLike<number>, at: number, c: Pick<Cloth, 'of' | 'rest' | 'arm' | 'chest'>, out: Float32Array) {
  const { d, s, k } = c.of, m = c.of.m!, n = k + 1; for (let e = 0; e < 2; e++) {
    const r = c.rest[e], A = at + c.arm[e] * 12, C = at + c.chest * 12, w = [0, 1, 2].map((i) => data[A + i * 4] * r[0] + data[A + i * 4 + 1] * r[1] + data[A + i * 4 + 2] * r[2]), q = [0, 1, 2].map((i) => data[C + i] * w[0] + data[C + 4 + i] * w[1] + data[C + 8 + i] * w[2]), l = hypot(q[0], q[1], q[2]) || 1, x = (e ? -q[0] : q[0]) / l;
    const near = d.map((p) => { const a = Math.acos(max(-1, min(1, x * p[0] + (q[1] * p[1] + q[2] * p[2]) / l))) / s; return exp(-a * a); }); let sum = 0; const v = Array.from({ length: n }, (_, i) => { let t = 0; for (let j = 0; j < n; j++) t += m[i][j] * near[j]; t = max(0, t); sum += t; return t; });
    for (let i = 1; i < n; i++) out[e * k + i - 1] = sum > 1e-6 ? v[i] / sum : 0;
  }
  return out;
}

/** how far each arm is in each shape: twelve by where the upper arm points as the chest sees it, which together make one, then three by the bend of the elbow. Left from 0, right from SHARES */
export function fleshWeights(data: ArrayLike<number>, at: number, c: Pick<Cloth, 'of' | 'rest' | 'arm' | 'chest' | 'fore' | 'foreRest'>, out: Float32Array) {
  const { d, s } = c.of, B = c.of.bend!, turned = (b: number, r: number[], q: number[]) => { const A = at + b * 12; for (let i = 0; i < 3; i++) q[i] = data[A + i * 4] * r[0] + data[A + i * 4 + 1] * r[1] + data[A + i * 4 + 2] * r[2]; };
  for (let e = 0; e < 2; e++) {
    const o = e * SHARES, C = at + c.chest * 12; turned(c.arm[e], c.rest[e], UP_); turned(c.fore[e], c.foreRest[e], LOW_);
    const x = (e ? -1 : 1) * (data[C] * UP_[0] + data[C + 4] * UP_[1] + data[C + 8] * UP_[2]), y = data[C + 1] * UP_[0] + data[C + 5] * UP_[1] + data[C + 9] * UP_[2], z = data[C + 2] * UP_[0] + data[C + 6] * UP_[1] + data[C + 10] * UP_[2], l = hypot(x, y, z) || 1; let sum = 0;
    for (let i = 0; i < d.length; i++) { const a = Math.acos(max(-1, min(1, (x * d[i][0] + y * d[i][1] + z * d[i][2]) / l))) / s; sum += out[o + i] = exp(-a * a); } for (let i = 0; i < d.length; i++) out[o + i] /= sum || 1;
    const g = min(B[B.length - 1], Math.acos(max(-1, min(1, UP_[0] * LOW_[0] + UP_[1] * LOW_[1] + UP_[2] * LOW_[2]))) * 180 / Math.PI); for (let i = 1; i < B.length; i++) out[o + d.length + i - 1] = max(0, g < B[i] ? 1 - (B[i] - g) / (B[i] - B[i - 1]) : i + 1 < B.length ? 1 - (g - B[i]) / (B[i + 1] - B[i]) : 1);
  }
  return out;
}
const UP_ = [0, 0, 0], LOW_ = [0, 0, 0], TW = [0, 0, 0], TV = [0, 0, 0];
/** the four bones that spread an arm's twist along it. Upper arm: turned to where the arm points from where the collarbone has it, the short way, so with no twist of its own. Forearm: turned with the elbow's hinge, without the half of the hand's turn the bone itself has */
export function untwist(D: Float32Array, at: number, arm: number[], rest: number[][], head: number[][], to = at + TWIST * 12) {
  for (let e = 0; e < 2; e++) for (let f = 0; f < 2; f++) {
    const b = arm[e] + f, A = at + b * 12, C = at + (b - 1) * 12, O = to + (f * 2 + e) * 12, r = rest[f * 2 + e], h = head[f * 2 + e];
    for (let i = 0; i < 3; i++) { TW[i] = D[C + i * 4] * r[0] + D[C + i * 4 + 1] * r[1] + D[C + i * 4 + 2] * r[2]; TV[i] = D[A + i * 4] * r[0] + D[A + i * 4 + 1] * r[1] + D[A + i * 4 + 2] * r[2]; }
    const cx = TW[1] * TV[2] - TW[2] * TV[1], cy = TW[2] * TV[0] - TW[0] * TV[2], cz = TW[0] * TV[1] - TW[1] * TV[0], c = TW[0] * TV[0] + TW[1] * TV[1] + TW[2] * TV[2], k = 1 / max(1 + c, 1e-3), R = [c + cx * cx * k, cx * cy * k - cz, cx * cz * k + cy, cx * cy * k + cz, c + cy * cy * k, cy * cz * k - cx, cx * cz * k - cy, cy * cz * k + cx, c + cz * cz * k];
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) D[O + i * 4 + j] = R[i * 3] * D[C + j] + R[i * 3 + 1] * D[C + 4 + j] + R[i * 3 + 2] * D[C + 8 + j]; D[O + i * 4 + 3] = D[A + i * 4 + 3]; for (let j = 0; j < 3; j++) D[O + i * 4 + 3] += (D[A + i * 4 + j] - D[O + i * 4 + j]) * h[j]; }
  }
}

export class Folk {
  readonly crowd: Crowd; private shapes: (Shape | null)[]; private bodies = new Map<number, Body>(); private data = new Float32Array(ROW * 4 * MOST); private tex: Record<string, WebGLTexture> = {}; private pr: Prog; private rows: WebGLBuffer; private rowData = new Float32Array(MOST); private shown: Shown[] = []; private ready = false; private n = 0; private clock = 0; private warm = false; private pal = new Int8Array(0); count = { bodies: 0, tris: 0, draws: 0 }; on = true; private spots: Shown[] = [];
  /** 0..1, how far the shaded side of a body breaks up into dots. 1 is the look of the street; a place seen close up can set 0: smooth shade, no dots. It holds for everybody drawn until it is set back */ dust = 1;

  constructor(private gl: WebGL2RenderingContext, readonly world: World, readonly city: City, readonly cast: One[], private base: string, program: (v: string, f: string, n: string) => Prog) {
    this.crowd = new Crowd(world, city, { seed: 11, cast: cast.filter((c) => !c.story).map((c) => c.person) }); this.shapes = cast.map(() => null); this.pr = program(FOLK_VS, FOLK_FS, 'folk'); this.dark = program(SHADE_VS, SHADE_FS, 'folk-shade'); { const t = (this.tex.shade = gl.createTexture()!); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, SHADE, SHADE, CASTS); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, a, b); for (let i = 0; i < CASTS; i++) { const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, t, 0, i); gl.drawBuffers([gl.NONE]); this.casts.push(f); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); } this.rows = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.rows); gl.bufferData(gl.ARRAY_BUFFER, this.rowData.byteLength, gl.DYNAMIC_DRAW);
    // the small plastic stools they sit on
    const m = new Mesh(); for (const s of [-1, 1]) for (const t of [-1, 1]) m.tube([s * 0.155, 0, t * 0.155], [s * 0.115, 0.42, t * 0.115], 0.021, M.wall, 0.5, 5, 0.018); m.box(-0.15, 0.405, -0.15, 0.15, 0.44, 0.15, M.wall, 0.5, 'fketb'); m.box(-0.13, 0.17, -0.142, 0.13, 0.19, 0.142, M.wall, 0.5, 'fketb'); city.meshes.seat = m;
    city.things.seat = this.crowd.props.map((p) => { const c = [[0.62, 0.03, 0.03], [0.04, 0.14, 0.5], [0.62, 0.03, 0.03], [0.03, 0.34, 0.2]][floor(hash(floor(p.z / 9) + 7) * 4)]; return { a: [p.z, p.x < 0 ? -1 : 1, abs(p.x), hash(floor(p.z * 10))] as [number, number, number, number], b: [c[0], c[1], c[2], 0] as [number, number, number, number], c: [p.y, 1, 1, 1] as [number, number, number, number] }; }).sort((a, b) => a.a[0] - b.a[0]);
    const t = (this.tex.row = gl.createTexture()!); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW, MOST); this.near(gl.TEXTURE_2D);
  }
  readonly guests: Guest[] = []; private asked = 0; // a number is never used twice: a body belongs to one person
  /** put somebody at a spot for good: x, z in road space, h which way they face. `clear` keeps the ground round them, and the spots given in `keep`, free of everybody else */
  /** people of the story somebody has invited, and how to fetch one */ private wanted = new Set<number>(); private coming = new Set<number>(); private bring: ((k: number) => void) | null = null;
  invite(name: string, st: Street, x: number, z: number, h: number, keep: [number, number, number][] = []): Guest { { const k = this.cast.findIndex((c) => c.name === name); if (k >= 0 && this.cast[k].story) { this.wanted.add(k); this.bring?.(k); } }
    const k = max(0, this.cast.findIndex((c) => c.name === name)), one = this.cast[k], p = new Soul(8e6 + this.asked++), si = this.world.streets.filter((s) => s.dir > 0).indexOf(st.base); p.who = { ...one.person } as unknown as Soul['who']; p.cast = k; p.st = st.base; p.si = si; p.side = x < 0 ? -1 : 1; p.x = x; p.z = z; p.h = h; p.y = abs(x) > st.half ? 0.16 : 0; p.want.heading = h; p.want.ground = () => p.y;
    const g: Guest = { name, soul: p, mood: { smile: 0.15 }, line: null, act: null }; this.guests.push(g); this.crowd.reserve(si, [[x, z, 0.55], ...keep]); return g;
  }
  /** they go, and their body with them */
  leave(g: Guest) { const i = this.guests.indexOf(g); if (i >= 0) this.guests.splice(i, 1); this.bodies.delete(g.soul.id); }
  bodyOf(g: Guest): Mover | null { return this.bodies.get(g.soul.id)?.m ?? null; }
  private dark: Prog; private casts: WebGLFramebuffer[] = []; private cast_: Shown[] = [];
  /** the nearest few seen from their own light, so that a nose, a brow and a fringe throw their shadows on the face behind them */
  private shade(list: Shown[]) {
    const gl = this.gl, { p, u } = this.dark, R = this.rowData; gl.useProgram(p); gl.activeTexture(gl.TEXTURE0 + 8); gl.bindTexture(gl.TEXTURE_2D, this.tex.row); gl.uniform1i(u.uRow, 8); gl.uniform1i(u.uMorph, 16); gl.uniform1i(u.uDrape, 17); gl.viewport(0, 0, SHADE, SHADE); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS);
    list.forEach((q, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, this.casts[i]); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); const s = q.b.shape, fc = s.face!; R[0] = q.row; gl.bindBuffer(gl.ARRAY_BUFFER, this.rows); gl.bufferData(gl.ARRAY_BUFFER, R, gl.DYNAMIC_DRAW, 0, 1);
      for (const [d, f] of [[s.lod[0], fc], ...(q.b.hat ? [[s.hat, null]] : [])] as [{ vao: WebGLVertexArrayObject; n: number }, Rigged | null][]) { gl.uniform1i(u.uMove, f ? f.n : 0); gl.uniform1f(u.uRound, s.one.story || s.cloth ? 1 : 0); this.lay(u, f ? s.cloth : null, 0, q.row); if (f) { gl.activeTexture(gl.TEXTURE0 + 16); gl.bindTexture(gl.TEXTURE_2D, this.shapesOf(f)); gl.uniform1fv(u.uScale, f.scale); gl.uniform4fv(u.uEyes, f.eyes); } gl.bindVertexArray(d.vao); gl.drawElementsInstanced(gl.TRIANGLES, d.n, gl.UNSIGNED_SHORT, 0, 1); } });
    gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.depthFunc(gl.LEQUAL);
  }
  private near(k: number) { const gl = this.gl; for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(k, a, b); }

  /** painted skins first, then one person after another: they step out as they arrive */
  async load(alive: () => boolean) {
    const gl = this.gl, img = async (u: string) => createImageBitmap(await (await fetch(this.base + u)).blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' }), names = SKINS, small = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 3;
    const stack = (pics: ImageBitmap[]) => { const t = gl.createTexture()!, s = pics[0].width, hh = pics[0].height; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1 + floor(Math.log2(Math.max(s, hh))), gl.RGBA8, s, hh, pics.length); pics.forEach((p, k) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, s, hh, 1, gl.RGBA, gl.UNSIGNED_BYTE, p)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameteri(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); pics.forEach((p) => p.close()); return t; };
    const own = this.cast.map((c) => c.name), face = async (n: string) => { const p = await img(`${n}-face.jpg`); if (!small) return p; const q = await createImageBitmap(p, { resizeWidth: p.width >> 1, resizeHeight: p.height >> 1 }); p.close(); return q; };
    const strip = async (n: string, h: number) => { const b = await (await fetch(this.base + n)).blob(), whole = await createImageBitmap(b, { colorSpaceConversion: 'none' }), k = whole.height / h, all = await Promise.all(Array.from({ length: k }, (_, i) => createImageBitmap(whole, 0, i * h, whole.width, h, { imageOrientation: 'flipY', colorSpaceConversion: 'none' }))); whole.close(); return all; };
    const [heads, faces, skins, lab, hairs, grows] = await Promise.all([Promise.all(own.map((n) => img(`${n}-head.jpg`))), Promise.all(own.map(face)), Promise.all(names.map((n) => img(`${n}-body.jpg`))), img('label.png'), strip('beard-hairs.png', 768), strip('beard-maps.png', 96)]); if (!alive()) return;
    this.tex.heads = stack(heads); this.tex.faces = stack(faces); this.tex.skins = stack(skins); this.tex.hairs = stack(hairs); this.tex.grows = stack(grows); for (const t of [this.tex.hairs, this.tex.grows]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); } { const t = (this.tex.lab = gl.createTexture()!); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, lab); this.near(gl.TEXTURE_2D); lab.close(); }
    this.pal = new Int8Array(256 * 4 * this.cast.length); { const t = (this.tex.pal = gl.createTexture()!); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8_SNORM, 256, this.cast.length, 0, gl.RGBA, gl.BYTE, this.pal); this.near(gl.TEXTURE_2D); }
    this.things = [phone(), ...SACKS.map((q) => sack(...q)), glass(), bowl(), spoon(), coffee(), beer()].map((q) => ({ vao: this.vao(q.v, q.i), n: q.i.length }));
    void takes(this.base); // how the two you sit with breathe and talk
    // the friends of the story are only fetched once a scene asks for them: they are never in the street, and nobody should wait for them or pay for them there
    const bring = async (k: number) => { const raw = await unpack(`${this.base}${this.cast[k].name}.bin`); if (alive()) this.shape(k, raw); }; this.bring = (k) => { if (this.shapes[k] || this.coming.has(k)) return; this.coming.add(k); void bring(k).catch(() => { this.coming.delete(k); }); };
    const todo = this.cast.map((_, k) => k).filter((k) => !this.cast[k].story).sort((a, b) => hash(a + 3) - hash(b + 3)); for (const k of this.wanted) this.bring(k); const one = async () => { for (let k = todo.shift(); k !== undefined; k = todo.shift()) { await bring(k); if (!alive()) return; if (this.shapes.filter(Boolean).length >= 6) this.ready = true; } }; await Promise.all([one(), one(), one()]); this.ready = true;
  }
  /** points in the 28-byte form, ready to draw many at once */
  private vao(v: ArrayBufferView, i: ArrayBufferView) {
    const gl = this.gl, a = gl.createVertexArray()!; gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); ([[0, 4, gl.SHORT, true, 0], [1, 4, gl.BYTE, true, 8], [2, 2, gl.UNSIGNED_SHORT, true, 12], [3, 4, gl.UNSIGNED_BYTE, true, 16], [6, 4, gl.UNSIGNED_BYTE, false, 20], [7, 4, gl.UNSIGNED_BYTE, true, 24]] as const).forEach(([l, n, t, z, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, z, 28, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, this.rows); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 4, 0); gl.vertexAttribDivisor(4, 1); gl.bindVertexArray(null); return a;
  }
  private shape(k: number, raw: ArrayBuffer) {
    const gl = this.gl, hl = new Uint32Array(raw, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl))) as One & { lod: Lod[]; pal: number }, at = 4 + hl, one = { ...this.cast[k], ...h };
    const vao = (v: ArrayBufferView, i: ArrayBufferView) => this.vao(v, i);
    this.pal.set(new Int8Array(raw, at + h.pal, 1024), k * 1024); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.pal); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, this.cast.length, gl.RGBA, gl.BYTE, this.pal);
    const hat = this.hat(one.head, one.tall), loose = (l: Lod, /** only the hands and forearms */ hands = false) => { const src = new DataView(raw, at + l.v, l.nv * 28), o_: number[] = [], hand_ = one.bones.map((b_) => /^(hand|lowerarm|index|middle|ring|pinky|thumb).*_l$/.test(b_.name)); for (let i = 0; i < l.nv; i++) { const o = i * 28, id = [0, 0, 0, 0]; let near = !hands; for (let a = 0; a < 4; a++) { const w_ = src.getUint8(o + 20 + a); id[a] = w_ >= TWIST ? one.bones.findIndex((b_) => b_.name === ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'][w_ - TWIST]) : w_; near ||= hand_[id[a]] && src.getUint8(o + 24 + a) > 0; } if (!near) continue; for (let a = 0; a < 3; a++) o_.push(src.getInt16(o + a * 2, true) / 32767 * 2.2); o_.push(...id); for (let a = 0; a < 4; a++) o_.push(src.getUint8(o + 24 + a) / 255); } return Float32Array.from(o_); }, flat = loose(h.lod[1] ?? h.lod[0]), fine = loose(h.lod[0], true); // how broad they are, so hands rest on the body and not in it
    this.shapes[k] = { one, rig: rig(one.bones, 0, girth(one.bones, flat, 11, 3, 7, fine)), row: k, lod: h.lod.map((l) => ({ vao: vao(new Uint8Array(raw, at + l.v, l.nv * 28), new Uint16Array(raw, at + l.i, l.ni)), n: l.ni })), hat: { vao: vao(hat.v, hat.i), n: hat.i.length }, face: this.rigged(raw, at, (h as { face?: Morph }).face), cloth: this.cloth(raw, at, one.bones, (h as { fold?: Draped }).fold) };
  }
  private cloth(raw: ArrayBuffer, at: number, bones: One['bones'], f?: Draped): Cloth | null {
    if (!f || !(f.v === 1 && f.k === 5) && !(f.v === 2 && f.k <= SHARES)) return null; const by = (n: string) => bones.findIndex((b) => b.name === n), arm = [by('upperarm_l'), by('upperarm_r')], chest = by('spine_03'); if (chest < 0 || arm.some((i) => i < 0)) return null;
    const rest = ['l', 'r'].map((s) => { const a = bones[by('upperarm_' + s)].head, b = bones[by('lowerarm_' + s)].head, d = b.map((v, i) => v - a[i]), l = hypot(d[0], d[1], d[2]) || 1; return d.map((v) => v / l); });
    const fore = [by('lowerarm_l'), by('lowerarm_r')], foreRest = ['l', 'r'].map((s) => { const a = bones[by('lowerarm_' + s)].head, d = bones[by('hand_' + s)].head.map((v, i) => v - a[i]), l = hypot(d[0], d[1], d[2]) || 1; return d.map((v) => v / l); });
    return { of: f, rest, arm, chest, fore, foreRest, lod: f.lod.map((l) => ({ first: l.first, n: l.n, data: new Uint16Array(raw.slice(at + f.at + l.at, at + f.at + l.at + Math.ceil(l.n / 128) * 128 * f.k * 16)), tex: null })) };
  }
  private folds = new Float32Array(SHARES * 2);
  /** how far each arm is in each place, from where the upper arm points as the chest sees it */
  private lay(u: Prog['u'], c: Cloth | null, lod: number, row: number) {
    const gl = this.gl, l = c?.lod[lod]; if (!c || !l) { gl.uniform2i(u.uCloth, 0, 0); return; }
    if (!l.tex) { const t = (l.tex = gl.createTexture()!); gl.activeTexture(gl.TEXTURE0 + 17); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 128 * c.of.k * 2, l.data!.length / (128 * c.of.k * 8), 0, gl.RGBA, gl.HALF_FLOAT, l.data!); this.near(gl.TEXTURE_2D); l.data = null; }
    if (c.of.v === 2) fleshWeights(this.data, row * ROW * 4, c, this.folds); else { const o = this.folds; drapeWeights(this.data, row * ROW * 4, c, o); for (let i = 4; i >= 0; i--) { o[SHARES + i] = o[5 + i]; if (i) o[5 + i] = 0; else o[5] = 0; } } gl.uniform1i(u.uFolds, c.of.k); gl.activeTexture(gl.TEXTURE0 + 17); gl.bindTexture(gl.TEXTURE_2D, l.tex); gl.uniform1i(u.uDrape, 17); gl.uniform2i(u.uCloth, l.first, l.n); gl.uniform1fv(u.uFold, this.folds);
  }
  private rigged(raw: ArrayBuffer, at: number, f?: Morph): Rigged | null {
    if (!f || f.v !== 1 || f.n > (this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number) || f.names.length < SHAPES.length || SHAPES.some((n, i) => f.names[i] !== n)) return null; const scale = new Float32Array(24); scale.set(f.scale.slice(0, 24));
    return { n: f.n, close: CLOSE_SHAPES.every((n, i) => f.names[SHAPES.length + i] === n), scale, eyes: new Float32Array([...f.eyes[0], f.r, ...f.eyes[1], f.r]), data: new Int8Array(raw.slice(at + f.at, at + f.at + f.n * f.names.length * 8)), tex: null };
  }
  /** the shapes go to the card the first time somebody comes close */
  private shapesOf(f: Rigged) {
    const gl = this.gl; if (f.tex) return f.tex; const t = (f.tex = gl.createTexture()!); gl.activeTexture(gl.TEXTURE0 + 16); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8_SNORM, f.data!.length / 4 / f.n, f.n, 0, gl.RGBA, gl.BYTE, f.data!); this.near(gl.TEXTURE_2D); f.data = null; return t;
  }
  /** what a friend at the table brings to their face besides (alive() in face.ts): both eyes truly on what they look at, however the head is held; whether they talk or are talked to; how long they have been laughing; a glass at the lips */
  private friend(b: Body, g: Guest, o: Mood, D: Float32Array, row: number) {
    const m = b.m, w = g.soul.want, at = w.look, says = (q: Guest) => !!(q.soul.want.real?.talk ?? q.mood.talk); o.talk = says(g); o.listen = !o.talk && this.guests.some((q) => q !== g && says(q)); o.laughing = m.real ? (m.real.mirth < 4 ? m.real.mirth : -1) : m.act === 'laugh' ? m.since.act : -1; o.sip = tipped(m); o.cross = 0;
    if (at) { const a = aim(b.at, b.shape.rig.at[HEAD] * 12, D, row + 159 * 4, b.shape.face!.eyes, [at.x, at.z, -at.y]); o.yaw = a.yaw; o.pitch = a.pitch; o.cross = a.cross; }
  }
  /** what is on their face just now: who they look at, whether they are talking, how they feel */
  private mood: Mood = {};
  private feel(b: Body, dt: number, D: Float32Array, row: number) {
    const g = b.guest; if (g) { const o = this.mood, m = b.m; Object.assign(o, NOTHING, g.mood); o.close = CLOSE.has(g.name) && !!b.shape.face?.close; if (!o.close) o.teeth = 0; o.yaw = m.eyes.yaw; o.pitch = m.eyes.pitch; o.steady = true; o.talk = false; o.alive = !!b.shape.one.story && !!b.shape.face?.close; if (o.alive) this.friend(b, g, o, D, row); if (g.line) { if (b.face.say !== g.line.sounds) play(b.face, g.line.sounds); b.face.sayT = g.line.t() - dt; } else if (b.face.say.length && !o.alive) hush(b.face); /* a friend ends the phrase they are in (face.ts) */ if (g.still) { m.next.idle = max(m.next.idle, 1.5); if (m.act === 'none' && m.idle !== g.still && m.since.idle > 0.4) { m.idle = g.still; m.since.idle = 0; } } live(b.face, dt, o); if (g.line && !b.face.say.length) g.line = null; return; }
    this.mood.close = false; this.mood.alive = false; this.mood.teeth = 0; const m = b.m, p = b.soul, o = this.mood, c = p?.chat, mine = !!c && c.mood === 1 && c.who[c.speaker] === p; o.yaw = m.eyes.yaw; o.pitch = m.eyes.pitch; o.steady = !!p && p.gaze > 0; o.talk = m.act === 'talk' || m.act === 'call' || mine; o.laugh = m.act === 'laugh' ? min(1, m.since.act * 2.5) * max(0, min(1, 3.2 - m.since.act)) : 0;
    o.smile = p ? min(0.85, 0.10 + 0.25 * max(0, p.mood) + (p.seen && p.gaze === 1 ? 0.25 + 0.4 * p.warm : 0) + (c && c.mood === 2 ? 0.3 : 0) + (m.act === 'wai' || m.act === 'wave' ? 0.4 : 0)) : 0.06; o.sad = 0; live(b.face, dt, o);
  }
  /** an open-face helmet, built round this head */
  private hat([hx, hy, hz]: number[], tall: number) {
    const k = tall / 1.70, c = [hx, hy - 0.012 * k, hz + 0.083 * k], R = [0.106 * k, 0.130 * k, 0.122 * k], U = 22, V = 9, P: number[][] = [], I: number[] = [], add = (p: number[], n: number[], shade: number) => { P.push([...p, ...n, shade]); return P.length - 1; };
    for (const [grow, shade] of [[1, 1], [0.93, 0.25]]) { const o = P.length; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const a = i / U * 2 * PI, front = max(0, -cos(a)) ** 1.5, low = PI * (0.655 - 0.215 * front), t = j / V * low, n = [sin(t) * sin(a), sin(t) * cos(a), cos(t)], brim = j === V && grow === 1 ? 1.03 : 1; add([c[0] + n[0] * R[0] * grow * brim, c[1] + n[1] * R[1] * grow * brim, c[2] + n[2] * R[2] * grow], grow === 1 ? n : n.map((q) => -q), shade); } for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = o + j * (U + 1) + i, b = a + U + 1; I.push(a, b, b + 1, a, b + 1, a + 1); } }
    for (let i = 0; i < U; i++) { const a = V * (U + 1) + i, b = a + (V + 1) * (U + 1); I.push(a, b, b + 1, a, b + 1, a + 1); } // the edge
    const v = new ArrayBuffer(P.length * 28), d = new DataView(v); P.forEach((p, k2) => { const o = k2 * 28; for (let a = 0; a < 3; a++) { d.setInt16(o + a * 2, p[a] / 2.2 * 32767, true); d.setInt8(o + 8 + a, p[a + 3] * 127); d.setUint8(o + 16 + a, 255 * sqrt(0.55) * p[6]); } d.setInt16(o + 6, 32000 * p[6], true); d.setInt8(o + 11, 9); d.setUint8(o + 20, 44); d.setUint8(o + 24, 255); }); return { v: new Uint8Array(v), i: new Uint16Array(I) };
  }

  // ---------------------------------------------------------------- everybody near you, moved on by one frame
  private body(id: number, k: number, o: Parameters<typeof make>[2], helmet: boolean, who?: Person): Body | null {
    let s = this.shapes[k]; if (!s) for (let j = 1; j < this.shapes.length && !s; j++) s = this.shapes[(k + j) % this.shapes.length]; if (!s) return null;
    const role = s.one.person.role ?? '', free = !FIXED.has(role), h = hash(id * 13 + 5), g = hash(id * 17 + 9), wear = s.one.wear.filter((w) => w[0] !== 'shoes'), dress = wear.length === 2 && wear[0][1].every((v, i) => abs(v - wear[1][1][i]) < 1e-3), man = s.one.person.gender === 'man', top = TOPS[floor(h * TOPS.length)], low = dress && !man ? top : LOWS[floor(g * LOWS.length)], dyed = free && hash(id + 3) < 0.72;
    const layered = wear.filter((w) => w[0] === 'top').length > 1, dye = new Float32Array([...top, dyed ? (layered ? 0.5 : 1) : 0, ...low]); if (dyed && !layered) dye[3] = 1; else if (free && (man || !dress)) dye[3] = max(dye[3], 0.5); const m = make({ ...s.one.person, ...(who ? { seed: who.seed, traits: who.traits } : {}) }, s.rig, { shoe: s.one.shoe === 'sandal' ? 'flipflops' : 'shoes', ...o });
    return { m, at: new Float32Array(s.rig.n * 12), pose: new Float32Array(size(s.rig)), light: new Float32Array(16), lit: -9, shape: s, id, used: 0, lod: -1, wait: 0, hat: helmet, dye, tone: 0.9 + 0.2 * hash(id + 21), v: 0, soul: null, face: face(id % 9973), has: 0, load: !helmet && id < 1e6 && free && hash(id * 7 + 31) < 0.24 ? { kind: floor(hash(id + 77) * SACKS.length), side: hash(id + 78) < 0.6 ? 1 : 0, kg: 0.6 + 2.4 * hash(id + 79), down: 0 } : undefined };
  }
  frame(f: Frame, views: FolkView[], haze: number[], fovScale: number, ppm = 1000, /** a slower machine: only the nearest of a packed street */ spare = false) {
    this.near_ = min(8.5, ppm * 1.7 / 150 / fovScale); this.mid_ = min(26, ppm * 1.7 / (spare ? 85 : 62) / fovScale); this.wet_ = spare ? 22 : 42;
    this.n = 0; if (!this.on) return; if (!this.warm) { this.warm = this.crowd.warm(3); } const dt = min(0.1, f.dt); this.clock += dt; if (!this.ready) return;
    const near = this.crowd.frame(dt, { st: f.on, s: f.s, x: f.x, v: f.speed, cars: f.cars as unknown as Vehicle[] }), list = this.shown, tick = ++this.tick; list.length = 0;
    const seen = (st: Street, z: number, d: number) => { for (let i = 0; i < views.length; i++) { const v = views[i]; if (v.st !== st.base || z < v.lo - 3 || z > v.hi + 3) continue; const ahead = (z - v.cam[2]) * v.dir; if (ahead < -26 && i === 0 && d > 6) return -1; /* those just behind are seen in the mirrors */ return i; } return -1; };
    for (const p of near) { if (p.d > 105) continue; const v = seen(p.st, p.z, p.d); if (v < 0) continue; let b = this.bodies.get(p.id); if (!b || b.soul !== p) { const made = this.body(p.id, max(0, p.cast), { x: p.x, y: -p.z, yaw: p.h, ground: p.want.ground, sit: p.want.sit, seat: p.seat, wall: p.wall }, false, p.who); if (!made) continue; b = made; b.soul = p; settle(p, b.m); if (p.d < 45) rehearse(p, b.m, step); this.bodies.set(p.id, b); } this.take(list, b, p.d / fovScale, v, p.x, p.z); }
    for (const g of this.guests) { const p = g.soul, v = seen(p.st, p.z, 0); if (v < 0) continue; p.d = hypot(p.x - views[v].cam[0], p.z - views[v].cam[2]); if (p.d > 105) continue; let b = this.bodies.get(p.id); if (!b) { const made = this.shapes[p.cast] ? this.body(p.id, p.cast, { x: p.x, y: -p.z, yaw: p.h, ground: p.want.ground, sit: p.want.sit, seat: p.seat, wall: p.wall }, false, p.who) : null; if (!made) continue; b = made; b.soul = p; b.guest = g; b.load = undefined; b.dye.set(g.wear ? [...g.wear.top, g.wear.apron ? 2 : 1, ...(g.wear.legs ?? DARK)] : [0, 0, 0, 0], 0); settle(p, b.m); this.bodies.set(p.id, b); } g.act?.(dt, b.m); p.x = b.m.x; p.z = -b.m.y; p.h = b.m.yaw; p.v = b.m.v; p.va = b.m.va; p.wr = b.m.wr; this.take(list, b, p.d / fovScale, v, p.x, p.z); }
    for (const c of f.cars as (Car & { id: number; v: number })[]) { const seats = RIDE[c.model]; if (!seats || c.burst > 0) continue; const v0 = views.findIndex((q) => q.st === c.on), v = v0 < 0 ? -1 : seen(c.on, c.z, 99); if (v < 0) continue; const d = hypot(c.x - views[v].cam[0], c.z - views[v].cam[2]); if (d > 90) continue;
      seats.forEach(([, up, , , sit, floor_], i) => { const id = 1e6 + c.id * 8 + i, bike = RIDDEN.has(c.model); if (!bike && i && hash(id) < 0.35) return; let b = this.bodies.get(id); if (!b) { const made = this.body(id, this.pick(id, bike && !i ? 'moto_taxi' : ''), { sit, seat: up - floor_, wall: 0.3, bike: i ? { seat: up } : REACH[c.model] }, bike && hash(id + 1) < (i ? 0.45 : 0.8)); if (!made) return; b = made; this.bodies.set(id, b); } b.car = c; b.seat = i; this.take(list, b, d / fovScale, v, c.x, c.z); }); }
    list.sort((a, b) => a.d - b.d); { const most = spare ? 70 : MOST; if (list.length > most) list.length = most; } const D = this.data, casts = this.cast_; casts.length = 0;
    for (let r = 0; r < list.length; r++) {
      const q = list[r], b = q.b, m = b.m, was = b.used; b.used = tick; q.row = r; const far = q.d > 34; b.wait += dt; const go = !far || (tick + b.id) % (q.d > 60 ? 3 : 2) === 0 || was !== tick - 1;
      if (go) { const h = min(0.1, b.wait); b.wait = 0; if (b.soul) { const w = b.soul.want, l = b.load; drive(b.soul, m, h); if (l) { const sat = (w.sit ?? 'stand') !== 'stand' && w.sit !== 'wall'; w.bag = sat ? null : { side: l.side, kg: l.kg }; l.down = settleTo(l.down, sat ? 1 : 0, h); if (!sat && TWOHAND[w.act]) w.act = TWOHAND[w.act]!; /* with a bag in one hand they do it the way one free hand can: show the thing instead of photographing it */ } step(m, w, h); } else if (b.car) { const c = b.car, a = (c.v - b.v) / max(h, 0.004); b.v = c.v; b.acc = (b.acc ?? 0) + (max(-6, min(6, a)) - (b.acc ?? 0)) * min(1, h * 4); step(m, { sit: RIDE[c.model][b.seat!][4], heading: 0, ride: { lean: -c.roll, accel: b.acc, steer: 0, gas: max(0, b.acc) / 3, brake: c.brake > 0 ? 1 : 0 } }, h); } pose(m, b.pose, far); skin(b.shape.rig, b.pose, b.at); }
      const o = r * ROW * 4; D.set(b.at, o); { const c = b.shape.cloth; if (c?.of.v === 2) untwist(D, o, c.arm, [c.rest[0], c.rest[1], c.foreRest[0], c.foreRest[1]], [c.arm[0], c.arm[1], c.fore[0], c.fore[1]].map((i) => b.shape.one.bones[i].head)); } this.carry(b, D, o); this.stand(b, D, o + 159 * 4); D.set(b.beard ?? b.shape.one.beard ?? CLEAN, o + BEARD * 4); if (b.guest) this.eyes(b, D, o + 159 * 4);
      const x = D[o + 159 * 4 + 3], y = D[o + 160 * 4 + 3], z = D[o + 161 * 4 + 3]; if (this.clock - b.lit > (q.d < 20 ? 0.05 : 0.2) || b.lit < 0) { this.light(views[q.view], x, y + 1.2, z, haze, b.light, b.lit < 0 ? 1 : 0.35); b.lit = this.clock; }
      const l = b.light, s = o + 162 * 4; for (let k = 0; k < 16; k++) D[s + k] = l[k]; const kl = hypot(l[0], l[1], l[2]) || 1; D[s] /= kl; D[s + 1] /= kl; D[s + 2] /= kl; const slot = b.lod === 0 && b.shape.face && casts.length < CASTS && q.d < 13 ? casts.push(q) - 1 : -1; D[s + 3] = slot < 0 ? -1 : slot + 0.98 * min(1, (13 - q.d) / 4); D[s + 7] = b.tone; D[s + 11] = b.shape.one.person.gender === 'man' ? 0 : 1; D[s + 15] = b.hat ? 1 : 0; if (b.lod === 0 && b.shape.face) { this.feel(b, dt, D, o); send(b.face, D, o + FACE * 4); } else D.fill(0, o + FACE * 4, o + FACE * 4 + 12); D.set(b.dye, s + 16); D[s + 23] = b.shape.one.head[2] + 0.13 * b.shape.one.tall / 1.7; q.x = x; q.z = z;
    }
    this.n = list.length; this.count.bodies = this.n; if (tick % 90 === 0) for (const [k, b] of this.bodies) if (tick - b.used > 240) this.bodies.delete(k);
    if (this.n) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.row); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW, this.n, gl.RGBA, gl.FLOAT, D); if (casts.length) this.shade(casts); }
  }
  private tick = 0;
  private pick(id: number, role: string) { const fit = this.fits.get(role) ?? this.cast.map((_, k) => k).filter((k) => { const c = this.cast[k]; if (c.story) return false; if (c.person.gender === 'trans_woman') return false; return role ? c.person.role === role || c.person.role === 'local' : !FIXED.has(c.person.role ?? '') || c.person.role === 'guard'; }); this.fits.set(role, fit); return fit[floor(hash(id * 3 + 1) * fit.length)]; }
  private fits = new Map<string, number[]>();
  private take(list: Shown[], b: Body, d: number, view: number, x: number, z: number) { const s = this.spots[list.length] ?? (this.spots[list.length] = { b, row: 0, d: 0, view: 0, x: 0, z: 0 }); s.b = b; s.d = d; s.view = view; s.x = x; s.z = z; const l = b.lod, a = this.near_, c = this.mid_; b.lod = l < 0 ? (d < a ? 0 : d < c ? 1 : 2) : l === 0 ? (d > a * 1.12 ? 1 : 0) : l === 1 ? (d < a ? 0 : d > c * 1.1 ? 2 : 1) : d < c ? 1 : 2; list.push(s); }
  /** how near somebody has to be for the finest body, and for the middle one: by how tall they stand on this screen, never by distance alone */
  private near_ = 8.5; private mid_ = 26; /** how far off the wet road still shows somebody */ private wet_ = 42;
  private at_ = new Float32Array(12); private grip = new Float32Array(5); private things: { vao: WebGLVertexArrayObject; n: number }[] = [];
  private uses(b: Body) { return b.m.act === 'phone' || b.m.act === 'call' || b.m.act === 'photo'; }
  /** what is in their hands this frame, as places in `things`: a glass, or a bowl and its spoon */
  private has(b: Body) { return b.has; }
  /** the bag hangs from the fingers; when they sit it goes down on the floor beside them, and is picked up again when they stand */
  private carry(b: Body, D: Float32Array, o: number) {
    const m = b.m, l = b.load; if (l) {
      const g = this.grip, a = l.down, h = m.rig.at[l.side ? 27 : 8] * 12, side = l.side ? -1 : 1; if (a < 0.999 && !bag(m, g)) { const at = b.at, r = m.rig.head, q = m.rig.at[l.side ? 31 : 12] * 3; for (let i = 0; i < 3; i++) g[i] = at[h + i * 4] * r[q] + at[h + i * 4 + 1] * r[q + 1] + at[h + i * 4 + 2] * r[q + 2] + at[h + i * 4 + 3]; g[3] = g[4] = 0; }
      const to = [side * 0.36, -0.10, 0.425]; for (let i = 0; i < 3; i++) g[i] = g[i] * (1 - a) + to[i] * a; hangs(g, g[3] * (1 - a), g[4] * (1 - a), D, o + HUNG * 12);
    }
    if (m.real && held(m, 'glass', this.at_)) { put(m, this.at_); fill(this.at_, m.real.full, m.real.foam, D, o + ALSO * 12); }
    b.has = 0; if (this.uses(b)) inHand(m, m.arm, D, o, D, o + HELD * 12); else if (held(m, 'glass', this.at_)) { D.set(this.at_, o + HELD * 12); b.has = b.guest?.drink === 'coffee' ? 8 : b.guest?.drink === 'beer' ? 16 : 1; } else if (held(m, 'bowl', this.at_)) { D.set(this.at_, o + HELD * 12); b.has = 2; if (held(m, 'spoon', this.at_)) { D.set(this.at_, o + ALSO * 12); b.has = 6; } }
  }
  /** the body's own space (z up, facing -y) to the road's */
  /** the middle of the eyes, through the head's bone and then the way they stand */
  private eyes(b: Body, D: Float32Array, o: number) {
    const e = b.shape.face?.eyes; if (!e) return; const h = b.shape.rig.at[HEAD] * 12, A = b.at, p = [(e[0] + e[4]) / 2, (e[1] + e[5]) / 2, (e[2] + e[6]) / 2], q = [0, 4, 8].map((r) => A[h + r] * p[0] + A[h + r + 1] * p[1] + A[h + r + 2] * p[2] + A[h + r + 3]);
    b.guest!.at = [0, 4, 8].map((r) => D[o + r] * q[0] + D[o + r + 1] * q[1] + D[o + r + 2] * q[2] + D[o + r + 3]) as [number, number, number];
  }
  private stand(b: Body, D: Float32Array, o: number) {
    const m = b.m; if (!b.car) { const c = cos(m.yaw), s = sin(m.yaw); D[o] = c; D[o + 1] = -s; D[o + 2] = 0; D[o + 3] = m.x; D[o + 4] = 0; D[o + 5] = 0; D[o + 6] = 1; D[o + 7] = m.z; D[o + 8] = -s; D[o + 9] = -c; D[o + 10] = 0; D[o + 11] = -m.y; return; }
    const c = b.car, [lx, , lz, face, sit, under] = RIDE[c.model][b.seat!], fwd = sit === 'chair' ? m.rig.leg[0].a * 0.9 : 0, t = face * PI / 2, ct = cos(t), st = sin(t), cr = cos(c.roll), sr = sin(c.roll), cy = cos(c.yaw), sy = sin(c.yaw), put = (i: number, x: number, y: number, z: number, w: number) => { if (w) { z += fwd; y += under; } const X = x * ct + z * st, Z = -x * st + z * ct + (w ? lz : 0), X1 = X + (w ? lx : 0), X2 = X1 * cr + y * sr, Y2 = -X1 * sr + y * cr; D[o + i] = X2 * cy + Z * sy + (w ? c.x : 0); D[o + 4 + i] = Y2 + (w ? c.y : 0); D[o + 8 + i] = -X2 * sy + Z * cy + (w ? c.z : 0); }; // x, y, z of the body are x, up and back of the seat
    put(0, 1, 0, 0, 0); put(1, 0, 0, -1, 0); put(2, 0, 1, 0, 0); put(3, 0, 0, 0, 1);
  }
  /** what light falls on somebody standing here: where the most of it comes from, its colour, what fills the other side, and the edge */
  private light(v: FolkView, x: number, y: number, z: number, haze: number[], out: Float32Array, k: number) {
    const st = v.st, zone = st.zone, kind = KIND[zone.id], gain = (kind === 2 ? 2.3 : 2.1) / 255, L = this.L; let n = 0; const add = (dx: number, dy: number, dz: number, r: number, g: number, b: number) => { const l = hypot(dx, dy, dz) || 1, o = n++ * 6; L[o] = dx / l; L[o + 1] = dy / l; L[o + 2] = dz / l; L[o + 3] = r; L[o + 4] = g; L[o + 5] = b; };
    for (let e = 0; e < 2; e++) for (let q = -2; q <= 2; q++) { const i = floor((z + 1) / 2) + q * 2; if (i < 0 || i >= STRIP) continue; const o = (e * STRIP + i) * 4, S = this.city.strip, dx = e ? zone.face - x : -zone.face - x, d = max(0.6, abs(dx)), w = gain * [0.16, 0.24, 0.3, 0.24, 0.16][q + 2] / (1 + d * d * 0.028) * 1.5; add(dx, 2.4 - y + 0.5, q * 4 * 0.8, S[o] * w, S[o + 1] * w, S[o + 2] * w); }
    if (zone.lamps > 0.01) { const zl = z - st.z0, k0 = floor(zl / 30); for (let i = k0 - 1; i < k0 + 2; i++) { if (i < 0 || (i + 0.5) * 30 > st.L - 13) continue; const s = ((i % 2) + 2) % 2 < 1 ? -1 : 1, dx = s * (st.half - 1.3) - x, dy = 8.3 - y, dz = (i + 0.5) * 30 - zl, w = zone.lamps * 30 / (dx * dx + dy * dy + dz * dz + 7); const warm = kind === 4 || hash(i * 7 + floor(st.z0)) < 0.26; add(dx, dy, dz, w * (warm ? 1 : 0.86), w * (warm ? 0.66 : 0.95), w * (warm ? 0.36 : 1)); } }
    if (kind !== 2) for (const e of [0, st.L]) { const dz = st.z0 + e - z, dy = 11 - y, w = 70 / (x * x + dy * dy + dz * dz + 40); add(-x, dy, dz, w, w * 0.7, w * 0.4); }
    { const dx = x - v.bike[0], dz = z - v.bike[2], along = dx * v.head[0] + dz * v.head[1], off = dx * v.head[1] - dz * v.head[0]; if (along > 0.4 && along < 60) { const w0 = 1 + along * 0.17, w = 0.85 * exp(-(off * off) / (w0 * w0)) / (1 + along * along * 0.0055); add(-dx, 0.95 - y, -dz, w, w * 0.93, w * 0.8); } }
    let kx = 0, ky = 0, kz = 0; for (let i = 0; i < n; i++) { const o = i * 6, l = 0.3 * L[o + 3] + 0.5 * L[o + 4] + 0.2 * L[o + 5], w = l * l; kx += L[o] * w; ky += L[o + 1] * w * 0.75; kz += L[o + 2] * w; } let kl = hypot(kx, ky, kz) || 1; kx /= kl; ky /= kl; kz /= kl;
    { const cx = v.cam[0] - x, cz = v.cam[2] - z, c = hypot(cx, cz) || 1, ux = cx / c, uz = cz / c; const a = Math.atan2(ux * kz - uz * kx, ux * kx + uz * kz), w = abs(a), side = w > 0.3 && w < 2.5 ? (a < 0 ? -1 : 1) : out[3] || (a < 0 ? -1 : 1), q = side * min(1.12, max(0.72, w)), h = sqrt(1 - 0.38 * 0.38); // however the street is lit, you see somebody from three quarters: one side solid in the neon, the other only dots. Which side is the street's choice, and it does not flip about
      out[3] = side; ky = 0.38; kx = (ux * cos(q) - uz * sin(q)) * h; kz = (uz * cos(q) + ux * sin(q)) * h; }
    const K = [0, 0, 0], A = [0.03 + haze[0], 0.032 + haze[1], 0.045 + haze[2]], R = [0.05, 0.06, 0.08]; for (let i = 0; i < n; i++) { const o = i * 6, c = L[o] * kx + L[o + 1] * ky + L[o + 2] * kz, a = 0.22 + 0.78 * max(0, c), b = max(0, 0.35 - c); for (let e = 0; e < 3; e++) { K[e] += L[o + 3 + e] * a; A[e] += L[o + 3 + e] * (0.10 + 0.22 * b); R[e] += L[o + 3 + e] * b * 0.9; } }
    // bright places do not burn a face out, and nobody disappears completely in a dark one
    const lum = 0.3 * K[0] + 0.5 * K[1] + 0.2 * K[2], to = (0.25 + 0.36 * lum / (lum + 0.40)) / max(lum, 0.02), al = 0.3 * A[0] + 0.5 * A[1] + 0.2 * A[2], ta = min(1.6, (0.05 + 0.28 * al / (al + 0.3)) / al), rl = 0.3 * R[0] + 0.5 * R[1] + 0.2 * R[2], tr = (0.16 + 0.7 * rl / (rl + 0.3)) / rl, vals = [kx, ky, kz, out[3], K[0] * to, K[1] * to, K[2] * to, 0, A[0] * ta, A[1] * ta, A[2] * ta, 0, R[0] * tr, R[1] * tr, R[2] * tr, 0]; for (let i = 0; i < 16; i++) out[i] += (vals[i] - out[i]) * k;
  }
  private L = new Float32Array(6 * 24);

  // ---------------------------------------------------------------- drawing
  /** `set` gives a view's road to the program; mirror -1 draws them in the wet road */
  draw(set: (u: Prog['u'], view: number) => void, views: number, mirror: number, res: { w: number; h: number }, ppm: number, /** the street you are on: where the eye is and which way it looks. Nobody behind it is drawn */ eye?: { cam: [number, number, number]; look: [number, number] | null }, /** this is what the mirrors see */ back = false) { const hid = (q: { x: number; z: number; view: number }) => !!eye?.look && q.view === 0 && (q.x - eye.cam[0]) * eye.look[0] + (q.z - eye.cam[2]) * eye.look[1] < -1.6;
    if (!this.n) return; const gl = this.gl, { p, u } = this.pr, R = this.rowData; gl.useProgram(p); const bind = (loc: WebGLUniformLocation | null, unit: number, kind: number, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); gl.uniform1i(loc, unit); }; if (mirror > 0) { this.count.tris = 0; this.count.draws = 0; }
    for (let v = 0; v < views; v++) {
      const g = new Map<number, number[]>(); for (let i = 0; i < this.n; i++) { const q = this.shown[i]; if (q.view !== v || (mirror < 0 && q.d > this.wet_) || hid(q)) continue; const lod = back ? max(1, q.b.lod) : mirror < 0 ? (q.d < 5 ? 1 : 2) : q.b.lod, key = q.b.shape.row * 4 + lod; (g.get(key) ?? g.set(key, []).get(key)!).push(q.row); if (q.b.hat) { const h = q.b.shape.row * 4 + 3; (g.get(h) ?? g.set(h, []).get(h)!).push(q.row); } if (q.d < 40) { const has = (k: number) => (g.get(k) ?? g.set(k, []).get(k)!).push(q.row); if (this.uses(q.b)) has(-1); const in_ = this.has(q.b); if (in_ & 1) has(-2 - SACKS.length); if (in_ & 2) has(-3 - SACKS.length); if (in_ & 8) has(-5 - SACKS.length); if (in_ & 16) has(-6 - SACKS.length); if (in_ & 4) has(-4 - SACKS.length); if (q.b.load) has(-2 - q.b.load.kind); } } if (!g.size) continue;
      set(u, v); gl.uniform2f(u.uRes, res.w, res.h); gl.uniform1f(u.uDots, mirror > 0 ? 1 : 0); gl.uniform1f(u.uSpots, mirror > 0 ? 1 : 0); gl.uniform1f(u.uDust, min(1, max(0, this.dust))); gl.uniform1f(u.uPpm, ppm); bind(u.uRow, 8, gl.TEXTURE_2D, this.tex.row); bind(u.uHeads, 9, gl.TEXTURE_2D_ARRAY, this.tex.heads); bind(u.uFaces, 13, gl.TEXTURE_2D_ARRAY, this.tex.faces); gl.uniform4f(u.uCut, ...FACE_CUT); gl.uniform4f(u.uJaw, ...BEARD_CUT); bind(u.uHairs, 14, gl.TEXTURE_2D_ARRAY, this.tex.hairs); bind(u.uGrows, 7, gl.TEXTURE_2D_ARRAY, this.tex.grows); bind(u.uBodies, 10, gl.TEXTURE_2D_ARRAY, this.tex.skins); bind(u.uLab, 11, gl.TEXTURE_2D, this.tex.lab); bind(u.uPal, 12, gl.TEXTURE_2D, this.tex.pal); bind(u.uShade, 15, gl.TEXTURE_2D_ARRAY, this.tex.shade);
      for (const [key, rows] of g) { const s = key < 0 ? this.shapes.find(Boolean)! : this.shapes[key >> 2]!, d = key < 0 ? this.things[-1 - key] : (key & 3) === 3 ? s.hat : s.lod[key & 3]; R.set(rows); gl.bindBuffer(gl.ARRAY_BUFFER, this.rows); gl.bufferData(gl.ARRAY_BUFFER, R, gl.DYNAMIC_DRAW, 0, rows.length); gl.uniform2f(u.uWho, s.one.base, s.row); gl.uniform1f(u.uClose, key >= 0 && CLOSE.has(s.one.name) ? 1 : 0); gl.uniform1f(u.uRound, key >= 0 && (s.one.story || s.cloth) ? 1 : 0); gl.uniform3fv(u.uTint, s.one.tint ?? PLAIN); const fc = key >= 0 && (key & 3) === 0 ? s.face : null; gl.uniform1i(u.uMove, fc ? fc.n : 0); gl.uniform1i(u.uDrape, 17); this.lay(u, key >= 0 ? s.cloth : null, key & 3, rows[0]); if (fc) { bind(u.uMorph, 16, gl.TEXTURE_2D, this.shapesOf(fc)); gl.uniform1fv(u.uScale, fc.scale); gl.uniform4fv(u.uEyes, fc.eyes); } const shut = key >= 0 && (key & 3) === 2; if (shut) { gl.enable(gl.CULL_FACE); gl.cullFace(mirror > 0 ? gl.FRONT : gl.BACK); } /* from further off nobody sees the inside of a sleeve or the far side of a body */ gl.bindVertexArray(d.vao); gl.drawElementsInstanced(gl.TRIANGLES, d.n, gl.UNSIGNED_SHORT, 0, rows.length); if (shut) gl.disable(gl.CULL_FACE); if (mirror > 0) { this.count.tris += d.n / 3 * rows.length; this.count.draws++; } }
    }
  }
  /** the shadow each of them stands in: x, z, turn, strength, half width, half length. Returns how many */
  shadows(view: number, B: Float32Array) { let n = 0; for (let i = 0; i < this.n && n < 126; i++) { const q = this.shown[i]; if (q.view !== view || q.d > 60 || q.b.car) continue; const l = q.b.light, a = Math.atan2(-l[0], -l[2]), flat = hypot(l[0], l[2]) / max(0.25, abs(l[1])), far = min(0.95, 0.42 * flat); B.set([q.x, q.z, q.b.m.yaw, 0.85, 0.15, 0.13, 0, 0], n++ * 8); B.set([q.x + sin(a) * far * 0.8, q.z + cos(a) * far * 0.8, a, 0.42, 0.12, far, 0, 0], n++ * 8); } return n; }
}
