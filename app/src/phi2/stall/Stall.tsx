// How much? at Lek's fruit stall: the topic's Hear, Say and Use steps (/stall?step=hear|say|use). Hear asks by ear (tap the
// fruit, type the price, pick the meaning); Say gives a situation and you speak; Use is a shopping trip with real money.
// Answer first, then rate: the answer decides the pass, the rating decides when the word comes back.

import { sp } from '../../content/spelling';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../app/context';
import { useDevice } from '../../app/device';
import { useRoute } from '../../app/router';
import type { Expression } from '../../anim';
import type { PlayRequest } from '../../audio/sound';
import type { Tone, VoiceId } from '../../content/types';
import { myVoiceFor } from '../../core/settings';
import { Six } from '../../engine/grade';
import { glyphDots } from '../../games/parts/dots-glyphs';
import { DotGlyph } from '../../games/parts/dots-svg';
import { useKeys } from '../../input/keys';
import { listenForm, sayTarget } from '../../screens/learn/parts/common';
import { Face } from '../../street/parts/Face';
import { placeColour } from '../../street/parts/common';
import { FitText } from '../../ui/FitText';
import { Label } from '../../ui/kit';
import { ThaiLine } from '../../ui/ThaiLine';
import { SayRun, type SpokenCue } from '../say/SayRun';
import { StepDone } from '../StepDone';
import { topicById, type StepName, type TopicStep } from '../session';
import {
  errands, FRUIT, hearRound, MONEY, pricePlay, SAY, TOPIC, TWO, type Errand, type Fruit, type HearStep, type Price,
} from './rounds';
import { Amount, Bubble, Meanings, Next, Pad, Rate, Replay, Shell, useMeet, useVoice, type Mark, type Say } from './parts';

const EN: Record<Fruit, string> = { mango: 'mango', banana: 'banana', coconut: 'coconut', watermelon: 'watermelon', orange: 'orange' };
const PLURAL: Record<Fruit, string> = { mango: 'mangoes', banana: 'bananas', coconut: 'coconuts', watermelon: 'watermelon', orange: 'oranges' };
const HOME = `/topic/${TOPIC}`;
const COLOUR = placeColour('market');

export default function Stall() {
  const { query } = useRoute();
  const s = query.get('step');
  const step: StepName = s === 'say' || s === 'use' ? s : 'hear';
  const [run, setRun] = useState(0);
  const again = () => setRun((n) => n + 1);
  const ts: TopicStep = { topic: topicById(TOPIC)!, step };
  const key = `${step}:${run}`;
  if (step === 'say') return <SayStep key={key} ts={ts} again={again} />;
  if (step === 'use') return <UseStep key={key} ts={ts} again={again} />;
  return <HearStepRun key={key} ts={ts} again={again} />;
}

// ---------- Lek and his fruit ----------

function Lek({ speaking, tones, expression = 'neutral', cue }: { speaking: boolean; tones?: Tone[]; expression?: Expression; cue?: number }) {
  return <Face who="lek" colour={COLOUR} clarity={1} speaking={speaking} tones={tones} expression={expression} cue={cue} className="stall-lek" />;
}

