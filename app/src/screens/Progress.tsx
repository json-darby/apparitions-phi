// Progress: the levels walked, streak and minutes, items by strength, strengths by
// skill and the weakest words, then the optional day plan and its checkpoints.

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useApp, useStoreVersion } from '../app/context';
import { addDays, localDate } from '../core/dates';
import { SKILLS, type Skill } from '../content/types';
import { checkpointDays, spineFor } from '../path/pathway';
import { Label, ListHead, Meter, Screen, Stat, TopBar } from '../ui/kit';
import { GRID } from '../phi2/grid.data';
import { computePhi2 } from '../phi2/progress';
import { SaidThai } from './learn/parts/Said';
import { FitText } from '../ui/FitText';
import { Link } from '../app/router';

const SKILL_LABEL: Record<Skill, string> = { hear: 'Hear it', say: 'Say it', read: 'Read it', write: 'Write it', tone: 'Name its tone' };

export default function Progress() {
  const { engine, store, content, settings } = useApp();
  const v = useStoreVersion();
  const day = engine.day();

  const data = useMemo(() => {
    const activity = store.activity();
    const today = localDate(Date.now());
    const weekAgo = addDays(today, -6);
    const minsToday = (activity.find((a) => a.date === today)?.ms ?? 0) / 60_000;
    const minsWeek = activity.filter((a) => a.date >= weekAgo).reduce((s, a) => s + a.ms, 0) / 60_000;
    const minsAll = activity.reduce((s, a) => s + a.ms, 0) / 60_000;
    const cards = store.allCards();
    const bySkill = SKILLS.map((k) => {
      const rows = cards.filter((c) => c.skill === k);
      const r = rows.length ? rows.reduce((s, c) => s + engine.retrievability(c), 0) / rows.length : 0;
      return { skill: k, n: rows.length, r };
    });
    const refs = [...engine.introducedRefs()];
    const weak = refs
      .map((r) => ({ r, s: engine.strengthOf(r) }))
      .sort((a, b) => a.s - b.s)
      .slice(0, 8);
    const activeDays = new Set(activity.filter((a) => a.ms > 60_000).map((a) => a.date));
    const checkpoints = store.get<Record<string, { score: number; date: string }>>('checkpoints', {});
    return { minsToday, minsWeek, minsAll, bySkill, weak, activeDays, checkpoints, bands: engine.strengthBands(), met: refs.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);

  const path = useMemo(() => computePhi2(store, engine, { adult: settings.adult }, Date.now()).view, [store, engine, settings.adult, v]); // eslint-disable-line react-hooks/exhaustive-deps
  const here = GRID.levels.find((l) => l.num === path.currentLevel)!;

  const total = data.bands.new + data.bands.weak + data.bands.ok + data.bands.strong || 1;

  const panel = (
    <div className="stack gap-6">
      <section>
        <ListHead title="Weakest" />
        {data.weak.length === 0 && <p className="small">Nothing met yet.</p>}
        {data.weak.map(({ r, s }) => {
          const it = content.item(r);
          const l = content.letter(r);
          const p = content.pattern(r);
          return (
            <div key={r} className="row" style={{ cursor: 'default' }}>
              <span className="hrow" style={{ gap: 10 }}>
                <span className="thai">{it ? <SaidThai it={it} /> : l?.char ?? p?.frame}</span>
                <span className="small">{it?.en ?? l?.name ?? p?.en}</span>
              </span>
              <span className="row-right num">{Math.round(s * 100)}%</span>
            </div>
          );
        })}
      </section>
      <section>
        <ListHead title="Checkpoints" />
        {checkpointDays(settings.courseDays).map((d) => {
          const c = data.checkpoints[d];
          return (
            <div key={d} className="row" style={{ cursor: 'default' }}>
              <span>{d === settings.courseDays ? 'Final assessment' : d === 30 ? 'Midpoint' : `Day ${d}`}</span>
              <span className="row-right">{c ? `${Math.round(c.score * 100)}%` : day >= d ? 'Open' : `Day ${d}`}</span>
            </div>
          );
        })}
      </section>
    </div>
  );

  const cps = checkpointDays(settings.courseDays);
  const daysDone = Array.from({ length: settings.courseDays }, (_, i) => addDays(settings.startDate, i)).filter((d) => data.activeDays.has(d)).length;
  const hours = data.minsAll / 60;

  return (
    <Screen top={<TopBar mid="Progress" parent="/" right={<Link to="/readiness" className="pill text small" style={{ textDecoration: 'none' }}>Readiness</Link>} />} panel={panel}>
      <div className="page-head">
        <Label>Level {here.num} · {here.name}</Label>
        <h1 className="h-page">Progress</h1>
      </div>
      <div className="bigstats">
        <BigStat value={data.met} label="items met" />
        <BigStat value={data.bands.strong} label="known well" />
        <BigStat value={<>{hours < 10 ? hours.toFixed(1) : Math.round(hours)}<small> h</small></>} label="practised" />
      </div>
      <p className="small" style={{ margin: '10px 0 0' }}>
        {engine.streak()} day streak · {Math.round(data.minsToday)} min today · {Math.round(data.minsWeek)} min this week
      </p>

      <section className="page-section">
        <ListHead title="The path" note="Footprints walked" />
        <div className="stack gap-4">
          {path.levels.map((l) => {
            const reached = l.level.num <= path.currentLevel;
            return (
              <div key={l.level.num} className="skill-meter" style={{ opacity: reached ? 1 : 0.5 }}>
                <div className="hrow between">
                  <span>{l.level.num} · {l.level.name}</span>
                  <span className="num fg2">{l.passed ? 'Passed' : `${l.ready} of ${l.core}`}</span>
                </div>
                <Meter value={l.strength / 100} />
              </div>
            );
          })}
        </div>
      </section>

      <section className="page-section">
        <ListHead title="By skill" note="Recall right now" />
        <div className="stack gap-4">
          {data.bySkill.map((s) => (
            <div key={s.skill} className="skill-meter">
              <div className="hrow between">
                <span>{SKILL_LABEL[s.skill]}</span>
                <span className="num fg2">{s.n ? `${Math.round(s.r * 100)}%` : '—'}</span>
              </div>
              <Meter value={s.r} />
            </div>
          ))}
        </div>
      </section>

      <section className="page-section">
        <ListHead title="Items by strength" />
        <div style={{ display: 'flex', height: 6, gap: 2, marginBottom: 12, borderRadius: 3, overflow: 'hidden' }} aria-hidden>
          {(['new', 'weak', 'ok', 'strong'] as const).map((k, i) => (
            <div key={k} style={{ flex: data.bands[k] / total, background: ['#3a3a3a', 'var(--bad)', 'var(--amber)', 'var(--good)'][i] }} />
          ))}
        </div>
        <div className="stats four" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          <Stat label="Just met" value={data.bands.new} />
          <Stat label="Weak" value={data.bands.weak} />
          <Stat label="Holding" value={data.bands.ok} />
          <Stat label="Strong" value={data.bands.strong} />
        </div>
      </section>

      <section className="page-section">
        <ListHead title="Day-by-day plan" note={`Optional · ${daysDone} of ${settings.courseDays} days`} />
        <div className="path-dots" role="list" aria-label={`${settings.courseDays}-day path`}>
          {Array.from({ length: settings.courseDays }, (_, i) => {
            const d = i + 1;
            const did = data.activeDays.has(addDays(settings.startDate, i));
            const isToday = d === day;
            const cp = cps.includes(d);
            const state = did ? 'done' : isToday ? 'now' : d < day ? 'missed' : '';
            return (
              <span
                key={d}
                role="listitem"
                className={`path-dot ${cp ? 'cp' : ''} ${state}`}
                title={`Day ${d}: ${spineFor(d, settings.courseDays).focus}`}
                aria-label={`Day ${d}${cp ? ', checkpoint' : ''}${did ? ', done' : isToday ? ', today' : ''}`}
              />
            );
          })}
        </div>
        <div className="path-key small" aria-hidden>
          <span><i className="path-dot done" />Done</span>
          <span><i className="path-dot now" />Today</span>
          <span><i className="path-dot cp" />Checkpoint</span>
        </div>
      </section>

      <ExtrasProgress />
    </Screen>
  );
}

/** Extras sit outside the day plan; their marks still show here. */
function ExtrasProgress() {
  useStoreVersion();
  const [heard, setHeard] = useState<number | null>(null);
  const [cards, setCards] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    import('../tapes/db')
      .then(({ loadState }) => loadState())
      .then((s) => {
        if (!alive) return;
        setHeard(s.heard.length);
        setCards(Object.keys(s.cards).length);
      })
      .catch(() => alive && (setHeard(0), setCards(0)));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <section className="page-section">
      <ListHead title="Extras" note="outside the day plan" />
      <div className="stats four" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <Stat label="The Tapes · units heard" value={heard ?? '…'} />
        <Stat label="The Tapes · cards met" value={cards ?? '…'} />
      </div>
      <div className="hrow wrap" style={{ gap: 8, marginTop: 12 }}>
        <Link to="/tapes" className="pill small" style={{ textDecoration: 'none' }}>The Tapes</Link>
        <Link to="/tapes/cards" className="pill small" style={{ textDecoration: 'none' }}>Flashcards</Link>
      </div>
    </section>
  );
}

function BigStat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="bigstat">
      <FitText className="v num" min={16}>{value}</FitText>
      <span className="small">{label}</span>
    </div>
  );
}
