// The ride's renderer: a wet-road mirror pass, the scene, then glow, speed blur and colour. No library.
import { ADS, buildCity, SIGN_ROWS, STRIP, TALL, WIDE, TALL2, type City, type Mesh, type Sign } from './city';
import { BIKE_FS, BIKE_VS } from '../ride/bike';
import { Folk, RIDDEN, type One } from './people/folk';
import { Rooms } from './rooms/draw';
import { DRINK_FS, DRINK_VS, pour } from './drinks';
import { GEM_FS, GEM_VS, lotus, type Gem } from './gem';
import { WHOLE } from './rooms/plan';
import { ROOM_FS, ROOM_VS } from './rooms/glsl';
import { middle } from './middle';
import { light, type Place } from './rooms/places';
import * as S from './shaders';
import { KIND, OPEN, PATH_N, SEA, TUBE, World, type Street } from './world';

/** a vehicle on a street as it was built: x across, z in road space, yaw from the way the street runs */
export interface Car { on: Street; model: string; x: number; y: number; z: number; yaw: number; roll: number; a: number[]; b: number[]; burst: number; brake: number; seed: number; blink?: number; /** metres rolled, and how fast: the wheels turn by it */ odo?: number; v?: number }
/** words hanging in the air (`say`), or marking a place (`goal`) */
export interface Word { tex: 'say' | 'goal'; on: Street; z: number; x: number; y: number; in: number; out: number; tone: number; size: number; face: 1 | -1 }
/** a signal lamp to light: 0 green, 1 amber, 2 red */
export interface Signal { on: Street; end: 0 | 1; lamp: 0 | 1 | 2 }
export interface Frame {
  time: number; dt: number;
  /** where the eye is in the world, and which way it looks; `up` is its height over the road */
  cam: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; up: number };
  /** the street under you and where on it */
  on: Street; s: number; x: number;
  fov: number; /** the bike: world place and heading */ bike: { x: number; z: number; yaw: number; s: number; off: number }; speed: number; rush: number; cars: Car[]; trains: { on: Street; z: number }[];
  signals: Signal[]; words: Word[]; board?: { on: Street; end: 0 | 1 }; haze: [number, number, number];
  cockpit: { on: boolean; eye: [number, number]; turn: number; roll: number; bob: number; kmh: number; gas: number; brake: number; /** how far the head is turned away from the bars */ look?: number; dive?: number };
  /** somewhere of its own instead of the city: a walking street, a club, a room (rooms/places.ts) */ place?: Place;
  hit: number; fade: number; rain: number; /** the lotuses at the doors you can go in by */ gems?: Gem[]; /** 0..1: you are bent over something small, and what is behind it goes soft */ close?: number; /** 0..1: you are face to face with somebody, and their shade is smooth instead of dots */ soft?: number;
}
/** one street as seen from here */
const SOFT_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uT; uniform float uK; void main(){ o=vec4(texture(uT,vQ).rgb*mix(1.,.55,uK),uK); }`;
interface View { /** which way the camera looks, on the street you are on: what is behind it is never drawn */ look: [number, number] | null; st: Street; cam: [number, number, number]; bike: [number, number, number]; head: [number, number]; dir: 1 | -1; lo: number; hi: number; pz: number; path: Float32Array; aux: Float32Array; near: number; by: Record<string, Car[]>; g0: number; g1: number }
type P = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
export interface Target { fb: WebGLFramebuffer; t: WebGLTexture; w: number; h: number }
interface Drawn { vao: WebGLVertexArrayObject; count: number; type: number; inst?: WebGLBuffer; z?: Float32Array; near?: number; stand?: number }

/** the others out at this hour are not quite there */
/** where the wheels are on each vehicle there is: radius, front axle, back axle, and how far out the painted ones are */
const WHEEL: Record<string, number[]> = { car: [0.33, 1.36, -1.36, 0.6], van: [0.35, 1.55, -1.5, 0.64], songthaew: [0.34, 1.5, -1.45, 0.58], tuktuk: [0.24, 1.2, -0.98, 0.5], scooter: [0.272, 0.655, -0.615, 9], bus: [0.48, 3.3, -3.1, 0.9] }, NONE = [0, 0, 0, 0];
const BIKE = new Set(['rider', 'couple', 'courier']);
const THAI = '"Noto Sans Thai Looped", "Noto Sans Thai", sans-serif';

/** lights on each vehicle: x, y, z, red (tail) or white (head) */
/** half width and half length of the shadow under each */
const SIZE: Record<string, [number, number]> = { rider: [0.36, 1.02], couple: [0.38, 1.06], courier: [0.38, 1.06], scooter: [0.34, 1.02], car: [0.98, 2.35], van: [1.02, 2.6], songthaew: [1.0, 2.6], tuktuk: [0.78, 1.6], bus: [1.32, 5.6] };
const LAMPS: Record<string, [number, number, number, 'r' | 'w' | 'p'][]> = {
  car: [[0.66, 0.72, -2.2, 'r'], [-0.66, 0.72, -2.2, 'r'], [0.62, 0.64, 2.2, 'w'], [-0.62, 0.64, 2.2, 'w']],
  van: [[0.86, 0.98, -2.45, 'r'], [-0.86, 0.98, -2.45, 'r'], [0.7, 0.78, 2.45, 'w'], [-0.7, 0.78, 2.45, 'w']],
  songthaew: [[0.78, 0.7, -2.45, 'r'], [-0.78, 0.7, -2.45, 'r'], [0.64, 0.72, 2.5, 'w'], [-0.64, 0.72, 2.5, 'w'], [0, 1.9, -1.4, 'p']],
  tuktuk: [[0.54, 0.7, -1.44, 'r'], [-0.54, 0.7, -1.44, 'r'], [0.26, 0.84, 1.34, 'w'], [-0.26, 0.84, 1.34, 'w']],
  bus: [[1, 1.1, -5.5, 'r'], [-1, 1.1, -5.5, 'r'], [0.95, 0.88, 5.5, 'w'], [-0.95, 0.88, 5.5, 'w']],
  rider: [[0, 0.8, -1, 'r'], [0, 1.02, 0.5, 'w']], couple: [[0, 0.8, -1, 'r'], [0, 1.02, 0.5, 'w']], courier: [[0, 0.8, -1, 'r'], [0, 1.02, 0.5, 'w']], hero: [[0, 0.66, -0.9, 'r']],
};

export async function loadArt(base: string) {
  const img = (u: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = base + u; });
  const [bin, folk] = await Promise.all([fetch(`${base}packs/ride/models.bin`).then((r) => r.arrayBuffer()), fetch(`${base}packs/people/index.json`).then((r) => r.json() as Promise<One[]>)]);
  await Promise.all([document.fonts.load(`600 80px ${THAI}`, 'ก'), document.fonts.load(`700 80px ${THAI}`, 'ก')]).catch(() => {});
  const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
  // signs, in colour: lightboxes with printed letters, and neon on black
  const [sc, s] = canvas(2048, SIGN_ROWS * 128); s.fillStyle = '#000'; s.fillRect(0, 0, 2048, SIGN_ROWS * 128); s.textAlign = 'center'; s.textBaseline = 'middle';
  const paint = (g: Sign, x: number, y: number, w: number, h: number, printing = 0) => {
    const wide = w > h, cx = x + w / 2; s.save(); s.beginPath(); s.rect(x, y, w, h); s.clip(); const gr = s.createLinearGradient(x, y, wide ? x + w : x, wide ? y : y + h); g.bg.forEach((c, k) => gr.addColorStop(g.bg.length < 2 ? 0 : k / (g.bg.length - 1), c)); s.fillStyle = gr; s.fillRect(x, y, w, h);
    if (g.k === 'store') { const b = wide ? h * 0.17 : w * 0.11; ['#0d8a90', '#f0a01e', '#0d8a90'].forEach((c, k) => { s.fillStyle = c; if (wide) s.fillRect(x, y + h - b * (1.25 - k * 0.4), w, b * 0.4); else s.fillRect(x + w - b * (1.7 - k * 0.55), y, b * 0.5, h); }); }
    let left = 0; if (g.k === 'cross') { const q = wide ? h * 0.56 : w * 0.5, X = wide ? x + h * 0.62 : cx, Y = wide ? y + h / 2 : y + h * 0.2; s.fillStyle = '#0c9a50'; s.fillRect(X - q / 2, Y - q / 6, q, q / 3); s.fillRect(X - q / 6, Y - q / 2, q / 3, q); left = wide ? h * 1.05 : 0; }
    const text = (t: string, X: number, Y: number, px: number, max: number, c: string, weight = 700) => { s.font = `${weight} ${px}px ${THAI}`; const m = s.measureText(t).width; if (m > max) { px *= max / m; s.font = `${weight} ${px}px ${THAI}`; } if (g.k !== 'neon') { s.fillStyle = c; s.fillText(t, X, Y); return; }
      s.fillStyle = c; s.shadowColor = c; for (const b of px > 40 ? [px * 0.42, px * 0.14] : [px * 0.12]) { s.shadowBlur = b; s.fillText(t, X, Y); } s.shadowBlur = 0; s.globalAlpha = 0.42; s.fillStyle = '#fff'; s.fillText(t, X, Y); s.globalAlpha = 1; }; // one solid stroke, hot in the middle: a learner has to be able to read it
    if (wide) { const X = cx + left / 2, W = w - left - w * 0.1; const st = g.k === 'store', low = [g.n?.[printing], g.e].filter(Boolean).join('  ·  '); text(g.t[0], X, y + h * (st ? 0.29 : low ? 0.38 : 0.52), h * (st ? 0.42 : 0.52), W, g.fg); if (low) text(low, X, y + h * (st ? 0.615 : 0.805), h * (st ? 0.19 : 0.2), W, g.ef ?? g.fg, 700); /* room between them for the vowels that hang under a Thai line */ if (g.k === 'neon') { s.strokeStyle = g.ef ?? g.fg; s.shadowColor = g.ef ?? g.fg; s.shadowBlur = 14; s.lineWidth = 3.5; s.beginPath(); s.roundRect(x + 9, y + 8, w - 18, h - 16, 22); s.stroke(); } }
    else { const top = g.k === 'cross' ? h * 0.36 : h * 0.06, n = g.t.length, step = Math.min((h * 0.94 - top) / n, w * 0.98), y1 = y + top + (h * 0.94 - top - step * n) / 2; g.t.forEach((t, k) => text(t, cx - (g.k === 'store' ? w * 0.09 : 0), y1 + step * (k + 0.55), step * 0.72, w * (g.k === 'store' ? 0.66 : 0.82), g.fg)); if (g.k === 'neon') { s.strokeStyle = g.fg; s.shadowColor = g.fg; s.shadowBlur = 12; s.lineWidth = 3; s.beginPath(); s.roundRect(x + 7, y + 7, w - 14, h - 14, 16); s.stroke(); } }
    s.restore();
  };
  for (const p of [0, 1]) { WIDE.forEach((g, k) => paint(g, (k % 4) * 512, (Math.floor(k / 4) + p * 8) * 128, 512, 128, p)); TALL.forEach((g, k) => paint((p && TALL2[k]) || g, k * 128, 2048 + p * 512, 128, 512)); }
  const [fc, f] = canvas(2048, 512); f.textAlign = 'center'; f.textBaseline = 'middle';
  await Promise.all(ADS.map(async (d, k) => { const face = await img(`packs/${d.who}/smile.webp`).catch(() => null), x = k * 512; f.save(); f.beginPath(); f.rect(x, 0, 512, 512); f.clip();
    const g = f.createLinearGradient(x, 0, x + 180, 512); g.addColorStop(0, d.top); g.addColorStop(1, d.low); f.fillStyle = g; f.fillRect(x, 0, 512, 512);
    if (face) { f.globalCompositeOperation = 'screen'; f.drawImage(face, x + 56, -14, 400, 400); f.globalCompositeOperation = 'source-over'; }
    f.fillStyle = d.band; f.fillRect(x, 326, 512, 186); f.fillStyle = d.ink; const say = (t: string, y: number, px: number, w: number) => { f.font = `${w} ${px}px ${THAI}`; const m = f.measureText(t).width; if (m > 470) f.font = `${w} ${(px * 470) / m}px ${THAI}`; f.fillText(t, x + 256, y); };
    say(d.th, 398, 112, 800); say(`${d.roman}  ·  ${d.en}`, 484, 34, 700); f.restore(); }));
  return { bin, signs: sc, folk, base: `${base}packs/people/`, faces: fc };
}
export type Art = Awaited<ReturnType<typeof loadArt>>;

/** the lens that looks back: 1/tan of half of what it sees, across and up. 104 degrees by 48 */ const REAR = [0.782, 2.234] as const;
export class RideGL {
  gl: WebGL2RenderingContext; city: City;
  private pr: Record<string, P> = {}; private static_: Record<string, Drawn> = {}; private models: Record<string, Drawn> = {};
  private quad!: WebGLVertexArrayObject; private road!: Drawn; private wire!: Drawn; private shade!: Drawn; private glow!: Drawn; private rain!: Drawn; private far!: Drawn; private shore!: Drawn; private prang!: Drawn;
  private glowBuf = new Float32Array(8 * 4096); private carBuf = new Float32Array(16 * 64); private carGl!: WebGLBuffer; private glowGl!: WebGLBuffer; private wireZ!: Float32Array; private lightZ!: Float32Array;
  private tex: Record<string, WebGLTexture> = {}; private scene: Target[] = []; private refl!: Target; private depth: WebGLRenderbuffer[] = []; private bloom: Target[] = []; private flip = 0;
  private spare: { path: Float32Array; aux: Float32Array }[] = []; private float: number; private hdr = true; private ms: { fb: WebGLFramebuffer; c: WebGLRenderbuffer } | null = null; /** the same for the picture upside down: without smooth edges a thin strip of neon creeps from dot to dot as you walk, and the wet ground shows that large */ private msWet: { fb: WebGLFramebuffer; c: WebGLRenderbuffer; d: WebGLRenderbuffer } | null = null; samples = 4;
  private parked!: Car[]; folk: Folk; rooms: Rooms; private gone = false; private feet = new Float32Array(8 * 130); private cuts = new Map<Street, { a: number[]; b: number[]; ways: [number, number] }>();
  w = 0; h = 0; scale = 1; far_ = 340; ink = 1; detail = 100; pitch = 5; stats = { draws: 0, tris: 0 };

  constructor(readonly canvas: HTMLCanvasElement, art: Art, readonly world: World) {
    this.city = buildCity(world); const on = (z: number) => world.streets.find((q) => q.dir > 0 && z >= q.z0 - 30 && z <= q.z0 + q.L + 30)!;
    this.parked = this.city.parked.map((q) => { const t = q.tone, a = t < 0.3 ? [0.85, 0.06, 0.07] : t < 0.55 ? [0.1, 0.26, 0.6] : t < 0.85 ? [0.72, 0.73, 0.75] : [0.12, 0.12, 0.13]; return { on: on(q.z), model: 'scooter', x: q.x, y: 0.16, z: q.z, yaw: q.yaw, roll: 0.12, a, b: a, burst: 0, brake: -0.5, seed: t }; });
    for (const st of world.streets) if (st.dir > 0) { const [a, b] = world.cuts(st), f = (q: Street) => world.ways(q).reduce((n, w) => n + (w === 'left' ? 1 : w === 'straight' ? 2 : 4), 0); this.cuts.set(st, { a: [a.road, a.left, a.right, st.from.cross], b: [b.road, b.left, b.right, st.to.cross], ways: [f(st.rev), f(st)] }); }
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('webgl2');
    this.gl = gl; this.float = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.getExtension('EXT_color_buffer_half_float') ? gl.RGBA16F : gl.RGBA8; this.hdr = this.float !== gl.RGBA8; gl.getExtension('OES_texture_float_linear');
    const mk = (n: string, v: string, f: string) => (this.pr[n] = this.program(v, f, n));
    mk('city', S.CITY_VS, S.CITY_FS); mk('road', S.ROAD_VS, S.ROAD_FS); mk('car', S.CAR_VS, S.CAR_FS); mk('shade', S.SHADE_VS, S.SHADE_FS); mk('dust', S.DUST_VS, S.DUST_FS); mk('bike', BIKE_VS, BIKE_FS); mk('wire', S.WIRE_VS, S.WIRE_FS); mk('glow', S.GLOW_VS, S.GLOW_FS); mk('rain', S.RAIN_VS, S.RAIN_FS); mk('shore', S.SHORE_VS, S.SHORE_FS);
    mk('sky', S.SKY_VS, S.SKY_FS); mk('far', S.FAR_VS, S.FAR_FS); mk('gold', S.FAR_VS, S.GOLD_FS); mk('down', S.QUAD_VS, S.DOWN_FS); mk('up', S.QUAD_VS, S.UP_FS); mk('last', S.QUAD_VS, S.LAST_FS); mk('room', ROOM_VS, ROOM_FS); mk('gem', GEM_VS, GEM_FS); mk('drink', DRINK_VS, DRINK_FS); mk('soft', S.QUAD_VS, SOFT_FS); { const d = lotus(), vao = gl.createVertexArray()!, b = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); for (const [l, n, o] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 28, o); } gl.bindVertexArray(null); this.bud = { vao, n: d.length / 7 }; }
    this.folk = new Folk(gl, world, this.city, art.folk, art.base, (v, f, n) => this.program(v, f, n)); void this.folk.load(() => !this.gone).catch(() => { /* no people tonight: the ride still works */ });
    this.build(art); this.rooms = new Rooms(gl, this.city.things, (navigator as { deviceMemory?: number }).deviceMemory! <= 4);
  }
  program(v: string, f: string, name: string): P {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [t, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${name} ${gl.isContextLost() ? "context lost" : ""}: ${gl.getShaderInfoLog(s)}`); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name} link ${gl.isContextLost() ? "context lost" : ""}: ${gl.getProgramInfoLog(p)}`);
    const u: P['u'] = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i)!.name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  private buf(data: ArrayBufferView | number, target: number = this.gl.ARRAY_BUFFER, use: number = this.gl.STATIC_DRAW) { const gl = this.gl, b = gl.createBuffer()!; gl.bindBuffer(target, b); if (typeof data === 'number') gl.bufferData(target, data, use); else gl.bufferData(target, data, use); return b; }
  private texture(src: TexImageSource | { w: number; h: number; data: Uint8Array }, mip = true) {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if ('data' in src && src.data instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, (src as { w: number }).w, (src as { h: number }).h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src.data); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src as TexImageSource);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (mip && an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  }
  private cityVao(m: Mesh) {
    const gl = this.gl, vao = gl.createVertexArray()!; gl.bindVertexArray(vao); this.buf(new Float32Array(m.v)); const st = 14 * 4;
    ([[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 4, 10]] as const).forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, o * 4); });
    this.buf(new Uint32Array(m.i), gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return vao;
  }
  private build(art: Art) {
    const gl = this.gl, c = this.city;
    for (const k in c.things) {
      const base = c.things[k], data = new Float32Array(base.flatMap((t) => [...t.a, ...t.b, ...t.c])), z = new Float32Array(base.map((t) => t.a[0])), inst = this.buf(data);
      this.static_[k] = { vao: this.cityVao(c.meshes[k]), count: c.meshes[k].i.length, type: gl.UNSIGNED_INT, inst, z }; for (const e of ['far', 'near']) { const m = c.meshes[k + e]; if (m) this.static_[k + e] = { vao: this.cityVao(m), count: m.i.length, type: gl.UNSIGNED_INT, inst, z }; }
    }
    const train = { vao: this.cityVao(c.meshes.train), count: c.meshes.train.i.length, type: gl.UNSIGNED_INT, inst: this.buf(12 * 4 * 8, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), z: new Float32Array(8) }; this.static_.train = train;
    { const m = new (c.meshes.lamp.constructor as new () => Mesh)(); { const b = new (c.meshes.lamp.constructor as new () => Mesh)(); b.quad([0, 0, 0.5], [0, 0, -0.5], [0, 1, -0.5], [0, 1, 0.5], 24, 0); b.quad([0.05, 0, 0.5], [0.05, 0, -0.5], [0.05, 1, -0.5], [0.05, 1, 0.5], 6, 0); this.static_.board = { vao: this.cityVao(b), count: 12, type: gl.UNSIGNED_INT, inst: this.buf(48, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), z: new Float32Array(1) }; } m.quad([0, 0, 0.5], [0, 0, -0.5], [0, 0.375, -0.5], [0, 0.375, 0.5], 23, 0); this.static_.word = { vao: this.cityVao(m), count: 6, type: gl.UNSIGNED_INT, inst: this.buf(48, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), z: new Float32Array(1) }; this.say('', '', ''); this.say('', '', '', 'goal'); this.board([]); }
    // vehicles
    const dv = new DataView(art.bin), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(art.bin, 4, n))) as { meshes: { name: string; lod: number; verts: number; v: number; i: number; count: number; stand?: number }[] }, at = 4 + n;
    const vb = this.buf(new Uint8Array(art.bin, at)), ib = this.buf(new Uint8Array(art.bin, at), gl.ELEMENT_ARRAY_BUFFER); this.carGl = this.buf(this.carBuf.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
    for (const m of head.meshes) { const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      [0, 1, 2, 3].forEach((l) => gl.enableVertexAttribArray(l)); gl.vertexAttribPointer(0, 4, gl.SHORT, true, 20, m.v); /* four at a time, though the last is spare: Windows has no form for three bytes, and the browser then repacked every vehicle for every draw (26 ms a frame) */ gl.vertexAttribPointer(1, 4, gl.BYTE, true, 20, m.v + 8); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, m.v + 12); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 20, m.v + 16);
      this.models[m.name + m.lod] = { vao, count: m.count, type: gl.UNSIGNED_SHORT, near: m.i, stand: m.stand ?? 0 }; }
    // road strip: finer near you
    { const xs = [-2, -1.0001, -1, -0.5, 0, 0.5, 1, 1.0001, 2], v: number[] = [], ix: number[] = []; let z = 0, rows = 0; while (z < 400) { for (const x of xs) v.push(x, z); z += z < 60 ? 1.5 : z < 160 ? 3 : 5; rows++; } const w = xs.length; for (let r = 0; r < rows - 1; r++) for (let k = 0; k < w - 1; k++) { const a = r * w + k; ix.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
      const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); this.buf(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.buf(new Uint32Array(ix), gl.ELEMENT_ARRAY_BUFFER); this.road = { vao, count: ix.length, type: gl.UNSIGNED_INT }; }
    { const v: number[] = []; for (let k = 0; k <= 14; k++) v.push(k / 14, -1, k / 14, 1); const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); this.buf(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); const inst = this.buf(new Float32Array(c.wires.flatMap((q) => [...q.a, ...q.b, ...q.c]))); this.wireZ = new Float32Array(c.wires.map((q) => q.a[2])); this.lightZ = new Float32Array(c.lights.map((q) => q.z)); this.wire = { vao, count: 30, type: 0, inst }; }
    { const xs = [0, 2, 4, 7, 10, 13, 15, 17, 20, 26, 36, 60, 110, 220, 460], N = 60, v: number[] = [], ix: number[] = []; for (let r = 0; r <= N; r++) for (const x of xs) v.push(x, r / N); const w = xs.length; for (let r = 0; r < N; r++) for (let k = 0; k < w - 1; k++) { const a = r * w + k; ix.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
      const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); this.buf(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.buf(new Uint32Array(ix), gl.ELEMENT_ARRAY_BUFFER); this.shore = { vao, count: ix.length, type: gl.UNSIGNED_INT }; }
    const sq = () => { const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); this.buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return vao; };
    this.quad = sq(); this.glowGl = this.buf(this.glowBuf.byteLength, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); this.glow = { vao: sq(), count: 4, type: 0 }; this.shade = { vao: sq(), count: 4, type: 0 }; gl.bindBuffer(gl.ARRAY_BUFFER, this.glowGl); for (const [l, o] of [[4, 0], [5, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(l, 1); } this.rain = { vao: sq(), count: 4, type: 0 };
    this.skyline();
    this.tex.strip = this.texture({ w: STRIP, h: 2, data: c.strip }, false); this.tex.signs = this.texture(art.signs); this.tex.faces = this.texture(art.faces);
  }
  /** the city beyond the streets: a few hundred lit towers in a wide ring, and the riverside temple */
  private skyline() {
    const gl = this.gl, box: number[] = [], ix: number[] = []; const face = (n: number[], p: number[][]) => { const k = box.length / 6; p.forEach((q) => box.push(...q, ...n)); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const h = 0.5; face([0, 0, 1], [[-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h]]); face([0, 0, -1], [[h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h]]); face([1, 0, 0], [[h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h]]); face([-1, 0, 0], [[-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h]]); face([0, 1, 0], [[-h, 1, h], [h, 1, h], [h, 1, -h], [-h, 1, -h]]);
    let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const inst: number[] = [];
    for (let i = 0; i < 430; i++) { const a = r() * Math.PI * 2, d = 380 + 760 * Math.pow(r(), 0.8), tall = r() < 0.16; const w = 14 + r() * 26, t = tall ? 110 + r() * 170 : 22 + r() * 75; inst.push(Math.sin(a) * d, Math.cos(a) * d, w, 12 + r() * 24, t, (r() - 0.5) * 1.2, 0, i + 1); if (tall && r() < 0.6) inst.push(Math.sin(a) * d, Math.cos(a) * d, w * 0.62, 12 + r() * 6, t * (1.12 + r() * 0.2), 0.2, 0, i + 500); }
    const mk = (v: number[], ii: number[], data: number[]): Drawn => { const vao = gl.createVertexArray()!; gl.bindVertexArray(vao); this.buf(new Float32Array(v)); for (const [l, o] of [[0, 0], [1, 12]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 24, o); } this.buf(new Float32Array(data)); for (const [l, o] of [[4, 0], [5, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(l, 1); } this.buf(new Uint32Array(ii), gl.ELEMENT_ARRAY_BUFFER); return { vao, count: ii.length, type: gl.UNSIGNED_INT, near: data.length / 8 }; };
    this.far = mk(box, ix, inst);
    const prof = [[0.42, 0], [0.42, 0.05], [0.36, 0.06], [0.36, 0.13], [0.3, 0.14], [0.29, 0.22], [0.235, 0.23], [0.22, 0.33], [0.165, 0.35], [0.15, 0.5], [0.115, 0.55], [0.105, 0.7], [0.07, 0.8], [0.03, 0.86], [0.02, 0.95], [0, 1]], v: number[] = [], q: number[] = [], N = 20;
    for (let j = 0; j + 1 < prof.length; j++) for (let k = 0; k < N; k++) { const g = (e: number) => (e / N) * Math.PI * 2, p = (e: number, [R, y]: number[]) => [Math.cos(g(e)) * R, y, Math.sin(g(e)) * R], nn = [Math.cos(g(k + 0.5)), prof[j][0] > prof[j + 1][0] ? 0.35 : 0, Math.sin(g(k + 0.5))], b = v.length / 6; [p(k, prof[j]), p(k + 1, prof[j]), p(k + 1, prof[j + 1]), p(k, prof[j + 1])].forEach((e) => v.push(...e, ...nn)); q.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    this.prang = mk(v, q, [0, 0, 62, 62, 82, 0, 0, 1, 34, 14, 22, 22, 34, 0, 0, 2, -34, 14, 22, 22, 34, 0, 0, 3, 30, -26, 20, 20, 30, 0, 0, 4, -30, -26, 20, 20, 30, 0, 0, 5]);
  }
  private target(w: number, h: number, levels = 1): Target { const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, this.float, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { fb, t, w, h }; }
  /** the upside-down picture out of its smooth buffer */
  private settle() { const gl = this.gl, m = this.msWet, r = this.refl; if (!m) return; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, m.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, r.fb); gl.blitFramebuffer(0, 0, r.w, r.h, 0, 0, r.w, r.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
  resize(w: number, h: number) {
    w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h)); if (w === this.w && h === this.h) return; const gl = this.gl; this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
    for (const t of [...this.scene, ...(this.refl ? [this.refl] : []), ...this.bloom]) { gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.t); } this.depth.forEach((d) => gl.deleteRenderbuffer(d));
    const depth = (ts: Target[], W: number, H: number) => { const d = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H); for (const t of ts) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); } return d; };
    this.scene = [this.target(w, h), this.target(w, h)]; const rw = Math.ceil(w / 2), rh = Math.ceil(h / 2); this.refl = this.target(rw, rh, 6); if (!this.rear) { this.rear = this.target(640, 224, 6); this.rearWet = this.target(320, 112, 5); depth([this.rear], 640, 224); depth([this.rearWet], 320, 112); }
    // smooth edges: draw into a multisampled buffer, then resolve
    if (this.ms) { gl.deleteFramebuffer(this.ms.fb); gl.deleteRenderbuffer(this.ms.c); } const n = this.samples ? Math.min(this.samples, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, this.float, gl.SAMPLES) as Int32Array).subarray(0, 1)) : 0;
    if (this.msWet) { gl.deleteFramebuffer(this.msWet.fb); gl.deleteRenderbuffer(this.msWet.c); gl.deleteRenderbuffer(this.msWet.d); this.msWet = null; }
    if (n > 1) { const c = gl.createRenderbuffer()!, d = gl.createRenderbuffer()!, fb = gl.createFramebuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, this.float, rw, rh); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, rw, rh); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) this.msWet = { fb, c, d }; else { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); } }
    if (n > 1) { const c = gl.createRenderbuffer()!, d = gl.createRenderbuffer()!, fb = gl.createFramebuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, this.float, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); this.ms = { fb, c }; this.depth = [d, depth([this.refl], rw, rh)]; if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !this.ms) return; } else { this.ms = null; this.depth = [depth(this.scene, w, h), depth([this.refl], rw, rh)]; }
    this.bloom = []; let bw = Math.ceil(w / 2), bh = Math.ceil(h / 2); for (let i = 0; i < 6 && Math.min(bw, bh) > 6; i++) { this.bloom.push(this.target(bw, bh)); bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2); }
  }
  private bud!: { vao: WebGLVertexArrayObject; n: number }; private cups: { vao: WebGLVertexArrayObject; part: number[] } | null = null;
  /** the drinks on the coffee shop's counter, poured the first time you come near one */
  private drinks(views: View[], common: (u: P['u'], v: View) => void, T: Target, time: number, close: number) {
    const gl = this.gl, at = views.flatMap((v) => this.rooms.spots('house5', v, this.detail < 80 ? 8 : 11).map((t) => ({ v, t }))); if (!at.length) return;
    if (!this.cups) { const d = pour(), vao = gl.createVertexArray()!; gl.bindVertexArray(vao); this.buf(d.v); for (const [l, n, o] of [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 1, 40]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 48, o); } this.buf(d.i, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); this.cups = { vao, part: d.part }; }
    if (close > 0.02) { // what is behind goes soft: the picture so far, made small twice and laid back over itself
      const back = this.ms?.fb ?? T.fb; if (this.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fb); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
      gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.bindVertexArray(this.quad); let src = T; const n = Math.min(4, this.bloom.length); { const u = this.use('down'); gl.uniform1f(u.uCut, 0); for (let i = 0; i < n; i++) { const b = this.bloom[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h); this.bindTex(u.uT, 0, src.t); gl.uniform2f(u.uPx, 1 / src.w, 1 / src.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); src = b; } }
      { const u = this.use('up'); gl.uniform1f(u.uK, 1); for (let i = n - 1; i > 0; i--) { const a = this.bloom[i], b = this.bloom[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h); this.bindTex(u.uT, 0, a.t); gl.uniform2f(u.uPx, 0.5 / a.w, 0.5 / a.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
      gl.bindFramebuffer(gl.FRAMEBUFFER, back); gl.viewport(0, 0, T.w, T.h); { const u = this.use('soft'); this.bindTex(u.uT, 0, this.bloom[0].t); gl.uniform1f(u.uK, close); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); } gl.enable(gl.DEPTH_TEST); gl.depthMask(true); }
    const u = this.use('drink'), [a, b, c, d] = this.cups.part; gl.bindVertexArray(this.cups.vao); gl.uniform1f(u.uTime, time);
    for (const { v, t } of at) { common(u, v); gl.uniform1f(u.uTime, time); gl.uniform4fv(u.iA, t.row.subarray(0, 4)); gl.uniform4fv(u.iC, t.row.subarray(8, 12)); const go = (n: number, from: number) => { gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, from * 4); this.stats.tris += n / 3; this.stats.draws++; };
      gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); go(c, a + b); gl.disable(gl.BLEND); gl.depthMask(true); go(a, 0); gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); go(c, a + b); gl.blendFunc(gl.ONE, gl.ONE); go(b, a); go(d, a + b + c); gl.depthMask(true); gl.disable(gl.BLEND); }
  }
  private use(n: string) { const p = this.pr[n]; this.gl.useProgram(p.p); return p.u; }
  private bindTex(u: WebGLUniformLocation | null | undefined, unit: number, t: WebGLTexture) { if (!u) return; const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, unit); }

  /** a street's line round the camera for the GPU, with how wide it is at each point */
  private lay(v: View, eye: { x: number; y: number; z: number }) {
    const { st, path, aux } = v, n = st.n - 1, mid = (v.dir > 0 ? Math.max(v.lo, v.cam[2] - 40) : Math.min(v.hi, v.cam[2] + 40)) - st.z0, i0 = v.dir > 0 ? Math.floor(mid / st.step) - 2 : Math.ceil(mid / st.step) - PATH_N + 4, p: [number, number, number] = [0, 0, 0], z = st.zone;
    const [ca, cb] = [st.from, st.to], wide = (e: typeof ca, arm: number) => { const o = e.node.arms[(arm + 2) % 4]; return e.main && o ? Math.max(o.half, z.half) : z.half; }, wa = wide(ca, st.da), wb = wide(cb, st.db); void n;
    for (let k = 0; k < PATH_N; k++) {
      st.pt(i0 + k, p); path[k * 4] = p[0] - eye.x; path[k * 4 + 1] = p[1] - eye.y; path[k * 4 + 2] = p[2] - eye.z; path[k * 4 + 3] = 0; const s = (i0 + k) * st.step, e = Math.min(s, st.L - s), t = Math.min(1, Math.max(0, (e - 9) / 22)), w = (s < st.L / 2 ? wa : wb) * (1 - t) + z.half * t;
      let face = z.face; if (OPEN(z.id)) face = 11 + 49 * Math.min(1, Math.max(0, (e - 40) / 12)); if (z.id === 'tunnel') face = 11 - 2.6 * Math.min(1, Math.max(0, (e - 34) / 8));
      aux[k * 4] = w; aux[k * 4 + 1] = face; aux[k * 4 + 2] = z.lamps; aux[k * 4 + 3] = z.wet;
    }
    v.pz = st.z0 + i0 * st.step;
  }
  /** the streets in sight: the one you are on, those that meet it ahead and just behind, and what lies beyond a straight run */
  private views(f: Frame): View[] {
    const out: View[] = [], cy = Math.cos(f.cam.yaw), sy = Math.sin(f.cam.yaw), seen = new Set<Street>(), pool = this.spare; let used = 0; const buf = () => (pool[used++] ??= { path: new Float32Array(PATH_N * 4), aux: new Float32Array(PATH_N * 4) });
    const add = (st: Street, near: number, reach: number, own: boolean) => { // st rides away from us
      const b = st.base; if (seen.has(b)) return; seen.add(b); let x: number, s: number; if (own) { x = f.x; s = f.s; } else { const q = st.locate(f.cam); x = q.x; s = q.s; }
      const bk = own ? { x: f.bike.off, s: f.bike.s } : st.locate(f.bike), road = own ? st.at(f.s).yaw : st.at(Math.max(0, Math.min(st.L, s))).yaw, h = f.bike.yaw - road, c = f.cam.yaw - road, d = st.dir;
      const lo = own ? (d > 0 ? st.z(f.s - 14) : st.z(f.s + reach)) : d > 0 ? st.z0 - 16 : st.z(reach), hi = own ? (d > 0 ? st.z(f.s + reach) : st.z(f.s - 14)) : d > 0 ? st.z(reach) : st.z0 + st.L + 16;
      out.push({ look: own ? [Math.sin(c) * d, Math.cos(c) * d] : null, st: b, cam: [x * d, f.cam.up, st.z(s)], bike: [bk.x * d, 0, st.z(bk.s)], head: [Math.sin(h) * d, Math.cos(h) * d], dir: d, lo, hi, pz: 0, near, by: {}, g0: 0, g1: 0, ...buf() });
    };
    const facing = Math.cos(f.on.at(f.s).yaw) * cy + Math.sin(f.on.at(f.s).yaw) * sy >= 0, me = facing ? f.on : f.on.rev, s0 = facing ? f.s : f.on.L - f.s;
    if (!facing) { f = { ...f, on: me, s: s0, x: -f.x, bike: { ...f.bike, s: f.on.L - f.bike.s, off: -f.bike.off } }; }
    add(me, 0, this.far_, true); if (f.place) return out;
    const side = (d: number) => Math.min(260, 14 + (15 * (d + 11)) / Math.max(1.2, d - 11));
    const beyond = (from: Street, d: number, depth: number) => { // d: how far to the junction at the end of `from`
      if (d > this.far_ * 0.92) return; const n = from.b; for (const k of [0, 1, 2, 3] as const) { const q = n.arms[k]; if (!q || q === from.rev) continue; const straight = k === (from.db + 2) % 4; const reach = straight ? this.far_ - d : side(d); add(q, d, Math.min(q.L + 16, reach), false); if (straight) { if (depth < 2) beyond(q, d + q.L, depth + 1); } else if (d < 26) beyond(q, d + q.L, depth + 1); }
    };
    beyond(me, me.L - s0, 0);
    if (s0 < 26) for (const q of me.a.arms) if (q && q !== me) add(q, s0, side(Math.max(0, 11 - s0) + 6), false); // the corner you have just come round
    return out;
  }

  /** what is behind you, for the mirrors: the street, and the same upside down for its wet road */ private rear!: Target; private rearWet!: Target; private behind = 0;
  /** pixels to a metre, one metre away */ private ppm = 900; /** the place whose light lies on the strip */ private lit: Place | null = null;
  draw(f: Frame) {
    const gl = this.gl, { cam } = f; if (!this.scene.length) return; this.stats = { draws: 0, tris: 0 };
    const eye = cam, haze = f.haze, vp = new Float32Array(16), n = 0.12, fr = 1500, A = (fr + n) / (fr - n), B = (-2 * fr * n) / (fr - n); let F = [0, 0, 1], R = [1, 0, 0], U = [0, 1, 0], fx = 1, fy = 1, views: View[] = [], rough = false;
    /** look from the eye along yaw and pitch, and find the streets in sight that way */
    const aim = (yaw: number, pit: number, roll: number, up: number, across: number) => {
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), cr = Math.cos(roll), sr = Math.sin(roll), R0 = [cy, 0, -sy], U0 = [-sy * sp, cp, -cy * sp]; F = [sy * cp, sp, cy * cp]; R = R0.map((v, i) => v * cr - U0[i] * sr); U = U0.map((v, i) => v * cr + R0[i] * sr); /* positive roll leans right */ fy = up; fx = across;
      for (let i = 0; i < 3; i++) { vp[i * 4] = R[i] * fx; vp[i * 4 + 1] = U[i] * fy; vp[i * 4 + 2] = F[i] * A; vp[i * 4 + 3] = F[i]; } vp[14] = B; views = this.views(yaw === cam.yaw ? f : { ...f, cam: { ...cam, yaw, pitch: pit } }); for (const v of views) this.lay(v, eye);
    };
    const inside = (() => { if (f.on.zone.id !== 'tunnel') return 0; const e = Math.min(f.s, f.on.L - f.s); return Math.min(1, Math.max(0, (e - TUBE + 2) / 8)); })(), open = 1 - inside;
    const common = (u: P['u'], v: View, mirror: number, dots: number, res: Target) => {
      const st = v.st, c = this.cuts.get(st)!; gl.uniform4fv(u.uPath, v.path); gl.uniform4fv(u.uAux, v.aux); gl.uniform1f(u.uPz, v.pz); gl.uniform1f(u.uStep, st.step); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1f(u.uMirror, mirror); gl.uniform3f(u.uCam, v.cam[0], v.cam[1] * mirror, v.cam[2]); gl.uniform3f(u.uBike, v.bike[0], v.bike[1], v.bike[2]); gl.uniform2f(u.uHead, v.head[0], v.head[1]);
      gl.uniform4f(u.uStreet, st.z0, st.L, KIND[st.zone.id], st.water); gl.uniform4fv(u.uCutA, c.a); gl.uniform4fv(u.uCutB, c.b); gl.uniform2f(u.uWays, c.ways[0], c.ways[1]);
      gl.uniform1f(u.uTime, f.time); gl.uniform1f(u.uRain, f.rain || 0); gl.uniform3f(u.uHaze, haze[0], haze[1], haze[2]); gl.uniform1f(u.uPitch, this.pitch); gl.uniform1f(u.uDots, dots); gl.uniform1f(u.uInk, this.ink); gl.uniform1f(u.uFar, this.far_); gl.uniform2f(u.uRes, res.w, res.h);
      this.bindTex(u.uStrip, 0, this.tex.strip); this.bindTex(u.uSigns, 1, this.tex.signs); this.bindTex(u.uFaces, 3, this.tex.faces); this.bindTex(u.uWord, 6, this.tex.say); this.bindTex(u.uBoard, 5, this.tex.board);
    };
    const lower = (z: ArrayLike<number>, v: number) => { let a = 0, b = z.length; while (a < b) { const m = (a + b) >> 1; if (z[m] < v) a = m + 1; else b = m; } return a; };
    const span = (list: Car[], v: View, reach: number) => { const out: Car[] = [], a = v.dir > 0 ? v.lo : Math.max(v.lo, v.cam[2] - reach), b = v.dir > 0 ? Math.min(v.hi, v.cam[2] + reach) : v.hi; let i = 0, j = list.length; while (i < j) { const m = (i + j) >> 1; if (list[m].z < a) i = m + 1; else j = m; } for (; i < list.length && list[i].z <= b; i++) out.push(list[i]); return out; };
    // moving things, and every light in view
    let g = 0; const G = this.glowBuf, gather = () => { g = 0; const add = (x: number, y: number, z: number, s: number, r: number, gg: number, b: number, star: number) => { if (g >= 4096) return; const o = g++ * 8; G[o] = x; G[o + 1] = y; G[o + 2] = z; G[o + 3] = s; G[o + 4] = r; G[o + 5] = gg; G[o + 6] = b; G[o + 7] = star; };
    for (const v of views) {
      for (const c of f.cars) if (c.on === v.st && c.z > v.lo - 4 && c.z < v.hi + 4) (v.by[c.model] ??= []).push(c);
      const still = this.detail < 80 ? 70 : 110; for (const c of span(this.parked, v, still)) (v.by.scooter ??= []).push(c);
      v.g0 = g; const L = this.city.lights; for (let i = lower(this.lightZ, v.lo - 4); i < L.length && L[i].z < v.hi + 20; i++) { const l = L[i]; add(l.x, l.y, l.z, l.size, l.r, l.g, l.b, l.star ? 1 : 0.5); }
      for (const q of f.gems ?? []) if (q.on === v.st && q.size > 0.02) { const s = q.size * (1 + q.near * 0.35); add(q.x, q.y, q.z, 1.5 * s, q.c[0] ** 2 * 0.5, q.c[1] ** 2 * 0.5, q.c[2] ** 2 * 0.5, 0.5); add(q.x, q.y, q.z, 5 * s, q.c[0] ** 2 * 0.09, q.c[1] ** 2 * 0.09, q.c[2] ** 2 * 0.09, 0.5); }
      for (const k in v.by) { const spec = LAMPS[k]; if (spec) for (const c of v.by[k]) if (c.burst < 0.4) { const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), away = sn * (c.x - v.cam[0]) + cs * (c.z - v.cam[2]) > 0; for (const [lx, ly, lz, t] of spec) { const x = c.x + lx * cs + lz * sn, z = c.z - lx * sn + lz * cs; if (t === 'r' && away) { add(x, ly + c.y, z, 0.30 + c.brake * 0.3, 0.55 + c.brake * 0.9, 0.02, 0.012, 0.5); add(x, ly + c.y, z, 1.6 + c.brake, 0.035 + c.brake * 0.05, 0.002, 0.001, 0.5); } if (t === 'w' && !away) { add(x, ly + c.y, z, 2.2, 0.75, 0.68, 0.55, 1); add(x, ly + c.y, z, 0.55, 0.6, 0.57, 0.5, 0.5); } if (t === 'p') add(x, ly + c.y, z, 1.2, 0.05, 0.02, 0.008, 0.5); if (c.blink && t !== 'p' && Math.sign(lx || c.blink) === c.blink && f.time % 0.72 < 0.38) { add(x, ly + c.y, z, 0.34, 1, 0.42, 0.04, 0.5); add(x, ly + c.y, z, 1.5, 0.12, 0.045, 0.004, 0.5); } } } }
      for (const q of f.signals) if (q.on === v.st) { const e = q.end ? v.st.to : v.st.from, z = q.end ? v.st.z0 + v.st.L + e.cross + 1.1 : v.st.z0 - e.cross - 1.1, sd = q.end ? -1 : 1, k = q.lamp, c = k === 0 ? [0.04, 1, 0.34] : k === 1 ? [1, 0.5, 0.04] : [1, 0.05, 0.03]; if ((z - v.cam[2]) * (q.end ? 1 : -1) < 0) continue; for (const [out, y] of [[4.3, 5.35], [0.2, 2.5]]) { const x = sd * (v.st.half + 0.9 - out), yy = y + 0.2 + k * 0.36, zz = z - (q.end ? 0.2 : -0.2); add(x, yy, zz, 0.42, c[0] * 1.3, c[1] * 1.3, c[2] * 1.3, 0.5); add(x, yy, zz, 2.6, c[0] * 0.10, c[1] * 0.10, c[2] * 0.10, 0.5); } }
      v.g1 = g;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowGl); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G, 0, g * 8); };

    /** what stands behind the rest is drawn after it, and after the road: most of it is hidden, and what is hidden then costs nothing */ const LATE = /^(apron|backs|alley|filler|fence)$/;
    const cityPass = (mirror: number, dots: number, to: Target, late = false) => {
      const u = this.use('city'), far = mirror < 0 ? this.far_ * 0.72 : this.far_;
      gl.uniform1f(u.uLow, 0);
      const run = (d: Drawn, i0: number, i1: number, back = false): void => { if (back && i1 - i0 > 12) { const n = 3, q = (i1 - i0) / n; for (let k = n - 1; k >= 0; k--) run(d, Math.round(i0 + q * k), Math.round(i0 + q * (k + 1))); return; } if (i1 <= i0) return; gl.bindVertexArray(d.vao); gl.bindBuffer(gl.ARRAY_BUFFER, d.inst!); for (const [l, q] of [[4, 0], [5, 16], [6, 32]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, i0 * 48 + q); gl.vertexAttribDivisor(l, 1); } gl.drawElementsInstanced(gl.TRIANGLES, d.count, d.type, 0, i1 - i0); this.stats.draws++; this.stats.tris += (d.count / 3) * (i1 - i0); };
      for (const v of views) {
        common(u, v, mirror, dots, to); const zc = v.cam[2], past = v.look && Math.abs(v.look[1]) > 0.85 ? -16 : -40; const range = (z: Float32Array, back: number, a: number, b: number): [number, number] => { const lo = v.dir > 0 ? Math.max(v.lo - back, zc + a) : Math.max(v.lo - back, zc - b), hi = v.dir > 0 ? Math.min(v.hi + back, zc + b) : Math.min(v.hi + back, zc - a); return [lower(z, lo), lower(z, hi)]; };
        for (const k in this.static_) {
          const d = this.static_[k]; if (mirror > 0 && !rough && LATE.test(k) !== late) continue; if (late) gl.uniform1f(u.uLow, k === 'alley' ? 0 : 1); if (!d.inst || k === 'person' || k === 'train' || k === 'word' || k === 'board' || (k !== 'far' && /(far|near)$/.test(k))) continue; const z = d.z!, back = k.startsWith('over') ? 60 : k === 'temple' || k === 'apron' || k.startsWith('tower') || k === 'deck' || k === 'tube' ? 16 : 4, lo = this.static_[`${k}far`]; gl.uniform1f(u.uRoom, mirror > 0 && !rough && this.rooms.has(k) ? (WHOLE.test(k) ? -1 : 1) * this.rooms.open(k) : 0); const reach = k === 'seat' ? 60 : k === 'plants' || k.startsWith('stall') || k === 'lantern' ? 130 : k === 'alley' || k === 'apron' ? 80 : far;
          if ((mirror < 0 || rough) && (k === 'plants' || k === 'pole' || k === 'seat' || k === 'alley' || k === 'backs' || k === 'filler')) continue; /* the wet road never shows what is that far in */
          const rev = v.dir < 0, cut = mirror < 0 || rough ? 0 : this.detail, close = cut && this.detail * (this.detail < 80 ? 0.36 : 0.34), fine = this.static_[`${k}near`], up = /^up\d/.test(k); // close: how far off a rail still has all its bars
          if (up && !cut) continue; if (k === 'floors') run(d, ...range(z, back, cut ? cut : past, far), rev); else if (fine) { if (cut) { run(d, ...range(z, back, past, -close)); run(fine, ...range(z, back, -close, close), rev); } run(d, ...range(z, back, cut ? close : past, up ? cut : lo ? cut : far), rev); if (lo && !up) run(lo, ...range(z, back, cut, far), rev); }
          else if (lo) { run(d, ...range(z, back, past, cut), rev); run(lo, ...range(z, back, cut, far), rev); } else run(d, ...range(z, back, past, reach));
        }
        if (late) continue;
        for (const t of f.trains) if (t.on === v.st) { const d = new Float32Array(48); for (let k = 0; k < 4; k++) d.set([t.z + (k - 1.5) * 21.2, 1, 0, 0.3, 0.5, 0.5, 0.55, 0, 0, 1, 1, 1], k * 12); gl.bindBuffer(gl.ARRAY_BUFFER, this.static_.train.inst!); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); run(this.static_.train, 0, 4); }
        if (f.board && f.board.on === v.st) { const end = f.board.end, d = this.static_.board, z = end ? v.st.z0 + v.st.L - v.st.to.cross - 24 : v.st.z0 + v.st.from.cross + 24, face = end ? -1 : 1; gl.bindBuffer(gl.ARRAY_BUFFER, d.inst!); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([z, face, v.st.half * 0.47, 0.05, 1, 1, 1, 0, 5.15, 1, 2.3, 5.6])); run(d, 0, 1); }
        if (!rough) for (const q of f.words) if (q.on === v.st && q.in > 0 && q.out < 1) { const d = this.static_.word; this.bindTex(u.uWord, 6, this.tex[q.tex]); gl.uniform4f(u.uSay, q.in, q.out, q.tone, q.size); gl.bindBuffer(gl.ARRAY_BUFFER, d.inst!); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([q.z, q.face, q.x * q.face, 0.05, 1, 1, 1, 0, q.y, 1, q.size, q.size])); if (q.tex === 'say') gl.depthFunc(gl.ALWAYS); run(d, 0, 1); gl.depthFunc(gl.LEQUAL); }
      }
    };
    const carPass = (mirror: number, dots: number, to: Target) => {
      const u = this.use('car'), fine = Math.min(15, this.ppm / 45), plain = Math.min(46, this.ppm / 14); /* by how big it is on this screen */ for (const v of views) { let any = false; for (const k in v.by) for (const lod of [0, 1, 2]) {
        const top = this.models[`${k}2`] ? 2 : 1, list = v.by[k].filter((c) => { if (c.burst > 0 || (v.look && (c.x - v.cam[0]) * v.look[0] + (c.z - v.cam[2]) * v.look[1] < -9)) return false; const d = Math.hypot(c.z - v.cam[2], c.x - v.cam[0]); if (mirror < 0 && k === 'scooter' && d > 16) return false; /* parked behind the kerb: the wet road never shows them */ return Math.min(top, mirror < 0 ? 2 : d > (rough ? 12 : plain) ? 2 : d > fine || rough ? 1 : 0) === lod; }), d = this.models[(RIDDEN.has(k) && this.folk.on ? 'scooter' : k) + lod]; if (!list.length || !d) continue; if (!any) { common(u, v, mirror, dots, to); any = true; }
        const n2 = Math.min(64, list.length); for (let i = 0; i < n2; i++) { const c = list[i]; this.carBuf.set([c.x, c.odo ?? 0, c.z, c.yaw, c.a[0], c.a[1], c.a[2], c.roll, c.b[0], c.b[1], c.b[2], c.burst, c.brake, c.y, c.seed, (BIKE.has(c.model) ? 1 : 0) + Math.min(28, Math.abs(c.v ?? 0)) / 64], i * 16); }
        gl.uniform4fv(u.uWheel, WHEEL[RIDDEN.has(k) ? 'scooter' : k] ?? NONE); gl.uniform1f(u.uKind, mirror > 0 && lod < 2 ? (k === 'car' ? 1 : k === 'van' ? 2 : k === 'bus' ? 3 : k === 'songthaew' ? 4 : 0) : k === 'bus' ? 3 : 0); gl.bindVertexArray(d.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.carGl); gl.bufferData(gl.ARRAY_BUFFER, this.carBuf, gl.DYNAMIC_DRAW); for (const [l, q] of [[4, 0], [5, 16], [6, 32], [7, 48]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 64, q); gl.vertexAttribDivisor(l, 1); } gl.drawElementsInstanced(gl.TRIANGLES, d.count - (RIDDEN.has(k) ? d.stand ?? 0 : 0), d.type, d.near!, n2); this.stats.draws++; this.stats.tris += (d.count / 3) * n2; } }
    };
    const folkPass = (mirror: number, to: Target) => this.folk.draw((u, i) => common(u, views[i], mirror, 0, to), views.length, mirror, to, this.ppm, views[0]);
    const glowPass = (mirror: number, to: Target) => { const u = this.use('glow'); gl.uniform1f(u.uStar, 1 + f.rush * 0.25); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.bindVertexArray(this.glow.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.glowGl); for (const v of views) if (v.g1 > v.g0) { common(u, v, mirror, 0, to); for (const [l, o] of [[4, 0], [5, 16]]) { if (f.place) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); } gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, v.g0 * 32 + o); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, v.g1 - v.g0); } gl.depthMask(true); gl.disable(gl.BLEND); };

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    let water = false; const wet = () => views.some((v) => v.st.water !== 0 || OPEN(v.st.zone.id));
    const beyond = (flip: number, to: Target) => { for (const [name, d] of [['far', this.far], ['gold', this.prang]] as const) { // the city beyond the streets, and the riverside temple
      const u = this.use(name); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3f(u.uHaze, haze[0], haze[1], haze[2]); gl.uniform1f(u.uTime, f.time); gl.uniform1f(u.uFlip, flip); gl.uniform1f(u.uSee, open); void to;
      if (name === 'far') gl.uniform3f(u.uOff, Math.sin(eye.x * 0.0011) * 110, eye.y + 13, Math.sin(eye.z * 0.0011) * 110); else { const tx = 655, tz = 255; if (Math.hypot(tx - eye.x, tz - eye.z) > 620 || !water) continue; gl.uniform3f(u.uOff, eye.x - tx, eye.y + 13, eye.z - tz); }
      gl.bindVertexArray(d.vao); gl.drawElementsInstanced(gl.TRIANGLES, d.count, d.type, 0, d.near!); } };
    const roadPass = (T: Target, under: Target) => { const u = this.use('road'); for (const v of views) { common(u, v, 1, 1, T); gl.uniform1f(u.uWay, v.dir); gl.uniform1f(u.uFrom, v === views[0] ? (v.dir > 0 ? Math.floor((v.cam[2] - 13) / 1.5) : Math.ceil((v.cam[2] + 13) / 1.5)) * 1.5 : v.dir > 0 ? v.st.z0 : v.st.z0 + v.st.L); gl.uniform1f(u.uSpeed, f.speed); this.bindTex(u.uRefl, 4, under.t); gl.bindVertexArray(this.road.vao); gl.drawElements(gl.TRIANGLES, this.road.count, this.road.type, 0); this.stats.tris += this.road.count / 3; } };
    const skyPass = () => { const u = this.use('sky'); gl.uniform3fv(u.uR, R); gl.uniform3fv(u.uU, U); gl.uniform3fv(u.uF, F); gl.uniform2f(u.uTan, 1 / fx, 1 / fy); gl.uniform3f(u.uHaze, haze[0], haze[1], haze[2]); gl.uniform1f(u.uTime, f.time); gl.uniform1f(u.uOpen, open); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    this.folk.dust = f.place ? 0 : 1 - (f.soft ?? 0); // smooth shade up close; the city keeps its dots
    if (f.place) {
      const q = f.place, up = 1 / Math.tan(f.fov / 2); aim(cam.yaw, cam.pitch, cam.roll, up, (up * this.h) / this.w); this.ppm = (this.h * fy) / 2; this.rooms.ppm = this.ppm; this.rooms.wide = 1 / fx; const me = views[0]; for (let k = 0; k < PATH_N; k++) me.aux.set([me.st.half, me.st.zone.face, 0, 1], k * 4);
      if (this.lit !== q) { this.lit = q; const S = this.city.strip; gl.bindTexture(gl.TEXTURE_2D, this.tex.strip); for (const e of [0, 1]) { const from = Math.floor(q.base / 2) - 40, o = (e * STRIP + from) * 4, part = S.subarray(o, o + 80 * 4); light(q, e, from, part); gl.texSubImage2D(gl.TEXTURE_2D, 0, from, e, 80, 1, gl.RGBA, gl.UNSIGNED_BYTE, part); } }
      g = 0; for (const [x, y, z, size, r, gg, b, by] of q.glows) { const soft = by === 'steam', k = by && !soft ? q.move[by as string] ?? 0 : 1; if (k > 0.01 && g < 4096) G.set([x, y, q.base + z, size, r * k, gg * k, b * k, soft ? -1 : 0.5], g++ * 8); } me.g0 = 0; me.g1 = g; gl.bindBuffer(gl.ARRAY_BUFFER, this.glowGl); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G, 0, g * 8);
      for (const c of q.cars) (me.by[c.model] ??= []).push({ ...c, z: q.base + c.z });
      this.rooms.step(me, q.pieces.map((p) => p.key)); this.folk.frame(f, views, haze, Math.max(1, fy / 1.6), this.ppm, this.detail < 80);
      const pieces = (mirror: number, glass: boolean, to: Target) => { const u = this.use('room'); common(u, me, mirror, 0, to); gl.uniform1f(u.uFog, q.fog); gl.uniform1f(u.uWet, mirror); this.bindTex(u.uRefl, 4, mirror > 0 ? this.refl.t : this.tex.signs); this.stats.draws += this.rooms.place(q.pieces, q.base, q.move, me, u, mirror, glass, q.pass); };
      const T = this.scene[this.flip]; this.flip = 1 - this.flip; const fb = this.ms?.fb ?? T.fb;
      if (q.own) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, T.w, T.h); gl.clearColor(haze[0], haze[1], haze[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); q.own.draw({ gl, frame: f, fb, target: T, refl: this.refl, vp, eye: [me.cam[0], me.cam[1], me.cam[2] - q.base], program: (v, s, n) => this.program(v, s, n), sheets: this.rooms.sheets, people: (mirror) => folkPass(mirror, mirror > 0 ? T : this.refl) }); }
      else {
        if (q.wet) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.msWet?.fb ?? this.refl.fb); gl.viewport(0, 0, this.refl.w, this.refl.h); gl.clearColor(haze[0], haze[1], haze[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); pieces(-1, false, this.refl); carPass(-1, 0, this.refl); folkPass(-1, this.refl); glowPass(-1, this.refl); this.settle(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.refl.t); gl.generateMipmap(gl.TEXTURE_2D); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, T.w, T.h); gl.clearColor(haze[0], haze[1], haze[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); pieces(1, false, T); if (q.wet) skyPass(); // out of doors: the sky, wherever nothing stands in front of it
        { let n = this.folk.shadows(0, this.feet); for (const c of q.cars) if (n < 126) { const w = SIZE[c.model] ?? SIZE.rider; this.feet.set([c.x, q.base + c.z, c.yaw, 1, w[0], w[1], 0, 0], n++ * 8); } if (n) { const u = this.use('shade'); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(this.shade.vao); common(u, me, 1, 0, T); gl.bindBuffer(gl.ARRAY_BUFFER, this.carGl); gl.bufferData(gl.ARRAY_BUFFER, this.feet, gl.DYNAMIC_DRAW, 0, Math.max(n * 8, this.carBuf.length)); for (const [l, o] of [[4, 0], [5, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(l, 1); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.depthMask(true); gl.disable(gl.BLEND); } }
        carPass(1, 1, T); folkPass(1, T); pieces(1, true, T); glowPass(1, T); this.stats.tris += this.rooms.tris;
      }
      return this.finish(f, T, F, R, U, fx, fy);
    }
    // 0. the street behind you, for the mirrors and the shine on the bike: small, near, and every second frame
    if (f.cockpit.on && !f.place && (this.behind++ % (this.detail < 80 ? 3 : 2) === 0)) {
      const far = this.far_, Q = this.rear, W = this.rearWet; this.far_ = Math.min(far, 150); rough = true; aim(f.bike.yaw + Math.PI, -0.03, 0, REAR[1], REAR[0]); water = wet(); gather();
      gl.bindFramebuffer(gl.FRAMEBUFFER, W.fb); gl.viewport(0, 0, W.w, W.h); gl.clearColor(haze[0] * 0.8, haze[1] * 0.8, haze[2] * 0.8, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); cityPass(-1, 0, W); carPass(-1, 0, W); glowPass(-1, W); gl.bindTexture(gl.TEXTURE_2D, W.t); gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.FRAMEBUFFER, Q.fb); gl.viewport(0, 0, Q.w, Q.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); cityPass(1, 0, Q); roadPass(Q, W); carPass(1, 0, Q); this.folk.draw((u) => common(u, views[0], 1, 0, Q), 1, 1, Q, Q.h * REAR[1] / 2, views[0], true); if (open > 0) beyond(0, Q); skyPass(); glowPass(1, Q); gl.bindTexture(gl.TEXTURE_2D, Q.t); gl.generateMipmap(gl.TEXTURE_2D); this.far_ = far; rough = false;
    }
    const up = 1 / Math.tan(f.fov / 2); aim(cam.yaw, cam.pitch, cam.roll, up, (up * this.h) / this.w); const me = views[0]; water = wet(); gather(); this.ppm = this.h * fy / 2; this.folk.frame(f, views, haze, Math.max(1, fy / 1.6), this.ppm, this.detail < 80);
    // 1. the city upside down, for the wet road
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msWet?.fb ?? this.refl.fb); gl.viewport(0, 0, this.refl.w, this.refl.h); gl.clearColor(haze[0] * 0.8, haze[1] * 0.8, haze[2] * 0.8, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (water && open > 0) beyond(1, this.refl); cityPass(-1, 0, this.refl); carPass(-1, 0, this.refl); folkPass(-1, this.refl); glowPass(-1, this.refl); this.settle();
    gl.bindTexture(gl.TEXTURE_2D, this.refl.t); gl.generateMipmap(gl.TEXTURE_2D);
    // 2. the scene
    const T = this.scene[this.flip], last = this.scene[1 - this.flip]; this.flip = 1 - this.flip; gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms?.fb ?? T.fb); gl.viewport(0, 0, T.w, T.h); gl.clear(gl.DEPTH_BUFFER_BIT);
    this.rooms.reach = this.detail < 80 ? 17 : 26; this.rooms.ppm = this.ppm; this.rooms.wide = 1 / fx; this.rooms.step(me); if (this.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); /* what is painted and what is built change over smoothly */ cityPass(1, 1, T); const roomPass = (glass: boolean) => { this.stats.draws += this.rooms.draw(views, () => this.use('room'), (u, i) => common(u, views[i], 1, 0, T), glass); }; roomPass(false); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (f.gems?.length) { const u = this.use('gem'); gl.bindVertexArray(this.bud.vao); for (const v of views) { let set = false; for (const q of f.gems) if (q.on === v.st && q.size > 0.02) { if (!set) { common(u, v, 1, 0, T); set = true; } gl.uniform4f(u.uG, q.x, q.y, q.z, q.size); gl.uniform1f(u.uSpin, q.spin); gl.uniform3f(u.uCol, q.c[0], q.c[1], q.c[2]); gl.uniform1f(u.uNear, q.near); gl.drawArrays(gl.TRIANGLES, 0, this.bud.n); this.stats.draws++; } } }
    roadPass(T, this.refl); cityPass(1, 1, T, true);
    { let u: P['u'] | null = null; for (const v of views) if (v.st.water) { if (!u) u = this.use('shore'); common(u, v, 1, 1, T); const sea = SEA(v.st.zone.id); gl.uniform1f(u.uSea, sea ? -1.15 - eye.y : -999); gl.uniform2f(u.uRun, v.st.z0 + (sea ? 0 : 34), v.st.z0 + v.st.L - (sea ? 0 : 34)); this.bindTex(u.uRefl, 4, this.refl.t); gl.bindVertexArray(this.shore.vao); gl.drawElements(gl.TRIANGLES, this.shore.count, this.shore.type, 0); this.stats.tris += this.shore.count / 3; } }
    // what stands on the road keeps the light off it
    { const u = this.use('shade'); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(this.shade.vao); for (const v of views) { let n = 0; const B = this.carBuf; for (const k in v.by) { const w = SIZE[k] ?? SIZE.rider; for (const c of v.by[k]) if (n < 64 && c.burst < 0.25 && Math.abs(c.z - v.cam[2]) < 90) B.set([c.x, c.z, c.yaw, 1 - c.burst * 4, w[0], w[1], 0, 0], n++ * 8); } let set = false; const lay = (B: Float32Array, n: number) => { if (!n) return; if (!set) { common(u, v, 1, 0, T); set = true; } gl.bindBuffer(gl.ARRAY_BUFFER, this.carGl); gl.bufferData(gl.ARRAY_BUFFER, B, gl.DYNAMIC_DRAW, 0, Math.max(n * 8, this.carBuf.length)); for (const [l, q] of [[4, 0], [5, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, q); gl.vertexAttribDivisor(l, 1); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }; lay(B, n); lay(this.feet, this.folk.shadows(views.indexOf(v), this.feet)); } gl.depthMask(true); gl.disable(gl.BLEND); }
    carPass(1, 1, T); folkPass(1, T);
    // what is far away goes in last, only where the street leaves it room
    if (open > 0) { beyond(0, T); if (views.some((v) => OPEN(v.st.zone.id))) beyond(1, T); }
    skyPass(); roomPass(true); this.stats.tris += this.rooms.tris;
    { const u = this.use('wire'); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(this.wire.vao); for (const v of views) { const bridge = v.st.zone.id === 'bridge', a = lower(this.wireZ, bridge ? v.st.z0 : v.lo - 30), b = lower(this.wireZ, bridge ? v.st.z0 + v.st.L : Math.min(v.hi, v.dir > 0 ? v.cam[2] + 260 : v.hi)); if (b <= a) continue; common(u, v, 1, 0, T); gl.bindBuffer(gl.ARRAY_BUFFER, this.wire.inst!); for (const [l, q] of [[4, 0], [5, 16], [6, 32]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, a * 48 + q); gl.vertexAttribDivisor(l, 1); } gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.wire.count, b - a); } gl.depthMask(true); gl.disable(gl.BLEND); }
    { let u: P['u'] | null = null; for (const v of views) for (const k in v.by) for (const c of v.by[k]) if (c.burst > 0 && c.burst < 1) { const d = this.models[`${k}1`]; if (!d) continue; if (!u) { u = this.use('dust'); gl.uniform1f(u.uTime, f.time); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); } common(u, v, 1, 1, T); this.carBuf.set([c.x, c.odo ?? 0, c.z, c.yaw, c.a[0], c.a[1], c.a[2], c.roll, c.b[0], c.b[1], c.b[2], c.burst, c.brake, c.y, c.seed, 0]); gl.bindVertexArray(d.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.carGl); gl.bufferData(gl.ARRAY_BUFFER, this.carBuf, gl.DYNAMIC_DRAW); for (const [l, q] of [[4, 0], [5, 16], [6, 32], [7, 48]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 64, q); gl.vertexAttribDivisor(l, 1); } gl.drawElementsInstanced(gl.POINTS, d.count, d.type, d.near!, 1); } if (u) { gl.depthMask(true); gl.disable(gl.BLEND); } }
    glowPass(1, T);
    if (f.rain > 0.01 && f.close === undefined /* never inside a shop */) { const u = this.use('rain'), v = f.speed, by = f.bike.yaw, mv = [-Math.sin(by) * v + 0.6, -7.5, -Math.cos(by) * v]; gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3f(u.uMove, mv[0], mv[1], mv[2]); gl.uniform1f(u.uStreak, 0.016 + 0.018 * f.rush); gl.uniform1f(u.uWet, f.rain * (1 - inside * 0.95)); gl.uniform3f(u.uAt, eye.x, eye.y + f.time * 7.5, eye.z); gl.uniform2f(u.uRes, T.w, T.h); const q = [0.45 + haze[0] * 6, 0.5 + haze[1] * 6, 0.62 + haze[2] * 5]; gl.uniform3f(u.uTint, q[0], q[1], q[2]); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.bindVertexArray(this.rain.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 900); gl.depthMask(true); gl.disable(gl.BLEND); }
    this.drinks(views, (u, v) => common(u, v, 1, 0, T), T, f.time, f.close ?? 0);
    // 3. your own bike
    if (f.cockpit.on) { gl.clear(gl.DEPTH_BUFFER_BIT); const u = this.use('bike'), z = f.on.zone, here = [z.half, z.id === 'tunnel' ? 8.4 + 2.6 * open : z.face, z.lamps, z.wet]; common(u, me, 1, 1, T); const near = 0.05, A2 = (8 + near) / (8 - near), B2 = (-16 * near) / (8 - near), pr = new Float32Array(16); pr[0] = fx; pr[5] = fy; pr[10] = A2; pr[11] = 1; pr[14] = B2;
      const lk = f.cockpit.look ?? 0, cl = Math.cos(lk), sl = Math.sin(lk), p = -cam.pitch + (f.cockpit.dive ?? 0), rr = f.cockpit.roll, c = Math.cos(rr), s = Math.sin(rr), cq = Math.cos(p), sq = Math.sin(p), m = new Float32Array(16); // bike to eye: lean, then the eye's own tilt
      const cols = [[c, -s, 0], [s, c, 0], [0, 0, 1]]; cols.map(([x, y, z]) => [x * cl - z * sl, y, x * sl + z * cl]).forEach(([x, y, z], i) => { m[i * 4] = x; m[i * 4 + 1] = y * cq + z * sq; m[i * 4 + 2] = -y * sq + z * cq; }); m[15] = 1; { const X = 0, Y = (0.98 - f.cockpit.eye[0]) * 0.86, Z = 0, q0 = Y * cq + Z * sq, q1 = -Y * sq + Z * cq; m[12] = X - (m[4] * Y + m[8] * Z); m[13] = q0 - (m[5] * Y + m[9] * Z); m[14] = q1 - (m[6] * Y + m[10] * Z); } // it leans about the bars, so they stay in your hands
      gl.uniformMatrix4fv(u.uProj, false, pr); gl.uniformMatrix4fv(u.uBikeM, false, m); gl.uniform1f(u.uTurn, f.cockpit.turn); gl.uniform3f(u.uEye, 0, f.cockpit.eye[0] - f.cockpit.bob, f.cockpit.eye[1]); gl.uniform4f(u.uAuxHere, here[0], here[1], here[2], here[3]); gl.uniform1f(u.uKmh, f.cockpit.kmh); gl.uniform1f(u.uGas, f.cockpit.gas); gl.uniform1f(u.uBrake, f.cockpit.brake); void last; this.bindTex(u.uRear, 5, this.rear.t); this.bindTex(u.uSoft, 4, (this.bloom[1] ?? this.bloom[0]).t); gl.uniform4f(u.uLens, fx, fy, REAR[0], REAR[1]); gl.uniform3f(u.uTilt, f.cockpit.roll, lk, p); if (this.panel) { this.dials(); this.bindTex(u.uPanel, 7, this.tex.panel); } for (const k of ['lap0', 'cockpit0', 'arms0', 'hands0']) { const d = this.models[k]; gl.uniform1f(u.uLap, k === 'lap0' ? 1 : 0); gl.bindVertexArray(d.vao); gl.drawElements(gl.TRIANGLES, d.count, d.type, d.near!); this.stats.tris += d.count / 3; } }
    this.finish(f, T, F, R, U, fx, fy);
  }
  /** the last of a picture: smooth its edges, let what is bright bleed a little, and put it on the screen */
  private finish(f: Frame, T: Target, F: number[], R: number[], U: number[], fx: number, fy: number) {
    const gl = this.gl, { cam } = f;
    if (this.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fb); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }
    // 4. glow
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad); let src = T; { const u = this.use('down'); this.bloom.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h); this.bindTex(u.uT, 0, src.t); gl.uniform2f(u.uPx, 1 / src.w, 1 / src.h); gl.uniform1f(u.uCut, i ? 0 : 0.7); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); src = b; }); }
    { const u = this.use('up'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.bloom.length - 1; i > 1; i--) { const a = this.bloom[i], b = this.bloom[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.w, b.h); this.bindTex(u.uT, 0, a.t); gl.uniform2f(u.uPx, 0.5 / a.w, 0.5 / a.h); gl.uniform1f(u.uK, 0.78); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.disable(gl.BLEND); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); { const u = this.use('last'); this.bindTex(u.uT, 0, T.t); this.bindTex(u.uB, 1, this.bloom[0].t); this.bindTex(u.uB2, 2, (this.bloom[1] ?? this.bloom[0]).t); { const m = f.place ? [0.5, 0.5] /* there the bike is nowhere near */ : middle(f.bike.yaw, cam.pitch, F, R, U, fx, fy); gl.uniform2f(u.uMid, m[0], m[1]); } gl.uniform1f(u.uRush, f.rush); gl.uniform1f(u.uSeed, (f.time * 24 | 0) * 0.137); gl.uniform1f(u.uFade, f.fade); gl.uniform1f(u.uHit, f.hit); gl.uniform2f(u.uRes, this.w, this.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    void this.hdr;
  }
  /** the phone and dials on the bars: a picture the game paints */
  panel: HTMLCanvasElement | null = null; panelNew = true;
  private dials() { if (!this.panel || (!this.panelNew && this.tex.panel)) return; const gl = this.gl; this.panelNew = false; if (!this.tex.panel) this.tex.panel = this.texture(this.panel); else { gl.activeTexture(gl.TEXTURE0 + 7); gl.bindTexture(gl.TEXTURE_2D, this.tex.panel); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.panel); gl.generateMipmap(gl.TEXTURE_2D); } }
  /** the blue board over the road before a junction: which way goes where */
  board(rows: { way: 'left' | 'straight' | 'right'; thai: string; roman: string }[]) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 416; const g = c.getContext('2d')!; g.fillStyle = '#0a3d86'; g.fillRect(0, 0, 1024, 416); g.strokeStyle = '#eef3fa'; g.lineWidth = 8; g.beginPath(); g.roundRect(14, 14, 996, 388, 26); g.stroke();
    const h = 372 / Math.max(1, rows.length), full = Math.min(112, h * 0.72), wide = (r: { thai: string; roman: string }) => { g.font = `700 ${full}px ${THAI}`; const a = g.measureText(r.thai).width; g.font = `600 ${full * 0.56}px ${THAI}`; return a + 34 + g.measureText(r.roman).width; }, fits = Math.min(1, ...rows.map((r) => 770 / wide(r))); // one size for the whole board, so the longest name still fits on it
    rows.forEach((r, k) => { const y = 22 + h * (k + 0.5), px = full * fits; if (k) { g.lineWidth = 4; g.beginPath(); g.moveTo(40, 22 + h * k); g.lineTo(984, 22 + h * k); g.stroke(); }
      g.save(); g.translate(108, y); g.rotate(r.way === 'left' ? -Math.PI / 2 : r.way === 'right' ? Math.PI / 2 : 0); const q = Math.min(h * 0.36, 46); g.lineWidth = q * 0.34; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(0, q); g.lineTo(0, -q * 0.7); g.stroke(); g.beginPath(); g.moveTo(-q * 0.72, -q * 0.1); g.lineTo(0, -q * 0.86); g.lineTo(q * 0.72, -q * 0.1); g.stroke(); g.restore();
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `700 ${px}px ${THAI}`; g.fillText(r.thai, 200, y); const w = g.measureText(r.thai).width; g.font = `600 ${px * 0.56}px ${THAI}`; g.fillStyle = '#d7e4f7'; g.fillText(r.roman, 200 + w + 34, y + px * 0.08); });
    if (this.tex.board) this.gl.deleteTexture(this.tex.board); this.tex.board = this.texture(c);
  }
  /** what the voice is saying, ready to form in the air: script, sound, meaning */
  say(thai: string, roman: string, en: string, tex: 'say' | 'goal' = 'say') {
    const gl = this.gl, c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 384); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const fit = (t: string, px: number, w: string) => { g.font = `${w} ${px}px ${THAI}`; const k = Math.min(1, 960 / Math.max(1, g.measureText(t).width)); g.font = `${w} ${px * k}px ${THAI}`; };
    g.fillStyle = '#ff0'; fit(thai, 186, '600'); g.fillText(thai, 512, 204); g.fillStyle = '#f60'; if (roman) { fit(roman, 104, '600'); g.fillText(roman, 512, 344); } void en;
    if (this.tex[tex]) gl.deleteTexture(this.tex[tex]); this.tex[tex] = this.texture(c);
  }
  dispose() { this.gone = true; this.rooms.stop(); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
