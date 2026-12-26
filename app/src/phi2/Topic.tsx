// One topic: its strength, its five steps (any can be started; the next one is only suggested), what opens it, and its
// words. A fundamental shows its ladder instead: how far you can go today.

import { useEffect, useMemo } from 'react';
import { useApp, useStoreVersion } from '../app/context';
import { Link } from '../app/router';
import { Label, Screen, TopBar } from '../ui/kit';
import { describe } from '../screens/learn/parts/common';
import { SaidRoman, SaidThai } from '../screens/learn/parts/Said';
import { fundamentalOf, knownNow, reachOf } from './fundamentals';
import { GRID } from './grid.data';
import { computePhi2, writeProgress } from './progress';
import { nextStep, whole } from './rules';
import { taskById } from '../content/street-seed';
import { useStreet } from '../street/parts/common';
import { STEP_TITLE, sceneHref, stepHref, topicById, type StepName } from './session';
import { STEPS } from './types';
import './path.css';

const STEP_NOTE: Record<StepName, string> = {
  meet: 'See and hear each new word and pattern',
  hear: 'Quick listening games, a different mix each time',
  say: 'A situation, and you speak',
  use: 'Whole sentences: catch them, find them, build them',
  scene: 'A real exchange with someone on the street',
};

const GAME_NOTE: Record<string, Partial<Record<StepName, string>>> = {
  'buy.how-much': { hear: 'Lek’s stall by ear: the fruit, the prices, the words', say: 'He looks at you. What do you say?', use: 'Go shopping: ask, decide, pay the right money', scene: 'Buy mangoes from Lek, start to finish' },
  'numbers.clock': { meet: 'Round the day, one hour at a time', hear: 'Hear a time, find it on the dial', say: 'You see the clock. Say it', use: 'A day of plans: set the time, then make it or miss it', scene: 'Book Ton’s taxi for tomorrow' },
};

