// Phi 2 Home: one level at a time, one person's footprints through the fog. Every print is a lesson and can be started, in any
// order; the warm one is only the suggestion. The person of the level stands at the head of the trail, above
// every footprint; the trail bends round things from the street and ends at the level scene (trailmap.ts works out where).
// Choosing a lesson opens its card: a sheet on a phone or tablet, the panel beside the trail on a wide screen.
// Everything shown comes from the engine (phi2/rules); nothing here is stored.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApp, useStoreVersion } from '../app/context';
import { isShortWide, useDevice } from '../app/device';
import { Link, navigate } from '../app/router';
import { taskById } from '../content/street-seed';
import { localDate } from '../core/dates';
import { lastSave } from '../db/saveDevice';
import { saveDue } from '../db/saveFile';
import { InstallCard, NoClips, SaveReminder } from '../screens/HomeCards';
import { Screen, Sheet, TopBar } from '../ui/kit';
import { doneOf, inWords, LessonCard, LessonParts, mainPart, stateOf, stepsOf, Tick, upper } from './LessonCard';
import { GRID } from './grid.data';
import { paceOf } from './pace';
import { PathArt, PERSON, THINGS } from './PathArt';
import { OUTLINES } from './outlines';
import { computePhi2, writeProgress } from './progress';
import { next as nextPlan } from './rules';
import { partHref, scenePartsOf, stepHref } from './session';
import { Tools } from './Tools';
import { trail } from './trail';
import { HALF, trailMap, type MapOut } from './trailmap';
import type { TopicView } from './types';
import { useNames } from './useNames';
import './look.css';
import './path.css';

/** phone: one column and a bar at the bottom. tablet: the whole width for the trail, and the bar. wide: the trail and a panel. short: a phone on its side. */
type Place = 'phone' | 'tablet' | 'wide' | 'short';

