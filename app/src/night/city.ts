// Bangkok, built from parts. Each building is a full model (floors, balconies, grilles, air conditioners, pipes, awnings,
// signs, roof clutter) made once, then placed many times with its own paint, height, lights and shop.
import { LANE, OPEN, places, rise, SEA, TUBE, World, type End, type Place, type Street } from './world';

export const M = { wall: 0, window: 1, shop: 2, shutter: 3, sign: 4, awning: 5, metal: 6, neon: 7, ac: 8, leaf: 9, screen: 10, glass: 11, kerb: 12, gold: 13, tiles: 14, cloth: 15, fruit: 16, concrete: 17, train: 18, wood: 19, strip: 20, lantern: 21, person: 22 };
const F = 14; // floats a corner: place, facing, uv + size, material + variation (+2 spare)

export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type V = [number, number, number];

/** along the pavement, up, and out towards the road */
export class Mesh {
  v: number[] = []; i: number[] = [];
  quad(a: V, b: V, c: V, d: V, mat: number, rnd = 0, w?: number, h?: number) {
    const u: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t: V = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n: V = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; const l = Math.hypot(...n); if (l < 1e-9) { const g: V = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], e: V = [b[0] - c[0], b[1] - c[1], b[2] - c[2]]; n = [g[1] * e[2] - g[2] * e[1], g[2] * e[0] - g[0] * e[2], g[0] * e[1] - g[1] * e[0]]; const k = Math.hypot(...n); n = k < 1e-9 ? [0, 1, 0] : [n[0] / k, n[1] / k, n[2] / k]; } else n = [n[0] / l, n[1] / l, n[2] / l];
    const W = w ?? Math.hypot(...u), H = h ?? Math.hypot(...t), k = this.v.length / F;
    ([[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]] as [V, number, number][]).forEach(([p, x, y]) => this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], x, y, W, H, mat, rnd, 0, 0));
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    return this;
  }
  /** box from corner to corner; faces: front, back, ends, top, bottom */
  box(a0: number, h0: number, d0: number, a1: number, h1: number, d1: number, mat: number, rnd = 0, faces = 'fetb', front = mat, frnd = rnd) {
    if (faces.includes('f')) this.quad([a0, h0, d1], [a1, h0, d1], [a1, h1, d1], [a0, h1, d1], front, frnd);
    if (faces.includes('k')) this.quad([a1, h0, d0], [a0, h0, d0], [a0, h1, d0], [a1, h1, d0], mat, rnd);
    if (faces.includes('e')) { this.quad([a0, h0, d0], [a0, h0, d1], [a0, h1, d1], [a0, h1, d0], mat, rnd); this.quad([a1, h0, d1], [a1, h0, d0], [a1, h1, d0], [a1, h1, d1], mat, rnd); }
    if (faces.includes('t')) this.quad([a0, h1, d1], [a1, h1, d1], [a1, h1, d0], [a0, h1, d0], mat, rnd);
    if (faces.includes('b')) this.quad([a0, h0, d0], [a1, h0, d0], [a1, h0, d1], [a0, h0, d1], mat, rnd);
    return this;
  }
  tube(a: V, b: V, r: number, mat: number, rnd = 0, n = 5, r2 = r) {
    const ax: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], up: V = Math.abs(ax[1]) > Math.abs(ax[0]) + Math.abs(ax[2]) ? [1, 0, 0] : [0, 1, 0];
    let s: V = [ax[1] * up[2] - ax[2] * up[1], ax[2] * up[0] - ax[0] * up[2], ax[0] * up[1] - ax[1] * up[0]]; const sl = Math.hypot(...s); s = [s[0] / sl, s[1] / sl, s[2] / sl];
    let t: V = [ax[1] * s[2] - ax[2] * s[1], ax[2] * s[0] - ax[0] * s[2], ax[0] * s[1] - ax[1] * s[0]]; const tl = Math.hypot(...t); t = [t[0] / tl, t[1] / tl, t[2] / tl];
    const at = (p: V, k: number, q: number): V => { const g = (k / n) * Math.PI * 2, c = Math.cos(g) * q, e = Math.sin(g) * q; return [p[0] + s[0] * c + t[0] * e, p[1] + s[1] * c + t[1] * e, p[2] + s[2] * c + t[2] * e]; };
    for (let k = 0; k < n; k++) this.quad(at(a, k, r), at(a, k + 1, r), at(b, k + 1, r2), at(b, k, r2), mat, rnd);
    return this;
  }
  /** a turned shape: [radius, height] up the profile */
  lathe(cx: number, cz: number, prof: [number, number][], n: number, mat: number, rnd = 0) {
    for (let j = 0; j + 1 < prof.length; j++) for (let k = 0; k < n; k++) {
      const g = (q: number) => (q / n) * Math.PI * 2, p = (q: number, [r, h]: [number, number]): V => [cx + Math.cos(g(q)) * r, h, cz - Math.sin(g(q)) * r];
      this.quad(p(k, prof[j]), p(k + 1, prof[j]), p(k + 1, prof[j + 1]), p(k, prof[j + 1]), mat, rnd);
    }
    return this;
  }
}

/** Every sign says in Thai what the building IS, large; under it the owner's own name for it and the English, small, as on a real street. Two printings, so two hotels are not the same hotel.
 *  0-31 wide, 32-47 tall. */
export interface Sign { t: string[]; e?: string; /** its own name, one for each printing */ n?: [string, string]; bg: string[]; fg: string; ef?: string; k: 'box' | 'neon' | 'cross' | 'store' }
const box = (t: string, n: [string, string], e: string, bg: string | string[], fg: string, ef = fg): Sign => ({ t: [t], n, e, bg: Array.isArray(bg) ? bg : [bg], fg, ef, k: 'box' });
const neon = (t: string, n: [string, string], e: string, fg: string, ef = fg): Sign => ({ t: [t], n, e, bg: ['#070506'], fg, ef, k: 'neon' });
export const WIDE: Sign[] = [
  { ...box('ร้านยา', ['ใจดี', 'สุขใจ'], 'PHARMACY', '#dfeee4', '#04552c'), k: 'cross' }, box('ก๋วยเตี๋ยว', ['ป้าแดง', 'ลุงชัย'], 'NOODLES', '#b3150f', '#ffd24a'), box('นวดไทย', ['สบายดี', 'ดอกบัว'], 'THAI MASSAGE', ['#5b1470', '#b3246e'], '#ffffff', '#ffd9a0'), neon('กาแฟ', ['เช้าวันใหม่', 'แมวดำ'], 'COFFEE', '#ffb04a', '#fff0d8'),
  box('โรงแรม', ['แสงจันทร์', 'ดาวเหนือ'], 'HOTEL', '#c3121c', '#ffffff'), box('อาหารทะเล', ['คลื่นทอง', 'ปลาทอง'], 'SEAFOOD', ['#0b3f8c', '#1170b8'], '#ffffff', '#ffd24a'), box('ชายหาด', ['ริมอ่าว', 'ริมอ่าว'], 'BEACH', '#053c42', '#ffffff', '#ffe9b0'), box('ผลไม้', ['สวนสวย', 'ป้าน้อย'], 'FRUIT', '#1d6b2c', '#ffe25a'),
  box('อพาร์ตเมนต์', ['ร่มไม้', 'บ้านสวน'], 'APARTMENTS', '#22456b', '#ffffff', '#ffe0a0'), box('ส้มตำ', ['แซ่บดี', 'ยายแก้ว'], 'PAPAYA SALAD', '#d9540e', '#ffffff'), { ...box('โรงพยาบาล', ['ร่มเย็น', 'ใจดี'], 'HOSPITAL', '#eef6f2', '#0b6b46'), k: 'cross' }, { ...box('ร้านสะดวกซื้อ', ['โชคดี 24', 'โชคดี 24'], '24 HOURS', '#eef2ee', '#04474d'), k: 'store' },
  { t: ['SOI MILK'], e: 'ซอยมิลค์', bg: ['#070506'], fg: '#fff4fb', ef: '#ff8fd0', k: 'neon' }, neon('ผัดไทย', ['ไฟแรง', 'ป้าศรี'], 'PAD THAI', '#ff7a2a', '#ffe9c4'), box('ร้านอาหาร', ['ครัวคุณยาย', 'ริมทาง'], 'RESTAURANT', '#efe6d2', '#8c1712'), neon('ตลาด', ['ลมเย็น', 'ลมเย็น'], 'NIGHT MARKET', '#ffd04a', '#ff5a3c'),
  box('สำนักงาน', ['ตะวันออก', 'ฟ้าใส'], 'OFFICES', '#1b2230', '#e8f0ff'), box('ท่าเรือ', ['ริมอ่าว', 'ริมอ่าว'], 'PIER', '#062a52', '#ffffff', '#bfe4ff'), box('ห้างสรรพสินค้า', ['เมืองใหม่', 'ดาวทอง'], 'DEPARTMENT STORE', ['#101a3c', '#4a1550'], '#ffffff', '#ffd9a0'), neon('นวดเท้า', ['เท้าเบา', 'ใบบัว'], 'FOOT MASSAGE', '#ff5fa2', '#8df5c8'),
  box('ตัดสูท', ['ช่างเอก', 'มือทอง'], 'TAILOR', '#101a3c', '#e8d9a8'), box('วัด', ['สวนโพธิ์', 'สวนโพธิ์'], 'TEMPLE', '#6d1208', '#ffd36a'), box('เช่ารถ', ['ล้อทอง', 'ทางไกล'], 'BIKE RENT', '#e25a10', '#101010', '#ffffff'), neon('หมูปิ้ง', ['ลุงชัย', 'ลุงชัย'], 'GRILL', '#ff4a26', '#ffd9a0'),
  neon('บาร์เบียร์', ['แก้วเย็น', 'ลมทะเล'], 'BEER BAR', '#ff2f2a', '#ffd04a'), neon('สักลาย', ['เส้นดำ', 'เส้นดำ'], 'TATTOO', '#57b7ff', '#ff4d6a'), neon('ไชน่าทาวน์', ['ประตูทอง', 'ประตูทอง'], 'CHINATOWN', '#ffd04a', '#ff5a3c'), box('ห้องพัก', ['ร่มไม้', 'บ้านสวน'], 'ROOMS', '#1a5b8f', '#ffffff'),
  { t: ['SOI HONEY'], e: 'ซอยฮันนี่', bg: ['#070506'], fg: '#ffb02a', ef: '#ffe0a0', k: 'neon' }, neon('บาร์', ['คืนนี้', 'เดือนหงาย'], 'BAR', '#ff3d8f', '#4fd8ff'), box('บะหมี่', ['ลุงชัย', 'ป้าแดง'], 'EGG NOODLES', '#e6b024', '#8e130d'), neon('สปา', ['น้ำใส', 'กลิ่นดอกไม้'], 'SPA', '#c08bff', '#ffd9f0'),
];
const up = (t: string[], bg: string | string[], fg: string, k: Sign['k'] = 'box'): Sign => ({ t, bg: Array.isArray(bg) ? bg : [bg], fg, k });
/** the boards that hang out over the pavement: always the same trade as the shop under them */
export const TALL: Sign[] = [
  up(['ยา'], '#e9f3ec', '#0b7a43', 'cross'), up(['นวด', 'ไทย'], ['#5b1470', '#c02a72'], '#ffffff'), up(['โรง', 'แรม'], '#c3121c', '#ffffff'), up(['กา', 'แฟ'], '#0a0705', '#ffb04a', 'neon'), up(['ตัด', 'สูท'], '#101a3c', '#e8d9a8'), up(['ก๋วย', 'เตี๋ยว'], '#b3150f', '#ffd24a'), up(['อา', 'หาร'], '#efe6d2', '#8c1712'), up(['ห้อง', 'พัก'], '#1a5b8f', '#ffffff'),
  up(['บะ', 'หมี่'], '#e6b024', '#8e130d'), up(['ผล', 'ไม้'], '#1d6b2c', '#ffe25a'), up(['เปิด', '24', 'ชม.'], '#f4f6f4', '#0d6f77', 'store'), up(['เช่า', 'รถ'], '#e25a10', '#101010'), up(['สปา'], ['#143a34', '#1f6a5a'], '#f2e6c8'), up(['บาร์'], '#080406', '#ff3d6e', 'neon'), up(['นวด', 'เท้า'], '#0a0608', '#ff6fb0', 'neon'), up(['ผัด', 'ไทย'], '#0b0604', '#ff7a2a', 'neon'),
];
/** the second printing of the hanging signs: the same trades, other boards */
export const TALL2: Record<number, Sign> = { 1: up(['นวด', 'ไทย'], '#0a0608', '#c08bff', 'neon'), 13: up(['บาร์'], '#0a0604', '#ffb02e', 'neon'), 14: up(['นวด', 'เท้า'], ['#143a34', '#1f6a5a'], '#f2e6c8') };
/** wide signs, two printings of eight rows; then the tall ones, two printings of one row four times as high. All in rows of 128 px */
export const SIGN_ROWS = 24;
const W = 4.6, G = 3.7, H = 3.15; // bay width, ground floor, upper floor

