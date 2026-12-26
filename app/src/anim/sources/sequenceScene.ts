// Frame sequences (stop motion): palm on the glass, wai, hand-over, driver's
// glance, walk-away. Plays the packed clip (8 to 12 stills a second, image +
// depth atlas) when one exists; until then a code-drawn figure posed by the
// timelines in core/timelines.ts. Both step at ~10 fps with the previous frame
// left as a ghost, as in animation-demos/4.

import type { DotScene, Engine, FrameCtx, GL, Inst, Target } from '../gl/engine';
import { dotPx } from '../gl/engine';
import { drawCloud, FINE, finePt, type Rect } from '../gl/draw';
import { clamp, fitScale, hexToRgb, smooth } from '../core/math';
import { lookFor, SEQUENCE_WHO } from '../core/looks';
import { packEndFade, SEQ_INFO, seqAt, seqStep, type SequenceName } from '../core/timelines';
import { faceRes, figureProg, setHeadUniforms } from './face';
import { loadManifest, loadPair, seqFrameRect, type SeqPack } from '../packs';
import { headShape, paintDots } from '../fallback';

const SCENE_ID: Record<SequenceName, number> = { palm: 1, wai: 2, handover: 3, glance: 4, walkaway: 5 };

export interface SequenceProps {
  name: SequenceName;
  who?: string;
  colour: string;
  loop: boolean;
  onDone?: () => void;
}

/** rows for the clips made before clips were drawn finely: as many as their pictures hold */
const OLD_ROWS = 176;
/** and flatter: a hand or a bag held out leaves no torn gap beside it */
const OLD_DEPTH = 0.3;
/** seconds a person takes to let go into dots at the end of a clip: all of them, so nothing is left to vanish at once */
const LEAVE_S = 1.05;

export class SequenceScene implements DotScene {
  fine = false;
  props: SequenceProps = { name: 'wai', colour: '#2E9BFF', loop: false };
  private eng: Engine | null = null;
  private inst: Inst | null = null;
  private tg: [Target | null, Target | null] = [null, null];
  private cur = 0;
  private step = -1;
  private stepKey = '';
  private lastT = -1;
  private done = false;
  private name: SequenceName | null = null;
  private pack: SeqPack | null = null;
  private packKey: string | null = null;
  private tok = 0;
  /** a packed clip may still be on its way: nothing is drawn until that is known, never the stand-in first */
  private waiting = false;
  private who: string | undefined;