export default function Path() {
  const { store, engine, settings, reducedMotion } = useApp();
  const version = useStoreVersion();
  const { progress, view, write } = useMemo(() => computePhi2(store, engine, { adult: settings.adult }, Date.now()), [store, engine, settings.adult, version]);
  // save what the read found (a first move-over, or topics that just opened) after the render, never during it
  useEffect(() => { if (write) writeProgress(store, write); }, [write, store]);
  const plan = useMemo(() => nextPlan(view, progress, { adult: settings.adult }), [view, progress, settings.adult]);
  const [shown, setShown] = useState(view.currentLevel);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { setShown(view.currentLevel); setPicked(null); }, [view.currentLevel]);

  const { device, w, h } = useDevice();
  const place: Place = isShortWide(w, h) && device !== 'desktop' ? 'short' : device === 'phone' ? 'phone' : device === 'desktop' ? 'wide' : 'tablet';

  const level = GRID.levels.find((l) => l.num === shown)!;
  const lv = view.levels.find((l) => l.level.num === shown)!;
  const core = useMemo(() => view.topics.filter((t) => t.topic.level === shown && !t.topic.side && !t.topic.fundamental).sort((a, b) => a.topic.order - b.topic.order), [view, shown]);
  const side = view.topics.filter((t) => t.topic.level === shown && t.topic.side);
  const nextLevel = GRID.levels.find((l) => l.num === shown + 1);
  const suggested = plan.topic ? view.byId[plan.topic] : null;

  // ---------- the chosen lesson ----------
  const [sheet, setSheet] = useState<'lesson' | 'tools' | null>(null);
  const close = useBackCloses(sheet !== null, () => setSheet(null));
  const chosen = (picked && view.byId[picked]) || (shown === view.currentLevel ? suggested : null) || core[0];
  const pick = (id: string) => { setPicked(id); if (place !== 'wide') setSheet('lesson'); };
  // leaving from the sheet takes the sheet's place in the history, so Back comes straight here
  const start = (href: string) => navigate(href, sheet !== null);
  const show = (l: number) => { setPicked(null); setShown(l); };

  // ---------- where everything goes ----------
  const field = useRef<HTMLDivElement | null>(null);
  const [W, setW] = useState(() => Math.round(place === 'wide' ? Math.min(1000, w - 216 - panelWidth(w)) : place === 'short' ? w - 300 : w));
  useLayoutEffect(() => {
    const el = field.current!;
    const read = () => setW((was) => { const now = Math.max(300, el.clientWidth); return Math.abs(now - was) > 1 ? now : was; }); // never less, even for the moment a window is half resized
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [place]);
  const labels = core.map((v) => v.topic.title);
  const { wrap, text } = useNames(field);
  const longest = Math.max(...labels.flatMap((l) => l.split(' ')).map((x) => wrap(x, 999).w));
  const things = THINGS[shown] ?? THINGS[1];
  const key = JSON.stringify(labels);
  const map = useMemo(() => {
    const p = paceOf(W, longest, text);
    return { ...p, ...trailMap({ W, ...p, names: labels.map((l) => (width: number) => wrap(l, width)), things: things.map((t) => OUTLINES[t.id]) }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, text, wrap, key, shown, longest]);

  const rows = useMemo(() => map.prints.map((p) => {
    const v = core[p.lesson], st = stateOf(v);
    return {
      ...p, scale: map.scale, energy: v.strength / 100,
      mode: v.topic.id === suggested?.topic.id ? 'current' : st === 'fading' ? 'fading' : st === 'done' || st === 'started' ? 'walked' : 'ghost',
    };
  }), [map, core, suggested]);

  const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const next = rows.find((p) => p.mode === 'current');
    return trail.start(canvas.current, {
      W, H: map.H + 64, up: UP, prints: rows,
      // what lies beyond the next lesson sinks into the mist
      mist: next && [next.y + map.step, map.H + 64],
      rings: [{ x: map.end.x, y: map.end.y + 30, r: 24, c: lv.passed ? '236,240,248' : '200,206,220', a: lv.sceneOpen ? 0.7 : 0.3 }],
    }, reducedMotion);
  }, [map, rows, W, lv.passed, lv.sceneOpen, reducedMotion]);

  // ---------- the level scene, and what else there is ----------
  const parts = scenePartsOf(shown, settings.adult, (id) => !!taskById(id, settings.identity)?.adult);
  const partAt = Math.min(progress.levels[String(shown)]?.parts ?? 0, Math.max(0, parts.length - 1));
  const sceneHref = parts.length ? partHref(parts[lv.passed ? 0 : partAt], shown) : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const due = useMemo(() => engine.dueNow().length, [engine, version]);
  const saveNow = saveDue(lastSave(store), localDate(Date.now()), store.activity().filter((a) => a.ms > 0).length);

  const go: { eyebrow: string; title: string; label: string; href: string; open?: () => void } | null =
    plan.kind === 'level-scene' && shown === view.currentLevel
      ? { eyebrow: `Level ${shown} scene`, title: level.scene.title, label: partAt ? 'Carry on' : 'Play', href: sceneHref }
      : suggested && plan.step
        ? { eyebrow: 'Next', title: suggested.topic.title, label: mainPart(suggested, progress).label, href: '', open: () => { setPicked(suggested.topic.id); setSheet('lesson'); } }
        : due > 0 ? { eyebrow: 'Next', title: 'Keep what you know', label: 'Review', href: '/review' } : null;
  if (go && !go.href && suggested) go.href = `${stepLink(suggested, progress)}`;

  // everything beside the path behind one small button; on a wide screen it is all in the panel
  const tools = place !== 'wide' && (
    <button type="button" className="link" aria-haspopup="dialog" onClick={() => setSheet('tools')}>
      Tools{saveNow && <><i className="path-dot-note" aria-hidden="true" /><span className="sr-only">, and a save file is due</span></>}
    </button>
  );

  const head = (
    <div className="path-title">
      <div className="path-level">
        {shown > 1 && <button type="button" className="path-turn" aria-label={`Back to Level ${shown - 1}`} onClick={() => show(shown - 1)}><Turn /></button>}
        <span className="t-note">Level {shown} of {GRID.levels.length}</span>
        {lv.passed && nextLevel && <button type="button" className="path-turn on" aria-label={`On to Level ${nextLevel.num}`} onClick={() => show(shown + 1)}><Turn /></button>}
      </div>
      <h1 className="t-title">{level.name}</h1>
      <p className="t-note">{lv.ready ? `${upper(inWords(lv.ready))} of ${inWords(lv.core)} done` : `${upper(inWords(lv.core))} lessons, in any order`}</p>
    </div>
  );

  const who = PERSON[shown];
  const main = (
    <>
      <header className="path-head">
        {place !== 'short' && head}
        {who && <Person key={who.id} art={who} still={reducedMotion} />}
      </header>

      <div ref={field} className="path-field" style={{ height: map.H + 64 }}>
        <canvas ref={canvas} aria-hidden="true" style={{ top: -UP, height: map.H + 64 + UP }} />
        {map.things.map((b, i) => <PathArt key={`${shown}-${i}`} art={things[b.art]} box={b} still={reducedMotion} />)}
        <ol className="path-lessons" aria-label={`Level ${shown} lessons`}>
          {map.prints.map((p) => {
            const v = core[p.lesson], n = map.names[p.lesson], on = v.topic.id === suggested?.topic.id;
            const l = wrap(labels[p.lesson], n.w + 0.5);
            const held = place === 'wide' && v === chosen;
            return (
              <li key={v.topic.id}>
                <button type="button" className="path-print" style={printStyle(p, map)} onClick={() => pick(v.topic.id)}
                  aria-label={`${v.topic.title}${on ? ', next on your path' : ''}, ${spoken(v)}`} aria-current={on ? 'step' : undefined}
                  {...(place === 'wide' ? { 'aria-pressed': held } : { 'aria-haspopup': 'dialog' as const })} />
                {/* the name is part of the same choice: a second, larger place to tap, said once */}
                <span className={`path-name ${n.side} ${on ? 'on' : ''} ${v.open ? '' : 'shut'} ${held ? 'held' : ''}`} aria-hidden="true"
                  style={{ left: n.x, top: n.y, width: n.w, height: n.h }} onClick={() => pick(v.topic.id)}>
                  <span className="path-words">{l.lines.map((x, i) => <span key={i}>{x}</span>)}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <section className="path-scene" aria-labelledby="path-scene-name">
        <p className="t-note">{lv.passed ? <><Tick size={14} /> Level {shown} scene, played</> : `Level ${shown} scene`}</p>
        <h2 id="path-scene-name" className="t-head">{level.scene.title}</h2>
        <p className="t-text">
          {lv.sceneOpen || lv.passed ? `${upper(inWords(parts.length))} conversations, one after the other${partAt && !lv.passed ? `. ${upper(inWords(partAt))} done` : ''}.`
            : `${upper(inWords(parts.length))} conversations that use it all. Opens when every lesson above is done.`}
        </p>
        {(lv.sceneOpen || lv.passed) && sceneHref && <Link to={sceneHref} className={`btn ${lv.passed || place === 'phone' || place === 'tablet' ? 'quiet' : ''}`}>{lv.passed ? 'Play it again' : partAt ? 'Carry on' : 'Play the scene'}</Link>}
        {lv.passed && nextLevel && <button type="button" className="btn quiet" onClick={() => { show(shown + 1); window.scrollTo(0, 0); }}>Level {nextLevel.num}: {nextLevel.name}</button>}
      </section>

      {side.length > 0 && (
        <section className="path-more" aria-labelledby="path-more-name">
          <h2 id="path-more-name" className="t-head">Extra lessons</h2>
          <p className="t-note">Worth having, never needed for the level.</p>
          <ul>
            {side.map((v) => (
              <li key={v.topic.id}><button type="button" className="link" onClick={() => pick(v.topic.id)}>{v.topic.title}{wordFor(v) && <span className="t-note">{stateOf(v) === 'done' && <Tick size={14} />}{wordFor(v)}</span>}</button></li>
            ))}
          </ul>
        </section>
      )}
      <div className="path-cards"><SaveReminder day={engine.day()} /><InstallCard /></div>
    </>
  );

  const goBar = go && (
    <>
      {go.open
        ? <button type="button" className="path-go-words" onClick={go.open} aria-haspopup="dialog"><span className="path-go-eyebrow">{go.eyebrow}</span><span className="path-go-name">{go.title}</span></button>
        : <span className="path-go-words"><span className="path-go-eyebrow">{go.eyebrow}</span><span className="path-go-name">{go.title}</span></span>}
      <Link to={go.href} className="btn" aria-label={`${go.label}: ${go.title}`}>{go.label}</Link>
    </>
  );

  return (
    <Screen top={place === 'wide' ? undefined : <TopBar right={tools} />} full className={`path-screen at-${place}`}>
      <div className="path-page">
        {place === 'short' && <aside className="path-left">{head}{goBar && <div className="path-go">{goBar}</div>}</aside>}
        <div className="path-main"><NoClips />{main}</div>
        {place === 'wide' && (
          <aside className="path-panel" aria-label="The lesson you have chosen">
            <LessonCard key={chosen.topic.id} v={chosen} progress={progress} next={chosen === suggested} />
            {chosen.topic.refs.length > 0 && <LessonParts v={chosen} progress={progress} />}
            <Link to={`/topic/${chosen.topic.id}`} className="link">{wordsLink(chosen)}</Link>
            <Tools />
          </aside>
        )}
      </div>
      {(place === 'phone' || place === 'tablet') && goBar && <OverPage><div className="path-dock">{goBar}</div></OverPage>}
      {sheet && (
        <Sheet label={sheet === 'tools' ? 'Tools' : chosen.topic.title} onClose={close}>
          <button type="button" className="path-shut" aria-label="Close" onClick={close}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4.500 4.500l11 11M15.500 4.500l-11 11" /></svg>
          </button>
          {sheet === 'tools' ? (
            <><h2 className="t-title">Tools</h2><Tools ride onGo={start} /><SaveReminder day={engine.day()} /></>
          ) : (
            <>
              <LessonCard v={chosen} progress={progress} next={chosen === suggested} onStart={start} />
              {/* a side sheet has the room for the parts themselves */}
              {place !== 'phone' && chosen.topic.refs.length > 0 && <LessonParts v={chosen} progress={progress} onStart={start} />}
              <a href={`#/topic/${chosen.topic.id}`} className={place === 'phone' ? 'btn quiet lesson-all' : 'link'} onClick={(e) => { e.preventDefault(); start(`/topic/${chosen.topic.id}`); }}>{place === 'phone' ? 'Parts and words' : wordsLink(chosen)}</a>
            </>
          )}
        </Sheet>
      )}
    </Screen>
  );
}

/** the drawing of the trail reaches this far above it */
const UP = 48;
const wordsLink = (v: TopicView) => (v.topic.refs.length ? `See its ${v.topic.refs.length} words` : 'Open the lesson');
const panelWidth = (w: number) => (w >= 1400 ? 400 : 340);
const stepLink = (v: TopicView, progress: Parameters<typeof mainPart>[1]) => stepHref(v.topic, mainPart(v, progress).step);

/** What is written beside an extra lesson's name: nothing until it is started. */
function wordFor(v: TopicView): string {
  switch (stateOf(v)) {
    case 'started': return `${doneOf(v)} of ${stepsOf(v.topic).length} parts`;
    case 'done': return 'Done';
    case 'fading': return 'Fading';
    case 'shut': return 'Opens later';
    default: return '';
  }
}
function spoken(v: TopicView): string {
  const n = stepsOf(v.topic).length;
  switch (stateOf(v)) {
    case 'started': return `started, ${doneOf(v)} of ${n} parts done`;
    case 'done': return 'done';
    case 'fading': return 'fading, a short go brings it back';
    case 'shut': return 'opens later';
    default: return 'not started';
  }
}

/** A print's own place to tap: never smaller than 48, and turned with the foot. */
function printStyle(p: MapOut['prints'][number], m: { scale: number }): CSSProperties {
  const w = Math.max(48, HALF.x * 2 * m.scale + 10), h = Math.max(48, HALF.y * 2 * m.scale + 6);
  return { left: p.x - w / 2, top: p.y - h / 2, width: w, height: h, transform: `rotate(${(p.ang + Math.PI).toFixed(3)}rad)` };
}

const Turn = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4.500L6.500 10l5.500 5.500" /></svg>
);

/** The person of the level, in the box the page keeps for them. */
function Person({ art, still }: { art: (typeof PERSON)[number]; still: boolean }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [s, setS] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!, read = () => setS(el.clientHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={box} className="path-person" aria-hidden="true">{s > 0 && <PathArt art={art} box={{ x: 0, y: 0, w: s, h: s }} still={still} />}</div>;
}

/** The bar at the bottom sits outside the page, like the tabs, so a screen change never carries it along. */
function OverPage({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}

/** While something is open over the page, Back closes it and stays here. Returns what a Close button should do. */
function useBackCloses(open: boolean, shut: () => void): () => void {
  const f = useRef(shut);
  f.current = shut;
  useEffect(() => {
    if (!open) return;
    if (!history.state?.over) history.pushState({ over: 1 }, '', location.href);
    const on = () => f.current();
    window.addEventListener('popstate', on);
    const root = document.documentElement, was = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('popstate', on);
      root.style.overflow = was;
    };
  }, [open]);
  return () => { if (history.state?.over) history.back(); else f.current(); };
}
