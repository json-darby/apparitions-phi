// By ear (/ears): a random mix of short listening games. With ?topic= it is that topic's Hear step; without one it draws on
// everything met so far, weakest first. The voice, and the face it belongs to, changes from round to round.

import { useEffect, useMemo, useRef, useState } from 'react';
import { personColour } from '../../anim';
import { useApp } from '../../app/context';
import { Link, useRoute } from '../../app/router';
import type { PlayRequest } from '../../audio/sound';
import type { Item, VoiceId } from '../../content/types';
import type { Six } from '../../engine/grade';
import { useKeys } from '../../input/keys';
import { clipVoices, isFemale, listenForm, VOICE_WHO } from '../../screens/learn/parts/common';
import { SaidRoman, SaidThai } from '../../screens/learn/parts/Said';
import { Face } from '../../street/parts/Face';
import { FitText } from '../../ui/FitText';
import { Label, Screen, TopBar } from '../../ui/kit';
import { ThaiLine } from '../../ui/ThaiLine';
import { GRID } from '../grid.data';
import { topicById, type TopicStep } from '../session';
import { priceOf, pricePlay, pricesFor } from '../stall/rounds';
import { Amount, Bubble, Meanings, Next, Pad, Rate, Replay, Shell, useMeet, useVoice, type Mark } from '../stall/parts';
import { StepDone } from '../StepDone';
import { earRound, type EarStep } from './rounds';
import { Waiting } from '../../ui/Waiting';

