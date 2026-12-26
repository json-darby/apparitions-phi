// The pieces the listening games share: the frame (a face, the work, the foot), what was said, the answers and the rating.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../../app/context';
import { useDevice } from '../../app/device';
import type { PlayRequest } from '../../audio/sound';
import { PlayIcon, useSoundState } from '../../audio/SoundLayer';
import type { Tone } from '../../content/types';
import { Six } from '../../engine/grade';
import { useKeys } from '../../input/keys';
import { Ending } from '../../screens/learn/parts/Said';
import { FitText } from '../../ui/FitText';
import { Label, RunRail, Screen, TopBar } from '../../ui/kit';
import { ThaiLine } from '../../ui/ThaiLine';
import { knownChars, readable } from '../script';
import '../../screens/learn/learn.css';
import './stall.css';

export type Say = { who: string; thai: string; roman: string; en?: string };

/** Introduce a word at its first look. Its reading card waits until every letter in it has been taught. */
export function useMeet() {
  const { engine, content } = useApp();
  return (id: string) => {
    const ref = `item:${id}`;
    if (engine.isIntroduced(ref)) return;
    const thai = content.item(ref)?.thai ?? '';
    engine.introduce(ref, readable(thai, knownChars(engine, content)) ? undefined : ['hear']);
  };
}

/** Play a line and know when Lek himself is the one speaking. */
export function useVoice() {
  const { sound } = useApp();
  const [speaking, setSpeaking] = useState(false);
  const [tones, setTones] = useState<Tone[] | undefined>();
  const seq = useRef(0);
  useEffect(() => () => { seq.current = -1; sound.stop(); }, [sound]);
  const play = async (r: PlayRequest, lek: boolean) => {
    if (seq.current < 0) seq.current = 0;
    const id = ++seq.current;
    setTones(r.tones);
    setSpeaking(lek);
    await sound.play(r);
    if (seq.current === id) setSpeaking(false);
  };
  return { play, speaking, tones };
}

export function Shell({ title, parent, n, total, right, face, children, foot, className = '' }: {
  className?: string; title: string; parent: string; n: number; total: number; right?: ReactNode; face: ReactNode; children: ReactNode; foot: ReactNode;
}) {
  const { device } = useDevice();
  return (
    <Screen top={<TopBar mid={title} parent={parent} />} className={`stall-screen ${className}`}>
      <RunRail n={n} total={total} left={device === 'phone' ? title : `${Math.min(n + 1, total)} of ${total}`} right={right} />
      <div className="stall">
        <div className="stall-face">{face}</div>
        <div className="stall-work">
          <div className="stall-main">{children}</div>
          <div className="learn-foot stall-foot">{foot}</div>
        </div>
      </div>
    </Screen>
  );
}

/** What was said: hidden while it is a listening question, then the script with its romanisation and meaning. */
export function Bubble({ say, open, hidden = 'Listen', add }: { say: Say; open: boolean; hidden?: string; /** a polite ending the recording leaves out, yours to add */ add?: { thai: string; roman: string } | null }) {
  // the name lights up while the clip plays (the usual sound chip would sit on the fruit)
  const { caption } = useSoundState();
  return (
    <div className={`stall-bubble ${caption ? 'live' : ''}`}>
      <Label>{say.who}</Label>
      {open ? (
        <>
          <FitText className="thai-l" lang="th" min={18}><ThaiLine thai={say.thai} />{add && <Ending text={add.thai} thai />}</FitText>
          <FitText className="roman" min={11}>{say.roman}{add && <Ending text={add.roman} />}</FitText>
          <FitText className="small" min={10}>{say.en ?? ''}</FitText>
        </>
      ) : (
        <span className="stall-hidden">{hidden}</span>
      )}
    </div>
  );
}

export function Replay({ onPlay }: { onPlay: (slow: boolean) => void }) {
  return (
    <div className="stall-replay">
      <button type="button" className="pill small" onClick={() => onPlay(false)}><PlayIcon size={13} /> Again</button>
      <button type="button" className="pill small" onClick={() => onPlay(true)}>Slow</button>
    </div>
  );
}

