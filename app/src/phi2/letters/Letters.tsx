// Thai letters (/letters, and /letters?set=n for a go at one set). Five sets, all open: look at a few, hear them, match them
// to their sounds, then read real words made only of letters and vowel shapes already met.

import { useEffect, useMemo, useRef, useState } from 'react';
import { LetterFromDots, personColour } from '../../anim';
import { useApp, useStoreVersion } from '../../app/context';
import { Link, useRoute } from '../../app/router';
import type { PlayRequest } from '../../audio/sound';
import type { Item, Letter, VoiceId } from '../../content/types';
import type { Six } from '../../engine/grade';
import { useKeys } from '../../input/keys';
import { clipVoices, letterPlay, listenForm, VOICE_ORDER, VOICE_WHO } from '../../screens/learn/parts/common';
import { Face } from '../../street/parts/Face';
import { FitText } from '../../ui/FitText';
import { Label, Screen, TopBar } from '../../ui/kit';
import { lettersMet, readable } from '../script';
import { Next, Rate, Replay, Shell, useVoice, type Mark } from '../stall/parts';
import { counts, letterRound, noteFor, type LetterStep } from './rounds';
import { CHANGES, lettersOf, namedAfter, SETS, shown, soundHint, soundOf, type LetterSet } from './sets';
import './letters.css';

export default function Letters() {
  const { query } = useRoute();
  const set = SETS.find((s) => String(s.n) === query.get('set'));
  const [run, setRun] = useState(0);
  return set ? <Run key={`${set.n}:${run}`} set={set} again={() => setRun((n) => n + 1)} /> : <Sets />;
}

/** The voices with a clip of this letter's name. The two spare ones (x1 a woman, x2 a man) stand in only where the four have none. */
const voicesOf = (l: Letter): string[] => {
  const has = (v: string) => !!l.media?.audio?.[`${v}.normal`];
  const own = VOICE_ORDER.filter(has);
  return own.length ? own : ['x1', 'x2'].filter(has);
};
const nameIn = (l: Letter, v: string | undefined): PlayRequest => ({ ...letterPlay(l), ...(v?.startsWith('x') ? { castVoice: v, voice: v === 'x1' ? 'f1' : 'm1' } : { voice: v as VoiceId }) });
const wordsReadable = (items: Item[], known: ReadonlySet<string>) => new Set(items.filter((i) => readable(i.thai, known)).map((i) => i.thai)).size;