/** The five fruit on the stall. */
function Fruits({ onPick, mark, disabled, names }: { onPick: (f: Fruit) => void; mark?: (f: Fruit) => Mark; disabled?: boolean; names?: boolean }) {
  const { w } = useDevice();
  return (
    <div className="stall-fruits" role="group" aria-label="The stall">
      {FRUIT.map((f) => (
        <button key={f} type="button" className={`stall-fruit ${mark?.(f) ?? ''}`} onClick={() => onPick(f)} disabled={disabled} aria-label={EN[f]}>
          <DotGlyph dots={glyphDots(f)} size={w < 360 ? 64 : w < 600 ? 76 : 96} />
          {names && <span className="small">{EN[f]}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------- Hear ----------

type Ans = { ok: boolean; pick: string } | null;

function HearStepRun({ ts, again }: { ts: TopicStep; again: () => void }) {
  const { engine, content } = useApp();
  const meet = useMeet();
  const [queue, setQueue] = useState<HearStep[]>(() =>
    hearRound({ met: (id) => engine.isIntroduced(`item:${id}`), strength: (id) => engine.strengthOf(`item:${id}`) }));
  const [first] = useState(() => queue.filter((x) => x.t === 'q').length);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const { play, speaking, tones } = useVoice();
  const step = queue[at];
  const [ans, setAns] = useState<Ans>(null);
  const [typed, setTyped] = useState('');
  const [two, setTwo] = useState<Fruit[]>([]);
  const replays = useRef(0);
  const t0 = useRef(0);
  const ms = useRef(0);
  const voiceN = useRef(0);

  // the sound for this step: words alternate between Lek and the other voices, so both forms are heard
  const line = useMemo((): { req: PlayRequest; lek: boolean; say: Say } | null => {
    if (!step) return null;
    if (step.t === 'q' && step.q.kind === 'price') {
      const p = step.q.price;
      return { req: pricePlay(p), lek: p.lek, say: { who: p.lek ? 'Lek' : 'The next stall', thai: p.thai, roman: p.roman, en: `${p.baht} baht` } };
    }
    if (step.t === 'q' && step.q.kind === 'two') {
      return { req: { ref: `line:${TWO.line}`, thai: TWO.thai, roman: TWO.roman, voice: 'm1', castVoice: 'lek', speaker: 'Lek' }, lek: true, say: { who: 'Lek', thai: TWO.thai, roman: TWO.roman, en: TWO.en } };
    }
    const id = step.t === 'look' ? step.id : (step.q as { id: string }).id;
    const it = content.item(`item:${id}`);
    if (!it) return null;
    const voices: VoiceId[] = ['m2', 'f1', 'm2', 'f2'];
    const voice = step.t === 'look' ? 'm2' : voices[voiceN.current++ % 4];
    const f = listenForm(it, voice);
    const lek = f.voice === 'm2';
    return { req: { ...f, speaker: lek ? 'Lek' : 'A customer' }, lek, say: { who: lek ? 'Lek' : 'A customer', thai: f.thai, roman: f.roman ?? '', en: it.en } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, content]);

  useEffect(() => {
    if (!line) return;
    setAns(null); setTyped(''); setTwo([]);
    replays.current = 0;
    t0.current = performance.now();
    const t = setTimeout(() => void play(line.req, line.lek), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  const hear = (slow: boolean) => {
    if (!line) return;
    if (!ans) replays.current++;
    void play({ ...line.req, speed: slow ? 'slow' : 'normal' }, line.lek);
  };
  useKeys((a) => { if (a.type === 'play') { hear(false); return true; } }, !!step);

  if (!step) return <StepDone ts={ts} score={right / Math.max(1, first)} answered={first} onAgain={again} />;

  const total = queue.length;
  // the answer goes with its question: left for the effect, the next one would be drawn once with this one's answer
  const go = () => { setAns(null); setTyped(''); setTwo([]); setAt((n) => n + 1); };

  if (step.t === 'look') {
    const it = content.item(`item:${step.id}`)!;
    const next = () => { meet(step.id); go(); };
    const fruit = (FRUIT as readonly string[]).includes(step.id);
    return (
      <Shell className={fruit ? '' : 'look'} parent={HOME} title="Hear" n={at} total={total} right="New word" face={<Lek speaking={speaking} tones={tones} />}
        foot={<Next onNext={next} note="You’ll be asked for this one in a moment." label="Got it" />}>
        <div className="stall-look">
          {fruit && <DotGlyph dots={glyphDots(step.id as Fruit)} size={104} label={it.en} />}
          <FitText className="thai-xl" lang="th" min={24}><ThaiLine thai={line?.say.thai ?? it.thai} /></FitText>
          <FitText className="roman" min={12}>{line?.say.roman ?? it.roman}</FitText>
          <FitText className="h-m" min={16}>{it.en}</FitText>
          <Replay onPlay={hear} />
        </div>
      </Shell>
    );
  }

  const q = step.q;
  const refs = q.kind === 'price' ? [q.price.ref] : q.kind === 'two' ? TWO.fruit.map((f) => `item:${f}`) : [`item:${q.id}`];
  const log = (ok: boolean, own?: Six, confused?: string) => {
    for (const ref of refs) {
      engine.answer({ ref, skill: 'hear', source: step.retry ? 'stall:retry' : 'stall', own, correct: ok, ms: Math.round(ms.current), replays: replays.current, confusedWith: confused });
    }
  };
  const answer = (ok: boolean, pick: string) => {
    if (ans) return;
    ms.current = performance.now() - t0.current;
    setAns({ ok, pick });
    if (!step.retry && ok) setRight((n) => n + 1);
    if (!ok) {
      log(false, undefined, q.kind === 'fruit' || q.kind === 'mean' ? `item:${pick}` : undefined);
      // a miss comes round once more before the end
      if (!step.retry) setQueue((qs) => [...qs, { t: 'q', q, retry: true }]);
    }
  };
  const rate = (s: Six) => { log(true, s); go(); };

  const prompt = q.kind === 'fruit' ? 'Which one is it?' : q.kind === 'price' ? 'How much?' : q.kind === 'two' ? 'Which two does he have?' : 'What does it mean?';
  const pickTwo = (f: Fruit) => {
    if (ans) return;
    const n = two.includes(f) ? two.filter((x) => x !== f) : [...two, f];
    setTwo(n);
    if (n.length === 2) answer(TWO.fruit.every((x) => n.includes(x)), n.join('+'));
  };
  const mark = (id: string): Mark => {
    if (!ans) return two.includes(id as Fruit) ? 'on' : '';
    const good = q.kind === 'two' ? TWO.fruit.includes(id as Fruit) : 'id' in q && q.id === id;
    return good ? 'right' : ans.pick.split('+').includes(id) ? 'wrong' : '';
  };

  return (
    <Shell parent={HOME} title="Hear" n={at} total={total} right={step.retry ? 'Second look' : 'By ear'}
      face={<Lek speaking={speaking} tones={tones} expression={ans ? (ans.ok ? 'smile' : 'puzzled') : 'neutral'} cue={at} />}
      foot={!ans ? <Replay onPlay={hear} /> : ans.ok ? <Rate onRate={rate} label="Right. How did that feel?" /> : <Next onNext={go} note={step.retry ? 'It comes back in your next review.' : 'Not that one. It comes round again before the end.'} />}>
      <Bubble say={line!.say} open={!!ans} hidden={prompt} />
      {(q.kind === 'fruit' || q.kind === 'two') && <Fruits onPick={(f) => (q.kind === 'two' ? pickTwo(f) : answer(f === q.id, f))} mark={mark} disabled={!!ans} names={!!ans} />}
      {q.kind === 'mean' && <Meanings options={q.options} mark={mark} disabled={!!ans} onPick={(id) => answer(id === q.id, id)} />}
      {q.kind === 'price' && (
        <>
          <Amount value={typed} was={q.price.baht} state={!ans ? 'typing' : ans.ok ? 'right' : 'wrong'} />
          {!ans && <Pad value={typed} onChange={setTyped} onEnter={() => answer(Number(typed) === q.price.baht, typed)} />}
        </>
      )}
    </Shell>
  );
}

// ---------- Say ----------

function SayStep({ ts, again }: { ts: TopicStep; again: () => void }) {
  const { engine, content, settings } = useApp();
  const meet = useMeet();
  const [cues] = useState((): SpokenCue[] => [...SAY].sort(() => Math.random() - 0.5).map((c) => {
    const it = content.item(`item:${c.item}`)!;
    const line = c.line?.[settings.identity === 'f' ? 'f' : 'm'];
    const target = line ? { thai: line[0], roman: line[1], en: c.cue } : { ...sayTarget(it, settings.identity), en: c.cue };
    return {
      toSomeone: true, scene: c.scene, cue: c.cue, ref: `item:${c.item}`, fresh: !engine.isIntroduced(`item:${c.item}`), target,
      model: { ref: 'ref' in target ? target.ref : undefined, thai: target.thai, roman: target.roman, tones: 'tones' in target ? target.tones : undefined, voice: myVoiceFor(settings), speaker: 'You, modelled' },
    };
  }));
  return (
    <SayRun ts={ts} parent={HOME} cues={cues} source="stall" again={again} onMet={(ref) => meet(ref.slice(5))}
      face={(x) => <Lek speaking={x.speaking} tones={x.tones} expression={x.expression} cue={x.cue} />} />
  );
}

// ---------- Use: the shopping trip ----------

type Phase = 'offer' | 'point' | 'ask' | 'price' | 'drop' | 'pay' | 'paid';
interface Line { id: string; thai: string; roman: string; req: PlayRequest }

function UseStep({ ts, again }: { ts: TopicStep; again: () => void }) {
  const [trip] = useState(() => errands());
  const [at, setAt] = useState(0);
  const [tally, setTally] = useState({ n: 0, right: 0 });
  const [bag, setBag] = useState<Fruit[]>([]);
  if (at >= trip.length) return <StepDone ts={ts} score={tally.right / Math.max(1, tally.n)} answered={tally.n} onAgain={again} />;
  return (
    <ErrandRun key={at} e={trip[at]} at={at} total={trip.length} bag={bag}
      onDone={(n, right) => { setTally((t) => ({ n: t.n + n, right: t.right + right })); setBag((b) => [...b, trip[at].fruit]); setAt(at + 1); }} />
  );
}

function ErrandRun({ e, at, total, bag, onDone }: { e: Errand; at: number; total: number; bag: Fruit[]; onDone: (n: number, right: number) => void }) {
  const { engine, content, settings } = useApp();
  const { play, speaking, tones } = useVoice();
  const [phase, setPhase] = useState<Phase>(e.open === 'offer' ? 'offer' : e.open === 'name' ? 'ask' : 'point');
  const [note, setNote] = useState<string | null>(null);
  const [mood, setMood] = useState<Expression>('neutral');
  const [cue, setCue] = useState(0);
  const [tray, setTray] = useState<number[]>([]);
  const [heard, setHeard] = useState(false);
  const [busy, setBusy] = useState(false);
  // the first try at each decision is what counts
  const tries = useRef<Partial<Record<Phase, boolean>>>({});
  const replays = useRef(0);
  const mine = myVoiceFor(settings);
  const f = settings.identity === 'f';

  const own = (id: string): Line => {
    const req = listenForm(content.item(`item:${id}`)!, mine);
    return { id, thai: req.thai, roman: req.roman ?? '', req: { ...req, speaker: 'You' } };
  };
  const fixed = (id: string, thai: string, roman: string): Line => ({ id, thai, roman, req: { thai, roman, voice: mine, speaker: 'You' } });
  const [lines] = useState(() => {
    const mix = (xs: Line[]) => xs.sort(() => Math.random() - 0.5);
    const mango = f ? fixed('ask', 'มะม่วงเท่าไหร่คะ', sp('má-mûang tâo-rài ká')) : fixed('ask', 'มะม่วงเท่าไหร่ครับ', sp('má-mûang tâo-rài kráp'));
    return {
      offer: mix([own('i-dont-want-it'), own('ill-take-it'), own('how-much-this')]),
      ask: mix(e.open === 'name' ? [mango, fixed('banana', 'เอากล้วย', sp('ao glûai')), own('just-looking')] : [own('how-much-this'), own('just-looking'), own('i-dont-want-it')]),
      price: mix([own('ill-take-it'), own('expensive'), own('just-looking')]),
    };
  });
  const over = e.price.baht > e.budget;
  const now: Price = phase === 'drop' || ((phase === 'pay' || phase === 'paid') && over) ? e.drop! : e.price;

  const OFFER: Say = { who: 'Lek', thai: 'เอามะม่วงไหมครับ', roman: sp('ao má-mûang mǎi kráp'), en: 'Would you like mangoes?' };
  const offerReq: PlayRequest = { ref: 'line:market-count.fruit', thai: OFFER.thai, roman: OFFER.roman, voice: 'm1', castVoice: 'lek', speaker: 'Lek' };
  useEffect(() => {
    if (phase !== 'offer') return;
    const t = setTimeout(() => void play(offerReq, true), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const first = (p: Phase, ok: boolean) => { if (tries.current[p] === undefined) tries.current[p] = ok; };
  const feel = (m: Expression) => { setMood(m); setCue((c) => c + 1); };
  const wrong = (p: Phase, text: string) => { first(p, false); setNote(text); feel('puzzled'); };
  const lekSays = (p: Price) => play(pricePlay(p), true);

  const speak = async (l: Line) => {
    if (busy) return;
    const p = phase;
    setNote(null);
    setBusy(true);
    await play(l.req, false);
    setBusy(false);
    if (p === 'offer') {
      if (l.id !== 'i-dont-want-it') return wrong(p, `He offered mangoes. You came for ${PLURAL[e.fruit]}.`);
      first(p, true); feel('neutral'); setPhase('point');
    } else if (p === 'ask') {
      if (l.id !== 'ask' && l.id !== 'how-much-this') return wrong(p, 'That doesn’t ask the price. Try another line.');
      first(p, true); feel('neutral'); setPhase('price');
      void lekSays(e.price);
    } else if (p === 'price') {
      if (l.id === 'just-looking') return wrong(p, 'He is waiting for a yes or a no on the price.');
      if (over && l.id === 'ill-take-it') return wrong(p, `Listen again: that is more than your ${e.budget} baht.`);
      if (!over && l.id === 'expensive') return wrong(p, `Listen again: you can afford it. You have ${e.budget} baht.`);
      first(p, true);
      if (over) { feel('sad'); setPhase('drop'); await lekSays(e.drop!); feel('neutral'); } else feel('smile');
      setPhase('pay');
    }
  };

  const point = (x: Fruit) => {
    if (x !== e.fruit) return wrong('point', `That’s the ${EN[x]}. You came for ${PLURAL[e.fruit]}.`);
    setNote(null); feel('neutral'); setPhase('ask');
  };
  const given = tray.reduce((a, b) => a + b, 0);
  const pay = () => {
    if (given !== now.baht) return wrong('pay', given > now.baht ? 'Too much. Hear the price again and count it out.' : 'Not enough yet. Hear the price again.');
    first('pay', true); setNote(null); setHeard(true); feel('smile'); setPhase('paid');
  };
  const rate = (six: Six) => {
    const t = tries.current;
    const ok = t.pay === true && t.price !== false;
    engine.answer({ ref: now.ref, skill: 'hear', source: 'stall:use', own: six, correct: ok, replays: replays.current });
    if (e.open === 'offer') engine.answer({ ref: 'item:mango', skill: 'hear', source: 'stall:use', own: six, correct: t.offer !== false });
    const done = Object.entries(t).filter(([k]) => k !== 'point').map(([, v]) => v);
    onDone(done.length, done.filter(Boolean).length);
  };
  const hear = (slow: boolean) => {
    replays.current++;
    if (phase === 'offer') void play({ ...offerReq, speed: slow ? 'slow' : 'normal' }, true);
    else void play({ ...pricePlay(now), speed: slow ? 'slow' : 'normal' }, true);
  };
  useKeys((a) => { if (a.type === 'play' && phase !== 'point' && phase !== 'ask') { hear(false); return true; } });

  const opts = phase === 'offer' ? lines.offer : phase === 'ask' ? lines.ask : phase === 'price' ? lines.price : null;
  const PROMPT: Record<Phase, string> = {
    offer: 'Lek offers you something. Answer him.', point: 'Point at what you came for.',
    ask: 'Ask him the price.', price: `He named a price. You have ${e.budget} baht.`, drop: 'He’s thinking…',
    pay: over ? 'He dropped the price. Pay him.' : 'Pay him exactly.', paid: 'Yours.',
  };
  const priceSay: Say = { who: 'Lek', thai: now.thai, roman: now.roman, en: `${now.baht} baht` };

  return (
    <Shell parent={HOME} title="Use" n={at} total={total} right={`In your bag · ${bag.length}`}
      face={<Lek speaking={speaking} tones={tones} expression={mood} cue={cue} />}
      foot={phase === 'paid' ? <Rate onRate={rate} label={`${PLURAL[e.fruit][0].toUpperCase()}${PLURAL[e.fruit].slice(1)} in the bag. How did that feel?`} />
        : phase === 'pay' ? (
          <div className="btn-row">
            <button type="button" className="pill big" onClick={() => setTray([])} disabled={!tray.length}>Take it back</button>
            <button type="button" className="pill solid big" onClick={pay} disabled={!given}>Give {given || ''} baht</button>
          </div>
        ) : null}>
      <div className="stall-goal">
        <DotGlyph dots={glyphDots(e.fruit)} size={52} />
        <div><Label>{`Your list · ${at + 1} of ${total}`}</Label><strong>{PLURAL[e.fruit][0].toUpperCase() + PLURAL[e.fruit].slice(1)}, for {e.budget} baht or less</strong></div>
      </div>
      <p className={`stall-note ${note ? 'miss' : ''}`} aria-live="polite">{note ?? PROMPT[phase]}</p>
      {phase === 'point' && <Fruits onPick={point} />}
      {phase === 'paid' && <Bubble say={priceSay} open />}
      {(phase === 'offer' || phase === 'price' || phase === 'pay') && <Replay onPlay={hear} />}
      {opts && (
        <div className="stall-lines">
          {opts.map((l) => (
            <button key={l.id} type="button" className={`stall-line ${busy ? 'saying' : ''}`} onClick={() => void speak(l)} disabled={busy}>
              <span className="thai" lang="th"><ThaiLine thai={l.thai} /></span>
              <span className="roman">{l.roman}</span>
            </button>
          ))}
        </div>
      )}
      {phase === 'pay' && !heard && (
        <>
          <div className="stall-tray" aria-label={`${given} baht on the counter`}>
            {tray.length ? tray.map((m, i) => (
              <button key={i} type="button" className={`cash b${m}`} onClick={() => setTray((t) => t.filter((_, j) => j !== i))} aria-label={`Take back ${m} baht`}>{m}</button>
            )) : <span className="small">Tap your money to put it on the counter.</span>}
          </div>
          <div className="stall-wallet" role="group" aria-label="Your money">
            {MONEY.map((m) => <button key={m} type="button" className={`cash b${m}`} onClick={() => tray.length < 8 && setTray((t) => [...t, m])} aria-label={`${m} baht`}>{m}</button>)}
          </div>
        </>
      )}
    </Shell>
  );
}