export default function Topic({ params }: { params: Record<string, string> }) {
  const { store, engine, settings, content } = useApp();
  const version = useStoreVersion();
  const [street] = useStreet();
  const t = topicById(params.id);
  const { progress, view, write } = useMemo(() => computePhi2(store, engine, { adult: settings.adult }, Date.now()), [store, engine, settings.adult, version]);
  useEffect(() => { if (write) writeProgress(store, write); }, [write, store]);
  if (!t || !view.byId[t.id]) {
    return (
      <Screen top={<TopBar mid="Topic" parent="/path" />} narrow>
        <h1 className="h-l" style={{ margin: '16px 0 12px' }}>Not here</h1>
        <p className="body">That topic does not exist, or sits behind the 18+ setting.</p>
        <Link to="/path" className="pill" style={{ alignSelf: 'flex-start', textDecoration: 'none', marginTop: 12 }}>Path</Link>
      </Screen>
    );
  }
  const v = view.byId[t.id];
  const p = whole(t, progress.topics[t.id]);
  const todo = nextStep(p);
  const theme = GRID.themes.find((x) => x.id === t.theme)?.name ?? '';
  const words = t.refs.map((r) => describe(content, r)).filter((s): s is NonNullable<typeof s> => !!s);
  const steps: StepName[] = t.scenes.length ? [...STEPS, 'scene'] : [...STEPS];
  const done = (s: StepName) => (s === 'scene' ? !!p?.scene : !!p?.testedOut || !!p?.steps[s]);
  const fund = fundamentalOf(t.id);
  const reach = fund ? reachOf(fund, knownNow(store, engine)) : 0;
  const alongside = t.needs.map(topicById).filter((x) => x?.fundamental);
  const more = t.scenes.slice(1).map((id) => taskById(id, settings.identity)).filter((x): x is NonNullable<typeof x> => !!x && (settings.adult || !x.adult));
  const waiting = v.waitingOn.map((id) => GRID.topics.find((x) => x.id === id)?.title ?? id);

  return (
    <Screen top={<TopBar mid={t.title} parent="/path" />} narrow>
      <div className="prompt">
        <Label>{fund ? 'Fundamental' : `Level ${t.level} · ${theme}${t.side ? ' · side path' : ''}`}</Label>
        <h1 className="h-l" style={{ marginTop: 12 }}>{t.title}</h1>
        <p className="body">
          {fund ? `${reach ? `You can ${fund.rungs[reach - 1].can}.` : 'Not started yet.'} ${fund.use}` : v.open ? `Step ${Math.min(v.step, steps.length)} of ${steps.length} · ${v.strength}% strong` : v.blockedBy === 'level' ? `Opens when you reach Level ${t.level - 1}.` : `Opens once ${waiting.join(' and ')} ${waiting.length > 1 ? 'are' : 'is'} 60% strong.`}
          {v.mode === 'fading' && ' · fading: a short review brings it back.'}
        </p>
        {alongside.length > 0 && (
          <p className="small" style={{ margin: 0 }}>
            Goes well with {alongside.map((x, i) => <span key={x!.id}>{i ? ' and ' : ''}<Link to={`/topic/${x!.id}`}>{x!.title}</Link></span>)}.
          </p>
        )}
      </div>

      {fund && (
        <div className="fund-ladder" aria-label="How far you can go">
          {fund.rungs.map((r, i) => (
            <div key={r.label} className={`fund-rung ${i < reach ? 'lit' : i === reach ? 'next' : ''}`}><i aria-hidden="true" /><b>{r.label}</b><span>{r.can[0].toUpperCase() + r.can.slice(1)}</span></div>
          ))}
        </div>
      )}

      {!t.refs.length ? (
        <p className="body">This topic is being written.</p>
      ) : (
        <div className="stack" style={{ marginTop: 8 }}>
          {steps.map((s) => {
            const isNext = v.open && s === todo;
            return (
              <div key={s} className="row" style={{ cursor: 'default' }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontWeight: 600, color: isNext ? '#f2c08a' : undefined }}>{done(s) ? '✓ ' : ''}{STEP_TITLE[s]}</span>
                  <span className="small">{GAME_NOTE[t.id]?.[s] ?? STEP_NOTE[s]}</span>
                </span>
                <span className="row-right">
                  {!v.open ? null : (
                    <Link to={stepHref(t, s)} className={`path-start ${isNext ? '' : 'quiet'}`} aria-label={`${done(s) ? 'Again' : isNext ? 'Start' : 'Try'}: ${STEP_TITLE[s]}`}>{done(s) ? 'Again' : isNext ? 'Start' : 'Try'}</Link>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {v.open && more.length > 0 && (
        <div className="stack" style={{ marginTop: 22 }}>
          <Label>More conversations</Label>
          {more.map((x) => (
            <div key={x.id} className="row" style={{ cursor: 'default' }}>
              <span style={{ fontWeight: 600 }}>{street.done.includes(x.id) ? '✓ ' : ''}{x.title}</span>
              <span className="row-right"><Link to={sceneHref(t, x.id)} className="path-start quiet" aria-label={`${street.done.includes(x.id) ? 'Again' : 'Try'}: ${x.title}`}>{street.done.includes(x.id) ? 'Again' : 'Try'}</Link></span>
            </div>
          ))}
        </div>
      )}

      {words.length > 0 && (
        <div className="stack" style={{ marginTop: 22 }}>
          <Label>{`In this topic · ${words.length}`}</Label>
          {words.map((w) => (
            <div key={w.ref} className="row" style={{ cursor: 'default' }}>
              <span>
                <span className="thai" lang="th">{w.item ? <SaidThai it={w.item} /> : w.thai}</span> <span className="small">{w.item ? <SaidRoman it={w.item} /> : w.roman}</span>
              </span>
              <span className="row-right small">{w.en}</span>
            </div>
          ))}
        </div>
      )}
    </Screen>
  );
}
