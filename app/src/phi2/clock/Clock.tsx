// Telling the time (/clock?step=meet|hear|say|use). Meet walks round the day an hour at a time, in three short parts. Hear is
// real recordings of the hours; Say gives you a clock; Use is a day of plans: read the time, set the dial, make it or miss it.

import { sp } from '../../content/spelling';
import { useEffect, useMemo, useRef, useState } from 'react';
import { personColour } from '../../anim';
import { useApp } from '../../app/context';
import { Link, useRoute } from '../../app/router';
import { hasClip } from '../../audio/clip';
import type { PlayRequest } from '../../audio/sound';
import { PlayIcon } from '../../audio/SoundLayer';
import type { Item, VoiceId } from '../../content/types';
import { myVoiceFor } from '../../core/settings';
import type { Six } from '../../engine/grade';
import { useKeys } from '../../input/keys';
import { clipVoices, listenForm, VOICE_WHO } from '../../screens/learn/parts/common';
import { Face } from '../../street/parts/Face';
import { FitText } from '../../ui/FitText';
import { Label, Screen, TopBar } from '../../ui/kit';
import { ThaiLine } from '../../ui/ThaiLine';
import { shuffled, wrongMeanings } from '../ears/rounds';
import { SayRun, type SpokenCue } from '../say/SayRun';
import { topicById, type StepName, type TopicStep } from '../session';
import { Bubble, Meanings, Next, Rate, Replay, Shell, useMeet, useVoice, type Mark } from '../stall/parts';
import { StepDone } from '../StepDone';
import { Dial, RingKey } from './Dial';
import { asWritten, BLOCKS, blockOf, digital, dropsWord, english, refOfHour, sayHour, sayTime, timeParts, voicedAt, type BlockInfo, type VoicedHour } from './hours';
import { anyMinute, hearRound, plans, sayCues, type HearStep } from './rounds';
import './clock.css';

const TOPIC = 'numbers.clock';
const HOME = `/topic/${TOPIC}`;

export default function Clock() {
  const { query } = useRoute();
  const s = query.get('step');
  const step: StepName = s === 'hear' || s === 'say' || s === 'use' ? s : 'meet';
  const [run, setRun] = useState(0);
  const p = { ts: { topic: topicById(TOPIC)!, step } as TopicStep, again: () => setRun((n) => n + 1) };
  const key = `${step}:${run}`;
  if (step === 'hear') return <HearRun key={key} {...p} />;
  if (step === 'say') return <SayStep key={key} {...p} />;
  if (step === 'use') return <UseRun key={key} {...p} />;
  return <Meet key={key} {...p} />;
}

const hourPlay = (v: VoicedHour): PlayRequest => ({ ref: `line:${v.line}`, thai: v.thai, roman: v.roman, en: english(v.h, v.m), voice: ((v.h + (v.m ? 1 : 0)) % 2 ? 'f1' : 'm1') as VoiceId, castVoice: v.cast });

// ---------- Meet ----------

type Page =
  | { t: 'word'; id: string; h: number; m?: number; note?: string }
  | { t: 'block'; b: BlockInfo }
  | { t: 'rule' }
  | { t: 'off' }
  | { t: 'half' }
  | { t: 'any' }
  | { t: 'pattern'; id: string };
interface Part { title: string; note: string; pages: Page[] }

const word = (id: string, h: number, note?: string, m?: number): Page => ({ t: 'word', id, h, m, note });
const block = (id: string): Page => ({ t: 'block', b: BLOCKS.find((b) => b.id === id)! });
const PARTS: Part[] = [
  { title: 'The day', note: 'Four parts of a day, and how to ask.', pages: [
    word('morning', 9, `${sp('dtɔɔn')} is “the part of the day”. Every one of these starts with it.`),
    word('afternoon', 14), word('evening', 17, 'From about 4, when it cools down.'), word('night', 22),
    word('now', 20), word('what-time', 20, 'Literally “how many o’clock”.'),
  ] },
  { title: 'Hour by hour', note: 'Seven stretches. Learn the word, then just count.', pages: [{ t: 'rule' }, ...['morning', 'noon', 'afternoon', 'evening', 'night', 'midnight', 'small'].map(block)] },
  { title: 'Any time at all', note: 'One pattern for every minute of the day.', pages: [
    { t: 'off' }, { t: 'half' }, word('minute', 14, 'The hour first, then the number of minutes, then naa-tii.', 15), { t: 'any' },
    word('hour', 15, 'For how long something takes. For o’clock, use the words round the ring.'), word('day-24-hours', 12, `For counting whole days: one ${sp('wan')}, two ${sp('wan')}.`),
    word('early', 6), word('late', 11), { t: 'pattern', id: 'p-at-time' },
  ] },
];
const refsOf = (p: Part) => p.pages.flatMap((x) => (x.t === 'word' ? [`item:${x.id}`] : x.t === 'pattern' ? [`pattern:${x.id}`] : x.t === 'block' && x.b.item ? [`item:${x.b.item}`] : []));