const RATES: { six: Six; label: string }[] = [{ six: Six.Hard, label: 'Hard' }, { six: Six.Good, label: 'Good' }, { six: Six.Easy, label: 'Easy' }];
const MISS = { six: Six.Blank, label: 'Missed it' };

/** The rating row, after an answer. `miss` adds "Missed it" for speaking, where only you can judge. */
export function Rate({ onRate, miss, label = 'How did that feel?' }: { onRate: (s: Six) => void; miss?: boolean; label?: string }) {
  const opts = miss ? [MISS, ...RATES] : RATES;
  useKeys((a) => {
    if (a.type === 'rate' && a.n <= opts.length) { onRate(opts[a.n - 1].six); return true; }
  });
  return (
    <div className="stack gap-2">
      <Label>{label}</Label>
      <div className="stall-rate" style={{ gridTemplateColumns: `repeat(${opts.length}, minmax(0, 1fr))` }} role="group" aria-label={label}>
        {opts.map((o) => <button key={o.six} type="button" className="pill" onClick={() => onRate(o.six)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export function Next({ onNext, note, label = 'Next' }: { onNext: () => void; note: string; label?: string }) {
  useKeys((a) => { if (a.type === 'confirm') { onNext(); return true; } });
  return (
    <div className="stack gap-2">
      <p className="small" style={{ margin: 0 }}>{note}</p>
      <button type="button" className="pill solid big wide" onClick={onNext}>{label}</button>
    </div>
  );
}

export type Mark = 'right' | 'wrong' | 'on' | '';

/** A small number pad, so the phone's own keyboard never covers the stall. A real keyboard types too. */
export function Pad({ value, onChange, onEnter, disabled }: { value: string; onChange: (v: string) => void; onEnter: () => void; disabled?: boolean }) {
  const press = (k: string) => {
    if (disabled) return;
    if (k === 'back') onChange(value.slice(0, -1));
    else if (k === 'ok') { if (value) onEnter(); }
    else if (value.length < 4) onChange((value + k).replace(/^0+/, ''));
  };
  const latest = useRef(press);
  latest.current = press;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'back' : e.key === 'Enter' ? 'ok' : null;
      if (!k) return;
      e.preventDefault();
      latest.current(k);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  return (
    <div className="stall-pad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'].map((k) => (
        <button key={k} type="button" onClick={() => press(k)} disabled={disabled || (k === 'ok' && !value)} className={k === 'ok' ? 'ok' : ''} aria-label={k === 'back' ? 'Delete' : k === 'ok' ? 'Enter the price' : k}>
          {k === 'back' ? '⌫' : k === 'ok' ? 'Enter' : k}
        </button>
      ))}
    </div>
  );
}

export function Amount({ value, state, was, unit = 'baht' }: { unit?: string; value: string; state: 'typing' | 'right' | 'wrong'; was: number }) {
  return (
    <div className={`stall-amount num ${state}`} aria-live="polite">
      <span className={value ? '' : 'none'}>{value || '0'}</span>{unit && <small>{unit}</small>}
      {state === 'wrong' && <em>It was {was}</em>}
    </div>
  );
}

export function Meanings({ options, onPick, mark, disabled }: { options: string[]; onPick: (id: string) => void; mark: (id: string) => Mark; disabled?: boolean }) {
  const { content } = useApp();
  useKeys((a) => { if (a.type === 'rate' && a.n <= options.length) { onPick(options[a.n - 1]); return true; } }, !disabled);
  return (
    <div className="stall-opts">
      {options.map((id) => (
        <button key={id} type="button" className={`stall-opt ${mark(id)}`} onClick={() => onPick(id)} disabled={disabled}>{content.item(`item:${id}`)?.en ?? id}</button>
      ))}
    </div>
  );
}
