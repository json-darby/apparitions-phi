// The film set for figure.ts: draws a take frame by frame, as dots or as plain light, for looking at and for making the clips.
// Opened by pipeline/nok_dots/film.mjs in a test browser; nothing in the app loads it.
import { Engine, type FrameCtx } from '../gl/engine';
import { drawCloud, FINE, finePt } from '../gl/draw';
import { dotPx } from '../gl/engine';
import { Figure } from './figure';
import { Take, type TakeName } from './takes';

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export class Set_ {
  eng: Engine; gl: WebGL2RenderingContext; fig: Figure; take!: Take; w = 1080; h = 1920; rows = 576; fb: WebGLFramebuffer; private half?: WebGLFramebuffer; colour: [number, number, number] = [1, 176 / 255, 58 / 255];
  constructor() { this.eng = new Engine(); this.gl = this.eng.gl as unknown as WebGL2RenderingContext; this.fig = new Figure(this.gl); this.fb = this.gl.createFramebuffer()!; }
  async load(from: string) { const pics = await Promise.all(['neutral', 'turn', 'rthree', 'rside', 'smile', 'closed', 'flow', '01', '12', '23'].map(async (n) => createImageBitmap(await (await fetch(`${from}/${n < 'a' ? 'm' : 'l'}-${n}.png`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))); this.fig.load(await (await fetch(`${from}/nok.fig`)).arrayBuffer(), pics); }
  start(name: TakeName, w = 1080, h = 1920, rows = 576) { this.w = w; this.h = h; this.rows = rows; this.take = new Take(this.fig, name); const gl = this.gl, t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w * 2, h * 2); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const q = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, q); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); this.half ??= gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.half); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, q, 0); }
  /** the source alone, without dots */
  grey() { const { gl, w, h } = this, k = this.take, tex = this.fig.draw(k.P, k.eye, w, h, w * 2, h * 2, k.m.rig); const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); const o = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); const q = new Uint8Array(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (h - 1 - y) * w + x, j = (y * w + x) * 3, v = o[i * 4] * o[i * 4 + 3] / 255; q[j] = q[j + 1] = q[j + 2] = v; } return q; }
  /** one frame of dots, rgb rows from the top */
  dots(gat: number, dis: number, foot = 0) {
    const { gl, w, h, eng } = this, ny = this.rows, nx = Math.round(ny * w / h) * 2, k = this.take, tex = this.fig.draw(k.P, k.eye, nx, ny, nx * 3, ny * 4, k.m.rig, w / h, foot);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, w * 2, h * 2); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const touch = new Float32Array(12); touch[3] = touch[7] = touch[11] = 1;
    drawCloud({ gl, eng, touch } as unknown as FrameCtx, { ...FINE, a: tex, nx, ny, aspect: w / h, fit: [h / w / 0.908, 1 / 0.908].map((v) => v) as [number, number], pt: finePt(dotPx(ny, 1 / 0.908, h * 2)), colour: this.colour, t: k.t, depth: [0.5, 0], gat, near: 0.45, dis, lo: 0.25, slope: [1e6, 2e6], floor: 0.1, tear: 0, foot: 0 }); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.half!); gl.blitFramebuffer(0, 0, w * 2, h * 2, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, this.half!);
    const o = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const q = new Uint8Array(w * h * 3); for (let y = 0; y < h; y++) { let i = (h - 1 - y) * w * 4, j = y * w * 3; for (let x = 0; x < w; x++, i += 4, j += 3) { q[j] = Math.min(255, o[i] + 5); q[j + 1] = Math.min(255, o[i + 1] + 5); q[j + 2] = Math.min(255, o[i + 2] + 5); } } return q;
  }
}
export { smooth };
