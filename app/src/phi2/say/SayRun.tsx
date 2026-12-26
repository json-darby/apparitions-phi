// Speaking practice, shared by every Say step: a situation, you speak, you hear the model, you rate yourself. A word you have
// not met is shown and played first. Nothing here is ever read by a synthetic voice: with no recording, the words stand alone.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Expression } from '../../anim';
import { useApp } from '../../app/context';
import type { PlayRequest, RecordTarget, SpeechScore } from '../../audio/sound';
import { VERDICT } from '../../audio/verdict';
import { MicIcon, PlayIcon, useSoundState } from '../../audio/SoundLayer';
import { hasClip } from '../../audio/clip';
import { endingToAdd } from '../../content/polite';
import type { Tone } from '../../content/types';
import { Six } from '../../engine/grade';
import { Bubble, Rate, Shell, useVoice } from '../stall/parts';
import { StepDone } from '../StepDone';
import type { TopicStep } from '../session';

export interface SpokenCue {
  scene: string;
  cue: string;
  /** the word it is scheduled under (item:…) */
  ref: string;
  target: RecordTarget;
  /** the recorded model, in the learner's own voice where there is one */
  model: PlayRequest;
  /** not met yet: heard first, so nobody is asked for a word they were never given */
  fresh?: boolean;
  /** said to a person: where the recording has no polite ending, the one to add is shown */
  toSomeone?: boolean;
  /** something to look at (a clock, say) */
  sight?: ReactNode;
}

export function SayRun({ ts, title = 'Say', parent, cues, source, again, onMet, face, still, className }: {
  ts: TopicStep; title?: string; parent: string; cues: SpokenCue[]; source: string; again: () => void;
  /** called before the answer is stored, so the word has its cards */
  onMet: (ref: string) => void;
  face: (s: { speaking: boolean; tones?: Tone[]; expression: Expression; cue: number }) => ReactNode;
  /** the sight replaces the face rather than sitting with the words */
  still?: boolean;
  className?: string;
}) {
  const { engine, sound, settings } = useApp();
  const { recording } = useSoundState();
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState<'cue' | 'busy' | 'shown'>('cue');
  const [peeked, setPeeked] = useState(false);
  const [said, setSaid] = useState(false);
  const [score, setScore] = useState<SpeechScore | null>(null);
  const [good, setGood] = useState(0);
  const { play, speaking, tones } = useVoice();
  const cue = cues[at];
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const voiced = !!cue && hasClip(sound, cue.model);
  const model = (slow = false) => { if (voiced) void play({ ...cue.model, speed: slow ? 'slow' : 'normal' }, false); };
  useEffect(() => {
    if (!cue?.fresh) return;
    setPeeked(true);
    const t = setTimeout(() => model(), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  if (!cue) return <StepDone ts={ts} score={good / Math.max(1, cues.length)} answered={cues.length} onAgain={again} />;

  const show = () => { setPeeked(true); model(); };
  const speak = async () => {
    setPhase('busy');
    const rec = await sound.record({ ...cue.target, hideText: !peeked && phase === 'cue' });
    if (!alive.current) return;
    const sc = rec ? await sound.score(rec, cue.target) : null;
    if (!alive.current) return;
    setSaid((x) => x || !!rec);
    setScore(sc);
    setPhase('shown');
    model();
  };
  const rate = (six: Six) => {
    onMet(cue.ref);
    engine.answer({ ref: cue.ref, skill: 'say', source, own: six, blank: six === Six.Blank || undefined, hints: peeked ? 1 : 0, speechScore: score?.grade ?? null, data: { said, mode: sound.mode } });
    if (six >= Six.Hard) setGood((n) => n + 1);
    setPhase('cue'); setPeeked(false); setSaid(false); setScore(null);
    setAt((n) => n + 1);
  };
  const open = phase === 'shown' || peeked;
  const off = !!recording || phase === 'busy';

  return (
    <Shell className={className} parent={parent} title={title} n={at} total={cues.length} right={cue.fresh ? 'New word' : 'Out loud'}
      face={still && cue.sight ? cue.sight : face({ speaking, tones, expression: phase === 'shown' ? 'smile' : 'neutral', cue: at })}
      foot={phase === 'shown' ? (
        <Rate onRate={rate} miss label="How close was it?" />
      ) : (
        <div className="btn-row">
          {(voiced || !peeked) && <button type="button" className="pill big" onClick={show} disabled={off}><PlayIcon size={14} /> {peeked ? 'Again' : voiced ? 'Hear it first' : 'Show me'}</button>}
          <button type="button" className="pill solid big" onClick={() => void speak()} disabled={off}><MicIcon size={16} /> Say it</button>
        </div>
      )}>
      <div className="stall-cue">
        <p className="body">{cue.scene}</p>
        <h1 className="h-m">{cue.cue}</h1>
      </div>
      <Bubble add={cue.toSomeone ? endingToAdd(cue.target.thai, settings.identity) : null} say={{ who: 'You', thai: cue.target.thai, roman: cue.target.roman ?? '', en: score?.word ? VERDICT[score.word].say : said || phase !== 'shown' ? '' : 'Nothing recorded. Say it now, then rate it.' }} open={open} hidden="Say it before you look" />
      {phase === 'shown' && (
        <div className="stall-replay">
          {voiced && <button type="button" className="pill small" onClick={() => model()}><PlayIcon size={13} /> Hear it</button>}
          {voiced && <button type="button" className="pill small" onClick={() => model(true)}>Slow</button>}
          <button type="button" className="pill small" onClick={() => void speak()}><MicIcon size={13} /> Retry</button>
        </div>
      )}
    </Shell>
  );
}