type Life = 'food' | 'spa' | 'bar' | 'store' | 'shop' | 'none';
interface Shop { kind: number; glass: boolean; sign: number; tall: number; glow: V; awn: boolean; closed?: boolean; life: Life }
const SHOPS: Shop[] = [
  { kind: 0, glass: false, sign: 1, tall: 5, glow: [1, 0.62, 0.3], awn: true, life: 'food' }, { kind: 1, glass: true, sign: 0, tall: 0, glow: [0.72, 1, 0.9], awn: false, life: 'shop' },
  { kind: 8, glass: true, sign: 11, tall: 10, glow: [1.5, 1.65, 1.7], awn: false, life: 'store' }, { kind: 6, glass: true, sign: 2, tall: 1, glow: [1, 0.56, 0.46], awn: false, life: 'spa' },
  { kind: 7, glass: false, sign: 24, tall: 13, glow: [1, 0.12, 0.16], awn: false, life: 'bar' }, { kind: 5, glass: true, sign: 3, tall: 3, glow: [1, 0.76, 0.5], awn: true, life: 'shop' },
  { kind: 0, glass: false, sign: 13, tall: 15, glow: [1, 0.6, 0.28], awn: true, life: 'food' }, { kind: 2, glass: false, sign: 7, tall: 9, glow: [1, 0.82, 0.55], awn: true, life: 'food' },
  { kind: 2, glass: true, sign: 20, tall: 4, glow: [1, 0.9, 0.74], awn: false, life: 'shop' }, { kind: 7, glass: false, sign: 29, tall: 13, glow: [0.16, 0.42, 1], awn: false, life: 'bar' },
  { kind: 0, glass: false, sign: 22, tall: 11, glow: [0.05, 0.05, 0.05], awn: false, closed: true, life: 'none' }, { kind: 6, glass: true, sign: 19, tall: 14, glow: [1, 0.62, 0.4], awn: true, life: 'spa' },
  { kind: 2, glass: true, sign: 14, tall: 6, glow: [1, 0.78, 0.5], awn: true, life: 'food' },
];
/** what you pass, by neighbourhood: a Pattaya beach road, a Bangkok avenue, a market lane, and the bar street */
const MIXES: Record<string, number[]> = { street: [3, 4, 2, 11, 0, 9, 1, 3, 10, 8, 6, 4, 5], skytrain: [8, 5, 2, 1, 11, 0, 10, 8, 6], market: [6, 7, 0, 5, 7, 11, 6], neon: [4, 9, 3, 4, 9, 11, 4, 6, 9, 3, 1], beach: [4, 2, 6, 9, 3, 0, 5, 11, 4, 8], milk: [4, 9, 3, 9, 11, 4, 9, 3, 6], heat: [4, 9, 4, 3, 4, 11, 9, 4, 0, 4], river: [0, 5, 8, 10, 6, 3, 7, 1, 10], express: [8, 0, 10, 2, 5], hill: [9, 5, 3, 0, 10], soi: [10, 7, 0, 10, 6, 11, 5, 10, 2], canal: [6, 0, 5, 7, 10, 11, 0], bridge: [8, 0, 10, 2, 5], tunnel: [8, 0, 10, 1, 6, 2] };
export const GLOWS = SHOPS.map((s) => s.glow);

/** one shophouse. detail 1 = everything, 0 = what you can tell from 100 m */
function shophouse(k: number, detail: boolean) {
  const r = rng(k * 977 + 13), m = new Mesh(), s = SHOPS[k], floors = 2 + ((k * 7) % 3), a = -W / 2, b = W / 2, top = G + floors * H;
  // shell
  m.box(a, G - 0.25, -7, b, top, -0.02, M.wall, 0, 'e'); m.box(a, 0, -7, a + 0.16, G, 0, M.wall, 0, 'fe'); m.box(b - 0.16, 0, -7, b, G, 0, M.wall, 0, 'fe');
  m.quad([a, top, 0], [b, top, 0], [b, top, -7], [a, top, -7], M.wall);
  // ground floor: a room you can see into, or a shutter half down
  if (s.closed) { m.quad([a + 0.16, 0, -0.12], [b - 0.16, 0, -0.12], [b - 0.16, 2.9, -0.12], [a + 0.16, 2.9, -0.12], M.shutter); }
  else { m.quad([a + 0.16, 0.12, -0.14], [b - 0.16, 0.12, -0.14], [b - 0.16, 2.85, -0.14], [a + 0.16, 2.85, -0.14], M.shop, s.kind + (s.glass ? 0.8 : 0.1)); m.box(a + 0.16, 0, -0.2, b - 0.16, 0.12, 0.12, M.concrete, 0, 'ft'); if (!s.glass) m.box(a + 0.16, 2.62, -0.16, b - 0.16, 2.9, -0.02, M.shutter, 0, 'fb'); }
  m.box(a, 2.85, -0.3, b, G - 0.02, 0.05, M.wall, 0, 'fb');
  m.box(a + 0.2, 2.92, 0.05, b - 0.2, 3.62, 0.24, M.metal, 0, 'etb', M.sign, 0); m.quad([a + 0.2, 2.92, 0.24], [b - 0.2, 2.92, 0.24], [b - 0.2, 3.62, 0.24], [a + 0.2, 3.62, 0.24], M.sign, s.sign);
  if (s.awn) { m.quad([a + 0.05, 2.5, 1.75], [b - 0.05, 2.5, 1.75], [b - 0.05, 2.9, 0.05], [a + 0.05, 2.9, 0.05], M.awning); m.quad([a + 0.05, 2.28, 1.75], [b - 0.05, 2.28, 1.75], [b - 0.05, 2.5, 1.75], [a + 0.05, 2.5, 1.75], M.awning); if (detail) for (const x of [a + 0.15, b - 0.15]) m.tube([x, 2.42, 1.7], [x, 1.9, 0.02], 0.02, M.metal, 0, 4); }
  if (s.life === 'bar') { const h = s.glow[2] > 0.5 ? 0.86 : 0.97; m.box(a + 0.18, 2.76, 0.04, b - 0.18, 2.82, 0.1, M.neon, h, 'ftb'); for (const x of [a + 0.18, b - 0.24]) m.box(x, 0.2, 0.04, x + 0.06, 2.76, 0.1, M.neon, h, 'fke'); m.box(a + 0.5, 0, 0.5, b - 1.3, 1.02, 0.95, M.wood, 0, 'fket'); m.box(a + 0.45, 1.02, 0.42, b - 1.25, 1.07, 1.05, M.metal, 0, 'fketb'); m.box(a + 0.5, 0.9, 0.955, b - 1.3, 0.94, 0.975, M.neon, h, 'f'); if (detail) for (let q = 0; q < 4; q++) { const x = a + 0.8 + q * 0.72; m.lathe(x, 1.42, [[0.17, 0.02], [0.02, 0.05], [0.02, 0.7], [0.16, 0.72], [0.16, 0.78], [0, 0.79]], 9, M.metal); } }
  if (s.life === 'spa') { m.box(a + 0.18, 2.78, 0.04, b - 0.18, 2.82, 0.08, M.neon, 0.9, 'ftb'); m.box(b - 0.75, 0.05, 0.75, b - 0.7, 1.25, 1.35, M.metal, 0, 'etb'); m.quad([b - 0.76, 0.12, 0.76], [b - 0.76, 0.12, 1.34], [b - 0.76, 1.22, 1.34], [b - 0.76, 1.22, 0.76], M.sign, 33); m.quad([b - 0.69, 0.12, 0.76], [b - 0.69, 0.12, 1.34], [b - 0.69, 1.22, 1.34], [b - 0.69, 1.22, 0.76], M.sign, 33); }
  if (s.life === 'store') { m.box(a + 0.05, 3.62, 0.0, b - 0.05, 3.7, 0.3, M.neon, 2, 'ftb'); for (const x of [-0.95, 0.0, 0.95]) m.box(x - 0.03, 0.12, -0.13, x + 0.03, 2.4, -0.06, M.metal, 0, 'fek'); m.box(-1.0, 1.05, -0.08, 1.0, 1.1, -0.03, M.metal, 0, 'ftb'); }
  // floors above
  for (let f = 0; f < floors; f++) {
    const y = G + f * H, type = Math.floor(r() * 4), hue = r();
    m.box(a, y - 0.2, -0.02, b, y + 0.02, 0.16, M.wall, 0, 'ftb');
    const win = (x0: number, x1: number, y0: number, y1: number) => { // wall with a real hole in it
      m.quad([a, y, -0.02], [x0, y, -0.02], [x0, y + H, -0.02], [a, y + H, -0.02], M.wall); m.quad([x1, y, -0.02], [b, y, -0.02], [b, y + H, -0.02], [x1, y + H, -0.02], M.wall);
      m.quad([x0, y, -0.02], [x1, y, -0.02], [x1, y0, -0.02], [x0, y0, -0.02], M.wall); m.quad([x0, y1, -0.02], [x1, y1, -0.02], [x1, y + H, -0.02], [x0, y + H, -0.02], M.wall);
      m.quad([x0, y0, -0.24], [x1, y0, -0.24], [x1, y1, -0.24], [x0, y1, -0.24], M.window, f * 1.7 + x0);
      if (detail) { m.quad([x0, y0, -0.02], [x1, y0, -0.02], [x1, y0, -0.24], [x0, y0, -0.24], M.wall); m.quad([x0, y1, -0.24], [x1, y1, -0.24], [x1, y1, -0.02], [x0, y1, -0.02], M.wall); m.quad([x0, y0, -0.02], [x0, y0, -0.24], [x0, y1, -0.24], [x0, y1, -0.02], M.wall); m.quad([x1, y0, -0.24], [x1, y0, -0.02], [x1, y1, -0.02], [x1, y1, -0.24], M.wall); }
    };
    if (type === 0) { win(a + 0.5, b - 0.5, y + 0.85, y + 2.45); if (detail) for (let x = a + 0.56; x < b - 0.5; x += 0.2) m.box(x, y + 0.85, 0.1, x + 0.022, y + 2.45, 0.122, M.metal, 0, 'fe'); if (detail) for (const h of [0.85, 1.65, 2.42]) m.box(a + 0.5, y + h, 0.09, b - 0.5, y + h + 0.03, 0.13, M.metal, 0, 'ftb'); }
    if (type === 1) { // balcony with a rail, washing and plants
      win(a + 0.9, b - 0.9, y + 0.05, y + 2.35); m.box(a + 0.1, y - 0.1, 0, b - 0.1, y + 0.04, 1.15, M.concrete, 0, 'fetb');
      if (detail) { for (let x = a + 0.14; x < b - 0.1; x += 0.17) m.box(x, y + 0.04, 1.1, x + 0.022, y + 0.98, 1.122, M.metal, 0, 'fe'); m.box(a + 0.1, y + 0.97, 1.07, b - 0.1, y + 1.02, 1.15, M.metal, 0, 'ftb'); m.tube([a + 0.3, y + 2.1, 0.8], [b - 0.3, y + 2.05, 0.8], 0.01, M.metal, 0, 3); let x = a + 0.4; while (x < b - 0.8) { const w = 0.3 + r() * 0.35; if (r() < 0.75) m.quad([x, y + 2.05 - 0.55 - r() * 0.4, 0.8], [x + w, y + 1.25, 0.82], [x + w, y + 2.07, 0.8], [x, y + 2.08, 0.8], M.cloth, r()); x += w + 0.08; } }
      else m.box(a + 0.1, y + 0.4, 1.1, b - 0.1, y + 1.0, 1.12, M.metal, 0, 'f');
      if (detail) for (let p = 0; p < 3; p++) plant(m, a + 0.5 + r() * (W - 1), y + 0.04, 0.95, 0.35 + r() * 0.4, r);
    }
    if (type === 2) { win(a + 0.35, a + 1.85, y + 0.7, y + 2.5); m.quad([b - 1.9, y + 0.7, -0.01], [b - 0.35, y + 0.7, -0.01], [b - 0.35, y + 2.5, -0.01], [b - 1.9, y + 2.5, -0.01], M.window, f * 3.1 + 9); if (detail) m.box(a + 0.2, y + 2.5, 0, b - 0.2, y + 2.58, 0.55, M.concrete, 0, 'fetb'); }
    if (type === 3) { win(a + 0.25, b - 0.25, y + 1.0, y + 2.6); if (detail) for (let q = 0; q < 6; q++) m.quad([a + 0.25, y + 2.6 - q * 0.05, 0.02 + q * 0.1], [b - 0.25, y + 2.6 - q * 0.05, 0.02 + q * 0.1], [b - 0.25, y + 2.62 - q * 0.05, q * 0.1 - 0.06], [a + 0.25, y + 2.62 - q * 0.05, q * 0.1 - 0.06], M.metal); }
    // air conditioner on brackets, with its pipe
    if (r() < 0.7) { const x = r() < 0.5 ? a + 0.25 : b - 1.1; m.box(x, y + 0.12, 0.16, x + 0.85, y + 0.7, 0.5, M.ac, 0, 'fetb', M.ac, 1); if (detail) { m.tube([x + 0.75, y + 0.2, 0.2], [x + 0.75, y - H * 0.6, 0.06], 0.02, M.metal, 0, 4); } }
    if (hue < 0.07) m.box(a + 0.3, y + H - 0.28, 0.03, b - 0.3, y + H - 0.24, 0.07, M.neon, hue * 14, 'ftb');
  }
  if (detail) { m.tube([b - 0.12, 0.3, 0.1], [b - 0.12, top, 0.1], 0.05, M.metal, 0, 5); m.tube([a + 0.1, G, 0.08], [a + 0.1, top, 0.08], 0.03, M.metal, 0, 4); m.box(a + 0.4, 3.7, 0.02, a + 0.75, 4.15, 0.18, M.metal, 0, 'fetb'); }
  // the sign that hangs out over the pavement
  const tall = 32 + s.tall, y0 = G + 0.5 + (k % 3) * 0.5, reach = 1.35 + (k % 2) * 0.4, sw = 0.95 + (k % 3) * 0.12, sh = sw * (k % 4 === 1 ? 2.1 : 3.4);
  m.box(-0.1, y0, reach - sw / 2, 0.1, y0 + sh, reach + sw / 2, M.metal, 0, 'ftbk');
  m.quad([-0.105, y0, reach - sw / 2], [-0.105, y0, reach + sw / 2], [-0.105, y0 + sh, reach + sw / 2], [-0.105, y0 + sh, reach - sw / 2], M.sign, tall); m.quad([0.105, y0, reach - sw / 2], [0.105, y0, reach + sw / 2], [0.105, y0 + sh, reach + sw / 2], [0.105, y0 + sh, reach - sw / 2], M.sign, tall);
  m.box(-0.03, y0 + sh * 0.8, 0, 0.03, y0 + sh * 0.8 + 0.06, reach - sw / 2, M.metal, 0, 'etb'); m.box(-0.03, y0 + sh * 0.2, 0, 0.03, y0 + sh * 0.2 + 0.06, reach - sw / 2, M.metal, 0, 'etb');
  // the roof
  m.box(a, top, -0.4, b, top + 0.75, 0.05, M.wall, 0, 'ftk');
  if (k % 3 === 0) { m.lathe(-0.9, -2.5, [[0.65, top], [0.7, top + 1.2], [0.4, top + 1.5], [0, top + 1.55]], 9, M.metal); }
  if (k % 3 === 1) { m.box(a + 0.5, top, -4.5, b - 0.8, top + 2.3, -1.2, M.wall, 0, 'fet', M.window, 5); m.quad([a + 0.2, top + 2.25, -0.7], [b - 0.5, top + 2.25, -0.7], [b - 0.5, top + 2.75, -4.7], [a + 0.2, top + 2.75, -4.7], M.shutter); }
  if (k % 4 === 2) { m.box(a + 0.3, top + 0.8, -0.5, b - 0.3, top + 3.1, -0.3, M.metal, 0, 'ek'); m.quad([a + 0.3, top + 0.8, -0.28], [b - 0.3, top + 0.8, -0.28], [b - 0.3, top + 3.1, -0.28], [a + 0.3, top + 3.1, -0.28], M.sign, s.sign, W - 0.6, 2.3); }
  if (detail) { m.tube([1.2, top, -1], [1.2, top + 2.6, -1], 0.025, M.metal, 0, 4); for (let q = 0; q < 5; q++) m.box(0.8 + q * 0.03, top + 2.0 + q * 0.13, -1.01, 1.6 - q * 0.03, top + 2.02 + q * 0.13, -0.99, M.metal, 0, 'ft'); }
  return m;
}
function plant(m: Mesh, x: number, y: number, z: number, s: number, r: () => number) {
  m.lathe(x, z, [[s * 0.22, y], [s * 0.3, y + s * 0.45], [0, y + s * 0.45]], 6, M.concrete);
  for (let k = 0; k < 7; k++) { const g = r() * 6.28, l = s * (0.7 + r() * 0.7), w = s * 0.13, c = Math.cos(g), e = Math.sin(g), h = y + s * 0.4; m.quad([x - e * w, h, z + c * w], [x + e * w, h, z - c * w], [x + c * l * 0.75 + e * w * 0.3, h + l * 0.95, z + e * l * 0.75], [x + c * l * 0.75 - e * w * 0.3, h + l * 0.95, z + e * l * 0.75], M.leaf); }
}