function Sets() {
  const { engine, content } = useApp();
  const version = useStoreVersion();
  const { play } = useVoice();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { met, can } = useMemo(() => ({ met: engine.introducedRefs(), can: wordsReadable(content.items, lettersMet(engine, content)) }), [engine, content, version]);
  const count = content.letters.filter((l) => met.has(`letter:${l.id}`)).length;
  const next = SETS.find((s) => lettersOf(s.n, content.letters).some((l) => !met.has(`letter:${l.id}`)));
  return (
    <Screen top={<TopBar mid="Letters" parent="/path" />} className="letters-screen">
      <div className="page-head">
        <h1 className="h-page">Letters</h1>
        <p className="body" style={{ margin: 0 }}>{count ? `${count} of ${content.letters.length} met. You can read ${can} of the words in the course.` : 'Read the signs yourself. Every word keeps its romanisation, so take these at your own speed.'}</p>
      </div>
      <div className="letter-sets">
        {SETS.map((s) => {
          const ls = lettersOf(s.n, content.letters);
          const got = ls.filter((l) => met.has(`letter:${l.id}`)).length;
          return (
            <section key={s.n} className={`letter-set ${next?.n === s.n ? 'next' : ''}`} aria-label={`Set ${s.n}, ${s.title}`}>
              <div className="letter-set-head">
                <div>
                  <span className="label">Set {s.n} · {got ? `${got} of ${ls.length}` : `${ls.length} letters`}</span>
                  <h2>{s.title}</h2>
                </div>
                <Link to={`/letters?set=${s.n}`} className={`path-start ${next?.n === s.n ? '' : 'quiet'}`} aria-label={`${got ? 'Carry on with' : 'Start'} set ${s.n}`}>{got === ls.length ? 'Practise' : got ? 'Carry on' : 'Start'}</Link>
              </div>
              <p className="small">{s.note}</p>
              <div className="letter-tiles">
                {ls.map((l) => (
                  <button key={l.id} type="button" lang="th" className={`thai ${met.has(`letter:${l.id}`) ? 'met' : ''}`} aria-label={`Hear ${l.name}`} onClick={() => void play(nameIn(l, voicesOf(l)[0]), false)}>{shown(l)}</button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <p className="small letters-more">Tap a letter to hear it. <Link to="/writing">Draw them by hand</Link> · <Link to="/library?tab=letters">See them on signs</Link></p>
    </Screen>
  );
}

const TONE_NOTE: Record<string, string> = { low: 'starts low, stays low', falling: 'starts high, drops', high: 'high, and climbing a little', rising: 'dips, then climbs' };
const KIND = { hear: 'By ear', sound: 'Its sound', mark: 'Its tone', read: 'Read it' };
const ASK = { hear: 'Which letter is it?', sound: 'What sound does it make?', mark: 'Which tone does it give?', read: 'How does it sound?' };

function Run({ set, again }: { set: LetterSet; again: () => void }) {
  const { engine, content, settings, sound } = useApp();
  const { play, speaking } = useVoice();
  const letter = (id: string) => content.letter(`letter:${id}`)!;
  const item = (id: string) => content.item(`item:${id}`)!;
  const words = useMemo(() => content.items.filter((i) => settings.adult || !content.entry(`item:${i.id}`)?.adult), [content, settings.adult]);
  const [before] = useState(() => wordsReadable(content.items, lettersMet(engine, content)));
  const [queue, setQueue] = useState<LetterStep[]>(() => letterRound(set.n, content.letters, words, { met: (id) => engine.isIntroduced(`letter:${id}`), strength: (id) => engine.strengthOf(`letter:${id}`) }));
  const [first] = useState(() => queue.filter((x) => x.t === 'q').length);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [ans, setAns] = useState<{ ok: boolean; pick: string } | null>(null);
  const t0 = useRef(0);
  const ms = useRef(0);
  const replays = useRef(0);
  const lastVoice = useRef<string | null>(null);
  const step = queue[at];
  const reading = step?.t === 'q' && step.q.kind === 'read';
  const id = !step ? '' : step.t === 'look' ? step.id : step.q.id;

  const line = useMemo((): PlayRequest | null => {
    if (!id) return null;
    let vs: string[] = reading ? clipVoices(item(id)) : voicesOf(letter(id));
    if (!vs.length) vs = ['f1'];
    const others = vs.filter((v) => v !== lastVoice.current);
    const v = (others.length ? others : vs)[Math.floor(Math.random() * (others.length || vs.length))];
    lastVoice.current = v;
    return reading ? listenForm(item(id), v as VoiceId) : nameIn(letter(id), v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, content]);
  const say = (slow = false) => line && play({ ...line, speed: slow ? 'slow' : 'normal' } as PlayRequest, true);
  // only a question for the ear plays first; the others would be given away by it
  const opens = step?.t === 'look' || (step?.t === 'q' && step.q.kind === 'hear');
  useEffect(() => {
    if (!step) return;
    replays.current = 0;
    t0.current = performance.now();
    const t = opens ? setTimeout(() => void say(), 350) : undefined;
    return () => { clearTimeout(t); sound.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  const hear = (slow: boolean) => { if (!ans) replays.current++; void say(slow); };
  useKeys((a) => { if (a.type === 'play' && (opens || ans)) { hear(false); return true; } }, !!step);
  const go = () => { setAns(null); setAt((n) => n + 1); };

  if (!step) {
    const can = wordsReadable(content.items, lettersMet(engine, content));
    const ls = lettersOf(set.n, content.letters);
    const got = ls.filter((l) => engine.isIntroduced(`letter:${l.id}`)).length;
    return (
      <Screen top={<TopBar mid={`Letters · Set ${set.n}`} parent="/letters" />} narrow>
        <div className="prompt">
          <Label>{`Set ${set.n} · ${got} of ${ls.length} met`}</Label>
          <h1 className="h-l" style={{ marginTop: 12 }}>{`${right} of ${first}.`}</h1>
          <p className="body">{can > before ? `You can now read ${can} of the words in the course, up from ${before}.` : `Right first time. You can read ${can} of the words in the course.`}</p>
        </div>
        <div className="learn-foot"><div className="btn-row">
          <Link to="/letters" className="pill" style={{ textDecoration: 'none' }}>All sets</Link>
          <button type="button" className="pill solid" onClick={again}>{got < ls.length ? 'A few more' : 'Another go'}</button>
        </div></div>
      </Screen>
    );
  }

  const frame = { className: 'letters-run', title: `Set ${set.n}`, parent: '/letters', n: at, total: queue.length };
  const dots = <div className="letter-face" key={at}><LetterFromDots char={reading ? '' : shown(letter(id))} strokes={null} size={240} style={{ height: '100%', maxHeight: 240 }} /></div>;

  if (step.t === 'look') {
    const l = letter(step.id);
    const kind = l.cls === 'vowel' ? 'Vowel' : l.cls === 'tonemark' ? 'Tone mark' : `${l.cls[0].toUpperCase()}${l.cls.slice(1)} letter`;
    return (
      <Shell {...frame} face={dots} right="New letter" foot={<Next label="Got it" note="You’ll be asked for it in a moment." onNext={() => { if (!engine.isIntroduced(`letter:${l.id}`)) engine.introduce(`letter:${l.id}`); go(); }} />}>
        <div className="stall-look">
          <Label>{kind}</Label>
          <FitText className="h-l" min={18}>{l.name}</FitText>
          <p className="body letter-hint">{soundHint(l)}{l.cls === 'vowel' || l.cls === 'tonemark' ? '' : `. ${namedAfter(l)}`}</p>
          {CHANGES[l.char] && <p className="small letter-hint">{CHANGES[l.char].say}: <span lang="th" className="thai">{CHANGES[l.char].thai}</span> {CHANGES[l.char].roman}</p>}
          <Replay onPlay={hear} />
        </div>
      </Shell>
    );
  }

  const q = step.q;
  const rated = counts(q, q.kind === 'read' ? undefined : letter(q.id));
  const answer = (pick: string) => {
    if (ans) return;
    const good = q.kind === 'mark' ? markTone(letter(q.id)) : q.id;
    const ok = pick === good;
    ms.current = performance.now() - t0.current;
    setAns({ ok, pick });
    if (ok && !step.retry) setRight((n) => n + 1);
    if (!ok) {
      log(false, undefined, pick);
      if (!step.retry) setQueue((qs) => [...qs, { t: 'q', q, retry: true }]);
    }
    if (q.kind === 'read' && ok) engine.openRead(`item:${q.id}`);
    // what it was, out loud, once the choice is made
    if (q.kind !== 'hear') void say();
  };
  const log = (ok: boolean, own?: Six, pick?: string) => engine.answer({
    ref: `${q.kind === 'read' ? 'item' : 'letter'}:${q.id}`, skill: q.kind === 'hear' ? 'hear' : 'read', source: step.retry ? 'letters:retry' : 'letters', own, correct: ok, replays: replays.current, ms: Math.round(ms.current),
    counts: rated,
    confusedWith: !ok && pick && (q.kind === 'hear' || q.kind === 'sound') ? `letter:${pick}` : undefined,
  });
  const good = q.kind === 'mark' ? markTone(letter(q.id)) : q.id;
  const mark = (o: string): Mark => (!ans ? '' : o === good ? 'right' : o === ans.pick ? 'wrong' : '');
  const who = VOICE_WHO[line?.voice ?? 'f1'];
  const face = q.kind === 'hear' && !ans
    ? <Face who={who} colour={personColour(who)} clarity={1} speaking={speaking} expression="neutral" cue={at} className="stall-lek" key={who} />
    : q.kind === 'read' ? <div className="letter-face word" key={at}><FitText className="thai" lang="th" min={40}>{item(q.id).thai}</FitText></div>
      : q.kind === 'mark' ? <div className="letter-face" key={at}><LetterFromDots char={`ก${letter(q.id).char.replace('-', '')}`} strokes={null} size={240} style={{ height: '100%', maxHeight: 240 }} /></div>
        : dots;
  const l = q.kind === 'read' ? null : letter(q.id);
  const told = !ans ? ASK[q.kind] : l ? `${l.name} · ${q.kind === 'mark' ? `${good} tone on ก` : soundHint(l)}` : `${item(q.id).roman} · ${item(q.id).en}`;

  return (
    <Shell {...frame} face={face} right={step.retry ? 'Second look' : KIND[q.kind]}
      foot={!ans ? (q.kind === 'hear' ? <Replay onPlay={hear} /> : <span />) : ans.ok && rated ? <Rate label="Right. How did that feel?" onRate={(s) => { log(true, s); go(); }} />
        : <Next onNext={() => { if (ans.ok) log(true); go(); }} note={noteFor(q, l ?? undefined, ans.ok, !!step.retry)} />}>
      <p className={`letter-ask ${ans ? 'told' : ''}`} aria-live="polite">{ans && <span className="sr-only">{ans.ok ? 'Right. ' : 'Not quite. '}</span>}{told}</p>
      <Choices kind={q.kind} options={q.options} mark={mark} disabled={!!ans} onPick={answer} />
    </Shell>
  );
}

const markTone = (l: Letter) => ({ '-่': 'low', '-้': 'falling', '-๊': 'high', '-๋': 'rising' })[l.char] ?? '';

function Choices({ kind, options, onPick, mark, disabled }: { kind: 'hear' | 'sound' | 'mark' | 'read'; options: string[]; onPick: (o: string) => void; mark: (o: string) => Mark; disabled: boolean }) {
  const { content } = useApp();
  useKeys((a) => { if (a.type === 'rate' && a.n <= options.length) { onPick(options[a.n - 1]); return true; } }, !disabled);
  return (
    <div className={`letter-opts ${kind}`}>
      {options.map((o) => {
        const l = kind === 'hear' || kind === 'sound' ? content.letter(`letter:${o}`)! : null;
        return (
          <button key={o} type="button" className={`stall-opt ${mark(o)}`} disabled={disabled} onClick={() => onPick(o)}>
            {mark(o) === 'right' && <i className="letter-mark" aria-hidden="true">✓</i>}
            {mark(o) === 'wrong' && <i className="letter-mark" aria-hidden="true">✕</i>}
            {mark(o) && <span className="sr-only">{mark(o) === 'right' ? 'Right answer: ' : 'Your answer, wrong: '}</span>}
            {kind === 'hear' && <><b className="thai" lang="th">{shown(l!)}</b>{disabled && <span className="roman">{l!.name}</span>}</>}
            {kind === 'sound' && <><b className="roman">{soundOf(l!)}</b>{disabled && <span className="thai" lang="th">{shown(l!)}</span>}</>}
            {kind === 'mark' && <><b>{o}</b><span className="small">{TONE_NOTE[o]}</span></>}
            {kind === 'read' && <><b className="roman">{content.item(`item:${o}`)!.roman}</b>{disabled && <span className="thai" lang="th">{content.item(`item:${o}`)!.thai}</span>}</>}
          </button>
        );
      })}
    </div>
  );
}
