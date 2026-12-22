// Soi Khong, the street of things (/soi): the same night, the same walk, the same camera and controls as The Street, with a
// clock, a radio, a set of scales and their neighbours where the people would be. Stop at one and open it: its lessons on the
// path, and something quick to play.

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { hexToRgb } from '../../anim/core/math';
import { loadManifest, loadPair } from '../../anim/packs';
import { useApp, useStoreVersion } from '../../app/context';
import { useDevice } from '../../app/device';
import { Link, navigate } from '../../app/router';
import { PlayIcon } from '../../audio/SoundLayer';
import { myVoiceFor } from '../../core/settings';
import { useKeys } from '../../input/keys';
import { computePhi2 } from '../../phi2/progress';
import { next as nextPlan } from '../../phi2/rules';
import { STEP_TITLE, stepHref } from '../../phi2/session';
import { listenForm } from '../../screens/learn/parts/common';
import { FitText } from '../../ui/FitText';
import { FullscreenButton, KeyHints, Label, Logo, Row, Sheet } from '../../ui/kit';
import { BodyRaster, WALK_TILE } from '../body/body';
import { Gait } from '../body/gait';
import { FRAME } from '../body/skeleton';
import { WALKS } from '../body/walkData';
import { GROUND_Y, KERB_Y, heightPx, layoutLabels, paceTo, viewFor, worldX } from '../geometry';
import { Street2D, StreetGL, figureRows, type FigureDraw, type SignDef, type StreetRenderer, type View } from '../parts/streetGL';
import { Stick } from '../Street';
import { drawHands, frameAt, loadThings, type ThingArt } from './art';
import { CLOCK_FACE, SOI_MAX, SOI_MIN, THINGS, thingOf, type Thing } from './things';
import '../street.css';
import './soi.css';

const NEAR = 96;
/** shops lit nearly white: held back, so you never vanish against them */
const PALE = new Set(['clock', 'calendar', 'phone']);
const YOU_M = 1.73;
/** You walk by the kerb, a step nearer than the things, so you always pass in front of them; only the tuk-tuk, parked at the
 *  kerb, is nearer than you. */
const WALK_Y = GROUND_Y + 9;
/** Where you stood, for this visit to the app only. */
let lastX = SOI_MIN + 10;