/** what the big screens on the department stores show, one after another: somebody from the course and a word off a real shop sign, all of them words the course teaches */
export const ADS = [
  { who: 'pim', th: 'ลดราคา', roman: 'lót raa-kaa', en: 'SALE', top: '#d8285a', low: '#5e0830', band: '#e8b32a', ink: '#5e0820' }, { who: 'fah', th: 'ใหม่', roman: 'mài', en: 'NEW', top: '#0f7fd6', low: '#071c66', band: '#061446', ink: '#dff1ff' },
  { who: 'nok', th: 'อร่อย', roman: 'à-rɔ̀ɔi', en: 'DELICIOUS', top: '#d9640f', low: '#6e1404', band: '#5c0f04', ink: '#ffe2a8' }, { who: 'ploy', th: 'เที่ยว', roman: 'tîao', en: 'GO OUT', top: '#8437d6', low: '#22085c', band: '#0b6f5c', ink: '#eafff9' },
];
/** a tall one, set back: hotel with a blue edge light, glass offices, the store with the giant screen, a block of flats, the hospital */
const TOWER = [{ like: 0, sign: 4 }, { like: 1, sign: 16 }, { like: 2, sign: 18 }, { like: 0, sign: 8 }, { like: 1, sign: 10 }];
function tower(which: number) {
  const { like: k, sign } = TOWER[which], m = new Mesh(), w = [13, 15, 14][k], h = [38, 62, 27][k], a = -w / 2, b = w / 2;
  if (k === 0) { for (let f = 0; f < 11; f++) { const y = 3.6 + f * 3.1; m.quad([a, y, 0], [b, y, 0], [b, y + 3.1, 0], [a, y + 3.1, 0], M.wall); for (let c = 0; c < 5; c++) { const x = a + 0.5 + c * 2.45; m.quad([x, y + 0.5, 0.02], [x + 1.9, y + 0.5, 0.02], [x + 1.9, y + 2.5, 0.02], [x, y + 2.5, 0.02], M.window, f * 5 + c); m.box(x - 0.1, y + 0.1, 0, x + 2, y + 0.3, 0.9, M.concrete, 0, 'fetb'); m.box(x - 0.1, y + 0.3, 0.84, x + 2, y + 1.1, 0.88, M.metal, 0, 'fe'); } }
    m.box(a, 0, -12, b, 3.6, 0, M.concrete, 0, 'e'); m.quad([a, 0.1, 0], [b, 0.1, 0], [b, 3.1, 0], [a, 3.1, 0], M.shop, 9.8); m.box(a, 3.1, 0, b, 3.7, 2.6, M.concrete, 0, 'fetb', M.neon, 1); m.box(a, 3.6, -12, b, h, 0, M.wall, 0, 'et'); m.box(b - 0.25, 4, 0, b + 0.1, h + 3, 0.5, M.neon, 0.62, 'fet'); m.quad([a + 1, h - 1.4, 0.4], [b - 2, h - 1.4, 0.4], [b - 2, h + 1.2, 0.4], [a + 1, h + 1.2, 0.4], M.sign, sign); m.box(-3.4, 3.74, 2.3, 3.4, 5.34, 2.5, M.metal, 0, 'etbk'); m.quad([-3.4, 3.74, 2.51], [3.4, 3.74, 2.51], [3.4, 5.34, 2.51], [-3.4, 5.34, 2.51], M.sign, sign); }
  if (k === 1) { m.box(a, 5, -14, b, h, 0, M.glass, 0, 'fet'); m.box(a, 0, -14, b, 5, -0.6, M.concrete, 0, 'fe', M.shop, 9.8); m.box(a - 0.1, h, -14, b + 0.1, h + 0.5, 0.1, M.neon, 0.55, 'fe'); m.box(-3.6, 3.2, -0.1, 3.6, 4.9, 0.25, M.metal, 0, 'etb'); m.quad([-3.6, 3.2, 0.26], [3.6, 3.2, 0.26], [3.6, 4.9, 0.26], [-3.6, 4.9, 0.26], M.sign, sign); if (which === 4) { m.box(-5.6, 16, 0, 5.6, 18.7, 0.25, M.metal, 0, 'etb'); m.quad([-5.6, 16, 0.26], [5.6, 16, 0.26], [5.6, 18.7, 0.26], [-5.6, 18.7, 0.26], M.sign, sign); } m.tube([0, h, -6], [0, h + 14, -6], 0.18, M.metal, 0, 5, 0.05); m.box(-0.25, h + 14, -6.25, 0.25, h + 14.5, -5.75, M.neon, 3.1); }
  if (k === 2) { m.box(a, 0, -11, b, h, 0, M.concrete, 0, 'fet'); m.quad([a + 0.8, 0.1, 0.03], [b - 0.8, 0.1, 0.03], [b - 0.8, 4, 0.03], [a + 0.8, 4, 0.03], M.shop, 0.8); for (const q of [0, 1]) { const x0 = q ? 0 : a + 0.4, x1 = q ? b - 0.4 : 0, d0 = q ? 6.2 : 0.2, d1 = q ? 0.2 : 6.2; m.quad([x0, 7.4, d0], [x1, 7.4, d1], [x1, 16.6, d1], [x0, 16.6, d0], M.screen, 0); } m.quad([a + 0.4, 16.7, 0.2], [0, 16.7, 6.3], [0, 16.7, 6.3], [b - 0.4, 16.7, 0.2], M.metal); m.quad([a + 0.4, 7.3, 0.2], [b - 0.4, 7.3, 0.2], [0, 7.3, 6.3], [0, 7.3, 6.3], M.metal); m.box(-0.12, 7.2, 6.1, 0.12, 16.8, 6.4, M.metal, 0, 'fe'); m.quad([a + 1.2, 18.4, 0.05], [b - 1.2, 18.4, 0.05], [b - 1.2, 24.6, 0.05], [a + 1.2, 24.6, 0.05], M.window, 3); m.quad([a + 0.8, 4.6, 0.3], [b - 0.8, 4.6, 0.3], [b - 0.8, 6.1, 0.3], [a + 0.8, 6.1, 0.3], M.sign, sign); }
  return m;
}
/** a temple gate and hall, gold lit from below */
function temple() {
  const m = new Mesh(); for (const x of [-6.2, 6.2]) { m.box(x - 1.7, 1.05, 0, x + 1.7, 1.95, 0.08, M.gold, 0, 'etb'); m.quad([x - 1.62, 1.1, 0.09], [x + 1.62, 1.1, 0.09], [x + 1.62, 1.9, 0.09], [x - 1.62, 1.9, 0.09], M.sign, 21); }
  m.box(-9, 0, -0.5, 9, 2.6, 0, M.wall, 0, 'fet'); m.box(-9, 2.6, -0.6, 9, 2.95, 0.12, M.tiles, 0, 'fet');
  for (const [w, y, d] of [[7, 5.2, -7], [5.6, 6.9, -6.4], [4.2, 8.6, -5.8]] as const) { m.quad([-w, y - 0.4, d + 0.8], [0, y + 4.6, d + 0.2], [0, y + 5.1, d + 0.2], [-w, y + 0.2, d + 0.8], M.gold); m.quad([0, y + 4.6, d + 0.2], [w, y - 0.4, d + 0.8], [w, y + 0.2, d + 0.8], [0, y + 5.1, d + 0.2], M.gold); m.quad([-w, y, d + 0.7], [0, y + 4.8, d + 0.1], [0, y + 4.8, d - 9], [-w, y, d - 9], M.tiles); m.quad([0, y + 4.8, d + 0.1], [w, y, d + 0.7], [w, y, d - 9], [0, y + 4.8, d - 9], M.tiles); m.tube([-w, y, d + 0.8], [-w - 0.7, y + 1.2, d + 0.9], 0.16, M.gold, 0, 5, 0.03); m.tube([w, y, d + 0.8], [w + 0.7, y + 1.2, d + 0.9], 0.16, M.gold, 0, 5, 0.03); m.tube([0, y + 4.9, d + 0.2], [0, y + 7, d + 0.7], 0.2, M.gold, 0, 5, 0.02); }
  m.quad([-4.4, 8.6, -5.7], [4.4, 8.6, -5.7], [0.6, 12.6, -5.7], [-0.6, 12.6, -5.7], M.gold); m.quad([-5, 0, -7], [5, 0, -7], [5, 8.6, -7], [-5, 8.6, -7], M.wall);
  for (const x of [-4.6, -2.3, 2.3, 4.6]) m.lathe(x, -5.6, [[0.5, 0], [0.42, 0.6], [0.36, 7.4], [0.6, 8.2]], 8, M.gold); m.quad([-1.2, 0.3, -6.9], [1.2, 0.3, -6.9], [1.2, 5.2, -6.9], [-1.2, 5.2, -6.9], M.gold);
  m.lathe(-7.4, -4.5, [[1.7, 2.4], [1.7, 3], [1.35, 3.2], [1.3, 4.4], [1.0, 5.6], [0.45, 6.6], [0.3, 7.8], [0.1, 10.4], [0, 11.6]], 12, M.gold); m.lathe(7.4, -4.5, [[1.7, 2.4], [1.7, 3], [1.35, 3.2], [1.3, 4.4], [1.0, 5.6], [0.45, 6.6], [0.3, 7.8], [0.1, 10.4], [0, 11.6]], 12, M.gold);
  return m;
}
function lampPost() { const m = new Mesh(); m.tube([0, 0, 0], [0, 8.6, 0], 0.09, M.metal, 0, 6, 0.06); m.tube([0, 8.5, 0], [0, 8.9, 1.9], 0.045, M.metal, 0, 5); m.box(-0.16, 8.78, 1.5, 0.16, 8.92, 2.3, M.metal, 0, 'fet'); m.quad([-0.13, 8.77, 2.25], [0.13, 8.77, 2.25], [0.13, 8.77, 1.6], [-0.13, 8.77, 1.6], M.neon, 1); return m; }
function pole() { const m = new Mesh(); m.tube([0, 0, 0], [0, 9.4, 0], 0.17, M.concrete, 0, 6, 0.12); for (const [y, w] of [[8.9, 1.2], [8.1, 1.0], [6.6, 0.55]]) { m.box(-0.06, y, -w, 0.06, y + 0.12, w, M.metal, 0, 'fetbk'); for (const q of [-0.9, -0.45, 0.45, 0.9]) m.lathe(0, q * w, [[0.05, y + 0.12], [0.07, y + 0.2], [0.03, y + 0.32], [0, y + 0.33]], 5, M.concrete); } m.lathe(0.35, 0.05, [[0.3, 6.9], [0.33, 7.0], [0.33, 7.8], [0.2, 7.95], [0, 7.95]], 8, M.metal); for (let k = 0; k < 3; k++) { const R = 0.34 + k * 0.06, y = 5.9 - k * 0.12; for (let j = 0; j < 12; j++) { const g = (j / 12) * 6.283, h = ((j + 1) / 12) * 6.283; m.tube([-0.16, y + Math.sin(g) * R, 0.2 + Math.cos(g) * R], [-0.16, y + Math.sin(h) * R, 0.2 + Math.cos(h) * R], 0.022, M.metal, 0, 3); } } m.box(-0.2, 4.4, 0.12, 0.2, 5.0, 0.34, M.metal, 0, 'fetb'); return m; }
function stall(k: number) {
  const m = new Mesh(), r = rng(k * 71 + 5);
  if (k === 0) { m.box(-1.1, 0.35, -0.45, 1.1, 0.95, 0.45, M.metal, 0, 'fet'); m.box(-0.95, 0.95, -0.35, 0.95, 1.6, 0.35, M.metal, 0, '', M.shop, 0.1); m.quad([-0.95, 0.97, 0.36], [0.95, 0.97, 0.36], [0.95, 1.6, 0.36], [-0.95, 1.6, 0.36], M.fruit, 0.4); for (const x of [-1.05, 1.05]) m.tube([x, 0.9, 0.4], [x, 2.3, 0.4], 0.02, M.metal, 0, 4); m.quad([-1.3, 2.15, 0.85], [1.3, 2.15, 0.85], [1.3, 2.45, -0.7], [-1.3, 2.45, -0.7], M.awning); m.quad([-1.3, 1.95, 0.85], [1.3, 1.95, 0.85], [1.3, 2.15, 0.85], [-1.3, 2.15, 0.85], M.awning); m.box(-0.9, 2.08, -0.02, 0.9, 2.12, 0.02, M.neon, 1, 'fb'); for (const e of [-1, 1]) { const x = e * 1.15, y = 0.31; m.tube([x - 0.035, y, -0.05], [x + 0.035, y, -0.05], 0.31, M.metal, 0, 16); m.tube([x + e * 0.035, y, -0.05], [x + e * 0.036, y, -0.05], 0.31, M.metal, 0, 16, 0.25); m.tube([x + e * 0.036, y, -0.05], [x + e * 0.03, y, -0.05], 0.25, M.ac, 0, 16, 0.05); m.tube([x + e * 0.03, y, -0.05], [x + e * 0.06, y, -0.05], 0.05, M.metal, 0, 8, 0); m.tube([e * 0.95, 0, 0.36], [e * 0.95, 0.36, 0.36], 0.025, M.metal, 0, 5); } /* a cart stands on two upright wheels and two legs */ }
  if (k === 1) { for (let q = 0; q < 3; q++) { m.quad([-1.4, 0.35 + q * 0.32, 0.8 - q * 0.42], [1.4, 0.35 + q * 0.32, 0.8 - q * 0.42], [1.4, 0.62 + q * 0.32, 0.38 - q * 0.42], [-1.4, 0.62 + q * 0.32, 0.38 - q * 0.42], M.fruit, q * 1.7); m.box(-1.4, 0, 0.3 - q * 0.42, 1.4, 0.36 + q * 0.32, 0.8 - q * 0.42, M.wood, 0, 'fe'); } m.tube([0, 0, -0.3], [0, 2.5, -0.3], 0.025, M.metal, 0, 5); for (let j = 0; j < 8; j++) { const g = (j / 8) * 6.283, h = ((j + 1) / 8) * 6.283, R = 1.75; m.quad([Math.cos(g) * R, 2.05, -0.3 - Math.sin(g) * R], [Math.cos(h) * R, 2.05, -0.3 - Math.sin(h) * R], [0, 2.6, -0.3], [0, 2.6, -0.3], j % 2 ? M.awning : M.cloth, 0.3); } m.box(-1.1, 1.92, -0.3, 1.1, 1.95, -0.27, M.neon, 1, 'fb'); }
  if (k === 2) { for (let q = 0; q < 4; q++) { const x = -0.9 + (q % 2) * 1.5, z = -0.3 + Math.floor(q / 2) * 0.7; m.lathe(x, z, [[0.17, 0], [0.13, 0.42], [0.17, 0.44], [0, 0.44]], 8, M.awning); } m.lathe(-0.15, 0.05, [[0.08, 0], [0.05, 0.7], [0.5, 0.72], [0.5, 0.75], [0, 0.75]], 12, M.metal); for (let q = 0; q < 3; q++) m.lathe(-0.3 + q * 0.16, 0.05 + (q % 2) * 0.12, [[0.035, 0.75], [0.035, 0.98], [0.012, 1.05], [0, 1.05]], 6, M.fruit, q); }
  if (k === 3) { m.box(-0.5, 0, -0.5, 0.5, 1.3, 0.5, M.tiles, 0, 'fet'); m.box(-0.65, 1.3, -0.65, 0.65, 1.42, 0.65, M.gold, 0, 'fetb'); m.box(-0.35, 1.42, -0.35, 0.35, 2.0, 0.35, M.gold, 0, 'fet', M.shop, 3.1); for (let q = 0; q < 3; q++) { const w = 0.62 - q * 0.15, y = 2.0 + q * 0.28; m.quad([-w, y, 0.5 - q * 0.1], [w, y, 0.5 - q * 0.1], [0, y + 0.55, 0.05], [0, y + 0.55, 0.05], M.tiles); m.quad([-w, y, -0.4], [-w, y, 0.5 - q * 0.1], [0, y + 0.55, 0.05], [0, y + 0.55, 0.05], M.gold); m.quad([w, y, 0.5 - q * 0.1], [w, y, -0.4], [0, y + 0.55, 0.05], [0, y + 0.55, 0.05], M.gold); } m.lathe(0, 0.05, [[0.12, 2.9], [0.07, 3.3], [0, 4.0]], 6, M.gold); for (let q = 0; q < 6; q++) m.lathe(-0.45 + q * 0.18, 0.56, [[0.05, 1.42], [0.05, 1.52], [0, 1.56]], 5, M.neon, 1); }
  if (k === 4) for (let q = 0; q < 5; q++) plant(m, -1 + q * 0.5, 0, r() * 0.3, 0.8 + r() * 0.7, r);
  return m;
}

