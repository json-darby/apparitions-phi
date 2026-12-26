// A person as a dot apparition: idle (breathe, blink, drift), gather, follow,
// expression change, voice tear, clearer-as-you-learn, walk-away and touch
// scatter. Uses the portrait pack when one exists, the code-drawn head until then.

import type { DotScene, Engine, FrameCtx, GL, Inst } from '../gl/engine';
import { dotPx } from '../gl/engine';
import { drawCloud, FINE, PLAIN, type CloudOpts, type Move } from '../gl/draw';
import { blinkAmount, clamp, easeInOut, fitScale, hash1, hashStr, hexToRgb, smooth, voiceBand, voiceDuration } from '../core/math';
import { exprFor, lookFor, mixExpr, type Expression, type ExprParams, type FaceLook } from '../core/looks';
import { BUST_DEPTH, FaceRenderer, faceRes } from './face';
import { loadManifest, loadPair, loadStrip, MOVE_TILES, resolvePortrait, type PackManifest } from '../packs';
import { headShape, paintDots } from '../fallback';

export type ApparitionMode = 'idle' | 'gather' | 'follow' | 'tear' | 'walkaway' | 'glance' | 'still';

export interface FaceProps {
  who: string;
  mode: ApparitionMode;
  expression: Expression;
  colour: string;
  clarity: number;
  pitch: number[] | null;
  onDone?: () => void;
}

const GATHER_S = 2.6;

/**
 * Two short scenes played with a person's own portraits: the head turned a third of the way round, and the faces that look at you.
 * `turn` is how far round the head is (radians, 0 looks at you). The turned picture holds TURNED of it. Between that and looking
 * at you, `turned` (1 to 0) says how far the one picture has moved into the other, in step with the angle all the way, so it is one
 * head turning; past it the dots make up the rest. `k` is the change between the two front faces.
 */
const TURNED = 0.5;
const SCENE_ROWS = 160;
export const GLANCE_S = 3.7;
export const WALK_S = 4.1;
/** Everyone's turned picture looks to the left of the frame, except these. */
const OTHER_WAY = new Set(['lek']);
/** slower to start and to stop than easeInOut is steep in the middle: a head has weight */
const soft = (x: number) => { const u = clamp(x); return u * u * u * (u * (u * 6 - 15) + 10); };
export function glanceAt(t: number): { expr: Expression; turn: number; turned: number; k: number; gat: number } {
  const turn = 0.66 * (1 - soft((t - 0.8) / 1.4)), turned = clamp(turn / TURNED);
  return { expr: turned > 0.5 ? 'turn' : t < 2.1 ? 'neutral' : 'smile', turn, turned, k: soft((t - 2.05) / 0.95), gat: smooth(0, 1, t) };
}
export function walkAt(t: number): { expr: Expression; turn: number; turned: number; k: number; dis: number } {
  const turn = 0.66 * soft((t - 0.8) / 1.5), turned = clamp(turn / TURNED);
  return { expr: turned > 0.5 ? 'turn' : 'sad', turn, turned, k: soft(t / 0.8), dis: Math.pow(clamp((t - 1.75) / (WALK_S - 1.85)), 1.35) };
}