export default function Soi() {
  const { store, engine, settings, content, reducedMotion } = useApp();
  const version = useStoreVersion();
  const { device, touch } = useDevice();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { view: p2, plan } = useMemo(() => { const c = computePhi2(store, engine, { adult: settings.adult }, Date.now()); return { view: c.view, plan: nextPlan(c.view, c.progress, { adult: settings.adult }) }; }, [store, engine, settings.adult, version]);
  const [near, setNear] = useState<Thing | null>(null);
  const [open, setOpen] = useState<Thing | null>(null);
  const px = useRef(lastX);
  const target = useRef<number | null>(null);
  /** a tapped thing opens itself once you reach it */
  const arriving = useRef<Thing | null>(null);
  const keys = useRef({ left: false, right: false });
  const stick = useRef(0);
  const nearRef = useRef<Thing | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef(new Map<string, HTMLDivElement>());
  const youTag = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ s: 1, left: 0, top: 0, w: 1, h: 1 });
  const live = useRef({ motion: !reducedMotion, identity: settings.identity });
  live.current = { motion: !reducedMotion, identity: settings.identity };

  // the thing the path would send you to next, or the first one with something left in it
  const suggested = useMemo(() => {
    const at = (t: Thing) => t.topics.map((id) => p2.topics.find((v) => v.topic.id === id)).filter((v) => !!v && v.open);
    return (plan.topic && thingOf(plan.topic)) || THINGS.find((t) => at(t).some((v) => v!.step < 4)) || THINGS[0];
  }, [p2, plan]);

  const signs = useMemo<SignDef[]>(() => THINGS.map((t) => ({ text: content.item(t.sign)?.thai ?? '', rect: t.board, colour: t.colour })), [content]);
  const renderer = useRef<StreetRenderer | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let canvas = document.createElement('canvas');
    const fit = (c: HTMLCanvasElement) => { c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; el.appendChild(c); };
    fit(canvas);
    let r: StreetRenderer | null = StreetGL.create(canvas);
    if (!r) { canvas.remove(); canvas = document.createElement('canvas'); fit(canvas); r = new Street2D(canvas); }
    const R = r;
    renderer.current = R;
    let dead = false;
    void loadManifest().then((m) => {
      const ref = m.scenes.soi;
      if (!ref) return;
      if (R.kind === 'gl') void loadPair(ref).then((c) => { if (c && !dead) R.setStreet(c, null); });
      else {
        const im = new Image();
        im.onload = () => !dead && R.setStreet({ canvas, px: new Uint8ClampedArray(0), w: 0, h: 0 }, im);
        im.src = `${import.meta.env.BASE_URL}packs/${ref.image}`;
      }
    });
    // the things themselves, cut from the photograph: nearest first, one at a time, so loading never stalls a frame
    let art: ThingArt | null = null;
    const ready = new Map<string, number>();
    void loadThings().then(async (a) => {
      if (!a || dead) return;
      art = a;
      for (const th of [...THINGS].sort((p, q) => Math.abs(p.x - px.current) - Math.abs(q.x - px.current))) {
        const im = await a.image(th.id);
        if (dead) return;
        if (im) { R.setTexture(`thing:${th.id}`, im, true); ready.set(th.id, 0); }
      }
    });
    let handsAt = '';

    const size = () => R.resize(el.clientWidth, el.clientHeight, Math.min(2, window.devicePixelRatio || 1));
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    const youH = heightPx(YOU_M) * 1.03;
    let solid = new Uint8Array(0);
    const who = live.current.identity === 'f' ? 'f' : 'm';
    const gait = new Gait(WALKS[who], FRAME[who], px.current);
    const raster = new BodyRaster(WALK_TILE);
    const T = WALK_TILE;
    const lit = THINGS.map(() => 0.95);
    let camC = px.current, push = 0, pushX = 0, t = 0, last = performance.now(), raf = 0;

    const tick = (dt: number) => {
      const L = live.current;
      if (L.motion) t += dt;
      const step = (gait.stride / 2) * youH;
      let want = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0) + stick.current;
      if (want !== 0) { target.current = null; arriving.current = null; }
      if (target.current != null) {
        const d = target.current - px.current;
        want = Math.abs(d) < step * 0.55 ? 0 : paceTo(d, 120);
        if (want === 0 && gait.standing) target.current = null;
      }
      want = Math.max(-1, Math.min(1, want));
      if ((want > 0 && px.current > SOI_MAX - step * 0.6) || (want < 0 && px.current < SOI_MIN + step * 0.6)) want = 0;
      gait.x = px.current;
      gait.update(dt, want, youH, L.motion);
      px.current = Math.max(SOI_MIN, Math.min(SOI_MAX, gait.x));
      camC += (px.current + pushX * push - camC) * (1 - Math.exp(-dt * 3.5));

      let best: Thing | null = null, bd = NEAR;
      for (const th of THINGS) { const d = Math.abs(th.x - px.current); if (d < bd) { bd = d; best = th; } }
      if (best !== nearRef.current) { nearRef.current = best; setNear(best); }
      if (best) pushX = ((best.light[0] + best.light[2]) / 2 - px.current) * 0.5;
      push += ((best && gait.standing && L.motion ? 1 : 0) - push) * (1 - Math.exp(-dt * 2.4));
      // the thing you are at wakes up: its light rises while the rest hang back
      THINGS.forEach((th, i) => { lit[i] += ((th === best ? 1.4 : 0.95) - lit[i]) * (1 - Math.exp(-dt * 3)); });
      if (arriving.current && arriving.current === best && gait.standing && target.current == null) { setOpen(arriving.current); arriving.current = null; }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      tick(dt);
      if (import.meta.env.DEV) {
        const ds = document.documentElement.dataset;
        if (ds.streetGoto) { px.current = gait.x = camC = Number(ds.streetGoto); target.current = null; delete ds.streetGoto; }
        if (ds.streetWarp) { const n = Math.min(1200, Math.round(Number(ds.streetWarp) * 60)); delete ds.streetWarp; for (let k = 0; k < n; k++) tick(1 / 60); }
      }
      const w = el.clientWidth, h = el.clientHeight;
      // a phone on its side has no room to lean in: the signs would go under the top bar
      const vw = viewFor(w, h, camC, youH, 74, h <= 500 && w > h ? 0 : push);
      view.current = { ...vw, w, h };
      const row = (KERB_Y - vw.top) * vw.s + 16;
      const items = THINGS.map((th) => { const e = tags.current.get(th.id); return { el: e, x: ((th.light[0] + th.light[2]) / 2 - vw.left) * vw.s, w: e ? e.offsetWidth : 0, prio: e?.dataset.on === '1' ? 2 : 1 }; });
      const shown = layoutLabels(items, w);
      items.forEach((it, i) => { if (it.el) { it.el.style.transform = `translate(${it.x}px, ${row}px) translateX(-50%)`; it.el.style.opacity = String(shown[i]); } });
      if (youTag.current) youTag.current.style.transform = `translate(${(px.current - vw.left) * vw.s}px, ${row + 38}px) translateX(-50%)`;

      const L = live.current;
      const flick = L.motion ? 1 - 0.1 * Math.max(0, Math.sin(t * 23) * Math.sin(t * 2.3 + 1) * Math.sin(t * 0.7)) : 1;
      const lights = THINGS.map((th, i) => ({ rect: th.light, reach: th.reach, colour: hexToRgb(th.colour), level: lit[i] * (th.id === 'clothes' ? flick : PALE.has(th.id) ? 0.62 : 1) }));
      const rows = figureRows(youH * (T.y1 - T.y0), vw.s, Math.min(2, window.devicePixelRatio || 1));
      raster.resize(Math.min(300, Math.max(48, Math.round(rows * 1.3))));
      raster.render(gait.pose, who === 'f' ? { sex: 'f', build: 0.96, hair: 'bob' } : { sex: 'm', build: 1, hair: 'short' }, gait.theta);
      R.setPixels('body:you', raster.w, raster.h, raster.data);
      // the same outline filled in near-black behind your dots, so nothing you pass shows through you
      if (solid.length !== raster.data.length) solid = new Uint8Array(raster.data.length);
      for (let k = 0; k < solid.length; k += 4) { solid[k] = solid[k + 1] = solid[k + 2] = 7; solid[k + 3] = raster.data[k + 3]; }
      R.setPixels('body:solid', raster.w, raster.h, solid);
      const you = {
        a: [0, 0, 1, 1] as [number, number, number, number], b: [0, 0, 1, 1] as [number, number, number, number], mix: 0, x: px.current, foot: WALK_Y, h: youH,
        head: (T.y1 - 1) / (T.y1 - T.y0), feet: T.y1 / (T.y1 - T.y0), centre: -T.x0 / (T.x1 - T.x0), aspect: raster.aspect, flip: false, clarity: 1, alpha: 1, soft: true,
      };
      const figures: FigureDraw[] = [];
      const nearer: FigureDraw[] = [];
      THINGS.forEach((th, i) => {
        const a = art?.things[th.id], seen = ready.get(th.id);
        if (!a || seen === undefined) return;
        const up = Math.min(1, seen + dt * 2.5);
        ready.set(th.id, up);
        const f = frameAt(th.id, L.motion ? t : 0, art!.frames);
        (th.id === 'map' ? nearer : figures).push({
          tex: `thing:${th.id}`, a: [f.i / art!.frames, 0, 1 / art!.frames, 1], b: [f.j / art!.frames, 0, 1 / art!.frames, 1], mix: f.mix,
          x: a.x, foot: a.foot, h: a.h, head: 0, feet: 1, centre: 0.5, aspect: a.aspect, flip: false,
          colour: hexToRgb(th.colour), clarity: 1, alpha: up * Math.min(1, 0.55 + 0.4 * lit[i]), soft: true, photo: true,
          // the tuk-tuk's engine is running
          breath: th.id === 'map' && L.motion ? 0.35 * Math.sin(t * 41) * (0.6 + 0.4 * Math.sin(t * 1.7)) : 0,
        });
        if (th.id === 'clock') {
          const d = new Date(), key = `${d.getHours()}:${d.getMinutes()}:${L.motion ? d.getSeconds() : ''}`;
          if (key !== handsAt) { const h = drawHands(d, L.motion); if (h) { R.setPixels('soi:hands', h.width, h.height, new Uint8Array(h.data.buffer)); handsAt = key; } }
          if (handsAt) figures.push({ tex: 'soi:hands', a: [0, 0, 1, 1], b: [0, 0, 1, 1], mix: 0, x: CLOCK_FACE.x, foot: CLOCK_FACE.y + CLOCK_FACE.r, h: CLOCK_FACE.r * 2, head: 0, feet: 1, centre: 0.5, aspect: 1, flip: false, colour: [1, 1, 1], clarity: 1, alpha: up, soft: true, photo: true });
        }
      });
      R.render({
        view: view.current, t, motion: L.motion, lights, signs: THINGS.map((_, i) => Math.min(1, lit[i])),
        figures: [...figures, { ...you, tex: 'body:solid', colour: [1, 1, 1], photo: true }, { ...you, tex: 'body:you', colour: hexToRgb('#E8E8E8'), ring: 1 }, ...nearer],
      });
    };
    raf = requestAnimationFrame(frame);
    return () => { dead = true; lastX = px.current; renderer.current = null; cancelAnimationFrame(raf); ro.disconnect(); R.dispose(); canvas.remove(); };
  }, []);
  useEffect(() => { renderer.current?.setSigns(signs); }, [signs]);

  const walkTo = (th: Thing) => { target.current = th.x; arriving.current = null; };
  const use = () => { if (nearRef.current) setOpen(nearRef.current); };
  useKeys((a) => {
    if (a.type === 'move' && a.dx !== 0) { keys.current[a.dx < 0 ? 'left' : 'right'] = a.down; return true; }
    if (a.type === 'talk' || a.type === 'confirm') { use(); return true; }
    if (a.type === 'back') { navigate('/'); return true; }
  }, !open);
  useEffect(() => {
    const up = () => (keys.current = { left: false, right: false });
    window.addEventListener('blur', up);
    return () => window.removeEventListener('blur', up);
  }, []);

  const onStage = (e: RPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = worldX(e.clientX - r.left, view.current);
    const y = view.current.top + (e.clientY - r.top) / view.current.s;
    const hit = THINGS.find((th) => x >= th.light[0] && x <= th.light[2] && y >= th.board[1] && y <= GROUND_Y + 40);
    if (hit && hit === nearRef.current && Math.abs(hit.x - px.current) < NEAR / 2) { setOpen(hit); return; }
    target.current = hit ? hit.x : Math.max(SOI_MIN, Math.min(SOI_MAX, x));
    arriving.current = hit ?? null;
  };
  const strength = (th: Thing) => { const vs = th.topics.map((id) => p2.topics.find((v) => v.topic.id === id)).filter((v) => !!v); return Math.round(vs.reduce((s, v) => s + v!.strength, 0) / Math.max(1, vs.length)); };

  return (
    <div className="street-view soi">
      <div className="street-col">
        <div className="street-head">
          <div className="topbar" style={{ paddingBottom: 0 }}>
            {device !== 'desktop' ? <Logo /> : <span />}
            <div className="mid label fg">Soi Khong<span className="soi-walk"> · Walk</span></div>
            <div className="right">{device !== 'desktop' && <FullscreenButton />}<Link to="/" className="pill small">Leave</Link></div>
          </div>
          <div className="task-card">
            <Label>{near ? `${near.name} · ${strength(near)}%` : 'The street of things'}</Label>
            <div className="t"><FitText as="span" min={12}>{near ? near.note : `Next for you: the ${suggested.name.toLowerCase()}`}</FitText></div>
            <button type="button" className="small task-walk" onClick={() => (near ? setOpen(near) : walkTo(suggested))}><FitText as="span" min={10}>{near ? 'Tap to open it.' : `${suggested.note}. Tap to walk there.`}</FitText></button>
          </div>
          <div className="place-rail soi-rail" role="group" aria-label="Things on the street">
            {THINGS.map((th) => <button key={th.id} type="button" className={`${near === th ? 'on' : ''} ${strength(th) >= 70 ? 'done' : ''}`} onClick={() => walkTo(th)} aria-label={`Walk to the ${th.name.toLowerCase()}`}><i />{device === 'phone' ? '' : th.name.split(' ')[0]}</button>)}
          </div>
        </div>
        <div className="street-stage" onPointerDown={onStage}>
          <div ref={host} style={{ position: 'absolute', inset: 0 }} />
          <div className="street-tags" aria-hidden>
            {THINGS.map((th) => (
              <div key={th.id} ref={(e) => { if (e) tags.current.set(th.id, e); else tags.current.delete(th.id); }} data-on={near === th ? '1' : '0'} className={`street-tag ${near === th ? 'on' : ''}`} style={{ color: th.colour, opacity: 0 }}>{th.name}{near === th ? ' · Open' : ''}</div>
            ))}
            <div className="street-tag you" ref={youTag}>You</div>
          </div>
          <span className="sr-only" aria-live="polite">{near ? `You are at the ${near.name.toLowerCase()}.` : ''}</span>
        </div>
        <div className="street-controls">
          {touch || device !== 'desktop' ? <Stick onMove={(v) => (stick.current = v)} /> : null}
          <div className="hint">
            {device === 'desktop' && !touch ? <KeyHints hints={[['A D', 'walk'], ['E', 'open'], ['Esc', 'leave']]} /> : <FitText lines={0} min={10} valign="center">{near ? `At the ${near.name.toLowerCase()}.` : 'Walk the street.'}</FitText>}
          </div>
          <div className="btns">
            <button type="button" className="pill solid" onClick={use} disabled={!near}>Open</button>
            <Link to="/street" className="pill">The people</Link>
          </div>
        </div>
      </div>
      {device === 'desktop' && (
        <aside className="street-panel" aria-label="Things on the street">
          <Label>On this street</Label>
          {THINGS.map((th) => <Row key={th.id} onClick={() => walkTo(th)} right={`${strength(th)}%`}><span style={{ fontSize: 15 }}>{th.name}<span className="small" style={{ display: 'block' }}>{th.note}</span></span></Row>)}
        </aside>
      )}
      {open && <Open thing={open} view={p2} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Open({ thing, view, onClose }: { thing: Thing; view: ReturnType<typeof computePhi2>['view']; onClose: () => void }) {
  const { content, settings, sound } = useApp();
  const it = content.item(thing.sign);
  const f = it && listenForm(it, myVoiceFor(settings));
  const topics = thing.topics.map((id) => view.topics.find((v) => v.topic.id === id)).filter((v) => !!v);
  return (
    <Sheet onClose={onClose} label={thing.name}>
      <div className="soi-open">
        <div className="soi-open-head">
          <div>
            <Label>{thing.name}</Label>
            {it && <p className="thai" lang="th" style={{ color: thing.colour }}>{it.thai}</p>}
            {it && <p className="small"><span className="roman">{it.roman}</span> · {it.en}</p>}
          </div>
          {f && <button type="button" className="iconbtn" aria-label={`Hear ${it!.roman}`} onClick={() => void sound.play(f)}><PlayIcon size={16} /></button>}
        </div>
        <Label>Play</Label>
        {thing.play.map((x) => <Row key={x.to} to={x.to} right={x.note}>{x.label}</Row>)}
        <div style={{ height: 18 }} />
        <Label>Learn</Label>
        {topics.map((v) => {
          const s = (['meet', 'hear', 'say', 'use'] as const)[Math.min(3, v!.step)];
          return <Row key={v!.topic.id} to={v!.open ? (v!.step < 4 ? stepHref(v!.topic, s) : `/topic/${v!.topic.id}`) : `/topic/${v!.topic.id}`} right={v!.open ? (v!.step < 4 ? `${STEP_TITLE[s]} · ${v!.strength}%` : `${v!.strength}%`) : `Level ${v!.topic.level}`}>{v!.topic.title}</Row>;
        })}
        <div className="rows-end" />
        <button type="button" className="pill wide" style={{ marginTop: 14 }} onClick={onClose}>Back to the street</button>
      </div>
    </Sheet>
  );
}