/** a steel arch with the street's name on both sides, ringed in neon. half: to the posts; sign: which one; a, b: its two colours */
function arch(half: number, sign: number, a: number, b: number) {
  const m = new Mesh(), w = half - 0.7, y0 = 5.2, y1 = y0 + w / 2.02; for (const s of [-1, 1]) for (const d of [-0.28, 0.28]) m.tube([d, 0, s * half], [d, y1 + 0.3, s * half], 0.055, M.metal, 0, 6); for (const s of [-1, 1]) for (let y = 0.3; y < y1; y += 0.62) m.tube([-0.28, y, s * half], [0.28, y + 0.56, s * half], 0.025, M.metal, 0, 4); for (const y of [y0 - 0.12, y1 + 0.12]) for (const d of [-0.28, 0.28]) m.tube([d, y, -half], [d, y, half], 0.05, M.metal, 0, 5);
  m.box(-0.2, y0, -w, 0.2, y1, w, M.metal, 0, 'etbfk'); m.quad([-0.215, y0, -w], [-0.215, y0, w], [-0.215, y1, w], [-0.215, y1, -w], M.sign, sign); m.quad([0.215, y0, -w], [0.215, y0, w], [0.215, y1, w], [0.215, y1, -w], M.sign, sign);
  for (const [o, h] of [[0.1, a], [0.27, b]] as const) for (const d of [-0.24, 0.24]) { const Y0 = y0 - o, Y1 = y1 + o, Z = w + o; m.tube([d, Y0, -Z], [d, Y0, Z], 0.026, M.neon, h, 5); m.tube([d, Y1, -Z], [d, Y1, Z], 0.026, M.neon, h, 5); m.tube([d, Y0, -Z], [d, Y1, -Z], 0.026, M.neon, h, 5); m.tube([d, Y0, Z], [d, Y1, Z], 0.026, M.neon, h, 5); }
  return m;
}
/** the way in from the pavement, at a gap in the sea wall: two timber posts, a lit board that faces the road, a little roof, and a second board that sticks out over the pavement so you can read it as you ride up.
 *  Out is towards the road here, so everything over the sand and the water is at less than nought */