/** Portrait textures for one person from a pack, loaded on demand. */
export class PortraitSet {
  keys: Partial<Record<Expression, string>> = {};
  depth: [number, number] = [0.6, 0.9];
  private asked = new Set<string>();
  private strip: string | null = null;
  private stripIn = false;
  constructor(
    public who: string,
    private m: PackManifest,
  ) {
    const p = m.people[who];
    if (p) this.depth = [p.depth.offset, p.depth.scale];
  }
  get has() {
    return !!this.m.people[this.who];
  }
  want(e: Expression, eng: Engine, inst: Inst | null) {
    const r = resolvePortrait(this.m, this.who, e);
    const mv = this.m.people[this.who]?.moves;
    if (mv && !this.strip) {
      this.strip = mv.image;
      void loadStrip(mv.image).then((im) => {
        if (!im || this.disposed) return;
        eng.acquireTex(mv.image, () => im, im.naturalWidth, im.naturalHeight);
        this.stripIn = true;
        inst?.invalidate();
      });
    }
    if (!r || this.asked.has(r.expr)) return;
    this.asked.add(r.expr);
    loadPair(r.ref).then((c) => {
      if (this.disposed) return;
      if (!c) {
        this.failed = true;
        return inst?.invalidate();
      }
      eng.acquireTex(c.key, () => c.canvas, c.w, c.h);
      this.keys[r.expr] = c.key;
      if (r.expr !== e) this.keys[e] = c.key; // fallback shares the neutral texture
      inst?.invalidate();
    });
  }
  key(e: Expression): string | undefined {
    return this.keys[e] ?? this.keys.neutral;
  }
  /** the picture this person really has for an expression (neutral when that one was not made) */
  real(e: Expression): Expression {
    return resolvePortrait(this.m, this.who, e)?.expr ?? 'neutral';
  }
  /** its picture, once it is here */
  tex(e: Expression, eng: Engine) {
    const k = this.keys[this.real(e)];
    return k ? eng.tex(k) : null;
  }
  private move(e: Expression): Move | null {
    const i = MOVE_TILES.indexOf(this.real(e)), r = this.m.people[this.who]?.moves?.range[this.real(e)];
    return i < 0 || !r ? null : [i, r];
  }
  /**
   * How to draw this face: as `a`, or `mix` of the way to `b`, with the eyes shut by `lid`. Null while the picture is still loading.
   * Everyone who draws a portrait goes through this, so faces change and blink the same way everywhere.
   */
  draw(eng: Engine, a: Expression, b: Expression | null = null, mix = 0, lid = 0): Pick<CloudOpts, 'a' | 'ra' | 'b' | 'rb' | 'mix' | 'moves' | 'lid'> | null {
    const ta = this.tex(a, eng);
    if (!ta) return null;
    const tb = b && mix > 0 && this.real(b) !== this.real(a) ? this.tex(b, eng) : null;
    const strip = this.stripIn && this.strip ? eng.tex(this.strip) : null;
    const shut = lid > 0 && a !== 'closed' && b !== 'closed' && this.real('closed') === 'closed' ? this.tex('closed', eng) : null;
    return {
      a: ta.tex, ra: PLAIN, b: tb?.tex ?? null, rb: PLAIN, mix: tb ? mix : 0,
      ...(strip ? { moves: { tex: strip.tex, a: this.move(a), b: tb && b ? this.move(b) : null } } : {}),
      ...(strip && shut ? { lid: { tex: shut.tex, move: this.move('closed'), amount: lid } } : {}),
    };
  }
  /** a picture could not be fetched: the code-drawn head stands in rather than nothing */
  failed = false;
  disposed = false;
  release(eng: Engine | null) {
    this.disposed = true;
    if (this.stripIn && this.strip) eng?.releaseTex(this.strip);
    this.stripIn = false;
    const seen = new Set<string>();
    for (const k of Object.values(this.keys)) {
      if (!k || seen.has(k)) continue;
      seen.add(k);
      eng?.releaseTex(k);
    }
    this.keys = {};
  }
}

