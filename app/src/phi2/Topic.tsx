// One lesson on its own page: the same card as on the path (what it is for, how long, one button), then its parts, any of
// which can be started, its other conversations, and its words, folded away until they are wanted. A tool (counting, money,
// the time, the days) shows its ladder too: how far you can go today.

import { useEffect, useMemo } from 'react';
import { useApp, useStoreVersion } from '../app/context';
import { useDevice } from '../app/device';
import { Link } from '../app/router';
import { taskById } from '../content/street-seed';
import type { Item } from '../content/types';
import { describe } from '../screens/learn/parts/common';
import { Ending, saidParts, SaidThai } from '../screens/learn/parts/Said';
import { useStreet } from '../street/parts/common';
import { Screen, TopBar } from '../ui/kit';
import { fundamentalOf, knownNow, reachOf } from './fundamentals';
import { LessonCard, LessonParts, Tick, upper } from './LessonCard';
import { Roman } from './Roman';
import { computePhi2, writeProgress } from './progress';
import { next as nextPlan } from './rules';
import { sceneHref, topicById } from './session';
import './look.css';
import './path.css';

/** The word as it is said aloud, its polite ending in grey, as everywhere else. */
function Said({ it }: { it: Item }) {
  const { settings } = useApp();
  const p = saidParts(it, settings.identity);
  return <><Roman>{p.roman}</Roman>{p.end && <Ending text={p.end.roman} voiced={p.voiced} />}</>;
}

export default function Topic({ params }: { params: Record<string, string> }) {
  const { store, engine, settings, content } = useApp();
  const version = useStoreVersion();
  const [street] = useStreet();
  const { w } = useDevice();
  const t = topicById(params.id);
  const { progress, view, write } = useMemo(() => computePhi2(store, engine, { adult: settings.adult }, Date.now()), [store, engine, settings.adult, version]);
  useEffect(() => { if (write) writeProgress(store, write); }, [write, store]);
  if (!t || !view.byId[t.id]) {
    return (
      <Screen top={<TopBar mid="Lesson" parent="/path" />} full>
        <div className="lesson-page">
          <div className="lesson-side">
            <h1 className="t-title">Not here</h1>
            <p className="t-text">That lesson does not exist, or sits behind the 18+ setting.</p>
            <Link to="/path" className="btn quiet">Back to the path</Link>
          </div>
        </div>
      </Screen>
    );
  }
  const v = view.byId[t.id];
  const next = nextPlan(view, progress, { adult: settings.adult }).topic === t.id;
  const words = t.refs.map((r) => describe(content, r)).filter((s): s is NonNullable<typeof s> => !!s);
  const fund = fundamentalOf(t.id);
  const reach = fund ? reachOf(fund, knownNow(store, engine)) : 0;
  const alongside = t.needs.map(topicById).filter((x): x is NonNullable<typeof x> => !!x?.fundamental);
  const more = t.scenes.slice(1).map((id) => taskById(id, settings.identity)).filter((x): x is NonNullable<typeof x> => !!x && (settings.adult || !x.adult));

  return (
    <Screen top={<TopBar parent="/path" />} full>
      <div className="lesson-page">
        <div className="lesson-side">
          <LessonCard v={v} progress={progress} next={next} as="h1" />
          {fund && (
            <section aria-labelledby="ladder">
              <h2 id="ladder" className="t-head">{reach ? `You can ${fund.rungs[reach - 1].can}` : 'How far you can go'}</h2>
              <ol className="fund-ladder">
                {fund.rungs.map((r, i) => (
                  <li key={r.label} className={`fund-rung ${i < reach ? 'lit' : ''}`}>
                    <span className={`part-mark ${i < reach ? 'ok' : i === reach ? 'at' : ''}`} aria-hidden="true">{i < reach && <Tick size={14} />}</span>
                    <b>{r.label}</b><span>{upper(r.can)}{i < reach && <span className="sr-only">, done</span>}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {t.refs.length > 0 && (
            <section aria-labelledby="parts">
              <h2 id="parts" className="t-head">Parts</h2>
              <LessonParts v={v} progress={progress} notes />
            </section>
          )}
          {alongside.length > 0 && (
            <p className="t-note">Goes well with {alongside.map((x, i) => <span key={x.id}>{i ? ' and ' : ''}<Link to={`/topic/${x.id}`}>{x.title.toLowerCase()}</Link></span>)}.</p>
          )}
        </div>

        <div className="lesson-rest">
          {v.open && more.length > 0 && (
            <section aria-labelledby="more">
              <h2 id="more" className="t-head">More conversations</h2>
              <ul className="lesson-parts">
                {more.map((x) => {
                  const ok = street.done.includes(x.id);
                  return (
                    <li key={x.id}>
                      <Link to={sceneHref(t, x.id)} className="part" aria-label={`${x.title}${ok ? ', done' : ''}`}>
                        <span className={`part-mark ${ok ? 'ok' : ''}`} aria-hidden="true">{ok && <Tick size={14} />}</span>
                        <span className="part-words"><span className="part-name">{x.title}</span></span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {words.length > 0 && (
            <details className="lesson-words" open={w >= 700 || undefined}>
              <summary><h2 className="t-head">{words.length} words and patterns</h2>
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4.500L6.500 10l5.500 5.500" /></svg>
              </summary>
              <ul className="word-lines">
                {words.map((x) => (
                  <li key={x.ref} className="word-line">
                    <span><span className="thai" lang="th">{x.item ? <SaidThai it={x.item} /> : x.thai}</span><span className="line-roman">{x.item ? <Said it={x.item} /> : <Roman>{x.roman}</Roman>}</span></span>
                    <span className="en">{x.en}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </Screen>
  );
}
