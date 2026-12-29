import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { girth, rig, type Bone, type Person } from '../people/move';
import { unpackPlace, unpackTurn } from './club.crowd';
import { CAST, FRAMES, PAGES, record, THINGS } from './club.dance';
import { aim, Club, type ClubView, type Prog } from './club.gl';
import { DIGITS, HIGH, LIMBS } from './club.moves';
import { SOURCES, unpack, unpackCast, unpackPiece } from './club.pack';
import { mirror } from './club.place';
import { walk } from './club.walk';

const pub = join(process.cwd(), 'public/packs'), open = (n: string) => { const b = inflateRawSync(readFileSync(join(pub, n))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; }, first = open('club/first.bin'), rest = open('club/rest.bin'), crowd = open('club/crowd.bin'), cast = unpackCast(crowd);
type Seen = { room: { light: boolean; seen: boolean }[]; light: Uint8Array; inView: Uint8Array };
/** a graphics chip that draws nothing */
const chip = () => new Proxy({}, { get: (_, k) => (typeof k === 'string' && /^[A-Z0-9_]+$/.test(k) ? 1000 : () => ({})) }) as unknown as WebGL2RenderingContext;
const view = (t: number, phone?: boolean): ClubView => { const s = walk(t), fov = s.fov[1], refl = { fb: {}, t: {}, w: 510, h: 1104 }; return { vp: aim(s.turn, s.rise, fov, 360 / 780), eye: s.eye, fb: null, w: 1019, h: 2207, fov, refl, sheets: {}, t, door: s.door, cloth: s.cloth, close: 0, wet: mirror(null, s.eye, 0).wet, phone }; };
const club = async () => { const was = globalThis.fetch; globalThis.fetch = (async (u: string) => new Response(readFileSync(join(pub, 'club', String(u).split('/').pop()!)))) as typeof fetch; const c = new Club(chip(), (_v, _f, n) => ({ p: n, u: {} }) as unknown as Prog, `/club${Math.random()}/`); for (let i = 0; i < 400 && !c.ready && !c.sorry; i++) { c.draw(view(5, true)); await new Promise((r) => setTimeout(r, 20)); } globalThis.fetch = was; expect(c.sorry).toBe(''); expect(c.ready).toBe(true); return c; };

describe('the club on a phone', () => {
  it('the three files were made from the club as it is now (node scripts/club-pack.mjs)', () => {
    const made = createHash('sha256').update(SOURCES.map((f) => readFileSync(join(process.cwd(), 'src/night/rooms', f), 'utf8').replace(/\r/g, '')).join('\n')).digest('hex').slice(0, 16);
    for (const b of [first, rest, crowd]) expect(unpack<{ made: string }>(b).words.made).toBe(made);
  });
  it('is small enough: the crowd under 10 MB on the graphics chip, the way in under 1 MB to fetch', () => {
    expect(cast.v.byteLength + cast.i.byteLength + cast.moves.byteLength + cast.hands.byteLength + cast.faces.byteLength * 1.34).toBeLessThan(10 * 2 ** 20); expect(statSync(join(pub, 'club/first.bin')).size).toBeLessThan(1e6); expect(unpackPiece(first).parts.length + unpackPiece(rest).parts.length).toBeGreaterThan(30); expect(cast.looks.length).toBe(PAGES.length);
  });
  it('never asks for more than 450,000 triangles or 150 draws, anywhere on the walk', async () => {
    const c = await club(); let tris = 0, draws = 0; for (let t = 0; t < 120; t += 0.5) for (let q = 0; q < 3; q++) { c.draw(view(t + q / 60, true)); tris = Math.max(tris, c.stats.tris); draws = Math.max(draws, c.stats.draws); } expect(tris).toBeLessThanOrEqual(450000); expect(draws).toBeLessThanOrEqual(150);
  });
  it('changes its level only for what is out of the picture', async () => {
    const c = await club(), s = c as unknown as Seen; c.pace.phone = false; c.pace.tick = () => {}; s.light.fill(0); s.room.forEach((q) => { q.light = false; }); for (let i = 0; i < 3; i++) c.draw(view(45)); expect([...s.light].every((q) => !q)).toBe(true); c.pace.phone = true; const seen = new Set<number>(); let late = 0;
    for (let t = 45; t < 75; t += 0.25) { const was = [...s.light], room = s.room.map((q) => q.light); c.draw(view(t)); s.light.forEach((q, i) => { if (s.inView[i]) expect(q).toBe(was[i]); else seen.add(i); }); s.room.forEach((q, i) => { if (q.seen) expect(q.light).toBe(room[i]); }); late = [...s.light].filter(Boolean).length; }
    expect(late).toBeGreaterThan(150);
  });
  it('everybody moves as they did before it was made small: within 4 mm on average, a centimetre at the worst', () => {
    const who = CAST.findIndex((q) => q[0] === 'noi'), page = PAGES.findIndex((p) => p.who === who), raw = open('people/noi.bin'), hl = new Uint32Array(raw, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl))) as { lod: { v: number; nv: number }[]; bones: Bone[] }, one = (JSON.parse(readFileSync(join(pub, 'people/index.json'), 'utf8')) as { name: string; person: Person; shoe: never }[]).find((q) => q.name === 'noi')!, L = h.lod[h.lod.length - 2], d = new DataView(raw, 4 + hl + L.v, L.nv * 28), flat = new Float32Array(L.nv * 11);
    for (let i = 0; i < L.nv; i++) { for (let a = 0; a < 3; a++) flat[i * 11 + a] = (d.getInt16(i * 28 + a * 2, true) / 32767) * 2.2; for (let a = 0; a < 4; a++) { flat[i * 11 + 3 + a] = d.getUint8(i * 28 + 20 + a); flat[i * 11 + 7 + a] = d.getUint8(i * 28 + 24 + a) / 255; } }
    const W = (h.bones.length + THINGS) * 12, out = new Float32Array(W * FRAMES); record(one.person, rig(h.bones, 0, girth(h.bones, flat, 11, 3, 7)), one.shoe, PAGES[page], page * 17 + 5, out);
    type Q = number[]; const spin = (q: Q, v: number[]) => { const x = 2 * (q[1] * v[2] - q[2] * v[1]), y = 2 * (q[2] * v[0] - q[0] * v[2]), z = 2 * (q[0] * v[1] - q[1] * v[0]); return [v[0] + q[3] * x + q[1] * z - q[2] * y, v[1] + q[3] * y + q[2] * x - q[0] * z, v[2] + q[3] * z + q[0] * y - q[1] * x]; }, finger = /^(index|middle|ring|pinky|thumb)_/, limb = h.bones.map((_, i) => i).filter((i) => !finger.test(h.bones[i].name)), digit = h.bones.map((_, i) => i).filter((i) => finger.test(h.bones[i].name)), body = cast.bodies[who]; let sum = 0, n = 0, most = 0, hand = 0;
    for (let f = 0; f < FRAMES; f += 7) for (let i = 0; i < L.nv; i += 61) { const v = [flat[i * 11], flat[i * 11 + 1], flat[i * 11 + 2]], a = [0, 0, 0], b = [0, 0, 0]; let inHand = false; for (let k = 0; k < 4; k++) { const w = flat[i * 11 + 7 + k], q = flat[i * 11 + 3 + k]; if (!w) continue; const o = f * W + q * 12; for (let r = 0; r < 3; r++) a[r] += w * (out[o + r * 4] * v[0] + out[o + r * 4 + 1] * v[1] + out[o + r * 4 + 2] * v[2] + out[o + r * 4 + 3]);
      const get = (l: number) => { const m = (page * FRAMES * LIMBS + f * LIMBS + l) * 2; return [unpackTurn(cast.moves[m]), unpackPlace(cast.moves[m + 1])]; }, D = digit.indexOf(q), at = D < 0 ? limb.indexOf(q) : LIMBS + D, rest_ = body.rest.slice(at * 3, at * 3 + 3), v0 = v.map((x, r) => x - rest_[r]); let p: number[]; if (D < 0) { const [t, j] = get(at); p = spin(t, v0).map((x, r) => x + j[r]); } else { inHand = true; const [t, j] = get(D < DIGITS / 2 ? 8 : 12), m = (page * DIGITS + D) * 2, g = unpackPlace(cast.hands[m + 1]), s = spin(unpackTurn(cast.hands[m]), v0).map((x, r) => x + (g[r] - (r === 2 ? HIGH / 2 : 0)) / 4); p = spin(t, s).map((x, r) => x + j[r]); } for (let r = 0; r < 3; r++) b[r] += w * p[r]; }
      const e = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (inHand) hand = Math.max(hand, e); else { sum += e; n++; most = Math.max(most, e); } }
    expect(sum / n).toBeLessThan(0.004); expect(most).toBeLessThan(0.01); expect(hand).toBeLessThan(0.04);
  });
});