function Meet({ ts, again }: { ts: TopicStep; again: () => void }) {
  const { engine, content } = useApp();
  const meet = useMeet();
  const todo = PARTS.findIndex((p) => refsOf(p).some((r) => !engine.isIntroduced(r)));
  const [replay] = useState(todo < 0); // all met before: walk every part again, so the rules can be reread
  const [part, setPart] = useState(todo < 0 ? 0 : todo);
  const [at, setAt] = useState(0);
  const { play, speaking } = useVoice();
  const p = PARTS[part];
  const page = p.pages[at];
  const n = at;
  const leave = () => {
    if (page?.t === 'word') meet(page.id);
    if (page?.t === 'block' && page.b.item) meet(page.b.item);
    if (page?.t === 'pattern' && !engine.isIntroduced(`pattern:${page.id}`)) engine.introduce(`pattern:${page.id}`);
    setAt((x) => x + 1);
  };

  if (!page) {
    const left = replay ? (part + 1 < PARTS.length ? part + 1 : -1) : PARTS.findIndex((x) => refsOf(x).some((r) => !engine.isIntroduced(r)));
    if (left < 0) return <StepDone ts={ts} score={1} answered={0} onAgain={again} />;
    return (
      <Screen top={<TopBar mid="Telling the time" parent={HOME} />} narrow>
        <div className="prompt">
          <Label>{`Part ${part + 1} of ${PARTS.length} met`}</Label>
          <h1 className="h-l" style={{ marginTop: 12 }}>{`Next: ${PARTS[left].title.toLowerCase()}.`}</h1>
          <p className="body">{PARTS[left].note}</p>
        </div>
        <div className="learn-foot"><div className="btn-row">
          <Link to="/clock?step=hear" className="pill" style={{ textDecoration: 'none' }}>Hear them now</Link>
          <button type="button" className="pill solid" onClick={() => { setPart(left); setAt(0); }}>Carry on</button>
        </div></div>
      </Screen>
    );
  }
  const frame = { className: 'clock-screen', title: p.title, parent: HOME, n, total: p.pages.length, right: `Part ${part + 1} of ${PARTS.length}` };
  if (page.t === 'word') return <WordPage key={page.id} frame={frame} page={page} item={content.item(`item:${page.id}`)!} play={play} speaking={speaking} onNext={leave} />;
  if (page.t === 'block') return <BlockPage key={page.b.id} frame={frame} b={page.b} play={play} onNext={leave} />;
  if (page.t === 'rule') return <RulePage frame={frame} onNext={leave} />;
  if (page.t === 'off') return <OffHourPage frame={frame} play={play} onNext={leave} />;
  if (page.t === 'half') return <HalfPage frame={frame} play={play} onNext={leave} />;
  if (page.t === 'any') return <AnyPage frame={frame} play={play} onNext={leave} />;
  const pt = content.pattern(`pattern:${page.id}`)!;
  const say = (i: number) => ({ thai: pt.examples[i].map((x) => x.thai).join(''), roman: pt.examples[i].map((x) => x.roman).join(' '), ref: `line:pattern.${pt.id}.${i}` });
  return (
    <Shell {...frame} face={<Dial h={9} hideTime />} foot={<Next onNext={leave} note={pt.note} label="Got it" />}>
      <div className="clock-word">
        <Label>Say when</Label>
        {[0, 1].map((i) => (
          <button key={i} type="button" className="stall-line" style={{ width: '100%', marginTop: 8 }} onClick={() => void play({ ...say(i), voice: 'f1' }, false)}>
            <span className="thai" lang="th"><ThaiLine thai={say(i).thai} /></span><span className="roman">{say(i).roman} · {i ? 'come in the afternoon' : 'check in in the morning'}</span>
          </button>
        ))}
      </div>
    </Shell>
  );
}
type Frame = { className: string; title: string; parent: string; n: number; total: number; right: string };
type Play = (r: PlayRequest, lek: boolean) => Promise<void>;

