// What stands in the gaps the trail bows round: on every level a person you will meet and a thing from the street, drawn by
// the app's own dot renderer (the look the portraits have), in the footprints' pale light. They gather out of the fog when they
// come into view, breathe, and now and then tear and thin before they settle. Every figure shares the one engine: one WebGL
// context, one animation loop, nothing drawn off screen, one still frame with reduced motion. Nothing is drawn until the
// picture is there, and nothing at all without WebGL: never a stand-in.

import { useState } from 'react';
import { DotCanvas } from '../anim/DotCanvas';
import { dotPx, type DotScene, type Engine, type FrameCtx, type GL } from '../anim/gl/engine';
import { drawCloud, FINE, PLAIN } from '../anim/gl/draw';
import { FACE_ROWS, blinkAmount, fitScale, hashStr, hexToRgb, smooth } from '../anim/core/math';
import { loadManifest, loadPair } from '../anim/packs';
import { PortraitSet } from '../anim/sources/faceScene';
import { tinted, useFaceTint } from '../anim/tint';
import type { Expression } from '../anim/core/looks';

export interface GapArt {
  /** a cast id, or a thing cut by pipeline/phi2/path_art.py (packs/path/<id>.webp) */
  id: string;
  person?: Expression;
  /** things: width / height of the picture, and how deep it is */
  aspect?: number;
  depth?: number;
  /** size and nudge on the 390-wide trail: height of the box, and how far its middle sits from the gap's */
  h: number;
  dx?: number;
  dy?: number;
  /** the light it is drawn in */
  colour: string;
}

const MOON = '#DDE4F2';

/** [first gap (on the left), second gap (on the right)] for each level: they belong to the topics beside them. */
export const GAP_ART: Record<number, [GapArt | null, GapArt | null]> = {
  1: [{ id: 'pim', person: 'neutral', h: 264, colour: MOON }, { id: 'tuktuk', aspect: 1.1963, depth: 0.5, h: 172, dx: 5, dy: -10, colour: MOON }],
  2: [{ id: 'ploy', person: 'neutral', h: 264, colour: MOON }, { id: 'stall', aspect: 1.0039, depth: 0.4, h: 206, colour: MOON }],
  3: [{ id: 'mai', person: 'neutral', h: 264, colour: MOON }, { id: 'ton', person: 'neutral', h: 264, colour: MOON }],
  4: [{ id: 'fah', person: 'neutral', h: 264, colour: MOON }, { id: 'spirithouse', aspect: 0.5078, depth: 0.35, h: 306, colour: MOON }],
  5: [{ id: 'nok', person: 'neutral', h: 264, colour: MOON }, { id: 'temple', aspect: 1.0557, depth: 0.3, h: 196, dx: 4, dy: -16, colour: MOON }],
};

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
  art: GapArt = GAP_ART[1][0]!;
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
      void loadPair({ image: `path/${id}.webp`, depth: `path/${id}.depth.webp` }).then((p) => {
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

/** One figure, centred on (x, y) of the trail; W and H are the trail's own size. */
export function PathArt({ art, x, y, W, H, still }: { art: GapArt; x: number; y: number; W: number; H: number; still: boolean }) {
  const [scene] = useState(() => new GapScene());
  useFaceTint();
  scene.art = art;
  scene.colour = art.person ? tinted(art.colour) : art.colour;
  const w = art.h * (art.person ? 1 : art.aspect! + 0.12);
  return (
    <div className="path-gap" data-art={art.id} aria-hidden="true" style={{ left: `${((x + (art.dx ?? 0)) / W) * 100}%`, top: `${((y + (art.dy ?? 0)) / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(art.h / H) * 100}%` }}>
      <DotCanvas scene={scene} still={still} label="" style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