  frame(c: FrameCtx): boolean {
    const { eng, gl } = c;
    this.eng = eng;
    this.inst = c.inst;
    const P = this.props;
    if (P.name !== this.name || P.who !== this.who) {
      this.name = P.name;
      this.who = P.who;
      this.dropPack(eng);
      const name = P.name;
      const who = P.who;
      const tok = ++this.tok;
      this.waiting = true;
      const settle = () => {
        if (tok !== this.tok) return;
        this.waiting = false;
        this.inst?.invalidate();
      };
      loadManifest().then((m) => {
        // a clip made for this person ("handover-lek") wins over the default ("handover")
        const sp = (who ? m.sequences[`${name}-${who}`] : undefined) ?? m.sequences[name];
        if (tok !== this.tok) return;
        if (!sp) return settle();
        loadPair(sp, sp.linger === 'near').then((cmp) => {
          if (tok !== this.tok) return;
          if (!cmp) return settle();
          eng.acquireTex(cmp.key, () => cmp.canvas, cmp.w, cmp.h);
          this.pack = sp;
          this.packKey = cmp.key;
          settle();
        });
      });
      this.step = -1;
      this.done = false;
    }
    if (c.t < this.lastT) {
      this.done = false;
      this.step = -1;
    }
    this.lastT = c.t;
    if (this.waiting) return false;

    const pack = this.pack && this.packKey ? eng.tex(this.packKey) : null;
    const fps = pack && this.pack ? this.pack.fps : SEQ_INFO[P.name].fps;
    const duration = pack && this.pack ? this.pack.frames / this.pack.fps : SEQ_INFO[P.name].duration;
    let t = c.t;
    if (P.loop && !c.still) t = t % (duration + 0.8);
    if (c.still) t = pack && this.pack ? this.pack.key_frame / this.pack.fps : SEQ_INFO[P.name].keyFrame;
    const over = !P.loop && t >= duration;
    if ((over || c.still) && !this.done) {
      this.done = true;
      if (P.onDone) queueMicrotask(P.onDone);
    }
    t = Math.min(t, duration);
    const st = seqStep(t, fps);
    const ts = st / fps;

    const n = c.n;
    const fit = fitScale(c.w / c.h, 1, 'contain');
    const pt = dotPx(n, fit[1], c.h);
    const colour = hexToRgb(P.colour);

    if (pack && this.pack) {
      const sp = this.pack;
      this.fine = true;
      const rows = sp.rows_of_dots ?? OLD_ROWS;
      const f = Math.min(sp.frames - 1, st);
      const ra: Rect = seqFrameRect(sp, f);
      // over the page, or round and round, they go for good; a clip that just plays in its place rests on its last picture
      const leaves = !c.still && sp.end_fade > 0 && (P.loop || !!P.onDone);
      const dis = !leaves ? 0 : sp.rows_of_dots ? Math.pow(clamp((t - duration + LEAVE_S) / (LEAVE_S - 0.04)), 1.35) : packEndFade(t, duration, sp.end_fade);
      // drawn as finely as a portrait: twice the dots along each row, smaller dots, so a clip of a person sits beside their face
      // without looking coarser; never under three screen pixels a row, or the rows beat against the screen's own
      const ny = Math.max(n, Math.round(Math.min(rows, (c.h * fit[1]) / 3) / (c.quality >= 2 ? 1 : 1.25)));
      // the person forms out of dots, each frame melts evenly into the next, and they sway a little so the depth shows
      const live = c.still ? {} : { b: pack.tex, rb: seqFrameRect(sp, Math.min(sp.frames - 1, f + 1)), mix: sp.whole_frames ? 0 : clamp(t * fps - f), gat: smooth(0, 1, t), near: 0.45, rot: [0.08 * Math.sin(t * 1.3), 0, 0] as [number, number, number] };
      drawCloud(c, { ...FINE, ...live, a: pack.tex, ra, nx: ny * 2, ny, aspect: 1, fit, pt: finePt(dotPx(ny, fit[1], c.h)), colour, t: ts, depth: [sp.depth_map.offset, sp.depth_map.scale * (sp.rows_of_dots ? 1 : OLD_DEPTH)], dis, keep: sp.linger === 'near' ? (sp.rows_of_dots ? 1 - dis : 1) : 0, tear: sp.rows_of_dots ? 0 : 0.4 * dis, lo: 0.25, slope: sp.whole_frames ? [0.12, 0.24] : sp.rows_of_dots ? [0.06, 0.12] : [0.3, 0.6], floor: 0.1, foot: sp.rows_of_dots ? 0 : 1, footRange: [0.8, 0.99] });
    } else {
      // code-drawn figure, rendered once per step into a ping-pong pair
      const res = faceRes(n);
      const who = P.who ?? SEQUENCE_WHO[P.name];
      const key = `${res}|${who}|${P.name}`;
      if (st !== this.step || key !== this.stepKey || !this.tg[this.cur] || this.tg[this.cur]!.gen !== eng.gen) {
        const fresh = key !== this.stepKey || this.step < 0;
        this.cur = 1 - this.cur;
        this.tg[this.cur] = eng.target(res, res, this.tg[this.cur]);
        this.renderPose(eng, gl, this.tg[this.cur]!, P.name, ts, who);
        if (fresh || !this.tg[1 - this.cur] || this.tg[1 - this.cur]!.gen !== eng.gen) {
          // no previous frame yet: the ghost starts as the same frame
          this.tg[1 - this.cur] = eng.target(res, res, this.tg[1 - this.cur]);
          this.renderPose(eng, gl, this.tg[1 - this.cur]!, P.name, Math.max(0, ts - 1 / fps), who);
        }
        this.step = st;
        this.stepKey = key;
      }
      const { pose, look } = seqAt(P.name, ts);
      const range = pose.cam[3];
      const depth: [number, number] = [(pose.cam[2] - 3.6) / range, range * 0.75];
      const base = { nx: n, ny: n, fit, pt, colour, t: ts, depth, dis: look.dis, gat: c.still ? 1 : look.gat, keep: look.keepMat, tear: look.tear, gain: look.bright * 1.3, lo: 0.5 };
      if (!c.still) drawCloud(c, { ...base, a: this.tg[1 - this.cur]!.tex, ghost: 1, alpha: look.ghost, xf: [0.012, 0, 0, 1] });
      drawCloud(c, { ...base, a: this.tg[this.cur]!.tex });
    }
    return !c.still && (P.loop || !this.done);
  }

  private renderPose(eng: Engine, gl: GL, tgt: Target, name: SequenceName, ts: number, who: string) {
    const { pose } = seqAt(name, ts);
    const look = lookFor(who);
    eng.renderSource(figureProg(eng), tgt, (p) => {
      setHeadUniforms(gl, p, look, pose.expr, [0, 0], name === 'glance' ? pose.torsoYaw : pose.expr.yaw * 0.3);
      gl.uniform4f(p.u('uCam'), pose.cam[0], pose.cam[1], pose.cam[2], pose.cam[3]);
      gl.uniform2f(p.u('uFade'), name === 'wai' || name === 'handover' ? -3.6 : -3.0, name === 'wai' || name === 'handover' ? -2.4 : -1.6);
      gl.uniform1f(p.u('uScene'), SCENE_ID[name]);
      const h = pose.hand;
      gl.uniform4f(p.u('uHand0'), h[0], h[1], h[2], h[7]);
      gl.uniform4f(p.u('uHand1'), h[3], h[4], h[5], h[6]);
      gl.uniform1f(p.u('uArm'), pose.arm);
      gl.uniform1f(p.u('uLean'), pose.lean);
      gl.uniform4f(p.u('uWalk'), pose.walk[0], pose.walk[1], pose.walk[2], pose.walk[3]);
    });
  }

  private dropPack(eng: Engine | null) {
    this.tok++;
    if (this.packKey) eng?.releaseTex(this.packKey);
    this.pack = null;
    this.packKey = null;
  }

  paint2D(ctx: CanvasRenderingContext2D, w: number, h: number) {
    paintDots(ctx, w, h, this.props.colour, headShape);
    if (!this.done) {
      this.done = true;
      if (this.props.onDone) queueMicrotask(this.props.onDone);
    }
  }

  lost() {
    this.tg = [null, null];
    this.step = -1;
  }

  dispose(gl: GL | null) {
    const eng = gl ? this.eng : null;
    eng?.freeTarget(this.tg[0]);
    eng?.freeTarget(this.tg[1]);
    this.tg = [null, null];
    this.dropPack(eng);
    this.name = null;
    this.step = -1;
    this.lastT = -1;
  }
}
