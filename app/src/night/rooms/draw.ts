// Draws the built rooms near you. The nearest ones are asked for first; until one is ready its painted window stays,
// and then the paint lifts off it as you come closer.
import type { Thing } from '../city';
import type { Baked } from './kit';
import { ROOMS } from './plan';
import { sheet, SHEET_N } from './prints';
import type { Walk } from './walk';

type U = Record<string, WebGLUniformLocation | null>;
interface Mesh { vao: WebGLVertexArrayObject; inst: WebGLBuffer; solid: number; glass: number; least: Uint32Array; lamps: Float32Array; walk: Walk | null; /** what is thrown away with it, and how many bytes that is */ own: WebGLBuffer[]; size: number }
/** a piece of a place: which mesh, where its middle stands (x across, y up, z along), and how far it slides when something is opened */
export interface Piece { key: string; x?: number; y?: number; z: number; /** half its length along the street, m */ half?: number; slide?: { by: string; x?: number; y?: number; z?: number; /** it comes round again after this many metres of `by` */ loop?: number }; /** the lamps outside slide their light over it */ lit?: boolean }
/** a light going past a window: the lamp's place at drive 0 (along, up, across), how far apart they are, its colour, and the window it shines in by: across, bottom, top, from, to */
export interface Passing { by: string; lamp: [number, number, number]; every: number; c: [number, number, number]; win: [number, number, number, number, number] }
export interface At { z: number; side: number; x: number; key: string; row: Float32Array }
export interface Seen { cam: [number, number, number]; dir: 1 | -1; lo: number; hi: number; /** which way you look on this street, and how wide: what is out of sight is left out */ look: [number, number] | null }

/** a thing smaller than this many pixels is not drawn */ const LEAST = 2.6;