function WordPage({ frame, page, item, play, onNext }: { frame: Frame; page: Extract<Page, { t: 'word' }>; item: Item; play: Play; speaking: boolean; onNext: () => void }) {
  const f = listenForm(item, clipVoices(item)[0] ?? 'f1');
  useEffect(() => { const t = setTimeout(() => void play(f, false), 450); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const time = page.m ? sayTime(page.h, page.m) : null;
  return (
    <Shell {...frame} face={<Dial h={page.h} m={page.m} lit={['morning', 'afternoon', 'evening', 'night'].includes(page.id) ? { morning: [5, 6, 7, 8, 9, 10, 11], afternoon: [12, 13, 14, 15], evening: [16, 17, 18], night: [19, 20, 21, 22, 23, 0, 1, 2, 3, 4] }[page.id as 'morning'] : null} />}
      foot={<Next onNext={onNext} note={page.note ?? (item.example ? `${item.example.roman}: ${item.example.en}` : '')} label="Got it" />}>
      <div className="clock-word">
        <FitText className="thai-xl" lang="th" min={24}><ThaiLine thai={f.thai} /></FitText>
        <FitText className="roman" min={12}>{f.roman ?? ''}</FitText>
        <FitText className="h-m" min={16}>{item.en}</FitText>
        {time && <FitText className="small" min={11}>{`${english(page.h, page.m)} is ${time.roman}`}</FitText>}
        <div style={{ marginTop: 10 }}><Replay onPlay={(slow) => void play({ ...f, speed: slow ? 'slow' : 'normal' }, false)} /></div>
      </div>
    </Shell>
  );
}

/** One stretch of the day: step through its hours and watch only the number change. */
function BlockPage({ frame, b, play, onNext }: { frame: Frame; b: BlockInfo; play: Play; onNext: () => void }) {
  const { content, sound } = useApp();
  const [i, setI] = useState(0);
  const h = b.hours[i];
  const said = sayHour(h);
  const v = voicedAt(h);
  const it = b.item ? content.item(`item:${b.item}`) : undefined;
  const lone: PlayRequest | null = it ? listenForm(it, clipVoices(it)[0] ?? 'f1') : null;
  // each recorded hour plays as you reach it; a stretch that opens on an hour without a recording opens with its word
  useEffect(() => {
    const r = v ? hourPlay(v) : i === 0 ? lone : null;
    if (!r || !hasClip(sound, r)) return;
    const t = setTimeout(() => void play(r, false), 450);
    return () => clearTimeout(t);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const more = b.hours.length > 1;
  const go = (d: number) => setI((x) => Math.max(0, Math.min(b.hours.length - 1, x + d)));
  return (
    <Shell {...frame} face={<Dial h={h} counts lit={b.hours} />}
      foot={<Next onNext={onNext} note={more ? `From ${english(b.hours[0])} to ${english(b.hours[b.hours.length - 1])}` : `Only ${english(h)}`} label="Got it" />}>
      <div className="clock-word">
        <FitText className="thai-xl" lang="th" min={24}><ThaiLine thai={said.thai} /></FitText>
        <FitText className="roman" min={12}>{said.roman}</FitText>
        <p className="body clock-rule" style={{ marginTop: 6 }}>{v && !asWritten(v) ? `Both are said. The voice says ${v.roman.replace(` ${sp('kráp')}`, '')}.` : b.rule}</p>
      </div>
      <div className="clock-step">
        {more && <button type="button" className="pill" disabled={i === 0} onClick={() => go(-1)}>Earlier</button>}
        {v && <button type="button" className="pill" onClick={() => void play(hourPlay(v), false)} aria-label={`Hear ${english(h)}`}><PlayIcon size={14} /></button>}
        {more && <button type="button" className={`pill ${i < b.hours.length - 1 ? 'solid' : ''}`} disabled={i === b.hours.length - 1} onClick={() => go(1)}>Later</button>}
      </div>
    </Shell>
  );
}

/** The whole rule on one page: which stretch, where its word goes, and what you count. */
const ORDER = ['small', 'morning', 'noon', 'afternoon', 'evening', 'night', 'midnight'] as const;
const SHAPE: Record<string, [string, string, string]> = {
  small: ['', sp('dtii'), '1–5'], morning: ['6–11', sp('moong-cháao'), ''], noon: ['', sp('tîang'), ''], afternoon: ['', sp('bàai'), `2–3 ${sp('moong')}`],
  evening: ['4–6', sp('moong-yen'), ''], night: ['1–5', sp('tûm'), ''], midnight: ['', sp('tîang-kʉʉn'), ''],
};
const SPAN: Record<string, string> = { small: '1–5 a.m.', morning: '6–11 a.m.', noon: '12 noon', afternoon: '1–3 p.m.', evening: '4–6 p.m.', night: '7–11 p.m.', midnight: '12 midnight' };
function RulePage({ frame, onNext }: { frame: Frame; onNext: () => void }) {
  return (
    <Shell {...frame} className={`${frame.className} clock-sheet`} face={null} foot={<Next onNext={onNext} note="Next, each stretch on its own. No need to learn this table." label="Got it" />}>
      <h1 className="clock-h">Thai cuts the day into stretches</h1>
      <p className="body clock-lead">Each stretch has its own word. Pick the stretch, then add the number.</p>
      <ul className="clock-table">
        {ORDER.map((id) => {
          const b = BLOCKS.find((x) => x.id === id)!;
          const [before, w, after] = SHAPE[id];
          return (
            <li key={id}>
              <span className="small">{SPAN[id]}</span>
              <span className="shape">{before && <b className="num">{before}</b>}<span className="roman" style={{ color: b.colour }}>{w}</span>{after && <b className="num">{after}</b>}</span>
              <span className="thai" lang="th">{b.word.thai}</span>
            </li>
          );
        })}
      </ul>
      <ul className="clock-notes">
        <li><b>At 7 p.m. the count starts again.</b> 7 is one {sp('tûm')}, 8 is two {sp('tûm')}. Take six off.</li>
        <li><b>1 p.m. has no number.</b> It is just {sp('bàai moong')}.</li>
      </ul>
    </Shell>
  );
}

/** What changes off the hour: the add-on, and the two words that drop. */
function OffHourPage({ frame, play, onNext }: { frame: Frame; play: Play; onNext: () => void }) {
  const rows: [number, number, string][] = [[20, 30, `Most hours: just add ${sp('krʉ̂ng')}, half.`], [8, 30, `Morning: ${sp('cháao')} drops away.`], [17, 30, `Late afternoon: ${sp('yen')} drops away.`], [6, 30, 'Six keeps it, so you know which six.']];
  return (
    <Shell {...frame} className={`${frame.className} clock-sheet`} face={null} foot={<Next onNext={onNext} note={`You may hear people keep ${sp('cháao')} and ${sp('yen')}. Both are understood.`} label="Got it" />}>
      <h1 className="clock-h">When it is not on the hour</h1>
      <p className="body clock-lead">Say the hour, then what comes after it.</p>
      <ul className="clock-off">
        {rows.map(([h, m, why]) => {
          const whole = sayHour(h), part = sayTime(h, m), v = voicedAt(h, m);
          const now = <><b className="num">{digital(h, m)}</b><span className="thai" lang="th">{part.thai}</span><span className="roman">{part.roman}</span></>;
          return (
            <li key={h}>
              <span className="was"><b className="num">{digital(h)}</b><span className="thai" lang="th">{whole.thai}</span><span className="roman">{whole.roman}</span></span>
              <span className="arrow" aria-label="becomes">→</span>
              {v ? <button type="button" className="now" onClick={() => void play(hourPlay(v), false)} aria-label={`Hear ${english(h, m)}`}>{now}<i aria-hidden="true"><PlayIcon size={12} /></i></button> : <span className="now">{now}</span>}
              <span className="small why">{why}</span>
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}

function HalfPage({ frame, play, onNext }: { frame: Frame; play: Play; onNext: () => void }) {
  const HALVES = [20, 8, 14, 17, 2, 12]; // one from each stretch of the day
  const [i, setI] = useState(0);
  const h = HALVES[i];
  const s = sayTime(h, 30);
  const v = voicedAt(h, 30);
  useEffect(() => {
    if (!v) return;
    const t = setTimeout(() => void play(hourPlay(v), false), 450);
    return () => clearTimeout(t);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Shell {...frame} face={<Dial h={h} m={30} counts lit={blockOf(h).hours} />} foot={<Next onNext={onNext} note={`${sp('krʉ̂ng')} is half, for any hour of the day.`} label="Got it" />}>
      <div className="clock-word">
        <FitText className="thai-xl" lang="th" min={24}><ThaiLine thai={s.thai} /></FitText>
        <FitText className="roman" min={12}>{s.roman}</FitText>
        <p className="body clock-rule" style={{ marginTop: 6 }}>{dropsWord(h, 30) ? `The hour, then ${sp('krʉ̂ng')}. ${blockOf(h).id === 'morning' ? sp('cháao') : sp('yen')} drops away: just ${sp('moong')}.` : `Say the hour, then ${sp('krʉ̂ng')}. That is half past.`}</p>
      </div>
      <div className="clock-step">
        {v && <button type="button" className="pill" onClick={() => void play(hourPlay(v), false)} aria-label={`Hear ${english(h, 30)}`}><PlayIcon size={14} /></button>}
        <button type="button" className="pill" onClick={() => setI((x) => (x + 1) % HALVES.length)}>Another</button>
      </div>
    </Shell>
  );
}

/** The pattern behind every time: turn the dial anywhere and watch the pieces change. Each piece plays on its own; none is ever joined up. */
function AnyPage({ frame, play, onNext }: { frame: Frame; play: Play; onNext: () => void }) {
  const { content, sound } = useApp();
  const [[h, m], setT] = useState<[number, number]>([20, 17]);
  const move = (d: number) => { const t = (h * 60 + m + d + 1440) % 1440; setT([Math.floor(t / 60), t % 60]); };
  const random = () => setT([Math.floor(Math.random() * 24), anyMinute()]);
  const parts = timeParts(h, m);
  const clip = (thai: string, is: string): PlayRequest | null => {
    const hv = is === 'hour' && !dropsWord(h, m) ? voicedAt(h) : undefined;
    const v = hv && asWritten(hv) ? hv : undefined; // the recording has to say what is on the screen
    const it = is === 'hour' ? undefined : content.items.find((x) => x.thai === thai);
    const r = v ? hourPlay(v) : it ? listenForm(it, clipVoices(it)[0] ?? 'f1') : null;
    return r && hasClip(sound, r) ? r : null;
  };
  const half = voicedAt(h, m === 30 ? 30 : 1); // a half past that is recorded whole plays whole
  return (
    <Shell {...frame} face={<Dial h={h} m={m} counts lit={blockOf(h).hours} step={5} onSet={(a, b) => setT([a, b])} />}
      foot={<Next onNext={onNext} note="Know the hours and count to 59, and you can say any time." label="Got it" />}>
      <div className="clock-parts" aria-live="polite">
        {parts.map((x) => {
          const r = clip(x.thai, x.is);
          const inside = <><FitText className="thai" lang="th" min={13}>{x.thai}</FitText><FitText className="roman" min={10}>{x.roman}</FitText><span className="small">{x.label}</span></>;
          return r
            ? <button key={x.is} type="button" className={`clock-part ${x.is}`} onClick={() => void play(r, false)} aria-label={`Hear ${x.roman}, ${x.label}`}>{inside}<i aria-hidden="true"><PlayIcon size={10} /></i></button>
            : <div key={x.is} className={`clock-part ${x.is}`}>{inside}</div>;
        })}
      </div>
      <p className="body clock-rule">{m === 0 ? 'On the hour: just the hour.' : dropsWord(h, m) ? `Off the hour, ${blockOf(h).id === 'morning' ? sp('cháao') : sp('yen')} drops away: just ${sp('moong')}.` : m === 30 ? `Half past: the hour, then ${sp('krʉ̂ng')}.` : `The hour, then the number, then ${sp('naa-tii')}.`}</p>
      <div className="clock-step">
        <button type="button" className="pill" onClick={() => move(-1)} aria-label="One minute earlier">−1</button>
        <button type="button" className="pill" onClick={random}>Any time</button>
        {half && <button type="button" className="pill" onClick={() => void play(hourPlay(half), false)} aria-label={`Hear ${english(h, m)}`}><PlayIcon size={14} /></button>}
        <button type="button" className="pill" onClick={() => move(1)} aria-label="One minute later">+1</button>
      </div>
    </Shell>
  );
}

// ---------- Hear ----------

type Step = { t: 'block'; b: BlockInfo } | { t: 'time'; s: HearStep } | { t: 'look'; id: string } | { t: 'mean'; id: string; options: string[]; retry?: boolean };

function HearRun({ ts, again }: { ts: TopicStep; again: () => void }) {
  const { engine, content, sound } = useApp();
  const meet = useMeet();
  const { play, speaking, tones } = useVoice();
  const [queue, setQueue] = useState<Step[]>(() => {
    const met = (id: string) => engine.isIntroduced(`item:${id}`);
    const seen = new Set<string>();
    const out: Step[] = [];
    // three words of the topic mixed in with the hours
    const words = ts.topic.refs.filter((r) => r.startsWith('item:') && !r.includes('clock-word')).map((r) => content.item(r)!).filter(Boolean);
    const three = shuffled(words, Math.random).sort((a, b) => Number(met(b.id)) - Number(met(a.id)) || engine.strengthOf(`item:${a.id}`) - engine.strengthOf(`item:${b.id}`)).slice(0, 3);
    hearRound(Math.random, met('minute')).forEach((s, i) => { // half past is taught just before naa-tii

      const b = blockOf(s.q.v.h);
      const id = b.item ?? 'clock-word-for-afternoon-hours';
      if (!met(id) && !seen.has(b.id)) { seen.add(b.id); out.push({ t: 'block', b }); }
      out.push({ t: 'time', s });
      const w = i % 3 === 1 ? three.shift() : undefined;
      if (w) {
        if (!met(w.id)) out.push({ t: 'look', id: w.id });
        out.push({ t: 'mean', id: w.id, options: shuffled([w.id, ...wrongMeanings(w, words, words, Math.random)], Math.random) });
      }
    });
    return out;
  });
  const [first] = useState(() => queue.filter((x) => x.t === 'time' || x.t === 'mean').length);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [ans, setAns] = useState<{ ok: boolean; pick: string } | null>(null);
  const [[dial, dialM], setDial] = useState<[number, number]>([12, 0]);
  const [touched, setTouched] = useState(false);
  const replays = useRef(0);
  const t0 = useRef(0);
  const ms = useRef(0);
  const step = queue[at];
  const line = useMemo((): PlayRequest | null => {
    if (!step) return null;
    if (step.t === 'time') return hourPlay(step.s.q.v);
    if (step.t === 'block') return hourPlay(voicedAt(step.b.hours[step.b.hours.length > 1 ? 1 : 0])!);
    const it = content.item(`item:${step.id}`)!;
    const vs = clipVoices(it);
    return listenForm(it, vs[at % Math.max(1, vs.length)] ?? 'f1');
  }, [at, content]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setAns(null); setDial([12, 0]); setTouched(false);
    replays.current = 0;
    t0.current = performance.now();
    if (!line) return;
    const t = setTimeout(() => void play(line, true), 350);
    return () => { clearTimeout(t); sound.stop(); };
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  const hear = (slow: boolean) => { if (!line) return; if (!ans) replays.current++; void play({ ...line, speed: slow ? 'slow' : 'normal' }, true); };
  useKeys((a) => { if (a.type === 'play') { hear(false); return true; } }, !!line);

  if (!step) return <StepDone ts={ts} score={right / Math.max(1, first)} answered={first} onAgain={again} />;
  // the answer goes with its question: left for the effect, the next one would be drawn once with this one's answer
  const go = () => { setAns(null); setDial([12, 0]); setTouched(false); setAt((n) => n + 1); };
  const frame = { className: 'clock-screen', title: 'Time · Hear', parent: HOME, n: at, total: queue.length };
  if (step.t === 'block') {
    const h = step.b.hours[step.b.hours.length > 1 ? 1 : 0];
    return (
      <Shell {...frame} right="New" face={<Dial h={h} counts lit={step.b.hours} />} foot={<Next onNext={() => { if (step.b.item) meet(step.b.item); go(); }} note={step.b.rule} label="Got it" />}>
        <div className="clock-word">
          <Label>{step.b.title}</Label>
          <FitText className="thai-xl" lang="th" min={24}><ThaiLine thai={sayHour(h).thai} /></FitText>
          <FitText className="roman" min={12}>{sayHour(h).roman}</FitText>
          <div style={{ marginTop: 10 }}><Replay onPlay={hear} /></div>
        </div>
      </Shell>
    );
  }
  const who = VOICE_WHO[line!.voice ?? 'f1'];
  const face = <Face key={who} who={who} colour={personColour(who)} clarity={1} speaking={speaking} tones={tones} expression={ans ? (ans.ok ? 'smile' : 'puzzled') : 'neutral'} cue={at} className="stall-lek" />;
  if (step.t === 'look') {
    const it = content.item(`item:${step.id}`)!;
    return (
      <Shell {...frame} right="New word" face={face} foot={<Next onNext={() => { meet(step.id); go(); }} note="You’ll be asked for this one next." label="Got it" />}>
        <div className="stall-look">
          <FitText className="thai-xl" lang="th" min={24}><ThaiLine thai={line!.thai} /></FitText>
          <FitText className="roman" min={12}>{line!.roman ?? ''}</FitText>
          <FitText className="h-m" min={16}>{it.en}</FitText>
          <Replay onPlay={hear} />
        </div>
      </Shell>
    );
  }
  const retry = step.t === 'time' ? !!step.s.retry : !!step.retry;
  const ref = step.t === 'time' ? refOfHour(step.s.q.v.h) : `item:${step.id}`;
  const log = (ok: boolean, own?: Six) => engine.answer({ ref, skill: 'hear', source: retry ? 'clock:retry' : 'clock', own, correct: ok, replays: replays.current, ms: Math.round(ms.current) });
  const answer = (ok: boolean, pick: string) => {
    if (ans) return;
    ms.current = performance.now() - t0.current;
    setAns({ ok, pick });
    if (ok && !retry) setRight((n) => n + 1);
    if (!ok) {
      log(false);
      if (!retry) setQueue((qs) => [...qs, step.t === 'time' ? { t: 'time', s: { ...step.s, retry: true } } : { ...step, retry: true }]);
    }
  };
  const foot = !ans ? <Replay onPlay={hear} /> : ans.ok ? <Rate label="Right. How did that feel?" onRate={(s) => { log(true, s); go(); }} /> : <Next onNext={go} note={retry ? 'It comes back in your next review.' : 'Not quite. It comes round again before the end.'} />;
  if (step.t === 'mean') {
    const it = content.item(`item:${step.id}`)!;
    return (
      <Shell {...frame} right={retry ? 'Second look' : 'Meaning'} face={face} foot={foot}>
        <Bubble say={{ who: who[0].toUpperCase() + who.slice(1), thai: line!.thai, roman: line!.roman ?? '', en: it.en }} open={!!ans} hidden="What does it mean?" />
        <Meanings options={step.options} disabled={!!ans} onPick={(id) => answer(id === step.id, id)} mark={(id): Mark => (!ans ? '' : id === step.id ? 'right' : ans.pick === id ? 'wrong' : '')} />
      </Shell>
    );
  }
  const q = step.s.q;
  const say = { who: `${who[0].toUpperCase()}${who.slice(1)}`, thai: q.v.thai, roman: q.v.roman, en: english(q.v.h, q.v.m) };
  const vm = q.v.m ?? 0;
  const set = q.kind === 'set';
  return (
    <Shell {...frame} right={retry ? 'Second look' : set ? 'Set the dial' : 'Which time?'}
      face={set || ans ? <Dial h={ans ? q.v.h : dial} m={ans ? vm : dialM} step={vm ? 30 : 60} counts={!!ans} lit={ans ? blockOf(q.v.h).hours : null} onSet={ans ? undefined : (h, m) => { setDial([h, m]); setTouched(true); }} /> : face} foot={foot}>
      <Bubble say={say} open={!!ans} hidden={set ? 'Turn the dial to what you hear' : 'What time was that?'} />
      {set && !ans && <StepAndCheck h={dial} m={dialM} by={vm ? 30 : 60} onStep={(h, m) => { setDial([h, m]); setTouched(true); }} ready={touched} onCheck={() => answer(dial === q.v.h && dialM === vm, digital(dial, dialM))} />}
      {set && ans && !ans.ok && <p className="small clock-rule">{`You set ${ans.pick}`}</p>}
      {q.kind === 'clock' && <Times times={q.options} disabled={!!ans} onPick={(h, m) => answer(h === q.v.h && m === vm, digital(h, m))} mark={(h, m) => (!ans ? '' : h === q.v.h && m === vm ? 'right' : ans.pick === digital(h, m) ? 'wrong' : '')} />}
    </Shell>
  );
}

function Times({ times, onPick, mark, disabled }: { times: [number, number][]; onPick: (h: number, m: number) => void; mark: (h: number, m: number) => Mark; disabled: boolean }) {
  useKeys((a) => { if (a.type === 'rate' && a.n <= times.length) { onPick(...times[a.n - 1]); return true; } }, !disabled);
  return (
    <div className="clock-opts">
      {times.map(([h, m]) => <button key={`${h}:${m}`} type="button" className={`stall-opt ${mark(h, m)}`} disabled={disabled} onClick={() => onPick(h, m)}><b className="num">{digital(h, m)}</b><span className="small">{english(h, m)}</span></button>)}
    </div>
  );
}

/** Small steps for a thumb, and the check. The dial itself can be dragged too. */
function StepAndCheck({ h, m = 0, by = 60, onStep, ready, onCheck }: { h: number; m?: number; by?: number; onStep: (h: number, m: number) => void; ready: boolean; onCheck: () => void }) {
  const move = (d: number) => { const t = (h * 60 + m + d + 1440) % 1440; onStep(Math.floor(t / 60), t % 60); };
  useKeys((a) => { if (a.type === 'confirm' && ready) { onCheck(); return true; } });
  return (
    <div className="clock-step">
      <button type="button" className="pill" onClick={() => move(-by)} aria-label={`${by} minutes earlier`}>−</button>
      <button type="button" className="pill solid" style={{ flex: '0 1 180px' }} disabled={!ready} onClick={onCheck}>Check</button>
      <button type="button" className="pill" onClick={() => move(by)} aria-label={`${by} minutes later`}>+</button>
    </div>
  );
}

// ---------- Say ----------

function SayStep({ ts, again }: { ts: TopicStep; again: () => void }) {
  const { engine, settings } = useApp();
  const meet = useMeet();
  const [cues] = useState((): SpokenCue[] => sayCues().map((c) => {
    const s = sayTime(c.h, c.m);
    const hv = voicedAt(c.h, c.m);
    const v = hv && asWritten(hv) ? hv : undefined; // the model has to say what the learner is asked for
    const ref = c.m && c.m !== 30 ? 'item:minute' : c.h === 16 ? 'item:what-time' : refOfHour(c.h);
    return {
      scene: c.scene, cue: 'Say the time.', ref, fresh: !engine.isIntroduced(ref), target: { thai: s.thai, roman: s.roman, en: english(c.h, c.m) },
      model: v ? { ...hourPlay(v), voice: myVoiceFor(settings), speaker: 'You, modelled' } : { thai: s.thai, roman: s.roman },
      sight: <Dial h={c.h} m={c.m} />,
    };
  }));
  return <SayRun className="clock-screen" ts={ts} title="Time · Say" parent={HOME} cues={cues} source="clock" again={again} onMet={(r) => meet(r.slice(5))} still face={() => null} />;
}

// ---------- Use ----------

function UseRun({ ts, again }: { ts: TopicStep; again: () => void }) {
  const { engine } = useApp();
  const { play } = useVoice();
  const [day] = useState(() => plans());
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [phase, setPhase] = useState<'set' | 'now' | 'done'>('set');
  const [t, setT] = useState<[number, number]>([12, 0]);
  const [touched, setTouched] = useState(false);
  const [ok, setOk] = useState<{ set?: boolean; now?: boolean }>({});
  const [help, setHelp] = useState(false);
  const p = day[at];
  if (!p) return <StepDone ts={ts} score={right / (day.length * 2)} answered={day.length * 2} onAgain={again} />;
  const said = sayTime(p.h, p.m);
  const ref = refOfHour(p.h);
  const by = p.m === 0 ? 60 : p.m === 30 ? 30 : 5;
  const check = () => {
    const good = t[0] === p.h && t[1] === p.m;
    setOk({ set: good });
    if (good) setRight((n) => n + 1);
    // read with the romanisation beside it, so it is kept in the log and never moves a card
    engine.answer({ ref, skill: 'read', source: 'clock:plan', counts: false, correct: good, hints: help ? 1 : 0 });
    const v = voicedAt(p.h, p.m);
    if (v && asWritten(v)) void play(hourPlay(v), false); // read it first, then hear it
    setPhase('now');
  };
  const choose = (late: boolean) => {
    if (phase !== 'now') return;
    const good = late === p.late;
    setOk((o) => ({ ...o, now: good }));
    if (good) setRight((n) => n + 1);
    setPhase('done');
  };
  const next = () => { setAt((n) => n + 1); setPhase('set'); setT([12, 0]); setTouched(false); setOk({}); setHelp(false); };
  return (
    <Shell className="clock-screen" title="Time · Use" parent={HOME} n={at} total={day.length} right={`Plan ${at + 1} of ${day.length}`}
      face={<Dial h={phase === 'set' ? t[0] : p.h} m={phase === 'set' ? t[1] : p.m} counts={help || phase !== 'set'} lit={phase === 'set' ? null : blockOf(p.h).hours} step={by} onSet={phase === 'set' ? (h, m) => { setT([h, m]); setTouched(true); } : undefined} />}
      foot={phase === 'set' ? (
        <div className="stack gap-2">
          <StepAndCheck h={t[0]} m={t[1]} by={by} ready={touched} onCheck={check} onStep={(h, m) => { setT([h, m]); setTouched(true); }} />
          {help ? <RingKey /> : <button type="button" className="pill small" style={{ alignSelf: 'center' }} onClick={() => setHelp(true)}>Show the ring</button>}
        </div>
      ) : phase === 'now' ? (
        <div className="btn-row">
          <button type="button" className="pill big" onClick={() => choose(false)}>In time</button>
          <button type="button" className="pill big" onClick={() => choose(true)}>Late</button>
        </div>
      ) : <Next onNext={next} note={`${ok.now ? 'Right.' : 'Not quite.'} ${p.late ? `You are late: ${sp('sǎai')}.` : 'You have time.'}`} />}>
      <div className={`clock-plan ${ok.set == null ? '' : ok.set ? 'right' : 'wrong'}`}>
        <Label>{p.what}</Label>
        <FitText className="thai-l" lang="th" min={18}><ThaiLine thai={said.thai} /></FitText>
        <FitText className="roman" min={11}>{said.roman}</FitText>
      </div>
      <p className="clock-now">
        {phase === 'set' ? 'Turn the dial to that time.' : `${ok.set ? 'Yes' : `You set ${digital(t[0], t[1])}; it is ${digital(p.h, p.m)}`}. Now it is ${digital(p.now.h, p.now.m)}.`}
      </p>
    </Shell>
  );
}
