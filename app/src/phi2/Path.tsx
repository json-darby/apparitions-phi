// Phi 2 Home: one level at a time, a trail of dot footprints through the fog, one per core topic. Any footprint can be
// started; the lit one is only the suggestion. The fundamentals (count, money, time, days) sit above the trail on their own.
// The trail swings out round two figures (PathArt: a person and a thing from the street), ends at the level scene, and the
// next level is revealed once that scene is passed. Everything shown comes from the engine (phi2/rules).

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useStoreVersion } from '../app/context';
import { Link, navigate } from '../app/router';
import { Screen, TopBar } from '../ui/kit';
import { GRID } from './grid.data';
import { computePhi2, writeProgress } from './progress';
import { next as nextPlan } from './rules';
import { FUNDAMENTALS, knownNow, reachOf } from './fundamentals';
import { partHref, scenePartsOf, STEP_TITLE, stepHref } from './session';
import { taskById } from '../content/street-seed';
import { InstallCard, NoClips, SaveReminder } from '../screens/HomeCards';
import { sp } from '../content/spelling';
import { trail } from './trail';
import { GAP_ART, PathArt } from './PathArt';
import type { TopicView } from './types';
import './path.css';

/** The design's frame: everything is laid out on a 390-wide trail and scaled to the screen. */
const W = 390;
const GAP = 102;
const BOW = 60;
const TOP = 96;
/** from a print's middle to its name, and how far a name may run past the trail's edge into the page's margin */
const NAME = 31;
const BLEED = 14;
/** the middle of each figure: the first stands left of the trail, the second right of it */
const FIGURE = 100;

function modeOf(v: TopicView, current: boolean): 'walked' | 'fading' | 'current' | 'open' | 'ghost' {
  if (current) return 'current';
  if (v.mode === 'fading') return 'fading';
  if (v.step >= 4) return 'walked';
  if (v.open) return 'open';
  return 'ghost';
}