export default function Ears() {
  const { query } = useRoute();
  const topic = topicById(query.get('topic'));
  const [run, setRun] = useState(0);
  const ts: TopicStep | null = topic ? { topic, step: 'hear' } : null;
  return <Run key={`${topic?.id}:${run}`} ts={ts} again={() => setRun((n) => n + 1)} />;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const gap = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Run({ ts, again }: { ts: TopicStep | null; again: () => void }) {
  const { engine, content, settings, sound } = useApp();
  const meet = useMeet();
  const { play, speaking, tones } = useVoice();
  const parent = ts ? `/topic/${ts.topic.id}` : '/path';
  const itemsOf = (refs: string[]) => refs.map((r) => (r.startsWith('item:') ? content.item(r) : undefined)).filter((i): i is Item => !!i && (settings.adult || !content.entry(`item:${i.id}`)?.adult));
  const [queue, setQueue] = useState<EarStep[]>(() => {
    const k = { met: (id: string) => engine.isIntroduced(`item:${id}`), strength: (id: string) => engine.strengthOf(`item:${id}`) };
    // Tones by ear compares a word with its twins wherever they are taught; Money adds whole prices
    const wide = ts?.topic.id === 'sounds.tones' ? GRID.topics : GRID.topics.filter((t) => t.level <= (ts?.topic.level ?? 0));
    const prices = ts?.topic.id === 'numbers.prices' ? pricesFor(k.met).filter((p) => p.line?.startsWith('price.') && k.met(p.ref.slice(5))).map((p) => ({ id: p.ref.slice(5), baht: p.baht })) : [];
    if (ts) return earRound(itemsOf(ts.topic.refs), itemsOf(wide.flatMap((t) => t.refs)), k, Math.random, undefined, prices);
    const met = itemsOf([...engine.introducedRefs()]);
    return met.length < 4 ? [] : earRound(met, met, k, Math.random, 0);
  });
  const [first] = useState(() => queue.filter((x) => x.t === 'q').length);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [ans, setAns] = useState<{ ok: boolean; picks: string[] } | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [who, setWho] = useState('nok');
  const t0 = useRef(0);
  const ms = useRef(0);
  const replays = useRef(0);
  const turn = useRef(0);
  const lastVoice = useRef<VoiceId | null>(null);
  const step = queue[at];

  // one voice a round, never the same one twice running where the word has a choice
  const lines = useMemo(() => {
    if (!step) return [];
    if (step.t === 'q' && step.q.kind === 'price') {
      const v: VoiceId = lastVoice.current === 'f1' ? 'm1' : 'f1';
      lastVoice.current = v;
      return [{ it: content.item(`item:${step.q.id}`)!, req: { ...pricePlay(priceOf(step.q.baht)), voice: v } as PlayRequest, who: VOICE_WHO[v] }];
    }
    const ids = step.t === 'look' ? [step.id] : step.q.kind === 'order' ? step.q.ids : [step.q.id];
    const its = ids.map((id) => content.item(`item:${id}`)!);
    let vs = clipVoices(its[0]);
    if (!vs.length) vs = ['f1', 'm1'];
    const others = vs.filter((v) => v !== lastVoice.current);
    const pool = others.length ? others : vs;
    const v = pool[Math.floor(Math.random() * pool.length)];
    lastVoice.current = v;
    return its.map((it) => { const f = listenForm(it, v); return { it, req: f, who: VOICE_WHO[f.voice ?? v] }; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, content]);

  const say = async (slow = false) => {
    const mine = ++turn.current;
    for (const [i, l] of lines.entries()) {
      if (i) await gap(380);
      if (turn.current !== mine) return;
      setWho(l.who);
      await play({ ...l.req, speed: slow ? 'slow' : 'normal' } as PlayRequest, true);
    }
  };
  useEffect(() => () => { turn.current = -1; }, []);
  useEffect(() => {
    if (!step) return;
    setAns(null); setPicks([]); setTyped('');
    replays.current = 0;
    t0.current = performance.now();
    turn.current++;
    if (lines[0]) setWho(lines[0].who);
    const t = setTimeout(() => void say(), 350);
    return () => { clearTimeout(t); turn.current++; sound.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  const hear = (slow: boolean) => { if (!ans) replays.current++; void say(slow); };
  useKeys((a) => { if (a.type === 'play') { hear(false); return true; } }, !!step);

  if (!step && ts) return <StepDone ts={ts} score={right / Math.max(1, first)} answered={first} onAgain={again} />;
  if (!step) {
    return (
      <Screen top={<TopBar mid="By ear" parent="/path" />} narrow>
        <div className="prompt">
          <Label>By ear</Label>
          <h1 className="h-l" style={{ marginTop: 12 }}>{first ? `${right} of ${first}.` : 'Nothing to hear yet.'}</h1>
          <p className="body">{first ? 'Right first time. Another go brings a different mix.' : 'This mixes up the words you have met. Start any footprint first, then come back.'}</p>
        </div>
        <Waiting />
        <div className="learn-foot"><div className="btn-row">
          <Link to="/path" className={`pill ${first ? '' : 'solid'}`} style={{ textDecoration: 'none' }}>Path</Link>
          {first > 0 && <button type="button" className="pill solid" onClick={again}>Another go</button>}
        </div></div>
      </Screen>
    );
  }

  const face = <Face who={who} colour={personColour(who)} clarity={1} speaking={speaking} tones={tones} expression={ans ? (ans.ok ? 'smile' : 'puzzled') : 'neutral'} cue={at} className="stall-lek" key={who} />;
  // the answer goes with its question: left for the effect, the next one would be drawn once with this one's answer
  const go = () => { setAns(null); setPicks([]); setTyped(''); setAt((n) => n + 1); };
  const title = ts ? `${ts.topic.title} · Hear` : 'By ear';
  const frame = { title, parent, n: at, total: queue.length, face, className: 'ears' };
  const l0 = lines[0];

  if (step.t === 'look') {
    return (
      <Shell {...frame} className="ears look" right="New word" foot={<Next onNext={() => { meet(step.id); go(); }} note="You’ll be asked for this one in a moment." label="Got it" />}>
        <div className="stall-look">
          <FitText className="thai-xl" lang="th" min={24}><ThaiLine thai={l0.req.thai} /></FitText>
          <FitText className="roman" min={12}>{l0.req.roman ?? ''}</FitText>
          <FitText className="h-m" min={16}>{l0.it.en}</FitText>
          <Replay onPlay={hear} />
        </div>
      </Shell>
    );
  }

  const q = step.q;
  const ids = q.kind === 'order' ? q.ids : [q.id];
  const log = (ok: boolean, own?: Six, given: string[] = []) => ids.forEach((id, i) => {
    const hit = ok || (q.kind === 'order' && given[i] === id);
    engine.answer({
      ref: `item:${id}`, skill: 'hear', source: step.retry ? 'ears:retry' : 'ears', own, correct: hit, replays: replays.current,
      // the time covers three clips in a row there, so it says nothing about one word
      ms: q.kind === 'order' ? undefined : Math.round(ms.current),
      confusedWith: !hit && q.kind !== 'number' && q.kind !== 'price' && given[i] ? `item:${given[i]}` : undefined,
    });
  });
  const answer = (ok: boolean, given: string[]) => {
    if (ans) return;
    ms.current = performance.now() - t0.current;
    turn.current++;
    setAns({ ok, picks: given });
    if (ok && !step.retry) setRight((n) => n + 1);
    if (!ok) {
      log(false, undefined, given);
      if (!step.retry) setQueue((qs) => [...qs, { t: 'q', q, retry: true }]);
    }
  };
  const tap = (id: string) => {
    if (q.kind !== 'order' || ans) return;
    const n = picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id];
    setPicks(n);
    if (n.length === q.ids.length) answer(n.every((x, i) => x === q.ids[i]), n);
  };
  const mark = (id: string): Mark => (!ans ? '' : ids[0] === id ? 'right' : ans.picks[0] === id ? 'wrong' : '');
  const HINT = { mean: 'What does it mean?', which: 'Which one was it?', number: 'Which number?', price: 'How much is it?', order: 'Three in a row. Tap them in order.' };
  const said = q.kind === 'order'
    ? { who: 'In order', thai: lines.map((l) => l.req.thai).join(' · '), roman: lines.map((l) => l.req.roman ?? '').join(' · '), en: lines.map((l) => l.it.en).join(' · ') }
    : { who: cap(l0.who), thai: l0.req.thai, roman: l0.req.roman ?? '', en: q.kind === 'price' ? `${q.baht.toLocaleString('en-GB')} baht` : l0.it.en };

  return (
    <Shell {...frame} right={step.retry ? 'Second look' : { mean: 'Meaning', which: 'Close call', number: 'Number', price: 'Price', order: 'In a row' }[q.kind]}
      foot={!ans ? <Replay onPlay={hear} /> : ans.ok ? <Rate label="Right. How did that feel?" onRate={(s) => { log(true, s); go(); }} />
        : <Next onNext={go} note={step.retry ? 'It comes back in your next review.' : 'Not quite. It comes round again before the end.'} />}>
      <Bubble say={ans || q.kind !== 'order' ? said : { ...said, who: 'Listen' }} open={!!ans} hidden={HINT[q.kind]} />
      {q.kind === 'mean' && <Meanings options={q.options} mark={mark} disabled={!!ans} onPick={(id) => answer(id === q.id, [id])} />}
      {q.kind === 'which' && <Close sex={l0.req.voice && isFemale(l0.req.voice) ? 'f' : 'm'} options={q.options} mark={mark} disabled={!!ans} onPick={(id) => answer(id === q.id, [id])} />}
      {(q.kind === 'number' || q.kind === 'price') && (
        <>
          <Amount value={typed} was={q.kind === 'price' ? q.baht : q.value} unit={q.kind === 'price' ? 'baht' : ''} state={!ans ? 'typing' : ans.ok ? 'right' : 'wrong'} />
          {!ans && <Pad value={typed} onChange={setTyped} onEnter={() => answer(Number(typed) === (q.kind === 'price' ? q.baht : q.value), [typed])} />}
        </>
      )}
      {q.kind === 'order' && (
        <div className="stall-opts">
          {q.options.map((id) => {
            const n = picks.indexOf(id), want = q.ids.indexOf(id);
            const m = !ans ? (n >= 0 ? 'on' : '') : n >= 0 ? (want === n ? 'right' : 'wrong') : want >= 0 ? 'right' : '';
            return (
              <button key={id} type="button" className={`stall-opt order ${m}`} disabled={!!ans} onClick={() => tap(id)}>
                <span>{content.item(`item:${id}`)?.en}</span><b className="num">{ans ? (want >= 0 ? want + 1 : '') : n >= 0 ? n + 1 : ''}</b>
              </button>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

/** The endings come with the answer: before it, one word with ครับ among three without would give it away. */
function Close({ options, onPick, mark, disabled, sex }: { sex?: 'm' | 'f'; options: string[]; onPick: (id: string) => void; mark: (id: string) => Mark; disabled: boolean }) {
  const { content } = useApp();
  useKeys((a) => { if (a.type === 'rate' && a.n <= options.length) { onPick(options[a.n - 1]); return true; } }, !disabled);
  return (
    <div className="stall-lines close">
      {options.map((id) => {
        const it = content.item(`item:${id}`)!;
        return (
          <button key={id} type="button" className={`stall-line ${mark(id)}`} disabled={disabled} onClick={() => onPick(id)}>
            <span className="thai" lang="th">{disabled ? <SaidThai it={it} sex={sex} /> : <ThaiLine thai={it.thai} />}</span>
            <span className="roman">{disabled ? <SaidRoman it={it} sex={sex} /> : it.roman}{disabled ? ` · ${it.en}` : ''}</span>
          </button>
        );
      })}
    </div>
  );
}