export class FaceScene implements DotScene {
  props: FaceProps = { who: 'you', mode: 'idle', expression: 'neutral', colour: '#2E9BFF', clarity: 1, pitch: null };
  wantsFollow = false;
  readonly portrait = true;
  get fine() {
    return this.props.mode === 'glance' || this.props.mode === 'walkaway';
  }
  private face = new FaceRenderer();
  private eng: Engine | null = null;
  private inst: Inst | null = null;
  private mode: ApparitionMode | null = null;
  private t0 = 0;
  private lastT = -1;
  private done = false;
  private exprName: Expression | null = null;
  private from: ExprParams | null = null;
  private to: ExprParams | null = null;
  private k = 1;
  /** the portraits: the face it is leaving, the one it is going to, and how far it has got */
  private wasFace: Expression = 'neutral';
  private nowFace: Expression | null = null;
  private pk = 1;
  /** the angle and the face a scene started from, so it takes over without a jump */
  private yaw0 = 0;
  private face0: Expression = 'neutral';
  private yaw = 0;
  private pitch = 0;
  private gaze: [number, number] = [0, 0];
  private look: FaceLook = lookFor('you');
  private who = '';
  private portraits: PortraitSet | null = null;
  private ptok = 0;
  private noPack = false;

  frame(c: FrameCtx): boolean {
    const { eng } = c;
    this.eng = eng;
    this.inst = c.inst;
    const P = this.props;
    this.wantsFollow = P.mode === 'follow';

    // who changed: new look, check for a portrait pack
    if (P.who !== this.who) {
      this.who = P.who;
      this.look = lookFor(P.who);
      this.portraits?.release(eng);
      this.portraits = null;
      const who = P.who;
      const tok = ++this.ptok;
      this.noPack = false;
      loadManifest().then((m) => {
        if (tok !== this.ptok) return;
        if (!m.people[who]) {
          this.noPack = true;
          return this.inst?.invalidate();
        }
        this.portraits = new PortraitSet(who, m);
        this.portraits.want('neutral', eng, this.inst);
        this.portraits.want(this.props.expression, eng, this.inst);
        this.portraits.want('closed', eng, this.inst);
      });
      this.exprName = null;
      this.nowFace = null;
    }

    // replay (cue bump restarts the clock) or mode change restarts one-shots
    if (c.t < this.lastT || P.mode !== this.mode) {
      this.mode = P.mode;
      this.t0 = c.t;
      this.done = false;
      this.yaw0 = this.lastT < 0 || c.t < this.lastT ? 0 : this.yaw;
      this.face0 = this.nowFace ?? 'neutral';
    }
    this.lastT = c.t;
    const t = c.still ? 1.3 : c.t;
    // a scene starts when its pictures are here, not before
    const scene = P.mode === 'glance' || P.mode === 'walkaway';
    if (scene && !c.still && !this.noPack) {
      const need: Expression[] = P.mode === 'glance' ? ['turn', 'neutral', 'smile', 'closed'] : ['neutral', 'sad', 'turn', 'closed'];
      need.forEach((x) => this.portraits?.want(x, eng, this.inst));
      if (!this.portraits?.failed && !need.every((x) => this.portraits?.tex(x, eng))) {
        this.t0 = c.t;
        return true;
      }
    } else if (!this.noPack && !this.portraits?.failed && !(this.portraits && (this.portraits.tex(P.expression, eng) || (this.nowFace && this.portraits.tex(this.nowFace, eng))))) {
      // the same for a face on a page: nothing is drawn until the portrait is here, never the stand-in first
      this.portraits?.want(P.expression, eng, this.inst);
      if (P.mode === 'gather') this.t0 = c.t;
      return !c.still;
    }
    const lt = c.t - this.t0; // time in the current mode
    const glance = P.mode === 'glance' && !c.still ? glanceAt(lt) : null;
    const walk = P.mode === 'walkaway' && !c.still ? walkAt(lt) : null;
    const face: Expression = glance?.expr ?? walk?.expr ?? (P.mode === 'glance' ? 'smile' : P.mode === 'walkaway' ? 'sad' : P.expression);

    // expression change: dots flow from one face to the next
    const target = exprFor(face, this.look);
    if (this.exprName !== face) {
      const cur = this.from && this.to ? mixExpr(this.from, this.to, easeInOut(clamp(this.k))) : target;
      this.from = this.exprName == null || c.still ? target : cur;
      this.to = target;
      this.k = this.exprName == null || c.still ? 1 : 0;
      this.exprName = face;
    }
    if (this.portraits) {
      // the portraits change one at a time: the change under way is finished (quicker) before the next, and none starts before its picture is here
      this.portraits.want(face, eng, this.inst);
      if (this.nowFace == null || c.still) {
        this.wasFace = this.nowFace = face;
        this.pk = 1;
      } else {
        if (this.pk < 1) this.pk = Math.min(1, this.pk + (c.dt / 0.8) * (face === this.nowFace ? 1 : 2.2));
        if (this.pk >= 1 && face !== this.nowFace && this.portraits.tex(face, eng)) {
          this.wasFace = this.nowFace;
          this.nowFace = face;
          this.pk = 0;
        }
      }
    }
    this.to = target;
    if (this.k < 1) this.k = Math.min(1, this.k + c.dt / 0.85);
    const e = mixExpr(this.from ?? target, target, easeInOut(this.k));

    // timeline per mode
    let gat = 1;
    let dis = 0;
    let voice: [number, number, number] = [0, 0, 0.16];
    let clarity = clamp(P.clarity);
    let finished = false;
    if (P.mode === 'gather') {
      gat = c.still ? 1 : smooth(0, GATHER_S, lt);
      finished = c.still || lt >= GATHER_S;
    } else if (P.mode === 'walkaway') {
      if (c.still) {
        clarity = Math.min(clarity, 0.25);
        finished = true;
      } else {
        dis = walk!.dis;
        finished = lt >= WALK_S;
      }
    } else if (P.mode === 'glance') {
      gat = glance?.gat ?? 1;
      finished = c.still || lt >= GLANCE_S;
    } else if (P.mode === 'tear') {
      const dur = voiceDuration(P.pitch);
      if (c.still) finished = true;
      else {
        const cyc = dur + 1.0;
        const vb = voiceBand(P.pitch, lt % cyc);
        voice = [vb.y, vb.amp * 0.9, 0.17];
        e.jaw += 0.03 * vb.amp * (0.5 + 0.5 * Math.sin(lt * 15));
        finished = lt >= dur + 0.25;
      }
    } else if (P.mode === 'still') finished = true;
    if (finished && !this.done) {
      this.done = true;
      const cb = P.onDone;
      if (cb) queueMicrotask(cb);
    }

    // idle life: blink, breathe, drift; or follow the pointer / tilt
    if (!c.still && face !== 'closed') e.lid = Math.max(e.lid, blinkAmount(t, hashStr(this.who)));
    let ty = 0.07 * Math.sin(t * 0.31) + 0.04 * Math.sin(t * 0.17 + 1);
    let tp = 0.03 * Math.sin(t * 0.23);
    let gx = (hash1(Math.floor(t / 1.9) + 0.3) - 0.5) * 0.5;
    let gy = (hash1(Math.floor(t / 1.9) + 7.1) - 0.5) * 0.3;
    if (P.mode === 'follow' && !c.still) {
      ty = c.follow[0] * 0.55;
      tp = -c.follow[1] * 0.3;
      gx = c.follow[0] * 0.9;
      gy = c.follow[1] * 0.8;
    }
    if (c.still) {
      ty = 0.04;
      tp = 0;
      gx = 0;
      gy = 0;
    }
    const a = c.still ? 1 : 1 - Math.exp(-c.dt * (P.mode === 'follow' ? 5 : 2));
    if (glance || walk) {
      const s = (glance ?? walk)!;
      this.yaw = (s.turn - TURNED * s.turned) * (OTHER_WAY.has(P.who) ? 1 : -1) + (walk ? this.yaw0 * (1 - soft(lt / 0.9)) : 0);
    } else this.yaw += (ty - this.yaw) * a;
    this.pitch += (tp - this.pitch) * a;
    const ga = c.still ? 1 : 1 - Math.exp(-c.dt * 9);
    this.gaze = [this.gaze[0] + (gx - this.gaze[0]) * ga, this.gaze[1] + (gy - this.gaze[1]) * ga];
    const breath = c.still ? 0 : Math.sin(t * 1.5);

    // geometry for this canvas
    const fit = fitScale(c.w / c.h, 1, 'contain');
    // a scene fills the screen for a few seconds: drawn finer than a face on a page, and never under three screen pixels a row
    const n = scene ? Math.max(c.n, Math.round(Math.min(SCENE_ROWS, (c.h * fit[1]) / 3) / (c.quality >= 2 ? 1 : 1.25))) : c.n;
    const pt = dotPx(n, fit[1], c.h);
    const colour = hexToRgb(P.colour);
    // a scene never tears: the dots gather, and let go one by one
    const tear = scene ? 0 : 0.02 + (1 - clarity) * 0.1 + 0.5 * (1 - gat) + 0.6 * dis;
    const common = {
      nx: n,
      ny: n,
      fit,
      pt,
      colour,
      t,
      gat,
      // out of the figure's own shape, so the canvas never shows its square
      ...(scene ? { near: 0.55 } : {}),
      dis,
      clarity,
      voice,
      tear,
      rot: [this.yaw, this.pitch, 0] as [number, number, number],
      // going: a little smaller and further off as the dots let go
      xf: [walk ? 0.1 * dis * (OTHER_WAY.has(P.who) ? 1 : -1) : 0, 0.012 * breath, 0, (1 + 0.006 * breath) * (walk ? 1 - 0.14 * smooth(1.2, WALK_S, lt) : 1)] as [number, number, number, number],
    };

    const pk = this.portraits;
    // which two pictures, how far between them, and the eyelids
    const lid = c.still || face === 'closed' ? 0 : blinkAmount(t, hashStr(this.who));
    const pic = !pk
      ? null
      : glance
        ? glance.turned > 0
          ? pk.draw(eng, 'turn', 'neutral', 1 - glance.turned, lid * smooth(0.35, 0, glance.turned))
          : pk.draw(eng, 'neutral', 'smile', glance.k, lid)
        : walk
          ? walk.turned > 0
            ? pk.draw(eng, 'sad', 'turn', walk.turned, 0)
            : pk.draw(eng, this.face0, 'sad', walk.k, 0)
          : this.pk < 1
            ? pk.draw(eng, this.wasFace, this.nowFace, easeInOut(this.pk), lid)
            : pk.draw(eng, this.nowFace ?? face, null, 0, lid);
    if (pk && pic) {
      // a portrait: twice the dots along each row (smooth scan lines, as in the reference), smaller dots,
      // and the bust fading out below the chin. The slope thinning starts a little later than for
      // code-drawn heads, so the cheeks and jaw hold their dots longer before fading; the fade at the
      // bottom starts lower, so the chin and neck stay solid
      drawCloud(c, { ...common, nx: n * 2, aspect: 1, pt: pt * 0.62, foot: 1, ...pic, depth: pk.depth, slope: [0.06, 0.12], footRange: [0.84, 1], ...FINE, floor: 0.14 });
    } else {
      const tgt = this.face.render(eng, faceRes(n), this.look, e, this.gaze);
      drawCloud(c, { ...common, a: tgt.tex, depth: BUST_DEPTH, lo: 0.5 });
    }

    if (c.still) return false;
    if (P.mode === 'walkaway' && this.done) return false;
    return true;
  }

  paint2D(ctx: CanvasRenderingContext2D, w: number, h: number) {
    paintDots(ctx, w, h, this.props.colour, headShape);
    if (!this.done) {
      this.done = true;
      this.props.onDone && queueMicrotask(this.props.onDone);
    }
  }

  lost() {
    this.face.lost();
  }

  dispose(gl: GL | null) {
    void gl;
    this.face.free(gl ? this.eng : null);
    this.portraits?.release(gl ? this.eng : null);
    this.portraits = null;
    this.ptok++;
    this.who = '';
    this.mode = null;
    this.lastT = -1;
  }
}
