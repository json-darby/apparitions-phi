// The club as three files (public/packs/club), made by scripts/club-pack.mjs: what you see from the door, the rest of the
// room, and the crowd. A phone only unpacks them; working them out takes half a minute there, and gives the same thing.
import type { ClubMesh, ClubPart } from './club';
import type { Cast } from './club.crowd';

/** changes to any of these mean the files have to be made again: `node scripts/club-pack.mjs` (club.test.ts says so) */
export const SOURCES = ['club.ts', 'club.dance.ts', 'club.crowd.ts', 'club.moves.ts', 'club.pack.ts', 'kit.ts', 'parts.ts'];
/** in sight from the passage: loaded and shown first. The rest is small things, and comes while the cloth is still shut */
const EARLY = /^(street|door|passage|floor|pit|walls|roof|gallery|bridge|backbar|red|decks|terrace)/;
type Arrays = Record<string, ArrayBufferView>;
/** [how long the words are][words][numbers, each on a multiple of four] */
export function pack(words: unknown, arrays: Arrays): Uint8Array { let at = 0; const list = Object.entries(arrays).map(([name, a]) => { const o = { name, type: a.constructor.name, at, n: (a as Uint8Array).length }; at += (a.byteLength + 3) & ~3; return o; }), text = new TextEncoder().encode(JSON.stringify({ words, list })), head = (4 + text.length + 3) & ~3, out = new Uint8Array(head + at); new DataView(out.buffer).setUint32(0, text.length, true); out.set(text, 4); list.forEach((q) => { const a = arrays[q.name]; out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), head + q.at); }); return out; }
const TYPES = { Uint8Array, Uint16Array, Uint32Array, Int16Array, Float32Array };
export function unpack<T>(buf: ArrayBuffer): { words: T; arrays: Arrays } { const n = new DataView(buf).getUint32(0, true), { words, list } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { words: T; list: { name: string; type: keyof typeof TYPES; at: number; n: number }[] }, head = (4 + n + 3) & ~3; return { words, arrays: Object.fromEntries(list.map((q) => [q.name, new TYPES[q.type](buf, head + q.at, q.n)])) }; }

export interface Piece { v: Uint8Array; i: Uint32Array; parts: ClubPart[] }
/** the room in two pieces, each with only its own corners, and no corner kept twice */
export function halves(m: ClubMesh): [Piece, Piece] {
  const src = new Uint32Array(m.v), N = 7, cut = (want: boolean): Piece => { const seen = new Map<string, number>(), v: number[] = [], i: number[] = [], parts: ClubPart[] = [], put = (q: number) => { const o = q * N, key = `${src[o]},${src[o + 1]},${src[o + 2]},${src[o + 3]},${src[o + 4]},${src[o + 5]},${src[o + 6]}`; let k = seen.get(key); if (k === undefined) { k = v.length / N; seen.set(key, k); for (let a = 0; a < N; a++) v.push(src[o + a]); } return k; }; const mine = m.parts.filter((p) => EARLY.test(p.name) === want); for (const p of mine) { const from = i.length; for (let t = 0; t < p.least[0]; t++) i.push(put(m.i[p.from + t])); parts.push({ ...p, from, glass0: 0 }); } mine.forEach((p, k) => { parts[k].glass0 = i.length; for (let t = 0; t < p.glass; t++) i.push(put(m.i[p.glass0 + t])); }); const V = Uint32Array.from(v); return { v: new Uint8Array(V.buffer), i: Uint32Array.from(i), parts }; };
  return [cut(true), cut(false)];
}
export const packPiece = (p: Piece, made: string) => pack({ parts: p.parts, made }, { v: p.v, i: p.i });
export const unpackPiece = (b: ArrayBuffer): Piece => { const { words, arrays } = unpack<{ parts: ClubPart[] }>(b); return { parts: words.parts, v: arrays.v as Uint8Array, i: arrays.i as Uint32Array }; };
export const packCast = (c: Cast, made: string) => pack({ bodies: c.bodies, looks: c.looks, made }, { v: c.v, i: c.i, moves: c.moves, hands: c.hands, faces: c.faces });
export const unpackCast = (b: ArrayBuffer): Cast => { const { words, arrays } = unpack<Pick<Cast, 'bodies' | 'looks'>>(b); return { ...words, v: arrays.v as Uint8Array, i: arrays.i as Uint16Array, moves: arrays.moves as Uint32Array, hands: arrays.hands as Uint32Array, faces: arrays.faces as Uint16Array }; };

const files = new Map<string, Promise<ArrayBuffer>>();
/** the three files. Fetched once; whoever takes them has the only copy, so that nothing stays in memory twice */
export function packs(from: string) {
  const get = (n: string) => { const url = `${from}${n}.bin`; let p = files.get(url); if (!p) { p = fetch(url).then((r) => { if (!r.ok || !r.body) throw new Error(`${n}.bin: ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); }); p.catch(() => files.delete(url)); files.set(url, p); } return p; }, first = get('first'), rest = get('rest'), crowd = get('crowd');
  const take = <T>(n: string, p: Promise<ArrayBuffer>, f: (b: ArrayBuffer) => T) => ({ then: (a: (v: T) => void, b: (e: unknown) => void) => { p.then((q) => { files.delete(`${from}${n}.bin`); a(f(q)); }, b); } });
  return { first: take('first', first, unpackPiece), rest: take('rest', rest, unpackPiece), crowd: take('crowd', crowd, unpackCast) };
}
