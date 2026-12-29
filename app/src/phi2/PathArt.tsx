// Who and what stands on the path, drawn by the app's own dot renderer (the look the portraits have), in the footprints' pale
// light: one person at the head of each level, above every footprint, and things from the street in the trail's bends. They
// gather out of the fog when they come into view, breathe, and now and then tear and thin before they settle. Every figure
// shares the one engine: one WebGL context, one animation loop, nothing drawn off screen, one still frame with reduced motion.
// Nothing is drawn until the picture is there, and nothing at all without WebGL: never a stand-in.
//
// In Thailand the head is the highest part of a person and the feet the lowest, so a face is never beside, below or in front
// of a footprint. Shrines and temples get the same respect: they are not things to walk round, so they are not used here.

import { useState } from 'react';
import { DotCanvas } from '../anim/DotCanvas';
import { dotPx, type DotScene, type Engine, type FrameCtx, type GL } from '../anim/gl/engine';
import { drawCloud, FINE, PLAIN } from '../anim/gl/draw';
import { FACE_ROWS, blinkAmount, fitScale, hashStr, hexToRgb, smooth } from '../anim/core/math';
import { loadManifest, loadPair } from '../anim/packs';
import { PortraitSet } from '../anim/sources/faceScene';
import { tinted, useFaceTint } from '../anim/tint';
import type { Expression } from '../anim/core/looks';
import type { Box } from './trailmap';
import { OUTLINES } from './outlines';

export interface GapArt {
  /** a cast id, or a thing: packs/path/<id>.webp with its depth, or the first frame of packs/soi/<id>.webp */
  id: string;
  person?: Expression;
  /** things: width / height of the picture, and how deep it is */
  aspect?: number;
  depth?: number;
  /** things cut from the street of things have no depth of their own */
  soi?: boolean;
  /** the light it is drawn in */
  colour: string;
}

const MOON = '#DDE4F2';

/** The person of each level: they stand at the head of its trail. */
export const PERSON: Record<number, GapArt> = Object.fromEntries(
  (['pim', 'ploy', 'mai', 'fah', 'nok'] as const).map((id, i) => [i + 1, { id, person: 'neutral', colour: MOON }]),
);
const thing = (id: keyof typeof OUTLINES, depth = 0): GapArt => ({ id, aspect: OUTLINES[id].aspect, depth, soi: !depth, colour: MOON });
/** What stands in the bends of each level's trail, from the top: one to know the level by, then what suits the lessons beside
 * it. Tried and left out: the fruit scales (their lamps read as temple domes), the clock (a lollipop) and the clothes (two
 * small things with a hole between them). */
export const THINGS: Record<number, GapArt[]> = {
  1: [thing('money'), thing('tuktuk', 0.5), thing('stall', 0.4)],
  2: [thing('stall', 0.4), thing('tuktuk', 0.5), thing('phone')],
  3: [thing('phone'), thing('stall', 0.4), thing('money')],
  4: [thing('tuktuk', 0.5), thing('stall', 0.4), thing('radio')],
  5: [thing('radio'), thing('money'), thing('stall', 0.4)],
};

/** Mean over a square round each point, r px each way. */
function around(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (a: Float32Array, n: number, m: number, step: number, line: number) => {
    const o = new Float32Array(a.length);
    for (let j = 0; j < m; j++) {
      let sum = 0;
      const at = (i: number) => a[j * line + Math.max(0, Math.min(n - 1, i)) * step];
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) { o[j * line + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
    return o;
  };
  return pass(pass(v, w, h, 1, w), h, w, w, 1);
}

/** The first of a street thing's four frames as the dot renderer likes its pictures: greys, every part with its own lights and
 * darks (as pipeline/phi2/path_art.py does for the others), and flat. */
const cuts = new Map<string, Promise<{ key: string; canvas: HTMLCanvasElement; w: number; h: number } | null>>();
function loadCut(id: string) {
  let p = cuts.get(id);
  if (!p) {
    p = new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      im.onerror = () => res(null);
      im.onload = () => {
        const w = Math.floor(im.naturalWidth / 4), h = im.naturalHeight, canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const g = canvas.getContext('2d', { willReadFrequently: true });
        if (!g) return res(null);
        g.drawImage(im, 0, 0, w, h, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h), o = d.data, v = new Float32Array(w * h), r = Math.round(Math.max(w, h) / 11);
        for (let i = 0; i < v.length; i++) v[i] = ((0.3 * o[i * 4] + 0.59 * o[i * 4 + 1] + 0.11 * o[i * 4 + 2]) / 255) * (o[i * 4 + 3] / 255);
        const mean = around(v, w, h, r), spread = around(v.map((x, i) => (x - mean[i]) ** 2), w, h, r), soft = around(v, w, h, 3);
        for (let i = 0; i < v.length; i++) {
          const own = 0.42 + (v[i] - mean[i]) / (0.09 + 2.6 * Math.sqrt(spread[i])) + 1.6 * (v[i] - soft[i]);
          o[i * 4] = 255 * Math.max(0, Math.min(1, 0.75 * own + 0.35 * v[i]));
          o[i * 4 + 1] = 128;
          o[i * 4 + 2] = 0;
        }
        g.putImageData(d, 0, 0);
        res({ key: `path-cut|${id}`, canvas, w, h });
      };
      im.src = `${import.meta.env.BASE_URL}packs/soi/${id}.webp`;
    });
    cuts.set(id, p);
  }
  return p;
}

/** CSS px between rows of dots: finer than a portrait on a talk screen, because these are small. Never under PITCH_PX screen
 * pixels, or the rows beat against the screen's own on a plain desktop display. */
