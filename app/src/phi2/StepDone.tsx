// The end of one topic step, on whichever practice screen ran it: passed or not, and the way back to the topic.

import { useEffect, useRef, useState } from 'react';
import { Link } from '../app/router';
import { useApp } from '../app/context';
import { Label, Screen, TopBar } from '../ui/kit';
import { readProgress } from './progress';
import { nextStep, whole } from './rules';
import { finishStep, PASS_AT, STEP_TITLE, stepHref, type TopicStep } from './session';

export function StepDone({ ts, score, answered, onAgain }: { ts: TopicStep; score: number; answered: number; onAgain?: () => void }) {
  const { store, engine, settings } = useApp();
  const [passed, setPassed] = useState<boolean | null>(null);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    setPassed(finishStep(store, engine, settings.adult, ts, answered ? score : ts.step === 'meet' ? 1 : 0));
  }, [store, engine, settings.adult, ts, score, answered]);
  const pct = Math.round(score * 100);
  const title = STEP_TITLE[ts.step];
  const back = `/topic/${ts.topic.id}`;
  // after a pass, the next suggested step of the topic; with nothing to practise yet, Meet
  const todo = passed ? nextStep(whole(ts.topic, readProgress(store)?.topics[ts.topic.id])) : null;
  const on = answered === 0 && ts.step !== 'meet' ? 'meet' : todo && todo !== ts.step && (todo !== 'scene' || ts.topic.scenes.length) ? todo : null;
  return (
    <Screen top={<TopBar mid={ts.topic.title} parent={back} />} narrow>
      <div className="prompt">
        <Label>{`${ts.topic.title} · ${title}`}</Label>
        <h1 className="h-l" style={{ marginTop: 12 }}>{passed === null ? '…' : passed ? `${title} passed.` : answered === 0 ? 'Meet a few words first.' : 'Nearly there.'}</h1>
        <p className="body">
          {ts.step === 'meet'
            ? 'Every word and pattern in this topic is met. They come back in your reviews from here.'
            : answered === 0
              ? 'This step practises words you have met, and there are none in this topic yet.'
              : passed
                ? `${pct}% right first time. The topic grows stronger.`
                : `${pct}% right first time; ${Math.round(PASS_AT * 100)}% passes. The misses come back first, so another go is quicker.`}
        </p>
      </div>
      <div className="learn-foot">
        <div className="btn-row">
          {passed === false && answered > 0 && (onAgain ? (
            <button className="pill" type="button" onClick={onAgain}>Try again</button>
          ) : (
            <Link to={stepHref(ts.topic, ts.step)} className="pill" style={{ textDecoration: 'none' }}>Try again</Link>
          ))}
          <Link to={back} className={`pill ${on ? '' : 'solid'}`} style={{ textDecoration: 'none' }}>Back to the topic</Link>
          {on && <Link to={stepHref(ts.topic, on)} className="pill solid" style={{ textDecoration: 'none' }}>{`${answered === 0 ? '' : 'Next: '}${STEP_TITLE[on]}`}</Link>}
        </div>
      </div>
    </Screen>
  );
}