function seaGate(m: Mesh, sign: number, half: number) {
  for (const s of [-1, 1]) { m.tube([s * half, -0.6, -0.1], [s * half, 5.35, -0.1], 0.13, M.wood, 0, 8); m.box(s * half - 0.2, 0, -0.3, s * half + 0.2, 0.5, 0.1, M.concrete, 0, 'fket'); m.box(s * half - 0.09, 5.35, -0.19, s * half + 0.09, 5.5, -0.01, M.neon, 1, 'fketb'); }
  const w = half - 0.16, y0 = 3.75, y1 = y0 + w / 2; m.box(-w, y0, -0.2, w, y1, 0, M.metal, 0, 'ketb'); m.quad([-w, y0, 0.01], [w, y0, 0.01], [w, y1, 0.01], [-w, y1, 0.01], M.sign, sign); m.box(-w, y1 + 0.03, 0, w, y1 + 0.07, 0.05, M.neon, 1, 'ftb'); m.box(-w, y0 - 0.07, 0, w, y0 - 0.03, 0.05, M.neon, 1, 'ftb');
  for (const k of [-1, 1]) { m.quad([-half - 0.5, 5.3, k * 0.75 - 0.1], [half + 0.5, 5.3, k * 0.75 - 0.1], [half + 0.15, 5.95, -0.1], [-half - 0.15, 5.95, -0.1], M.tiles); } m.tube([-half - 0.2, 5.96, -0.1], [half + 0.2, 5.96, -0.1], 0.05, M.wood, 0, 5);
  const a = half, z0 = 0.15, z1 = 3.15; /* on the post you reach last, so it never hangs across the big board as you ride up */ m.tube([a, 4.42, -0.1], [a, 4.42, z1 + 0.1], 0.04, M.metal, 0, 6); m.box(a - 0.09, 3.6, z0, a + 0.09, 4.35, z1, M.metal, 0, 'ftb'); for (const x of [-0.1, 0.1]) m.quad([a + x, 3.6, z0], [a + x, 3.6, z1], [a + x, 4.35, z1], [a + x, 4.35, z0], M.sign, sign);
}
/** how deep the sand lies below the pavement, so far out from the wall: the same slope the shore is drawn with */
export const sandAt = (d: number) => { const e = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (d - a) / (b - a))); return t * t * (3 - 2 * t); }, y = -0.25 - 0.9 * e(0, 18); return y + (-1.15 - y) * e(1, 20); };
/** a long boat with its high bow, tied up beside the pier and pointing back at the city. x: how far to the side, z: its middle */
function longtail(m: Mesh, x: number, z: number, tone: number) {
  const n = 14, L = 9.6, at = (t: number) => ({ z: z + (t - 0.5) * L, w: 0.82 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(0.94, 0.16 + t * 0.8))), 0.6) * (t > 0.9 ? (1 - t) * 9.6 + 0.04 : 1), top: -0.62 + 0.12 * (1 - t) + 1.75 * Math.pow(Math.max(0, t - 0.55) / 0.45, 2.3), low: -1.28 + 1.55 * Math.pow(Math.max(0, t - 0.62) / 0.38, 2.4) });
  for (let k = 0; k < n; k++) { const p = at(k / n), q = at((k + 1) / n); for (const s of [-1, 1]) { m.quad([x + s * p.w * 0.45, p.low, p.z], [x + s * q.w * 0.45, q.low, q.z], [x + s * q.w, q.top, q.z], [x + s * p.w, p.top, p.z], M.wood, tone); m.quad([x + s * p.w * 0.99, p.top - 0.02, p.z], [x + s * q.w * 0.99, q.top - 0.02, q.z], [x + s * q.w * 0.4, q.low + 0.22, q.z], [x + s * p.w * 0.4, p.low + 0.22, p.z], M.wood, 0); m.tube([x + s * p.w, p.top, p.z], [x + s * q.w, q.top, q.z], 0.045, M.kerb, 0, 5); } m.quad([x - p.w * 0.42, p.low + 0.2, p.z], [x + p.w * 0.42, p.low + 0.2, p.z], [x + q.w * 0.42, q.low + 0.2, q.z], [x - q.w * 0.42, q.low + 0.2, q.z], M.wood, 0); }
  for (const t of [0.24, 0.36, 0.48, 0.6]) { const p = at(t); m.box(x - p.w * 0.95, p.top - 0.16, p.z - 0.13, x + p.w * 0.95, p.top - 0.11, p.z + 0.13, M.wood, 0, 'fketb'); }
  for (const t of [0.2, 0.62]) for (const s of [-1, 1]) { const p = at(t); m.tube([x + s * p.w * 0.95, p.top, p.z], [x + s * 0.72, 1.12, p.z], 0.025, M.metal, 0, 5); } const a = at(0.14).z, b = at(0.68).z; for (const s of [-1, 1]) m.quad([x + s * 0.95, 1.08, a], [x + s * 0.95, 1.08, b], [x, 1.34, b], [x, 1.34, a], M.awning); m.tube([x, 1.02, a + 0.3], [x, 1.02, b - 0.3], 0.025, M.neon, 1, 5);
  const bow = at(0.985); for (let k = 0; k < 3; k++) m.lathe(x, bow.z - 0.1 - k * 0.02, [[0.1 + k * 0.012, bow.top - 0.34 - k * 0.13], [0.13, bow.top - 0.28 - k * 0.13], [0.1, bow.top - 0.22 - k * 0.13]], 8, M.cloth, 0.2 + k * 0.31); for (let k = 0; k < 3; k++) m.quad([x + 0.1 + k * 0.03, bow.top - 0.95 - k * 0.12, bow.z - 0.12], [x + 0.22 + k * 0.03, bow.top - 0.95 - k * 0.12, bow.z - 0.12], [x + 0.16, bow.top - 0.3, bow.z - 0.1], [x + 0.08, bow.top - 0.3, bow.z - 0.1], M.cloth, 0.2 + k * 0.31);
  const e = at(0.03); m.box(x - 0.2, e.top - 0.05, e.z - 0.25, x + 0.2, e.top + 0.34, e.z + 0.25, M.metal, 0, 'fket'); m.tube([x, e.top + 0.1, e.z - 0.2], [x + 0.5, -1.35, e.z - 2.9], 0.03, M.metal, 0, 5); // the engine on its long shaft
}
/** the pier: planks on piles, a rail, lamps all the way out, a roof at the end to wait under, two boats tied up */
function jetty() {
  const m = new Mesh(), half = 1.8, end = -45, y = 0.1; seaGate(m, 17, 2.4); m.box(-2.3, -0.1, -0.6, 2.3, y, 0.35, M.concrete, 0, 'ft');
  for (let z = -0.6, k = 0; z > end; z -= 0.5, k++) m.box(-half, y - 0.09, z - 0.45, half, y, z, M.wood, (k * 7) % 3 ? 0 : 0.3, 'ftke');
  for (const s of [-1, 1]) { m.box(s * half - 0.07, y - 0.34, end, s * half + 0.07, y - 0.09, -0.4, M.wood, 0, 'eb'); for (const h of [0.55, 1.0]) m.tube([s * half, y + h, -0.4], [s * half, y + h, end], 0.032, M.wood, 0, 6);
    for (let z = -3, k = 0; z >= end; z -= 3, k++) { m.tube([s * half, -3.2, z], [s * half, y + 1.08, z], 0.085, M.wood, 0, 7); if ((k + (s > 0 ? 1 : 0)) % 2 === 0) { m.tube([s * half, y + 1.05, z], [s * half, y + 2.55, z], 0.035, M.metal, 0, 6); m.tube([s * half, y + 2.5, z], [s * (half - 0.4), y + 2.62, z], 0.022, M.metal, 0, 5); m.lathe(s * (half - 0.42), z, [[0.03, y + 2.62], [0.17, y + 2.52], [0.17, y + 2.5]], 10, M.metal); m.lathe(s * (half - 0.42), z, [[0, y + 2.32], [0.09, y + 2.38], [0.1, y + 2.46], [0.05, y + 2.52]], 8, M.neon, 1); } else m.box(s * half - 0.05, y + 1.08, z - 0.05, s * half + 0.05, y + 1.17, z + 0.05, M.neon, 1, 'fketb'); } }
  const a = end, b = end - 8, w = 4.4; for (let z = a, k = 0; z > b; z -= 0.5, k++) m.box(-w, y - 0.09, z - 0.45, w, y, z, M.wood, (k * 5) % 3 ? 0 : 0.3, 'ftke'); for (const x of [-w, 0, w]) for (const z of [a - 0.2, b + 0.2]) m.tube([x, -3.2, z], [x, y + 1, z], 0.1, M.wood, 0, 7);
  for (const s of [-1, 1]) { for (const h of [0.55, 1.0]) { m.tube([s * w, y + h, a - 0.2], [s * w, y + h, b + 0.2], 0.032, M.wood, 0, 6); m.tube([s * w, y + h, a - 0.2], [s * half, y + h, a - 0.2], 0.032, M.wood, 0, 6); } for (const z of [a - 1.4, b + 1.1]) m.tube([s * 3.4, y, z], [s * 3.4, 3.1, z], 0.1, M.wood, 0, 7); m.box(s * 3.2 - 0.25, y + 0.38, b + 1.4, s * 3.2 + 0.25, y + 0.46, a - 1.8, M.wood, 0, 'fketb'); m.tube([s * 3.3, 2.95, a - 1.4], [s * 3.3, 2.95, b + 1.1], 0.03, M.neon, 1, 5); } m.tube([-w, y + 1, b + 0.2], [w, y + 1, b + 0.2], 0.032, M.wood, 0, 6);
  const c = (a + b) / 2 - 0.15; for (const [W, D, Y, U] of [[4.7, 3.9, 3.05, 1.35], [2.7, 2.2, 4.3, 1.5]] as const) { for (const k of [-1, 1]) { m.quad([-W, Y, c + k * D], [W, Y, c + k * D], [W * 0.42, Y + U, c], [-W * 0.42, Y + U, c], M.tiles); m.quad([k * W, Y, c - D], [k * W, Y, c + D], [k * W * 0.42, Y + U, c], [k * W * 0.42, Y + U, c], M.tiles); m.tube([-W, Y, c + k * D], [W, Y, c + k * D], 0.05, M.gold, 0, 5); } } for (const k of [-1, 1]) m.tube([k * 1.13, 5.8, c], [k * 1.75, 6.5, c], 0.07, M.gold, 0, 5, 0.02);
  longtail(m, -3.15, -24, 0); longtail(m, 3.2, -31, 0.3); longtail(m, -3.2, -36, 0.2);
  for (const [x, z] of [[-3.1, -19.8], [3.2, -26.6], [-3.2, -31.8]] as const) m.tube([x, 0.2, z], [Math.sign(x) * half, y + 0.9, z + 1.6], 0.018, M.cloth, 0.6, 4);
  return m;
}
/** the way down to the sand: steps, two rows of umbrellas with their long chairs, and bulbs on a line over them */
function beachGate() {
  const m = new Mesh(); seaGate(m, 6, 2.2); for (let k = 0; k < 4; k++) m.box(-2.1, -0.9, -0.55 - k * 0.42, 2.1, 0.02 - k * 0.11, -0.13 - k * 0.42, M.concrete, 0, 'ftke');
  for (const [d, xs] of [[4.6, [-12.4, -8.6, -4.8, 4.8, 8.6, 12.4]], [8.8, [-10.4, -6.6, -2.6, 2.6, 6.6, 10.4]]] as const) for (const [k, x] of xs.entries()) {
    const y = sandAt(d), z = -d; m.tube([x, y - 0.1, z], [x, y + 2.35, z], 0.03, M.wood, 0, 6); const R = 1.45; for (let j = 0; j < 10; j++) { const g = (j / 10) * 6.2832, h = ((j + 1) / 10) * 6.2832, c = (q: number, rr: number, yy: number): V => [x + Math.cos(q) * rr, y + yy, z - Math.sin(q) * rr]; m.quad(c(g, R, 1.98), c(h, R, 1.98), c(h, 0.02, 2.42), c(g, 0.02, 2.42), j % 2 ? M.cloth : M.kerb, 0.17); m.quad(c(g, R, 1.84), c(h, R, 1.84), c(h, R, 1.98), c(g, R, 1.98), j % 2 ? M.cloth : M.kerb, 0.17); }
    for (const s of [-1, 1]) { const X = x + s * 0.62; m.box(X - 0.31, y + 0.3, z - 0.9, X + 0.31, y + 0.38, z + 0.28, M.cloth, 0.55, 'fketb'); m.quad([X - 0.31, y + 0.36, z + 0.28], [X + 0.31, y + 0.36, z + 0.28], [X + 0.31, y + 0.86, z + 0.78], [X - 0.31, y + 0.86, z + 0.78], M.cloth, 0.55); for (const q of [-0.8, 0.2]) for (const e of [-0.26, 0.26]) m.tube([X + e, y - 0.05, z + q], [X + e, y + 0.32, z + q], 0.02, M.wood, 0, 4); } if (k % 2 === 0) m.box(x - 0.12, y + 0.42, z - 0.12, x + 0.12, y + 0.46, z + 0.12, M.wood, 0, 'fketb'); }
  for (const d of [2.9, 6.8]) { const y = sandAt(d) + 3.1, P = [-15, -7.5, 0, 7.5, 15]; for (const x of P) m.tube([x, y - 3.3, -d], [x, y, -d], 0.035, M.wood, 0, 6); for (let k = 0; k + 1 < P.length; k++) for (let j = 0; j < 10; j++) { const f = (t: number): V => [P[k] + (P[k + 1] - P[k]) * t, y - 0.75 * 4 * t * (1 - t), -d]; m.tube(f(j / 10), f((j + 1) / 10), 0.01, M.metal, 0, 3); const q = f((j + 0.5) / 10); m.lathe(q[0], q[2], [[0, q[1] - 0.15], [0.055, q[1] - 0.1], [0.05, q[1] - 0.05], [0.02, q[1]]], 6, M.neon, 1); } }
  return m;
}
const PART: Record<string, () => Mesh> = {
  jetty, beachGate,
  /** retaining wall beside a ramp: 5 m long, one metre high, stretched to fit */
  wall: () => new Mesh().quad([-2.5, 0, 0], [2.5, 0, 0], [2.5, 1, 0], [-2.5, 1, 0], M.concrete, 0, 5, 4).box(-2.5, 0.985, -0.35, 2.5, 1, 0.06, M.kerb, 0, 'ft'),
  parapet: () => { const m = new Mesh(); m.box(-2.5, 0, -0.2, 2.5, 0.62, 0.2, M.concrete, 0, 'fkt'); m.box(-2.5, 0.62, -0.24, 2.5, 0.7, 0.24, M.kerb, 0, 'fkt'); for (let x = -2.5; x < 2.5; x += 1.25) m.box(x, 0.7, -0.05, x + 0.09, 1.08, 0.05, M.metal, 0, 'fket'); m.tube([-2.5, 1.08, 0], [2.5, 1.08, 0], 0.035, M.metal, 0, 5); return m; },
  /** a coconut palm: ringed trunk with fairy lights wound round it, long fronds cut into leaflets (in the shader) that arch and hang */
  palm: () => { const m = new Mesh(), r = rng(77), top: V = [0.6, 7.6, -0.7]; let p: V = [0, 0, 0]; for (let k = 1; k <= 8; k++) { const t = k / 8, q: V = [top[0] * t * t, top[1] * t, top[2] * t * t], u = t - 0.125; m.tube(p, q, 0.2 - u * 0.085, M.wood, 4 + (k < 7 ? k * 0.01 : 0.5), 8, 0.2 - t * 0.085); p = q; }
    const N = 19; for (let k = 0; k < N; k++) { const ring = k % 3, g = (k / N) * 6.283 * 3.02 + r() * 0.35, l = 3 + r() * 0.8 - ring * 0.25, lift = [1.05, 0.55, 0.02][ring], fall = [1.35, 1.25, 0.95][ring], c = Math.cos(g), e = Math.sin(g), curl = (r() - 0.5) * 0.5;
      const rib = (t: number): V => { const h = l * (t - 0.16 * t * t), b = curl * t * t; return [top[0] + c * h - e * b, top[1] + 0.05 + l * (lift * t - fall * t * t), top[2] + e * h + c * b]; }, wide = (t: number) => 0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.13)), 0.75), S = 7;
      for (let j = 0; j < S; j++) { const a = j / S, b = (j + 1) / S, A = rib(a), B = rib(b); for (const s of [-1, 1]) { const out = (q: V, w: number): V => [q[0] - e * w * s, q[1] - w * (0.55 + 0.35 * b), q[2] + c * w * s]; m.quad(A, B, out(B, wide(b)), out(A, wide(a)), M.leaf, 2 + j * 0.05); } } }
    for (let k = 0; k < 5; k++) m.lathe(top[0] + Math.cos(k * 1.26) * 0.21, top[2] + Math.sin(k * 1.26) * 0.21, [[0, 7.12], [0.1, 7.16], [0.13, 7.26], [0.09, 7.38], [0, 7.42]], 7, M.wood, 0.4); return m; },
  /** a signal arm over the road; the lamps themselves are lit by the traffic */
  mast: () => { const m = new Mesh(); m.tube([0, 0, 0], [0, 6.2, 0], 0.1, M.metal, 0, 7, 0.08); m.tube([0, 5.9, 0], [0, 6.35, 4.9], 0.06, M.metal, 0, 6, 0.045); for (const [z, y] of [[4.3, 5.35], [0.2, 2.5]]) { m.box(-0.12, y, z - 0.2, 0.12, y + 1.15, z + 0.2, M.ac, 0, 'fetbk'); for (let k = 0; k < 3; k++) m.lathe(-0.16, z, [[0, y + 0.08 + k * 0.36], [0.13, y + 0.12 + k * 0.36]], 5, M.metal); } return m; },
  lamp: lampPost, pole,
  stall0: () => stall(0), stall1: () => stall(1), stall2: () => stall(2), shrine: () => stall(3), plants: () => stall(4),
  temple,
  // the elevated railway: a pier and a 30 m length of deck
  pier: () => { const m = new Mesh(); m.lathe(0, 0, [[1.05, 0], [0.95, 0.4], [0.85, 6.6], [1.2, 7.7]], 12, M.concrete); m.box(-0.9, 7.6, -4.9, 0.9, 9.0, 4.9, M.concrete, 0, 'fetbk'); m.box(-1.1, 0, -1.1, 1.1, 0.85, 1.1, M.kerb, 0, 'fetk'); m.quad([-0.02, 2.2, -0.88], [-0.02, 2.2, 0.88], [-0.02, 5.6, 0.88], [-0.02, 5.6, -0.88], M.metal); return m; },
  deck: () => { const m = new Mesh(); m.box(-15, 9, -4.4, 15, 9.7, 4.4, M.concrete, 0, 'fkb'); m.box(-15, 9.7, 4.0, 15, 10.9, 4.4, M.concrete, 0, 'fkt'); m.box(-15, 9.7, -4.4, 15, 10.9, -4.0, M.concrete, 0, 'fkt'); m.quad([-15, 9.7, 4], [15, 9.7, 4], [15, 9.7, -4], [-15, 9.7, -4], M.metal); m.box(-15, 8.98, -1.7, 15, 9.02, -1.45, M.strip, 1, 'fbk'); m.box(-15, 8.98, 1.45, 15, 9.02, 1.7, M.strip, 1, 'fbk'); for (let x = -14; x < 15; x += 5) m.box(x, 8.6, -4.2, x + 0.4, 9, 4.2, M.concrete, 0, 'eb'); return m; },
  train: () => { const m = new Mesh(); m.box(-10.4, 10.2, -1.45, 10.4, 13.6, 1.45, M.train, 0, 'fk'); m.box(-10.4, 13.55, -1.3, 10.4, 13.9, 1.3, M.metal, 0, 'fket'); m.box(-10.4, 10.2, -1.45, 10.4, 13.6, 1.45, M.metal, 0, 'etb'); return m; },
  // the underpass: 20 m of ring with lights, and its mouths
  tube: () => { const m = new Mesh(), hw = 7.75, h = 5.6; for (const s of [-1, 1]) { m.quad([-10, 0, s * hw], [10, 0, s * hw], [10, h, s * hw], [-10, h, s * hw], M.concrete, 0, 20, h); m.box(-10, 0, s > 0 ? hw - 0.3 : -hw, 10, 0.9, s > 0 ? hw : -hw + 0.3, M.kerb, 0, 'fkt'); for (let x = -10; x < 10; x += 4) m.box(x, 3.7, s * hw - 0.08, x + 2.7, 3.86, s * hw + 0.08, M.strip, 0, 'fkb'); m.box(-10, 2.55, s * hw - 0.05, 10, 2.63, s * hw + 0.05, M.neon, 0.08, 'fk'); } m.quad([-10, h, -hw], [10, h, -hw], [10, h, hw], [-10, h, hw], M.concrete, 0, 20, 15); for (let x = -10; x < 10; x += 5) m.box(x, h - 0.45, -hw, x + 0.7, h, hw, M.concrete, 0, 'eb'); for (const s of [-1, 1]) for (let x = -10; x < 10; x += 5) m.box(x + 1.4, h - 0.12, s * 3.8 - 0.5, x + 4.2, h - 0.04, s * 3.8 + 0.5, M.strip, 1, 'b'); return m; },
  divide: () => { const m = new Mesh(); m.box(-10, 0, -0.3, 10, 5.6, 0.3, M.concrete, 0, 'fk'); m.box(-10, 0, -0.42, 10, 0.95, 0.42, M.kerb, 0, 'fkt'); for (let x = -10; x < 10; x += 4) m.box(x, 3.7, -0.36, x + 2.7, 3.86, 0.36, M.strip, 0, 'fkb'); return m; },
  mouth: () => { const m = new Mesh(); m.box(-0.8, 5.0, -8.6, 0.8, 7.6, 8.6, M.concrete, 0, 'fetbk'); m.box(-0.9, 0, 7.75, 0.9, 5.2, 8.7, M.concrete, 0, 'fek'); m.box(-0.9, 0, -8.7, 0.9, 5.2, -7.75, M.concrete, 0, 'fek'); m.box(-1.1, 0, -0.55, 0.6, 5.2, 0.55, M.kerb, 0, 'fek'); m.box(-0.95, 5.02, -7.7, -0.8, 5.16, 7.7, M.neon, 0.09, 'eb'); return m; },
  /** overhead sign frame; the two boards are drawn separately so the words can change */
  gantry: () => { const m = new Mesh(); for (const s of [-1, 1]) m.tube([0, 0, s * 9.2], [0, 7.6, s * 9.2], 0.16, M.metal, 0, 7); m.box(-0.12, 7.0, -9.2, 0.12, 7.2, 9.2, M.metal, 0, 'etbfk'); m.box(-0.12, 5.3, -9.2, 0.12, 5.45, 9.2, M.metal, 0, 'etbfk'); for (let x = -9; x < 9; x += 1.5) m.tube([0, 5.4, x], [0, 7.1, x + 1.5], 0.035, M.metal, 0, 4); return m; },
  rail: () => { const m = new Mesh(); m.box(-5, 0, -0.18, 5, 0.75, 0.18, M.concrete, 0, 'fkt'); for (let x = -5; x < 5; x += 2.5) m.box(x, 0.75, -0.06, x + 0.12, 1.35, 0.06, M.metal, 0, 'fket'); m.tube([-5, 1.35, 0], [5, 1.35, 0], 0.05, M.gold, 0, 5); m.box(-5, 0.62, 0.18, 5, 0.68, 0.2, M.neon, 0.12, 'fb'); return m; },
  pylon: () => { const m = new Mesh(); for (const s of [-1, 1]) { m.quad([-2, -30, s * 14], [2, -30, s * 14], [1.4, 46, s * 1.6], [-1.4, 46, s * 1.6], M.gold); m.quad([2, -30, s * 14], [2, -30, s * 11.5], [1.4, 46, s * 0.2], [1.4, 46, s * 1.6], M.gold); m.quad([-2, -30, s * 11.5], [-2, -30, s * 14], [-1.4, 46, s * 1.6], [-1.4, 46, s * 0.2], M.gold); m.quad([2, -30, s * 11.5], [-2, -30, s * 11.5], [-1.4, 46, s * 0.2], [1.4, 46, s * 0.2], M.gold); } m.lathe(0, 0, [[1.9, 44], [2.2, 47], [2.0, 58], [2.5, 60], [2.2, 62], [1.5, 66], [0.6, 70], [0.25, 76], [0, 80]], 12, M.gold); m.box(-1.6, 10.5, -7.6, 1.6, 12, 7.6, M.gold, 0, 'fetbk'); return m; },
  archMarket: () => arch(5.4, 15, 4.12, 4.02), archMilk: () => arch(5.4, 12, 2, 4.92), archHeat: () => arch(7.4, 28, 4.105, 4.06),
  /** Soi Milk: white tubes that run like something poured, one after the other down the lane */
  milkway: () => { const m = new Mesh(), w = 6.6; for (const [x0, h, y] of [[0, 2, 6], [1.9, 4.92, 6.15]] as const) { let p: V | null = null; for (let k = 0; k <= 26; k++) { const t = k / 26, q: V = [x0 + Math.sin(t * Math.PI * 2) * 1.5, y - 1.0 * 4 * t * (1 - t) + 0.12 * Math.sin(t * 19), -w + 2 * w * t]; if (p) m.tube(p, q, 0.032, M.neon, h, 5); p = q; } } return m; },
  /** Soi Honey (its id is still 'heat'): a gold frame right across the street, and amber under it */
  ember: () => { const m = new Mesh(), w = 8.7; for (const [i, h] of [[0, 4.105], [0.34, 4.06]] as const) { m.box(-0.045, 3.2, -w + i, 0.045, 7.6 - i, -w + i + 0.09, M.neon, h, 'fetbk'); m.box(-0.045, 3.2, w - i - 0.09, 0.045, 7.6 - i, w - i, M.neon, h, 'fetbk'); m.box(-0.045, 7.51 - i, -w + i, 0.045, 7.6 - i, w - i, M.neon, h, 'fetbk'); } for (const s of [-1, 1]) m.tube([0, 0, s * (w - 0.1)], [0, 3.2, s * (w - 0.1)], 0.05, M.metal, 0, 5); return m; },
  lantern: () => new Mesh().lathe(0, 0, [[0.09, -0.32], [0.24, -0.22], [0.31, 0], [0.24, 0.22], [0.09, 0.32]], 10, M.lantern).box(-0.02, -0.62, -0.02, 0.02, -0.32, 0.02, M.neon, 0.12, 'fek'),
  person: () => new Mesh().quad([-0.46, 0, 0], [0.46, 0, 0], [0.46, 1.74, 0], [-0.46, 1.74, 0], M.person, 0),
  gate: () => { const m = new Mesh(); for (const s of [-1, 1]) { m.lathe(0, s * 8.4, [[0.8, 0], [0.7, 0.9], [0.5, 1.1], [0.5, 8], [0.75, 8.6]], 12, M.awning); m.lathe(0, s * 8.4, [[0.56, 3], [0.62, 3.2], [0.56, 3.4]], 12, M.gold); } m.box(-0.5, 8.2, -9.4, 0.5, 9.2, 9.4, M.gold, 0, 'fetbk'); m.quad([-0.52, 9.2, -4.4], [-0.52, 9.2, 4.4], [-0.52, 11.4, 4.4], [-0.52, 11.4, -4.4], M.sign, 26); for (const [w, y] of [[10.4, 11.4], [5.6, 13]] as const) { m.quad([-1.6, y, -w], [-1.6, y, w], [0, y + 1.5, w * 0.86], [0, y + 1.5, -w * 0.86], M.tiles); m.quad([1.6, y, w], [1.6, y, -w], [0, y + 1.5, -w * 0.86], [0, y + 1.5, w * 0.86], M.tiles); m.box(-1.6, y - 0.12, -w, -1.45, y + 0.05, w, M.neon, 0.1, 'etb'); for (const s of [-1, 1]) m.tube([0, y + 1.4, s * w * 0.86], [0, y + 2.6, s * w * 1.05], 0.16, M.gold, 0, 5, 0.03); } return m; },
};