export class Rooms {
  private worker: Worker | null = null; private busy = ''; private asked = new Set<string>(); private mesh = new Map<string, Mesh>(); private wait: ({ key: string } & Baked)[] = [];
  private print: WebGLTexture; private painted = 0; private size: number; private at: At[] = []; /** milliseconds each took to build */ took: Record<string, number> = {}; private t0 = 0;
  /** how near before the paint lifts, metres */ reach = 26; /** pixels to a metre, one metre away, and half the width of the picture for each metre ahead */ ppm = 900; wide = 1; tris = 0; /** bytes held on the graphics chip */ bytes = 0; /** the versions of each kind that really stand somewhere */ private kinds = new Map<string, string[]>(); private since = new Map<string, number>();
  constructor(private gl: WebGL2RenderingContext, things: Record<string, Thing[]>, small: boolean) {
    for (const name in things) for (const t of things[name]) { const n = ROOMS[name]; if (!n || !t.b[3]) continue; this.at.push({ z: t.a[0], side: t.a[1], x: t.a[2], key: `${name}.${Math.floor(Math.abs(Math.sin(t.a[0] * 7.31)) * 97) % n}`, row: new Float32Array([...t.a, ...t.b, ...t.c]) }); }
    this.at.sort((a, b) => a.z - b.z); for (const a of this.at) { const n = a.key.slice(0, a.key.indexOf('.')), l = this.kinds.get(n) ?? []; if (!l.includes(a.key)) l.push(a.key); this.kinds.set(n, l); } this.size = small ? 256 : 512; // standing in a shop you read its labels, so only a phone with little memory gets the small prints
    const s = this.size; this.print = gl.createTexture()!; gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.print); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(s) - 1, gl.RGBA8, s, s, SHEET_N);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameteri(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, small ? 2 : 6); gl.activeTexture(gl.TEXTURE0);
    try { this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); this.worker.onmessage = (e: MessageEvent<{ key: string } & Baked>) => { this.took[e.data.key] = Math.round(performance.now() - this.t0); this.wait.push(e.data); this.busy = ''; }; this.worker.onerror = () => { this.worker = null; }; } catch { this.worker = null; }
  }
  /** is anything built for this one yet? */ has(name: string) { return this.painted >= SHEET_N && this.kinds.has(name) && this.kinds.get(name)!.every((k) => this.mesh.has(k)); }
  /** how near this one lifts its paint. It opens outwards from you over a second or so, so nothing ever swaps in one frame */
  open(name: string) { if (!this.has(name)) return 0; const now = performance.now(), t = this.since.get(name); if (t === undefined) { this.since.set(name, now); return 0; } const q = Math.min(1, (now - t) / 1600); return this.reach * (0.1 + 0.9 * q * q * (3 - 2 * q)); }
  /** a little of the work each frame: one sheet painted, or one room handed to the graphics chip, or the next one asked for */
  step(s: Seen, /** only these: you are somewhere else than the city */ only?: string[]) {
    const gl = this.gl; if (this.painted < SHEET_N) { const n = this.painted++; gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.print); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, n, this.size, this.size, 1, gl.RGBA, gl.UNSIGNED_BYTE, sheet(n, this.size)); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (this.painted === SHEET_N) gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.activeTexture(gl.TEXTURE0); }
    else if (this.wait.length) this.take(this.wait.shift()!);
    if (only) { const k = only.find((q) => !this.asked.has(q)); if (k && this.worker && !this.busy) { this.busy = k; this.asked.add(k); this.t0 = performance.now(); this.worker.postMessage(k); } }
    else if (this.worker && !this.busy) { let best: At | null = null, d0 = 1e9; for (const a of this.at) { if (this.asked.has(a.key)) continue; const name = a.key.slice(0, a.key.indexOf('.')), pair = this.kinds.get(name)!.some((k) => this.asked.has(k)), d = Math.abs((a.z - s.cam[2]) * s.dir - 20) * (pair ? 0.2 : 1); /* a kind of shop is only shown once all of its rooms are built, so its others come next */ if (d < d0) { d0 = d; best = a; } } if (best) { this.busy = best.key; this.asked.add(best.key); this.t0 = performance.now(); this.worker.postMessage(best.key); } }
  }
  /** the shops along a street that you can walk into from here, nearest first */
  doors(z: number, reach: number, lo: number, hi: number): At[] { const out: At[] = []; let a = 0, b = this.at.length; while (a < b) { const q = (a + b) >> 1; if (this.at[q].z < z - reach) a = q + 1; else b = q; } for (; a < this.at.length && this.at[a].z < z + reach; a++) { const t = this.at[a]; if (t.z > lo && t.z < hi && this.mesh.get(t.key)?.walk && this.open(t.key.slice(0, t.key.indexOf('.'))) > this.reach * 0.98) out.push(t); } return out.sort((p, q) => Math.abs(p.z - z) - Math.abs(q.z - z)); }
  walk(t: At) { return this.mesh.get(t.key)?.walk ?? null; }
  private take(b: { key: string } & Baked) {
    const gl = this.gl, vao = gl.createVertexArray()!, own: WebGLBuffer[] = [], buf = (t: number, d: ArrayBuffer | Uint32Array) => { const q = gl.createBuffer()!; own.push(q); gl.bindBuffer(t, q); gl.bufferData(t, d as ArrayBuffer, gl.STATIC_DRAW); return q; }; gl.bindVertexArray(vao); buf(gl.ARRAY_BUFFER, b.v); for (const l of [0, 1, 2, 3, 7]) gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, 24, 0); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, 8); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 12); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 16); gl.vertexAttribPointer(7, 2, gl.SHORT, false, 24, 20); buf(gl.ELEMENT_ARRAY_BUFFER, b.i);
    const inst = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, 48, gl.DYNAMIC_DRAW); for (const [l, o] of [[4, 0], [5, 16], [6, 32]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, o); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null); this.bytes += b.v.byteLength + b.i.byteLength; this.mesh.set(b.key, { vao, inst, solid: b.solid, glass: b.glass, least: b.least, lamps: b.lamps, walk: b.walk, own, size: b.v.byteLength + b.i.byteLength });
  }
  /** are all of these on the graphics chip, and the sheets painted? */ ready(keys: string[]) { return this.painted >= SHEET_N && keys.every((k) => this.mesh.has(k)); }
  /** the painted sheets, once they are all there */ get sheets() { return this.painted >= SHEET_N ? this.print : null; }
  /** a place you have left: its pieces are thrown away, and built again if you come back */
  drop(keys: string[]) { const gl = this.gl; for (const k of keys) { const m = this.mesh.get(k); if (!m) continue; this.mesh.delete(k); this.asked.delete(k); gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.inst); for (const b of m.own) gl.deleteBuffer(b); this.bytes -= m.size; } }
  private row = new Float32Array([0, -1, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0]);
  /** a place that is not in the city, piece by piece. mirror -1: as the wet ground shows it */
  place(pieces: Piece[], base: number, move: Record<string, number>, s: Seen, u: U, mirror: number, glass: boolean, pass?: Passing) {
    if (this.painted < SHEET_N) return 0; const gl = this.gl, row = this.row; let draws = 0; if (!glass && mirror > 0) this.tris = 0; gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.print); gl.uniform1i(u.uPrint, 9); gl.activeTexture(gl.TEXTURE0); gl.uniform1f(u.uGlass, glass ? 1 : 0); gl.uniform1f(u.uReach, 1e3); if (glass) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); }
    const list = pieces.map((p) => { const l = p.slide?.loop, m = p.slide ? move[p.slide.by] ?? 0 : 0, w = l ? m % l : m, z = base + p.z + (p.slide?.z ?? 0) * w, h = p.half ?? 7.2, off = z - s.cam[2]; return { p, w, z, h, off, d: Math.max(0.5, Math.abs(off) - h) }; }).filter((q) => !s.look || Math.abs(s.look[1]) < 0.5 || q.off * Math.sign(s.look[1]) > -q.h - 1).sort((a, b) => a.d - b.d);
    for (const { p, w, z, d } of list) { const q = this.mesh.get(p.key); if (!q || (glass && !q.glass)) continue; row[0] = z; row[2] = -((p.x ?? 0) + (p.slide?.x ?? 0) * w); row[8] = (p.y ?? 0) + (p.slide?.y ?? 0) * w; gl.uniform4fv(u.uLamp, q.lamps, 0, 32); gl.uniform4fv(u.uPanel, q.lamps, 32, 24); if (pass && p.lit) { const E = pass.every, at = pass.lamp[0] - (move[pass.by] ?? 0); gl.uniform4f(u.uPass, (((at + E / 2) % E) + E) % E - E / 2, pass.lamp[1], pass.lamp[2], 1); gl.uniform3f(u.uPassC, ...pass.c); gl.uniform1fv(u.uWin, pass.win); } else gl.uniform4f(u.uPass, 0, 0, 0, 0); gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.inst); gl.bufferData(gl.ARRAY_BUFFER, row, gl.DYNAMIC_DRAW);
      const small = (mirror < 0 ? 5 : 1) * LEAST, count = glass ? q.glass : q.least[Math.min(40, Math.floor((small * d * 100) / this.ppm))]; gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, glass ? q.solid * 4 : 0, 1); draws++; this.tris += count / 3; }
    if (glass) { gl.depthMask(true); gl.disable(gl.BLEND); } return draws;
  }
  /** the ones to draw on this street */
  private near(s: Seen) { const m = new Map<string, At[]>(), f = this.reach; let a = 0, b = this.at.length; while (a < b) { const q = (a + b) >> 1; if (this.at[q].z < s.cam[2] - f) a = q + 1; else b = q; } for (; a < this.at.length && this.at[a].z < s.cam[2] + f; a++) { const t = this.at[a]; if (t.z < s.lo - 4 || t.z > s.hi + 4 || (!s.look && (t.z - s.cam[2]) * s.dir < -9) || !this.open(t.key.slice(0, t.key.indexOf('.'))) || Math.hypot(t.z - s.cam[2], t.side * t.x - s.cam[0]) > f + 2 || !this.sees(s, t)) continue; const l = m.get(t.key); if (l) l.push(t); else m.set(t.key, [t]); } return m; }
  /** is any of it on the screen? A room is a ball, a little back from the pavement */
  private sees(s: Seen, t: At) { if (!s.look) return true; const n = t.key[0], back = n === 'h' ? 3.2 : n === 't' ? 4 : 0, r = n === 'h' ? 4.6 : n === 't' ? 9.6 : 2.7, dx = t.side * (t.x + back) - s.cam[0], dz = t.z - s.cam[2], f = dx * s.look[0] + dz * s.look[1], a = Math.abs(dx * s.look[1] - dz * s.look[0]), h = Math.hypot(1, this.wide); return f > -r && a - f * this.wide < r * h; }
  draw(views: Seen[], use: () => U, common: (u: U, i: number) => void, glass: boolean) {
    if (this.painted < SHEET_N) return 0; const gl = this.gl; let u: U | null = null, draws = 0; if (!glass) this.tris = 0;
    views.forEach((v, i) => { const m = this.near(v); if (!m.size) return; if (!u) { u = use(); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.print); gl.uniform1i(u.uPrint, 9); gl.activeTexture(gl.TEXTURE0); gl.uniform1f(u.uGlass, glass ? 1 : 0); gl.uniform1f(u.uFog, 0.000032); gl.uniform1f(u.uWet, 1); gl.uniform4f(u.uPass, 0, 0, 0, 0); if (glass) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); } } common(u, i);
      for (const [k, list] of m) { const q = this.mesh.get(k)!; if (glass && !q.glass) continue; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.inst); gl.uniform4fv(u.uLamp, q.lamps, 0, 32); gl.uniform4fv(u.uPanel, q.lamps, 32, 24); gl.uniform1f(u!.uReach, this.open(k.slice(0, k.indexOf('.')))); for (const t of list) { /* things too small to be seen from here are at the end of the list, and are left out */ const d = Math.max(0.5, Math.hypot(t.z - v.cam[2], t.side * t.x - v.cam[0]) - (k[0] === 't' ? 7.5 : 2.2)), count = glass ? q.glass : q.least[Math.min(40, Math.floor((LEAST * d * 100) / this.ppm))]; gl.bufferData(gl.ARRAY_BUFFER, t.row, gl.DYNAMIC_DRAW); gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_INT, glass ? q.solid * 4 : 0, 1); draws++; this.tris += count / 3; } } });
    if (u && glass) { gl.depthMask(true); gl.disable(gl.BLEND); } return draws;
  }
  /** the rooms of one kind that are built, open and this near, on this street */
  spots(name: string, s: Seen, reach: number): At[] { return this.painted < SHEET_N || this.open(name) < this.reach * 0.98 ? [] : this.at.filter((t) => t.key.startsWith(`${name}.`) && t.z > s.lo - 2 && t.z < s.hi + 2 && Math.hypot(t.z - s.cam[2], t.side * (t.x + 2.5) - s.cam[0]) < reach && this.sees(s, t)); }
  stop() { this.worker?.terminate(); this.worker = null; }
}