export default function Path() {
  const { store, engine, content, settings, reducedMotion } = useApp();
  const version = useStoreVersion();
  const { progress, view, write } = useMemo(() => computePhi2(store, engine, { adult: settings.adult }, Date.now()), [store, engine, settings.adult, version]);
  // save what the read found (a first move-over, or topics that just opened) after the render, never during it
  useEffect(() => { if (write) writeProgress(store, write); }, [write, store]);
  const plan = useMemo(() => nextPlan(view, progress, { adult: settings.adult }), [view, progress, settings.adult]);
  const [shown, setShown] = useState(view.currentLevel);
  useEffect(() => setShown(view.currentLevel), [view.currentLevel]);

  const level = GRID.levels.find((l) => l.num === shown)!;
  const lv = view.levels.find((l) => l.level.num === shown)!;
  const core = view.topics.filter((t) => t.topic.level === shown && !t.topic.side && !t.topic.fundamental).sort((a, b) => a.topic.order - b.topic.order);
  const known = useMemo(() => knownNow(store, engine), [store, engine, version]);
  const side = view.topics.filter((t) => t.topic.level === shown && t.topic.side);
  const currentId = shown === view.currentLevel ? plan.topic : null;

  // two bows, like the design: the trail swings right round a figure on the left, then left round one on the right
  const geo = useMemo(() => {
    const n = core.length;
    const half = Math.ceil(n / 2);
    const at = (i: number) => TOP + (i + (i < half ? 0 : 0.5)) * GAP; // half a step more where it crosses over
    const bow = (from: number, dir: number, count: number) =>
      Array.from({ length: count }, (_, i) => [W / 2 + dir * BOW * Math.sin((Math.PI * (i + 0.5)) / count), at(from + i)] as [number, number]);
    const line = [...bow(0, 1, half), ...bow(half, -1, n - half)];
    line.push([W / 2, at(n)]);
    const pts = trail.trail(line);
    const sceneY = at(n) + 34;
    const mid = (from: number, to: number) => (at(from) + at(to)) / 2;
    return { pts, sceneY, H: sceneY + 240, half, gaps: [{ x: FIGURE, y: mid(0, half - 1) }, { x: W - FIGURE, y: mid(half, n - 1) }] };
  }, [core.length]);
  // a name sits on the outside of its print and wraps there, so the inside of each bow is left to the figure
  const nameAt = (i: number) => {
    const p = geo.pts[i];
    const right = i < geo.half;
    const from = right ? p.x + NAME : W - p.x + NAME;
    return { outer: right, [right ? 'left' : 'right']: `${(from / W) * 100}%`, maxWidth: `${((W + BLEED - from) / W) * 100}%`, top: `${(p.y / geo.H) * 100}%` };
  };
  const art = GAP_ART[shown] ?? [null, null];

  const prints = core.map((v, i) => {
    const current = v.topic.id === currentId;
    return { ...geo.pts[i], mode: modeOf(v, current), fill: current ? v.step / 5 : v.step >= 4 ? 1 : v.met, energy: v.strength / 100, scale: 1.12 };
  });

  const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const stop = trail.start(canvas.current, {
      W, H: geo.H, prints,
      rings: [{ x: W / 2, y: geo.sceneY, r: 24, c: lv.passed ? '236,240,248' : '200,206,220', a: lv.sceneOpen ? 0.7 : 0.3 }],
      mist: null,
    }, reducedMotion);
    return stop;
  }, [geo, JSON.stringify(prints), lv.passed, lv.sceneOpen, currentId, reducedMotion]);

  const cur = core.find((v) => v.topic.id === currentId);
  const { outer: curRight, ...curPlace } = nameAt(cur ? core.indexOf(cur) : 0);
  const walked = core.filter((v) => v.step >= 4).length;
  const parts = scenePartsOf(shown, settings.adult, (id) => !!taskById(id, settings.identity)?.adult);
  const partAt = Math.min(progress.levels[String(shown)]?.parts ?? 0, Math.max(0, parts.length - 1));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const due = useMemo(() => engine.dueNow().length, [engine, version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const letters = useMemo(() => [...engine.introducedRefs()].filter((r) => r.startsWith('letter:')).length, [engine, version]);
  const nextLevel = GRID.levels.find((l) => l.num === shown + 1);

  return (
    <Screen top={<TopBar mid="Path" />} narrow className="path-screen">
      <div className="path-wrap">
        {shown > 1 && (
          <button type="button" className="path-prev label" onClick={() => setShown(shown - 1)}>
            Level {shown - 1} · {view.levels.find((l) => l.level.num === shown - 1)?.passed ? 'walked' : 'open'}
          </button>
        )}
        <div className="path-banner">
          <div className="path-banner-main">
            <span className="label">Level {shown} of {GRID.levels.length}</span>
            <h1 className="path-title">{level.name}</h1>
            <div className="path-marks" aria-hidden="true">
              {core.map((v) => (
                <i key={v.topic.id} className={v.topic.id === currentId ? 'on' : v.step >= 4 ? 'done' : ''} />
              ))}
            </div>
            <span className="small">{walked} of {core.length} walked · start anywhere</span>
          </div>
          <Link to="/trip" className="path-book" aria-label="Phrasebook, for when you are there">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /><path d="M8 7h6M8 10h6" /></svg>
          </Link>
        </div>

        <NoClips />
        <InstallCard />
        <SaveReminder day={engine.day()} />
        {due > 0 && (
          <Link to="/review" className="path-ears">
            <span><strong>Keep what you know</strong> <span className="small">{due} to refresh{due > 40 ? ', a few at a time' : ''}</span></span>
            <span className="path-start quiet">Review</span>
          </Link>
        )}

        <section className="path-basics" aria-label="Fundamentals">
          <div className="path-basics-head">
            <h2 className="label">Fundamentals</h2>
            <Link to="/foundations" className="small path-basics-all">All lessons</Link>
          </div>
          <Link to={settings.primerDone ? '/foundations' : '/primer'} className="path-ears">
            <span><strong>How Thai works</strong> <span className="small">{settings.primerDone ? '60 short lessons, all open' : 'Tones, sounds and polite endings, in five minutes'}</span></span>
            <span className="path-start quiet">{settings.primerDone ? 'Open' : 'Start'}</span>
          </Link>
          <div className="path-basics-grid">
            {FUNDAMENTALS.map((f) => {
              const n = reachOf(f, known);
              return (
                <Link key={f.topic} to={`/topic/${f.topic}`} className="path-basic" aria-label={`${f.title}: ${n ? `you can ${f.rungs[n - 1].can}` : 'not started'}`}>
                  <strong>{f.title}</strong>
                  <span className="path-basic-reach">{n ? f.rungs[n - 1].label : 'Start'}</span>
                  <span className="path-basic-rungs" aria-hidden="true">{f.rungs.map((r, i) => <i key={r.label} className={i < n ? 'lit' : ''} />)}</span>
                </Link>
              );
            })}
          </div>
          <div className="path-basics-grid pair">
            <Link to="/letters" className="path-basic">
              <strong>Letters</strong>
              <span className="path-basic-reach">{letters ? `${letters} of ${content.letters.length} met` : 'Read the signs'}</span>
            </Link>
            <Link to="/ears" className="path-basic">
              <strong>By ear</strong>
              <span className="path-basic-reach">Two-minute listening</span>
            </Link>
          </div>
        </section>

        <Link to="/night-ride" className="path-ride" aria-label="Night ride, a scooter and the whole city after dark">
          <img src={`${import.meta.env.BASE_URL}packs/ride/card.webp`} alt="" width={960} height={420} decoding="async" />
          <span className="path-ride-words">
            <strong lang="th">ขี่รถกลางคืน</strong>
            <span className="path-ride-say"><i>{sp('kìi rót glaang-kʉʉn')}</i> Night ride</span>
          </span>
          <span className="path-start quiet" aria-hidden="true">Ride</span>
        </Link>

        <div className="path-trail" style={{ aspectRatio: `${W} / ${geo.H}` }}>
          <canvas ref={canvas} aria-hidden="true" />
          {art.map((a, i) => a && <PathArt key={`${shown}-${a.id}`} art={a} {...geo.gaps[i]} W={W} H={geo.H} still={reducedMotion} />)}
          {core.map((v, i) => {
            const p = geo.pts[i];
            const isCur = v.topic.id === currentId;
            const label = `${v.topic.title}${v.open ? `, step ${Math.min(v.step, v.topic.scenes.length ? 5 : 4)} of ${v.topic.scenes.length ? 5 : 4}, ${v.strength}%` : ', locked'}`;
            return (
              <button
                key={v.topic.id}
                type="button"
                className={`path-print ${isCur ? 'current' : ''}`}
                style={{ left: `${(p.x / W) * 100}%`, top: `${(p.y / geo.H) * 100}%` }}
                aria-label={label}
                title={v.open || v.step > 0 ? v.topic.title : undefined}
                onClick={() => navigate(`/topic/${v.topic.id}`)}
              />
            );
          })}
          {core.map((v, i) => {
            if (v.topic.id === currentId) return null;
            const { outer: right, ...place } = nameAt(i);
            return (
              <Link key={v.topic.id} to={`/topic/${v.topic.id}`} tabIndex={-1} aria-hidden="true" className={`path-name ${v.open ? '' : 'shut'} ${right ? '' : 'left'}`}
                style={place}>
                <span>{v.topic.title}</span>
                {v.step > 0 && <small className="num">{v.strength}%{v.mode === 'fading' ? ' · fading' : ''}</small>}
              </Link>
            );
          })}
          {cur && plan.step && (
            <div className={`path-current ${curRight ? '' : 'left'}`} style={curPlace}>
              <span className="path-current-name">{cur.topic.title}</span>
              <Link to={stepHref(cur.topic, plan.step)} className="path-start">Start</Link>
              <span className="path-current-step">Suggested: {STEP_TITLE[plan.step]}</span>
            </div>
          )}
          <div className="path-scene" style={{ top: `${((geo.sceneY + 40) / geo.H) * 100}%` }}>
            <span className="label">Level {shown} scene{lv.passed ? ' ✓' : ''}</span>
            <span className="path-scene-name">{level.scene.title}</span>
            {(lv.sceneOpen || lv.passed) && <span className="small">{parts.length} conversations, one after the other{partAt && !lv.passed ? ` · ${partAt} done` : ''}</span>}
            {(lv.sceneOpen || lv.passed) && <Link to={partHref(parts[lv.passed ? 0 : partAt], shown)} className={`path-start ${lv.passed ? 'quiet' : ''}`}>{lv.passed ? 'Play it again' : partAt ? 'Carry on' : 'Play the scene'}</Link>}
            {!lv.sceneOpen && !lv.passed && <span className="small">Opens once every footprint is walked, in any order.</span>}
            {nextLevel && (
              <button type="button" className="path-reveal" disabled={!lv.passed} onClick={() => setShown(shown + 1)}>
                {lv.passed ? `Reveal Level ${nextLevel.num}` : `Level ${nextLevel.num} waits`}
              </button>
            )}
            {side.length > 0 && (
              <span className="small path-side">
                Side paths:{' '}
                {side.map((s, i) => (
                  <span key={s.topic.id}>{i ? ' · ' : ''}<Link to={`/topic/${s.topic.id}`}>{s.topic.title}</Link></span>
                ))}
              </span>
            )}
          </div>
        </div>
      </div>
    </Screen>
  );
}