/** what goes where. a = z, side, distance from the middle, seed; b = paint, spare; c = base height, along, up, out */
export interface Thing { a: number[]; b: number[]; c: number[] }
export interface Light { x: number; y: number; z: number; size: number; r: number; g: number; b: number; star: boolean }
export interface Wire { a: number[]; b: number[]; c: number[] }
/** something in the city that makes a sound, in road space */
export interface Noise { kind: 'bar' | 'food' | 'shop' | 'spa' | 'temple' | 'sea' | 'water' | 'crowd' | 'coffee' | 'pharmacy' | 'hotel'; x: number; y: number; z: number; seed: number; /** how big a sound it makes, 1 when not given */ size?: number }
export interface City { meshes: Record<string, Mesh>; things: Record<string, Thing[]>; lights: Light[]; wires: Wire[]; strip: Uint8Array; parked: { x: number; z: number; yaw: number; tone: number }[]; noises: Noise[] }
/** texels of the light strip, 2 m each */
export const STRIP = 8192;

const PAINT: V[] = [[0.34, 0.33, 0.30], [0.30, 0.36, 0.34], [0.42, 0.36, 0.26], [0.36, 0.28, 0.27], [0.26, 0.31, 0.38], [0.40, 0.39, 0.36], [0.24, 0.34, 0.27], [0.44, 0.33, 0.22]];

/** which house stands at each kind of place, and what tower stands behind it */
const HOUSE: Partial<Record<Place['kind'], number>> = { spa: 3, bar: 4, coffee: 5, pharmacy: 1, restaurant: 12, market: 7, hospital: 1 };
/** where buildings may start, seen from one end of a street */
const clear = (e: End, side: number) => (e.main && !(side < 0 ? e.left : e.right) ? 0 : e.face + 0.3);