const PITCH = 1.7;
const PITCH_PX = 3;
/** things are all thin poles, rails and roof tiles: they need finer rows than a face, and more light */
const THING_PITCH = 1.3;
const THING_PITCH_PX = 2.4;
const THING_GAIN = 1.7;
const GATHER_S = 2.4;
/** how loose the dots start: they come out of the figure's own shape, never across the footprints beside it */
const LOOSE = 0.3;

class GapScene implements DotScene {
  readonly portrait = true;
  art: GapArt = PERSON[1];
  colour = MOON;
  private eng: Engine | null = null;
  private id = '';
  private token = 0;
  private face: PortraitSet | null = null;
  private key: string | null = null;
  private from = -1;

  private load(c: FrameCtx) {
    this.drop(c.eng);
    const { eng, inst } = c, { id, person } = this.art, tok = ++this.token;
    this.id = id;
    if (person)
      void loadManifest().then((m) => {
        if (tok !== this.token || !m.people[id]) return;
        this.face = new PortraitSet(id, m);
        this.face.want(person, eng, inst);
        this.face.want('closed', eng, inst);
        inst.invalidate();
      });
    else
      void (this.art.soi ? loadCut(id) : loadPair({ image: `path/${id}.webp`, depth: `path/${id}.depth.webp` })).then((p) => {
        if (!p || tok !== this.token) return;
        eng.acquireTex(p.key, () => p.canvas, p.w, p.h);
        this.key = p.key;
        inst.invalidate();
      });
  }

  frame(c: FrameCtx): boolean {
    const { eng } = c, A = this.art;
    this.eng = eng;
    if (A.id !== this.id) this.load(c);
    const key = A.person ? this.face?.keys[A.person] : this.key;
    const tex = key ? eng.tex(key) : null;
    if (!tex) return false; // still loading: an empty canvas, drawn again when the picture arrives
    if (this.from < 0) this.from = c.t;
    const t = c.still ? 1.3 : c.t, lt = c.t - this.from, seed = hashStr(A.id);

    // out of the fog, then a slow breath; every twenty seconds or so it loses hold of itself for a moment
    const gat = c.still ? 1 : smooth(0, GATHER_S, lt);
    const slip = c.still ? 0 : Math.pow(Math.max(0, Math.sin((lt / 21 + seed) * Math.PI * 2)), 14) * smooth(4, 8, lt);
    const breath = c.still ? 0 : Math.sin(t * 1.1 + seed * 6);
    const yaw = c.still ? 0.04 : 0.1 * Math.sin(t * 0.29 + seed * 6) + 0.05 * Math.sin(t * 0.17);
    const aspect = A.person ? 1 : A.aspect!;
    const fit = fitScale(c.w / c.h, aspect, 'contain');
    // on an ordinary computer screen it is drawn at twice the size and scaled down: the spacing is still in screen pixels
    const over = Math.max(1, c.h / c.cssH / (devicePixelRatio || 1));
    const ny = Math.max(48, Math.min(A.person ? 170 : 220, Math.round((c.h * fit[1]) / Math.max((A.person ? (over > 1.5 ? 3 / FACE_ROWS.closer : PITCH_PX) : THING_PITCH_PX) * over, ((A.person ? PITCH : THING_PITCH) * c.h) / c.cssH) / (c.quality >= 2 ? 1 : 1.25))));
    const common = {
      a: tex.tex, ra: PLAIN, floor: 0.14, nx: Math.round(ny * 2 * aspect), ny, aspect, fit, pt: dotPx(ny, fit[1], c.h) * 0.62, colour: hexToRgb(this.colour), t, gat, near: LOOSE,
      clarity: 0.96 - 0.42 * slip, tear: 0.02 + 0.2 * (1 - gat) + 0.35 * slip, ...FINE,
      xf: [0, 0.01 * breath, 0, 1 + 0.005 * breath] as [number, number, number, number],
    };
    if (A.person) {
      // the portrait look, exactly as faceScene draws it
      const pic = this.face!.draw(eng, A.person, null, 0, c.still ? 0 : blinkAmount(t, seed));
      drawCloud(c, { ...common, rot: [yaw, 0.03 * Math.sin(t * 0.23), 0], foot: 1, ...pic, depth: this.face!.depth, slope: [0.06, 0.12], footRange: [0.84, 1] });
    } else {
      drawCloud(c, { ...common, rot: [yaw * 1.3, 0.02 * Math.sin(t * 0.21), 0], depth: [0.5, A.depth! * 1.5], slope: [0.3, 0.7], lo: 0.22, gain: THING_GAIN, floor: 0.12, pt: dotPx(ny, fit[1], c.h) * 0.72 });
    }
    return !c.still;
  }

  private drop(eng: Engine | null) {
    this.token++;
    this.face?.release(eng);
    this.face = null;
    if (this.key) eng?.releaseTex(this.key);
    this.key = null;
    this.from = -1;
  }
  dispose(gl: GL | null) {
    this.drop(gl ? this.eng : null);
    this.id = '';
  }
}

/** One figure in its box, in the page's own pixels. A thing gets a little more width, for when it turns. */
export function PathArt({ art, box, still }: { art: GapArt; box: Box; still: boolean }) {
  const [scene] = useState(() => new GapScene());
  useFaceTint();
  scene.art = art;
  scene.colour = art.person ? tinted(art.colour) : art.colour;
  const more = art.person ? 0 : box.h * 0.12;
  return (
    <div className={`path-art ${art.person ? 'person' : ''}`} data-art={art.id} aria-hidden="true" style={{ left: box.x - more / 2, top: box.y, width: box.w + more, height: box.h }}>
      <DotCanvas scene={scene} still={still} label="" style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
