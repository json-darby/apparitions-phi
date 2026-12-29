// One lesson, said plainly: what you will be able to do, how long the next part takes, and one button. The same card is the
// sheet over the path on a phone, the panel beside it on a wide screen, and the head of the lesson's own page.

import { useApp } from '../app/context';
import { Link } from '../app/router';
import { taskById } from '../content/street-seed';
import { CAN_DO, minutesOf, OWN_NOTE, PART } from './cando';
import { fundamentalOf } from './fundamentals';
import { GRID } from './grid.data';
import { nextStep, whole } from './rules';
import { MEET_SET, stepHref, type StepName } from './session';
import { STEPS, type GridTopic, type Phi2Progress, type TopicView } from './types';
import './look.css';
import './path.css';

export const stepsOf = (t: GridTopic): StepName[] => (t.scenes.length ? [...STEPS, 'scene'] : [...STEPS]);
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const inWords = (n: number) => NUM[n] ?? String(n);
export const upper = (s: string) => s[0].toUpperCase() + s.slice(1);

/** How a lesson stands, in the words every screen uses. `next` only on the one the path suggests. */
export type LessonState = 'open' | 'started' | 'done' | 'fading' | 'shut';
export function stateOf(v: TopicView): LessonState {
  if (v.mode === 'fading') return 'fading';
  if (v.step >= 4) return 'done'; // what the level asks for; its conversation may still be to come
  if (v.step > 0) return 'started';
  return v.open ? 'open' : 'shut';
}
export const doneOf = (v: TopicView) => Math.min(v.step, v.topic.scenes.length ? 5 : 4);

/** The part the button starts, and its words. */
export function mainPart(v: TopicView, progress: Phi2Progress): { step: StepName; label: string } {
  const p = whole(v.topic, progress.topics[v.topic.id]);
  const todo = nextStep(p);
  const step = todo === 'scene' && !v.topic.scenes.length ? null : todo;
  if (step) return { step, label: v.step > 0 ? 'Carry on' : 'Start' };
  return v.mode === 'fading' ? { step: 'hear', label: 'Refresh it' } : { step: 'use', label: 'Practise again' };
}

export function Tick({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8.6l3.3 3.2L13 4.6" />
    </svg>
  );
}

export function LessonCard({ v, progress, next, as: H = 'h2', onStart }: { v: TopicView; progress: Phi2Progress; next?: boolean; as?: 'h1' | 'h2'; onStart?: (href: string) => void }) {
  const t = v.topic, fund = fundamentalOf(t.id), state = stateOf(v), steps = stepsOf(t);
  const theme = GRID.themes.find((x) => x.id === t.theme)?.name ?? '';
  const main = mainPart(v, progress), mins = minutesOf(main.step, t.refs.length);
  const can = CAN_DO[t.id];
  const waiting = v.waitingOn.map((id) => GRID.topics.find((x) => x.id === id)?.title ?? id);
  const part = PART[main.step].title.toLowerCase();
  const know = Math.round(v.recall * 100);
  const words = Math.min(MEET_SET, t.refs.length);
  const line =
    state === 'shut' ? (v.blockedBy === 'level' ? `Opens when you reach Level ${t.level - 1}.` : `Opens once ${waiting.join(' and ')} ${waiting.length > 1 ? 'are' : 'is'} well under way.`)
    : state === 'fading' ? `Fading${know >= 10 ? `: you remember about ${know}% of it today` : ''}. A short go brings it back.`
    : state === 'done' && main.step === 'scene' ? `Its four parts are done. The conversation is still to come. About ${mins} minutes.`
    : state === 'done' ? `Finished. You remember about ${know}% of it today.`
    : state === 'started' ? `${upper(inWords(doneOf(v)))} of ${inWords(steps.length)} parts done. Next, ${part}. About ${mins} minutes.`
    : main.step === 'meet' ? `First, ${t.refs.length > words ? `${inWords(words)} of its ${t.refs.length} words` : `its ${inWords(words)} words`}. About ${mins} minutes.`
    : `First, ${part}. About ${mins} minutes.`;
  const [before, about] = line.split(/ (?=About \d+ minutes)/); // the time stays in one piece when the line wraps
  const href = stepHref(t, main.step);
  return (
    <div className="lesson-card">
      <p className={`t-note ${next ? 'is-next' : ''}`}>{next ? 'Next on your path' : fund ? 'A tool you use everywhere' : `Level ${t.level} · ${theme}${t.side ? ' · extra' : ''}`}</p>
      <H className="t-title">{t.title}</H>
      {(can || fund) && <p className="t-text lesson-can">{can ? `${state === 'done' && main.step !== 'scene' ? 'You can' : 'You will be able to'} ${can}.` : fund!.use}</p>}
      {t.refs.length ? <p className="t-note lesson-line">{before}{about && <span className="keep-line"> {about}</span>}</p> : <p className="t-note lesson-line">This lesson is still being written.</p>}
      {v.open && t.refs.length > 0 && (
        <Link to={href} className="btn lesson-go" onClick={(e) => { if (onStart) { e.preventDefault(); onStart(href); } }}>{main.label}</Link>
      )}
    </div>
  );
}

/** The separate parts, any of them a place to start: a line each, with what is done ticked. */
export function LessonParts({ v, progress, notes, onStart }: { v: TopicView; progress: Phi2Progress; notes?: boolean; onStart?: (href: string) => void }) {
  const { settings } = useApp();
  const t = v.topic, p = whole(t, progress.topics[t.id]);
  const done = (s: StepName) => (s === 'scene' ? !!p?.scene : !!p?.testedOut || !!p?.steps[s]);
  const main = v.open ? mainPart(v, progress).step : null;
  const first = t.scenes[0] ? taskById(t.scenes[0], settings.identity) : undefined;
  return (
    <ol className="lesson-parts" aria-label="The parts of this lesson">
      {stepsOf(t).map((s) => {
        const ok = done(s), at = !ok && s === main, note = OWN_NOTE[t.id]?.[s] ?? (s === 'scene' && first ? first.title : PART[s].note);
        const inner = (
          <>
            <span className={`part-mark ${ok ? 'ok' : at ? 'at' : ''}`} aria-hidden="true">{ok && <Tick size={14} />}</span>
            <span className="part-words"><span className="part-name">{PART[s].title}</span>{notes && <span className="t-note">{note}</span>}</span>
            <span className="t-note part-time">{minutesOf(s, t.refs.length)} min</span>
          </>
        );
        const label = `${PART[s].title}${ok ? ', done' : at ? ', next' : ''}, about ${minutesOf(s, t.refs.length)} minutes`;
        return <li key={s}>{v.open ? <Link to={stepHref(t, s)} className="part" aria-label={label} onClick={(e) => { if (onStart) { e.preventDefault(); onStart(stepHref(t, s)); } }}>{inner}</Link> : <span className="part">{inner}</span>}</li>;
      })}
    </ol>
  );
}