export function buildCity(w: World): City {
  const meshes: Record<string, Mesh> = {}, things: Record<string, Thing[]> = {}, lights: Light[] = [], wires: Wire[] = [], strip = new Uint8Array(STRIP * 2 * 4), raw = new Float32Array(STRIP * 2 * 3), parked: City['parked'] = [], noises: Noise[] = [];
  for (let k = 0; k < SHOPS.length; k++) { meshes[`house${k}`] = shophouse(k, true); meshes[`house${k}far`] = shophouse(k, false); }
  for (let k = 0; k < TOWER.length; k++) meshes[`tower${k}`] = tower(k);
  for (const k in PART) meshes[k] = PART[k]();
  const r = rng(20261225), all = places(w);
  const put = (name: string, z: number, side: number, x: number, o: { seed?: number; paint?: V; y?: number; s?: V } = {}) => (things[name] ??= []).push({ a: [z, side, x, o.seed ?? r()], b: [...(o.paint ?? PAINT[Math.floor(r() * PAINT.length)]), 0], c: [o.y ?? 0, ...(o.s ?? [1, 1, 1])] });
  const glow = (z: number, side: number, c: V, k: number, wide = 2.4) => { const row = side < 0 ? 0 : 1, n = Math.ceil(wide * 1.5) + 4; for (let q = -n; q <= n; q++) { const i = Math.round(z / 2) + q; if (i < 0 || i >= STRIP) continue; const e = Math.exp(-((q * 2) ** 2) / (2 * wide * wide)) * k; for (let a = 0; a < 3; a++) raw[(row * STRIP + i) * 3 + a] += c[a] * e; } };
  const light = (x: number, y: number, z: number, size: number, c: V, star = false) => lights.push({ x, y, z, size, r: c[0], g: c[1], b: c[2], star });
  const cord: V = [0.05, 0.052, 0.06];

  for (const st of w.streets.filter((s) => s.dir > 0)) {
    const { zone, z0, L } = st, id = zone.id, lane = LANE(id), deep = id === 'tunnel', span = OPEN(id), unders = w.over.filter((q) => q.under === st).map((q) => z0 + q.s), face = deep || span ? 11 : zone.face, here = all.filter((p) => p.street.base === st).map((p) => ({ p, z: p.street.z(p.s), side: p.street.dir > 0 ? -1 : 1 }));
    for (const side of [-1, 1]) {
      const wet = st.water === side, i0 = z0 + clear(st.from, side), i1 = z0 + L - clear(st.to, side);
      if (wet) { shore(st, side, i0, i1); for (const q of here) if (q.side === side && (q.p.kind === 'pier' || q.p.kind === 'beach')) landing(st, side, q.z, q.p.kind === 'pier'); if (id === 'canal') farBank(st, side, i0 + 8, i1 - 8); continue; }
      // stretches with houses: everywhere, except along the bridge and in the tunnel
      const runs: [number, number, number, number][] = span ? [[i0, z0 + 46, face, 0], [z0 + L - 46, i1, face, 0]] : deep ? [[i0, z0 + 40, face, 0], [z0 + 42, z0 + TUBE + 14, 15.5, 1], [z0 + L - TUBE - 14, z0 + L - 42, 15.5, 1], [z0 + L - 40, i1, face, 0]] : id === 'hill' ? [[i0, z0 + 58, face, 0], [z0 + L * 0.42, z0 + L * 0.58, face, 0], [z0 + L - 58, i1, face, 0]] : unders.length ? [[i0, unders[0] - 14, face, 0], [unders[0] + 14, i1, face, 0]] : [[i0, i1, face, 0]];
      for (const [from, to, fx, high] of runs) {
        const mix = MIXES[id]; let turn = Math.floor(r() * mix.length), z = from + W / 2, big = from + 30 + r() * 44, last = -1; const spots = here.filter((q) => q.side === side && q.z > from && q.z < to);
        while (z < to - W / 2 + 0.05) {
          const y = high ? -rise(id, z - z0, L) : 0, spot = spots.find((q) => Math.abs(q.z - z) < W * 0.6 || (q.z - z > 0 && q.z - z < 9 && ['hotel', 'temple', 'apartment', 'hospital'].includes(q.p.kind)));
          if (spot && ['hotel', 'temple', 'apartment', 'hospital'].includes(spot.p.kind)) { // a landmark with room around it
            const k = spot.p.kind, wide = k === 'temple' ? 20 : 15; z = Math.max(z - W / 2, spot.z - wide / 2) + wide / 2; if (k === 'temple') { put('temple', z, side, fx + 0.4, { paint: [0.55, 0.54, 0.5] }); glow(z, side, [1, 0.62, 0.2], 1.1, 7); noises.push({ kind: 'temple', x: side * (fx + 6), y: 4, z, seed: r() }); put('shrine', z - 7, side, fx - 1.2); }
            else { put(k === 'hotel' ? 'tower0' : k === 'hospital' ? 'tower4' : 'tower3', z, side, fx + 0.5, { paint: k === 'hotel' ? [0.36, 0.33, 0.29] : [0.28, 0.31, 0.34], seed: k === 'hotel' ? 0.11 : 0.63 }); if (k === 'hotel') noises.push({ kind: 'hotel', x: side * fx, y: 1.6, z, seed: 0.3 }); glow(z, side, k === 'hospital' ? [0.8, 1, 0.95] : [1, 0.72, 0.42], 1.05, 6); (things.person ??= []).push({ a: [z + 1.6, side, fx - 1.6, 8.5], b: [0.7, 0.7, 0.75, 0], c: [0.16, 1, 1, 1] }); }
            spots.splice(spots.indexOf(spot), 1); z += wide / 2 + W / 2; big = z + 40 + r() * 50; continue;
          }
          if (!spot && !high && !lane && z > big && z < to - 26) { // something tall between the shophouses
            const pick = id === 'neon' ? 2 : id === 'beach' ? 0 : id === 'skytrain' ? 1 + Math.floor(r() * 2) : Math.floor(r() * 3), tw = [13, 15, 14][pick]; if (spots.some((q) => q.z < z + tw + 0.4 - W * 0.6)) big = z + 24; /* it would stand on a spot the map has promised to somebody: a shophouse here, and the tall one further on */ else { z += tw / 2 - W / 2; put(`tower${pick}`, z, side, fx + 0.5, { paint: [0.3, 0.31, 0.33] }); if (pick === 0) noises.push({ kind: 'hotel', x: side * fx, y: 1.6, z, seed: 0.6 }); glow(z, side, pick === 2 ? [0.6, 0.65, 1] : [0.8, 0.85, 1], pick === 2 ? 0.95 : 0.5, 5); z += tw / 2 + 0.4 + W / 2; big = z + 55 + r() * 80; continue; }
          }
          if (!spot && !high && r() < 0.05 && z < to - 9 && z > from + 5) { put('plants', z - 1.2, side, fx + 1.5); z += 2.6; continue; } // an alley
          let k = mix[turn++ % mix.length]; if (r() < 0.25) k = mix[Math.floor(r() * mix.length)]; if (k === last) k = mix[turn++ % mix.length]; last = k;
          if (spot) { k = HOUSE[spot.p.kind] ?? k; spots.splice(spots.indexOf(spot), 1); }
          // the last house of a row is let into the corner, so no gap is left
          if (to - z < W * 1.5 && to - z > W * 0.5 + 0.3) { const wide = to - z + W / 2; if (wide < W * 1.45) { const c = z - W / 2 + wide / 2; put(`house${k}`, c, side, fx, { s: [wide / W, 0.94 + r() * 0.2, 1], y }); glow(c, side, SHOPS[k].glow, 0.8); break; } }
          put(`house${k}`, z, side, fx, { s: [1, 0.94 + r() * 0.2, 1], y }); if (high) { z += W; continue; }
          glow(z, side, SHOPS[k].glow, spot ? 1.3 : id === 'neon' ? 1.05 : 0.8); life(st, z, side, SHOPS[k].life, fx, lane, id === 'neon', SHOPS[k].sign === 7); { const own = SHOPS[k].sign === 0 ? 'pharmacy' : SHOPS[k].sign === 3 ? 'coffee' : null; if (own) noises.push({ kind: own, x: side * (fx - 0.4), y: 1.6, z, seed: Math.abs(Math.sin(z * 12.9)) }); } z += W; // what you hear is the shop you are passing
        }
      }
      if (id === 'hill') for (const [a, b] of [[60, L * 0.42 - 2], [L * 0.58 + 2, L - 60]]) for (let s = a + 2.5; s < b; s += 5) { // cut into the hill: a wall, and what grows over it
        put('wall', z0 + s, side, face - 0.2, { s: [1, 2.6 + Math.sin(s * 0.05) * 0.9, 1] }); put('plants', z0 + s, side, face + 0.5, { y: 2.3 + Math.sin(s * 0.05) * 0.9, s: [1.7, 2, 1.7] }); if (Math.round((s - a) / 5) % 3 === 0) put('palm', z0 + s, side, face + 2.6, { y: 1.6, s: [1, 0.8 + r() * 0.5, 1] }); if (Math.round((s - a) / 5) % 4 === 2) { glow(z0 + s, side, [1, 0.62, 0.32], 0.3, 5); light(side * (face - 0.4), 1.5, z0 + s, 0.7, [0.8, 0.5, 0.25]); } }
      if (id === 'express') for (let s = 50, q = 0; s < L - 50; s += W + 0.05, q++) { // the roofs of the city go by at the height of your eyes
        const p = st.at(s), h = -rise(id, s, L); if (p.x > 415 && p.x < 805) continue; const k = MIXES.street[Math.floor(r() * 13)]; if (r() < 0.86) put(`house${k}`, z0 + s, side, 17 + (q % 5 === 0 ? 1.4 : 0), { y: h, s: [1, 0.86 + r() * 0.42, 1] });
        if (q % 5 === 2) put(`tower${Math.floor(r() * 3)}`, z0 + s, side, 34 + r() * 26, { y: h, paint: [0.3, 0.31, 0.33] }); }
      if (deep) { // the ramp down and its walls
        for (const [a, b] of [[38, TUBE], [L - TUBE, L - 38]]) for (let s = a + 2.5; s < b; s += 5) { const h = -rise(id, s, L); put('wall', z0 + s, side, 8.3, { s: [1, h + 0.95, 1] }); put('rail', z0 + s, side, 8.5, { y: h, s: [0.5, 0.8, 1] }); if (Math.round((s - a) / 5) % 3 === 1) glow(z0 + s, side, [1, 0.62, 0.3], 0.4, 6); }
      }
    }
    // street lamps: the light itself is worked out in the shader from the same rule
    if (zone.lamps) for (let k = 0; (k + 0.5) * 30 < L - 13; k++) { const z = z0 + (k + 0.5) * 30, side = k % 2 < 1 ? -1 : 1, c: V = id === 'skytrain' ? [0.62, 0.74, 0.86] : [1, 0.62, 0.29]; put('lamp', z, side, zone.half + 0.75); light(side * (zone.half - 1.3), 8.7, z, id === 'skytrain' ? 6 : 8.5, c.map((v) => v * zone.lamps * 1.15) as V, true); lights.push({ x: side * (zone.half - 1.3), y: 8.7, z, size: 1.6, r: c[0] * 0.8, g: c[1] * 0.8, b: c[2] * 0.8, star: false }); }
    // poles and the tangle of cables between them
    if (id === 'street' || id === 'neon' || lane) for (const side of lane ? [-1] : [-1, 1]) for (let z = z0 + 17; z < z0 + L - 16; z += 27) {
      const x = side * (lane ? face - 0.5 : zone.half + 1.5); put('pole', z, side, Math.abs(x));
      if (z + 27 < z0 + L - 16) for (let c = 0; c < 17; c++) { const top = c < 7, y = top ? 8.2 + (c % 2) * 0.85 : 5.3 + r() * 1.5, dx = top ? (c / 6 - 0.5) * 2.1 : (r() - 0.5) * 0.7, sag = top ? 0.45 + r() * 0.3 : 0.5 + r() * 0.95; wires.push({ a: [x + dx, y, z, sag], b: [x + dx * (top ? 1 : -0.4), y + (top ? 0 : (r() - 0.5) * 0.5), z + 27, top ? 0.013 : 0.012 + r() * 0.022], c: [...cord, 0] }); }
      for (let c = 0; c < 3; c++) wires.push({ a: [x, 5.6 + r() * 2, z, 0.5], b: [side * face, 4 + r() * 5, z + (r() - 0.5) * 9, 0.012], c: [...cord, 0] });
    }
    if (id === 'skytrain') { // one line the length of the avenue: it runs on over every junction but the first and the last
      const runs = (e: End) => e.node.arms.filter((q) => q?.zone.id === 'skytrain').length > 1, n = Math.round(L / 30), len = L / n; for (let k = runs(st.from) ? 0 : 1; k < (runs(st.to) ? n : n - 1); k++) { const s = (k + 0.5) * len; put('deck', z0 + s, 1, 0, { s: [len / 30, 1, 1] }); put('pier', z0 + s, 1, 0); for (const q of [-1, 1]) light(q * 1.6, 8.9, z0 + s, 0.6, [0.5, 0.66, 0.8]); }
    }
    for (const q of w.over) if (q.under === st) { // the expressway overhead: made for this one crossing, so it runs the way the real one does
      const name = `over${w.over.indexOf(q)}`, m = new Mesh(), o = st.at(q.s), cs = Math.cos(o.yaw), sn = Math.sin(o.yaw), row: V[][] = []; for (let d = -72; d <= 72; d += 6) { const p = q.by.at(q.at + d), c = Math.cos(p.yaw), e = Math.sin(p.yaw), at = (x: number, y: number): V => { const X = p.x + c * x - o.x, Z = p.z - e * x - o.z; return [-(X * sn + Z * cs), p.y - o.y + y, -(X * cs - Z * sn)]; }; row.push([at(-8.6, -1.5), at(-8.6, 1), at(-8.2, 1), at(-8.2, 0), at(8.2, 0), at(8.2, 1), at(8.6, 1), at(8.6, -1.5), at(3, -2.5), at(-3, -2.5)]); }
      for (let k = 1; k < row.length; k++) { const A = row[k - 1], B = row[k]; for (let j = 0; j < 10; j++) { const n = (j + 1) % 10; m.quad(A[j], B[j], B[n], A[n], M.concrete, 0, 6, 3); } if (k % 2) for (const j of [1, 6]) { const h = (v: V, y: number): V => [v[0], v[1] + y, v[2]]; m.quad(h(A[j], 0), h(B[j], 0), h(B[j], 0.07), h(A[j], 0.07), M.strip, 1); } }
      for (const d of [-26, 26]) { const p = q.by.at(q.at + d), X = p.x - o.x, Z = p.z - o.z, x = -(X * sn + Z * cs), z = -(X * cs - Z * sn); m.lathe(x, z, [[1.5, 0], [1.35, 0.5], [1.2, p.y - 4], [3.6, p.y - 2.3]], 12, M.concrete); }
      meshes[name] = m; put(name, z0 + q.s, 1, 0, { seed: 0.5 }); for (const x of [-11, 0, 11]) light(x, q.by.at(q.at).y - 2.8, z0 + q.s, 0.9, [1, 0.62, 0.28]); glow(z0 + q.s, -1, [1, 0.62, 0.3], 0.7, 9); glow(z0 + q.s, 1, [1, 0.62, 0.3], 0.7, 9);
    }
    if (deep) { const n = Math.ceil((L - 2 * TUBE) / 20), len = (L - 2 * TUBE) / n; put('mouth', z0 + TUBE, 1, 0); put('mouth', z0 + L - TUBE, -1, 0); for (let k = 0; k < n; k++) { const z = z0 + TUBE + (k + 0.5) * len; put('tube', z, 1, 0, { s: [len / 20 + 0.004, 1, 1] }); for (const s of [-1, 1]) glow(z, s, [1, 0.62, 0.3], 0.75, 9); } }
    if (span) {
      for (let s = 53; s < L - 48; s += 10) for (const q of [-1, 1]) { put('rail', z0 + s, q, 8.1); glow(z0 + s, q, [1, 0.62, 0.22], 0.34, 5); }
      if (id === 'bridge') { const P = L / 2, h = (s: number) => rise(id, s, L); put('pylon', z0 + P, 1, 0);
      for (let q = -13; q <= 13; q++) if (q) for (const s of [-1, 1]) { const at = P + q * 12.5; wires.push({ a: [s * 7.9, 0.9, z0 + at, h((at + P) / 2) - (h(at) + h(P)) / 2 + 0.25], b: [s * 0.8, 50 + Math.abs(q) * 0.85, z0 + P, 0.055], c: [0.42, 0.27, 0.11, 1] }); light(s * 7.9, 1.2, z0 + at, 0.8, [1, 0.62, 0.2]); } }
    }
    if (id === 'milk' || id === 'heat') { // its name over both ends, and light strung across the whole length of it
      const milk = id === 'milk', arch = milk ? 'archMilk' : 'archHeat', gap = milk ? 7.5 : 15; for (const [s, e] of [[st.from.main ? 19 : 17, 1], [L - (st.to.main ? 19 : 17), -1]]) { put(arch, z0 + s, e, 0); for (const q of [-1, 1]) glow(z0 + s, q, milk ? [1, 0.7, 0.95] : [1, 0.52, 0.13], 0.9, 6); }
      for (let s = 27; s < L - 24; s += gap) { put(milk ? 'milkway' : 'ember', z0 + s, 1, 0); for (const q of [-1, 1]) glow(z0 + s, q, milk ? [1, 0.8, 0.98] : [1, 0.5, 0.12], milk ? 0.42 : 0.55, milk ? 5 : 8); light(0, milk ? 5.9 : 6.9, z0 + s, milk ? 4.2 : 6, milk ? [0.13, 0.09, 0.13] : [0.19, 0.095, 0.02]); }
    }
    if (id === 'market') { const at = here.find((q) => q.p.kind === 'market'); for (const [z, e] of [[z0 + (st.from.main ? 19 : 17), 1], ...(at ? [[at.z, 1]] : []), [z0 + L - (st.to.main ? 19 : 17), -1]]) { put('archMarket', z, e, 0, { seed: 0.7, paint: PAINT[0] }); for (const q of [-1, 1]) glow(z, q, [1, 0.74, 0.3], 0.8, 5); } }
    if (id === 'neon' && st.a.id !== 'laneNorth') put('gate', z0 + (st.from.main ? 26 : 24), 1, 0); // the lantern gate into Chinatown
    // signals: a mast on the far corner, one near you
    for (const [e, end] of [[st.to, 1], [st.from, 0]] as const) { const out = e.cross + 1.1; put('mast', end ? z0 + L + out : z0 - out, end ? -1 : 1, zone.half + 0.9, { s: [end ? 1 : -1, 1, 1] }); }
  }

  /** who is out on the pavement, and what stands there */
  function life(st: Street, z: number, side: number, kind: Life, face: number, lane: boolean, neon: boolean, fruit = false) {
    const half = st.zone.half, walk = half + 0.75, room = face - half, out = face - 1.4 - (lane ? 0 : 0.4), q = r(), edge = Math.min(z - st.z0 - clear(st.from, side), st.z0 + st.L - clear(st.to, side) - z);
    const stand = (who: number[], n: number, near = 0) => { const w0 = Math.floor(r() * who.length); for (let c = 0; c < n; c++) (things.person ??= []).push({ a: [z - 1.9 + (c + 0.2 + r() * 0.6) * (3.8 / n), side, near || walk + r() * Math.max(0.2, room - 1.9), who[(w0 + c) % who.length] + 0.5], b: r() < 0.13 ? [1, 1, 1, 1] : [0.5 + r() * 0.7, 0.5 + r() * 0.65, 0.5 + r() * 0.7, 0], c: [0.16, r() < 0.5 ? 1 : -1, 0.94 + r() * 0.08, 1] }); };
    
    const park = (n: number) => { if (edge < 4) return; for (let b = 0; b < n; b++) parked.push({ x: side * (half + 1.3), z: z - 1.9 + b * 0.74, yaw: side * (Math.PI / 2 + 0.3 + (r() - 0.5) * 0.1), tone: r() }); };
    const hear = (k: Noise['kind'], y = 1.6) => noises.push({ kind: k, x: side * (face - 0.4), y, z, seed: r() });
    if (kind === 'spa') { hear('spa'); stand([13, 11, 3], 2, face - 0.75); if (r() < 0.6) stand([3, 13, 11], 1); else if (!lane) park(3); }
    else if (kind === 'bar') { hear('bar'); if (r() < 0.6) hear('crowd'); stand([0, 4, 3, 6, 1, 5, 2, 7], 3 + Math.floor(r() * 2));  light(side * (face - 0.6), 2.2, z, 2.6, [0, 1, 2].map((v) => (neon ? 0.09 : 0.07) * (r() < 0.5 ? [1, 0.12, 0.16] : [0.16, 0.42, 1])[v]) as V); }
    else if (kind === 'store') { hear('shop'); stand([9, 5, 7, 12, 10, 4], 2); if (!lane) park(5); light(side * (face - 0.3), 2.6, z, 4, [0.11, 0.125, 0.13]); }
    else if (kind === 'food') { hear('food', 1); if (st.zone.id === 'market' && Math.sin(z * 7.7) > -0.2) noises.push({ kind: 'crowd', x: side * (face - 1.6), y: 1.5, z: z + 1.5, seed: Math.abs(Math.sin(z * 3.1)) }); /* people buying, where people stand */ const t = r() < 0.55 ? 'stall0' : 'stall1'; if (!fruit || lane) { put(t, z + 0.4, side, lane ? face - 0.95 : out, { paint: r() < 0.5 ? [0.45, 0.05, 0.05] : [0.05, 0.2, 0.32] }); light(side * (face - 1.1), 2.05, z, 0.5, [0.9, 0.62, 0.3]); stand([11, 9, 12, 8], 1 + Math.floor(r() * 2)); } else { put('stall2', z, side, out, { paint: r() < 0.5 ? [0.5, 0.05, 0.05] : [0.06, 0.16, 0.4] }); stand([12, 9, 8], 2); } }
    else if (q < 0.5 && !lane) park(5); else if (q < 0.7) put('plants', z, side, face - 0.5); else stand([8, 10, 14, 15, 6], 1);
    if (st.zone.id === 'market') for (let j = 0; j < 2; j++) if (side > 0) { const zz = z + j * 2.3; wires.push({ a: [-face, 4.6 + r() * 0.8, zz, 0.75], b: [face, 4.6 + r() * 0.8, zz + r() * 2 - 1, 0.012], c: [0.06, 0.06, 0.07, 0] }); for (let b = 1; b < 9; b++) { const t = b / 9; light(-face + 2 * face * t, 4.9 - 3 * t * (1 - t), zz, 0.22, [0.6, 0.38, 0.17]); } }
    if (neon && side > 0 && r() < 0.62) { const y = 6.4 + r() * 1.6; wires.push({ a: [-face, y, z, 0.9], b: [face, y, z, 0.014], c: [0.08, 0.05, 0.05, 0] }); for (let b = 1; b < 8; b++) { const t = b / 8, yy = y - 3.6 * t * (1 - t) - 0.35, x = -face + 2 * face * t; (things.lantern ??= []).push({ a: [z, 1, x, r()], b: [1, 0.2, 0.1, 0], c: [yy, 1.25, 1.25, 1.25] }); light(x, yy, z, 0.8, [0.16, 0.02, 0.008]); } }
  }
  /** across the canal: houses on the water, their lights in it, long boats tied up below */
  function farBank(st: Street, side: number, i0: number, i1: number) {
    const x = st.zone.face + 15; let last = -1; for (let z = i0 + W / 2; z < i1 - W / 2; z += W + (r() < 0.2 ? 1.6 : 0)) { let k = [10, 6, 0, 7, 11, 5][Math.floor(r() * 6)]; if (k === last) k = 8; last = k; put(`house${k}`, z, side, x, { s: [1, 0.74 + r() * 0.24, 1], y: -0.2 }); put('wall', z, side, x - 1.6, { y: -1.3, s: [W / 5 + 0.1, 1.3, 1] }); if (r() < 0.6) put('plants', z + r() * 2, side, x - 1.1, { y: -0.1 }); light(side * (x - 1), 2.1, z, 0.7, r() < 0.7 ? [1, 0.6, 0.26] : [0.5, 0.8, 1]); }
    for (let z = i0 + 9; z < i1 - 8; z += 21) { const y = 5.4; wires.push({ a: [side * (st.zone.face - 0.3), y, z, 0.9], b: [side * (x - 0.2), y, z + 1, 0.013], c: [0.07, 0.06, 0.05, 0] }); for (let b = 1; b < 8; b++) { const t = b / 8; light(side * (st.zone.face - 0.3 + (x - st.zone.face) * t), y - 3.6 * t * (1 - t) - 0.1, z + t, 0.5, [0.9, 0.5, 0.2]); } }
  }
  /** the pier, or the way down to the beach, at its own spot: the wall opens for it, the palm that stood there goes, and nothing is parked across it. It draws on none of the city's dice, so nothing else moves */
  function landing(st: Street, side: number, z: number, pier: boolean) {
    const face = st.zone.face, half = pier ? 2.4 : 2.2, x = face - 0.25, walls = things.parapet.filter((t) => t.a[1] === side && Math.abs(t.a[0] - z) < 2.5 + half); things.parapet = things.parapet.filter((t) => !walls.includes(t));
    const lo = Math.min(...walls.map((t) => t.a[0])) - 2.5, hi = Math.max(...walls.map((t) => t.a[0])) + 2.5; for (const [a, b] of [[lo, z - half], [z + half, hi]]) if (b - a > 0.3) put('parapet', (a + b) / 2, side, x, { s: [(b - a) / 5, 1, 1], seed: 0.4, paint: PAINT[0] });
    for (const k of ['palm', 'stall0', 'stall1']) things[k] = (things[k] ?? []).filter((t) => !(t.a[1] === side && Math.abs(t.a[0] - z) < 4.6)); for (let k = parked.length - 1; k >= 0; k--) if (Math.sign(parked[k].x) === side && Math.abs(parked[k].z - z) < 4.6) parked.splice(k, 1);
    put(pier ? 'jetty' : 'beachGate', z, side, x, { seed: 0.31, paint: [0.62, 0.12, 0.1] }); glow(z, side, pier ? [0.7, 0.85, 1] : [1, 0.86, 0.6], 1.1, 6); noises.push({ kind: 'sea', x: side * (face + (pier ? 5 : 12)), y: -0.5, z, seed: 0.4 });
    if (pier) { for (let d = 3; d <= 45; d += 3) for (const s of [-1, 1]) if ((d / 3 - 1 + (s > 0 ? 1 : 0)) % 2 === 0) light(side * (x + d), 2.5, z - side * s * 1.38, 1.1, [0.95, 0.66, 0.36]); light(side * (x + 49), 2.9, z, 4.5, [0.6, 0.4, 0.2]); }
    else for (const d of [2.9, 6.8]) for (let k = -13; k <= 13; k += 3.25) light(side * (x + d), sandAt(d) + 2.6, z + k, 0.7, [0.7, 0.46, 0.22]);
  }
  /** the seafront: a promenade with palms, a low wall, then sand and black water with the squid boats' green lights far out */
  function shore(st: Street, side: number, i0: number, i1: number) {
    const face = st.zone.face, sea = SEA(st.zone.id), up = (z: number) => rise(st.zone.id, z - st.z0, st.L); let q = 0;
    for (let z = i0 + 2.5; z < i1 - 1; z += 5) { put('parapet', z, side, face - 0.25); q++; if (sea ? q % 2 : q % 3 === 1) put(sea ? 'palm' : 'plants', z + r() * 2, side, sea ? face - 1.6 + r() * 0.5 : face - 1, { s: [1, 0.85 + r() * 0.4, 1] }); if (q % 5 === 2) noises.push({ kind: sea ? 'sea' : 'water', x: side * (face + (sea ? 16 : 2)), y: sea ? 0 : -1, z, seed: r() }); // the sea on its own side, or the river against its wall
     
      const p = r(); if (p < 0.3) for (let c = 0; c < 2 + r() * 2; c++) (things.person ??= []).push({ a: [z - 1.5 + c * 0.9 + r() * 0.4, side, st.zone.half + 0.9 + r() * 1.6, [8, 10, 14, 15, 6, 0, 3, 5][Math.floor(r() * 8)] + 0.5], b: r() < 0.16 ? [1, 1, 1, 1] : [0.5 + r() * 0.7, 0.5 + r() * 0.65, 0.5 + r() * 0.7, 0], c: [0.16, r() < 0.5 ? 1 : -1, 0.94 + r() * 0.08, 1] }); else if (p < 0.5) for (let b = 0; b < 5; b++) parked.push({ x: side * (st.zone.half + 1.2), z: z - 1.9 + b * 0.74, yaw: side * (Math.PI / 2 + 0.3), tone: r() }); else if (p < 0.6) { put(r() < 0.5 ? 'stall0' : 'stall1', z, side, face - 1.7, { paint: [0.45, 0.05, 0.05] }); light(side * (face - 1.9), 2.05, z, 0.5, [0.9, 0.62, 0.3]); glow(z, side, [1, 0.66, 0.34], 0.7); noises.push({ kind: 'food', x: side * (face - 1.7), y: 1, z, seed: r() }); }
      if (q % 2 === 0) { light(side * (face - 0.25), 1.12, z, 0.7, [0.7, 0.5, 0.26]); glow(z, side, [1, 0.7, 0.4], 0.26, 4); } }
    if (sea) for (let k = 0; k < 26; k++) { const z = i0 + r() * (i1 - i0), d = 70 + r() * 230, green = d > 170; light(side * d, (green ? 1.4 : 1.8 + r() * 2.5) - up(z), z, green ? 3.4 : 1.3, green ? [0.05, 0.95, 0.42] : r() < 0.7 ? [1, 0.66, 0.32] : [1, 0.2, 0.12], green && r() < 0.4); }
  }

  /** one place at a time. Forty doors in a row all playing at once is only noise, and noise is what sounds random: so along each
   *  side a door is heard only when it stands clear of the last one, left and right take turns, and two of a kind never follow
   *  each other when there is something else to hear. Where you can ride to is always heard. People are heard where they have
   *  a bar or a kitchen to stand at. Nothing is moved: what you hear is always the door it comes from. */
  function spaced() {
    const keep = new Set<Noise>(), door = (n: Noise) => !['sea', 'water', 'crowd', 'temple'].includes(n.kind), KINDS: Partial<Record<Place['kind'], Noise['kind']>> = { spa: 'spa', bar: 'bar', coffee: 'coffee', pharmacy: 'pharmacy', hotel: 'hotel', market: 'food', restaurant: 'food' };
    for (const st of w.streets.filter((q) => q.dir > 0)) {
      const mine = noises.filter((n) => n.z > st.z0 - 1 && n.z < st.z0 + st.L + 1), doors = mine.filter(door), gap = ['market', 'milk'].includes(st.zone.id) ? 19 : ['soi', 'hill', 'river', 'canal', 'beach'].includes(st.zone.id) ? 46 : ['neon', 'heat'].includes(st.zone.id) ? 31 : 44, held: Noise[] = [];
      for (const p of all) if (p.street.base === st) { const z = p.street.z(p.s), side = p.street.dir > 0 ? -1 : 1, n = doors.filter((q) => Math.sign(q.x) === side && q.kind === KINDS[p.kind] && Math.abs(q.z - z) < 12).sort((x, y) => Math.abs(x.z - z) - Math.abs(y.z - z))[0]; if (n) held.push(n); }
      const free = (n: Noise) => held.every((h) => Math.abs(h.z - n.z) >= (Math.sign(h.x) === Math.sign(n.x) ? gap : gap * 0.5)), before = (n: Noise) => held.filter((h) => h.z < n.z).sort((x, y) => y.z - x.z).slice(0, 2).map((h) => h.kind), after = (n: Noise) => held.filter((h) => h.z > n.z).sort((x, y) => x.z - y.z)[0]?.kind;
      for (let k = 0; k < doors.length; k++) { const n = doors[k]; if (!free(n)) continue; const near = doors.filter((q) => q.z >= n.z && q.z < n.z + gap * 0.5 && free(q)), cost = (q: Noise) => (before(q)[0] === q.kind ? 3 : before(q)[1] === q.kind ? 1.4 : 0) + (after(q) === q.kind ? 1.4 : 0) + (q.z - n.z) / gap; held.push(near.reduce((x, y) => (cost(y) < cost(x) ? y : x), n)); }
      if (['soi', 'hill', 'river', 'canal', 'beach'].includes(st.zone.id)) for (const n of mine) if (door(n) || n.kind === 'crowd') n.size = 0.4; // small places on quiet streets
      for (const n of held) keep.add(n); for (const n of mine) if (!door(n) && (n.kind !== 'crowd' || held.some((h) => (h.kind === 'bar' || h.kind === 'food') && Math.sign(h.x) === Math.sign(n.x) && Math.abs(h.z - n.z) < 3))) keep.add(n);
    }
    const left = noises.filter((n) => keep.has(n)); noises.length = 0; noises.push(...left);
  }

  // light spills a little way past the ends, into the junctions
  for (const st of w.streets.filter((s) => s.dir > 0)) for (const row of [0, 1]) for (const [at, way] of [[st.z0 + 13, -1], [st.z0 + st.L - 13, 1]]) { const i = Math.round(at / 2), base = [0, 1, 2].map((a) => (raw[(row * STRIP + i) * 3 + a] + raw[(row * STRIP + i - way * 2) * 3 + a]) / 2); for (let q = 1; q < 16; q++) for (let a = 0; a < 3; a++) { const n = (row * STRIP + i + way * q) * 3 + a; raw[n] = Math.max(raw[n], base[a] * Math.exp(-q * 0.05)); } }
  for (let i = 0; i < STRIP * 2; i++) { for (let a = 0; a < 3; a++) strip[i * 4 + a] = Math.min(255, raw[i * 3 + a] * 105); strip[i * 4 + 3] = 255; }
  for (const k in things) things[k].sort((a, b) => a.a[0] - b.a[0]);
  // nobody stands next to themselves
  const CAST = [[0, 4, 3, 6, 1, 5, 2, 7], [11, 13, 3, 9, 12, 8], [8, 10, 14, 15, 6]], recent: { who: number; z: number; side: number }[] = []; const SAME = [0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 7, 3]; // the same person in another pose or jacket
  for (const p of things.person ?? []) { const near = (who: number) => recent.some((q) => SAME[q.who] === SAME[who] && q.side === p.a[1] && p.a[0] - q.z < 9); let who = Math.floor(p.a[3]); if (near(who)) { const own = [...(CAST.find((c) => c.includes(who)) ?? CAST[0]), ...CAST[0], 8, 14], from = own.indexOf(who); for (let q = 1; q < own.length; q++) if (!near(own[(from + q) % own.length])) { who = own[(from + q) % own.length]; break; } p.a[3] = who + 0.5; } recent.push({ who, z: p.a[0], side: p.a[1] }); if (recent.length > 40) recent.shift(); }
  // and no bike is parked through a pole
  const posts = (things.pole ?? []).map((q) => ({ z: q.a[0], x: q.a[1] * q.a[2] })), lampposts = (things.lamp ?? []).map((q) => ({ z: q.a[0], x: q.a[1] * q.a[2] })), clearOf = parked.filter((b) => ![...posts, ...lampposts].some((q) => Math.abs(q.x - b.x) < 1.6 && Math.abs(q.z - b.z - (q.x - b.x) * Math.cos(b.yaw) / Math.max(0.3, Math.abs(Math.sin(b.yaw))) * Math.sign(Math.sin(b.yaw))) < 0.62)); parked.length = 0; parked.push(...clearOf);
  lights.sort((a, b) => a.z - b.z); wires.sort((a, b) => a.a[2] - b.a[2]); parked.sort((a, b) => a.z - b.z); noises.sort((a, b) => a.z - b.z); spaced();
  return { meshes, things, lights, wires, strip, parked, noises };
}
